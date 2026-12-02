/* The Royal Study — UI and game flow. Depends on logic.js (global RS). */
(function () {
  'use strict';
  const { TRANSFORMS, APPLY, LEVEL_OPS, legalMoves, solve, randomPlacement, makeChallenge } = RS;

  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };
  const NAME = { K: 'Rey', Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo' };
  const PIECES = RS.PIECES;
  const WIN_SCORE = 6;
  const HOURGLASS_MS = 30000;
  const MAX_ESTIMATE = 12;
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
    mode: 'duel', level: 1,
    pos: [], target: [], optimal: 0, transform: 0,
    scores: [0, 0],
    phase: 'declare',     // declare | decide | execute | result
    declarer: null, estimate: 0, executor: null, limit: 0, challenged: false,
    moves: 0, selected: null, hint: null, history: [], hints: 0,
    timerEnd: 0, result: null, gameOver: false,
  };
  let timerId = null;

  const displayTarget = () => S.target.map((s) => TRANSFORMS[S.transform][s]);
  const isSolved = () => { const t = displayTarget(); return S.pos.every((s, i) => s === t[i]); };
  const playerName = (i) => `Jugador ${i + 1}`;

  /* ---------- Flow ---------- */
  function startGame() {
    S.mode = document.querySelector('input[name=mode]:checked').value;
    S.level = Number(document.querySelector('input[name=level]:checked').value);
    S.showIdeal = $('show-ideal').checked;
    S.scores = [0, 0];
    S.gameOver = false;
    S.pos = randomPlacement();
    newChallenge();
    $('menu').hidden = true;
    $('game').hidden = false;
    document.body.dataset.mode = S.mode;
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
    S.result = null;
    S.declarer = S.executor = null;
    S.challenged = false;
    S.phase = S.mode === 'solo' ? 'execute' : 'declare';
    S.limit = 0;
    stopTimer();
  }

  function declare(player, n) {
    if (S.phase !== 'declare') return;
    S.declarer = player;
    S.estimate = n;
    S.phase = 'decide';
    S.timerEnd = Date.now() + HOURGLASS_MS;
    startTimer();
    render();
  }

  function startExecution(challenged) {
    stopTimer();
    S.challenged = challenged;
    S.executor = challenged ? 1 - S.declarer : S.declarer;
    S.limit = challenged ? S.estimate - 1 : S.estimate;
    S.phase = 'execute';
    S.moves = 0;
    render();
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(() => {
      const left = S.timerEnd - Date.now();
      const bar = $('sand');
      if (bar) bar.style.width = `${Math.max(0, left / HOURGLASS_MS) * 100}%`;
      if (left <= 0 && S.phase === 'decide') startExecution(false);
    }, 100);
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  function finish(success) {
    S.phase = 'result';
    S.selected = null;
    S.hint = null;
    if (S.mode === 'solo') {
      S.result = { success, text: success
        ? (S.moves === S.optimal ? `¡Perfecto! Resuelta en ${S.moves} movimientos, el mínimo posible.`
          : `Resuelta en ${S.moves}. El mínimo posible era ${S.optimal}.`)
        : '' };
      return;
    }
    const winner = success ? S.executor : 1 - S.executor;
    S.scores[winner]++;
    const who = playerName(S.executor);
    S.result = {
      success, winner,
      text: success
        ? `${who} lo logró en ${S.moves} movimientos. Punto para ${playerName(winner)}.`
        : `${who} no llegó a tiempo. Punto para ${playerName(winner)}.`,
    };
    if (S.scores[winner] >= WIN_SCORE) S.gameOver = true;
  }

  function afterAction() {
    S.selected = null;
    S.hint = null;
    if (isSolved()) finish(true);
    else if (S.mode === 'duel' && S.moves >= S.limit) finish(false);
    render();
  }

  function snapshot() { S.history.push({ pos: S.pos.slice(), transform: S.transform, moves: S.moves }); }

  function doMove(piece, to) {
    if (S.mode === 'solo') snapshot();
    S.pos[piece] = to;
    S.moves++;
    afterAction();
  }

  function doOp(op) {
    if (S.phase !== 'execute') return;
    if (S.mode === 'solo') snapshot();
    S.transform = APPLY[S.transform][op];
    S.moves++;
    afterAction();
  }

  function undo() {
    const h = S.history.pop();
    if (!h || S.phase !== 'execute') return;
    S.pos = h.pos; S.transform = h.transform; S.moves = h.moves;
    S.selected = null; S.hint = null;
    render();
  }

  function showHint() {
    const res = solve(S.pos, S.target, S.level, S.transform);
    if (!res || !res.path.length) return;
    S.hint = res.path[0];
    S.hints++;
    S.selected = null;
    render();
  }

  function onSquare(sq) {
    if (S.phase !== 'execute') return;
    if (S.selected !== null && legalMoves(S.pos, S.selected).includes(sq)) return doMove(S.selected, sq);
    const piece = S.pos.indexOf(sq);
    S.selected = piece >= 0 && piece !== S.selected ? piece : null;
    render();
  }

  /* ---------- Rendering ---------- */
  function gridHTML(cells, { interactive } = {}) {
    let html = '';
    for (let sq = 0; sq < 9; sq++) html += cells(sq);
    return html;
  }

  function renderBoard() {
    const dests = S.phase === 'execute' && S.selected !== null ? legalMoves(S.pos, S.selected) : [];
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

  function panelHTML(i) {
    const me = playerName(i);
    const score = `<div class="score"><span>${me}</span><b>${S.scores[i]}</b><small>/ ${WIN_SCORE}</small></div>`;
    let body = '';
    const opp = 1 - i;

    if (S.phase === 'declare') {
      body = `<p class="hint-text">Tocá tu estimación de movimientos mínimos:</p><div class="numpad">` +
        Array.from({ length: MAX_ESTIMATE }, (_, k) => `<button data-declare="${i}:${k + 1}">${k + 1}</button>`).join('') +
        '</div>';
    } else if (S.phase === 'decide') {
      if (S.declarer === i) {
        body = `<p class="hint-text">Declaraste <b>${S.estimate}</b>. Esperando al rival…</p>`;
      } else {
        body = `<p class="hint-text">${playerName(opp)} dice <b>${S.estimate}</b>.</p>` +
          (S.estimate > 1
            ? `<button class="primary" data-challenge="1">¡Lo resuelvo en menos!</button>`
            : '') +
          `<button data-challenge="0">Aceptar</button>`;
      }
    } else if (S.phase === 'execute') {
      body = S.executor === i
        ? `<p class="hint-text">Te toca. Máximo <b>${S.limit}</b> movimientos${S.challenged ? ' (menos que ' + S.estimate + ')' : ''}.</p>
           <button class="danger" data-giveup="1">Rendirme</button>`
        : `<p class="hint-text">Juega ${playerName(opp)}…</p>`;
    } else if (S.phase === 'result') {
      body = `<p class="hint-text">${S.result.winner === i ? '🏆 ¡Punto!' : ''}</p>`;
    }
    return score + body;
  }

  function renderPanels() {
    if (S.mode === 'solo') {
      $('panel-0').innerHTML = '';
      $('panel-1').innerHTML = '';
      return;
    }
    $('panel-0').innerHTML = panelHTML(0);
    $('panel-1').innerHTML = panelHTML(1);
  }

  function renderStatus() {
    let html = '';
    if (S.mode === 'solo') {
      html = `<div>Movimientos: <b>${S.moves}</b></div>` +
        (S.phase === 'result' ? `<div class="msg ok">${S.result.text}</div>` : '');
    } else if (S.phase === 'declare') {
      html = '<div>Estudien la carta. El primero que toque un número declara.</div>';
    } else if (S.phase === 'decide') {
      html = `<div>Estimación: <b>${S.estimate}</b></div><div class="sand-track"><div id="sand" class="sand"></div></div>`;
    } else if (S.phase === 'execute') {
      html = `<div>${playerName(S.executor)} · movimientos: <b>${S.moves}</b> / ${S.limit}</div>`;
    } else if (S.phase === 'result') {
      html = `<div class="msg ${S.result.success ? 'ok' : 'bad'}">${S.result.text}</div>` +
        `<div class="small">Mínimo real: ${S.optimal}</div>`;
      if (S.gameOver) html += `<div class="msg win">🏆 ¡Gana ${playerName(S.result.winner)}!</div>`;
    }
    if (S.showIdeal && S.phase !== 'result') {
      html += `<div class="ideal">Movimientos ideales: <b>${S.optimal}</b></div>`;
    }
    $('status').innerHTML = html;
  }

  function renderActions() {
    let html = '';
    if (S.phase === 'execute') {
      if (S.level >= 2) {
        html += LEVEL_OPS[S.level].map((op) => `<button data-op="${op}">${OP_LABEL[op]}</button>`).join('');
      }
      if (S.mode === 'solo') {
        html += `<button data-undo="1" ${S.history.length ? '' : 'disabled'}>Deshacer</button>`;
        html += `<button data-hint="1">Pista${S.hints ? ` (${S.hints})` : ''}</button>`;
        html += `<button data-reset="1">Nuevo desafío</button>`;
      }
      if (S.hint && S.hint.type === 'op') html += `<div class="small">Pista: ${OP_LABEL[S.hint.op]}</div>`;
    } else if (S.phase === 'result') {
      html = S.gameOver
        ? `<button class="primary" data-restart="1">Nueva partida</button>`
        : `<button class="primary" data-next="1">Siguiente carta</button>`;
      if (S.mode === 'solo') html += '';
    }
    $('actions').innerHTML = html;
    // Highlight the hinted card action.
    if (S.hint && S.hint.type === 'op') {
      const b = $('actions').querySelector(`[data-op="${S.hint.op}"]`);
      if (b) b.classList.add('hinted');
    }
  }

  function render() {
    renderCard();
    renderBoard();
    renderPanels();
    renderStatus();
    renderActions();
    if (S.phase === 'decide') {
      const bar = $('sand');
      if (bar) bar.style.width = `${Math.max(0, (S.timerEnd - Date.now()) / HOURGLASS_MS) * 100}%`;
    }
  }

  /* ---------- Events ---------- */
  $('start').addEventListener('click', startGame);
  $('to-menu').addEventListener('click', () => {
    stopTimer();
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
    if (d.declare) { const [p, n] = d.declare.split(':').map(Number); declare(p, n); }
    else if (d.challenge) startExecution(d.challenge === '1');
    else if (d.giveup) { finish(false); render(); }
    else if (d.op) doOp(d.op);
    else if (d.undo) undo();
    else if (d.hint) showHint();
    else if (d.reset) { newChallenge(); render(); }
    else if (d.next) { newChallenge(); render(); }
    else if (d.restart) startGame();
  });
})();
