from __future__ import annotations

import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from src.config import settings


def _get_key_bytes() -> bytes:
    hex_key = settings.aes_encryption_key or ("0" * 64)
    return bytes.fromhex(hex_key)


def encrypt_token(plain_text: str) -> str:
    """Encrypt a string using AES-256-GCM matching NestJS format: iv:authTag:ciphertext (Base64)."""
    key = _get_key_bytes()
    iv = os.urandom(16)
    aesgcm = AESGCM(key)
    ct_with_tag = aesgcm.encrypt(iv, plain_text.encode("utf-8"), None)
    # cryptography appends the 16-byte GCM auth tag at the end of ciphertext
    ciphertext, auth_tag = ct_with_tag[:-16], ct_with_tag[-16:]
    return (
        f"{base64.b64encode(iv).decode('ascii')}:"
        f"{base64.b64encode(auth_tag).decode('ascii')}:"
        f"{base64.b64encode(ciphertext).decode('ascii')}"
    )


def decrypt_token(encrypted_data: str) -> str:
    """Decrypt an AES-256-GCM string created by NestJS or encrypt_token."""
    iv_b64, auth_tag_b64, ct_b64 = encrypted_data.split(":")
    key = _get_key_bytes()
    iv = base64.b64decode(iv_b64)
    auth_tag = base64.b64decode(auth_tag_b64)
    ciphertext = base64.b64decode(ct_b64)
    aesgcm = AESGCM(key)
    plain = aesgcm.decrypt(iv, ciphertext + auth_tag, None)
    return plain.decode("utf-8")
