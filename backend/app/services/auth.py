import logging
import secrets
import time
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import generate_token, hash_password, hash_token, verify_password
from app.db.models import (
    Conversation,
    EmailToken,
    InviteCode,
    Recipient,
    User,
    UserLlmConfig,
    UserSearchConfig,
    UserSession,
)
from app.schemas.auth import (
    ChangePasswordIn,
    EmailIn,
    ForgotPasswordOut,
    InviteCreatedOut,
    InviteListOut,
    InviteOut,
    InviteStatus,
    LoginIn,
    OkOut,
    RegisterIn,
    RegisterOut,
    ResendVerificationOut,
    ResetPasswordIn,
)
from app.schemas.user import AdminUserListOut, AdminUserOut, AdminUserUpdate, UserOut

logger = logging.getLogger(__name__)

VERIFY_EMAIL_PURPOSE = "verify_email"
RESET_PASSWORD_PURPOSE = "reset_password"
VERIFY_TOKEN_TTL = timedelta(hours=24)
RESET_TOKEN_TTL = timedelta(hours=1)

INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
INVITE_RANDOM_LENGTH = 8
INVITE_PREFIX_LENGTH = 9  # "GIFT-XXXX"
_INVITE_GENERATION_ATTEMPTS = 5

# Best-effort in-process throttle. It is per worker (not shared across replicas),
# which is enough for the first version; move to Redis/rate-limit middleware later.
LOGIN_FAILURE_LIMIT = 10
LOGIN_FAILURE_WINDOW_SECONDS = 300
FORGOT_PASSWORD_COOLDOWN_SECONDS = 60
_login_failures: dict[str, list[float]] = {}
_forgot_last_sent: dict[str, float] = {}


def _recent_login_failures(email: str) -> list[float]:
    now = time.monotonic()
    recent = [
        stamp
        for stamp in _login_failures.get(email, [])
        if now - stamp < LOGIN_FAILURE_WINDOW_SECONDS
    ]
    if recent:
        _login_failures[email] = recent
    else:
        _login_failures.pop(email, None)
    return recent


def is_login_rate_limited(email: str) -> bool:
    return len(_recent_login_failures(email)) >= LOGIN_FAILURE_LIMIT


def record_login_failure(email: str) -> None:
    recent = _recent_login_failures(email)
    recent.append(time.monotonic())
    _login_failures[email] = recent


def clear_login_failures(email: str) -> None:
    _login_failures.pop(email, None)


def _forgot_password_allowed(email: str) -> bool:
    now = time.monotonic()
    last = _forgot_last_sent.get(email)
    if last is not None and now - last < FORGOT_PASSWORD_COOLDOWN_SECONDS:
        return False
    _forgot_last_sent[email] = now
    if len(_forgot_last_sent) > 10_000:
        _forgot_last_sent.clear()
        _forgot_last_sent[email] = now
    return True


def generate_invite_code() -> str:
    """Return a one-time code like ``GIFT-ABCD-EFGH`` using 40 bits of randomness."""
    random_part = "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_RANDOM_LENGTH))
    return f"GIFT-{random_part[:4]}-{random_part[4:]}"


def invite_code_prefix(code: str) -> str:
    """Return the non-secret display prefix stored alongside the hash."""
    return code[:INVITE_PREFIX_LENGTH]


def build_verification_url(settings: Settings, token: str) -> str:
    return f"{settings.frontend_url.rstrip('/')}/verify-email?token={token}"


def build_reset_url(settings: Settings, token: str) -> str:
    return f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"


def _new_email_token(
    user_id: UUID, purpose: str, ttl: timedelta, now: datetime
) -> tuple[str, EmailToken]:
    raw_token = generate_token()
    stored = EmailToken(
        user_id=user_id,
        purpose=purpose,
        token_hash=hash_token(raw_token),
        expires_at=now + ttl,
    )
    return raw_token, stored


async def register(session: AsyncSession, settings: Settings, payload: RegisterIn) -> RegisterOut:
    """Create an unverified user and atomically consume one invite code."""
    email = payload.email
    existing = await session.scalar(select(User.id).where(User.email == email))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="该邮箱已注册")

    # Lock the invite row so two concurrent registrations cannot consume the same code.
    invite = await session.scalar(
        select(InviteCode)
        .where(InviteCode.code_hash == hash_token(payload.invite_code))
        .with_for_update()
    )
    if invite is None or invite.used_at is not None or invite.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="邀请码无效、已使用或已撤销",
        )

    now = datetime.now(UTC)
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        display_name=payload.display_name,
        email_verified_at=None,
        is_disabled=False,
    )
    session.add(user)
    try:
        await session.flush()
        invite.used_at = now
        invite.used_by_user_id = user.id
        raw_token, email_token = _new_email_token(
            user.id, VERIFY_EMAIL_PURPOSE, VERIFY_TOKEN_TTL, now
        )
        session.add(email_token)
        await session.commit()
    except IntegrityError as exc:
        # Unique email raced with another registration; roll back so the invite stays unused.
        await session.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="该邮箱已注册") from exc

    dev_url = build_verification_url(settings, raw_token) if settings.email_dev_mode else None
    if dev_url is not None:
        logger.info("邮箱验证链接（%s）：%s", email, dev_url)
    else:
        logger.info("已为 %s 生成邮箱验证令牌（生产模式不返回链接）", email)
    return RegisterOut(user=UserOut.model_validate(user), dev_verification_url=dev_url)


async def login(session: AsyncSession, settings: Settings, payload: LoginIn) -> tuple[User, str]:
    """Verify credentials, create a session, and return the user plus raw session token."""
    if is_login_rate_limited(payload.email):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="登录尝试过于频繁，请稍后再试",
        )
    user = await session.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        record_login_failure(payload.email)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="邮箱或密码错误")
    if user.is_disabled:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="账号已被管理员禁用")
    if user.email_verified_at is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="邮箱尚未验证，请先完成邮箱验证"
        )

    clear_login_failures(payload.email)
    now = datetime.now(UTC)
    await session.execute(
        delete(UserSession).where(UserSession.user_id == user.id, UserSession.expires_at <= now)
    )
    raw_token = generate_token()
    session.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(days=settings.session_expire_days),
        )
    )
    await session.commit()
    return user, raw_token


async def logout(session: AsyncSession, token: str | None) -> None:
    """Delete the session matching ``token``; a missing token is a no-op."""
    if not token:
        return
    await session.execute(delete(UserSession).where(UserSession.token_hash == hash_token(token)))
    await session.commit()


async def verify_email(session: AsyncSession, token: str) -> None:
    now = datetime.now(UTC)
    stored = await session.scalar(
        select(EmailToken)
        .where(
            EmailToken.token_hash == hash_token(token),
            EmailToken.purpose == VERIFY_EMAIL_PURPOSE,
            EmailToken.used_at.is_(None),
            EmailToken.expires_at > now,
        )
        .with_for_update()
    )
    if stored is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="验证链接无效或已过期"
        )
    user = await session.get(User, stored.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="验证链接无效或已过期"
        )
    if user.email_verified_at is None:
        user.email_verified_at = now
    stored.used_at = now
    await session.commit()


async def resend_verification(
    session: AsyncSession, settings: Settings, payload: EmailIn
) -> ResendVerificationOut:
    """Issue a new verification link without revealing whether the account exists."""
    user = await session.scalar(select(User).where(User.email == payload.email))
    if user is None or user.is_disabled or user.email_verified_at is not None:
        return ResendVerificationOut(ok=True, dev_verification_url=None)

    now = datetime.now(UTC)
    raw_token, email_token = _new_email_token(user.id, VERIFY_EMAIL_PURPOSE, VERIFY_TOKEN_TTL, now)
    session.add(email_token)
    await session.commit()

    dev_url = build_verification_url(settings, raw_token) if settings.email_dev_mode else None
    if dev_url is not None:
        logger.info("重新发送邮箱验证链接（%s）：%s", payload.email, dev_url)
    else:
        logger.info("已为 %s 重新生成邮箱验证令牌（生产模式不返回链接）", payload.email)
    return ResendVerificationOut(ok=True, dev_verification_url=dev_url)


async def forgot_password(
    session: AsyncSession, settings: Settings, payload: EmailIn
) -> ForgotPasswordOut:
    """Issue a reset link without revealing whether the account exists."""
    if not _forgot_password_allowed(payload.email):
        return ForgotPasswordOut(ok=True, dev_reset_url=None)
    user = await session.scalar(select(User).where(User.email == payload.email))
    if user is None:
        return ForgotPasswordOut(ok=True, dev_reset_url=None)

    now = datetime.now(UTC)
    raw_token, email_token = _new_email_token(user.id, RESET_PASSWORD_PURPOSE, RESET_TOKEN_TTL, now)
    session.add(email_token)
    await session.commit()

    dev_url = build_reset_url(settings, raw_token) if settings.email_dev_mode else None
    if dev_url is not None:
        logger.info("密码重置链接（%s）：%s", payload.email, dev_url)
    else:
        logger.info("已为 %s 生成密码重置令牌（生产模式不返回链接）", payload.email)
    return ForgotPasswordOut(ok=True, dev_reset_url=dev_url)


async def reset_password(session: AsyncSession, payload: ResetPasswordIn) -> OkOut:
    now = datetime.now(UTC)
    stored = await session.scalar(
        select(EmailToken)
        .where(
            EmailToken.token_hash == hash_token(payload.token),
            EmailToken.purpose == RESET_PASSWORD_PURPOSE,
            EmailToken.used_at.is_(None),
            EmailToken.expires_at > now,
        )
        .with_for_update()
    )
    if stored is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="重置链接无效或已过期"
        )
    user = await session.get(User, stored.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="重置链接无效或已过期"
        )

    user.password_hash = hash_password(payload.new_password)
    stored.used_at = now
    # Invalidate every existing login for this account.
    await session.execute(delete(UserSession).where(UserSession.user_id == user.id))
    await session.commit()
    return OkOut()


async def change_password(
    session: AsyncSession,
    user: User,
    payload: ChangePasswordIn,
) -> OkOut:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="当前密码不正确")
    user.password_hash = hash_password(payload.new_password)
    await session.commit()
    return OkOut()


async def update_profile(session: AsyncSession, user: User, display_name: str) -> User:
    user.display_name = display_name.strip()
    await session.commit()
    return user


def _admin_user_out(
    user: User,
    *,
    conversation_count: int,
    recipient_count: int,
    llm_config_count: int,
    search_config_count: int,
) -> AdminUserOut:
    return AdminUserOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        email_verified_at=user.email_verified_at,
        is_disabled=user.is_disabled,
        platform_llm_enabled=user.platform_llm_enabled,
        platform_search_enabled=user.platform_search_enabled,
        created_at=user.created_at,
        conversation_count=conversation_count,
        recipient_count=recipient_count,
        llm_config_count=llm_config_count,
        search_config_count=search_config_count,
    )


async def list_users(
    session: AsyncSession,
    *,
    limit: int = 20,
    offset: int = 0,
    query: str | None = None,
) -> AdminUserListOut:
    """List users with per-user resource counts in one SQL query (no N+1)."""
    conversation_count = (
        select(func.count(Conversation.id))
        .where(Conversation.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("conversation_count")
    )
    recipient_count = (
        select(func.count(Recipient.id))
        .where(Recipient.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("recipient_count")
    )
    llm_config_count = (
        select(func.count(UserLlmConfig.id))
        .where(UserLlmConfig.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("llm_config_count")
    )
    search_config_count = (
        select(func.count(UserSearchConfig.id))
        .where(UserSearchConfig.user_id == User.id)
        .correlate(User)
        .scalar_subquery()
        .label("search_config_count")
    )

    statement = select(
        User, conversation_count, recipient_count, llm_config_count, search_config_count
    )
    count_statement = select(func.count(User.id))
    if query and query.strip():
        pattern = f"%{query.strip()}%"
        condition = or_(User.email.ilike(pattern), User.display_name.ilike(pattern))
        statement = statement.where(condition)
        count_statement = count_statement.where(condition)

    total = int(await session.scalar(count_statement) or 0)
    rows = (
        await session.execute(
            statement.order_by(User.created_at.desc(), User.email).limit(limit).offset(offset)
        )
    ).all()
    items = [
        _admin_user_out(
            row[0],
            conversation_count=int(row[1] or 0),
            recipient_count=int(row[2] or 0),
            llm_config_count=int(row[3] or 0),
            search_config_count=int(row[4] or 0),
        )
        for row in rows
    ]
    return AdminUserListOut(items=items, total=total)


async def _count_user_resources(session: AsyncSession, user_id: UUID) -> dict[str, int]:
    conversation_count = int(
        await session.scalar(
            select(func.count(Conversation.id)).where(Conversation.user_id == user_id)
        )
        or 0
    )
    recipient_count = int(
        await session.scalar(select(func.count(Recipient.id)).where(Recipient.user_id == user_id))
        or 0
    )
    llm_config_count = int(
        await session.scalar(
            select(func.count(UserLlmConfig.id)).where(UserLlmConfig.user_id == user_id)
        )
        or 0
    )
    search_config_count = int(
        await session.scalar(
            select(func.count(UserSearchConfig.id)).where(UserSearchConfig.user_id == user_id)
        )
        or 0
    )
    return {
        "conversation_count": conversation_count,
        "recipient_count": recipient_count,
        "llm_config_count": llm_config_count,
        "search_config_count": search_config_count,
    }


async def update_user(
    session: AsyncSession, user_id: UUID, payload: AdminUserUpdate
) -> AdminUserOut:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")

    updates = payload.model_dump(exclude_none=True)
    if "is_disabled" in updates:
        user.is_disabled = bool(updates["is_disabled"])
    if "platform_llm_enabled" in updates:
        user.platform_llm_enabled = bool(updates["platform_llm_enabled"])
    if "platform_search_enabled" in updates:
        user.platform_search_enabled = bool(updates["platform_search_enabled"])
    if updates.get("is_disabled") is True:
        # Disabling removes every login session but keeps all user data.
        await session.execute(delete(UserSession).where(UserSession.user_id == user.id))
    await session.commit()

    counts = await _count_user_resources(session, user.id)
    return _admin_user_out(user, **counts)


def invite_to_out(invite: InviteCode, used_by_email: str | None = None) -> InviteOut:
    if invite.revoked_at is not None:
        invite_status: InviteStatus = "revoked"
    elif invite.used_at is not None:
        invite_status = "used"
    else:
        invite_status = "unused"
    return InviteOut(
        id=invite.id,
        code_prefix=invite.code_prefix,
        created_at=invite.created_at,
        used_at=invite.used_at,
        used_by_user_id=invite.used_by_user_id,
        used_by_email=used_by_email,
        revoked_at=invite.revoked_at,
        status=invite_status,
    )


async def list_invites(session: AsyncSession, *, limit: int = 20, offset: int = 0) -> InviteListOut:
    total = int(await session.scalar(select(func.count(InviteCode.id))) or 0)
    rows = (
        await session.execute(
            select(InviteCode, User.email)
            .outerjoin(User, User.id == InviteCode.used_by_user_id)
            .order_by(InviteCode.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()
    items = [invite_to_out(invite, used_by_email) for invite, used_by_email in rows]
    return InviteListOut(items=items, total=total)


async def create_invite(session: AsyncSession) -> InviteCreatedOut:
    for _ in range(_INVITE_GENERATION_ATTEMPTS):
        code = generate_invite_code()
        code_hash = hash_token(code)
        existing = await session.scalar(
            select(InviteCode.id).where(InviteCode.code_hash == code_hash)
        )
        if existing is not None:
            continue
        invite = InviteCode(code_hash=code_hash, code_prefix=invite_code_prefix(code))
        session.add(invite)
        await session.commit()
        return InviteCreatedOut(invite=invite_to_out(invite), code=code)
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="生成邀请码失败，请重试"
    )


async def revoke_invite(session: AsyncSession, invite_id: UUID) -> None:
    invite = await session.scalar(
        select(InviteCode).where(InviteCode.id == invite_id).with_for_update()
    )
    if invite is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="邀请码不存在")
    if invite.used_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="邀请码已被使用，不能撤销")
    if invite.revoked_at is not None:
        return
    invite.revoked_at = datetime.now(UTC)
    await session.commit()
