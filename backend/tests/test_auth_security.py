import re

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.security import generate_token, hash_password, hash_token, verify_password
from app.schemas.auth import RegisterIn
from app.services.auth import (
    LOGIN_FAILURE_LIMIT,
    build_reset_url,
    build_verification_url,
    clear_login_failures,
    generate_invite_code,
    invite_code_prefix,
    is_login_rate_limited,
    record_login_failure,
)


def test_password_hash_roundtrip_and_salting() -> None:
    first = hash_password("correct horse battery staple")
    second = hash_password("correct horse battery staple")

    assert first != second
    assert first.startswith("scrypt$")
    assert verify_password("correct horse battery staple", first)
    assert verify_password("correct horse battery staple", second)
    assert not verify_password("wrong password", first)
    assert "correct horse" not in first


def test_password_hash_accepts_long_unicode_passwords() -> None:
    password = "礼物" * 60 + "x" * 40
    encoded = hash_password(password)

    assert verify_password(password, encoded)
    assert not verify_password(password[:-1], encoded)


@pytest.mark.parametrize(
    "encoded",
    ["", "plain-text", "bcrypt$1$2$3$4$5", "scrypt$bad$data"],
)
def test_verify_password_rejects_malformed_hashes(encoded: str) -> None:
    assert verify_password("anything", encoded) is False


def test_generated_tokens_are_random_and_url_safe() -> None:
    tokens = {generate_token() for _ in range(20)}

    assert len(tokens) == 20
    assert all(len(token) >= 32 for token in tokens)
    assert all(re.fullmatch(r"[A-Za-z0-9_-]+", token) for token in tokens)


def test_hash_token_is_sha256_hex_and_deterministic() -> None:
    token = generate_token()
    digest = hash_token(token)

    assert digest == hash_token(token)
    assert len(digest) == 64
    assert re.fullmatch(r"[0-9a-f]{64}", digest)
    assert digest != token
    assert hash_token(token + "x") != digest


def test_invite_codes_use_readable_format_and_high_entropy() -> None:
    codes = {generate_invite_code() for _ in range(50)}

    assert len(codes) == 50
    assert all(re.fullmatch(r"GIFT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}", code) for code in codes)
    assert all(invite_code_prefix(code) == code[:9] for code in codes)
    assert all(invite_code_prefix(code) != code for code in codes)
    assert all(hash_token(code) != code for code in codes)


def test_dev_links_point_at_frontend_routes() -> None:
    settings = Settings(frontend_url="https://gift.example/", email_dev_mode=True)

    assert build_verification_url(settings, "abc") == "https://gift.example/verify-email?token=abc"
    assert build_reset_url(settings, "abc") == "https://gift.example/reset-password?token=abc"


def test_register_schema_normalizes_email_display_name_and_invite_code() -> None:
    payload = RegisterIn(
        email="  Owner@Example.COM ",
        password="12345678",
        display_name="  小礼  ",
        invite_code=" gift-abcd-efgh ",
    )

    assert payload.email == "owner@example.com"
    assert payload.display_name == "小礼"
    assert payload.invite_code == "GIFT-ABCD-EFGH"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("email", "not-an-email"),
        ("email", "a@b"),
        ("password", "1234567"),
        ("password", " " * 8),
        ("display_name", "   "),
        ("invite_code", "   "),
    ],
)
def test_register_schema_rejects_invalid_input(field: str, value: str) -> None:
    data = {
        "email": "user@example.com",
        "password": "12345678",
        "display_name": "用户",
        "invite_code": "GIFT-ABCD-EFGH",
    }
    data[field] = value

    with pytest.raises(ValidationError):
        RegisterIn(**data)


def test_register_schema_rejects_overlong_password() -> None:
    with pytest.raises(ValidationError):
        RegisterIn(
            email="user@example.com",
            password="x" * 129,
            display_name="用户",
            invite_code="GIFT-ABCD-EFGH",
        )


def test_login_rate_limit_locks_after_repeated_failures() -> None:
    email = "rate-limit@example.test"
    clear_login_failures(email)
    try:
        for _ in range(LOGIN_FAILURE_LIMIT - 1):
            record_login_failure(email)
        assert not is_login_rate_limited(email)
        record_login_failure(email)
        assert is_login_rate_limited(email)
    finally:
        clear_login_failures(email)
    assert not is_login_rate_limited(email)
