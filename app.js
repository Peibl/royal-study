/* The Royal Study — solo UI and game flow. Depends on logic.js (global RS). */
(function () {
  'use strict';
  const { TRANSFORMS, APPLY, LEVEL_OPS, legalMoves, solve, randomPlacement, makeChallenge, dailyChallenge } = RS;

  const PIECES = RS.PIECES;
  const NAME = { K: 'Rey', Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo' };
  const IMG = (k) => `assets/pieces/chessnut/${k}.svg`;
  const FILES = ['a', 'b', 'c'];
  const sqName = (s) => FILES[s % 3] + (3 - Math.floor(s / 3));

  const ICONS = {
    hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
    undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
    retry: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    skip: '<path d="M5 5l7 7-7 7M13 5l7 7-7 7"/>',
    cw: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    ccw: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    flipH: '<path d="M12 3v18M8 7L3 12l5 5V7zM16 7l5 5-5 5V7z"/>',
    flipV: '<path d="M3 12h18M7 8l5-5 5 5H7zM7 16l5 5 5-5H7z"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const OP_LABEL = { cw: '90° horario', ccw: '90° antihorario', flipH: 'Espejo horizontal', flipV: 'Espejo vertical' };
  const LEVEL_NAME = { 1: 'Ajedrez', 2: 'Girar carta', 3: 'Espejar carta' };

  const $ = (id) => document.getElementById(id);
  const isDark = RS.isDark;

  /* ---------- State ---------- */
  const S = {
    mode: 'free', // 'free' | 'daily'
    daily: {},    // { 'YYYY-MM-DD': { '1': { moves, optimal, hints } } }
    level: 1, showIdeal: true, n: 0,
    pos: [], target: [], optimal: 0, transform: 0,
    solved: false, selected: null, hint: null, hints: 0,
    history: [], // { pos, transform, entry }  (state *before* each action)
    stats: { solved: 0, perfect: 0, streak: 0, best: 0 },
  };

  const moves = () => S.history.length;
  const displayTarget = () => S.target.map((s) => TRANSFORMS[S.transform][s]);
  const isSolved = () => { const t = displayTarget(); return S.pos.every((s, i) => s === t[i]); };

  try {
    const saved = JSON.parse(localStorage.getItem('royal-study'));
    if (saved) {
      if ([1, 2, 3].includes(saved.level)) S.level = saved.level;
      if (typeof saved.showIdeal === 'boolean') S.showIdeal = saved.showIdeal;
      if (saved.stats) Object.assign(S.stats, saved.stats);
      if (saved.daily && typeof saved.daily === 'object') S.daily = saved.daily;
      if (saved.seenHowto) S.seenHowto = true;
    }
  } catch (e) { /* no storage: fine */ }
  const persist = () => {
    try { localStorage.setItem('royal-study', JSON.stringify({ level: S.level, showIdeal: S.showIdeal, stats: S.stats, daily: S.daily, seenHowto: !!S.seenHowto })); } catch (e) { /* ignore */ }
  };

  /* ---------- Daily helpers ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayKey = () => dateKey(new Date());
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const prettyDate = (key) => { const [, m, d] = key.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
  const dailyRecord = (key = S.dayKey, level = S.level) => (S.daily[key] || {})[level] || null;

  /** Consecutive days (ending today, or yesterday if today is still pending) with at least one daily solved. */
  function dailyStreak() {
    const d = new Date();
    if (!S.daily[dateKey(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (S.daily[dateKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  /* ---------- Flow ---------- */
  function newChallenge() {
    const c = makeChallenge(S.pos, S.level);
    S.target = c.target;
    S.optimal = c.dist;
    S.transform = 0;
    S.selected = null;
    S.hint = null;
    S.hints = 0;
    S.history = [];
    S.solved = false;
    S.n++;
  }

  function startDaily() {
    S.mode = 'daily';
    S.dayKey = todayKey();
    const c = dailyChallenge(S.dayKey, S.level);
    S.pos = c.pos.slice();
    S.target = c.target;
    S.optimal = c.dist;
    S.transform = 0;
    S.selected = null; S.hint = null; S.hints = 0;
    S.history = [];
    S.solved = false;
  }

  function startFree() {
    S.mode = 'free';
    S.pos = randomPlacement();
    newChallenge();
  }

  function setMode(mode) {
    if (mode === S.mode) return;
    if (mode === 'daily') startDaily(); else startFree();
    render();
  }

  function setLevel(level) {
    if (level === S.level) return;
    S.level = level;
    persist();
    if (S.mode === 'daily') startDaily(); else newChallenge();
    render();
    if (level > 1 && !S.seenHowto) { S.seenHowto = true; persist(); openHowto(); }
  }

  function afterAction() {
    S.selected = null;
    S.hint = null;
    if (isSolved() && S.mode === 'daily') {
      S.solved = true;
      const prev = dailyRecord();
      if (!prev || moves() < prev.moves) {
        (S.daily[S.dayKey] = S.daily[S.dayKey] || {})[S.level] = { moves: moves(), optimal: S.optimal, hints: S.hints };
      }
      persist();
    } else if (isSolved()) {
      S.solved = true;
      S.stats.solved++;
      if (moves() === S.optimal) {
        S.stats.perfect++;
        S.stats.streak++;
        S.stats.best = Math.max(S.stats.best, S.stats.streak);
      } else {
        S.stats.streak = 0;
      }
      persist();
    }
    render();
  }

  function doMove(piece, to) {
    S.history.push({ pos: S.pos.slice(), transform: S.transform, entry: { kind: 'move', piece, from: S.pos[piece], to } });
    S.pos[piece] = to;
    afterAction();
  }

  function doOp(op) {
    if (S.solved) return;
    S.history.push({ pos: S.pos.slice(), transform: S.transform, entry: { kind: 'op', op } });
    S.transform = APPLY[S.transform][op];
    afterAction();
  }

  function undo() {
    if (S.solved) return;
    const h = S.history.pop();
    if (!h) return;
    S.pos = h.pos; S.transform = h.transform;
    S.selected = null; S.hint = null;
    render();
  }

  function restartChallenge() {
    if (S.solved || !S.history.length) return;
    const first = S.history[0];
    S.pos = first.pos; S.transform = first.transform;
    S.history = [];
    S.selected = null; S.hint = null;
    render();
  }

  function skipChallenge() {
    if (S.mode === 'daily') return;
    if (!S.solved && S.stats.streak) { S.stats.streak = 0; persist(); }
    newChallenge();
    render();
  }

  function showHint() {
    if (S.solved) return;
    const res = solve(S.pos, S.target, S.level, S.transform);
    if (!res || !res.path.length) return;
    S.hint = res.path[0];
    S.hints++;
    S.selected = null;
    render();
  }

  function onSquare(sq) {
    if (S.solved) return;
    if (S.selected !== null && legalMoves(S.pos, S.selected).includes(sq)) return doMove(S.selected, sq);
    const piece = S.pos.indexOf(sq);
    S.selected = piece >= 0 && piece !== S.selected ? piece : null;
    render();
  }

  /* ---------- Rendering ---------- */
  function pieceImg(piece) {
    return `<img src="${IMG(PIECES[piece])}" alt="${NAME[PIECES[piece]]}" draggable="false">`;
  }

  function renderBoard() {
    const dests = !S.solved && S.selected !== null ? legalMoves(S.pos, S.selected) : [];
    const last = S.history.length ? S.history[S.history.length - 1].entry : null;
    const lastSq = last && last.kind === 'move' ? [last.from, last.to] : [];
    const hint = S.hint && S.hint.type === 'move' ? S.hint : null;
    let html = '';
    for (let sq = 0; sq < 9; sq++) {
      const piece = S.pos.indexOf(sq);
      const cls = ['sq', isDark(sq) ? 'dark' : 'light'];
      if (lastSq.includes(sq)) cls.push('last');
      if (piece >= 0 && piece === S.selected) cls.push('selected');
      if (hint && (S.pos[hint.piece] === sq)) cls.push('hint-from');
      if (hint && hint.to === sq) cls.push('hint-to');
      const label = `${sqName(sq)}${piece >= 0 ? ', ' + NAME[PIECES[piece]] : ', vacía'}`;
      html += `<button class="${cls.join(' ')}" data-sq="${sq}" aria-label="${label}">` +
        (sq % 3 === 0 ? `<span class="coord rank">${3 - Math.floor(sq / 3)}</span>` : '') +
        (sq >= 6 ? `<span class="coord file">${FILES[sq % 3]}</span>` : '') +
        (dests.includes(sq) ? '<span class="dot"></span>' : '') +
        (piece >= 0 ? pieceImg(piece) : '') + '</button>';
    }
    $('board').innerHTML = html;
  }

  function renderCard() {
    const t = displayTarget();
    let ok = 0;
    let html = '';
    for (let sq = 0; sq < 9; sq++) {
      const piece = t.indexOf(sq);
      const inPlace = piece >= 0 && S.pos[piece] === sq;
      if (inPlace) ok++;
      html += `<div class="sq ${isDark(sq) ? 'dark' : 'light'}${inPlace ? ' ok' : ''}">${piece >= 0 ? pieceImg(piece) : ''}</div>`;
    }
    $('card').innerHTML = html;
    $('in-place').textContent = `${ok} de 5 en su lugar`;
  }

  function renderHeader() {
    const daily = S.mode === 'daily';
    $('title').textContent = daily ? `Desafío del día · ${prettyDate(S.dayKey)}` : `Desafío ${S.n}`;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === S.mode;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('level-pill').textContent = `Nivel ${S.level}`;
    $('howto-btn').hidden = S.level === 1;
    const chip = $('daily-chip');
    chip.hidden = !daily;
    chip.textContent = `Racha ${dailyStreak()} ${dailyStreak() === 1 ? 'día' : 'días'}`;
    document.querySelectorAll('.level').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.level) === S.level)));
    $('show-ideal').checked = S.showIdeal;
    $('show-ideal-m').checked = S.showIdeal;
    $('streak').innerHTML = daily
      ? `<div class="k">Racha de días</div><div class="v">${dailyStreak()} <small>${dailyStreak() === 1 ? 'día' : 'días'}</small></div>` +
        `<div class="s">Hoy resuelto en: ${[1, 2, 3].filter((l) => dailyRecord(S.dayKey, l)).map((l) => 'nivel ' + l).join(', ') || 'ningún nivel todavía'}</div>`
      : `<div class="k">Racha perfecta</div><div class="v">${S.stats.streak} <small>seguidas</small></div>` +
      `<div class="s">Mejor: ${S.stats.best} · Resueltas: ${S.stats.solved} · Perfectas: ${S.stats.perfect}</div>`;
  }

  function renderStats() {
    $('stats').innerHTML =
      `<div class="stat"><div class="k"><span class="long">Movimientos</span><span class="short">Mov.</span></div><div class="v">${moves()}</div></div>` +
      `<div class="stat ideal"><div class="k">Ideal</div><div class="v">${S.showIdeal || S.solved ? S.optimal : '?'}</div></div>` +
      `<div class="stat"><div class="k">Pistas</div><div class="v">${S.hints}</div></div>`;
  }

  function renderTools() {
    const ops = LEVEL_OPS[S.level];
    $('tools').hidden = !ops.length;
    if (!ops.length) return;
    $('tools-title').textContent = S.level === 2 ? 'Girar la carta' : 'Girar y espejar la carta';
    $('tool-row').innerHTML = ops.map((op) =>
      `<button class="btn${S.hint && S.hint.type === 'op' && S.hint.op === op ? ' hinted' : ''}" data-op="${op}" ${S.solved ? 'disabled' : ''}>${svg(op)}${OP_LABEL[op]}</button>`).join('');
  }

  function renderMoves() {
    if (!S.history.length) {
      $('moves').innerHTML = '<li class="empty">Todavía no hiciste ningún movimiento.</li>';
      return;
    }
    $('moves').innerHTML = S.history.map((h, i) => {
      const e = h.entry;
      const cur = i === S.history.length - 1 ? ' class="current"' : '';
      const body = e.kind === 'move'
        ? `<img src="${IMG(PIECES[e.piece])}" alt=""><span>${NAME[PIECES[e.piece]]} ${sqName(e.from)} → ${sqName(e.to)}</span>`
        : `${svg(e.op)}<span>Carta: ${OP_LABEL[e.op]}</span>`;
      return `<li${cur}><span class="n">${i + 1}</span>${body}</li>`;
    }).join('');
    const list = $('moves');
    list.scrollTop = list.scrollHeight;
  }

  function renderBanner() {
    const b = $('banner');
    b.hidden = !S.solved;
    if (!S.solved) return;
    const perfect = moves() === S.optimal;
    b.className = 'banner' + (perfect ? ' perfect' : '');
    if (S.mode === 'daily') {
      b.innerHTML = (perfect
        ? `<span class="big">¡Desafío del día perfecto!</span><small>${moves()} movimientos, el mínimo posible.</small>`
        : `<span class="big">Desafío del día resuelto en ${moves()}</span><small>El mínimo posible era ${S.optimal}. Podés reintentar para mejorar.</small>`) +
        `<small>Volvé mañana por uno nuevo · racha: ${dailyStreak()} ${dailyStreak() === 1 ? 'día' : 'días'}</small>`;
      return;
    }
    b.innerHTML = perfect
      ? `<span class="big">¡Perfecto!</span><small>${moves()} movimientos, el mínimo posible.</small>`
      : `<span class="big">Resuelta en ${moves()}</span><small>El mínimo posible era ${S.optimal}.</small>`;
  }

  function renderActions() {
    if (S.solved && S.mode === 'daily') {
      $('actions').innerHTML =
        `<button class="btn primary big" data-share="1">Compartir resultado</button>` +
        `<button class="btn" data-retry-daily="1">${svg('retry')}Reintentar</button>` +
        `<button class="btn" data-mode="free">${svg('skip')}Seguir jugando</button>`;
      return;
    }
    if (S.solved) {
      $('actions').innerHTML = `<button class="btn primary big" data-next="1">Siguiente carta ${svg('skip')}</button>`;
      return;
    }
    const has = S.history.length > 0;
    $('actions').innerHTML =
      `<button class="btn primary" data-hint="1">${svg('hint')}Pista</button>` +
      `<button class="btn" data-undo="1" ${has ? '' : 'disabled'}>${svg('undo')}Deshacer</button>` +
      `<button class="btn" data-restart="1" ${has ? '' : 'disabled'}>${svg('retry')}Reintentar</button>` +
      (S.mode === 'daily' ? '' : `<button class="btn" data-next="1">${svg('skip')}Saltar</button>`);
  }

  function render() {
    renderHeader();
    renderBoard();
    renderCard();
    renderStats();
    renderTools();
    renderMoves();
    renderBanner();
    renderActions();
  }

  /* ---------- Events ---------- */
  $('board').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sq]');
    if (b) onSquare(Number(b.dataset.sq));
  });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.mode) setMode(d.mode);
    else if (d.share) shareDaily();
    else if (d.retryDaily) { startDaily(); render(); }
    else if (d.op) doOp(d.op);
    else if (d.undo) undo();
    else if (d.hint) showHint();
    else if (d.restart) restartChallenge();
    else if (d.next) skipChallenge();
    else if (d.level) setLevel(Number(d.level));
  });

  // Where feedback goes. Swap this for a form URL (e.g. Google Forms) if preferred.
  const FEEDBACK_URL = 'https://github.com/Peibl/royal-study/issues/new';

  function openFeedback() {
    const ctx = [
      `Modo: ${S.mode === 'daily' ? 'Desafío del día ' + S.dayKey : 'libre'}`,
      `Nivel: ${S.level}`,
      `Pantalla: ${window.innerWidth}x${window.innerHeight}`,
      `Navegador: ${navigator.userAgent}`,
    ].join('\n');
    const body = `**¿Qué pasó? (o qué idea tenés)**\n\n\n---\nDatos automáticos (podés borrarlos):\n${ctx}`;
    const url = `${FEEDBACK_URL}?title=${encodeURIComponent('Feedback: ')}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener');
  }

  function openHowto() {
    // Fixed example card: K top-left, Q top-middle, B center, N middle-left, R bottom-right.
    const base = [0, 1, 8, 4, 3];
    const fig = (op, title, sub) => {
      const t = op ? APPLY[0][op] : 0;
      const cells = Array.from({ length: 9 }, (_, sq) => {
        const piece = base.map((s) => TRANSFORMS[t][s]).indexOf(sq);
        return `<div class="sq ${isDark(sq) ? 'dark' : 'light'}">${piece >= 0 ? pieceImg(piece) : ''}</div>`;
      }).join('');
      return `<div class="howto-fig"><div class="board mini">${cells}</div><b>${title}</b>${sub}</div>`;
    };
    $('howto-figs').innerHTML =
      fig(null, 'Carta original', 'como sale') +
      fig('cw', 'Girada 90°', 'nivel 2 y 3') +
      fig('flipH', 'Espejada', 'nivel 3');
    $('howto').showModal();
  }

  function renderStatsDialog() {
    const cell = (k, v) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
    const days = Object.keys(S.daily);
    const perfectDays = days.reduce((n, d) => n + Object.values(S.daily[d]).filter((r) => r.moves === r.optimal).length, 0);
    $('stats-body').innerHTML =
      '<div class="stats-title">Modo libre</div><div class="stats-grid">' +
      cell('Resueltas', S.stats.solved) + cell('Perfectas', S.stats.perfect) +
      cell('Racha perfecta', S.stats.streak) + cell('Mejor racha', S.stats.best) + '</div>' +
      '<div class="stats-title">Desafío del día</div><div class="stats-grid">' +
      cell('Racha de días', dailyStreak()) + cell('Días jugados', days.length) +
      cell('Perfectos', perfectDays) + '</div>';
  }

  function shareDaily() {
    const r = dailyRecord();
    if (!r) return;
    const mark = r.moves === r.optimal ? '⭐' : '✅';
    const text = `The Royal Study · ${prettyDate(S.dayKey)} · Nivel ${S.level}\n${mark} ${r.moves} movimientos (ideal ${r.optimal})${r.hints ? ` · ${r.hints} pista${r.hints > 1 ? 's' : ''}` : ''}\nhttps://royal-study.vercel.app`;
    const btn = document.querySelector('[data-share]');
    const done = (msg) => { if (btn) { btn.textContent = msg; setTimeout(() => render(), 1800); } };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => done('¡Copiado!'), () => done('No se pudo copiar'));
    } else done('No se pudo copiar');
  }

  [$('show-ideal'), $('show-ideal-m')].forEach((el) => el.addEventListener('change', (e) => { S.showIdeal = e.target.checked; persist(); render(); }));
  $('howto-btn').addEventListener('click', openHowto);
  document.querySelectorAll('[data-feedback]').forEach((b) => b.addEventListener('click', openFeedback));
  document.querySelectorAll('[data-open-rules]').forEach((b) => b.addEventListener('click', () => $('rules').showModal()));
  document.querySelectorAll('[data-open-stats]').forEach((b) => b.addEventListener('click', () => { renderStatsDialog(); $('stats-dialog').showModal(); }));

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'z' || e.key === 'Z') undo();
    else if (e.key === 'h' || e.key === 'H') showHint();
    else if (e.key === 'Escape') { S.selected = null; render(); }
  });

  S.pos = randomPlacement();
  newChallenge();
  render();
})();
