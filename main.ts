import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
const SLICE_GOAL = 494;
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
const MITM_DEPTH = 6;
const NODE_BUDGET_PER_DIRECTION = 4000000;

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
  return {
    cp: Int8Array.from([0, 1, 2, 3, 4, 5, 6, 7]), co: new Int8Array(8),
    ep: Int8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), eo: new Int8Array(12),
  };
}
function cloneCube(c) { return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() }; }
const TMP_CP = new Int8Array(8), TMP_CO = new Int8Array(8), TMP_EP = new Int8Array(12), TMP_EO = new Int8Array(12);
function multiplyInto(c, m) {
  for (let i = 0; i < 8; i++) { const from = m.cp[i]; TMP_CP[i] = c.cp[from]; TMP_CO[i] = (c.co[from] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const from = m.ep[i]; TMP_EP[i] = c.ep[from]; TMP_EO[i] = (c.eo[from] + m.eo[i]) & 1; }
  c.cp.set(TMP_CP); c.co.set(TMP_CO); c.ep.set(TMP_EP); c.eo.set(TMP_EO);
  return c;
}
const MOVES = [];
for (let face = 0; face < 6; face++) {
  for (let power = 0; power < 3; power++) {
    const c = identityCube();
    const q = { cp: Int8Array.from(QUARTER[face].cp), co: Int8Array.from(QUARTER[face].co), ep: Int8Array.from(QUARTER[face].ep), eo: Int8Array.from(QUARTER[face].eo) };
    for (let k = 0; k <= power; k++) multiplyInto(c, q);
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

function permRank(p, offset, n) {
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[offset + j] < p[offset + i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}
function permUnrank(rank, n, out, offset, base) {
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = n - 1; i >= 0; i--) {
    const idx = Math.floor(rank / FACT[i]);
    rank -= idx * FACT[i];
    out[offset + (n - 1 - i)] = avail.splice(idx, 1)[0] + base;
  }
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
function getCornerPerm(c) { return permRank(c.cp, 0, 8); }
function getEdgePerm(c) { return permRank(c.ep, 0, 8); }
function getSlicePerm(c) {
  const p = [c.ep[8] - 8, c.ep[9] - 8, c.ep[10] - 8, c.ep[11] - 8];
  return permRank(p, 0, 4);
}

function buildMoveTable(size, makeCube, getCoord, moves) {
  const table = new Uint16Array(size * moves.length);
  for (let coord = 0; coord < size; coord++) {
    const base = makeCube(coord);
    for (let i = 0; i < moves.length; i++) {
      const c = cloneCube(base);
      applyMove(c, moves[i]);
      table[coord * moves.length + i] = getCoord(c);
    }
  }
  return table;
}
const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);
const twistMove = buildMoveTable(2187, (x) => { const c = identityCube(); setTwist(c, x); return c; }, getTwist, ALL_MOVES);
const flipMove = buildMoveTable(2048, (x) => { const c = identityCube(); setFlip(c, x); return c; }, getFlip, ALL_MOVES);
const sliceMove = buildMoveTable(495, (x) => { const c = identityCube(); setSlice(c, x); return c; }, getSlice, ALL_MOVES);
const cornerMove = buildMoveTable(40320, (x) => { const c = identityCube(); permUnrank(x, 8, c.cp, 0, 0); return c; }, getCornerPerm, PHASE2_MOVES);
const edgeMove = buildMoveTable(40320, (x) => { const c = identityCube(); permUnrank(x, 8, c.ep, 0, 0); return c; }, getEdgePerm, PHASE2_MOVES);
const slicePermMove = buildMoveTable(24, (x) => { const c = identityCube(); permUnrank(x, 4, c.ep, 8, 8); return c; }, getSlicePerm, PHASE2_MOVES);
const cornerMove18 = buildMoveTable(40320, (x) => { const c = identityCube(); permUnrank(x, 8, c.cp, 0, 0); return c; }, getCornerPerm, ALL_MOVES);

function buildPrune(sizeA, sizeB, goalA, goalB, tableA, tableB, moveCount) {
  const dist = new Int8Array(sizeA * sizeB).fill(-1);
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0, tail = 0;
  const start = goalA * sizeB + goalB;
  dist[start] = 0; queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = Math.floor(cur / sizeB), b = cur % sizeB, d = dist[cur] + 1;
    const aBase = a * moveCount, bBase = b * moveCount;
    for (let m = 0; m < moveCount; m++) {
      const next = tableA[aBase + m] * sizeB + tableB[bBase + m];
      if (dist[next] === -1) { dist[next] = d; queue[tail++] = next; }
    }
  }
  return dist;
}
const twistSlicePrune = buildPrune(2187, 495, 0, SLICE_GOAL, twistMove, sliceMove, 18);
const flipSlicePrune = buildPrune(2048, 495, 0, SLICE_GOAL, flipMove, sliceMove, 18);
const twistFlipPrune = buildPrune(2187, 2048, 0, 0, twistMove, flipMove, 18);
const cpSlicePrune = new Int8Array(40320 * 495);
const cornerSlicePrune = buildPrune(40320, 24, 0, 0, cornerMove, slicePermMove, 10);
const edgeSlicePrune = buildPrune(40320, 24, 0, 0, edgeMove, slicePermMove, 10);

function phase1LB(twist, flip, slice) {
  const a = twistSlicePrune[twist * 495 + slice];
  const b = flipSlicePrune[flip * 495 + slice];
  const c = twistFlipPrune[twist * 2048 + flip];
  return a > b ? (a > c ? a : c) : (b > c ? b : c);
}
function phase2LB(corner, edge, sp) {
  const a = cornerSlicePrune[corner * 24 + sp];
  const b = edgeSlicePrune[edge * 24 + sp];
  return a > b ? a : b;
}
function allowed(prevFace, face) {
  if (prevFace < 0) return true;
  if (face % 3 !== prevFace % 3) return true;
  return face > prevFace;
}
const MOVE_FACE = new Int8Array(18);
for (let m = 0; m < 18; m++) MOVE_FACE[m] = Math.floor(m / 3);
const ALLOWED_LIST = [];
for (let pf = -1; pf < 6; pf++) {
  const list = [];
  for (let m = 0; m < 18; m++) if (allowed(pf, MOVE_FACE[m])) list.push(m);
  ALLOWED_LIST.push(Int8Array.from(list));
}

// Phase-2 meet-in-the-middle table: BFS from solved up to MITM_DEPTH.
const mitm = new Map();
{
  mitm.set(0, '');
  let frontier = [0];
  for (let depth = 1; depth <= MITM_DEPTH; depth++) {
    const next = [];
    for (const key of frontier) {
      const sp = key % 24;
      const tmp = (key - sp) / 24;
      const edge = tmp % 40320;
      const corner = (tmp - edge) / 40320;
      const code = mitm.get(key);
      const cBase = corner * 10, eBase = edge * 10, sBase = sp * 10;
      for (let i = 0; i < 10; i++) {
        const nk = (cornerMove[cBase + i] * 40320 + edgeMove[eBase + i]) * 24 + slicePermMove[sBase + i];
        if (!mitm.has(nk)) { mitm.set(nk, code + i); next.push(nk); }
      }
    }
    frontier = next;
  }
}
function mitmSolution(code) {
  const out = [];
  for (let j = code.length - 1; j >= 0; j--) {
    const move = PHASE2_MOVES[code.charCodeAt(j) - 48];
    const power = move % 3;
    out.push(move - power + (power === 1 ? 1 : 2 - power));
  }
  return out;
}

let nodes = 0;
let nodes2 = 0;
let deepGlobalBudget = 10000000;
let aborted = false;
let aborted2 = false;
const PHASE2_CALL_CAP = 300000;
const phase2Success = new Map();
const phase2FailTop = new Map();
const phase2FailNode = new Map();

const SCRATCH = 20;
const candIdx = new Int8Array(SCRATCH * 10);
const candLB = new Int8Array(SCRATCH * 10);
const candC = new Int32Array(SCRATCH * 10);
const candE = new Int32Array(SCRATCH * 10);
const candS = new Int8Array(SCRATCH * 10);

function dfs2(remaining, corner, edge, sp, prevFace, depth) {
  nodes2++;
  if (nodes2 > PHASE2_CALL_CAP) { aborted2 = true; return null; }
  if (corner === 0 && edge === 0 && sp === 0) return [];
  const key = (corner * 40320 + edge) * 24 + sp;
  if (remaining <= MITM_DEPTH) {
    const code = mitm.get(key);
    if (code === undefined || code.length > remaining) return null;
    return mitmSolution(code);
  }
  if (phase2LB(corner, edge, sp) > remaining) return null;
  const failKey = key * 7 + prevFace + 1;
  const proven = phase2FailNode.get(failKey);
  if (proven !== undefined && proven >= remaining) return null;
  const base = depth * 10;
  let count = 0;
  const cBase = corner * 10, eBase = edge * 10, sBase = sp * 10;
  for (let i = 0; i < 10; i++) {
    const face = Math.floor(PHASE2_MOVES[i] / 3);
    if (!allowed(prevFace, face)) continue;
    const nc = cornerMove[cBase + i], ne = edgeMove[eBase + i], ns = slicePermMove[sBase + i];
    const lb = phase2LB(nc, ne, ns);
    if (lb <= remaining - 1) {
      candIdx[base + count] = i; candLB[base + count] = lb;
      candC[base + count] = nc; candE[base + count] = ne; candS[base + count] = ns;
      count++;
    }
  }
  for (let a = 1; a < count; a++) {
    const li = candLB[base + a], ii = candIdx[base + a], ci = candC[base + a], ei = candE[base + a], si = candS[base + a];
    let b = a - 1;
    while (b >= 0 && candLB[base + b] > li) {
      candLB[base + b + 1] = candLB[base + b]; candIdx[base + b + 1] = candIdx[base + b];
      candC[base + b + 1] = candC[base + b]; candE[base + b + 1] = candE[base + b]; candS[base + b + 1] = candS[base + b];
      b--;
    }
    candLB[base + b + 1] = li; candIdx[base + b + 1] = ii; candC[base + b + 1] = ci; candE[base + b + 1] = ei; candS[base + b + 1] = si;
  }
  for (let a = 0; a < count; a++) {
    const i = candIdx[base + a];
    const sub = dfs2(remaining - 1, candC[base + a], candE[base + a], candS[base + a], Math.floor(PHASE2_MOVES[i] / 3), depth + 1);
    if (sub !== null) return [PHASE2_MOVES[i], ...sub];
    if (aborted2) return null;
  }
  phase2FailNode.set(failKey, remaining);
  return null;
}

function solvePhase2Exact(corner, edge, sp, maxDepth) {
  if (corner === 0 && edge === 0 && sp === 0) return [];
  const key = (corner * 40320 + edge) * 24 + sp;
  const cached = phase2Success.get(key);
  if (cached !== undefined) return cached.length <= maxDepth ? cached : null;
  const code = mitm.get(key);
  if (code !== undefined) {
    const sol = mitmSolution(code);
    phase2Success.set(key, sol);
    return sol.length <= maxDepth ? sol : null;
  }
  const failTop = phase2FailTop.get(key);
  if (failTop !== undefined && failTop >= maxDepth) return null;
  const lb = phase2LB(corner, edge, sp);
  if (lb > maxDepth) return null;
  nodes2 = 0; aborted2 = false;
  for (let limit = lb; limit <= maxDepth; limit++) {
    const sol = dfs2(limit, corner, edge, sp, -1, 0);
    if (sol !== null) { phase2Success.set(key, sol); return sol; }
    if (aborted2) return null;
  }
  phase2FailTop.set(key, maxDepth);
  return null;
}

function simplify(moves) {
  const stack = [];
  for (const m of moves) {
    const face = Math.floor(m / 3);
    const opposite = face < 3 ? face + 3 : face - 3;
    let idx = stack.length - 1;
    while (idx >= 0 && Math.floor(stack[idx] / 3) === opposite) idx--;
    if (idx >= 0 && Math.floor(stack[idx] / 3) === face) {
      const total = (stack[idx] % 3) + 1 + (m % 3) + 1;
      const merged = total % 4;
      stack.splice(idx, 1);
      if (merged !== 0) stack.splice(idx, 0, face * 3 + merged - 1);
    } else {
      stack.push(m);
    }
  }
  return stack;
}

let currentBudget = 2000000;
function solveCubeCore(cube, globalBestLen, minDepth, maxDepth, budget) {
  currentBudget = budget;
  if (isSolved(cube)) return [];
  nodes = 0;
  aborted = false;
  const twist = getTwist(cube), flip = getFlip(cube), slice = getSlice(cube), cp0 = getCornerPerm(cube);
  let best = null;
  let bestLen = globalBestLen;
  const seenG1 = new Map();
  const path = [];
  const childMove = new Int8Array(24 * 18);
  const childH = new Int8Array(24 * 18);
  const childT = new Int32Array(24 * 18);
  const childF = new Int32Array(24 * 18);
  const childS = new Int32Array(24 * 18);
  const childCP = new Int32Array(24 * 18);

  const evaluateEndpoint = () => {
    const c = applyMoves(cloneCube(cube), path);
    const corner = getCornerPerm(c), edge = getEdgePerm(c), sp = getSlicePerm(c);
    const key = (corner * 40320 + edge) * 24 + sp;
    const prev = seenG1.get(key);
    if (prev !== undefined && prev <= path.length) return;
    seenG1.set(key, path.length);
    if (path.length + phase2LB(corner, edge, sp) >= bestLen) return;
    const sol2 = solvePhase2Exact(corner, edge, sp, Math.min(18, bestLen - path.length - 1));
    if (sol2 !== null) {
      const total = simplify(path.concat(sol2));
      if (total.length < bestLen) { best = total; bestLen = total.length; }
    }
  };

  const dfs1 = (remaining, t, fl, sl, cp, prevFace) => {
    nodes++;
    if (nodes > currentBudget) { aborted = true; return; }
    if (t === 0 && fl === 0 && sl === SLICE_GOAL) {
      if (remaining === 0) evaluateEndpoint();
      return;
    }
    if (remaining === 0) return;
    const lb1 = phase1LB(t, fl, sl);
    if (lb1 > remaining) return;
    if (path.length + lb1 >= bestLen) return;
    const base = path.length * 18;
    let count = 0;
    const tBase = t * 18, fBase = fl * 18, sBase = sl * 18, cpBase = cp * 18;
    const movesList = ALLOWED_LIST[prevFace + 1];
    for (let mi = 0; mi < movesList.length; mi++) {
      const move = movesList[mi];
      const nt = twistMove[tBase + move], nf = flipMove[fBase + move], ns = sliceMove[sBase + move], ncp = cornerMove18[cpBase + move];
      const la = twistSlicePrune[nt * 495 + ns];
      const lbv = flipSlicePrune[nf * 495 + ns];
      const lc = twistFlipPrune[nt * 2048 + nf];
      const ch = la > lbv ? (la > lc ? la : lc) : (lbv > lc ? lbv : lc);
      if (ch > remaining - 1) continue;
      if (path.length + 1 + ch >= bestLen) continue;
      childMove[base + count] = move; childH[base + count] = ch;
      childT[base + count] = nt; childF[base + count] = nf; childS[base + count] = ns; childCP[base + count] = ncp;
      count++;
    }
    for (let a = 1; a < count; a++) {
      const hv = childH[base + a], mv = childMove[base + a], tv = childT[base + a], fv = childF[base + a], sv = childS[base + a], cv = childCP[base + a];
      let b = a - 1;
      while (b >= 0 && childH[base + b] > hv) {
        childH[base + b + 1] = childH[base + b]; childMove[base + b + 1] = childMove[base + b];
        childT[base + b + 1] = childT[base + b]; childF[base + b + 1] = childF[base + b]; childS[base + b + 1] = childS[base + b]; childCP[base + b + 1] = childCP[base + b];
        b--;
      }
      childH[base + b + 1] = hv; childMove[base + b + 1] = mv; childT[base + b + 1] = tv; childF[base + b + 1] = fv; childS[base + b + 1] = sv; childCP[base + b + 1] = cv;
    }
    for (let a = 0; a < count; a++) {
      path.push(childMove[base + a]);
      dfs1(remaining - 1, childT[base + a], childF[base + a], childS[base + a], childCP[base + a], MOVE_FACE[childMove[base + a]]);
      path.pop();
      if (aborted) return;
    }
  };

  for (let d = Math.max(minDepth, phase1LB(twist, flip, slice)); d <= maxDepth && d < bestLen; d++) {
    dfs1(d, twist, flip, slice, cp0, -1);
    if (aborted) break;
  }
  return best;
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
    const power = moves[i] % 3;
    out.push(moves[i] - power + (power === 1 ? 1 : 2 - power));
  }
  return out;
}

// Whole-cube rotations used to run the two-phase search on the RL and FB axes:
// conjugating the cube by a rotation turns that axis into the UD axis.
const FACE_VEC = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const CORNER_POS = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]];
const EDGE_POS = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1], [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]];
const FACELET_INFO = new Array(54);
const faceletKey = new Map();
{
  for (let i = 0; i < 6; i++) FACELET_INFO[9 * i + 4] = { pos: FACE_VEC[FACES[i]], normal: FACES[i] };
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) FACELET_INFO[CORNER_FACELET[i][n]] = { pos: CORNER_POS[i], normal: CORNER_COLOR[i][n] };
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) FACELET_INFO[EDGE_FACELET[i][n]] = { pos: EDGE_POS[i], normal: EDGE_COLOR[i][n] };
  FACELET_INFO.forEach((it, idx) => faceletKey.set(it.pos.join(',') + '|' + it.normal, idx));
}
function makeRotation(rotVec) {
  const perm = new Array(54);
  const rename = {};
  const faceBack = {};
  for (const fc of FACES) {
    const v = rotVec(FACE_VEC[fc]);
    const mapped = [...FACES].find((g) => FACE_VEC[g].join(',') === v.join(','));
    rename[fc] = mapped;
    faceBack[mapped] = fc;
  }
  for (let idx = 0; idx < 54; idx++) {
    const it = FACELET_INFO[idx];
    const pos = rotVec(it.pos);
    perm[idx] = faceletKey.get(pos.join(',') + '|' + rename[it.normal]);
  }
  return { perm, rename, faceBack };
}
const ROTATIONS = [
  null,
  makeRotation(([x, y, z]) => [y, -x, z]),
  makeRotation(([x, y, z]) => [x, z, -y]),
];
function conjugateCube(cube, rot) {
  if (rot === null) return cube;
  const src = toFacelets(cube);
  const out = new Array(54);
  for (let idx = 0; idx < 54; idx++) out[rot.perm[idx]] = rot.rename[src[idx]];
  const parsed = parseCube(out.join(''));
  if (parsed === null) throw new Error('rotation failed');
  return parsed;
}
function mapMovesBack(moves, rot) {
  if (rot === null) return moves;
  return moves.map((m) => FACES.indexOf(rot.faceBack[FACES[Math.floor(m / 3)]]) * 3 + (m % 3));
}

function solveCube(cube) {
  let best = null;
  let bestLen = Infinity;
  const directions = [];
  for (const rot of ROTATIONS) {
    const c2 = conjugateCube(cube, rot);
    directions.push({ cube: c2, rot, inverted: false, dirBest: Infinity });
    directions.push({ cube: inverseCube(c2), rot, inverted: true, dirBest: Infinity });
  }
  const applyResult = (dir, core) => {
    if (core === null) return;
    let total = dir.inverted ? invertMoves(core) : core;
    total = simplify(mapMovesBack(total, dir.rot));
    dir.dirBest = Math.min(dir.dirBest, total.length);
    if (total.length < bestLen && isSolved(applyMoves(cloneCube(cube), total))) { best = total; bestLen = total.length; }
  };
  directions.forEach((dir, di) => {
    if (bestLen <= 16) return;
    if (di >= 4 && bestLen <= 18) return;
    applyResult(dir, solveCubeCore(dir.cube, bestLen, 0, bestLen <= 17 ? 11 : 12, 2000000));
  });
  if (bestLen >= 18) {
    const ordered = directions.slice().sort((a, b) => (b.dirBest === Infinity ? 1 : 0) - (a.dirBest === Infinity ? 1 : 0) || b.dirBest - a.dirBest);
    let deepBudget = Math.min(12000000, deepGlobalBudget);
    ordered.forEach((dir, di) => {
      if (bestLen <= 17 || deepBudget <= 0) return;
      applyResult(dir, solveCubeCore(dir.cube, bestLen, 13, 16, Math.min(di < 3 ? 1200000 : 700000, deepBudget)));
      deepBudget -= nodes;
      deepGlobalBudget -= nodes;
    });
  }
  if (best === null || !isSolved(applyMoves(cloneCube(cube), best))) throw new Error('solution does not solve');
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
