import base64
import hashlib
import hmac
import secrets
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings

_PASSWORD_PREFIX = "scrypt"
_SECRET_PREFIX = "enc:v1:"


def hash_password(password: str) -> str:
    """Hash a password with scrypt using a per-password random salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return "$".join(
        (
            _PASSWORD_PREFIX,
            "16384",
            "8",
            "1",
            base64.urlsafe_b64encode(salt).decode("ascii"),
            base64.urlsafe_b64encode(digest).decode("ascii"),
        )
    )


def verify_password(password: str, encoded: str) -> bool:
    try:
        prefix, n_raw, r_raw, p_raw, salt_raw, digest_raw = encoded.split("$")
        if prefix != _PASSWORD_PREFIX:
            return False
        salt = base64.urlsafe_b64decode(salt_raw.encode("ascii"))
        expected = base64.urlsafe_b64decode(digest_raw.encode("ascii"))
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_raw),
            r=int(r_raw),
            p=int(p_raw),
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


@lru_cache
def _fernet() -> Fernet:
    key = hashlib.sha256(get_settings().app_secret_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt_secret(value: str) -> str:
    if not value:
        return ""
    if value.startswith(_SECRET_PREFIX):
        try:
            _fernet().decrypt(value[len(_SECRET_PREFIX) :].encode("ascii"))
            return value
        except (InvalidToken, ValueError):
            pass
    token = _fernet().encrypt(value.encode("utf-8")).decode("ascii")
    return f"{_SECRET_PREFIX}{token}"


def decrypt_secret(value: str) -> str:
    """Decrypt stored secrets while tolerating legacy plaintext rows."""
    if not value:
        return ""
    if not value.startswith(_SECRET_PREFIX):
        return value
    try:
        return _fernet().decrypt(value[len(_SECRET_PREFIX) :].encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return ""
