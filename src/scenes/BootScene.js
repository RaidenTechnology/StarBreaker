// BootScene — loads assets and generates textures in code.
// All art is procedural/hand-coded = our own work (jam-safe, no AI assets).

class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const barW = 320, barH = 8;
    const cx = this.scale.width / 2, cy = this.scale.height / 2;
    this.add.rectangle(cx, cy, barW, barH, 0x333333);
    const fill = this.add.rectangle(cx - barW / 2, cy, 0, barH, 0xe3242b).setOrigin(0, 0.5);
    this.load.on('progress', v => { fill.width = barW * v; });

    // this.load.image('...', 'assets/...');  ← real asset files go here
  }

  create() {
    this.makeTextures();
    this.scale.refresh();   // embedded panes can misreport initial canvas bounds
    this.scene.start('Menu');
  }

  // Hulls point RIGHT so sprite.rotation == aim angle. 40x26 canvas.
  drawHull(g, typeKey, tier) {
    const c = RARITIES[tier].color;

    if (tier >= 2) {                                       // tail fins
      g.fillStyle(0xb0b0b0);
      g.fillTriangle(3, 5, 13, 5, 3, 0);
      g.fillTriangle(3, 21, 13, 21, 3, 26);
    }
    if (tier >= 4) {                                       // swept wings in tier color
      g.fillStyle(c);
      g.fillTriangle(8, 2, 20, 8, 8, 8);
      g.fillTriangle(8, 24, 20, 18, 8, 18);
    }

    if (typeKey === 'gorilla') {
      // heavy: broad slab body with a blunt nose
      g.fillStyle(0xd8d8d8).fillRect(2, 5, 26, 16);
      g.fillStyle(0xd8d8d8).fillTriangle(28, 5, 38, 13, 28, 21);
      g.fillStyle(0x8a8a8a).fillRect(2, 9, 12, 8);
      if (tier >= 1) g.fillStyle(c).fillRect(5, 11, 9, 4);
      g.fillStyle(c).fillTriangle(18, 9, 29, 13, 18, 17);
      g.fillStyle(0xff8830).fillRect(0, 8, 3, 4);
      g.fillStyle(0xff8830).fillRect(0, 14, 3, 4);
      if (tier === RARITIES.length - 1) {
        g.lineStyle(2, c, 0.9).strokeRect(2, 5, 26, 16);
      }
    } else if (typeKey === 'cheetah') {
      // fast: long slim dart
      g.fillStyle(0xd8d8d8).fillTriangle(0, 9, 40, 13, 0, 17);
      g.fillStyle(0x8a8a8a).fillTriangle(0, 11, 16, 13, 0, 15);
      if (tier >= 1) g.fillStyle(c).fillRect(4, 12, 10, 2);
      g.fillStyle(c).fillTriangle(16, 11, 28, 13, 16, 15);
      g.fillStyle(0xff8830).fillRect(0, 11, 3, 4);
      if (tier === RARITIES.length - 1) {
        g.lineStyle(2, c, 0.9).strokeTriangle(0, 9, 40, 13, 0, 17);
      }
    } else {
      // falcon: classic arrowhead
      g.fillStyle(0xd8d8d8).fillTriangle(2, 3, 38, 13, 2, 23);
      g.fillStyle(0x8a8a8a).fillTriangle(2, 7, 18, 13, 2, 19);
      if (tier >= 1) g.fillStyle(c).fillRect(5, 11, 9, 4);
      g.fillStyle(c).fillTriangle(14, 9, 27, 13, 14, 17);
      g.fillStyle(0xff8830).fillRect(0, 10, 4, 6);
      if (tier === RARITIES.length - 1) {
        g.lineStyle(2, c, 0.9).strokeTriangle(2, 3, 38, 13, 2, 23);
      }
    }
  }

  makeTextures() {
    const g = this.add.graphics();

    // ---- ships: every type × every rarity tier
    Object.keys(SHIP_TYPES).forEach(typeKey => {
      for (let tier = 0; tier < RARITIES.length; tier++) {
        this.drawHull(g, typeKey, tier);
        g.generateTexture('ship_' + typeKey + tier, 40, 26);
        g.clear();
      }
    });

    // ---- enemy: hostile angular hull, points right
    g.fillStyle(0x5a2222).fillTriangle(2, 3, 34, 13, 2, 23);
    g.fillStyle(0x3a1515).fillTriangle(2, 7, 16, 13, 2, 19);
    g.fillStyle(0xe3242b).fillTriangle(12, 9, 24, 13, 12, 17);
    g.fillStyle(0xe3242b);
    g.fillTriangle(4, 4, 12, 4, 4, 0);
    g.fillTriangle(4, 22, 12, 22, 4, 26);
    g.generateTexture('enemy', 36, 26);
    g.clear();

    // ---- bullets: one look per weapon type (white → tinted by rarity at fire time)
    g.fillStyle(0xffffff).fillRect(0, 0, 10, 4);           // pistol: classic bolt
    g.generateTexture('b_pistol', 10, 4);
    g.clear();

    g.fillStyle(0xffffff).fillRect(0, 0, 7, 3);            // smg: short round
    g.generateTexture('b_smg', 7, 3);
    g.clear();

    g.fillStyle(0xffffff).fillCircle(3, 3, 3);             // shotgun: pellet
    g.generateTexture('b_shotgun', 6, 6);
    g.clear();

    g.fillStyle(0xffffff, 0.5).fillRect(0, 0, 24, 5);      // railgun: long beam w/ hot core
    g.fillStyle(0xffffff).fillRect(0, 1, 24, 3);
    g.generateTexture('b_railgun', 24, 5);
    g.clear();

    // ---- weapon icons (white silhouettes → tinted by rarity). 36x24
    g.fillStyle(0xffffff);
    g.fillRect(6, 8, 24, 5);                               // pistol: barrel + grip
    g.fillRect(8, 13, 6, 9);
    g.generateTexture('icon_pistol', 36, 24);
    g.clear();

    g.fillStyle(0xffffff);
    g.fillRect(4, 8, 28, 5);                               // smg: barrel + grip + mag + stock
    g.fillRect(12, 13, 6, 8);
    g.fillRect(21, 13, 5, 6);
    g.fillRect(2, 5, 4, 8);
    g.generateTexture('icon_smg', 36, 24);
    g.clear();

    g.fillStyle(0xffffff);
    g.fillRect(2, 9, 26, 4);                               // shotgun: long barrel + pump + stock
    g.fillRect(8, 13, 9, 4);
    g.fillTriangle(28, 9, 36, 9, 36, 20);
    g.generateTexture('icon_shotgun', 36, 24);
    g.clear();

    g.fillStyle(0xffffff);
    g.fillRect(2, 10, 32, 5);                              // railgun: rail + coils
    g.fillRect(8, 6, 3, 13);
    g.fillRect(16, 6, 3, 13);
    g.fillRect(24, 6, 3, 13);
    g.generateTexture('icon_railgun', 36, 24);
    g.clear();

    // ---- asteroid: irregular gray polygon, 48x48 (scaled per level)
    const pts = [];
    const n = 10;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const r = 16 + ((i * 53) % 7);   // deterministic jaggedness
      pts.push(new Phaser.Geom.Point(24 + Math.cos(ang) * r, 24 + Math.sin(ang) * r));
    }
    g.fillStyle(0x9a9a9a).fillPoints(pts, true);
    g.lineStyle(2, 0x6a6a6a).strokePoints(pts, true);
    g.fillStyle(0x7a7a7a);
    g.fillCircle(18, 20, 4);
    g.fillCircle(30, 28, 3);
    g.fillCircle(26, 14, 2);
    g.generateTexture('asteroid', 48, 48);
    g.clear();

    // ---- planet1: blue-gray sphere
    g.fillStyle(0x35404f).fillCircle(64, 64, 56);
    g.fillStyle(0x46566a).fillCircle(48, 48, 30);
    g.fillStyle(0x2a3340).fillCircle(84, 84, 22);
    g.generateTexture('planet1', 128, 128);
    g.clear();

    // ---- planet2: ringed dusty sphere
    g.fillStyle(0x6a5a4a).fillCircle(64, 64, 34);
    g.fillStyle(0x7d6c58).fillCircle(54, 54, 18);
    g.lineStyle(5, 0x8a7a5a, 0.9).strokeEllipse(64, 64, 116, 30);
    g.generateTexture('planet2', 128, 128);
    g.clear();

    // ---- pixel: 2x2 white (stars + particles)
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
    g.generateTexture('pixel', 2, 2);

    g.destroy();
  }
}
