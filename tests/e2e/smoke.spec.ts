import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

/** localStorage flag the intro sets once it has been watched or skipped. */
const INTRO_SEEN_KEY = 'decodify.introSeen';

async function bootToTitle(page: Page, { introSeen = true } = {}): Promise<void> {
  // Level tests start as a returning player, so ENTER on the menu continues
  // instead of starting the story. The intro has its own test below.
  if (introSeen) {
    await page.addInitScript((key) => localStorage.setItem(key, '1'), INTRO_SEEN_KEY);
  }
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  // The main menu: number keys start a level directly (1 = Level 1).
  await page.waitForTimeout(1500);
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(1100);

  const scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks Level 2 and Enter starts its forest walk', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('level-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      return game.scene.isActive('Level2Walk');
    },
    null,
    { timeout: 8000 },
  );

  expect(errors, errors.join('\n')).toEqual([]);
});

/** Convert game coordinates (960x540) to page coordinates on the scaled canvas. */
async function toPage(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  return { x: box.x + (x * box.width) / 960, y: box.y + (y * box.height) / 540 };
}

test('siege: drag back and release fires a shell, and winning reaches the result', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScene('Title').scene.start('Siege', { levelId: 'level-2', intro: 'none' });
  });
  await page.waitForFunction(() =>
    (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Siege'),
  );
  await page.waitForTimeout(400);

  // Grab the cannon (pivot 112,394) and pull down-left, then let go.
  const from = await toPage(page, 112, 394);
  const to = await toPage(page, 20, 470);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();

  const fired = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Siege');
    return scene.shells.filter((s: { owner: string }) => s.owner === 'player').length;
  });
  expect(fired).toBe(1);

  // Shell should land somewhere within a few seconds.
  await page.waitForFunction(
    () => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Siege');
      return !scene.shells.some((s: { owner: string }) => s.owner === 'player');
    },
    null,
    { timeout: 8000 },
  );

  // Force the win path: knock the outpost out and check the result screen.
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Siege');
    scene.damage('enemy', 999, 'player');
    scene.checkEnd();
  });
  // The victory plays a rescue scene with dialogue; press through it.
  for (let i = 0; i < 40; i++) {
    const done = await page.evaluate(() =>
      (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    );
    if (done) break;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );
  const outcome = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Result').result.outcome,
  );
  expect(outcome).toBe('complete');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('first run plays the intro, and skipping it starts 1-1 with the soldier', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page, { introSeen: false });

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('Intro');
  await page.waitForTimeout(1500);

  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Game');

  const state = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return {
      level: scene.levelDef.id,
      texture: scene.player.texture.key,
      introSeen: localStorage.getItem('decodify.introSeen'),
    };
  });
  expect(state).toEqual({ level: '1-1', texture: 'soldier', introSeen: '1' });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('main menu: locked levels do not start, unlocked ones do, story starts the intro', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.waitForTimeout(1500);

  // A fresh save has only Level 1 unlocked: 2 does nothing, 1 starts it.
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(800);
  expect(await activeScenes(page)).toContain('Title');
  await page.keyboard.press('Digit1');
  await expect.poll(() => activeScenes(page)).toContain('Game');

  // Back on the menu: a returning player starts on "Continue"; one step left
  // is "Start story", which plays the whole story from the intro.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScene('Game').scene.start('Title');
  });
  await expect.poll(() => activeScenes(page)).toContain('Title');
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('Intro');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('judge shortcut: U on Level Select unlocks every level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.waitForTimeout(1500);

  // L on the main menu opens Level Select; a fresh save has Level 4 locked.
  await page.keyboard.press('KeyL');
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');
  const lockedCount = () =>
    page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const cards = game.scene.getScene('LevelSelect').cards as { locked: boolean }[];
      return cards.filter((card) => card.locked).length;
    });
  expect(await lockedCount()).toBeGreaterThan(0);

  await page.keyboard.press('KeyU');
  await expect.poll(lockedCount).toBe(0);

  // Number keys quick-play: 4 starts the last level straight away.
  await page.keyboard.press('Digit4');
  await expect.poll(() => activeScenes(page)).toContain('Level4');
  expect(errors, errors.join('\n')).toEqual([]);
});

/** Read the audio state the game exposes for tests. */
async function audioState(page: Page): Promise<{ track: string | null; muted: boolean }> {
  return page.evaluate(() => {
    const audio = (window as { __DECODIFY_AUDIO__?: any }).__DECODIFY_AUDIO__;
    return { track: audio.music.current, muted: audio.sfx.isMuted };
  });
}

test('sound (Challenge 11): music per scene, jump sound, M mutes and is remembered', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.waitForTimeout(500);

  // The menu has its own looping track.
  await expect.poll(async () => (await audioState(page)).track).toBe('menu');

  // Level 1 switches to the jungle track, and jumping plays the jump sound.
  await page.keyboard.press('Digit1');
  await expect.poll(() => activeScenes(page)).toContain('Game');
  await expect.poll(async () => (await audioState(page)).track).toBe('jungle');
  await page.evaluate(() => {
    const audio = (window as { __DECODIFY_AUDIO__?: any }).__DECODIFY_AUDIO__;
    const jump = audio.sfx.jump.bind(audio.sfx);
    audio.jumps = 0;
    audio.sfx.jump = () => {
      audio.jumps += 1;
      jump();
    };
  });
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await expect
    .poll(() =>
      page.evaluate(() => (window as { __DECODIFY_AUDIO__?: any }).__DECODIFY_AUDIO__.jumps),
    )
    .toBeGreaterThan(0);

  // M mutes instantly, and the choice survives a reload.
  expect((await audioState(page)).muted).toBe(false);
  await page.keyboard.press('KeyM');
  expect((await audioState(page)).muted).toBe(true);
  await page.reload();
  await page.waitForFunction(() => (window as { __DECODIFY__?: any }).__DECODIFY__?.isBooted);
  await expect.poll(() => activeScenes(page)).toContain('Title');
  expect((await audioState(page)).muted).toBe(true);

  expect(errors, errors.join('\n')).toEqual([]);
});
