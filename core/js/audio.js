/* WebAudio synthesized SFX — no external assets */
(function () {
  'use strict';
  class Sound {
    constructor() { this.ctx = null; this.lastShot = 0; this.enabled = true; }
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    tone(f0, f1, dur, type, vol, delay) {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      gain.gain.setValueAtTime(vol || 0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.01);
    }
    shot(char) {
      const now = performance.now();
      if (now - this.lastShot < 50) return;
      this.lastShot = now;
      if (char === 'huahua') { this.tone(680, 110, 0.19, 'sawtooth', 0.075); this.tone(1400, 320, 0.09, 'triangle', 0.03); }
      else if (char === 'blade') { this.tone(220, 65, 0.14, 'square', 0.06); this.tone(500, 120, 0.08, 'sawtooth', 0.035); }
      else if (char === 'dove') { this.tone(920, 420, 0.05, 'square', 0.03); }
      else { this.tone(520, 160, 0.075, 'sawtooth', 0.045); }
    }
    hit() { this.tone(1150, 620, 0.055, 'triangle', 0.04); }
    hurt() { this.tone(180, 80, 0.14, 'sawtooth', 0.06); }
    orb() { this.tone(760, 1280, 0.09, 'sine', 0.035); }
    kill(boss) {
      this.tone(190, 55, 0.28, 'sawtooth', 0.08);
      this.tone(620, 180, 0.22, 'triangle', 0.045, 0.04);
      if (boss) { this.tone(880, 1760, 0.3, 'sine', 0.06, 0.1); this.tone(440, 880, 0.35, 'triangle', 0.05, 0.18); }
    }
    levelup() { this.tone(520, 780, 0.12, 'sine', 0.055); this.tone(780, 1180, 0.16, 'sine', 0.055, 0.11); }
    dash() { this.tone(300, 900, 0.13, 'triangle', 0.04); }
    down() { this.tone(320, 90, 0.42, 'sawtooth', 0.08); this.tone(160, 50, 0.5, 'triangle', 0.05, 0.08); }
    wave(boss) {
      if (boss) { this.tone(140, 70, 0.6, 'sawtooth', 0.08); this.tone(280, 140, 0.5, 'triangle', 0.05, 0.12); }
      else { this.tone(440, 660, 0.14, 'triangle', 0.045); this.tone(660, 880, 0.18, 'sine', 0.045, 0.13); }
    }
  }
  window.PCSound = new Sound();
})();
