// SkillScene — skill TREE overlay (T key). Grows upward: tier 0 sits at the
// bottom, scroll (mouse wheel / drag) climbs toward the more valuable skills.
// Nodes unlock with lifetime asteroids broken (XP gate) + credits (cost).

const SKILL_TIER_H = 132;         // vertical distance between tiers
const SKILL_COL_W = 280;          // horizontal distance between columns

class SkillScene extends Phaser.Scene {
  constructor() {
    super('Skills');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.92).setInteractive();

    // scrollable world: nodes live in this container, header stays fixed
    this.tree = this.add.container(0, 0);
    this.scroll = 0;
    const maxTier = Math.max(...SKILLS.map(s => s.tier));
    this.maxScroll = Math.max(0, (maxTier + 1) * SKILL_TIER_H - (h - 220));

    // wheel up = climb the tree (tree slides down revealing higher tiers)
    this.input.on('wheel', (p, objs, dx, dy) => {
      this.scroll = Phaser.Math.Clamp(this.scroll - dy * 0.6, 0, this.maxScroll);
      this.tree.y = this.scroll;
    });

    // fixed header
    this.add.rectangle(w / 2, 40, w, 80, 0x000000, 0.85).setDepth(5);
    this.add.text(w / 2, 26, 'SKILL TREE', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6);
    this.add.text(w / 2, 52, 'scroll up the tree — higher tiers, stronger skills · [T]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5).setDepth(6);

    this.creditsText = this.add.text(w - 64, 18, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#f5c542'
    }).setOrigin(1, 0).setDepth(6);

    // visible ✕ — in fullscreen ESC exits the browser instead of the overlay
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerdown', () => this.close());
    this.rocksText = this.add.text(24, 18, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#9a9a9a'
    }).setDepth(6);

    this.dynObjs = [];

    this.input.keyboard.on('keydown-T', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  // node center in tree-container coordinates (tier 0 near the bottom)
  nodePos(s) {
    return {
      x: this.scale.width / 2 + s.col * SKILL_COL_W,
      y: this.scale.height - 130 - s.tier * SKILL_TIER_H
    };
  }

  buy(s) {
    const state = skillState(this.run, s);
    if (state !== 'available') { Sfx.denied(); return; }
    const cost = skillCost(this.run, s);
    if (this.run.credits < cost) {
      Sfx.denied();
      this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
      return;
    }
    this.run.credits -= cost;
    if (s.costs) {
      if (!this.run.skillLv) this.run.skillLv = {};
      this.run.skillLv[s.id] = skillLevel(this.run, s.id) + 1;
    }
    if (!hasSkill(this.run, s.id)) this.run.skills.push(s.id);
    Sfx.levelup();
    // a freshly bought skill can complete a weapon's evolution pairing
    checkEvolutions(this.run).forEach(name => {
      const t = this.add.text(this.scale.width / 2, 74, 'WEAPON EVOLVED — ' + name, {
        fontFamily: 'monospace', fontSize: '15px', color: '#35e0d0', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(7);
      this.tweens.add({ targets: t, alpha: 0, duration: 2200, onComplete: () => t.destroy() });
    });
    this.refresh();
  }

  refresh() {
    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.rocksText.setText('ROCKS BROKEN  ' + this.run.totalBroken);
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); this.tree.add(o); return o; };

    // prerequisite branches first, so cards draw over them
    const lines = D(this.add.graphics());
    SKILLS.forEach(s => {
      if (!s.req) return;
      const from = this.nodePos(SKILLS.find(k => k.id === s.req));
      const to = this.nodePos(s);
      const on = hasSkill(this.run, s.req);
      lines.lineStyle(2, on ? 0x58d858 : 0x333333, on ? 0.9 : 0.6);
      lines.lineBetween(from.x, from.y - 48, to.x, to.y + 48);
    });

    SKILLS.forEach(s => {
      const { x, y } = this.nodePos(s);
      const state = skillState(this.run, s);

      const border = state === 'unlocked' ? 0x58d858
                   : state === 'available' ? 0xf2f2f2 : 0x444444;
      const card = D(this.add.rectangle(x, y, 240, 96,
        state === 'unlocked' ? 0x102310 : 0x111111)
        .setStrokeStyle(2, border, state === 'locked' ? 0.5 : 1));
      if (state === 'available') {
        card.setInteractive({ useHandCursor: true });
        card.on('pointerdown', () => this.buy(s));
      }

      const titleColor = state === 'unlocked' ? '#58d858'
                       : state === 'available' ? '#f2f2f2' : '#666666';
      D(this.add.text(x, y - 30, s.name, {
        fontFamily: 'monospace', fontSize: '14px', color: titleColor, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y - 11, s.desc, {
        fontFamily: 'monospace', fontSize: '11px', color: state === 'locked' ? '#555555' : '#cccccc'
      }).setOrigin(0.5));

      const lv = skillLevel(this.run, s.id);
      const maxLv = skillMaxLevel(s);
      if (state === 'unlocked') {
        D(this.add.text(x, y + 20, s.costs ? 'MAX — LV ' + maxLv : 'UNLOCKED', {
          fontFamily: 'monospace', fontSize: '12px', color: '#58d858', fontStyle: 'bold'
        }).setOrigin(0.5));
      } else {
        const rockOk = this.run.totalBroken >= s.reqBroken;
        const prereqOk = !s.req || hasSkill(this.run, s.req);
        D(this.add.text(x, y + 10,
          s.reqBroken + ' rocks' + (s.costs ? ' · LV ' + lv + '/' + maxLv : ''), {
          fontFamily: 'monospace', fontSize: '11px', color: rockOk ? '#58d858' : '#e3242b'
        }).setOrigin(0.5));
        if (!prereqOk) {
          const reqName = SKILLS.find(k => k.id === s.req).name;
          D(this.add.text(x, y + 28, 'needs ' + reqName, {
            fontFamily: 'monospace', fontSize: '10px', color: '#e3242b'
          }).setOrigin(0.5));
        } else {
          D(this.add.text(x, y + 28,
            (s.costs && lv > 0 ? 'LV ' + (lv + 1) + ' — ' : '') + 'CR ' + fmtCr(skillCost(this.run, s)), {
            fontFamily: 'monospace', fontSize: '12px', color: '#f5c542', fontStyle: 'bold'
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
