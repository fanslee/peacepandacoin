/* PEACE CORE: BLACK RAIN — Offline PvE Simulation Engine
 * Authoritative local (or host-side for 2P link). No server, no Node APIs.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shared.js'), require('./maps.js'));
  else root.PCEngine = factory(root.PCShared, root.PPMaps);
})(typeof self !== 'undefined' ? self : globalThis, function (S, M) {
  'use strict';

  const ARENA_MARGIN = S.ARENA_MARGIN;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function len(x, y) { return Math.sqrt(x * x + y * y); }

  function circleRectPush(px, py, r, o) {
    const hw = o.w / 2, hh = o.h / 2;
    const cx = clamp(px, o.x - hw, o.x + hw);
    const cy = clamp(py, o.y - hh, o.y + hh);
    const dx = px - cx, dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2), push = r - d;
      return { x: dx / d * push, y: dy / d * push };
    }
    const left = px - (o.x - hw), right = (o.x + hw) - px;
    const top = py - (o.y - hh), bottom = (o.y + hh) - py;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { x: -(left + r), y: 0 };
    if (m === right) return { x: right + r, y: 0 };
    if (m === top) return { x: 0, y: -(top + r) };
    return { x: 0, y: bottom + r };
  }

  function circleCirclePush(px, py, r, o) {
    const dx = px - o.x, dy = py - o.y;
    const minD = r + o.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD) return null;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return { x: minD, y: 0 };
    const push = minD - d;
    return { x: dx / d * push, y: dy / d * push };
  }

  function hitsObstacle(px, py, r, obstacles) {
    for (const o of obstacles) {
      if (o.type === 'rect') { if (circleRectPush(px, py, r, o)) return o; }
      else if (circleCirclePush(px, py, r, o)) return o;
    }
    return null;
  }

  function pointInHazard(px, py, h) {
    if (h.type === 'toxic') return dist2(px, py, h.x, h.y) <= h.r * h.r;
    return Math.abs(px - h.x) <= h.w / 2 && Math.abs(py - h.y) <= h.h / 2;
  }

  function defaultInput() {
    return { up: false, down: false, left: false, right: false, fire: false, dash: false, reload: false, aim: null, mvx: 0, mvy: 0, autoAim: true };
  }

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.mapId = S.MAPS[opts.mapId] ? opts.mapId : 'neon-bay';
      this.meta = S.MAPS[this.mapId];
      this.diffId = S.DIFFICULTIES[opts.difficulty] ? opts.difficulty : 'veteran';
      this.diff = S.DIFFICULTIES[this.diffId];
      this.layout = M.getMapLayout(this.mapId);
      this.obstacles = this.layout.obstacles;
      this.hazards = this.layout.hazards;
      this.spawns = this.layout.spawns;
      this.seed = (opts.seed || ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0)) >>> 0;
      this.rand = M.rng(this.seed);
      this.playerCount = clamp(Number(opts.players) || 1, 1, 2);
      this.tick = 0;
      this.time = 0;
      this.over = false;
      this.paused = false;
      this.squadWiped = false;
      this.livesEnabled = true;
      this.wave = 0;
      this.lastWave = 0;
      this.waveQuota = 0;
      this.spawned = 0;
      this.spawnTimer = 0;
      this.waveBreak = 1.4;
      this.totalCoin = 0;
      this.totalKills = 0;
      this.seq = 1;
      this.players = [];
      this.monsters = [];
      this.bullets = [];
      this.orbs = [];
      this.events = [];
      this.feed = [];
      this.bossActive = false;

      for (let i = 0; i < this.playerCount; i++) {
        const cid = opts.characters && S.CHARACTERS[opts.characters[i]] ? opts.characters[i] : (i === 0 ? 'menglan' : 'huahua');
        const def = S.CHARACTERS[cid];
        const id = 'p' + (i + 1);
        const name = (opts.names && opts.names[i] && String(opts.names[i]).trim()) ? String(opts.names[i]).trim().slice(0, 14) : (i === 0 ? 'P1' : 'P2');
        const p = {
          id, name, character: cid, color: def.color,
          x: 0, y: 0, vx: 0, vy: 0, aim: 0, radius: def.radius,
          hp: def.hp, maxHp: def.hp, level: 1, xp: 0, nextXp: S.LEVEL_BASE,
          coin: 0, kills: 0, orbs: 0,
          ammo: def.weapon.mag, fireCd: 0, reloadTimer: 0,
          dashCd: 0, dashTimer: 0, dashDx: 0, dashDy: 0,
          spawnProtect: 1.6, hurtFlash: 0, downed: false, revive: 0,
          input: defaultInput()
        };
        this.players.push(p);
        this.placeAtSpawn(p, i);
      }
      this.spawnOrbs(24);
    }

    pushEvent(e) {
      this.events.push(e);
      if (this.events.length > 110) this.events.splice(0, this.events.length - 110);
    }

    pushFeed(text, color, kind) {
      this.feed.unshift({ text, color: color || '#00E5FF', kind: kind || 'info', t: this.time });
      if (this.feed.length > 6) this.feed.length = 6;
    }

    pickSpawn(ent, minClear) {
      const r = (ent.radius || 20) + (minClear || 70);
      let pool = this.spawns.filter(s => !hitsObstacle(s[0], s[1], r, this.obstacles));
      if (!pool.length) pool = this.spawns.filter(s => !hitsObstacle(s[0], s[1], (ent.radius || 20) + 15, this.obstacles));
      if (!pool.length) return this.spawns[0];
      let best = pool[0], bestScore = -Infinity;
      for (const s of pool) {
        let nearest = Infinity;
        for (const p of this.players) {
          if (p === ent) continue;
          const d = dist2(s[0], s[1], p.x, p.y);
          if (d < nearest) nearest = d;
        }
        const score = nearest + this.rand() * 6000;
        if (score > bestScore) { bestScore = score; best = s; }
      }
      return best;
    }

    placeAtSpawn(p, index) {
      const s = this.spawns[(index * 4 + 2) % this.spawns.length];
      const safe = this.pickSpawn(p, 62);
      const use = hitsObstacle(s[0], s[1], p.radius + 20, this.obstacles) ? safe : s;
      p.x = use[0] + (this.rand() - 0.5) * 18;
      p.y = use[1] + (this.rand() - 0.5) * 18;
      p.vx = 0; p.vy = 0;
      p.hp = p.maxHp;
      p.downed = false; p.revive = 0;
      p.ammo = S.CHARACTERS[p.character].weapon.mag;
      p.reloadTimer = 0; p.dashCd = 0; p.dashTimer = 0;
      p.spawnProtect = 1.8;
    }

    setInput(pid, input) {
      const p = this.players.find(x => x.id === pid);
      if (!p || !input) return;
      const inp = p.input;
      inp.up = !!input.up; inp.down = !!input.down;
      inp.left = !!input.left; inp.right = !!input.right;
      inp.fire = !!input.fire;
      inp.reload = !!input.reload;
      inp.autoAim = input.autoAim !== undefined ? !!input.autoAim : inp.autoAim;
      if (typeof input.aim === 'number' && isFinite(input.aim)) inp.aim = input.aim;
      else if (input.aim === null) inp.aim = null;
      if (typeof input.mvx === 'number' && typeof input.mvy === 'number' && isFinite(input.mvx) && isFinite(input.mvy)) {
        const l = len(input.mvx, input.mvy);
        inp.mvx = l > 1 ? input.mvx / l : input.mvx;
        inp.mvy = l > 1 ? input.mvy / l : input.mvy;
      } else { inp.mvx = 0; inp.mvy = 0; }
      if (input.dash && !inp.dash) inp.dash = true;
      if (input.reload && !inp.reload) {
        const w = S.CHARACTERS[p.character].weapon;
        if (p.reloadTimer <= 0 && p.ammo < w.mag) {
          p.reloadTimer = w.reload;
          this.pushEvent({ type: 'reload', x: p.x, y: p.y, id: p.id });
        }
      }
    }

    alivePlayers() { return this.players.filter(p => !p.downed); }

    nearestMonster(x, y, maxDist) {
      let best = null, bd = (maxDist || Infinity) ** 2;
      for (const m of this.monsters) {
        const d = dist2(x, y, m.x, m.y);
        if (d < bd) { bd = d; best = m; }
      }
      return best;
    }

    nearestPlayer(x, y) {
      let best = null, bd = Infinity;
      for (const p of this.players) {
        if (p.downed) continue;
        const d = dist2(x, y, p.x, p.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }

    spawnOrbs(count, pos, value) {
      for (let i = 0; i < count; i++) {
        let x, y;
        if (pos) {
          const a = this.rand() * Math.PI * 2;
          const d = pos.spread ? this.rand() * pos.spread : 0;
          x = pos.x + Math.cos(a) * d;
          y = pos.y + Math.sin(a) * d;
        } else {
          x = y = 0;
          for (let t = 0; t < 30; t++) {
            x = ARENA_MARGIN + 40 + this.rand() * (this.meta.w - (ARENA_MARGIN + 40) * 2);
            y = ARENA_MARGIN + 40 + this.rand() * (this.meta.h - (ARENA_MARGIN + 40) * 2);
            if (!hitsObstacle(x, y, 18, this.obstacles)) break;
          }
        }
        x = clamp(x, ARENA_MARGIN + 20, this.meta.w - ARENA_MARGIN - 20);
        y = clamp(y, ARENA_MARGIN + 20, this.meta.h - ARENA_MARGIN - 20);
        const v = value || (this.rand() < 0.09 ? S.ORB_BIG : S.ORB_SMALL);
        this.orbs.push({ id: this.seq++, x, y, v, r: v >= S.ORB_BIG ? 11 : 7, phase: this.rand() * 6.283 });
      }
    }

    startWave() {
      this.wave = this.lastWave + 1;
      this.lastWave = this.wave;
      const isBoss = this.wave % S.BOSS_EVERY === 0;
      const base = Math.round((5 + this.wave * 2.6) * this.diff.count * (1 + (this.playerCount - 1) * 0.45));
      this.waveQuota = isBoss ? base + 1 : base;
      this.spawned = 0;
      this.spawnTimer = 0.4;
      this.bossActive = isBoss;
      this.pushFeed((isBoss ? 'WAVE ' : 'WAVE ') + this.wave + (isBoss ? ' · WARDEN INCOMING' : ' · HOSTILES INBOUND'), isBoss ? '#E8C67A' : '#00E5FF', 'wave');
      this.pushEvent({ type: 'wave', wave: this.wave, boss: isBoss });
    }

    pickMonsterType() {
      const w = this.wave;
      const pool = [['swarmer', 4], ['stalker', w >= 2 ? 3 : 1], ['spitter', w >= 3 ? 2.4 : 0], ['brute', w >= 4 ? 1.4 : 0]];
      let total = 0;
      for (const [, wt] of pool) total += wt;
      let r = this.rand() * total;
      for (const [id, wt] of pool) { r -= wt; if (r <= 0) return id; }
      return 'swarmer';
    }

    spawnMonster(typeOverride) {
      const type = typeOverride || this.pickMonsterType();
      const def = S.MONSTERS[type];
      const waveScale = 1 + (this.wave - 1) * 0.14;
      const hp = Math.round(def.hp * this.diff.hp * waveScale);
      const p = this.nearestPlayer(this.meta.w / 2, this.meta.h / 2);
      let best = this.spawns[0], bestScore = -Infinity;
      for (const s of this.spawns) {
        if (hitsObstacle(s[0], s[1], def.radius + 10, this.obstacles)) continue;
        let nearest = Infinity;
        for (const pl of this.players) {
          const d = dist2(s[0], s[1], pl.x, pl.y);
          if (d < nearest) nearest = d;
        }
        // Spawn far enough from players, but not at the exact opposite corner every time
        const ideal = 620 * 620;
        const score = -Math.abs(nearest - ideal) / 1000 + this.rand() * 2;
        if (score > bestScore) { bestScore = score; best = s; }
      }
      const m = {
        id: this.seq++, type, name: def.name,
        x: best[0] + (this.rand() - 0.5) * 30, y: best[1] + (this.rand() - 0.5) * 30,
        vx: 0, vy: 0, aim: 0, radius: def.radius,
        hp, maxHp: hp, speed: def.speed * this.diff.speed * (1 + Math.min(0.25, (this.wave - 1) * 0.015)),
        damage: def.damage * this.diff.dmg * (1 + (this.wave - 1) * 0.05),
        color: def.color, accent: def.accent,
        behavior: def.behavior, attackRange: def.attackRange,
        attackCd: def.attackCd * (0.85 + this.rand() * 0.3), attackTimer: 0.5 + this.rand(),
        projSpeed: def.projSpeed || 0, splash: def.splash || 0,
        dashSpeed: def.dashSpeed || 0, dashTimer: 0, dashCd: 2 + this.rand() * 2,
        hurtFlash: 0, boss: !!def.boss, coin: Math.round(def.coin * this.diff.coin), xp: def.xp,
        strafe: this.rand() < 0.5 ? 1 : -1, tStrafe: 1 + this.rand() * 2
      };
      this.monsters.push(m);
      this.pushEvent({ type: 'spawn', x: m.x, y: m.y, color: m.color, boss: m.boss });
      return m;
    }

    resolveEntity(ent, dt, useHazards) {
      let mx = ent.vx * dt, my = ent.vy * dt;
      if (useHazards) {
        for (const h of this.hazards) {
          if (h.type === 'current' && pointInHazard(ent.x, ent.y, h)) {
            mx += h.vx * dt; my += h.vy * dt;
          } else if (h.type === 'toxic' && pointInHazard(ent.x, ent.y, h)) {
            ent.hp -= h.dps * dt * (ent.isPlayer ? 1 : 0.6);
            ent.hurtFlash = 0.1;
            if (ent.isPlayer && ent.spawnProtect <= 0 && ent.hp <= 0) this.downPlayer(ent, 'Acid Pool');
          }
        }
      }
      ent.x += mx; ent.y += my;
      for (let iter = 0; iter < 2; iter++) {
        for (const o of this.obstacles) {
          const push = o.type === 'rect'
            ? circleRectPush(ent.x, ent.y, ent.radius, o)
            : circleCirclePush(ent.x, ent.y, ent.radius, o);
          if (push) { ent.x += push.x; ent.y += push.y; }
        }
      }
      ent.x = clamp(ent.x, ARENA_MARGIN + ent.radius, this.meta.w - ARENA_MARGIN - ent.radius);
      ent.y = clamp(ent.y, ARENA_MARGIN + ent.radius, this.meta.h - ARENA_MARGIN - ent.radius);
    }

    tryDash(p) {
      if (p.dashCd > 0 || p.dashTimer > 0) return;
      const def = S.CHARACTERS[p.character];
      let dx = p.input.mvx || 0, dy = p.input.mvy || 0;
      if (!dx && !dy) {
        dx = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
        dy = (p.input.down ? 1 : 0) - (p.input.up ? 1 : 0);
      }
      const l = len(dx, dy);
      if (l > 0) { dx /= l; dy /= l; }
      else { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
      p.dashDx = dx; p.dashDy = dy;
      p.dashTimer = def.dashTime;
      p.dashCd = def.dashCd;
      this.pushEvent({ type: 'dash', id: p.id, x: p.x, y: p.y, color: def.color });
    }

    firePlayer(p) {
      const def = S.CHARACTERS[p.character];
      const w = def.weapon;
      if (p.reloadTimer > 0 || p.fireCd > 0 || p.downed) return;
      if (p.ammo <= 0) { p.reloadTimer = w.reload; return; }
      p.ammo--;
      p.fireCd = 1 / w.fireRate;
      p.spawnProtect = 0;
      // Refresh auto-aim at the exact firing frame so point-blank monsters passing
      // through the player's position are never missed by a stale angle.
      if (p.input.autoAim) {
        const t = this.nearestMonster(p.x, p.y, 1200);
        if (t) {
          const travel = Math.sqrt(dist2(p.x, p.y, t.x, t.y)) / w.speed;
          p.aim = Math.atan2(t.y + t.vy * travel * 0.55 - p.y, t.x + t.vx * travel * 0.55 - p.x);
        }
      }
      const dmgMult = 1 + (p.level - 1) * 0.07;
      for (let i = 0; i < w.pellets; i++) {
        const ang = p.aim + (this.rand() - 0.5) * 2 * w.spread;
        // Spawn at player center: bullets ignore their owner, and the swept path
        // then covers point-blank monsters orbiting inside the player's radius.
        const muzzle = 0;
        this.bullets.push({
          id: this.seq++, side: 'p', owner: p.id,
          x: p.x + Math.cos(ang) * muzzle, y: p.y + Math.sin(ang) * muzzle,
          vx: Math.cos(ang) * w.speed, vy: Math.sin(ang) * w.speed,
          r: w.bulletRadius, damage: w.damage * dmgMult,
          splash: w.splash || 0, splashDamage: (w.splashDamage || 0) * dmgMult,
          color: w.glow, pierce: w.pierce, hitIds: [], laser: !!w.laser,
          life: w.range / w.speed
        });
      }
      this.pushEvent({
        type: 'shot', x: p.x + Math.cos(p.aim) * (p.radius + 14),
        y: p.y + Math.sin(p.aim) * (p.radius + 14),
        aim: p.aim, color: w.glow, owner: p.id, laser: !!w.laser
      });
      if (p.ammo <= 0) p.reloadTimer = w.reload;
    }

    fireMonsterBullet(m, ang, speed, dmg, radius, color) {
      this.bullets.push({
        id: this.seq++, side: 'm', owner: m.id,
        x: m.x + Math.cos(ang) * (m.radius + 8),
        y: m.y + Math.sin(ang) * (m.radius + 8),
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        r: radius || 6, damage: dmg, splash: 0, splashDamage: 0,
        color: color || '#FF2D95', pierce: 0, hitIds: [], laser: false,
        life: 2.8
      });
    }

    applySplash(b, ix, iy, directId) {
      if (!b.splash) return;
      this.pushEvent({ type: 'splash', x: ix, y: iy, r: b.splash, color: b.color });
      const rr = b.splash * b.splash;
      if (b.side === 'p') {
        for (const m of this.monsters) {
          if (m.hp <= 0 || m.id === directId) continue;
          if (dist2(ix, iy, m.x, m.y) > rr) continue;
          this.hurtMonster(m, b.splashDamage, b.owner, b.color);
        }
      } else {
        for (const p of this.players) {
          if (p.downed || p.spawnProtect > 0) continue;
          if (dist2(ix, iy, p.x, p.y) > rr) continue;
          this.hurtPlayer(p, b.splashDamage, 'Acid Burst');
        }
      }
    }

    hurtMonster(m, dmg, ownerId, color) {
      if (m.hp <= 0) return;
      m.hp -= dmg;
      m.hurtFlash = 0.12;
      this.pushEvent({ type: 'hit', x: m.x, y: m.y, color: color || '#fff', dmg: Math.round(dmg), target: m.id, owner: ownerId });
      if (m.hp <= 0) this.killMonster(m, ownerId);
    }

    killMonster(m, ownerId) {
      m.hp = 0;
      this.totalKills++;
      const owner = this.players.find(p => p.id === ownerId) || this.players[0];
      if (owner) {
        owner.kills++;
        owner.coin += m.coin;
        owner.xp += m.xp;
        this.checkLevel(owner);
      }
      this.totalCoin += m.coin;
      this.spawnOrbs(m.boss ? 10 : (m.type === 'brute' ? 4 : 2), { x: m.x, y: m.y, spread: m.boss ? 130 : 48 }, m.boss ? S.ORB_BIG : undefined);
      this.pushEvent({ type: 'kill', x: m.x, y: m.y, color: m.color, boss: m.boss });
      if (m.boss) {
        this.pushFeed('WARDEN DEFEATED · +' + m.coin + ' ' + S.COIN_NAME, '#E8C67A', 'boss');
        this.bossActive = false;
      }
    }

    hurtPlayer(p, dmg, source) {
      if (p.downed || p.spawnProtect > 0) return;
      p.hp -= dmg;
      p.hurtFlash = 0.14;
      this.pushEvent({ type: 'playerhit', x: p.x, y: p.y, id: p.id, dmg: Math.round(dmg), color: '#FF2D95' });
      if (p.hp <= 0) this.downPlayer(p, source || 'Black Rain');
    }

    downPlayer(p, source) {
      if (p.downed) return;
      p.hp = 0;
      p.downed = true;
      p.revive = 0;
      p.vx = 0; p.vy = 0;
      p.input.fire = false;
      this.pushEvent({ type: 'down', id: p.id, x: p.x, y: p.y, color: '#FF2D95' });
      this.pushFeed(p.name + ' DOWNED · ' + source, '#FF2D95', 'down');
      if (this.players.every(x => x.downed)) {
        /* Lives system: hand control back to the host page so it can spend a
           life and revive the squad, or open the out-of-lives ad panel. */
        if (this.livesEnabled) {
          this.squadWiped = true;
          this.paused = true;
          this.pushEvent({ type: 'squaddown', x: p.x, y: p.y });
          this.pushFeed('SQUAD DOWN · SPENDING A LIFE', '#E8C67A', 'down');
          return;
        }
        this.over = true;
        this.pushEvent({ type: 'gameover', wave: this.wave, coin: this.totalCoin });
        this.pushFeed('SQUAD WIPED · RUN COMPLETE', '#FF2D95', 'over');
      }
    }

    checkLevel(p) {
      while (p.xp >= p.nextXp) {
        p.xp -= p.nextXp;
        p.level++;
        p.maxHp += 10;
        p.hp = Math.min(p.maxHp, p.hp + 28);
        p.nextXp = Math.round(S.LEVEL_BASE * Math.pow(p.level, 1.32));
        this.pushEvent({ type: 'levelup', id: p.id, x: p.x, y: p.y, level: p.level, color: p.color });
      }
    }

    updatePlayer(p, dt) {
      const def = S.CHARACTERS[p.character];
      if (p.downed) {
        // Revive by a living teammate standing nearby
        const mate = this.players.find(o => o !== p && !o.downed);
        if (mate && dist2(p.x, p.y, mate.x, mate.y) <= S.REVIVE_RANGE * S.REVIVE_RANGE) {
          p.revive += dt;
          if (p.revive >= S.REVIVE_TIME) {
            p.downed = false;
            p.revive = 0;
            p.hp = Math.round(p.maxHp * 0.6);
            p.spawnProtect = 2.0;
            p.ammo = def.weapon.mag;
            this.pushEvent({ type: 'revive', id: p.id, x: p.x, y: p.y, color: '#00E5FF' });
            this.pushFeed(p.name + ' REVIVED', '#00E5FF', 'revive');
          }
        } else {
          p.revive = Math.max(0, p.revive - dt * 0.6);
        }
        p.vx = 0; p.vy = 0;
        return;
      }

      // Aim: auto-aim nearest hostile or explicit mouse/stick angle
      const target = this.nearestMonster(p.x, p.y, 1200);
      const wantAuto = p.input.autoAim || !Number.isFinite(p.input.aim);
      if (wantAuto && target) {
        const travel = Math.sqrt(dist2(p.x, p.y, target.x, target.y)) / def.weapon.speed;
        const ax = target.x + target.vx * travel * 0.55 - p.x;
        const ay = target.y + target.vy * travel * 0.55 - p.y;
        p.aim = Math.atan2(ay, ax);
      } else if (Number.isFinite(p.input.aim)) {
        p.aim = p.input.aim;
      } else if (target) {
        p.aim = Math.atan2(target.y - p.y, target.x - p.x);
      }

      if (p.input.dash) { this.tryDash(p); p.input.dash = false; }
      p.fireCd = Math.max(0, p.fireCd - dt);
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.spawnProtect = Math.max(0, p.spawnProtect - dt);
      p.hurtFlash = Math.max(0, p.hurtFlash - dt);
      if (p.reloadTimer > 0) {
        p.reloadTimer -= dt;
        if (p.reloadTimer <= 0) { p.reloadTimer = 0; p.ammo = def.weapon.mag; }
      }

      if (p.dashTimer > 0) {
        p.vx = p.dashDx * def.dashSpeed;
        p.vy = p.dashDy * def.dashSpeed;
        p.dashTimer -= dt;
      } else {
        let ix = p.input.mvx || 0, iy = p.input.mvy || 0;
        if (!ix && !iy) {
          ix = (p.input.right ? 1 : 0) - (p.input.left ? 1 : 0);
          iy = (p.input.down ? 1 : 0) - (p.input.up ? 1 : 0);
          const l = len(ix, iy);
          if (l > 0) { ix /= l; iy /= l; }
        }
        const smooth = Math.min(1, dt * 14);
        p.vx += (ix * def.speed - p.vx) * smooth;
        p.vy += (iy * def.speed - p.vy) * smooth;
      }
      if (p.input.fire) this.firePlayer(p);
      this.resolveEntity(p, dt, true);
    }

    updateMonster(m, dt) {
      const def = S.MONSTERS[m.type];
      m.attackTimer -= dt;
      m.hurtFlash = Math.max(0, m.hurtFlash - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);
      m.tStrafe -= dt;
      if (m.tStrafe <= 0) { m.strafe = this.rand() < 0.5 ? 1 : -1; m.tStrafe = 1.2 + this.rand() * 2; }

      const target = this.nearestPlayer(m.x, m.y);
      if (!target) return;
      const dx = target.x - m.x, dy = target.y - m.y;
      const d = len(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      m.aim = Math.atan2(dy, dx);

      const spd = m.dashTimer > 0 ? m.dashSpeed : m.speed;
      if (m.dashTimer > 0) m.dashTimer -= dt;

      let mx = ux, my = uy;
      if (m.behavior === 'ranged') {
        if (d < 330) { mx = -ux; my = -uy; }
        else if (d < 540) { mx = -uy * m.strafe * 0.8; my = ux * m.strafe * 0.8; }
        if (m.attackTimer <= 0 && d < m.attackRange) {
          const lead = d / m.projSpeed;
          const ang = Math.atan2(target.y + target.vy * lead * 0.5 - m.y, target.x + target.vx * lead * 0.5 - m.x);
          this.fireMonsterBullet(m, ang, m.projSpeed, m.damage, 6, m.color);
          m.attackTimer = m.attackCd;
        }
      } else if (m.behavior === 'boss') {
        if (d > 260) { mx = ux * 0.6 - uy * m.strafe * 0.4; my = uy * 0.6 + ux * m.strafe * 0.4; }
        if (m.attackTimer <= 0) {
          const count = 8 + (this.wave >= 10 ? 2 : 0);
          const base = m.aim + this.rand() * 0.3;
          for (let i = 0; i < count; i++) {
            this.fireMonsterBullet(m, base + (i / count) * Math.PI * 2, m.projSpeed, m.damage * 0.55, 7, '#E8C67A');
          }
          this.pushEvent({ type: 'splash', x: m.x, y: m.y, r: 95, color: '#E8C67A' });
          m.attackTimer = m.attackCd;
          if (this.monsters.length < 16) {
            this.spawnMonster('swarmer');
            this.spawnMonster('swarmer');
          }
        }
      } else if (m.behavior === 'charge') {
        if (m.dashCd <= 0 && d < 420 && d > 100) {
          m.dashTimer = 0.38;
          m.dashCd = 3.1;
          this.pushEvent({ type: 'dash', x: m.x, y: m.y, color: m.color, id: m.id });
        }
      } else if (m.behavior === 'heavy') {
        if (m.attackTimer <= 0 && d < m.attackRange + target.radius) {
          this.hurtPlayer(target, m.damage, def.name);
          this.pushEvent({ type: 'splash', x: target.x, y: target.y, r: m.splash, color: '#FF2D95' });
          for (const o of this.players) {
            if (o.downed || o === target || o.spawnProtect > 0) continue;
            if (dist2(o.x, o.y, target.x, target.y) <= m.splash * m.splash) this.hurtPlayer(o, m.damage * 0.5, def.name);
          }
          m.attackTimer = m.attackCd;
        }
      }

      // Probe ahead; if a wall blocks, slide along the tangent
      const px = m.x + mx * (m.radius + 46), py = m.y + my * (m.radius + 46);
      if (hitsObstacle(px, py, m.radius * 0.8, this.obstacles)) {
        const s = m.strafe;
        mx = -uy * s; my = ux * s;
      }
      const l = len(mx, my) || 1;
      m.vx = (mx / l) * spd;
      m.vy = (my / l) * spd;
      this.resolveEntity(m, dt, false);

      // Contact damage (non-heavy, non-ranged)
      if (m.behavior !== 'ranged' && m.behavior !== 'heavy' && m.attackTimer <= 0) {
        const rr = m.radius + target.radius;
        if (dist2(m.x, m.y, target.x, target.y) <= rr * rr) {
          this.hurtPlayer(target, m.damage, def.name);
          m.attackTimer = m.attackCd;
        }
      }
    }

    updateBullets(dt) {
      const keep = [];
      for (const b of this.bullets) {
        const px = b.x, py = b.y;
        const nx = px + b.vx * dt, ny = py + b.vy * dt;
        b.life -= dt;
        const steps = Math.max(1, Math.ceil(len(nx - px, ny - py) / 6));
        let dead = false;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          b.x = px + (nx - px) * t;
          b.y = py + (ny - py) * t;
          if (b.x < ARENA_MARGIN || b.y < ARENA_MARGIN ||
              b.x > this.meta.w - ARENA_MARGIN || b.y > this.meta.h - ARENA_MARGIN) {
            dead = true; break;
          }
          if (hitsObstacle(b.x, b.y, b.r, this.obstacles)) {
            this.pushEvent({ type: 'spark', x: b.x, y: b.y, color: b.color });
            this.applySplash(b, b.x, b.y, null);
            dead = true; break;
          }
          if (b.side === 'p') {
            for (const m of this.monsters) {
              if (m.hp <= 0 || b.hitIds.includes(m.id)) continue;
              const rr = m.radius + b.r;
              if (dist2(b.x, b.y, m.x, m.y) <= rr * rr) {
                b.hitIds.push(m.id);
                this.hurtMonster(m, b.damage, b.owner, b.color);
                this.applySplash(b, b.x, b.y, m.id);
                if (b.pierce > 0) b.pierce--;
                else { dead = true; break; }
              }
            }
          } else {
            for (const p of this.players) {
              if (p.downed || p.spawnProtect > 0 || b.hitIds.includes(p.id)) continue;
              const rr = p.radius + b.r;
              if (dist2(b.x, b.y, p.x, p.y) <= rr * rr) {
                b.hitIds.push(p.id);
                this.hurtPlayer(p, b.damage, 'Monster Fire');
                this.applySplash(b, b.x, b.y, p.id);
                dead = true; break;
              }
            }
          }
          if (dead) break;
        }
        if (!dead && b.life > 0) keep.push(b);
      }
      this.bullets = keep;
      this.monsters = this.monsters.filter(m => m.hp > 0);
    }

    updateOrbs(dt) {
      const keep = [];
      for (const o of this.orbs) {
        let eaten = false;
        for (const p of this.players) {
          if (p.downed) continue;
          const d2 = dist2(o.x, o.y, p.x, p.y);
          if (d2 < 165 * 165 && d2 > 1) {
            const d = Math.sqrt(d2);
            const pull = 420 * dt * (165 / d);
            o.x += (p.x - o.x) / d * pull;
            o.y += (p.y - o.y) / d * pull;
          }
          const rr = p.radius + o.r + 6;
          if (d2 <= rr * rr) {
            const gain = Math.round(o.v * this.diff.coin);
            p.coin += gain;
            p.orbs++;
            p.xp += o.v;
            p.hp = Math.min(p.maxHp, p.hp + (o.v >= S.ORB_BIG ? 7 : 1.6));
            this.totalCoin += gain;
            this.checkLevel(p);
            this.pushEvent({ type: 'orb', id: p.id, x: o.x, y: o.y, v: gain, big: o.v >= S.ORB_BIG });
            eaten = true;
            break;
          }
        }
        if (!eaten) keep.push(o);
      }
      this.orbs = keep;
      if (this.orbs.length < 28) this.spawnOrbs(1);
    }

    separateMonsters() {
      const ms = this.monsters;
      for (let i = 0; i < ms.length; i++) {
        const a = ms[i];
        if (a.hp <= 0) continue;
        for (let j = i + 1; j < ms.length; j++) {
          const b = ms[j];
          if (b.hp <= 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const minD = (a.radius + b.radius) * 0.86;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2) || 0.01;
          const push = (minD - d) * 0.32;
          const ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
        }
      }
      for (const m of ms) {
        m.x = clamp(m.x, ARENA_MARGIN + m.radius, this.meta.w - ARENA_MARGIN - m.radius);
        m.y = clamp(m.y, ARENA_MARGIN + m.radius, this.meta.h - ARENA_MARGIN - m.radius);
      }
    }

    step(dt) {
      if (this.over || this.paused) return;
      dt = clamp(Number(dt) || 0.016, 0.001, 0.05);
      this.tick++;
      this.time += dt;
      this.events = [];

      for (const p of this.players) this.updatePlayer(p, dt);

      if (this.wave === 0) {
        this.waveBreak -= dt;
        if (this.waveBreak <= 0) this.startWave();
      } else {
        this.spawnTimer -= dt;
        if (this.spawned < this.waveQuota && this.spawnTimer <= 0 && this.monsters.length < 26) {
          const isBossSpawn = this.bossActive && this.spawned === this.waveQuota - 1;
          this.spawnMonster(isBossSpawn ? 'warden' : null);
          this.spawned++;
          this.spawnTimer = this.diff.interval * (isBossSpawn ? 1.5 : 0.85 + this.rand() * 0.5);
        }
        if (this.spawned >= this.waveQuota && this.monsters.length === 0) {
          const bonus = Math.round(this.diff.waveBonus * this.wave);
          this.totalCoin += bonus;
          for (const p of this.players) {
            if (!p.downed) p.coin += bonus;
          }
          this.pushFeed('WAVE ' + this.wave + ' CLEAR · +' + bonus + ' ' + S.COIN_NAME, '#00E5FF', 'wave');
          this.pushEvent({ type: 'waveclear', wave: this.wave, bonus });
          this.wave = 0;
          this.waveBreak = 3.0;
        }
      }

      for (const m of this.monsters) {
        if (this.over) break;
        this.updateMonster(m, dt);
      }
      this.separateMonsters();
      this.updateBullets(dt);
      this.updateOrbs(dt);
    }

    snapshot() {
      return {
        map: this.mapId, diff: this.diffId, wave: this.lastWave, active: this.wave > 0 ? 1 : 0,
        waveBreak: this.waveBreak, quota: this.waveQuota, spawned: this.spawned,
        coin: this.totalCoin, kills: this.totalKills, over: this.over, paused: this.paused,
        time: Math.round(this.time * 100) / 100,
        players: this.players.map(p => ({
          id: p.id, n: p.name, c: p.character, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10,
          vx: Math.round(p.vx), vy: Math.round(p.vy), a: Math.round(p.aim * 1000) / 1000,
          hp: Math.round(p.hp), mhp: p.maxHp, lv: p.level, xp: p.xp, nx: p.nextXp,
          coin: p.coin, k: p.kills, am: p.ammo, rl: Math.round(p.reloadTimer * 100) / 100,
          dc: Math.round(p.dashCd * 100) / 100, sp: Math.round(p.spawnProtect * 100) / 100,
          hf: p.hurtFlash > 0 ? 1 : 0, dn: p.downed ? 1 : 0, rv: Math.round(p.revive * 100) / 100
        })),
        monsters: this.monsters.map(m => ({
          id: m.id, t: m.type, x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10,
          vx: Math.round(m.vx), vy: Math.round(m.vy), a: Math.round(m.aim * 1000) / 1000,
          hp: Math.round(m.hp), mhp: m.maxHp, r: m.radius, c: m.color,
          hf: m.hurtFlash > 0 ? 1 : 0, boss: m.boss ? 1 : 0
        })),
        bullets: this.bullets.map(b => ({
          i: b.id, x: Math.round(b.x), y: Math.round(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy),
          r: b.r, c: b.color, s: b.side, l: b.laser ? 1 : 0
        })),
        orbs: this.orbs.map(o => ({ i: o.id, x: o.x, y: o.y, v: o.v, r: o.r, p: o.phase })),
        events: this.events,
        feed: this.feed
      };
    }
  }

  return { Game, hitsObstacle, defaultInput, clamp, dist2, len };
});
