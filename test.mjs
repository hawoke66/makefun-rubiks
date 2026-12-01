import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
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
const QUARTER = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];
function identity() { return { cp: [0,1,2,3,4,5,6,7], co: [0,0,0,0,0,0,0,0], ep: [0,1,2,3,4,5,6,7,8,9,10,11], eo: [0,0,0,0,0,0,0,0,0,0,0,0] }; }
function mul(c, m) {
  const cp = [], co = [], ep = [], eo = [];
  for (let i = 0; i < 8; i++) { cp[i] = c.cp[m.cp[i]]; co[i] = (c.co[m.cp[i]] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = c.ep[m.ep[i]]; eo[i] = (c.eo[m.ep[i]] + m.eo[i]) & 1; }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo; return c;
}
const MOVES = [];
for (let face = 0; face < 6; face++) for (let p = 0; p < 3; p++) { const c = identity(); for (let k = 0; k <= p; k++) mul(c, QUARTER[face]); MOVES.push(c); }
function apply(c, moves) { for (const m of moves) mul(c, MOVES[m]); return c; }
function solved(c) { return c.cp.every((x, i) => x === i && c.co[i] === 0) && c.ep.every((x, i) => x === i && c.eo[i] === 0); }
function facelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) & 1]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}
function parse(text) {
  return text.trim().split(/\s+/).filter(Boolean).map((tok) => {
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (!m) throw new Error(`bad move ${tok}`);
    return FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2);
  });
}
function rng(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

const root = join(process.cwd(), '.tmp-test');
rmSync(root, { recursive: true, force: true });
const input = join(root, 'input'), output = join(root, 'output');
const rand = rng(20261201);
const cases = [];
for (let n = 1; n <= 10; n++) {
  const L = 16 + Math.floor(rand() * 3);
  const moves = [];
  let last = -1;
  while (moves.length < L) {
    const m = Math.floor(rand() * 18), face = Math.floor(m / 3);
    if (face === last || face === last - 3) continue;
    moves.push(m); last = face;
  }
  const cube = apply(identity(), moves);
  const id = `i${String(n).padStart(3, '0')}`;
  mkdirSync(join(input, id), { recursive: true });
  writeFileSync(join(input, id, 'cube.txt'), facelets(cube) + '\n');
  cases.push({ id, L, par: L - 2, cube });
}
const start = Date.now();
execFileSync(process.execPath, ['main.ts'], { env: { ...process.env, MAKEFUN_INPUT_DIR: input, MAKEFUN_OUTPUT_DIR: output }, stdio: 'inherit' });
const elapsed = Date.now() - start;
let totalMoves = 0, totalPoints = 0;
for (const c of cases) {
  const sol = parse(readFileSync(join(output, c.id, 'solution.txt'), 'utf8'));
  const check = apply({ cp: c.cube.cp.slice(), co: c.cube.co.slice(), ep: c.cube.ep.slice(), eo: c.cube.eo.slice() }, sol);
  if (!solved(check)) throw new Error(`${c.id} not solved`);
  const share = Math.min(1, c.par / sol.length);
  const points = 200 + 800 * share * share;
  totalMoves += sol.length; totalPoints += points;
  console.log(`${c.id}: L=${c.L} par=${c.par} moves=${sol.length} points=${points.toFixed(1)}`);
}
console.log(`all solved; avgMoves=${(totalMoves / cases.length).toFixed(2)} score=${Math.round(1000 * totalPoints / cases.length)} elapsedMs=${elapsed}`);
rmSync(root, { recursive: true, force: true });
