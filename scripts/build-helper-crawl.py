"""Build the helper's crawl strip for level "Labib".

Usage: python3 scripts/build-helper-crawl.py

The helper's painted sheet (art/helper/helper1.png) has no crawl
row, so this borrows the crawl row of the painted hero sheet
(public/assets/sprites/hero.png, row 4), recolours the green camo to the
helper's desert camo, and draws his tan helmet on. Output: 6 frames of 88x72
in public/assets/labib/helper-crawl.png. Needs Pillow and NumPy.
"""

import numpy as np
from PIL import Image, ImageDraw

FW, FH, ROW, FRAMES = 88, 72, 4, 6
SRC = "public/assets/sprites/hero.png"
DST = "public/assets/labib/helper-crawl.png"
DESERT = np.array([196, 172, 128], float)
HELMET = (176, 150, 104, 255)
OUTLINE = (60, 45, 30, 255)


def recolour(frame: Image.Image) -> Image.Image:
    f = np.array(frame).astype(float)
    r, g, b, a = f[:, :, 0], f[:, :, 1], f[:, :, 2], f[:, :, 3]
    green = (g > r + 6) & (g > b) & (a > 0)
    lum = (0.3 * r + 0.59 * g + 0.11 * b) / 110.0
    for i in range(3):
        f[:, :, i] = np.where(green, np.clip(DESERT[i] * (0.45 + 0.75 * lum), 0, 255), f[:, :, i])
    return Image.fromarray(f.astype(np.uint8), "RGBA")


def add_helmet(im: Image.Image) -> None:
    alpha = np.array(im)[:, :, 3] > 40
    ys, xs = np.where(alpha)
    top = ys.min()
    hx = int(np.median(xs[ys < top + 6]))
    d = ImageDraw.Draw(im)
    d.pieslice((hx - 11, top - 3, hx + 11, top + 17), 180, 360, fill=HELMET, outline=OUTLINE)
    d.line((hx - 12, top + 7, hx + 12, top + 7), fill=OUTLINE, width=2)


def main() -> None:
    sheet = Image.open(SRC).convert("RGBA")
    strip = Image.new("RGBA", (FW * FRAMES, FH))
    for c in range(FRAMES):
        frame = recolour(sheet.crop((c * FW, ROW * FH, c * FW + FW, ROW * FH + FH)))
        add_helmet(frame)
        strip.paste(frame, (c * FW, 0))
    strip.save(DST, optimize=True)
    print(DST, strip.size)


if __name__ == "__main__":
    main()
