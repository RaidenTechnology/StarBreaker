// CORE FORGE — the only place cores are spent.
//
// Cores come from one source: running TODAY'S EXPEDITION. What they buy is
// deliberately economy and comfort (starting capital, income, hull, draft
// XP) rather than raw damage — a daily-run currency that sold DPS would
// turn the ladder into "grind dailies until the numbers win", which is
// exactly the failure mode the climb already avoids.
//
// Everything here is permanent and applies to normal runs only; the daily
// itself always runs from the untouched baseline.
class CoreScene extends Phaser.Scene {
  constructor() {
    super('Core');
  }

  create() {
    const cx = this.scale.width / 2;

    for (let i = 0; i < 50; i++) {
      this.add.image(
        Phaser.Math.Between(0, this.scale.width),
        Phaser.Math.Between(0, this.scale.height),
        'pixel'
      ).setAlpha(Phaser.Math.FloatBetween(0.1, 0.5));
    }

    this.add.text(cx, 34, 'CORE FORGE', {
      fontFamily: 'monospace', fontSize: '32px', color: '#5cf0e0', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.add.text(cx, 62, 'permanent upgrades — cores are earned by running the daily expedition', {
      fontFamily: 'monospace', fontSize: '12px', color: '#888888'
    }).setOrigin(0.5);

    this.balance = this.add.text(cx, 88, '', {
      fontFamily: 'monospace', fontSize: '20px', color: '#5cf0e0', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.rows = [];
    CORE_UPGRADES.forEach((u, i) => this.buildRow(u, 124 + i * 58));

    const back = this.add.text(cx, this.scale.height - 30, '[ BACK ]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#888888'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => { Sfx.blip(); this.scene.start('Menu'); });
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));

    this.refresh();
  }

  buildRow(u, y) {
    const left = Math.max(40, this.scale.width / 2 - 330);
    const right = Math.min(this.scale.width - 40, this.scale.width / 2 + 330);

    const name = this.add.text(left, y, u.name, {
      fontFamily: 'monospace', fontSize: '17px', color: u.css, fontStyle: 'bold'
    }).setOrigin(0, 0.5);

    const desc = this.add.text(left, y + 18, u.desc, {
      fontFamily: 'monospace', fontSize: '12px', color: '#888888'
    }).setOrigin(0, 0.5);

    // pip track — filled squares read faster than "3/5" at a glance
    const pips = this.add.text(left + 300, y, '', {
      fontFamily: 'monospace', fontSize: '17px', color: u.css
    }).setOrigin(0, 0.5);

    const effect = this.add.text(left + 300, y + 18, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#aaaaaa'
    }).setOrigin(0, 0.5);

    const buy = this.add.text(right, y + 8, '', {
      fontFamily: 'monospace', fontSize: '16px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });

    buy.on('pointerdown', () => {
      if (buyCoreUpgrade(u.id)) {
        Sfx.levelup();
        this.cameras.main.flash(120, 92, 240, 224);
      } else {
        Sfx.blip();
      }
      this.refresh();
    });

    this.rows.push({ u, name, desc, pips, effect, buy });
  }

  refresh() {
    const m = loadMeta();
    this.balance.setText('◈ ' + m.cores + ' CORE' + (m.cores === 1 ? '' : 'S'));

    this.rows.forEach(r => {
      const lv = m.upg[r.u.id] || 0;
      const maxLv = upgradeMaxLevel(r.u);
      const maxed = lv >= maxLv;
      // an endless tier has no pip track to fill — show the level instead
      r.pips.setText(r.u.endless ? 'LV ' + lv + '  ∞'
        : '▪'.repeat(lv) + '▫'.repeat(maxLv - lv));
      r.effect.setText(lv > 0 ? 'now ' + r.u.step(lv) : 'not installed');

      if (maxed) {
        r.buy.setText('MAX').setColor('#555555');
      } else {
        const cost = upgradeCost(r.u, lv);
        const afford = m.cores >= cost;
        r.buy.setText('[ ◈ ' + cost + ' → ' + r.u.step(lv + 1) + ' ]')
             .setColor(afford ? '#5cf0e0' : '#555555');
      }
    });
  }
}
