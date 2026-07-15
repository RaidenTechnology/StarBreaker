// Game data: rarities, weapon types, ship tiers, level progression, run state.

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
    shipTier: 0,          // index into RARITIES — ship hull tier
    level: 1,
    broken: 0,
    weapons: [{ type: 'pistol', rarity: 0, level: 1 }],  // start: common pistol
    active: 0
  };
}

// ---------- ships ----------

function shipStats(tier) {
  const r = RARITIES[tier];
  return {
    tier,
    name: r.name,
    color: r.color,
    css: r.css,
    maxHp: 5 + tier,
    dmgMult: 1 + 0.15 * tier,
    speed: 260 + 12 * tier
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

function upgradePrice(w) {
  return Math.round(30 * w.level * RARITIES[w.rarity].mult);
}

// sell for 70% of everything spent on it (base price + upgrade costs)
function sellPrice(w) {
  const upgradesSpent = 30 * RARITIES[w.rarity].mult * (w.level - 1) * w.level / 2;
  return Math.round(0.7 * (weaponPrice(w.type, w.rarity) + upgradesSpent));
}

function rollRarity() {
  const total = RARITIES.reduce((s, r) => s + r.weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < RARITIES.length; i++) {
    roll -= RARITIES[i].weight;
    if (roll <= 0) return i;
  }
  return 0;
}

function rollOffers(n) {
  const keys = Object.keys(WEAPON_TYPES);
  return Array.from({ length: n }, () => {
    const type = keys[Math.floor(Math.random() * keys.length)];
    const rarity = rollRarity();
    return { type, rarity, price: weaponPrice(type, rarity), sold: false };
  });
}
