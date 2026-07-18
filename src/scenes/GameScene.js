// GameScene — space mining combat:
// ship aims at mouse, shoots asteroids and pirates, earns credits, levels up.
// B = shop, T = skill tree, ESC/O = options, P = pause.

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    if (data.fresh || !this.registry.get('run')) {
      // F5 resumes from sessionStorage; a closed tab always starts fresh
      const saved = !data.fresh ? loadRun() : null;
      this.registry.set('run', saved || newRun());
      this.registry.set('shopOffers', null);
    } else {
      // relaunch after a wreck: hull repaired, weapons & level kept
      const run = this.registry.get('run');
      if (run.hp <= 0) run.hp = shipStats(run).maxHp;
    }
  }

  create() {
    this.run = this.registry.get('run');
    this.lastShot = 0;
    this.invulnUntil = 0;
    this.gameOver = false;
    this.paused = false;
    this.ascending = false;
    this.lastShots = [];       // per-weapon fire cooldowns

    // active/passive skill state
    this.hyperUntil = 0;       // HYPER ASTRONIC active until
    this.hyperReadyAt = 0;     // cooldown gate
    this.hyperDmg = 0;
    this.poisonPools = [];     // live TOXIC ROUNDS pools
    this.nextPoison = 0;       // pool spawn throttle
    this.shockReadyAt = 0;     // SHOCKWAVE [Q] cooldown
    this.orbReadyAt = 0;       // ORBITAL STRIKE [F] cooldown
    this.orbitalAiming = false; // touch: ORBITAL armed, waiting for a target tap
    this.deployed = [];        // placed ground turrets
    this.droneSprites = [];    // ORBIT DRONE draft sprites
    this.forcefieldUp = false; // FORCEFIELD draft shield
    this.nextForcefield = 0;
    this.petShieldUp = false;  // GUARD-BOT shield pulse
    this.nextSaveAt = 0;       // sessionStorage save throttle

    this.drawSpace();

    // ship
    this.ship = this.physics.add.sprite(
      this.scale.width / 2, this.scale.height / 2,
      'ship_' + this.run.shipType + this.run.shipTier
    );
    this.ship.setCollideWorldBounds(true).setDepth(5);

    // thruster exhaust
    this.thruster = this.add.particles(0, 0, 'pixel', {
      speed: { min: 20, max: 70 },
      lifespan: 280,
      scale: { start: 1.6, end: 0 },
      tint: [0xff8830, 0xe3242b],
      emitting: false
    }).setDepth(4);

    // HYPER ASTRONIC aura ring
    this.hyperGfx = this.add.circle(0, 0, 26)
      .setStrokeStyle(2, 0x35e0d0, 0.9).setDepth(7).setVisible(false);

    // groups
    this.bullets = this.physics.add.group();
    this.asteroids = this.physics.add.group();
    this.enemies = this.physics.add.group();
    this.enemyBullets = this.physics.add.group();
    this.chests = this.physics.add.group();
    this.petBullets = this.physics.add.group();       // miner shots (asteroids only)
    this.petEnemyBullets = this.physics.add.group();  // gunner shots (enemies only)

    this.physics.add.overlap(this.bullets, this.asteroids, (b, a) => this.hitAsteroid(b, a));
    this.physics.add.overlap(this.bullets, this.enemies, (b, e) => this.hitEnemy(b, e));
    this.physics.add.overlap(this.petBullets, this.asteroids, (b, a) => this.hitAsteroid(b, a));
    this.physics.add.overlap(this.petEnemyBullets, this.enemies, (b, e) => this.hitEnemy(b, e));
    this.physics.add.overlap(this.ship, this.asteroids, (s, a) => this.crash(a, 'asteroid'));
    this.physics.add.overlap(this.ship, this.enemies, (s, e) => this.crash(e, 'enemy'));
    this.physics.add.overlap(this.ship, this.enemyBullets, (s, b) => this.crash(b, 'bullet'));
    this.physics.add.overlap(this.ship, this.chests, (s, c) => this.openChest(c));

    this.bossActive = false;
    this.bossKilled = false;
    this.boss = null;

    // ---------- Guests of the Void (event state) ----------
    this.voidActive = false;
    this.voidGuestsLeft = 0;
    this.voidNextAllowed = 0;
    this.rootedUntil = 0;        // VOID WARRIOR snare: engines dead, guns hot
    this.voidHazards = this.physics.add.group();   // traps + assassin marker orbs
    this.physics.add.overlap(this.ship, this.voidHazards, (s, hz) => this.hitVoidHazard(hz));
    // runtime textures for the hazards (guest sprites get their art pass later)
    if (!this.textures.exists('void_trap')) {
      const vg = this.make.graphics({ add: false });
      vg.lineStyle(4, 0xa85cf0, 1).strokeCircle(16, 16, 13);
      vg.fillStyle(0xa85cf0, 0.25).fillCircle(16, 16, 13);
      vg.generateTexture('void_trap', 32, 32);
      vg.clear();
      vg.fillStyle(0x6a2a9a).fillCircle(10, 10, 9);
      vg.fillStyle(0xd070ff).fillCircle(10, 10, 5);
      vg.generateTexture('void_orb', 20, 20);
      vg.destroy();
    }

    // INFERNAL is a pure boss arena: no asteroids, no pirate waves —
    // THE STARBREAKER arrives on its own and summons what it needs
    const infernal = (this.run.difficulty || 0) >= INFERNAL_IDX;
    if (!infernal) {
      for (let i = 0; i < 4; i++) this.spawnAsteroid();
    } else {
      this.time.delayedCall(2000, () => {
        if (!this.gameOver && !this.bossActive && !this.bossKilled) this.spawnBoss(false, true);
      });
    }
    // THE VOID PATRON guards NIGHTMARE floor 15 — it shows up the moment you
    // arrive, with an entourage pouring out behind it
    if (!infernal && (this.run.difficulty || 0) === 5 && this.run.level === 15
        && !this.bossKilled) {
      this.time.delayedCall(1200, () => {
        if (!this.gameOver && !this.bossActive) this.spawnVoidBoss();
      });
    }
    this.time.addEvent({
      delay: 900, loop: true,
      callback: () => {
        if (!this.gameOver && !infernal && this.asteroids.countActive(true) < 4 + this.run.level + 2 * Math.max(0, this.run.difficulty - 3)) {
          this.spawnAsteroid();
        }
      }
    });

    // pirates appear from level 2, count scales with level
    this.time.addEvent({
      delay: 3600, loop: true,
      callback: () => {
        if (this.gameOver || infernal || this.run.level < 2) return;
        const cap = Math.min(1 + Math.floor(this.run.level * 0.7), 8)
          + SECTORS[this.run.sector || 'safe'].cap
          + (this.run.floorEvent === 'horde' ? 4 : 0);
        const active = this.enemies.countActive(true);
        if (active < cap) this.spawnEnemy();
        if (active < cap - 3) this.spawnEnemy();   // catch up fast at high levels
      }
    });

    // input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');
    this.input.keyboard.on('keydown-ONE', () => this.selectSlot(0));
    this.input.keyboard.on('keydown-TWO', () => this.selectSlot(1));
    this.input.keyboard.on('keydown-THREE', () => this.selectSlot(2));
    this.input.keyboard.on('keydown-B', () => this.openOverlay('Shop'));
    this.input.keyboard.on('keydown-T', () => this.openOverlay('Skills'));
    this.input.keyboard.on('keydown-E', () => this.openOverlay('Pets'));
    this.input.keyboard.on('keydown-C', () => this.openOverlay('Collections'));
    this.input.keyboard.on('keydown-O', () => this.openOverlay('Settings'));
    // ESC in combat: straight to the settings (sound) menu — it pauses the
    // game by itself. Overlays pause this scene, so their own ESC handlers
    // win while a menu is open. (In itch's fullscreen the browser still drops
    // fullscreen on ESC first — the fullscreenchange handler covers that.)
    this.input.keyboard.on('keydown-ESC', () => this.openOverlay('Settings'));
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.input.keyboard.on('keydown-SPACE', () => this.activateHyper());
    this.input.keyboard.on('keydown-Y', () => this.openOverlay('Turrets'));
    this.input.keyboard.on('keydown-Q', () => this.castShockwave());
    this.input.keyboard.on('keydown-F', () => this.castOrbital());
    this.input.keyboard.on('keydown-V', () => this.openOverlay('VoidShop'));

    if (window.IS_TOUCH) this.setupTouchControls();
    this.buildHud();
    this.setupTurret();
    this.setupPet();

    // arrival banner after falling through the black hole
    if (this.run.justAscended) {
      this.run.justAscended = false;
      const dn = diffName(this.run.difficulty || 0);
      const t1 = this.add.text(this.scale.width / 2, this.scale.height / 2 - 60,
        'DIFFICULTY UP — ' + dn, {
          fontFamily: 'monospace', fontSize: '34px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(25);
      const t2 = this.add.text(this.scale.width / 2, this.scale.height / 2 - 22,
        'the other side of the singularity — floor 1', {
          fontFamily: 'monospace', fontSize: '14px', color: '#888888'
        }).setOrigin(0.5).setDepth(25);
      this.cameras.main.flash(400, 168, 92, 240);
      this.tweens.add({
        targets: [t1, t2], alpha: 0, duration: 2600, ease: 'Cubic.easeIn',
        onComplete: () => { t1.destroy(); t2.destroy(); }
      });
    }

    // back from an overlay: hull/turret/pet may have changed.
    // off() first — scene restarts reuse the emitter and would stack handlers.
    this.events.off('resume');
    this.events.on('resume', () => {
      this.run = this.registry.get('run');
      // clear any touch state the overlay interrupted mid-gesture — a stuck
      // joystick or armed targeting would eat the first tap after the menu
      if (window.IS_TOUCH) this.releaseJoystick();
      this.orbitalAiming = false;
      this.ship.setTexture('ship_' + this.run.shipType + this.run.shipTier);
      if ((this.run.turret || 0) !== this.turretTier) this.setupTurret();
      if ((this.run.activePet || null) !== this.petType) this.setupPet();
      // bounty bought in the shop → elite dreadnought inbound
      if (this.run.bountyPending && !this.bossActive) {
        this.run.bountyPending = false;
        this.spawnBoss(true);
      }
      // ground turret queued from the Y menu → place at the ship's spot
      if (this.run.placeRequest) {
        this.placeDeployable(this.run.placeRequest);
        this.run.placeRequest = null;
      }
      this.checkDraft();   // XP may have crossed the bar while an overlay was up
      this.updateHud();
    });
  }

  // ---------- background ----------

  // background themed by difficulty — every ascension lands somewhere new
  drawSpace() {
    const theme = spaceTheme(this.run.difficulty || 0);

    // nebula haze blobs give each region its color identity
    for (let i = 0; i < 4; i++) {
      this.add.circle(
        Phaser.Math.Between(80, this.scale.width - 80),
        Phaser.Math.Between(60, this.scale.height - 60),
        Phaser.Math.Between(80, 180), theme.neb, 0.16
      ).setDepth(-11);
    }

    for (let i = 0; i < 90; i++) {
      const star = this.add.image(
        Phaser.Math.Between(0, this.scale.width),
        Phaser.Math.Between(0, this.scale.height),
        'pixel'
      ).setDepth(-10).setAlpha(Phaser.Math.FloatBetween(0.1, 0.8))
       .setScale(Phaser.Math.FloatBetween(0.5, 1.4)).setTint(theme.star);
      if (i % 6 === 0) {
        this.tweens.add({
          targets: star, alpha: 0.05,
          duration: Phaser.Math.Between(700, 2200), yoyo: true, repeat: -1
        });
      }
    }
    for (let i = 0; i < 2; i++) {
      this.add.image(
        Phaser.Math.Between(100, this.scale.width - 100),
        Phaser.Math.Between(80, this.scale.height - 80),
        i === 0 ? 'planet1' : 'planet2'
      ).setDepth(-8).setAlpha(0.32).setScale(Phaser.Math.FloatBetween(0.7, 1.5))
       .setTint(i === 0 ? theme.p1 : theme.p2);
    }
  }

  // ---------- touch controls (mobile) ----------

  // Left ~half: touch-drag = virtual joystick (base spawns under the finger,
  // drags along past the rim). Aiming is FULLY AUTOMATIC on touch — the ship
  // locks the nearest threat, auto-fire does the rest; the right thumb only
  // handles the ULT/Q/F buttons and weapon slots (all bottom-right).
  setupTouchControls() {
    this.input.addPointer(2);   // move + a button press, concurrently
    this.joyPointer = null;
    this.joyBase = null;
    this.joyBaseGfx = this.add.circle(0, 0, 56)
      .setStrokeStyle(3, 0xf2f2f2, 0.4).setDepth(28).setVisible(false);
    this.joyKnobGfx = this.add.circle(0, 0, 22, 0xf2f2f2, 0.22)
      .setDepth(28).setVisible(false);
    const w = this.scale.width, h = this.scale.height;

    this.input.on('pointerdown', (p, over) => {
      // ORBITAL armed: this tap IS the strike order — anywhere on the field.
      // Taps landing on interactive UI (buttons/slots/chips) keep their own
      // handlers and don't waste the strike.
      if (this.orbitalAiming && !(over && over.length)) {
        this.orbitalAiming = false;
        this.castOrbital(p.x, p.y);
        return;
      }
      if (p.x < w * 0.46 && !this.joyPointer) {
        this.joyPointer = p;
        this.joyBase = { x: p.x, y: p.y };
        this.joyBaseGfx.setPosition(p.x, p.y).setVisible(true);
        this.joyKnobGfx.setPosition(p.x, p.y).setVisible(true);
      }
    });
    const release = p => { if (p === this.joyPointer) this.releaseJoystick(); };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  releaseJoystick() {
    this.joyPointer = null;
    this.joyBase = null;
    if (this.joyBaseGfx) this.joyBaseGfx.setVisible(false);
    if (this.joyKnobGfx) this.joyKnobGfx.setVisible(false);
  }

  // ---------- HUD ----------

  buildHud() {
    const w = this.scale.width, h = this.scale.height;

    this.creditsText = this.add.text(16, 12, '', {
      fontFamily: 'monospace', fontSize: '20px', color: '#f5c542'
    }).setDepth(20);

    this.levelText = this.add.text(w / 2, 12, '', {
      fontFamily: 'monospace', fontSize: '18px', color: '#f2f2f2'
    }).setOrigin(0.5, 0).setDepth(20);

    this.add.rectangle(w / 2, 42, 160, 6, 0x333333).setDepth(20);
    this.progFill = this.add.rectangle(w / 2 - 80, 42, 0, 6, 0xe3242b)
      .setOrigin(0, 0.5).setDepth(20);

    // in-run XP bar (purple) — fills toward the next draft pick
    this.add.rectangle(w / 2, 50, 160, 4, 0x1e1030).setDepth(20);
    this.xpFill = this.add.rectangle(w / 2 - 80, 50, 0, 4, 0xa85cf0)
      .setOrigin(0, 0.5).setDepth(20);

    // HP bar top-right: frame + fill + numeric readout, bonus stats underneath
    this.add.rectangle(w - 116, 22, 204, 18, 0x000000)
      .setStrokeStyle(1, 0x555555).setDepth(20);
    this.hpFill = this.add.rectangle(w - 216, 22, 200, 14, 0x58d858)
      .setOrigin(0, 0.5).setDepth(20);
    this.hpText = this.add.text(w - 116, 22, '', {
      fontFamily: 'monospace', fontSize: '12px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(21);
    this.statText = this.add.text(w - 16, 36, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#888888'
    }).setOrigin(1, 0).setDepth(20);

    // weapon slots: bottom-left on desktop; on touch they move BOTTOM-RIGHT
    // under the ability buttons — the left side belongs to the joystick and
    // slots there kept eating movement touches
    this.slotRects = [];
    this.slotIcons = [];
    this.slotLvls = [];
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const x = window.IS_TOUCH ? w - 144 + i * 54 : 36 + i * 54, y = h - 34;
      // slots are tappable/clickable weapon switches (mobile has no 1/2/3 keys)
      this.slotRects.push(this.add.rectangle(x, y, 44, 44, 0x111111).setDepth(20)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.selectSlot(i)));
      this.slotIcons.push(this.add.image(x, y - 3, 'icon_pistol').setDepth(21).setVisible(false));
      this.slotLvls.push(this.add.text(x + 13, y + 8, '', {
        fontFamily: 'monospace', fontSize: '10px', color: '#aaaaaa'
      }).setOrigin(0.5).setDepth(21));
    }

    if (!window.IS_TOUCH) {
      this.add.text(16, h - 70, '[B] SHOP  [T] SKILLS  [E] PETS  [Y] TURRETS  [C] COLLECT  [ESC] MENU  [P] PAUSE  [F11] FULL', {
        fontFamily: 'monospace', fontSize: '13px', color: '#555555'
      }).setDepth(20);
    } else {
      // touch: menu chips live TOP-CENTER — bottom corners belong to the
      // thumbs and palms brushed them open constantly. They fire on RELEASE
      // (tap), so a drag that wanders across a chip never triggers it.
      const chipRow = [['SHOP', 'Shop'], ['SKILL', 'Skills'], ['PETS', 'Pets'],
        ['TURR', 'Turrets'], ['COLL', 'Collections'], ['OPT', 'Settings']];
      const rowW = chipRow.length * 88;
      chipRow.forEach(([label, key], i) => {
        const x = w / 2 - rowW / 2 + 44 + i * 88, y = 104;
        this.add.rectangle(x, y, 82, 36, 0x111111, 0.9)
          .setStrokeStyle(1, 0x555555).setDepth(21)
          .setInteractive({ useHandCursor: true })
          .on('pointerup', () => this.openOverlay(key));
        this.add.text(x, y, label, {
          fontFamily: 'monospace', fontSize: '13px', color: '#aaaaaa'
        }).setOrigin(0.5).setDepth(22);
      });
      // touch: ultimate buttons (bottom-right, above the cooldown texts).
      // State-aware: grey ghost until the skill-tree node is bought, grey with
      // a countdown while cooling, colored when ready (updateAbilityBtns).
      // ORBITAL is two-step on touch: tap F to arm, tap the field to strike.
      this.abilityBtns = [];
      [['ULT', 0x35e0d0, 'hyper'],
       ['Q',   0x4a9df8, 'shockwave'],
       ['F',   0xf5c542, 'orbital']].forEach(([label, col, skill], i) => {
        const x = w - 50 - i * 72, y = h - 124;
        const css = '#' + col.toString(16).padStart(6, '0');
        const circle = this.add.circle(x, y, 30, 0x111111, 0.85)
          .setStrokeStyle(2, col, 0.9).setDepth(21)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.pressAbility(skill));
        const text = this.add.text(x, y, label, {
          fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: css
        }).setOrigin(0.5).setDepth(22);
        const cd = this.add.text(x, y, '', {
          fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#aaaaaa'
        }).setOrigin(0.5).setDepth(22).setVisible(false);
        this.abilityBtns.push({ skill, col, css, circle, text, cd });
      });
    }

    // boss HP bar — hidden until a dreadnought shows up
    this.bossBarBg = this.add.rectangle(w / 2, 66, 304, 14, 0x000000)
      .setStrokeStyle(1, 0xe3242b).setDepth(20).setVisible(false);
    this.bossFill = this.add.rectangle(w / 2 - 150, 66, 300, 10, 0xe3242b)
      .setOrigin(0, 0.5).setDepth(20).setVisible(false);
    // cyan strip above it: the boss's energy shield
    this.bossShieldFill = this.add.rectangle(w / 2 - 150, 57, 300, 5, 0x35e0d0)
      .setOrigin(0, 0.5).setDepth(20).setVisible(false);
    this.bossLabel = this.add.text(w / 2, 82, 'DREADNOUGHT', {
      fontFamily: 'monospace', fontSize: '11px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5, 0).setDepth(20).setVisible(false);

    // HYPER frame glow — the screen border breathes turquoise while it's up
    this.hyperFrame = this.add.rectangle(w / 2, h / 2, w - 6, h - 6)
      .setStrokeStyle(6, 0x35e0d0, 0.7).setDepth(26).setVisible(false);

    // active-skill status stack (bottom-right) — desktop only: on touch the
    // ability buttons show their own cooldown counters and the weapon slots
    // occupy this corner
    this.hyperText = this.add.text(w - 16, h - 34, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#58d858', fontStyle: 'bold'
    }).setOrigin(1, 0.5).setDepth(20).setVisible(!window.IS_TOUCH);
    this.qText = this.add.text(w - 16, h - 52, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#35e0d0', fontStyle: 'bold'
    }).setOrigin(1, 0.5).setDepth(20).setVisible(!window.IS_TOUCH);
    this.fText = this.add.text(w - 16, h - 70, '', {
      fontFamily: 'monospace', fontSize: '13px', color: '#f5c542', fontStyle: 'bold'
    }).setOrigin(1, 0.5).setDepth(20).setVisible(!window.IS_TOUCH);

    this.pauseText = this.add.text(w / 2, h / 2, 'PAUSED', {
      fontFamily: 'monospace', fontSize: '48px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setVisible(false).setDepth(30);

    this.updateHud();
  }

  updateHud() {
    const w = this.scale.width;
    this.run = this.registry.get('run');
    const ms = shipStats(this.run);

    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    // VOID credits ride under the credit line once the first guest falls.
    // (scene restarts destroy the text but keep the reference — recreate when
    // the old object's scene link is gone, or setText hits a dead canvas)
    if (!this.voidText || !this.voidText.scene) {
      this.voidText = this.add.text(this.creditsText.x, this.creditsText.y + 20, '', {
        fontFamily: 'monospace', fontSize: '14px', color: '#a85cf0', fontStyle: 'bold'
      }).setDepth(20);
    }
    this.voidText.setText((this.run.voidCredits || 0) > 0
      ? 'VOID ' + fmtCr(this.run.voidCredits) : '');
    const sec = SECTORS[this.run.sector || 'safe'];
    const ev = this.run.floorEvent ? FLOOR_EVENTS.find(e => e.id === this.run.floorEvent) : null;
    this.levelText.setText(diffName(this.run.difficulty || 0)
      + ' · LV ' + this.run.level + ' · ' + levelName(this.run.level)
      + (this.run.sector !== 'safe' ? ' · ' + sec.name : '')
      + (ev ? ' · ' + ev.name : ''));
    this.progFill.width = 160 * Math.min(1, this.run.broken / asteroidsNeeded(this.run.level));
    this.xpFill.width = 160 * Math.min(1, (this.run.xp || 0) / draftXpNeeded(this.run.draftLevel || 1));

    const ratio = Phaser.Math.Clamp(this.run.hp / ms.maxHp, 0, 1);
    this.hpFill.width = 200 * ratio;
    this.hpFill.setFillStyle(ratio > 0.5 ? 0x58d858 : ratio > 0.25 ? 0xf5c542 : 0xe3242b);
    this.hpText.setText(Math.max(0, this.run.hp) + ' / ' + ms.maxHp);

    const def = defensePct(this.run);
    const db = Math.round((damageMult(this.run) - 1) * 100);
    this.statText.setText(
      (def ? 'DEF ' + def + '%' : '') + (def && db ? ' · ' : '') + (db ? 'DMG +' + db + '%' : '')
    );

    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const wpn = this.run.weapons[i];
      if (wpn) {
        const r = RARITIES[wpn.rarity];
        const isActive = i === this.run.active;
        this.slotRects[i].setStrokeStyle(isActive ? 3 : 1, r.color, isActive ? 1 : 0.6);
        this.slotRects[i].setFillStyle(isActive ? 0x1e1e1e : 0x111111);
        this.slotIcons[i].setTexture(WEAPON_TYPES[wpn.type].iconKey)
          .setTint(r.color).setScale(0.9).setVisible(true);
        this.slotLvls[i].setText('L' + wpn.level);
      } else {
        this.slotRects[i].setStrokeStyle(1, 0x333333, 0.6).setFillStyle(0x0d0d0d);
        this.slotIcons[i].setVisible(false);
        this.slotLvls[i].setText('');
      }
    }
  }

  // ---------- flow ----------

  selectSlot(i) {
    if (this.gameOver || !this.run.weapons[i]) return;
    this.run.active = i;
    Sfx.blip();
    this.updateHud();
  }

  openOverlay(key) {
    if (this.gameOver || this.paused) return;
    // scene.launch silently ignores unknown keys but pause() would still fire,
    // freezing the game with no overlay to resume it (seen with stale caches)
    if (!this.scene.get(key)) return;
    this.orbitalAiming = false;   // a menu tap must never become a strike order
    Sfx.blip();
    this.scene.launch(key, { from: 'Game' });
    this.scene.pause();
  }

  togglePause() {
    if (this.gameOver) return;
    this.paused = !this.paused;
    this.pauseText.setVisible(this.paused);
    if (this.paused) {
      this.physics.pause();
      this.time.paused = true;
    } else {
      this.physics.resume();
      this.time.paused = false;
    }
  }

  // ---------- draft XP / collections / lifesteal ----------

  addXp(n) {
    this.run.xp = (this.run.xp || 0) + Math.round(n * (1 + 0.25 * draftCount(this.run, 'd_xp')));
    this.checkDraft();
  }

  checkDraft() {
    if (this.gameOver || this.paused) return;
    if ((this.run.xp || 0) >= draftXpNeeded(this.run.draftLevel || 1)
        && !this.scene.isActive('Draft')) {
      this.openOverlay('Draft');
    }
  }

  announceCollections() {
    checkCollections(this.run).forEach((c, i) => {
      this.time.delayedCall(i * 400, () => {
        if (this.gameOver) return;
        this.popup(this.ship.x, this.ship.y - 50 - i * 18,
          c.name + ' ' + 'I'.repeat(c.tier) + '  +CR ' + c.cr, '#a85cf0');
        Sfx.levelup();
      });
    });
  }

  vampHeal(dmg) {
    const heal = Math.max(1, Math.round(dmg * 0.05));
    const max = shipStats(this.run).maxHp;
    if (this.run.hp < max) {
      this.run.hp = Math.min(max, this.run.hp + heal);
      this.updateHud();
    }
  }

  // mastery XP + reforge/evolution bullet effects, shared by both hit handlers.
  // Returns false when a piercing bullet should stay alive.
  bulletHit(bullet, target) {
    if (bullet.wpnType) {
      this.run.wpnXp = this.run.wpnXp || {};
      this.run.wpnXp[bullet.wpnType] = (this.run.wpnXp[bullet.wpnType] || 0) + 1;
    }
    if (bullet.vamp) this.vampHeal(bullet.dmg);
    if (bullet.pierce > 0) {
      // piercing bullets pass through — but never hit the same target twice
      bullet.hitSet = bullet.hitSet || new Set();
      if (bullet.hitSet.has(target)) return null;   // already damaged this one
      bullet.hitSet.add(target);
      bullet.pierce--;
      return false;
    }
    // RICOCHET draft: chance to survive the hit and curve at a new target
    if (bullet.playerShot && Math.random() < 0.20 * draftCount(this.run, 'd_ricochet')) {
      bullet.hitSet = bullet.hitSet || new Set();
      if (bullet.hitSet.has(target)) return null;
      bullet.hitSet.add(target);
      const nt = this.nearestOf(this.enemies, bullet.x, bullet.y, 500)
              || this.nearestOf(this.asteroids, bullet.x, bullet.y, 500);
      if (nt && nt !== target) {
        const ang = Phaser.Math.Angle.Between(bullet.x, bullet.y, nt.x, nt.y);
        this.physics.velocityFromRotation(ang, bullet.body.velocity.length(), bullet.body.velocity);
        bullet.setRotation(ang);
        return false;
      }
    }
    return true;
  }

  // Rough sustained DPS of the current build (equipped weapons only — crits,
  // pets and impact effects are bonus on top). Brutal tiers anchor enemy HP
  // to this so fights stay winnable for ANY build: no one-shots, no sponges.
  estimateDps() {
    const run = this.run;
    const shipMult = shipStats(run).dmgMult;
    const multishot = hasSkill(run, 'multishot');
    let dps = 0;
    run.weapons.forEach((w, idx) => {
      if (!multishot && idx !== run.active) return;
      const ws = weaponStats(w);
      dps += ws.damage * ws.count * (1000 / ws.fireRate) * shipMult * damageMult(run, w.type);
    });
    return Math.max(10, dps);
  }

  // ---------- asteroids ----------

  spawnAsteroid() {
    const w = this.scale.width, h = this.scale.height;
    const lv = this.run.level;

    const [x, y] = this.edgePoint(40);
    const sizeRand = Phaser.Math.FloatBetween(0.75, 1.3);
    const scale = (0.55 + lv * 0.18) * sizeRand;

    const a = this.asteroids.create(x, y, 'asteroid').setScale(scale).setDepth(3);
    const d = this.run.difficulty || 0;
    // durability ramps hard past the early floors (superlinear after lv 4),
    // then the ascension difficulty scales it again
    a.hp = Math.max(1, Math.round((2 + lv * 2.5 + Math.pow(Math.max(0, lv - 4), 1.7))
      * sizeRand * diffStats(d).hp));
    // brutal tiers: the x10 scale would freeze mining — cap rock TTK to the
    // player's real output (the reward follows the capped hp)
    if (d >= BRUTAL_DIFF) {
      a.hp = Math.max(1, Math.min(a.hp, Math.round(this.estimateDps() * 1.5)));
    }
    a.reward = a.hp * 4;
    a.setAngularVelocity(Phaser.Math.Between(-50, 50));
    // NIGHTMARE+: some rocks turn VOLATILE — they burst into shards on death
    if (d >= 5 && Math.random() < 0.20) {
      a.volatile = true;
      a.setTint(0xff7733);
    }
    
    const tx = Phaser.Math.Between(w * 0.2, w * 0.8);
    const ty = Phaser.Math.Between(h * 0.2, h * 0.8);
    const ang = Phaser.Math.Angle.Between(x, y, tx, ty);
    // NIGHTMARE+: rocks scream across the screen
    const spdMult = d >= 5 ? 2.5 : 1;
    if (Math.random() < 0.05) {
     a.golden = true;
     a.volatile = false;      // altın kaya patlayıcı olamaz
     a.hp *= 3;
     a.setTint(0xf5c542);
}
    const speed = Math.min(420 * spdMult,
      (Phaser.Math.Between(40, 80) + lv * 10 + Math.pow(Math.max(0, lv - 4), 1.5) * 6) * spdMult);
    this.physics.velocityFromRotation(ang, speed, a.body.velocity);
  }

  edgePoint(pad) {
    const w = this.scale.width, h = this.scale.height;
    const side = Phaser.Math.Between(0, 3);
    if (side === 0) return [-pad, Phaser.Math.Between(0, h)];
    if (side === 1) return [w + pad, Phaser.Math.Between(0, h)];
    if (side === 2) return [Phaser.Math.Between(0, w), -pad];
    return [Phaser.Math.Between(0, w), h + pad];
  }

  hitAsteroid(bullet, a) {
    if (!bullet.active || !a.active) return;
    const dmg = bullet.dmg, px = bullet.x, py = bullet.y,
          fx = bullet.playerShot, pf = bullet.poisonFree;
    const bomb = bullet.petBomb;
    const consumed = this.bulletHit(bullet, a);
    if (consumed === null) return;          // pierce bullet re-touching same target
    if (consumed) bullet.destroy();
    this.damageAsteroid(a, dmg);
    if (fx) this.bulletFx(px, py, dmg, pf);
    if (bomb) this.petBombBlast(px, py, dmg);
  }

  // any damage source (bullets, explosions, poison) funnels through here
  damageAsteroid(a, dmg) {
    if (!a.active) return;
    a.hp -= dmg * targetMult(this.run, 'rock');
    a.setTintFill(0xffffff);
    this.time.delayedCall(50, () => {
      if (!a.active) return;
      a.clearTint();
      if (a.volatile) a.setTint(0xff7733);   // keep the volatile warning color
    });

    if (a.hp <= 0) {
      const evMult = this.run.floorEvent === 'meteor' ? 2 : 1;
      const reward = Math.round(a.reward * creditMult(this.run) * evMult * (a.golden ? 5 : 1));
      this.run.credits += reward;
      this.run.broken++;
      this.run.totalBroken++;
      this.addXp(3);
      this.announceCollections();

      this.cameras.main.shake(60, 0.002);
      this.explode(a.x, a.y, Math.round(10 + a.scale * 10), [0x9a9a9a, 0xf2f2f2]);
      this.popup(a.x, a.y, '+' + reward, '#f5c542');
      if (a.golden) {
      this.popup(a.x, a.y - 16, 'GOLD VEIN!', '#f5c542');
      this.explode(a.x, a.y, 18, [0xf5c542, 0xfff0a0]);
      this.spawnChest(a.x, a.y, 2);
}
      this.maybeDropChest(a.x, a.y, 'asteroid');
      // VOLATILE rocks (NIGHTMARE+) burst into a ring of hostile shards
      if (a.volatile) {
        this.explode(a.x, a.y, 14, [0xff7733, 0xff2244]);
        for (let i = 0; i < 8; i++) {
          const ba = (i / 8) * Math.PI * 2;
          const rb = this.enemyBullets.create(
            a.x + Math.cos(ba) * 14, a.y + Math.sin(ba) * 14, 'b_shotgun');
          rb.setTint(0xff7733).setDepth(4);
          this.physics.velocityFromRotation(ba, 300, rb.body.velocity);
          this.time.delayedCall(2400, () => { if (rb.active) rb.destroy(); });
        }
      }
      a.destroy();
      Sfx.explode();

      this.maybeVoidRift();
      this.checkFloorGate();
      this.updateHud();
    }
  }

  // Floor-quota gate: every 4th floor is guarded, every 30th holds the mega
  // boss. Also re-checked after a bounty elite dies — an active elite blocks
  // the guardian spawn, so a quota filled mid-bounty must not get swallowed.
  checkFloorGate() {
    if (this.gameOver) return;
    if (this.run.broken < asteroidsNeeded(this.run.level)) return;
    const mega = isMegaLevel(this.run.level);
    if ((isBossLevel(this.run.level) || mega) && !this.bossKilled) {
      if (!this.bossActive) this.spawnBoss(false, mega);
    } else {
      this.levelUp();
    }
  }

  // ---------- enemies ----------

  spawnEnemy() {
    const [x, y] = this.edgePoint(40);
    const lv = this.run.level;
    const d = this.run.difficulty || 0;

    // high difficulties mix in new pirate breeds:
    // INTERCEPTOR (HARD+) — fast kamikaze dasher, no guns, dies quicker
    // WARPER (VERY HARD+) — teleports beside the ship and fires bursts
    let kind = 'grunt';
    const roll = Math.random();
    if (d >= 4 && roll < 0.20) kind = 'warper';
    else if (d >= 3 && roll < 0.45) kind = 'interceptor';
    const tex = kind === 'warper' ? 'enemy_warp'
              : kind === 'interceptor' ? 'enemy_int' : 'enemy';

    const e = this.enemies.create(x, y, tex).setDepth(4);
    e.kind = kind;
    // past floor 10 pirates armor up: they die to hit COUNT, not damage —
    // 4 hits at 11+, 6 at 21+, 8 at 31+ ...
    if (lv > 10) {
      e.hitBased = true;
      e.hitsLeft = 4 + 2 * Math.floor((lv - 11) / 10);
      e.setTint(0xffd0d0);   // faint sheen marks armored pirates
    } else {
      e.hp = Math.max(1, Math.round(lv * 0.8));   // gentler early-game HP
    }
    // risky sectors + ascension difficulty toughen pirates
    // (hp-based scale; armored gain extra hits — CAPPED past HARD, the raw
    // x10 curve would demand 1000+ hits and mobs would never visibly die)
    const hpm = SECTORS[this.run.sector || 'safe'].hpMult;
    const dhp = diffStats(this.run.difficulty || 0).hp;
    if (e.hitBased) {
      e.hitsLeft += (hpm >= 2.2 ? 3 : hpm > 1 ? 1 : 0)
        + Math.min(Math.max(0, Math.round(dhp) - 1), 4 + 4 * d);
    } else {
      e.hp = Math.max(1, Math.round(e.hp * hpm * dhp));
      // brutal tiers: cap mob TTK to ~2s of the player's real output
      if (d >= BRUTAL_DIFF) {
        e.hp = Math.max(1, Math.min(e.hp, Math.round(this.estimateDps() * 2)));
      }
    }
    // interceptors trade toughness for speed
    if (kind === 'interceptor') {
      if (e.hitBased) e.hitsLeft = Math.max(2, Math.ceil(e.hitsLeft * 0.6));
      else e.hp = Math.max(1, Math.round(e.hp * 0.6));
    }
    // EXECUTIONER needs the spawn-time maximums to judge the threshold
    e.maxHp = e.hp;
    e.maxHits = e.hitsLeft;
    e.nextShot = this.time.now + Phaser.Math.Between(1200, 2200);
  }

  killEnemy(e, reward) {
    // Guests of the Void: 50% to reanimate at full health (once per guest)
    if (e.isGuest && !e.revived && Math.random() < VOID_REVIVE_CHANCE) {
      e.revived = true;
      e.hp = e.maxHp;
      this.explode(e.x, e.y, 12, [0xa85cf0, 0xd070ff]);
      this.popup(e.x, e.y - 24, 'REANIMATED', '#a85cf0');
      Sfx.hit();
      return;
    }
    if (e.isGuest) {
      // guests pay VOID credits only — regular credits never drop here
      const vc = Phaser.Math.Between(VOID_CREDIT_DROP[0], VOID_CREDIT_DROP[1]);
      this.run.voidCredits = (this.run.voidCredits || 0) + vc;
      this.run.kills = (this.run.kills || 0) + 1;
      this.addXp(8);
      this.announceCollections();
      this.cameras.main.shake(80, 0.003);
      this.explode(e.x, e.y, 16, [0xa85cf0, 0xd070ff]);
      this.popup(e.x, e.y, '+' + vc + ' VOID', '#a85cf0');
      this.maybeDropChest(e.x, e.y, 'enemy');
      e.destroy();
      Sfx.explode();
      this.voidGuestDown();
      this.updateHud();
      return;
    }
    if (this.run.floorEvent === 'horde') reward = Math.round(reward * 2.5);
    this.run.credits += reward;
    this.run.kills = (this.run.kills || 0) + 1;
    this.addXp(6);
    this.announceCollections();
    this.cameras.main.shake(80, 0.003);
    this.explode(e.x, e.y, 16, [0xe3242b, 0x9a9a9a]);
    this.popup(e.x, e.y, '+' + reward, '#f5c542');
    this.maybeDropChest(e.x, e.y, 'enemy');
    e.destroy();
    Sfx.explode();
    this.maybeVoidRift();
    this.updateHud();
  }

  // ---------- Guests of the Void (event) ----------
  // NORMAL+ difficulty: any kill may tear a rift open — no rift while a boss
  // fight or another rift is live, and never inside the cooldown window.
  maybeVoidRift() {
    if (this.gameOver || this.voidActive || this.bossActive) return;
    if ((this.run.difficulty || 0) < VOID_EVENT.minDiff) return;
    if (this.time.now < this.voidNextAllowed) return;
    if (Math.random() > VOID_EVENT.chance) return;
    this.startVoidRift();
  }

  startVoidRift() {
    this.voidActive = true;
    const w = this.scale.width, h = this.scale.height;
    const x = Phaser.Math.Between(w * 0.3, w * 0.7);
    const y = Phaser.Math.Between(h * 0.3, h * 0.7);

    // the rift: swirling purple rings around a black core
    const hole = this.add.container(x, y).setDepth(6);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const c = this.add.circle(0, 0, 12 + i * 14)
        .setStrokeStyle(3, i ? 0xa85cf0 : 0xd070ff, 0.9 - i * 0.25);
      rings.push(c);
      hole.add(c);
    }
    hole.add(this.add.circle(0, 0, 10, 0x000000, 1));
    hole.setScale(0);
    this.tweens.add({ targets: hole, scale: 1, duration: 500, ease: 'Back.easeOut' });
    this.tweens.add({ targets: rings, angle: 360, duration: 2400, repeat: -1 });
    this.cameras.main.shake(250, 0.004);
    this.cameras.main.flash(300, 100, 40, 160);
    Sfx.explode();

    const t = this.add.text(w / 2, h * 0.22, 'GUESTS OF THE VOID', {
      fontFamily: 'monospace', fontSize: '30px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(25);
    this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 900, onComplete: () => t.destroy() });

    // guests leap out one by one, then the rift collapses behind them.
    // first three are one of each class, the rest roll random.
    const n = Phaser.Math.Between(VOID_EVENT.guests[0], VOID_EVENT.guests[1]);
    this.voidGuestsLeft = n;
    const keys = Object.keys(VOID_GUESTS);
    for (let i = 0; i < n; i++) {
      this.time.delayedCall(500 + i * 180, () => {
        if (this.gameOver) { this.voidGuestsLeft--; return; }
        this.spawnVoidGuest(keys[i < keys.length ? i : Math.floor(Math.random() * keys.length)], x, y);
      });
    }
    this.time.delayedCall(500 + n * 180 + 400, () => {
      this.tweens.add({
        targets: hole, scale: 0, duration: 400, ease: 'Back.easeIn',
        onComplete: () => hole.destroy()
      });
    });
  }

  spawnVoidGuest(cls, x, y) {
    const g = VOID_GUESTS[cls];
    const lv = this.run.level, d = this.run.difficulty || 0;
    // AI art rides SCREEN blending (black bg melts into space); the art faces
    // UP, the game aims RIGHT — artRot compensates in the AI loop
    const art = this.textures.exists('void_guest_art');
    const e = this.enemies.create(x, y, art ? 'void_guest_art' : 'enemy').setDepth(4);
    if (art) {
      e.setBlendMode(Phaser.BlendModes.SCREEN);
      e.artRot = Math.PI / 2;
      e.artScale = 0.09;
    }
    e.kind = 'void';
    e.voidClass = cls;
    e.isGuest = true;
    e.setTint(g.tint);
    // always hp-based: x2 the floor's pirate baseline, then the class shape
    const base = Math.max(2, Math.round(lv * 0.8
      * SECTORS[this.run.sector || 'safe'].hpMult * diffStats(d).hp));
    e.hp = Math.max(2, Math.round(base * 2 * g.hp));
    if (d >= BRUTAL_DIFF) {
      e.hp = Math.max(2, Math.min(e.hp, Math.round(this.estimateDps() * 3)));
    }
    e.maxHp = e.hp;
    e.dmgX = g.dmg;   // crash() reads this for both contact hits and lasers
    e.nextShot = this.time.now + Phaser.Math.Between(1400, 2400);
    e.nextAbility = this.time.now + Phaser.Math.Between(2000, 4000);
    // leap out of the rift
    const la = Math.random() * Math.PI * 2, lr = Phaser.Math.Between(60, 150);
    const finalScale = g.scale * (e.artScale || 1);
    e.setScale(finalScale * 0.1);
    this.tweens.add({ targets: e, scale: finalScale, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: e, x: x + Math.cos(la) * lr, y: y + Math.sin(la) * lr,
      duration: 350, ease: 'Cubic.easeOut'
    });
  }

  hitVoidHazard(hz) {
    if (!hz.active || this.gameOver) return;
    if (hz.hazType === 'trap') {
      hz.destroy();
      if (this.time.now < this.invulnUntil || this.time.now < this.hyperUntil) return;
      // snare: %max-hp chunk + engines locked (guns still fire). Never lethal —
      // the trap cripples, the guests do the killing.
      const maxHp = shipStats(this.run).maxHp;
      const dmg = Math.max(1, Math.round(maxHp * VOID_TRAP.pct));
      this.run.hp = Math.max(1, this.run.hp - dmg);
      this.rootedUntil = this.time.now + VOID_TRAP.rootMs;
      this.popup(this.ship.x, this.ship.y - 30, 'TRAPPED! -' + dmg, '#a85cf0');
      const ring = this.add.circle(this.ship.x, this.ship.y, 24)
        .setStrokeStyle(3, 0xa85cf0, 0.9).setDepth(7);
      const follow = this.time.addEvent({
        delay: 50, loop: true,
        callback: () => ring.setPosition(this.ship.x, this.ship.y)
      });
      this.time.delayedCall(VOID_TRAP.rootMs, () => { follow.remove(); ring.destroy(); });
      this.cameras.main.shake(150, 0.006);
      Sfx.hit();
      this.updateHud();
    } else {
      // assassin marker orb: touch it and the assassin blinks in for the pounce.
      // the lunge window doubles its contact damage — dodge or eat the crit.
      const owner = hz.owner;
      hz.destroy();
      if (owner && owner.active) {
        const g = VOID_GUESTS.assassin;
        this.explode(owner.x, owner.y, 8, [0xd070ff, 0xa85cf0]);
        const oa = Math.random() * Math.PI * 2;
        owner.setPosition(this.ship.x + Math.cos(oa) * 40, this.ship.y + Math.sin(oa) * 40);
        this.explode(owner.x, owner.y, 8, [0xd070ff, 0xa85cf0]);
        owner.dashUntil = this.time.now + 500;
        owner.dmgX = g.dmg * 2;
        this.time.delayedCall(700, () => { if (owner.active) owner.dmgX = g.dmg; });
        this.popup(owner.x, owner.y - 24, 'MARKED', '#d070ff');
        Sfx.hit();
      }
    }
  }

  // ---------- void weapons (bazaar gear: auto-casting armaments) ----------

  updateVoidWeapons(time) {
    const vw = this.run.voidWeapons;
    if (!vw || this.gameOver) return;
    const p = this.input.activePointer;
    const aim = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);

    // VOID SPEAR → VOID SOVEREIGN: cone slash toward the cursor
    if (vw.spear && time > (this.nextSpear || 0)) {
      const s = VOID_WEAPONS.spear;
      this.nextSpear = time + s.cd;
      const evolved = voidWpnPower(vw.spear) >= VOID_EVO_POWER;
      const arc = (evolved ? s.evoArc : s.arc) * Math.PI / 180;
      this.coneBlast(this.ship.x, this.ship.y, aim, arc, s.range,
        voidWpnDmg(this.run, 'spear'), s.color);
    }

    // LIGHT WANDERER → LIGHT MONARCH: staggered light waves; the evolved form
    // turns every 5th volley into a full 360° ring
    if (vw.light && time > (this.nextLight || 0)) {
      const s = VOID_WEAPONS.light;
      this.nextLight = time + s.cd;
      const evolved = voidWpnPower(vw.light) >= VOID_EVO_POWER;
      this.lightVolleys = (this.lightVolleys || 0) + 1;
      const ring = evolved && this.lightVolleys % 5 === 0;
      const arc = (ring ? s.evoArc : s.arc) * Math.PI / 180;
      const dmg = voidWpnDmg(this.run, 'light') / s.waves;
      for (let i = 0; i < s.waves; i++) {
        this.time.delayedCall(i * 120, () => {
          if (this.gameOver) return;
          this.coneBlast(this.ship.x, this.ship.y, aim, arc,
            s.range * (0.7 + 0.1 * i), dmg, s.color);
        });
      }
    }

    // ASTRONOMIC WANDERER → HUNTER: meteors mark their landing zone in purple,
    // fall for 2s, then blast + irradiate. Evolved: twin strikes, bigger rock.
    if (vw.meteor && time > (this.nextMeteor || 0)) {
      const s = VOID_WEAPONS.meteor;
      this.nextMeteor = time + s.cd;
      const evolved = voidWpnPower(vw.meteor) >= VOID_EVO_POWER;
      for (let i = 0; i < (evolved ? 2 : 1); i++) this.callMeteor(evolved);
    }
  }

  // shared cone/circle AoE with a fading slice flash — arc >= 2π means a ring
  coneBlast(x, y, aim, arc, range, dmg, color) {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(color, 0.20);
    g.slice(x, y, range, aim - arc / 2, aim + arc / 2);
    g.fillPath();
    g.lineStyle(2, color, 0.8);
    g.slice(x, y, range, aim - arc / 2, aim + arc / 2);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
    const inside = o => {
      if (!o.active) return false;
      if (Phaser.Math.Distance.Between(x, y, o.x, o.y) > range) return false;
      if (arc >= Math.PI * 2 - 0.01) return true;
      const da = Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(x, y, o.x, o.y) - aim);
      return Math.abs(da) <= arc / 2;
    };
    this.asteroids.getChildren().slice().forEach(a => { if (inside(a)) this.damageAsteroid(a, dmg); });
    this.enemies.getChildren().slice().forEach(e => { if (inside(e)) this.damageEnemy(e, dmg); });
  }

  callMeteor(evolved) {
    const s = VOID_WEAPONS.meteor;
    const w = this.scale.width, h = this.scale.height;
    // aim near a random live target when there is one, else anywhere
    const pool = this.enemies.getChildren().filter(o => o.active)
      .concat(this.asteroids.getChildren().filter(o => o.active));
    const t = pool.length ? Phaser.Utils.Array.GetRandom(pool) : null;
    const x = Phaser.Math.Clamp((t ? t.x : Phaser.Math.Between(60, w - 60))
      + Phaser.Math.Between(-40, 40), 30, w - 30);
    const y = Phaser.Math.Clamp((t ? t.y : Phaser.Math.Between(60, h - 60))
      + Phaser.Math.Between(-40, 40), 30, h - 30);
    const radius = evolved ? s.evoRadius : s.radius;

    const zone = this.add.circle(x, y, radius).setStrokeStyle(2, 0xa85cf0, 0.9).setDepth(2);
    const fill = this.add.circle(x, y, radius, 0xa85cf0, 0.12).setDepth(2);
    this.tweens.add({ targets: zone, alpha: { from: 0.4, to: 1 }, duration: 400, yoyo: true, repeat: 2 });
    const rock = this.add.image(x - 260, y - 340, 'asteroid')
      .setTint(0xff8830).setScale(evolved ? 1.1 : 0.8).setDepth(8);
    this.tweens.add({ targets: rock, x, y, angle: 260, duration: s.delay, ease: 'Quad.easeIn' });

    this.time.delayedCall(s.delay, () => {
      zone.destroy(); fill.destroy(); rock.destroy();
      if (this.gameOver) return;
      this.explode(x, y, 24, [0xff8830, 0xa85cf0, 0xf5c542]);
      this.cameras.main.shake(120, 0.004);
      const dmg = voidWpnDmg(this.run, 'meteor');
      this.asteroids.getChildren().slice().forEach(a => {
        if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < radius) this.damageAsteroid(a, dmg);
      });
      this.enemies.getChildren().slice().forEach(e => {
        if (!e.active || Phaser.Math.Distance.Between(x, y, e.x, e.y) >= radius) return;
        this.damageEnemy(e, dmg);
        // radiation: melts up to 30% of max health over the next seconds.
        // hit-armored and bosses are immune (hits ignore damage, shields melt weird)
        if (e.active && !e.isBoss && !e.hitBased && e.radLeft === undefined) {
          e.radLeft = Math.round((e.maxHp || e.hp) * 0.30);
        }
      });
      Sfx.explode();
    });
  }

  nearestGuest(x, y) {
    let best = null, bestD = Infinity;
    this.enemies.getChildren().forEach(o => {
      if (!o.active || !o.isGuest) return;
      const d = Phaser.Math.Distance.Between(x, y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    });
    return best;
  }

  // THE VOID PATRON: guardian-framed spawn, reskinned after it materializes.
  // Deliberately NOT a mega — mega kills trigger ascension, and this is floor 15.
  spawnVoidBoss() {
    this.spawnBoss(false, false);
    this.time.delayedCall(2400, () => {
      const b = this.boss;
      if (!b || !b.active) return;
      b.voidBoss = true;
      b.setTint(0xa85cf0);
      b.hp = Math.round(b.hp * 6);        // "kat kat" beyond a dreadnought
      b.maxHp = b.hp;
      b.shieldMax = Math.round(b.maxHp * 0.3);
      b.shieldHp = b.shieldMax;
      this.bossLabel.setText('THE VOID PATRON — MASTER OF THE RIFT');
      this.popup(b.x, b.y - 60, 'THE VOID PATRON', '#a85cf0');
      this.cameras.main.flash(300, 100, 40, 160);
      // the entourage arrives with the master
      const ks = Object.keys(VOID_GUESTS);
      for (let i = 0; i < 5; i++) {
        this.time.delayedCall(300 + i * 250, () => {
          if (!this.gameOver && b.active) {
            this.spawnVoidGuest(ks[i % ks.length], b.x, b.y);
          }
        });
      }
    });
  }

  voidGuestDown() {
    this.voidGuestsLeft = Math.max(0, this.voidGuestsLeft - 1);
    if (this.voidGuestsLeft === 0 && this.voidActive) {
      this.voidActive = false;
      this.voidNextAllowed = this.time.now + VOID_EVENT.cooldownMs;
      const t = this.add.text(this.scale.width / 2, this.scale.height * 0.22,
        'THE VOID RECEDES', {
          fontFamily: 'monospace', fontSize: '22px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(25);
      this.tweens.add({ targets: t, alpha: 0, delay: 1200, duration: 800, onComplete: () => t.destroy() });
    }
  }

  hitEnemy(bullet, e) {
    if (!bullet.active || !e.active) return;
    const dmg = bullet.dmg, px = bullet.x, py = bullet.y,
          fx = bullet.playerShot, pf = bullet.poisonFree;
    const bomb = bullet.petBomb;
    const consumed = this.bulletHit(bullet, e);
    if (consumed === null) return;
    if (consumed) bullet.destroy();
    this.damageEnemy(e, dmg);
    if (fx) this.bulletFx(px, py, dmg, pf);
    if (bomb) this.petBombBlast(px, py, dmg);
  }

  // any damage source funnels through here; armored pirates count it as 1 hit
  damageEnemy(e, dmg) {
    if (!e.active) return;
    dmg *= targetMult(this.run, e.isBoss ? 'boss' : 'pirate');
    e.setTintFill(0xffffff);
    this.time.delayedCall(50, () => {
      if (!e.active) return;
      e.clearTint();
      if (e.hitBased) e.setTint(0xffd0d0);
      if (e.isGuest) e.setTint(VOID_GUESTS[e.voidClass].tint);  // keep class colors
    });

    if (e.isBoss) {
      // the energy shield soaks everything first — and it DISRUPTS HYPER:
      // the shield absorbs the ultimate's bonus damage, so [SPACE] can't
      // steamroll a boss phase (invulnerability still works)
      if (e.shieldHp > 0) {
        if (this.time.now < this.hyperUntil) dmg /= 1 + this.hyperDmg;
        e.shieldHp -= dmg;
        this.bossShieldFill.width = 300 * Phaser.Math.Clamp(e.shieldHp / e.shieldMax, 0, 1);
        if (e.shieldHp <= 0) {
          e.shieldHp = 0;
          if (e.shieldGfx) e.shieldGfx.setVisible(false);
          this.popup(e.x, e.y - 44, 'SHIELD DOWN', '#35e0d0');
          Sfx.hit();
        }
        return;
      }
      e.hp -= dmg;
      this.bossFill.width = 300 * Phaser.Math.Clamp(e.hp / e.maxHp, 0, 1);
      if (e.hp <= 0) { this.killBoss(e); return; }
      // HP phase gate crossed → shield recharges + immediate retaliation
      if (e.phaseGates && e.phaseGates.length && e.hp / e.maxHp <= e.phaseGates[0]) {
        e.phaseGates.shift();
        e.shieldHp = e.shieldMax;
        if (e.shieldGfx) e.shieldGfx.setVisible(true);
        this.bossShieldFill.width = 300;
        this.popup(e.x, e.y - 44, 'SHIELD RECHARGED', '#35e0d0');
        e.nextRing = 0;        // ring burst fires right away
        this.spawnEnemy();     // and reinforcements warp in
        Sfx.hit();
        return;
      }
      this.tryExecute(e);
      return;
    }

    if (e.hitBased) {
      e.hitsLeft--;
      if (e.hitsLeft > 0) { this.tryExecute(e); return; }
    } else {
      e.hp -= dmg;
      if (e.hp > 0) { this.tryExecute(e); return; }
    }
    this.killEnemy(e, Math.round((10 + this.run.level * 6) * creditMult(this.run)));
  }

  // EXECUTIONER passive: foes under the HP threshold die instantly.
  // Works on everything, bosses included. Returns true when it fired.
  tryExecute(e) {
    const lv = skillLevel(this.run, 'executioner');
    if (!lv || !e.active) return false;
    if (e.isBoss && e.shieldHp > 0) return false;   // shields block execution
    const frac = e.hitBased
      ? e.hitsLeft / Math.max(1, e.maxHits || e.hitsLeft)
      : e.hp / Math.max(1, e.maxHp || e.hp);
    if (frac > EXECUTE_PCT[lv - 1]) return false;
    this.popup(e.x, e.y - 26, 'EXECUTED', '#ff2244');
    this.explode(e.x, e.y, 14, [0xff2244, 0xffffff]);
    Sfx.hit();
    if (e.isBoss) {
      e.hp = 0;
      this.bossFill.width = 0;
      this.killBoss(e);
    } else {
      this.killEnemy(e, Math.round((10 + this.run.level * 6) * creditMult(this.run)));
    }
    return true;
  }

  // bullet impact effects — EXPLOSIVE ROUNDS AoE + TOXIC ROUNDS pools.
  // Only player weapon bullets trigger these (playerShot flag).
  bulletFx(x, y, dmg, poisonFree) {
    const eLv = skillLevel(this.run, 'explosive');
    if (eLv > 0) {
      const aoe = dmg * EXPLOSIVE_PCT[eLv - 1];
      this.explode(x, y, 10, [0xff8830, 0xf5c542]);
      this.asteroids.getChildren().slice().forEach(a => {
        if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < 80) this.damageAsteroid(a, aoe);
      });
      this.enemies.getChildren().slice().forEach(en => {
        if (en.active && Phaser.Math.Distance.Between(x, y, en.x, en.y) < 80) this.damageEnemy(en, aoe);
      });
    }

    const pLv = skillLevel(this.run, 'poison');
    if (pLv > 0 && (poisonFree || this.time.now > this.nextPoison)) {
      // VENOM SPITTER bullets skip the pool throttle
      if (!poisonFree) this.nextPoison = this.time.now + 700;
      if (this.poisonPools.length >= 30) return;   // hard cap — perf guard
      const r = 34 * (1 + POISON_AREA[pLv - 1]);
      const gfx = this.add.circle(x, y, r, 0x58d858, 0.22)
        .setStrokeStyle(1, 0x58d858, 0.6).setDepth(1);
      this.poisonPools.push({ x, y, r, gfx, until: this.time.now + 3000, nextTick: 0 });
    }
  }

  // ---------- boss ----------

  // elite = bounty target bought in the shop: tougher, x3 reward, no level-up.
  // mega = floor-30 ascension guardian: kill it to fall through the black hole.
  //
  // SURVIVOR.IO-STYLE INTRO in three beats — a boss never snipes from off-frame:
  //   1) alarm: warning banner + red flash, no boss on the field yet
  //   2) telegraph: a pulsing target ring marks the landing spot MID-ARENA
  //   3) materialize: the boss grows in AT the mark; guns arm ~2s later
  spawnBoss(elite, mega) {
    this.bossActive = true;
    const w = this.scale.width, h = this.scale.height;

    // INFERNAL: the one and only fight — THE STARBREAKER, 50x HP / 50x damage
    const infernal = mega && (this.run.difficulty || 0) >= INFERNAL_IDX;
    const fb = infernal
      ? { name: 'THE STARBREAKER', color: 0xff2244 }
      : finalBoss(this.run.difficulty || 0);

    // landing spot: jittered center — if the ship is standing there, push the
    // mark radially away so the boss never materializes on top of the player
    let bx = w / 2 + Phaser.Math.Between(-140, 140);
    let by = h / 2 + Phaser.Math.Between(-90, 90);
    if (Phaser.Math.Distance.Between(bx, by, this.ship.x, this.ship.y) < 220) {
      const away = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, bx, by)
        + Phaser.Math.FloatBetween(-0.3, 0.3);
      bx = Phaser.Math.Clamp(this.ship.x + Math.cos(away) * 280, 80, w - 80);
      by = Phaser.Math.Clamp(this.ship.y + Math.sin(away) * 280, 70, h - 70);
    }

    // 1) alarm
    const warn = this.add.text(w / 2, h / 2 - 110,
      infernal ? 'THE STARBREAKER HAS COME FOR YOU'
      : mega ? fb.name + ' AWAKENS'
      : elite ? 'BOUNTY TARGET INBOUND' : 'WARNING — DREADNOUGHT INBOUND', {
        fontFamily: 'monospace', fontSize: '28px', color: '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(25);
    this.tweens.add({
      targets: warn, alpha: 0, duration: 400, yoyo: true, repeat: 4,
      onComplete: () => warn.destroy()
    });
    this.cameras.main.flash(300, 120, 0, 0);
    this.cameras.main.shake(400, 0.004);
    Sfx.hit();

    // 2) telegraph: target ring pulses on the landing spot while the alarm plays
    const mark = this.add.circle(bx, by, infernal ? 84 : mega ? 68 : 52)
      .setStrokeStyle(3, fb.color, 0.95).setDepth(15);
    const markCore = this.add.circle(bx, by, 10, fb.color, 0.35).setDepth(15);
    this.tweens.add({
      targets: mark, scale: { from: 1.6, to: 0.85 }, alpha: { from: 0.3, to: 1 },
      duration: 550, yoyo: true, repeat: 3
    });
    this.tweens.add({
      targets: markCore, scale: 3, alpha: 0.05, duration: 550, yoyo: true, repeat: 3
    });

    // 3) materialize once the telegraph has played out
    this.time.delayedCall(2300, () => {
      mark.destroy();
      markCore.destroy();
      if (this.gameOver) { this.bossActive = false; return; }
      this.materializeBoss(bx, by, elite, mega, infernal, fb);
    });
  }

  materializeBoss(bx, by, elite, mega, infernal, fb) {
    const lv = this.run.level;
    const bs = bossStats(lv);
    const b = this.enemies.create(bx, by, 'boss').setDepth(5);
    b.isBoss = true;
    b.bountyElite = !!elite;
    b.megaBoss = !!mega;
    b.finalBoss = infernal;
    // the final boss is a WALL — the run's whole build should be needed
    b.hp = infernal
      ? Math.round(bossStats(30).hp * 50)
      : Math.round(bs.hp * (elite ? 1.6 : mega ? 40 : 1)
          * diffStats(this.run.difficulty || 0).hp);
    // TTK anchor: one-shot builds trivialize bosses and the brutal x10 curve
    // freezes their HP bar — pin the fight length to the player's real DPS.
    // Floor (min seconds) applies always; cap only past HARD where the
    // static numbers explode.
    const dps = this.estimateDps();
    const secs = infernal ? [40, 120] : mega ? [15, 45] : elite ? [6, 18] : [4, 12];
    b.hp = Math.round(Math.max(b.hp, dps * secs[0]));
    if ((this.run.difficulty || 0) >= BRUTAL_DIFF) {
      b.hp = Math.round(Math.min(b.hp, dps * secs[1]));
    }
    b.maxHp = b.hp;
    // ENERGY SHIELD: bosses arrive shielded and re-shield at HP phase gates —
    // the shield soaks ALL damage (and blocks EXECUTIONER) until it breaks,
    // so a boss never melts like a regular mob
    b.shieldMax = Math.round(b.maxHp * (mega || infernal ? 0.35 : 0.25));
    b.shieldHp = b.shieldMax;
    b.phaseGates = infernal ? [0.8, 0.6, 0.4, 0.2] : mega ? [0.75, 0.5, 0.25] : [0.66, 0.33];
    b.shieldGfx = this.add.circle(bx, by, infernal ? 80 : mega ? 64 : 48)
      .setStrokeStyle(3, 0x35e0d0, 0.85).setDepth(6);
    this.bossShieldFill.setVisible(true).width = 300;
    if (infernal) b.dmgX = 50;             // its hits and bullets wound x50
    // grace: guns arm only after the entrance animation settles
    b.nextShot = this.time.now + 2000;
    b.nextRing = this.time.now + 3800;     // ability timers (used by boss AI)
    b.nextSummon = this.time.now + 7000;
    if (elite) b.setTint(0xa85cf0);
    if (mega) b.setTint(fb.color);
    this.boss = b;

    // entrance: grow in from nothing at the marked spot
    const targetScale = mega ? (infernal ? 2.6 : 2.1) : 1;
    b.setScale(0);
    this.tweens.add({ targets: b, scale: targetScale, duration: 420, ease: 'Back.easeOut' });
    this.explode(bx, by, 26, [fb.color, 0xffffff]);
    this.cameras.main.shake(300, 0.006);
    Sfx.explode();

    this.bossBarBg.setVisible(true);
    this.bossFill.setVisible(true).width = 300;
    this.bossLabel.setVisible(true).setText(
      infernal ? 'THE STARBREAKER — BREAKER OF GALAXIES, THE LAST STAND'
      : mega ? fb.name + ' — KILL IT TO ASCEND'
      : elite ? 'BOUNTY TARGET — ELITE DREADNOUGHT' : 'DREADNOUGHT — FLOOR ' + lv);
  }

  killBoss(b) {
    const lv = this.run.level;
    const bs = bossStats(lv);
    const elite = b.bountyElite, mega = b.megaBoss;
    // BOUNTY HUNTER skill: +35% bounty credits per level.
    // Elite loot is a gamble: usually modest, sometimes a massive jackpot.
    let gamble = 1;
    if (elite) {
      const roll = Math.random();
      gamble = roll < 0.40 ? 0.4 + Math.random() * 0.6      // %40: zayıf
             : roll < 0.75 ? 1 + Math.random() * 2          // %35: normal
             : roll < 0.93 ? 3 + Math.random() * 4          // %18: iyi
             : roll < 0.99 ? 10 + Math.random() * 20        // %6: büyük
             : 100 + Math.random() * 400;                   // %1: JACKPOT
    }
    const bountyMult = elite ? (1 + 0.35 * skillLevel(this.run, 'bounty1')) * gamble : 1;
    const reward = Math.round(bs.reward * (elite ? 3 : mega ? 6 : 1)
      * bountyMult * creditMult(this.run));
    if (elite && gamble >= 100) {
      this.popup(this.ship.x, this.ship.y - 60, 'JACKPOT!!', '#f5c542');
    }
    this.run.credits += reward;
    this.run.bossKills = (this.run.bossKills || 0) + 1;
    // THE VOID PATRON pays a VOID credit jackpot on top
    if (b.voidBoss) {
      this.run.voidCredits = (this.run.voidCredits || 0) + 150;
      this.popup(this.ship.x, this.ship.y - 60, '+150 VOID', '#a85cf0');
    }

    this.bossActive = false;
    this.boss = null;
    this.bossBarBg.setVisible(false);
    this.bossFill.setVisible(false);
    this.bossLabel.setVisible(false);
    this.bossShieldFill.setVisible(false);
    if (b.shieldGfx) { b.shieldGfx.destroy(); b.shieldGfx = null; }

    this.cameras.main.shake(300, 0.008);
    this.explode(b.x, b.y, 50, [0xe3242b, 0xff8830, 0xf2f2f2]);
    this.popup(b.x, b.y, '+' + reward, '#f5c542');
    const bx = b.x, by = b.y;
    const wasFinal = b.finalBoss;
    b.destroy();
    Sfx.explode();
    if (wasFinal) {
      // THE STARBREAKER falls — the game is WON. Fly home.
      this.gameOver = true;
      this.ship.body.stop();
      this.explode(bx, by, 80, [0xff2244, 0xf5c542, 0xffffff]);
      this.cameras.main.shake(900, 0.012);
      this.cameras.main.flash(800, 255, 255, 255);
      try { sessionStorage.removeItem('sb_run'); } catch (e) {}
      this.time.delayedCall(2200, () => this.scene.start('Ending'));
      return;
    }
    if (mega) {
      // ascension gate down — the black hole takes the ship.
      // No draft XP here: the in-run build resets on the other side anyway,
      // and a draft overlay would freeze the ascension animation.
      this.ascendStart(bx, by);
      return;
    }
    this.addXp(40);
    this.announceCollections();
    // chest: elite bounty rolls a RANDOM rarity (BOUNTY HUNTER shifts it up);
    // floor guardians keep their guaranteed tier. Capped at unlocks.
    const chestR = elite
      ? Math.min(maxRarity(this.run),
          Math.floor(Math.random() * 4) + 1 + skillLevel(this.run, 'bounty1'))
      : Math.min(bs.chestRarity, maxRarity(this.run));
    this.spawnChest(bx, by, chestR);
    if (elite) {
      this.popup(this.ship.x, this.ship.y - 44, 'BOUNTY COMPLETE', '#a85cf0');
      this.checkFloorGate();   // quota may have filled while the elite was up
    } else {
      this.bossKilled = true;
      this.levelUp();   // only the floor guardian advances the ladder
    }
    this.updateHud();
  }

  // ---------- ascension: black hole swallows the ship ----------

  ascendStart(x, y) {
    if (this.ascending) return;
    this.ascending = true;
    this.gameOver = true;          // freezes update loop, spawns and overlays
    this.ship.body.stop();
    if (this.turretSprite) this.turretSprite.setVisible(false);
    if (this.shieldGfx) this.shieldGfx.setVisible(false);
    if (this.petSprite) this.petSprite.setVisible(false);
    if (this.hyperGfx) this.hyperGfx.setVisible(false);
    if (this.hyperFrame) this.hyperFrame.setVisible(false);

    // the black hole opens where the guardian died — the gate into INFERNAL
    // is the GREAT singularity: far bigger, far louder
    const toInfernal = (this.run.difficulty || 0) + 1 >= INFERNAL_IDX;
    const hole = this.add.circle(x, y, 10, 0x000000, 1)
      .setStrokeStyle(toInfernal ? 8 : 4, toInfernal ? 0xff2244 : 0xa85cf0, 1).setDepth(24);
    const ring = this.add.circle(x, y, 26)
      .setStrokeStyle(2, toInfernal ? 0xff6644 : 0x35e0d0, 0.7).setDepth(24);
    this.tweens.add({ targets: hole, scale: toInfernal ? 22 : 9, duration: toInfernal ? 2100 : 1500, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: ring, scale: toInfernal ? 30 : 14, alpha: 0, duration: toInfernal ? 2100 : 1500, ease: 'Sine.easeOut' });

    this.popup(x, y - 60, toInfernal ? 'THE GREAT SINGULARITY OPENS' : 'SINGULARITY OPENED',
      toInfernal ? '#ff2244' : '#a85cf0');
    this.cameras.main.shake(toInfernal ? 2100 : 1500, toInfernal ? 0.008 : 0.004);

    // the ship spirals in, shrinking to nothing
    this.tweens.add({
      targets: this.ship, x, y, scale: 0, angle: 1080,
      duration: 1800, ease: 'Cubic.easeIn',
      onComplete: () => {
        this.cameras.main.flash(500, 168, 92, 240);
        this.time.delayedCall(550, () => {
          const run = this.run;
          run.difficulty = Math.min(INFERNAL_IDX, (run.difficulty || 0) + 1);
          run.level = 1;
          run.broken = 0;
          run.hp = shipStats(run).maxHp;
          // fresh start on the other side: in-run build resets —
          // EXCEPT entering INFERNAL: every purple perk maxes out for the last stand
          run.xp = 0;
          run.draftLevel = 1;
          run.draftPicks = {};
          if (run.difficulty >= INFERNAL_IDX) {
            DRAFTS.forEach(dd => { run.draftPicks[dd.id] = dd.max; });
          }
          run.sector = 'safe';
          run.floorEvent = null;
          run.bountyPending = false;
          run.bountyBought = 0;
          run.justAscended = true;
          this.clearDeployed();
          saveRun(run);
          this.scene.restart({ fresh: false });
        });
      }
    });
  }

  // ---------- ship damage ----------

  crash(obj, kind) {
    if (this.gameOver || !obj.active) return;
    const isBoss = !!obj.isBoss;
    if (kind !== 'bullet' && !isBoss) {
      // solid objects explode on impact even during invulnerability (bosses survive)
      this.explode(obj.x, obj.y, 8, [0x9a9a9a]);
      obj.destroy();
    }
    // HYPER ASTRONIC active = fully damage-proof
    if (this.time.now < this.invulnUntil || this.time.now < this.hyperUntil) return;
    if (kind === 'bullet') obj.destroy();

    // FORCEFIELD draft shield eats the hit first
    if (this.forcefieldUp) {
      this.forcefieldUp = false;
      this.invulnUntil = this.time.now + 600;
      this.nextForcefield = this.time.now
        + (draftCount(this.run, 'd_shield') >= 2 ? 12000 : 18000);
      this.popup(this.ship.x, this.ship.y - 30, 'FORCEFIELD DOWN', '#a85cf0');
      Sfx.hit();
      return;
    }
    // GUARD-BOT shield pulse next
    if (this.petShieldUp) {
      this.petShieldUp = false;
      this.invulnUntil = this.time.now + 600;
      this.popup(this.ship.x, this.ship.y - 30, 'GUARD SHIELD DOWN', '#35e0d0');
      Sfx.hit();
      return;
    }
    // turret shield eats the hit, then recharges
    if (this.shieldUp) {
      this.shieldUp = false;
      this.shieldGfx.setVisible(false);
      this.invulnUntil = this.time.now + 600;
      this.popup(this.ship.x, this.ship.y - 30, 'SHIELD DOWN', '#35e0d0');
      Sfx.hit();
      this.time.delayedCall(10000, () => {
        if (!this.gameOver && (this.run.turret || 0) >= 2 && this.shieldGfx) {
          this.shieldUp = true;
          this.shieldGfx.setVisible(true);
        }
      });
      return;
    }

    const base = kind === 'asteroid' ? 18
               : kind === 'enemy' ? (isBoss ? bossStats(this.run.level).contactDmg : 25)
               : (obj.bossShot ? bossStats(this.run.level).bulletDmg : 10);
    let dmg = Math.max(1, Math.round((base + this.run.level)
      * (obj.dmgX || 1)                                        // THE STARBREAKER hits x50
      * diffStats(this.run.difficulty || 0).dmg
      * SECTORS[this.run.sector || 'safe'].dmgMult             // sector risk
      * (1 - defensePct(this.run) / 100)));
    // past HARD, hits scale with the player's MAX hull — defense can't dodge it.
    // NIGHTMARE contact is a guaranteed one-shot; bullets nearly so.
    const d = this.run.difficulty || 0;
    if (d >= BRUTAL_DIFF) {
      const pmax = shipStats(this.run).maxHp;
      const pct = kind === 'bullet' ? (d >= 5 ? 0.75 : 0.45)
                                    : (d >= 5 ? 1.00 : 0.65);
      dmg = Math.max(dmg, Math.round(pmax * pct * (obj.dmgX ? 1.5 : 1)));
    }
    this.run.hp -= dmg;
    this.popup(this.ship.x, this.ship.y - 30, '-' + dmg, '#e3242b');
    this.invulnUntil = this.time.now + 1400;
    this.cameras.main.shake(150, 0.006);
    Sfx.hit();
    // damage flicker: kill any previous one first — overlapping alpha tweens
    // could strand the ship dark ("black ship" bug)
    this.tweens.killTweensOf(this.ship);
    this.ship.setAlpha(1);
    this.tweens.add({
      targets: this.ship, alpha: 0.2, duration: 120, yoyo: true, repeat: 5,
      onComplete: () => { if (this.ship) this.ship.setAlpha(1); }
    });
    this.updateHud();

    if (this.run.hp <= 0) {
      this.gameOver = true;
      this.explode(this.ship.x, this.ship.y, 40, [0xe3242b, 0xf2f2f2, 0xff8830]);
      this.ship.setVisible(false);
      this.ship.body.stop();
      if (this.turretSprite) this.turretSprite.setVisible(false);
      if (this.shieldGfx) this.shieldGfx.setVisible(false);
      if (this.petSprite) this.petSprite.setVisible(false);
      if (this.hyperGfx) this.hyperGfx.setVisible(false);
      if (this.hyperFrame) this.hyperFrame.setVisible(false);

      // wreck penalty scales with the sector you chose (50% / 65% / 100%),
      // and death throws you back to FLOOR 1 of the current difficulty.
      const penalty = Math.round(this.run.credits * SECTORS[this.run.sector || 'safe'].penalty);
      this.run.credits -= penalty;
      this.run.level = 1;
      this.run.broken = 0;
      // the in-run draft build dies with the ship
      // (INFERNAL retries keep the maxed loadout — it's the final stand)
      this.run.xp = 0;
      this.run.draftLevel = 1;
      this.run.draftPicks = {};
      if ((this.run.difficulty || 0) >= INFERNAL_IDX) {
        DRAFTS.forEach(dd => { this.run.draftPicks[dd.id] = dd.max; });
      }
      this.run.sector = 'safe';
      this.run.floorEvent = null;
      this.run.bountyPending = false;
      this.run.bountyBought = 0;
      this.run.placeRequest = null;
      this.clearDeployed();
      saveRun(this.run);
      this.time.delayedCall(1000, () =>
        this.scene.start('End', {
          penalty, credits: this.run.credits,
          diff: diffName(this.run.difficulty || 0)
        })
      );
    }
  }

  levelUp() {
    this.run.level++;
    this.run.broken = 0;
    this.bossKilled = false;   // next boss floor gets its own guardian
    this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 15);
    Sfx.levelup();

    // roll a floor event (25%) — shown under the level banner
    const ev = Math.random() < 0.25
      ? FLOOR_EVENTS[Math.floor(Math.random() * FLOOR_EVENTS.length)] : null;
    this.run.floorEvent = ev ? ev.id : null;

    const banner = this.add.text(this.scale.width / 2, this.scale.height / 2 - 60,
      'LEVEL ' + this.run.level + ' — ' + levelName(this.run.level), {
        fontFamily: 'monospace', fontSize: '36px', color: '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(25);
    this.tweens.add({
      targets: banner, alpha: 0, y: banner.y - 40,
      duration: 1600, ease: 'Cubic.easeIn',
      onComplete: () => banner.destroy()
    });
    if (ev) {
      const evb = this.add.text(this.scale.width / 2, this.scale.height / 2 - 20,
        ev.name + ' — ' + ev.desc, {
          fontFamily: 'monospace', fontSize: '18px', color: ev.css, fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(25);
      this.tweens.add({
        targets: evb, alpha: 0, y: evb.y - 30, duration: 2200, ease: 'Cubic.easeIn',
        onComplete: () => evb.destroy()
      });
    }

    if (isMegaLevel(this.run.level)) {
      // final-boss floor: the guardian comes IMMEDIATELY — no quota, no sector pick
      this.time.delayedCall(1200, () => {
        if (!this.gameOver && !this.bossActive && !this.bossKilled) this.spawnBoss(false, true);
      });
    } else if (this.run.level >= 4) {
      // from floor 4 on, the player picks the next sector's risk level
      this.time.delayedCall(400, () => this.openOverlay('Sector'));
    }
    this.updateHud();
  }

  // spawn one player bullet with all draft/reforge/evolution flags applied
  spawnBullet(ws, wpnType, ang, dmg) {
    const b = this.bullets.create(
      this.ship.x + Math.cos(ang) * 24,
      this.ship.y + Math.sin(ang) * 24,
      ws.bulletKey
    );
    b.setTint(ws.rarity.color).setRotation(ang).setDepth(4);
    if (Math.random() < 0.10 * draftCount(this.run, 'd_crit')) {
      dmg *= 2;
      b.setScale(1.4);   // crits fly visibly bigger
    }
    // BULLET MASS skill: bigger rounds (arcade body scales with the sprite)
    const bMass = 1 + 0.10 * skillLevel(this.run, 'bullet_size');
    if (bMass > 1) b.setScale(b.scaleX * bMass, b.scaleY * bMass);
    b.dmg = dmg;
    b.playerShot = true;      // enables explosive/poison impact effects
    b.wpnType = wpnType;      // usage mastery XP
    b.pierce = ws.pierce;     // SEEKER LANCE
    b.poisonFree = ws.poisonFree;
    b.vamp = ws.vamp;         // VAMPIRE reforge
    this.physics.velocityFromRotation(ang, ws.bulletSpeed, b.body.velocity);
    this.time.delayedCall(1100, () => { if (b.active) b.destroy(); });
  }

  tryFire(time) {
    if (this.gameOver) return;
    // TRIPLE TRIGGER: every equipped weapon fires in parallel, but each on its
    // OWN cooldown — a shotgun never inherits the SMG's fire rate.
    const multishot = hasSkill(this.run, 'multishot');
    const rateBoost = (1 + 0.10 * draftCount(this.run, 'd_rate'))  // RAPID CYCLER
      * (1 + 0.05 * skillLevel(this.run, 'atk_speed'));            // ATTACK SPEED skill
    const hyperBoost = time < this.hyperUntil ? 1 + this.hyperDmg : 1;
    const shipMult = shipStats(this.run).dmgMult * hyperBoost;
    if (!this.lastShots) this.lastShots = [];

    let activeFired = false, anyFired = false;
    this.run.weapons.forEach((wpn, idx) => {
      if (!multishot && idx !== this.run.active) return;
      if (time < (this.lastShots[idx] || 0)) return;
      const ws = weaponStats(wpn);
      this.lastShots[idx] = time + ws.fireRate / rateBoost;
      anyFired = true;
      if (idx === this.run.active) activeFired = true;
      const dmgMult = shipMult * damageMult(this.run, wpn.type);
      for (let i = 0; i < ws.count; i++) {
        const off = (i - (ws.count - 1) / 2) * ws.spread + Phaser.Math.FloatBetween(-0.02, 0.02);
        this.spawnBullet(ws, wpn.type, this.ship.rotation + off, ws.damage * dmgMult);
      }
    });

    // SIDE CANNON draft: extra angled shots, only when the active weapon fires
    if (activeFired) {
      const active = this.run.weapons[this.run.active];
      const st = weaponStats(active);
      const side = draftCount(this.run, 'd_side');
      for (let s = 0; s < side; s++) {
        const ang = this.ship.rotation + (s % 2 === 0 ? 0.6 : -0.6);
        this.spawnBullet(st, active.type, ang,
          st.damage * shipMult * damageMult(this.run, active.type) * 0.6);
      }
    }
    if (anyFired) Sfx.shoot();
  }

  // ---------- SHOCKWAVE [Q] / ORBITAL STRIKE [F] ----------

  // touch ability buttons — HYPER/SHOCKWAVE fire instantly, ORBITAL arms a
  // targeting mode: the NEXT tap on the field is the strike point
  pressAbility(skill) {
    if (skill === 'hyper') return this.activateHyper();
    if (skill === 'shockwave') return this.castShockwave();
    const lv = skillLevel(this.run, 'orbital');
    if (!lv || this.gameOver || this.paused) return;
    if (this.time.now < this.orbReadyAt) { Sfx.denied(); return; }
    this.orbitalAiming = !this.orbitalAiming;   // second F tap cancels
    if (this.orbitalAiming) {
      this.popup(this.ship.x, this.ship.y - 44, 'SELECT TARGET', '#f5c542');
    }
    Sfx.blip();
  }

  // per-frame button states: locked = grey ghost, cooling = grey + countdown,
  // hyper active = lit with seconds left, orbital armed = white pulse, else colored
  updateAbilityBtns(time) {
    this.abilityBtns.forEach(b => {
      const lv = skillLevel(this.run, b.skill);
      const readyAt = b.skill === 'hyper' ? this.hyperReadyAt
                    : b.skill === 'shockwave' ? this.shockReadyAt : this.orbReadyAt;
      const activeLeft = b.skill === 'hyper' && time < this.hyperUntil
        ? Math.ceil((this.hyperUntil - time) / 1000) : 0;
      const cdLeft = time < readyAt ? Math.ceil((readyAt - time) / 1000) : 0;

      const setCd = (txt, color) => {
        b.text.setVisible(false);
        b.cd.setVisible(true);
        if (b.cd.text !== txt) b.cd.setText(txt).setColor(color);
      };
      if (!lv) {                       // not bought in the skill tree yet
        b.circle.setStrokeStyle(2, 0x555555, 0.6).setAlpha(0.5);
        b.text.setVisible(true).setColor('#555555');
        b.cd.setVisible(false);
      } else if (activeLeft) {         // HYPER running — show time remaining
        b.circle.setStrokeStyle(3, b.col, 1).setAlpha(1);
        setCd('' + activeLeft, b.css);
      } else if (cdLeft) {             // cooling down — grey + counter
        b.circle.setStrokeStyle(2, 0x555555, 0.8).setAlpha(0.65);
        setCd('' + cdLeft, '#aaaaaa');
      } else if (b.skill === 'orbital' && this.orbitalAiming) {
        const pulse = 0.6 + 0.4 * Math.sin(time * 0.015);
        b.circle.setStrokeStyle(3, 0xffffff, pulse).setAlpha(1);
        b.text.setVisible(true).setColor('#ffffff');
        b.cd.setVisible(false);
      } else {                         // ready
        b.circle.setStrokeStyle(2, b.col, 0.9).setAlpha(1);
        b.text.setVisible(true).setColor(b.css);
        b.cd.setVisible(false);
      }
    });
  }

  castShockwave() {
    const lv = skillLevel(this.run, 'shockwave');
    if (!lv || this.gameOver || this.paused) return;
    const now = this.time.now;
    if (now < this.shockReadyAt) { Sfx.denied(); return; }
    this.shockReadyAt = now + SHOCKWAVE_CD * abilityHaste(this.run);
    const dmg = (20 + 40 * lv) * damageMult(this.run) * abilityPower(this.run);

    const ring = this.add.circle(this.ship.x, this.ship.y, 30)
      .setStrokeStyle(6, 0x35e0d0, 0.9).setDepth(15);
    this.tweens.add({
      targets: ring, scale: 16, alpha: 0, duration: 500, ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy()
    });
    this.cameras.main.shake(250, 0.008);
    Sfx.explode();

    // damage + knock everything away from the ship
    this.enemies.getChildren().slice().forEach(e => {
      if (!e.active) return;
      const ang = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, e.x, e.y);
      if (!e.isBoss) this.physics.velocityFromRotation(ang, 520, e.body.velocity);
      this.damageEnemy(e, dmg);
    });
    this.asteroids.getChildren().slice().forEach(a => {
      if (a.active) this.damageAsteroid(a, dmg);
    });
    this.enemyBullets.clear(true, true);   // the wave wipes incoming fire
  }

  // (tx, ty) = explicit strike point from touch targeting; keyboard [F]
  // omits them and strikes at the mouse cursor as before
  castOrbital(tx, ty) {
    const lv = skillLevel(this.run, 'orbital');
    if (!lv || this.gameOver || this.paused) return;
    const now = this.time.now;
    if (now < this.orbReadyAt) { Sfx.denied(); return; }
    this.orbReadyAt = now + ORBITAL_CD * abilityHaste(this.run);

    let x = tx, y = ty;
    if (x === undefined) {
      const p = this.input.activePointer;
      p.updateWorldPoint(this.cameras.main);
      x = p.worldX;
      y = p.worldY;
    }
    const radius = 90 + 15 * lv;
    const dmg = (60 + 60 * lv) * damageMult(this.run) * abilityPower(this.run);

    // beam column + impact flash
    const beam = this.add.rectangle(x, y / 2, 26, y, 0xf5c542, 0.85).setDepth(15);
    const zone = this.add.circle(x, y, radius, 0xf5c542, 0.25)
      .setStrokeStyle(2, 0xf5c542, 0.9).setDepth(14);
    this.tweens.add({
      targets: [beam, zone], alpha: 0, duration: 450,
      onComplete: () => { beam.destroy(); zone.destroy(); }
    });
    this.explode(x, y, 30, [0xf5c542, 0xff8830, 0xffffff]);
    this.cameras.main.shake(300, 0.01);
    Sfx.explode();

    this.enemies.getChildren().slice().forEach(e => {
      if (e.active && Phaser.Math.Distance.Between(x, y, e.x, e.y) < radius) this.damageEnemy(e, dmg);
    });
    this.asteroids.getChildren().slice().forEach(a => {
      if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < radius) this.damageAsteroid(a, dmg);
    });
  }

  // ---------- deployable ground turrets (Y menu) ----------

  placeDeployable(key) {
    if (this.deployed.length >= 3) {
      const old = this.deployed.shift();   // oldest turret gets replaced
      old.sprite.destroy();
      if (old.ring) old.ring.destroy();
    }
    const lv = depLevel(this.run, key);
    const spec = DEPLOYABLES[key];
    const spr = this.add.image(this.ship.x, this.ship.y, 'deturret')
      .setTint(spec.color).setDepth(3);
    const d = { key, lv, sprite: spr, nextAct: 0 };
    if (key === 'frost') {
      d.radius = Math.round((150 + 15 * lv) * (1 + (turretAmp(this.run) - 1) * 0.5));
      d.ring = this.add.circle(spr.x, spr.y, d.radius)
        .setStrokeStyle(1, 0x4a9df8, 0.35).setDepth(2);
    }
    if (key === 'mender') {
      d.ring = this.add.circle(spr.x, spr.y, 140)
        .setStrokeStyle(1, 0x58d858, 0.35).setDepth(2);
    }
    this.deployed.push(d);
    this.popup(spr.x, spr.y - 24, spec.name + ' DEPLOYED',
      '#' + spec.color.toString(16).padStart(6, '0'));
    Sfx.buy();
  }

  clearDeployed() {
    this.deployed.forEach(d => { d.sprite.destroy(); if (d.ring) d.ring.destroy(); });
    this.deployed = [];
  }

  // ---------- HYPER ASTRONIC ----------

  activateHyper() {
    const lv = skillLevel(this.run, 'hyper');
    if (!lv || this.gameOver || this.paused) return;
    const now = this.time.now;
    if (now < this.hyperUntil) return;
    if (now < this.hyperReadyAt) {
      Sfx.denied();
      this.popup(this.ship.x, this.ship.y - 40,
        'RECHARGING ' + Math.ceil((this.hyperReadyAt - now) / 1000) + 's', '#555555');
      return;
    }
    const spec = HYPER_LEVELS[lv - 1];
    this.hyperUntil = now + spec.dur;
    this.hyperDmg = spec.dmg;
    this.hyperReadyAt = now + spec.dur + HYPER_COOLDOWN * abilityHaste(this.run);
    this.popup(this.ship.x, this.ship.y - 44, 'HYPER ASTRONIC', '#35e0d0');
    this.cameras.main.flash(200, 53, 224, 208);
    Sfx.levelup();
  }

  // ---------- turret ----------

  // (Re)build turret sprite, heal timer and shield to match run.turret.
  // Called on scene create and whenever the shop sold a new tier.
  setupTurret() {
    this.turretTier = this.run.turret || 0;
    if (this.turretTimer) { this.turretTimer.remove(); this.turretTimer = null; }
    if (this.turretSprite) { this.turretSprite.destroy(); this.turretSprite = null; }
    if (this.shieldGfx) { this.shieldGfx.destroy(); this.shieldGfx = null; }
    this.shieldUp = false;
    if (this.turretTier === 0) return;

    const spec = TURRETS[this.turretTier - 1];
    this.turretSprite = this.add.image(this.ship.x, this.ship.y, 'turret')
      .setTint(TURRET_COLORS[this.turretTier - 1]).setDepth(6);

    this.turretTimer = this.time.addEvent({
      delay: spec.interval, loop: true,
      callback: () => {
        if (this.gameOver) return;
        const max = shipStats(this.run).maxHp;
        if (this.run.hp < max) {
          this.run.hp = Math.min(max, this.run.hp + spec.heal);
          this.popup(this.ship.x, this.ship.y - 30, '+' + spec.heal, '#58d858');
          this.updateHud();
        }
      }
    });

    if (spec.shield) {
      this.shieldGfx = this.add.circle(this.ship.x, this.ship.y, 30)
        .setStrokeStyle(2, 0x35e0d0, 0.8).setDepth(6);
      this.shieldUp = true;
    }
  }

  // ---------- pets ----------

  // (Re)deploy the active robot pet. Field pets (miner/gunner/collector) fly
  // off the ship to work and return when idle — movement/AI runs in updatePet.
  // REPAIR-BOT is the stay-home pet: it never leaves the owner's side.
  setupPet() {
    this.petType = this.run.activePet || null;
    if (this.petTimer) { this.petTimer.remove(); this.petTimer = null; }
    if (this.petSprite) { this.petSprite.destroy(); this.petSprite = null; }
    if (!this.petType) return;

    const spec = PETS[this.petType];
    // VOID DRAGON flies with its real AI art: SCREEN blend melts the black bg,
    // no tint (the art carries its own colors), art faces up → rotation offset
    const dragonArt = this.petType === 'dragon' && this.textures.exists('void_dragon_art');
    this.petSprite = this.add.image(this.ship.x - 30, this.ship.y - 20,
      dragonArt ? 'void_dragon_art' : 'pet_' + this.petType).setDepth(6);
    if (dragonArt) {
      this.petSprite.setBlendMode(Phaser.BlendModes.SCREEN).setScale(0.09);
      this.petSprite.rotOffset = Math.PI / 2;
    } else {
      this.petSprite.setTint(spec.color);
    }
    this.petNextAct = 0;   // next shot / heal timestamp
  }

  nearestOf(group, x, y, maxDist) {
    let best = null, bestD = maxDist || Infinity;
    group.getChildren().forEach(o => {
      if (!o.active) return;
      const d = Phaser.Math.Distance.Between(x, y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    });
    return best;
  }

  nearestChest(x, y) {
    let best = null, bestD = Infinity;
    this.chests.getChildren().forEach(c => {
      if (!c.active || c.opened || !c.body.enable) return;
      const d = Phaser.Math.Distance.Between(x, y, c.x, c.y);
      if (d < bestD) { bestD = d; best = c; }
    });
    return best;
  }

  // per-frame pet AI: fly to the job, do it, come home when there's nothing left.
  // Retargets every frame, so a chest appearing mid-return redirects the bot.
  updatePet(time, dt) {
    const pet = this.petSprite;
    if (!pet) return;
    const homeX = this.ship.x - Math.cos(this.ship.rotation) * 34 - 10;
    const homeY = this.ship.y - Math.sin(this.ship.rotation) * 34 - 14;

    const pLv = petLevel(this.run, this.petType);

    if (this.petType === 'repair' || this.petType === 'guard') {
      // stay-home pets: dock beside the owner
      pet.x += (homeX - pet.x) * 0.08;
      pet.y += (homeY - pet.y) * 0.08;
      if (time > this.petNextAct) {
        if (this.petType === 'repair') {
          this.petNextAct = time + 4000;
          const max = shipStats(this.run).maxHp;
          const heal = 3 + (pLv - 1);           // pet level = stronger heals
          if (this.run.hp < max) {
            this.run.hp = Math.min(max, this.run.hp + heal);
            this.popup(pet.x, pet.y - 16, '+' + heal, '#4a9df8');
            this.updateHud();
          }
        } else {
          // GUARD-BOT: periodic 1-hit shield pulse (faster with levels)
          this.petNextAct = time + Math.max(12000, 28000 - 2000 * pLv);
          if (!this.petShieldUp) {
            this.petShieldUp = true;
            this.popup(pet.x, pet.y - 16, 'GUARD SHIELD UP', '#35e0d0');
          }
        }
      }
      return;
    }

    const target = this.petType === 'collector' ? this.nearestChest(pet.x, pet.y)
                 : this.petType === 'gunner' || this.petType === 'sniper'
                   ? this.nearestOf(this.enemies, pet.x, pet.y)
                 : this.petType === 'dragon'
                   ? (this.nearestGuest(pet.x, pet.y) || this.nearestOf(this.enemies, pet.x, pet.y)
                      || this.nearestOf(this.asteroids, pet.x, pet.y))
                 : this.petType === 'bomber'
                   ? (this.nearestOf(this.asteroids, pet.x, pet.y) || this.nearestOf(this.enemies, pet.x, pet.y))
                 :   this.nearestOf(this.asteroids, pet.x, pet.y);

    if (target) {
      const d = Phaser.Math.Distance.Between(pet.x, pet.y, target.x, target.y);
      if (this.petType === 'collector') {
        this.petMoveToward(target, dt);              // fly all the way to the chest
        if (d < 26) this.openChest(target);          // pop it open on contact
      } else {
        // fighters close to combat range, then engage in person
        const range = this.petType === 'sniper' ? 380 : 150;
        // dragon: serial volleys at DOUBLE the owner's current fire rate
        const rate = this.petType === 'miner' ? 900
                   : this.petType === 'sniper' ? 2400 - 120 * pLv
                   : this.petType === 'bomber' ? 1900 - 80 * pLv
                   : this.petType === 'dragon'
                     ? Math.max(120, weaponStats(this.run.weapons[this.run.active]).fireRate / 2)
                   : 1000;
        if (d > range) this.petMoveToward(target, dt);
        if (d < range + 90 && time > this.petNextAct) {
          this.petNextAct = time + Math.max(400, rate);
          this.petFire(target);
        }
      }
    } else {
      // no work left — drift back to the owner's side
      pet.x += (homeX - pet.x) * 0.06;
      pet.y += (homeY - pet.y) * 0.06;
    }
  }

  petMoveToward(t, dt) {
    const pet = this.petSprite;
    const ang = Phaser.Math.Angle.Between(pet.x, pet.y, t.x, t.y);
    // pet level + PET OVERDRIVE draft = faster field pets
    const spd = 320 * (1 + 0.05 * (petLevel(this.run, this.petType) - 1))
                    * (1 + 0.3 * draftCount(this.run, 'd_pets'));
    pet.x += Math.cos(ang) * spd * dt;
    pet.y += Math.sin(ang) * spd * dt;
    pet.setRotation(ang + (pet.rotOffset || 0));
  }

  petFire(target) {
    const pet = this.petSprite;
    const type = this.petType;
    const ang = Phaser.Math.Angle.Between(pet.x, pet.y, target.x, target.y);
    // asteroid-only bullets vs enemy-only bullets ride different groups
    const vsAsteroid = type === 'miner'
      || ((type === 'bomber' || type === 'dragon') && this.asteroids.contains(target));
    const group = vsAsteroid ? this.petBullets : this.petEnemyBullets;
    const tex = type === 'sniper' ? 'b_railgun' : type === 'bomber' ? 'b_shotgun'
              : type === 'miner' || type === 'dragon' ? 'b_smg' : 'b_pistol';
    const b = group.create(pet.x, pet.y, tex);
    b.setTint(PETS[type].color).setRotation(ang).setDepth(4);
    const base = type === 'miner' ? 2 + this.run.level * 0.6
               : type === 'sniper' ? 8 + this.run.level * 1.5
               : type === 'bomber' ? 4 + this.run.level * 0.9
               : type === 'dragon' ? 4 + this.run.level * 1.0
               : 3 + this.run.level * 0.8;
    // pet level + PET OVERDRIVE + damage-core skills all stack
    b.dmg = base * (1 + 0.15 * (petLevel(this.run, type) - 1))
                 * (1 + 0.3 * draftCount(this.run, 'd_pets'))
                 * damageMult(this.run);
    // the dragon rends the void: double damage against event guests
    if (type === 'dragon' && target && target.isGuest) b.dmg *= 2;
    if (type === 'bomber') b.petBomb = true;   // AoE on impact
    this.physics.velocityFromRotation(ang, type === 'sniper' ? 760 : 540, b.body.velocity);
    this.time.delayedCall(1300, () => { if (b.active) b.destroy(); });
  }

  // BOMBER-BOT charge: splash damage around the impact point
  petBombBlast(x, y, dmg) {
    this.explode(x, y, 8, [0xa85cf0, 0xff8830]);
    this.asteroids.getChildren().slice().forEach(a => {
      if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < 60) this.damageAsteroid(a, dmg * 0.6);
    });
    this.enemies.getChildren().slice().forEach(e => {
      if (e.active && Phaser.Math.Distance.Between(x, y, e.x, e.y) < 60) this.damageEnemy(e, dmg * 0.6);
    });
  }

  // ---------- chests ----------

  maybeDropChest(x, y, source) {
    // per-rarity percent table (CHEST_CHANCES); pirates roll with a x2 boost
    const rarity = rollChestDrop(this.run, source === 'enemy' ? 2 : 1);
    if (rarity < 0) return;
    this.spawnChest(x, y, rarity);
  }

  spawnChest(x, y, rarity) {
    const c = this.chests.create(x, y, 'chest')
      .setDepth(2).setTint(RARITIES[rarity].color);
    c.rarity = rarity;
    c.body.setVelocity(Phaser.Math.Between(-20, 20), Phaser.Math.Between(-20, 20));
    c.body.setDrag(30, 30);
    this.tweens.add({ targets: c, scale: 1.2, duration: 500, yoyo: true, repeat: -1 });

    // despawns after 12s, blinking through the last 3
    this.time.delayedCall(9000, () => {
      if (c.active && !c.opened) {
        this.tweens.add({ targets: c, alpha: 0.15, duration: 250, yoyo: true, repeat: 11 });
      }
    });
    this.time.delayedCall(12000, () => { if (c.active && !c.opened) c.destroy(); });
  }

  openChest(c) {
    if (!c.active || c.opened) return;
    c.opened = true;
    this.run.chestsOpened = (this.run.chestsOpened || 0) + 1;
    this.announceCollections();
    const r = c.rarity;
    // treasure skills roll the loot as if the chest were rarer
    const loot = rollChestLoot(this.run, Math.min(RARITIES.length - 1, r + treasureBonus(this.run)));

    // permanent chest bonuses are CAPPED (DEF 60% / DMG +100% / +300 max HP) —
    // uncapped they made infinite bounty-chest farming degenerate.
    if (loot.kind === 'heal') {
      this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + loot.amount);
    } else if (loot.kind === 'maxhp') {
      const add = Math.min(loot.amount, 300 - (this.run.bonusHp || 0));
      if (add > 0) { this.run.bonusHp = (this.run.bonusHp || 0) + add; this.run.hp += add; }
      else this.run.credits += loot.amount * 25;   // capped → pays credits instead
    } else if (loot.kind === 'defense') {
      this.run.defense = Math.min(60, (this.run.defense || 0) + loot.amount);
    } else if (loot.kind === 'void') {
      this.run.voidCredits = (this.run.voidCredits || 0) + loot.amount;
    } else if (loot.kind === 'dmg') {
      if ((this.run.dmgBonus || 0) < 1) {
        this.run.dmgBonus = Math.min(1, (this.run.dmgBonus || 0) + loot.amount / 100);
      } else {
        this.run.credits += loot.amount * 25;      // capped → pays credits instead
      }
    } else {
      this.run.credits += loot.amount;
    }

    // opening animation: squash-pop, rarity burst, then reveal the loot
    c.body.stop();
    c.body.enable = false;
    this.tweens.killTweensOf(c);
    c.setAlpha(1).setScale(1);
    Sfx.buy();
    this.tweens.add({
      targets: c, scaleX: 1.7, scaleY: 0.4, duration: 110, yoyo: true,
      onComplete: () => {
        this.explode(c.x, c.y, 16, [RARITIES[r].color, 0xffffff]);
        const tag = this.add.text(c.x, c.y - 16, RARITIES[r].name + ' CHEST', {
          fontFamily: 'monospace', fontSize: '11px', color: RARITIES[r].css
        }).setOrigin(0.5).setDepth(15);
        this.tweens.add({
          targets: tag, y: tag.y - 26, alpha: 0, duration: 1200,
          onComplete: () => tag.destroy()
        });
        this.popup(c.x, c.y + 6, loot.text, loot.css);
        c.destroy();
        Sfx.levelup();
        this.updateHud();
      }
    });
  }

  // ---------- fx helpers ----------

  explode(x, y, quantity, tints) {
    const p = this.add.particles(x, y, 'pixel', {
      speed: { min: 60, max: 220 },
      lifespan: 450,
      quantity,
      scale: { start: 2, end: 0 },
      tint: tints,
      emitting: false
    });
    p.explode();
    // one-shot emitters must be destroyed or they pile up by the thousands
    // (explosive rounds spawn one per bullet hit) and eventually crash the tab
    this.time.delayedCall(500, () => p.destroy());
  }

  popup(x, y, msg, color) {
    const t = this.add.text(x, y, msg, {
      fontFamily: 'monospace', fontSize: '16px', color, fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(15);
    this.tweens.add({
      targets: t, y: y - 34, alpha: 0, duration: 800,
      onComplete: () => t.destroy()
    });
  }

  // ---------- loop ----------

  update(time) {
    if (this.paused || this.gameOver) return;

    // self-heal if an overlay's resume event was missed
    if ((this.run.turret || 0) !== this.turretTier) this.setupTurret();
    if ((this.run.activePet || null) !== this.petType) this.setupPet();

    // movement — keyboard, or the virtual joystick when a touch drives it
    const speed = shipStats(this.run).speed;
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;
    let mvx = right - left, mvy = down - up;
    let moving = left || right || up || down;
    // self-heal: a missed pointerup (overlay opened mid-drag, browser stole
    // the touch) would leave a "stuck" stick that blocks new touches
    if (this.joyPointer && !this.joyPointer.isDown) this.releaseJoystick();
    if (this.joyPointer && this.joyPointer.isDown && this.joyBase) {
      let dx = this.joyPointer.x - this.joyBase.x;
      let dy = this.joyPointer.y - this.joyBase.y;
      let d = Math.hypot(dx, dy);
      // finger past the rim: the base drags along, so direction flips respond
      // instantly instead of fighting a far-away anchor
      if (d > 56) {
        this.joyBase.x = this.joyPointer.x - (dx / d) * 56;
        this.joyBase.y = this.joyPointer.y - (dy / d) * 56;
        this.joyBaseGfx.setPosition(this.joyBase.x, this.joyBase.y);
        dx = this.joyPointer.x - this.joyBase.x;
        dy = this.joyPointer.y - this.joyBase.y;
        d = 56;
      }
      if (d > 10) { mvx = dx / d; mvy = dy / d; moving = true; }
      const k = Math.min(d, 56);
      this.joyKnobGfx.setPosition(
        this.joyBase.x + (d ? (dx / d) * k : 0),
        this.joyBase.y + (d ? (dy / d) * k : 0));
    }
    // VOID WARRIOR snare: engines dead, guns hot
    if (time < this.rootedUntil) { mvx = 0; mvy = 0; moving = false; }
    this.ship.setVelocity(mvx * speed, mvy * speed);
    this.ship.body.velocity.normalize().scale(speed * (moving ? 1 : 0));

    // thruster exhaust from the tail
    if (moving) {
      this.thruster.emitParticleAt(
        this.ship.x - Math.cos(this.ship.rotation) * 18,
        this.ship.y - Math.sin(this.ship.rotation) * 18
      );
    }

    // aim: desktop follows the mouse (world point recomputed every frame so
    // scaling never desyncs); touch is FULL AUTO-AIM on the nearest threat
    if (!window.IS_TOUCH) {
      const p = this.input.activePointer;
      p.updateWorldPoint(this.cameras.main);
      this.ship.rotation = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);
    } else {
      const t = this.nearestOf(this.enemies, this.ship.x, this.ship.y)
             || this.nearestOf(this.asteroids, this.ship.x, this.ship.y);
      if (t) this.ship.rotation = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, t.x, t.y);
    }

    // auto-fire: the ship shoots continuously — mouse only aims
    this.tryFire(time);

    const dt = this.game.loop.delta / 1000;

    // HOMING ROUNDS: player bullets curve toward the nearest pirate
    // (or asteroid when the sky is clear)
    if (hasSkill(this.run, 'homing')) {
      this.bullets.getChildren().forEach(b => {
        if (!b.active) return;
        const t = this.nearestOf(this.enemies, b.x, b.y, 600)
               || this.nearestOf(this.asteroids, b.x, b.y, 600);
        if (!t) return;
        const want = Phaser.Math.Angle.Between(b.x, b.y, t.x, t.y);
        const spd = b.body.velocity.length();
        const na = Phaser.Math.Angle.RotateTo(b.body.velocity.angle(), want, 7 * dt);
        this.physics.velocityFromRotation(na, spd, b.body.velocity);
        b.setRotation(na);
      });
    }

    // pet / drone / ground-turret shots are smart munitions: always homing
    const steer = (group, targets) => {
      group.getChildren().forEach(b => {
        if (!b.active) return;
        const tg = this.nearestOf(targets, b.x, b.y, 520);
        if (!tg) return;
        const want = Phaser.Math.Angle.Between(b.x, b.y, tg.x, tg.y);
        const spd = b.body.velocity.length();
        const na = Phaser.Math.Angle.RotateTo(b.body.velocity.angle(), want, 8 * dt);
        this.physics.velocityFromRotation(na, spd, b.body.velocity);
        b.setRotation(na);
      });
    };
    steer(this.petEnemyBullets, this.enemies);
    steer(this.petBullets, this.asteroids);

    // VERY HARD+: pirate fire is GUIDED — every hostile bullet curves at the ship
    if ((this.run.difficulty || 0) >= BRUTAL_DIFF) {
      const turn = (this.run.difficulty || 0) >= 5 ? 5 : 3;
      this.enemyBullets.getChildren().forEach(b => {
        if (!b.active) return;
        const want = Phaser.Math.Angle.Between(b.x, b.y, this.ship.x, this.ship.y);
        const spd = b.body.velocity.length();
        const na = Phaser.Math.Angle.RotateTo(b.body.velocity.angle(), want, turn * dt);
        this.physics.velocityFromRotation(na, spd, b.body.velocity);
        b.setRotation(na);
      });
    }

    // TOXIC ROUNDS pools: tick damage inside, fade out after 3s
    for (let i = this.poisonPools.length - 1; i >= 0; i--) {
      const pool = this.poisonPools[i];
      if (time > pool.until) {
        pool.gfx.destroy();
        this.poisonPools.splice(i, 1);
        continue;
      }
      pool.gfx.setAlpha(0.5 + 0.5 * ((pool.until - time) / 3000));
      if (time > pool.nextTick) {
        pool.nextTick = time + 500;
        const tick = 1 + this.run.level * 0.5;
        this.enemies.getChildren().slice().forEach(e => {
          if (e.active && Phaser.Math.Distance.Between(pool.x, pool.y, e.x, e.y) < pool.r + 12) {
            this.damageEnemy(e, tick);
          }
        });
        this.asteroids.getChildren().slice().forEach(a => {
          if (a.active && Phaser.Math.Distance.Between(pool.x, pool.y, a.x, a.y) < pool.r + 12) {
            this.damageAsteroid(a, tick);
          }
        });
      }
    }

    // HYPER ASTRONIC aura + HUD status
    const hyperOn = time < this.hyperUntil;
    this.hyperGfx.setVisible(hyperOn);
    if (hyperOn) {
      this.hyperGfx.setPosition(this.ship.x, this.ship.y)
        .setScale(1 + 0.08 * Math.sin(time * 0.02));
    }
    // frame glow breathes while HYPER is up, vanishes with it
    this.hyperFrame.setVisible(hyperOn);
    if (hyperOn) this.hyperFrame.setAlpha(0.35 + 0.3 * Math.sin(time * 0.008));

    // touch ability buttons: locked/cooldown/ready states
    if (this.abilityBtns) this.updateAbilityBtns(time);
    if (!window.IS_TOUCH && skillLevel(this.run, 'hyper') > 0) {
      const txt = hyperOn ? 'HYPER ' + Math.ceil((this.hyperUntil - time) / 1000) + 's'
                : time < this.hyperReadyAt ? 'HYPER RECHARGE ' + Math.ceil((this.hyperReadyAt - time) / 1000) + 's'
                : 'HYPER READY [SPACE]';
      if (this.hyperText.text !== txt) {
        this.hyperText.setText(txt)
          .setColor(hyperOn ? '#35e0d0' : time < this.hyperReadyAt ? '#555555' : '#58d858');
      }
    }
    if (!window.IS_TOUCH && skillLevel(this.run, 'shockwave') > 0) {
      const qt = time < this.shockReadyAt
        ? 'SHOCKWAVE ' + Math.ceil((this.shockReadyAt - time) / 1000) + 's'
        : 'SHOCKWAVE READY [Q]';
      if (this.qText.text !== qt) {
        this.qText.setText(qt).setColor(time < this.shockReadyAt ? '#555555' : '#35e0d0');
      }
    }
    if (!window.IS_TOUCH && skillLevel(this.run, 'orbital') > 0) {
      const ft = time < this.orbReadyAt
        ? 'ORBITAL ' + Math.ceil((this.orbReadyAt - time) / 1000) + 's'
        : 'ORBITAL READY [F]';
      if (this.fText.text !== ft) {
        this.fText.setText(ft).setColor(time < this.orbReadyAt ? '#555555' : '#f5c542');
      }
    }

    // enemy AI: chase the player, take potshots. Armored floors are faster
    // and trigger-happier; the boss strafes in slow and fires 3-round spreads.
    const armored = this.run.level > 10;
    this.enemies.getChildren().forEach(e => {
      if (!e.active) return;
      // radiation melt (ASTRONOMIC meteors): steady %max-hp ticks until the
      // 30% budget runs dry — pre-divided so targetMult can't inflate the cap
      if (e.radLeft > 0 && time > (e.nextRad || 0)) {
        e.nextRad = time + 500;
        const tick = Math.min(e.radLeft, Math.max(1, Math.round((e.maxHp || 10) * 0.03)));
        e.radLeft -= tick;
        this.damageEnemy(e, tick / targetMult(this.run, e.isBoss ? 'boss' : 'pirate'));
        if (!e.active) return;
      }
      const ang = Phaser.Math.Angle.Between(e.x, e.y, this.ship.x, this.ship.y);
      e.rotation = ang + (e.artRot || 0);   // AI art faces up, not right
      let spd = e.isBoss ? 55 + this.run.level * 2
                : Math.min(70 + this.run.level * 6, armored ? 210 : 160);
      // INTERCEPTOR: kamikaze lunges — bursts of extreme speed, no guns
      if (e.kind === 'interceptor') {
        if (time > (e.nextDash || 0)) {
          e.nextDash = time + 1700;
          e.dashUntil = time + 750;
        }
        spd = time < (e.dashUntil || 0) ? 500 : 190;
      }
      // WARPER: blinks beside the ship, then unloads — barely moves otherwise
      if (e.kind === 'warper') {
        spd = 40;
        if (time > (e.nextWarp || 0)) {
          e.nextWarp = time + 2800;
          this.explode(e.x, e.y, 8, [0xa85cf0, 0x35e0d0]);
          const wa = Math.random() * Math.PI * 2;
          const wr = Phaser.Math.Between(160, 250);
          e.setPosition(
            Phaser.Math.Clamp(this.ship.x + Math.cos(wa) * wr, 30, this.scale.width - 30),
            Phaser.Math.Clamp(this.ship.y + Math.sin(wa) * wr, 30, this.scale.height - 30));
          this.explode(e.x, e.y, 8, [0xa85cf0, 0x35e0d0]);
          e.nextShot = time + 350;   // opens fire right after the blink
        }
      }
      // GUESTS OF THE VOID: purple elites with class abilities
      if (e.kind === 'void') {
        const g = VOID_GUESTS[e.voidClass];
        spd = g.speed;
        if (e.voidClass === 'assassin' && time < (e.dashUntil || 0)) spd = 520;
        if (time > (e.nextAbility || 0)) {
          if (e.voidClass === 'warrior'
              && Phaser.Math.Distance.Between(e.x, e.y, this.ship.x, this.ship.y) < 300) {
            // hurl a snare trap at the ship's current spot
            e.nextAbility = time + g.trapCd;
            const tr = this.voidHazards.create(e.x, e.y, 'void_trap').setDepth(3);
            tr.hazType = 'trap';
            const ta = Phaser.Math.Angle.Between(e.x, e.y, this.ship.x, this.ship.y);
            this.physics.velocityFromRotation(ta, 340, tr.body.velocity);
            this.time.delayedCall(600, () => { if (tr.active) tr.body.setVelocity(0, 0); });
            this.time.delayedCall(6000, () => { if (tr.active) tr.destroy(); });
          } else if (e.voidClass === 'assassin') {
            // marker orb: touch it and the assassin blinks in for the kill
            e.nextAbility = time + g.orbCd;
            const ob = this.voidHazards.create(e.x, e.y, 'void_orb').setDepth(3);
            ob.hazType = 'orb';
            ob.owner = e;
            this.physics.velocityFromRotation(ang, 300, ob.body.velocity);
            this.time.delayedCall(3000, () => { if (ob.active) ob.destroy(); });
          } else if (e.voidClass === 'tank') {
            // dark blessing: nearby mobs gain +50% health — once each, EVER
            // (voidBuffed flag caps the aura no matter how many tanks stack)
            e.nextAbility = time + 1000;
            this.enemies.getChildren().forEach(o => {
              if (!o.active || o === e || o.isBoss || o.voidBuffed) return;
              if (Phaser.Math.Distance.Between(e.x, e.y, o.x, o.y) > g.auraR) return;
              o.voidBuffed = true;
              if (o.hitBased) {
                o.hitsLeft = Math.ceil(o.hitsLeft * 1.5);
                o.maxHits = Math.ceil((o.maxHits || o.hitsLeft) * 1.5);
              } else {
                o.hp = Math.round(o.hp * 1.5);
                o.maxHp = Math.round((o.maxHp || o.hp) * 1.5);
              }
              this.popup(o.x, o.y - 18, '+50% HP', '#a85cf0');
            });
          } else {
            e.nextAbility = time + 1500;   // warrior out of range: retry soon
          }
        }
      }
      // FROST TURRET aura slows anything inside its ring
      for (const dp of this.deployed) {
        if (dp.key === 'frost'
            && Phaser.Math.Distance.Between(dp.sprite.x, dp.sprite.y, e.x, e.y) < dp.radius) {
          spd *= 0.45;
          break;
        }
      }
      this.physics.velocityFromRotation(ang, spd, e.body.velocity);
      // boss extra abilities — final bosses always have them, regular
      // dreadnoughts gain them as the difficulty climbs
      if (e.isBoss) {
        // energy-shield ring rides along, pulsing while it's up
        if (e.shieldGfx) {
          e.shieldGfx.setPosition(e.x, e.y).setVisible(e.shieldHp > 0)
            .setAlpha(0.55 + 0.35 * Math.sin(time * 0.012));
        }
        const dl = this.run.difficulty || 0;
        if ((e.megaBoss || dl >= 1) && time > (e.nextRing || 0)) {
          // radial burst: a full ring of bullets
          e.nextRing = time + (e.megaBoss ? 3200 : 6000);
          const n = e.megaBoss ? 16 : 10;
          for (let i = 0; i < n; i++) {
            const ba = (i / n) * Math.PI * 2;
            const rb = this.enemyBullets.create(
              e.x + Math.cos(ba) * 40, e.y + Math.sin(ba) * 40, 'b_shotgun');
            rb.setTint(e.megaBoss ? 0xcc66ff : 0xe3242b).setDepth(4);
            rb.bossShot = e.megaBoss;
            rb.dmgX = e.dmgX;   // STARBREAKER rings hit x50
            this.physics.velocityFromRotation(ba, 280, rb.body.velocity);
            this.time.delayedCall(2800, () => { if (rb.active) rb.destroy(); });
          }
          Sfx.hit();
        }
        if ((e.megaBoss || dl >= 2) && time > (e.nextSummon || 0)) {
          // reinforcements
          e.nextSummon = time + (e.megaBoss ? 7000 : 12000);
          if (e.voidBoss) {
            // the Patron calls its own kind — guests, not pirates
            const vk = Object.keys(VOID_GUESTS);
            this.spawnVoidGuest(vk[Math.floor(Math.random() * vk.length)], e.x, e.y);
          } else {
            this.spawnEnemy();
            if (e.megaBoss) this.spawnEnemy();
          }
        }
      }
      if (time > e.nextShot) {
        if (e.isBoss) {
          e.nextShot = time + Phaser.Math.Between(1100, 1700);
          for (const off of [-0.28, 0, 0.28]) {
            const ba = ang + off;
            const b = this.enemyBullets.create(
              e.x + Math.cos(ba) * 40, e.y + Math.sin(ba) * 40, 'b_railgun'
            );
            b.setTint(0xe3242b).setRotation(ba).setDepth(4);
            b.bossShot = true;
            b.dmgX = e.dmgX;
            this.physics.velocityFromRotation(ba, 400, b.body.velocity);
            this.time.delayedCall(2600, () => { if (b.active) b.destroy(); });
          }
        } else if (e.kind === 'warper') {
          // teleporting gunner: tight 3-round burst after every blink
          e.nextShot = time + 2800;
          for (const off of [-0.22, 0, 0.22]) {
            const ba = ang + off;
            const b = this.enemyBullets.create(
              e.x + Math.cos(ba) * 22, e.y + Math.sin(ba) * 22, 'b_smg');
            b.setTint(0xa85cf0).setRotation(ba).setDepth(4);
            this.physics.velocityFromRotation(ba, 420, b.body.velocity);
            this.time.delayedCall(2200, () => { if (b.active) b.destroy(); });
          }
        } else if (e.kind === 'void') {
          // void lasers: fewer, heavier, purple — dmgX rides on the bullet
          e.nextShot = time + Phaser.Math.Between(1800, 2600);
          const b = this.enemyBullets.create(
            e.x + Math.cos(ang) * 22, e.y + Math.sin(ang) * 22, 'b_railgun');
          b.setTint(0xa85cf0).setRotation(ang).setDepth(4);
          b.dmgX = e.dmgX;
          this.physics.velocityFromRotation(ang, 380, b.body.velocity);
          this.time.delayedCall(2400, () => { if (b.active) b.destroy(); });
        } else if (e.kind !== 'interceptor') {
          e.nextShot = time + (armored
            ? Phaser.Math.Between(1000, 1800) : Phaser.Math.Between(1400, 2400));
          const b = this.enemyBullets.create(
            e.x + Math.cos(ang) * 22, e.y + Math.sin(ang) * 22, 'b_pistol'
          );
          b.setTint(0xe3242b).setRotation(ang).setDepth(4);
          this.physics.velocityFromRotation(ang, armored ? 380 : 320, b.body.velocity);
          this.time.delayedCall(2200, () => { if (b.active) b.destroy(); });
        }
      }
    });

    // turret orbits the ship; shield ring follows it
    if (this.turretSprite) {
      const ta = time * 0.003;
      this.turretSprite.setPosition(
        this.ship.x + Math.cos(ta) * 34,
        this.ship.y + Math.sin(ta) * 34
      );
    }
    if (this.shieldGfx && this.shieldUp) {
      this.shieldGfx.setPosition(this.ship.x, this.ship.y);
    }

    // pet AI: field pets fly out to work and return, repair-bot stays docked
    this.updatePet(time, dt);
    this.updateVoidWeapons(time);

    // MAGNET draft: chests within range drift toward the ship
    const mag = draftCount(this.run, 'd_magnet');
    if (mag) {
      const range = 140 + 90 * mag;
      this.chests.getChildren().forEach(c => {
        if (!c.active || c.opened || !c.body.enable) return;
        if (Phaser.Math.Distance.Between(this.ship.x, this.ship.y, c.x, c.y) < range) {
          const ang = Phaser.Math.Angle.Between(c.x, c.y, this.ship.x, this.ship.y);
          this.physics.velocityFromRotation(ang, 260, c.body.velocity);
        }
      });
    }

    // NANOBOTS draft + REGEN CORE skill: passive regen
    const regen = draftCount(this.run, 'd_regen');
    if (regen && time > (this.nextRegen || 0)) {
      this.nextRegen = time + 3000;
      const max = shipStats(this.run).maxHp;
      if (this.run.hp < max) {
        this.run.hp = Math.min(max, this.run.hp + regen);
        this.updateHud();
      }
    }
    const rc = skillLevel(this.run, 'regen_core');
    if (rc && time > (this.nextRegenCore || 0)) {
      this.nextRegenCore = time + 4000;
      const max = shipStats(this.run).maxHp;
      if (this.run.hp < max) {
        this.run.hp = Math.min(max, this.run.hp + rc);
        this.updateHud();
      }
    }

    // FORCEFIELD draft: recharges on a timer
    const ffLv = draftCount(this.run, 'd_shield');
    if (ffLv && !this.forcefieldUp && time > this.nextForcefield) {
      this.forcefieldUp = true;
    }
    if (!this.ffGfx) {
      this.ffGfx = this.add.circle(0, 0, 34).setStrokeStyle(2, 0xa85cf0, 0.7).setDepth(6).setVisible(false);
      this.guardGfx = this.add.circle(0, 0, 38).setStrokeStyle(1, 0x35e0d0, 0.6).setDepth(6).setVisible(false);
    }
    this.ffGfx.setVisible(this.forcefieldUp).setPosition(this.ship.x, this.ship.y);
    this.guardGfx.setVisible(this.petShieldUp).setPosition(this.ship.x, this.ship.y);

    // ORBIT DRONE draft: keep sprite count in sync, orbit + shoot
    const droneN = draftCount(this.run, 'd_drone');
    while (this.droneSprites.length < droneN) {
      const ds = this.add.image(this.ship.x, this.ship.y, 'pet_gunner')
        .setTint(0xa85cf0).setScale(0.9).setDepth(6);
      ds.nextShot = 0;
      this.droneSprites.push(ds);
    }
    this.droneSprites.forEach((ds, i) => {
      const oa = time * 0.002 + (i * Math.PI * 2) / this.droneSprites.length;
      ds.setPosition(this.ship.x + Math.cos(oa) * 55, this.ship.y + Math.sin(oa) * 55);
      if (time > ds.nextShot) {
        const te = this.nearestOf(this.enemies, ds.x, ds.y, 420);
        const ta = te || this.nearestOf(this.asteroids, ds.x, ds.y, 420);
        if (ta) {
          ds.nextShot = time + 1300;
          const ang = Phaser.Math.Angle.Between(ds.x, ds.y, ta.x, ta.y);
          const b = (te ? this.petEnemyBullets : this.petBullets).create(ds.x, ds.y, 'b_pistol');
          b.setTint(0xa85cf0).setRotation(ang).setDepth(4);
          b.dmg = (2 + this.run.level * 0.5) * damageMult(this.run);
          this.physics.velocityFromRotation(ang, 520, b.body.velocity);
          this.time.delayedCall(1200, () => { if (b.active) b.destroy(); });
        }
      }
    });

    // deployable ground turrets: cannon fires, mender heals nearby owner
    this.deployed.forEach(dp => {
      // VOID TRIGGER: every 5s the head spins a full circle, spraying a rapid
      // volley outward as it turns
      if (dp.key === 'voidspin' && time > dp.nextAct) {
        dp.nextAct = time + 5000;
        const n = 16 + 2 * dp.lv;
        for (let i = 0; i < n; i++) {
          this.time.delayedCall(i * 40, () => {
            if (!dp.sprite.active || this.gameOver) return;
            const ba = (i / n) * Math.PI * 2;
            dp.sprite.setRotation(ba);
            const vb = this.petEnemyBullets.create(dp.sprite.x, dp.sprite.y, 'b_smg');
            vb.setTint(0xa85cf0).setRotation(ba).setDepth(4);
            vb.dmg = (3 + this.run.level * 0.8) * (1 + 0.2 * (dp.lv - 1))
                     * turretAmp(this.run) * damageMult(this.run);
            this.physics.velocityFromRotation(ba, 520, vb.body.velocity);
            this.time.delayedCall(1400, () => { if (vb.active) vb.destroy(); });
          });
        }
        Sfx.hit();
      }
      if (dp.key === 'cannon' && time > dp.nextAct) {
        const tgt = this.nearestOf(this.enemies, dp.sprite.x, dp.sprite.y, 330);
        if (tgt) {
          dp.nextAct = time + Math.max(350, 950 - 60 * dp.lv);
          const ang = Phaser.Math.Angle.Between(dp.sprite.x, dp.sprite.y, tgt.x, tgt.y);
          dp.sprite.setRotation(ang);
          const b = this.petEnemyBullets.create(dp.sprite.x, dp.sprite.y, 'b_pistol');
          b.setTint(0xe3242b).setRotation(ang).setDepth(4);
          // TURRET MATRIX skill + TURRET AMP draft boost deployables
          b.dmg = (4 + 2 * dp.lv) * turretAmp(this.run) * damageMult(this.run);
          this.physics.velocityFromRotation(ang, 560, b.body.velocity);
          this.time.delayedCall(1100, () => { if (b.active) b.destroy(); });
        }
      } else if (dp.key === 'mender' && time > dp.nextAct) {
        dp.nextAct = time + 2000;
        if (Phaser.Math.Distance.Between(this.ship.x, this.ship.y, dp.sprite.x, dp.sprite.y) < 140) {
          const max = shipStats(this.run).maxHp;
          const heal = Math.round((2 + dp.lv) * turretAmp(this.run));
          if (this.run.hp < max) {
            this.run.hp = Math.min(max, this.run.hp + heal);
            this.popup(dp.sprite.x, dp.sprite.y - 18, '+' + heal, '#58d858');
            this.updateHud();
          }
        }
      }
    });

    // session save throttle (F5-proof; tab close wipes it)
    if (Date.now() > this.nextSaveAt) {
      this.nextSaveAt = Date.now() + 1000;
      saveRun(this.run);
    }

    // asteroids wrap around the screen
    this.asteroids.getChildren().forEach(a => this.physics.world.wrap(a, 50));
  }
}
