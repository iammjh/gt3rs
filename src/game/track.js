// The three places to drive, as numbers: straights joined by arcs, then smoothed so that corners tighten gradually. No drawing here.
// Metres; x and z lie flat, "right" is +z when heading along +x.
const PLACES = {
  circuit: { half: 6.2, wall: 17, start: 40, origin: [-120, 0], corners: [ // x, z, radius of the bend at that point
  [330, 0, 62], [372, 215, 80], [640, 262, 48], [612, 470, 34], [420, 395, 60], [300, 560, 95], [20, 590, 60], [-70, 400, 70], [130, 300, 27],
  [60, 175, 32], [-170, 262, 75], [-300, 420, 60], [-480, 330, 70], [-470, 0, 105]] },
  // two straights of more than 8 km, joined by wide bends
  speed: { half: 8.4, wall: 15, start: 60, origin: [-4180, 0], step: 4, corners: [[-4500, 0, 285], [4500, 0, 285], [4500, 620, 285], [-4500, 620, 285]] },
  // a paved show ground: the course is only painted, the car may go anywhere up to the wall
  drift: { half: 7, wall: 0, start: 12, origin: [-60, -46], step: 0.5, arena: [122, 76], corners: [[86, -46, 24], [88, -4, 17], [34, -8, 16], [30, 46, 19], [-20, 50, 19], [-22, 4, 15], [-58, 12, 17], [-60, 52, 14], [-100, 50, 17], [-98, -46, 25]] },
};
export const KERB = 1.1;
/** half: half road width. wall: barrier distance from the centre. start: start line, metres along. */
function build(kind) {
  const place = PLACES[kind], CORNERS = place.corners, n = CORNERS.length, pts = [], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(...a), step = place.step || 1, reach = Math.max(1, Math.round(6 / step));
  const arcs = CORNERS.map((c, i) => {
    const p = CORNERS[(i + n - 1) % n], q = CORNERS[(i + 1) % n], a = sub(p, c), b = sub(q, c), la = len(a), lb = len(b), ua = a.map((v) => v / la), ub = b.map((v) => v / lb);
    const half = Math.acos(ua[0] * ub[0] + ua[1] * ub[1]) / 2, t = c[2] / Math.tan(half), s = Math.sign(ub[0] * ua[1] - ub[1] * ua[0]) || 1; // s: +1 turns right
    return { in: [c[0] + ua[0] * t, c[1] + ua[1] * t], out: [c[0] + ub[0] * t, c[1] + ub[1] * t], dir: [-ua[0], -ua[1]], turn: Math.PI - 2 * half, s, r: c[2], t, la, lb };
  });
  arcs.forEach((A, i) => {
    const m = Math.max(4, Math.round((A.turn * A.r) / step)), c = [A.in[0] - A.dir[1] * A.s * A.r, A.in[1] + A.dir[0] * A.s * A.r], a0 = Math.atan2(A.in[1] - c[1], A.in[0] - c[0]);
    for (let k = 0; k <= m; k++) { const a = a0 + (A.s * A.turn * k) / m; pts.push([c[0] + Math.cos(a) * A.r, c[1] + Math.sin(a) * A.r]); }
    const B = arcs[(i + 1) % n], d = sub(B.in, A.out), l = len(d), q = Math.round(l / step); for (let k = 1; k < q; k++) pts.push([A.out[0] + (d[0] * k) / q, A.out[1] + (d[1] * k) / q]);
  });
  // blur along the line: bends start and end gently
  let P = pts; for (let r = 0; r < (kind === 'drift' ? 10 : 60); r++) P = P.map((p, i) => { const a = P[(i + P.length - reach) % P.length], b = P[(i + reach) % P.length]; return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]; });
  // even spacing
  const cum = [0]; for (let i = 1; i <= P.length; i++) cum.push(cum[i - 1] + len(sub(P[i % P.length], P[i - 1])));
  const L = cum.at(-1), N = Math.round(L / (kind === 'drift' ? 1 : 2)), ds = L / N, x = new Float64Array(N), z = new Float64Array(N); let j = 0;
  // sample 0 sits on the main straight, which runs along +x at z = 0
  let first = 0, best = 1e9; P.forEach((p, i) => { const d = Math.hypot(p[0] - place.origin[0], p[1] - place.origin[1]); if (d < best) { best = d; first = i; } });
  for (let i = 0; i < N; i++) { const s = (cum[first] + i * ds) % L; if (i && s < ds) j = 0; if (!i) j = first; while (cum[j + 1] < s) j++; const f = (s - cum[j]) / (cum[j + 1] - cum[j]), a = P[j % P.length], b = P[(j + 1) % P.length]; x[i] = a[0] + (b[0] - a[0]) * f; z[i] = a[1] + (b[1] - a[1]) * f; }
  const tx = new Float64Array(N), tz = new Float64Array(N), k = new Float64Array(N), w = (i) => ((i % N) + N) % N;
  for (let i = 0; i < N; i++) { const a = w(i - 1), b = w(i + 1), l = Math.hypot(x[b] - x[a], z[b] - z[a]); tx[i] = (x[b] - x[a]) / l; tz[i] = (z[b] - z[a]) / l; }
  for (let i = 0; i < N; i++) { const a = w(i - 2), b = w(i + 2); k[i] = Math.asin(Math.max(-1, Math.min(1, tx[a] * tz[b] - tz[a] * tx[b]))) / (4 * ds); } // + bends right
  // gravel lies outside the tighter bends and a little beyond them
  const gravel = new Int8Array(N); if (kind === 'circuit') for (let i = 0; i < N; i++) if (Math.abs(k[i]) > 1 / 110) for (let q = -4; q < 16; q++) gravel[w(i + q)] = -Math.sign(k[i]);
  return { kind, half: place.half, wall: place.wall, start: place.start, arena: place.arena, x, z, tx, tz, k, gravel, N, L, ds, wrap: w };
}
const made = {};
export const track = {};
/** Switch to another place; everything that reads `track` follows. */
export function choose(kind) { Object.assign(track, (made[kind] ||= build(kind))); return track; }
choose('circuit');
/** Nearest point of the road: i sample, s metres along, d metres right of the centre. hint keeps the search short. */
export function near(px, pz, hint = -1) {
  const { x, z, tx, tz, N, ds, wrap } = track; let b = 0, e = 1e18; const at = (i) => { const d = (px - x[i]) ** 2 + (pz - z[i]) ** 2; if (d < e) { e = d; b = i; } };
  if (hint < 0) for (let i = 0; i < N; i++) at(i); else for (let q = -12; q <= 12; q++) at(wrap(hint + q));
  const ax = px - x[b], az = pz - z[b], f = ax * tx[b] + az * tz[b]; return { i: b, s: (b * ds + f + track.L) % track.L, d: -ax * tz[b] + az * tx[b] };
}
export const SURF = { road: { mu: 1, drag: 0, name: 'road' }, kerb: { mu: 0.94, drag: 0, name: 'kerb' }, grass: { mu: 0.5, drag: 0.045, name: 'grass' }, gravel: { mu: 0.58, drag: 0.2, name: 'gravel' } };
/** What lies under a point d metres off the centre at sample i. */
export function surface(i, d) {
  if (track.arena) return SURF.road; const { half, wall } = track, a = Math.abs(d), s = Math.sign(d); if (a <= half) return SURF.road; if (a <= half + KERB && kerbAt(i, s)) return SURF.kerb;
  return track.gravel[i] === s && a > half + 3 && a < wall - 1 ? SURF.gravel : SURF.grass;
}
/** Kerbs: inside of each bend, and outside where the car runs wide on the way out. */
export const kerbAt = (i, s) => { const { k, wrap } = track; if (k[i] * s > 1 / 260) return true; for (let q = 4; q < 22; q += 3) if (k[wrap(i - q)] * -s > 1 / 150) return true; return false; };
/** How far a point is beyond the barrier (negative: inside), and the direction back. */
export function beyond(px, pz, hint) {
  if (track.arena) { const [a, b] = track.arena, ox = Math.abs(px) - a, oz = Math.abs(pz) - b; return ox > oz ? { o: ox, nx: -Math.sign(px), nz: 0 } : { o: oz, nx: 0, nz: -Math.sign(pz) }; }
  const p = near(px, pz, hint), s = Math.sign(p.d); return { o: Math.abs(p.d) - track.wall, nx: track.tz[p.i] * s, nz: -track.tx[p.i] * s };
}
