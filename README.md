# Star Breaker — Raiden Technology

Space mining roguelite: break asteroids, earn credits, buy and upgrade
rarity-tiered weapons and ships, climb the ladder from meteoroid to star.

Also the practice/warm-up project for **GMTK Game Jam 2026** — the generic
skeleton lives at commit `6864c47` and the jam game will start fresh from it
after the theme reveal (**July 22, 2026, 20:00**).

## Structure

```
index.html            entry point (plain script tags, no build step)
lib/phaser.min.js     Phaser 3 (local copy — works offline / on itch.io)
src/main.js           game config (960x540, FIT scale, arcade physics)
src/sfx.js            WebAudio synth — zero asset files, zero AI
src/scenes/           Boot → Menu → Game → End
assets/               jam art goes here (hand-made only — AI art = disqualification)
```

## Run locally

Any static server, e.g.:

```
python -m http.server 8765
```

## Package for itch.io

```
powershell -File build.ps1
```

Produces `dist/star-breaker.zip` — upload to itch.io, mark **"This file will
be played in the browser"**, viewport 960×540.

## Jam constraints checklist

- [x] Playable in browser, keyboard + mouse
- [x] No AI-generated art or audio (sfx = our own WebAudio synth)
- [ ] Theme integrated mechanically (theme day)
- [ ] Name + cover image + screenshots on itch.io page
