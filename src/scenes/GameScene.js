// GameScene — space mining combat:
// ship aims at mouse, shoots asteroids, earns credits, levels up through
// ever-bigger space rocks. B opens the supply station (shop).

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    if (data.fresh || !this.registry.get('run')) {
      this.registry.set('run', newRun());
    } else {
      // relaunch after a wreck: hull repaired, weapons & level kept
      const run = this.registry.get('run');
      if (run.hp <= 0) run.hp = shipStats(run.shipTier).maxHp;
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
      this.scale.width / 2, this.scale.height / 2, 'ship' + this.run.shipTier
    );
    this.ship.setCollideWorldBounds(true).setDepth(5);

    // groups
    this.bullets = this.physics.add.group();
    this.asteroids = this.physics.add.group();

    this.physics.add.overlap(this.bullets, this.asteroids, (b, a) => this.hitAsteroid(b, a));
    this.physics.add.overlap(this.ship, this.asteroids, (s, a) => this.hitShip(a));

    for (let i = 0; i < 4; i++) this.spawnAsteroid();
    this.time.addEvent({
      delay: 900, loop: true,
      callback: () => {
        if (!this.gameOver && this.asteroids.countActive(true) < 4 + this.run.level) {
          this.spawnAsteroid();
        }
      }
    });

    // input
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');
    this.input.keyboard.on('keydown-ONE', () => this.selectSlot(0));
    this.input.keyboard.on('keydown-TWO', () => this.selectSlot(1));
    this.input.keyboard.on('keydown-THREE', () => this.selectSlot(2));
    this.input.keyboard.on('keydown-B', () => this.openShop());
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());

    this.buildHud();

    // back from shop: hull may have been upgraded
    this.events.on('resume', () => {
      this.run = this.registry.get('run');
      this.ship.setTexture('ship' + this.run.shipTier);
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

    this.add.text(16, h - 70, '[B] SHOP', {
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
    const ms = shipStats(this.run.shipTier);

    this.creditsText.setText('CR ' + this.run.credits);
    this.levelText.setText('LV ' + this.run.level + ' · ' + levelName(this.run.level));
    this.progFill.width = 160 * Math.min(1, this.run.broken / asteroidsNeeded(this.run.level));

    // hearts: full red = hp, dark = missing (max grows with ship tier)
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

  openShop() {
    if (this.gameOver || this.paused) return;
    Sfx.blip();
    this.scene.launch('Shop');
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

    // spawn at a random edge
    const side = Phaser.Math.Between(0, 3);
    let x, y;
    if (side === 0) { x = -40; y = Phaser.Math.Between(0, h); }
    else if (side === 1) { x = w + 40; y = Phaser.Math.Between(0, h); }
    else if (side === 2) { x = Phaser.Math.Between(0, w); y = -40; }
    else { x = Phaser.Math.Between(0, w); y = h + 40; }

    const sizeRand = Phaser.Math.FloatBetween(0.75, 1.3);
    const scale = (0.55 + lv * 0.18) * sizeRand;

    const a = this.asteroids.create(x, y, 'asteroid').setScale(scale).setDepth(3);
    a.hp = Math.max(1, Math.round((2 + lv * 2) * sizeRand));
    a.reward = a.hp * 4;
    a.setAngularVelocity(Phaser.Math.Between(-50, 50));

    // drift toward a random interior point
    const tx = Phaser.Math.Between(w * 0.2, w * 0.8);
    const ty = Phaser.Math.Between(h * 0.2, h * 0.8);
    const ang = Phaser.Math.Angle.Between(x, y, tx, ty);
    const speed = Phaser.Math.Between(40, 80) + lv * 6;
    this.physics.velocityFromRotation(ang, speed, a.body.velocity);
  }

  hitAsteroid(bullet, a) {
    if (!bullet.active || !a.active) return;
    bullet.destroy();
    a.hp -= bullet.dmg;
    a.setTintFill(0xffffff);
    this.time.delayedCall(50, () => { if (a.active) a.clearTint(); });

    if (a.hp <= 0) {
      const reward = a.reward;
      this.run.credits += reward;
      this.run.broken++;

      this.explode(a.x, a.y, Math.round(10 + a.scale * 10), [0x9a9a9a, 0xf2f2f2]);
      this.popup(a.x, a.y, '+' + reward, '#f5c542');
      a.destroy();
      Sfx.explode();

      if (this.run.broken >= asteroidsNeeded(this.run.level)) this.levelUp();
      this.updateHud();
    }
  }

  levelUp() {
    this.run.level++;
    this.run.broken = 0;
    this.run.hp = Math.min(shipStats(this.run.shipTier).maxHp, this.run.hp + 1);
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

  // ---------- ship ----------

  hitShip(a) {
    if (this.gameOver || !a.active) return;
    if (this.time.now < this.invulnUntil) return;

    this.explode(a.x, a.y, 8, [0x9a9a9a]);
    a.destroy();

    this.run.hp--;
    this.invulnUntil = this.time.now + 1400;
    Sfx.hit();
    this.tweens.add({ targets: this.ship, alpha: 0.2, duration: 120, yoyo: true, repeat: 5 });
    this.updateHud();

    if (this.run.hp <= 0) {
      this.gameOver = true;
      this.explode(this.ship.x, this.ship.y, 40, [0xe3242b, 0xf2f2f2, 0xff8830]);
      this.ship.setVisible(false);
      this.ship.body.stop();

      // wreck penalty: 30% of credits as salvage fee — weapons, ship & level are kept
      const penalty = Math.round(this.run.credits * 0.3);
      this.run.credits -= penalty;

      this.time.delayedCall(1000, () =>
        this.scene.start('End', {
          penalty, credits: this.run.credits, level: this.run.level
        })
      );
    }
  }

  tryFire(time) {
    const st = weaponStats(this.run.weapons[this.run.active]);
    if (time < this.lastShot) return;
    this.lastShot = time + st.fireRate;

    const dmgMult = shipStats(this.run.shipTier).dmgMult;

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
    const speed = shipStats(this.run.shipTier).speed;
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;
    this.ship.setVelocity((right - left) * speed, (down - up) * speed);
    this.ship.body.velocity.normalize().scale(speed * ((left || right || up || down) ? 1 : 0));

    // aim at mouse — recompute world point every frame so scaling/letterboxing
    // never desyncs the crosshair from the ship's actual aim
    const p = this.input.activePointer;
    p.updateWorldPoint(this.cameras.main);
    this.ship.rotation = Phaser.Math.Angle.Between(this.ship.x, this.ship.y, p.worldX, p.worldY);

    // fire
    if (p.isDown) this.tryFire(time);

    // asteroids wrap around the screen
    this.asteroids.getChildren().forEach(a => this.physics.world.wrap(a, 50));
  }
}
