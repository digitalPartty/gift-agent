import re
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any, cast
from urllib.parse import parse_qs, urlparse
from uuid import UUID, uuid4

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import hash_token
from app.db.models import (
    Conversation,
    EmailToken,
    Recipient,
    User,
    UserLlmConfig,
    UserSearchConfig,
    UserSession,
)
from app.db.session import engine, get_session
from app.main import app

pytestmark = pytest.mark.integration

ADMIN_HEADERS = {"X-Admin-Token": "test-admin-key"}
SETTINGS = get_settings()
FRONTEND_URL = SETTINGS.frontend_url.rstrip("/")
PASSWORD = "InitialPass123"
NEW_PASSWORD = "ChangedPass456"


@pytest.fixture
async def db_session() -> AsyncIterator[AsyncSession]:
    """Run each test inside a transaction that is always rolled back at teardown."""
    async with engine.connect() as connection:
        transaction = await connection.begin()
        session = AsyncSession(
            bind=connection,
            join_transaction_mode="create_savepoint",
            expire_on_commit=False,
        )
        try:
            yield session
        finally:
            await session.close()
            await transaction.rollback()
    await engine.dispose()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncIterator[httpx.AsyncClient]:
    async def override_get_session() -> AsyncIterator[AsyncSession]:
        yield db_session

    app.dependency_overrides[get_session] = override_get_session
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver", trust_env=False, timeout=30
        ) as async_client:
            yield async_client
    finally:
        app.dependency_overrides.pop(get_session, None)


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:12]}@example.test"


def _unique_display_name(prefix: str) -> str:
    return f"{prefix}-{uuid4().hex[:8]}"


def _token_from_url(url: str | None) -> str:
    assert url is not None, "开发模式应返回链接"
    values = parse_qs(urlparse(url).query).get("token")
    assert values is not None and len(values) == 1
    return values[0]


async def _create_invite(client: httpx.AsyncClient) -> dict[str, Any]:
    response = await client.post("/api/admin/invites", headers=ADMIN_HEADERS)
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


async def _register(
    client: httpx.AsyncClient,
    email: str,
    invite_code: str,
    *,
    password: str = PASSWORD,
    display_name: str = "测试用户",
) -> dict[str, Any]:
    response = await client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "display_name": display_name,
            "invite_code": invite_code,
        },
    )
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


async def _register_verified(
    client: httpx.AsyncClient,
    email: str,
    *,
    password: str = PASSWORD,
    display_name: str = "测试用户",
) -> dict[str, Any]:
    invite = await _create_invite(client)
    registered = await _register(
        client, email, invite["code"], password=password, display_name=display_name
    )
    token = _token_from_url(registered["dev_verification_url"])
    verified = await client.post("/api/auth/verify-email", json={"token": token})
    assert verified.status_code == 200, verified.text
    user: dict[str, Any] = registered["user"]
    return user


async def _login(client: httpx.AsyncClient, email: str, password: str = PASSWORD) -> httpx.Response:
    return await client.post("/api/auth/login", json={"email": email, "password": password})


async def test_register_consumes_invite_and_full_auth_flow(
    client: httpx.AsyncClient, db_session: AsyncSession
) -> None:
    invite = await _create_invite(client)
    code = invite["code"]
    invite_out = invite["invite"]
    assert re.fullmatch(r"GIFT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}", code)
    assert invite_out["status"] == "unused"
    assert invite_out["code_prefix"] == code[:9]
    assert "code_hash" not in invite_out

    email = _unique_email("flow")
    display_name = "流程用户"
    response = await client.post(
        "/api/auth/register",
        json={
            "email": f"  {email.upper()}  ",
            "password": PASSWORD,
            "display_name": f"  {display_name}  ",
            "invite_code": code.lower(),
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    user = body["user"]
    user_id = UUID(user["id"])
    assert user["email"] == email
    assert user["display_name"] == display_name
    assert user["email_verified_at"] is None
    assert user["is_disabled"] is False
    verify_url = body["dev_verification_url"]
    assert verify_url.startswith(f"{FRONTEND_URL}/verify-email?token=")
    verify_token = _token_from_url(verify_url)

    # The invite is consumed exactly once and linked to the new user.
    invites = (
        await client.get("/api/admin/invites", headers=ADMIN_HEADERS, params={"limit": 100})
    ).json()["items"]
    consumed = next(item for item in invites if item["id"] == invite_out["id"])
    assert consumed["status"] == "used"
    assert consumed["used_by_user_id"] == user["id"]
    assert consumed["used_by_email"] == email
    assert consumed["used_at"] is not None

    # Reusing the invite for another account fails and creates no user.
    other_email = _unique_email("reuse")
    reused = await client.post(
        "/api/auth/register",
        json={
            "email": other_email,
            "password": PASSWORD,
            "display_name": "复用用户",
            "invite_code": code,
        },
    )
    assert reused.status_code == 422
    assert await db_session.scalar(select(User.id).where(User.email == other_email)) is None

    # A duplicate email is a 409 and must not consume a fresh invite.
    fresh = await _create_invite(client)
    duplicate = await client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "display_name": "重复用户",
            "invite_code": fresh["code"],
        },
    )
    assert duplicate.status_code == 409
    invites = (
        await client.get("/api/admin/invites", headers=ADMIN_HEADERS, params={"limit": 100})
    ).json()["items"]
    still_unused = next(item for item in invites if item["id"] == fresh["invite"]["id"])
    assert still_unused["status"] == "unused"

    # Tokens are stored only as sha256 with the expected purpose and 24h expiry.
    stored_tokens = (
        await db_session.scalars(select(EmailToken).where(EmailToken.user_id == user_id))
    ).all()
    verify_rows = [row for row in stored_tokens if row.purpose == "verify_email"]
    assert len(verify_rows) == 1
    assert verify_rows[0].token_hash == hash_token(verify_token)
    assert verify_rows[0].token_hash != verify_token
    assert verify_rows[0].used_at is None
    remaining = verify_rows[0].expires_at - datetime.now(UTC)
    assert timedelta(hours=23) < remaining <= timedelta(hours=24)

    # Unverified accounts cannot log in, and no session is created.
    unverified_login = await _login(client, email)
    assert unverified_login.status_code == 403
    assert (
        await db_session.scalar(select(UserSession.id).where(UserSession.user_id == user_id))
        is None
    )

    # Verification is single-use and invalid tokens are rejected.
    verified = await client.post("/api/auth/verify-email", json={"token": verify_token})
    assert verified.status_code == 200
    assert verified.json() == {"ok": True}
    replay = await client.post("/api/auth/verify-email", json={"token": verify_token})
    assert replay.status_code == 422
    bogus = await client.post("/api/auth/verify-email", json={"token": "not-a-real-token"})
    assert bogus.status_code == 422
    stored_user = await db_session.get(User, user_id)
    assert stored_user is not None and stored_user.email_verified_at is not None

    # Unauthenticated access is rejected; wrong password is a 401.
    assert (await client.get("/api/auth/me")).status_code == 401
    wrong = await _login(client, email, "WrongPass123")
    assert wrong.status_code == 401
    assert wrong.json()["detail"]

    # Login is email-case-insensitive and sets the HttpOnly session cookie.
    login = await client.post(
        "/api/auth/login", json={"email": f" {email.upper()} ", "password": PASSWORD}
    )
    assert login.status_code == 200, login.text
    login_user = login.json()
    assert login_user["id"] == user["id"]
    assert login_user["email_verified_at"] is not None
    assert "password_hash" not in login.text
    assert "token" not in login_user
    set_cookie = login.headers.get("set-cookie", "")
    assert SETTINGS.session_cookie_name in set_cookie
    assert "HttpOnly" in set_cookie
    assert "Path=/" in set_cookie
    assert f"samesite={SETTINGS.cookie_samesite.lower()}" in set_cookie.lower()
    session_token = client.cookies.get(SETTINGS.session_cookie_name)
    assert session_token

    session_row = await db_session.scalar(
        select(UserSession).where(UserSession.token_hash == hash_token(session_token))
    )
    assert session_row is not None
    assert session_row.token_hash != session_token
    session_remaining = session_row.expires_at - datetime.now(UTC)
    assert timedelta(days=SETTINGS.session_expire_days - 1) < session_remaining

    # Authenticated /api/auth/me.
    auth_me = await client.get("/api/auth/me")
    assert auth_me.status_code == 200
    assert auth_me.json()["id"] == user["id"]
    assert auth_me.json()["email"] == email

    patched = await client.patch("/api/me", json={"display_name": "  新昵称  "})
    assert patched.status_code == 200
    assert patched.json()["display_name"] == "新昵称"
    assert (await client.get("/api/auth/me")).json()["display_name"] == "新昵称"
    assert (await client.patch("/api/me", json={"display_name": "   "})).status_code == 422

    # Logout deletes the session, clears the cookie, and makes the old token invalid.
    logout = await client.post("/api/auth/logout")
    assert logout.status_code == 204
    assert "Max-Age=0" in logout.headers.get("set-cookie", "")
    assert client.cookies.get(SETTINGS.session_cookie_name) is None
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (
        await db_session.scalar(
            select(UserSession.id).where(UserSession.token_hash == hash_token(session_token))
        )
        is None
    )

    # Bearer sessions work without the cookie and can also be logged out.
    assert (await _login(client, email)).status_code == 200
    bearer_token = client.cookies.get(SETTINGS.session_cookie_name)
    assert bearer_token
    client.cookies.delete(SETTINGS.session_cookie_name)
    headers = {"Authorization": f"Bearer {bearer_token}"}
    assert (await client.get("/api/auth/me", headers=headers)).status_code == 200
    assert (await client.post("/api/auth/logout", headers=headers)).status_code == 204
    assert (await client.get("/api/auth/me", headers=headers)).status_code == 401


async def test_resend_verification_is_private_and_issues_working_token(
    client: httpx.AsyncClient,
) -> None:
    unknown = await client.post(
        "/api/auth/resend-verification", json={"email": _unique_email("unknown")}
    )
    assert unknown.status_code == 200
    assert unknown.json() == {"ok": True, "dev_verification_url": None}

    email = _unique_email("resend")
    invite = await _create_invite(client)
    registered = await _register(client, email, invite["code"])
    first_token = _token_from_url(registered["dev_verification_url"])

    resent = await client.post(
        "/api/auth/resend-verification", json={"email": f" {email.upper()} "}
    )
    assert resent.status_code == 200
    resent_body = resent.json()
    assert resent_body["ok"] is True
    second_token = _token_from_url(resent_body["dev_verification_url"])
    assert second_token != first_token

    assert (
        await client.post("/api/auth/verify-email", json={"token": second_token})
    ).status_code == 200
    after = await client.post("/api/auth/resend-verification", json={"email": email})
    assert after.status_code == 200
    assert after.json() == {"ok": True, "dev_verification_url": None}
    assert (await _login(client, email)).status_code == 200


async def test_forgot_and_reset_password_revokes_sessions(
    client: httpx.AsyncClient, db_session: AsyncSession
) -> None:
    unknown = await client.post(
        "/api/auth/forgot-password", json={"email": _unique_email("missing")}
    )
    assert unknown.status_code == 200
    assert unknown.json() == {"ok": True, "dev_reset_url": None}

    email = _unique_email("reset")
    user = await _register_verified(client, email)
    user_id = UUID(user["id"])
    assert (await _login(client, email)).status_code == 200
    old_session_token = client.cookies.get(SETTINGS.session_cookie_name)
    assert old_session_token

    forgot = await client.post("/api/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200
    reset_url = forgot.json()["dev_reset_url"]
    assert reset_url.startswith(f"{FRONTEND_URL}/reset-password?token=")
    reset_token = _token_from_url(reset_url)
    stored = await db_session.scalar(
        select(EmailToken).where(EmailToken.token_hash == hash_token(reset_token))
    )
    assert stored is not None
    assert stored.purpose == "reset_password"
    assert stored.used_at is None
    remaining = stored.expires_at - datetime.now(UTC)
    assert timedelta(minutes=59) < remaining <= timedelta(hours=1)

    # The old session is still valid before the reset happens.
    assert (await client.get("/api/auth/me")).status_code == 200

    short = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": "1234567"},
    )
    assert short.status_code == 422
    bad = await client.post(
        "/api/auth/reset-password",
        json={"token": "not-a-token", "new_password": NEW_PASSWORD},
    )
    assert bad.status_code == 422

    reset = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": NEW_PASSWORD},
    )
    assert reset.status_code == 200
    assert reset.json() == {"ok": True}
    replay = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": "AnotherPass789"},
    )
    assert replay.status_code == 422

    # Every session was deleted, so the old cookie no longer authenticates.
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (
        await db_session.scalar(select(UserSession.id).where(UserSession.user_id == user_id))
        is None
    )
    assert (await _login(client, email, PASSWORD)).status_code == 401
    assert (await _login(client, email, NEW_PASSWORD)).status_code == 200


async def test_change_password_validates_current_password(client: httpx.AsyncClient) -> None:
    email = _unique_email("change")
    await _register_verified(client, email)

    anonymous = await client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
    )
    assert anonymous.status_code == 401

    assert (await _login(client, email)).status_code == 200
    wrong = await client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPass123", "new_password": NEW_PASSWORD},
    )
    assert wrong.status_code == 400
    short = await client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": "1234567"},
    )
    assert short.status_code == 422

    changed = await client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
    )
    assert changed.status_code == 200
    assert changed.json() == {"ok": True}

    # The current session is preserved; the old password no longer works.
    assert (await client.get("/api/auth/me")).status_code == 200
    assert (await _login(client, email, PASSWORD)).status_code == 401
    assert (await _login(client, email, NEW_PASSWORD)).status_code == 200


async def test_email_tokens_enforce_purpose_and_expiry(
    client: httpx.AsyncClient, db_session: AsyncSession
) -> None:
    email = _unique_email("tokens")
    invite = await _create_invite(client)
    registered = await _register(client, email, invite["code"])
    verify_token = _token_from_url(registered["dev_verification_url"])

    # A verification token cannot be used to reset a password.
    wrong_purpose = await client.post(
        "/api/auth/reset-password",
        json={"token": verify_token, "new_password": NEW_PASSWORD},
    )
    assert wrong_purpose.status_code == 422

    # A reset token cannot be used to verify an email address.
    forgot = await client.post("/api/auth/forgot-password", json={"email": email})
    reset_token = _token_from_url(forgot.json()["dev_reset_url"])
    wrong_purpose_verify = await client.post("/api/auth/verify-email", json={"token": reset_token})
    assert wrong_purpose_verify.status_code == 422

    # Expired verification tokens are rejected.
    verify_row = await db_session.scalar(
        select(EmailToken).where(EmailToken.token_hash == hash_token(verify_token))
    )
    assert verify_row is not None
    verify_row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()
    expired_verify = await client.post("/api/auth/verify-email", json={"token": verify_token})
    assert expired_verify.status_code == 422

    # A fresh token still verifies the account.
    resent = await client.post("/api/auth/resend-verification", json={"email": email})
    fresh_token = _token_from_url(resent.json()["dev_verification_url"])
    assert (
        await client.post("/api/auth/verify-email", json={"token": fresh_token})
    ).status_code == 200

    # Expired reset tokens are rejected and leave the password unchanged.
    reset_row = await db_session.scalar(
        select(EmailToken).where(EmailToken.token_hash == hash_token(reset_token))
    )
    assert reset_row is not None
    reset_row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()
    expired_reset = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": NEW_PASSWORD},
    )
    assert expired_reset.status_code == 422
    assert (await _login(client, email, PASSWORD)).status_code == 200


async def test_admin_invites_and_user_management(
    client: httpx.AsyncClient, db_session: AsyncSession
) -> None:
    # Admin endpoints require the admin key.
    assert (await client.get("/api/admin/users")).status_code == 401
    assert (await client.get("/api/admin/invites")).status_code == 401
    assert (await client.post("/api/admin/invites")).status_code == 401
    wrong_admin = await client.get("/api/admin/users", headers={"X-Admin-Token": "wrong"})
    assert wrong_admin.status_code == 401

    # Create two invites and revoke one; revocation is idempotent.
    first = await _create_invite(client)
    second = await _create_invite(client)
    assert first["code"] != second["code"]
    listing = (
        await client.get("/api/admin/invites", headers=ADMIN_HEADERS, params={"limit": 100})
    ).json()
    assert listing["total"] >= len(listing["items"])
    ids = {item["id"] for item in listing["items"]}
    assert first["invite"]["id"] in ids
    assert second["invite"]["id"] in ids

    revoke_url = f"/api/admin/invites/{second['invite']['id']}"
    assert (await client.delete(revoke_url, headers=ADMIN_HEADERS)).status_code == 204
    assert (await client.delete(revoke_url, headers=ADMIN_HEADERS)).status_code == 204
    listing = (
        await client.get("/api/admin/invites", headers=ADMIN_HEADERS, params={"limit": 100})
    ).json()
    revoked_item = next(item for item in listing["items"] if item["id"] == second["invite"]["id"])
    assert revoked_item["status"] == "revoked"
    assert revoked_item["revoked_at"] is not None

    # Optional pagination is supported: total reflects all invites, items are limited.
    page = (
        await client.get(
            "/api/admin/invites",
            headers=ADMIN_HEADERS,
            params={"limit": 1, "offset": 0},
        )
    ).json()
    assert len(page["items"]) == 1
    assert page["total"] == listing["total"]

    revoked_registration = await client.post(
        "/api/auth/register",
        json={
            "email": _unique_email("revoked"),
            "password": PASSWORD,
            "display_name": "撤销码用户",
            "invite_code": second["code"],
        },
    )
    assert revoked_registration.status_code == 422

    # Register and verify a user with the first invite.
    email = _unique_email("adminuser")
    display_name = _unique_display_name("被管理用户")
    registered = await _register(client, email, first["code"], display_name=display_name)
    user_id = UUID(registered["user"]["id"])
    verify_token = _token_from_url(registered["dev_verification_url"])
    assert (
        await client.post("/api/auth/verify-email", json={"token": verify_token})
    ).status_code == 200

    # A used invite cannot be revoked.
    used_revoke = await client.delete(
        f"/api/admin/invites/{first['invite']['id']}", headers=ADMIN_HEADERS
    )
    assert used_revoke.status_code == 409

    # Add related rows so the SQL counts can be verified (rolled back at teardown).
    db_session.add_all(
        [
            Recipient(user_id=user_id, name="收礼人", relation="朋友", profile={}),
            Conversation(
                user_id=user_id,
                title="测试对话",
                stage="empty",
                profile={},
                profile_fields=[],
                missing=[],
                suggestions=[],
                follow_up_count=0,
                coach={},
            ),
            UserLlmConfig(
                user_id=user_id,
                display_name="我的模型",
                base_url="https://llm.example/v1",
                api_key="sk-test",
                model="test-model",
            ),
            UserSearchConfig(
                user_id=user_id,
                provider="tavily",
                display_name="我的搜索",
                api_key="tvly-test",
            ),
        ]
    )
    await db_session.commit()

    listed = await client.get(
        "/api/admin/users",
        headers=ADMIN_HEADERS,
        params={"q": email, "limit": 10, "offset": 0},
    )
    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert body["total"] == 1
    item = body["items"][0]
    assert item["id"] == str(user_id)
    assert item["email"] == email
    assert item["display_name"] == display_name
    assert item["email_verified_at"] is not None
    assert item["is_disabled"] is False
    assert item["platform_llm_enabled"] is False
    assert item["platform_search_enabled"] is False
    assert item["conversation_count"] == 1
    assert item["recipient_count"] == 1
    assert item["llm_config_count"] == 1
    assert item["search_config_count"] == 1

    # q also matches display_name, and offset skips the only match.
    by_name = await client.get(
        "/api/admin/users", headers=ADMIN_HEADERS, params={"q": display_name}
    )
    assert any(row["id"] == str(user_id) for row in by_name.json()["items"])
    beyond = await client.get(
        "/api/admin/users", headers=ADMIN_HEADERS, params={"q": email, "offset": 1}
    )
    assert beyond.json()["total"] == 1
    assert beyond.json()["items"] == []

    # Email/password cannot be changed through the admin user endpoint.
    forbidden = await client.patch(
        f"/api/admin/users/{user_id}",
        headers=ADMIN_HEADERS,
        json={"email": "hacked@example.test"},
    )
    assert forbidden.status_code == 422

    granted = await client.patch(
        f"/api/admin/users/{user_id}",
        headers=ADMIN_HEADERS,
        json={"platform_llm_enabled": True, "platform_search_enabled": True},
    )
    assert granted.status_code == 200
    granted_body = granted.json()
    assert granted_body["platform_llm_enabled"] is True
    assert granted_body["platform_search_enabled"] is True
    assert granted_body["conversation_count"] == 1
    assert granted_body["email"] == email

    # Disabling deletes sessions: the cookie becomes a 401 and login is a 403.
    assert (await _login(client, email)).status_code == 200
    assert (await client.get("/api/auth/me")).status_code == 200
    disabled = await client.patch(
        f"/api/admin/users/{user_id}",
        headers=ADMIN_HEADERS,
        json={"is_disabled": True},
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_disabled"] is True
    assert (
        await db_session.scalar(select(UserSession.id).where(UserSession.user_id == user_id))
        is None
    )
    assert (await client.get("/api/auth/me")).status_code == 401
    blocked_login = await _login(client, email)
    assert blocked_login.status_code == 403

    # Disabling keeps all of the user's data.
    for model in (Conversation, Recipient, UserLlmConfig, UserSearchConfig):
        count = await db_session.scalar(
            select(func.count()).select_from(model).where(model.user_id == user_id)
        )
        assert count == 1

    # Re-enabling allows login again.
    enabled = await client.patch(
        f"/api/admin/users/{user_id}",
        headers=ADMIN_HEADERS,
        json={"is_disabled": False},
    )
    assert enabled.status_code == 200
    assert enabled.json()["is_disabled"] is False
    assert (await _login(client, email)).status_code == 200

    missing = await client.patch(
        f"/api/admin/users/{uuid4()}",
        headers=ADMIN_HEADERS,
        json={"is_disabled": True},
    )
    assert missing.status_code == 404
