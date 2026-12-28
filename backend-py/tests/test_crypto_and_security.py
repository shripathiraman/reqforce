from __future__ import annotations

from unittest.mock import patch

from src.identity.crypto import decrypt_token, encrypt_token
from src.identity.security import (
    create_jwt_token,
    decode_jwt_token,
    hash_password,
    verify_password,
)


def test_password_hash_roundtrip() -> None:
    hashed = hash_password("StrongPass123!")
    assert hashed != "StrongPass123!"
    assert verify_password("StrongPass123!", hashed) is True
    assert verify_password("WrongPass", hashed) is False


def test_jwt_roundtrip() -> None:
    token = create_jwt_token({"sub": "user-1", "role": "admin"}, expires_in_seconds=60)
    payload = decode_jwt_token(token)
    assert payload["sub"] == "user-1"
    assert payload["role"] == "admin"


def test_aes_gcm_roundtrip() -> None:
    test_key = "ab" * 32
    with patch("src.identity.crypto.settings.aes_encryption_key", test_key):
        encrypted = encrypt_token("jira-secret-token-xyz")
        assert len(encrypted.split(":")) == 3
        assert decrypt_token(encrypted) == "jira-secret-token-xyz"
