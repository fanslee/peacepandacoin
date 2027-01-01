/* Input Manager — Keyboard, Mouse, Gamepad API (2 controllers), Touch, Remote */
(function () {
  'use strict';

  const DEAD = 0.22;
  function dz(v) { return Math.abs(v) < DEAD ? 0 : v; }

  class InputManager {
    constructor(opts) {
      opts = opts || {};
      this.keys = {};
      this.mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false, active: false };
      this.scheme = opts.scheme || 'auto';
      this.keyboardAim = 0;
      this.remoteInput = null;
      this.touch = { mx: 0, my: 0, fire: false, dash: false, reload: false };
      this.onPause = opts.onPause || null;
      this.enabled = false;
      this.gamepadPrev = {};
      this._bind();
    }

    setScheme(s) { this.scheme = s; }

    _bind() {
      window.addEventListener('keydown', e => {
        if (e.code === 'Escape' && this.enabled) {
          if (this.onPause) this.onPause();
          return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.enabled) e.preventDefault();
        this.keys[e.code] = true;
      });
      window.addEventListener('keyup', e => { this.keys[e.code] = false; });
      window.addEventListener('blur', () => { this.keys = {}; this.mouse.down = false; });

      window.addEventListener('mousemove', e => {
        this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.active = true;
      });
      window.addEventListener('mousedown', e => {
        if (e.button === 0) this.mouse.down = true;
        if (this.enabled) window.PCSound && window.PCSound.init();
      });
      window.addEventListener('mouseup', e => { if (e.button === 0) this.mouse.down = false; });
      window.addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); });

      // Touch joystick / buttons (bound by main.js after DOM exists)
      this._bindTouch();
    }

    _bindTouch() {
      const zone = document.getElementById('joyZone');
      const knob = document.getElementById('joyKnob');
      if (!zone || !knob) return;
      let pointerId = null;
      const update = (e) => {
        const r = zone.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const max = r.width * 0.38;
        const d = Math.hypot(dx, dy) || 1;
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        this.touch.mx = dx / max; this.touch.my = dy / max;
      };
      zone.addEventListener('pointerdown', e => { pointerId = e.pointerId; zone.setPointerCapture(e.pointerId); update(e); e.preventDefault(); });
      zone.addEventListener('pointermove', e => { if (e.pointerId === pointerId) update(e); });
      const end = e => {
        if (e.pointerId !== pointerId) return;
        pointerId = null; this.touch.mx = 0; this.touch.my = 0;
        knob.style.transform = 'translate(0,0)';
      };
      zone.addEventListener('pointerup', end);
      zone.addEventListener('pointercancel', end);
      const bindBtn = (id, key) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', e => { this.touch[key] = true; el.classList.add('pressed'); e.preventDefault(); });
        const up = e => { this.touch[key] = false; el.classList.remove('pressed'); };
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('pointerleave', up);
      };
      bindBtn('touchFire', 'fire');
      bindBtn('touchDash', 'dash');
      bindBtn('touchReload', 'reload');
    }

    getGamepads() {
      if (!navigator.getGamepads) return [];
      try { return Array.from(navigator.getGamepads()).filter(Boolean); }
      catch (err) { return []; }
    }

    gamepadInput(gp) {
      const ax = gp.axes || [];
      const bt = gp.buttons || [];
      const down = i => !!(bt[i] && bt[i].pressed);
      const b = i => (bt[i] && typeof bt[i].value === 'number') ? bt[i].value : (down(i) ? 1 : 0);
      const fire = Math.max(b(7), down(0) ? 1 : 0, down(5) ? 1 : 0) > 0.35;
      const dash = down(1) || down(4);
      const reload = down(2) || down(6);
      const rx = dz(ax[2] || 0), ry = dz(ax[3] || 0);
      const aim = (Math.abs(rx) > 0.15 || Math.abs(ry) > 0.15) ? Math.atan2(ry, rx) : null;
      return {
        mvx: dz(ax[0] || 0), mvy: dz(ax[1] || 0),
        up: false, down: false, left: false, right: false,
        fire, dash, reload, aim, autoAim: aim === null
      };
    }

    keyboardP1(renderer, player) {
      const k = this.keys;
      const q = !!k['KeyQ'], e = !!k['KeyE'];
      if (q || e) this.keyboardAim += (e ? 1 : -1) * 0.055;
      let aim = null, autoAim = true;
      if (this.mouse.active) {
        const w = renderer ? renderer.screenToWorld(this.mouse.x, this.mouse.y) : null;
        if (w && player) {
          aim = Math.atan2(w.y - player.y, w.x - player.x);
          autoAim = false;
        }
      } else if (q || e) {
        aim = this.keyboardAim; autoAim = false;
      }
      return {
        up: !!k['KeyW'], down: !!k['KeyS'], left: !!k['KeyA'], right: !!k['KeyD'],
        mvx: 0, mvy: 0,
        fire: this.mouse.down || !!k['KeyJ'],
        dash: !!k['Space'], reload: !!k['KeyR'],
        aim, autoAim
      };
    }

    keyboardP2() {
      const k = this.keys;
      return {
        up: !!k['ArrowUp'], down: !!k['ArrowDown'], left: !!k['ArrowLeft'], right: !!k['ArrowRight'],
        mvx: 0, mvy: 0,
        fire: !!k['Slash'] || !!k['Numpad0'] || !!k['ShiftRight'],
        dash: !!k['Enter'] || !!k['Numpad1'],
        reload: !!k['Period'] || !!k['Numpad2'],
        aim: null, autoAim: true
      };
    }

    touchInput() {
      const t = this.touch;
      return {
        mvx: t.mx, mvy: t.my, up: false, down: false, left: false, right: false,
        fire: t.fire, dash: t.dash, reload: t.reload, aim: null, autoAim: true
      };
    }

    /* Returns [inputP1, inputP2]; in guest link mode P1 uses local controls and P2 uses remote input. */
    collect(playerCount, renderer, players, isGuest) {
      const pads = this.getGamepads();
      let scheme = this.scheme;
      if (scheme === 'auto') {
        scheme = pads.length >= 2 ? '2-gamepads' : (pads.length === 1 ? 'kb-gamepad' : '2-keyboards');
      }
      const p1 = players && players[0];
      let in1, in2;
      if (scheme === '2-gamepads') {
        in1 = pads[0] ? this.gamepadInput(pads[0]) : this.keyboardP1(renderer, p1);
        in2 = pads[1] ? this.gamepadInput(pads[1]) : this.keyboardP2();
      } else if (scheme === 'kb-gamepad') {
        in1 = this.keyboardP1(renderer, p1);
        in2 = pads[0] ? this.gamepadInput(pads[0]) : this.keyboardP2();
      } else {
        in1 = this.keyboardP1(renderer, p1);
        in2 = this.keyboardP2();
      }
      // Merge touch (coarse pointer devices)
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
        const ti = this.touchInput();
        if (Math.abs(ti.mvx) > 0.01 || Math.abs(ti.mvy) > 0.01 || ti.fire || ti.dash || ti.reload) in1 = ti;
      }
      if (isGuest && this.remoteInput) in2 = this.remoteInput;
      return playerCount === 1 ? [in1] : [in1, in2];
    }

    gamepadStatus() {
      const pads = this.getGamepads();
      return pads.map(p => p.id.replace(/\s*\(.*$/, '').slice(0, 28));
    }
  }

  window.PCInput = InputManager;
})();
