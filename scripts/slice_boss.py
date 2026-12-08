"""Slice the final boss sheet (images/final_boss.png) into a game spritesheet.

Usage: python slice_boss.py <src.png> <out.png> <out.json>

The source has 9 animation rows with a different number of frames each and
irregular spacing (muzzle flashes and knife arcs make some frames wider).
Frames are found from opaque pixels, scaled, and pasted into uniform cells with
the feet on the cell bottom. Horizontal alignment uses the head and shoulders
(the top of the figure), so a muzzle flash or a swinging blade does not make
the body jitter. The JSON lists each animation's frame indices.
"""

import json
import sys

import numpy as np
from PIL import Image

ANIMS = ["idle", "walk", "run", "shoot", "throw", "slash", "roll", "hurt", "death"]
EXPECTED = [4, 6, 8, 4, 4, 4, 4, 3, 6]
SCALE = 0.55
CELL_W, CELL_H = 176, 132  # output cell, px
ALPHA_NOISE = 48
MIN_PIXELS_PER_LINE = 4  # a row/column needs this many opaque pixels to count
MIN_BAND, MIN_SEG = 40, 24
MIN_MASS = 3000  # segments lighter than this are dust, not frames


def runs(counts: np.ndarray, min_len: int, gap: int = 6) -> list[tuple[int, int]]:
    """Runs of occupied lines, merging gaps shorter than `gap`."""
    occupied = counts >= MIN_PIXELS_PER_LINE
    out: list[tuple[int, int]] = []
    start = None
    last = -10**9
    for i, v in enumerate(occupied):
        if not v:
            continue
        if start is None:
            start = i
        elif i - last > gap:
            if last - start > min_len:
                out.append((start, last + 1))
            start = i
        last = i
    if start is not None and last - start > min_len:
        out.append((start, last + 1))
    return out


def components(mask: np.ndarray) -> np.ndarray:
    """4-connected labels of a boolean mask (small regions only)."""
    labels = np.zeros(mask.shape, dtype=np.int32)
    h, w = mask.shape
    current = 0
    for y0 in range(h):
        for x0 in np.where(mask[y0] & (labels[y0] == 0))[0]:
            if labels[y0, x0]:
                continue
            current += 1
            stack = [(y0, int(x0))]
            labels[y0, x0] = current
            while stack:
                y, x = stack.pop()
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                        labels[ny, nx] = current
                        stack.append((ny, nx))
    return labels


def split_overlapping_rows(solid: np.ndarray, y0: int, y1: int) -> list[np.ndarray]:
    """The hurt and death rows overlap (a rifle flies up out of a death frame).
    Assign each connected piece to the upper row if it starts in the top part
    of the band, else to the lower row. Returns one full-size mask per row."""
    step = 2  # label at half resolution, then expand
    small = solid[y0:y1:step, ::step]
    labels = components(small)
    upper_limit = (y1 - y0) * 0.22 / step
    upper = np.zeros_like(solid)
    lower = np.zeros_like(solid)
    for label in range(1, labels.max() + 1):
        ys, xs = np.where(labels == label)
        if len(ys) < 30:
            continue  # dust
        target = upper if ys.min() < upper_limit else lower
        block = np.zeros_like(small)
        block[ys, xs] = True
        full = np.repeat(np.repeat(block, step, 0), step, 1)[: y1 - y0, : solid.shape[1]]
        target[y0:y1] |= full & solid[y0:y1]
    return [upper, lower]


def main(src: str, dst: str, meta: str) -> None:
    im = np.array(Image.open(src).convert("RGBA"))
    im[im[:, :, 3] < ALPHA_NOISE] = 0
    solid = im[:, :, 3] > 128

    bands = runs(solid.sum(1), MIN_BAND, gap=10)
    # one mask per animation row; split the merged hurt/death band if needed
    row_masks: list[tuple[int, int, np.ndarray]] = []
    for i, (y0, y1) in enumerate(bands):
        if len(bands) == len(ANIMS) - 1 and i == len(bands) - 1:
            for m in split_overlapping_rows(solid, y0, y1):
                ys = np.where(m.any(1))[0]
                row_masks.append((int(ys[0]), int(ys[-1]) + 1, m))
        else:
            m = np.zeros_like(solid)
            m[y0:y1] = solid[y0:y1]
            row_masks.append((y0, y1, m))
    if len(row_masks) != len(ANIMS):
        raise SystemExit(f"expected {len(ANIMS)} rows, found {len(row_masks)}: {bands}")

    cols = max(EXPECTED)
    sheet = Image.new("RGBA", (CELL_W * cols, CELL_H * len(ANIMS)))
    anims: dict[str, list[int]] = {}
    counts = []
    for r, (y0, y1, row_mask) in enumerate(row_masks):
        band = row_mask[y0:y1]
        segs = [s for s in runs(band.sum(0), MIN_SEG, gap=8) if band[:, s[0]:s[1]].sum() > MIN_MASS]
        counts.append(len(segs))
        frames = []
        for c, (x0, x1) in enumerate(segs[:cols]):
            mask = band[:, x0:x1]
            ys = np.where(mask.any(1))[0]
            top, bottom = int(ys[0]), int(ys[-1]) + 1
            crop = im[y0 + top : y0 + bottom, x0:x1].copy()
            # keep only this row's pixels (drops pieces of the overlapping row)
            near = np.zeros_like(own)
            m = row_mask[y0 + top : y0 + bottom, x0:x1]
            # soft edges: keep semi-transparent pixels next to this row's solid ones
            pad = np.pad(m, 2)
            for dy in range(5):
                for dx in range(5):
                    near |= pad[dy : dy + m.shape[0], dx : dx + m.shape[1]]
            crop[~(m | ((crop[:, :, 3] <= 128) & near))] = 0
            # anchor: centroid of the upper 35% of the figure, or the whole figure
            # for lying-down death frames (wider than tall)
            h, w = crop.shape[:2]
            alpha = crop[:, :, 3].astype(float)
            region = alpha if w > h * 1.15 else alpha[: max(1, int(h * 0.35))]
            cx = (region.sum(0) * np.arange(w)).sum() / max(region.sum(), 1)

            frame = Image.fromarray(crop)
            fw, fh = max(1, round(w * SCALE)), max(1, round(h * SCALE))
            frame = frame.resize((fw, fh), Image.Resampling.LANCZOS)
            px = round(c * CELL_W + CELL_W / 2 - cx * SCALE)
            py = r * CELL_H + CELL_H - 2 - fh
            # keep the frame inside its cell
            px = min(max(px, c * CELL_W), (c + 1) * CELL_W - fw)
            py = max(py, r * CELL_H)
            sheet.alpha_composite(frame, (int(px), int(py)))
            frames.append(r * cols + c)
        anims[ANIMS[r]] = frames

    if counts != EXPECTED:
        print("warning: frame counts", counts, "expected", EXPECTED)
    sheet.save(dst, optimize=True)
    with open(meta, "w", encoding="utf-8") as f:
        json.dump(
            {
                "_generated": "by scripts/slice_boss.py, do not edit by hand",
                "frameWidth": CELL_W,
                "frameHeight": CELL_H,
                "columns": cols,
                "anims": anims,
            },
            f,
            indent=2,
        )
    print(dst, sheet.size, "cell", (CELL_W, CELL_H), "counts", counts)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
