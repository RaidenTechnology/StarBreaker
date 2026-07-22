# WORKLOG

Milestone log for Stardance devlogs (hours are tracked by Hackatime; a devlog on
stardance.hackclub.com captures them — no devlog, no hours).

## 2026-07-15..16 — STAR BREAKER built (training project)
- Phaser 3 skeleton (commit 6864c47) grown into a full space-mining roguelite:
  4 guns x 7 rarities, evolutions, synthesis, reforges, skill tree, pets,
  turrets, drafts, sectors, collections, bosses, difficulties up to INFERNAL,
  ending cinematic. Heavily AI-assisted (declared on Stardance).

## 2026-07-17 — LAUNCH (v1.1)
- Published on itch.io: https://raidentechnology.itch.io/starbreaker
- Open-sourced (MIT): https://github.com/RaidenTechnology/star-breaker
- Mobile support, fullscreen/ESC polish, cover + screenshots.

## 2026-07-19 — v1.2 "The Second Half"
- Void guests v2, exclusive/switchable void weapons, premium capstone cards,
  Pilot + Armoury (wearable armour), Doctrines, materials + Fabricator,
  stone reforges, 46-node skill tree, localStorage persistence,
  Today's Expedition, Core Forge.
- Big measurement-driven balance pass (found and removed the TTK clamp that
  made every difficulty identical) + long bug/visibility fix list.
- Honesty note: "zero assets" claim retracted — VOID DRAGON + guest sprites
  are AI-generated art.

## 2026-07-20 — Stardance devlog #1 + SHIP
- Launch devlog posted → 10h 29m captured (project #36807).
- Project SHIPPED → pending Shipwright review, then peer voting (12 votes → stardust).
- v1.2 devlog drafted (dist/devlog-v1.2-stardance-4k.txt) — blocked until
  15+ min of new Hackatime time accrues; post with dist/v1.2/*.png shots.

## 2026-07-21 (evening) — The void finally has a voice (v1.2.1)
- Distinct sounds for all three void weapons, hand-written in the Sfx synth:
  SPEAR "void tear" (saw rip + hollow square + grave-sub), LIGHT "electric
  blessing" (triad + spark crackles), ASTRONOMIC whistle-on-launch +
  quake-on-impact (split so it syncs with the variable fall time).
- Per-sound spam gate (min 120-200ms between repeats of the same sound).
- Bug found on the way: audio unlock only lived on the Menu buttons, so
  ?testinf (which skips the menu) ran the entire game silent — music included.
  Fixed with a one-shot pointerdown unlock in main.js.
- Cache bump v=98, rebuilt dist/star-breaker.zip (27 files).

## Next
- [ ] 15+ min hands-on coding → post v1.2 devlog.
- [ ] Update Stardance AI declaration with v1.2 event + sprite lines.
- [ ] GMTK Jam (Jul 22-26): separate folder → separate Hackatime project →
      second Stardance project; devlog at each milestone during the jam.
