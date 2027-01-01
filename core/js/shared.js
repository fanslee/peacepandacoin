/* PEACE CORE: BLACK RAIN — H5 Solo / Co-op Ops
 * Shared static configuration (American English, Coin = PeacePandaCoin / PPC)
 * Works in browser (window.PCShared) and Node (module.exports) for tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PCShared = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const COIN_NAME = 'Coin';
  const COIN_CODE = 'PPC';
  const COIN_FULL = 'PeacePandaCoin';

  const COLORS = {
    cyan: '#00E5FF',
    magenta: '#FF2D95',
    purple: '#7A5CFF',
    core: '#FF6FB5',
    gold: '#E8C67A',
    ink: '#07090D',
    acid: '#9CFF57'
  };

  const CHARACTERS = {
    menglan: {
      id: 'menglan', name: 'Cyber Menglan', en: 'CYBER MENGLAN', code: 'PPF-01',
      role: 'ASSAULT / COMMAND', tagline: 'Peace is a choice, not a weakness.',
      color: '#00E5FF', accent: '#FF6FB5',
      hp: 140, speed: 244, radius: 22, dashCd: 2.2, dashSpeed: 680, dashTime: 0.17,
      weapon: {
        name: 'Pulse Rifle', damage: 12, fireRate: 7.2, speed: 980, spread: 0.05,
        pellets: 1, mag: 30, reload: 1.15, range: 960, pierce: 0,
        glow: '#00E5FF', bulletRadius: 4
      }
    },
    huahua: {
      id: 'huahua', name: 'Cyber Huahua', en: 'CYBER HUAHUA', code: 'PPF-02',
      role: 'SNIPER / INFILTRATION', tagline: 'She says the least. Her rifle says the rest.',
      color: '#FF2D95', accent: '#00E5FF',
      hp: 115, speed: 228, radius: 20, dashCd: 2.7, dashSpeed: 640, dashTime: 0.16,
      weapon: {
        name: 'Mag-Rail Sniper', damage: 56, fireRate: 1.1, speed: 1680, spread: 0.006,
        pellets: 1, mag: 6, reload: 1.6, range: 1700, pierce: 2,
        glow: '#FF2D95', bulletRadius: 5, laser: true
      }
    },
  };

  const MAPS = {
    'neon-bay': {
      id: 'neon-bay', name: 'Neon Bay', en: 'NEON BAY', season: 'SEASON 01',
      tag: 'URBAN COVER', desc: 'Impact site of the black core. Dense neon blocks and a central monument.',
      w: 2200, h: 2200, bg: '#0A0E15', grid: 'rgba(0,229,255,0.055)',
      wall: '#1A2431', wallStroke: '#00E5FF', fog: 'rgba(0,229,255,0.04)',
      accent: '#00E5FF', accent2: '#FF2D95', orbRate: 1.0
    },
    'black-rain': {
      id: 'black-rain', name: 'Black Rain Foundry', en: 'BLACK RAIN FOUNDRY', season: 'SEASON 03',
      tag: 'HAZARD ZONE', desc: 'Luminous hatchery ruins. Conveyor currents push your position; acid pools burn.',
      w: 2400, h: 2000, bg: '#0B0A12', grid: 'rgba(122,92,255,0.06)',
      wall: '#221C32', wallStroke: '#7A5CFF', fog: 'rgba(122,92,255,0.05)',
      accent: '#7A5CFF', accent2: '#FF2D95', orbRate: 1.15
    },
    'heritage-vault': {
      id: 'heritage-vault', name: 'Heritage Vault', en: 'HERITAGE VAULT', season: 'SEASON 06',
      tag: 'SYMMETRIC', desc: 'Porcelain glaze and silver lattice pillars. Open center, long sightlines.',
      w: 2000, h: 2000, bg: '#0A1016', grid: 'rgba(232,198,122,0.05)',
      wall: '#1B2730', wallStroke: '#E8C67A', fog: 'rgba(232,198,122,0.035)',
      accent: '#E8C67A', accent2: '#00E5FF', orbRate: 1.05
    },
    'deep-song': {
      id: 'deep-song', name: 'Deep Song Trench', en: 'DEEP SONG TRENCH', season: 'SEASON 09',
      tag: 'LONG RANGE', desc: 'Whale song echoes through an abyssal trench. Coral clusters are your only cover.',
      w: 2600, h: 1800, bg: '#070F17', grid: 'rgba(0,229,255,0.045)',
      wall: '#132635', wallStroke: '#00E5FF', fog: 'rgba(0,229,255,0.045)',
      accent: '#00E5FF', accent2: '#7A5CFF', orbRate: 0.9
    },
    'peace-memorial': {
      id: 'peace-memorial', name: 'Peace Memorial', en: 'PEACE MEMORIAL', season: 'SEASON 02',
      tag: 'CROSS CANNONS', desc: 'Cross corridors around the central Peace Core monument. High Coin density.',
      w: 2200, h: 2200, bg: '#0A0D14', grid: 'rgba(0,229,255,0.05)',
      wall: '#1B2530', wallStroke: '#00E5FF', fog: 'rgba(0,229,255,0.04)',
      accent: '#00E5FF', accent2: '#FF6FB5', orbRate: 1.3
    },
    'miao-silver': {
      id: 'miao-silver', name: 'Miao Silver Forge', en: 'MIAO SILVER FORGE', season: 'SEASON 07',
      tag: 'RING ARENA', desc: 'Concentric silver rings and forge currents. Close-quarters brawls.',
      w: 2200, h: 2000, bg: '#0C1015', grid: 'rgba(232,198,122,0.05)',
      wall: '#232933', wallStroke: '#E8C67A', fog: 'rgba(232,198,122,0.035)',
      accent: '#E8C67A', accent2: '#7A5CFF', orbRate: 1.1
    }
  };

  const DIFFICULTIES = {
    recruit: {
      id: 'recruit', name: 'Recruit', en: 'RECRUIT', stars: 1,
      desc: 'Forgiving swarms. Learn the maps and your weapon.',
      hp: 0.70, dmg: 0.55, speed: 0.88, count: 0.72, interval: 1.50, coin: 1.0, waveBonus: 45
    },
    veteran: {
      id: 'veteran', name: 'Veteran', en: 'VETERAN', stars: 2,
      desc: 'Balanced pressure. The intended co-op experience.',
      hp: 1.00, dmg: 0.90, speed: 1.00, count: 1.00, interval: 1.20, coin: 1.5, waveBonus: 80
    },
    elite: {
      id: 'elite', name: 'Elite', en: 'ELITE', stars: 3,
      desc: 'Denser packs, tougher brutes, faster spawns.',
      hp: 1.35, dmg: 1.20, speed: 1.08, count: 1.30, interval: 1.00, coin: 2.2, waveBonus: 140
    },
    nightmare: {
      id: 'nightmare', name: 'Nightmare', en: 'NIGHTMARE', stars: 4,
      desc: 'Relentless black rain. For squads who want the top of the board.',
      hp: 1.80, dmg: 1.65, speed: 1.16, count: 1.60, interval: 0.82, coin: 3.2, waveBonus: 220
    }
  };

  const MONSTERS = {
    swarmer: {
      id: 'swarmer', name: 'Blight Swarmer', hp: 26, speed: 262, radius: 13,
      damage: 7, color: '#9CFF57', accent: '#3A7D22', coin: 12, xp: 8,
      behavior: 'chase', attackRange: 0, attackCd: 0.65
    },
    stalker: {
      id: 'stalker', name: 'Gloom Stalker', hp: 62, speed: 208, radius: 20,
      damage: 15, color: '#7A5CFF', accent: '#FF2D95', coin: 24, xp: 16,
      behavior: 'charge', attackRange: 0, attackCd: 1.25, dashSpeed: 470
    },
    spitter: {
      id: 'spitter', name: 'Acid Spitter', hp: 48, speed: 150, radius: 18,
      damage: 12, color: '#FF6FB5', accent: '#9CFF57', coin: 28, xp: 18,
      behavior: 'ranged', attackRange: 620, attackCd: 1.75, projSpeed: 560
    },
    brute: {
      id: 'brute', name: 'Ruin Brute', hp: 175, speed: 128, radius: 30,
      damage: 26, color: '#FF2D95', accent: '#E8C67A', coin: 55, xp: 34,
      behavior: 'heavy', attackRange: 96, attackCd: 1.55, splash: 92
    },
    warden: {
      id: 'warden', name: 'Black Rain Warden', hp: 680, speed: 112, radius: 44,
      damage: 30, color: '#E8C67A', accent: '#FF2D95', coin: 300, xp: 120,
      behavior: 'boss', attackRange: 700, attackCd: 2.0, projSpeed: 480, boss: true
    }
  };

  return {
    COIN_NAME, COIN_CODE, COIN_FULL, COLORS,
    CHARACTERS, MAPS, DIFFICULTIES, MONSTERS,
    TICK_RATE: 60,
    LEVEL_BASE: 70,
    ORB_SMALL: 5,
    ORB_BIG: 25,
    ARENA_MARGIN: 36,
    BOSS_EVERY: 5,
    REVIVE_TIME: 4.0,
    REVIVE_RANGE: 95
  };
});
