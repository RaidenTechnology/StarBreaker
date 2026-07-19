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
  smg:     { name: 'SMG',     price: 90,  damage: 1, fireRate: 169, bulletSpeed: 640, count: 1, spread: 0.07, bulletKey: 'b_smg',     iconKey: 'icon_smg' },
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
  { id: 'prospector1',   tier: 0, col: -1, name: 'PROSPECTOR I',    desc: '+5% credits · half on VOID', reqBroken: 20,  cost: 100 },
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
  { id: 'prospector2',   tier: 3, col: -1, name: 'PROSPECTOR II',   desc: '+10% credits · half on VOID', reqBroken: 180, cost: 700, req: 'prospector1' },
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
  { id: 'homing',        tier: 8, col: 1,  name: 'HOMING ROUNDS',   desc: 'bullets track enemies · -30% weapon damage', reqBroken: 750, cost: 100000, req: 'overdrive' },
  // tier 9
  { id: 'vitality',      tier: 9, col: -1, name: 'VITALITY',        desc: '+25 max HP / lv',             reqBroken: 820, costs: [10000, 20000, 40000, 80000, 150000], req: 'armor' },
  { id: 'multishot',     tier: 9, col: 0,  name: 'TRIPLE TRIGGER',  desc: 'fire ALL weapon slots at once · -60% fire rate', reqBroken: 900, cost: 150000, req: 'overdrive' },
  { id: 'regen_core',    tier: 9, col: 1,  name: 'REGEN CORE',      desc: '+1 HP / 4s per lv (passive)', reqBroken: 850, costs: [20000, 50000, 100000], req: 'armor' },
  // tier 10 — new actives + turret mastery
  { id: 'shockwave',     tier: 10, col: -1, name: 'SHOCKWAVE',      desc: '[Q] blast + knockback all',   reqBroken: 1000, costs: [30000, 70000, 140000], req: 'vitality' },
  { id: 'turret_amp',    tier: 10, col: 0,  name: 'TURRET MATRIX',  desc: 'deployables +25% effect / lv', reqBroken: 1050, costs: [25000, 60000, 120000], req: 'turrettech' },
  { id: 'orbital',       tier: 10, col: 1,  name: 'ORBITAL STRIKE', desc: '[F] laser blast at cursor',   reqBroken: 1100, costs: [50000, 100000, 200000], req: 'regen_core' },
  // Armour rarity ladder — one three-level node rather than three separate
  // ones, because the tree only has three columns and tier 12 had a single
  // free slot. Levels 1/2/3 unlock LEGENDARY / MYTHIC / UNIQUE plate.
  { id: 'armour_tier',   tier: 12, col: -1, name: 'PLATE FORGING',   desc: 'unlocks LEGENDARY→MYTHIC→UNIQUE armour', reqBroken: 1300, costs: [40000, 90000, 180000] },
  // tier 11 — target-type damage specializations
  { id: 'vs_rock',       tier: 11, col: -1, name: 'METEOR BANE',    desc: '+20% dmg to asteroids / lv',  reqBroken: 1150, costs: [20000, 50000, 120000], req: 'shockwave' },
  { id: 'vs_boss',       tier: 11, col: 0,  name: 'GIANT SLAYER',   desc: '+20% dmg to bosses / lv',     reqBroken: 1200, costs: [30000, 75000, 180000], req: 'turret_amp' },
  { id: 'vs_pirate',     tier: 11, col: 1,  name: 'SHIP HUNTER',    desc: '+20% dmg to pirates / lv',    reqBroken: 1150, costs: [20000, 50000, 120000], req: 'orbital' },
  // tier 12 — capstone
  { id: 'executioner',   tier: 12, col: 0,  name: 'EXECUTIONER',    desc: 'execute foes under 5/10/20% HP', reqBroken: 1400, costs: [50000, 150000, 400000], req: 'vs_boss' },
  // ---- STAGE IV (tier 13+) ----
  // Prices here are DELIBERATELY in the millions. Late NIGHTMARE income used
  // to run to the billions while the top of the tree still cost six figures,
  // so the whole stage cleared itself in a couple of floors. Together with
  // the per-payout income cap (see capPayout) this stage is now the long
  // grind it was supposed to be.
  // tier 13 — gunplay tuning
  { id: 'atk_speed',     tier: 13, col: -1, name: 'ATTACK SPEED',   desc: '+5% fire rate / lv',          reqBroken: 1500, costs: [250000, 600000, 1200000, 2400000, 4500000] },
  { id: 'ability_haste', tier: 13, col: 0,  name: 'ABILITY HASTE',  desc: '-8% ability cooldown / lv',   reqBroken: 1550, costs: [400000, 900000, 2000000], req: 'shockwave' },
  { id: 'bullet_size',   tier: 13, col: 1,  name: 'BULLET MASS',    desc: '+10% bullet size / lv',       reqBroken: 1500, costs: [250000, 600000, 1200000] },
  // tier 14 — void weapon mastery: LOCKED until the weapon itself is owned
  { id: 'vw_spear',      tier: 14, col: -1, name: 'SPEAR ATTUNEMENT',  desc: '+15% VOID SPEAR dmg / lv',  reqBroken: 1650, costs: [500000, 1200000, 2500000], reqVoid: 'spear' },
  { id: 'ability_power', tier: 14, col: 0,  name: 'ABILITY POWER',     desc: '+15% ability damage / lv',  reqBroken: 1700, costs: [500000, 1200000, 2500000], req: 'ability_haste' },
  { id: 'vw_light',      tier: 14, col: 1,  name: 'LIGHT ATTUNEMENT',  desc: '+15% LIGHT WANDERER dmg / lv', reqBroken: 1650, costs: [500000, 1200000, 2500000], reqVoid: 'light' },
  // tier 15 — the far end of the tree
  { id: 'phase_core',    tier: 15, col: -1, name: 'PHASE CORE',        desc: '+5% dodge chance / lv',     reqBroken: 1750, costs: [300000, 700000, 1500000, 3000000, 6000000], req: 'ability_power' },
  { id: 'vw_meteor',     tier: 15, col: 0,  name: 'METEOR ATTUNEMENT', desc: '+15% ASTRONOMIC dmg / lv',  reqBroken: 1800, costs: [700000, 1600000, 3500000], reqVoid: 'meteor' }
];

// ---------- materials & crafting ----------
// Everything in this game was a currency; nothing was a THING you gathered.
// Materials fix that, and each one comes from a DIFFERENT activity on
// purpose — recipes mix them, so building anything good means you cannot
// just farm the one loop you like. That is what makes crafting more than a
// second shop.
const MATERIALS = {
  scrap:   { name: 'SCRAP',       css: '#9a9a9a', from: 'asteroids' },
  alloy:   { name: 'ALLOY',       css: '#58d858', from: 'pirates' },
  plating: { name: 'PLATING',     css: '#4a9df8', from: 'bosses' },
  shard:   { name: 'VOID SHARD',  css: '#a85cf0', from: 'void guests' },
  gold:    { name: 'STARGOLD',    css: '#f5c542', from: 'golden asteroids' }
};

const MAT_KEYS = Object.keys(MATERIALS);

// how much a single kill of each kind yields
const MAT_DROPS = {
  asteroid: { scrap: [1, 2] },
  golden:   { scrap: [2, 4], gold: [1, 2] },
  pirate:   { alloy: [1, 2] },
  boss:     { plating: [3, 6], alloy: [4, 8] },
  guest:    { shard: [1, 3] }
};

// Recipes. Deliberately spread across systems the player already knows —
// healing, shields, damage, reforges, rarity, the void economy, max hull —
// so crafting reaches into the whole game rather than sitting in a corner.
const RECIPES = [
  { id: 'repair', name: 'REPAIR KIT', css: '#58d858',
    cost: { scrap: 15 }, desc: 'restore 50% of your hull' },
  { id: 'shield', name: 'SHIELD CELL', css: '#35e0d0',
    cost: { scrap: 20, alloy: 8 }, desc: 'a forcefield, up right now' },
  { id: 'overcharge', name: 'OVERCHARGE CELL', css: '#e3242b',
    cost: { alloy: 12, plating: 4 }, desc: '+50% damage for 30s' },
  { id: 'catalyst', name: 'RARITY CATALYST', css: '#f060a8',
    cost: { scrap: 30, alloy: 20, plating: 8 }, desc: '+1 rarity on the active weapon' },
  { id: 'hullplate', name: 'HULL PLATE', css: '#4a9df8',
    cost: { scrap: 40, plating: 10 }, desc: 'permanent +25 max HP' },
  { id: 'siphon', name: 'VOID SIPHON', css: '#a85cf0',
    cost: { shard: 10, gold: 5 }, desc: '+40 void credits' },
  { id: 'stone', name: 'REFORGE STONE', css: '#d0b0f0',
    cost: { alloy: 25, plating: 6, shard: 4, gold: 2 },
    desc: 'roll a STONE reforge onto the active weapon' }
];

const CRAFT_BUFF_MS = 30000;      // OVERCHARGE CELL duration
const CRAFT_BUFF_DMG = 0.50;

function matCount(run, key) {
  return (run.mats || {})[key] || 0;
}

function canCraft(run, recipe) {
  return Object.keys(recipe.cost).every(k => matCount(run, k) >= recipe.cost[k]);
}

function payCraft(run, recipe) {
  if (!run.mats) run.mats = {};
  Object.keys(recipe.cost).forEach(k => { run.mats[k] -= recipe.cost[k]; });
}

// OVERCHARGE runs on wall-clock time so it survives a save/load and needs no
// scene reference — damageMult can read it from anywhere.
function craftBuffActive(run) {
  return Date.now() < (run.buffUntil || 0);
}

// ---------- armour ----------
// Four slots, each holding { rarity, level, mod } or null. The pilot rig in
// GameScene draws one layer per slot, tinted by the piece's rarity, so gear
// is legible on the character itself rather than only in a menu.
const PILOT_SLOTS = ['helm', 'chest', 'legs', 'boots'];

const ARMOUR_SLOTS = {
  helm:  { name: 'HELMET',    def: 3 },
  chest: { name: 'CHESTPLATE', def: 6 },
  legs:  { name: 'GREAVES',   def: 4 },
  boots: { name: 'BOOTS',     def: 2 }
};

// Reforges, in the spirit of Hypixel SkyBlock's armour rolls: each one bends
// the build in a direction rather than just adding a number, and only rolls
// that make sense for THIS game are in the table (no fishing or mining mods).
// The KEYS are the save format — a worn piece stores `mod: 'reinforced'` —
// so only the display names change here. Renaming a key would silently strip
// the reforge off every piece in every existing save.
const ARMOUR_REFORGES = {
  reinforced: { name: 'ADAMANTINE', def: 1.25,               desc: '+25% defense' },
  heavy:      { name: 'MONOLITH',   def: 1.50, speed: 0.85,  desc: '+50% defense, slower' },
  light:      { name: 'SOLARWIND',  def: 0.90, speed: 1.15, rate: 1.10, desc: 'faster move & fire, less defense' },
  giant:      { name: 'COLOSSUS',   hp: 40,                  desc: '+40 max HP' },
  wise:       { name: 'ORACLE',     haste: 0.85,             desc: '-15% ability cooldown' },
  spiked:     { name: 'RETRIBUTION', thorns: 0.15,           desc: 'reflects 15% of hits taken' },
  renowned:   { name: 'GILDED',     credits: 1.15,           desc: '+15% credits' },
  pure:       { name: 'PARAGON',    def: 1.15, hp: 15, speed: 1.05, desc: '+15% defense, +15 HP, +5% speed' },

  // ---- STONE REFORGES ----
  // Bought with void credits, never rolled — same rule as the weapon stones.
  // They live in this table so every existing ARMOUR_REFORGES[mod] lookup
  // resolves them without a second code path; the `stone` field is what
  // keeps them out of the anvil.
  revenant: { name: 'REVENANT', def: 1.80, hp: 60, stone: 55,
              desc: '+80% defense · +60 max HP' },
  warden:   { name: 'WARDEN',   def: 1.40, thorns: 0.35, stone: 60,
              desc: '+40% defense · reflects 35% of hits' },
  seraph:   { name: 'SERAPH',   def: 1.30, haste: 0.75, speed: 1.10, stone: 65,
              desc: '+30% defense · -25% cooldown · +10% speed' }
};

function rollableArmourReforges() {
  return Object.keys(ARMOUR_REFORGES).filter(k => !ARMOUR_REFORGES[k].stone);
}

function armourStoneKeys() {
  return Object.keys(ARMOUR_REFORGES).filter(k => ARMOUR_REFORGES[k].stone);
}

// same no-repeat rule as weapon reforges — see rollReforge
function rollArmourReforge(avoid) {
  const pool = rollableArmourReforges();
  const fresh = pool.filter(k => k !== avoid);
  return RNG.pick(fresh.length ? fresh : pool);
}

// Armour rarity ceiling — its own ladder, unlocked in STAGE III of the tree
// so armour progression is a deliberate investment and not a freebie riding
// on the weapon unlocks.
function maxArmourRarity(run) {
  return 3 + Math.min(3, skillLevel(run, 'armour_tier'));
}

function equippedPiece(run, slot) {
  return (run.armour || {})[slot] || null;
}

// aggregate one reforge field across every worn piece
function armourStat(run, field, mode) {
  return PILOT_SLOTS.reduce((acc, slot) => {
    const p = equippedPiece(run, slot);
    const r = p && p.mod ? ARMOUR_REFORGES[p.mod] : null;
    // `r && r[field]` yields NULL (not undefined) on an empty slot, which slid
    // past an `=== undefined` guard and multiplied the running total by null.
    // That zeroed ship speed, credit gain and ability haste for every player
    // wearing no reforged armour — i.e. everyone. Check the field explicitly.
    const v = (r && r[field] !== undefined) ? r[field] : null;
    if (v === null) return acc;
    return mode === 'add' ? acc + v : acc * v;
  }, mode === 'add' ? 0 : 1);
}

function armourPrice(slot, rarity) {
  return Math.round(400 * ARMOUR_SLOTS[slot].def * Math.pow(RARITIES[rarity].mult, 2.1));
}

function armourUpgradePrice(piece, run) {
  const base = 250 * ARMOUR_SLOTS[piece.slot || 'chest'].def
    * Math.pow(RARITIES[piece.rarity].mult, 1.8) * Math.pow(1.35, (piece.level || 1) - 1);
  return Math.round(base * (hasSkill(run, 'engineer') ? 0.85 : 1));
}

function armourReforgePrice(piece) {
  return Math.round(1500 * Math.pow(RARITIES[piece.rarity].mult, 1.6));
}

const ARMOUR_REROLL_COST = 400;

function rollArmourOffers(n, run) {
  const cap = maxArmourRarity(run);
  // Armour used to roll on FLAT rarity weights while weapons rolled with the
  // LUCK boost applied (rollRarity). Since the low tiers dominate that table,
  // the shelf stayed COMMON/UNCOMMON for an entire run however much LUCK you
  // bought — the armour ceiling you unlocked in the tree was reachable in
  // theory and never in practice. Armour gets the same boost now, still
  // clipped to its own ceiling so it can't outrun the skill tree.
  const boost = 1 + 0.25 * (luckLevel(run) || 0);
  return Array.from({ length: n }, () => {
    const slot = RNG.pick(PILOT_SLOTS);
    const weights = RARITIES.map((r, i) => (i > cap ? 0 : r.weight * Math.pow(boost, i)));
    const total = weights.reduce((s, w) => s + w, 0);
    let roll = RNG.rand() * total, rarity = 0;
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (roll <= 0) { rarity = i; break; }
    }
    return { slot, rarity, level: 1, mod: null, price: armourPrice(slot, rarity), sold: false };
  });
}

// ---------- void armour ----------
// Not sold: FORGED. A UNIQUE piece is fed void credits to transcend, which
// makes the void economy the only route past the top of the normal ladder.
const VOID_ARMOUR_PRICE = 60;          // void credits per piece
const VOID_ARMOUR_DEF = 2.0;           // defense multiplier once voided

function canVoidForge(piece) {
  return !!piece && piece.rarity === RARITIES.length - 1 && !piece.void;
}

// Defense from worn armour: the slot's base weight scaled by rarity, so a
// UNIQUE helmet is worth far more than a COMMON one. This is the separate
// defense stat the equipment ladder feeds.
function armourDefense(run) {
  return PILOT_SLOTS.reduce((sum, slot) => {
    const p = equippedPiece(run, slot);
    if (!p) return sum;
    const mod = p.mod ? ARMOUR_REFORGES[p.mod] : null;
    const base = ARMOUR_SLOTS[slot].def;
    return sum + base * RARITIES[p.rarity].mult * (1 + 0.08 * ((p.level || 1) - 1))
      * ((mod && mod.def) || 1)
      * (p.void ? VOID_ARMOUR_DEF : 1);
  }, 0);
}

// reforge side-effects, read live by the systems they touch
function armourHpBonus(run)     { return armourStat(run, 'hp', 'add'); }
function armourSpeedMult(run)   { return armourStat(run, 'speed', 'mul'); }
function armourRateMult(run)    { return armourStat(run, 'rate', 'mul'); }
function armourHasteMult(run)   { return armourStat(run, 'haste', 'mul'); }
function armourCreditMult(run)  { return armourStat(run, 'credits', 'mul'); }
function armourThorns(run)      { return armourStat(run, 'thorns', 'add'); }

// ---------- specializations ----------
// Every bonus in this game stacks additively, so the optimal play was always
// "take everything" and two runs looked identical by floor 20. A doctrine is
// chosen once per run at floor 5 and LOCKS the other two: it grants a
// standing bonus and opens its own half of the tree while closing theirs.
// Nothing in the existing tree was rewritten — this is a gate on top of it.
const SPEC_FLOOR = 5;            // the choice is offered on reaching this floor

const SPECS = {
  gunslinger: {
    name: 'GUNSLINGER', css: '#e3242b', color: 0xe3242b,
    desc: '+25% weapon damage · +15% fire rate',
    detail: 'guns and nothing else — the tree\'s damage line opens,\nvoid attunements and turret mastery close',
    dmg: 0.25, rate: 0.85,
    owns: ['weapon_damage', 'damage_core', 'overdrive', 'multishot', 'atk_speed',
           'explosive', 'poison', 'homing', 'bullet_size', 'executioner']
  },
  voidtouched: {
    name: 'VOID-TOUCHED', css: '#a85cf0', color: 0xa85cf0,
    desc: '+40% void weapon damage · rifts tear twice as often',
    detail: 'the Void answers — attunements open,\nthe gun tree and turret mastery close',
    voidDmg: 0.40, riftMult: 2,
    owns: ['vw_spear', 'vw_light', 'vw_meteor', 'ability_power', 'ability_haste',
           'phase_core', 'hyper', 'shockwave', 'orbital']
  },
  engineer: {
    name: 'ENGINEER', css: '#4a9df8', color: 0x4a9df8,
    desc: '+50% turret, pet & deployable effect · +20 max HP per hull tier',
    detail: 'let the machines fight — turret mastery opens,\nthe gun tree and attunements close',
    turret: 0.50, hullPerTier: 20,
    owns: ['turrettech', 'turret_amp', 'armor', 'vitality', 'regen_core',
           'hulltech', 'engineer', 'vs_rock', 'vs_pirate', 'vs_boss']
  }
};

function specOf(run) {
  return run.spec ? SPECS[run.spec] : null;
}

// a skill is buyable only if no doctrine claims it, or YOURS claims it
function specAllows(run, skillId) {
  if (!run.spec) return true;                     // undecided: everything open
  const mine = SPECS[run.spec];
  if (mine.owns.includes(skillId)) return true;
  const claimedByOther = Object.keys(SPECS)
    .some(k => k !== run.spec && SPECS[k].owns.includes(skillId));
  return !claimedByOther;                         // unclaimed nodes stay open
}

// which doctrine locked a node (for the skill tree's "LOCKED BY" label)
function specLockedBy(run, skillId) {
  if (!run.spec) return null;
  const owner = Object.keys(SPECS)
    .find(k => k !== run.spec && SPECS[k].owns.includes(skillId));
  return owner ? SPECS[owner] : null;
}

function specDmgMult(run) {
  const s = specOf(run);
  return 1 + ((s && s.dmg) || 0);
}

function specRateMult(run) {
  const s = specOf(run);
  return (s && s.rate) || 1;
}

function specVoidMult(run) {
  const s = specOf(run);
  return 1 + ((s && s.voidDmg) || 0);
}

function specTurretMult(run) {
  const s = specOf(run);
  return 1 + ((s && s.turret) || 0);
}

// EXECUTIONER — instant-kill threshold (fraction of max HP) per skill level
const EXECUTE_PCT = [0.05, 0.10, 0.20];

// damage-vs-target perks: skill tree levels + purple draft cards stack.
// kind: 'rock' | 'pirate' | 'boss' — every damage source funnels through this.
function targetMult(run, kind) {
  if (kind === 'rock') return 1 + 0.20 * skillLevel(run, 'vs_rock') + 0.20 * draftCount(run, 'd_vs_rock');
  if (kind === 'boss') return 1 + 0.20 * skillLevel(run, 'vs_boss') + 0.25 * draftCount(run, 'd_vs_boss')
    + 0.60 * draftCount(run, 'e_vs_boss');                                        // GODSLAYER
  return 1 + 0.20 * skillLevel(run, 'vs_pirate') + 0.20 * draftCount(run, 'd_vs_pirate');
}

// combined deployable-turret effect multiplier (skill + draft card)
function turretAmp(run) {
  return (1 + 0.25 * skillLevel(run, 'turret_amp') + 0.30 * draftCount(run, 'd_turret'))
    * specTurretMult(run);                                  // ENGINEER doctrine
}

// active-skill tuning (per skill level 1..3)
const SHOCKWAVE_CD = 60000;
// The two perks that broke the tree. Both were pure upside: TRIPLE TRIGGER
// tripled your output for a token 25% rate cost, and HOMING ROUNDS removed
// aiming entirely for nothing at all. Together they are most of why a run can
// be finished without touching the keyboard. Neither is removed — each now
// buys its power with the stat it makes irrelevant: firing every slot at once
// costs cadence, and never having to aim costs damage.
const MULTISHOT_RATE_PENALTY = 0.60;   // -60% fire rate while TRIPLE TRIGGER is on
// HOMING's tax was set at -75%, which made it not a trade but a trap — and a
// MANDATORY one, because HOMING is also the railgun's evolution requirement
// (see EVOLUTIONS). Buying the node to unlock SEEKER LANCE therefore took a
// maxed UNIQUE railgun from ~51k DPS to ~24k: the reward for finishing an
// evolution chain was less than half the damage you started with, and there
// was no way to get the evolution without paying it. At -30% the evolution's
// x1.6 clears the tax (~67k, a real upgrade) while never having to aim still
// costs something on its own.
const HOMING_DMG_PENALTY = 0.30;       // -30% weapon damage while HOMING is on

function multishotRateMult(run) {
  return hasSkill(run, 'multishot') ? 1 / (1 - MULTISHOT_RATE_PENALTY) : 1;
}

// weapon-damage multiplier from HOMING. Deliberately weapon-only: abilities,
// turrets, pets and void armaments are untouched, so giving up aim costs the
// trigger build specifically rather than nerfing everything you own.
function homingDmgMult(run) {
  return hasSkill(run, 'homing') ? 1 - HOMING_DMG_PENALTY : 1;
}

// How many pirates may be alive at once. The ceiling still exists — an
// unbounded swarm would just be a framerate problem — but it now rises with
// the floor AND the difficulty instead of flattening at 8 from level 10 on.
// NIGHTMARE floor 29 goes from 8 to 26.
// Per-floor growth is gated on HARD+ on purpose: the AFK problem was reported
// at NIGHTMARE 29, and VERY EASY / EASY / NORMAL are meant to stay gentle
// (the same reason those tiers hold their boss back to floor 16). Below HARD
// the ceiling is exactly what it always was.
function enemyCap(run) {
  const d = run.difficulty || 0;
  const byFloor = 1 + Math.floor((run.level || 1) * 0.7);
  const deep = d >= VOID_ASCEND_FROM ? Math.floor((run.level || 1) / 4) : 0;
  return Math.min(byFloor, 8 + 2 * Math.max(0, d - 2) + deep);
}

// ---------- the TTK anchor ----------
// Enemy HP used to be clamped to the PLAYER's own DPS, which sounds like a
// safety net but was really the whole formula: raw HP sat ~40x above the clamp
// at floor 29, so the clamp bound at every floor of every difficulty and
// time-to-kill was pinned at exactly 2.00s forever. Every point of damage you
// bought — rarity, levels, the damage tree, reforges, hull tier, draft cards —
// raised enemy HP by the identical factor and bought you nothing. Meanwhile
// defense compounded freely (effective HP 110 -> 3080 over a run), so you got
// steadily harder to kill while enemies never got faster to kill.
//
// The anchor is now a FLOOR-based expectation instead of a mirror. It asks
// "what would a player who took the obvious upgrades and nothing more be
// doing here?" and sizes enemies to that. Out-invest the reference and you
// kill faster; neglect damage and you kill slower. Progression is real again.
// How far back the measured-throughput meter looks (see GameScene.noteDamage).
// Long enough to ride out a burst weapon's cooldown, short enough to notice a
// build getting stronger mid-floor.
const DPS_WINDOW_MS = 4000;

const ANCHOR_SECONDS = 2;
const TTK_MIN = 0.5;   // even a monstrous build spends this long on a pirate
const TTK_MAX = 6;     // even a neglected one never faces a sponge

// The reference build for a floor: not just a weapon, but the weapon PLUS the
// skill levels, hull tier and damage cards a player who kept up would own by
// now. Modelling only the gun put the reference ~27x under a real late build,
// which pinned every serious player to the TTK_MIN rail and would have made
// floor 29 faster than before rather than slower.
//
// It runs through the game's own shipStats/damageMult, so it tracks any future
// retuning of those curves automatically instead of drifting from them.
const _baseCache = {};
function baselineDps(run) {
  const lv = run.level || 1;
  const d = run.difficulty || 0;
  const key = lv + ':' + d;
  if (_baseCache[key] !== undefined) return _baseCache[key];

  const step = Math.min(5, Math.floor(lv / 6));          // expected skill ranks
  const ref = Object.assign(baseRun(), {
    level: lv, difficulty: d,
    shipTier: Math.min(RARITIES.length - 1, Math.floor(lv / 5)),
    shipLevel: Math.max(1, lv),
    skills: ['weapon_damage', 'damage_core', 'overdrive'],
    skillLv: { weapon_damage: step, damage_core: step },
    weapons: [{ type: 'railgun', rarity: Math.min(RARITIES.length - 1, Math.floor(lv / 5)),
                level: Math.min(25, lv), mod: null }],
    active: 0,
    draftPicks: { d_dmg: step }
  });
  const ws = weaponStats(ref.weapons[0]);
  const dps = ws.damage * ws.count * (1000 / ws.fireRate)
    * shipStats(ref).dmgMult * damageMult(ref, 'railgun');

  _baseCache[key] = dps;
  return dps;
}

// Enemy HP for a floor, given what the player can actually put out.
// `mine` is the player's real DPS; it now only supplies the GUARD RAILS.
// `seconds` is how long this KIND of target should take relative to the
// reference build — rocks are quicker than pirates, Guests are tougher.
function anchoredHp(rawHp, mine, run, seconds) {
  const secs = seconds || ANCHOR_SECONDS;
  const scale = secs / ANCHOR_SECONDS;
  const target = baselineDps(run) * secs;
  const bounded = Math.min(Math.max(target, mine * TTK_MIN * scale),
                           mine * TTK_MAX * scale);
  return Math.max(1, Math.round(Math.min(rawHp, bounded)));
}

// Bosses had the same problem in band form: HP was floored AND capped against
// the player's own DPS, so every boss lasted secs[0]..secs[1] no matter what
// you brought. Same treatment — the floor expectation sets the length, your
// real output only keeps it inside a sane window.
// How much of the stated minimum a build that OUT-DAMAGES the reference still
// has to spend. Out-investing should shorten a boss fight — that is the reward
// — but at 0.4 the "minimum" was a polite fiction: every build past the
// reference killed a floor boss in 0.4 x minSecs, which with the old [4, 12]
// band came to 1.6 seconds. Bosses have a shield, two phase gates and an
// entrance animation; none of it can happen inside 1.6s. At 0.75 the reward
// survives and the number written in the band means something.
const BOSS_FLOOR_WEIGHT = 0.75;

function anchoredBossHp(rawHp, mine, run, minSecs, maxSecs, capped) {
  let hp = Math.max(rawHp, baselineDps(run) * minSecs);
  hp = Math.max(hp, mine * minSecs * BOSS_FLOOR_WEIGHT);  // a monster build still has a fight
  if (capped) hp = Math.min(hp, mine * maxSecs); // a weak one never stalls forever
  return Math.max(1, Math.round(hp));
}

// ---------- anti-idle bombardment ----------
// A void loadout, the turret and the pet all fire themselves, so a parked ship
// was a fully automated gun platform: floor 29 could be cleared without
// touching the keyboard. Standing still now draws fire. The strikes land ON
// the ship and are telegraphed, so simply moving dodges every one of them —
// which is the whole point. It costs an attentive player nothing and makes
// leaving the keyboard fatal.
const AFK_GRACE_MS = 10000;      // free idle time before the sky opens
const AFK_REENTRY_MS = 2500;     // beat to re-orient after an overlay closes
const AFK_STRIKE_FIRST = 1600;   // gap between the first strikes
const AFK_STRIKE_MIN = 500;      // gap it tightens to
const AFK_STRIKE_RAMP = 0.88;    // each strike shortens the next by this much
const AFK_STRIKE_TELEGRAPH = 650;
const AFK_STRIKE_PCT = 0.10;     // share of max hull per hit, grows with each
const AFK_STRIKE_GROWTH = 0.35;  // extra share added per strike landed
const AFK_STRIKE_RADIUS = 70;

const ORBITAL_CD = 90000;
// most orbital impact marks allowed on screen at once (JUDGEMENT fires one
// per meteor, so without a ceiling they stack until the playfield is unreadable)
const MAX_ORBITAL_FX = 3;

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
               desc: '5 heavy rounds per burst · levels: rate + damage' }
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
              desc: 'heavy full-circle volley · levels: rate + damage' }
};

function depLevel(run, key) {
  return (run.depLv || {})[key] || 1;
}

function depLvPrice(lv) {
  return Math.round(10000 * Math.pow(1.5, lv - 1));
}

// ---------- run persistence ----------
// localStorage under a VERSIONED key: the climb survives closing the tab.
// It used to be sessionStorage, which meant a player who shut the browser
// lost their skill tree, evolved weapons and pets — an hour of progress
// thrown away by a tab close, in a game whose whole shape is a long climb.
//
// Daily expeditions save to their OWN slot, so starting one never clobbers
// the main run you have parked mid-climb.
const RUN_KEY = 'sb_run_v1';
const DAILY_RUN_KEY = 'sb_daily_run_v1';

function runKey(run) {
  return (run && run.daily) ? DAILY_RUN_KEY : RUN_KEY;
}

function saveRun(run) {
  try { localStorage.setItem(runKey(run), JSON.stringify(run)); } catch (e) {}
}

function loadRun(daily) {
  try {
    const s = localStorage.getItem(daily ? DAILY_RUN_KEY : RUN_KEY);
    if (s) return JSON.parse(s);
    // one-time rescue: a run parked in the old sessionStorage slot by a
    // previous version is still live in this tab — carry it over
    if (!daily) {
      const old = sessionStorage.getItem('sb_run');
      if (old) {
        localStorage.setItem(RUN_KEY, old);
        sessionStorage.removeItem('sb_run');
        return JSON.parse(old);
      }
    }
    return null;
  } catch (e) { return null; }
}

function clearRun(daily) {
  try { localStorage.removeItem(daily ? DAILY_RUN_KEY : RUN_KEY); } catch (e) {}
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

// Bosses guard every 4th floor — EXCEPT on VERY EASY, which stays
// boss-free until floor 16. A floor-4 dreadnought lands on a player who is
// still on the starting pistol: it has ~144 HP behind a shield and hits for
// ~29 of their ~100 hull, so the difficulty named VERY EASY was killing
// first-time players before they had a build to fight with (player report).
// Floors 4/8/12 there now just advance; the ladder is unchanged elsewhere.
// The daily expedition gets the same grace at EVERY difficulty: it is a
// ONE-LIFE run, and a floor-4 dreadnought would end most attempts before
// the day's build existed.
const VERY_EASY_FIRST_BOSS = 16;

function isBossLevel(lv, run) {
  const graced = ((run && run.difficulty) || 0) === 0 || !!(run && run.daily);
  if (graced && lv < VERY_EASY_FIRST_BOSS) return false;
  return lv % 4 === 0;
}

// every 30th floor: the ascension gate
function isMegaLevel(lv) {
  return lv % 30 === 0;
}

// Raw boss HP multiplier. This is the term that binds in the MIDDLE of the
// game — below it the anchor's floor governs, above it the anchor's cap does —
// so it decides how much a deep floor's boss grows on its own rather than
// purely mirroring the player. x5 was the first thing tried and it is too far:
// it pushes every late build into the band's ceiling, so a gun run and a
// fully-kitted void run kill a NIGHTMARE dreadnought in the identical 16
// seconds and every point of damage bought stops mattering at exactly the
// fight it should matter most. x3 keeps a strong build meaningfully faster
// (11s against 16s) while the boss still stops being a speed bump.
const BOSS_HP_SCALE = 3;

function bossStats(lv) {
  return {
    hp: (60 + 45 * lv) * BOSS_HP_SCALE,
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

// the untouched starting state — newRun() layers meta upgrades on top,
// newDailyRun() layers the day's seeded modifiers on top
function baseRun() {
  return {
    credits: 0,
    voidCredits: 0,            // Guests of the Void event currency
    voidWeapons: {},           // void bazaar armaments: key → level
    voidMod: null,             // reforge on the equipped void weapon
    spearStacks: 0,            // VOID SPEAR: Guests slain this life
    tempDef: 0,                // transient defense from void abilities
    spec: null,                // doctrine, chosen once at floor 5
    armour: { helm: null, chest: null, legs: null, boots: null },
    mats: {},                  // crafting materials, gathered per activity
    buffUntil: 0,              // OVERCHARGE CELL expiry (wall clock)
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
    // run log — feeds the wreck screen and the persistent records
    deepestFloor: 1,           // high-water mark (level resets to 1 on death)
    lifeKills: 0,              // kills since the last wreck
    lifeBossKills: 0,
    startedAt: Date.now(),
    // daily expedition: null on a normal run, else the UTC day key
    daily: null,
    dailyMods: null,
    // per-floor state
    sector: 'safe',
    floorEvent: null,
    bountyPending: false,
    bountyBought: 0,          // escalates bounty price within a life (anti-farm)
    bossDps: 0                // last boss fight's real rate — sizes the next one
  };
}

// a normal run, stamped with everything the CORE FORGE has bought
function newRun() {
  return applyMetaUpgrades(baseRun());
}

// TODAY'S EXPEDITION: one seeded run per UTC day, ONE LIFE, no forge
// bonuses. The day's modifiers (starting weapon, a floor event that runs
// the whole way, the sector you're locked into) come from the seed.
function newDailyRun() {
  const key = todayKey();
  const mods = dailyModifiers(key);
  const run = baseRun();
  run.daily = key;
  run.dailyMods = mods;
  run.weapons = [{ type: mods.wpn, rarity: 0, level: 1 }];
  run.sector = mods.sector;
  run.floorEvent = mods.event;
  return run;
}

// bounty beacon price: base scales with floor, +25% compounding per purchase
function bountyPrice(run) {
  return Math.round((300 + 150 * run.level) * Math.pow(1.25, run.bountyBought || 0));
}

// ---------- reforge / evolution / mastery ----------

// Weapon (and void armament) reforges. Keys are the save format — see the
// note on ARMOUR_REFORGES; only the display names are cosmetic.
const REFORGES = {
  sharp:   { name: 'HOLLOWPOINT',  dmg: 1.15,             desc: '+15% damage' },
  rapid:   { name: 'OVERCLOCK',    rate: 0.87,            desc: '+15% fire rate' },
  heavy:   { name: 'SIEGEBREAKER', dmg: 1.30, rate: 1.15, desc: '+30% dmg, slower' },
  vampire: { name: 'SANGUINE',     steal: true,           desc: 'lifesteal on hit' },

  // ---- STONE REFORGES ----
  // SkyBlock's best reforges come from Reforge Stones (Wither Blood, Dragon
  // Claw, Spirit Stone...), not the anvil's random roll — they are bought,
  // not gambled for. Here that means VOID credits and a dedicated button,
  // and it means they must stay OUT of rollReforge's pool: strictly-better
  // entries in a uniform random table would just be free rerolls.
  //
  // CATACLYSM leads on the damage stat outright. The other three each buy a
  // different multiplier, so they only overtake it inside a build that
  // commits to that multiplier — which is what keeps all four alive.
  //
  // That was the intent and the table did the opposite. Measured on a maxed
  // evolved UNIQUE railgun in a crit-maxed build, effective DPS came out
  // CATACLYSM 1871 · SOULBRAND 1670 · STARFALL 1650 · ARCHON 1283 — the
  // strongest stone was also the CHEAPEST, and the 70-credit one was last by a
  // wide margin. Nothing "only overtook it": the shop was a straight line with
  // the best pick at the front. The price ladder now runs the other way round
  // (ARCHON cheapest, CATACLYSM dearest) and the specialists' own multipliers
  // are big enough to actually earn the swap once a build commits to them.
  withered: { name: 'CATACLYSM', dmg: 1.60, stone: 70,
              desc: '+60% damage' },
  fabled:   { name: 'STARFALL',  dmg: 1.30, crit: 1.40, stone: 60,
              desc: '+30% damage · +140% crit damage' },
  spiritual: { name: 'SOULBRAND', dmg: 1.20, critChance: 0.32, stone: 60,
              desc: '+20% damage · +32% crit chance' },
  heroic:   { name: 'ARCHON',    dmg: 1.20, power: 0.90, stone: 50,
              desc: '+20% damage · +90% ability damage' }
};

// only anvil rolls — stone reforges are excluded, they have to be bought
function rollableReforges() {
  return Object.keys(REFORGES).filter(k => !REFORGES[k].stone);
}

function stoneReforges() {
  return Object.keys(REFORGES).filter(k => REFORGES[k].stone);
}

function reforgePrice(w) {
  return Math.round(80 * RARITIES[w.rarity].mult * (1 + 0.15 * w.level));
}

// Rerolling into the reforge you already have reads as a broken button, not
// as bad luck — you paid and nothing changed. `avoid` drops the current one
// from the pool so every reroll is a real change. It is only skipped when
// there would be nothing left to roll.
function rollReforge(avoid) {
  const pool = rollableReforges();
  const fresh = pool.filter(k => k !== avoid);
  return RNG.pick(fresh.length ? fresh : pool);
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
  { id: 'd_credits', name: 'GOLD SCANNER', desc: '+15% credits · half on VOID', max: 4 },
  { id: 'd_magnet',  name: 'MAGNET',       desc: 'pulls chests to you',   max: 2 },
  { id: 'd_crit',    name: 'CRIT MATRIX',  desc: '10% chance x2 damage',  max: 3 },
  { id: 'd_xp',      name: 'DATA CORE',    desc: '+25% XP gain',          max: 3 },
  { id: 'd_side',    name: 'SIDE CANNON',  desc: 'extra angled shot',     max: 2 },
  { id: 'd_shield',  name: 'FORCEFIELD',   desc: '1-hit shield every 18s', max: 2 },
  { id: 'd_dodge',   name: 'PHASE SHIFT',  desc: '8% chance to dodge a hit', max: 5 },
  { id: 'd_drone',   name: 'ORBIT DRONE',  desc: 'orbiting drone shoots',  max: 3 },
  { id: 'd_ricochet', name: 'RICOCHET',    desc: '20% bullets survive a hit', max: 2 },
  { id: 'd_pets',    name: 'PET OVERDRIVE', desc: 'pets +30% dmg & speed', max: 3 },
  { id: 'd_turret',  name: 'TURRET AMP',   desc: 'deployables +30% effect', max: 3 },
  { id: 'd_vs_rock',   name: 'ROCK CRUSHER', desc: '+20% dmg to asteroids', max: 3 },
  { id: 'd_vs_pirate', name: 'PIRATE BANE',  desc: '+20% dmg to pirates',   max: 3 },
  { id: 'd_vs_boss',   name: 'TITANFALL',    desc: '+25% dmg to bosses',    max: 3 },

  // ---- EVOLVED CARDS ----
  // A maxed card unlocks its evolution, which then enters the draft pool as
  // a one-off pick. They are meant to feel like a payoff, not another +10%:
  // each one changes the shape of what the base card did.
  { id: 'e_dmg',      evoOf: 'd_dmg',      name: 'SINGULARITY CORE', desc: 'EVOLVED · +50% damage',            max: 1 },
  { id: 'e_crit',     evoOf: 'd_crit',     name: 'DEATH MATRIX',     desc: 'EVOLVED · crits hit x3, +15% rate', max: 1 },
  { id: 'e_dodge',    evoOf: 'd_dodge',    name: 'PHASE WALKER',     desc: 'EVOLVED · +15% dodge · dodges heal', max: 1 },
  { id: 'e_regen',    evoOf: 'd_regen',    name: 'NANO SWARM',       desc: 'EVOLVED · +5 HP every 3s',         max: 1 },
  { id: 'e_ricochet', evoOf: 'd_ricochet', name: 'CHAIN REACTION',   desc: 'EVOLVED · 70% bullets ricochet',   max: 1 },
  { id: 'e_side',     evoOf: 'd_side',     name: 'BROADSIDE',        desc: 'EVOLVED · +2 more angled shots',   max: 1 },
  { id: 'e_drone',    evoOf: 'd_drone',    name: 'DRONE SWARM',      desc: 'EVOLVED · +2 orbiting drones',     max: 1 },
  { id: 'e_shield',   evoOf: 'd_shield',   name: 'AEGIS FIELD',      desc: 'EVOLVED · shield every 6s',        max: 1 },
  { id: 'e_vs_boss',  evoOf: 'd_vs_boss',  name: 'GODSLAYER',        desc: 'EVOLVED · +60% dmg to bosses',     max: 1 },
  { id: 'e_credits',  evoOf: 'd_credits',  name: 'MIDAS SCANNER',    desc: 'EVOLVED · +60% credits · half on VOID', max: 1 },
  { id: 'e_xp',       evoOf: 'd_xp',       name: 'NEURAL LINK',      desc: 'EVOLVED · +75% XP gain',           max: 1 },

  // ---- PREMIUM CARDS ----
  // One per void armament, offered only while that armament is equipped and
  // only on a PREMIUM_CHANCE roll, so seeing one is an event. They are the
  // capstone of a void build: each rewires how its weapon plays rather than
  // adding a percentage to it.
  { id: 'p_meteor', premium: true, reqVoid: 'meteor', max: 1,
    name: 'ASTRONOMIC JUDGEMENT',
    desc: 'PREMIUM · heals 300 per foe the rock lands on · calls an ORBITAL STRIKE · +5% defense per strike kill' },
  { id: 'p_spear', premium: true, reqVoid: 'spear', max: 1,
    name: 'SOVEREIGN OF STILLNESS',
    desc: 'PREMIUM · every 15s time STOPS for 5s · when it breaks: +50% defense briefly' },
  { id: 'p_light', premium: true, reqVoid: 'light', max: 1,
    name: 'STORM CROWN',
    desc: 'PREMIUM · heals 150 per foe caught in the sweep · +15% defense per shocked foe' }
];

// how often a premium card is even eligible to appear in a draft
const PREMIUM_CHANCE = 0.18;

// ---------- premium card tuning ----------
const P_METEOR_DEF = 5;        // % defense per orbital-strike kill
const P_METEOR_DEF_MS = 5000;
const P_METEOR_HEAL = 300;     // hull healed per body the rock lands on
const P_SPEAR_EVERY = 15000;   // time stop cadence
const P_SPEAR_FREEZE = 5000;   // how long the world holds still
const P_SPEAR_DEF = 50;        // % defense granted when the stop breaks
const P_SPEAR_DEF_MS = 6000;
const P_LIGHT_REGEN = 150;     // HP per second per shocked enemy
const P_LIGHT_DEF = 15;        // % defense per shocked enemy
// chain lightning between foes caught in a LIGHT WANDERER sweep
const LIGHT_CHAIN_RANGE = 220;

function draftById(id) {
  return DRAFTS.find(d => d.id === id);
}

// an evolution is offerable only once its base card is fully stacked;
// a premium card needs its void armament equipped
function draftAvailable(run, d) {
  if (draftCount(run, d.id) >= d.max) return false;
  if (d.reqVoid && voidWeaponChosen(run) !== d.reqVoid) return false;
  if (!d.evoOf) return true;
  const base = draftById(d.evoOf);
  return !!base && draftCount(run, d.evoOf) >= base.max;
}

function draftCount(run, id) {
  return (run.draftPicks || {})[id] || 0;
}

// Whether a premium card is actually FIRING right now.
//
// This used to sleep a capstone whose armament was unequipped, because a pick
// is permanent while the weapon that earned it is not: taking SOVEREIGN OF
// STILLNESS with the spear and then switching left time stopping every 15
// seconds for a weapon you no longer carried, which read as a bug.
//
// The capstones are OWNED as a set — taking one grants all three
// (DraftScene.pick), since only the armament you carry is ever offered its own
// card and the other two were otherwise unreachable for that run. But only ONE
// is ever LIVE: the one belonging to the armament currently equipped. Owning
// the set is what makes swapping void weapons a real decision instead of a
// downgrade; firing all three at once would just be three capstones.
function premiumActive(run, id) {
  if (!draftCount(run, id)) return false;
  const d = draftById(id);
  if (d && d.reqVoid && voidWeaponChosen(run) !== d.reqVoid) return false;
  return true;
}

function draftXpNeeded(lv) {
  return 25 + lv * 18;
}

function rollDraftCards(run, n) {
  // Premium cards roll their own rare gate first; when one lands it takes
  // the front seat. Evolutions come next — an unlocked evolution that sat
  // behind a shuffle for ten level-ups would never feel like a reward for
  // maxing the card. Everything else shuffles in behind them.
  const premium = RNG.rand() < PREMIUM_CHANCE
    ? RNG.shuffle(DRAFTS.filter(d => d.premium && draftAvailable(run, d))).slice(0, 1)
    : [];
  const ready = RNG.shuffle(DRAFTS.filter(d => d.evoOf && draftAvailable(run, d)));
  const rest = RNG.shuffle(DRAFTS.filter(d => !d.evoOf && !d.premium && draftAvailable(run, d)));
  const pool = premium.concat(ready, rest);
  return pool.slice(0, Math.min(n, pool.length));
}

// ---------- sectors & floor events (risk chosen by the player) ----------

const SECTORS = {
  safe:  { name: 'SAFE SECTOR',   css: '#58d858', color: 0x58d858, reward: 1,   hpMult: 1, dmgMult: 1,   cap: 0, penalty: 0.5,  desc: 'standard rewards\nstandard pirates\ndeath costs 50%' },
  risky: { name: 'DANGER SECTOR', css: '#f5c542', color: 0xf5c542, reward: 2,   hpMult: 2, dmgMult: 1.5, cap: 2, penalty: 0.5,  desc: 'x2 credits\npirates: x2 HP · x1.5 dmg\ndeath costs 50%' },
  death: { name: 'DEATH SECTOR',  css: '#e3242b', color: 0xe3242b, reward: 3.5, hpMult: 4, dmgMult: 3,   cap: 4, penalty: 0.5,  desc: 'x3.5 credits\npirates: x4 HP · x3 dmg\ndeath costs 50%' }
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
//
// The three are meant to be a CHOICE, and for a long time they were not.
// Measured at LV20 on floor 29 NIGHTMARE against a maxed evolved UNIQUE
// railgun, the arsenal read 13.6x / 19.4x / 70.5x — the meteor was five times
// the spear, so "exclusive pick" had exactly one right answer. It earned that
// by stacking three separate advantages: the highest per-level damage, the
// shortest cooldown, AND an evolution that simply fires the whole payload
// twice. The evolved twin now SPLITS the payload the way the light waves
// always have (see castVoidMeteor) and its per-level damage comes down to
// match; the spear, the slowest and the only one that pays its wielder in
// armour, gets a shorter swing instead. With the ascendancy cap above they
// land at roughly 2x / 2.3x / 3x a maxed gun — ahead, and worth arguing over.
// each weapon also carries a passive defensive trait that only matters
// against Guests of the Void — the event's own threat, answered by the
// event's own gear:
//   spear  — a 1-hit ward that blocks the next Guest hit, recharging on cd
//   light  — flat %dmg reduction from Guest attacks (guestDef)
//   meteor — one full-HP revive if a Guest lands the killing blow
// defHp is a permanent %max-HP bonus, all three, applied while equipped.
const VOID_WEAPONS = {
  spear:  { name: 'VOID SPEAR', evoName: 'VOID SOVEREIGN', price: 40, color: 0xa85cf0,
            cd: 1600, arc: 120, evoArc: 360, range: 240, base: 14, perLv: 7,
            defHp: 0.30, ward: true,
            desc: '120° cone slash every 2s\nEVO: full-circle sweep\n'
              + 'WARD: blocks the next Guest hit (2s cd) · +30% max HP' },
  light:  { name: 'LIGHT WANDERER', evoName: 'LIGHT MONARCH', price: 60, color: 0xfff0a0,
            cd: 1000, arc: 100, evoArc: 360, range: 300, base: 10, perLv: 5, waves: 4,
            defHp: 0.45, guestDef: 50,
            desc: '4 light waves / second\nEVO: every 5th volley rings 360°\n'
              + '−50% dmg taken from Guests · +45% max HP' },
  meteor: { name: 'ASTRONOMIC WANDERER', evoName: 'ASTRONOMIC HUNTER', price: 80, color: 0xff8830,
            cd: 1000, delay: 2000, radius: 90, evoRadius: 120, base: 20, perLv: 6,
            defHp: 0.25, guestRevive: true,
            desc: 'CLICK/TAP to strike + radiation melt\nEVO: twin meteors, bigger\n'
              + 'REBIRTH: full-HP revive if a Guest kills you · +25% max HP' }
};
const VOID_EVO_POWER = 2000;

function voidWpnLevel(run, key) {
  return (run.voidWeapons || {})[key] || 0;      // 0 = not owned
}

// the void weapons are an exclusive pick — owning one locks out the other
// two, and it takes over the ship's weapon loadout entirely
function voidWeaponChosen(run) {
  const vw = run.voidWeapons || {};
  return Object.keys(vw).find(k => vw[k] > 0) || null;
}

// permanent %max-HP bonus from the equipped void weapon (0 if none chosen)
function voidWeaponHpBonus(run) {
  const key = voidWeaponChosen(run);
  return key ? (VOID_WEAPONS[key].defHp || 0) : 0;
}

// %dmg reduction against Guests of the Void specifically (LIGHT WANDERER)
function voidGuestDefense(run) {
  const key = voidWeaponChosen(run);
  return key ? (VOID_WEAPONS[key].guestDef || 0) : 0;
}

function voidWpnPower(lv) {
  return lv * 100;
}

function voidWpnLvPrice(lv) {
  return 5 + 3 * lv;                             // VOID credits per level
}

// ---------- void ascendancy ----------
// Void armaments were bought with event currency and then fell behind the
// ordinary weapon ladder, so nobody equipped them past the mid floors.
// From HARD onward every floor compounds their damage AND their rate, so a
// void loadout gets stronger exactly where the run gets meaner.
const VOID_ASCEND_FROM = 3;      // HARD — "zordan sonraki her kat"
const VOID_ASCEND_DMG = 0.15;
const VOID_ASCEND_RATE = 0.15;
// Ascension compounds per floor, so an uncapped rate term ran away: at
// NIGHTMARE floor 20 the light sweep hit 6.7 casts/sec (from 1) and pinned
// against the old 0.15 clamp, turning an evolved 360-degree sweep into a
// radar dish that cleared the screen on its own. DAMAGE still compounds
// without a cap — that is what should carry a void loadout deep into a run.
// Cadence is capped instead, so the arsenal gets heavier rather than faster.
const VOID_ASCEND_RATE_CAP = 1.5;   // floors can at most halve-ish the cooldown
const VOID_CD_FLOOR = 0.45;         // hard bound: never faster than ~2.2x base
// Cadence was capped and damage deliberately was not — and uncapped compounding
// is what a 1.15 base does over 28 floors: x50.1 at floor 29, on top of every
// other multiplier the arsenal already shares with the guns. Measured against a
// fully-maxed evolved UNIQUE railgun on that floor, the void loadout ran
// 13.6x (spear) to 70.5x (meteor) its output — not "endgame chase gear", a
// different game, and the reason a parked ship cleared floors on its own.
// Capped, the arsenal still carries a run (a flat x6 no gun ladder matches)
// without erasing the one it rides alongside.
const VOID_ASCEND_DMG_CAP = 6;

// floors of compounding earned so far (0 below HARD)
function voidAscendFloors(run) {
  if ((run.difficulty || 0) < VOID_ASCEND_FROM) return 0;
  return Math.max(0, (run.level || 1) - 1);
}

function voidAscendDmgMult(run) {
  return Math.min(VOID_ASCEND_DMG_CAP,
    Math.pow(1 + VOID_ASCEND_DMG, voidAscendFloors(run)));
}

// Void armaments are ABILITIES, not guns: they fire themselves on a cooldown
// and ignore the trigger entirely. So they answer to ABILITY HASTE and not to
// attack speed — a distinction the old formula did not make, which is how
// weapon fire-rate stats ended up compounding a screen-clearing sweep.
//
// Attack-speed sources deliberately excluded: the OVERCLOCK/SIEGEBREAKER
// reforge `rate` stat and the spear's per-kill rate stacks. Neither is dead
// weight — see voidHaste, which re-routes them into the haste channel at a
// bounded strength so the stat still reads true on the card.
function voidHaste(run) {
  const mod = voidMod(run);
  // a rate reforge is worth half as much here as it is on a trigger weapon,
  // and the spear's kill stacks are folded in through the same channel
  const fromMod = 1 - (1 - ((mod && mod.rate) || 1)) * 0.5;
  const fromStacks = 1 - (1 - spearRateMult(run)) * 0.5;
  return abilityHaste(run) * fromMod * fromStacks;
}

function voidAscendCd(run, cd) {
  const ascend = Math.min(VOID_ASCEND_RATE_CAP,
    Math.pow(1 + VOID_ASCEND_RATE, voidAscendFloors(run)));
  return Math.max(cd * VOID_CD_FLOOR, cd * voidHaste(run) / ascend);
}

// ---------- void reforge ----------
// Void armaments are bought with event currency but reforged with ordinary
// credits at the Supply Station, exactly like slot weapons. The mod lives on
// the run (one void weapon is equipped at a time), not on a weapon object.
function voidMod(run) {
  return run.voidMod ? REFORGES[run.voidMod] : null;
}

function voidReforgePrice(run) {
  const key = voidWeaponChosen(run);
  if (!key) return 0;
  // scales with the weapon's level so a maxed void weapon is a real reroll
  return Math.round(2000 * Math.pow(1.35, voidWpnLevel(run, key)));
}

function voidWpnDmg(run, key) {
  const s = VOID_WEAPONS[key], lv = voidWpnLevel(run, key);
  const mod = voidMod(run);
  return (s.base + s.perLv * lv) * damageMult(run) * shipStats(run).dmgMult
    * (1 + 0.15 * skillLevel(run, 'vw_' + key))     // attunement skill nodes
    * voidAscendDmgMult(run)                        // per-floor ascendancy
    * ((mod && mod.dmg) || 1)                       // reforge
    * specVoidMult(run);                            // VOID-TOUCHED doctrine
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
  m += 0.60 * draftCount(run, 'e_credits');                 // MIDAS SCANNER
  m *= armourCreditMult(run);                               // RENOWNED reforge
  m *= SECTORS[run.sector || 'safe'].reward;                // sector risk multiplier
  m *= diffStats(run.difficulty || 0).reward;               // ascension multiplier
  if (run.floorEvent === 'goldrush') m *= 2;
  return m;
}

// Void credits answer to the credit perks too — the whole PROSPECTOR / GOLD
// SCANNER / MIDAS line was dead weight for anyone chasing the event economy.
//
// Deliberately NOT creditMult: that folds in the sector reward, the goldrush
// event and the ascension multiplier (5^difficulty), which on NIGHTMARE is a
// ~10.000x term. Void credits are a scarce hand-counted currency — an armament
// is 40-80, a stone 50-70, maxing a weapon ~670 — and running them through that
// would buy out the entire bazaar in a single floor.
//
// So: the PERK terms only, at half weight. Everything maxed comes to +168%
// before the weight and lands at x1.84 after it — a credit-invested build very
// nearly doubles its void income, and nothing else moves.
const VOID_CREDIT_PERK_WEIGHT = 0.5;

function voidCreditMult(run) {
  const perks = (hasSkill(run, 'prospector1') ? 0.05 : 0)
    + (hasSkill(run, 'prospector2') ? 0.10 : 0)
    + 0.15 * draftCount(run, 'd_credits')          // GOLD SCANNER
    + 0.60 * draftCount(run, 'e_credits')          // MIDAS SCANNER
    + 0.02 * colTier(run, 'rocks')                 // collection bonus
    + ((run.ownedPets || []).includes('miner') ? 0.05 : 0)
    + ((run.ownedPets || []).includes('bomber') ? 0.03 : 0)
    + (armourCreditMult(run) - 1);                 // GILDED reforge
  return 1 + perks * VOID_CREDIT_PERK_WEIGHT;
}

// void payouts are small integers — round UP so a perk is never invisible
function voidAward(run, base) {
  return Math.max(1, Math.ceil(base * voidCreditMult(run)));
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
  m += 0.50 * draftCount(run, 'e_dmg');                     // SINGULARITY CORE
  if (weaponType) {
    m += 0.10 * skillLevel(run, 'weapon_damage');
    if (hasSkill(run, 'wpn_' + weaponType)) m += 0.25;
    m += 0.02 * masteryLevel(run, weaponType);              // usage mastery
  }
  m *= 1 + (run.dmgBonus || 0);
  m *= specDmgMult(run);                                    // GUNSLINGER doctrine
  if (craftBuffActive(run)) m *= 1 + CRAFT_BUFF_DMG;        // OVERCHARGE CELL
  if (run.turret) m *= 1 + (TURRETS[run.turret - 1].dmg || 0);
  return m;
}

// chest DEF capped at 60, ARMOR PLATING skill adds +3%/lv on top (total cap 75)
// Permanent defense caps at 75. Temporary sources — the SPEAR's void-mob
// stacks, orbital-kill charges, time-stop afterglow, storm bonds — ride on
// top of that in run.tempDef and push the ceiling to 90, so a moment of
// perfect play can spike your armor without making it a permanent state.
const DEFENSE_HARD_CAP = 90;

function defensePct(run) {
  const permanent = Math.min(75,
    Math.min(run.defense || 0, 60) + 3 * skillLevel(run, 'armor')
    + armourDefense(run));                          // worn equipment
  return Math.min(DEFENSE_HARD_CAP, permanent + (run.tempDef || 0));
}

// ---------- void mastery stacks (VOID SPEAR) ----------
// Every Guest the spear puts down makes its wielder harder to kill and
// faster on the trigger. Stacks last the life, not the run.
const SPEAR_STACK_DEF = 3.5;
const SPEAR_STACK_RATE = 0.04;

function spearStacks(run) {
  return voidWeaponChosen(run) === 'spear' ? (run.spearStacks || 0) : 0;
}

// fire-rate multiplier from spear stacks (lower = faster), floored so it
// can never reach a zero-length cooldown
function spearRateMult(run) {
  return Math.max(0.25, 1 - SPEAR_STACK_RATE * spearStacks(run));
}

// PHASE SHIFT draft: flat % chance to negate an incoming enemy hit entirely
// Dodge comes from two independent ladders that stack: the PHASE SHIFT
// draft card (5 levels x 8%) and the PHASE CORE skill node (5 levels x 5%),
// so a build fully committed to both sits at 65% before the cap.
function dodgeChance(run) {
  return Math.min(0.75, 0.08 * draftCount(run, 'd_dodge')
                      + 0.05 * skillLevel(run, 'phase_core')
                      + 0.15 * draftCount(run, 'e_dodge'));   // PHASE WALKER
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
  const roll = RNG.rand() * 100;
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
  if ((run.difficulty || 0) >= VOID_EVENT.minDiff && RNG.rand() < 0.10) {
    const vc = voidAward(run, 2 + r);
    return { kind: 'void', amount: vc, text: '+VOID ' + vc, css: '#a85cf0' };
  }
  const pick = Math.floor(RNG.rand() * 5);
  if (pick === 0) return { kind: 'heal',    amount: 20 + 8 * r, text: 'HP +' + (20 + 8 * r),       css: '#58d858' };
  if (pick === 1) return { kind: 'maxhp',   amount: 4 + 2 * r,  text: 'MAX HP +' + (4 + 2 * r),    css: '#58d858' };
  if (pick === 2) return { kind: 'defense', amount: 2 + r,      text: 'DEF +' + (2 + r) + '%',     css: '#4a9df8' };
  if (pick === 3) return { kind: 'dmg',     amount: 4 + 2 * r,  text: 'DMG +' + (4 + 2 * r) + '%', css: '#e3242b' };
  const cr = Math.round(25 * (r + 1) * creditMult(run));
  return { kind: 'credits', amount: cr, text: '+CR ' + cr, css: '#f5c542' };
}

function skillState(run, s) {
  if (skillLevel(run, s.id) >= skillMaxLevel(s)) return 'unlocked';
  // a rival doctrine owns this node — closed for the rest of the run
  if (!specAllows(run, s.id)) return 'spec';
  if (s.req && !hasSkill(run, s.req)) return 'locked';
  // void weapon attunements stay locked until the weapon itself is owned
  if (s.reqVoid && !voidWpnLevel(run, s.reqVoid)) return 'locked';
  if (run.totalBroken < s.reqBroken) return 'locked';
  return 'available';
}

// ABILITY HASTE / POWER — cooldown and damage scaling for Q/F/SPACE actives
function abilityHaste(run) {
  return Math.max(0.5, (1 - 0.08 * skillLevel(run, 'ability_haste'))
    * armourHasteMult(run));                       // WISE reforge
}

function abilityPower(run) {
  // ARCHON on the equipped weapon (or void armament) feeds ability damage
  const w = (run.weapons || [])[run.active || 0];
  const mod = w && w.mod ? REFORGES[w.mod] : (run.voidMod ? REFORGES[run.voidMod] : null);
  return (1 + 0.15 * skillLevel(run, 'ability_power')) * (1 + ((mod && mod.power) || 0));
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
    maxHp: Math.round(Math.max(20, 100 + 20 * tier + t.hpBonus + 10 * (lv - 1)
      + ((specOf(run) || {}).hullPerTier || 0) * tier          // ENGINEER doctrine
      + (hasSkill(run, 'hulltech') ? 20 : 0)
      + (run.bonusHp || 0)
      + armourHpBonus(run)                                  // GIANT / PURE reforges
      + (run.turret ? (TURRETS[run.turret - 1].hp || 0) : 0)
      + ((run.ownedPets || []).includes('repair') ? 10 : 0)   // pet passives
      + ((run.ownedPets || []).includes('guard') ? 5 : 0)
      + 10 * colTier(run, 'bosses')                           // collection bonus
      + 25 * skillLevel(run, 'vitality')                      // VITALITY skill
      + 15 * draftCount(run, 'd_maxhp'))                      // in-run draft
      * (1 + voidWeaponHpBonus(run))),                        // void weapon passive
    dmgMult: (1 + 0.15 * tier) * t.dmgMult * (1 + 0.05 * (lv - 1)),
    speed: (260 + 12 * tier + t.speedBonus) * (1 + 0.10 * draftCount(run, 'd_speed'))
      * armourSpeedMult(run)                       // HEAVY / LIGHT / PURE reforges
  };
}

// ---------- void event hardware tuning ----------
// VOID DRAGON: a burst of heavy rounds. Level buys rate + damage only.
const DRAGON_VOLLEY = 5;              // rounds per burst
const DRAGON_VOLLEY_GAP = 90;         // ms between rounds in a burst
const DRAGON_BULLET_SCALE = 2.2;      // heavy slugs, not pinpricks
// VOID TRIGGER turret: fixed ring size, level buys rate + damage only.
const VOID_SPIN_ROUNDS = 16;
const VOID_SPIN_BULLET_SCALE = 2.0;

// ---------- brutal-tier hit weight ----------
// Past HARD, hits are floored at a fraction of the player's MAX hull so the
// static damage numbers can't fall behind a maxed-out ship.
//
// That floor used to be 100% on NIGHTMARE contact: a literal one-shot, and
// because it was a floor (Math.max) it bypassed defense entirely — armor,
// hull tiers and ARMOR PLATING all bought nothing above HARD.
//
// The floor was only half the story. The ordinary damage formula multiplies
// by diffStats(d).dmg, which on NIGHTMARE is ~519x — a floor-20 pirate
// already dealt far more than any hull could hold, so raising the hull or
// lowering the floor changed nothing at all. Above HARD the static number is
// therefore REPLACED by this band, not merely floored by it: a hit costs a
// defined bite of the hull, defense included, and nothing else.
//
// Two contacts still kill an unarmored ship on NIGHTMARE; a fully armored
// one gets three. It stays the meanest tier short of INFERNAL — it just
// stops being decided before the player can react.
// The band is defined for EVERY difficulty, not just the brutal ones. Left
// only at the top it produced an inversion: HARD's raw formula (~308 on a
// 370 hull) killed in two hits while banded NIGHTMARE took three, so the
// easier tier was deadlier. One table, rising monotonically, fixes that.
// Indexed by difficulty: VERY EASY → NIGHTMARE (INFERNAL clamps to the end).
const HEAVY_HIT = {
  contact: [0.25, 0.30, 0.35, 0.40, 0.45, 0.60],   // a pirate ramming you
  rock:    [0.18, 0.20, 0.24, 0.28, 0.30, 0.40],   // terrain hurts less than a hunter
  bullet:  [0.15, 0.18, 0.20, 0.22, 0.25, 0.35]
};
// How much defensePct applies to the band. At 0.5 a fully armored ship
// still died in the same number of hits as a naked one — the extra hull
// absorbed more damage but never bought a whole extra hit, so the build
// felt inert. At 0.75 a committed defensive run visibly buys a hit.
const HEAVY_DEFENSE_WEIGHT = 0.75;

function heavyHitPct(kind, d) {
  const row = kind === 'bullet' ? HEAVY_HIT.bullet
            : kind === 'asteroid' ? HEAVY_HIT.rock
            : HEAVY_HIT.contact;
  return row[Math.min(d, row.length - 1)];
}

// How much of the hull a single hit of this kind may cost, defense included.
function heavyHitDamage(run, kind, dmgX) {
  const d = run.difficulty || 0;
  return Math.max(1, Math.round(shipStats(run).maxHp * heavyHitPct(kind, d) * (dmgX || 1)
    * (1 - defensePct(run) / 100 * HEAVY_DEFENSE_WEIGHT)));
}

// Grace after closing the level-up draft — see DraftScene.pick.
const DRAFT_GRACE_MS = 2000;

// LAST STAND — a hit can never take you from healthy straight to dead.
// Above this share of max hull, a lethal hit leaves you on 1 HP instead.
// Once per floor, so it's a reprieve to play around, not a free extra life.
const LAST_STAND_THRESHOLD = 0.40;

// ---------- respawn guard ----------
// Floors of protection granted after a wreck (see GameScene.init).
const RESPAWN_GUARD_FLOORS = 3;

function guardActive(run) {
  return (run.level || 1) < (run.guardUntilFloor || 0);
}

function guardFloorsLeft(run) {
  return Math.max(0, (run.guardUntilFloor || 0) - (run.level || 1));
}

// ---------- income ceiling ----------
// Every credit payout is capped at the source. On NIGHTMARE the reward
// multiplier (5^difficulty) times a DEATH-sector elite jackpot ran a single
// kill into the billions, which flattened the whole economy — the skill
// tree, hulls and turrets all became free in one floor.
// A bounty elite is the one payout allowed to be huge (that IS its point);
// rocks, pirates and chests top out well below it.
const PAYOUT_CAP = { bounty: 1000000, normal: 600000 };

function capPayout(n, source) {
  return Math.min(Math.round(n), PAYOUT_CAP[source] || PAYOUT_CAP.normal);
}

// Hull TIER upgrade — a hand-authored ladder, not a curve. The old
// 120 * 2^tier made the first tiers nearly free (120 / 240 / 480) and the
// last one trivial next to late-game income; these steps make each hull
// jump an actual decision.
const SHIP_TIER_PRICES = [1000, 2500, 5000, 25000, 50000, 200000];

function shipUpgradePrice(tier) {
  return SHIP_TIER_PRICES[Math.min(tier, SHIP_TIER_PRICES.length - 1)];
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
    vamp: !!(mod && mod.steal),
    critBonus: (mod && mod.crit) || 0,                         // STARFALL
    critChance: (mod && mod.critChance) || 0,                  // SOULBRAND
    power: (mod && mod.power) || 0                             // ARCHON
  };
}

// Crit damage multiplier. Crits were a hardcoded x2 (x3 with DEATH MATRIX);
// FABLED is the first thing in the game that scales them, so the number now
// lives in one place instead of being written into spawnBullet.
function critMult(run, critBonus) {
  const base = draftCount(run, 'e_crit') ? 3 : 2;
  return base + (critBonus || 0);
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
  let roll = RNG.rand() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

function rollOffers(n, run) {
  const keys = Object.keys(WEAPON_TYPES);
  return Array.from({ length: n }, () => {
    const type = RNG.pick(keys);
    const rarity = rollRarity(run);
    return { type, rarity, price: weaponPrice(type, rarity), sold: false };
  });
}
