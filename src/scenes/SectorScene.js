// SectorScene — after each floor (LV4+), the player picks the next sector's
// risk level: higher rewards for tougher pirates and a harsher death penalty.

class SectorScene extends Phaser.Scene {
  constructor() {
    super('Sector');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.9).setInteractive();

    this.add.text(w / 2, h / 2 - 150, 'CHOOSE YOUR SECTOR', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, h / 2 - 120, 'risk is yours to take — applies to this floor', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    Object.keys(SECTORS).forEach((key, i) => {
      const s = SECTORS[key];
      const x = w / 2 + (i - 1) * 270, y = h / 2 + 20;

      const card = this.add.rectangle(x, y, 240, 170, 0x111111)
        .setStrokeStyle(2, s.color)
        .setInteractive({ useHandCursor: true });
      card.on('pointerover', () => card.setFillStyle(0x1e1e1e));
      card.on('pointerout', () => card.setFillStyle(0x111111));
      card.on('pointerdown', () => this.pick(key));

      this.add.text(x, y - 55, s.name, {
        fontFamily: 'monospace', fontSize: '16px', color: s.css, fontStyle: 'bold'
      }).setOrigin(0.5);
      this.add.text(x, y + 5, s.desc, {
        fontFamily: 'monospace', fontSize: '12px', color: '#cccccc',
        align: 'center', lineSpacing: 6
      }).setOrigin(0.5);
    });
  }

  pick(key) {
    this.run.sector = key;
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
