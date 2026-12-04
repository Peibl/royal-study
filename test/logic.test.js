const assert = require('node:assert/strict');
const test = require('node:test');
const RS = require('../logic.js');

// Piece order: 0 King, 1 Queen, 2 Rook, 3 Bishop, 4 Knight. Square = row*3 + col.
const [K, Q, R, B, N] = [0, 1, 2, 3, 4];

test('king moves one square in any direction', () => {
  const pos = [4, 0, 2, 6, 5]; // K center; others in corners/edge
  assert.deepEqual(RS.legalMoves(pos, K).sort(), [1, 3, 7, 8].sort());
});

test('rook and queen cannot jump over pieces', () => {
  const pos = [3, 6, 0, 8, 5]; // K(1,0) blocks R(0,0) going down
  const rook = RS.legalMoves(pos, R);
  assert.ok(!rook.includes(6));
  assert.ok(rook.includes(1) && rook.includes(2));
});

test('bishop stays on dark squares', () => {
  for (let i = 0; i < 200; i++) {
    const pos = RS.randomPlacement();
    for (const to of RS.legalMoves(pos, B)) assert.ok(RS.isDark(to));
  }
});

test('knight jumps over pieces and never reaches the center', () => {
  const pos = [1, 3, 5, 0, 8];
  const moves = RS.legalMoves(pos, N);
  assert.ok(!moves.includes(4));
  for (const to of RS.legalMoves([1, 3, 5, 0, 8], N)) assert.ok(to !== 4);
  // from corner (2,2)=8 the knight reaches (0,1)=1 and (1,0)=3 if empty
  assert.deepEqual(RS.legalMoves([6, 7, 2, 0, 8], N).sort(), [1, 3]);
});

test('rulebook example is solved in exactly 4 moves', () => {
  // Card start: Q top-middle, B top-right, K middle-left, N middle-right, R bottom-left
  const start = [3, 1, 6, 2, 5];
  // Goal: N top-left, B top-right, Q middle-left, K bottom-center, R bottom-right
  const target = [7, 3, 8, 2, 0];
  const res = RS.solve(start, target, 1);
  assert.equal(res.dist, 4);
  assert.equal(res.path.length, 4);
});

test('solution paths are legal and reach the goal', () => {
  for (const level of [1, 2, 3]) {
    for (let n = 0; n < 15; n++) {
      const start = RS.randomPlacement();
      const c = RS.makeChallenge(start, level);
      const pos = start.slice();
      let t = 0;
      for (const a of c.path) {
        if (a.type === 'move') {
          assert.ok(RS.legalMoves(pos, a.piece).includes(a.to));
          pos[a.piece] = a.to;
        } else {
          assert.ok(RS.LEVEL_OPS[level].includes(a.op));
          t = RS.APPLY[t][a.op];
        }
      }
      assert.deepEqual(pos, c.target.map((s) => RS.TRANSFORMS[t][s]));
      assert.equal(c.path.length, c.dist);
    }
  }
});

test('higher levels never need more moves than level 1', () => {
  for (let n = 0; n < 20; n++) {
    const start = RS.randomPlacement();
    const target = RS.randomPlacement();
    const d1 = RS.solve(start, target, 1);
    const d2 = RS.solve(start, target, 2);
    const d3 = RS.solve(start, target, 3);
    if (d1) { assert.ok(d2.dist <= d1.dist); assert.ok(d3.dist <= d2.dist); }
  }
});

test('transform group has 8 elements', () => {
  assert.equal(RS.TRANSFORMS.length, 8);
});

test('daily challenge is deterministic per date and level, and solvable', () => {
  for (const level of [1, 2, 3]) {
    const a = RS.dailyChallenge('2026-12-04', level);
    const b = RS.dailyChallenge('2026-12-04', level);
    assert.deepEqual(a, b);
    assert.equal(RS.solve(a.pos, a.target, level).dist, a.dist);
    assert.ok(a.dist >= 2);
  }
  const days = new Set();
  for (let d = 1; d <= 20; d++) days.add(JSON.stringify(RS.dailyChallenge(`2026-12-${String(d).padStart(2, '0')}`, 1)));
  assert.ok(days.size > 10, 'different days give different challenges');
});
