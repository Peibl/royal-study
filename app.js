/* The Royal Study — solo UI and game flow. Depends on logic.js (global RS). */
(function () {
  'use strict';
  const { TRANSFORMS, APPLY, LEVEL_OPS, legalMoves, solve, randomPlacement, makeChallenge } = RS;

  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };
  const NAME = { K: 'Rey', Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo' };
  const PIECES = RS.PIECES;
  const OP_LABEL = {
    cw: '↻ Girar 90°',
    ccw: '↺ Girar 90°',
    flipH: '⇋ Espejo horizontal',
    flipV: '⇅ Espejo vertical',
  };

  const $ = (id) => document.getElementById(id);
  const isDark = RS.isDark;

  /* ---------- State ---------- */
  const S = {
    level: 1, showIdeal: true,
    pos: [], target: [], optimal: 0, transform: 0,
    solved: false, moves: 0, selected: null, hint: null, history: [], hints: 0,
    stats: { solved: 0, perfect: 0 },
  };

  const displayTarget = () => S.target.map((s) => TRANSFORMS[S.transform][s]);
  const isSolved = () => { const t = displayTarget(); return S.pos.every((s, i) => s === t[i]); };

  /* ---------- Flow ---------- */
  function startGame() {
    S.level = Number(document.querySelector('input[name=level]:checked').value);
    S.showIdeal = $('show-ideal').checked;
    S.stats = { solved: 0, perfect: 0 };
    S.pos = randomPlacement();
    newChallenge();
    $('menu').hidden = true;
    $('game').hidden = false;
    render();
  }

  function newChallenge() {
    const c = makeChallenge(S.pos, S.level);
    S.target = c.target;
    S.optimal = c.dist;
    S.transform = 0;
    S.moves = 0;
    S.selected = null;
    S.hint = null;
    S.hints = 0;
    S.history = [];
    S.solved = false;
  }

  function afterAction() {
    S.selected = null;
    S.hint = null;
    if (isSolved()) {
      S.solved = true;
      S.stats.solved++;
      if (S.moves === S.optimal) S.stats.perfect++;
    }
    render();
  }

  function snapshot() { S.history.push({ pos: S.pos.slice(), transform: S.transform, moves: S.moves }); }

  function doMove(piece, to) {
    snapshot();
    S.pos[piece] = to;
    S.moves++;
    afterAction();
  }

  function doOp(op) {
    if (S.solved) return;
    snapshot();
    S.transform = APPLY[S.transform][op];
    S.moves++;
    afterAction();
  }

  function undo() {
    const h = S.history.pop();
    if (!h || S.solved) return;
    S.pos = h.pos; S.transform = h.transform; S.moves = h.moves;
    S.selected = null; S.hint = null;
    render();
  }

  function restartChallenge() {
    // Back to the position this card started from (replay the same card).
    if (!S.history.length) return;
    const first = S.history[0];
    S.pos = first.pos; S.transform = first.transform; S.moves = first.moves;
    S.history = [];
    S.selected = null; S.hint = null;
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
  function gridHTML(cells) {
    let html = '';
    for (let sq = 0; sq < 9; sq++) html += cells(sq);
    return html;
  }

  function renderBoard() {
    const dests = !S.solved && S.selected !== null ? legalMoves(S.pos, S.selected) : [];
    const hintTo = S.hint && S.hint.type === 'move' ? S.hint.to : null;
    const hintPiece = S.hint && S.hint.type === 'move' ? S.hint.piece : null;
    $('board').innerHTML = gridHTML((sq) => {
      const piece = S.pos.indexOf(sq);
      const cls = ['sq', isDark(sq) ? 'dark' : 'light'];
      if (dests.includes(sq)) cls.push('dest');
      if (piece >= 0 && piece === S.selected) cls.push('selected');
      if (sq === hintTo) cls.push('hint-to');
      if (piece >= 0 && piece === hintPiece) cls.push('hint-from');
      const label = piece >= 0 ? NAME[PIECES[piece]] : '';
      return `<button class="${cls.join(' ')}" data-sq="${sq}" aria-label="${label}">` +
        (piece >= 0 ? `<span class="piece">${GLYPH[PIECES[piece]]}︎</span>` : '') + '</button>';
    });
  }

  function renderCard() {
    const t = displayTarget();
    $('card').innerHTML = gridHTML((sq) => {
      const piece = t.indexOf(sq);
      const ok = piece >= 0 && S.pos[piece] === sq;
      return `<div class="sq ${isDark(sq) ? 'dark' : 'light'}${ok ? ' ok' : ''}">` +
        (piece >= 0 ? `<span class="piece">${GLYPH[PIECES[piece]]}︎</span>` : '') + '</div>';
    });
  }

  function renderStatus() {
    let html = `<div>Movimientos: <b>${S.moves}</b></div>`;
    if (S.showIdeal && !S.solved) html += `<div class="ideal">Movimientos ideales: <b>${S.optimal}</b></div>`;
    if (S.solved) {
      const perfect = S.moves === S.optimal;
      html += `<div class="msg ${perfect ? 'win' : 'ok'}">${perfect
        ? `🏆 ¡Perfecto! ${S.moves} movimientos, el mínimo posible.`
        : `Resuelta en ${S.moves}. El mínimo posible era ${S.optimal}.`}</div>`;
    }
    html += `<div class="small">Resueltas: ${S.stats.solved} · Perfectas: ${S.stats.perfect}</div>`;
    $('status').innerHTML = html;
  }

  function renderActions() {
    let html = '';
    if (!S.solved) {
      if (S.level >= 2) {
        html += LEVEL_OPS[S.level].map((op) => `<button data-op="${op}">${OP_LABEL[op]}</button>`).join('');
      }
      html += `<button data-undo="1" ${S.history.length ? '' : 'disabled'}>Deshacer</button>`;
      html += `<button data-restart="1" ${S.history.length ? '' : 'disabled'}>Reintentar</button>`;
      html += `<button data-hint="1">Pista${S.hints ? ` (${S.hints})` : ''}</button>`;
      html += `<button data-next="1">Saltar carta</button>`;
      if (S.hint && S.hint.type === 'op') html += `<div class="small">Pista: ${OP_LABEL[S.hint.op]}</div>`;
    } else {
      html = `<button class="primary" data-next="1">Siguiente carta</button>`;
    }
    $('actions').innerHTML = html;
    if (S.hint && S.hint.type === 'op') {
      const b = $('actions').querySelector(`[data-op="${S.hint.op}"]`);
      if (b) b.classList.add('hinted');
    }
  }

  function render() {
    renderCard();
    renderBoard();
    renderStatus();
    renderActions();
  }

  /* ---------- Events ---------- */
  $('start').addEventListener('click', startGame);
  $('to-menu').addEventListener('click', () => {
    $('game').hidden = true;
    $('menu').hidden = false;
  });

  $('board').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sq]');
    if (b) onSquare(Number(b.dataset.sq));
  });

  $('game').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.op) doOp(d.op);
    else if (d.undo) undo();
    else if (d.hint) showHint();
    else if (d.restart) restartChallenge();
    else if (d.next) { newChallenge(); render(); }
  });
})();
