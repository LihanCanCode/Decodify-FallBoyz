"""Slice the 2048x2048 character sheets into uniform game-ready spritesheets.

Usage: python slice_sprites.py <src.png> <out.png>

Each source sheet has 8 animation rows with irregular frame spacing. Frames are
found by scanning for opaque pixels, then each frame is pasted into a fixed cell
with its feet on the cell bottom and its alpha centroid on the cell centre, so
animations do not jitter. Output: 8 columns x 8 rows of CELL_W x CELL_H frames.
Frame index = row * 8 + i.
"""

import sys

import numpy as np
from PIL import Image

SRC_CELL_W, SRC_CELL_H = 352, 288
SCALE = 0.25
COLS, ROWS = 8, 8
ALPHA_NOISE = 48  # faint dust below this alpha is removed
MIN_BAND, MIN_SEG = 20, 15


def runs(mask: np.ndarray, min_len: int) -> list[tuple[int, int]]:
    out, start = [], None
    for i, v in enumerate(mask):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if i - start > min_len:
                out.append((start, i))
            start = None
    if start is not None and len(mask) - start > min_len:
        out.append((start, len(mask)))
    return out


def main(src: str, dst: str) -> None:
    im = np.array(Image.open(src).convert("RGBA"))
    im[im[:, :, 3] < ALPHA_NOISE] = 0
    solid = im[:, :, 3] > 128

    bands = runs(solid.any(1), MIN_BAND)
    if len(bands) != ROWS:
        raise SystemExit(f"expected {ROWS} rows, found {len(bands)}: {bands}")

    sheet = Image.new("RGBA", (SRC_CELL_W * COLS, SRC_CELL_H * ROWS))
    counts = []
    for r, (y0, y1) in enumerate(bands):
        segs = runs(solid[y0:y1].any(0), MIN_SEG)
        counts.append(len(segs))
        for c, (x0, x1) in enumerate(segs[:COLS]):
            crop = im[y0:y1, x0:x1].copy()
            # keep only pixels belonging to this frame's band
            alpha = crop[:, :, 3].astype(float)
            cx = (alpha.sum(0) * np.arange(x1 - x0)).sum() / max(alpha.sum(), 1)
            frame = Image.fromarray(crop)
            px = int(c * SRC_CELL_W + SRC_CELL_W / 2 - cx)
            py = int(r * SRC_CELL_H + SRC_CELL_H - 4 - (y1 - y0))
            sheet.alpha_composite(frame, (max(px, c * SRC_CELL_W), max(py, r * SRC_CELL_H)))

    out = sheet.resize(
        (int(sheet.width * SCALE), int(sheet.height * SCALE)), Image.Resampling.LANCZOS
    )
    out.save(dst, optimize=True)
    print(dst, out.size, "frame", (int(SRC_CELL_W * SCALE), int(SRC_CELL_H * SCALE)), "counts", counts)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
