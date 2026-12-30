"""One look for everyone. Spec: docs/specs/branding.md."""

from __future__ import annotations

import base64
import binascii
import struct
import zlib
from typing import Annotated

from pydantic import AfterValidator, Field, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from src.platform.settings.store import load_value, save_value
from src.schemas import CamelModel

BRANDING_KEY = "branding"

# --background of the light theme in frontend/src/index.css
PAGE = (0xF8, 0xFA, 0xFC)
# A highlighted menu item has this much of the main colour behind text in the main colour
TINT = 0.1
MIN_CONTRAST = 4.5

PNG_PREFIX = "data:image/png;base64,"
PNG_START = b"\x89PNG\r\n\x1a\n"
MAX_LOGO_BYTES = 200 * 1024
LOGO_SIDE = range(64, 1024 + 1)

Rgb = tuple[float, float, float]


def _luminance(color: Rgb) -> float:
    """Relative luminance of WCAG 2.2."""
    red, green, blue = (
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in (channel / 255 for channel in color)
    )
    return float(0.2126 * red + 0.7152 * green + 0.0722 * blue)


def _readable(color: str) -> str:
    red, green, blue = bytes.fromhex(color[1:])
    text = (red, green, blue)
    tinted = tuple(c * TINT + p * (1 - TINT) for c, p in zip(text, PAGE, strict=True))
    behind = _luminance((tinted[0], tinted[1], tinted[2]))
    contrast = (behind + 0.05) / (_luminance(text) + 0.05)
    if contrast < MIN_CONTRAST:
        raise ValueError(
            f"The colour is too light to read. Its contrast is {contrast:.1f} and must be "
            f"at least {MIN_CONTRAST}"
        )
    return color


def _is_complete(image: bytes) -> bool:
    """Every part of the PNG file is there and matches its checksum."""
    kinds = []
    at = len(PNG_START)
    while at < len(image) and b"IEND" not in kinds:
        try:
            (length,) = struct.unpack_from(">I", image, at)
            (checksum,) = struct.unpack_from(">I", image, at + 8 + length)
        except struct.error:
            return False
        part = image[at + 4 : at + 8 + length]
        if zlib.crc32(part) != checksum:
            return False
        kinds.append(part[:4])
        at += length + 12
    return b"IDAT" in kinds and b"IEND" in kinds


def _square_png(logo: str) -> str:
    try:
        if not logo.startswith(PNG_PREFIX):
            raise ValueError
        image = base64.b64decode(logo.removeprefix(PNG_PREFIX), validate=True)
        if not image.startswith(PNG_START):
            raise ValueError
        kind, width, height = struct.unpack_from(">4sII", image, 12)
        if kind != b"IHDR":
            raise ValueError
    except (binascii.Error, struct.error, ValueError):
        raise ValueError("The icon must be a PNG file") from None
    if len(image) > MAX_LOGO_BYTES:
        raise ValueError("The icon must be 200 KB or smaller")
    if width != height:
        raise ValueError("The icon must be square")
    if width not in LOGO_SIDE:
        raise ValueError("The icon must be 64 to 1024 pixels wide")
    if not _is_complete(image):
        raise ValueError("The icon file is damaged. Export it again")
    return logo


def _text(least: int, most: int) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=least, max_length=most)


class Branding(CamelModel):
    app_name: Annotated[str, _text(1, 40)] = "Qyntra"
    tagline: Annotated[str, _text(0, 80)] = "Engineering Quality with Intelligence."
    primary_color: Annotated[
        str, Field(pattern=r"^#[0-9a-f]{6}$"), AfterValidator(_readable)
    ] = "#7c3aed"
    logo: Annotated[str, AfterValidator(_square_png)] | None = None


async def get_branding(db: AsyncSession) -> Branding:
    return Branding.model_validate(await load_value(db, BRANDING_KEY) or {})


async def replace_branding(db: AsyncSession, branding: Branding, user_id: str) -> Branding:
    value = branding.model_dump(by_alias=True)
    await save_value(db, BRANDING_KEY, value, user_id, "Name, icon and colour of the app")
    await db.commit()
    return branding
