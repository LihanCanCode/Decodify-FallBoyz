import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, sceneFor } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import type { LevelDef } from '@/types';

interface Card {
  /** `null` marks the Prologue card, which replays the intro story. */
  level: LevelDef | null;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

interface LevelSelectData {
  /** Set after U, to confirm that every level is now open. */
  unlocked?: boolean;
}

const CARD_GAP = 20;
const CARD_HEIGHT = 176;
const ROW_Y = 300;

/** Every level in the game, in story order. */
function storyLevels(): LevelDef[] {
  return WORLDS.flatMap((world) => world.levels);
}

/**
 * Level select. Shows the prologue and every level, greys out locked ones,
 * and starts the chosen level. Progression is read from the save file.
 *
 * Judge shortcut: U calls `SaveManager.unlockAll(...)` so every level can be
 * played straight away. Reached from the main menu (L or the LEVEL SELECT
 * button) and from Pause (Q).
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data: LevelSelectData = {}): void {
    this.cards = [];
    createBackground(this, resolveTheme('jungle'), GAME.WIDTH);
    // Dim the jungle (its water and vines draw above the tile layer) so the cards read.
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.45)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 1);

    this.add
      .text(GAME.WIDTH / 2, 70, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(
        GAME.WIDTH / 2,
        114,
        data.unlocked ? 'All levels unlocked' : 'Beat a level to unlock the next one',
        {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: data.unlocked ? '#7ef2d0' : '#e6f0ff',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    const levels = storyLevels();
    const slots = levels.length + 1;
    this.createStoryCard(0, slots);
    levels.forEach((level, i) => this.createLevelCard(level, i, i + 1, slots));

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        '← →  select    ENTER  play    P  prologue    1-9  quick play    U  unlock all    ESC  main menu',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
          backgroundColor: '#00000088',
          padding: { x: 8, y: 4 },
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    // Start on Level 1 so ENTER plays; the Prologue sits one step left.
    this.select(1);
    this.bindKeys();
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => this.select(this.selected - 1));
    kb?.on('keydown-RIGHT', () => this.select(this.selected + 1));
    kb?.on('keydown-A', () => this.select(this.selected - 1));
    kb?.on('keydown-D', () => this.select(this.selected + 1));
    kb?.on('keydown-ENTER', () => this.startSelected());
    kb?.on('keydown-SPACE', () => this.startSelected());
    // Judge shortcut: open every level at once.
    kb?.on('keydown-U', () => {
      save.unlockAll(storyLevels().map((level) => level.id));
      this.scene.restart({ unlocked: true });
    });
    kb?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    kb?.on('keydown-P', () => this.startPrologue());
    kb?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      // Number keys pick levels only, so 1 is still Level 1.
      const index = Number(match[1]);
      if (index >= this.cards.length) return;
      this.select(index);
      this.startSelected();
    });
  }

  /** Card size and centre x for slot `slot` of `slots`. */
  private cardLayout(slot: number, slots: number): { x: number; width: number } {
    const width = Math.min(210, (GAME.WIDTH - 60 - (slots - 1) * CARD_GAP) / slots);
    const total = slots * width + (slots - 1) * CARD_GAP;
    return { x: GAME.WIDTH / 2 - total / 2 + width / 2 + slot * (width + CARD_GAP), width };
  }

  private createStoryCard(slot: number, slots: number): void {
    this.addCard(null, slot, slots, false, {
      label: 'PROLOGUE',
      labelColor: '#ffd166',
      title: 'The Ambush',
      detail: 'how the mission began',
      badge: '▶ WATCH',
      badgeColor: '#ffd166',
    });
  }

  private createLevelCard(level: LevelDef, index: number, slot: number, slots: number): void {
    const unlocked = save.isUnlocked(level.id);
    const best = save.bestFor(level.id);
    this.addCard(level, slot, slots, !unlocked, {
      label: `LEVEL ${index + 1}`,
      labelColor: '#9fb4cc',
      title: level.name,
      detail: best ? `best  ${best.score} pts` : 'not played yet',
      badge: unlocked ? 'PLAY' : 'LOCKED',
      badgeColor: unlocked ? '#7ef2d0' : '#c98a8a',
    });
  }

  private addCard(
    level: LevelDef | null,
    slot: number,
    slots: number,
    locked: boolean,
    text: {
      label: string;
      labelColor: string;
      title: string;
      detail: string;
      badge: string;
      badgeColor: string;
    },
  ): void {
    const { x, width } = this.cardLayout(slot, slots);
    const h = CARD_HEIGHT;
    const frame = this.add.rectangle(0, 0, width, h, 0x16202e, 0.94).setOrigin(0.5);
    const mono = { fontFamily: GAME.MONO, fontSize: '12px' };
    const parts = [
      frame,
      this.add
        .text(0, -h / 2 + 10, text.label, { ...mono, fontSize: '13px', color: text.labelColor })
        .setOrigin(0.5, 0),
      this.add
        .text(0, -18, text.title, {
          fontFamily: GAME.FONT,
          fontSize: '20px',
          color: locked ? '#7d8ea6' : '#ffffff',
          align: 'center',
          wordWrap: { width: width - 20 },
        })
        .setOrigin(0.5),
      this.add.text(0, 32, text.detail, { ...mono, color: '#b9c9dd' }).setOrigin(0.5),
      this.add
        .text(0, h / 2 - 26, text.badge, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: text.badgeColor,
        })
        .setOrigin(0.5),
    ];

    const container = this.add.container(x, ROW_Y, parts).setDepth(DEPTH.hud);
    container.setSize(width, h).setInteractive({ useHandCursor: true });
    const index = this.cards.length;
    container.on('pointerover', () => this.select(index));
    container.on('pointerdown', () => {
      this.select(index);
      this.startSelected();
    });
    this.cards.push({ level, frame, locked });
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

  /** The intro, then the story carries on into Level 1. */
  private startPrologue(): void {
    const first = storyLevels()[0];
    if (first) gameState.startRun(first.id);
    this.scene.start(SCENES.INTRO);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;
    if (card.level === null) {
      this.startPrologue();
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
