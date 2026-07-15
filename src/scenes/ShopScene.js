// ShopScene — overlay launched on top of a paused GameScene.
// Spend credits on new weapons (rarity-rolled) or upgrade the active one.

class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.85)
      .setInteractive();   // swallow clicks so the game below never fires

    this.add.text(w / 2, 42, 'SUPPLY STATION', {
      fontFamily: 'monospace', fontSize: '30px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 74, 'click an item to buy · [B]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '13px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 24, 30, '', {
      fontFamily: 'monospace', fontSize: '22px', color: '#f5c542'
    }).setOrigin(1, 0);

    this.offers = rollOffers(3);
    this.offers.forEach((o, i) => this.makeOfferCard(o, 190 + i * 290, 240));

    // upgrade panel for the active weapon
    this.upgradeRect = this.add.rectangle(w / 2, h - 90, 560, 78, 0x111111)
      .setInteractive({ useHandCursor: true });
    this.upgradeTitle = this.add.text(w / 2, h - 110, '', {
      fontFamily: 'monospace', fontSize: '16px', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.upgradeInfo = this.add.text(w / 2, h - 84, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#aaaaaa'
    }).setOrigin(0.5);
    this.upgradeCost = this.add.text(w / 2, h - 62, '', {
      fontFamily: 'monospace', fontSize: '15px', color: '#f5c542'
    }).setOrigin(0.5);
    this.upgradeRect.on('pointerdown', () => this.buyUpgrade());

    this.input.keyboard.on('keydown-B', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  makeOfferCard(o, x, y) {
    const t = WEAPON_TYPES[o.type], r = RARITIES[o.rarity];
    const stats = weaponStats({ type: o.type, rarity: o.rarity, level: 1 });

    const card = this.add.rectangle(x, y, 240, 200, 0x111111)
      .setStrokeStyle(2, r.color)
      .setInteractive({ useHandCursor: true });

    const parts = [
      this.add.text(x, y - 70, t.name, {
        fontFamily: 'monospace', fontSize: '22px', color: r.css, fontStyle: 'bold'
      }).setOrigin(0.5),
      this.add.text(x, y - 44, r.name, {
        fontFamily: 'monospace', fontSize: '14px', color: r.css
      }).setOrigin(0.5),
      this.add.text(x, y - 6,
        'DMG  ' + (Math.round(stats.damage * 10) / 10) + (t.count > 1 ? ' x' + t.count : '') +
        '\nRATE ' + (1000 / stats.fireRate).toFixed(1) + '/s', {
          fontFamily: 'monospace', fontSize: '14px', color: '#cccccc', align: 'center'
        }).setOrigin(0.5),
      this.add.text(x, y + 46, 'CR ' + o.price, {
        fontFamily: 'monospace', fontSize: '18px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5),
      this.add.text(x, y + 78, this.run.weapons.length >= MAX_WEAPON_SLOTS
        ? 'slots full — replaces active' : '', {
          fontFamily: 'monospace', fontSize: '11px', color: '#e3242b'
        }).setOrigin(0.5)
    ];

    card.on('pointerdown', () => this.buyOffer(o, card, parts));
  }

  buyOffer(o, card, parts) {
    if (o.sold) return;
    if (this.run.credits < o.price) { this.deny(); return; }

    this.run.credits -= o.price;
    o.sold = true;

    const newWeapon = { type: o.type, rarity: o.rarity, level: 1 };
    if (this.run.weapons.length < MAX_WEAPON_SLOTS) {
      this.run.weapons.push(newWeapon);
      this.run.active = this.run.weapons.length - 1;
    } else {
      this.run.weapons[this.run.active] = newWeapon;
    }

    Sfx.buy();
    card.setAlpha(0.25).disableInteractive();
    parts.forEach(p => p.setAlpha(0.25));
    this.add.text(card.x, card.y, 'SOLD', {
      fontFamily: 'monospace', fontSize: '28px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setAngle(-12);
    this.refresh();
  }

  buyUpgrade() {
    const wpn = this.run.weapons[this.run.active];
    const cost = upgradePrice(wpn);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    wpn.level++;
    Sfx.buy();
    this.refresh();
  }

  deny() {
    Sfx.denied();
    this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
  }

  refresh() {
    this.creditsText.setText('CR ' + this.run.credits);

    const wpn = this.run.weapons[this.run.active];
    const r = RARITIES[wpn.rarity];
    const st = weaponStats(wpn);
    this.upgradeRect.setStrokeStyle(2, r.color);
    this.upgradeTitle.setText('UPGRADE ACTIVE — ' + st.name + ' · ' + r.name + ' · LV' + wpn.level)
      .setColor(r.css);
    this.upgradeInfo.setText(
      'DMG ' + (Math.round(st.damage * 10) / 10) +
      ' → ' + (Math.round(weaponStats({ ...wpn, level: wpn.level + 1 }).damage * 10) / 10) +
      '   RATE ' + (1000 / st.fireRate).toFixed(1) + '/s'
    );
    this.upgradeCost.setText('CR ' + upgradePrice(wpn));
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
