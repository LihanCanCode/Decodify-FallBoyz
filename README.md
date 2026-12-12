# Decodify: Operation Homecoming

**Decodify** is a story-driven 2D action platformer built with Phaser 3 and TypeScript for the **Decode December: Online Preliminary Hackathon**. It started from the two-level Decodify starter kit and grew into a prologue, four levels and an ending.

> At 04:00 in the Bandarban hill tracts, Team FallBoyz's truck is ambushed by the Kukichin Bahini militia. Four soldiers are dragged away, and Jessan dies in Lihan's arms after one last request: _bring them home_. Each level rescues one captive, until the last one is freed and the squad walks home at sunrise.

**Play it live: <https://decodify-chi.vercel.app>**

## Quick start

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by the script policy.

## The story and the levels

|    #     | Level                              | What you do                                                                                                                                                                                                                                                                                                                                    | Rescued |
| :------: | :--------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-----: |
| Prologue | **The Ambush**                     | Cutscene: the truck is hit by an RPG, the captives are dragged away and Jessan dies.                                                                                                                                                                                                                                                             |         |
|    1     | **Boga Lake Minefield** (morning)  | No gun, only fists. Duck the knife throwers' blades, jump the blinking mines and take the first knife fighter's blade. A sergeant on a tower holds Labib with the only rifle, and only a lobbed grenade can reach him. At the very end a hidden pressure mine clicks under you: mash R to jam it.                                             | Labib  |
|    2     | **Siege of Ruma** (afternoon)      | Walk the forest with Labib while he explains where Jehad is held. Then fight an artillery duel over a mountain: drag back from the cannon like a slingshot, read the arc, and flatten the outpost before it flattens you. The shells dig craters in the ground.                                                                               |  Jehad  |
|    3     | **Gunship over Thanchi** (dawn)    | Jehad stays behind on the radio. A Kukichin Bahini gunship attacks the landing zone. Aim with the mouse, hide behind sandbags when it flashes "!", and shoot it down. Then find four torn INTEL pages that teach a Caesar cipher, and decode the vault door (`GHFRGLIB`) to free Multazam.                                                            |  Multazam  |
|    4     | **Myanmar Base Camp** (midnight)   | Night assault on the militia base: knife fighters, gunners, bombers, shield brutes and an ambush. A storm breaks as the boss, the **Kukichin Commandar**, drops in. Beat him, enter the code from Level 3 to defuse his bomb, and free Neel. When the boss rises again, the whole rescued squad makes a last stand, and the final shot plays in slow motion. |  Neel  |
|  Ending  | **Above the base camp, 05:41**     | The squad walks home and the sun rises exactly as they reach Jessan's memorial.                                                                                                                                                                                                                                                                  |         |

Lihan is the same green-camo soldier throughout: bare-handed, then with a knife in Level 1, at the cannon in Level 2, and with his rifle in Levels 3 and 4. Every captive he rescues wears the hero's own art in his squad tint, and keeps that look in every scene he appears in.

## Custom mechanics and entities

- **Shared health:** an HP bar (100) plus 3 hearts in every on-foot level. Bullets, strikes, contact and blasts each take a fixed amount (`DAMAGE` in `src/systems/GameState.ts`). An empty bar costs a heart.
- **Tap-to-lob grenades:** tap G and the hero lobs a grenade in a clean arc at the nearest enemy ahead, high enough to clear walls (`src/systems/GrenadeAim.ts`).
- **Melee loadouts:** punches, a knife pickup, kneeling, and crawling through low gaps.
- **Enemies:**
  - knife fighters, knife throwers, rifle gunners, bombers and shield brutes;
  - a tower sniper (Level 1), an artillery outpost (Level 2), a gunship boss (Level 3);
  - a final boss with rifle bursts to duck, lobbed grenades with landing markers, a rolling machete lunge, a wall-slamming charge, and an enraged second phase (Level 4).
- **Hazards:** pressure mines (including one that has to be jammed), gates, checkpoints, a laser fence, sandbag cover that blocks shots both ways, and destructible terrain in the siege.
- **Puzzles:** the Caesar-cipher vault (letter wheels) in Level 3, and the bomb code lock in Level 4 that needs the same word.
- **Friendly AI:** a freed captive follows the hero, hops gaps, crawls, takes cover and catches up if left behind.
- **Cutscene system:** letterbox bars, camera moves, dialogue at the top of the screen with character portraits, and a HUD that steps aside while a dialogue box is open.
- **Weather and light:** a lightning storm, slow motion for the last shot, and a timed sunrise in the ending.
- **Main menu:** live level previews in each level's time of day. Levels unlock as you progress.

## Controls

| Action                                        | Keys                                                           |
| :-------------------------------------------- | :------------------------------------------------------------- |
| Move                                          | `A` / `D` or Left / Right                                      |
| Jump                                          | `Space`, `W`, `Z`, or Up                                       |
| Punch, or shoot with a rifle                  | `F`, `J`, or `X`                                               |
| Lob a grenade (tap)                           | `G` or `K`                                                     |
| Knife (Level 4)                               | `E`                                                            |
| Kneel / crouch-walk                           | `S` or Down (move while held)                                  |
| Aim + shoot (Level 3 gunship fight)           | Mouse to aim, left click to fire                               |
| Siege cannon (Level 2)                        | Drag back from the cannon and release                          |
| Advance dialogue                              | `Enter`, `Space`, or click                                     |
| Pause / resume                                | `Esc` or `P` (in Pause: `R` restart, `Q` quit to Level Select) |
| Restart level                                 | `R`                                                            |
| Mute / unmute sound and music (remembered)    | `M`                                                            |
| Skip the intro / walk                         | `Esc`                                                          |
| Open Level Select (main menu)                 | `L`, or the LEVEL SELECT button                                |
| Quick-play a level (menu or Level Select)     | `1` to `4`                                                     |
| Unlock all levels (Level Select or main menu) | `U`                                                            |
| Tuning panel                                  | `~` (backtick)                                                 |
| Erase saved progress                          | `R` twice on the main menu                                     |

Touch devices get on-screen controls automatically.

### Sound and music

Every sound and every music track is generated in code with the Web Audio API (`src/systems/Sfx.ts`, `src/systems/Music.ts`). There are no audio files, so there is nothing to license and nothing that can fail to load, and the game plays silently if a browser has no audio.

- **Sound effects:** jump, coin (pitch varies per pickup), stomp, shots, explosions, pickups, rain, thunder and more.
- **Music:** one looping track per setting, switched automatically by scene (`src/systems/musicMap.ts`): main menu, Level 1 jungle, Level 2 march and siege, Level 3 gunship chase, Level 4 night finale. The intro and the ending keep their own sound design.
- **Mute:** `M` mutes everything instantly and the choice is remembered across reloads. The music drops in volume while the game is paused.

## Note for judges

- **Unlock everything:** open Level Select (`L` or the LEVEL SELECT button on the main menu, or `Q` from Pause), then press **`U`**. It calls `SaveManager.unlockAll(...)` in `src/scenes/LevelSelectScene.ts`. `U` also works on the main menu.
- **Dev god mode:** in `npm run dev` only, add `?god` to the URL or press `0` to toggle invincibility. It does not exist in production builds.

## Offline and AI behaviour

The game makes **no AI or network calls at runtime**. All dialogue, levels and enemy behaviour are written in the code and level data, so it boots and plays from start to finish with no AI server, API key or internet connection. The starter's optional client (`src/ai/client.ts`) is still in the repo but is not used. We did not enter the optional AI bonus track.

## Project map

```text
src/
  main.ts                 Phaser config + scene list
  content/                story text, cast, player specs, missions, sprite sheets
  entities/               Player, Level 1 combat entities and enemies
  level2/                 Level 2: forest walk + artillery siege
  levels/labib/           Level 3: gunship, intel pages, cipher vault, helper AI
  level4/                 Level 4: night base, enemies, boss, finale, ending
  menu/                   animated main menu with live level previews
  scenes/                 Boot, Intro, LevelSelect, Game, HUD, Pause, Result
  systems/                input, save, run state (HP, lives), grenades, sound, god mode
  ui/                     dialogue box, buttons, tuning panel, touch controls
scripts/                  sprite slicing, level validator, submission check
tests/                    Vitest unit tests + Playwright end-to-end tests
```

## Scripts

| Command            | What it does                                                          |
| :----------------- | :-------------------------------------------------------------------- |
| `npm run dev`      | Start the Vite dev server                                             |
| `npm run check`    | Name check, secret scan, `validate`, `typecheck`, `test`, and `build` |
| `npm run build`    | Type-check and build static files into `dist/`                        |
| `npm run preview`  | Serve the production build locally                                    |
| `npm test`         | Vitest unit tests                                                     |
| `npm run test:e2e` | Playwright end-to-end tests (`npx playwright install chromium` once)  |
| `npm run validate` | Validate every level JSON                                             |

## Deploying

`vite.config.ts` sets `base: './'`, and `vercel.json` sets the build command and output folder, so the game deploys to Vercel as a static site (`npm run build` → `dist/`). No environment variables are needed.

## Credits

**Team:** LihanCanCode, MultazamMahmud12, ettisafxrup, jehad108, Labib and nakib.

**Art**

- The painted character sprite sheets (hero, squad, captives, enemies and the boss, the Kukichin Commandar) were generated by the team with an AI image tool. They were then sliced into game sheets with `scripts/slice_sprites.py` and `scripts/slice_boss.py`.
- Everything else is drawn in code at runtime, with no image files:
  - tiles, jungle backgrounds and the main-menu scenery;
  - the truck, the gunship, the base, props, the weather, the ending scenery and the UI.

**Audio:** every sound effect and the music pad are synthesized live with the Web Audio API (`src/systems/Sfx.ts`). There are no audio files.

**Fonts:** system fonts only.

**Starting point:** the Decodify starter kit provided by the Decode December organizers.

**Libraries and tools**

- [Phaser 3](https://phaser.io) (MIT)
- [Vite](https://vite.dev) (MIT)
- [TypeScript](https://www.typescriptlang.org) (Apache-2.0)
- [Vitest](https://vitest.dev) (MIT)
- [Playwright](https://playwright.dev) (Apache-2.0)
- [Prettier](https://prettier.io) (MIT)
- [tsx](https://github.com/privatenumber/tsx) (MIT)
- Pillow and NumPy, for the sprite-slicing scripts

**AI assistance:** AI coding assistants (including Claude Code) helped write and test code, as the rules allow. Every change was reviewed and play-tested by the team.
