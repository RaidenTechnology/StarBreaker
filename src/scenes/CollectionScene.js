// CollectionScene — [C] overlay: milestone counters with permanent bonuses.

class CollectionScene extends Phaser.Scene {
  constructor() {
    super('Collections');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width;

    this.add.rectangle(w / 2, this.scale.height / 2, w, this.scale.height, 0x000000, 0.92)
      .setInteractive();

    this.add.text(w / 2, 40, 'COLLECTIONS', {
      fontFamily: 'monospace', fontSize: '26px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 68, 'every milestone pays credits + a permanent bonus · [C]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    // visible ✕ — in fullscreen ESC exits the browser instead of the overlay
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerdown', () => this.close());

    Object.keys(COLLECTIONS).forEach((key, i) => {
      const c = COLLECTIONS[key];
      const y = 140 + i * 95;
      const count = colCounter(this.run, key);
      const tier = colTier(this.run, key);
      const next = tier < c.tiers.length ? c.tiers[tier] : null;

      this.add.rectangle(w / 2, y, 760, 80, 0x111111).setStrokeStyle(1, 0xa85cf0, 0.5);

      this.add.text(w / 2 - 360, y - 22, c.name, {
        fontFamily: 'monospace', fontSize: '16px', color: '#f2f2f2', fontStyle: 'bold'
      }).setOrigin(0, 0.5);
      // tier pips
      for (let t = 0; t < c.tiers.length; t++) {
        this.add.rectangle(w / 2 - 200 + t * 26, y - 22, 18, 10,
          t < tier ? 0xa85cf0 : 0x333333);
      }
      this.add.text(w / 2 + 360, y - 22,
        next !== null ? count + ' / ' + next : 'MAXED — ' + count, {
        fontFamily: 'monospace', fontSize: '14px',
        color: next !== null ? '#f5c542' : '#58d858', fontStyle: 'bold'
      }).setOrigin(1, 0.5);

      // progress bar toward the next tier
      const prev = tier > 0 ? c.tiers[tier - 1] : 0;
      const frac = next !== null
        ? Math.min(1, (count - prev) / (next - prev)) : 1;
      this.add.rectangle(w / 2 - 360, y + 8, 720, 8, 0x222222).setOrigin(0, 0.5);
      this.add.rectangle(w / 2 - 360, y + 8, 720 * frac, 8, 0xa85cf0).setOrigin(0, 0.5);

      this.add.text(w / 2 - 360, y + 26, c.bonus + '  ·  active: tier ' + tier, {
        fontFamily: 'monospace', fontSize: '11px', color: '#888888'
      }).setOrigin(0, 0.5);
    });

    this.input.keyboard.on('keydown-C', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
