# StarBreaker

A space mining roguelite. You break asteroids, earn credits and climb from METEOROID to STAR, and then you break the star itself.

▶ [Play it in your browser (desktop and mobile)](https://raidentechnology.itch.io/starbreaker)

![StarBreaker cover](media/cover.png)

Built with Phaser 3 and plain JavaScript. Every sound effect and music track comes from
a WebAudio synth, and the sprites are drawn on canvas in code. Two are image files, both
AI-generated: the VOID DRAGON pet and the void guests (`assets/void/`). There is no build
step. Open `index.html` behind any static server and play.

| | |
|---|---|
| ![Action](media/sb-ss1-action.png) | ![Boss fight](media/sb-ss2-boss.png) |
| ![Skill tree](media/sb-ss3-skilltree.png) | ![Supply station](media/sb-ss4-shop.png) |

## Features

- 4 weapon types in 7 rarity tiers (common to unique), with synthesis, reforge mods,
  usage mastery and LV10 weapon evolutions (railgun + homing makes a SEEKER LANCE)
- A 26-node skill tree in three stages, with active abilities on SPACE / Q / F
- Roguelite runs with kill-XP draft cards, risk sectors, floor events, bounties and
  collections. Death costs 50% of your scrap but nothing permanent
- Bosses with phased energy shields every 4th floor, the SINGULARITY GUARDIAN
  every 30th, and a last fight against THE STARBREAKER with an ending cinematic
- 7 difficulties (VERY EASY to INFERNAL), entered by ascending through a black
  hole. Enemy TTK is anchored to your measured DPS, so nothing is a one-shot or a sponge
- Instead of a ship you fly a layered pilot, a chibi character drawn in code. Helmet,
  chestplate, greaves and boots are separate rarity-tinted layers, so you can see
  your gear on the character
- An armoury on [G] with 4 slots in 7 rarity tiers, a shelf that restocks each floor,
  upgrades and 8 Hypixel-style reforges (REINFORCED / HEAVY / LIGHT / GIANT /
  WISE / SPIKED / RENOWNED / PURE). Void forging, paid in void credits, is the
  only way past UNIQUE
- Doctrines: at floor 5 you commit to GUNSLINGER, VOID-TOUCHED or
  ENGINEER. Each opens its half of the skill tree and closes the other two,
  so two runs no longer converge on the same build
- Pets, orbital turrets and deployable ground turrets with their own AI and levels
- TODAY'S EXPEDITION, a seeded daily run. You get one life, and everyone that day
  has the same starting weapon, floor event and sector. Depth is the score, and it
  pays cores
- CORE FORGE, where cores buy permanent upgrades (starting capital, credit
  income, hull, weapon tier, draft XP). They help your economy and comfort but never
  raw damage, and the daily always runs from the untouched baseline
- The climb persists. The run, your records and your cores live in localStorage
  and survive closing the tab
- Full mobile support: virtual joystick, auto-aim, state-aware touch buttons
- Ships, hangar tiers, a prestige economy and procedural ambient music

## Run locally

```
python -m http.server 8765
```

then open http://localhost:8765. Any static file server works. There is no
build step and no dependency to install (Phaser 3 ships in `lib/`).

## Package for itch.io

```
powershell -File build.ps1
```

Produces `dist/star-breaker.zip` with forward-slash entry paths, because itch.io's
unzipper chokes on the backslash entries Windows' `Compress-Archive` writes.

## Structure

```
index.html            entry point (plain script tags, ?v= cache-busting)
lib/phaser.min.js     Phaser 3, local copy (MIT, (c) Photon Storm Ltd.)
src/main.js           game config (960x540 FIT, arcade physics)
src/sfx.js            WebAudio synth, all audio is code
src/rng.js            seeded PRNG behind the daily expedition
src/data/gamedata.js  weapons, rarities, ships, skills, drafts, difficulties
src/data/meta.js      persistent layer: cores, forge upgrades, records, daily
src/scenes/           Boot / Menu / Game / Shop / Armoury / Skill / Pet /
                      Draft / Sector / Collection / Turret / Settings /
                      Spec / Core / End / Ending
```

## Background

STAR BREAKER started as the warm-up project for GMTK Game Jam 2026 and grew into
a full release. The generic skeleton is commit `6864c47`; the jam entry starts
fresh from it on theme day, July 22 2026. The game began with no asset files at all,
because the jam doesn't allow AI art and drawing everything in code settles where it
came from. That stopped being true on July 18 2026, when the two AI-generated void
sprites went in.

## License

Code is [MIT](LICENSE). The STAR BREAKER name and Raiden Technology branding are
not. Feel free to learn from or build on the code, but don't re-publish the game
as-is under the same name.

---

A Raiden Technology project: [itch.io](https://raidentechnology.itch.io) · [GitHub](https://github.com/RaidenTechnology)
