// CraftScene — the FABRICATOR overlay [X].
//
// Materials on top (what you have, and where each one comes from), recipes
// below. A recipe you cannot afford still shows its full cost with the
// missing amounts in red, so the screen doubles as a to-do list telling you
// which activity to go and do next.
class CraftScene extends Phaser.Scene {
  constructor() {
    super('Craft');
  }

  create() {
    this.run = this.registry.get('run');
    if (!this.run.mats) this.run.mats = {};

    const w = this.scale.width, h = this.scale.height;
    this.ox = Math.round((w - 960) / 2);

    this.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.93).setInteractive();
    this.add.text(w / 2, 24, 'FABRICATOR', {
      fontFamily: 'monospace', fontSize: '26px', color: '#58d858', fontStyle: 'bold'
    }).setOrigin(0.5);

    const close = this.add.text(w - 30, 24, '[X]', {
      fontFamily: 'monospace', fontSize: '18px', color: '#e3242b', fontStyle: 'bold'
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on('pointerup', () => this.close());
    this.input.keyboard.on('keydown-X', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());

    this.dynObjs = [];
    this.refresh();
  }

  refresh() {
    this.dynObjs.forEach(o => o.destroy());
    this.dynObjs = [];
    const D = o => { this.dynObjs.push(o); return o; };
    const w = this.scale.width;

    // ---- material bar
    MAT_KEYS.forEach((key, i) => {
      const x = this.ox + 120 + i * 180;
      const m = MATERIALS[key];
      D(this.add.rectangle(x, 74, 168, 44, 0x111111).setStrokeStyle(1, 0x444444));
      D(this.add.text(x, 64, m.name + '  ' + matCount(this.run, key), {
        fontFamily: 'monospace', fontSize: '13px', color: m.css, fontStyle: 'bold'
      }).setOrigin(0.5));
      D(this.add.text(x, 82, 'from ' + m.from, {
        fontFamily: 'monospace', fontSize: '9px', color: '#666666'
      }).setOrigin(0.5));
    });

    // ---- recipes, two columns
    RECIPES.forEach((r, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = this.ox + 250 + col * 460;
      const y = 130 + row * 78;
      const ok = canCraft(this.run, r);

      const card = D(this.add.rectangle(x, y + 26, 440, 68, ok ? 0x101810 : 0x101010)
        .setStrokeStyle(2, ok ? 0x58d858 : 0x444444, ok ? 1 : 0.5));
      if (ok) {
        card.setInteractive({ useHandCursor: true });
        card.on('pointerover', () => card.setFillStyle(0x182418));
        card.on('pointerout', () => card.setFillStyle(0x101810));
        card.on('pointerup', () => this.craft(r));
      }

      D(this.add.text(x - 205, y + 10, r.name, {
        fontFamily: 'monospace', fontSize: '14px',
        color: ok ? r.css : '#666666', fontStyle: 'bold'
      }).setOrigin(0, 0.5));
      D(this.add.text(x - 205, y + 28, r.desc, {
        fontFamily: 'monospace', fontSize: '10px', color: ok ? '#cccccc' : '#666666'
      }).setOrigin(0, 0.5));

      // cost line — each ingredient turns red only when THAT one is short,
      // which is what tells you where to go next
      const costLine = Object.keys(r.cost).map(k => {
        const have = matCount(this.run, k), need = r.cost[k];
        return { text: need + ' ' + MATERIALS[k].name, short: have < need };
      });
      let cx = x - 205;
      costLine.forEach((c, k) => {
        const t = D(this.add.text(cx, y + 46, c.text + (k < costLine.length - 1 ? '  ·  ' : ''), {
          fontFamily: 'monospace', fontSize: '10px',
          color: c.short ? '#e3242b' : '#58d858'
        }).setOrigin(0, 0.5));
        cx += t.width;
      });

      D(this.add.text(x + 205, y + 26, ok ? '[ CRAFT ]' : 'SHORT', {
        fontFamily: 'monospace', fontSize: '12px',
        color: ok ? '#58d858' : '#555555', fontStyle: 'bold'
      }).setOrigin(1, 0.5));
    });

    D(this.add.text(w / 2, this.scale.height - 18,
      'materials drop from the activity that earns them — mix them to build', {
      fontFamily: 'monospace', fontSize: '10px', color: '#555555'
    }).setOrigin(0.5));
  }

  say(msg, css) {
    const t = this.add.text(this.scale.width / 2, this.scale.height - 44, msg, {
      fontFamily: 'monospace', fontSize: '14px', color: css || '#58d858', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(9);
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 20, duration: 1600,
      onComplete: () => t.destroy() });
  }

  craft(r) {
    if (!canCraft(this.run, r)) { Sfx.denied(); return; }
    const gs = this.scene.get('Game');
    const max = shipStats(this.run).maxHp;

    if (r.id === 'repair') {
      if (this.run.hp >= max) { this.say('HULL ALREADY FULL', '#e3242b'); return; }
      this.run.hp = Math.min(max, this.run.hp + Math.round(max * 0.5));
      this.say('HULL REPAIRED');

    } else if (r.id === 'shield') {
      if (gs) { gs.forcefieldUp = true; gs.nextForcefield = gs.time.now + 6000; }
      this.say('FORCEFIELD UP', '#35e0d0');

    } else if (r.id === 'overcharge') {
      this.run.buffUntil = Date.now() + CRAFT_BUFF_MS;
      this.say('OVERCHARGED — +50% DAMAGE 30s', '#e3242b');

    } else if (r.id === 'catalyst') {
      const wpn = this.run.weapons[this.run.active];
      if (!wpn) { this.say('NO SLOT WEAPON EQUIPPED', '#e3242b'); return; }
      if (wpn.rarity >= maxRarity(this.run)) {
        this.say('UNLOCK THE NEXT TIER IN THE SKILL TREE', '#e3242b');
        return;
      }
      wpn.rarity++;
      checkEvolutions(this.run);
      this.say(RARITIES[wpn.rarity].name + ' ' + WEAPON_TYPES[wpn.type].name,
        RARITIES[wpn.rarity].css);

    } else if (r.id === 'hullplate') {
      this.run.bonusHp = (this.run.bonusHp || 0) + 25;
      this.run.hp += 25;
      this.say('+25 MAX HULL', '#4a9df8');

    } else if (r.id === 'siphon') {
      this.run.voidCredits = (this.run.voidCredits || 0) + 40;
      this.say('+40 VOID CREDITS', '#a85cf0');

    } else if (r.id === 'stone') {
      const wpn = this.run.weapons[this.run.active];
      const key = RNG.pick(stoneReforges());
      if (wpn) wpn.mod = key;
      else if (voidWeaponChosen(this.run)) this.run.voidMod = key;
      else { this.say('NO WEAPON EQUIPPED', '#e3242b'); return; }
      this.say(REFORGES[key].name + ' — ' + REFORGES[key].desc, '#d0b0f0');
    }

    payCraft(this.run, r);
    Sfx.levelup();
    if (gs) {
      this.run.hp = Math.min(this.run.hp, shipStats(this.run).maxHp);
      if (gs.updateHud) gs.updateHud();
    }
    saveRun(this.run);
    this.refresh();
  }

  close() {
    Sfx.blip();
    this.scene.stop();
    this.scene.resume('Game');
  }
}
