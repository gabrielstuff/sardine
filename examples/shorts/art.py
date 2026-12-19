"""An original 18-second data story. All animation uses absolute frame numbers."""

import math
from functools import lru_cache
from math import sin, cos
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 720, 1280
INK, CREAM, CORAL, MINT = "#081c31", "#fff4d8", "#ff693c", "#60ead1"
SEA, SAND, NIGHT = "#08786f", "#f4edd9", "#051227"
FONTS = (
    Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    Path("/System/Library/Fonts/Menlo.ttc"),
)
if not all(p.is_file() for p in FONTS):
    FONTS = tuple(
        Path("/usr/share/fonts/truetype/dejavu") / f
        for f in ("DejaVuSans-Bold.ttf", "DejaVuSansMono.ttf")
    )


@lru_cache(maxsize=64)
def font(size, mono):
    return ImageFont.truetype(str(FONTS[int(mono)]), size)


def label(pen, x, y, value, size, color, mono=False, anchor="lm", limit=615):
    face = font(size, mono)
    length = pen.textlength(value, font=face)
    if length > limit:
        face = font(max(1, math.floor(size * limit / length)), mono)
    pen.text((x, y), value, fill=color, font=face, anchor=anchor)


def smooth(t):
    t = min(1, max(t, 0))
    return t * t * (3 - 2 * t)


def clock(seconds):
    m, s = divmod(round(seconds), 60)
    return f"{m}:{s:02d}"


def water():
    y, x = np.indices((320, 180))
    rays = np.maximum(0, np.cos((x + y * 0.32) * 0.12) + 0.4 * np.sin((x + y * 0.3) * 0.51))
    fade = (0.6 + 0.4 * rays) * np.exp(-((x - 80 + y * 0.20) ** 2 / 7000 + (y - 105) ** 2 / 12500))
    return Image.fromarray(
        np.stack((5 + fade * 3, 17 + fade * 63, 40 + fade * 71), -1).astype("uint8")
    )


WATER = water()
PARTICLES = np.random.default_rng(42).integers([0, 0, 0], [180, 320, 20], (130, 3)).tolist()


def ocean(n):
    image = WATER.copy()
    pen = ImageDraw.Draw(image)
    for x, y, k in PARTICLES:
        y = int(y - n * (0.025 + 0.006 * k)) % 320
        if k == 1:
            pen.line((x - 1, y, x + 1, y), "#82bed0")
            pen.line((x, y - 1, x, y + 1), "#82bed0")
        else:
            pen.point((x, y), "#15516a" if k > 8 else "#10304b")
    for layer, color in enumerate(("#0b3249", "#08253e", NIGHT)):
        for i in range(180):
            y = int(246 + layer * 17 + 10 * sin(i / 17 + layer) + 4 * cos(i * 0.32))
            pen.line((i, y, i, 320), color)
            if i % 3 == 0:
                height = int((4 + 30 * (abs(90 - i) / 90) ** 3) * (0.8 + 0.2 * sin(i * 42)))
                pen.line(
                    [(i + round(1.7 * sin(j * 0.17 + n * 0.03 + i)), y - j) for j in range(height)],
                    color,
                    2,
                )
    return image, pen


def fish(pen, x, y, scale, phase, warm=False):
    # The spine bends near the tail. The head moves with the body.
    def point(a, b):
        sway = 3.1 * (1 - a / 51) ** 2 * sin(phase - a * 0.11)
        return round(x + (a - 26) * scale), round(y + scale * (b + sway))

    def shape(color, *pts):
        pen.polygon([point(*p) for p in pts], color)

    dark, mid, light = ("#be3031", CORAL, "#ffba61") if warm else ("#076887", "#22b6bf", MINT)
    shape(dark, (13, 0), (0, -8), (4, 0), (0, 7))
    shape(mid, (1, -7), (12, 0), (5, -1))
    shape(mid, (21, -5), (24, -11), (33, -6))
    shape(dark, (23, 5), (21, 10), (32, 6))
    shape(mid, (9, 0), (22, -6), (36, -7), (45, -5), (51, 0), (43, 5), (30, 7), (20, 5))
    shape(light, (12, 0), (25, -4), (39, -4), (46, -3), (50, 0), (27, 3))
    shape(CREAM, (15, 1), (39, 0), (50, 0), (42, 4), (30, 6), (22, 4))
    shape(dark, (29, 0), (36, 0), (30, 4), (25, 4))
    if scale > 0.65:
        for i in range(4):
            a = 19 + i * 4
            pen.line((point(a, -2), point(a + 2, -1)), dark)
        pen.line((point(39, -4), point(37, 0), point(39, 4)), dark)
    a, b = point(44, -1.7)
    for radius, color in ((2.4, CREAM), (1.5, INK)):
        r = max(1, round(radius * scale))
        pen.ellipse((a - r, b - r, a + r, b + r), color)


def bars(pen, videos, t, total):
    label(pen, 46, 184, clock(total * smooth(t / 41)), 128, INK)
    label(pen, 428, 201, "TOTAL", 26, SEA, True)
    label(pen, 428, 235, "MIN / SEC", 19, SEA, True)
    for j in range(5):
        x = 120 + j * 110
        pen.line((x, 315, x, 916), "#d8d1bd", 2)
        label(pen, x, 289, f"{j * 30}s", 18, INK, True, "mm")
    order = sorted(range(10), key=lambda i: -videos[i]["seconds"])
    for i, video in enumerate(videos):
        seconds = video["seconds"]
        y = round(345 + 60 * (i + (order.index(i) - i) * smooth((t - 60 - i * 1.9) / 31)))
        length = seconds * 110 / 30 * smooth((t - i * 1.7) / 32)
        pen.rectangle((120, y - 14, 120 + length, y + 14), "#cf4921" if seconds > 100 else SEA)
        if t < 62 or t > 106:
            label(pen, 48, y, f"{i + 1:02d}", 21, INK, True)
            if length:
                label(pen, 132 + length, y, clock(seconds), 21, INK, True)
    label(pen, 46, 964, "CLIP NUMBER  /  DURATION", 18, SEA, True)


def draw(n, videos, cue):
    total = sum(v["seconds"] for v in videos)
    giants = [(i + 1, v) for i, v in enumerate(videos) if v["seconds"] > 100]
    pair = sum(v["seconds"] for _, v in giants)
    paper = 120 <= n < 300
    if paper:
        image = Image.new("RGB", (W, H), SAND)
    else:
        scene, pixels = ocean(n)
        if n < 120:
            for i in range(8):
                fish(
                    pixels,
                    25 + i % 4 * 37 + 9 * sin(n * 0.04 + i),
                    179 + i // 4 * 29 + 5 * sin(n * 0.06 + i),
                    0.51,
                    n * 0.21 + i,
                )
            for i in range(2):
                fish(
                    pixels,
                    63 + i * 45 + 15 * sin(n * 0.041 + i * 1.6) - 12 * (1 - smooth(n / 22)),
                    106 + i * 40 + 3 * sin(n * 0.088 + i),
                    1.66,
                    n * 0.19 + i,
                    True,
                )
        elif n < 420:
            t = n - 300
            for i in range(2):
                fish(
                    pixels,
                    86 + 17 * sin(t * 0.05 + i) - 170 * (1 - smooth((t - i * 60 + 4) / 23)),
                    103 + i * 84 + 2 * sin(t * 0.08 + i),
                    2.1,
                    t * 0.16 + i,
                    True,
                )
        else:
            for i in range(10):
                fish(
                    pixels,
                    18 + i % 5 * 33 + 3 * sin(n * 0.045 + i),
                    192 + i // 5 * 23 + 2 * sin(n * 0.06 + i),
                    0.51,
                    n * 0.22 + i,
                    i < 2,
                )
        image = scene.resize((W, H), Image.Resampling.NEAREST)
    pen = ImageDraw.Draw(image)
    if n < 120:
        label(pen, 46, 169, "Ten Shorts.", 96, CREAM)
        label(pen, 46, 266, "Two giants.", 96, CORAL)
    elif paper:
        bars(pen, videos, n - 120, total)
    elif n < 420:
        label(pen, 46, 168, "Over 100s", 86, CREAM)
        for i, (number, video) in enumerate(giants):
            if t >= i * 60 + 6:
                y = 554 + i * 336
                label(pen, 48, y, f"{number:02d}", 27, MINT, True)
                label(pen, 112, y, video["label"], 44, CREAM, limit=375)
                label(pen, 611, y, clock(video["seconds"]), 32, MINT, True, "rm")
                pen.line((48, y + 42, 611, y + 42), "#185064", 2)
    else:
        progress = smooth((n - 420) / 43)
        share = 100 * pair / total
        label(pen, 46, 165, "Two clips take", 64, CREAM)
        label(pen, 38, 303, f"{share * progress:.1f}%", 169, CORAL)
        label(pen, 49, 423, "OF THE TOTAL RUNTIME", 26, MINT, True)
        for i in range(100):
            x = round(51 + i * 5.7)
            pen.rectangle((x, 497, x + 4, 575), CORAL if i < round(share * progress) else MINT)
        for x, anchor, seconds, title, color in [
            (49, "lm", pair, "TWO LONGEST", CORAL),
            (622, "rm", total - pair, "OTHER EIGHT", MINT),
        ]:
            label(pen, x, 624, clock(seconds), 38, CREAM, True, anchor)
            label(pen, x, 675, title, 18, color, True, anchor)
    fg, bg = (INK, CREAM) if paper else (CREAM, INK)
    label(pen, 48, 74, "S A R D I N E   /   01", 21, SEA if paper else MINT, True)
    label(pen, 628, 74, f"{n // 30:02d} / 18s", 19, fg, True, "rm")
    pen.line((48, 110, 628, 110), "#cdc6b4" if paper else "#185064", 2)
    pen.line((48, 110, 48 + 580 * n / 539, 110), CORAL, 4)
    if cue:
        y = round(1041 + 14 * (1 - smooth((n - cue["start"]) / 6)))
        pen.rounded_rectangle((40, y - 42, 641, y + 42), 16, fg)
        label(pen, 341, y, cue["text"], 36, bg, anchor="mm", limit=563)
    return image
