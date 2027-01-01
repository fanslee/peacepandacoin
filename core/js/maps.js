/* Pure-browser map layouts (same geometry as the online 2D arena) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shared.js'));
  else root.PPMaps = factory(root.PCShared);
})(typeof self !== 'undefined' ? self : globalThis, function (S) {
  'use strict';

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rect(x, y, w, h, style) { return { type: 'rect', x, y, w, h, style: style || 'wall' }; }
  function circle(x, y, r, style) { return { type: 'circle', x, y, r, style: style || 'pillar' }; }

  function buildNeonBay() {
    const obstacles = [];
    const coords = [-820, -440, 0, 440, 820];
    for (const x of coords) for (const y of coords) {
      if (Math.abs(x) <= 440 && Math.abs(y) <= 440) continue;
      const w = 190 + ((Math.abs(x) + Math.abs(y)) % 50);
      const h = 170 + ((Math.abs(x) * 3 + Math.abs(y)) % 60);
      obstacles.push(rect(x, y, w, h, (x * y > 0) ? 'neon' : 'wall'));
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) obstacles.push(circle(sx * 300, sy * 300, 32, 'pillar'));
    obstacles.push(rect(0, 0, 128, 128, 'core-monument'));
    return {
      obstacles, hazards: [],
      spawns: [[-960,-960],[960,-960],[-960,960],[960,960],[0,-960],[0,960],[-960,0],[960,0],
               [-560,-560],[560,-560],[-560,560],[560,560]]
    };
  }

  function buildBlackRain() {
    return {
      obstacles: [
        circle(0, 0, 132, 'reactor'),
        rect(-620, -520, 560, 72, 'wall'), rect(620, -520, 560, 72, 'wall'),
        rect(-620, 520, 560, 72, 'wall'), rect(620, 520, 560, 72, 'wall'),
        rect(-1020, 0, 72, 360, 'wall'), rect(1020, 0, 72, 360, 'wall'),
        circle(-440, -260, 64, 'tank'), circle(440, 260, 64, 'tank'),
        circle(440, -260, 64, 'tank'), circle(-440, 260, 64, 'tank'),
        rect(-180, -760, 180, 90, 'wall'), rect(180, 760, 180, 90, 'wall')
      ],
      hazards: [
        { type: 'toxic', x: -800, y: -300, r: 118, dps: 14 },
        { type: 'toxic', x: 820, y: 320, r: 118, dps: 14 },
        { type: 'toxic', x: 40, y: 720, r: 96, dps: 14 },
        { type: 'current', x: -420, y: -760, w: 520, h: 130, vx: 175, vy: 0 },
        { type: 'current', x: 420, y: 760, w: 520, h: 130, vx: -175, vy: 0 }
      ],
      spawns: [[-1080,-860],[1080,-860],[-1080,860],[1080,860],[0,-880],[0,880],[-1100,-80],[1100,80],
               [-820,-680],[820,680],[-260,-420],[260,420],[-260,420],[260,-420]]
    };
  }

  function buildHeritageVault() {
    const obstacles = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      obstacles.push(circle(sx * 270, sy * 270, 38, 'porcelain'));
      obstacles.push(circle(sx * 620, sy * 620, 46, 'porcelain'));
      obstacles.push(rect(sx * 580, sy * 200, 70, 260, 'lattice'));
      obstacles.push(rect(sx * 200, sy * 580, 260, 70, 'lattice'));
      obstacles.push(rect(sx * 800, sy * 800, 130, 130, 'lattice'));
    }
    obstacles.push(circle(0, 0, 105, 'altar'));
    return {
      obstacles, hazards: [],
      spawns: [[-860,0],[860,0],[0,-860],[0,860],[-860,-860],[860,-860],[-860,860],[860,860],
               [-420,-860],[420,860],[-860,420],[860,-420],[-420,420],[420,-420]]
    };
  }

  function buildDeepSong() {
    const rand = rng(20490909);
    const obstacles = [];
    const clusters = [[-900,-520],[780,-560],[-860,540],[880,500],[0,-640],[0,640],[-420,0],[420,0],[0,0]];
    for (const [cx, cy] of clusters) {
      const count = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < count; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = i === 0 ? 0 : 45 + rand() * 85;
        obstacles.push(circle(
          Math.round(cx + Math.cos(ang) * dist),
          Math.round(cy + Math.sin(ang) * dist),
          Math.round(34 + rand() * 40), 'coral'
        ));
      }
    }
    return {
      obstacles,
      hazards: [
        { type: 'current', x: -700, y: -150, w: 500, h: 260, vx: 0, vy: -140 },
        { type: 'current', x: 700, y: 150, w: 500, h: 260, vx: 0, vy: 140 },
        { type: 'current', x: 0, y: 0, w: 340, h: 520, vx: 135, vy: 0 }
      ],
      spawns: [[-1150,-720],[1150,-720],[-1150,720],[1150,720],[-1180,0],[1180,0],[0,-760],[0,760],
               [-620,-600],[620,-600],[-620,600],[620,600],[-120,-280],[120,280]]
    };
  }

  function buildPeaceMemorial() {
    const obstacles = [
      circle(0, 0, 92, 'altar'),
      rect(-430, 0, 110, 220, 'wall'), rect(430, 0, 110, 220, 'wall'),
      rect(0, -430, 220, 110, 'wall'), rect(0, 430, 220, 110, 'wall'),
      rect(-780, -420, 280, 90, 'neon'), rect(780, -420, 280, 90, 'neon'),
      rect(-780, 420, 280, 90, 'neon'), rect(780, 420, 280, 90, 'neon'),
      rect(-420, -780, 90, 280, 'wall'), rect(420, -780, 90, 280, 'wall'),
      rect(-420, 780, 90, 280, 'wall'), rect(420, 780, 90, 280, 'wall')
    ];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      obstacles.push(circle(sx * 210, sy * 210, 28, 'pillar'));
      obstacles.push(circle(sx * 920, sy * 920, 44, 'porcelain'));
    }
    return {
      obstacles, hazards: [],
      spawns: [[-960,-960],[960,-960],[-960,960],[960,960],[0,-960],[0,960],[-960,0],[960,0],
               [-620,-620],[620,-620],[-620,620],[620,620],[-260,-760],[260,760]]
    };
  }

  function buildMiaoSilver() {
    const obstacles = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (i % 3 === 1) continue;
      obstacles.push(circle(Math.round(Math.cos(a) * 560), Math.round(Math.sin(a) * 560), 54, 'porcelain'));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      obstacles.push(circle(Math.round(Math.cos(a) * 270), Math.round(Math.sin(a) * 270), 40, 'porcelain'));
    }
    obstacles.push(rect(0, 0, 132, 132, 'lattice'));
    obstacles.push(rect(-880, 0, 90, 260, 'wall'), rect(880, 0, 90, 260, 'wall'));
    return {
      obstacles,
      hazards: [
        { type: 'toxic', x: -830, y: -620, r: 108, dps: 14 },
        { type: 'toxic', x: 830, y: 620, r: 108, dps: 14 },
        { type: 'current', x: 0, y: -760, w: 640, h: 120, vx: 165, vy: 0 },
        { type: 'current', x: 0, y: 760, w: 640, h: 120, vx: -165, vy: 0 }
      ],
      spawns: [[-980,-820],[980,-820],[-980,820],[980,820],[-980,0],[980,0],[0,-880],[0,880],
               [-700,-400],[700,-400],[-700,400],[700,400],[-360,-820],[360,820]]
    };
  }

  const BUILDERS = {
    'neon-bay': buildNeonBay,
    'black-rain': buildBlackRain,
    'heritage-vault': buildHeritageVault,
    'deep-song': buildDeepSong,
    'peace-memorial': buildPeaceMemorial,
    'miao-silver': buildMiaoSilver
  };

  let cache = {};
  function getMapLayout(mapId) {
    if (cache[mapId]) return cache[mapId];
    const meta = S.MAPS[mapId] || S.MAPS['neon-bay'];
    const builder = BUILDERS[mapId] || buildNeonBay;
    const raw = builder();
    const ox = meta.w / 2, oy = meta.h / 2;
    const shift = o => Object.assign({}, o, { x: o.x + ox, y: o.y + oy });
    const out = {
      obstacles: raw.obstacles.map(shift),
      hazards: raw.hazards.map(shift),
      spawns: raw.spawns.map(([x, y]) => [x + ox, y + oy])
    };
    cache[mapId] = out;
    return out;
  }

  return { getMapLayout, rng };
});
