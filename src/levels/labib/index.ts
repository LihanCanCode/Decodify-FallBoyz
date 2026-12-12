import { DEPTH, GAME } from '@/config/game';
import { wearGear } from '@/core/squadSheets';
import { SHEETS, frameOf } from '@/content/characters';
import { CAPTIVE_TINTS } from '@/content/story';
import { RESCUED_HERE } from './story';
import { registerEntity } from '@/core/Registry';
import type { TilePoint } from '@/types';
import { Helicopter } from './Helicopter';
import { Helper } from './Helper';
import { LabibDirector } from './LabibDirector';
import { LandingZone, Sandbags } from './landingZone';
import { CipherTerminal, Gate, IntelPage, Overhang, type GateKind } from './props';
import { labibWorld, type Checkpoint } from './world';

/**
 * Level "Labib" (story level 3): rescued friend at your side, a Kalnaag Bahini
 * gunship, four intel pages and a cipher vault whose password is DECODIFY.
 *
 * Importing this module registers the level's object types (done from
 * src/content/index.ts). Other hooks:
 *   - `labib.json`            listed in src/levels/worlds.ts
 *   - `preloadLabib` / `registerLabib`  in PreloadScene (src/scenes/BootScene.ts)
 *   - `LabibPuzzleScene`      in the scene list (src/main.ts)
 */

export { preloadLabib, registerLabib } from './assets';
export { LabibPuzzleScene } from './PuzzleScene';

const TILE = GAME.TILE_SIZE;
const px = (tile: number) => tile * TILE + TILE / 2;

registerEntity('labib.director', (scene, spec) => {
  const checkpoints = (spec.checkpoints ?? {}) as Partial<Record<Checkpoint, TilePoint>>;
  return new LabibDirector(scene, { checkpoints });
});

registerEntity('labib.helper', (scene, spec) => {
  const helper = new Helper(scene, spec.x, spec.y);
  labibWorld(scene).helper = helper;
  return helper;
});

registerEntity('labib.gunship', (scene, spec) => {
  const heli = new Helicopter(scene, spec.x, spec.y);
  const groundRow = Number(spec.groundRow ?? 12);
  labibWorld(scene).gunship = {
    heli,
    triggerX: px(Number(spec.trigger)),
    arena: {
      left: px(Number(spec.arenaLeft)),
      right: px(Number(spec.arenaRight)),
      groundY: groundRow * TILE,
    },
  };
  return heli;
});

registerEntity('labib.intel', (scene, spec) => {
  // `"dropsFrom": "gunship"`: hidden until the gunship crashes and drops it.
  const page = new IntelPage(
    scene,
    spec.x,
    spec.y,
    Number(spec.page ?? 1),
    spec.dropsFrom === 'gunship',
  );
  labibWorld(scene).intel.push(page);
  return page;
});

registerEntity('labib.terminal', (scene, spec) => {
  const terminal = new CipherTerminal(scene, spec.x, spec.y);
  labibWorld(scene).terminal = terminal;
  return terminal;
});

registerEntity('labib.gate', (scene, spec) => {
  const id = String(spec.id ?? 'gate');
  const kind: GateKind = spec.kind === 'vault' ? 'vault' : 'laser';
  const gate = new Gate(
    scene,
    spec.x,
    spec.y,
    id,
    kind,
    Number(spec.height ?? 4),
    spec.closed !== false,
  );
  labibWorld(scene).gates.set(id, gate);
  return gate;
});

// The captive held in the vault (Multazam): waits behind the vault door, drawn
// behind it until it slides open.
registerEntity('labib.captive', (scene, spec) => {
  const sprite = scene.add
    .sprite(spec.x, spec.y + TILE / 2 + 1, SHEETS.heroUnarmed, frameOf('hurt', 1))
    .setOrigin(0.5, 1)
    .setFlipX(true)
    .setTint(CAPTIVE_TINTS[2])
    .setDepth(DEPTH.tiles - 1);
  wearGear(sprite, 2);
  const label = scene.add
    .text(spec.x, spec.y + TILE / 2 + 4, RESCUED_HERE, {
      fontFamily: GAME.FONT,
      fontSize: '11px',
      color: '#bfe3ff',
    })
    .setOrigin(0.5, 0)
    .setDepth(DEPTH.tiles - 1);
  sprite.once('destroy', () => label.destroy());
  return sprite;
});

// `x`..`to` columns, standing on the floor of row `y`; `gap` px of headroom.
registerEntity('labib.overhang', (scene, spec) => {
  // The loader has already turned x / y into the pixel centre of the tile.
  const floorY = spec.y + TILE / 2;
  const rock = new Overhang(
    scene,
    Math.round((spec.x - TILE / 2) / TILE),
    Number(spec.to),
    floorY,
    Number(spec.gap ?? 40),
    Number(spec.thick ?? 2),
  );
  labibWorld(scene).overhangs.push(rock);
  return rock;
});

registerEntity('labib.lz', (scene, spec) => {
  const from = Number(spec.from ?? spec.x);
  const to = Number(spec.to ?? spec.x);
  const lz = new LandingZone(scene, from, to, Number(spec.groundRow ?? 12));
  labibWorld(scene).lz = lz;
  return lz;
});

registerEntity('labib.sandbags', (scene, spec) => {
  const bags = new Sandbags(scene, spec.x, spec.y);
  const cover = labibWorld(scene).cover;
  cover.push(bags);
  cover.sort((a, b) => a.x - b.x);
  return bags;
});
