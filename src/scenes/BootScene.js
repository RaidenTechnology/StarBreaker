// BootScene — loads assets and generates textures in code.
// Textures are drawn in code, except the two AI-generated void sprites loaded below.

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

    // Guests of the Void art (AI-generated, black bg — rendered with SCREEN
    // blending so the black melts into space). First real asset files!
    this.load.image('void_dragon_art', 'assets/void/dragon.png');
    this.load.image('void_guest_art', 'assets/void/guest.png');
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

  // ---------- the pilot ----------
  // A Survivor.io-style chibi: oversized head, stubby body, read from a high
  // front angle. Every piece is drawn on the SAME 28x34 canvas so the armour
  // layers land exactly on the body without any per-piece offset maths.
  //
  // Each armour slot is its own texture precisely so the equipment system can
  // show, hide and rarity-tint them independently — a single flat character
  // image could never do that, which is the whole reason this is drawn in code.
  drawPilot(g, part) {
    const SKIN = 0xf0c090, SUIT = 0x3a4358, SUIT_HI = 0x505d78, DARK = 0x22262f;

    if (part === 'base') {
      // legs
      g.fillStyle(SUIT).fillRect(9, 23, 4, 8).fillRect(15, 23, 4, 8);
      // boots (bare)
      g.fillStyle(DARK).fillRect(8, 30, 6, 3).fillRect(14, 30, 6, 3);
      // torso — slight taper, lighter panel down the middle
      g.fillStyle(SUIT).fillRect(7, 13, 14, 11);
      g.fillStyle(SUIT_HI).fillRect(12, 14, 4, 9);
      // arms
      g.fillStyle(SUIT).fillRect(3, 14, 4, 8).fillRect(21, 14, 4, 8);
      g.fillStyle(SKIN).fillRect(3, 21, 4, 3).fillRect(21, 21, 4, 3);
      // head — the chibi proportion: nearly a third of the whole figure
      g.fillStyle(SKIN).fillCircle(14, 8, 8);
      g.fillStyle(DARK).fillRect(7, 2, 14, 4);          // hair line
      g.fillStyle(0x1b1e25).fillRect(10, 8, 3, 2).fillRect(16, 8, 3, 2);  // eyes
      g.lineStyle(1, DARK, 0.55).strokeCircle(14, 8, 8);

    } else if (part === 'helm') {
      // dome + brow + visor slit, drawn white so a tint reads true
      g.fillStyle(0xffffff).fillCircle(14, 7, 9);
      g.fillStyle(0xdddddd).fillRect(5, 7, 18, 3);
      g.fillStyle(0x2a3550).fillRect(7, 8, 14, 4);      // visor glass
      g.fillStyle(0xffffff).fillRect(12, 8, 4, 4);      // nose guard
      g.fillStyle(0xeeeeee).fillRect(3, 6, 3, 6).fillRect(22, 6, 3, 6);   // ear cups

    } else if (part === 'chest') {
      // breastplate + the shoulder pads that give the silhouette its bulk
      g.fillStyle(0xffffff).fillRect(6, 13, 16, 10);
      g.fillStyle(0xdddddd).fillRect(12, 14, 4, 8);     // sternum ridge
      g.fillStyle(0xffffff).fillCircle(5, 15, 4).fillCircle(23, 15, 4);
      g.fillStyle(0xcccccc).fillRect(6, 21, 16, 2);     // belt line

    } else if (part === 'legs') {
      g.fillStyle(0xffffff).fillRect(8, 22, 6, 7).fillRect(14, 22, 6, 7);
      g.fillStyle(0xdddddd).fillRect(8, 22, 12, 2);     // hip plate
      g.fillStyle(0xcccccc).fillRect(13, 23, 2, 6);     // centre seam

    } else if (part === 'boots') {
      g.fillStyle(0xffffff).fillRect(7, 29, 7, 5).fillRect(14, 29, 7, 5);
      g.fillStyle(0xdddddd).fillRect(7, 29, 14, 2);     // ankle guard
    }
  }

  makeTextures() {
    const g = this.add.graphics();

    // ---- the pilot and every armour layer, all on one 28x34 grid
    ['base', 'helm', 'chest', 'legs', 'boots'].forEach(part => {
      this.drawPilot(g, part);
      g.generateTexture('pilot_' + part, 28, 34);
      g.clear();
    });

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

    // ---- interceptor: needle-thin kamikaze dart, points right (HARD+)
    g.fillStyle(0x5a2222).fillTriangle(0, 7, 32, 12, 0, 17);
    g.fillStyle(0xff8830).fillTriangle(12, 10, 26, 12, 12, 14);   // hot core stripe
    g.fillStyle(0xe3242b);
    g.fillTriangle(2, 8, 10, 8, 2, 3);                            // swept fins
    g.fillTriangle(2, 16, 10, 16, 2, 21);
    g.fillStyle(0xff8830).fillRect(0, 10, 3, 4);                  // engine glow
    g.generateTexture('enemy_int', 32, 24);
    g.clear();

    // ---- warper: void diamond with a glowing core (VERY HARD+)
    g.fillStyle(0x3a1545);
    g.fillTriangle(13, 0, 26, 13, 13, 26);
    g.fillTriangle(13, 0, 0, 13, 13, 26);
    g.fillStyle(0xa85cf0);
    g.fillTriangle(13, 6, 20, 13, 13, 20);
    g.fillTriangle(13, 6, 6, 13, 13, 20);
    g.fillStyle(0x35e0d0).fillCircle(13, 13, 3);                  // warp core
    g.generateTexture('enemy_warp', 26, 26);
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

    // ---- weapon icons (white/gray silhouettes → tinted by rarity). 36x24
    // Layered grays = worn-metal sci-fi look; bright dots = energy cells.
    g.fillStyle(0xdddddd).fillRect(10, 8, 22, 4);          // pistol: slide
    g.fillStyle(0xffffff).fillRect(10, 12, 18, 3);         // frame
    g.fillStyle(0x999999).fillRect(30, 9, 4, 2);           // muzzle
    g.fillStyle(0xbbbbbb).fillRect(12, 15, 6, 8);          // grip (angled feel)
    g.fillStyle(0xaaaaaa).fillRect(13, 17, 5, 6);
    g.fillStyle(0xffffff).fillRect(20, 13, 4, 3);          // trigger guard
    g.fillStyle(0x666666).fillCircle(26, 10, 1.5);         // energy cell
    g.generateTexture('icon_pistol', 36, 24);
    g.clear();

    g.fillStyle(0xbbbbbb).fillRect(2, 7, 6, 6);            // smg: folding stock
    g.fillStyle(0xdddddd).fillRect(7, 8, 22, 5);           // receiver
    g.fillStyle(0xffffff).fillRect(29, 9, 6, 3);           // barrel + shroud
    g.fillStyle(0x999999).fillRect(26, 7, 2, 2);           // sight
    g.fillStyle(0xaaaaaa).fillRect(13, 13, 5, 9);          // mag
    g.fillStyle(0x888888).fillRect(14, 19, 4, 3);
    g.fillStyle(0xcccccc).fillRect(21, 13, 4, 5);          // grip
    g.fillStyle(0x666666).fillCircle(10, 10, 1.5);         // cell
    g.generateTexture('icon_smg', 36, 24);
    g.clear();

    g.fillStyle(0xbbbbbb).fillTriangle(28, 8, 36, 8, 36, 20);  // shotgun: stock
    g.fillStyle(0xdddddd).fillRect(2, 8, 27, 4);           // twin barrel
    g.fillStyle(0xffffff).fillRect(2, 12, 24, 2);
    g.fillStyle(0x999999).fillRect(0, 8, 3, 6);            // muzzle brake
    g.fillStyle(0xaaaaaa).fillRect(8, 14, 10, 4);          // pump
    g.fillStyle(0x888888).fillRect(9, 15, 8, 2);
    g.fillStyle(0x666666).fillCircle(24, 10, 1.5);         // cell
    g.generateTexture('icon_shotgun', 36, 24);
    g.clear();

    g.fillStyle(0xcccccc).fillRect(1, 10, 34, 4);          // railgun: main rail
    g.fillStyle(0xffffff).fillRect(1, 11, 34, 2);          // hot core line
    g.fillStyle(0xdddddd);                                 // accelerator coils
    g.fillRect(7, 5, 4, 14);
    g.fillRect(15, 4, 4, 16);
    g.fillRect(23, 5, 4, 14);
    g.fillStyle(0x888888);                                 // coil cores
    g.fillRect(8, 9, 2, 6);
    g.fillRect(16, 9, 2, 6);
    g.fillRect(24, 9, 2, 6);
    g.fillStyle(0xffffff).fillTriangle(33, 8, 36, 12, 33, 16);  // muzzle flare
    g.fillStyle(0xaaaaaa).fillRect(2, 15, 7, 5);           // grip block
    g.generateTexture('icon_railgun', 36, 24);
    g.clear();

    // ---- void spear: the exclusive weapon-slot icon once a Void Bazaar
    // weapon is bought (tinted per void-weapon color at display time)
    g.fillStyle(0xcccccc).fillRect(2, 10, 24, 4);               // shaft
    g.fillStyle(0xaaaaaa).fillRect(4, 8, 3, 8);                 // grip wrap
    g.fillStyle(0xbbbbbb).fillRect(24, 9, 5, 6);                // socket
    g.fillStyle(0xffffff).fillTriangle(28, 5, 36, 12, 28, 19);  // spearhead
    g.fillStyle(0xffffff, 0.55).fillTriangle(29, 9, 33, 12, 29, 15); // blade highlight
    g.generateTexture('icon_void_spear', 36, 24);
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

    // ---- boss: dreadnought — big brutal wedge, points right. 72x48
    g.fillStyle(0x4a1a1a).fillTriangle(2, 4, 68, 24, 2, 44);          // hull
    g.fillStyle(0x2e0f0f).fillTriangle(2, 12, 34, 24, 2, 36);         // intake shadow
    g.fillStyle(0xe3242b).fillTriangle(22, 16, 48, 24, 22, 32);       // core stripe
    g.fillStyle(0x6a2a2a);
    g.fillRect(4, 0, 18, 8);                                          // top pylon
    g.fillRect(4, 40, 18, 8);                                         // bottom pylon
    g.fillStyle(0xe3242b);
    g.fillRect(18, 2, 8, 4);                                          // pylon guns
    g.fillRect(18, 42, 8, 4);
    g.fillStyle(0xff8830).fillRect(0, 20, 4, 8);                      // engine glow
    g.lineStyle(2, 0xe3242b, 0.8).strokeTriangle(2, 4, 68, 24, 2, 44);
    g.generateTexture('boss', 72, 48);
    g.clear();

    // ---- pets: 14x14 drones, distinct silhouette per type (tinted at spawn)
    g.fillStyle(0xffffff).fillRect(2, 4, 10, 7);                      // miner: body + drill
    g.fillStyle(0xcccccc).fillTriangle(12, 4, 14, 7, 12, 11);
    g.fillStyle(0x666666).fillRect(4, 6, 4, 3);
    g.generateTexture('pet_miner', 14, 14);
    g.clear();

    g.fillStyle(0xffffff).fillCircle(6, 7, 5);                        // gunner: pod + barrel
    g.fillStyle(0xcccccc).fillRect(9, 6, 5, 3);
    g.generateTexture('pet_gunner', 14, 14);
    g.clear();

    g.fillStyle(0xffffff).fillRect(3, 3, 8, 8);                       // collector: box + claws
    g.fillStyle(0xcccccc);
    g.fillRect(0, 2, 3, 2);
    g.fillRect(0, 10, 3, 2);
    g.generateTexture('pet_collector', 14, 14);
    g.clear();

    g.fillStyle(0xffffff).fillCircle(7, 7, 6);                        // repair: pod + cross
    g.fillStyle(0x888888).fillRect(5, 3, 4, 8);
    g.fillStyle(0x888888).fillRect(3, 5, 8, 4);
    g.generateTexture('pet_repair', 14, 14);
    g.clear();

    g.fillStyle(0xffffff).fillRect(2, 5, 7, 5);                       // sniper: body + long barrel
    g.fillStyle(0xcccccc).fillRect(9, 6, 7, 2);
    g.fillStyle(0x666666).fillRect(4, 3, 3, 2);                       // scope
    g.generateTexture('pet_sniper', 16, 14);
    g.clear();

    g.fillStyle(0xffffff).fillCircle(7, 6, 5);                        // bomber: pod + bomb
    g.fillStyle(0xcccccc).fillCircle(7, 12, 3);
    g.fillStyle(0x666666).fillRect(6, 8, 2, 2);
    g.generateTexture('pet_bomber', 14, 16);
    g.clear();

    g.fillStyle(0xffffff).fillRect(4, 4, 7, 7);                       // guard: core + shield arc
    g.lineStyle(2, 0xcccccc, 1).strokeCircle(7, 7, 6);
    g.generateTexture('pet_guard', 15, 15);
    g.clear();

    g.fillStyle(0xffffff).fillTriangle(0, 3, 8, 8, 0, 13);            // dragon: wing L
    g.fillStyle(0xffffff).fillTriangle(16, 3, 8, 8, 16, 13);          // wing R
    g.fillStyle(0xcccccc).fillCircle(8, 8, 4);                        // body
    g.fillStyle(0x888888).fillTriangle(6, 2, 8, 0, 10, 2);            // head crest
    g.generateTexture('pet_dragon', 16, 16);
    g.clear();

    // ---- chest: drawn white/gray so the rarity tint colors it. 22x16
    g.fillStyle(0xffffff).fillRect(1, 6, 20, 9);           // body
    g.fillStyle(0xcccccc).fillRect(1, 1, 20, 5);           // lid
    g.fillStyle(0x555555).fillRect(1, 6, 20, 2);           // seam
    g.fillStyle(0xffffff).fillRect(9, 6, 4, 6);            // lock plate
    g.generateTexture('chest', 22, 16);
    g.clear();

    // ---- turret: orbital drone, white → tinted per tier. 16x16
    g.fillStyle(0xcccccc).fillRect(7, 0, 2, 8);            // barrel
    g.fillStyle(0x999999).fillRect(5, 1, 6, 2);            // muzzle collar
    g.fillStyle(0xffffff).fillCircle(8, 10, 5);            // pod
    g.fillStyle(0x666666).fillCircle(8, 10, 2);            // core
    g.fillStyle(0xdddddd).fillRect(2, 8, 3, 4);            // side thrusters
    g.fillStyle(0xdddddd).fillRect(11, 8, 3, 4);
    g.generateTexture('turret', 16, 16);
    g.clear();

    // ---- deployable ground turret (Y menu): tripod + rotating head. 22x22
    g.fillStyle(0x888888);                                 // tripod legs
    g.fillTriangle(11, 14, 2, 21, 6, 21);
    g.fillTriangle(11, 14, 20, 21, 16, 21);
    g.fillTriangle(11, 14, 9, 22, 13, 22);
    g.fillStyle(0xffffff).fillCircle(11, 10, 6);           // head
    g.fillStyle(0xcccccc).fillRect(11, 8, 10, 4);          // twin barrel
    g.fillStyle(0x555555).fillRect(19, 9, 3, 2);
    g.fillStyle(0x666666).fillCircle(11, 10, 2);           // sensor core
    g.generateTexture('deturret', 24, 24);
    g.clear();

    // ---- pixel: 2x2 white (stars + particles)
    g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
    g.generateTexture('pixel', 2, 2);

    g.destroy();
  }
}
