// ShopScene — overlay launched on top of a paused GameScene.
// Offers persist between visits; REROLL (100 CR) refreshes them.
// Buy/sell weapons, upgrade the active one, upgrade the hull, switch ship types.

class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;
    // layout was authored for 960 wide — center it on wider (mobile) screens
    this.ox = Math.round((w - 960) / 2);

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.88)
      .setInteractive();   // swallow clicks so the game below never fires

    this.add.text(w / 2, 26, 'SUPPLY STATION', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 52, 'click an item to buy · [B]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 64, 16, '', {
      fontFamily: 'monospace', fontSize: '20px', color: '#f5c542'
    }).setOrigin(1, 0);
    this.addCloseX();

    // reroll button — offers persist until you pay to refresh them
    const rerollBtn = this.add.rectangle(w - 94, 62, 150, 28, 0x111111)
      .setStrokeStyle(1, 0xf5c542)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 94, 62, 'REROLL  CR ' + REROLL_COST, {
      fontFamily: 'monospace', fontSize: '13px', color: '#f5c542'
    }).setOrigin(0.5);
    rerollBtn.on('pointerdown', () => this.reroll());

    // bounty beacon — summon an elite dreadnought (x3 reward, +1 chest rarity).
    // Price compounds +25% per purchase within a life (anti-farm).
    const bountyBtn = this.add.rectangle(this.ox + 120, 62, 190, 28, 0x1a1024)
      .setStrokeStyle(1, 0xa85cf0)
      .setInteractive({ useHandCursor: true });
    this.bountyText = this.add.text(this.ox + 120, 62, 'BOUNTY  CR ' + fmtCr(bountyPrice(this.run)), {
      fontFamily: 'monospace', fontSize: '13px', color: '#a85cf0'
    }).setOrigin(0.5);
    this.add.text(this.ox + 120, 82, 'summon elite boss · x3 reward', {
      fontFamily: 'monospace', fontSize: '9px', color: '#666666'
    }).setOrigin(0.5);
    bountyBtn.on('pointerdown', () => {
      const cost = bountyPrice(this.run);
      if (this.run.bountyPending) { this.deny('BOUNTY ALREADY ACTIVE'); return; }
      // 45s cooldown between bounties — no more spam-kill credit farming
      const cdLeft = (this.run.bountyCdUntil || 0) - Date.now();
      if (cdLeft > 0) { this.deny('BOUNTY RECHARGING — ' + Math.ceil(cdLeft / 1000) + 's'); return; }
      if (this.run.credits < cost) { this.deny(); return; }
      this.run.credits -= cost;
      this.run.bountyBought = (this.run.bountyBought || 0) + 1;
      this.run.bountyPending = true;   // spawns when the shop closes
      this.run.bountyCdUntil = Date.now() + 45000;
      Sfx.levelup();
      this.refresh();
    });
    // label live-updates while the cooldown ticks down
    this.updateBountyLabel();
    this.time.addEvent({ delay: 500, loop: true, callback: () => this.updateBountyLabel() });

    // offers live in the registry so closing/reopening keeps them
    if (!this.registry.get('shopOffers')) {
      this.registry.set('shopOffers', rollOffers(3, this.run));
    }
    this.offers = this.registry.get('shopOffers');
    this.offerObjs = [];
    this.drawOffers();

    this.add.text(this.ox + 40, 282, 'YOUR WEAPONS — click to equip · SELL frees the slot (70% back)', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0, 0.5);

    this.dynObjs = [];

    this.stoneObjs = null;
    // the stone picker is a layer above the shop: a close key retires the
    // topmost thing on screen, not the whole shop out from under it
    this.input.keyboard.on('keydown-B', () => this.stoneObjs ? this.closeStones() : this.close());
    this.input.keyboard.on('keydown-ESC', () => this.stoneObjs ? this.closeStones() : this.close());

    this.refresh();
  }

  // ---------- offers ----------

  drawOffers() {
    this.offerObjs.forEach(o => o.destroy());
    this.offerObjs = [];
    this.offers = this.registry.get('shopOffers');
    this.offers.forEach((o, i) => this.makeOfferCard(o, this.ox + 190 + i * 290, 172));
  }

  makeOfferCard(o, x, y) {
    const t = WEAPON_TYPES[o.type], r = RARITIES[o.rarity];
    const stats = weaponStats({ type: o.type, rarity: o.rarity, level: 1 });
    const O = obj => { this.offerObjs.push(obj); return obj; };

    const card = O(this.add.rectangle(x, y, 240, 168, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true }));

    O(this.add.image(x, y - 55, t.iconKey).setTint(r.color));
    O(this.add.text(x, y - 28, t.name, {
      fontFamily: 'monospace', fontSize: '19px', color: r.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    O(this.add.text(x, y - 7, r.name, {
      fontFamily: 'monospace', fontSize: '13px', color: r.css
    }).setOrigin(0.5));
    O(this.add.text(x, y + 20,
      'DMG ' + (Math.round(stats.damage * 10) / 10) + (t.count > 1 ? ' x' + t.count : '') +
      '  ·  ' + (1000 / stats.fireRate).toFixed(1) + '/s', {
        fontFamily: 'monospace', fontSize: '13px', color: '#cccccc'
      }).setOrigin(0.5));
    O(this.add.text(x, y + 52, 'CR ' + fmtCr(o.price), {
      fontFamily: 'monospace', fontSize: '17px', color: '#f5c542', fontStyle: 'bold'
    }).setOrigin(0.5));

    if (o.sold) {
      this.offerObjs.slice(-6).forEach(p => p.setAlpha(0.25));
      card.disableInteractive();
      O(this.add.text(x, y, 'SOLD', {
        fontFamily: 'monospace', fontSize: '28px', color: '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5).setAngle(-12));
    } else {
      card.on('pointerdown', () => this.buyOffer(o));
    }
  }

  reroll() {
    if (this.run.credits < REROLL_COST) { this.deny(); return; }
    this.run.credits -= REROLL_COST;
    this.registry.set('shopOffers', rollOffers(3, this.run));
    Sfx.buy();
    this.drawOffers();
    this.refresh();
  }

  buyOffer(o) {
    if (o.sold) return;
    // committed to a void weapon — the Supply Station's slot weapons are
    // off the table until a fresh run starts
    if (voidWeaponChosen(this.run)) {
      this.deny('VOID LOADOUT — WEAPONS LOCKED');
      return;
    }
    if (this.run.weapons.length >= MAX_WEAPON_SLOTS) {
      this.deny('SLOTS FULL — SELL A WEAPON FIRST');
      return;
    }
    if (this.run.credits < o.price) { this.deny(); return; }

    this.run.credits -= o.price;
    o.sold = true;
    this.run.weapons.push({ type: o.type, rarity: o.rarity, level: 1 });
    this.run.active = this.run.weapons.length - 1;

    Sfx.buy();
    this.drawOffers();
    this.refresh();
  }

  // ---------- owned weapons / sell / equip ----------

  sell(i) {
    if (this.run.weapons.length <= 1) {
      this.deny('CANNOT SELL YOUR LAST WEAPON');
      return;
    }
    this.run.credits += sellPrice(this.run.weapons[i]);
    this.run.weapons.splice(i, 1);
    if (this.run.active >= this.run.weapons.length) {
      this.run.active = this.run.weapons.length - 1;
    } else if (this.run.active > i) {
      this.run.active--;
    }
    Sfx.buy();
    this.refresh();
  }

  equip(i) {
    if (!this.run.weapons[i]) return;
    this.run.active = i;
    Sfx.blip();
    this.refresh();
  }

  // ---------- upgrades ----------

  // n = fast-upgrade count; buys until n or credits run out
  buyUpgrade(n) {
    const wpn = this.run.weapons[this.run.active];
    let bought = 0;
    for (let i = 0; i < (n || 1); i++) {
      const cost = upgradePrice(wpn, this.run);
      if (this.run.credits < cost) break;
      this.run.credits -= cost;
      wpn.level++;
      bought++;
    }
    if (!bought) { this.deny(); return; }
    Sfx.buy();
    this.announceEvos();
    this.refresh();
  }

  // evolution can trigger on upgrades (LV10) or after buying the paired skill
  announceEvos() {
    checkEvolutions(this.run).forEach(name => {
      const t = this.add.text(this.scale.width / 2, 268, 'WEAPON EVOLVED — ' + name, {
        fontFamily: 'monospace', fontSize: '16px', color: '#35e0d0', fontStyle: 'bold'
      }).setOrigin(0.5);
      this.tweens.add({ targets: t, alpha: 0, duration: 2200, onComplete: () => t.destroy() });
      Sfx.levelup();
    });
  }

  buyReforge() {
    const wpn = this.run.weapons[this.run.active];
    const cost = reforgePrice(wpn);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    wpn.mod = rollReforge(wpn.mod);
    Sfx.buy();
    this.refresh();
  }

  // The stone row sits under whichever armament panel is showing — slot
  // weapons or the void loadout — since one table drives both.
  // Stone reforges are bought with VOID credits and picked deliberately, not
  // rolled — a rare, considered purchase. They used to sit as an inline row in
  // the right column, which collided with SHIP LEVEL the moment there was more
  // than one stone and overflowed the 350px column at four. They live in their
  // own panel now: it costs nothing when closed and takes any number of stones.
  drawStoneRow(D, ux, currentMod) {
    const n = stoneReforges().length;
    const strip = D(this.add.rectangle(ux, 286, 350, 16, 0x1a1024)
      .setStrokeStyle(1, 0xa85cf0, 0.8)
      .setInteractive({ useHandCursor: true }));
    strip.on('pointerdown', () => this.openStones(currentMod));
    D(this.add.text(ux, 286,
      '◈ REFORGE CODEX — see every reforge (' + n + ' stones buyable)', {
        fontFamily: 'monospace', fontSize: '10px', color: '#d0b0f0', fontStyle: 'bold'
      }).setOrigin(0.5));
  }

  // The stone picker: its own layer above the shop, so it can never collide
  // with the panels underneath no matter how many stones exist.
  openStones(currentMod) {
    if (this.stoneObjs) return;              // already open
    Sfx.blip();
    const w = this.scale.width, h = this.scale.height;
    this.stoneObjs = [];
    const S = o => { this.stoneObjs.push(o); return o; };

    S(this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.85)
      .setDepth(40).setInteractive()).on('pointerdown', () => this.closeStones());
    S(this.add.rectangle(w / 2, h / 2, 620, 480, 0x120c18)
      .setStrokeStyle(2, 0xa85cf0).setDepth(41).setInteractive());
    S(this.add.text(w / 2, h / 2 - 212, 'REFORGE CODEX', {
      fontFamily: 'monospace', fontSize: '17px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(42));
    S(this.add.text(w / 2, h / 2 - 193, 'every reforge in the game and exactly what it gives', {
      fontFamily: 'monospace', fontSize: '10px', color: '#777777'
    }).setOrigin(0.5).setDepth(42));

    // ---- the anvil pool: informational. You cannot pick these, but you can
    // now at least see what you are gambling for before you pay.
    S(this.add.text(w / 2, h / 2 - 168,
      'ANVIL — REFORGE rolls one of these at random (never the one you have)', {
        fontFamily: 'monospace', fontSize: '10px', color: '#888888', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(42));
    rollableReforges().forEach((key, i) => {
      const r = REFORGES[key];
      const col = i % 2, row = Math.floor(i / 2);
      const x = w / 2 - 150 + col * 300, y = h / 2 - 132 + row * 40;
      const has = currentMod === key;
      S(this.add.rectangle(x, y, 288, 34, has ? 0x1c1228 : 0x141018)
        .setStrokeStyle(1, has ? 0xa85cf0 : 0x3a3040).setDepth(42));
      S(this.add.text(x - 130, y - 6, r.name + (has ? '  ✓' : ''), {
        fontFamily: 'monospace', fontSize: '11px',
        color: has ? '#a85cf0' : '#cccccc', fontStyle: 'bold'
      }).setOrigin(0, 0.5).setDepth(43));
      S(this.add.text(x - 130, y + 8, r.desc, {
        fontFamily: 'monospace', fontSize: '10px', color: '#888888'
      }).setOrigin(0, 0.5).setDepth(43));
    });

    // ---- the stones: bought outright with void credits
    S(this.add.text(w / 2, h / 2 - 32,
      'STONES — bought with VOID credits · you have ' + fmtCr(this.run.voidCredits || 0), {
        fontFamily: 'monospace', fontSize: '10px', color: '#a85cf0', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(42));
    stoneReforges().forEach((key, i) => {
      const r = REFORGES[key];
      const col = i % 2, row = Math.floor(i / 2);
      const x = w / 2 - 150 + col * 300, y = h / 2 + 10 + row * 74;
      const has = currentMod === key;
      const afford = (this.run.voidCredits || 0) >= r.stone;

      const btn = S(this.add.rectangle(x, y, 288, 66, has ? 0x1c1228 : 0x160f1c)
        .setStrokeStyle(2, has ? 0xa85cf0 : 0x6a4a8a, has || afford ? 1 : 0.5)
        .setDepth(42));
      if (!has) {
        btn.setInteractive({ useHandCursor: true });
        btn.on('pointerdown', () => { this.buyStone(key); this.closeStones(); });
      }
      S(this.add.text(x, y - 18, r.name + (has ? '  ✓ EQUIPPED' : ''), {
        fontFamily: 'monospace', fontSize: '13px',
        color: has ? '#a85cf0' : '#d0b0f0', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(43));
      S(this.add.text(x, y + 2, r.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: '#cccccc',
        align: 'center', wordWrap: { width: 270 }
      }).setOrigin(0.5).setDepth(43));
      S(this.add.text(x, y + 22, has ? '' : 'VOID ' + r.stone, {
        fontFamily: 'monospace', fontSize: '11px',
        color: afford ? '#a85cf0' : '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(43));
    });

    const close = S(this.add.rectangle(w / 2, h / 2 + 210, 160, 24, 0x1d1111)
      .setStrokeStyle(1, 0xe3242b).setDepth(42)
      .setInteractive({ useHandCursor: true }));
    close.on('pointerdown', () => this.closeStones());
    S(this.add.text(w / 2, h / 2 + 210, 'CLOSE', {
      fontFamily: 'monospace', fontSize: '12px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(43));
  }

  closeStones() {
    if (!this.stoneObjs) return;
    this.stoneObjs.forEach(o => o.destroy());
    this.stoneObjs = null;
  }

  // stone reforges are deterministic: you buy the one you want, no gamble.
  // Applies to the active slot weapon, or to the void armament when the
  // slots are empty — the same table drives both.
  buyStone(key) {
    const r = REFORGES[key];
    if ((this.run.voidCredits || 0) < r.stone) {
      this.deny('NOT ENOUGH VOID CREDITS');
      return;
    }
    const wpn = this.run.weapons[this.run.active];
    if (!wpn && !voidWeaponChosen(this.run)) return;
    this.run.voidCredits -= r.stone;
    if (wpn) wpn.mod = key;
    else this.run.voidMod = key;
    Sfx.levelup();
    this.cameras.main.flash(220, 168, 92, 240);
    this.refresh();
  }

  // reforge the equipped void armament — credits, not void credits
  buyVoidReforge() {
    if (!voidWeaponChosen(this.run)) return;
    const cost = voidReforgePrice(this.run);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    this.run.voidMod = rollReforge(this.run.voidMod);
    Sfx.buy();
    this.refresh();
  }

  buySynth() {
    const pair = canSynth(this.run);
    if (!pair) return;
    const a = this.run.weapons[pair[0]], b = this.run.weapons[pair[1]];
    const cost = synthPrice(a);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    // fuse: +1 rarity (10% lucky +2), keep the better level, keep mods/evolution
    const jump = RNG.rand() < 0.10 ? 2 : 1;
    a.rarity = Math.min(a.rarity + jump, maxRarity(this.run));
    a.level = Math.max(a.level, b.level);
    a.mod = a.mod || b.mod;
    a.evolved = a.evolved || b.evolved;
    this.run.weapons.splice(pair[1], 1);
    if (this.run.active >= this.run.weapons.length) this.run.active = this.run.weapons.length - 1;
    Sfx.levelup();
    const t = this.add.text(this.scale.width / 2, 268, 'SYNTHESIZED → ' + RARITIES[a.rarity].name, {
      fontFamily: 'monospace', fontSize: '15px', color: RARITIES[a.rarity].css, fontStyle: 'bold'
    }).setOrigin(0.5);
    this.tweens.add({ targets: t, alpha: 0, duration: 1800, onComplete: () => t.destroy() });
    this.refresh();
  }

  buyShipTier() {
    if (this.run.shipTier >= RARITIES.length - 1) return;
    // locked rarity tiers gate the hull too
    if (this.run.shipTier + 1 > maxRarity(this.run)) {
      this.deny('UNLOCK ' + RARITIES[this.run.shipTier + 1].name + ' IN THE SKILL TREE [T]');
      return;
    }
    const cost = shipUpgradePrice(this.run.shipTier);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    this.run.shipTier++;
    this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 20);
    Sfx.levelup();
    this.refresh();
  }

  buyShipLevel(n) {
    let bought = 0;
    for (let i = 0; i < (n || 1); i++) {
      const cost = shipLevelPrice(this.run.shipLevel || 1);
      if (this.run.credits < cost) break;
      this.run.credits -= cost;
      this.run.shipLevel = (this.run.shipLevel || 1) + 1;
      this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 10);
      bought++;
    }
    if (!bought) { this.deny(); return; }
    Sfx.levelup();
    this.refresh();
  }

  buyTurret() {
    if (!hasSkill(this.run, 'turrettech')) { this.deny(); return; }
    const tier = this.run.turret || 0;
    if (tier >= TURRETS.length) return;
    // LEGENDARY+ turret tiers need their rarity unlocked in the skill tree
    if (TURRETS[tier].rarity > maxRarity(this.run)) {
      this.deny('UNLOCK ' + RARITIES[TURRETS[tier].rarity].name + ' IN THE SKILL TREE [T]');
      return;
    }
    const spec = TURRETS[tier];
    if (this.run.credits < spec.price) { this.deny(); return; }
    this.run.credits -= spec.price;
    this.run.turret = tier + 1;
    Sfx.levelup();
    this.refresh();
  }

  pickShip(typeKey) {
    if (this.run.shipType === typeKey) return;
    if (this.run.ownedShips.includes(typeKey)) {
      this.run.shipType = typeKey;
      this.run.hp = Math.min(this.run.hp, shipStats(this.run).maxHp);
      Sfx.blip();
    } else {
      const price = SHIP_TYPES[typeKey].price;
      if (this.run.credits < price) { this.deny(); return; }
      this.run.credits -= price;
      this.run.ownedShips.push(typeKey);
      this.run.shipType = typeKey;
      this.run.hp = Math.min(this.run.hp, shipStats(this.run).maxHp);
      Sfx.buy();
    }
    this.refresh();
  }

  // ---------- helpers ----------

  // visible ✕ — in fullscreen ESC exits the browser instead of the overlay
  addCloseX() {
    const w = this.scale.width;
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerup', () => this.close());
  }

  // bounty button label: price / ACTIVE / cooldown countdown
  updateBountyLabel() {
    if (!this.bountyText || !this.bountyText.active) return;
    const cdLeft = (this.run.bountyCdUntil || 0) - Date.now();
    this.bountyText.setText(this.run.bountyPending ? 'BOUNTY ACTIVE'
      : cdLeft > 0 ? 'BOUNTY — ' + Math.ceil(cdLeft / 1000) + 's'
      : 'BOUNTY  CR ' + fmtCr(bountyPrice(this.run)));
  }

  deny(msg) {
    Sfx.denied();
    this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
    if (msg) {
      const t = this.add.text(this.scale.width / 2, 268, msg, {
        fontFamily: 'monospace', fontSize: '14px', color: '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5);
      this.tweens.add({
        targets: t, alpha: 0, duration: 1400, ease: 'Cubic.easeIn',
        onComplete: () => t.destroy()
      });
    }
  }

  refresh() {
    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    // --- owned weapon cards (left block)
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const x = this.ox + 125 + i * 190, y = 372;
      const wpn = this.run.weapons[i];

      if (!wpn) {
        D(this.add.rectangle(x, y, 170, 120, 0x0d0d0d).setStrokeStyle(1, 0x333333, 0.6));
        D(this.add.text(x, y, 'EMPTY', {
          fontFamily: 'monospace', fontSize: '13px', color: '#444444'
        }).setOrigin(0.5));
        continue;
      }

      const t = WEAPON_TYPES[wpn.type], r = RARITIES[wpn.rarity];
      const isActive = i === this.run.active;

      const card = D(this.add.rectangle(x, y, 170, 120, isActive ? 0x1e1e1e : 0x111111)
        .setStrokeStyle(isActive ? 3 : 1, r.color, isActive ? 1 : 0.7)
        .setInteractive({ useHandCursor: true }));
      card.on('pointerdown', () => this.equip(i));

      const ws = weaponStats(wpn);
      D(this.add.image(x, y - 32, t.iconKey).setTint(r.color));
      D(this.add.text(x, y - 8, ws.name, {
        fontFamily: 'monospace', fontSize: wpn.evolved || wpn.mod ? '10px' : '13px',
        color: wpn.evolved ? '#35e0d0' : r.css, fontStyle: 'bold'
      }).setOrigin(0.5));
      const mLv = masteryLevel(this.run, wpn.type);
      D(this.add.text(x, y + 9,
        'LV' + wpn.level + ' · ' + r.name + (mLv ? ' · MASTERY ' + mLv : ''), {
        fontFamily: 'monospace', fontSize: '10px', color: '#aaaaaa'
      }).setOrigin(0.5));

      const canSell = this.run.weapons.length > 1;
      const sellBtn = D(this.add.rectangle(x, y + 40, 150, 24, 0x1d1111)
        .setStrokeStyle(1, canSell ? 0xe3242b : 0x444444)
        .setInteractive({ useHandCursor: true }));
      D(this.add.text(x, y + 40, canSell ? 'SELL  CR ' + fmtCr(sellPrice(wpn)) : 'LAST WEAPON', {
        fontFamily: 'monospace', fontSize: '12px',
        color: canSell ? '#e3242b' : '#555555', fontStyle: 'bold'
      }).setOrigin(0.5));
      sellBtn.on('pointerdown', (ptr, lx, ly, event) => {
        event.stopPropagation();
        this.sell(i);
      });
    }

    // --- hangar row (bottom-left): ship types
    D(this.add.text(this.ox + 40, 448, 'HANGAR — stats carry your hull tier', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0, 0.5));
    Object.keys(SHIP_TYPES).forEach((typeKey, i) => {
      const t = SHIP_TYPES[typeKey];
      const x = this.ox + 125 + i * 190, y = 496;
      const owned = this.run.ownedShips.includes(typeKey);
      const current = this.run.shipType === typeKey;
      const st = shipStats(this.run, undefined, typeKey);

      const chip = D(this.add.rectangle(x, y, 170, 58, current ? 0x1e1e1e : 0x111111)
        .setStrokeStyle(current ? 3 : 1, current ? RARITIES[this.run.shipTier].color : 0x666666)
        .setInteractive({ useHandCursor: true }));
      chip.on('pointerdown', () => this.pickShip(typeKey));

      D(this.add.image(x - 60, y, 'ship_' + typeKey + this.run.shipTier));
      D(this.add.text(x + 10, y - 14, t.name, {
        fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold',
        color: current ? RARITIES[this.run.shipTier].css : '#cccccc'
      }).setOrigin(0.5));
      D(this.add.text(x + 10, y + 3, 'HP' + st.maxHp + ' D' + st.dmgMult.toFixed(2) + ' S' + st.speed, {
        fontFamily: 'monospace', fontSize: '10px', color: '#888888'
      }).setOrigin(0.5));
      D(this.add.text(x + 10, y + 19,
        current ? 'IN USE' : (owned ? 'SWITCH' : 'CR ' + fmtCr(t.price)), {
          fontFamily: 'monospace', fontSize: '11px',
          color: current ? '#58d858' : (owned ? '#f2f2f2' : '#f5c542')
        }).setOrigin(0.5));
    });

    // --- synthesis: fuse two identical weapons into one a rarity higher
    const pair = canSynth(this.run);
    if (pair) {
      const sw = this.run.weapons[pair[0]];
      const synBtn = D(this.add.rectangle(this.ox + 370, 282, 260, 22, 0x102310)
        .setStrokeStyle(1, 0x35e0d0)
        .setInteractive({ useHandCursor: true }));
      synBtn.on('pointerdown', () => this.buySynth());
      D(this.add.text(this.ox + 370, 282,
        'SYNTH 2x ' + WEAPON_TYPES[sw.type].name + ' → +1 RARITY · CR ' + fmtCr(synthPrice(sw)), {
          fontFamily: 'monospace', fontSize: '11px', color: '#35e0d0', fontStyle: 'bold'
        }).setOrigin(0.5));
    }

    // --- right column: weapon upgrade + reforge + ship level + hull tier + turret bay
    const ux = this.ox + 765;

    // A void loadout empties the weapon slots, but the equipped void
    // armament still belongs on this panel: LEVELS are bought with void
    // credits in the Bazaar, REFORGES with ordinary credits right here.
    if (!this.run.weapons.length) {
      const vkey = voidWeaponChosen(this.run);
      if (!vkey) {
        D(this.add.rectangle(ux, 317, 350, 44, 0x111111).setStrokeStyle(2, 0xa85cf0, 0.7));
        D(this.add.text(ux, 317, 'NO LOADOUT — buy an armament in the Void Bazaar [V]', {
          fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
      } else {
        const vw = VOID_WEAPONS[vkey];
        const vlv = voidWpnLevel(this.run, vkey);
        const vmod = voidMod(this.run);

        // left: the equipped armament, levelled in the Bazaar
        D(this.add.rectangle(ux - 90, 317, 170, 44, 0x1a1024)
          .setStrokeStyle(2, vw.color));
        D(this.add.text(ux - 90, 306, vw.name + '  LV' + vlv, {
          fontFamily: 'monospace', fontSize: '10px',
          color: '#' + vw.color.toString(16).padStart(6, '0'), fontStyle: 'bold'
        }).setOrigin(0.5));
        D(this.add.text(ux - 90, 324, 'level up in the Bazaar [V]', {
          fontFamily: 'monospace', fontSize: '9px', color: '#888888'
        }).setOrigin(0.5));

        // right: reforge, bought with credits exactly like a slot weapon
        const vCost = voidReforgePrice(this.run);
        const vRf = D(this.add.rectangle(ux + 115, 317, 120, 44, 0x1a1024)
          .setStrokeStyle(2, 0xa85cf0)
          .setInteractive({ useHandCursor: true }));
        vRf.on('pointerdown', () => this.buyVoidReforge());
        D(this.add.text(ux + 115, 306, vmod ? vmod.name : 'REFORGE', {
          fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
        D(this.add.text(ux + 115, 324, 'CR ' + fmtCr(vCost), {
          fontFamily: 'monospace', fontSize: '11px',
          color: this.run.credits >= vCost ? '#f5c542' : '#888888'
        }).setOrigin(0.5));
        if (vmod) {
          D(this.add.text(ux + 115, 344, vmod.desc, {
            fontFamily: 'monospace', fontSize: '9px', color: '#cccccc'
          }).setOrigin(0.5));
        }
        this.drawStoneRow(D, ux, this.run.voidMod);
      }
    } else {
    const wpn = this.run.weapons[this.run.active];
    const r = RARITIES[wpn.rarity];
    const st = weaponStats(wpn);
    const upgBtn = D(this.add.rectangle(ux - 90, 317, 170, 44, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true }));
    upgBtn.on('pointerdown', () => this.buyUpgrade(1));
    D(this.add.text(ux - 90, 306, 'UPGRADE  LV' + wpn.level + ' → ' + (wpn.level + 1), {
      fontFamily: 'monospace', fontSize: '11px', color: r.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux - 90, 324, 'CR ' + fmtCr(upgradePrice(wpn, this.run)), {
      fontFamily: 'monospace', fontSize: '11px', color: '#f5c542'
    }).setOrigin(0.5));

    // fast upgrade: dump ALL credits — buys every level you can afford
    const upgMax = D(this.add.rectangle(ux + 15, 317, 46, 44, 0x181818)
      .setStrokeStyle(1, r.color, 0.7)
      .setInteractive({ useHandCursor: true }));
    upgMax.on('pointerdown', () => this.buyUpgrade(Infinity));
    D(this.add.text(ux + 15, 317, 'MAX', {
      fontFamily: 'monospace', fontSize: '13px', color: r.css, fontStyle: 'bold'
    }).setOrigin(0.5));

    // reforge: random stat mod on the active weapon
    const rfBtn = D(this.add.rectangle(ux + 115, 317, 120, 44, 0x1a1024)
      .setStrokeStyle(2, 0xa85cf0)
      .setInteractive({ useHandCursor: true }));
    rfBtn.on('pointerdown', () => this.buyReforge());
    D(this.add.text(ux + 115, 306,
      wpn.mod ? REFORGES[wpn.mod].name : 'REFORGE', {
        fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
      }).setOrigin(0.5));
    D(this.add.text(ux + 115, 324, 'CR ' + fmtCr(reforgePrice(wpn)), {
      fontFamily: 'monospace', fontSize: '11px', color: '#f5c542'
    }).setOrigin(0.5));
    // the void branch always showed what its reforge did; the slot-weapon
    // branch showed only a name, so the effect was invisible where most
    // players actually reforge
    if (wpn.mod) {
      D(this.add.text(ux + 115, 342, REFORGES[wpn.mod].desc, {
        fontFamily: 'monospace', fontSize: '9px', color: '#cccccc'
      }).setOrigin(0.5));
    }

    this.drawStoneRow(D, ux, wpn.mod);
    }

    // --- ship LEVEL: credit-bought, +10 HP / +5% DMG per level (like weapons)
    const sLv = this.run.shipLevel || 1;
    const lvlBtn = D(this.add.rectangle(ux, 366, 350, 44, 0x111111)
      .setStrokeStyle(2, 0x58d858)
      .setInteractive({ useHandCursor: true }));
    lvlBtn.on('pointerdown', () => this.buyShipLevel(1));
    D(this.add.text(ux - 30, 355, 'SHIP LEVEL — LV' + sLv + ' → LV' + (sLv + 1), {
      fontFamily: 'monospace', fontSize: '12px', color: '#58d858', fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux - 30, 373, '+10 HP · +5% DMG · CR ' + fmtCr(shipLevelPrice(sLv)), {
      fontFamily: 'monospace', fontSize: '12px', color: '#f5c542'
    }).setOrigin(0.5));
    const lvlMax = D(this.add.rectangle(ux + 145, 366, 46, 36, 0x181818)
      .setStrokeStyle(1, 0x58d858, 0.7)
      .setInteractive({ useHandCursor: true }));
    lvlMax.on('pointerdown', (ptr, lx, ly, event) => {
      event.stopPropagation();   // sits on top of the main ship-level button
      this.buyShipLevel(Infinity);
    });
    D(this.add.text(ux + 145, 366, 'MAX', {
      fontFamily: 'monospace', fontSize: '13px', color: '#58d858', fontStyle: 'bold'
    }).setOrigin(0.5));

    const ms = shipStats(this.run);
    const maxed = this.run.shipTier >= RARITIES.length - 1;
    const tierLocked = !maxed && this.run.shipTier + 1 > maxRarity(this.run);
    const shipBtn = D(this.add.rectangle(ux, 424, 350, 62, 0x111111)
      .setStrokeStyle(2, ms.color)
      .setInteractive({ useHandCursor: true }));
    shipBtn.on('pointerdown', () => this.buyShipTier());
    D(this.add.image(ux - 140, 424, 'ship_' + this.run.shipType + this.run.shipTier).setScale(1.4));
    D(this.add.text(ux + 20, 405, 'HULL TIER — ' + ms.name, {
      fontFamily: 'monospace', fontSize: '13px', color: ms.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux + 20, 422,
      'HP ' + ms.maxHp + ' · DMG x' + ms.dmgMult.toFixed(2) + ' · SPD ' + ms.speed, {
        fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa'
      }).setOrigin(0.5));
    if (maxed) {
      D(this.add.text(ux + 20, 440, 'MAX TIER', {
        fontFamily: 'monospace', fontSize: '12px', color: ms.css, fontStyle: 'bold'
      }).setOrigin(0.5));
    } else if (tierLocked) {
      const next = RARITIES[this.run.shipTier + 1];
      D(this.add.text(ux + 20, 440, next.name + ' LOCKED — unlock it in the skill tree [T]', {
        fontFamily: 'monospace', fontSize: '10px', color: '#e3242b'
      }).setOrigin(0.5));
    } else {
      const next = shipStats(this.run, this.run.shipTier + 1);
      D(this.add.text(ux + 20, 440,
        '→ ' + next.name + ':  +20 HP · DMG x' + next.dmgMult.toFixed(2) +
        '  ·  CR ' + fmtCr(shipUpgradePrice(this.run.shipTier)), {
          fontFamily: 'monospace', fontSize: '10px', color: next.css
        }).setOrigin(0.5));
    }

    // --- turret bay: gated by the TURRET TECH skill, tiers bought in order
    const unlocked = hasSkill(this.run, 'turrettech');
    const tier = this.run.turret || 0;
    const tColor = !unlocked ? 0x444444
                 : tier < TURRETS.length ? TURRET_COLORS[tier] : TURRET_COLORS[tier - 1];
    const tBtn = D(this.add.rectangle(ux, 496, 350, 66, 0x111111)
      .setStrokeStyle(2, tColor, unlocked ? 1 : 0.6));

    if (!unlocked) {
      D(this.add.text(ux, 488, 'TURRET BAY — LOCKED', {
        fontFamily: 'monospace', fontSize: '13px', color: '#666666', fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(ux, 506, 'unlock TURRET TECH in the skill tree [T]', {
        fontFamily: 'monospace', fontSize: '11px', color: '#555555'
      }).setOrigin(0.5));
    } else if (tier >= TURRETS.length) {
      const cur = TURRETS[tier - 1];
      D(this.add.image(ux - 150, 496, 'turret').setTint(TURRET_COLORS[tier - 1]).setScale(1.4));
      D(this.add.text(ux, 488, cur.name + ' — MAX', {
        fontFamily: 'monospace', fontSize: '13px',
        color: RARITIES[4].css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(ux, 506, cur.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa'
      }).setOrigin(0.5));
    } else {
      const next = TURRETS[tier];
      tBtn.setInteractive({ useHandCursor: true });
      tBtn.on('pointerdown', () => this.buyTurret());
      D(this.add.image(ux - 150, 496, 'turret').setTint(TURRET_COLORS[tier]).setScale(1.4));
      D(this.add.text(ux + 10, 478, (tier === 0 ? 'BUY ' : 'UPGRADE → ') + next.name, {
        fontFamily: 'monospace', fontSize: '13px', color: '#f2f2f2', fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(ux + 10, 496, next.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa'
      }).setOrigin(0.5));
      D(this.add.text(ux + 10, 514, 'CR ' + fmtCr(next.price), {
        fontFamily: 'monospace', fontSize: '13px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5));
    }
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
