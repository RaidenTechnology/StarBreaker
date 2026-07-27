// GameScene — space mining combat:
// ship aims at mouse, shoots asteroids and pirates, earns credits, levels up.
// B = shop, T = skill tree, ESC/O = options, P = pause.

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    if (data.fresh || !this.registry.get('run')) {
      // F5 resumes from the saved run; ?fresh always starts over
      const saved = !data.fresh ? loadRun() : null;
      this.registry.set('run', saved || newRun());
      this.registry.set('shopOffers', null);
      this.registry.set('armourOffers', null);
    } else {
      // relaunch after a wreck: hull repaired, weapons & level kept
      const run = this.registry.get('run');
      if (run.hp <= 0) {
        run.hp = shipStats(run).maxHp;
        // RESPAWN GUARD: the three floors after a wreck are protected, so a
        // relaunch never drops you straight back into the fight that just
        // killed you. Stored as a floor number, not a timer — shopping,
        // pausing and menu time must not burn it.
        run.guardUntilFloor = (run.level || 1) + RESPAWN_GUARD_FLOORS;
      }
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

    // Phaser reuses the scene instance on restart, so this has to be cleared
    // by hand: the delayedCall that ends a time stop dies with the old scene,
    // but the flag survived it. Wrecking during a stop therefore carried a
    // permanently-true timeStopped into the next floor — and since the hold
    // pass pins every hostile body each frame, that floor never moved again.
    this.timeStopped = false;
    this.frozen = [];
    this.nextTimeStop = 0;

    // active/passive skill state
    this.hyperUntil = 0;       // HYPER ASTRONIC active until
    this.hyperReadyAt = 0;     // cooldown gate
    this.hyperDmg = 0;
    this.poisonPools = [];     // live TOXIC ROUNDS pools
    this.nextPoison = 0;       // pool spawn throttle
    this.shockReadyAt = 0;     // SHOCKWAVE [Q] cooldown
    this.orbReadyAt = 0;       // ORBITAL STRIKE [F] cooldown
    this.orbitalAiming = false; // touch: ORBITAL armed, waiting for a target tap
    this.orbitalTookTap = false;
    this.meteorOrder = null;    // queued ASTRONOMIC strike point (click/tap)
    this.meteorEverFired = false;
    this.meteorHint = null;
    this.deployed = [];        // placed ground turrets
    this.droneSprites = [];    // ORBIT DRONE draft sprites
    this.forcefieldUp = false; // FORCEFIELD draft shield
    this.nextForcefield = 0;
    this.petShieldUp = false;  // GUARD-BOT shield pulse
    this.nextSaveAt = 0;       // localStorage save throttle
    this.lastStandUsed = false; // LAST STAND reprieve, one per floor
    this.dmgLog = { rock: [], pirate: [], boss: [] };  // measured throughput
    this.sweepGfx = null;       // reused void-sweep graphics (see voidSweep)
    this.seedFloor();          // daily: pin this floor's rolls to the day

    this.drawSpace();

    // ship
    this.ship = this.physics.add.sprite(
      this.scale.width / 2, this.scale.height / 2, 'pilot_base'
    );
    this.ship.setCollideWorldBounds(true).setDepth(5);
    this.ship.setTint(RARITIES[this.run.shipTier].color);   // hull tier reads as suit colour
    this.buildPilot();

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

    // Pirates appear from level 2. The old cap was min(1 + level*0.7, 8), which
    // stops rising at level 10 — so floor 29 fielded exactly as many pirates as
    // floor 10, on the same fixed 3.6s tick, regardless of difficulty. Against
    // a late build (whose damage never stops scaling) that is no pressure at
    // all, and it is a large part of why a run can be finished untouched.
    // Count and cadence both keep scaling now, and difficulty finally counts.
    this.time.addEvent({
      delay: 3600, loop: true,
      callback: () => {
        if (this.gameOver || infernal || this.run.level < 2) return;
        const d = this.run.difficulty || 0;
        const cap = enemyCap(this.run)
          + SECTORS[this.run.sector || 'safe'].cap
          + (this.run.floorEvent === 'horde' ? 4 : 0);
        const active = this.enemies.countActive(true);
        if (active < cap) this.spawnEnemy();
        if (active < cap - 3) this.spawnEnemy();   // catch up fast at high levels
        // deep floors on the harsher tiers get extra bodies per tick, so the
        // wave actually refills between clears instead of trickling. Gated the
        // same way the cap is — early floors and the gentle tiers are untouched.
        const extra = (this.run.level >= 12 && d >= VOID_ASCEND_FROM)
          ? Math.min(3, Math.floor(this.run.level / 12) + Math.max(0, d - 3)) : 0;
        for (let i = 0; i < extra; i++) if (this.enemies.countActive(true) < cap) this.spawnEnemy();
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
    this.input.keyboard.on('keydown-G', () => this.openOverlay('Armoury'));
    this.input.keyboard.on('keydown-X', () => this.openOverlay('Craft'));
    this.input.keyboard.on('keydown-Q', () => this.castShockwave());
    this.input.keyboard.on('keydown-F', () => this.castOrbital());
    this.input.keyboard.on('keydown-V', () => this.openOverlay('VoidShop'));

    if (window.IS_TOUCH) this.setupTouchControls();
    // Registered AFTER the touch handler on purpose: on a tap that ORBITAL had
    // already claimed as its strike order, that handler runs first and sets the
    // flag this one checks, so one tap can never spend two abilities.
    this.input.on('pointerdown', (p, over) => this.orderMeteor(p, over));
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
      // This used to be a full wakeFromIdle, on the theory that a long shop
      // trip leaves a stale idle timestamp. It does not: the scene clock is
      // FROZEN while an overlay is up, so the timestamp comes back exactly as
      // honest as it went in — and clearing it handed out a fresh ten-second
      // grace every time any overlay opened and closed. The level-up draft
      // does that ON ITS OWN, with no input at all, roughly every few seconds
      // in a built run. Measured on a parked ship at floor 29 NIGHTMARE: the
      // idle timer was reset seventeen times in two and a half minutes and the
      // bombardment fired exactly zero strikes. That is the whole reason the
      // anti-idle system did not work.
      // Only guarantee a beat to re-orient — never extend the grace, and never
      // reset the escalation. Moving still clears both, which is the answer.
      this.regrace(this.time.now);
      // clear any touch state the overlay interrupted mid-gesture — a stuck
      // joystick or armed targeting would eat the first tap after the menu
      if (window.IS_TOUCH) this.releaseJoystick();
      this.orbitalAiming = false;
      // the tap that CLOSED the menu must not fall out of the sky as a meteor
      this.meteorOrder = null;
      this.orbitalTookTap = false;
      // a hull tier bought in the shop re-colours the suit; the body stays
      // the pilot (this used to slam a ship texture back onto the sprite)
      this.ship.setTexture('pilot_base').setTint(RARITIES[this.run.shipTier].color);
      this.updatePilot();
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
        this.orbitalTookTap = true;   // orderMeteor must not spend it again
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
      // legend chips: same visual language as the touch menu chips, sitting
      // clear of the weapon slots. Always visible (no fade) and color-coded
      // per category so the row reads at a glance; clicking (or the hotkey)
      // briefly flashes the chip to its own color as confirmation.
      const legend = [
        ['B', 'SHOP', 'Shop', 0x4a9df8],          // blue — market
        ['T', 'SKILLS', 'Skills', 0x58d858],       // green — growth
        ['E', 'PETS', 'Pets', 0x35e0d0],           // turquoise
        ['Y', 'TURRETS', 'Turrets', 0xe3242b],     // red
        ['C', 'COLLECT', 'Collections', 0xf5c542], // gold — rewards
        ['V', 'VOID', 'VoidShop', 0xa85cf0],       // purple
        ['G', 'ARMOURY', 'Armoury', 0xff8c42],     // orange — defense
        ['X', 'CRAFT', 'Craft', 0x58d858],         // green — fabrication
        ['ESC', 'MENU', 'Settings', 0xf2f2f2],     // neutral
      ];
      this.legendChips = {};
      // 9 chips at 84+6 must still clear the 960 design width: 16 + 9*90 = 826
      const chipW = 84, gap = 6, legY = h - 100;
      legend.forEach(([key, label, sceneKey, col], i) => {
        const x = 16 + chipW / 2 + i * (chipW + gap);
        const css = '#' + col.toString(16).padStart(6, '0');
        const rect = this.add.rectangle(x, legY, chipW, 30, 0x111111, 0.85)
          .setStrokeStyle(1, col, 0.8).setDepth(20)
          .setInteractive({ useHandCursor: true })
          .on('pointerup', () => this.openOverlay(sceneKey));
        const text = this.add.text(x, legY, `[${key}] ${label}`, {
          fontFamily: 'monospace', fontSize: '11px', color: css
        }).setOrigin(0.5).setDepth(21);
        this.legendChips[sceneKey] = { rect, text, col, revertEvent: null };
      });
      // P/F11 aren't overlay scenes (nothing to flash), kept as a small
      // neutral caption clear of the slots instead of a colored chip
      this.add.text(16, h - 78, '[P] PAUSE   [F11] FULLSCREEN', {
        fontFamily: 'monospace', fontSize: '11px', color: '#444444'
      }).setDepth(20);
    } else {
      // touch: menu chips live TOP-CENTER — bottom corners belong to the
      // thumbs and palms brushed them open constantly. They fire on RELEASE
      // (tap), so a drag that wanders across a chip never triggers it.
      // 9 chips at 88 = 792, and GW never drops below the 960 design width
      const chipRow = [['SHOP', 'Shop'], ['SKILL', 'Skills'], ['PETS', 'Pets'],
        ['TURR', 'Turrets'], ['COLL', 'Collections'], ['VOID', 'VoidShop'],
        ['ARMOR', 'Armoury'], ['CRAFT', 'Craft'], ['OPT', 'Settings']];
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
    // Both of these are printed straight into the HUD, and both are floats.
    // Hull takes fractional healing (lifesteal, the mender turret, regen), and
    // defensePct sums armour contributions that are floats by construction —
    // so a player in reforged armour was reading "DEF 27.992999999999995%".
    // The Armoury already rounds its own copy; the HUD never did.
    this.hpText.setText(Math.round(Math.max(0, this.run.hp)) + ' / ' + ms.maxHp);

    const def = Math.round(defensePct(this.run));
    const db = Math.round((damageMult(this.run) - 1) * 100);
    this.statText.setText(
      (def ? 'DEF ' + def + '%' : '') + (def && db ? ' · ' : '') + (db ? 'DMG +' + db + '%' : '')
    );

    // a bought void weapon replaces the whole loadout — one slot shows the
    // void spear icon in that weapon's color, the other slots close entirely
    const voidKey = voidWeaponChosen(this.run);
    const voidLoadout = voidKey && this.run.weapons.length === 0;
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      if (voidLoadout) {
        if (i === 0) {
          const vw = VOID_WEAPONS[voidKey];
          this.slotRects[i].setVisible(true)
            .setStrokeStyle(3, vw.color, 1).setFillStyle(0x1e1e1e);
          this.slotIcons[i].setTexture('icon_void_spear')
            .setTint(vw.color).setScale(0.9).setVisible(true);
          this.slotLvls[i].setText('L' + voidWpnLevel(this.run, voidKey));
        } else {
          this.slotRects[i].setVisible(false);
          this.slotIcons[i].setVisible(false);
          this.slotLvls[i].setText('');
        }
        continue;
      }
      this.slotRects[i].setVisible(true);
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
    this.flashLegendChip(key);
    this.scene.launch(key, { from: 'Game' });
    this.scene.pause();
  }

  // desktop legend chips: always visible, color-coded per category — a
  // keybind press (or click) briefly fills the chip with its own color as
  // confirmation, then settles back to its resting outline.
  flashLegendChip(sceneKey) {
    const chip = this.legendChips && this.legendChips[sceneKey];
    if (!chip) return;
    if (chip.revertEvent) { chip.revertEvent.remove(false); chip.revertEvent = null; }
    chip.rect.setFillStyle(chip.col, 0.35).setStrokeStyle(2, chip.col, 1);
    chip.revertEvent = this.time.delayedCall(400, () => {
      chip.revertEvent = null;
      if (!chip.rect.active) return;
      chip.rect.setFillStyle(0x111111, 0.85).setStrokeStyle(1, chip.col, 0.8);
    });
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
    const boosted = xpGain(this.run, n * (1 + 0.25 * draftCount(this.run, 'd_xp')
      + 0.75 * draftCount(this.run, 'e_xp')));                    // NEURAL LINK
    this.run.xp = (this.run.xp || 0) + Math.round(boosted);
    this.checkDraft();
  }

  // every credit payout goes through here so the REFINERY forge upgrade and
  // the income ceiling each have exactly one place to apply.
  // source: 'bounty' for elite bounty loot (1M ceiling), anything else 600k.
  // returns what was ACTUALLY banked. The popups used to print the raw reward
  // while this banked the capped figure, so a rock could read "+6,260,548,250"
  // and pay 600,000 — which makes the payout cap look broken rather than
  // deliberate. Callers show the return value.
  award(n, source) {
    const paid = capPayout(creditGain(this.run, n), source);
    this.run.credits += paid;
    return paid;
  }

  // ---------- the pilot rig ----------
  // The physics sprite carries the body; each armour slot is a separate image
  // stacked on top of it. They mirror the ship's alpha, scale and visibility
  // every frame, which means every tween already written against this.ship —
  // the damage flicker, the death fade, the ascension spin — keeps working
  // untouched and drags the whole figure with it.
  buildPilot() {
    this.gunArm = this.add.image(0, 0, 'b_pistol').setDepth(6).setOrigin(0, 0.5);
    this.armour = PILOT_SLOTS.map(slot =>
      this.add.image(0, 0, 'pilot_' + slot).setDepth(7).setVisible(false));
    this.updatePilot();
  }

  updatePilot() {
    if (!this.ship || !this.armour) return;
    const s = this.ship;
    // face the way you're shooting — a flip, never a spin
    const facing = Math.cos(this.aim || 0) < 0 ? -1 : 1;
    s.setFlipX(facing < 0);

    this.armour.forEach((img, i) => {
      const piece = equippedPiece(this.run, PILOT_SLOTS[i]);
      img.setVisible(!!piece && s.visible);
      if (!piece) return;
      img.setPosition(s.x, s.y)
         .setAlpha(s.alpha)
         .setScale(s.scaleX * (facing < 0 ? -1 : 1), s.scaleY)
         .setRotation(s.rotation)     // the ascension spin drags the armour too
         .setTint(RARITIES[piece.rarity].color);
    });

    // the gun arm is the only part that actually points at the cursor
    if (this.gunArm) {
      this.gunArm.setVisible(s.visible)
        .setPosition(s.x, s.y + 2)
        .setRotation(this.aim || 0)
        .setAlpha(s.alpha)
        .setScale(1.6, 1.2);
    }
  }

  // Every camera shake in the game funnels through here, so the effect has
  // exactly one switch. Off by default: the constant rattle from rocks,
  // hits and explosions made long runs physically unpleasant to look at.
  quake(duration, intensity) {
    if (!Sfx.shakeOn) return;
    this.cameras.main.shake(duration, intensity);
  }

  // Snapshot for the wreck screen — taken BEFORE the death handler resets
  // level/draft/sector, otherwise every card would read "floor 1".
  runStats() {
    const wx = this.run.wpnXp || {};
    const top = Object.keys(wx).sort((a, b) => wx[b] - wx[a])[0];
    const secs = Math.max(0, Math.round((Date.now() - (this.run.startedAt || Date.now())) / 1000));
    return {
      floor: this.run.deepestFloor || this.run.level || 1,
      levelName: levelName(this.run.deepestFloor || this.run.level || 1),
      kills: this.run.lifeKills || 0,
      bossKills: this.run.lifeBossKills || 0,
      totalBroken: this.run.totalBroken || 0,
      // guard the lookup: mastery XP is keyed by whatever fired the bullet,
      // and void-bazaar armaments are not WEAPON_TYPES entries
      weapon: (top && WEAPON_TYPES[top]) ? WEAPON_TYPES[top].name : '—',
      mastery: top ? masteryLevel(this.run, top) : 0,
      time: Math.floor(secs / 60) + ':' + ('' + (secs % 60)).padStart(2, '0')
    };
  }

  // Daily expeditions re-seed at the START OF EVERY FLOOR (day + floor
  // number). Seeding once at launch would let the stream drift — two
  // players who fired a different number of shots on floor 3 would see
  // different floor 4s. Per-floor seeding pins each floor down on its own.
  // Normal runs clear the seed and fall back to Math.random.
  seedFloor() {
    if (this.run.daily) RNG.seed(this.run.daily + ':' + this.run.level);
    else RNG.clear();
  }

  // Materials drop from the activity that earns them — see MAT_DROPS. One
  // funnel so every source rolls, banks and announces the same way.
  dropMats(kind, x, y) {
    const table = MAT_DROPS[kind];
    if (!table) return;
    if (!this.run.mats) this.run.mats = {};
    const parts = [];
    Object.keys(table).forEach(key => {
      const [lo, hi] = table[key];
      const n = RNG.between(lo, hi);
      if (n <= 0) return;
      this.run.mats[key] = (this.run.mats[key] || 0) + n;
      parts.push('+' + n + ' ' + MATERIALS[key].name);
    });
    // only announce the rare stuff — a popup per rock would bury the screen
    if (parts.length && (kind === 'boss' || kind === 'golden' || kind === 'guest')) {
      this.popup(x, y - 14, parts.join('  '), MATERIALS[Object.keys(table)[0]].css);
    }
  }

  // kills are counted twice: `kills` is the run-long collection counter,
  // `lifeKills` resets with the ship and feeds the wreck screen
  countKill(boss) {
    this.run.kills = (this.run.kills || 0) + 1;
    this.run.lifeKills = (this.run.lifeKills || 0) + 1;
    if (boss) this.run.lifeBossKills = (this.run.lifeBossKills || 0) + 1;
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
    const ricochet = draftCount(this.run, 'e_ricochet')          // CHAIN REACTION
      ? 0.70 : 0.20 * draftCount(this.run, 'd_ricochet');
    if (bullet.playerShot && Math.random() < ricochet) {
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
  // A void loadout empties run.weapons, so its damage is added separately —
  // without this, boss HP anchors to ~0 DPS and dies in one hit.
  estimateDps() {
    const run = this.run;
    const shipMult = shipStats(run).dmgMult;
    // This figure anchors enemy HP (hp = min(raw, dps * 2)), which makes it a
    // FEEDBACK LOOP. Anything folded in here scales enemy HP by the same
    // factor, so time-to-kill never moves.
    //
    // Two consequences, both learned the hard way:
    //  - Folding in a perk PENALTY cancels it exactly. The HOMING tax was
    //    added here for "consistency" and -75% damage against -75% enemy HP
    //    is -0%, which is why the nerf felt like nothing.
    //  - Folding in a perk BENEFIT punishes it. Counting all three barrels
    //    for TRIPLE TRIGGER tripled enemy HP while the rate penalty meant you
    //    only delivered ~1.4x, making the perk strictly worse than skipping it.
    //
    // So the anchor measures ONE thing: the active gun's unpenalised output.
    // Enemy HP is scaled to the weapon you carry; the perks then decide how
    // much you actually land, and both a benefit and a cost show up honestly
    // in the fight length.
    const active = run.weapons[run.active];
    let dps = 0;
    if (active) {
      const ws = weaponStats(active);
      dps = ws.damage * ws.count * (1000 / (ws.fireRate * specRateMult(run)))
        * shipMult * damageMult(run, active.type);
    }
    return Math.max(10, dps + this.estimateVoidDps());
  }

  // ---------- measured throughput ----------
  // estimateDps MODELS the build, and the model was always going to lose. It
  // knows the active gun and the void armament; it does not know about pets,
  // orbital turrets, ground deployables, orbit drones, explosive rounds, poison
  // pools, ricochets, crits, or TRIPLE TRIGGER's other two barrels. Measured on
  // the fully-kitted test loadout, a floor-29 boss sized for a 16-second fight
  // died in 3 — the model was seeing about a fifth of the real output, and no
  // amount of adding terms to it would have been the last time.
  //
  // So stop guessing and read the meter. Every point of damage the player
  // actually lands is recorded here, per target kind, and the anchor takes
  // whichever is larger — model or measurement. Guard rails only: rawHp and
  // baselineDps still decide the middle of the game, so this sets how far a
  // fight can collapse, not how long it is.
  noteDamage(kind, dmg) {
    if (!(dmg > 0)) return;
    const log = this.dmgLog || (this.dmgLog = { rock: [], pirate: [], boss: [] });
    const now = this.time.now;
    const arr = log[kind];
    arr.push({ t: now, dmg });
    while (arr.length && arr[0].t < now - DPS_WINDOW_MS) arr.shift();
  }

  measuredDps(kind) {
    const arr = (this.dmgLog || {})[kind];
    if (!arr || !arr.length) return 0;
    const now = this.time.now;
    let sum = 0;
    for (const s of arr) if (s.t >= now - DPS_WINDOW_MS) sum += s.dmg;
    return sum / (DPS_WINDOW_MS / 1000);
  }

  // What to size a target of this kind against.
  anchorDps(kind) {
    const model = this.estimateDps() * targetMult(this.run, kind);
    // The rolling window is for FODDER only. Against a boss it reads high and
    // ratchets: nothing clamps on a target with millions of HP, so a burst
    // inside the window looks like a sustained rate, and leftovers from the
    // last fight are still in it when the next one is sized. Measured live,
    // that sized boss three at 3.7M/s off a build doing 1.0M/s.
    const seen = kind === 'boss' ? 0 : this.measuredDps(kind);
    // Pirate throughput does NOT transfer to a boss and must not be used as a
    // proxy: fodder dies to a fraction of any AoE volley, so the clamp above
    // discards most of what the build actually delivers, and a meteor that
    // hits ten pirates for X apiece still only hits one boss for X.
    //
    // What transfers is the LAST boss fight's own rate — see killBoss. It is
    // deliberately not a running maximum. Latching the peak of a rolling
    // window ratchets: a bigger boss lets more damage register before the
    // overkill clamp, which reads as more throughput, which sizes the next
    // boss bigger again. Measured live, that ran 973k -> 5.3M -> a boss that
    // could not be killed at all. HP over the time it actually took cannot
    // exceed what the build really did, so it settles instead of climbing.
    const lastFight = kind === 'boss' ? (this.run.bossDps || 0) : 0;
    return Math.max(model, seen, lastFight);
  }

  // sustained single-target DPS of the equipped void weapon, if any
  estimateVoidDps() {
    const key = voidWeaponChosen(this.run);
    if (!key) return 0;
    const s = VOID_WEAPONS[key];
    const dmg = voidWpnDmg(this.run, key);
    // The ASCENDED cooldown, not the printed one. Reading s.cd here made the
    // anchor believe the arsenal fired at its floor-1 cadence forever, and
    // past HARD every floor shortens it — by floor 29 the real gap is half
    // what this reported. Enemy HP was sized to a number the player had long
    // since doubled, so the TTK_MIN rail that guarantees half a second on a
    // pirate quietly bound at a quarter of one.
    // Payload is one full cast either way: the light splits itself across its
    // waves and the evolved meteor now splits across its twin, so neither
    // multiplies the total.
    //
    // SIDE CANNON does, though, and this is where it was hiding. Every void
    // cast goes through chain() in updateVoidWeapons, which repeats the WHOLE
    // cast once per card stack — maxed, that is five casts for one cooldown,
    // and none of it reached the anchor. Enemies and bosses were sized to a
    // quarter of what the arsenal actually put out, which is most of why a
    // dreadnought died to a single volley.
    const chained = 1 + draftCount(this.run, 'd_side') + 2 * draftCount(this.run, 'e_side');
    return dmg * chained * (1000 / voidAscendCd(this.run, s.cd));
  }

  // ---------- asteroids ----------

  spawnAsteroid() {
    const w = this.scale.width, h = this.scale.height;
    const lv = this.run.level;

    const [x, y] = this.edgePoint(40);
    const sizeRand = RNG.float(0.75, 1.3);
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
      a.hp = anchoredHp(a.hp, this.anchorDps('rock'), this.run, 1.5);
    }
    a.reward = a.hp * 4;
    a.setAngularVelocity(Phaser.Math.Between(-50, 50));
    // NIGHTMARE+: some rocks turn VOLATILE — they burst into shards on death
    if (d >= 5 && RNG.rand() < 0.20) {
      a.volatile = true;
      a.setTint(0xff7733);
    }
    
    const tx = RNG.between(w * 0.2, w * 0.8);
    const ty = RNG.between(h * 0.2, h * 0.8);
    const ang = Phaser.Math.Angle.Between(x, y, tx, ty);
    // NIGHTMARE+: rocks scream across the screen
    const spdMult = d >= 5 ? 2.5 : 1;
    if (RNG.rand() < 0.05) {
      a.golden = true;
      a.volatile = false;      // altın kaya patlayıcı olamaz
      a.hp *= 3;
      a.setTint(0xf5c542);
    }
    const speed = Math.min(420 * spdMult,
      (RNG.between(40, 80) + lv * 10 + Math.pow(Math.max(0, lv - 4), 1.5) * 6) * spdMult);
    this.physics.velocityFromRotation(ang, speed, a.body.velocity);
  }

  edgePoint(pad) {
    const w = this.scale.width, h = this.scale.height;
    const side = RNG.between(0, 3);
    if (side === 0) return [-pad, RNG.between(0, h)];
    if (side === 1) return [w + pad, RNG.between(0, h)];
    if (side === 2) return [RNG.between(0, w), -pad];
    return [RNG.between(0, w), h + pad];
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
    const hit = dmg * targetMult(this.run, 'rock');
    this.noteDamage('rock', Math.min(a.hp, hit));   // overkill is not throughput
    a.hp -= hit;
    a.setTintFill(0xffffff);
    this.time.delayedCall(50, () => {
      if (!a.active) return;
      a.clearTint();
      if (a.volatile) a.setTint(0xff7733);   // keep the volatile warning color
      else if (a.golden) a.setTint(0xf5c542); // keep the GOLD VEIN tint
    });

    if (a.hp <= 0) {
      const evMult = this.run.floorEvent === 'meteor' ? 2 : 1;
      const reward = Math.round(a.reward * creditMult(this.run) * evMult * (a.golden ? 5 : 1));
      const paid = this.award(reward);
      this.dropMats(a.golden ? 'golden' : 'asteroid', a.x, a.y);
      this.run.broken++;
      this.run.totalBroken++;
      this.addXp(3);
      this.announceCollections();

      this.quake(60, 0.002);
      this.explode(a.x, a.y, Math.round(10 + a.scale * 10), [0x9a9a9a, 0xf2f2f2]);
      this.popup(a.x, a.y, '+' + fmtCr(paid), '#f5c542');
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
    if ((isBossLevel(this.run.level, this.run) || mega) && !this.bossKilled) {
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
    const roll = RNG.rand();
    if (d >= 4 && roll < 0.20) kind = 'warper';
    else if (d >= 3 && roll < 0.45) kind = 'interceptor';
    const tex = kind === 'warper' ? 'enemy_warp'
              : kind === 'interceptor' ? 'enemy_int' : 'enemy';

    const e = this.enemies.create(x, y, tex).setDepth(4);
    e.kind = kind;
    // Every pirate is HP-based. Past floor 10 they used to switch to a hit
    // COUNT instead, which severed damage from the game entirely: damageEnemy
    // did hitsLeft-- and never read dmg, so a COMMON Lv1 railgun and a UNIQUE
    // Lv25 one behind the whole damage tree killed in the same four hits.
    // Worse, a shotgun's five pellets each stripped a hit, making the weakest
    // gun in the game six times faster than the strongest.
    //
    // The DPS anchor below is what hit-counting was really reaching for — it
    // already kept boss and brutal-tier fights bounded — so the anchor now
    // covers every enemy and damage means something again at every floor.
    e.hp = Math.max(1, Math.round(lv * 0.8 * (lv > 10 ? 1 + (lv - 10) * 0.35 : 1)));
    if (lv > 10) e.setTint(0xffd0d0);   // faint sheen still marks armored pirates

    const hpm = SECTORS[this.run.sector || 'safe'].hpMult;
    const dhp = diffStats(this.run.difficulty || 0).hp;
    e.hp = Math.max(1, Math.round(e.hp * hpm * dhp));
    // TTK anchor: a pirate never takes more than ~2s of the player's real
    // output, whatever the raw curve says. Applied at ALL difficulties now,
    // not just brutal, since the raw numbers explode long before then.
    e.hp = anchoredHp(e.hp, this.anchorDps('pirate'), this.run, 2);
    // interceptors trade toughness for speed
    if (kind === 'interceptor') e.hp = Math.max(1, Math.round(e.hp * 0.6));
    // EXECUTIONER needs the spawn-time maximum to judge the threshold
    e.maxHp = e.hp;
    e.nextShot = this.time.now + Phaser.Math.Between(1200, 2200);
  }

  killEnemy(e, reward) {
    // Guests of the Void: 50% to reanimate at full health (once per guest)
    if (e.isGuest && !e.revived && Math.random() < VOID_REVIVE_CHANCE) {
      e.revived = true;
      e.hp = e.maxHp;
      this.voidBurst(e.x, e.y, 0.8);
      this.popup(e.x, e.y - 24, 'REANIMATED', '#a85cf0');
      Sfx.hit();
      return;
    }
    if (e.isGuest) {
      // guests pay VOID credits only — regular credits never drop here
      const vc = voidAward(this.run,
        Phaser.Math.Between(VOID_CREDIT_DROP[0], VOID_CREDIT_DROP[1]));
      this.run.voidCredits = (this.run.voidCredits || 0) + vc;
      // VOID SPEAR feeds on the Void: every Guest it puts down is a
      // permanent-for-this-life stack of armor and trigger speed
      if (voidWeaponChosen(this.run) === 'spear') {
        this.run.spearStacks = (this.run.spearStacks || 0) + 1;
        this.popup(e.x, e.y - 36, 'SPEAR ' + this.run.spearStacks, '#a85cf0');
      }
      this.dropMats('guest', e.x, e.y);
      this.countKill();
      this.addXp(8);
      this.announceCollections();
      this.quake(80, 0.003);
      this.voidBurst(e.x, e.y, 1.2);
      this.popup(e.x, e.y, '+' + vc + ' VOID', '#a85cf0');
      this.maybeDropChest(e.x, e.y, 'enemy');
      e.destroy();
      Sfx.explode();
      this.voidGuestDown();
      this.updateHud();
      return;
    }
    if (this.run.floorEvent === 'horde') reward = Math.round(reward * 2.5);
    const paid = this.award(reward);
    this.dropMats('pirate', e.x, e.y);
    this.countKill();
    this.addXp(6);
    this.announceCollections();
    this.quake(80, 0.003);
    // VOID TRIGGER / VOID DRAGON kills flash void-purple instead of the usual red
    this.explode(e.x, e.y, 16, e.lastHitVoid ? [0xa85cf0, 0xd070ff] : [0xe3242b, 0x9a9a9a]);
    this.popup(e.x, e.y, '+' + fmtCr(paid), '#f5c542');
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
    // VOID-TOUCHED doctrine tears rifts twice as often
    const s = specOf(this.run);
    if (RNG.rand() > VOID_EVENT.chance * ((s && s.riftMult) || 1)) return;
    this.startVoidRift();
  }

  // a spawn point somewhere across the WHOLE visible map, kept clear of the
  // ship so guests never land right on top of the player with no warning
  riftSpawnPoint() {
    const w = this.scale.width, h = this.scale.height;
    for (let tries = 0; tries < 8; tries++) {
      const x = Phaser.Math.Between(w * 0.08, w * 0.92);
      const y = Phaser.Math.Between(h * 0.08, h * 0.92);
      if (!this.ship.active || Phaser.Math.Distance.Between(x, y, this.ship.x, this.ship.y) > 160) {
        return [x, y];
      }
    }
    return [w * 0.5, h * 0.5];
  }

  // a small tear — swirling purple rings around a black core — at one
  // guest's own landing spot; it self-closes once the guest is out
  spawnRiftTear(x, y) {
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
    this.tweens.add({ targets: hole, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.tweens.add({ targets: rings, angle: 360, duration: 2000, repeat: -1 });
    this.time.delayedCall(900, () => {
      this.tweens.add({
        targets: hole, scale: 0, duration: 300, ease: 'Back.easeIn',
        onComplete: () => hole.destroy()
      });
    });
  }

  startVoidRift() {
    this.voidActive = true;
    const w = this.scale.width, h = this.scale.height;

    // the void doesn't crack open quietly next to the ship — it tears
    // across the WHOLE visible map first, so the event is impossible to
    // miss and guests never get a free hit before the player even sees them
    const wash = this.add.rectangle(w / 2, h / 2, w, h, 0x1a0630, 0).setDepth(6);
    this.tweens.add({
      targets: wash, fillAlpha: 0.55, duration: 220, yoyo: true, hold: 180,
      onComplete: () => wash.destroy()
    });
    this.quake(300, 0.006);
    this.cameras.main.flash(400, 100, 40, 160);
    Sfx.explode();

    const t = this.add.text(w / 2, h * 0.22, 'GUESTS OF THE VOID', {
      fontFamily: 'monospace', fontSize: '30px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(25);
    this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 900, onComplete: () => t.destroy() });

    // guests leap out scattered across the map — clear of the ship — each
    // from their own small tear. First three are one of each class, the
    // rest roll random.
    const n = Phaser.Math.Between(VOID_EVENT.guests[0], VOID_EVENT.guests[1]);
    this.voidGuestsLeft = n;
    const keys = Object.keys(VOID_GUESTS);
    for (let i = 0; i < n; i++) {
      this.time.delayedCall(500 + i * 220, () => {
        if (this.gameOver) { this.voidGuestsLeft--; return; }
        const [gx, gy] = this.riftSpawnPoint();
        this.spawnRiftTear(gx, gy);
        this.spawnVoidGuest(keys[i < keys.length ? i : Math.floor(Math.random() * keys.length)], gx, gy);
      });
    }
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
      e.hp = Math.max(2, anchoredHp(e.hp, this.anchorDps('pirate'), this.run, 3));
    }
    e.maxHp = e.hp;
    e.dmgX = g.dmg;   // crash() reads this for both contact hits and lasers
    e.nextShot = this.time.now + Phaser.Math.Between(1400, 2400);
    e.nextAbility = this.time.now + Phaser.Math.Between(2000, 4000);
    // pop out right on top of its own tear — no drift away from the purple
    // hole (each guest already gets its own scattered tear via riftSpawnPoint)
    const finalScale = g.scale * (e.artScale || 1);
    e.setScale(finalScale * 0.1);
    this.tweens.add({ targets: e, scale: finalScale, duration: 350, ease: 'Back.easeOut' });
  }

  hitVoidHazard(hz) {
    if (!hz.active || this.gameOver) return;
    if (hz.hazType === 'trap') {
      hz.destroy();
      if (this.time.now < this.invulnUntil || this.time.now < this.hyperUntil) return;
      // VOID SPEAR ward blocks the trap outright, same as a Guest's contact hit
      if (this.tryVoidWard()) { this.invulnUntil = this.time.now + 600; return; }
      // snare: %max-hp chunk + engines locked (guns still fire). Never lethal —
      // the trap cripples, the guests do the killing.
      const maxHp = shipStats(this.run).maxHp;
      const dmg = Math.max(1, Math.round(maxHp * VOID_TRAP.pct
        * (1 - voidGuestDefense(this.run) / 100)));               // LIGHT WANDERER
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
      this.quake(150, 0.006);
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

  // VOID SPEAR passive: absorbs the next hit from a Guest of the Void
  // specifically (contact, pounce, or trap), then recharges on the weapon's
  // own cast cadence. Shared by crash() and hitVoidHazard() (trap damage
  // never routes through crash()).
  tryVoidWard() {
    if (!this.voidSpearShieldUp || voidWeaponChosen(this.run) !== 'spear') return false;
    this.voidSpearShieldUp = false;
    this.popup(this.ship.x, this.ship.y - 30, 'VOID WARD', '#a85cf0');
    Sfx.hit();
    this.time.delayedCall(VOID_WEAPONS.spear.cd, () => {
      if (!this.gameOver && voidWeaponChosen(this.run) === 'spear') this.voidSpearShieldUp = true;
    });
    return true;
  }

  // live aim angle from the cursor — recomputed per cast so SIDE CANNON
  // follow-up shots track the pointer instead of freezing on the first angle
  voidAim() {
    const p = this.input.activePointer;
    return Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);
  }

  updateVoidWeapons(time) {
    const vw = this.run.voidWeapons;
    if (!vw || this.gameOver) return;
    // VOID SPEAR's ward starts armed the moment it's the equipped weapon
    if (vw.spear && this.voidSpearShieldUp === undefined) this.voidSpearShieldUp = true;
    // SIDE CANNON draft: each level fires one extra follow-up cast right after
    const extra = draftCount(this.run, 'd_side') + 2 * draftCount(this.run, 'e_side');
    // fire the main cast now, then chain the follow-ups a beat apart
    const chain = fn => {
      fn();
      for (let k = 1; k <= extra; k++) {
        this.time.delayedCall(k * 130, () => { if (!this.gameOver) fn(); });
      }
    };

    // SOVEREIGN OF STILLNESS: the time stop runs on its own cadence,
    // independent of the spear's swing rhythm
    if (premiumActive(this.run, 'p_spear') && time > (this.nextTimeStop || 0)) {
      this.nextTimeStop = time + P_SPEAR_EVERY;
      this.castTimeStop();
    }

    // every cooldown runs through voidAscendCd — past HARD each floor makes
    // the whole void arsenal fire faster as well as hit harder
    if (vw.spear && time > (this.nextSpear || 0)) {
      this.nextSpear = time + voidAscendCd(this.run, VOID_WEAPONS.spear.cd);
      chain(() => this.castVoidSpear(this.voidAim()));
    }
    if (vw.light && time > (this.nextLight || 0)) {
      this.nextLight = time + voidAscendCd(this.run, VOID_WEAPONS.light.cd);
      chain(() => this.castVoidLight(this.voidAim()));
    }
    // The ASTRONOMIC line is the one armament you aim yourself. The spear and
    // the light sweep out from the ship and only need a facing, but a meteor
    // picks a POINT — and picking it for the player was the last thing in the
    // arsenal still playing the game on its own. It lands where you click now,
    // and if you never click it never falls.
    if (vw.meteor && time > (this.nextMeteor || 0)) {
      const p = this.input.activePointer;
      // Desktop: holding the button walks a barrage under the cursor.
      // Touch: the aim finger RESTS on the glass while you play, so reading a
      // held pointer there would just be auto-fire wearing a different hat —
      // each tap orders exactly one strike.
      const order = this.meteorOrder
        || (!window.IS_TOUCH && p.isDown ? { x: p.worldX, y: p.worldY } : null);
      if (order) {
        this.meteorOrder = null;
        this.meteorEverFired = true;
        this.clearMeteorHint();
        this.nextMeteor = time + voidAscendCd(this.run, VOID_WEAPONS.meteor.cd);
        let n = 0;
        // SIDE CANNON follow-ups scatter around the order instead of stacking
        // on it — three identical circles on one spot read as one circle.
        chain(() => this.castVoidMeteor(n++ ? this.scatterAround(order, 110) : order));
      } else {
        this.showMeteorHint();
      }
    }
  }

  // A click/tap is a strike order for the ASTRONOMIC line. It is only QUEUED
  // here; updateVoidWeapons decides when the cooldown lets it through. Ordering
  // during the cooldown holds the click and spends it the moment the weapon is
  // ready — ordinary input buffering, so a click landing a frame early is not
  // simply eaten. It banks exactly ONE order, never a stockpile: a later click
  // overwrites the pending point rather than adding to a queue.
  orderMeteor(p, over) {
    if (this.gameOver || this.paused) return;
    if (!voidWpnLevel(this.run, 'meteor')) return;
    if (over && over.length) return;         // a tap on a button is not an order
    if (this.orbitalTookTap) { this.orbitalTookTap = false; return; }
    // touch: the left of the screen is the joystick's, and always will be
    if (window.IS_TOUCH && p.x < this.scale.width * 0.46) return;
    this.meteorOrder = { x: p.worldX, y: p.worldY };
  }

  scatterAround(pt, r) {
    return {
      x: pt.x + Phaser.Math.Between(-r, r),
      y: pt.y + Phaser.Math.Between(-r, r)
    };
  }

  // A weapon that does nothing until told reads as a broken weapon the first
  // time you carry one. This says so once, until the first strike is ordered.
  showMeteorHint() {
    if (this.meteorEverFired || this.meteorHint || this.gameOver) return;
    this.meteorHint = this.add.text(this.scale.width / 2, this.scale.height - 96,
      window.IS_TOUCH ? 'TAP TO CALL A METEOR' : 'CLICK TO CALL A METEOR', {
        fontFamily: 'monospace', fontSize: '16px', color: '#ff8830', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: this.meteorHint, alpha: 0.35,
      duration: 600, yoyo: true, repeat: -1 });
  }

  clearMeteorHint() {
    if (this.meteorHint) { this.meteorHint.destroy(); this.meteorHint = null; }
  }

  // VOID SPEAR → VOID SOVEREIGN: cone slash toward the cursor
  castVoidSpear(aim) {
     Sfx.voidSpear();
    const s = VOID_WEAPONS.spear;
    const evolved = voidWpnPower(voidWpnLevel(this.run, 'spear')) >= VOID_EVO_POWER;
    const arc = (evolved ? s.evoArc : s.arc) * Math.PI / 180;
    // Same reused-graphic treatment as the light sweep: SIDE CANNON chains the
    // spear's cast too, so five identical cones were piling up per swing.
    const cd = voidAscendCd(this.run, s.cd);
    this.voidSweep('spear', aim, arc, s.range, s.color,
      Math.max(110, Math.min(300, cd * 0.45)));
    this.coneBlast(this.ship.x, this.ship.y, aim, arc, s.range,
      voidWpnDmg(this.run, 'spear'), s.color, false, { silent: true });
  }

  // LIGHT WANDERER → LIGHT MONARCH: staggered light waves; the evolved form
  // turns every 5th volley into a full 360° ring
  castVoidLight(aim) {
     Sfx.voidLight();
    const s = VOID_WEAPONS.light;
    const evolved = voidWpnPower(voidWpnLevel(this.run, 'light')) >= VOID_EVO_POWER;
    this.lightVolleys = (this.lightVolleys || 0) + 1;
    const ring = evolved && this.lightVolleys % 5 === 0;
    const arc = (ring ? s.evoArc : s.arc) * Math.PI / 180;
    const dmg = voidWpnDmg(this.run, 'light') / s.waves;
    // ONE flash for the whole volley. Four filled sectors at four radii, each
    // fading for a flat 300ms, drew a set of concentric arcs — and once
    // ascension pulled the cooldown under that fade they stopped clearing
    // between volleys, so the sweep became a permanent wifi symbol pasted over
    // a third of the playfield (player screenshot, LIGHT WANDERER LV15). The
    // waves still land as four separate damage ticks; they just do not each
    // paint the screen.
    const cd = voidAscendCd(this.run, s.cd);
    // never outlive the gap to the next volley, whatever the fire rate
    this.voidSweep('light', aim, arc, s.range, s.color,
      Math.max(110, Math.min(260, cd * 0.45)));
    // the stagger has to fit inside the cooldown too, or the tail of one volley
    // is still landing when the next one starts
    const gap = Math.min(120, cd / (s.waves + 1));
    for (let i = 0; i < s.waves; i++) {
      this.time.delayedCall(i * gap, () => {
        if (this.gameOver) return;
        this.coneBlast(this.ship.x, this.ship.y, aim, arc,
          s.range * (0.7 + 0.1 * i), dmg, s.color, true,   // chain lightning
          { silent: true });
      });
    }
  }

  // ASTRONOMIC WANDERER → HUNTER: meteors mark their landing zone in purple,
  // fall for 2s, then blast + irradiate. Evolved: twin strikes, bigger rock.
  castVoidMeteor(at) {
    const evolved = voidWpnPower(voidWpnLevel(this.run, 'meteor')) >= VOID_EVO_POWER;
    // The twin strike SPLITS the volley, it does not duplicate it — same rule
    // castVoidLight has always followed for its waves. Evolving used to double
    // the meteor's raw output for free, which is most of how it ended up five
    // times the spear. Two bigger rocks covering two clusters is the upgrade;
    // the extra damage is not.
    const shots = evolved ? 2 : 1;
    for (let i = 0; i < shots; i++) {
      // ASTRONOMIC HUNTER's pair straddles the aim point rather than landing
      // on top of itself, so the evolution buys you a wider bite of the field
      // for the same total payload — which is what the second rock is FOR.
      const point = !at ? null
        : shots > 1
          ? { x: at.x + (i ? 1 : -1) * VOID_WEAPONS.meteor.evoRadius * 0.85, y: at.y }
          : at;
      this.callMeteor(evolved, shots, point);
    }
  }

  // a target's own body reaches this far past its center point — used so
  // "in range" means the target's EDGE, not its center, crossing the line
  targetRadius(o) {
    return (o.displayWidth || 0) / 2;
  }

  // ONE reused graphic for the light sweep, redrawn in place on every cast.
  // Allocating a fresh flash per cast could not be bounded no matter how short
  // the fade: SIDE CANNON runs the WHOLE cast up to five times per cooldown
  // (see chain() in updateVoidWeapons) and ascension drives the cooldown under
  // the fade, so they stacked — measured ten deep at LV15. Reusing one object
  // makes "how many sweeps can be on screen" exactly one, at any fire rate.
  voidSweep(key, aim, arc, range, color, fade) {
    if (!this.sweepGfx) this.sweepGfx = {};
    if (!this.sweepGfx[key] || !this.sweepGfx[key].scene) {
      this.sweepGfx[key] = this.add.graphics().setDepth(5);
    }
    const g = this.sweepGfx[key];
    this.tweens.killTweensOf(g);
    g.clear();
    g.setAlpha(1);
    g.fillStyle(color, 0.20);
    g.slice(this.ship.x, this.ship.y, range, aim - arc / 2, aim + arc / 2);
    g.fillPath();
    g.lineStyle(2, color, 0.8);
    g.slice(this.ship.x, this.ship.y, range, aim - arc / 2, aim + arc / 2);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: fade });
  }

  // The sweep graphic, on its own so a caller can draw ONE for a whole volley
  // instead of one per damage tick.
  sliceFlash(x, y, aim, arc, range, color, fade) {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(color, 0.20);
    g.slice(x, y, range, aim - arc / 2, aim + arc / 2);
    g.fillPath();
    g.lineStyle(2, color, 0.8);
    g.slice(x, y, range, aim - arc / 2, aim + arc / 2);
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: fade || 300,
      onComplete: () => g.destroy() });
  }

  // shared cone/circle AoE with a fading slice flash — arc >= 2π means a ring
  coneBlast(x, y, aim, arc, range, dmg, color, chain, opts) {
    const cfg = opts || {};
    // `silent` lets a caller that draws its own sweep skip the per-call flash
    if (!cfg.silent) this.sliceFlash(x, y, aim, arc, range, color, cfg.fade);
    const inside = o => {
      if (!o.active) return false;
      const dist = Phaser.Math.Distance.Between(x, y, o.x, o.y);
      const rad = this.targetRadius(o);
      // the target's edge only needs to clip the range, not its center
      if (dist > range + rad) return false;
      if (arc >= Math.PI * 2 - 0.01) return true;
      const da = Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(x, y, o.x, o.y) - aim);
      // widen the cone by the half-angle the target's body subtends, so a big
      // rock or guest clipping the edge of a narrow cone still counts as in it
      const halfWidth = dist > 1 ? Math.asin(Math.min(1, rad / dist)) : Math.PI;
      return Math.abs(da) <= arc / 2 + halfWidth;
    };
    this.asteroids.getChildren().slice().forEach(a => { if (inside(a)) this.damageAsteroid(a, dmg); });
    // `struck` counts EVERYTHING the cone touched; `hit` is only the survivors.
    // They have to be separate: survivors carry the shock charge (a corpse
    // cannot stay shocked), but the payouts below must count the kills too.
    // Keying everything off survivors meant a sweep strong enough to one-shot
    // its targets paid nothing at all — STORM CROWN healed exactly when your
    // damage was too weak to kill, which is backwards.
    let struck = 0;
    const hit = [];
    this.enemies.getChildren().slice().forEach(e => {
      if (!inside(e)) return;
      struck++;
      this.damageEnemy(e, dmg);
      if (e.active) hit.push(e);
    });
    // VAMPIRE reforge on a void weapon: the sweep drinks from what it cuts.
    // Capped per cast so a 360° evolved sweep through a rift can't full-heal.
    if (struck) this.voidVampHeal(dmg, struck);
    // LIGHT WANDERER bonds the survivors with chain lightning, and STORM CROWN
    // pays out for every body the cone caught
    if (chain) {
      if (hit.length) this.chainLightning(hit);
      if (struck) this.stormCrownHeal(struck);
    }
  }

  // ---------- anti-idle bombardment ----------

  // Any sign of a human: movement keys, the joystick, a held pointer, or the
  // mouse being moved at all. Checked centrally each frame rather than hooked
  // onto individual handlers, so no input path can be forgotten and silently
  // let someone idle through it.
  noteActivity(time, moving) {
    const p = this.input.activePointer;
    const moved = this.lastPtr
      && (Math.abs(p.x - this.lastPtr.x) > 2 || Math.abs(p.y - this.lastPtr.y) > 2);
    this.lastPtr = { x: p.x, y: p.y };
    if (moving || p.isDown || moved || this.joyPointer) this.wakeFromIdle(time);
    if (this.lastInputAt === undefined) this.lastInputAt = time;
  }

  wakeFromIdle(time) {
    this.lastInputAt = time;
    this.afkStrikes = 0;
    this.nextAfkStrike = 0;
    if (this.afkBanner) { this.afkBanner.destroy(); this.afkBanner = null; }
  }

  // Closing an overlay is not evidence anyone is at the keyboard, so it must
  // not clear the idle clock — but landing a strike in the frame the menu
  // disappears is not fair either. This only ever pushes the clock FORWARD to
  // leave AFK_REENTRY_MS of breathing room, so an already-idle ship gets its
  // beat and nothing more. The strike counter is deliberately left alone: a
  // player who ignores that beat should meet the bombardment where it was.
  regrace(time) {
    const floor = time - AFK_GRACE_MS + AFK_REENTRY_MS;
    if ((this.lastInputAt || 0) < floor) this.lastInputAt = floor;
    if (this.nextAfkStrike && this.nextAfkStrike < time + AFK_REENTRY_MS) {
      this.nextAfkStrike = time + AFK_REENTRY_MS;
    }
    if (this.afkBanner) { this.afkBanner.destroy(); this.afkBanner = null; }
  }

  updateIdleBombardment(time) {
    if (this.gameOver || this.paused || this.ascending) return;
    const idleFor = time - (this.lastInputAt || time);
    if (idleFor < AFK_GRACE_MS) return;

    if (!this.afkBanner) {
      this.afkBanner = this.add.text(this.scale.width / 2, 62,
        'IDLE — ORBITAL BOMBARDMENT', {
          fontFamily: 'monospace', fontSize: '20px', color: '#e3242b', fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(30);
      this.tweens.add({ targets: this.afkBanner, alpha: 0.35,
        duration: 500, yoyo: true, repeat: -1 });
    }

    if (time < (this.nextAfkStrike || 0)) return;
    const n = this.afkStrikes || 0;
    this.nextAfkStrike = time +
      Math.max(AFK_STRIKE_MIN, AFK_STRIKE_FIRST * Math.pow(AFK_STRIKE_RAMP, n));
    this.afkStrikes = n + 1;
    this.afkStrike(n);
  }

  // One telegraphed strike aimed at where the ship is standing. The mark does
  // NOT follow the ship — it commits to a spot, so walking out of it is always
  // a valid answer and an alert player never takes a point of this.
  afkStrike(index) {
    const x = this.ship.x, y = this.ship.y;
    const r = AFK_STRIKE_RADIUS;
    const zone = this.add.circle(x, y, r, 0xe3242b, 0.14)
      .setStrokeStyle(2, 0xe3242b, 0.9).setDepth(3);
    this.tweens.add({ targets: zone, alpha: { from: 0.35, to: 1 },
      duration: AFK_STRIKE_TELEGRAPH / 3, yoyo: true, repeat: 1 });

    this.time.delayedCall(AFK_STRIKE_TELEGRAPH, () => {
      zone.destroy();
      if (this.gameOver) return;
      const beam = this.add.rectangle(x, y / 2, 22, y, 0xe3242b, 0.8).setDepth(15);
      this.tweens.add({ targets: beam, alpha: 0, duration: 300 });
      this.time.delayedCall(340, () => beam.destroy());
      this.explode(x, y, 26, [0xe3242b, 0xff8830, 0xf2f2f2]);
      this.quake(200, 0.008);
      Sfx.explode();

      if (Phaser.Math.Distance.Between(x, y, this.ship.x, this.ship.y) > r) return;
      // Deliberately ignores invulnerability, the respawn guard and dodge.
      // Every one of those exists to soften COMBAT, and this is not combat —
      // it is the game asking whether anyone is still there. Anything that
      // could absorb it would just become a way to idle through it again.
      const maxHp = shipStats(this.run).maxHp;
      const share = AFK_STRIKE_PCT * (1 + AFK_STRIKE_GROWTH * index);
      const dmg = Math.max(1, Math.round(maxHp * share));
      this.run.hp -= dmg;
      this.popup(this.ship.x, this.ship.y - 30, '-' + dmg, '#e3242b');
      this.cameras.main.flash(120, 160, 20, 20);
      this.updateHud();
      if (this.run.hp <= 0) this.wreck();
    });
  }

  // Shared payout for the premium void capstones: a flat heal per body the
  // strike caught, paid on the spot. Both used to be (or would have been)
  // trickles keyed to survivors, which are invisible in the moment and worth
  // nothing to the build most likely to be carrying them — the one that kills
  // what it touches. Counting bodies makes the reward scale with the play you
  // actually made: land the strike on three, get three times the heal.
  premiumHeal(cardId, count, perFoe, tint) {
    if (!premiumActive(this.run, cardId) || !count) return;
    const max = shipStats(this.run).maxHp;
    if (this.run.hp >= max) return;
    const amount = perFoe * count;
    this.run.hp = Math.min(max, this.run.hp + amount);
    this.popup(this.ship.x, this.ship.y - 40, '+' + fmtCr(amount), tint || '#fff0a0');
    this.updateHud();
  }

  stormCrownHeal(count) {
    this.premiumHeal('p_light', count, P_LIGHT_REGEN, '#fff0a0');
  }

  // shared lifesteal for void armaments (cone sweeps and meteor strikes)
  voidVampHeal(dmg, hits) {
    const mod = voidMod(this.run);
    if (!mod || !mod.steal) return;
    this.vampHeal(dmg * Math.min(hits, 3));
  }

  // ---------- temporary defense ----------
  // Every transient armor source funnels through here so they stack cleanly
  // and each expires on its own timer without clobbering the others.
  grantTempDef(pct, ms, label) {
    this.run.tempDef = (this.run.tempDef || 0) + pct;
    if (label) this.popup(this.ship.x, this.ship.y - 52, label, '#4a9df8');
    this.time.delayedCall(ms, () => {
      this.run.tempDef = Math.max(0, (this.run.tempDef || 0) - pct);
      this.updateHud();
    });
    this.updateHud();
  }

  // ---------- LIGHT WANDERER: chain lightning ----------
  // Everything the sweep touches is bonded by an arc of yellow current, and
  // stays SHOCKED while it lives. STORM CROWN reads that shocked set.
  chainLightning(hitList) {
    if (hitList.length < 1) return;
    const g = this.add.graphics().setDepth(7);
    g.lineStyle(2, 0xfff0a0, 0.9);
    // link each struck foe to the next one within reach — a visible circuit
    for (let i = 0; i < hitList.length; i++) {
      const a = hitList[i];
      a.shockedUntil = this.time.now + 3000;
      const b = hitList[i + 1];
      if (b && Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) <= LIGHT_CHAIN_RANGE) {
        // a jagged two-segment arc reads as electricity, a straight line doesn't
        const mx = (a.x + b.x) / 2 + Phaser.Math.Between(-14, 14);
        const my = (a.y + b.y) / 2 + Phaser.Math.Between(-14, 14);
        g.beginPath();
        g.moveTo(a.x, a.y); g.lineTo(mx, my); g.lineTo(b.x, b.y);
        g.strokePath();
      }
    }
    this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
  }

  // live count of shocked enemies — drives STORM CROWN
  shockedCount() {
    let n = 0;
    this.enemies.getChildren().forEach(e => {
      if (e.active && (e.shockedUntil || 0) > this.time.now) n++;
    });
    return n;
  }

  // ---------- SOVEREIGN OF STILLNESS: time stop ----------
  castTimeStop() {
    if (this.timeStopped || this.gameOver) return;
    this.timeStopped = true;
    this.cameras.main.flash(200, 160, 90, 240);
    const banner = this.add.text(this.scale.width / 2, 90, 'TIME STOPPED', {
      fontFamily: 'monospace', fontSize: '30px', color: '#a85cf0', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(30);

    // The freeze list is built continuously by holdTimeStop(), not snapshotted
    // here. A one-shot snapshot only ever caught what was already on screen, so
    // an asteroid or a wave that spawned DURING the stop sailed straight through
    // a stopped world — which is exactly when you are standing still and least
    // able to dodge it.
    this.frozen = [];
    // Groups recycle sprites, so a plain "already held" flag would survive into
    // the next stop and quietly skip that object. A per-cast token expires on
    // its own instead.
    this.tsToken = (this.tsToken || 0) + 1;

    this.time.delayedCall(P_SPEAR_FREEZE, () => {
      this.timeStopped = false;
      banner.destroy();
      this.frozen.forEach(f => {
        if (!f.o.active || !f.o.body) return;
        f.o.body.setVelocity(f.vx, f.vy);
        f.o.body.setAngularVelocity(f.av);
        if (f.o.isGuest) f.o.setTint(VOID_GUESTS[f.o.voidClass].tint);
        else f.o.clearTint();
      });
      this.frozen = [];
      if (this.gameOver) return;
      this.grantTempDef(P_SPEAR_DEF, P_SPEAR_DEF_MS, 'STILLNESS +' + P_SPEAR_DEF + '% DEF');
    });
  }

  // Runs every frame while time is stopped. Anything that appears mid-stop is
  // registered on sight (so it can be handed its velocity back later) and then
  // pinned, which is what makes the stop hold for latecomers too.
  holdTimeStop() {
    [this.enemies, this.asteroids, this.enemyBullets].forEach(grp => {
      grp.getChildren().forEach(o => {
        if (!o.active || !o.body) return;
        if (o.tsToken !== this.tsToken) {
          o.tsToken = this.tsToken;
          this.frozen.push({ o, vx: o.body.velocity.x, vy: o.body.velocity.y,
                             av: o.body.angularVelocity });
          o.setTint(0x8899ff);
        }
        o.body.setVelocity(0, 0);
        o.body.setAngularVelocity(0);
      });
    });
  }

  // `at` is the point the player ordered. It is optional only so the
  // densest-cluster search below survives as the fallback for any caller that
  // has no aim to give — the weapon itself always passes one now.
  callMeteor(evolved, shots, at) {
    const s = VOID_WEAPONS.meteor;
    const w = this.scale.width, h = this.scale.height;
    const radius = evolved ? s.evoRadius : s.radius;
    let px = at && at.x, py = at && at.y;
    if (!at) {
      // Land on the DENSEST cluster, not a random target. Every live object is
      // scored by how many others sit inside the blast around it, so the strike
      // hits where it does the most work. Enemies count double — a rock is
      // worth breaking, a pirate is worth killing.
      const pool = this.enemies.getChildren().filter(o => o.active)
        .concat(this.asteroids.getChildren().filter(o => o.active));
      let best = null, bestScore = -1;
      pool.forEach(c => {
        let score = 0;
        pool.forEach(o => {
          if (Phaser.Math.Distance.Between(c.x, c.y, o.x, o.y) <= radius) {
            score += this.enemies.contains(o) ? 2 : 1;
          }
        });
        if (score > bestScore) { bestScore = score; best = c; }
      });
      // a small jitter keeps repeated strikes from stacking on one pixel
      px = (best ? best.x : RNG.between(60, w - 60)) + RNG.between(-12, 12);
      py = (best ? best.y : RNG.between(60, h - 60)) + RNG.between(-12, 12);
    }
    // An ordered strike is honoured exactly — no jitter. Clamping keeps a
    // click near the edge (or an evolved twin's outward offset) on the field
    // instead of dropping a rock into the margin.
    const x = Phaser.Math.Clamp(px, 30, w - 30);
    const y = Phaser.Math.Clamp(py, 30, h - 30);

    // ASTRONOMIC's rate bonus pulls the rock down faster: the same ascendancy
    // that shortens the cooldown shortens the fall, so a fast build isn't
    // left waiting on a 2s telegraph between strikes.
    const fall = Math.max(400, voidAscendCd(this.run, s.delay));

    const zone = this.add.circle(x, y, radius).setStrokeStyle(2, 0xa85cf0, 0.9).setDepth(2);
    const fill = this.add.circle(x, y, radius, 0xa85cf0, 0.12).setDepth(2);
    this.tweens.add({ targets: zone, alpha: { from: 0.4, to: 1 }, duration: 400, yoyo: true, repeat: 2 });
    const rock = this.add.image(x - 260, y - 340, 'asteroid')
      .setTint(0xff8830).setScale(evolved ? 1.1 : 0.8).setDepth(8);
    this.tweens.add({ targets: rock, x, y, angle: 260, duration: fall, ease: 'Quad.easeIn' });
    Sfx.voidMeteorFall();

    this.time.delayedCall(fall, () => {
      Sfx.voidMeteorImpact();
      zone.destroy(); fill.destroy(); rock.destroy();
      if (this.gameOver) return;
      this.explode(x, y, 24, [0xff8830, 0xa85cf0, 0xf5c542]);
      this.quake(120, 0.004);
      const dmg = voidWpnDmg(this.run, 'meteor') / Math.max(1, shots || 1);
      // the target's edge only needs to clip the blast, not its center
      this.asteroids.getChildren().slice().forEach(a => {
        if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < radius + this.targetRadius(a)) {
          this.damageAsteroid(a, dmg);
        }
      });
      let struck = 0;
      this.enemies.getChildren().slice().forEach(e => {
        if (!e.active || Phaser.Math.Distance.Between(x, y, e.x, e.y) >= radius + this.targetRadius(e)) return;
        this.damageEnemy(e, dmg);
        struck++;
        // radiation: melts up to 30% of max health over the next seconds.
        // bosses are immune (their shields melt weird)
        if (e.active && !e.isBoss && e.radLeft === undefined) {
          e.radLeft = Math.round((e.maxHp || e.hp) * 0.30);
        }
      });
      if (struck) this.voidVampHeal(dmg, struck);
      // ASTRONOMIC JUDGEMENT: the impact site also takes an orbital strike,
      // every kill that strike lands hardens the hull for a few seconds, and
      // the rock itself pays a flat heal for each body it landed on — the
      // same per-body rule STORM CROWN uses, which rewards aiming the strike
      // into a crowd rather than dropping it on a straggler.
      if (premiumActive(this.run, 'p_meteor')) {
        this.premiumHeal('p_meteor', struck, P_METEOR_HEAL, '#ff8830');
        this.castOrbital(x, y, true);
      }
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
    e.lastHitVoid = !!bullet.voidSource;   // VOID TRIGGER / VOID DRAGON: purple kill flash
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
    this.noteDamage(e.isBoss ? 'boss' : 'pirate', Math.min(e.hp, dmg));
    // Guests flash void-purple, not white. The kill lands on the same frame as
    // the hit, so a white flash meant every Guest died as a white blob however
    // purple its particles were — and under a fast sweep they were white most
    // of the time they were alive.
    e.setTintFill(e.isGuest ? 0xd070ff : 0xffffff);
    this.time.delayedCall(50, () => {
      if (!e.active) return;
      e.clearTint();
      if (this.run.level > 10) e.setTint(0xffd0d0);   // armored-pirate sheen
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

    e.hp -= dmg;
    if (e.hp > 0) { this.tryExecute(e); return; }
    this.killEnemy(e, Math.round((10 + this.run.level * 6) * creditMult(this.run)));
  }

  // EXECUTIONER passive: foes under the HP threshold die instantly.
  // Works on everything, bosses included. Returns true when it fired.
  tryExecute(e) {
    const lv = skillLevel(this.run, 'executioner');
    if (!lv || !e.active) return false;
    if (e.isBoss && e.shieldHp > 0) return false;   // shields block execution
    const frac = e.hp / Math.max(1, e.maxHp || e.hp);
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
    this.quake(400, 0.004);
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
    // estimateDps answers "what does this build put out", but a boss is hit by
    // what the build puts out AT BOSSES — GIANT SLAYER, TITANFALL and GODSLAYER
    // stack to x2.95, and none of it reached the sizing. That is why a
    // dreadnought sized for an eleven-second fight died in four and a half.
    // Folding it in is deliberate even though the anchor's own note warns that
    // folding in a benefit cancels it: it is applied to the FLOOR and the CAP,
    // while raw HP still governs the middle of the game, so the anti-boss cards
    // go on shortening the fight right up until it reaches the stated minimum
    // and then stop. Which is what a minimum is for.
    const dps = this.anchorDps('boss');
    // How long this KIND of boss should hold the field, in seconds: [minimum a
    // monster build spends, maximum a neglected one does]. These were [4, 12]
    // for a floor dreadnought, which — through the anchor's old 0.4 weight —
    // meant a real fight lasted 1.6s and a void loadout ended it in 0.4s. A
    // boss arrives with an entrance animation, a shield and two phase gates;
    // the band has to be long enough for any of that to be perceptible.
    const secs = infernal ? [60, 140] : mega ? [25, 50] : elite ? [10, 22] : [8, 16];
    b.hp = anchoredBossHp(b.hp, dps, this.run, secs[0], secs[1],
      (this.run.difficulty || 0) >= BRUTAL_DIFF);
    b.maxHp = b.hp;
    b.spawnedAt = this.time.now;   // killBoss reads this to time the fight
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
    this.quake(300, 0.006);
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
    // What this build does to a single big target, measured the only way that
    // cannot lie or ratchet: the HP it just chewed through, over the time that
    // took. This is what sizes the next boss.
    const fought = (this.time.now - (b.spawnedAt || this.time.now)) / 1000;
    if (fought > 0.3 && b.maxHp) this.run.bossDps = b.maxHp / fought;
    const elite = b.bountyElite, mega = b.megaBoss;
    // BOUNTY HUNTER skill: +35% bounty credits per level.
    // Elite loot is a gamble: usually modest, sometimes a massive jackpot.
    let gamble = 1;
    if (elite) {
      const roll = RNG.rand();
      gamble = roll < 0.40 ? 0.4 + RNG.rand() * 0.6      // %40: zayıf
             : roll < 0.75 ? 1 + RNG.rand() * 2          // %35: normal
             : roll < 0.93 ? 3 + RNG.rand() * 4          // %18: iyi
             : roll < 0.99 ? 10 + RNG.rand() * 20        // %6: büyük
             : 100 + RNG.rand() * 400;                   // %1: JACKPOT
    }
    const bountyMult = elite ? (1 + 0.35 * skillLevel(this.run, 'bounty1')) * gamble : 1;
    const reward = Math.round(bs.reward * (elite ? 3 : mega ? 6 : 1)
      * bountyMult * creditMult(this.run));
    if (elite && gamble >= 100) {
      this.popup(this.ship.x, this.ship.y - 60, 'JACKPOT!!', '#f5c542');
    }
    // a bounty elite is the one payout allowed the 1M ceiling
    const paid = this.award(reward, elite ? 'bounty' : 'normal');
    this.run.bossKills = (this.run.bossKills || 0) + 1;
    this.countKill(true);
    this.dropMats('boss', b.x, b.y);   // bx/by are declared further down
    // THE VOID PATRON pays a VOID credit jackpot on top
    if (b.voidBoss) {
      const jackpot = voidAward(this.run, 150);
      this.run.voidCredits = (this.run.voidCredits || 0) + jackpot;
      this.popup(this.ship.x, this.ship.y - 60, '+' + jackpot + ' VOID', '#a85cf0');
    }

    this.bossActive = false;
    this.boss = null;
    this.bossBarBg.setVisible(false);
    this.bossFill.setVisible(false);
    this.bossLabel.setVisible(false);
    this.bossShieldFill.setVisible(false);
    if (b.shieldGfx) { b.shieldGfx.destroy(); b.shieldGfx = null; }

    this.quake(300, 0.008);
    this.explode(b.x, b.y, 50, [0xe3242b, 0xff8830, 0xf2f2f2]);
    this.popup(b.x, b.y, '+' + fmtCr(paid), '#f5c542');
    const bx = b.x, by = b.y;
    const wasFinal = b.finalBoss;
    b.destroy();
    Sfx.explode();
    if (wasFinal) {
      // THE STARBREAKER falls — the game is WON. Fly home.
      this.gameOver = true;
      this.ship.body.stop();
      this.explode(bx, by, 80, [0xff2244, 0xf5c542, 0xffffff]);
      this.quake(900, 0.012);
      this.cameras.main.flash(800, 255, 255, 255);
      noteRecords(this.run, true);
      clearRun(!!this.run.daily);
      if (this.run.daily) finishDaily(this.run.deepestFloor || this.run.level || 1);
      RNG.clear();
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
          Math.floor(RNG.rand() * 4) + 1 + skillLevel(this.run, 'bounty1'))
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
    this.quake(toInfernal ? 2100 : 1500, toInfernal ? 0.008 : 0.004);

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
    // RESPAWN GUARD: the three floors after a wreck soak everything
    if (guardActive(this.run)) {
      this.invulnUntil = this.time.now + 300;
      this.popup(this.ship.x, this.ship.y - 30, 'GUARD', '#f5c542');
      return;
    }
    if (kind === 'bullet') obj.destroy();

    // PHASE SHIFT draft: a rolled dodge phases straight through an enemy hit
    // (contact or fire) — asteroids are terrain, not enemies, so they still land
    if ((kind === 'enemy' || kind === 'bullet') && Math.random() < dodgeChance(this.run)) {
      this.invulnUntil = this.time.now + 400;
      // PHASE WALKER evolution: phasing through a hit mends the hull
      if (draftCount(this.run, 'e_dodge')) {
        const max = shipStats(this.run).maxHp;
        if (this.run.hp < max) {
          this.run.hp = Math.min(max, this.run.hp + 5);
          this.updateHud();
        }
        this.popup(this.ship.x, this.ship.y - 30, 'PHASE +5', '#35e0d0');
      } else {
        this.popup(this.ship.x, this.ship.y - 30, 'DODGE', '#35e0d0');
      }
      Sfx.blip();
      return;
    }

    // FORCEFIELD draft shield eats the hit first
    if (this.forcefieldUp) {
      this.forcefieldUp = false;
      this.invulnUntil = this.time.now + 600;
      this.nextForcefield = this.time.now
        + (draftCount(this.run, 'e_shield') ? 6000            // AEGIS FIELD
           : draftCount(this.run, 'd_shield') >= 2 ? 12000 : 18000);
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
    // VOID SPEAR ward: a 1-hit shield against Guests of the Void specifically
    if (obj.isGuest && this.tryVoidWard()) {
      this.invulnUntil = this.time.now + 600;
      return;
    }

    const base = kind === 'asteroid' ? 18
               : kind === 'enemy' ? (isBoss ? bossStats(this.run.level).contactDmg
                   : obj.kind === 'interceptor' ? 15   // -40% vs the standard 25 (kamikaze lunge nerf)
                   : 25)
               : (obj.bossShot ? bossStats(this.run.level).bulletDmg : 10);
    let dmg = Math.max(1, Math.round((base + this.run.level)
      * (obj.dmgX || 1)                                        // THE STARBREAKER hits x50
      * diffStats(this.run.difficulty || 0).dmg
      * SECTORS[this.run.sector || 'safe'].dmgMult             // sector risk
      * (obj.isGuest ? 1 - voidGuestDefense(this.run) / 100 : 1) // LIGHT WANDERER: dmg taken from Guests
      * (1 - defensePct(this.run) / 100)));
    // past HARD, hits are floored at a fraction of the player's MAX hull so
    // the static numbers can't fall behind a maxed ship. Defense counts here
    // at half weight — see HEAVY_HIT for why it used to count for nothing.
    const d = this.run.difficulty || 0;
    const pmax = shipStats(this.run).maxHp;
    const bite = heavyHitDamage(this.run, kind, obj.dmgX ? 1.5 : 1);
    // Above HARD the band REPLACES the static number: the raw formula is
    // lethal many times over up there (~519x on NIGHTMARE), so flooring it
    // left every hit an instant kill no matter how much hull you bought.
    // Below HARD it only CAPS — ordinary hits stay well under it, and no
    // tier can ever be deadlier than the tier above it.
    dmg = d >= BRUTAL_DIFF ? bite : Math.min(dmg, bite);

    // LAST STAND: a hit that lands while the hull is healthy can wound but
    // never delete. Once per floor — the reprieve is a chance to disengage,
    // not a second life to farm on.
    // ASTRONOMIC's REBIRTH (checked just below) is a FULL-HP revive, so it
    // must win over a 1-HP reprieve — and must not burn the floor's charge.
    const rebirthPending = obj.isGuest && voidWeaponChosen(this.run) === 'meteor'
      && !this.voidReviveUsed;
    if (dmg >= this.run.hp && this.run.hp >= pmax * LAST_STAND_THRESHOLD
        && !this.lastStandUsed && !rebirthPending) {
      this.lastStandUsed = true;
      dmg = this.run.hp - 1;
      this.popup(this.ship.x, this.ship.y - 44, 'LAST STAND', '#f5c542');
      this.cameras.main.flash(300, 245, 197, 66);
      this.invulnUntil = this.time.now + 2000;   // a beat to actually escape
    }

    this.run.hp -= dmg;
    this.popup(this.ship.x, this.ship.y - 30, '-' + dmg, '#e3242b');
    // SPIKED reforge: the hit comes back at whatever landed it
    const thorns = armourThorns(this.run);
    if (thorns > 0 && obj && obj.active && this.enemies.contains(obj)) {
      this.damageEnemy(obj, dmg * thorns);
      this.popup(obj.x, obj.y - 20, 'THORNS', '#f5c542');
    }
    this.invulnUntil = this.time.now + 1400;
    this.quake(150, 0.006);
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

    // ASTRONOMIC WANDERER passive: one full-HP rebirth if a Guest lands the
    // killing blow — a per-life grace, not a run-wide one, so it comes back
    // every time the ship relaunches
    if (this.run.hp <= 0 && obj.isGuest && voidWeaponChosen(this.run) === 'meteor'
        && !this.voidReviveUsed) {
      this.voidReviveUsed = true;
      this.run.hp = shipStats(this.run).maxHp;
      this.popup(this.ship.x, this.ship.y - 40, 'ASTRONOMIC REBIRTH', '#ff8830');
      this.cameras.main.flash(400, 255, 136, 48);
      Sfx.levelup();
      this.updateHud();
      return;
    }

    if (this.run.hp <= 0) this.wreck();
  }

  // The end of a life. Extracted from crash() so damage that is deliberately
  // NOT combat — the idle bombardment — can end a run through exactly the same
  // path, rather than a second copy of it drifting out of sync.
  wreck() {
    if (this.gameOver) return;
    {
      this.gameOver = true;
      this.explode(this.ship.x, this.ship.y, 40, [0xe3242b, 0xf2f2f2, 0xff8830]);
      this.ship.setVisible(false);
      this.ship.body.stop();
      if (this.turretSprite) this.turretSprite.setVisible(false);
      if (this.shieldGfx) this.shieldGfx.setVisible(false);
      if (this.petSprite) this.petSprite.setVisible(false);
      if (this.hyperGfx) this.hyperGfx.setVisible(false);
      if (this.hyperFrame) this.hyperFrame.setVisible(false);

      // TODAY'S EXPEDITION is ONE LIFE: the wreck ends it, the depth
      // reached is the score, and the cores are banked on the way out.
      if (this.run.daily) {
        const floor = this.run.deepestFloor || this.run.level || 1;
        const stats = this.runStats();
        const result = finishDaily(floor);
        noteRecords(this.run, false);
        clearRun(true);
        RNG.clear();
        this.time.delayedCall(1000, () =>
          this.scene.start('End', { daily: true, floor, result, stats })
        );
        return;
      }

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
      const stats = this.runStats();
      noteRecords(this.run, false);
      // the life is over: its counters reset, the run-long ones carry on
      this.run.lifeKills = 0;
      this.run.lifeBossKills = 0;
      this.run.startedAt = Date.now();
      saveRun(this.run);
      this.time.delayedCall(1000, () =>
        this.scene.start('End', {
          penalty, credits: this.run.credits, stats,
          diff: diffName(this.run.difficulty || 0)
        })
      );
    }
  }

  levelUp() {
    this.run.level++;
    this.run.broken = 0;
    this.run.deepestFloor = Math.max(this.run.deepestFloor || 1, this.run.level);
    this.bossKilled = false;   // next boss floor gets its own guardian
    this.lastStandUsed = false;   // LAST STAND refreshes with the floor
    this.registry.set('armourOffers', null);   // the armoury restocks
    this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 15);
    Sfx.levelup();
    this.seedFloor();

    // roll a floor event (25%) — shown under the level banner.
    // The daily expedition keeps ITS event for the whole descent: that
    // fixed twist is what makes the day's run its own puzzle.
    let ev = null;
    if (this.run.daily) {
      ev = FLOOR_EVENTS.find(e => e.id === this.run.dailyMods.event) || null;
    } else {
      ev = RNG.rand() < 0.25 ? RNG.pick(FLOOR_EVENTS) : null;
    }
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
    // respawn guard countdown / expiry, announced under the level banner
    if (this.run.guardUntilFloor) {
      const left = guardFloorsLeft(this.run);
      const msg = left > 0 ? 'RESPAWN GUARD — ' + left + ' floor' + (left === 1 ? '' : 's') + ' left'
                           : 'RESPAWN GUARD EXPIRED';
      const gb = this.add.text(this.scale.width / 2, this.scale.height / 2 + 10, msg, {
        fontFamily: 'monospace', fontSize: '16px',
        color: left > 0 ? '#f5c542' : '#888888', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(25);
      this.tweens.add({
        targets: gb, alpha: 0, y: gb.y - 26, duration: 2000, ease: 'Cubic.easeIn',
        onComplete: () => gb.destroy()
      });
      if (left <= 0) this.run.guardUntilFloor = 0;
    }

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

    // The doctrine choice lands once, on reaching SPEC_FLOOR, and it takes
    // priority over the sector pick. Opening an overlay PAUSES this scene,
    // which freezes its clock — so a spec timer queued behind the sector
    // overlay would simply never fire. It claims the slot for this floor and
    // the sector prompt waits for the next one.
    const specDue = !this.run.spec && this.run.level >= SPEC_FLOOR && !this.run.daily;

    if (isMegaLevel(this.run.level)) {
      // final-boss floor: the guardian comes IMMEDIATELY — no quota, no sector pick
      this.time.delayedCall(1200, () => {
        if (!this.gameOver && !this.bossActive && !this.bossKilled) this.spawnBoss(false, true);
      });
    } else if (specDue) {
      this.time.delayedCall(400, () => {
        if (!this.gameOver && !this.run.spec) this.openOverlay('Spec');
      });
    } else if (this.run.level >= 4 && !this.run.daily) {
      // from floor 4 on, the player picks the next sector's risk level
      // (the daily is locked to the sector its seed drew — same risk for
      // everyone, or the depth score would mean nothing)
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
    // DEATH MATRIX evolution: +15% crit rate. FABLED adds crit DAMAGE on top.
    const evoCrit = draftCount(this.run, 'e_crit');
    if (Math.random() < 0.10 * draftCount(this.run, 'd_crit') + 0.15 * evoCrit
        + (ws.critChance || 0)) {                              // SOULBRAND
      const cm = critMult(this.run, ws.critBonus);
      dmg *= cm;
      b.setScale(1.2 + 0.18 * cm);       // a bigger crit flies visibly bigger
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
    // OWN cooldown — a shotgun never inherits the SMG's fire rate. The
    // trade-off for firing all three at once: each shoots 25% slower.
    const multishot = hasSkill(this.run, 'multishot');
    const msRate = multishotRateMult(this.run);
    const rateBoost = (1 + 0.10 * draftCount(this.run, 'd_rate'))  // RAPID CYCLER
      * (1 + 0.05 * skillLevel(this.run, 'atk_speed'))             // ATTACK SPEED skill
      * armourRateMult(this.run)                                   // LIGHT reforge
      / specRateMult(this.run);                                    // GUNSLINGER doctrine
    const hyperBoost = time < this.hyperUntil ? 1 + this.hyperDmg : 1;
    const shipMult = shipStats(this.run).dmgMult * hyperBoost;
    if (!this.lastShots) this.lastShots = [];

    let activeFired = false, anyFired = false;
    this.run.weapons.forEach((wpn, idx) => {
      if (!multishot && idx !== this.run.active) return;
      if (time < (this.lastShots[idx] || 0)) return;
      const ws = weaponStats(wpn);
      this.lastShots[idx] = time + (ws.fireRate * msRate) / rateBoost;
      anyFired = true;
      if (idx === this.run.active) activeFired = true;
      const dmgMult = shipMult * damageMult(this.run, wpn.type) * homingDmgMult(this.run);
      // Tanımı RaidenScript'te olan silahlar yelpazelerini kendileri kurar.
      // Betik sadece AÇI söyler; mermiyi yine motor üretir. Betik yüklenmediyse
      // ya da hata verirse aşağıdaki normal yola düşülür — oyun bozulmaz.
      const rsw = WEAPON_TYPES[wpn.type];
      if (rsw && rsw.rs && window.RSWeapon && window.RSWeapon.ready) {
        try {
          window.RSWeapon.fire(this.aim, (ang) =>
            this.spawnBullet(ws, wpn.type, ang + Phaser.Math.FloatBetween(-0.02, 0.02),
                             ws.damage * dmgMult));
          return;
        } catch (e) {
          console.warn('RaidenScript ates hatasi, motor yoluna dusuluyor: ' + e.message);
        }
      }
      for (let i = 0; i < ws.count; i++) {
        const off = (i - (ws.count - 1) / 2) * ws.spread + Phaser.Math.FloatBetween(-0.02, 0.02);
        this.spawnBullet(ws, wpn.type, this.aim + off, ws.damage * dmgMult);
      }
    });

    // SIDE CANNON draft: extra angled shots, only when the active weapon fires
    if (activeFired) {
      const active = this.run.weapons[this.run.active];
      const st = weaponStats(active);
      const side = draftCount(this.run, 'd_side') + 2 * draftCount(this.run, 'e_side');
      for (let s = 0; s < side; s++) {
        const ang = this.aim + (s % 2 === 0 ? 0.6 : -0.6);
        // side shots are weapon fire too — they must pay the HOMING tax, or
        // stacking SIDE CANNON would be a way to buy the damage back
        this.spawnBullet(st, active.type, ang,
          st.damage * shipMult * damageMult(this.run, active.type)
            * homingDmgMult(this.run) * 0.6);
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
    this.quake(250, 0.008);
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
  // `free` = called by ASTRONOMIC JUDGEMENT rather than by the [F] key: it
  // ignores the skill requirement and the cooldown, since the meteor's own
  // cadence is what gates it.
  // Fading alone does not bound the mess: enough overlapping strikes at any
  // alpha still white out the playfield. This is a hard ceiling on how many
  // orbital marks can exist at once — the oldest is retired to make room, so
  // the newest strike (the one you need to read) is always the clearest.
  trimOrbitalFx(beam, zone) {
    if (!this.orbitalFx) this.orbitalFx = [];
    this.orbitalFx.push([beam, zone]);
    this.orbitalFx = this.orbitalFx.filter(pair => pair[0].scene);
    while (this.orbitalFx.length > MAX_ORBITAL_FX) {
      const old = this.orbitalFx.shift();
      old.forEach(o => { if (o.scene) o.destroy(); });
    }
  }

  castOrbital(tx, ty, free) {
    const lv = free ? Math.max(1, skillLevel(this.run, 'orbital'))
                    : skillLevel(this.run, 'orbital');
    if (!lv || this.gameOver || this.paused) return;
    const now = this.time.now;
    if (!free) {
      if (now < this.orbReadyAt) { Sfx.denied(); return; }
      this.orbReadyAt = now + ORBITAL_CD * abilityHaste(this.run);
    }

    let x = tx, y = ty;
    if (x === undefined) {
      const p = this.input.activePointer;
      p.updateWorldPoint(this.cameras.main);
      x = p.worldX;
      y = p.worldY;
    }
    const radius = 90 + 15 * lv;
    const dmg = (60 + 60 * lv) * damageMult(this.run) * abilityPower(this.run);

    // A manual [F] strike is a rare, deliberate button press and gets the full
    // drama. JUDGEMENT fires one automatically at every meteor site — with an
    // evolved ASTRONOMIC that is two rocks a cast, several a second — so the
    // same visual turned the screen into overlapping gold columns and discs
    // you could not see the pilot through. The automatic version is a whisper
    // of the manual one: no full-height column, no screen shake, no bang.
    const beamW = free ? 8 : 26;
    const beamA = free ? 0.28 : 0.85;
    const beamH = free ? Math.min(y, 150) : y;          // a stub, not a pillar
    const beam = this.add.rectangle(x, y - beamH / 2, beamW, beamH, 0xf5c542, beamA).setDepth(15);
    const zone = this.add.circle(x, y, radius, 0xf5c542, free ? 0.08 : 0.25)
      .setStrokeStyle(2, 0xf5c542, free ? 0.35 : 0.9).setDepth(14);
    const life = free ? 260 : 450;
    this.tweens.add({ targets: [beam, zone], alpha: 0, duration: life });
    // Cleanup on a timer, not on the tween: levelling up opens the Draft
    // overlay, which pauses this scene and freezes every tween mid-flight.
    // Anything relying on onComplete would pile up for as long as the card
    // screen was open — which is exactly when these were accumulating.
    this.time.delayedCall(life + 40, () => { beam.destroy(); zone.destroy(); });
    this.trimOrbitalFx(beam, zone);

    this.explode(x, y, free ? 8 : 30, [0xf5c542, 0xff8830, 0xffffff]);
    if (!free) {
      this.quake(300, 0.01);
      Sfx.explode();
    }

    // anything whose body clips the blast circle takes the hit, edge included
    // count what the strike actually finished off — JUDGEMENT pays per kill
    let killed = 0;
    this.enemies.getChildren().slice().forEach(e => {
      if (e.active && Phaser.Math.Distance.Between(x, y, e.x, e.y) < radius + this.targetRadius(e)) {
        this.damageEnemy(e, dmg);
        if (!e.active) killed++;
      }
    });
    this.asteroids.getChildren().slice().forEach(a => {
      if (a.active && Phaser.Math.Distance.Between(x, y, a.x, a.y) < radius + this.targetRadius(a)) this.damageAsteroid(a, dmg);
    });
    if (killed && premiumActive(this.run, 'p_meteor')) {
      this.grantTempDef(P_METEOR_DEF * killed, P_METEOR_DEF_MS,
        'JUDGEMENT +' + (P_METEOR_DEF * killed) + '% DEF');
    }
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
    const homeX = this.ship.x - Math.cos(this.aim) * 34 - 10;
    const homeY = this.ship.y - Math.sin(this.aim) * 34 - 14;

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

    // COLLECTOR and MINER still have to reach their work in person; every
    // other fighter now escorts the owner and lets homing shots do the reaching
    const chaser = this.petType === 'collector' || this.petType === 'miner';
    if (chaser && target) {
      const d = Phaser.Math.Distance.Between(pet.x, pet.y, target.x, target.y);
      if (this.petType === 'collector') {
        this.petMoveToward(target, dt);              // fly all the way to the chest
        if (d < 26) this.openChest(target);          // pop it open on contact
      } else {
        // MINER: close in and drill the rock up close
        if (d > 150) this.petMoveToward(target, dt);
        if (d < 240 && time > this.petNextAct) {
          this.petNextAct = time + 900;
          this.petFire(target);
        }
      }
      return;
    }

    // combat pets: hover at the owner's shoulder, never charge the enemy —
    // fire homing shots at anything inside a generous engagement range
    pet.x += (homeX - pet.x) * 0.10;
    pet.y += (homeY - pet.y) * 0.10;
    if (target) {
      const aimAng = Phaser.Math.Angle.Between(pet.x, pet.y, target.x, target.y);
      pet.setRotation(aimAng + (pet.rotOffset || 0));
      const d = Phaser.Math.Distance.Between(pet.x, pet.y, target.x, target.y);
      // VOID DRAGON: a burst of DRAGON_VOLLEY heavy rounds back to back.
      // Its level buys exactly two things — how often the volley comes and
      // how hard each round hits — so levelling it never changes the shape
      // of the attack, only its weight. (It used to inherit the player's
      // weapon fire rate, which made a void loadout silently gut the pet.)
      const rate = this.petType === 'sniper' ? 2400 - 120 * pLv
                 : this.petType === 'bomber' ? 1900 - 80 * pLv
                 : this.petType === 'dragon' ? Math.max(900, 2400 - 150 * pLv)
                 : 1000;
      if (d < 620 && time > this.petNextAct) {
        this.petNextAct = time + Math.max(400, rate);
        if (this.petType === 'dragon') this.dragonVolley(target);
        else this.petFire(target);
      }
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

  // the dragon's signature: DRAGON_VOLLEY rounds fired in quick succession,
  // re-aimed each shot so the burst tracks a moving target.
  // If the original target dies partway through — which a heavy burst makes
  // likely — the remaining rounds RE-ACQUIRE instead of being thrown away,
  // otherwise levelling the pet's damage would silently cost it shots.
  dragonVolley(target) {
    for (let i = 0; i < DRAGON_VOLLEY; i++) {
      this.time.delayedCall(i * DRAGON_VOLLEY_GAP, () => {
        if (this.gameOver || !this.petSprite) return;
        let t = target;
        if (!t || !t.active) {
          const p = this.petSprite;
          t = this.nearestOf(this.enemies, p.x, p.y, 620)
            || this.nearestOf(this.asteroids, p.x, p.y, 620);
        }
        if (t) this.petFire(t);
      });
    }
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
    if (type === 'dragon') {
      b.voidSource = true;        // kills flash a void-purple explosion
      b.setScale(DRAGON_BULLET_SCALE);
      if (b.body && b.body.setSize) {
        b.body.setSize(b.width * DRAGON_BULLET_SCALE, b.height * DRAGON_BULLET_SCALE, true);
      }
    }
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
      else this.award(loot.amount * 25);           // capped → pays credits instead
    } else if (loot.kind === 'defense') {
      this.run.defense = Math.min(60, (this.run.defense || 0) + loot.amount);
    } else if (loot.kind === 'void') {
      this.run.voidCredits = (this.run.voidCredits || 0) + loot.amount;
    } else if (loot.kind === 'dmg') {
      if ((this.run.dmgBonus || 0) < 1) {
        this.run.dmgBonus = Math.min(1, (this.run.dmgBonus || 0) + loot.amount / 100);
      } else {
        this.award(loot.amount * 25);              // capped → pays credits instead
      }
    } else {
      this.award(loot.amount);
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

  // A Guest dying should read as the Void collapsing, not as a pirate popping.
  // Three layers on the same purple: a dark core that swallows the sprite, an
  // expanding ring, and the particle spray — all tinted, none of it white.
  voidBurst(x, y, scale) {
    const s = scale || 1;
    const core = this.add.circle(x, y, 6 * s, 0x2a0f3e).setDepth(9);
    // Grown by SCALE, not by radius. Tweening `radius` writes through an Arc's
    // geometry, and a destroyed Arc has none — if anything retires the ring
    // before its 380ms are up, every later frame throws
    // "Cannot set properties of null" out of the tween manager, and the tween
    // is never collected so it throws again forever. Observed live: 332 dead
    // tweens and an exception on every single frame. `scale` and `alpha` are
    // plain GameObject properties and are inert on a destroyed target, so the
    // same early destroy is now silent.
    const ring = this.add.circle(x, y, 46 * s).setDepth(9)
      .setStrokeStyle(3, 0xd070ff, 1).setFillStyle()   // stroke only — no white disc
      .setScale(8 / 46);
    this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 380 });
    this.tweens.add({ targets: core, scale: 2.4, alpha: 0, duration: 300 });
    // Cleanup is a timer, not the tweens' onComplete. Guests die in bursts, so
    // two survivors per kill would accumulate exactly the way the note on
    // explode() warns emitters do. A timer collects them even if a tween is
    // interrupted, cancelled, or never completes.
    this.time.delayedCall(450, () => {
      this.tweens.killTweensOf([ring, core]);   // nothing left holding a dead target
      ring.destroy(); core.destroy();
    });
    this.explode(x, y, Math.round(22 * s), [0xa85cf0, 0xd070ff, 0x7a2fc0, 0x2a0f3e]);
  }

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
    // Idle tracking happens BEFORE the snare zeroes movement: a player held by
    // a VOID WARRIOR trap is still very much at the keyboard, and bombarding
    // them for a root they cannot break would be punishing the wrong thing.
    this.noteActivity(time, moving);
    this.updateIdleBombardment(time);

    // VOID WARRIOR snare: engines dead, guns hot
    if (time < this.rootedUntil) { mvx = 0; mvy = 0; moving = false; }
    this.ship.setVelocity(mvx * speed, mvy * speed);
    this.ship.body.velocity.normalize().scale(speed * (moving ? 1 : 0));

    // thruster exhaust from the tail
    if (moving) {
      this.thruster.emitParticleAt(
        this.ship.x - Math.cos(this.aim) * 18,
        this.ship.y - Math.sin(this.aim) * 18
      );
    }

    // aim: desktop follows the mouse (world point recomputed every frame so
    // scaling never desyncs); touch is FULL AUTO-AIM on the nearest threat
    // `aim` is the source of truth for every firing angle. It used to BE
    // this.aim, but the pilot is a humanoid: spinning the sprite
    // like a compass needle reads as broken. The body now stays upright and
    // only flips left/right (Survivor.io does exactly this), while the aim
    // angle lives on its own and the gun arm is what actually points.
    if (!window.IS_TOUCH) {
      const p = this.input.activePointer;
      p.updateWorldPoint(this.cameras.main);
      this.aim = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);
    } else {
      const t = this.nearestOf(this.enemies, this.ship.x, this.ship.y)
             || this.nearestOf(this.asteroids, this.ship.x, this.ship.y);
      if (t) this.aim = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, t.x, t.y);
    }
    this.updatePilot();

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

    // Pin everything hostile, including whatever spawned since the last frame.
    // This also keeps the guidance pass below from re-accelerating rounds.
    if (this.timeStopped) this.holdTimeStop();

    // VERY HARD+: pirate fire is GUIDED — every hostile bullet curves at the ship
    if (!this.timeStopped && (this.run.difficulty || 0) >= BRUTAL_DIFF) {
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
      // SOVEREIGN OF STILLNESS: while time is stopped the AI does not run at
      // all. Zeroing velocities once was not enough — this loop re-drives
      // every enemy each frame and simply overwrote the freeze.
      if (this.timeStopped) { e.body.setVelocity(0, 0); return; }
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
              o.hp = Math.round(o.hp * 1.5);
              o.maxHp = Math.round((o.maxHp || o.hp) * 1.5);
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
          // The bullet must carry the shooter's Guest identity. Without it
          // crash() saw a plain bullet, which silently broke all three void
          // passives that key off `obj.isGuest`: ASTRONOMIC's REBIRTH revive,
          // the SPEAR's ward, and LIGHT WANDERER's damage reduction — every
          // one of them only worked when a Guest physically rammed you, and
          // Guests kill with lasers far more often than with their hulls.
          b.isGuest = !!e.isGuest;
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

    // STORM CROWN: every enemy still carrying a charge feeds the wearer.
    // Recomputed each tick rather than latched, so the bonus falls away the
    // moment a shocked foe dies — killing your own batteries is the cost.
    if (premiumActive(this.run, 'p_light')) {
      const shocked = this.shockedCount();
      const wantDef = P_LIGHT_DEF * shocked;
      if (wantDef !== (this.stormDef || 0)) {
        this.run.tempDef = Math.max(0, (this.run.tempDef || 0) - (this.stormDef || 0) + wantDef);
        this.stormDef = wantDef;
        this.updateHud();
      }
      // the heal is no longer ticked here — it is paid per body at the moment
      // the sweep lands, in stormCrownHeal()
    }

    // NANOBOTS draft + REGEN CORE skill: passive regen
    const regen = draftCount(this.run, 'd_regen') + 5 * draftCount(this.run, 'e_regen');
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
    const ffLv = draftCount(this.run, 'd_shield') + draftCount(this.run, 'e_shield');
    if (ffLv && !this.forcefieldUp && time > this.nextForcefield) {
      this.forcefieldUp = true;
    }
    if (!this.ffGfx) {
      this.ffGfx = this.add.circle(0, 0, 34).setStrokeStyle(2, 0xa85cf0, 0.7).setDepth(6).setVisible(false);
      this.guardGfx = this.add.circle(0, 0, 38).setStrokeStyle(1, 0x35e0d0, 0.6).setDepth(6).setVisible(false);
      // respawn guard: a thicker gold ring, unmistakably different from the
      // purple forcefield and the cyan pet shield
      this.respawnGfx = this.add.circle(0, 0, 44).setStrokeStyle(3, 0xf5c542, 0.8).setDepth(6).setVisible(false);
    }
    this.ffGfx.setVisible(this.forcefieldUp).setPosition(this.ship.x, this.ship.y);
    this.guardGfx.setVisible(this.petShieldUp).setPosition(this.ship.x, this.ship.y);
    const guarded = guardActive(this.run);
    this.respawnGfx.setVisible(guarded).setPosition(this.ship.x, this.ship.y);
    if (guarded) this.respawnGfx.setScale(1 + Math.sin(time * 0.005) * 0.06);

    // ORBIT DRONE draft: keep sprite count in sync, orbit + shoot
    const droneN = draftCount(this.run, 'd_drone') + 2 * draftCount(this.run, 'e_drone');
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
      // deployables used to be fully static once placed and got stranded as
      // the ship moved away — drift back toward the ship once it wanders
      // outside the turret's own effective range
      const followRange = dp.key === 'mender' ? 140 : dp.key === 'frost' ? (dp.radius || 150) : 260;
      const shipDist = Phaser.Math.Distance.Between(dp.sprite.x, dp.sprite.y, this.ship.x, this.ship.y);
      if (shipDist > followRange) {
        const fa = Phaser.Math.Angle.Between(dp.sprite.x, dp.sprite.y, this.ship.x, this.ship.y);
        dp.sprite.x += Math.cos(fa) * 110 * dt;
        dp.sprite.y += Math.sin(fa) * 110 * dt;
        if (dp.ring) dp.ring.setPosition(dp.sprite.x, dp.sprite.y);
      }
      // VOID TRIGGER: every 5s the head spins a full circle, spraying a rapid
      // volley outward as it turns
      // Levelling it buys FREQUENCY and DAMAGE, not more rounds: the ring
      // count is fixed so the spiral keeps its readable shape, and the
      // rounds are heavy void slugs rather than pinpricks.
      if (dp.key === 'voidspin' && time > dp.nextAct) {
        dp.nextAct = time + Math.max(1800, 5000 - 300 * dp.lv);
        const n = VOID_SPIN_ROUNDS;
        for (let i = 0; i < n; i++) {
          this.time.delayedCall(i * 40, () => {
            if (!dp.sprite.active || this.gameOver) return;
            const ba = (i / n) * Math.PI * 2;
            dp.sprite.setRotation(ba);
            const vb = this.petEnemyBullets.create(dp.sprite.x, dp.sprite.y, 'b_smg');
            vb.setTint(0xa85cf0).setRotation(ba).setDepth(4);
            vb.voidSource = true;   // kills flash a void-purple explosion
            vb.setScale(VOID_SPIN_BULLET_SCALE);
            if (vb.body && vb.body.setSize) {
              vb.body.setSize(vb.width * VOID_SPIN_BULLET_SCALE,
                              vb.height * VOID_SPIN_BULLET_SCALE, true);
            }
            vb.dmg = (3 + this.run.level * 0.8) * (1 + 0.35 * (dp.lv - 1))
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
          // TURRET MATRIX skill + TURRET AMP draft boost deployables.
          // The floor term matters: this used to be a flat 4 + 2*lv, which
          // never scaled with anything. A level-3 cannon dealt 10 damage on
          // floor 15 — it fired, hit, and did nothing you could see, which
          // reads exactly like a turret that doesn't work. Scaled with the
          // floor it stays relevant, matching how the VOID TRIGGER scales.
          b.dmg = (4 + 2 * dp.lv + this.run.level * (1 + 0.3 * dp.lv))
                  * turretAmp(this.run) * damageMult(this.run);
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
