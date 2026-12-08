import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, sceneFor, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

interface Card {
  /** `null` marks the Prologue card, which replays the intro story. */
  level: LevelDef | null;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    // Fields survive scene.restart() (U = unlock all): drop the old, destroyed cards.
    this.cards = [];
    this.selected = 0;
    const theme = resolveTheme('meadow');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 64, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 106, 'Beat a level to unlock the next one', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#e6f0ff',
      })
      .setOrigin(0.5);

    let worldIndex = 0;
    for (const world of WORLDS) {
      this.add
        .text(GAME.WIDTH / 2, 168 + worldIndex * 210, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);

      const rowY = 168 + worldIndex * 210 + 108;
      // The first row opens with the Prologue card that replays the story.
      const slots = world.levels.length + (worldIndex === 0 ? 1 : 0);
      let slot = 0;
      if (worldIndex === 0) this.createStoryCard(slot++, slots, rowY);
      world.levels.forEach((level) => this.createCard(world, level, slot++, slots, rowY));
      worldIndex += 1;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        '← →  select      ENTER  play      P  prologue      1-9  quick play      U  unlock all      ESC  back',
        { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    // Start on the first level so ENTER plays; the Prologue sits one step left.
    this.select(this.cards.findIndex((card) => card.level !== null));

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown-P', () => this.scene.start(SCENES.INTRO));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      // Number keys pick levels only, so 1 is still Level 1.
      const levelCards = this.cards.filter((card) => card.level !== null);
      const target = levelCards[Number(match[1]) - 1];
      if (target) {
        this.select(this.cards.indexOf(target));
        this.startSelected();
      }
    });
  }

  /** Card size and position for slot `slot` of `slots` in one row. */
  private cardLayout(slot: number, slots: number): { x: number; width: number; height: number } {
    const gap = 24;
    const width = Math.min(230, (GAME.WIDTH - 60 - (slots - 1) * gap) / slots);
    const total = slots * width + (slots - 1) * gap;
    return { x: GAME.WIDTH / 2 - total / 2 + width / 2 + slot * (width + gap), width, height: 168 };
  }

  private createStoryCard(slot: number, slots: number, y: number): void {
    const { x, width, height } = this.cardLayout(slot, slots);
    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    const label = this.add
      .text(0, -height / 2 + 8, 'PROLOGUE', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffd166',
      })
      .setOrigin(0.5, 0);
    const title = this.add
      .text(0, -22, 'The Ambush', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: width - 30 },
      })
      .setOrigin(0.5);
    const blurb = this.add
      .text(0, 34, 'how the mission began', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#b9c9dd',
      })
      .setOrigin(0.5);
    const badge = this.add
      .text(0, height / 2 - 26, '▶ WATCH STORY', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);
    this.addCard(null, x, y, width, height, frame, [frame, label, title, blurb, badge], false);
  }

  private addCard(
    level: LevelDef | null,
    x: number,
    y: number,
    width: number,
    height: number,
    frame: Phaser.GameObjects.Rectangle,
    parts: Phaser.GameObjects.GameObject[],
    locked: boolean,
  ): void {
    const container = this.add.container(x, y, parts);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked });
  }

  private createCard(_world: World, level: LevelDef, slot: number, slots: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const { x, width, height } = this.cardLayout(slot, slots);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -22, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 30 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(0, 34, best ? `best  ${best.coins} coins  ·  ${best.score} pts` : 'not played yet', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 26, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    this.addCard(level, x, y, width, height, frame, [frame, number, name, stats, badge], !unlocked);
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.level === null) {
      this.scene.start(SCENES.INTRO);
      return;
    }

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(sceneFor(card.level), { levelId: card.level.id });
  }
}
