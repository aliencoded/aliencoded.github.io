#!/usr/bin/env python3
"""
make-logos.py: cut the white background out of the logo JPEG.

Writes assets/images/meta-currents-logo.png (for light backgrounds) and
meta-currents-logo-dark.png (for dark ones, with light lettering).
Needs Pillow and numpy:  uv run --with pillow --with numpy _scripts/make-logos.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

IMAGES = Path(__file__).resolve().parent.parent / "assets" / "images"
rgb = np.asarray(Image.open(IMAGES / "meta-currents-icon-large.jpeg").convert("RGB")).astype(float)
height, width, _ = rgb.shape
ink = 255 - rgb.min(axis=2)          # 0 on white, higher the more colour there is
ink[ink < 16] = 0                    # JPEG noise
y, x = np.mgrid[:height, :width]
word = y > 190                       # lettering below, waves above
meta = word & (x < 349)              # "meta" ends and "currents" starts here

# How much ink a fully covered pixel has, so edges come out smooth instead of fringed.
full = np.asarray(Image.fromarray(ink.astype("uint8")).filter(ImageFilter.MaxFilter(9))).astype(float)
for part in (meta, word & ~meta):
    full[part] = np.percentile(ink[part & (ink > 60)], 60)
alpha = np.clip(ink / np.maximum(full, 1) * 1.04, 0, 1)
alpha[ink == 0] = 0
alpha[full < 55] = 0                 # stray specks, nowhere near real ink

# Undo the blend with white to recover each pixel's own colour.
a = np.maximum(alpha, 0.05)[..., None]
colour = np.clip((rgb - 255 * (1 - a)) / a, 0, 255)
# The waves are a smooth gradient, so average away the JPEG blotches using solid pixels only.
solid = ((alpha > 0.97) & ~word).astype(float)
kernel = np.exp(-(np.arange(-15, 16) ** 2) / 50)


def blur(layer):
    for axis in (0, 1):
        layer = np.apply_along_axis(np.convolve, axis, layer, kernel / kernel.sum(), "same")
    return layer


weight = np.maximum(blur(solid), 1e-4)
smooth = np.dstack([blur(rgb[..., c] * solid) / weight for c in range(3)])
colour[~word] = np.clip(smooth, 0, 255)[~word]
middle = lambda part: np.median(rgb[part & (alpha > 0.98)], axis=0)

rows, cols = np.where(alpha > 0.3)
box = (cols.min() - 4, rows.min() - 4, cols.max() + 5, rows.max() + 5)


def save(name, meta_colour, currents_colour, lift):
    out = colour + (255 - colour) * lift
    out[meta], out[word & ~meta] = meta_colour, currents_colour
    image = np.dstack([out, alpha * 255]).round().astype("uint8")
    image = Image.fromarray(image, "RGBA").crop(box)
    image.save(IMAGES / name, optimize=True)
    print(name, image.size, (IMAGES / name).stat().st_size, "bytes")


save("meta-currents-logo.png", middle(meta), middle(word & ~meta), 0)
save("meta-currents-logo-dark.png", (240, 245, 250), (150, 172, 192), 0.22)
