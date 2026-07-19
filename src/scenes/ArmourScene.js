// ArmourScene — the ARMOURY overlay [G].
//
// Its own scene rather than another section bolted into ShopScene, which is
// already 600+ lines: four slots, a rolling offer shelf, upgrades, reforges
// and void forging would have doubled it.
//
// Layout: worn gear down the left (one row per slot), the offer shelf on the
// right. Buying equips straight into the slot and sells whatever was there.
class ArmourScene extends Phaser.Scene {
  constructor() {
    super('Armoury');
  }

  create() {
    this.run = this.registry.get('run');
    if (!this.run.armour) this.run.armour = { helm: null, chest: null, legs: null, boots: null };

    const w = this.scale.width, h = this.scale.height;
    this.ox = Math.round((w - 960) / 2);   // authored for 960, centred on wider screens

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.93).setInteractive();
    this.add.text(w / 2, 26, 'ARMOURY', {
      fontFamily: 'monospace', fontSize: '26px', color: '#4a9df8', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w / 2, 52, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#f5c542'
    }).setOrigin(0.5);

    const close = this.add.text(w - 30, 26, '[X]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on('pointerup', () => this.close());
    this.input.keyboard.on('keydown-G', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.dynObjs = [];
    this.refresh();
  }

  // offers persist across openings so the shelf can't be rerolled for free
  offers() {
    let o = this.registry.get('armourOffers');
    if (!o) {
      o = rollArmourOffers(4, this.run);
      this.registry.set('armourOffers', o);
    }
    return o;
  }

  refresh() {
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    this.creditsText.setText('CR ' + fmtCr(this.run.credits)
      + '   ·   VOID ' + (this.run.voidCredits || 0)
      + '   ·   DEFENSE ' + Math.round(defensePct(this.run)) + '%'
      + '   ·   armour cap: ' + RARITIES[maxArmourRarity(this.run)].name);

    this.drawWorn(D);
    this.drawShelf(D);
  }

  // ---------- worn gear ----------

  drawWorn(D) {
    const x = this.ox + 250;
    D(this.add.text(x, 84, 'WORN', {
      fontFamily: 'monospace', fontSize: '13px', color: '#888888', fontStyle: 'bold'
    }).setOrigin(0.5));

    PILOT_SLOTS.forEach((slot, i) => {
      const y = 116 + i * 96;
      const p = equippedPiece(this.run, slot);
      const col = p ? (p.void ? 0xa85cf0 : RARITIES[p.rarity].color) : 0x444444;

      D(this.add.rectangle(x, y + 28, 420, 88, 0x111111).setStrokeStyle(2, col, p ? 1 : 0.4));
      D(this.add.text(x - 195, y, ARMOUR_SLOTS[slot].name, {
        fontFamily: 'monospace', fontSize: '13px', color: '#888888', fontStyle: 'bold'
      }).setOrigin(0, 0.5));

      if (!p) {
        D(this.add.text(x, y + 30, '— empty —', {
          fontFamily: 'monospace', fontSize: '12px', color: '#555555'
        }).setOrigin(0.5));
        return;
      }

      const label = (p.void ? 'VOID ' : '') + RARITIES[p.rarity].name;
      D(this.add.text(x - 195, y + 20, label + '  LV' + p.level, {
        fontFamily: 'monospace', fontSize: '14px',
        color: p.void ? '#a85cf0' : RARITIES[p.rarity].css, fontStyle: 'bold'
      }).setOrigin(0, 0.5));
      D(this.add.text(x - 195, y + 40,
        '+' + (ARMOUR_SLOTS[slot].def * RARITIES[p.rarity].mult
          * (1 + 0.08 * (p.level - 1)) * (p.void ? VOID_ARMOUR_DEF : 1)).toFixed(1) + '% def'
        + (p.mod ? '  ·  ' + ARMOUR_REFORGES[p.mod].name : ''), {
        fontFamily: 'monospace', fontSize: '11px', color: '#cccccc'
      }).setOrigin(0, 0.5));
      if (p.mod) {
        D(this.add.text(x - 195, y + 56, ARMOUR_REFORGES[p.mod].desc, {
          fontFamily: 'monospace', fontSize: '10px', color: '#888888'
        }).setOrigin(0, 0.5));
      }

      this.slotButton(D, x + 30, y + 30, 'UPGRADE',
        'CR ' + fmtCr(armourUpgradePrice(Object.assign({ slot }, p), this.run)),
        RARITIES[p.rarity].color, () => this.upgrade(slot));
      this.slotButton(D, x + 120, y + 30, p.mod ? 'REROLL' : 'REFORGE',
        'CR ' + fmtCr(armourReforgePrice(p)), 0xa85cf0, () => this.reforge(slot));

      // void forging: UNIQUE only, paid in void credits — the one route past
      // the top of the normal ladder
      if (canVoidForge(p)) {
        this.slotButton(D, x + 210, y + 30, 'VOID FORGE',
          'VOID ' + VOID_ARMOUR_PRICE, 0xa85cf0, () => this.voidForge(slot));
      } else if (p.void) {
        D(this.add.text(x + 210, y + 30, 'VOID FORGED', {
          fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
      }

      // stone reforges for this slot — chosen, not rolled
      armourStoneKeys().forEach((key, k) => {
        const st = ARMOUR_REFORGES[key];
        const owned = p.mod === key;
        // y+70 keeps the row inside its own 88px card (bottom y+72) — at y+74
        // it bled over the next slot's top edge
        const sx = x - 150 + k * 92;
        const btn = D(this.add.rectangle(sx, y + 70, 86, 18, 0x1a1024)
          .setStrokeStyle(1, owned ? 0xa85cf0 : 0x6a4a8a, owned ? 1 : 0.7));
        if (!owned) {
          btn.setInteractive({ useHandCursor: true });
          btn.on('pointerup', () => this.buyStone(slot, key));
        }
        D(this.add.text(sx, y + 70, st.name + (owned ? ' ✓' : ' ◈' + st.stone), {
          fontFamily: 'monospace', fontSize: '9px',
          color: owned ? '#a85cf0'
            : ((this.run.voidCredits || 0) >= st.stone ? '#d0b0f0' : '#666666'),
          fontStyle: 'bold'
        }).setOrigin(0.5));
      });
    });
  }

  slotButton(D, x, y, label, sub, color, fn) {
    const b = D(this.add.rectangle(x, y, 84, 42, 0x161616)
      .setStrokeStyle(1, color).setInteractive({ useHandCursor: true }));
    b.on('pointerup', fn);
    D(this.add.text(x, y - 8, label, {
      fontFamily: 'monospace', fontSize: '10px',
      color: '#' + color.toString(16).padStart(6, '0'), fontStyle: 'bold'
    }).setOrigin(0.5));
    D(this.add.text(x, y + 9, sub, {
      fontFamily: 'monospace', fontSize: '10px', color: '#f5c542'
    }).setOrigin(0.5));
  }

  // ---------- the shelf ----------

  drawShelf(D) {
    const x = this.ox + 720;
    D(this.add.text(x - 90, 84, 'SUPPLY — restocks each floor', {
      fontFamily: 'monospace', fontSize: '13px', color: '#888888', fontStyle: 'bold'
    }).setOrigin(0.5));

    // Waiting a whole floor for a shelf that might roll the same tiers again
    // left nothing to do about a bad restock. Paying to reroll gives the
    // credits a use between floors, like the Supply Station's own reroll.
    const canAfford = this.run.credits >= ARMOUR_REROLL_COST;
    const rr = D(this.add.rectangle(x + 130, 84, 160, 26, 0x111111)
      .setStrokeStyle(1, canAfford ? 0xf5c542 : 0x555555)
      .setInteractive({ useHandCursor: true }));
    rr.on('pointerup', () => this.rerollShelf());
    D(this.add.text(x + 130, 84, 'REROLL  CR ' + fmtCr(ARMOUR_REROLL_COST), {
      fontFamily: 'monospace', fontSize: '12px',
      color: canAfford ? '#f5c542' : '#666666', fontStyle: 'bold'
    }).setOrigin(0.5));

    this.offers().forEach((o, i) => {
      const y = 116 + i * 96;
      const col = RARITIES[o.rarity].color;
      const card = D(this.add.rectangle(x, y + 28, 400, 88, o.sold ? 0x0c0c0c : 0x111111)
        .setStrokeStyle(2, col, o.sold ? 0.25 : 1));
      if (!o.sold) {
        card.setInteractive({ useHandCursor: true });
        card.on('pointerup', () => this.buy(o));
      }

      if (o.sold) {
        D(this.add.text(x, y + 28, 'SOLD', {
          fontFamily: 'monospace', fontSize: '14px', color: '#555555', fontStyle: 'bold'
        }).setOrigin(0.5));
        return;
      }

      D(this.add.text(x - 185, y + 14,
        RARITIES[o.rarity].name + ' ' + ARMOUR_SLOTS[o.slot].name, {
        fontFamily: 'monospace', fontSize: '14px', color: RARITIES[o.rarity].css, fontStyle: 'bold'
      }).setOrigin(0, 0.5));
      D(this.add.text(x - 185, y + 34,
        '+' + (ARMOUR_SLOTS[o.slot].def * RARITIES[o.rarity].mult).toFixed(1) + '% defense', {
        fontFamily: 'monospace', fontSize: '11px', color: '#cccccc'
      }).setOrigin(0, 0.5));
      D(this.add.text(x + 185, y + 28, 'CR ' + fmtCr(o.price), {
        fontFamily: 'monospace', fontSize: '13px',
        color: this.run.credits >= o.price ? '#f5c542' : '#888888', fontStyle: 'bold'
      }).setOrigin(1, 0.5));
    });
  }

  // ---------- actions ----------

  deny(msg) {
    Sfx.denied();
    const t = this.add.text(this.scale.width / 2, this.scale.height - 30, msg || 'NOT ENOUGH CREDITS', {
      fontFamily: 'monospace', fontSize: '13px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(9);
    this.tweens.add({ targets: t, alpha: 0, duration: 1200, onComplete: () => t.destroy() });
  }

  buy(o) {
    if (o.sold) return;
    if (this.run.credits < o.price) { this.deny(); return; }
    this.run.credits -= o.price;
    // the piece coming off is scrapped for half — no inventory to manage
    const old = equippedPiece(this.run, o.slot);
    if (old) {
      const back = Math.round(armourPrice(o.slot, old.rarity) * 0.5);
      this.run.credits += back;
      this.deny('SCRAPPED ' + RARITIES[old.rarity].name + ' — +CR ' + fmtCr(back));
    }
    this.run.armour[o.slot] = { rarity: o.rarity, level: 1, mod: null, void: false };
    o.sold = true;
    Sfx.buy();
    this.after();
  }

  upgrade(slot) {
    const p = equippedPiece(this.run, slot);
    if (!p) return;
    const cost = armourUpgradePrice(Object.assign({ slot }, p), this.run);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    p.level = (p.level || 1) + 1;
    Sfx.levelup();
    this.after();
  }

  rerollShelf() {
    if (this.run.credits < ARMOUR_REROLL_COST) { this.deny(); return; }
    this.run.credits -= ARMOUR_REROLL_COST;
    this.registry.set('armourOffers', rollArmourOffers(4, this.run));
    Sfx.buy();
    this.after();
  }

  reforge(slot) {
    const p = equippedPiece(this.run, slot);
    if (!p) return;
    const cost = armourReforgePrice(p);
    if (this.run.credits < cost) { this.deny(); return; }
    this.run.credits -= cost;
    p.mod = rollArmourReforge(p.mod);
    Sfx.buy();
    this.after();
  }

  // deterministic: you pick the stone you want, no anvil gamble
  buyStone(slot, key) {
    const p = equippedPiece(this.run, slot);
    if (!p) return;
    const st = ARMOUR_REFORGES[key];
    if ((this.run.voidCredits || 0) < st.stone) {
      this.deny('NOT ENOUGH VOID CREDITS');
      return;
    }
    this.run.voidCredits -= st.stone;
    p.mod = key;
    Sfx.levelup();
    this.cameras.main.flash(200, 168, 92, 240);
    this.after();
  }

  voidForge(slot) {
    const p = equippedPiece(this.run, slot);
    if (!canVoidForge(p)) return;
    if ((this.run.voidCredits || 0) < VOID_ARMOUR_PRICE) {
      this.deny('NOT ENOUGH VOID CREDITS');
      return;
    }
    this.run.voidCredits -= VOID_ARMOUR_PRICE;
    p.void = true;
    Sfx.levelup();
    this.cameras.main.flash(300, 168, 92, 240);
    this.after();
  }

  // healing the hull cap after a GIANT roll, redrawing the pilot, saving
  after() {
    const gs = this.scene.get('Game');
    if (gs) {
      this.run.hp = Math.min(this.run.hp, shipStats(this.run).maxHp);
      if (gs.updatePilot) gs.updatePilot();
      if (gs.updateHud) gs.updateHud();
    }
    saveRun(this.run);
    this.refresh();
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
