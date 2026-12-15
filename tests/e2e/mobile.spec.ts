import { expect, test, type Page } from '@playwright/test';

/**
 * Phone play: an emulated Android in landscape, driven only by real touches.
 * Pins the places where the game used to need a keyboard.
 */

const GAME_W = 960;
const GAME_H = 540;
const LANDSCAPE = { width: 851, height: 393 };
/** On-screen button centres (src/ui/TouchControls.ts). */
const RIGHT = { x: 176, y: GAME_H - 76 };
const GRENADE = { x: GAME_W - 110, y: GAME_H - 190 };
const KNIFE = { x: GAME_W - 200, y: GAME_H - 160 };

test.use({ viewport: LANDSCAPE, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

interface Point {
  x: number;
  y: number;
}

async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('decodify.introSeen', '1'));
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return Boolean(game?.scene?.isActive('Title'));
  });
  return errors;
}

async function startScene(page: Page, key: string, levelId: string): Promise<void> {
  await page.evaluate(
    ([sceneKey, id]) => {
      const w = window as { __DECODIFY__?: any; __DECODIFY_STATE__?: any };
      const { scene } = w.__DECODIFY__;
      w.__DECODIFY_STATE__.startRun(id);
      for (const active of scene.getScenes(true)) scene.stop(active.scene.key);
      scene.start(sceneKey, { levelId: id });
    },
    [key, levelId],
  );
  await page.waitForTimeout(1500);
}

/** Game coordinates to page pixels. */
async function toPage(page: Page, point: Point): Promise<Point> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  return {
    x: box.x + (point.x * box.width) / GAME_W,
    y: box.y + (point.y * box.height) / GAME_H,
  };
}

/** Put a finger down, wait until `until` holds (or `ms` passes), lift it. */
async function press(page: Page, point: Point, ms: number, until?: () => Promise<boolean>) {
  const cdp = await page.context().newCDPSession(page);
  const at = await toPage(page, point);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  const end = Date.now() + ms;
  while (Date.now() < end && !(await until?.())) await page.waitForTimeout(50);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(60);
}

const tap = (page: Page, point: Point) => press(page, point, 60);

function read<T>(page: Page, key: string, field: string): Promise<T> {
  return page.evaluate(
    ([k, f]) =>
      f
        .split('.')
        .reduce((o: any, p) => o?.[p], (window as any).__DECODIFY__.scene.getScene(k)) as T,
    [key, field] as const,
  ) as Promise<T>;
}

test('holding the phone upright pauses the game and asks to rotate', async ({ page }) => {
  const errors = await boot(page);
  await expect(page.locator('#rotate')).toBeHidden();

  await page.setViewportSize({ width: 393, height: 851 });
  await expect(page.locator('#rotate')).toBeVisible();
  const isPaused = () => page.evaluate(() => Boolean((window as any).__DECODIFY__.isPaused));
  await expect.poll(isPaused).toBe(true);

  await page.setViewportSize(LANDSCAPE);
  await expect(page.locator('#rotate')).toBeHidden();
  await expect.poll(isPaused).toBe(false);
  expect(errors).toEqual([]);
});

test('Level 2 forest walk can be finished by touch alone', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await startScene(page, 'Level2Walk', 'level-2');
  await expect
    .poll(() => read<boolean>(page, 'Level2Walk', 'canWalk'), { timeout: 15_000 })
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath('walk.png') });

  const inSiege = () =>
    page.evaluate(() => !(window as any).__DECODIFY__.scene.isActive('Level2Walk'));
  const talking = () => read<boolean>(page, 'Level2Walk', 'talking');
  const end = Date.now() + 110_000;
  while (Date.now() < end && !(await inSiege())) {
    if (await talking()) await tap(page, { x: GAME_W / 2, y: 260 });
    else await press(page, RIGHT, 4000, async () => (await talking()) || (await inSiege()));
  }
  expect(await inSiege()).toBe(true);
  expect(errors).toEqual([]);
});

test('Level 4 grenade and knife buttons work', async ({ page }) => {
  const errors = await boot(page);
  await startScene(page, 'Level4', 'level-4');
  await page.evaluate(() =>
    (window as any).__DECODIFY__.scene.getScene('Level4').setCutscene(false),
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: test.info().outputPath('level4.png') });

  const grenades = await read<number>(page, 'Level4', 'grenades');
  await tap(page, GRENADE);
  await expect.poll(() => read<number>(page, 'Level4', 'grenades')).toBe(grenades - 1);

  const nextKnife = await read<number>(page, 'Level4', 'nextKnife');
  await tap(page, KNIFE);
  await expect.poll(() => read<number>(page, 'Level4', 'nextKnife')).toBeGreaterThan(nextKnife);
  expect(errors).toEqual([]);
});

test('Level 4 bomb code can be typed by touch, including over hidden buttons', async ({ page }) => {
  const errors = await boot(page);
  await startScene(page, 'Level4', 'level-4');
  await page.evaluate(() => {
    const scene = (window as any).__DECODIFY__.scene.getScene('Level4');
    scene.setCutscene(true);
    (window as any).__defused = false;
    void scene.finale.defuse().then(() => ((window as any).__defused = true));
  });
  await page.waitForTimeout(400);

  /** Where a key cap sits, read from the live keyboard. */
  const keyAt = (letter: string) =>
    page.evaluate((text) => {
      const scene = (window as any).__DECODIFY__.scene.getScene('Level4');
      const label = scene.children.list.find(
        (o: any) => o.text === text && o.y > 280 && o.depth > 0 && o.style?.fontSize === '28px',
      );
      return { x: label.x as number, y: label.y as number };
    }, letter);

  // A wrong letter first, erased again: P sits over the hidden grenade button.
  await tap(page, await keyAt('P'));
  await page.screenshot({ path: test.info().outputPath('codelock.png') });
  await tap(page, await keyAt('⌫'));
  for (const letter of 'DECODIFY') await tap(page, await keyAt(letter));
  await expect.poll(() => page.evaluate(() => (window as any).__defused)).toBe(true);
  expect(errors).toEqual([]);
});
