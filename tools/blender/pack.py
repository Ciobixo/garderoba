"""Turns the renders into the small files the app loads.

Run: blender --background --python pack.py -- RENDER_DIR DOCS_DIR
A .drape file is gzip with: x, y, width, height (uint16, in a 1080 x 1440 image), then one
plane per value: pattern u and v (uint16), light, alpha and back piece (uint8). Rows are
stored as differences from the pixel to the left, which compresses much better.
"""
import gzip
import sys
from pathlib import Path

import bpy
import numpy as np

LIGHT_CONTRAST = 0.7
MAX_LIGHT = 4
UNITS = 32768
# Arms are separated from the body by a line from (x, y) to (x, y), in canvas units.
ARM_LINE = ((0.092, 0.3), (0.112, 0.5))

renders, docs = (Path(p) for p in sys.argv[sys.argv.index("--") + 1:])


def load(path):
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, 4)[::-1].copy()


def save_webp(pixels, path):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(path.stem, width, height, alpha=True)
    image.alpha_mode = "STRAIGHT"
    image.pixels.foreach_set(pixels[::-1].ravel())
    image.file_format = "WEBP"
    image.filepath_raw = str(path)
    image.save(quality=92)


def spread(values, known, steps):
    """Grows known pixels outwards, so soft edges also know their pattern position."""
    for _ in range(steps):
        for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
            new = np.roll(known, shift, axis) & ~known
            values[new] = np.roll(values, shift, axis)[new]
            known = known | new
    return values


def differences(plane):
    result = plane.copy()
    result[:, 1:] = plane[:, 1:] - plane[:, :-1]
    return result.tobytes()


def pack(name):
    light, pattern = load(renders / f"{name}-light.exr"), load(renders / f"{name}-pattern.exr")
    alpha = light[..., 3]
    pattern = spread(pattern, pattern[..., 3] > 0.5, 6)
    solid = alpha > 0.9
    gray = light[..., :3].mean(-1) / np.maximum(alpha, 1e-3)
    gray = gray * (np.maximum(gray, 1e-3) / np.median(gray[solid])) ** LIGHT_CONTRAST
    gray /= np.median(gray[solid])

    rows, columns = np.nonzero(alpha > 0.01)
    y0, y1, x0, x1 = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
    area = (slice(y0, y1), slice(x0, x1))
    visible = alpha[area] > 0.004
    position = lambda values: np.where(visible, np.clip(values[area], 0, 1) * UNITS, 0).astype("<u2")
    byte = lambda values: np.where(visible, np.clip(np.round(values[area]), 0, 255), 0).astype(np.uint8)
    data = b"".join([
        np.array([x0, y0, x1 - x0, y1 - y0], "<u2").tobytes(),
        differences(position(pattern[..., 0])),
        differences(position(pattern[..., 1])),
        differences(byte(np.sqrt(gray / MAX_LIGHT) * 255)),
        differences(byte(alpha * 255)),
        differences(byte((pattern[..., 2] > 0.5) * 1.0)),
    ])
    path = docs / "drape" / f"{name}.drape"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(gzip.compress(data, 9, mtime=0))
    print(f"RESULT {name}: {x1 - x0} x {y1 - y0}, {path.stat().st_size // 1024} KB")


def pack_mannequin():
    figure = load(renders / "jeans-mannequin.png")
    height, width = figure.shape[:2]
    y, x = np.mgrid[0:height, 0:width] / height
    x = np.abs(x - width / height / 2)
    floor = np.exp(-(((x / 0.085) ** 2 + ((y - 0.966) / 0.011) ** 2) ** 1.5))[..., None] * 0.22
    alpha = figure[..., 3:4]
    total = alpha + floor * (1 - alpha)
    shadow = np.array([0.23, 0.16, 0.18])
    color = (figure[..., :3] * alpha + shadow * floor * (1 - alpha)) / np.maximum(total, 1e-4)
    save_webp(np.concatenate([color, total], -1).astype(np.float32), docs / "images/mannequin.webp")

    (xa, ya), (xb, yb) = ARM_LINE
    is_arm = (y > ya) & (x > xa + (xb - xa) * (y - ya) / (yb - ya))
    arms = figure.copy()
    arms[..., 3] *= is_arm & (y < 0.65)
    save_webp(arms, docs / "images/mannequin-arms.webp")


for done in sorted(renders.glob("*-pattern.exr")):
    pack(done.name.removesuffix("-pattern.exr"))
pack_mannequin()
