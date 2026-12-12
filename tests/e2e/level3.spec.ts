import { expect, test, type Page } from '@playwright/test';

/**
 * Level 3 ("Gunship over Thanchi") regression tests.
 *
 * Each one pins a bug found after the preliminary round:
 *   - shooting an enemy froze the whole game (a destroyed bullet was read)
 *   - the hero hung in mid-air whenever a story beat started during a jump
 *   - crawling (a wider collision box) walked straight through sandbags
 */

const TILE = 32;
/** Ground level of the hero's centre in Level 3 (row 12 floor, standing). */
const STANDING_Y = 349;

interface HeroState {
  frame: number;
  x: number;
  y: number;
  onGround: boolean;
  frozen: boolean;
  inCutscene: boolean;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

/** Boot straight into Level 3, as Level Select does. */
async function startLevel3(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('decodify.introSeen', '1'));
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const w = window as { __DECODIFY__?: any; __DECODIFY_STATE__?: any };
    w.__DECODIFY_STATE__.startRun('labib');
    for (const scene of w.__DECODIFY__.scene.getScenes(true)) {
      w.__DECODIFY__.scene.stop(scene.scene.key);
    }
    w.__DECODIFY__.scene.start('Game', { levelId: 'labib' });
  });
  await page.waitForTimeout(1200);
}

function hero(page: Page): Promise<HeroState> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const player = scene.player;
    return {
      frame: game.loop.frame as number,
      x: Math.round(player.x),
      y: Math.round(player.y),
      onGround: Boolean(player.body.blocked.down),
      frozen: Boolean(player.frozen),
      inCutscene: Boolean(scene.inCutscene),
    };
  });
}

/** Press Enter until the current story beat is over. */
async function finishDialogue(page: Page): Promise<void> {
  for (let i = 0; i < 30 && (await hero(page)).inCutscene; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
  expect((await hero(page)).inCutscene).toBe(false);
}

async function placeHero(page: Page, col: number, row: number): Promise<void> {
  await page.evaluate(
    ([x, y]) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      game.scene.getScene('Game').player.setPosition(x, y);
    },
    [col * TILE + TILE / 2, row * TILE],
  );
  await page.waitForTimeout(500);
}

async function hold(page: Page, key: string, ms: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

test('level 3: the hero stands on the ground while the opening dialogue plays', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel3(page);
  const state = await hero(page);
  expect(state.inCutscene).toBe(true);
  expect(state.onGround).toBe(true);
  expect(state.y).toBe(STANDING_Y);
  expect(errors).toEqual([]);
});

test('level 3: shooting a Kukichin fighter does not stop the game', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel3(page);
  await finishDialogue(page);

  // The first knife fighter stands at column 20; face him from column 15 and fire.
  await placeHero(page, 15, 10);
  await hold(page, 'ArrowRight', 120);
  for (let i = 0; i < 6; i++) {
    await hold(page, 'KeyF', 150);
    await page.waitForTimeout(200);
  }
  const before = (await hero(page)).frame;
  await page.waitForTimeout(800);
  expect((await hero(page)).frame).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});

test('level 3: jumping into the gunship trigger lands the hero before the dialogue', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await startLevel3(page);
  await finishDialogue(page);

  await placeHero(page, 47, 10);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');

  const state = await hero(page);
  expect(state.inCutscene).toBe(true);
  expect(state.onGround).toBe(true);
  expect(state.y).toBe(STANDING_Y);
  expect(errors).toEqual([]);
});

test('level 3: crawling against the sandbags does not pass through them', async ({ page }) => {
  const errors = collectErrors(page);
  await startLevel3(page);
  await finishDialogue(page);

  // Start the gunship fight (it opens with a dialogue), then walk to the
  // first sandbags (column 57) and crawl into them.
  await placeHero(page, 51, 10);
  await finishDialogue(page);
  await page.evaluate(() =>
    (window as { __DECODIFY_STATE__?: any }).__DECODIFY_STATE__.setHp(100),
  );
  await placeHero(page, 54, 10);
  await hold(page, 'ArrowRight', 1000);
  const flush = (await hero(page)).x;

  await page.keyboard.down('ArrowDown');
  await hold(page, 'ArrowRight', 1200);
  await page.keyboard.up('ArrowDown');

  const sandbagsLeftEdge = 57 * TILE + TILE / 2 - 20;
  expect((await hero(page)).x).toBeLessThanOrEqual(flush);
  expect((await hero(page)).x).toBeLessThan(sandbagsLeftEdge);
  expect(errors).toEqual([]);
});
