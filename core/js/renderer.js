/* Canvas 2D Renderer — Maps, monsters, co-op players, effects, minimap */
(function () {
  'use strict';
  const S = window.PCShared;
  const E = window.PCEngine;
  const M = window.PPMaps;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  class Renderer {
    constructor(canvas, minimap) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mm = minimap;
      this.mmc = minimap ? minimap.getContext('2d') : null;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = 0; this.h = 0; this.scale = 0.9;
      this.cam = { x: 1100, y: 1100 };
      this.particles = [];
      this.texts = [];
      this.rings = [];
      this.beams = [];
      this.shake = 0;
      this.hitMarkerTime = 0;
      this.resize();
    }

    resize() {
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.baseScale = Math.min(1.02, Math.max(0.58, Math.min(this.w / 1500, this.h / 920)));
    }

    worldToScreen(x, y) {
      return { x: (x - this.cam.x) * this.scale + this.w / 2, y: (y - this.cam.y) * this.scale + this.h / 2 };
    }
    screenToWorld(sx, sy) {
      return { x: (sx - this.w / 2) / this.scale + this.cam.x, y: (sy - this.h / 2) / this.scale + this.cam.y };
    }
    clearEffects() {
      this.particles = []; this.texts = []; this.rings = []; this.beams = []; this.shake = 0;
    }

    burst(x, y, color, count, speed, size) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.35 + Math.random() * 0.8) * (speed || 140);
        this.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0.28 + Math.random() * 0.35, max: 0.63,
          r: (size || 2.5) * (0.6 + Math.random()), color
        });
      }
    }
    floatText(x, y, text, color, size) {
      this.texts.push({ x, y, text, color: color || '#fff', size: size || 13, life: 0.9, max: 0.9, vy: -34 });
    }
    ring(x, y, color, maxR, dur) {
      this.rings.push({ x, y, color, r: 8, maxR: maxR || 80, life: dur || 0.38, max: dur || 0.38 });
    }

    handleEvents(events, myIds, sound, time) {
      if (!events) return;
      for (const e of events) {
        switch (e.type) {
          case 'shot':
            this.burst(e.x, e.y, e.color, e.laser ? 7 : 4, 95, 2.2);
            if (e.laser) this.beams.push({ x: e.x, y: e.y, a: e.aim, len: 1200, color: e.color, life: 0.13, max: 0.13 });
            if (myIds.includes(e.owner)) {
              this.shake = Math.min(7, this.shake + (e.laser ? 3.0 : 1.0));
              if (sound) sound.shot(e.laser ? 'huahua' : 'menglan');
            }
            break;
          case 'hit':
            this.burst(e.x, e.y, e.color, 6, 140, 2.2);
            if (myIds.includes(e.owner)) { this.hitMarkerTime = 0.18; if (sound) sound.hit(); }
            break;
          case 'playerhit':
            this.burst(e.x, e.y, '#FF2D95', 7, 150, 2.3);
            this.floatText(e.x, e.y - 22, '-' + (e.dmg || 0), '#FF2D95', 14);
            if (myIds.includes(e.id)) { this.shake = Math.min(10, this.shake + 3.2); if (sound) sound.hurt(); }
            break;
          case 'orb':
            this.burst(e.x, e.y, e.big ? '#FF6FB5' : '#00E5FF', e.big ? 10 : 5, 90, 2);
            if (myIds.includes(e.id)) {
              this.floatText(e.x, e.y - 10, '+' + e.v + ' ' + S.COIN_NAME, '#FF6FB5', 12);
              if (sound) sound.orb();
            }
            break;
          case 'kill':
            this.burst(e.x, e.y, e.color, e.boss ? 40 : 18, e.boss ? 280 : 200, e.boss ? 4 : 3);
            this.burst(e.x, e.y, '#FF6FB5', e.boss ? 20 : 8, 180, 3);
            this.ring(e.x, e.y, e.boss ? '#E8C67A' : e.color, e.boss ? 210 : 90, e.boss ? 0.7 : 0.42);
            this.shake = Math.min(13, this.shake + (e.boss ? 8 : 3));
            if (sound) sound.kill(e.boss);
            break;
          case 'down':
            this.burst(e.x, e.y, '#FF2D95', 24, 220, 3.2);
            this.ring(e.x, e.y, '#FF2D95', 130, 0.6);
            this.floatText(e.x, e.y - 40, 'DOWNED', '#FF2D95', 18);
            if (sound) sound.down();
            break;
          case 'revive':
            this.ring(e.x, e.y, '#00E5FF', 130, 0.6);
            this.floatText(e.x, e.y - 40, 'REVIVED', '#00E5FF', 18);
            if (sound) sound.levelup();
            break;
          case 'dash':
            this.ring(e.x, e.y, e.color, 55, 0.28);
            this.burst(e.x, e.y, e.color, 7, 110, 2);
            if (myIds.includes(e.id)) if (sound) sound.dash();
            break;
          case 'levelup':
            this.ring(e.x, e.y, '#FF6FB5', 125, 0.65);
            this.floatText(e.x, e.y - 34, 'LEVEL ' + e.level + ' · UPGRADED', '#00E5FF', 15);
            if (myIds.includes(e.id)) if (sound) sound.levelup();
            break;
          case 'splash':
            this.ring(e.x, e.y, e.color, e.r * 1.1, 0.34);
            this.burst(e.x, e.y, e.color, 9, 170, 3);
            break;
          case 'spark':
            this.burst(e.x, e.y, e.color, 3, 90, 1.8);
            break;
          case 'wave':
            this.floatText(this.cam.x, this.cam.y - 110, 'WAVE ' + e.wave + (e.boss ? ' · WARDEN' : ''), e.boss ? '#E8C67A' : '#00E5FF', 22);
            if (sound) sound.wave(e.boss);
            break;
          case 'waveclear':
            this.floatText(this.cam.x, this.cam.y - 90, 'WAVE ' + e.wave + ' CLEAR · +' + e.bonus + ' ' + S.COIN_NAME, '#00E5FF', 18);
            if (sound) sound.levelup();
            break;
          case 'spawn':
            if (e.boss) this.ring(e.x, e.y, '#E8C67A', 160, 0.75);
            break;
          default: break;
        }
      }
    }

    updateEffects(dt) {
      this.shake = Math.max(0, this.shake - dt * 26);
      this.hitMarkerTime = Math.max(0, this.hitMarkerTime - dt);
      for (const p of this.particles) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.93; p.vy *= 0.93; p.life -= dt;
      }
      this.particles = this.particles.filter(p => p.life > 0);
      for (const t of this.texts) { t.y += t.vy * dt; t.life -= dt; }
      this.texts = this.texts.filter(t => t.life > 0);
      for (const r of this.rings) { r.life -= dt; r.r = lerp(r.maxR, 8, r.life / r.max); }
      this.rings = this.rings.filter(r => r.life > 0);
      for (const b of this.beams) b.life -= dt;
      this.beams = this.beams.filter(b => b.life > 0);
    }

    updateCamera(state, dt, instant) {
      const alive = state.players.filter(p => !p.dn);
      const units = alive.length ? alive : state.players;
      if (!units.length) return;
      let tx, ty, targetScale;
      if (units.length === 1) {
        const p = units[0];
        tx = p.x + Math.cos(p.a) * 50;
        ty = p.y + Math.sin(p.a) * 50;
        targetScale = this.baseScale;
      } else {
        const xs = units.map(p => p.x), ys = units.map(p => p.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        tx = (minX + maxX) / 2;
        ty = (minY + maxY) / 2;
        const padX = 620, padY = 440;
        const fitX = this.w / Math.max(1, (maxX - minX) + padX);
        const fitY = this.h / Math.max(1, (maxY - minY) + padY);
        targetScale = clamp(Math.min(this.baseScale, fitX, fitY), 0.42, this.baseScale);
      }
      const k = instant ? 1 : Math.min(1, dt * 6);
      this.cam.x = lerp(this.cam.x, tx, k);
      this.cam.y = lerp(this.cam.y, ty, k);
      this.scale = lerp(this.scale, targetScale, instant ? 1 : Math.min(1, dt * 3));
    }

    draw(state, time, mouse) {
      const ctx = this.ctx;
      const map = S.MAPS[state.map] || S.MAPS['neon-bay'];
      const layout = M.getMapLayout(state.map);
      ctx.save();
      if (this.shake) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      ctx.fillStyle = map.bg;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.save();
      ctx.translate(this.w / 2 - this.cam.x * this.scale, this.h / 2 - this.cam.y * this.scale);
      ctx.scale(this.scale, this.scale);

      this.drawGrid(map);
      this.drawHazards(layout.hazards, time);
      this.drawOrbs(state.orbs, time);
      this.drawBeams(layout.obstacles);
      this.drawRings();
      this.drawBullets(state.bullets, layout.obstacles);
      this.drawObstacles(layout.obstacles, map, time);
      this.drawMonsters(state.monsters, time);
      this.drawPlayers(state, time);
      this.drawParticles();
      this.drawTexts();
      this.drawBorder(map);

      ctx.restore();
      ctx.restore();
      if (mouse && mouse.active) this.drawCrosshair(mouse.x, mouse.y, state.players[0]);
      this.drawMinimap(state, map, layout);
    }

    drawGrid(map) {
      const ctx = this.ctx;
      const left = this.cam.x - this.w / (2 * this.scale) - 100;
      const right = this.cam.x + this.w / (2 * this.scale) + 100;
      const top = this.cam.y - this.h / (2 * this.scale) - 100;
      const bottom = this.cam.y + this.h / (2 * this.scale) + 100;
      ctx.strokeStyle = map.grid; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = Math.ceil(left / 80) * 80; x < right; x += 80) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
      for (let y = Math.ceil(top / 80) * 80; y < bottom; y += 80) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
      ctx.stroke();
      ctx.strokeStyle = map.fog; ctx.beginPath();
      for (let x = Math.ceil(left / 400) * 400; x < right; x += 400) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
      for (let y = Math.ceil(top / 400) * 400; y < bottom; y += 400) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
      ctx.stroke();
    }

    drawHazards(hazards, time) {
      const ctx = this.ctx;
      for (const h of hazards) {
        if (h.type === 'current') {
          ctx.save();
          ctx.fillStyle = 'rgba(0,229,255,0.055)';
          ctx.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
          ctx.strokeStyle = 'rgba(0,229,255,0.28)';
          ctx.setLineDash([12, 10]);
          ctx.strokeRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
          ctx.setLineDash([]);
          ctx.beginPath();
          const dir = Math.atan2(h.vy, h.vx);
          for (let i = -2; i <= 2; i++) {
            const step = ((time * 55) % 100) - 50;
            const cx = h.x + Math.cos(dir) * step - Math.sin(dir) * i * 40;
            const cy = h.y + Math.sin(dir) * step + Math.cos(dir) * i * 40;
            if (Math.abs(cx - h.x) > h.w / 2 - 14 || Math.abs(cy - h.y) > h.h / 2 - 14) continue;
            ctx.moveTo(cx - Math.cos(dir - 0.6) * 12, cy - Math.sin(dir - 0.6) * 12);
            ctx.lineTo(cx + Math.cos(dir) * 8, cy + Math.sin(dir) * 8);
            ctx.lineTo(cx - Math.cos(dir + 0.6) * 12, cy - Math.sin(dir + 0.6) * 12);
          }
          ctx.strokeStyle = 'rgba(0,229,255,0.45)'; ctx.lineWidth = 2; ctx.stroke();
          ctx.restore();
        } else {
          const g = ctx.createRadialGradient(h.x, h.y, 8, h.x, h.y, h.r);
          g.addColorStop(0, 'rgba(122,92,255,0.32)');
          g.addColorStop(0.7, 'rgba(122,92,255,0.14)');
          g.addColorStop(1, 'rgba(122,92,255,0.02)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(122,92,255,' + (0.35 + Math.sin(time * 3) * 0.15) + ')';
          ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r - 4, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    drawObstacles(obstacles, map, time) {
      const ctx = this.ctx;
      for (const o of obstacles) {
        ctx.save();
        if (o.type === 'rect') {
          const x = o.x - o.w / 2, y = o.y - o.h / 2;
          ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + 5, y + 6, o.w, o.h);
          ctx.fillStyle = map.wall; ctx.fillRect(x, y, o.w, o.h);
          const stroke = o.style === 'neon' ? map.accent : (o.style === 'lattice' ? '#E8C67A' : map.wallStroke);
          ctx.strokeStyle = stroke; ctx.globalAlpha = o.style === 'wall' ? 0.28 : 0.65;
          ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, o.w - 1.5, o.h - 1.5);
          ctx.globalAlpha = 0.25; ctx.beginPath();
          if (o.style === 'lattice') {
            for (let i = 16; i < Math.min(o.w, o.h); i += 16) {
              ctx.moveTo(x + i, y); ctx.lineTo(x + i, y + o.h);
              ctx.moveTo(x, y + i); ctx.lineTo(x + o.w, y + i);
            }
          } else { ctx.moveTo(x + 10, y + 12); ctx.lineTo(x + o.w - 10, y + 12); }
          ctx.stroke();
          if (o.style === 'core-monument') {
            ctx.globalAlpha = 1;
            ctx.shadowColor = '#FF6FB5'; ctx.shadowBlur = 24 * (0.7 + Math.sin(time * 2.5) * 0.3);
            ctx.fillStyle = '#FF6FB5';
            ctx.beginPath(); ctx.arc(o.x, o.y, 19, 0, Math.PI * 2); ctx.fill();
            ctx.shadowBlur = 0;
          }
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath(); ctx.arc(o.x + 5, o.y + 6, o.r, 0, Math.PI * 2); ctx.fill();
          const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, 4, o.x, o.y, o.r);
          g.addColorStop(0, '#242F3D'); g.addColorStop(1, map.wall);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
          const stroke = o.style === 'porcelain' || o.style === 'altar' ? '#E8C67A' :
                         o.style === 'reactor' ? '#7A5CFF' : map.wallStroke;
          ctx.strokeStyle = stroke; ctx.globalAlpha = 0.72; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 0.3; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.68, 0, Math.PI * 2); ctx.stroke();
          if (o.style === 'reactor' || o.style === 'altar') {
            ctx.globalAlpha = 0.85; ctx.strokeStyle = stroke; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 10, time * 0.8, time * 0.8 + Math.PI * 0.65); ctx.stroke();
            ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 10, time * 0.8 + Math.PI, time * 0.8 + Math.PI * 1.65); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    drawOrbs(orbs, time) {
      const ctx = this.ctx;
      for (const o of orbs) {
        const rare = o.v >= S.ORB_BIG;
        const pulse = 0.8 + Math.sin(time * 4 + o.p) * 0.2;
        const r = o.r * pulse;
        ctx.save();
        ctx.shadowColor = rare ? '#FF6FB5' : '#00E5FF';
        ctx.shadowBlur = rare ? 18 : 10;
        ctx.fillStyle = rare ? '#FF6FB5' : '#00E5FF';
        ctx.translate(o.x, o.y);
        ctx.rotate(Math.PI / 4 + time * 0.6);
        ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
        if (rare) {
          ctx.strokeStyle = 'rgba(255,111,181,0.5)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(0, 0, r + 7 + Math.sin(time * 3) * 2, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
    }

    rayDistance(x, y, dx, dy, maxLen, obstacles) {
      for (let d = 6; d <= maxLen; d += 8) {
        const px = x + dx * d, py = y + dy * d;
        for (const o of obstacles) {
          if (o.type === 'rect') {
            if (Math.abs(px - o.x) <= o.w / 2 + 3 && Math.abs(py - o.y) <= o.h / 2 + 3) return d;
          } else if ((px - o.x) ** 2 + (py - o.y) ** 2 <= (o.r + 3) ** 2) return d;
        }
      }
      return maxLen;
    }

    drawBeams(obstacles) {
      const ctx = this.ctx;
      for (const b of this.beams) {
        const dx = Math.cos(b.a), dy = Math.sin(b.a);
        const l = this.rayDistance(b.x, b.y, dx, dy, b.len, obstacles);
        if (l <= 6) continue;
        ctx.save();
        ctx.globalAlpha = b.life / b.max;
        const ex = b.x + dx * l, ey = b.y + dy * l;
        const g = ctx.createLinearGradient(b.x, b.y, ex, ey);
        g.addColorStop(0, b.color); g.addColorStop(0.14, b.color); g.addColorStop(1, 'rgba(255,45,149,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 4; ctx.shadowColor = b.color; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.restore();
      }
    }

    drawRings() {
      const ctx = this.ctx;
      for (const r of this.rings) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, r.life / r.max) * 0.8;
        ctx.strokeStyle = r.color; ctx.lineWidth = 2.5;
        ctx.shadowColor = r.color; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    drawBullets(bullets, obstacles) {
      const ctx = this.ctx;
      for (const b of bullets) {
        const sp = Math.hypot(b.vx, b.vy) || 1;
        const ux = b.vx / sp, uy = b.vy / sp;
        const tail = Math.min(b.l ? 52 : 20, this.rayDistance(b.x, b.y, -ux, -uy, b.l ? 52 : 20, obstacles));
        ctx.save();
        ctx.strokeStyle = b.c; ctx.fillStyle = b.c;
        ctx.shadowColor = b.c; ctx.shadowBlur = b.s === 'm' ? 14 : 10;
        ctx.lineWidth = b.r * 1.5; ctx.globalAlpha = 0.65;
        if (tail > 2) {
          ctx.beginPath(); ctx.moveTo(b.x - ux * tail, b.y - uy * tail); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    drawMonsters(monsters, time) {
      const ctx = this.ctx;
      for (const m of monsters) {
        const R = m.r;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.arc(3, 5, R + 2, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(m.a);

        ctx.shadowColor = m.c; ctx.shadowBlur = m.boss ? 22 : 10;
        const g = ctx.createRadialGradient(-R * 0.3, -R * 0.3, 2, 0, 0, R);
        g.addColorStop(0, '#2A1E2C'); g.addColorStop(1, '#0B0A10');
        ctx.fillStyle = g;
        ctx.strokeStyle = m.c; ctx.lineWidth = m.boss ? 3.5 : 2.2;

        if (m.t === 'swarmer') {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const rr = i % 2 === 0 ? R * 1.25 : R * 0.72;
            if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (m.t === 'stalker') {
          ctx.beginPath();
          ctx.moveTo(R * 1.3, 0); ctx.lineTo(R * 0.1, -R * 0.85); ctx.lineTo(-R * 0.95, -R * 0.55);
          ctx.lineTo(-R * 0.65, 0); ctx.lineTo(-R * 0.95, R * 0.55); ctx.lineTo(R * 0.1, R * 0.85);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (m.t === 'spitter') {
          ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#9CFF57';
          for (const ey of [-R * 0.45, R * 0.45]) {
            ctx.beginPath(); ctx.arc(-R * 0.25, ey, R * 0.25, 0, Math.PI * 2); ctx.fill();
          }
        } else if (m.t === 'brute') {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
            if (i === 0) ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R);
            else ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#E8C67A'; ctx.globalAlpha = 0.7; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, R * 0.62, -1.1, 1.1); ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          // Warden boss
          ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#E8C67A'; ctx.globalAlpha = 0.9; ctx.lineWidth = 3;
          for (let i = -1; i <= 1; i++) {
            const a = time * 0.9 + i * 0.65;
            ctx.beginPath(); ctx.arc(0, 0, R + 12, a, a + 0.85); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#FF2D95';
          ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, Math.PI * 2); ctx.fill();
        }

        ctx.shadowBlur = 0;
        // Eyes
        ctx.fillStyle = m.t === 'swarmer' ? '#fff' : '#E8C67A';
        for (const ey of [-R * 0.3, R * 0.3]) {
          ctx.beginPath(); ctx.arc(R * 0.45, ey, Math.max(2, R * 0.11), 0, Math.PI * 2); ctx.fill();
        }
        if (m.hf) {
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        if (m.boss || m.hp < m.mhp) {
          const bw = m.boss ? 92 : 36, bh = m.boss ? 6 : 3.5;
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(m.x - bw / 2, m.y - R - 14, bw, bh);
          ctx.fillStyle = m.boss ? '#E8C67A' : '#9CFF57';
          ctx.fillRect(m.x - bw / 2, m.y - R - 14, bw * Math.max(0, m.hp / m.mhp), bh);
        }
        if (m.boss) {
          ctx.font = '700 11px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.fillStyle = '#E8C67A';
          ctx.fillText('BLACK RAIN WARDEN', m.x, m.y - R - 20);
        }
      }
    }

    drawPlayers(state, time) {
      const ctx = this.ctx;
      for (const p of state.players) {
        const def = S.CHARACTERS[p.c] || S.CHARACTERS.menglan;
        const R = def.radius;
        const isP1 = p.id === 'p1';
        const ringColor = isP1 ? '#00E5FF' : '#FF6FB5';
        ctx.save();
        ctx.translate(p.x, p.y);

        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.arc(3, 5, R + 2, 0, Math.PI * 2); ctx.fill();

        if (p.dn) {
          ctx.strokeStyle = '#FF2D95'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
          ctx.beginPath(); ctx.arc(0, 0, R + 8, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255,45,149,0.22)';
          ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
          ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = '#FF2D95'; ctx.fillText(p.n + ' DOWNED', 0, -R - 16);
          if (p.rv > 0) {
            ctx.strokeStyle = '#00E5FF'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(0, 0, R + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.rv / S.REVIVE_TIME)); ctx.stroke();
          }
          ctx.restore();
          continue;
        }

        ctx.rotate(p.a);
        ctx.fillStyle = '#0D131A'; ctx.strokeStyle = def.color; ctx.lineWidth = 2;
        for (const ey of [-R * 0.72, R * 0.72]) {
          ctx.beginPath(); ctx.arc(-R * 0.25, ey, R * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = '#1B2531'; ctx.strokeStyle = def.color; ctx.lineWidth = 1.6;
        const barrelLen = p.c === 'huahua' ? R + 34 : R + 23;
        const barrelW = p.c === 'huahua' ? 7 : 9;
        ctx.fillRect(R * 0.45, -barrelW / 2, barrelLen, barrelW);
        ctx.strokeRect(R * 0.45, -barrelW / 2, barrelLen, barrelW);
        ctx.fillStyle = def.color;
        ctx.fillRect(barrelLen + R * 0.45 - 4, -barrelW / 2, 4, barrelW);
        ctx.shadowColor = def.color; ctx.shadowBlur = 15;
        const g = ctx.createRadialGradient(-R * 0.3, -R * 0.3, 2, 0, 0, R);
        g.addColorStop(0, '#232E3C'); g.addColorStop(1, '#0C1118');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ringColor; ctx.lineWidth = 3; ctx.stroke(); ctx.shadowBlur = 0;
        ctx.strokeStyle = def.accent; ctx.globalAlpha = 0.7; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, R * 0.78, -1.05, 1.05); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = def.color;
        for (const ey of [-R * 0.34, R * 0.34]) {
          ctx.beginPath(); ctx.arc(R * 0.48, ey, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.shadowColor = '#FF6FB5'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#FF6FB5';
        ctx.beginPath(); ctx.arc(R * 0.1, 0, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        if (p.hf) {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
        }
        if (p.sp > 0) {
          ctx.strokeStyle = 'rgba(0,229,255,' + (0.35 + Math.sin(time * 8) * 0.2) + ')';
          ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
          ctx.beginPath(); ctx.arc(0, 0, R + 9, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();

        ctx.save();
        ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = ringColor;
        const label = (isP1 ? 'P1 · ' : 'P2 · ') + p.n;
        ctx.fillText(label, p.x, p.y - R - 17);
        const bw = 52, bh = 5;
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(p.x - bw / 2, p.y - R - 12, bw, bh);
        const ratio = Math.max(0, Math.min(1, p.hp / p.mhp));
        ctx.fillStyle = ratio > 0.35 ? ringColor : '#FF2D95';
        ctx.fillRect(p.x - bw / 2, p.y - R - 12, bw * ratio, bh);
        ctx.restore();
      }
    }

    drawParticles() {
      const ctx = this.ctx;
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    drawTexts() {
      const ctx = this.ctx;
      ctx.textAlign = 'center';
      for (const t of this.texts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, t.life / t.max);
        ctx.font = '800 ' + t.size + 'px system-ui, sans-serif';
        ctx.fillStyle = t.color;
        ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 6;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }
    }

    drawBorder(map) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = map.accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, map.w - 36, map.h - 36);
      ctx.restore();
    }

    drawCrosshair(x, y, me) {
      const ctx = this.ctx;
      const col = me ? (me.c === 'p2' ? '#FF6FB5' : '#00E5FF') : '#00E5FF';
      ctx.save();
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.shadowColor = col; ctx.shadowBlur = 6;
      const gap = 7, len = 8;
      ctx.beginPath();
      ctx.moveTo(x - gap - len, y); ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y); ctx.lineTo(x + gap + len, y);
      ctx.moveTo(x, y - gap - len); ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap); ctx.lineTo(x, y + gap + len);
      ctx.stroke();
      ctx.fillStyle = '#FF6FB5';
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawMinimap(state, map, layout) {
      if (!this.mmc) return;
      const ctx = this.mmc;
      const w = this.mm.width, h = this.mm.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#080C12'; ctx.fillRect(0, 0, w, h);
      const sx = w / map.w, sy = h / map.h;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (const o of layout.obstacles) {
        if (o.type === 'rect') ctx.fillRect((o.x - o.w / 2) * sx, (o.y - o.h / 2) * sy, o.w * sx, o.h * sy);
        else { ctx.beginPath(); ctx.arc(o.x * sx, o.y * sy, Math.max(1.5, o.r * sx), 0, Math.PI * 2); ctx.fill(); }
      }
      for (const hz of layout.hazards) {
        ctx.fillStyle = hz.type === 'toxic' ? 'rgba(122,92,255,0.35)' : 'rgba(0,229,255,0.2)';
        if (hz.type === 'toxic') { ctx.beginPath(); ctx.arc(hz.x * sx, hz.y * sy, hz.r * sx, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect((hz.x - hz.w / 2) * sx, (hz.y - hz.h / 2) * sy, hz.w * sx, hz.h * sy);
      }
      ctx.fillStyle = 'rgba(0,229,255,0.35)';
      for (const o of state.orbs) ctx.fillRect(o.x * sx - 1, o.y * sy - 1, 2, 2);
      for (const m of state.monsters) {
        ctx.fillStyle = m.boss ? '#E8C67A' : '#FF4D6D';
        ctx.beginPath(); ctx.arc(m.x * sx, m.y * sy, m.boss ? 4 : 2, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of state.players) {
        if (p.dn) continue;
        ctx.fillStyle = p.id === 'p1' ? '#00E5FF' : '#FF6FB5';
        ctx.beginPath(); ctx.arc(p.x * sx, p.y * sy, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p.x * sx, p.y * sy, 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,229,255,0.5)'; ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    }
  }

  window.PCRenderer = Renderer;
})();
