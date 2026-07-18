// PetScene — Pet Bay overlay (E key). Buy robot pets, deploy one at a time,
// and level them up (faster movement, harder hits, stronger heals).
// Owned pets grant their passive bonus even while recalled.

class PetScene extends Phaser.Scene {
  constructor() {
    super('Pets');
  }

  create() {
    this.run = this.registry.get('run');
    if (!this.run.ownedPets) this.run.ownedPets = [];        // runs older than pets
    if (this.run.activePet === undefined) this.run.activePet = null;
    if (!this.run.petLv) this.run.petLv = {};

    const w = this.scale.width, h = this.scale.height;

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.92).setInteractive();

    this.add.text(w / 2, 26, 'PET BAY', {
      fontFamily: 'monospace', fontSize: '24px', color: '#f2f2f2', fontStyle: 'bold'
    }).setOrigin(0.5);
    this.add.text(w / 2, 50, 'one deployed at a time · owned pets give passive bonuses · [E]/[ESC] close', {
      fontFamily: 'monospace', fontSize: '11px', color: '#555555'
    }).setOrigin(0.5);

    this.creditsText = this.add.text(w - 64, 18, '', {
      fontFamily: 'monospace', fontSize: '17px', color: '#f5c542'
    }).setOrigin(1, 0);

    // visible ✕ — in fullscreen ESC exits the browser instead of the overlay
    const xBtn = this.add.rectangle(w - 26, 24, 32, 32, 0x1d1111)
      .setStrokeStyle(2, 0xe3242b).setDepth(30)
      .setInteractive({ useHandCursor: true });
    this.add.text(w - 26, 24, 'X', {
      fontFamily: 'monospace', fontSize: '17px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(31);
    xBtn.on('pointerup', () => this.close());

    this.dynObjs = [];

    this.input.keyboard.on('keydown-E', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.refresh();
  }

  pick(key) {
    const owned = this.run.ownedPets.includes(key);
    if (owned) {
      // toggle deploy / recall
      this.run.activePet = this.run.activePet === key ? null : key;
      Sfx.blip();
    } else {
      const price = PETS[key].price;
      if (this.run.credits < price) { this.denyFx(); return; }
      this.run.credits -= price;
      this.run.ownedPets.push(key);
      this.run.activePet = key;
      Sfx.buy();
    }
    this.refresh();
  }

  // n = fast-upgrade count; MAX passes 9999 and buys until credits run out
  upgrade(key, n) {
    let bought = 0;
    for (let i = 0; i < (n || 1); i++) {
      const lv = petLevel(this.run, key);
      const cost = petLvPrice(lv);
      if (this.run.credits < cost) break;
      this.run.credits -= cost;
      this.run.petLv[key] = lv + 1;
      bought++;
    }
    if (!bought) { this.denyFx(); return; }
    Sfx.levelup();
    this.refresh();
  }

  denyFx() {
    Sfx.denied();
    this.tweens.add({ targets: this.creditsText, alpha: 0.2, duration: 90, yoyo: true, repeat: 2 });
  }

  refresh() {
    this.creditsText.setText('CR ' + fmtCr(this.run.credits));
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };

    // grid was authored for 960 wide — center it on wider (mobile) screens
    // void-only pets (dragon) hide until bought in the void bazaar [V]
    const ox = Math.round((this.scale.width - 960) / 2);
    Object.keys(PETS).filter(k =>
      !PETS[k].voidOnly || this.run.ownedPets.includes(k)
    ).forEach((key, i) => {
      const p = PETS[key];
      const x = ox + 130 + (i % 4) * 235, y = 175 + Math.floor(i / 4) * 220;
      const owned = this.run.ownedPets.includes(key);
      const active = this.run.activePet === key;
      const lv = petLevel(this.run, key);

      const css = '#' + p.color.toString(16).padStart(6, '0');
      const card = D(this.add.rectangle(x, y, 215, 200,
        active ? 0x1e1e1e : 0x111111)
        .setStrokeStyle(active ? 3 : 1, p.color, active ? 1 : 0.7)
        .setInteractive({ useHandCursor: true }));
      card.on('pointerdown', () => this.pick(key));

      // dragon card shows its real AI art (own colors, no tint)
      if (key === 'dragon' && this.textures.exists('void_dragon_art')) {
        D(this.add.image(x, y - 60, 'void_dragon_art').setScale(0.13));
      } else {
        D(this.add.image(x, y - 60, 'pet_' + key).setTint(p.color).setScale(2.6));
      }
      D(this.add.text(x, y - 24, p.name + (owned ? '  LV' + lv : ''), {
        fontFamily: 'monospace', fontSize: '13px', color: css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, y + 2, p.desc, {
        fontFamily: 'monospace', fontSize: '10px', color: '#cccccc',
        wordWrap: { width: 195 }, align: 'center'
      }).setOrigin(0.5));

      D(this.add.text(x, y + 32,
        active ? 'DEPLOYED — click to recall'
              : owned ? 'CLICK TO DEPLOY'
              : 'CR ' + fmtCr(p.price), {
          fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold',
          color: active ? '#58d858' : owned ? '#f2f2f2' : '#f5c542'
        }).setOrigin(0.5));

      // level-up + MAX fast-upgrade buttons (owned pets only)
      if (owned) {
        const upBtn = D(this.add.rectangle(x - 27, y + 68, 135, 26, 0x1a1024)
          .setStrokeStyle(1, 0xa85cf0)
          .setInteractive({ useHandCursor: true }));
        upBtn.on('pointerdown', (ptr, lx, ly, event) => {
          event.stopPropagation();
          this.upgrade(key);
        });
        D(this.add.text(x - 27, y + 68, 'LV' + lv + '→' + (lv + 1) + ' CR ' + fmtCr(petLvPrice(lv)), {
          fontFamily: 'monospace', fontSize: '10px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
        const maxBtn = D(this.add.rectangle(x + 70, y + 68, 50, 26, 0x181818)
          .setStrokeStyle(1, 0xa85cf0, 0.7)
          .setInteractive({ useHandCursor: true }));
        maxBtn.on('pointerdown', (ptr, lx, ly, event) => {
          event.stopPropagation();
          this.upgrade(key, Infinity);
        });
        D(this.add.text(x + 70, y + 68, 'MAX', {
          fontFamily: 'monospace', fontSize: '11px', color: '#a85cf0', fontStyle: 'bold'
        }).setOrigin(0.5));
      }
    });
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
