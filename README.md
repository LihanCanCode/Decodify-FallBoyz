# Decodify: Operation Homecoming

<p align="center">
  <img src="docs/images/menu.jpg" alt="Decodify main menu with its four missions, from morning to midnight" width="820">
</p>

<p align="center">
  <b>Four friends taken. One soldier left. Bring them home.</b><br>
  A story-driven 2D action platformer set in the hills of Bandarban, by <b>Team FallBoyz</b> for <b>Decode December 2026</b>.
</p>

<p align="center">
  <a href="https://decodify-fallboyz.vercel.app"><img src="https://img.shields.io/badge/PLAY_NOW-2f9e6b?style=for-the-badge" alt="Play now"></a>
  <img src="https://img.shields.io/badge/Phaser_3-2b3442?style=for-the-badge" alt="Phaser 3">
  <img src="https://img.shields.io/badge/TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Desktop_+_Mobile-ffd166?style=for-the-badge" alt="Desktop and mobile">
</p>

**Play it in your browser, on a computer or a phone:** <https://decodify-fallboyz.vercel.app> (mirror: <https://decodify-chi.vercel.app>). There is nothing to install.

**Judging the game?** Press `U` on the main menu to unlock every level, then see [Note for judges](#note-for-judges).

## The story

At 04:00 in the Bandarban hill tracts, Team FallBoyz's truck is ambushed by the Kalnaag Bahini militia. Four soldiers are dragged away, and Hamidur dies in Lihan's arms after one last request: _bring them home_. Each level rescues one captive, until the squad walks home together at sunrise.

|                                                The ambush                                                |                                           The promise                                            |
| :------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------: |
| <img src="docs/images/prologue-truck.jpg" alt="The squad's truck drives through the jungle" width="400"> | <img src="docs/images/prologue-promise.jpg" alt="Hamidur tells Lihan who was taken" width="400"> |

### The squad

<table>
  <tr>
    <td align="center" width="16%"><img src="public/assets/faces/hero.png" width="96" alt="Lihan"><br><b>Lihan</b><br><sub>The hero</sub></td>
    <td align="center" width="16%"><img src="public/assets/faces/captive1.png" width="96" alt="Labib"><br><b>Labib</b><br><sub>Level 1</sub></td>
    <td align="center" width="16%"><img src="public/assets/faces/captive2.png" width="96" alt="Jehad"><br><b>Jehad</b><br><sub>Level 2</sub></td>
    <td align="center" width="16%"><img src="public/assets/faces/captive3.png" width="96" alt="Multazam"><br><b>Multazam</b><br><sub>Level 3</sub></td>
    <td align="center" width="16%"><img src="public/assets/faces/captive4.png" width="96" alt="Neel"><br><b>Neel</b><br><sub>Level 4</sub></td>
    <td align="center" width="16%"><img src="public/assets/faces/fallen.png" width="96" alt="Hamidur"><br><b>Hamidur</b><br><sub>The promise</sub></td>
  </tr>
</table>

The level under a name is where you rescue him. Each rescued teammate keeps his own headgear and colour in every scene that follows.

## The levels

### 1. Boga Lake Minefield · morning

<img src="docs/images/level-1.gif" alt="Lihan jumps a knife fighter and a mine in the jungle" width="640">

No gun, only fists. Duck the knife throwers' blades, jump the blinking mines and take the first knife fighter's blade. A sergeant on a tower guards **Labib** with the only rifle, and only a lobbed grenade can reach him. At the very end a hidden pressure mine clicks under you: mash `R` to jam it.

### 2. Siege of Ruma · afternoon

<img src="docs/images/level-2.gif" alt="Artillery duel: shells fly over a mountain and dig craters" width="640">

Walk the forest with Labib, then fight an artillery duel over a mountain. Drag back from the cannon like a slingshot, read the arc, and flatten the outpost before it flattens you. Every shell digs a real crater in the ground. Win to free **Jehad**.

### 3. Gunship over Thanchi · dawn

<img src="docs/images/level-3.gif" alt="Lihan shoots at an attacking gunship" width="640">

A gunship attacks the landing zone. Aim with the mouse, hide behind sandbags when it flashes "!", and shoot it down. Then find four torn INTEL pages that teach a Caesar cipher, and decode the vault door to free **Multazam**.

### 4. Kalnaag Stronghold · midnight

<img src="docs/images/level-4.gif" alt="Boss fight against the Kalnaag Commander in a lightning storm" width="640">

A night assault on the militia's base: knife fighters, gunners, bombers, shield brutes and an ambush. A storm breaks as the **Kalnaag Commander** drops in. Beat him, defuse his bomb with the code word from Level 3, and free **Neel**. When the boss rises again, the whole rescued squad makes a last stand.

### The way home · 05:41

<img src="docs/images/ending.gif" alt="The squad reaches Hamidur's memorial as the sun rises" width="640">

The sun rises exactly as the squad reaches Hamidur's memorial.

## What makes it special

- **Four levels, four ways to play:** melee platforming, an artillery duel with destructible ground, a gunship fight with a cipher puzzle, and a full assault with a two-phase boss.
- **A rank for every level:** S, A, B or C, graded on time, accuracy and damage taken. An S needs a run without a single death.
- **Combat with weight:** hit-stop, damage numbers and screen shake.
- **Friends who fight beside you:** freed captives follow, hop gaps, take cover, and return for the last stand.
- **Bangladesh in the details:** Bandarban place names, minefield signs in Bangla (সাবধান! মাইন), bamboo punji stakes, and checkpoints that raise the national flag.
- **Sound made entirely in code:** every effect and music track is synthesized live. There is not one audio file.
- **Cinematic moments:** cutscenes with character portraits, a lightning storm, slow motion for the last shot, and a timed sunrise.

## Play on a phone

<p align="center">
  <img src="docs/images/phone.jpg" alt="Level 1 on a phone with on-screen buttons" width="49%">
  <img src="docs/images/phone-keypad.jpg" alt="Tappable keyboard for the Level 4 bomb code" width="49%">
</p>

Hold the phone sideways. Touch devices get on-screen buttons automatically, and the letter on each button matches the keyboard key named in the hints. The bomb lock has its own tappable keyboard, and the first tap goes fullscreen where the browser allows it.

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
| Full screen on / off (main menu or Pause)     | `V`, or the FULL SCREEN button                                 |
| Skip the intro / walk                         | `Esc`                                                          |
| Open Level Select (main menu)                 | `L`, or the LEVEL SELECT button                                |
| Quick-play a level (menu or Level Select)     | `1` to `4`                                                     |
| Unlock all levels (Level Select or main menu) | `U`                                                            |
| Tuning panel                                  | `~` (backtick)                                                 |
| Erase saved progress                          | `R` twice on the main menu                                     |

## Note for judges

- **Unlock everything:** press **`U`** on the main menu or in Level Select (`L`). Then press `1` to `4` on the menu to start any level.
- **Stuck on a code?** Level 3's vault (`GHFRGLIB`) and Level 4's bomb lock both open with `DECODIFY`.
- **Credits:** the CREDITS button is at the top right of the main menu.
- **Dev god mode:** in `npm run dev` only, add `?god` to the URL or press `0` to toggle invincibility. It does not exist in production builds.

## Run it locally

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL. On Windows PowerShell, use `npm.cmd` if `npm` is blocked by the script policy.

## Under the hood

<details>
<summary><b>Custom mechanics and entities</b></summary>

- **Shared health:** an HP bar (100) plus 3 hearts in every on-foot level. Bullets, strikes, contact and blasts each take a fixed amount (`DAMAGE` in `src/systems/GameState.ts`). An empty bar costs a heart.
- **Tap-to-lob grenades:** tap G and the hero lobs a grenade in a clean arc at the nearest enemy ahead, high enough to clear walls (`src/systems/GrenadeAim.ts`).
- **Level rank:** time, accuracy and damage taken are graded at the end of every level (`src/systems/levelRank.ts`).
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

</details>

<details>
<summary><b>Sound and music</b></summary>

Everything is generated with the Web Audio API (`src/systems/Sfx.ts`, `src/systems/Music.ts`), so there is nothing to license and nothing that can fail to load. The game plays silently if a browser has no audio.

- **Sound effects:** jump, coins, shots, explosions, rain and thunder, plus a pressure-plate click for mines, a bugle call for raised flags, and a chime for each freed friend.
- **Music:** one looping track per setting, switched automatically by scene (`src/systems/musicMap.ts`). It swells when a flag goes up and drops while the game is paused.
- **Mute:** `M` mutes everything, and the choice is remembered.

</details>

### Works offline, no AI at runtime

The game makes **no AI or network calls while you play**. All dialogue, levels and enemy behaviour are written in the code and level data, so it needs no AI server, API key or internet connection once loaded. The starter's optional client (`src/ai/client.ts`) is still in the repo but is not used.

### Project map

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

### Scripts

| Command            | What it does                                                          |
| :----------------- | :-------------------------------------------------------------------- |
| `npm run dev`      | Start the Vite dev server                                             |
| `npm run check`    | Name check, secret scan, `validate`, `typecheck`, `test`, and `build` |
| `npm run build`    | Type-check and build static files into `dist/`                        |
| `npm run preview`  | Serve the production build locally                                    |
| `npm test`         | Vitest unit tests                                                     |
| `npm run test:e2e` | Playwright end-to-end tests (`npx playwright install chromium` once)  |
| `npm run validate` | Validate every level JSON                                             |

### Deploying

Both live links build from this repo on Vercel: every push to `main` updates them, and other branches get preview links. `vercel.json` sets the build command and output folder, and no environment variables are needed.

## Credits

**Team FallBoyz**

| Member               | In the game |
| :------------------- | :---------- |
| Tahsan Ferdous Lihan | Lihan       |
| Noor-ul Islam Labib  | Labib       |
| Jehad Alam           | Jehad       |
| Multazam Mahmud      | Multazam    |

**GitHub accounts in the commit history:** LihanCanCode, MultazamMahmud12, ettisafxrup, jehad108, Labib and nakib.

**Art**

- The character sprite sheets (hero, squad, enemies and the boss) were generated by the team with an AI image tool, then sliced into game sheets with `scripts/slice_sprites.py` and `scripts/slice_boss.py`.
- The dialogue portraits were generated by the team with Google Gemini, using those sprites as the reference.
- The minefield sign is drawn by `scripts/bake-mine-sign.mjs`.
- Everything else is drawn in code at runtime: tiles, jungle backgrounds, the truck, the gunship, the base, props, weather, the ending scenery and the UI.

**Audio:** every sound effect and music track is synthesized live with the Web Audio API. There are no audio files.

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
