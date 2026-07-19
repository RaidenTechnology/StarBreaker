// SettingsScene — options overlay. Opened from the Menu or in-game (O key).
// More options land here later; audio toggles persist via localStorage.

class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  init(data) {
    this.from = data.from || 'Game';
  }

  create() {
    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.9).setInteractive();

    this.add.text(w / 2, h / 2 - 130, 'SETTINGS', {
      fontFamily: 'monospace', fontSize: '30px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);

    this.sfxRow = this.makeRow(h / 2 - 50, () => {
      Sfx.toggleSfx();
      Sfx.blip();   // audible only when turning ON — instant feedback
      this.updateRows();
    });
    this.musicRow = this.makeRow(h / 2 - 0, () => {
      Sfx.toggleMusic();
      this.updateRows();
    });
    this.shakeRow = this.makeRow(h / 2 + 50, () => {
      Sfx.toggleShake();
      this.updateRows();
    });

    this.add.text(w / 2, h / 2 + 110, '[ CLOSE ]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true })
      .on('pointerup', () => this.close());

    this.input.keyboard.on('keydown-O', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.updateRows();
  }

  makeRow(y, onToggle) {
    const w = this.scale.width;
    const rect = this.add.rectangle(w / 2, y, 340, 46, 0x111111)
      .setStrokeStyle(1, 0x666666)
      .setInteractive({ useHandCursor: true });
    const label = this.add.text(w / 2, y, '', {
      fontFamily: 'monospace', fontSize: '17px', color: '#f2f2f2'
    }).setOrigin(0.5);
    rect.on('pointerdown', onToggle);
    return { rect, label };
  }

  updateRows() {
    this.sfxRow.label.setText('SOUND FX:  ' + (Sfx.sfxOn ? 'ON' : 'OFF'))
      .setColor(Sfx.sfxOn ? '#58d858' : '#888888');
    this.sfxRow.rect.setStrokeStyle(1, Sfx.sfxOn ? 0x58d858 : 0x666666);
    this.musicRow.label.setText('MUSIC:     ' + (Sfx.musicOn ? 'ON' : 'OFF'))
      .setColor(Sfx.musicOn ? '#58d858' : '#888888');
    this.musicRow.rect.setStrokeStyle(1, Sfx.musicOn ? 0x58d858 : 0x666666);
    this.shakeRow.label.setText('SCREEN SHAKE:  ' + (Sfx.shakeOn ? 'ON' : 'OFF'))
      .setColor(Sfx.shakeOn ? '#58d858' : '#888888');
    this.shakeRow.rect.setStrokeStyle(1, Sfx.shakeOn ? 0x58d858 : 0x666666);
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume(this.from);
  }
}
