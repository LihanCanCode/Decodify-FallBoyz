import { expect, test, type Page } from '@playwright/test';

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

const isFullscreen = (page: Page): Promise<boolean> =>
  page.evaluate(() => Boolean(document.fullscreenElement));

/** Click a text label in a running scene, wherever the canvas sits on the page. */
async function clickLabel(page: Page, sceneKey: string, label: RegExp): Promise<void> {
  const at = await page.evaluate(
    ([key, source]) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const walk = (list: any[]): any[] => list.flatMap((o) => [o, ...walk(o.list ?? [])]);
      const text = walk(game.scene.getScene(key).children.list).find(
        (o) => typeof o.text === 'string' && new RegExp(source!).test(o.text),
      );
      const bounds = text?.getBounds();
      return bounds ? { x: bounds.centerX, y: bounds.centerY } : null;
    },
    [sceneKey, label.source],
  );
  expect(at, `${label} should be on screen in ${sceneKey}`).not.toBeNull();
  const canvas = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(
    canvas.x + (at!.x / GAME_WIDTH) * canvas.width,
    canvas.y + (at!.y / GAME_HEIGHT) * canvas.height,
  );
}

const isActive = (page: Page, key: string): Promise<boolean> =>
  page.evaluate(
    (k) => Boolean((window as { __DECODIFY__?: any }).__DECODIFY__?.scene.isActive(k)),
    key,
  );

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('decodify.introSeen', '1'));
  await page.goto('/');
  await expect.poll(() => isActive(page, 'Title')).toBe(true);
  await page.waitForTimeout(1500);
});

test('the menu button and V both enter and leave full screen', async ({ page }) => {
  await clickLabel(page, 'Title', /^FULL SCREEN$/);
  await expect.poll(() => isFullscreen(page)).toBe(true);
  await page.waitForTimeout(300);

  await clickLabel(page, 'Title', /^EXIT FULL SCREEN$/);
  await expect.poll(() => isFullscreen(page)).toBe(false);
  await page.waitForTimeout(300);

  await page.keyboard.press('v');
  await expect.poll(() => isFullscreen(page)).toBe(true);
  await page.waitForTimeout(300);
  await page.keyboard.press('v');
  await expect.poll(() => isFullscreen(page)).toBe(false);
});

test('full screen is reachable from pause, and playing keys never trigger it', async ({ page }) => {
  await page.keyboard.press('Digit1');
  await expect.poll(() => isActive(page, 'Game')).toBe(true);
  await page.waitForTimeout(1000);

  // F fires and V is free for the code locks, so neither may resize the game mid-level.
  await page.keyboard.press('f');
  await page.keyboard.press('v');
  await page.waitForTimeout(300);
  expect(await isFullscreen(page)).toBe(false);

  await page.keyboard.press('p');
  await expect.poll(() => isActive(page, 'Pause')).toBe(true);
  await page.waitForTimeout(300);
  await clickLabel(page, 'Pause', /^Full screen$/);
  await expect.poll(() => isFullscreen(page)).toBe(true);
  expect(await isActive(page, 'Pause')).toBe(true);
});
