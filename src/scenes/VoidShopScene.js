// VoidShopScene — the Void Bazaar overlay (V key). Everything here trades in
// VOID credits earned from Guests of the Void kills (and the odd chest):
// credit exchange, the three void weapons (leveled to POWER 2000 → evolution),
// the VOID DRAGON pet and the VOID TRIGGER deployable.

class VoidShopScene extends Phaser.Scene {
  constructor() {
    super('VoidShop');
  }

  create() {
    this.run = this.registry.get('run');
    if (!this.run.voidWeapons) this.run.voidWeapons = {};   // runs older than the event
    if (this.run.voidCredits === undefined) this.run.voidCredits = 0;
    if (!this.run.voidUnlocked) this.run.voidUnlocked = {}; // weapons already paid for (switch is free after)
    if (!this.run.ownedPets) this.run.ownedPets = [];
    if (!this.run.ownedDeps) this.run.ownedDeps = [];

    const w = this.scale.width, h = this.scale.height;
    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.92).setInteractive();

    this.add.text(w / 2, 26, 'VOID BAZAAR', {
      fontFamily: 'monospace', fontSize: '24px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 50,
      'guests pay in VOID credits · POWER 2000 evolves a weapon · [V]/[ESC] close', {
        fontFamily: 'monospace', fontSize: '11px', color: '#555555'
      }).setOrigin(0.5);

    this.voidText = this.add.text(w - 64, 12, '', {
      fontFamily: 'monospace', fontSize: '17px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(1, 0);
    this.creditsText = this.add.text(w - 64, 34, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#f5c542'
    }).setOrigin(1, 0);

    // visible ✕ — in fullscreen ESC exits the browser instead of the overlay
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerup', () => this.close());

    this.dynObjs = [];
    this.input.keyboard.on('keydown-V', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  spend(vc) {
    if ((this.run.voidCredits || 0) < vc) {
      Sfx.denied();
      this.tweens.add({ targets: this.voidText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
      return false;
    }
    this.run.voidCredits -= vc;
    return true;
  }

  refresh() {
    this.voidText.setText('VOID ' + fmtCr(this.run.voidCredits || 0));
    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };
    const ox = Math.round((this.scale.width - 960) / 2);

    // ---- credit exchange (top strip) ----
    const ex = D(this.add.rectangle(ox + 480, 92, 480, 40, 0x141018)
      .setStrokeStyle(1, 0xf5c542, 0.8).setInteractive({ useHandCursor: true }));
    D(this.add.text(ox + 480, 92,
      'EXCHANGE: ' + VOID_EXCHANGE.vc + ' VOID → CR ' + fmtCr(VOID_EXCHANGE.cr), {
        fontFamily: 'monospace', fontSize: '13px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5));
    ex.on('pointerdown', () => {
      if (!this.spend(VOID_EXCHANGE.vc)) return;
      this.run.credits += VOID_EXCHANGE.cr;
      Sfx.buy();
      this.refresh();
    });

    // ---- the three void weapons — exclusive pick: buying one replaces the
    // ship's whole slot loadout. The other two aren't gone for good though —
    // SWITCH carries the current level over to the new weapon. ----
    const chosen = voidWeaponChosen(this.run);
    Object.keys(VOID_WEAPONS).forEach((key, i) => {
      const s = VOID_WEAPONS[key];
      const lv = voidWpnLevel(this.run, key);
      const owned = lv > 0;
      const evolved = owned && voidWpnPower(lv) >= VOID_EVO_POWER;
      const switchable = !owned && chosen;
      const css = '#' + s.color.toString(16).padStart(6, '0');
      const x = ox + 190 + i * 290, y = 235;

      D(this.add.rectangle(x, y, 270, 195, evolved ? 0x1c1424 : 0x111111)
        .setStrokeStyle(evolved ? 3 : 1, s.color, switchable ? 0.5 : 0.7));
      D(this.add.text(x, y - 78, evolved ? s.evoName : s.name, {
        fontFamily: 'monospace', fontSize: '14px', color: css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y - 40, s.desc, {
        fontFamily: 'monospace', fontSize: '10px', color: switchable ? '#999999' : '#cccccc',
        align: 'center', wordWrap: { width: 250 }
      }).setOrigin(0.5));

      if (switchable) {
        const curLv = voidWpnLevel(this.run, chosen);
        // first switch to a weapon costs the void-credit price gap vs the
        // current one (only when the new one is pricier); free forever after
        const cost = this.run.voidUnlocked[key]
          ? 0 : Math.max(0, s.price - VOID_WEAPONS[chosen].price);
        const btn = D(this.add.rectangle(x, y + 42, 220, 44, 0x1a1024)
          .setStrokeStyle(1, s.color, 0.8).setInteractive({ useHandCursor: true }));
        D(this.add.text(x, y + 34,
          'SWITCH — carry over LV' + curLv + (cost ? ' · ' + cost + ' VOID' : ' · FREE'), {
          fontFamily: 'monospace', fontSize: '12px', color: css, fontStyle: 'bold'
        }).setOrigin(0.5));
        D(this.add.text(x, y + 52, 'drops ' + VOID_WEAPONS[chosen].name + ' progress', {
          fontFamily: 'monospace', fontSize: '9px', color: '#e3242b'
        }).setOrigin(0.5));
        btn.on('pointerdown', () => {
          if (!this.spend(cost)) return;   // 0-cost always succeeds
          this.run.voidUnlocked[key] = true;
          const carryLv = this.run.voidWeapons[chosen] || 0;
          delete this.run.voidWeapons[chosen];
          this.run.voidWeapons[key] = carryLv;
          Sfx.buy();
          this.refresh();
        });
      } else if (!owned) {
        const buy = D(this.add.rectangle(x, y + 42, 220, 44, 0x1a1024)
          .setStrokeStyle(1, 0xa85cf0).setInteractive({ useHandCursor: true }));
        D(this.add.text(x, y + 36, 'BUY — ' + s.price + ' VOID', {
          fontFamily: 'monospace', fontSize: '12px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
        D(this.add.text(x, y + 52, 'replaces your weapon loadout', {
          fontFamily: 'monospace', fontSize: '9px', color: '#e3242b'
        }).setOrigin(0.5));
        buy.on('pointerdown', () => {
          if (!this.spend(s.price)) return;
          this.run.voidWeapons[key] = 1;
          this.run.voidUnlocked[key] = true;   // paid once, free to switch back to later
          // the void weapon takes over the ship entirely — old slot
          // weapons are gone, only this one "slot" remains
          this.run.weapons = [];
          this.run.active = 0;
          Sfx.buy();
          this.refresh();
        });
      } else {
        D(this.add.text(x, y + 8,
          'LV ' + lv + ' · POWER ' + fmtCr(voidWpnPower(lv))
          + (evolved ? '' : ' / ' + fmtCr(VOID_EVO_POWER)), {
            fontFamily: 'monospace', fontSize: '11px',
            color: evolved ? css : '#f2f2f2', fontStyle: 'bold'
          }).setOrigin(0.5));
        // +1 and +10 level buttons (VOID credits)
        [[1, -60], [10, 68]].forEach(([n, offX]) => {
          const btn = D(this.add.rectangle(x + offX, y + 55, n === 1 ? 118 : 110, 30, 0x1a1024)
            .setStrokeStyle(1, 0xa85cf0).setInteractive({ useHandCursor: true }));
          const cost = n === 1
            ? voidWpnLvPrice(lv)
            : Array.from({ length: 10 }, (_, k) => voidWpnLvPrice(lv + k)).reduce((a, b) => a + b, 0);
          D(this.add.text(x + offX, y + 55, '+' + n + ' · ' + cost + ' VOID', {
            fontFamily: 'monospace', fontSize: '10px', color: '#a85cf0', fontStyle: 'bold'
          }).setOrigin(0.5));
          btn.on('pointerdown', () => {
            if (!this.spend(cost)) return;
            this.run.voidWeapons[key] = lv + n;
            Sfx.levelup();
            this.refresh();
          });
        });
      }
    });

    // ---- dragon pet + void trigger deployable ----
    [
      {
        name: 'VOID DRAGON', desc: PETS.dragon.desc, price: VOID_DRAGON_PRICE,
        owned: this.run.ownedPets.includes('dragon'), note: 'deploy & level it in the Pet Bay [E]',
        buy: () => {
          this.run.ownedPets.push('dragon');
          this.run.activePet = 'dragon';
        }
      },
      {
        name: 'VOID TRIGGER', desc: DEPLOYABLES.voidspin.desc, price: VOID_TURRET_PRICE,
        owned: this.run.ownedDeps.includes('voidspin'), note: 'placed at your ship · manage in [Y]',
        buy: () => {
          this.run.ownedDeps.push('voidspin');
          this.run.placeRequest = 'voidspin';   // plops down the moment you return
        }
      }
    ].forEach((it, i) => {
      const x = ox + 300 + i * 360, y = 425;
      D(this.add.rectangle(x, y, 340, 130, 0x111111).setStrokeStyle(1, 0xa85cf0, 0.7));
      D(this.add.text(x, y - 45, it.name, {
        fontFamily: 'monospace', fontSize: '14px', color: '#a85cf0', fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y - 14, it.desc + '\n' + it.note, {
        fontFamily: 'monospace', fontSize: '10px', color: '#cccccc',
        align: 'center', wordWrap: { width: 320 }
      }).setOrigin(0.5));
      if (it.owned) {
        D(this.add.text(x, y + 42, 'OWNED', {
          fontFamily: 'monospace', fontSize: '12px', color: '#58d858', fontStyle: 'bold'
        }).setOrigin(0.5));
      } else {
        const btn = D(this.add.rectangle(x, y + 42, 200, 30, 0x1a1024)
          .setStrokeStyle(1, 0xa85cf0).setInteractive({ useHandCursor: true }));
        D(this.add.text(x, y + 42, 'BUY — ' + it.price + ' VOID', {
          fontFamily: 'monospace', fontSize: '12px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
        btn.on('pointerdown', () => {
          if (!this.spend(it.price)) return;
          it.buy();
          Sfx.buy();
          this.refresh();
        });
      }
    });
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
