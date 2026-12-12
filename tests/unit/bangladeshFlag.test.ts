import { describe, expect, it } from 'vitest';
import { BD_FLAG, paintBangladeshFlag } from '@/core/bangladeshFlag';

/** Records the calls the painter makes, so no real canvas is needed. */
function fakeContext() {
  const fills: { style: string; rect?: number[]; arc?: number[] }[] = [];
  let style = '';
  let arc: number[] | undefined;
  const ctx = {
    set fillStyle(value: string) {
      style = value;
    },
    fillRect: (...rect: number[]) => fills.push({ style, rect }),
    beginPath: () => undefined,
    arc: (...args: number[]) => {
      arc = args;
    },
    fill: () => fills.push({ style, arc }),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills };
}

describe('flag of Bangladesh', () => {
  it('keeps the official 10:6 proportions', () => {
    expect(BD_FLAG.heightFor(30)).toBe(18);
    expect(BD_FLAG.heightFor(45)).toBe(27);
  });

  it('paints a green field with a red disc a fifth of the length, 9/20 from the hoist', () => {
    const { ctx, fills } = fakeContext();
    paintBangladeshFlag(ctx, 10, 4, 40, 24);

    expect(fills[0]).toEqual({ style: BD_FLAG.green, rect: [10, 4, 40, 24] });
    const disc = fills[1]!;
    expect(disc.style).toBe(BD_FLAG.red);
    const [cx, cy, r] = disc.arc!;
    expect(cx).toBe(10 + 18); // 9/20 of 40 from the pole
    expect(cy).toBe(4 + 12); // half height
    expect(r).toBe(8); // a fifth of 40
  });

  it('moves the disc toward the pole when the pole is on the right', () => {
    const { ctx, fills } = fakeContext();
    paintBangladeshFlag(ctx, 0, 0, 40, 24, { hoistOnRight: true });
    expect(fills[1]!.arc![0]).toBe(40 - 18);
  });

  it('draws an unreached checkpoint flag faded, not in full colour', () => {
    const { ctx, fills } = fakeContext();
    paintBangladeshFlag(ctx, 0, 0, 40, 24, { muted: true });
    expect(fills[0]!.style).not.toBe(BD_FLAG.green);
    expect(fills[1]!.style).not.toBe(BD_FLAG.red);
  });
});
