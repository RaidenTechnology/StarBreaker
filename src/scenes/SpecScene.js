// SpecScene — the doctrine choice, offered once per run on reaching floor 5.
//
// This is the game's only genuinely exclusive decision. Everything else
// stacks, so two runs used to converge on the same "take everything" build
// by floor 20. Picking a doctrine opens its half of the skill tree and
// CLOSES the other two, which is what makes a second run play differently.
//
// There is no back button on purpose. The overlay cannot be dismissed.
class SpecScene extends Phaser.Scene {
  constructor() {
    super('Spec');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.94).setInteractive();

    this.add.text(w / 2, 54, 'CHOOSE YOUR DOCTRINE', {
      fontFamily: 'monospace', fontSize: '30px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 86, 'this choice is permanent for the run — the other two paths close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#e3242b'
    }).setOrigin(0.5);

    const keys = Object.keys(SPECS);
    keys.forEach((key, i) => {
      const s = SPECS[key];
      const x = w / 2 + (i - (keys.length - 1) / 2) * 300;
      const y = h / 2 + 10;

      const card = this.add.rectangle(x, y, 280, 250, 0x101010)
        .setStrokeStyle(2, s.color)
        .setInteractive({ useHandCursor: true });
      card.on('pointerover', () => card.setFillStyle(0x1c1c1c).setStrokeStyle(4, s.color));
      card.on('pointerout', () => card.setFillStyle(0x101010).setStrokeStyle(2, s.color));
      card.on('pointerup', () => this.pick(key));

      this.add.text(x, y - 96, s.name, {
        fontFamily: 'monospace', fontSize: '20px', color: s.css, fontStyle: 'bold'
      }).setOrigin(0.5);

      this.add.text(x, y - 46, s.desc, {
        fontFamily: 'monospace', fontSize: '13px', color: '#f2f2f2',
        wordWrap: { width: 250 }, align: 'center'
      }).setOrigin(0.5);

      this.add.text(x, y + 30, s.detail, {
        fontFamily: 'monospace', fontSize: '11px', color: '#888888',
        wordWrap: { width: 250 }, align: 'center'
      }).setOrigin(0.5);

      // spell out exactly which nodes this doctrine shuts you out of —
      // an exclusive choice the player cannot see the cost of is a trap
      const lost = Object.keys(SPECS)
        .filter(k => k !== key)
        .reduce((acc, k) => acc.concat(SPECS[k].owns), [])
        .filter(id => !s.owns.includes(id)).length;
      this.add.text(x, y + 104, 'closes ' + lost + ' skill nodes', {
        fontFamily: 'monospace', fontSize: '10px', color: '#555555'
      }).setOrigin(0.5);
    });

    this.add.text(w / 2, h - 34, 'unclaimed nodes stay open to everyone', {
      fontFamily: 'monospace', fontSize: '11px', color: '#555555'
    }).setOrigin(0.5);
  }

  pick(key) {
    this.run.spec = key;
    Sfx.levelup();
    saveRun(this.run);
    this.scene.stop();
    this.scene.resume('Game');
    const gs = this.scene.get('Game');
    if (gs) {
      gs.popup(gs.ship.x, gs.ship.y - 50, SPECS[key].name, SPECS[key].css);
      gs.updateHud();
    }
  }
}
