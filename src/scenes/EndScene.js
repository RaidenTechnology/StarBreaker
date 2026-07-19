// The wreck screen. Two shapes, one scene:
//   normal run  — salvage fee, what this life managed, personal record
//   daily run   — the expedition is OVER (one life), depth is the score,
//                 cores are paid out here
//
// It used to show the fee and nothing else, which made death a dead end.
// The run already tracks kills, bosses, mastery and depth — showing them
// is what turns a wreck into "one more run".
class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  init(data) {
    this.penalty = data.penalty || 0;
    this.credits = data.credits || 0;
    this.diff = data.diff || 'VERY EASY';
    this.stats = data.stats || null;
    this.daily = !!data.daily;
    this.dailyFloor = data.floor || 0;
    this.result = data.result || null;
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

    if (this.daily) this.dailyLayout(cx, cy);
    else this.wreckLayout(cx, cy);
  }

  // ---------- normal wreck ----------

  wreckLayout(cx, cy) {
    const meta = loadMeta();
    const s = this.stats;
    // records were already banked by GameScene, so a tie IS the record
    const record = s && s.floor >= (meta.records.bestFloor || 0);

    this.text(cx, cy - 150, 'SHIP WRECKED', 44, '#e3242b', true);
    this.text(cx, cy - 116, 'thrown back to floor 1 — ' + this.diff, 14, '#ff8830');

    if (s) {
      this.text(cx, cy - 86,
        'reached FLOOR ' + s.floor + ' — ' + s.levelName + (record ? '   ★ NEW RECORD' : ''),
        20, record ? '#f5c542' : '#f2f2f2', true);
      this.statRow(cx, cy - 44, [
        ['PIRATES', s.kills],
        ['BOSSES', s.bossKills],
        ['ROCKS', fmtCr(s.totalBroken)],
        ['TIME', s.time]
      ]);
      this.text(cx, cy + 4,
        'best weapon: ' + s.weapon + (s.mastery ? '  ·  mastery ' + s.mastery : ''),
        13, '#888888');
    }

    this.text(cx, cy + 34, 'SALVAGE FEE  -CR ' + fmtCr(this.penalty), 20, '#e3242b');
    this.text(cx, cy + 58, 'CR ' + fmtCr(this.credits) + ' remaining', 15, '#f5c542');
    this.text(cx, cy + 80, 'weapons, gear & skills kept — the climb starts over', 13, '#888888');

    if (meta.records.bestFloor) {
      this.text(cx, cy + 104,
        'personal best: floor ' + meta.records.bestFloor + ' on ' + diffName(meta.records.bestDiff || 0),
        12, '#555555');
    }

    this.relaunch(cx, cy + 146, '[ REPAIR & RELAUNCH ]', () => {
      this.scene.start('Game', { fresh: false });
    });
  }

  // ---------- daily expedition over ----------

  dailyLayout(cx, cy) {
    const meta = loadMeta();
    const s = this.stats;
    const cores = this.result ? this.result.cores : 0;
    const rank = dailyRankFor(this.dailyFloor);
    const best = meta.records.bestDaily || 0;

    this.text(cx, cy - 150, 'EXPEDITION OVER', 40, '#5cf0e0', true);
    this.text(cx, cy - 118, todayKey() + ' — one life, one seed', 13, '#888888');

    this.text(cx, cy - 88,
      'DEPTH  FLOOR ' + this.dailyFloor + (s ? ' — ' + s.levelName : ''),
      24, '#f2f2f2', true);
    if (rank) this.text(cx, cy - 62, rank.toUpperCase(), 14, '#5cf0e0');

    if (s) {
      this.statRow(cx, cy - 22, [
        ['PIRATES', s.kills],
        ['BOSSES', s.bossKills],
        ['TIME', s.time],
        ['WEAPON', s.weapon]
      ]);
    }

    // the payout — the only source of cores in the game
    this.text(cx, cy + 30, '+ ' + cores + ' CORE' + (cores === 1 ? '' : 'S'), 30, '#5cf0e0', true);
    this.text(cx, cy + 58, 'banked: ' + meta.cores + ' — spend them in the CORE FORGE', 13, '#888888');

    if (best) this.text(cx, cy + 84, 'deepest expedition: floor ' + best, 12, '#555555');
    this.text(cx, cy + 108, 'a new expedition seeds at 00:00 UTC', 12, '#555555');

    this.relaunch(cx, cy + 150, '[ BACK TO DOCK ]', () => this.scene.start('Menu'));
  }

  // ---------- bits ----------

  text(x, y, str, size, color, bold) {
    return this.add.text(x, y, str, {
      fontFamily: 'monospace', fontSize: size + 'px', color,
      fontStyle: bold ? 'bold' : 'normal', align: 'center'
    }).setOrigin(0.5);
  }

  // four evenly spaced LABEL / value columns
  statRow(cx, y, pairs) {
    const span = Math.min(560, this.scale.width - 80);
    const step = span / pairs.length;
    const left = cx - span / 2 + step / 2;
    pairs.forEach((p, i) => {
      this.text(left + i * step, y - 9, p[0], 11, '#555555');
      this.text(left + i * step, y + 9, '' + p[1], 17, '#f2f2f2', true);
    });
  }

  relaunch(x, y, label, fn) {
    const t = this.text(x, y, label, 20, '#f2f2f2', true);
    this.tweens.add({ targets: t, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
    // a tap ANYWHERE counts — that's how the old screen worked, and on a
    // phone players tap the middle of the screen, not the label
    this.input.once('pointerdown', () => { Sfx.blip(); fn(); });
  }
}
