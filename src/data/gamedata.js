// Game data: rarities, weapons, ship types & tiers, skills, level progression, run state.

// 7 rarity tiers — weight = drop chance in shop.
// Legendary+ tiers are LOCKED until their skill-tree node is bought (maxRarity).
const RARITIES = [
  { key: 'common',    name: 'COMMON',    color: 0xf2f2f2, css: '#f2f2f2', mult: 1.0, weight: 40 },
  { key: 'uncommon',  name: 'UNCOMMON',  color: 0x58d858, css: '#58d858', mult: 1.3, weight: 24 },
  { key: 'rare',      name: 'RARE',      color: 0x4a9df8, css: '#4a9df8', mult: 1.6, weight: 15 },
  { key: 'epic',      name: 'EPIC',      color: 0xa85cf0, css: '#a85cf0', mult: 2.1, weight: 10 },
  { key: 'legendary', name: 'LEGENDARY', color: 0xf5c542, css: '#f5c542', mult: 2.8, weight: 6 },
  { key: 'mythic',    name: 'MYTHIC',    color: 0xf060a8, css: '#f060a8', mult: 3.6, weight: 3.5 },
  { key: 'unique',    name: 'UNIQUE',    color: 0x35e0d0, css: '#35e0d0', mult: 4.6, weight: 1.5 }
];

const WEAPON_TYPES = {
  pistol:  { name: 'PISTOL',  price: 40,  damage: 2, fireRate: 320, bulletSpeed: 560, count: 1, spread: 0,    bulletKey: 'b_pistol',  iconKey: 'icon_pistol' },
  smg:     { name: 'SMG',     price: 90,  damage: 1, fireRate: 110, bulletSpeed: 640, count: 1, spread: 0.07, bulletKey: 'b_smg',     iconKey: 'icon_smg' },
  shotgun: { name: 'SHOTGUN', price: 110, damage: 1, fireRate: 650, bulletSpeed: 500, count: 5, spread: 0.42, bulletKey: 'b_shotgun', iconKey: 'icon_shotgun' },
  railgun: { name: 'RAILGUN', price: 150, damage: 6, fireRate: 820, bulletSpeed: 980, count: 1, spread: 0,    bulletKey: 'b_railgun', iconKey: 'icon_railgun' }
};

const MAX_WEAPON_SLOTS = 3;
const REROLL_COST = 100;

// Ship types: stat personalities. Rarity tier applies on top of the type.
// hpBonus is in HP-100 scale (base hull = 100 HP).
const SHIP_TYPES = {
  falcon:  { name: 'FALCON',  price: 0,     hpBonus: 0,   dmgMult: 1.0,  speedBonus: 0,   desc: 'balanced' },
  gorilla: { name: 'GORILLA', price: 25000, hpBonus: 40,  dmgMult: 0.9,  speedBonus: -40, desc: 'heavy hull, slow' },
  cheetah: { name: 'CHEETAH', price: 50000, hpBonus: -25, dmgMult: 1.35, speedBonus: 50,  desc: 'fast glass cannon' }
};

// Skill tree — gated by lifetime asteroids broken + credits. `req` = prerequisite node.
// Rendered as a vertical tree in SkillScene: tier 0 at the bottom, higher tiers
// scroll into view and hold the more valuable skills. col ∈ {-1, 0, 1}.
// Nodes with `costs` are multi-level: each purchase raises the level, price scales.
const SKILLS = [
  // tier 0 — roots
  { id: 'prospector1',   tier: 0, col: -1, name: 'PROSPECTOR I',    desc: '+5% credits',                 reqBroken: 20,  cost: 100 },
  { id: 'wpn_pistol',    tier: 0, col: 0,  name: 'PISTOL MASTERY',  desc: '+25% pistol damage',          reqBroken: 30,  cost: 150 },
  { id: 'scavenger1',    tier: 0, col: 1,  name: 'SCAVENGER I',     desc: '+50% chest find chance',      reqBroken: 40,  cost: 200 },
  // tier 1
  { id: 'hulltech',      tier: 1, col: -1, name: 'HULL TECH',       desc: '+20 max HP',                  reqBroken: 60,  cost: 250 },
  { id: 'weapon_damage', tier: 1, col: 0,  name: 'WEAPON DAMAGE',   desc: '+10% weapon damage / lv',     reqBroken: 80,  costs: [300, 900, 2500, 7000, 15000], req: 'wpn_pistol' },
  { id: 'wpn_smg',       tier: 1, col: 1,  name: 'SMG MASTERY',     desc: '+25% SMG damage',             reqBroken: 90,  cost: 350 },
  // tier 2
  { id: 'lucky1',        tier: 2, col: -1, name: 'LUCKY FIND I',    desc: 'better shop rarities',        reqBroken: 100, cost: 400, req: 'prospector1' },
  { id: 'damage_core',   tier: 2, col: 0,  name: 'DAMAGE CORE',     desc: '+8% ALL damage / lv',         reqBroken: 140, costs: [400, 1200, 3500, 9000, 20000], req: 'weapon_damage' },
  { id: 'scavenger2',    tier: 2, col: 1,  name: 'SCAVENGER II',    desc: 'chest find x2.25 total',      reqBroken: 160, cost: 600, req: 'scavenger1' },
  // tier 3
  { id: 'prospector2',   tier: 3, col: -1, name: 'PROSPECTOR II',   desc: '+10% credits',                reqBroken: 180, cost: 700, req: 'prospector1' },
  { id: 'engineer',      tier: 3, col: 0,  name: 'ENGINEER',        desc: 'upgrades 15% cheaper',        reqBroken: 200, cost: 900 },
  { id: 'treasure1',     tier: 3, col: 1,  name: 'TREASURE EYE I',  desc: 'chest loot +1 rarity',        reqBroken: 240, cost: 1100, req: 'scavenger1' },
  // tier 4
  { id: 'wpn_shotgun',   tier: 4, col: -1, name: 'SHOTGUN MASTERY', desc: '+25% shotgun damage',         reqBroken: 260, cost: 1500 },
  { id: 'hyper',         tier: 4, col: 0,  name: 'HYPER ASTRONIC',  desc: '[SPACE] invuln + bonus dmg',  reqBroken: 280, costs: [5000, 12000, 25000, 50000], req: 'damage_core' },
  { id: 'turrettech',    tier: 4, col: 1,  name: 'TURRET TECH',     desc: 'unlocks turrets (shop)',      reqBroken: 300, cost: 5000 },
  // tier 5
  { id: 'wpn_railgun',   tier: 5, col: -1, name: 'RAILGUN MASTERY', desc: '+25% railgun damage',         reqBroken: 340, cost: 2500 },
  { id: 'explosive',     tier: 5, col: 0,  name: 'EXPLOSIVE ROUNDS', desc: 'bullets explode on impact',  reqBroken: 360, costs: [8000, 20000, 45000], req: 'hyper' },
  { id: 'lucky2',        tier: 5, col: 1,  name: 'LUCKY FIND II',   desc: 'best shop rarities',          reqBroken: 380, cost: 3000, req: 'lucky1' },
  // tier 6
  { id: 'rarity_legendary', tier: 6, col: -1, name: 'LEGENDARY TECH', desc: 'unlocks LEGENDARY items',   reqBroken: 420, cost: 30000, req: 'lucky1' },
  { id: 'poison',        tier: 6, col: 0,  name: 'TOXIC ROUNDS',    desc: 'bullets leave poison pools',  reqBroken: 450, costs: [15000, 35000, 75000], req: 'explosive' },
  { id: 'treasure2',     tier: 6, col: 1,  name: 'TREASURE EYE II', desc: 'chest loot +2 rarity',        reqBroken: 480, cost: 4000, req: 'treasure1' },
  // tier 7
  { id: 'rarity_mythic', tier: 7, col: -1, name: 'MYTHIC TECH',     desc: 'unlocks MYTHIC items',        reqBroken: 550, cost: 75000, req: 'rarity_legendary' },
  { id: 'overdrive',     tier: 7, col: 0,  name: 'OVERDRIVE',       desc: '+25% all damage',             reqBroken: 600, cost: 50000, req: 'damage_core' },
  { id: 'bounty1',       tier: 7, col: 1,  name: 'BOUNTY HUNTER',   desc: 'bounty loot +35% / lv',       reqBroken: 620, costs: [15000, 40000, 90000], req: 'turrettech' },
  // tier 8
  { id: 'rarity_unique', tier: 8, col: -1, name: 'UNIQUE TECH',     desc: 'unlocks UNIQUE items',        reqBroken: 700, cost: 100000, req: 'rarity_mythic' },
  { id: 'armor',         tier: 8, col: 0,  name: 'ARMOR PLATING',   desc: '+3% damage reduction / lv',   reqBroken: 720, costs: [8000, 16000, 32000, 64000, 120000] },
  { id: 'homing',        tier: 8, col: 1,  name: 'HOMING ROUNDS',   desc: 'bullets track enemies',       reqBroken: 750, cost: 100000, req: 'overdrive' },
  // tier 9
  { id: 'vitality',      tier: 9, col: -1, name: 'VITALITY',        desc: '+25 max HP / lv',             reqBroken: 820, costs: [10000, 20000, 40000, 80000, 150000], req: 'armor' },
  { id: 'multishot',     tier: 9, col: 0,  name: 'TRIPLE TRIGGER',  desc: 'fire ALL weapon slots at once', reqBroken: 900, cost: 150000, req: 'overdrive' },
  { id: 'regen_core',    tier: 9, col: 1,  name: 'REGEN CORE',      desc: '+1 HP / 4s per lv (passive)', reqBroken: 850, costs: [20000, 50000, 100000], req: 'armor' },
  // tier 10 — new actives + turret mastery
  { id: 'shockwave',     tier: 10, col: -1, name: 'SHOCKWAVE',      desc: '[Q] blast + knockback all',   reqBroken: 1000, costs: [30000, 70000, 140000], req: 'vitality' },
  { id: 'turret_amp',    tier: 10, col: 0,  name: 'TURRET MATRIX',  desc: 'deployables +25% effect / lv', reqBroken: 1050, costs: [25000, 60000, 120000], req: 'turrettech' },
  { id: 'orbital',       tier: 10, col: 1,  name: 'ORBITAL STRIKE', desc: '[F] laser blast at cursor',   reqBroken: 1100, costs: [50000, 100000, 200000], req: 'regen_core' },
  // tier 11 — target-type damage specializations
  { id: 'vs_rock',       tier: 11, col: -1, name: 'METEOR BANE',    desc: '+20% dmg to asteroids / lv',  reqBroken: 1150, costs: [20000, 50000, 120000], req: 'shockwave' },
  { id: 'vs_boss',       tier: 11, col: 0,  name: 'GIANT SLAYER',   desc: '+20% dmg to bosses / lv',     reqBroken: 1200, costs: [30000, 75000, 180000], req: 'turret_amp' },
  { id: 'vs_pirate',     tier: 11, col: 1,  name: 'SHIP HUNTER',    desc: '+20% dmg to pirates / lv',    reqBroken: 1150, costs: [20000, 50000, 120000], req: 'orbital' },
  // tier 12 — capstone
  { id: 'executioner',   tier: 12, col: 0,  name: 'EXECUTIONER',    desc: 'execute foes under 5/10/20% HP', reqBroken: 1400, costs: [50000, 150000, 400000], req: 'vs_boss' },
  // tier 13 — gunplay tuning
  { id: 'atk_speed',     tier: 13, col: -1, name: 'ATTACK SPEED',   desc: '+5% fire rate / lv',          reqBroken: 1500, costs: [40000, 90000, 180000, 350000, 600000] },
  { id: 'ability_haste', tier: 13, col: 0,  name: 'ABILITY HASTE',  desc: '-8% ability cooldown / lv',   reqBroken: 1550, costs: [60000, 140000, 300000], req: 'shockwave' },
  { id: 'bullet_size',   tier: 13, col: 1,  name: 'BULLET MASS',    desc: '+10% bullet size / lv',       reqBroken: 1500, costs: [40000, 90000, 180000] },
  // tier 14 — void weapon mastery: LOCKED until the weapon itself is owned
  { id: 'vw_spear',      tier: 14, col: -1, name: 'SPEAR ATTUNEMENT',  desc: '+15% VOID SPEAR dmg / lv',  reqBroken: 1650, costs: [80000, 180000, 400000], reqVoid: 'spear' },
  { id: 'ability_power', tier: 14, col: 0,  name: 'ABILITY POWER',     desc: '+15% ability damage / lv',  reqBroken: 1700, costs: [80000, 180000, 400000], req: 'ability_haste' },
  { id: 'vw_light',      tier: 14, col: 1,  name: 'LIGHT ATTUNEMENT',  desc: '+15% LIGHT WANDERER dmg / lv', reqBroken: 1650, costs: [80000, 180000, 400000], reqVoid: 'light' },
  // tier 15 — the far end of the tree
  { id: 'vw_meteor',     tier: 15, col: 0,  name: 'METEOR ATTUNEMENT', desc: '+15% ASTRONOMIC dmg / lv',  reqBroken: 1800, costs: [100000, 220000, 500000], reqVoid: 'meteor' }
];

// EXECUTIONER — instant-kill threshold (fraction of max HP) per skill level
const EXECUTE_PCT = [0.05, 0.10, 0.20];

// damage-vs-target perks: skill tree levels + purple draft cards stack.
// kind: 'rock' | 'pirate' | 'boss' — every damage source funnels through this.
function targetMult(run, kind) {
  if (kind === 'rock') return 1 + 0.20 * skillLevel(run, 'vs_rock') + 0.20 * draftCount(run, 'd_vs_rock');
  if (kind === 'boss') return 1 + 0.20 * skillLevel(run, 'vs_boss') + 0.25 * draftCount(run, 'd_vs_boss');
  return 1 + 0.20 * skillLevel(run, 'vs_pirate') + 0.20 * draftCount(run, 'd_vs_pirate');
}

// combined deployable-turret effect multiplier (skill + draft card)
function turretAmp(run) {
  return 1 + 0.25 * skillLevel(run, 'turret_amp') + 0.30 * draftCount(run, 'd_turret');
}

// active-skill tuning (per skill level 1..3)
const SHOCKWAVE_CD = 60000;
const ORBITAL_CD = 90000;

// HYPER ASTRONIC — active [SPACE] ability, per skill level (1..4)
const HYPER_LEVELS = [
  { dur: 10000, dmg: 0.50 },
  { dur: 15000, dmg: 0.50 },
  { dur: 15000, dmg: 0.75 },
  { dur: 20000, dmg: 1.00 }
];
const HYPER_COOLDOWN = 120000;

// EXPLOSIVE ROUNDS — AoE damage as a fraction of the bullet's damage, per level
const EXPLOSIVE_PCT = [0.25, 0.50, 1.00];
// TOXIC ROUNDS — pool area bonus per level
const POISON_AREA = [0.25, 0.50, 1.00];

// Turret bay — 7 tiers, one per rarity (correct rarity order), gated by the
// TURRET TECH skill; LEGENDARY+ tiers also need their rarity unlocked.
const TURRETS = RARITIES.map((r, i) => ({
  name: 'TURRET ' + r.name,
  rarity: i,
  price: [50000, 65000, 85000, 110000, 145000, 190000, 250000][i],
  heal: 8 + 4 * i,
  interval: Math.max(4000, 20000 - 2600 * i),
  shield: i >= 2,
  hp: i >= 3 ? 10 * (i - 2) : 0,
  dmg: i >= 4 ? 0.05 * (i - 3) : 0,
  desc: '+' + (8 + 4 * i) + ' HP/' + Math.round(Math.max(4000, 20000 - 2600 * i) / 1000) + 's'
    + (i >= 2 ? ' · shield' : '')
    + (i >= 3 ? ' · +' + 10 * (i - 2) + ' HP' : '')
    + (i >= 4 ? ' · +' + Math.round(5 * (i - 3)) + '% dmg' : '')
}));
const TURRET_COLORS = RARITIES.map(r => r.color);

// Chest drop table — percent chance per rarity index (common → unique).
// One roll per kill; enemy kills roll with a x2 boost, scavenger skills multiply further.
const CHEST_CHANCES = [1, 0.5, 0.25, 0.20, 0.15, 0.10, 0.05];

// Robot pets — one active at a time, bought in the Pet Bay [E].
// Field pets (miner/gunner/collector) fly OFF the ship to do their job and
// return when done; repair stays docked at the owner's side.
const PETS = {
  miner:     { name: 'MINER-BOT',     price: 100000, color: 0xff8830, desc: 'mines asteroids up close' },
  gunner:    { name: 'GUNNER-BOT',    price: 100000, color: 0xe3242b, desc: 'fights pirates up close' },
  collector: { name: 'COLLECTOR-BOT', price: 30000,  color: 0x58d858, desc: 'opens chests, returns' },
  repair:    { name: 'REPAIR-BOT',    price: 20000,  color: 0x4a9df8, desc: 'docked · heals hull' },
  sniper:    { name: 'SNIPER-BOT',    price: 150000, color: 0xf5c542, desc: 'long-range heavy shots' },
  bomber:    { name: 'BOMBER-BOT',    price: 120000, color: 0xa85cf0, desc: 'explosive charges (AoE)' },
  guard:     { name: 'GUARD-BOT',     price: 80000,  color: 0x35e0d0, desc: 'docked · shield pulses' },
  // event pet — sold in the void bazaar for VOID credits, never in the Pet Bay
  dragon:    { name: 'VOID DRAGON',   price: 0, voidOnly: true, color: 0xa85cf0,
               desc: 'rapid volleys at 2x your fire rate · rends void guests' }
};

// pet levels: bought in the Pet Bay — faster, harder-hitting, better healing
function petLevel(run, key) {
  return (run.petLv || {})[key] || 1;
}

function petLvPrice(lv) {
  return Math.round(8000 * Math.pow(1.4, lv - 1));
}

// deployable ground turrets — Y menu, unlocked by MAXING the orbital turret bay
const DEPLOYABLES = {
  cannon: { name: 'CANNON TURRET', price: 60000, color: 0xe3242b, desc: 'locks onto pirates and fires' },
  frost:  { name: 'FROST TURRET',  price: 80000, color: 0x4a9df8, desc: 'slows enemies around it' },
  mender: { name: 'MENDER TURRET', price: 70000, color: 0x58d858, desc: 'heals you while you stay near' },
  // event deployable — void bazaar exclusive (VOID credits)
  voidspin: { name: 'VOID TRIGGER', price: 0, voidOnly: true, color: 0xa85cf0,
              desc: 'every 5s: spins a full-circle rapid volley' }
};

function depLevel(run, key) {
  return (run.depLv || {})[key] || 1;
}

function depLvPrice(lv) {
  return Math.round(10000 * Math.pow(1.5, lv - 1));
}

// ---------- session persistence ----------
// sessionStorage: survives F5, wiped when the tab/browser closes —
// every launch from a fresh tab starts over on VERY EASY.
function saveRun(run) {
  try { sessionStorage.setItem('sb_run', JSON.stringify(run)); } catch (e) {}
}

function loadRun() {
  try {
    const s = sessionStorage.getItem('sb_run');
    return s ? JSON.parse(s) : null;
  } catch (e) { return null; }
}

// dev/test presets — harmless in production (params absent):
//   ?test29  → floor 29, VERY EASY (Space Warden bir kat ötede)
//   ?testinf → floor 29, NIGHTMARE (SINGULARITY GOD → INFERNAL kapısı)
// EVERYTHING maxed: skills, 3 evolved UNIQUE weapons, mastery, ship, pets,
// deployables, chest caps, collections, purple draft cards.
function debugRunAt(level, difficulty) {
  const run = newRun();
  run.level = level;
  run.difficulty = difficulty || 0;
  run.totalBroken = 5000;
  run.credits = 50000000;
  SKILLS.forEach(s => {
    run.skills.push(s.id);
    if (s.costs) run.skillLv[s.id] = s.costs.length;
  });
  // full armory: three reforged UNIQUE weapons; their evolution skills are
  // owned, so checkEvolutions upgrades all three on the spot
  run.weapons = [
    { type: 'smg',     rarity: 6, level: 25, mod: 'sharp' },
    { type: 'shotgun', rarity: 6, level: 25, mod: 'heavy' },
    { type: 'railgun', rarity: 6, level: 25, mod: 'sharp' }
  ];
  checkEvolutions(run);
  run.wpnXp = { pistol: 10000, smg: 10000, shotgun: 10000, railgun: 10000 };  // mastery 10
  run.ownedShips = Object.keys(SHIP_TYPES);
  run.shipType = 'cheetah';
  run.shipTier = 6;
  run.shipLevel = 50;
  run.turret = TURRETS.length;                // foundry unlocked
  run.ownedPets = Object.keys(PETS);
  Object.keys(PETS).forEach(k => { run.petLv[k] = 10; });
  run.activePet = 'gunner';
  run.ownedDeps = Object.keys(DEPLOYABLES);
  Object.keys(DEPLOYABLES).forEach(k => { run.depLv[k] = 10; });
  // chest bonus caps + full collections + every purple draft card maxed
  run.bonusHp = 300;
  run.defense = 60;
  run.dmgBonus = 1;
  run.kills = 5000;
  run.bossKills = 200;
  run.chestsOpened = 1000;
  run.colTier = { rocks: 5, pirates: 5, bosses: 5, chests: 5 };
  DRAFTS.forEach(dd => { run.draftPicks[dd.id] = dd.max; });
  run.hp = shipStats(run).maxHp;
  return run;
}

// ---------- difficulty ascension ----------
// Runs start on VERY EASY. Every 30th floor is guarded by a MEGA BOSS —
// killing it pulls the ship through a black hole into the next difficulty:
// floor resets to 1, gear/skills/credits are kept, enemies get meaner.
// every step past VERY EASY: x3 enemy HP, x2.25 enemy damage, x5 rewards.
// INFERNAL is the LAST stage: no spawns, only THE STARBREAKER — beat it to
// finish the game.
const DIFFICULTIES = [
  { name: 'VERY EASY' },
  { name: 'EASY' },
  { name: 'NORMAL' },
  { name: 'HARD' },
  { name: 'VERY HARD' },
  { name: 'NIGHTMARE' },
  { name: 'INFERNAL' }
];
const INFERNAL_IDX = DIFFICULTIES.length - 1;

// past HARD (d >= 4) everything gets a x10 brutality boost — enemy hits also
// scale with the player's max hull in GameScene.crash (no build outtanks it)
const BRUTAL_DIFF = 4;

function diffStats(d) {
  const brutal = d >= BRUTAL_DIFF ? 10 * Math.pow(1.5, d - BRUTAL_DIFF) : 1;
  return {
    hp: (d === 0 ? 0.6 : 0.6 * Math.pow(3, d)) * brutal,
    dmg: (d === 0 ? 0.6 : 0.6 * Math.pow(2.25, d)) * brutal,
    reward: d === 0 ? 1 : Math.pow(5, d)
  };
}

function diffName(d) {
  return DIFFICULTIES[Math.min(d, INFERNAL_IDX)].name;
}

// every difficulty has its own floor-30 final boss + its own corner of space
const FINAL_BOSSES = [
  { name: 'SPACE WARDEN',    color: 0xcc66ff },
  { name: 'NEBULA TYRANT',   color: 0x4a9df8 },
  { name: 'PULSAR REVENANT', color: 0x58d858 },
  { name: 'QUASAR OVERLORD', color: 0xf5c542 },
  { name: 'VOID EMPEROR',    color: 0xf060a8 },
  { name: 'SINGULARITY GOD', color: 0x35e0d0 }
];

function finalBoss(d) {
  const i = Math.min(d, FINAL_BOSSES.length - 1);
  const extra = d - (FINAL_BOSSES.length - 1);
  return {
    color: FINAL_BOSSES[i].color,
    name: FINAL_BOSSES[i].name + (extra > 0 ? ' +' + extra : '')
  };
}

// background palette per difficulty — the black hole spits you out somewhere new
const SPACE_THEMES = [
  { star: 0xffffff, neb: 0x223355, p1: 0xffffff, p2: 0xffffff },   // deep space
  { star: 0xaaddff, neb: 0x114455, p1: 0x88ccff, p2: 0x4488cc },   // ice nebula
  { star: 0xffcc99, neb: 0x442211, p1: 0xff9955, p2: 0xcc6633 },   // ember fields
  { star: 0xccff99, neb: 0x224422, p1: 0x88cc66, p2: 0x55aa44 },   // toxic expanse
  { star: 0xff99cc, neb: 0x441133, p1: 0xdd66aa, p2: 0xaa3377 },   // crimson void
  { star: 0x99ffee, neb: 0x113344, p1: 0x55ddcc, p2: 0x229988 },   // singularity rim
  { star: 0xff6644, neb: 0x330000, p1: 0xcc2200, p2: 0x661100 }    // INFERNAL
];

function spaceTheme(d) {
  return SPACE_THEMES[Math.min(d, SPACE_THEMES.length - 1)];
}

// Bosses guard every 4th floor; dying to one drops you a floor down
function isBossLevel(lv) {
  return lv % 4 === 0;
}

// every 30th floor: the ascension gate
function isMegaLevel(lv) {
  return lv % 30 === 0;
}

function bossStats(lv) {
  return {
    hp: 60 + 45 * lv,
    contactDmg: 40 + lv,
    bulletDmg: 20 + lv,
    reward: 200 + 40 * lv,
    chestRarity: Math.min(RARITIES.length - 1, 2 + Math.floor(lv / 8))
  };
}

// Level ladder: smallest space rock → star
const LEVEL_NAMES = ['METEOROID', 'ASTEROID', 'COMET', 'MOON', 'DWARF PLANET', 'PLANET', 'GAS GIANT', 'STAR'];

function levelName(lv) {
  return LEVEL_NAMES[Math.min(lv - 1, LEVEL_NAMES.length - 1)];
}

function asteroidsNeeded(lv) {
  return 6 + lv * 2;
}

function newRun() {
  return {
    credits: 0,
    voidCredits: 0,            // Guests of the Void event currency
    voidWeapons: {},           // void bazaar armaments: key → level
    hp: 100,
    difficulty: 0,             // ascension tier (VERY EASY → … → NIGHTMARE+)
    shipTier: 0,               // rarity tier of the hull
    shipType: 'falcon',
    shipLevel: 1,              // credit-bought ship level (like weapon levels)
    ownedShips: ['falcon'],
    level: 1,
    broken: 0,                 // progress within the current level
    totalBroken: 0,            // lifetime counter — gates the skill tree
    skills: [],                // unlocked skill ids
    skillLv: {},               // levels for multi-level skills (id → level)
    weapons: [{ type: 'pistol', rarity: 0, level: 1 }],
    active: 0,
    bonusHp: 0,                // permanent max-HP from chests
    defense: 0,                // % damage reduction from chests (capped at 60)
    dmgBonus: 0,               // fractional damage bonus from chests (0.05 = +5%)
    turret: 0,                 // 0 = none, 1..7 = TURRETS tier owned
    ownedPets: [],             // pet type keys bought in the Pet Bay
    activePet: null,           // pet currently deployed (or null)
    petLv: {},                 // pet levels (key → lv)
    ownedDeps: [],             // deployable turret types owned (Y menu)
    depLv: {},                 // deployable levels
    placeRequest: null,        // deployable queued for placement on menu close
    // in-run draft (resets on death)
    xp: 0,
    draftLevel: 1,
    draftPicks: {},            // draft id → stacks
    // meta progression
    wpnXp: {},                 // usage mastery: hits landed per weapon type
    kills: 0,                  // lifetime pirate kills
    bossKills: 0,
    chestsOpened: 0,
    colTier: {},               // claimed collection tier per track
    // per-floor state
    sector: 'safe',
    floorEvent: null,
    bountyPending: false,
    bountyBought: 0           // escalates bounty price within a life (anti-farm)
  };
}

// bounty beacon price: base scales with floor, +25% compounding per purchase
function bountyPrice(run) {
  return Math.round((300 + 150 * run.level) * Math.pow(1.25, run.bountyBought || 0));
}

// ---------- reforge / evolution / mastery ----------

const REFORGES = {
  sharp:   { name: 'SHARP',   dmg: 1.15,             desc: '+15% damage' },
  rapid:   { name: 'RAPID',   rate: 0.87,            desc: '+15% fire rate' },
  heavy:   { name: 'HEAVY',   dmg: 1.30, rate: 1.15, desc: '+30% dmg, slower' },
  vampire: { name: 'VAMPIRE', steal: true,           desc: 'lifesteal on hit' }
};

function reforgePrice(w) {
  return Math.round(80 * RARITIES[w.rarity].mult * (1 + 0.15 * w.level));
}

function rollReforge() {
  const k = Object.keys(REFORGES);
  return k[Math.floor(Math.random() * k.length)];
}

// evolution: weapon at LV10+ paired with its signature skill transforms
const EVOLUTIONS = {
  pistol:  { req: 'hyper',     name: 'PHOTON REVOLVER' },
  smg:     { req: 'poison',    name: 'VENOM SPITTER' },
  shotgun: { req: 'explosive', name: 'NOVA CANNON' },
  railgun: { req: 'homing',    name: 'SEEKER LANCE' }
};
const EVO_LEVEL = 10;

function checkEvolutions(run) {
  const done = [];
  run.weapons.forEach(w => {
    const e = EVOLUTIONS[w.type];
    if (!w.evolved && e && w.level >= EVO_LEVEL && hasSkill(run, e.req)) {
      w.evolved = true;
      done.push(e.name);
    }
  });
  return done;
}

// usage mastery: landing hits with a weapon type slowly levels it (+2% dmg/lv)
function masteryLevel(run, type) {
  return Math.min(10, Math.floor(Math.sqrt(((run.wpnXp || {})[type] || 0) / 60)));
}

// ---------- in-run draft (Survivor.io style level-ups) ----------

const DRAFTS = [
  { id: 'd_dmg',     name: 'OVERCHARGE',   desc: '+15% damage',           max: 5 },
  { id: 'd_rate',    name: 'RAPID CYCLER', desc: '+10% fire rate',        max: 4 },
  { id: 'd_speed',   name: 'ION THRUST',   desc: '+10% ship speed',       max: 3 },
  { id: 'd_maxhp',   name: 'PLATING',      desc: '+15 max HP (and heal)', max: 5 },
  { id: 'd_regen',   name: 'NANOBOTS',     desc: '+1 HP every 3s',        max: 3 },
  { id: 'd_credits', name: 'GOLD SCANNER', desc: '+15% credits',          max: 4 },
  { id: 'd_magnet',  name: 'MAGNET',       desc: 'pulls chests to you',   max: 2 },
  { id: 'd_crit',    name: 'CRIT MATRIX',  desc: '10% chance x2 damage',  max: 3 },
  { id: 'd_xp',      name: 'DATA CORE',    desc: '+25% XP gain',          max: 3 },
  { id: 'd_side',    name: 'SIDE CANNON',  desc: 'extra angled shot',     max: 2 },
  { id: 'd_shield',  name: 'FORCEFIELD',   desc: '1-hit shield every 18s', max: 2 },
  { id: 'd_drone',   name: 'ORBIT DRONE',  desc: 'orbiting drone shoots',  max: 3 },
  { id: 'd_ricochet', name: 'RICOCHET',    desc: '20% bullets survive a hit', max: 2 },
  { id: 'd_pets',    name: 'PET OVERDRIVE', desc: 'pets +30% dmg & speed', max: 3 },
  { id: 'd_turret',  name: 'TURRET AMP',   desc: 'deployables +30% effect', max: 3 },
  { id: 'd_vs_rock',   name: 'ROCK CRUSHER', desc: '+20% dmg to asteroids', max: 3 },
  { id: 'd_vs_pirate', name: 'PIRATE BANE',  desc: '+20% dmg to pirates',   max: 3 },
  { id: 'd_vs_boss',   name: 'TITANFALL',    desc: '+25% dmg to bosses',    max: 3 }
];

function draftCount(run, id) {
  return (run.draftPicks || {})[id] || 0;
}

function draftXpNeeded(lv) {
  return 25 + lv * 18;
}

function rollDraftCards(run, n) {
  const pool = DRAFTS.filter(d => draftCount(run, d.id) < d.max)
    .slice().sort(() => Math.random() - 0.5);
  return pool.slice(0, Math.min(n, pool.length));
}

// ---------- sectors & floor events (risk chosen by the player) ----------

const SECTORS = {
  safe:  { name: 'SAFE SECTOR',   css: '#58d858', color: 0x58d858, reward: 1,   hpMult: 1, dmgMult: 1,   cap: 0, penalty: 0.5,  desc: 'standard rewards\nstandard pirates\ndeath costs 50%' },
  risky: { name: 'DANGER SECTOR', css: '#f5c542', color: 0xf5c542, reward: 2,   hpMult: 2, dmgMult: 1.5, cap: 2, penalty: 0.65, desc: 'x2 credits\npirates: x2 HP · x1.5 dmg\ndeath costs 65%' },
  death: { name: 'DEATH SECTOR',  css: '#e3242b', color: 0xe3242b, reward: 3.5, hpMult: 4, dmgMult: 3,   cap: 4, penalty: 1,    desc: 'x3.5 credits\npirates: x4 HP · x3 dmg\ndeath costs EVERYTHING' }
};

const FLOOR_EVENTS = [
  { id: 'meteor',   name: 'METEOR SHOWER', css: '#9a9df8', desc: 'asteroid rewards x2' },
  { id: 'horde',    name: 'PIRATE HORDE',  css: '#e3242b', desc: 'pirate swarm · x2.5 bounty' },
  { id: 'goldrush', name: 'GOLD RUSH',     css: '#f5c542', desc: 'ALL credits x2' }
];

// ---------- Guests of the Void (event) ----------
// NORMAL+ floors: kills may tear open a rift that spills purple elites.
// Guests pay VOID credits — the only source besides chests — for the
// event shop (phase 2: weapons, dragon pet, void turret).
const VOID_EVENT = {
  minDiff: 2,          // NORMAL and up
  chance: 0.03,        // rift roll per kill while no rift is live
  guests: [10, 15],    // spawn count per rift
  cooldownMs: 90000    // breather between rifts
};
// class shapes multiply the floor's pirate baseline (all guests: x2 hp on top)
const VOID_GUESTS = {
  warrior:  { name: 'VOID WARRIOR',  tint: 0xa85cf0, scale: 1.15, hp: 2.0, dmg: 2.0, speed: 150, trapCd: 6000 },
  assassin: { name: 'VOID ASSASSIN', tint: 0xd070ff, scale: 0.9,  hp: 1.2, dmg: 3.0, speed: 220, orbCd: 7000 },
  tank:     { name: 'VOID TANK',     tint: 0x6a2a9a, scale: 1.5,  hp: 4.0, dmg: 1.2, speed: 90,  auraR: 170 }
};
const VOID_REVIVE_CHANCE = 0.5;                 // once per guest, back at full health
const VOID_TRAP = { pct: 0.15, rootMs: 5000 };  // snare: %max-hp hit + engine lock
const VOID_CREDIT_DROP = [3, 6];                // VOID credits per guest kill

// ---------- void bazaar ([V]) — everything here costs VOID credits ----------
const VOID_EXCHANGE = { vc: 10, cr: 25000 };    // credit exchange rate

// Void weapons: auto-casting armaments that ride ALONGSIDE the slot weapons —
// bought and leveled with VOID credits only. POWER = level x100; at POWER 2000
// (LV20) the weapon EVOLVES into its final form. They out-damage slot weapons
// on purpose: this is the event's endgame chase gear.
const VOID_WEAPONS = {
  spear:  { name: 'VOID SPEAR', evoName: 'VOID SOVEREIGN', price: 40, color: 0xa85cf0,
            cd: 2000, arc: 120, evoArc: 360, range: 240, base: 14, perLv: 7,
            desc: '120° cone slash every 2s\nEVO: full-circle sweep' },
  light:  { name: 'LIGHT WANDERER', evoName: 'LIGHT MONARCH', price: 60, color: 0xfff0a0,
            cd: 1000, arc: 100, evoArc: 360, range: 300, base: 10, perLv: 5, waves: 4,
            desc: '4 light waves / second\nEVO: every 5th volley rings 360°' },
  meteor: { name: 'ASTRONOMIC WANDERER', evoName: 'ASTRONOMIC HUNTER', price: 80, color: 0xff8830,
            cd: 1000, delay: 2000, radius: 90, evoRadius: 120, base: 20, perLv: 9,
            desc: 'meteor strikes + radiation melt\nEVO: twin meteors, bigger' }
};
const VOID_EVO_POWER = 2000;

function voidWpnLevel(run, key) {
  return (run.voidWeapons || {})[key] || 0;      // 0 = not owned
}

function voidWpnPower(lv) {
  return lv * 100;
}

function voidWpnLvPrice(lv) {
  return 5 + 3 * lv;                             // VOID credits per level
}

function voidWpnDmg(run, key) {
  const s = VOID_WEAPONS[key], lv = voidWpnLevel(run, key);
  return (s.base + s.perLv * lv) * damageMult(run) * shipStats(run).dmgMult
    * (1 + 0.15 * skillLevel(run, 'vw_' + key));    // attunement skill nodes
}

const VOID_DRAGON_PRICE = 120;                   // pet, VOID credits
const VOID_TURRET_PRICE = 100;                   // deployable, VOID credits

// ---------- collections (SkyBlock style milestone counters) ----------

const COLLECTIONS = {
  rocks:   { name: 'ASTEROIDS', tiers: [50, 200, 500, 1200, 3000], bonus: '+2% credits / tier' },
  pirates: { name: 'PIRATES',   tiers: [25, 100, 300, 800, 2000],  bonus: '+2% damage / tier' },
  bosses:  { name: 'BOSSES',    tiers: [1, 5, 15, 40, 100],        bonus: '+10 max HP / tier' },
  chests:  { name: 'CHESTS',    tiers: [10, 40, 120, 300, 800],    bonus: '+3% chest chance / tier' }
};

function colCounter(run, key) {
  return key === 'rocks' ? run.totalBroken
       : key === 'pirates' ? (run.kills || 0)
       : key === 'bosses' ? (run.bossKills || 0)
       : (run.chestsOpened || 0);
}

function colTier(run, key) {
  return (run.colTier || {})[key] || 0;
}

// grants any newly reached tiers (credits + implied permanent bonus); returns them
function checkCollections(run) {
  const out = [];
  if (!run.colTier) run.colTier = {};
  Object.keys(COLLECTIONS).forEach(key => {
    const c = COLLECTIONS[key];
    let t = colTier(run, key);
    while (t < c.tiers.length && colCounter(run, key) >= c.tiers[t]) {
      t++;
      const cr = 200 * t * t;
      run.credits += cr;
      out.push({ key, tier: t, name: c.name, cr });
    }
    run.colTier[key] = t;
  });
  return out;
}

// ---------- synthesis (TBH style: 2 identical weapons → 1 tier higher) ----------

// returns [i, j] indexes of a fusable pair, or null
function canSynth(run) {
  for (let i = 0; i < run.weapons.length; i++) {
    for (let j = i + 1; j < run.weapons.length; j++) {
      const a = run.weapons[i], b = run.weapons[j];
      if (a.type === b.type && a.rarity === b.rarity && a.rarity < maxRarity(run)) return [i, j];
    }
  }
  return null;
}

function synthPrice(w) {
  return Math.round(weaponPrice(w.type, w.rarity + 1) * 0.25);
}

// credit formatting: dot-separated thousands (100000 → "100.000")
function fmtCr(n) {
  return ('' + Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// ---------- skills ----------

function hasSkill(run, id) {
  return run.skills.includes(id);
}

// level of a multi-level skill (single-level skills report 0/1)
function skillLevel(run, id) {
  if (run.skillLv && run.skillLv[id]) return run.skillLv[id];
  return hasSkill(run, id) ? 1 : 0;
}

function skillMaxLevel(s) {
  return s.costs ? s.costs.length : 1;
}

// price of the NEXT level (undefined when maxed)
function skillCost(run, s) {
  return s.costs ? s.costs[skillLevel(run, s.id)] : s.cost;
}

function creditMult(run) {
  let m = 1 + (hasSkill(run, 'prospector1') ? 0.05 : 0) + (hasSkill(run, 'prospector2') ? 0.10 : 0);
  if ((run.ownedPets || []).includes('miner')) m += 0.05;   // pet passives
  if ((run.ownedPets || []).includes('bomber')) m += 0.03;
  m += 0.02 * colTier(run, 'rocks');                        // collection bonus
  m += 0.15 * draftCount(run, 'd_credits');                 // in-run draft
  m *= SECTORS[run.sector || 'safe'].reward;                // sector risk multiplier
  m *= diffStats(run.difficulty || 0).reward;               // ascension multiplier
  if (run.floorEvent === 'goldrush') m *= 2;
  return m;
}

function luckLevel(run) {
  return (hasSkill(run, 'lucky1') ? 1 : 0) + (hasSkill(run, 'lucky2') ? 1 : 0);
}

// Highest rarity index currently unlocked — epic by default, the top three
// tiers open with their skill-tree nodes. Shop offers, chest drops and hull
// tiers are all capped by this.
function maxRarity(run) {
  if (hasSkill(run, 'rarity_unique')) return 6;
  if (hasSkill(run, 'rarity_mythic')) return 5;
  if (hasSkill(run, 'rarity_legendary')) return 4;
  return 3;
}

// Total outgoing damage multiplier: damage-core levels, weapon-type mastery,
// chest bonuses and the MK-III turret all stack here. WEAPON DAMAGE levels
// only apply when a weapon type is passed (ship bullets, not pets/turrets).
function damageMult(run, weaponType) {
  let m = 1;
  m += 0.08 * skillLevel(run, 'damage_core');
  if (hasSkill(run, 'overdrive')) m += 0.25;
  if ((run.ownedPets || []).includes('gunner')) m += 0.05;  // pet passives
  if ((run.ownedPets || []).includes('sniper')) m += 0.03;
  m += 0.02 * colTier(run, 'pirates');                      // collection bonus
  m += 0.15 * draftCount(run, 'd_dmg');                     // in-run draft
  if (weaponType) {
    m += 0.10 * skillLevel(run, 'weapon_damage');
    if (hasSkill(run, 'wpn_' + weaponType)) m += 0.25;
    m += 0.02 * masteryLevel(run, weaponType);              // usage mastery
  }
  m *= 1 + (run.dmgBonus || 0);
  if (run.turret) m *= 1 + (TURRETS[run.turret - 1].dmg || 0);
  return m;
}

// chest DEF capped at 60, ARMOR PLATING skill adds +3%/lv on top (total cap 75)
function defensePct(run) {
  return Math.min(75,
    Math.min(run.defense || 0, 60) + 3 * skillLevel(run, 'armor'));
}

// scavenger skills multiply every rarity's drop chance
function chestFindMult(run) {
  return (hasSkill(run, 'scavenger1') ? 1.5 : 1) * (hasSkill(run, 'scavenger2') ? 1.5 : 1)
    * (1 + ((run.ownedPets || []).includes('collector') ? 0.10 : 0)   // pet passive
         + 0.03 * colTier(run, 'chests'));                            // collection bonus
}

// treasure skills raise the rarity used for the loot roll (not the chest itself)
function treasureBonus(run) {
  return (hasSkill(run, 'treasure1') ? 1 : 0) + (hasSkill(run, 'treasure2') ? 1 : 0);
}

// One roll against the per-rarity chance table. Rarest checked first so the
// tiny high-tier chances aren't shadowed by common's slice. Locked rarities
// never drop. Returns rarity index or -1 for no drop. `boost` scales all
// chances (enemy kills pass 2).
function rollChestDrop(run, boost) {
  const roll = Math.random() * 100;
  const m = chestFindMult(run) * (boost || 1);
  let acc = 0;
  for (let i = maxRarity(run); i >= 0; i--) {
    acc += CHEST_CHANCES[i] * m;
    if (roll < acc) return i;
  }
  return -1;
}

// One loot roll per chest — bigger rarity index, bigger numbers.
function rollChestLoot(run, r) {
  // void-touched runs: a slice of chests pays VOID credits instead
  if ((run.difficulty || 0) >= VOID_EVENT.minDiff && Math.random() < 0.10) {
    return { kind: 'void', amount: 2 + r, text: '+VOID ' + (2 + r), css: '#a85cf0' };
  }
  const pick = Math.floor(Math.random() * 5);
  if (pick === 0) return { kind: 'heal',    amount: 20 + 8 * r, text: 'HP +' + (20 + 8 * r),       css: '#58d858' };
  if (pick === 1) return { kind: 'maxhp',   amount: 4 + 2 * r,  text: 'MAX HP +' + (4 + 2 * r),    css: '#58d858' };
  if (pick === 2) return { kind: 'defense', amount: 2 + r,      text: 'DEF +' + (2 + r) + '%',     css: '#4a9df8' };
  if (pick === 3) return { kind: 'dmg',     amount: 4 + 2 * r,  text: 'DMG +' + (4 + 2 * r) + '%', css: '#e3242b' };
  const cr = Math.round(25 * (r + 1) * creditMult(run));
  return { kind: 'credits', amount: cr, text: '+CR ' + cr, css: '#f5c542' };
}

function skillState(run, s) {
  if (skillLevel(run, s.id) >= skillMaxLevel(s)) return 'unlocked';
  if (s.req && !hasSkill(run, s.req)) return 'locked';
  // void weapon attunements stay locked until the weapon itself is owned
  if (s.reqVoid && !voidWpnLevel(run, s.reqVoid)) return 'locked';
  if (run.totalBroken < s.reqBroken) return 'locked';
  return 'available';
}

// ABILITY HASTE / POWER — cooldown and damage scaling for Q/F/SPACE actives
function abilityHaste(run) {
  return Math.max(0.6, 1 - 0.08 * skillLevel(run, 'ability_haste'));
}

function abilityPower(run) {
  return 1 + 0.15 * skillLevel(run, 'ability_power');
}

// ---------- ships ----------

function shipStats(run, tierOverride, typeOverride) {
  const tier = (tierOverride !== undefined) ? tierOverride : run.shipTier;
  const typeKey = (typeOverride !== undefined) ? typeOverride : run.shipType;
  const t = SHIP_TYPES[typeKey];
  const r = RARITIES[tier];
  const lv = run.shipLevel || 1;
  return {
    tier,
    typeKey,
    typeName: t.name,
    name: r.name,
    color: r.color,
    css: r.css,
    level: lv,
    maxHp: Math.max(20, 100 + 20 * tier + t.hpBonus + 10 * (lv - 1)
      + (hasSkill(run, 'hulltech') ? 20 : 0)
      + (run.bonusHp || 0)
      + (run.turret ? (TURRETS[run.turret - 1].hp || 0) : 0)
      + ((run.ownedPets || []).includes('repair') ? 10 : 0)   // pet passives
      + ((run.ownedPets || []).includes('guard') ? 5 : 0)
      + 10 * colTier(run, 'bosses')                           // collection bonus
      + 25 * skillLevel(run, 'vitality')                      // VITALITY skill
      + 15 * draftCount(run, 'd_maxhp')),                     // in-run draft
    dmgMult: (1 + 0.15 * tier) * t.dmgMult * (1 + 0.05 * (lv - 1)),
    speed: (260 + 12 * tier + t.speedBonus) * (1 + 0.10 * draftCount(run, 'd_speed'))
  };
}

function shipUpgradePrice(tier) {
  return Math.round(120 * Math.pow(2, tier));
}

// ship LEVEL upgrade (credits) — +10 HP and +5% damage per level.
// Near-quadratic growth instead of exponential: stays affordable forever.
function shipLevelPrice(lv) {
  return Math.round(300 * lv * (1 + 0.15 * lv));
}

// ---------- weapons ----------

// Effective stats: rarity multiplies damage, upgrades add +20% dmg and slightly
// faster fire. Reforge mods and evolutions are item-intrinsic and applied here.
function weaponStats(w) {
  const t = WEAPON_TYPES[w.type];
  const r = RARITIES[w.rarity];
  const mod = w.mod ? REFORGES[w.mod] : null;
  const evo = w.evolved ? EVOLUTIONS[w.type] : null;
  let damage = t.damage * r.mult * (1 + 0.2 * (w.level - 1));
  let fireRate = t.fireRate * Math.max(0.55, 1 - 0.04 * (w.level - 1));
  let count = t.count, bulletSpeed = t.bulletSpeed;
  if (mod) { damage *= mod.dmg || 1; fireRate *= mod.rate || 1; }
  if (evo) {
    damage *= 1.6;
    fireRate *= 0.85;
    if (w.type === 'shotgun') count += 2;                      // NOVA CANNON
    if (w.type === 'pistol') { bulletSpeed *= 1.3; damage *= 1.15; }  // PHOTON REVOLVER
  }
  return {
    name: (mod ? mod.name + ' ' : '') + (evo ? evo.name : t.name),
    rarity: r,
    damage, fireRate, bulletSpeed, count,
    spread: t.spread,
    bulletKey: t.bulletKey,
    iconKey: t.iconKey,
    pierce: (evo && w.type === 'railgun') ? 2 : 0,             // SEEKER LANCE
    poisonFree: !!(evo && w.type === 'smg'),                   // VENOM SPITTER
    vamp: !!(mod && mod.steal)
  };
}

// rarity price floors: legendary 5.000 / mythic 10.000 / unique 20.000
const WEAPON_PRICE_FLOORS = [0, 0, 0, 0, 5000, 10000, 20000];

function weaponPrice(typeKey, rIdx) {
  return Math.max(
    Math.round(WEAPON_TYPES[typeKey].price * Math.pow(RARITIES[rIdx].mult, 1.6)),
    WEAPON_PRICE_FLOORS[rIdx]);
}

function upgradePrice(w, run) {
  const base = 40 * w.level * RARITIES[w.rarity].mult;
  return Math.round(base * (run && hasSkill(run, 'engineer') ? 0.85 : 1));
}

// sell for 70% of everything spent on it (base price + upgrade costs, undiscounted)
function sellPrice(w) {
  const upgradesSpent = 30 * RARITIES[w.rarity].mult * (w.level - 1) * w.level / 2;
  return Math.round(0.7 * (weaponPrice(w.type, w.rarity) + upgradesSpent));
}

// rarity roll capped at the run's unlocked ceiling — locked tiers never appear
function rollRarity(run) {
  const luck = luckLevel(run);
  const cap = maxRarity(run);
  const boost = 1 + 0.25 * (luck || 0);
  const weights = RARITIES.map((r, i) => (i > cap ? 0 : r.weight * Math.pow(boost, i)));
  const total = weights.reduce((s, w) => s + w, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

function rollOffers(n, run) {
  const keys = Object.keys(WEAPON_TYPES);
  return Array.from({ length: n }, () => {
    const type = keys[Math.floor(Math.random() * keys.length)];
    const rarity = rollRarity(run);
    return { type, rarity, price: weaponPrice(type, rarity), sold: false };
  });
}
