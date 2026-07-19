// SkillScene — STAGED skill tree overlay (T key). No scrolling: skills come
// in three stages (early → mid → top) and only unlocked stages are shown.
// Owning EVERY skill of a stage reveals the next one — a surprise ladder.
// ◀ ▶ arrows browse cleared stages, so multi-level skills stay upgradable.
// Nodes unlock with lifetime asteroids broken (XP gate) + credits (cost).

const SKILL_COL_W = 280;          // horizontal distance between columns

// stage boundaries by tier (see SKILLS in gamedata.js)
const SKILL_STAGES = [
  { name: 'STAGE I — ROOKIE CIRCUIT',  t0: 0,  t1: 4 },
  { name: 'STAGE II — VETERAN CIRCUIT', t0: 5,  t1: 8 },
  { name: 'STAGE III — ELITE CIRCUIT',  t0: 9,  t1: 12 },
  { name: 'STAGE IV — VOID CIRCUIT',    t0: 13, t1: 15 }
];

// A stage is complete once every skill in it that you CAN buy is owned.
// Nodes closed by a rival doctrine do not count — without this exemption a
// specialised run could never finish a stage, and stages II-IV would never
// unlock at all, which would have made the whole doctrine system a dead end.
function stageComplete(run, i) {
  const st = SKILL_STAGES[i];
  return SKILLS.every(s =>
    s.tier < st.t0 || s.tier > st.t1
    || !specAllows(run, s.id)
    || hasSkill(run, s.id));
}

// highest visible stage: each stage opens when ALL previous ones are complete
function maxStageUnlocked(run) {
  let m = 0;
  while (m < SKILL_STAGES.length - 1 && stageComplete(run, m)) m++;
  return m;
}

class SkillScene extends Phaser.Scene {
  constructor() {
    super('Skills');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.92).setInteractive();

    this.stageView = maxStageUnlocked(this.run);

    // fixed header
    this.add.rectangle(w / 2, 40, w, 80, 0x000000, 0.85).setDepth(5);
    this.add.text(w / 2, 22, 'SKILL TREE', {
      fontFamily: 'monospace', fontSize: '22px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6);
    this.stageText = this.add.text(w / 2, 50, '', {
      fontFamily: 'monospace', fontSize: '15px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6);
    this.hintText = this.add.text(w / 2, 70, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#555555'
    }).setOrigin(0.5).setDepth(6);

    // stage browse arrows (only cleared stages are reachable)
    this.leftArrow = this.add.text(w / 2 - 250, 50, '◀', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6).setPadding(12)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.browse(-1));
    this.rightArrow = this.add.text(w / 2 + 250, 50, '▶', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6).setPadding(12)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.browse(1));

    this.creditsText = this.add.text(w - 64, 12, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#f5c542'
    }).setOrigin(1, 0).setDepth(6);
    this.rocksText = this.add.text(24, 12, '', {
      fontFamily: 'monospace', fontSize: '14px', color: '#9a9a9a'
    }).setDepth(6);

    // visible ✕ — in fullscreen ESC exits the browser instead of the overlay.
    // Fires on RELEASE so the closing touch never spills into the game scene.
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerup', () => this.close());

    this.dynObjs = [];

    this.input.keyboard.on('keydown-T', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  stageSkills(i) {
    const st = SKILL_STAGES[i];
    return SKILLS.filter(s => s.tier >= st.t0 && s.tier <= st.t1);
  }

  browse(dir) {
    const next = this.stageView + dir;
    if (next < 0 || next > maxStageUnlocked(this.run)) { Sfx.denied(); return; }
    this.stageView = next;
    Sfx.blip();
    this.refresh();
  }

  // node center for the CURRENT stage view — lower tiers at the bottom,
  // row height compressed so every stage fits on screen without scrolling
  nodePos(s) {
    const st = SKILL_STAGES[this.stageView];
    const rows = st.t1 - st.t0 + 1;
    const top = 92, bottom = this.scale.height - 16;
    const rowH = (bottom - top) / rows;
    return {
      x: this.scale.width / 2 + s.col * SKILL_COL_W,
      y: bottom - rowH / 2 - (s.tier - st.t0) * rowH,
      cardH: Math.min(96, rowH - 6)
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
    const prevMax = maxStageUnlocked(this.run);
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
    // stage cleared → the next circuit reveals itself (the surprise moment)
    const newMax = maxStageUnlocked(this.run);
    if (newMax > prevMax) {
      this.stageView = newMax;
      this.cameras.main.flash(500, 90, 40, 140);
      const b = this.add.text(this.scale.width / 2, this.scale.height / 2,
        'NEW STAGE UNLOCKED\n' + SKILL_STAGES[newMax].name, {
          fontFamily: 'monospace', fontSize: '30px', color: '#a85cf0',
          fontStyle: 'bold', align: 'center'
        }).setOrigin(0.5).setDepth(40);
      this.tweens.add({
        targets: b, alpha: 0, y: b.y - 40, duration: 2400, ease: 'Cubic.easeIn',
        onComplete: () => b.destroy()
      });
      Sfx.levelup();
    }
    this.refresh();
  }

  refresh() {
    const stage = SKILL_STAGES[this.stageView];
    const skills = this.stageSkills(this.stageView);
    const owned = skills.filter(s => hasSkill(this.run, s.id)).length;
    const maxUnlocked = maxStageUnlocked(this.run);

    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.rocksText.setText('ROCKS BROKEN  ' + this.run.totalBroken);
    this.stageText.setText(stage.name + ' · ' + owned + '/' + skills.length);
    this.hintText.setText(
      this.stageView === maxUnlocked && maxUnlocked < SKILL_STAGES.length - 1
        ? 'own EVERY skill here to reveal the next stage · [T]/[ESC] close'
        : 'higher stages, stronger skills · [T]/[ESC] close');
    this.leftArrow.setVisible(this.stageView > 0);
    this.rightArrow.setVisible(this.stageView < maxUnlocked);

    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    // prerequisite branches first, so cards draw over them (in-stage only —
    // cross-stage prereqs are always owned once the stage is visible)
    const lines = D(this.add.graphics());
    skills.forEach(s => {
      if (!s.req) return;
      const reqSkill = SKILLS.find(k => k.id === s.req);
      if (reqSkill.tier < stage.t0 || reqSkill.tier > stage.t1) return;
      const from = this.nodePos(reqSkill);
      const to = this.nodePos(s);
      const on = hasSkill(this.run, s.req);
      lines.lineStyle(2, on ? 0x58d858 : 0x333333, on ? 0.9 : 0.6);
      lines.lineBetween(from.x, from.y - from.cardH / 2, to.x, to.y + to.cardH / 2);
    });

    skills.forEach(s => {
      const { x, y, cardH } = this.nodePos(s);
      const state = skillState(this.run, s);

      // a node closed by a rival doctrine is tinted in THAT doctrine's colour,
      // so the tree shows you what your choice cost rather than greying out
      const rival = state === 'spec' ? specLockedBy(this.run, s.id) : null;
      const border = state === 'unlocked' ? 0x58d858
                   : state === 'available' ? 0xf2f2f2
                   : rival ? rival.color : 0x444444;
      const card = D(this.add.rectangle(x, y, 240, cardH,
        state === 'unlocked' ? 0x102310 : 0x111111)
        .setStrokeStyle(2, border, state === 'available' || state === 'unlocked' ? 1 : 0.5));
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
      } else if (state === 'spec') {
        D(this.add.text(x, y + 16, 'CLOSED BY YOUR DOCTRINE', {
          fontFamily: 'monospace', fontSize: '10px', color: '#666666'
        }).setOrigin(0.5));
        D(this.add.text(x, y + 32, rival ? rival.name + ' path' : '', {
          fontFamily: 'monospace', fontSize: '11px',
          color: rival ? rival.css : '#666666', fontStyle: 'bold'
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
