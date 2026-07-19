// DraftScene — in-run level-up: pick 1 of 3 temporary upgrades.
// Draft picks live in run.draftPicks and are wiped on death.

class DraftScene extends Phaser.Scene {
  constructor() {
    super('Draft');
  }

  create() {
    this.run = this.registry.get('run');
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.9).setInteractive();

    this.add.text(w / 2, h / 2 - 150, 'LEVEL UP — DRAFT ' + (this.run.draftLevel || 1), {
      fontFamily: 'monospace', fontSize: '26px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, h / 2 - 120, 'choose one — lost on death', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555555'
    }).setOrigin(0.5);

    const cards = rollDraftCards(this.run, 3);
    cards.forEach((d, i) => {
      const x = w / 2 + (i - (cards.length - 1) / 2) * 260, y = h / 2 + 10;
      const stacks = draftCount(this.run, d.id);

      // Three visually distinct kinds of pick, so the rarest never reads as
      // "another purple one": ordinary = purple, EVOLUTION = gold, PREMIUM =
      // red. Premium cards are the once-a-run void capstones and were sharing
      // the ordinary frame, which buried the rarest card in the game.
      const evo = !!d.evoOf;
      const prem = !!d.premium;
      const style = prem
        ? { line: 0xe3242b, css: '#e3242b', idle: 0x2a0d12, hover: 0x40141c,
            badge: '◆ PREMIUM ◆', width: 3 }
        : evo
          ? { line: 0xf5c542, css: '#f5c542', idle: 0x241d0e, hover: 0x3a2f14,
              badge: '★ EVOLUTION ★', width: 3 }
          : { line: 0xa85cf0, css: '#a85cf0', idle: 0x151022, hover: 0x241a38,
              badge: null, width: 2 };

      const card = this.add.rectangle(x, y, 230, 150, style.idle)
        .setStrokeStyle(style.width, style.line)
        .setInteractive({ useHandCursor: true });
      card.on('pointerover', () => card.setFillStyle(style.hover));
      card.on('pointerout', () => card.setFillStyle(style.idle));
      card.on('pointerup', () => this.pick(d));

      if (style.badge) {
        const badge = this.add.text(x, y - 62, style.badge, {
          fontFamily: 'monospace', fontSize: '11px', color: style.css, fontStyle: 'bold'
        }).setOrigin(0.5);
        this.tweens.add({ targets: badge, alpha: 0.4, duration: 700, yoyo: true, repeat: -1 });
      }

      this.add.text(x, y - 40, d.name, {
        fontFamily: 'monospace', fontSize: '16px',
        color: (evo || prem) ? style.css : '#f2f2f2', fontStyle: 'bold'
      }).setOrigin(0.5);
      this.add.text(x, y - 10, d.desc, {
        fontFamily: 'monospace', fontSize: '12px', color: '#cccccc',
        wordWrap: { width: 210 }, align: 'center'
      }).setOrigin(0.5);
      this.add.text(x, y + 45,
        evo ? 'evolved from ' + draftById(d.evoOf).name
            : prem ? 'once per run' : 'LV ' + stacks + ' / ' + d.max, {
        fontFamily: 'monospace', fontSize: '11px', color: style.css
      }).setOrigin(0.5);
    });

    // exhausted pool (everything maxed): rare, but never trap the player
    if (!cards.length) {
      this.add.text(w / 2, h / 2, 'ALL DRAFTS MAXED — +200 CR', {
        fontFamily: 'monospace', fontSize: '16px', color: '#f5c542', fontStyle: 'bold'
      }).setOrigin(0.5);
      this.run.credits += 200;
      this.time.delayedCall(900, () => this.close(true));
    }
  }

  pick(d) {
    if (!this.run.draftPicks) this.run.draftPicks = {};
    this.run.draftPicks[d.id] = draftCount(this.run, d.id) + 1;
    // The void capstones come as a SET. Only the armament you carry ever gets
    // offered its own card, so reaching one meant the other two were unreachable
    // for that run by construction; taking any of them now grants all three.
    // They stay gated by what they hook into — JUDGEMENT needs a meteor to land
    // and STORM CROWN needs a sweep to catch someone — so what this actually
    // hands a light build is the spear's time stop, and the reverse.
    if (d.premium) {
      DRAFTS.forEach(o => {
        if (o.premium) this.run.draftPicks[o.id] = Math.max(1, draftCount(this.run, o.id));
      });
    }
    if (d.id === 'd_maxhp') this.run.hp += 15;   // plating also heals on pickup
    // The draft freezes combat mid-fight. A bullet already in flight when the
    // overlay opened resolves the instant it closes, so players were dying to
    // a shot they never had a chance to react to. Hand back a short grace.
    const gs = this.scene.get('Game');
    if (gs) gs.invulnUntil = gs.time.now + DRAFT_GRACE_MS;
    this.close(true);
  }

  close(levelUp) {
    if (levelUp) {
      this.run.xp = Math.max(0, (this.run.xp || 0) - draftXpNeeded(this.run.draftLevel || 1));
      this.run.draftLevel = (this.run.draftLevel || 1) + 1;
      Sfx.levelup();
    }
    this.scene.stop();
    this.scene.resume('Game');   // Game's resume handler re-checks leftover XP
  }
}
