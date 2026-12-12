# Level "Labib" (story level 3)

One captive is rescued per level: Labib (Level 1), Jehad (Level 2), **Multazam (this level)**, Neel (Level 4). Jehad, freed at the end of Level 2, starts this level with Lihan. The vault code is `FINAL_CODE` (`DECODIFY`) from `src/content/story.ts`, the same code Level 4's lock asks for. The level uses the `rifle` loadout, so the hero carries his rifle (the squad's rifle sheet, as in Levels 2 and 4).

1. **Opening.** Jehad thanks Lihan and explains that the vault's codebook was torn into 4 INTEL pages hidden around the hills. He is still weak from his cage, so he stays at the start for the whole level and talks over the radio (bottom-of-screen messages) once Lihan is out of sight.
2. **Gunship at the landing zone.** The arena is a Kukichin Bahini helicopter landing zone (LZ-7): open ground with sandbag cover, a radio mast, a flag, fuel drums and a supply tent. Crossing in closes a laser fence behind you and the gunship attacks.
   - **Mouse aiming is on for this fight only**: aim with the mouse, left click (or F) to fire. Everywhere else F fires straight ahead.
   - High passes: it sweeps across the zone dropping bombs. Shoot it as it passes overhead.
   - Gun duels: it drops low on the far side, flashes "!", and fires bursts aimed at where you stood. Get behind the sandbags or keep moving. Sandbags stop every shot both ways: you can't fire through them, even pressed right up against them, so step out or jump on top to shoot back.
   - At half health it starts smoking; Jehad radios about a medkit, which comes flying out of the supply tent (+35 HP, like Level 4's medkits; a spare life if your health is already full).
   - When it crashes, INTEL page 2 (the pilot's copy) tumbles out of the wreck, and the east fence opens.
3. **Intel hunt.** The four pages are spread across the map:
   - a ledge near the start
   - the gunship wreck (the pilot carried one)
   - a high ledge reached by spring
   - under a rock overhang past the river: too low to walk under, so crouch-shuffle in (hold S and move)
4. **Cipher vault.** The terminal only boots with all 4 pages. The door reads `GHFRGLIB`, which is `DECODIFY` shifted forward 3 letters (a Caesar cipher). The pages teach the shift and the wrap-around. Decode it on the 8 letter wheels to open the vault, free Multazam, then reach the exit.

If you die after a checkpoint (arena entrance, then after the gunship), you respawn there with your intel kept. Restarting with R, or starting from level select, begins from scratch.

## Files

| File               | What it does                                                           |
| :----------------- | :--------------------------------------------------------------------- |
| `labib.json`       | Map and objects (validated by `npm run validate`)                      |
| `story.ts`         | All names, dialogue, shouts, tips and the 4 intel texts                |
| `cipher.ts`        | Caesar wheel helpers (unit tested in `tests/unit/labibCipher.test.ts`) |
| `LabibDirector.ts` | The level script: story, fight, intel, terminal, checkpoints, overlay  |
| `Helper.ts`        | Jehad, the follower AI (follow, hop gaps, crawl, take cover, catch up) |
| `landingZone.ts`   | The landing zone scenery and the sandbag cover                         |
| `Helicopter.ts`    | The gunship boss and its attack pattern                                |
| `props.ts`         | Intel page, cipher terminal, laser and vault gates, medkit             |
| `PuzzleScene.ts`   | The cipher lock screen                                                 |
| `assets.ts`        | Helper animations and the generated art                                |
| `world.ts`         | Per-run object lookup and checkpoint memory                            |
| `index.ts`         | Registers the `labib.*` object types                                   |

The helper is Jehad, so he wears his Level 2 look: the squad's rifle sheet (`SHEETS.hero`) in his captive tint (`CAPTIVE_TINTS[1]`). He needs no art of his own.

## Hooks outside this folder

- `src/levels/worlds.ts`: level list (Level 3 slot)
- `src/content/index.ts`: imports this folder to register its types
- `src/scenes/BootScene.ts`: `preloadLabib` / `registerLabib`
- `src/main.ts`: `LabibPuzzleScene` in the scene list
- `src/scenes/GameScene.ts`: small generic additions any level can use:
  - the `WORLD_READY` event, `respawned`, `isOver`, public `burst()`
  - angled shots (`onFire` passes an angle) and `shotBlockers` (cover the hero cannot shoot through)
- `src/entities/Player.ts`: `setMouseAim()` (rifle only; this level turns it on for the gunship fight)
- `src/types.ts` / `src/systems/LevelManager.ts`: `clearings` (no jungle scenery over the landing zone)
- `src/config/theme.ts` / `src/core/background.ts`: the `jungleAfternoon` lighting
- The level also uses the team's systems: `hurtPlayer`, `inCutscene` + `player.frozen` for dialogue, the death `respawn` flag, and god mode (`?god`, key 0). Play it directly with `?level=labib` or `npm run play:labib`.
