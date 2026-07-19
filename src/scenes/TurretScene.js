// TurretScene — deployable ground turrets (Y key). Unlocked by MAXING the
// orbital turret bay in the shop. Buy types, level them up, click DEPLOY to
// drop one at the ship's position (max 3 placed; oldest gets replaced).

class TurretScene extends Phaser.Scene {
  constructor() {
    super('Turrets');
  }

  create() {
    this.run = this.registry.get('run');
    if (!this.run.ownedDeps) this.run.ownedDeps = [];
    if (!this.run.depLv) this.run.depLv = {};

    const w = this.scale.width, h = this.scale.height;
    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.92).setInteractive();

    this.add.text(w / 2, 32, 'TURRET FOUNDRY', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 64, 20, '', {
      fontFamily: 'monospace', fontSize: '17px', color: '#f5c542'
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
    this.scrollX = 0;
    this.input.keyboard.on('keydown-Y', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());
    // mouse wheel scrolls the deployable row sideways (more cards than fit)
    this.input.on('wheel', (ptr, objs, dx, dy) => {
      this.scrollX = Phaser.Math.Clamp(this.scrollX - (dy + dx) * 0.5, this.minScrollX || 0, 0);
      this.refresh();
    });

    // gate: shop turret bay must be maxed first
    this.unlocked = (this.run.turret || 0) >= TURRETS.length;
    this.add.text(w / 2, 58,
      this.unlocked
        ? 'deployables drop at your ship · max 3 placed · [Y]/[ESC] close'
        : 'LOCKED — max out the TURRET BAY in the shop [B] to open the foundry', {
        fontFamily: 'monospace', fontSize: '12px',
        color: this.unlocked ? '#555555' : '#e3242b'
      }).setOrigin(0.5);

    this.refresh();
  }

  buyOrDeploy(key) {
    if (!this.unlocked) { this.denyFx(); return; }
    if (!this.run.ownedDeps.includes(key)) {
      const price = DEPLOYABLES[key].price;
      if (this.run.credits < price) { this.denyFx(); return; }
      this.run.credits -= price;
      this.run.ownedDeps.push(key);
      Sfx.buy();
      this.refresh();
    } else {
      // queue placement and drop back into the fight
      this.run.placeRequest = key;
      this.close();
    }
  }

  // n = fast-upgrade count; MAX passes 9999 and buys until credits run out
  upgrade(key, n) {
    if (!this.run.ownedDeps.includes(key)) { this.denyFx(); return; }
    let bought = 0;
    for (let i = 0; i < (n || 1); i++) {
      const lv = depLevel(this.run, key);
      const cost = depLvPrice(lv);
      if (this.run.credits < cost) break;
      this.run.credits -= cost;
      this.run.depLv[key] = lv + 1;
      bought++;
    }
    if (!bought) { this.denyFx(); return; }
    Sfx.levelup();
    this.refresh();
  }

  denyFx() {
    Sfx.denied();
    this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
  }

  refresh() {
    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    // row was authored for 960 wide — center it on wider (mobile) screens
    const ox = Math.round((this.scale.width - 960) / 2);
    // void-only deployables hide until bought in the void bazaar [V]
    const keys = Object.keys(DEPLOYABLES).filter(k =>
      !DEPLOYABLES[k].voidOnly || this.run.ownedDeps.includes(k));
    // how far left the row may scroll so the last card can reach the screen
    const rowRight = ox + 190 + (keys.length - 1) * 290 + 145;
    this.minScrollX = Math.min(0, this.scale.width - 40 - rowRight);
    this.scrollX = Phaser.Math.Clamp(this.scrollX, this.minScrollX, 0);
    // scroll hint when the row overflows
    if (this.minScrollX < 0) {
      D(this.add.text(this.scale.width / 2, this.scale.height - 24, '‹ scroll ›', {
        fontFamily: 'monospace', fontSize: '12px', color: '#555555'
      }).setOrigin(0.5));
    }
    keys.forEach((key, i) => {
      const spec = DEPLOYABLES[key];
      const x = ox + 190 + i * 290 + this.scrollX, y = 280;
      const owned = this.run.ownedDeps.includes(key);
      const lv = depLevel(this.run, key);
      const css = '#' + spec.color.toString(16).padStart(6, '0');

      const card = D(this.add.rectangle(x, y, 250, 250, 0x111111)
        .setStrokeStyle(2, spec.color, this.unlocked ? 1 : 0.4)
        .setInteractive({ useHandCursor: true }));
      card.on('pointerdown', () => this.buyOrDeploy(key));

      D(this.add.image(x, y - 70, 'deturret').setTint(spec.color).setScale(3)
        .setAlpha(this.unlocked ? 1 : 0.4));
      D(this.add.text(x, y - 22, spec.name + (owned ? '  LV' + lv : ''), {
        fontFamily: 'monospace', fontSize: '14px', color: css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y + 2, spec.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: '#cccccc',
        wordWrap: { width: 225 }, align: 'center'
      }).setOrigin(0.5));

      // per-type stat line grows with level
      const stat = key === 'cannon'
        ? 'DMG ' + (4 + 2 * lv) + ' · ' + (1000 / Math.max(350, 950 - 60 * lv)).toFixed(1) + '/s'
        : key === 'frost'
          ? 'slow 55% · radius ' + (150 + 15 * lv)
          : 'heal +' + (2 + lv) + ' / 2s (near)';
      D(this.add.text(x, y + 28, stat, {
        fontFamily: 'monospace', fontSize: '10px', color: '#888888'
      }).setOrigin(0.5));

      D(this.add.text(x, y + 58, owned ? 'CLICK TO DEPLOY' : 'CR ' + fmtCr(spec.price), {
        fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold',
        color: owned ? '#58d858' : '#f5c542'
      }).setOrigin(0.5));

      if (owned) {
        const upBtn = D(this.add.rectangle(x - 30, y + 96, 160, 26, 0x1a1024)
          .setStrokeStyle(1, 0xa85cf0)
          .setInteractive({ useHandCursor: true }));
        upBtn.on('pointerdown', (ptr, lx, ly, event) => {
          event.stopPropagation();
          this.upgrade(key);
        });
        D(this.add.text(x - 30, y + 96, 'LV' + lv + '→' + (lv + 1) + ' CR ' + fmtCr(depLvPrice(lv)), {
          fontFamily: 'monospace', fontSize: '10px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
        const maxBtn = D(this.add.rectangle(x + 82, y + 96, 55, 26, 0x181818)
          .setStrokeStyle(1, 0xa85cf0, 0.7)
          .setInteractive({ useHandCursor: true }));
        maxBtn.on('pointerdown', (ptr, lx, ly, event) => {
          event.stopPropagation();
          this.upgrade(key, Infinity);
        });
        D(this.add.text(x + 82, y + 96, 'MAX', {
          fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
      }
    });
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
