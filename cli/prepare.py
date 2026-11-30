# Copyright (C) 2026 Saaim Sohail; SPDX-License-Identifier: GPL-3.0-only
"""Optional local photo preparation backend (Pillow)."""
from io import BytesIO
from pathlib import Path
import math


def prepare(source, output, max_kb, width, height):
    from PIL import Image, ImageOps
    if not 5 <= max_kb <= 25000 or bool(width) != bool(height):
        raise ValueError("Use 5–25000 KB and either both dimensions or neither.")
    if width and not (1 <= width <= 6000 and 1 <= height <= 6000 and width * height <= 24_000_000):
        raise ValueError("Dimensions exceed the workspace limits.")
    target = Path(output).expanduser()
    codec = {".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP"}.get(target.suffix.lower())
    if not codec:
        raise ValueError("Output filename must end in .jpg, .jpeg or .webp.")
    with Image.open(source) as raw:
        if raw.width * raw.height > 40_000_000:
            raise ValueError("Input image exceeds 40 megapixels.")
        oriented = ImageOps.exif_transpose(raw).convert("RGBA")
    matte = Image.new("RGBA", oriented.size, "white")
    matte.alpha_composite(oriented)
    original = matte.convert("RGB")
    exact = bool(width)
    if exact:
        image = ImageOps.pad(original, (width, height), color="white", method=Image.Resampling.LANCZOS)
    else:
        image = original.copy()
        image.thumbnail((6000, 6000), Image.Resampling.LANCZOS)
        if image.width * image.height > 24_000_000:
            scale = math.sqrt(24_000_000 / (image.width * image.height))
            image = image.resize((max(1, int(image.width * scale)), max(1, int(image.height * scale))), Image.Resampling.LANCZOS)
    limit = max_kb * 1000
    for _ in range(1 if exact else 12):
        smallest = float("inf")
        for quality in ([94, 86, 78, 70, 62, 54, 40, 28, 16, 6] if exact else [94, 86, 78, 70, 62, 54]):
            stream = BytesIO()
            image.save(stream, format=codec, quality=quality)
            data = stream.getvalue()
            smallest = min(smallest, len(data))
            if len(data) <= limit:
                with Image.open(BytesIO(data)) as check:
                    check.load()
                    if check.size != image.size or check.format != codec:
                        raise ValueError("Output verification failed.")
                with target.open("xb") as handle:
                    handle.write(data)
                return {"name": target.name, "bytes": len(data), "width": image.width, "height": image.height, "format": codec}
        if exact or image.size == (1, 1):
            break
        scale = max(.35, min(.85, .92 * math.sqrt(limit / smallest)))
        image = image.resize((max(1, int(image.width * scale)), max(1, int(image.height * scale))), Image.Resampling.LANCZOS)
    raise ValueError("Could not meet the requested size limit.")
