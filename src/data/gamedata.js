// Game data: rarities, weapons, ship types & tiers, skills, level progression, run state.

// 7 rarity tiers — weight = drop chance in shop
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
const SHIP_TYPES = {
  falcon:  { name: 'FALCON',  price: 0,   hpBonus: 0,  dmgMult: 1.0,  speedBonus: 0,   desc: 'balanced' },
  gorilla: { name: 'GORILLA', price: 400, hpBonus: 3,  dmgMult: 0.9,  speedBonus: -40, desc: 'heavy hull, slow' },
  cheetah: { name: 'CHEETAH', price: 400, hpBonus: -2, dmgMult: 1.35, speedBonus: 50,  desc: 'fast glass cannon' }
};

// Skill tree — gated by lifetime asteroids broken + credits. `req` = prerequisite node.
const SKILLS = [
  { id: 'prospector1', name: 'PROSPECTOR I',  desc: '+5% credits',            reqBroken: 20,  cost: 100 },
  { id: 'hulltech',    name: 'HULL TECH',     desc: '+1 max HP',              reqBroken: 60,  cost: 250 },
  { id: 'lucky1',      name: 'LUCKY FIND I',  desc: 'better shop rarities',   reqBroken: 100, cost: 400 },
  { id: 'prospector2', name: 'PROSPECTOR II', desc: '+10% credits',           reqBroken: 160, cost: 700,  req: 'prospector1' },
  { id: 'engineer',    name: 'ENGINEER',      desc: 'upgrades 15% cheaper',   reqBroken: 220, cost: 900 },
  { id: 'lucky2',      name: 'LUCKY FIND II', desc: 'best shop rarities',     reqBroken: 300, cost: 1400, req: 'lucky1' }
];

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
    hp: 5,
    shipTier: 0,               // rarity tier of the hull
    shipType: 'falcon',
    ownedShips: ['falcon'],
    level: 1,
    broken: 0,                 // progress within the current level
    totalBroken: 0,            // lifetime counter — gates the skill tree
    skills: [],                // unlocked skill ids
    weapons: [{ type: 'pistol', rarity: 0, level: 1 }],
    active: 0
  };
}

// ---------- skills ----------

function hasSkill(run, id) {
  return run.skills.includes(id);
}

function creditMult(run) {
  return 1 + (hasSkill(run, 'prospector1') ? 0.05 : 0) + (hasSkill(run, 'prospector2') ? 0.10 : 0);
}

function luckLevel(run) {
  return (hasSkill(run, 'lucky1') ? 1 : 0) + (hasSkill(run, 'lucky2') ? 1 : 0);
}

function skillState(run, s) {
  if (hasSkill(run, s.id)) return 'unlocked';
  if (s.req && !hasSkill(run, s.req)) return 'locked';
  if (run.totalBroken < s.reqBroken) return 'locked';
  return 'available';
}

// ---------- ships ----------

function shipStats(run, tierOverride, typeOverride) {
  const tier = (tierOverride !== undefined) ? tierOverride : run.shipTier;
  const typeKey = (typeOverride !== undefined) ? typeOverride : run.shipType;
  const t = SHIP_TYPES[typeKey];
  const r = RARITIES[tier];
  return {
    tier,
    typeKey,
    typeName: t.name,
    name: r.name,
    color: r.color,
    css: r.css,
    maxHp: Math.max(2, 5 + tier + t.hpBonus + (hasSkill(run, 'hulltech') ? 1 : 0)),
    dmgMult: (1 + 0.15 * tier) * t.dmgMult,
    speed: 260 + 12 * tier + t.speedBonus
  };
}

function shipUpgradePrice(tier) {
  return Math.round(120 * Math.pow(2, tier));
}

// ---------- weapons ----------

// Effective stats: rarity multiplies damage, upgrades add +20% dmg and slightly faster fire
function weaponStats(w) {
  const t = WEAPON_TYPES[w.type];
  const r = RARITIES[w.rarity];
  return {
    name: t.name,
    rarity: r,
    damage: t.damage * r.mult * (1 + 0.2 * (w.level - 1)),
    fireRate: t.fireRate * Math.max(0.55, 1 - 0.04 * (w.level - 1)),
    bulletSpeed: t.bulletSpeed,
    count: t.count,
    spread: t.spread,
    bulletKey: t.bulletKey,
    iconKey: t.iconKey
  };
}

function weaponPrice(typeKey, rIdx) {
  return Math.round(WEAPON_TYPES[typeKey].price * Math.pow(RARITIES[rIdx].mult, 1.6));
}

function upgradePrice(w, run) {
  const base = 30 * w.level * RARITIES[w.rarity].mult;
  return Math.round(base * (run && hasSkill(run, 'engineer') ? 0.85 : 1));
}

// sell for 70% of everything spent on it (base price + upgrade costs, undiscounted)
function sellPrice(w) {
  const upgradesSpent = 30 * RARITIES[w.rarity].mult * (w.level - 1) * w.level / 2;
  return Math.round(0.7 * (weaponPrice(w.type, w.rarity) + upgradesSpent));
}

function rollRarity(luck) {
  const boost = 1 + 0.25 * (luck || 0);
  const weights = RARITIES.map((r, i) => r.weight * Math.pow(boost, i));
  const total = weights.reduce((s, w) => s + w, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

function rollOffers(n, luck) {
  const keys = Object.keys(WEAPON_TYPES);
  return Array.from({ length: n }, () => {
    const type = keys[Math.floor(Math.random() * keys.length)];
    const rarity = rollRarity(luck);
    return { type, rarity, price: weaponPrice(type, rarity), sold: false };
  });
}
