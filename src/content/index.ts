import { registerEntity } from '@/core/Registry';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Brawler } from '@/entities/enemies/Brawler';
import { Gunner } from '@/entities/enemies/Gunner';
import { Captive } from '@/entities/combat/Captive';
import { Checkpoint } from '@/entities/combat/Checkpoint';
import { Gate } from '@/entities/combat/Gate';
import { GrenadePickup } from '@/entities/combat/GrenadePickup';
import { KnifePickup } from '@/entities/combat/KnifePickup';
import { Mine } from '@/entities/combat/Mine';
import { placeMineSign } from '@/core/props';
import { tileFloor } from '@/entities/soldierBody';
import { Trigger } from '@/entities/combat/Trigger';
import { CAST } from '@/content/story';
// Level "Labib" registers its own object types (labib.*).
import '@/levels/labib';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------------ jungle combat */

// Kukichin Bahini soldiers (painted enemy sheet): melee brawler and ridge gunner.
registerEntity('enemy.brawler', (scene, spec) => new Brawler(scene, spec.x, spec.y));
registerEntity('enemy.gunner', (scene, spec) => new Gunner(scene, spec.x, spec.y));

// A tied-up squadmate. `"name"` defaults to the first captive in story.ts.
registerEntity(
  'captive',
  (scene, spec) => new Captive(scene, spec.x, spec.y, String(spec.name ?? CAST.captives[0])),
);

registerEntity('mine', (scene, spec) => Mine.fromSpec(scene, spec.x, spec.y));
// "সাবধান! মাইন" (Careful! Mines): put one before every minefield.
registerEntity('sign.mines', (scene, spec) => placeMineSign(scene, spec.x, tileFloor(spec.y)));

// `"respawnMs": 4000` turns a pickup into a supply crate that refills.
registerEntity(
  'pickup.grenade',
  (scene, spec) =>
    new GrenadePickup(scene, spec.x, spec.y, Number(spec.amount ?? 1), Number(spec.respawnMs ?? 0)),
);
registerEntity('pickup.knife', (scene, spec) => new KnifePickup(scene, spec.x, spec.y + 16));

registerEntity('gate', (scene, spec) => new Gate(scene, spec.x, spec.y));
registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

// Invisible story zone: `"w"`/`"h"` in tiles, `"event"` handled in missions.ts.
registerEntity('trigger', (scene, spec) => {
  const tile = scene.level.tileSize;
  return new Trigger(
    scene,
    spec.x,
    spec.y,
    Number(spec.w ?? 1) * tile,
    Number(spec.h ?? 1) * tile,
    String(spec.event ?? ''),
  );
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
