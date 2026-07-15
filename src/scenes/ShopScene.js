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

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.88)
      .setInteractive();   // swallow clicks so the game below never fires

    this.add.text(w / 2, 26, 'SUPPLY STATION', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 52, 'click an item to buy · [B]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 24, 16, '', {
      fontFamily: 'monospace', fontSize: '20px', color: '#f5c542'
    }).setOrigin(1, 0);

    // reroll button — offers persist until you pay to refresh them
    const rerollBtn = this.add.rectangle(w - 94, 62, 150, 28, 0x111111)
      .setStrokeStyle(1, 0xf5c542)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 94, 62, 'REROLL  CR ' + REROLL_COST, {
      fontFamily: 'monospace', fontSize: '13px', color: '#f5c542'
    }).setOrigin(0.5);
    rerollBtn.on('pointerdown', () => this.reroll());

    // offers live in the registry so closing/reopening keeps them
    if (!this.registry.get('shopOffers')) {
      this.registry.set('shopOffers', rollOffers(3, luckLevel(this.run)));
    }
    this.offers = this.registry.get('shopOffers');
    this.offerObjs = [];
    this.drawOffers();

    this.add.text(40, 282, 'YOUR WEAPONS — click to equip · SELL frees the slot (70% back)', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0, 0.5);

    this.dynObjs = [];

    this.input.keyboard.on('keydown-B', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  // ---------- offers ----------

  drawOffers() {
    this.offerObjs.forEach(o => o.destroy());
    this.offerObjs = [];
    this.offers = this.registry.get('shopOffers');
    this.offers.forEach((o, i) => this.makeOfferCard(o, 190 + i * 290, 172));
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
    O(this.add.text(x, y + 52, 'CR ' + o.price, {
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
    this.registry.set('shopOffers', rollOffers(3, luckLevel(this.run)));
    Sfx.buy();
    this.drawOffers();
    this.refresh();
  }

  buyOffer(o) {
    if (o.sold) return;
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

  buyUpgrade() {
    const wpn = this.run.weapons[this.run.active];
    const cost = upgradePrice(wpn, this.run);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    wpn.level++;
    Sfx.buy();
    this.refresh();
  }

  buyShipTier() {
    if (this.run.shipTier >= RARITIES.length - 1) return;
    const cost = shipUpgradePrice(this.run.shipTier);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    this.run.shipTier++;
    this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 1);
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
    this.creditsText.setText('CR ' + this.run.credits);
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    // --- owned weapon cards (left block)
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const x = 125 + i * 190, y = 372;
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

      D(this.add.image(x, y - 32, t.iconKey).setTint(r.color));
      D(this.add.text(x, y - 8, t.name, {
        fontFamily: 'monospace', fontSize: '13px', color: r.css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y + 9, 'LV' + wpn.level + ' · ' + r.name, {
        fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa'
      }).setOrigin(0.5));

      const canSell = this.run.weapons.length > 1;
      const sellBtn = D(this.add.rectangle(x, y + 40, 150, 24, 0x1d1111)
        .setStrokeStyle(1, canSell ? 0xe3242b : 0x444444)
        .setInteractive({ useHandCursor: true }));
      D(this.add.text(x, y + 40, canSell ? 'SELL  CR ' + sellPrice(wpn) : 'LAST WEAPON', {
        fontFamily: 'monospace', fontSize: '12px',
        color: canSell ? '#e3242b' : '#555555', fontStyle: 'bold'
      }).setOrigin(0.5));
      sellBtn.on('pointerdown', (ptr, lx, ly, event) => {
        event.stopPropagation();
        this.sell(i);
      });
    }

    // --- hangar row (bottom-left): ship types
    D(this.add.text(40, 448, 'HANGAR — stats carry your hull tier', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0, 0.5));
    Object.keys(SHIP_TYPES).forEach((typeKey, i) => {
      const t = SHIP_TYPES[typeKey];
      const x = 125 + i * 190, y = 496;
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
        current ? 'IN USE' : (owned ? 'SWITCH' : 'CR ' + t.price), {
          fontFamily: 'monospace', fontSize: '11px',
          color: current ? '#58d858' : (owned ? '#f2f2f2' : '#f5c542')
        }).setOrigin(0.5));
    });

    // --- right column: weapon upgrade + hull tier
    const ux = 765;

    const wpn = this.run.weapons[this.run.active];
    const r = RARITIES[wpn.rarity];
    const st = weaponStats(wpn);
    const upgBtn = D(this.add.rectangle(ux, 350, 350, 68, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true }));
    upgBtn.on('pointerdown', () => this.buyUpgrade());
    D(this.add.text(ux, 332, 'UPGRADE — ' + st.name + ' LV' + wpn.level + ' → LV' + (wpn.level + 1), {
      fontFamily: 'monospace', fontSize: '13px', color: r.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux, 350,
      'DMG ' + (Math.round(st.damage * 10) / 10) + ' → ' +
      (Math.round(weaponStats({ ...wpn, level: wpn.level + 1 }).damage * 10) / 10), {
        fontFamily: 'monospace', fontSize: '12px', color: '#aaaaaa'
      }).setOrigin(0.5));
    D(this.add.text(ux, 368, 'CR ' + upgradePrice(wpn, this.run), {
      fontFamily: 'monospace', fontSize: '13px', color: '#f5c542', fontStyle: 'bold'
    }).setOrigin(0.5));

    const ms = shipStats(this.run);
    const maxed = this.run.shipTier >= RARITIES.length - 1;
    const shipBtn = D(this.add.rectangle(ux, 462, 350, 108, 0x111111)
      .setStrokeStyle(2, ms.color)
      .setInteractive({ useHandCursor: true }));
    shipBtn.on('pointerdown', () => this.buyShipTier());
    D(this.add.image(ux - 140, 452, 'ship_' + this.run.shipType + this.run.shipTier).setScale(1.6));
    D(this.add.text(ux + 20, 424, 'HULL TIER — ' + ms.name, {
      fontFamily: 'monospace', fontSize: '14px', color: ms.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux + 20, 445,
      'HP ' + ms.maxHp + ' · DMG x' + ms.dmgMult.toFixed(2) + ' · SPD ' + ms.speed, {
        fontFamily: 'monospace', fontSize: '12px', color: '#aaaaaa'
      }).setOrigin(0.5));
    if (maxed) {
      D(this.add.text(ux + 20, 472, 'MAX TIER', {
        fontFamily: 'monospace', fontSize: '13px', color: ms.css, fontStyle: 'bold'
      }).setOrigin(0.5));
    } else {
      const next = shipStats(this.run, this.run.shipTier + 1);
      D(this.add.text(ux + 20, 468, '→ ' + next.name + ':  +1 HP · DMG x' + next.dmgMult.toFixed(2), {
        fontFamily: 'monospace', fontSize: '11px', color: next.css
      }).setOrigin(0.5));
      D(this.add.text(ux + 20, 488, 'CR ' + shipUpgradePrice(this.run.shipTier), {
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
