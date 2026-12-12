import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel, sceneFor } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import { Button } from '@/ui/Button';
import { showRankBadge } from '@/ui/RankBadge';
import type { RunResult } from '@/types';

/** Where the three blocks sit when a rank is shown. */
const RANK_LAYOUT = {
  statsX: GAME.WIDTH / 2 - 380,
  playX: GAME.WIDTH / 2 - 110,
  badgeX: GAME.WIDTH / 2 + 340,
} as const;

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 118, data.title ?? (complete ? 'LEVEL COMPLETE' : 'GAME OVER'), {
        fontFamily: GAME.FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 172, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const lines = data.stats
      ? data.stats
      : complete
        ? [
            `Ammo collected    ${data.coins}`,
            `Score             ${data.score}`,
            `Lives remaining   ${data.lives}`,
          ]
        : [`Ammo collected    ${data.coins}`, `Score             ${data.score}`];

    // With a rank: stats on the left, how it was played in the middle, the
    // stamped rank on the right. Without one: the stats centred, as before.
    const rank = complete ? data.rank : undefined;
    const statStyle = {
      fontFamily: GAME.MONO,
      fontSize: '17px',
      color: '#dbe7ff',
      align: rank ? 'left' : 'center',
      lineSpacing: 8,
    };
    this.add
      .text(rank ? RANK_LAYOUT.statsX : GAME.WIDTH / 2, 226, lines.join('\n'), statStyle)
      .setOrigin(rank ? 0 : 0.5, 0)
      .setDepth(DEPTH.overlay);
    if (rank) {
      this.add
        .text(RANK_LAYOUT.playX, 226, rank.lines.join('\n'), { ...statStyle, color: '#c8f0dc' })
        .setDepth(DEPTH.overlay);
      showRankBadge(this, RANK_LAYOUT.badgeX, 282, rank.rank, DEPTH.overlay + 1);
    }

    if (complete && best && !data.stats) {
      this.add
        .text(
          GAME.WIDTH / 2,
          rank ? 340 : 316,
          `best on this level   ${best.coins} ammo  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 392, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 452, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 392, complete ? 'Main menu' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 452, complete ? 'Play again' : 'Main menu', {
        onClick: () => (complete ? this.retry() : this.toSelect()),
      });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  main menu'
          : 'ENTER / ESC  main menu      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(sceneFor(getLevel(levelId)), { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(this.result.retryScene ?? sceneFor(getLevel(this.result.levelId)), {
      levelId: this.result.levelId,
    });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.TITLE);
  }
}
