// ShopScene — overlay launched on top of a paused GameScene.
// Buy rarity-rolled weapons, sell owned ones (70% back, frees the slot),
// upgrade the active weapon, upgrade the ship hull through rarity tiers.

class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.88)
      .setInteractive();   // swallow clicks so the game below never fires

    this.add.text(w / 2, 30, 'SUPPLY STATION', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 58, 'click an item to buy · [B]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 24, 22, '', {
      fontFamily: 'monospace', fontSize: '22px', color: '#f5c542'
    }).setOrigin(1, 0);

    this.offers = rollOffers(3);
    this.offers.forEach((o, i) => this.makeOfferCard(o, 190 + i * 290, 175));

    this.add.text(40, 296, 'YOUR WEAPONS — click to equip · SELL frees the slot (70% back)', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0, 0.5);

    this.dynObjs = [];

    this.input.keyboard.on('keydown-B', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  // ---------- offers ----------

  makeOfferCard(o, x, y) {
    const t = WEAPON_TYPES[o.type], r = RARITIES[o.rarity];
    const stats = weaponStats({ type: o.type, rarity: o.rarity, level: 1 });

    const card = this.add.rectangle(x, y, 240, 175, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true });

    const parts = [
      this.add.image(x, y - 58, t.iconKey).setTint(r.color),
      this.add.text(x, y - 30, t.name, {
        fontFamily: 'monospace', fontSize: '20px', color: r.css, fontStyle: 'bold'
      }).setOrigin(0.5),
      this.add.text(x, y - 8, r.name, {
        fontFamily: 'monospace', fontSize: '13px', color: r.css
      }).setOrigin(0.5),
      this.add.text(x, y + 22,
        'DMG ' + (Math.round(stats.damage * 10) / 10) + (t.count > 1 ? ' x' + t.count : '') +
        '  ·  ' + (1000 / stats.fireRate).toFixed(1) + '/s', {
          fontFamily: 'monospace', fontSize: '13px', color: '#cccccc'
        }).setOrigin(0.5),
      this.add.text(x, y + 56, 'CR ' + o.price, {
        fontFamily: 'monospace', fontSize: '18px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5)
    ];

    card.on('pointerdown', () => this.buyOffer(o, card, parts));
  }

  buyOffer(o, card, parts) {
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
    card.setAlpha(0.25).disableInteractive();
    parts.forEach(p => p.setAlpha(0.25));
    this.add.text(card.x, card.y, 'SOLD', {
      fontFamily: 'monospace', fontSize: '28px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setAngle(-12);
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
    const cost = upgradePrice(wpn);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    wpn.level++;
    Sfx.buy();
    this.refresh();
  }

  buyShip() {
    if (this.run.shipTier >= RARITIES.length - 1) return;
    const cost = shipUpgradePrice(this.run.shipTier);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    this.run.shipTier++;
    const ms = shipStats(this.run.shipTier);
    this.run.hp = Math.min(ms.maxHp, this.run.hp + 1);
    Sfx.levelup();
    this.refresh();
  }

  // ---------- helpers ----------

  deny(msg) {
    Sfx.denied();
    this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
    if (msg) {
      const t = this.add.text(this.scale.width / 2, 280, msg, {
        fontFamily: 'monospace', fontSize: '15px', color: '#e3242b', fontStyle: 'bold'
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

    // --- owned weapon cards
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const x = 125 + i * 190, y = 390;
      const wpn = this.run.weapons[i];

      if (!wpn) {
        D(this.add.rectangle(x, y, 170, 130, 0x0d0d0d).setStrokeStyle(1, 0x333333, 0.6));
        D(this.add.text(x, y, 'EMPTY', {
          fontFamily: 'monospace', fontSize: '13px', color: '#444444'
        }).setOrigin(0.5));
        continue;
      }

      const t = WEAPON_TYPES[wpn.type], r = RARITIES[wpn.rarity];
      const isActive = i === this.run.active;

      const card = D(this.add.rectangle(x, y, 170, 130, isActive ? 0x1e1e1e : 0x111111)
        .setStrokeStyle(isActive ? 3 : 1, r.color, isActive ? 1 : 0.7)
        .setInteractive({ useHandCursor: true }));
      card.on('pointerdown', () => this.equip(i));

      D(this.add.image(x, y - 38, t.iconKey).setTint(r.color));
      D(this.add.text(x, y - 12, t.name, {
        fontFamily: 'monospace', fontSize: '14px', color: r.css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y + 6, 'LV' + wpn.level + ' · ' + r.name, {
        fontFamily: 'monospace', fontSize: '11px', color: '#aaaaaa'
      }).setOrigin(0.5));
      if (isActive) {
        D(this.add.text(x + 68, y - 52, '●', {
          fontFamily: 'monospace', fontSize: '14px', color: r.css
        }).setOrigin(0.5));
      }

      const canSell = this.run.weapons.length > 1;
      const sellBtn = D(this.add.rectangle(x, y + 42, 150, 26, 0x1d1111)
        .setStrokeStyle(1, canSell ? 0xe3242b : 0x444444)
        .setInteractive({ useHandCursor: true }));
      D(this.add.text(x, y + 42, canSell ? 'SELL  CR ' + sellPrice(wpn) : 'LAST WEAPON', {
        fontFamily: 'monospace', fontSize: '12px',
        color: canSell ? '#e3242b' : '#555555', fontStyle: 'bold'
      }).setOrigin(0.5));
      sellBtn.on('pointerdown', (ptr, lx, ly, event) => {
        event.stopPropagation();
        this.sell(i);
      });
    }

    // --- right column: weapon upgrade + ship upgrade
    const ux = 765;

    const wpn = this.run.weapons[this.run.active];
    const r = RARITIES[wpn.rarity];
    const st = weaponStats(wpn);
    const upgBtn = D(this.add.rectangle(ux, 355, 350, 74, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true }));
    upgBtn.on('pointerdown', () => this.buyUpgrade());
    D(this.add.text(ux, 335, 'UPGRADE — ' + st.name + ' LV' + wpn.level + ' → LV' + (wpn.level + 1), {
      fontFamily: 'monospace', fontSize: '14px', color: r.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux, 355,
      'DMG ' + (Math.round(st.damage * 10) / 10) + ' → ' +
      (Math.round(weaponStats({ ...wpn, level: wpn.level + 1 }).damage * 10) / 10), {
        fontFamily: 'monospace', fontSize: '13px', color: '#aaaaaa'
      }).setOrigin(0.5));
    D(this.add.text(ux, 375, 'CR ' + upgradePrice(wpn), {
      fontFamily: 'monospace', fontSize: '14px', color: '#f5c542', fontStyle: 'bold'
    }).setOrigin(0.5));

    // ship panel
    const ms = shipStats(this.run.shipTier);
    const maxed = this.run.shipTier >= RARITIES.length - 1;
    const shipBtn = D(this.add.rectangle(ux, 462, 350, 100, 0x111111)
      .setStrokeStyle(2, ms.color)
      .setInteractive({ useHandCursor: true }));
    shipBtn.on('pointerdown', () => this.buyShip());
    D(this.add.image(ux - 140, 462, 'ship' + this.run.shipTier).setScale(1.6));
    D(this.add.text(ux, 430, 'SHIP — ' + ms.name, {
      fontFamily: 'monospace', fontSize: '15px', color: ms.css, fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(ux, 452,
      'HP ' + ms.maxHp + ' · DMG x' + ms.dmgMult.toFixed(2) + ' · SPD ' + ms.speed, {
        fontFamily: 'monospace', fontSize: '12px', color: '#aaaaaa'
      }).setOrigin(0.5));
    if (maxed) {
      D(this.add.text(ux, 478, 'MAX TIER', {
        fontFamily: 'monospace', fontSize: '13px', color: ms.css, fontStyle: 'bold'
      }).setOrigin(0.5));
    } else {
      const next = shipStats(this.run.shipTier + 1);
      D(this.add.text(ux, 474, '→ ' + next.name + ':  +1 HP · DMG x' + next.dmgMult.toFixed(2), {
        fontFamily: 'monospace', fontSize: '12px', color: next.css
      }).setOrigin(0.5));
      D(this.add.text(ux, 494, 'CR ' + shipUpgradePrice(this.run.shipTier), {
        fontFamily: 'monospace', fontSize: '14px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5));
    }
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
