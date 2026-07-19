// Seeded RNG — deterministic rolls for TODAY'S EXPEDITION (the daily run).
//
// Scope on purpose: only run-DEFINING rolls go through RNG — what spawns,
// what the shop offers, which draft cards appear, which floor event fires.
// Cosmetic randomness (particles, starfield, muzzle jitter, enemy fire
// timing) stays on Math.random. Seeding those too would buy nothing: the
// player's own input order already makes a frame-exact replay impossible.
//
// The seed is re-rolled PER FLOOR (seed = day + ':' + floor) so drift can
// never accumulate — floor 7 of a given day offers the same choices to
// everyone regardless of how many shots they fired on floor 6.

// xmur3: string → 32-bit seed
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

// mulberry32: fast, good-enough 32-bit PRNG
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RNG = {
  seeded: false,
  _next: null,

  // start a deterministic stream; every call after this is reproducible
  seed(str) {
    this._next = mulberry32(xmur3('' + str)());
    this.seeded = true;
  },

  // back to Math.random (normal runs)
  clear() {
    this._next = null;
    this.seeded = false;
  },

  rand() {
    return this.seeded ? this._next() : Math.random();
  },

  // inclusive integer range, matching Phaser.Math.Between
  between(min, max) {
    return Math.floor(this.rand() * (max - min + 1)) + min;
  },

  float(min, max) {
    return this.rand() * (max - min) + min;
  },

  pick(arr) {
    return arr[Math.floor(this.rand() * arr.length)];
  },

  // Fisher-Yates — a seeded sort() comparator is NOT stable across engines
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
};
