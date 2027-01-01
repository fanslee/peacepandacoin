/* Coin record store — PeacePandaCoin / PPC
 * Two layers:
 *   1. local      — localStorage, always works, offline, export/import JSON.
 *   2. cloud      — optional global board through Supabase RPC (see config.js).
 *                   Only fires when window.PPC_CORE_SUPABASE.enabled is true and
 *                   a run ticket was issued at game start (see cloudStart).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PCCoinBoard = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const KEY = 'ppc_coin_leaderboard_v1';
  const TOKEN_KEY = 'ppc_core_player_token_v1';
  const RUN_KEY = 'ppc_core_run_v1';

  /* ---------------- local ---------------- */
  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function write(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr.slice(0, 100))); return true; }
    catch (e) { return false; }
  }

  function add(entry) {
    const e = {
      id: Date.now() + '-' + Math.floor(Math.random() * 10000),
      name: String(entry.name || 'P1').slice(0, 16),
      coin: Math.max(0, Math.round(Number(entry.coin) || 0)),
      wave: Math.max(0, Math.round(Number(entry.wave) || 0)),
      kills: Math.max(0, Math.round(Number(entry.kills) || 0)),
      map: String(entry.map || 'neon-bay'),
      difficulty: String(entry.difficulty || 'veteran'),
      players: Math.max(1, Math.min(2, Number(entry.players) || 1)),
      mode: String(entry.mode || 'solo'),
      date: new Date().toISOString()
    };
    const arr = read();
    arr.push(e);
    arr.sort((a, b) => b.coin - a.coin || b.wave - a.wave || b.kills - a.kills);
    write(arr);
    return e;
  }

  function list(filter) {
    let arr = read();
    if (filter) {
      if (filter.difficulty && filter.difficulty !== 'all') arr = arr.filter(x => x.difficulty === filter.difficulty);
      if (filter.map && filter.map !== 'all') arr = arr.filter(x => x.map === filter.map);
      if (filter.players && filter.players !== 'all') arr = arr.filter(x => String(x.players) === String(filter.players));
    }
    return arr.slice(0, 30);
  }

  function stats() {
    const arr = read();
    if (!arr.length) return { runs: 0, best: 0, total: 0, bestWave: 0, totalKills: 0 };
    return {
      runs: arr.length,
      best: Math.max(...arr.map(x => x.coin || 0)),
      total: arr.reduce((s, x) => s + (x.coin || 0), 0),
      bestWave: Math.max(...arr.map(x => x.wave || 0)),
      totalKills: arr.reduce((s, x) => s + (x.kills || 0), 0)
    };
  }

  function exportJSON() {
    return JSON.stringify({ app: 'PeacePandaCoin', code: 'PPC', version: 1, entries: read() }, null, 2);
  }

  function importJSON(text) {
    const obj = JSON.parse(String(text || ''));
    const incoming = Array.isArray(obj) ? obj : obj.entries;
    if (!Array.isArray(incoming)) throw new Error('Invalid backup file');
    const arr = read();
    const ids = new Set(arr.map(x => x.id));
    let added = 0;
    for (const raw of incoming) {
      const e = {
        id: raw.id || (Date.now() + '-' + Math.floor(Math.random() * 100000)),
        name: String(raw.name || 'P1').slice(0, 16),
        coin: Math.max(0, Math.round(Number(raw.coin) || 0)),
        wave: Math.max(0, Math.round(Number(raw.wave) || 0)),
        kills: Math.max(0, Math.round(Number(raw.kills) || 0)),
        map: String(raw.map || 'neon-bay'),
        difficulty: String(raw.difficulty || 'veteran'),
        players: Number(raw.players) || 1,
        mode: String(raw.mode || 'solo'),
        date: raw.date || new Date().toISOString()
      };
      if (!ids.has(e.id)) { arr.push(e); ids.add(e.id); added++; }
    }
    arr.sort((a, b) => b.coin - a.coin || b.wave - a.wave);
    write(arr);
    return added;
  }

  function clear() { write([]); }

  /* ---------------- cloud (optional) ---------------- */
  function cfg() {
    const c = (typeof window !== 'undefined') ? window.PPC_CORE_SUPABASE : null;
    return (c && c.enabled && c.url && c.key) ? c : null;
  }
  function ready() { return !!cfg(); }

  function uuid() {
    try {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
    });
  }

  function token() {
    try {
      let t = localStorage.getItem(TOKEN_KEY);
      if (!t || t.length < 32) { t = uuid(); localStorage.setItem(TOKEN_KEY, t); }
      return t;
    } catch (e) { return uuid(); }
  }

  function rpc(name, body) {
    const c = cfg();
    const url = String(c.url).replace(/\/+$/, '') + '/rest/v1/rpc/' + name;
    return fetch(url, {
      method: 'POST',
      headers: {
        'apikey': c.key,
        'Authorization': 'Bearer ' + c.key,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body || {})
    }).then(res => {
      if (!res.ok) throw new Error('leaderboard ' + res.status);
      return res.json();
    });
  }

  // Call when a run starts: banks a one-time ticket and the wall-clock start time.
  function cloudStart(map, difficulty) {
    if (!ready()) return Promise.resolve(null);
    return rpc('core_start_run', {
      p_token: token(),
      p_map: map ? String(map).slice(0, 40) : null,
      p_difficulty: difficulty ? String(difficulty).slice(0, 20) : null
    }).then(r => {
      if (!r || !r.ok) return null;
      try { localStorage.setItem(RUN_KEY, JSON.stringify({ run: r.run, at: Date.now() })); } catch (e) {}
      return r.run;
    }).catch(() => null);
  }

  // Call when the run ends. Returns {ok,best,pos,total} or null.
  function cloudSubmit(payload) {
    if (!ready()) return Promise.resolve(null);
    let ticket = null;
    try { ticket = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); } catch (e) {}
    if (!ticket || !ticket.run) return Promise.resolve(null);
    const seconds = Math.max(1, Math.round((Date.now() - (ticket.at || Date.now())) / 1000));
    return rpc('core_submit_score', {
      p_token: token(),
      p_run: ticket.run,
      p_coin: Math.max(0, Math.round(Number(payload.coin) || 0)),
      p_wave: Math.max(0, Math.round(Number(payload.wave) || 0)),
      p_kills: Math.max(0, Math.round(Number(payload.kills) || 0)),
      p_map: payload.map ? String(payload.map).slice(0, 40) : null,
      p_difficulty: payload.difficulty ? String(payload.difficulty).slice(0, 20) : null,
      p_players: Math.max(1, Math.min(2, Number(payload.players) || 1)),
      p_seconds: seconds,
      p_name: payload.name ? String(payload.name).slice(0, 16) : null
    }).then(r => {
      try { localStorage.removeItem(RUN_KEY); } catch (e) {}
      return r;
    }).catch(() => null);
  }

  // period: 'week' | 'all'  →  [{pos,name,coin,wave,kills,map,difficulty,players,at}]
  function cloudTop(period) {
    if (!ready()) return Promise.resolve(null);
    return rpc('core_top_scores', { p_period: period || 'week', p_limit: 30 })
      .then(rows => Array.isArray(rows) ? rows : [])
      .catch(() => null);
  }

  function cloudMyRank(period) {
    if (!ready()) return Promise.resolve(null);
    return rpc('core_my_rank', { p_token: token(), p_period: period || 'week' })
      .then(rows => (Array.isArray(rows) && rows[0]) ? rows[0] : null)
      .catch(() => null);
  }

  return {
    add, list, stats, exportJSON, importJSON, clear, KEY,
    ready, token, cloudStart, cloudSubmit, cloudTop, cloudMyRank
  };
});
