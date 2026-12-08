"""
Build the in-game hero sprite sheet from the hand-drawn source sheet.

    pip install pillow numpy
    python3 scripts/build-hero-sheet.py

Input:  art/hero/soldier-source.png  (2048x2048, frames laid out by hand,
        one action per row, uneven spacing, some stray noise pixels)
Output: public/assets/hero/soldier.png   uniform grid the game loads
        src/content/soldier.json         frame size + which frames each action uses

What it does, per frame:
  1. find the figure: connected blobs of opaque pixels, noise specks dropped
  2. attach loose bits (muzzle flashes) to the figure on their left
  3. anchor: feet on the bottom edge, body centre on the cell centre, so
     every frame lines up and flipping left/right does not make it jump
  4. downscale with premultiplied alpha (no dark fringes) and pack the grid

Edit ROWS if the source sheet changes; edit TARGET_HEIGHT to resize the hero.
"""

from __future__ import annotations

import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art/hero/soldier-source.png"
OUT_PNG = ROOT / "public/assets/hero/soldier.png"
OUT_JSON = ROOT / "src/content/soldier.json"

# One entry per row of the source sheet, top to bottom: (action, frame count).
ROWS = [
    ("idle", 4),
    ("run", 8),
    ("shoot", 4),
    ("crouchShoot", 4),
    ("crawl", 6),
    ("jump", 6),
    ("hurt", 3),
    ("die", 6),
]

TARGET_HEIGHT = 58  # in-game height of the standing idle pose, in pixels
COLUMNS = 8
BLOCK = 4  # analyse the mask in 4x4 blocks: fast, and bridges hairline gaps
ALPHA_MIN = 40
NOISE_BLOCKS = 12  # blobs smaller than this are specks, not art
FIGURE_BLOCKS = 500  # blobs at least this big are a figure


def label_blocks(mask: np.ndarray) -> tuple[np.ndarray, list[dict]]:
    """8-connected component labelling on a small boolean grid."""
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    comps: list[dict] = []
    for sy, sx in zip(*np.nonzero(mask)):
        if labels[sy, sx]:
            continue
        idx = len(comps) + 1
        labels[sy, sx] = idx
        queue = deque([(sy, sx)])
        ys, xs = [], []
        while queue:
            y, x = queue.popleft()
            ys.append(y)
            xs.append(x)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                        labels[ny, nx] = idx
                        queue.append((ny, nx))
        comps.append(
            {"id": idx, "size": len(ys), "x0": min(xs), "x1": max(xs), "y0": min(ys), "y1": max(ys)}
        )
    return labels, comps


def main() -> None:
    src = Image.open(SRC).convert("RGBA")
    rgba = np.array(src)
    alpha = rgba[:, :, 3]
    H, W = alpha.shape

    bh, bw = H // BLOCK, W // BLOCK
    blocks = (alpha[: bh * BLOCK, : bw * BLOCK] > ALPHA_MIN).reshape(bh, BLOCK, bw, BLOCK).any(axis=(1, 3))
    labels, comps = label_blocks(blocks)

    comps = [c for c in comps if c["size"] >= NOISE_BLOCKS]
    figures = [c for c in comps if c["size"] >= FIGURE_BLOCKS]
    extras = [c for c in comps if c["size"] < FIGURE_BLOCKS]

    # Group figures into rows by vertical centre.
    figures.sort(key=lambda c: (c["y0"] + c["y1"]) / 2)
    rows: list[list[dict]] = []
    for fig in figures:
        cy = (fig["y0"] + fig["y1"]) / 2
        if rows and abs(cy - np.mean([(f["y0"] + f["y1"]) / 2 for f in rows[-1]])) < 30:
            rows[-1].append(fig)
        else:
            rows.append([fig])
    for row in rows:
        row.sort(key=lambda c: c["x0"])

    counts = [len(r) for r in rows]
    expected = [n for _, n in ROWS]
    if counts != expected:
        raise SystemExit(f"found figures per row {counts}, expected {expected}; adjust thresholds")

    # Loose bits (muzzle flashes, sparks) belong to the figure on their left,
    # since every gun in the sheet points right.
    members = {fig["id"]: [fig["id"]] for row in rows for fig in row}
    all_figs = [fig for row in rows for fig in row]
    for extra in extras:
        best, best_score = None, None
        for fig in all_figs:
            overlap = min(fig["y1"], extra["y1"]) - max(fig["y0"], extra["y0"])
            if overlap <= 0:
                continue
            gap = extra["x0"] - fig["x1"]
            if gap < -40 or gap > 40:  # 40 blocks = 160 px
                continue
            if extra["x0"] < fig["x0"]:
                continue
            score = abs(gap)
            if best_score is None or score < best_score:
                best, best_score = fig, score
        if best is not None:
            members[best["id"]].append(extra["id"])

    full_labels = np.repeat(np.repeat(labels, BLOCK, axis=0), BLOCK, axis=1)
    full_labels = np.pad(full_labels, ((0, H - full_labels.shape[0]), (0, W - full_labels.shape[1])))

    frames = []
    for (action, _), row in zip(ROWS, rows):
        for fig in row:
            keep = np.isin(full_labels, members[fig["id"]]) & (alpha > 0)
            body = (full_labels == fig["id"]) & (alpha > 128)
            ys, xs = np.nonzero(keep)
            bys, bxs = np.nonzero(body)
            frames.append(
                {
                    "action": action,
                    "keep": keep,
                    "x0": xs.min(),
                    "x1": xs.max(),
                    "y0": ys.min(),
                    "y1": ys.max(),
                    "cx": float(bxs.mean()),  # centre of mass of the figure, not the gun
                }
            )

    half_w = max(max(f["cx"] - f["x0"], f["x1"] - f["cx"]) for f in frames) + 4
    full_h = max(f["y1"] - f["y0"] for f in frames) + 4
    idle = [f for f in frames if f["action"] == "idle"]
    idle_h = float(np.mean([f["y1"] - f["y0"] for f in idle]))
    scale = TARGET_HEIGHT / idle_h

    cell_w = int(np.ceil(2 * half_w * scale))
    cell_w += cell_w % 2
    cell_h = int(np.ceil(full_h * scale))
    src_w, src_h = int(round(cell_w / scale)), int(round(cell_h / scale))

    rows_out = int(np.ceil(len(frames) / COLUMNS))
    sheet = Image.new("RGBA", (cell_w * COLUMNS, cell_h * rows_out), (0, 0, 0, 0))
    anims: dict[str, list[int]] = {}

    for i, f in enumerate(frames):
        layer = rgba.copy()
        layer[~f["keep"]] = 0
        crop = Image.fromarray(layer[f["y0"] : f["y1"] + 1, f["x0"] : f["x1"] + 1])
        canvas = Image.new("RGBA", (src_w, src_h), (0, 0, 0, 0))
        # feet on the bottom edge, body centre on the cell centre
        ox = int(round(src_w / 2 - (f["cx"] - f["x0"])))
        oy = src_h - crop.height - 1
        canvas.paste(crop, (ox, oy))
        small = canvas.convert("RGBa").resize((cell_w, cell_h), Image.LANCZOS).convert("RGBA")
        sheet.paste(small, ((i % COLUMNS) * cell_w, (i // COLUMNS) * cell_h))
        anims.setdefault(f["action"], []).append(i)

    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT_PNG, optimize=True)
    OUT_JSON.write_text(
        json.dumps(
            {
                "_generated": "by scripts/build-hero-sheet.py, do not edit by hand",
                "image": "assets/hero/soldier.png",
                "frameWidth": cell_w,
                "frameHeight": cell_h,
                "frames": anims,
            },
            indent=2,
        )
        + "\n"
    )
    print(f"{len(frames)} frames, cell {cell_w}x{cell_h}, scale {scale:.3f} -> {OUT_PNG.relative_to(ROOT)}")
    for action, idx in anims.items():
        print(f"  {action:12s} {idx}")


if __name__ == "__main__":
    main()
