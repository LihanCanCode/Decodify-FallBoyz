"""Generate src/level4/level4.json (the final stage map).

Run: python scripts/build_level4_map.py
Columns are tile indices; the ground surface is row 13.
"""

import json
import pathlib

W, H = 188, 17
GROUND = 13
grid = [["."] * W for _ in range(H)]


def fill(c0: int, c1: int, r0: int, r1: int, ch: str = "#") -> None:
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            grid[r][c] = ch


def ground(c0: int, c1: int) -> None:
    fill(c0, c1, GROUND, H - 1)


# Left boundary wall.
fill(0, 1, 0, H - 1)
# Section A: Outer Perimeter.
ground(2, 44)
fill(30, 34, 11, 12)          # bunker the gunner stands on
fill(14, 18, 10, 10, "=")     # crate shelf
fill(24, 25, 12, 12, "^")     # spikes
# pit 45-48
# Section B: Bomber Cliff.
ground(49, 92)
fill(70, 76, 8, 8)            # floating slab: bomber ledge (unreachable)
fill(70, 70, 7, 7)            # parapet
fill(58, 61, 10, 10, "=")
fill(84, 85, 12, 12, "^")
# pit 93-96
# Section C: Kill Zone (ambush, shield brute, second bomber).
ground(97, 141)
fill(120, 121, 12, 12, "^")
fill(129, 134, 9, 9, "=")     # gunner perch
fill(136, 141, 7, 7)          # second bomber ledge
fill(136, 136, 6, 6)          # parapet
# pit 142-144
# Boss arena.
ground(145, W - 1)
fill(156, 160, 9, 9, "=")
fill(170, 174, 9, 9, "=")
fill(W - 2, W - 1, 0, H - 1)  # right boundary wall

level = {
    "id": "level-4",
    "world": 1,
    "name": "Cobra's Den",
    "theme": "jungle",
    "scene": "Level4",
    "playerStart": {"x": 4, "y": 12},
    "legend": {"#": "solid", "=": "oneway", "^": "spike"},
    "hint": "Final mission. F shoot, G grenade, E knife. Free the last captive.",
    "map": ["".join(row) for row in grid],
    "objects": [{"type": "goal", "x": 183, "y": 12}],
}
out = pathlib.Path(__file__).resolve().parent.parent / "src" / "level4" / "level4.json"
out.write_text(json.dumps(level, indent=2) + "\n", encoding="utf-8")
print("wrote", out, f"{W}x{H}")
