// Bakes the minefield warning sign to public/assets/props/mine-sign.png.
//
// The sign says "সাবধান! মাইন" (Careful! Mines). It is baked to a PNG rather
// than painted at runtime so it never depends on a Bangla font being installed
// on the player's machine. Re-run after changing it (needs a Bangla font here,
// e.g. Nirmala UI on Windows):
//
//   node scripts/bake-mine-sign.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/assets/props/mine-sign.png');

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const page = await browser.newPage();
const dataUrl = await page.evaluate(async () => {
  const W = 64;
  const H = 84;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Post, driven into the ground.
  rect(29, 50, 6, 34, '#6b4a24');
  rect(29, 50, 2, 34, '#8a6a3a');
  rect(26, 80, 12, 4, '#4a3218');

  // Weathered board.
  rect(2, 4, 60, 50, '#4a3218');
  rect(4, 6, 56, 46, '#d2bf92');
  for (const y of [17, 29, 41]) rect(4, y, 56, 1, '#b9a473');
  rect(4, 6, 56, 2, '#e4d5ad');
  for (const [x, y] of [
    [6, 8],
    [56, 8],
    [6, 48],
    [56, 48],
  ])
    rect(x, y, 2, 2, '#3a3a3a');

  // Skull and crossbones.
  const bone = '#f3efe4';
  for (let i = 0; i < 9; i += 1) {
    rect(23 + i * 2, 25 + i, 2, 2, bone);
    rect(39 - i * 2, 25 + i, 2, 2, bone);
  }
  rect(26, 20, 12, 10, bone);
  rect(28, 30, 8, 3, bone);
  rect(28, 23, 3, 3, '#1a1a1a');
  rect(33, 23, 3, 3, '#1a1a1a');
  rect(31, 27, 2, 2, '#1a1a1a');
  for (const x of [29, 31, 33]) rect(x, 31, 1, 2, '#1a1a1a');

  // Lettering, hand-painted red.
  await document.fonts.ready;
  ctx.fillStyle = '#b3201c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px "Nirmala UI", "Noto Sans Bengali", "Vrinda", sans-serif';
  ctx.fillText('সাবধান!', 32, 13);
  ctx.font = 'bold 13px "Nirmala UI", "Noto Sans Bengali", "Vrinda", sans-serif';
  ctx.fillText('মাইন', 32, 44);
  return c.toDataURL('image/png');
});
await browser.close();

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
console.log(`wrote ${out}`);
