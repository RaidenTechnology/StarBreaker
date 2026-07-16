// EndingScene — THE STARBREAKER is dead. The pilot flies home to Earth,
// steps out of the ship and walks off with their family. All procedural.

class EndingScene extends Phaser.Scene {
  constructor() {
    super('Ending');
  }

  // tiny pixel person: body + head, returned as a container
  makePerson(x, y, h, color) {
    const c = this.add.container(x, y);
    c.add(this.add.rectangle(0, 0, Math.round(h * 0.45), h, color).setOrigin(0.5, 1));
    c.add(this.add.circle(0, -h, Math.round(h * 0.3), 0xf2d5b0));
    c.setDepth(6);
    return c;
  }

  create() {
    const w = this.scale.width, h = this.scale.height;
    const cx = w / 2;
    const run = this.registry.get('run');
    const shipTex = run ? 'ship_' + run.shipType + run.shipTier : 'ship_falcon0';

    // ---- phase 1: falling home through space ----
    for (let i = 0; i < 80; i++) {
      this.add.image(Phaser.Math.Between(0, w), Phaser.Math.Between(0, h), 'pixel')
        .setAlpha(Phaser.Math.FloatBetween(0.1, 0.7));
    }
    const earth = this.add.circle(cx, h + 400, 420, 0x2e6b4f).setDepth(2);
    this.add.circle(cx - 120, h + 320, 90, 0x3a86c8).setDepth(3).setAlpha(0.9);
    const ship1 = this.add.image(cx, 90, shipTex).setScale(2).setAngle(90).setDepth(5);

    const t1 = this.add.text(cx, 60, 'the war is over — setting course for home', {
      fontFamily: 'monospace', fontSize: '15px', color: '#aaaaaa'
    }).setOrigin(0.5).setDepth(10);

    this.tweens.add({ targets: earth, y: h + 60, duration: 4000, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: ship1, y: h - 240, duration: 4000, ease: 'Sine.easeIn' });

    // ---- phase 2: landing ----
    this.time.delayedCall(4300, () => {
      this.cameras.main.flash(500, 255, 255, 255);
      t1.destroy(); ship1.destroy(); earth.destroy();

      this.add.rectangle(cx, h - 40, w, 80, 0x2e5b3f).setDepth(3);       // grass
      this.add.rectangle(cx, h - 84, w, 12, 0x24462f).setDepth(3);
      // little house on the right
      this.add.rectangle(w - 170, h - 130, 120, 80, 0x6a5a4a).setDepth(4);
      this.add.triangle(w - 170, h - 186, 0, 32, 60, 0, 120, 32, 0x8a4a3a).setDepth(4);
      this.add.rectangle(w - 196, h - 112, 26, 44, 0x3a2a1a).setDepth(5); // door
      this.add.rectangle(w - 140, h - 130, 24, 20, 0xf5e08a).setDepth(5); // lit window

      // retro-rocket landing: nose UP (texture points right → -90), tail-down
      // descent on a plume of thrust, settling upright on the grass
      const ship2 = this.add.image(200, -80, shipTex).setScale(2).setAngle(-78).setDepth(5);
      const plume = this.add.particles(0, 0, 'pixel', {
        follow: ship2, followOffset: { x: 0, y: 44 },
        speed: { min: 40, max: 110 }, angle: { min: 70, max: 110 },
        lifespan: 380, scale: { start: 1.8, end: 0 },
        tint: [0xff8830, 0xf5c542], quantity: 2
      }).setDepth(4);
      this.tweens.add({
        targets: ship2, y: h - 126, angle: -90,
        duration: 2600, ease: 'Cubic.easeOut',
        onComplete: () => {
          plume.destroy();
          this.add.particles(200, h - 92, 'pixel', {
            speed: { min: 30, max: 90 }, lifespan: 600, quantity: 18,
            tint: [0x9a9a9a, 0x6a5a4a], emitting: false
          }).explode();

          // ---- phase 3: reunion ----
          const pilot = this.makePerson(230, h - 88, 26, 0xe3242b);
          const parent = this.makePerson(w - 260, h - 88, 28, 0x4a9df8);
          const kid = this.makePerson(w - 230, h - 88, 18, 0x58d858);
          this.tweens.add({ targets: pilot, x: cx - 24, duration: 2200 });
          this.tweens.add({ targets: parent, x: cx + 34, duration: 2200 });
          this.tweens.add({ targets: kid, x: cx + 62, duration: 2200 });

          this.time.delayedCall(2400, () => {
            // a heart over the reunion
            const hx = cx + 16, hy = h - 150;
            const heart = this.add.container(hx, hy, [
              this.add.circle(-5, -4, 6, 0xe3242b),
              this.add.circle(5, -4, 6, 0xe3242b),
              this.add.triangle(0, 4, -10, -2, 10, -2, 0, 12, 0xe3242b)
            ]).setDepth(8).setScale(0);
            this.tweens.add({ targets: heart, scale: 1.4, duration: 500, ease: 'Back.easeOut' });
            this.tweens.add({ targets: heart, y: hy - 24, alpha: 0, delay: 1400, duration: 1200 });
            Sfx.levelup();

            // walk home together
            this.time.delayedCall(1800, () => {
              [pilot, parent, kid].forEach((p, i) => {
                this.tweens.add({ targets: p, x: w - 240 + i * 26, duration: 2600, ease: 'Sine.easeInOut' });
              });
              this.time.delayedCall(2800, () => {
                this.cameras.main.fadeOut(1200, 0, 0, 0);
                this.time.delayedCall(1400, () => this.showCredits());
              });
            });
          });
        }
      });
    });
  }

  // ---- phase 4: congratulations ----
  showCredits() {
    const w = this.scale.width, h = this.scale.height;
    this.children.removeAll();
    this.cameras.main.fadeIn(600);
    for (let i = 0; i < 60; i++) {
      this.add.image(Phaser.Math.Between(0, w), Phaser.Math.Between(0, h), 'pixel')
        .setAlpha(Phaser.Math.FloatBetween(0.1, 0.5));
    }
    this.add.text(w / 2, h / 2 - 90, 'CONGRATULATIONS', {
      fontFamily: 'monospace', fontSize: '46px', color: '#f5c542', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, h / 2 - 44, 'you beat the game — THE STARBREAKER is no more', {
      fontFamily: 'monospace', fontSize: '16px', color: '#f2f2f2'
    }).setOrigin(0.5);
    this.add.text(w / 2, h / 2 - 16, 'the pilot is finally home', {
      fontFamily: 'monospace', fontSize: '13px', color: '#888888'
    }).setOrigin(0.5);
    this.add.text(w / 2, h / 2 + 30, 'a Raiden Technology game', {
      fontFamily: 'monospace', fontSize: '13px', color: '#e3242b'
    }).setOrigin(0.5);

    const again = this.add.text(w / 2, h / 2 + 90, '[ PLAY AGAIN ]', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: again, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
    again.on('pointerdown', () => {
      Sfx.blip();
      try { sessionStorage.removeItem('sb_run'); } catch (e) {}
      this.registry.set('run', null);
      this.registry.set('shopOffers', null);
      this.scene.start('Game', { fresh: true });
    });
  }
}
