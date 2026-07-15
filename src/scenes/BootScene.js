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
    this.scene.start('Menu');
  }

  makeTextures() {
    const g = this.add.graphics();

    // ship: points RIGHT so sprite.rotation == aim angle. 36x22
    g.fillStyle(0xd8d8d8).fillTriangle(2, 1, 34, 11, 2, 21);      // hull
    g.fillStyle(0x8a8a8a).fillTriangle(2, 5, 16, 11, 2, 17);      // inner shade
    g.fillStyle(0xe3242b).fillTriangle(12, 7, 24, 11, 12, 15);    // red cockpit
    g.fillStyle(0xff8830).fillRect(0, 8, 4, 6);                   // engine glow
    g.generateTexture('ship', 36, 22);
    g.clear();

    // asteroid: irregular gray polygon, 48x48 (scaled per level)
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

    // bullet: 10x4 white (tinted per weapon rarity at fire time)
    g.fillStyle(0xffffff).fillRect(0, 0, 10, 4);
    g.generateTexture('bullet', 10, 4);
    g.clear();

    // planet1: blue-gray sphere
    g.fillStyle(0x35404f).fillCircle(64, 64, 56);
    g.fillStyle(0x46566a).fillCircle(48, 48, 30);
    g.fillStyle(0x2a3340).fillCircle(84, 84, 22);
    g.generateTexture('planet1', 128, 128);
    g.clear();

    // planet2: ringed dusty sphere
    g.fillStyle(0x6a5a4a).fillCircle(64, 64, 34);
    g.fillStyle(0x7d6c58).fillCircle(54, 54, 18);
    g.lineStyle(5, 0x8a7a5a, 0.9).strokeEllipse(64, 64, 116, 30);
    g.generateTexture('planet2', 128, 128);
    g.clear();

    // pixel: 2x2 white (stars + particles)
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
    g.generateTexture('pixel', 2, 2);

    g.destroy();
  }
}
