// Persistent meta layer — the part of the player's progress that OUTLIVES
// the browser tab. Three things live here:
//
//   1. CORES   — the meta currency, earned only by running the daily
//                expedition. Spent in the CORE FORGE on permanent upgrades.
//   2. RECORDS — best floor / best difficulty / lifetime totals, shown on
//                the menu and the wreck screen.
//   3. DAILY   — which day's expedition has been played, and its result.
//
// Stored in localStorage under a VERSIONED key: if the run shape ever
// changes incompatibly, bump the version instead of trying to migrate a
// save that a player has had sitting in their browser for months.

const META_KEY = 'sb_meta_v1';

// ---------- CORE FORGE ----------
// Permanent upgrades bought with cores. Deliberately economy/comfort
// oriented, not raw power: a daily-run currency that sold flat damage
// would make the ladder about grinding dailies instead of playing well.
const CORE_UPGRADES = [
  {
    id: 'seedcap', name: 'SEED CAPITAL', css: '#f5c542',
    desc: 'start every run with credits',
    costs: [1, 2, 3, 4, 5],
    step: lv => '+CR ' + fmtCr(2500 * lv),
    apply: (run, lv) => { run.credits += 2500 * lv; }
  },
  {
    id: 'refinery', name: 'REFINERY', css: '#f5c542',
    desc: 'all credit income',
    costs: [2, 3, 4, 5, 6],
    step: lv => '+' + (6 * lv) + '%',
    apply: null                       // read live by creditGain()
  },
  {
    id: 'plating', name: 'REINFORCED PLATING', css: '#58d858',
    desc: 'permanent max hull',
    costs: [2, 3, 4, 5],
    step: lv => '+' + (15 * lv) + ' HP',
    apply: (run, lv) => { run.bonusHp = (run.bonusHp || 0) + 15 * lv; }
  },
  {
    id: 'armory', name: 'STANDING ARMORY', css: '#a85cf0',
    desc: 'starting weapon rarity',
    costs: [3, 5, 8],
    step: lv => '+' + lv + ' tier',
    apply: (run, lv) => { run.weapons[0].rarity = Math.min(3, lv); }
  },
  {
    id: 'telemetry', name: 'COMBAT TELEMETRY', css: '#4a9df8',
    desc: 'draft XP gain',
    costs: [2, 3, 4, 5],
    step: lv => '+' + (10 * lv) + '%',
    apply: null                       // read live by GameScene.addXp
  },
  {
    // The finite upgrades above total 22 cores — roughly two weeks of dailies,
    // after which the expedition paid nothing and there was no reason to run
    // it. This tier never maxes: each level costs one more core than the last,
    // so cores always have somewhere to go.
    id: 'deepcore', name: 'DEEP CORE', css: '#5cf0e0',
    desc: 'compounding: credits, hull and XP together',
    endless: true,
    step: lv => '+' + (3 * lv) + '% all',
    apply: (run, lv) => { run.bonusHp = (run.bonusHp || 0) + 5 * lv; }
  }
];

// endless tiers price by level instead of a fixed table
const DEEPCORE_BASE = 4;

function upgradeCost(u, lv) {
  if (u.endless) return DEEPCORE_BASE + lv;
  return u.costs[lv];
}

function upgradeMaxLevel(u) {
  return u.endless ? Infinity : u.costs.length;
}

// DEEP CORE folds into the live multipliers alongside the flat tiers
function deepCoreMult() {
  return 1 + 0.03 * metaLevel('deepcore');
}

function coreUpgrade(id) {
  return CORE_UPGRADES.find(u => u.id === id);
}

// ---------- store ----------

function blankMeta() {
  return {
    cores: 0,
    upg: {},                  // upgrade id → level owned
    records: {
      bestFloor: 0,           // deepest floor reached, any run
      bestDiff: 0,            // highest difficulty reached
      bestDaily: 0,           // deepest daily floor
      runs: 0,                // wrecks + wins
      kills: 0,               // lifetime pirate kills across all runs
      bossKills: 0,
      won: false              // has THE STARBREAKER ever fallen?
    },
    daily: { date: null, floor: 0, cores: 0 }   // today's expedition result
  };
}

function loadMeta() {
  try {
    const s = localStorage.getItem(META_KEY);
    if (!s) return blankMeta();
    const m = JSON.parse(s);
    const b = blankMeta();
    return {
      cores: m.cores || 0,
      upg: m.upg || {},
      records: Object.assign(b.records, m.records || {}),
      daily: Object.assign(b.daily, m.daily || {})
    };
  } catch (e) { return blankMeta(); }
}

function saveMeta(m) {
  try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) {}
}

function metaLevel(id) {
  return (loadMeta().upg || {})[id] || 0;
}

// buy one level of an upgrade — returns true if it went through
function buyCoreUpgrade(id) {
  const u = coreUpgrade(id);
  if (!u) return false;
  const m = loadMeta();
  const lv = m.upg[id] || 0;
  if (lv >= upgradeMaxLevel(u)) return false;
  const cost = upgradeCost(u, lv);
  if (m.cores < cost) return false;
  m.cores -= cost;
  m.upg[id] = lv + 1;
  saveMeta(m);
  return true;
}

// ---------- live upgrade effects ----------
// Daily expeditions ignore meta upgrades on purpose: everyone runs the same
// seed from the same baseline, so "how deep did you get" stays comparable
// against your own past days instead of against your forge progress.

function creditGain(run, n) {
  if (run && run.daily) return Math.round(n);
  return Math.round(n * (1 + 0.06 * metaLevel('refinery')) * deepCoreMult());
}

function xpGain(run, n) {
  if (run && run.daily) return n;
  return n * (1 + 0.10 * metaLevel('telemetry')) * deepCoreMult();
}

// stamp a fresh run with everything the forge has bought
function applyMetaUpgrades(run) {
  if (run.daily) return run;
  const m = loadMeta();
  CORE_UPGRADES.forEach(u => {
    const lv = m.upg[u.id] || 0;
    if (lv > 0 && u.apply) u.apply(run, lv);
  });
  return run;
}

// ---------- records ----------

function noteRecords(run, won) {
  const m = loadMeta();
  const r = m.records;
  if (run.daily) {
    r.bestDaily = Math.max(r.bestDaily, run.deepestFloor || run.level || 1);
  } else {
    r.bestFloor = Math.max(r.bestFloor, run.deepestFloor || run.level || 1);
    r.bestDiff = Math.max(r.bestDiff, run.difficulty || 0);
  }
  r.runs = (r.runs || 0) + 1;
  r.kills = (r.kills || 0) + (run.lifeKills || 0);
  r.bossKills = (r.bossKills || 0) + (run.lifeBossKills || 0);
  if (won) r.won = true;
  saveMeta(m);
  return m;
}

// ---------- TODAY'S EXPEDITION ----------
// One seeded run per UTC day, ONE LIFE — the wreck ends it. Depth is the
// score. UTC (not local) so the seed of the day is the same worldwide and
// two players can compare the same run.

function todayKey() {
  return new Date().toISOString().slice(0, 10);   // YYYY-MM-DD, UTC
}

// cores paid out for a finished expedition: showing up is worth one,
// depth is worth the rest
const DAILY_REWARD = [
  { floor: 1,  cores: 1, label: 'expedition logged' },
  { floor: 8,  cores: 2, label: 'deep run' },
  { floor: 16, cores: 3, label: 'star-deep' },
  { floor: 25, cores: 5, label: 'legendary descent' }
];

function dailyCoresFor(floor) {
  let c = 0;
  DAILY_REWARD.forEach(t => { if (floor >= t.floor) c = t.cores; });
  return c;
}

function dailyRankFor(floor) {
  let l = '';
  DAILY_REWARD.forEach(t => { if (floor >= t.floor) l = t.label; });
  return l;
}

// has today's expedition already been run?
function dailyDone() {
  const m = loadMeta();
  return m.daily && m.daily.date === todayKey();
}

function dailyResult() {
  const m = loadMeta();
  return (m.daily && m.daily.date === todayKey()) ? m.daily : null;
}

// bank the result and pay out — idempotent per day, so a stray second call
// (scene restart, double wreck event) can never double-pay
function finishDaily(floor) {
  const m = loadMeta();
  const key = todayKey();
  if (m.daily && m.daily.date === key) return m.daily;
  const cores = dailyCoresFor(floor);
  m.daily = { date: key, floor, cores };
  m.cores = (m.cores || 0) + cores;
  saveMeta(m);
  return m.daily;
}

// The expedition's fixed twist, drawn from the day's seed: a starting
// weapon and a floor event that runs for the WHOLE expedition. Both reuse
// systems the normal game already exercises — a daily should be a
// different hand of the same game, not an untested second game.
function dailyModifiers(dateKey) {
  RNG.seed(dateKey + ':setup');
  const wpn = RNG.pick(Object.keys(WEAPON_TYPES));
  const ev = RNG.pick(FLOOR_EVENTS);
  const sector = RNG.pick(['safe', 'risky', 'risky', 'death']);
  RNG.clear();
  return { wpn, event: ev.id, eventName: ev.name, eventCss: ev.css, sector };
}
