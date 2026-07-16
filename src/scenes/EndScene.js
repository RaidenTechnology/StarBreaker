class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  init(data) {
    this.penalty = data.penalty || 0;
    this.credits = data.credits || 0;
    this.diff = data.diff || 'VERY EASY';
  }

  create() {
    const cx = this.scale.width / 2, cy = this.scale.height / 2;

    for (let i = 0; i < 60; i++) {
      this.add.image(
        Phaser.Math.Between(0, this.scale.width),
        Phaser.Math.Between(0, this.scale.height),
        'pixel'
      ).setAlpha(Phaser.Math.FloatBetween(0.1, 0.6));
    }

    this.add.text(cx, cy - 100, 'SHIP WRECKED', {
      fontFamily: 'monospace', fontSize: '48px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.add.text(cx, cy - 58, 'thrown back to floor 1 — ' + this.diff, {
      fontFamily: 'monospace', fontSize: '16px', color: '#ff8830'
    }).setOrigin(0.5);

    this.add.text(cx, cy - 34, 'SALVAGE FEE  -CR ' + fmtCr(this.penalty), {
      fontFamily: 'monospace', fontSize: '22px', color: '#e3242b'
    }).setOrigin(0.5);

    this.add.text(cx, cy + 2, 'CR ' + fmtCr(this.credits) + ' remaining', {
      fontFamily: 'monospace', fontSize: '18px', color: '#f5c542'
    }).setOrigin(0.5);

    this.add.text(cx, cy + 34, 'weapons, gear & skills kept — the climb starts over', {
      fontFamily: 'monospace', fontSize: '14px', color: '#aaaaaa'
    }).setOrigin(0.5);

    const again = this.add.text(cx, cy + 100, '[ REPAIR & RELAUNCH ]', {
      fontFamily: 'monospace', fontSize: '22px', color: '#f2f2f2'
    }).setOrigin(0.5);

    this.tweens.add({
      targets: again, alpha: 0.3, duration: 600, yoyo: true, repeat: -1
    });

    this.input.once('pointerdown', () => {
      Sfx.blip();
      this.scene.start('Game', { fresh: false });
    });
  }
}
