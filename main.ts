import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const SLICE_GOAL = 494;
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
let NODE_BUDGET_PER_CUBE = 3500000;

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Quarter-turn cubie permutations in U,R,F,D,L,B order.
const QUARTER = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

function identityCube() {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}
function cloneCube(c) { return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; }
function multiplyInto(c, m) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { const from = m.cp[i]; cp[i] = c.cp[from]; co[i] = (c.co[from] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const from = m.ep[i]; ep[i] = c.ep[from]; eo[i] = (c.eo[from] + m.eo[i]) & 1; }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
  return c;
}
const MOVES = [];
for (let face = 0; face < 6; face++) {
  for (let power = 0; power < 3; power++) {
    const c = identityCube();
    for (let k = 0; k <= power; k++) multiplyInto(c, QUARTER[face]);
    MOVES.push(c);
  }
}
function applyMove(c, move) { return multiplyInto(c, MOVES[move]); }
function applyMoves(c, moves) { for (const m of moves) applyMove(c, m); return c; }
function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}
function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) & 1]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}
function parseCube(s) {
  if (!/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = identityCube();
  const seenC = new Set(), seenE = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const key = s[CORNER_FACELET[i][ori]] + s[CORNER_FACELET[i][(ori + 1) % 3]] + s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.indexOf(key);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j); c.cp[i] = j; c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.indexOf(a + b), o = 0;
    if (j < 0) { j = EDGE_COLOR.indexOf(b + a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j); c.ep[i] = j; c.eo[i] = o;
  }
  return toFacelets(c) === s ? c : null;
}

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const COMB = Array.from({ length: 13 }, () => new Array(13).fill(0));
for (let n = 0; n <= 12; n++) { COMB[n][0] = 1; COMB[n][n] = 1; for (let k = 1; k < n; k++) COMB[n][k] = COMB[n - 1][k - 1] + COMB[n - 1][k]; }

function permRank(p) {
  let rank = 0;
  for (let i = 0; i < p.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) smaller++;
    rank += smaller * FACT[p.length - 1 - i];
  }
  return rank;
}
function permUnrank(rank, n) {
  const avail = Array.from({ length: n }, (_, i) => i), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const idx = Math.floor(rank / FACT[i]);
    rank -= idx * FACT[i];
    out.push(avail.splice(idx, 1)[0]);
  }
  return out;
}
function getTwist(c) { let x = 0; for (let i = 6; i >= 0; i--) x = x * 3 + c.co[i]; return x; }
function setTwist(c, x) { let sum = 0; for (let i = 0; i < 7; i++) { c.co[i] = x % 3; sum += c.co[i]; x = Math.floor(x / 3); } c.co[7] = (3 - (sum % 3)) % 3; }
function getFlip(c) { let x = 0; for (let i = 10; i >= 0; i--) x = x * 2 + c.eo[i]; return x; }
function setFlip(c, x) { let sum = 0; for (let i = 0; i < 11; i++) { c.eo[i] = x & 1; sum += c.eo[i]; x >>= 1; } c.eo[11] = sum & 1; }
function getSlice(c) {
  let rank = 0, k = 0;
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) { rank += COMB[i][k + 1]; k++; }
  return rank;
}
function setSlice(c, rank) {
  const pos = [0, 0, 0, 0];
  for (let k = 3; k >= 0; k--) {
    let p = k;
    while (p + 1 <= 11 && COMB[p + 1][k + 1] <= rank) p++;
    pos[k] = p; rank -= COMB[p][k + 1];
  }
  const used = new Set(pos);
  pos.forEach((p, k) => { c.ep[p] = 8 + k; });
  let next = 0;
  for (let i = 0; i < 12; i++) if (!used.has(i)) c.ep[i] = next++;
}
function getCornerPerm(c) { return permRank(c.cp); }
function getEdgePerm(c) { return permRank(c.ep.slice(0, 8)); }
function getSlicePerm(c) { return permRank(c.ep.slice(8).map((x) => x - 8)); }

function buildMoveTable(size, makeCube, getCoord, moves) {
  const table = new Array(size);
  for (let coord = 0; coord < size; coord++) {
    const row = new Uint16Array(moves.length);
    for (let i = 0; i < moves.length; i++) {
      const c = makeCube(coord);
      applyMove(c, moves[i]);
      row[i] = getCoord(c);
    }
    table[coord] = row;
  }
  return table;
}
const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);
const twistMove = buildMoveTable(2187, (x) => { const c = identityCube(); setTwist(c, x); return c; }, getTwist, ALL_MOVES);
const flipMove = buildMoveTable(2048, (x) => { const c = identityCube(); setFlip(c, x); return c; }, getFlip, ALL_MOVES);
const sliceMove = buildMoveTable(495, (x) => { const c = identityCube(); setSlice(c, x); return c; }, getSlice, ALL_MOVES);
const cornerMove = buildMoveTable(40320, (x) => { const c = identityCube(); c.cp = permUnrank(x, 8); return c; }, getCornerPerm, PHASE2_MOVES);
const edgeMove = buildMoveTable(40320, (x) => { const c = identityCube(); const p = permUnrank(x, 8); for (let i = 0; i < 8; i++) c.ep[i] = p[i]; return c; }, getEdgePerm, PHASE2_MOVES);
const slicePermMove = buildMoveTable(24, (x) => { const c = identityCube(); const p = permUnrank(x, 4); for (let i = 0; i < 4; i++) c.ep[8 + i] = p[i] + 8; return c; }, getSlicePerm, PHASE2_MOVES);

function buildPrune(sizeA, sizeB, goalA, goalB, tableA, tableB, moveCount) {
  const dist = new Int8Array(sizeA * sizeB).fill(-1);
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0, tail = 0;
  const start = goalA * sizeB + goalB;
  dist[start] = 0; queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = Math.floor(cur / sizeB), b = cur % sizeB, d = dist[cur] + 1;
    for (let m = 0; m < moveCount; m++) {
      const next = tableA[a][m] * sizeB + tableB[b][m];
      if (dist[next] === -1) { dist[next] = d; queue[tail++] = next; }
    }
  }
  return dist;
}
const twistSlicePrune = buildPrune(2187, 495, 0, SLICE_GOAL, twistMove, sliceMove, 18);
const flipSlicePrune = buildPrune(2048, 495, 0, SLICE_GOAL, flipMove, sliceMove, 18);
const cornerSlicePrune = buildPrune(40320, 24, 0, 0, cornerMove, slicePermMove, 10);
const edgeSlicePrune = buildPrune(40320, 24, 0, 0, edgeMove, slicePermMove, 10);

function phase1LB(twist, flip, slice) {
  return Math.max(twistSlicePrune[twist * 495 + slice], flipSlicePrune[flip * 495 + slice]);
}
function phase2LB(corner, edge, sp) {
  return Math.max(cornerSlicePrune[corner * 24 + sp], edgeSlicePrune[edge * 24 + sp]);
}
function allowed(prevFace, face) {
  if (prevFace < 0) return true;
  const axis = face % 3, prevAxis = prevFace % 3;
  if (axis !== prevAxis) return true;
  return face > prevFace;
}

let nodes = 0;
function dfs2(remaining, corner, edge, sp, prevFace, path) {
  nodes++;
  if (nodes > NODE_BUDGET_PER_CUBE) return null;
  if (corner === 0 && edge === 0 && sp === 0) return path.slice();
  if (remaining === 0 || phase2LB(corner, edge, sp) > remaining) return null;
  const cand = [];
  for (let i = 0; i < PHASE2_MOVES.length; i++) {
    const move = PHASE2_MOVES[i], face = Math.floor(move / 3);
    if (!allowed(prevFace, face)) continue;
    const nc = cornerMove[corner][i], ne = edgeMove[edge][i], ns = slicePermMove[sp][i];
    const lb = phase2LB(nc, ne, ns);
    if (lb <= remaining - 1) cand.push([lb, i, nc, ne, ns, face]);
  }
  cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, i, nc, ne, ns, face] of cand) {
    path.push(PHASE2_MOVES[i]);
    const found = dfs2(remaining - 1, nc, ne, ns, face, path);
    if (found) return found;
    path.pop();
    if (nodes > NODE_BUDGET_PER_CUBE) return null;
  }
  return null;
}
function solvePhase2(corner, edge, sp, maxDepth) {
  for (let limit = phase2LB(corner, edge, sp); limit <= maxDepth; limit++) {
    const found = dfs2(limit, corner, edge, sp, -1, []);
    if (found) return found;
    if (nodes > NODE_BUDGET_PER_CUBE) return null;
  }
  return null;
}
function coords2After(cube, path) {
  const c = applyMoves(cloneCube(cube), path);
  return [getCornerPerm(c), getEdgePerm(c), getSlicePerm(c)];
}
function dfs1First(remaining, twist, flip, slice, prevFace, path) {
  nodes++;
  if (nodes > NODE_BUDGET_PER_CUBE) return null;
  if (twist === 0 && flip === 0 && slice === SLICE_GOAL) return path.slice();
  if (remaining === 0 || phase1LB(twist, flip, slice) > remaining) return null;
  const cand = [];
  for (let move = 0; move < 18; move++) {
    const face = Math.floor(move / 3);
    if (!allowed(prevFace, face)) continue;
    const nt = twistMove[twist][move], nf = flipMove[flip][move], ns = sliceMove[slice][move];
    const lb = phase1LB(nt, nf, ns);
    if (lb <= remaining - 1) cand.push([lb, move, nt, nf, ns, face]);
  }
  cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, move, nt, nf, ns, face] of cand) {
    path.push(move);
    const found = dfs1First(remaining - 1, nt, nf, ns, face, path);
    if (found) return found;
    path.pop();
    if (nodes > NODE_BUDGET_PER_CUBE) return null;
  }
  return null;
}

function inverseCube(c) {
  const inv = identityCube();
  for (let i = 0; i < 8; i++) inv.cp[c.cp[i]] = i;
  for (let i = 0; i < 8; i++) inv.co[i] = (3 - c.co[inv.cp[i]]) % 3;
  for (let i = 0; i < 12; i++) inv.ep[c.ep[i]] = i;
  for (let i = 0; i < 12; i++) inv.eo[i] = c.eo[inv.ep[i]];
  return inv;
}
function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const face = Math.floor(moves[i] / 3), power = moves[i] % 3;
    out.push(face * 3 + (power === 1 ? 1 : 2 - power));
  }
  return out;
}
function solveCubeCore(cube, budget) {
  if (isSolved(cube)) return [];
  NODE_BUDGET_PER_CUBE = budget;
  nodes = 0;
  const twist = getTwist(cube), flip = getFlip(cube), slice = getSlice(cube);
  let first1 = null;
  for (let d = phase1LB(twist, flip, slice); d <= 12 && !first1; d++) first1 = dfs1First(d, twist, flip, slice, -1, []);
  if (!first1) throw new Error('phase 1 failed');
  let [corner, edge, sp] = coords2After(cube, first1);
  const first2 = solvePhase2(corner, edge, sp, 18);
  if (!first2) throw new Error('phase 2 failed');
  let best = first1.concat(first2);
  let bestLen = best.length;

  const evaluate = (path) => {
    const [c2, e2, s2] = coords2After(cube, path);
    if (path.length + phase2LB(c2, e2, s2) >= bestLen) return;
    const sol2 = solvePhase2(c2, e2, s2, bestLen - path.length - 1);
    if (sol2 && path.length + sol2.length < bestLen) {
      best = path.concat(sol2);
      bestLen = best.length;
    }
  };
  const dfs1 = (remaining, t, fl, sl, prevFace, path) => {
    nodes++;
    if (nodes > NODE_BUDGET_PER_CUBE) return;
    if (t === 0 && fl === 0 && sl === SLICE_GOAL) {
      if (remaining === 0) evaluate(path);
      return;
    }
    if (remaining === 0 || phase1LB(t, fl, sl) > remaining) return;
    if (path.length + remaining >= bestLen && remaining > 0) {
      // Still may need to reach G1 exactly at this depth; phase2 adds at least 0, so prune only when even G1+0 cannot beat best.
      if (path.length + remaining >= bestLen) return;
    }
    const cand = [];
    for (let move = 0; move < 18; move++) {
      const face = Math.floor(move / 3);
      if (!allowed(prevFace, face)) continue;
      const nt = twistMove[t][move], nf = flipMove[fl][move], ns = sliceMove[sl][move];
      const lb = phase1LB(nt, nf, ns);
      if (lb <= remaining - 1) cand.push([lb, move, nt, nf, ns, face]);
    }
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, move, nt, nf, ns, face] of cand) {
      path.push(move);
      dfs1(remaining - 1, nt, nf, ns, face, path);
      path.pop();
      if (nodes > NODE_BUDGET_PER_CUBE) return;
    }
  };
  for (let d = phase1LB(twist, flip, slice); d <= 12 && d < bestLen && nodes <= NODE_BUDGET_PER_CUBE; d++) {
    dfs1(d, twist, flip, slice, -1, []);
  }
  return best;
}
function solveCube(cube) {
  let best = solveCubeCore(cube, 1200000);
  const invSolution = invertMoves(solveCubeCore(inverseCube(cube), 1200000));
  if (invSolution.length < best.length && isSolved(applyMoves(cloneCube(cube), invSolution))) best = invSolution;
  return best;
}

const moveName = (m) => FACES[Math.floor(m / 3)] + ['', '2', "'"][m % 3];
const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(inputDir).sort()) {
  const cube = parseCube(readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
