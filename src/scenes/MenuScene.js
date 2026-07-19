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

    // The parked run now lives in localStorage: closing the tab no longer
    // throws the climb away, so CONTINUE is the normal way back in.
    const saved = loadRun();
    const meta = loadMeta();

    const start = this.add.text(cx, cy + 20, saved ? '[ CONTINUE ]' : '[ LAUNCH ]', {
      fontFamily: 'monospace', fontSize: '26px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tweens.add({
      targets: start, alpha: 0.3, duration: 600, yoyo: true, repeat: -1
    });

    if (saved) {
      this.add.text(cx, cy + 42,
        'floor ' + (saved.level || 1) + ' · ' + diffName(saved.difficulty || 0)
        + ' · CR ' + fmtCr(saved.credits || 0), {
        fontFamily: 'monospace', fontSize: '12px', color: '#888888'
      }).setOrigin(0.5);
    }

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

    // ---------- TODAY'S EXPEDITION ----------
    const done = dailyDone();
    const res = dailyResult();
    const daily = this.add.text(cx, cy + 72,
      done ? '[ EXPEDITION LOGGED ]' : "[ TODAY'S EXPEDITION ]", {
        fontFamily: 'monospace', fontSize: '19px',
        color: done ? '#555555' : '#5cf0e0', fontStyle: 'bold'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const mods = dailyModifiers(todayKey());
    this.add.text(cx, cy + 93,
      done
        ? 'floor ' + res.floor + ' · +' + res.cores + ' core' + (res.cores === 1 ? '' : 's')
          + ' — next seed at 00:00 UTC'
        : 'one life · one seed · ' + WEAPON_TYPES[mods.wpn].name + ' · '
          + mods.eventName + ' · ' + SECTORS[mods.sector].name, {
      fontFamily: 'monospace', fontSize: '11px', color: done ? '#555555' : '#888888'
    }).setOrigin(0.5);

    if (!done) {
      this.tweens.add({ targets: daily, alpha: 0.45, duration: 900, yoyo: true, repeat: -1 });
      daily.on('pointerdown', () => {
        Sfx.unlock();
        Sfx.blip();
        // a half-finished expedition (tab closed mid-run) resumes; the day
        // is only spent once finishDaily banks it
        const parked = loadRun(true);
        this.registry.set('run', parked || newDailyRun());
        this.scene.start('Game', { fresh: false });
      });
    }

    // ---------- forge + new run ----------
    const forge = this.add.text(cx - 90, cy + 122, '[ CORE FORGE ◈ ' + meta.cores + ' ]', {
      fontFamily: 'monospace', fontSize: '14px', color: meta.cores > 0 ? '#5cf0e0' : '#888888'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    forge.on('pointerdown', () => {
      Sfx.unlock();
      Sfx.blip();
      this.scene.start('Core');
    });

    if (saved) {
      const fresh = this.add.text(cx + 90, cy + 122, '[ NEW RUN ]', {
        fontFamily: 'monospace', fontSize: '14px', color: '#888888'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      // wiping a real climb deserves a second tap, not a stray click
      let armed = false;
      fresh.on('pointerdown', () => {
        Sfx.unlock();
        Sfx.blip();
        if (!armed) {
          armed = true;
          fresh.setText('[ ERASE RUN? ]').setColor('#e3242b');
          this.time.delayedCall(2500, () => {
            if (armed && fresh.scene) { armed = false; fresh.setText('[ NEW RUN ]').setColor('#888888'); }
          });
          return;
        }
        clearRun(false);
        this.scene.start('Game', { fresh: true });
      });
    }

    // personal records — the reason the save now persists
    if (meta.records.bestFloor) {
      this.add.text(cx, cy + 148,
        'best: floor ' + meta.records.bestFloor + ' on ' + diffName(meta.records.bestDiff || 0)
        + '  ·  ' + fmtCr(meta.records.kills || 0) + ' pirates  ·  ' + (meta.records.runs || 0) + ' runs'
        + (meta.records.won ? '  ·  ★ STARBREAKER FELLED' : ''), {
        fontFamily: 'monospace', fontSize: '11px', color: '#555555'
      }).setOrigin(0.5);
    }

    const settings = this.add.text(cx, cy + 172, '[ SETTINGS ]', {
      fontFamily: 'monospace', fontSize: '15px', color: '#888888'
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

    this.add.text(cx, this.scale.height - 24, 'WASD move · mouse aim · 1/2/3 weapons · B shop · G armoury · T skills · O options · ESC pause', {
      fontFamily: 'monospace', fontSize: '13px', color: '#555555'
    }).setOrigin(0.5);
  }
}
