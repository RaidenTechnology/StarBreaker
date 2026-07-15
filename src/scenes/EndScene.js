class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  init(data) {
    this.credits = data.credits || 0;
    this.level = data.level || 1;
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

    this.add.text(cx, cy - 90, 'SHIP DESTROYED', {
      fontFamily: 'monospace', fontSize: '48px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.add.text(cx, cy - 20, 'CREDITS EARNED  CR ' + this.credits, {
      fontFamily: 'monospace', fontSize: '26px', color: '#f5c542'
    }).setOrigin(0.5);

    this.add.text(cx, cy + 18, 'REACHED  LV ' + this.level + ' · ' + levelName(this.level), {
      fontFamily: 'monospace', fontSize: '18px', color: '#f2f2f2'
    }).setOrigin(0.5);

    const again = this.add.text(cx, cy + 90, '[ CLICK TO RELAUNCH ]', {
      fontFamily: 'monospace', fontSize: '20px', color: '#f2f2f2'
    }).setOrigin(0.5);

    this.tweens.add({
      targets: again, alpha: 0.3, duration: 600, yoyo: true, repeat: -1
    });

    this.input.once('pointerdown', () => {
      Sfx.blip();
      this.scene.start('Game', { fresh: true });
    });
  }
}
