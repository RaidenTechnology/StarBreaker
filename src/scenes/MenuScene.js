class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const cx = this.scale.width / 2, cy = this.scale.height / 2;

    // starfield backdrop
    for (let i = 0; i < 70; i++) {
      this.add.image(
        Phaser.Math.Between(0, this.scale.width),
        Phaser.Math.Between(0, this.scale.height),
        'pixel'
      ).setAlpha(Phaser.Math.FloatBetween(0.1, 0.7));
    }

    this.add.text(cx, cy - 100, 'STAR BREAKER', {
      fontFamily: 'monospace', fontSize: '56px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.add.text(cx, cy - 44, 'a Raiden Technology game', {
      fontFamily: 'monospace', fontSize: '16px', color: '#e3242b'
    }).setOrigin(0.5);

    // dev presets: jump straight in, fully kitted
    // ?test29 = floor 29 VERY EASY · ?testinf = floor 29 NIGHTMARE (INFERNAL kapısı)
    const params = new URLSearchParams(location.search);
    if (params.has('test29') || params.has('testinf')) {
      this.registry.set('run', debugRunAt(29, params.has('testinf') ? 5 : 0));
      this.scene.start('Game', { fresh: false });
      return;
    }

    // an F5 mid-run leaves a sessionStorage save — offer to continue it.
    // Closing the tab wipes the save: every new visit starts from zero.
    const saved = loadRun();

    const start = this.add.text(cx, cy + 40, saved ? '[ CONTINUE ]' : '[ LAUNCH ]', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tweens.add({
      targets: start, alpha: 0.3, duration: 600, yoyo: true, repeat: -1
    });

    start.on('pointerdown', () => {
      Sfx.unlock();
      Sfx.blip();
      if (saved) {
        this.registry.set('run', saved);
        this.scene.start('Game', { fresh: false });
      } else {
        this.scene.start('Game', { fresh: true });
      }
    });

    if (saved) {
      const fresh = this.add.text(cx, cy + 72, '[ NEW RUN ]', {
        fontFamily: 'monospace', fontSize: '14px', color: '#888888'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      fresh.on('pointerdown', () => {
        Sfx.unlock();
        Sfx.blip();
        try { sessionStorage.removeItem('sb_run'); } catch (e) {}
        this.scene.start('Game', { fresh: true });
      });
    }

    const settings = this.add.text(cx, cy + 95, '[ SETTINGS ]', {
      fontFamily: 'monospace', fontSize: '16px', color: '#888888'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    settings.on('pointerdown', () => {
      Sfx.unlock();
      Sfx.blip();
      this.scene.launch('Settings', { from: 'Menu' });
      this.scene.pause();
    });

    this.add.text(cx, this.scale.height - 46, 'Break asteroids · dodge pirates · buy, sell & upgrade · climb from meteoroid to star', {
      fontFamily: 'monospace', fontSize: '13px', color: '#888888'
    }).setOrigin(0.5);

    this.add.text(cx, this.scale.height - 24, 'WASD move · mouse aim + shoot · 1/2/3 weapons · B shop · T skills · O options · ESC pause', {
      fontFamily: 'monospace', fontSize: '13px', color: '#555555'
    }).setOrigin(0.5);
  }
}
