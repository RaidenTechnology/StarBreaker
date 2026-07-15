// GameScene — space mining combat:
// ship aims at mouse, shoots asteroids and pirates, earns credits, levels up.
// B = shop, T = skill tree, O = options, ESC = pause.

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    if (data.fresh || !this.registry.get('run')) {
      this.registry.set('run', newRun());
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

    // groups
    this.bullets = this.physics.add.group();
    this.asteroids = this.physics.add.group();
    this.enemies = this.physics.add.group();
    this.enemyBullets = this.physics.add.group();

    this.physics.add.overlap(this.bullets, this.asteroids, (b, a) => this.hitAsteroid(b, a));
    this.physics.add.overlap(this.bullets, this.enemies, (b, e) => this.hitEnemy(b, e));
    this.physics.add.overlap(this.ship, this.asteroids, (s, a) => this.crash(a, 'asteroid'));
    this.physics.add.overlap(this.ship, this.enemies, (s, e) => this.crash(e, 'enemy'));
    this.physics.add.overlap(this.ship, this.enemyBullets, (s, b) => this.crash(b, 'bullet'));

    for (let i = 0; i < 4; i++) this.spawnAsteroid();
    this.time.addEvent({
      delay: 900, loop: true,
      callback: () => {
        if (!this.gameOver && this.asteroids.countActive(true) < 4 + this.run.level) {
          this.spawnAsteroid();
        }
      }
    });

    // pirates appear from level 2, more of them as you climb
    this.time.addEvent({
      delay: 4200, loop: true,
      callback: () => {
        const cap = Math.min(1 + Math.floor(this.run.level / 2), 4);
        if (!this.gameOver && this.run.level >= 2 && this.enemies.countActive(true) < cap) {
          this.spawnEnemy();
        }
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
    this.input.keyboard.on('keydown-O', () => this.openOverlay('Settings'));
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());

    this.buildHud();

    // back from an overlay: hull may have been upgraded or swapped
    this.events.on('resume', () => {
      this.run = this.registry.get('run');
      this.ship.setTexture('ship_' + this.run.shipType + this.run.shipTier);
      this.updateHud();
    });
  }

  // ---------- background ----------

  drawSpace() {
    for (let i = 0; i < 90; i++) {
      const star = this.add.image(
        Phaser.Math.Between(0, this.scale.width),
        Phaser.Math.Between(0, this.scale.height),
        'pixel'
      ).setDepth(-10).setAlpha(Phaser.Math.FloatBetween(0.1, 0.8))
       .setScale(Phaser.Math.FloatBetween(0.5, 1.4));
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
      ).setDepth(-8).setAlpha(0.28).setScale(Phaser.Math.FloatBetween(0.7, 1.5));
    }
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

    this.hearts = [];

    // weapon slots bottom-left
    this.slotRects = [];
    this.slotIcons = [];
    this.slotLvls = [];
    for (let i = 0; i < MAX_WEAPON_SLOTS; i++) {
      const x = 36 + i * 54, y = h - 34;
      this.slotRects.push(this.add.rectangle(x, y, 44, 44, 0x111111).setDepth(20));
      this.slotIcons.push(this.add.image(x, y - 3, 'icon_pistol').setDepth(21).setVisible(false));
      this.slotLvls.push(this.add.text(x + 13, y + 8, '', {
        fontFamily: 'monospace', fontSize: '10px', color: '#aaaaaa'
      }).setOrigin(0.5).setDepth(21));
    }

    this.add.text(16, h - 70, '[B] SHOP  [T] SKILLS  [O] OPTIONS', {
      fontFamily: 'monospace', fontSize: '13px', color: '#555555'
    }).setDepth(20);

    this.pauseText = this.add.text(w / 2, h / 2, 'PAUSED', {
      fontFamily: 'monospace', fontSize: '48px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setVisible(false).setDepth(30);

    this.updateHud();
  }

  updateHud() {
    const w = this.scale.width;
    this.run = this.registry.get('run');
    const ms = shipStats(this.run);

    this.creditsText.setText('CR ' + this.run.credits);
    this.levelText.setText('LV ' + this.run.level + ' · ' + levelName(this.run.level));
    this.progFill.width = 160 * Math.min(1, this.run.broken / asteroidsNeeded(this.run.level));

    if (this.hearts.length !== ms.maxHp) {
      this.hearts.forEach(hh => hh.destroy());
      this.hearts = [];
      for (let i = 0; i < ms.maxHp; i++) {
        this.hearts.push(this.add.rectangle(w - 20 - i * 22, 22, 14, 14, 0xe3242b).setDepth(20));
      }
    }
    this.hearts.forEach((hh, i) => hh.setFillStyle(i < this.run.hp ? 0xe3242b : 0x3a1216));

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

  // ---------- asteroids ----------

  spawnAsteroid() {
    const w = this.scale.width, h = this.scale.height;
    const lv = this.run.level;

    const [x, y] = this.edgePoint(40);
    const sizeRand = Phaser.Math.FloatBetween(0.75, 1.3);
    const scale = (0.55 + lv * 0.18) * sizeRand;

    const a = this.asteroids.create(x, y, 'asteroid').setScale(scale).setDepth(3);
    a.hp = Math.max(1, Math.round((2 + lv * 2) * sizeRand));
    a.reward = a.hp * 4;
    a.setAngularVelocity(Phaser.Math.Between(-50, 50));

    const tx = Phaser.Math.Between(w * 0.2, w * 0.8);
    const ty = Phaser.Math.Between(h * 0.2, h * 0.8);
    const ang = Phaser.Math.Angle.Between(x, y, tx, ty);
    const speed = Phaser.Math.Between(40, 80) + lv * 6;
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
    bullet.destroy();
    a.hp -= bullet.dmg;
    a.setTintFill(0xffffff);
    this.time.delayedCall(50, () => { if (a.active) a.clearTint(); });

    if (a.hp <= 0) {
      const reward = Math.round(a.reward * creditMult(this.run));
      this.run.credits += reward;
      this.run.broken++;
      this.run.totalBroken++;

      this.cameras.main.shake(60, 0.002);
      this.explode(a.x, a.y, Math.round(10 + a.scale * 10), [0x9a9a9a, 0xf2f2f2]);
      this.popup(a.x, a.y, '+' + reward, '#f5c542');
      a.destroy();
      Sfx.explode();

      if (this.run.broken >= asteroidsNeeded(this.run.level)) this.levelUp();
      this.updateHud();
    }
  }

  // ---------- enemies ----------

  spawnEnemy() {
    const [x, y] = this.edgePoint(40);
    const lv = this.run.level;
    const e = this.enemies.create(x, y, 'enemy').setDepth(4);
    e.hp = 2 + lv;
    e.nextShot = this.time.now + Phaser.Math.Between(1200, 2200);
  }

  hitEnemy(bullet, e) {
    if (!bullet.active || !e.active) return;
    bullet.destroy();
    e.hp -= bullet.dmg;
    e.setTintFill(0xffffff);
    this.time.delayedCall(50, () => { if (e.active) e.clearTint(); });

    if (e.hp <= 0) {
      const reward = Math.round((10 + this.run.level * 6) * creditMult(this.run));
      this.run.credits += reward;
      this.cameras.main.shake(80, 0.003);
      this.explode(e.x, e.y, 16, [0xe3242b, 0x9a9a9a]);
      this.popup(e.x, e.y, '+' + reward, '#f5c542');
      e.destroy();
      Sfx.explode();
      this.updateHud();
    }
  }

  // ---------- ship damage ----------

  crash(obj, kind) {
    if (this.gameOver || !obj.active) return;
    if (kind !== 'bullet') {
      // solid objects explode on impact even during invulnerability
      this.explode(obj.x, obj.y, 8, [0x9a9a9a]);
      obj.destroy();
    }
    if (this.time.now < this.invulnUntil) return;
    if (kind === 'bullet') obj.destroy();

    this.run.hp--;
    this.invulnUntil = this.time.now + 1400;
    this.cameras.main.shake(150, 0.006);
    Sfx.hit();
    this.tweens.add({ targets: this.ship, alpha: 0.2, duration: 120, yoyo: true, repeat: 5 });
    this.updateHud();

    if (this.run.hp <= 0) {
      this.gameOver = true;
      this.explode(this.ship.x, this.ship.y, 40, [0xe3242b, 0xf2f2f2, 0xff8830]);
      this.ship.setVisible(false);
      this.ship.body.stop();

      // wreck penalty: 30% of credits as salvage fee — everything else is kept
      const penalty = Math.round(this.run.credits * 0.3);
      this.run.credits -= penalty;

      this.time.delayedCall(1000, () =>
        this.scene.start('End', {
          penalty, credits: this.run.credits, level: this.run.level
        })
      );
    }
  }

  levelUp() {
    this.run.level++;
    this.run.broken = 0;
    this.run.hp = Math.min(shipStats(this.run).maxHp, this.run.hp + 1);
    Sfx.levelup();

    const banner = this.add.text(this.scale.width / 2, this.scale.height / 2 - 60,
      'LEVEL ' + this.run.level + ' — ' + levelName(this.run.level), {
        fontFamily: 'monospace', fontSize: '36px', color: '#e3242b', fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(25);
    this.tweens.add({
      targets: banner, alpha: 0, y: banner.y - 40,
      duration: 1600, ease: 'Cubic.easeIn',
      onComplete: () => banner.destroy()
    });
  }

  tryFire(time) {
    const st = weaponStats(this.run.weapons[this.run.active]);
    if (time < this.lastShot) return;
    this.lastShot = time + st.fireRate;

    const dmgMult = shipStats(this.run).dmgMult;

    for (let i = 0; i < st.count; i++) {
      const off = (i - (st.count - 1) / 2) * st.spread + Phaser.Math.FloatBetween(-0.02, 0.02);
      const ang = this.ship.rotation + off;
      const b = this.bullets.create(
        this.ship.x + Math.cos(ang) * 24,
        this.ship.y + Math.sin(ang) * 24,
        st.bulletKey
      );
      b.setTint(st.rarity.color).setRotation(ang).setDepth(4);
      b.dmg = st.damage * dmgMult;
      this.physics.velocityFromRotation(ang, st.bulletSpeed, b.body.velocity);
      this.time.delayedCall(1100, () => { if (b.active) b.destroy(); });
    }
    Sfx.shoot();
  }

  // ---------- fx helpers ----------

  explode(x, y, quantity, tints) {
    this.add.particles(x, y, 'pixel', {
      speed: { min: 60, max: 220 },
      lifespan: 450,
      quantity,
      scale: { start: 2, end: 0 },
      tint: tints,
      emitting: false
    }).explode();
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

    // movement
    const speed = shipStats(this.run).speed;
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;
    const moving = left || right || up || down;
    this.ship.setVelocity((right - left) * speed, (down - up) * speed);
    this.ship.body.velocity.normalize().scale(speed * (moving ? 1 : 0));

    // thruster exhaust from the tail
    if (moving) {
      this.thruster.emitParticleAt(
        this.ship.x - Math.cos(this.ship.rotation) * 18,
        this.ship.y - Math.sin(this.ship.rotation) * 18
      );
    }

    // aim at mouse — recompute world point every frame so scaling/letterboxing
    // never desyncs the crosshair from the ship's actual aim
    const p = this.input.activePointer;
    p.updateWorldPoint(this.cameras.main);
    this.ship.rotation = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);

    // fire
    if (p.isDown) this.tryFire(time);

    // enemy AI: chase the player, take potshots
    this.enemies.getChildren().forEach(e => {
      if (!e.active) return;
      const ang = Phaser.Math.Angle.Between(e.x, e.y, this.ship.x, this.ship.y);
      e.rotation = ang;
      const spd = Math.min(70 + this.run.level * 6, 160);
      this.physics.velocityFromRotation(ang, spd, e.body.velocity);
      if (time > e.nextShot) {
        e.nextShot = time + Phaser.Math.Between(1400, 2400);
        const b = this.enemyBullets.create(
          e.x + Math.cos(ang) * 22, e.y + Math.sin(ang) * 22, 'b_pistol'
        );
        b.setTint(0xe3242b).setRotation(ang).setDepth(4);
        this.physics.velocityFromRotation(ang, 320, b.body.velocity);
        this.time.delayedCall(2200, () => { if (b.active) b.destroy(); });
      }
    });

    // asteroids wrap around the screen
    this.asteroids.getChildren().forEach(a => this.physics.world.wrap(a, 50));
  }
}
