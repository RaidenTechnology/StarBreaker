// Tiny WebAudio synth — zero asset files, zero AI. All sounds are ours.
// Sfx.blip() etc. for effects; Sfx.startMusic() for the procedural ambient loop.
// Toggles persist to localStorage.

const Sfx = {
  ctx: null,
  sfxOn: true,
  musicOn: true,
  // camera shake — OFF by default. It lives here beside the other comfort
  // toggles so the settings menu has one place to read and write them.
  shakeOn: false,
  _musicTimer: null,
  _bar: 0,

  loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('sb_audio') || '{}');
      if (typeof s.sfx === 'boolean') this.sfxOn = s.sfx;
      if (typeof s.music === 'boolean') this.musicOn = s.music;
      if (typeof s.shake === 'boolean') this.shakeOn = s.shake;
    } catch (e) { /* fresh browser, defaults stand */ }
  },

  saveSettings() {
    localStorage.setItem('sb_audio',
      JSON.stringify({ sfx: this.sfxOn, music: this.musicOn, shake: this.shakeOn }));
  },

  toggleShake() {
    this.shakeOn = !this.shakeOn;
    this.saveSettings();
  },

  toggleSfx() {
    this.sfxOn = !this.sfxOn;
    this.saveSettings();
  },

  toggleMusic() {
    this.musicOn = !this.musicOn;
    this.saveSettings();
    if (this.musicOn) this.startMusic(); else this.stopMusic();
  },

  // Browsers block audio until the first user gesture; call this on first pointerdown.
  unlock() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.startMusic();
  },

  _osc(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  },

  // effects respect the SFX toggle
  tone(freq, dur, type = 'square', vol = 0.15, slideTo = null) {
    if (!this.sfxOn) return;
    this._osc(freq, dur, type, vol, slideTo);
  },

  blip()    { this.tone(440, 0.08, 'square', 0.12); },
  pickup()  { this.tone(660, 0.12, 'square', 0.12, 1320); },
  hit()     { this.tone(220, 0.2, 'sawtooth', 0.18, 55); },
  shoot()   { this.tone(880, 0.05, 'square', 0.05, 440); },
  explode() { this.tone(150, 0.25, 'sawtooth', 0.2, 40); },
  denied()  { this.tone(110, 0.15, 'sawtooth', 0.15); },
  buy()     {
    this.tone(523, 0.08);
    setTimeout(() => this.tone(784, 0.12), 80);
  },
  win()     {
    this.tone(523, 0.1);
    setTimeout(() => this.tone(659, 0.1), 100);
    setTimeout(() => this.tone(784, 0.2), 200);
  },
  levelup() {
    this.tone(392, 0.1);
    setTimeout(() => this.tone(523, 0.1), 100);
    setTimeout(() => this.tone(659, 0.1), 200);
    setTimeout(() => this.tone(880, 0.25), 300);
  },

  // ---- procedural ambient loop: slow bass progression + sparse high sparkles
  startMusic() {
    if (this._musicTimer || !this.musicOn) return;
    const bass = [110, 87.31, 130.81, 98];          // A2 F2 C3 G2
    const spark = [523.25, 659.25, 783.99, 880];    // C5 E5 G5 A5
    const playBar = () => {
      if (!this.musicOn || !this.ctx || this.ctx.state !== 'running') return;
      const root = bass[this._bar % bass.length];
      this._osc(root, 2.3, 'sine', 0.045);
      this._osc(root * 1.5, 2.3, 'triangle', 0.02);
      const s = spark[(this._bar * 2 + 1) % spark.length];
      setTimeout(() => this._osc(s, 0.6, 'sine', 0.015), 600);
      if (this._bar % 2 === 1) {
        setTimeout(() => this._osc(s * 0.75, 0.5, 'sine', 0.012), 1500);
      }
      this._bar++;
    };
    playBar();
    this._musicTimer = setInterval(playBar, 2400);
  },

  stopMusic() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }
};

Sfx.loadSettings();
