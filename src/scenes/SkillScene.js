// SkillScene — skill tree overlay (T key). Nodes unlock with lifetime
// asteroids broken (XP gate) + credits (cost). Prereqs chain some nodes.

class SkillScene extends Phaser.Scene {
  constructor() {
    super('Skills');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.88).setInteractive();

    this.add.text(w / 2, 34, 'SKILL TREE', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 62, 'unlock with broken rocks + credits · [T]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 24, 22, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#f5c542'
    }).setOrigin(1, 0);
    this.rocksText = this.add.text(24, 22, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#9a9a9a'
    });

    this.dynObjs = [];

    this.input.keyboard.on('keydown-T', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  buy(s) {
    const state = skillState(this.run, s);
    if (state !== 'available') { Sfx.denied(); return; }
    if (this.run.credits < s.cost) {
      Sfx.denied();
      this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
      return;
    }
    this.run.credits -= s.cost;
    this.run.skills.push(s.id);
    Sfx.levelup();
    this.refresh();
  }

  refresh() {
    this.creditsText.setText('CR ' + this.run.credits);
    this.rocksText.setText('ROCKS BROKEN  ' + this.run.totalBroken);
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    SKILLS.forEach((s, i) => {
      const x = 190 + (i % 3) * 290;
      const y = 190 + Math.floor(i / 3) * 170;
      const state = skillState(this.run, s);

      const border = state === 'unlocked' ? 0x58d858
                   : state === 'available' ? 0xf2f2f2 : 0x444444;
      const card = D(this.add.rectangle(x, y, 260, 140,
        state === 'unlocked' ? 0x102310 : 0x111111)
        .setStrokeStyle(2, border, state === 'locked' ? 0.5 : 1));
      if (state === 'available') {
        card.setInteractive({ useHandCursor: true });
        card.on('pointerdown', () => this.buy(s));
      }

      const titleColor = state === 'unlocked' ? '#58d858'
                       : state === 'available' ? '#f2f2f2' : '#666666';
      D(this.add.text(x, y - 42, s.name, {
        fontFamily: 'monospace', fontSize: '17px', color: titleColor, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y - 14, s.desc, {
        fontFamily: 'monospace', fontSize: '13px', color: state === 'locked' ? '#555555' : '#cccccc'
      }).setOrigin(0.5));

      if (state === 'unlocked') {
        D(this.add.text(x, y + 30, 'UNLOCKED', {
          fontFamily: 'monospace', fontSize: '14px', color: '#58d858', fontStyle: 'bold'
        }).setOrigin(0.5));
      } else {
        const rockOk = this.run.totalBroken >= s.reqBroken;
        const prereqOk = !s.req || hasSkill(this.run, s.req);
        D(this.add.text(x, y + 16, s.reqBroken + ' rocks', {
          fontFamily: 'monospace', fontSize: '12px', color: rockOk ? '#58d858' : '#e3242b'
        }).setOrigin(0.5));
        if (!prereqOk) {
          const reqName = SKILLS.find(k => k.id === s.req).name;
          D(this.add.text(x, y + 34, 'needs ' + reqName, {
            fontFamily: 'monospace', fontSize: '11px', color: '#e3242b'
          }).setOrigin(0.5));
        } else {
          D(this.add.text(x, y + 36, 'CR ' + s.cost, {
            fontFamily: 'monospace', fontSize: '14px', color: '#f5c542', fontStyle: 'bold'
          }).setOrigin(0.5));
        }
      }
    });
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
