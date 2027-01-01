/* PEACE CORE: BLACK RAIN — Main UI & Game Loop (100% static) */
(function () {
  'use strict';
  const S = window.PCShared;
  const E = window.PCEngine;
  const M = window.PPMaps;
  const Board = window.PCCoinBoard;
  const $ = id => document.getElementById(id);

  const cfg = {
    players: 1,
    p1Name: 'P1', p2Name: 'P2',
    p1Char: 'menglan', p2Char: 'huahua',
    map: 'neon-bay', difficulty: 'veteran',
    scheme: 'auto',
    linking: 1
  };

  let renderer = null, input = null, link = null;
  let game = null, guestState = null;
  let mode = 'offline'; // 'offline' | 'link-host' | 'link-guest'
  let savedThisRun = false;
  let lastFrame = 0, lastNetAt = 0, padCheckAt = 0, lastRenderState = null;

  const RULES = window.PPC_RULES || { lives: 12, adRewardLives: 3, adWatchSeconds: 5 };
  const ADS = window.PPC_ADS || { enabled: false, slots: {} };
  let livesLeft = Number(RULES.lives) || 12;
  let outLivesOpen = false;
  let adTimer = null;

  function showScreen(id) {
    $('lobby').classList.toggle('active', id === 'lobby');
    $('game').classList.toggle('active', id === 'game');
    if (id === 'game') renderer.resize();
    else fillAd('lobby');
  }
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab' + name.charAt(0).toUpperCase() + name.slice(1)));
    if (name === 'board') refreshBoard();
    if (name === 'link') updateLinkStatus(link ? link.status : 'idle');
  }

  /* ---------------- Setup UI ---------------- */
  function buildCharGrid() {
    const grid = $('charGrid');
    grid.innerHTML = '';
    Object.values(S.CHARACTERS).forEach(c => {
      const b = document.createElement('button');
      b.className = 'char-card';
      b.dataset.char = c.id;
      b.style.setProperty('--cc', c.color);
      b.innerHTML = '<div class="panda-dot"><div class="panda-core"></div></div><div class="char-meta"><strong>' + c.name + '</strong><small>' + c.code + ' · ' + c.role + '</small></div>';
      b.addEventListener('click', () => {
        if (cfg.linking === 1) cfg.p1Char = c.id; else cfg.p2Char = c.id;
        syncCharSelection();
      });
      grid.appendChild(b);
    });
    syncCharSelection();
  }
  function syncCharSelection() {
    const sel = cfg.linking === 1 ? cfg.p1Char : cfg.p2Char;
    $('charSlotLabel').textContent = cfg.players === 2 ? 'SELECT P' + cfg.linking : 'SELECT P1';
    $('charSlotTabs').style.display = cfg.players === 2 ? 'flex' : 'none';
    document.querySelectorAll('#charSlotTabs button').forEach(b => b.classList.toggle('sel', Number(b.dataset.slot) === cfg.linking));
    document.querySelectorAll('.char-card').forEach(b => b.classList.toggle('sel', b.dataset.char === sel));
    const c = S.CHARACTERS[sel];
    const w = c.weapon;
    $('charDetail').innerHTML =
      '<span class="quote">' + c.role + ' · ' + c.tagline + '</span>' +
      '<span class="specs">HP ' + c.hp + ' · ' + w.name + ' · DMG ' + w.damage + ' × ' + w.pellets + '</span>';
  }

  function buildMapGrid() {
    const grid = $('mapGrid');
    grid.innerHTML = '';
    Object.values(S.MAPS).forEach(m => {
      const b = document.createElement('button');
      b.className = 'map-card';
      b.dataset.map = m.id;
      b.style.setProperty('--mc', m.accent);
      b.innerHTML = '<div class="map-thumb"></div><div class="map-info"><span class="s">' + m.season + ' · ' + m.tag + '</span><b>' + m.name + '</b><small>' + m.desc.slice(0, 44) + '…</small></div>';
      b.addEventListener('click', () => { cfg.map = m.id; syncMapSelection(); });
      grid.appendChild(b);
    });
    syncMapSelection();
  }
  function syncMapSelection() {
    document.querySelectorAll('.map-card').forEach(b => b.classList.toggle('sel', b.dataset.map === cfg.map));
  }

  function buildDiffGrid() {
    const grid = $('diffGrid');
    grid.innerHTML = '';
    Object.values(S.DIFFICULTIES).forEach(d => {
      const b = document.createElement('button');
      b.className = 'diff-card';
      b.dataset.diff = d.id;
      b.style.setProperty('--dc', d.id === 'nightmare' ? '#FF2D95' : (d.id === 'elite' ? '#7A5CFF' : (d.id === 'veteran' ? '#00E5FF' : '#9CFF57')));
      b.innerHTML = '<b>' + d.name.toUpperCase() + '</b><div class="stars">' + '★'.repeat(d.stars) + '☆'.repeat(4 - d.stars) + '</div><small>' + d.coin + '× COIN</small>';
      b.title = d.desc;
      b.addEventListener('click', () => { cfg.difficulty = d.id; syncDiffSelection(); });
      grid.appendChild(b);
    });
    syncDiffSelection();
  }
  function syncDiffSelection() {
    document.querySelectorAll('.diff-card').forEach(b => b.classList.toggle('sel', b.dataset.diff === cfg.difficulty));
  }

  function setPlayerCount(n) {
    cfg.players = n;
    cfg.linking = 1;
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('sel', Number(b.dataset.count) === n));
    $('p2Name').style.display = n === 2 ? '' : 'none';
    $('p2Card').style.display = n === 2 ? '' : 'none';
    syncCharSelection();
  }

  /* ---------------- Coin Board ---------------- */
  let boardSrc = 'local';
  let boardPeriod = 'week';

  function boardHead() {
    return '<div class="board-row head"><span class="rank">#</span><span class="nm">OPERATIVE</span><span class="meta">WAVE / KILLS / MAP</span><span class="cv">COIN</span></div>';
  }

  function refreshBoard() {
    const st = Board.stats();
    $('statBest').textContent = st.best.toLocaleString();
    $('statTotal').textContent = st.total.toLocaleString();
    $('statWave').textContent = st.bestWave;
    $('statRuns').textContent = st.runs;
    $('topBestCoin').textContent = st.best.toLocaleString();
    $('heroTotalCoin').textContent = st.total.toLocaleString();

    if (boardSrc === 'global') { renderGlobalBoard(); return; }

    const rows = Board.list({
      difficulty: $('filterDiff').value,
      map: $('filterMap').value,
      players: $('filterPlayers').value
    });
    const el = $('boardTable');
    if (!rows.length) { el.innerHTML = '<div class="empty-note">No runs recorded yet. Deploy to earn your first Coin.</div>'; return; }
    let html = boardHead();
    rows.forEach((r, i) => {
      const mapName = S.MAPS[r.map] ? S.MAPS[r.map].name : r.map;
      const diffName = S.DIFFICULTIES[r.difficulty] ? S.DIFFICULTIES[r.difficulty].name : r.difficulty;
      const d = new Date(r.date);
      const ds = isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US');
      html += '<div class="board-row"><span class="rank">' + (i + 1) + '</span>' +
        '<span class="nm">' + esc(r.name) + ' <small style="color:#6F7D8E">· ' + diffName + ' · ' + r.players + 'P · ' + ds + '</small></span>' +
        '<span class="meta">W' + r.wave + ' / ' + r.kills + 'K / ' + esc(mapName) + '</span>' +
        '<span class="cv">' + r.coin.toLocaleString() + '</span></div>';
    });
    el.innerHTML = html;
  }

  function renderGlobalBoard() {
    const el = $('boardTable');
    if (!Board.ready()) { el.innerHTML = '<div class="empty-note">The global board is not configured in this build.</div>'; return; }
    el.innerHTML = '<div class="empty-note">Loading the global Coin board…</div>';
    Board.cloudTop(boardPeriod).then(rows => {
      if (boardSrc !== 'global') return;
      if (!rows) { el.innerHTML = '<div class="empty-note">Global board unreachable right now. Your local records are safe.</div>'; return; }
      if (!rows.length) { el.innerHTML = '<div class="empty-note">No runs on the global board yet. Bank the first Coin.</div>'; return; }
      let html = boardHead();
      rows.forEach(r => {
        const mapName = S.MAPS[r.map] ? S.MAPS[r.map].name : r.map;
        const diffName = S.DIFFICULTIES[r.difficulty] ? S.DIFFICULTIES[r.difficulty].name : r.difficulty;
        const d = new Date(r.at || Date.now());
        const ds = isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US');
        html += '<div class="board-row"><span class="rank">' + r.pos + '</span>' +
          '<span class="nm">' + esc(r.name) + ' <small style="color:#6F7D8E">· ' + diffName + ' · ' + r.players + 'P · ' + ds + '</small></span>' +
          '<span class="meta">W' + r.wave + ' / ' + r.kills + 'K / ' + esc(mapName) + '</span>' +
          '<span class="cv">' + Number(r.coin).toLocaleString() + '</span></div>';
      });
      el.innerHTML = html;
    });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

  function buildBoardFilters() {
    const df = $('filterDiff'), mf = $('filterMap');
    const srcBox = $('boardSrc'), periodBox = $('boardPeriod');
    if (!Board.ready()) {
      const g = srcBox.querySelector('[data-src="global"]');
      if (g) { g.disabled = true; g.title = 'Global board not configured in this build'; }
    }
    srcBox.addEventListener('click', e => {
      const b = e.target.closest('button[data-src]');
      if (!b || b.disabled) return;
      boardSrc = b.dataset.src;
      srcBox.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
      periodBox.style.display = boardSrc === 'global' ? 'flex' : 'none';
      refreshBoard();
    });
    periodBox.addEventListener('click', e => {
      const b = e.target.closest('button[data-period]');
      if (!b) return;
      boardPeriod = b.dataset.period;
      periodBox.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
      refreshBoard();
    });
    Object.values(S.DIFFICULTIES).forEach(d => df.add(new Option(d.name, d.id)));
    Object.values(S.MAPS).forEach(m => mf.add(new Option(m.name, m.id)));
    df.addEventListener('change', refreshBoard);
    mf.addEventListener('change', refreshBoard);
    $('filterPlayers').addEventListener('change', refreshBoard);
    $('exportBoardBtn').addEventListener('click', () => {
      const blob = new Blob([Board.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'peacepandacoin-board.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('importBoardBtn').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try { const n = Board.importJSON(r.result); refreshBoard(); alert('Imported ' + n + ' new Coin records.'); }
        catch (err) { alert('Import failed: ' + err.message); }
      };
      r.readAsText(f);
      e.target.value = '';
    });
    $('clearBoardBtn').addEventListener('click', () => {
      if (confirm('Clear all local Coin records on this device?')) { Board.clear(); refreshBoard(); }
    });
  }

  /* ---------------- Link (2 Phones) ---------------- */
  function updateLinkStatus(s) {
    const map = {
      idle: 'STATUS: IDLE', 'offer-ready': 'STATUS: OFFER READY — SEND TO PHONE B',
      'answer-ready': 'STATUS: ANSWER READY — SEND BACK TO PHONE A',
      connecting: 'STATUS: CONNECTING…', connected: 'STATUS: LINKED · P1 HOST / P2 GUEST',
      failed: 'STATUS: CONNECTION FAILED — TRY SAME WI-FI / HOTSPOT',
      disconnected: 'STATUS: DISCONNECTED', closed: 'STATUS: CLOSED'
    };
    $('linkStatus').textContent = map[s] || ('STATUS: ' + String(s).toUpperCase());
  }
  function linkConfig() {
    return {
      map: cfg.map, difficulty: cfg.difficulty,
      players: 2, characters: [cfg.p1Char, cfg.p2Char],
      names: [cfg.p1Name, cfg.p2Name]
    };
  }
  function applyLinkConfig(c) {
    if (!c) return;
    cfg.map = c.map || cfg.map;
    cfg.difficulty = c.difficulty || cfg.difficulty;
    cfg.p1Name = (c.names && c.names[0]) || cfg.p1Name;
    cfg.p2Name = (c.names && c.names[1]) || cfg.p2Name;
    cfg.p1Char = (c.characters && c.characters[0]) || cfg.p1Char;
    cfg.p2Char = (c.characters && c.characters[1]) || cfg.p2Char;
    cfg.players = 2;
    setPlayerCount(2);
    $('p1Name').value = cfg.p1Name; $('p2Name').value = cfg.p2Name;
    cfg.linking = 1; syncCharSelection(); syncMapSelection(); syncDiffSelection();
  }

  function bindLinkUI() {
    const stun = () => $('stunCheck').checked;
    $('createOfferBtn').addEventListener('click', async () => {
      try {
        if (link) link.close();
        link = new window.PCLink({
          role: 'host', useStun: stun(),
          onStatus: updateLinkStatus,
          onClose: () => { if (mode === 'link-guest') showScreen('lobby'); }
        });
        $('offerCode').value = await link.createOffer(linkConfig());
      } catch (err) { alert('Could not create Offer: ' + err.message); }
    });
    $('joinOfferBtn').addEventListener('click', async () => {
      try {
        if (link) link.close();
        link = new window.PCLink({
          role: 'guest', useStun: stun(),
          onStatus: updateLinkStatus,
          onStart: config => { applyLinkConfig(config); startGuestGame(); },
          onState: s => { guestState = s; },
          onClose: () => { if (mode === 'link-guest') { showScreen('lobby'); guestState = null; } }
        });
        $('answerCode').value = await link.acceptOffer($('guestOfferInput').value);
      } catch (err) { alert('Could not join Offer: ' + err.message); }
    });
    $('completeLinkBtn').addEventListener('click', async () => {
      try { await link.acceptAnswer($('hostAnswerInput').value); }
      catch (err) { alert('Could not complete link: ' + err.message); }
    });
    $('deployLinkBtn').addEventListener('click', () => {
      if (!link || link.status !== 'connected') { alert('Complete the Offer/Answer pairing first.'); return; }
      link.config = linkConfig();
      link.send({ t: 'hello', config: link.config });
      startHostGame(true);
    });
    $('closeLinkBtn').addEventListener('click', () => {
      if (link) link.close();
      link = null; guestState = null;
      updateLinkStatus('idle');
    });
    const copy = (src, label) => {
      const v = $(src).value.trim();
      if (!v) { alert(label + ' code is empty.'); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => alert(label + ' code copied.')).catch(() => $(src).select());
      else { $(src).select(); document.execCommand('copy'); alert(label + ' code copied.'); }
    };
    $('copyOfferBtn').addEventListener('click', () => copy('offerCode', 'Offer'));
    $('copyAnswerBtn').addEventListener('click', () => copy('answerCode', 'Answer'));
  }

  /* ---------------- Run lifecycle ---------------- */
  function startHostGame(isLink) {
    mode = isLink ? 'link-host' : 'offline';
    savedThisRun = false;
    if (typeof Board.cloudStart === 'function') Board.cloudStart(cfg.map, cfg.difficulty);
    guestState = null;
    window.PCSound.init();
    game = new E.Game({
      mapId: cfg.map, difficulty: cfg.difficulty, players: cfg.players,
      characters: [cfg.p1Char, cfg.p2Char], names: [cfg.p1Name, cfg.p2Name]
    });
    renderer.clearEffects();
    renderer.updateCamera(game.snapshot(), 0, true);
    resetLives();
    input.enabled = true;
    $('pauseOverlay').classList.add('hidden');
    $('overOverlay').classList.add('hidden');
    $('hudControls').textContent = cfg.players === 2
      ? 'P1: WASD + Mouse · P2: Arrows + / · Space/Enter Dash · Esc Pause'
      : 'WASD Move · Mouse Aim · Click Fire · Space Dash · R Reload · Esc Pause';
    showScreen('game');
  }
  function startGuestGame() {
    mode = 'link-guest';
    savedThisRun = false;
    guestState = null;
    window.PCSound.init();
    renderer.clearEffects();
    input.enabled = true;
    $('pauseOverlay').classList.add('hidden');
    $('overOverlay').classList.add('hidden');
    $('hudControls').textContent = 'You are P2 · Joystick / Gamepad / Keyboard to move & fire';
    showScreen('game');
  }
  function returnToLobby() {
    input.enabled = false;
    game = null; guestState = null;
    $('pauseOverlay').classList.add('hidden');
    $('overOverlay').classList.add('hidden');
    if (adTimer) { clearInterval(adTimer); adTimer = null; }
    outLivesOpen = false;
    $('livesOverlay').classList.add('hidden');
    if (mode === 'link-guest' && link) { link.close(); link = null; }
    mode = 'offline';
    showScreen('lobby');
    refreshBoard();
  }
  function togglePause() {
    if (mode === 'link-guest') { returnToLobby(); return; }
    if (outLivesOpen) return;
    if (!game || game.over || game.squadWiped) return;
    game.paused = !game.paused;
    $('pauseOverlay').classList.toggle('hidden', !game.paused);
    if (game.paused) fillAd('pause');
  }
  function finishRun(state) {
    if (savedThisRun) return;
    savedThisRun = true;
    if (mode !== 'link-guest' && game) {
      const name = cfg.players === 2 ? (cfg.p1Name + ' & ' + cfg.p2Name) : cfg.p1Name;
      const payload = {
        name, coin: game.totalCoin, wave: game.lastWave, kills: game.totalKills,
        map: cfg.map, difficulty: cfg.difficulty, players: cfg.players, mode: mode
      };
      Board.add(payload);
      if (typeof Board.cloudSubmit === 'function') {
        Board.cloudSubmit(payload).then(r => {
          const note = $('overSaved');
          if (!note) return;
          if (r && r.ok) {
            note.textContent = 'Saved locally + global board · #' + r.pos + ' of ' + r.total + ' · best ' + Number(r.best).toLocaleString() + ' PPC.';
          } else if (r && r.error) {
            note.textContent = 'Saved to your local Coin Board (global board rejected: ' + r.error + ').';
          }
        });
      }
    }
    $('overEyebrow').textContent = mode === 'link-guest' ? 'LINKED RUN COMPLETE' : 'RUN COMPLETE';
    $('overTitle').textContent = 'SQUAD WIPED';
    $('overCoin').textContent = Math.round(state.coin).toLocaleString();
    $('overWave').textContent = state.wave;
    $('overKills').textContent = state.kills;
    $('overMap').textContent = S.MAPS[state.map] ? S.MAPS[state.map].name : state.map;
    $('overDiff').textContent = S.DIFFICULTIES[state.diff] ? S.DIFFICULTIES[state.diff].name : state.diff;
    $('overSaved').textContent = mode === 'link-guest' ? 'Host saved this run to the Coin Board.' : 'Saved to your local Coin Board (PeacePandaCoin · PPC).';
    $('overOverlay').classList.remove('hidden');
    fillAd('over');
    refreshBoard();
  }

  /* ---------------- Lives & sponsored breaks ---------------- */
  /* AdSense only fills an <ins> while it is visible, so each panel pushes its
     slot once on open. The reward is tied to the countdown, never to a click —
     nothing here asks anyone to click an ad. */
  function fillAd(name) {
    if (!ADS.enabled) return;
    const box = document.querySelector('.ad-slot[data-ad="' + name + '"]');
    if (!box) return;
    const ins = box.querySelector('ins.adsbygoogle');
    if (!ins || ins.dataset.ppcFilled) return;
    ins.dataset.ppcFilled = '1';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
    catch (e) { box.classList.add('no-fill'); }
  }

  function updateLivesHud() {
    const num = $('hudLives');
    if (num) num.textContent = livesLeft;
    const pill = $('livesPill');
    if (pill) pill.classList.toggle('low', livesLeft <= 3);
  }

  function resetLives() {
    livesLeft = Number(RULES.lives) || 12;
    outLivesOpen = false;
    if (adTimer) { clearInterval(adTimer); adTimer = null; }
    const box = $('livesOverlay');
    if (box) box.classList.add('hidden');
    updateLivesHud();
  }

  function reviveSquad() {
    if (!game) return;
    game.paused = false;
    game.squadWiped = false;
    game.players.forEach(p => {
      const def = S.CHARACTERS[p.character];
      p.downed = false;
      p.revive = 0;
      p.hp = Math.round(p.maxHp * 0.75);
      p.vx = 0; p.vy = 0;
      p.spawnProtect = 2.5;
      if (def) p.ammo = def.weapon.mag;
      /* clear the ring around the spawn so nobody dies again mid-revive */
      game.monsters = game.monsters.filter(m => m.boss || Math.hypot(m.x - p.x, m.y - p.y) > 280);
    });
    if (typeof game.pushFeed === 'function') game.pushFeed('SQUAD REVIVED · ' + livesLeft + ' LIVES LEFT', '#00E5FF', 'revive');
    updateLivesHud();
  }

  function handleSquadWiped() {
    if (mode === 'link-guest') return;
    if (livesLeft > 0) { livesLeft--; updateLivesHud(); reviveSquad(); return; }
    showOutOfLives();
  }

  function showOutOfLives() {
    if (outLivesOpen) return;
    outLivesOpen = true;
    const reward = Number(RULES.adRewardLives) || 3;
    $('livesZero').textContent = '0';
    $('livesReward').textContent = reward;
    $('adCountdown').classList.add('hidden');
    $('adCountdown').classList.remove('done');
    $('adCountBar').style.width = '0%';
    const btn = $('livesAdBtn');
    btn.disabled = false;
    btn.querySelector('span').textContent = 'TAKE THE AD BREAK · +' + reward + ' LIVES';
    $('livesOverlay').classList.remove('hidden');
    fillAd('lives');
  }

  function startAdBreak() {
    if (adTimer) return;
    const total = Math.max(1, Number(RULES.adWatchSeconds) || 5);
    let left = total;
    const box = $('adCountdown'), bar = $('adCountBar'), txt = $('adCountText');
    box.classList.remove('hidden');
    box.classList.remove('done');
    $('livesAdBtn').disabled = true;
    bar.style.width = '0%';
    txt.textContent = 'SPONSOR BREAK · ' + left + 's';
    adTimer = setInterval(() => {
      left--;
      bar.style.width = Math.round(((total - left) / total) * 100) + '%';
      if (left > 0) { txt.textContent = 'SPONSOR BREAK · ' + left + 's'; return; }
      clearInterval(adTimer); adTimer = null;
      box.classList.add('done');
      txt.textContent = 'BREAK COMPLETE · SQUAD RESTORED';
      livesLeft += Number(RULES.adRewardLives) || 3;
      outLivesOpen = false;
      $('livesOverlay').classList.add('hidden');
      reviveSquad();
    }, 1000);
  }

  function endRunFromLives() {
    if (adTimer) { clearInterval(adTimer); adTimer = null; }
    outLivesOpen = false;
    $('livesOverlay').classList.add('hidden');
    if (!game) { returnToLobby(); return; }
    game.paused = false;
    game.over = true;
    const st = game.snapshot();
    st.coin = game.totalCoin;
    finishRun(st);
  }

  /* ---------------- HUD ---------------- */
  function updatePlayerCard(prefix, p, charId) {
    const def = S.CHARACTERS[p.c || charId];
    const card = $(prefix + 'Card');
    card.classList.toggle('downed', !!p.dn);
    $(prefix + 'Name').textContent = p.n;
    $(prefix + 'Lv').textContent = 'LV.' + p.lv;
    const ratio = Math.max(0, Math.min(1, p.hp / p.mhp));
    $(prefix + 'HpFill').style.width = (ratio * 100) + '%';
    card.querySelector('.hp-bar').classList.toggle('low', ratio < 0.35);
    $(prefix + 'HpText').textContent = p.hp + ' / ' + p.mhp;
    $(prefix + 'XpFill').style.width = (Math.max(0, Math.min(1, p.xp / p.nx)) * 100) + '%';
    $(prefix + 'Weapon').textContent = def.weapon.name;
    $(prefix + 'Ammo').textContent = p.rl > 0 ? 'RELOADING' : (p.am + ' / ' + def.weapon.mag);
    $(prefix + 'Dash').textContent = p.dc <= 0 ? 'DASH READY' : ('DASH ' + p.dc.toFixed(1) + 's');
    if (p.dn && p.rv > 0) $(prefix + 'Down').textContent = 'REVIVING… ' + Math.round(p.rv / S.REVIVE_TIME * 100) + '%';
    else $(prefix + 'Down').textContent = 'DOWNED — Teammate stand nearby to revive';
  }
  function updateHUD(state) {
    const meta = S.MAPS[state.map] || S.MAPS['neon-bay'];
    const diff = S.DIFFICULTIES[state.diff] || S.DIFFICULTIES.veteran;
    $('hudSeason').textContent = meta.season;
    $('hudMapName').textContent = meta.name;
    $('minimapLabel').textContent = meta.en;
    $('hudWave').textContent = 'WAVE ' + state.wave;
    $('hudDiff').textContent = diff.name.toUpperCase();
    $('hudKills').textContent = state.kills + ' KILLS';
    $('hudCoin').textContent = Math.round(state.coin).toLocaleString();
    const prog = state.active ? (state.spawned / Math.max(1, state.quota)) : 1;
    $('waveProgressFill').style.width = Math.round(prog * 100) + '%';
    $('waveHint').textContent = state.over ? 'RUN COMPLETE'
      : (!state.active ? ('NEXT WAVE IN ' + Math.max(0, state.waveBreak).toFixed(1) + 's')
      : (state.monsters.length + ' HOSTILES ACTIVE'));
    if (state.players[0]) updatePlayerCard('p1', state.players[0], cfg.p1Char);
    if (state.players[1]) updatePlayerCard('p2', state.players[1], cfg.p2Char);
    const feed = $('feedList');
    feed.innerHTML = (state.feed || []).slice(0, 5).map(f =>
      '<div class="feed-item ' + (f.kind || '') + '" style="--fc:' + (f.color || '#00E5FF') + '">' + esc(f.text) + '</div>'
    ).join('');
    $('hitMarker').classList.toggle('show', renderer.hitMarkerTime > 0);
  }

  /* ---------------- Loop ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000 || 0.016));
    lastFrame = now;
    const t = now / 1000;

    if ($('game').classList.contains('active')) {
      const pads = input.getGamepads();
      for (const gp of pads) {
        const b = gp.buttons && gp.buttons[9];
        if (b && b.pressed && !input.gamepadPrev[gp.index]) { input.gamepadPrev[gp.index] = true; togglePause(); }
        else if (!b || !b.pressed) input.gamepadPrev[gp.index] = false;
      }
      if (mode === 'link-guest') {
        const st = guestState;
        if (st) {
          renderer.handleEvents(st.events, ['p2'], window.PCSound, t);
          renderer.updateEffects(dt);
          renderer.updateCamera(st, dt, false);
          renderer.draw(st, t, null);
          updateHUD(st);
          if (link && link.dc && link.dc.readyState === 'open') {
            const ins = input.collect(1, renderer, st.players, false);
            link.sendInput(ins[0]);
          }
          if (st.over) finishRun(st);
        }
      } else if (game) {
        if (!game.over && !game.paused) {
          const ins = input.collect(cfg.players, renderer, game.players, mode === 'link-host');
          for (let i = 0; i < game.players.length; i++) game.setInput(game.players[i].id, ins[i]);
          game.step(dt);
          const myIds = mode === 'link-host' ? ['p1'] : ['p1', 'p2'];
          renderer.handleEvents(game.events, myIds, window.PCSound, t);
          if (mode === 'link-host' && link && link.dc && link.dc.readyState === 'open' && now - lastNetAt > 50) {
            lastNetAt = now;
            link.sendState(game.snapshot());
          }
        }
        const st = game.snapshot();
        lastRenderState = st;
        renderer.updateEffects(dt);
        renderer.updateCamera(st, dt, false);
        renderer.draw(st, t, input.mouse);
        updateHUD(st);
        if (game.squadWiped && !outLivesOpen) handleSquadWiped();
        if (game.over) finishRun(st);
      }
    } else if (now - padCheckAt > 600) {
      padCheckAt = now;
      const pads = input.gamepadStatus();
      $('gamepadStatus').textContent = pads.length ? pads.join(' | ') : 'None connected';
    }
  }

  /* ---------------- Init ---------------- */
  function init() {
    renderer = new window.PCRenderer($('gameCanvas'), $('minimap'));
    input = new window.PCInput({ onPause: togglePause });
    buildCharGrid();
    buildMapGrid();
    buildDiffGrid();
    buildBoardFilters();
    bindLinkUI();
    refreshBoard();

    document.querySelectorAll('#charSlotTabs button').forEach(b => b.addEventListener('click', () => {
      cfg.linking = Number(b.dataset.slot); syncCharSelection();
    }));
    document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
    document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => setPlayerCount(Number(b.dataset.count))));
    $('p1Name').addEventListener('input', e => cfg.p1Name = e.target.value.trim() || 'P1');
    $('p2Name').addEventListener('input', e => cfg.p2Name = e.target.value.trim() || 'P2');
    $('schemeSelect').addEventListener('change', e => input.setScheme(e.target.value));
    $('startBtn').addEventListener('click', () => startHostGame(false));
    window.PPCStartGame = startHostGame;
    if ($('heroStartBtn')) $('heroStartBtn').addEventListener('click', () => startHostGame(false));
    $('pauseBtn').addEventListener('click', togglePause);
    $('resumeBtn').addEventListener('click', togglePause);
    $('abortBtn').addEventListener('click', () => {
      if (game) { const st = game.snapshot(); st.coin = game.totalCoin; finishRun(st); }
      returnToLobby();
    });
    $('retryBtn').addEventListener('click', () => {
      if (mode === 'link-guest') { returnToLobby(); showTab('link'); return; }
      const isLinkHost = mode === 'link-host';
      if (isLinkHost && link && link.dc && link.dc.readyState === 'open') link.send({ t: 'hello', config: linkConfig() });
      startHostGame(isLinkHost);
    });
    $('menuBtn').addEventListener('click', returnToLobby);
    $('livesAdBtn').addEventListener('click', startAdBreak);
    $('livesEndBtn').addEventListener('click', endRunFromLives);
    fillAd('lobby');

    window.addEventListener('resize', () => renderer.resize());
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
