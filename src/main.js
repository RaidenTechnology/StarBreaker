// Raiden Technology — GMTK Game Jam 2026
// Generic pre-jam skeleton. Game-specific code starts after theme reveal.

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

// Brand palette
const COLORS = {
  bg: 0x0a0a0a,
  fg: 0xf2f2f2,
  accent: 0xe3242b,   // Raiden red
  dim: 0x555555
};

// Touch device? → GameScene builds mobile controls: virtual joystick (left),
// aim finger / auto-aim (right), tap chips for menus, ultimate buttons.
// ?touch query param forces it on desktop for testing.
window.IS_TOUCH = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  || ((navigator.maxTouchPoints || 0) > 1 && /Mac/.test(navigator.platform || ''))
  || new URLSearchParams(location.search).has('touch');

// Mobile: match the internal width to the DEVICE aspect ratio so FIT leaves
// no pillarbox bars (modern phones are 20:9+, wider than the 16:9 default).
// Every scene lays itself out from scale.width, so the world just widens.
let GW = GAME_WIDTH;
if (window.IS_TOUCH && window.screen) {
  const a = Math.max(screen.width, screen.height)
          / Math.max(1, Math.min(screen.width, screen.height));
  GW = Math.max(GAME_WIDTH, Math.min(1320, Math.round(GAME_HEIGHT * a)));
}

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.bg,
  disableContextMenu: true,   // right-click menu steals focus and wedges WASD
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GW,
    height: GAME_HEIGHT
  },
  render: {
    roundPixels: true
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false
    }
  },
  scene: [BootScene, MenuScene, GameScene, ShopScene, SkillScene, PetScene,
          DraftScene, SectorScene, CollectionScene, TurretScene, VoidShopScene,
          SettingsScene, EndScene, EndingScene]
};

const game = new Phaser.Game(config);
window.starBreaker = game;   // debug/test handle (div#game shadows window.game)

// Upscale filter: ALWAYS nearest-neighbor. At fractional zoom pixels double
// unevenly, but text stays sharp-edged and readable — bilinear ('auto') smears
// the small monospace fonts into an unreadable blur in fullscreen
// (player feedback, 16 Jul).
function applyCanvasFilter() {
  const c = game.canvas;
  if (!c) return;
  c.style.imageRendering = 'pixelated';
}
window.addEventListener('resize', () => setTimeout(applyCanvasFilter, 60));
game.events.once('ready', applyCanvasFilter);

// Keyboard Lock (Chromium): the browser normally SWALLOWS ESC in fullscreen —
// the page never sees the key, so it can't close a menu or pause first.
// Locking ESC hands the key to the game; holding ESC still force-exits
// (browser escape hatch). Silently unsupported on Firefox/Safari.
function syncKeyboardLock() {
  if (!navigator.keyboard || !navigator.keyboard.lock) return;
  if (document.fullscreenElement) navigator.keyboard.lock(['Escape']).catch(() => {});
  else navigator.keyboard.unlock();
}

document.addEventListener('fullscreenchange', () => {
  setTimeout(applyCanvasFilter, 60);
  syncKeyboardLock();
  // Dropped out of fullscreen. itch runs the game in an IFRAME and Chrome only
  // grants keyboard lock to the main frame — there ESC always exits fullscreen
  // before we see the key. Honor the player's intent anyway: close whatever
  // overlay is open, then pause combat so the resize can't kill them.
  if (!document.fullscreenElement) {
    ['Shop', 'Skills', 'Pets', 'Turrets', 'Collections', 'Settings'].forEach(k => {
      const s = game.scene.getScene(k);
      if (s && s.scene.isActive() && s.close) s.close();
    });
    setTimeout(() => {
      const sc = game.scene.getScene('Game');
      if (sc && sc.scene.isActive() && !sc.paused && !sc.gameOver) sc.togglePause();
    }, 80);
  }
});

// F11 normally fullscreens the BROWSER PAGE (useless inside itch's iframe) —
// hijack it and fullscreen the game canvas itself instead
document.addEventListener('keydown', e => {
  if (e.key === 'F11') {
    e.preventDefault();
    if (game.scale.isFullscreen) game.scale.stopFullscreen();
    else game.scale.startFullscreen();
  }
});

// focus loss (context menu, alt-tab, iframe blur) swallows keyup events and
// leaves WASD wedged down — release every key the moment focus goes away
window.addEventListener('blur', () => {
  game.scene.getScenes(true).forEach(s => {
    if (s.input && s.input.keyboard) s.input.keyboard.resetKeys();
  });
});
