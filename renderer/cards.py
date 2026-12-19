"""Example template. Only the motion frames depend on time."""

import json
from pathlib import Path
from functools import lru_cache
from math import cos, sin, pi

from PIL import Image, ImageDraw, ImageFont

SETTINGS = json.loads((Path(__file__).resolve().parents[1] / "sardine.config.json").read_text())
LANDSCAPE = SETTINGS["landscape"]
SIZE = LANDSCAPE["width"], LANDSCAPE["height"]


@lru_cache(maxsize=24)
def font(size, mono=False):
    family = "DejaVuSansMono" if mono else "DejaVuSans-Bold"
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{family}.ttf", size)


def frame(spec, index):
    bg, ink, accent, tint = spec["colors"]
    image = Image.new("RGB", SIZE, bg)
    pen = ImageDraw.Draw(image)
    phase = 2 * pi * index / spec["motion"]
    # Each school follows a periodic path, so a loop needs no transition.
    for row in range(5):
        for column in range(12):
            x = ((column * 136 + row * 53 + phase * 136 / pi) % 1632) - 176
            y = 462 + row * 48 + 28 * sin((x + row * 48) / 179 + phase)
            width = 64 + 14 * cos(x / 120 + phase)
            color = accent if row == 2 else tint
            pen.polygon([(x-18,y-10), (x+8,y), (x-18,y+10)], color)
            pen.ellipse((x,y-9,x+width,y+9), color)
            pen.ellipse((x+width-14,y-4,x+width-9,y+1), bg)
    pen.line((70, 104, 1210, 104), ink, 2)
    pen.text((70, 58), spec["label"], ink, font(25, True))
    pen.ellipse((1180, 55, 1210, 85), accent)
    title = spec["title"]
    size = min(178, int(1120 * 100 / max(1, pen.textlength(title, font(100)))))
    pen.text((64, 261 + 7 * sin(phase)), title, ink, font(size), anchor="lm")
    return image.tobytes()
