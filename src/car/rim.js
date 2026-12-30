// Forged centre-lock wheel, proportions taken from photos: five twin spokes that dive towards the hub, a sloping lip and a stepped rim. Also its tyre.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { cyl, lathe, merge, mirror, monotone, circlePts } from '../geo.js';

const R = 0.285, N = 5, H = Math.PI / N;
const turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)], polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
/** Rounds each corner [x, y, radius] of an outline and adds points along its edges, so that it can follow the dished face. */
function soften(P, step = 0.005) {
  const out = [], n = P.length, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  P.forEach((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], la = d(p, a), lb = d(p, b), s = mix(p, a, Math.min(p[2], la * 0.48) / la), e = mix(p, b, Math.min(p[2], lb * 0.48) / lb); const C = p[2] > 0.005 ? 16 : 3; for (let k = 0; k <= C; k++) out.push(mix(mix(s, p, k / C), mix(p, e, k / C), k / C)); });
  return out.flatMap((p, i) => { const q = out[(i + 1) % out.length], m = Math.max(1, Math.ceil(d(p, q) / (Math.hypot(...p) > 0.222 || Math.hypot(...q) > 0.222 ? step * 0.7 : step))); return d(p, q) < 1e-6 ? [] : Array.from({ length: m }, (_, k) => mix(p, q, k / m)); });
}
/** Moves an outline towards its inside. */
const inset = (P, by) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], x = b[0] - a[0], y = b[1] - a[1]; let l = Math.hypot(x, y) || 1; if (by > 0) { const t = Math.min(1, Math.max(0, (Math.hypot(...p) - 0.215) / 0.033)); l /= 1 - 0.85 * t * t * (3 - 2 * t); } return [p[0] - (y / l) * by, p[1] + (x / l) * by]; }); // the flare fades out at the rim

/** Wheel centred on the axle. face: how far out the lip stands, inner: inboard edge, s: side of the car, phase: how far it is turned. */
export function rim(face, inner, s, phase = 0) {
  const Ro = 0.885, rimEdge = (a) => [-3, -2, -1, 0, 1, 2, 3].map((k) => [...polar(R * Ro, (a * k) / 3), Math.abs(k) === 3 ? 0.009 : 0.004]), up = (l) => l.map(([x, y, r]) => [x * R, y * R, r]);
  const fork = [...up([[0.405, 0, 0.012]]), ...rimEdge(0.314)], wide = [...up([[0.262, 0, 0.004], [0.262, -0.172, 0.026]]), ...rimEdge(0.276), ...up([[0.262, 0.172, 0.026]])];
  const holes = []; const cut = (P, a, k) => { P = soften(P); let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (A < 0) P.reverse(); holes.push([P.map((p) => turn(p, a + phase)), k]); };
  for (let i = 0; i < N; i++) { cut(fork, 2 * H * i, 1); cut(wide, 2 * H * i + H, 1); }
  cut(circlePts(0, 0, 0.05, 120).map((p) => [...p, 0.001]), 0, 0);
  // the spokes are narrow at the face and widen towards the back
  const levels = [...[0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 5) * 1.5708; return [0.0046 * (1 - Math.cos(a)), -0.0036 * (1 - Math.sin(a))]; }), [0.01, 0.0009], [0.016, 0.0024], [0.022, 0.0043], [0.0275, 0.0063], [0.0292, 0.0063], [0.03, 0.0052]], last = levels.length - 1, dish = monotone([0.04, 0.07, 0.1, 0.14, 0.18, 0.215, 0.24, 0.2535, 0.28, 0.29], [-0.06, -0.058, -0.051, -0.0405, -0.027, -0.0155, -0.0086, -0.0058, -0.0004, 0]),
    ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); },
    // each spoke runs out over the lip as a soft crest that narrows to a point
    crest = ([x, y]) => { const r = Math.hypot(x, y); if (r < 0.236 || r > 0.2785) return 0; let a = (((Math.atan2(y, x) - phase) % (2 * H)) + 2 * H) % (2 * H); a = Math.min(Math.abs(a - 0.333), Math.abs(a - 2 * H + 0.333)); const k = ss(0.2535, 0.2785, r); return 0.0017 * ss(0.236, 0.2535, r) * (1 - k) * Math.exp(-(((a * r) / (0.0036 - 0.0022 * k)) ** 2)); },
    Z = (p, d) => face + dish(Math.hypot(...p)) + crest(p) * Math.max(0, 1 - d / 0.0046) - d;
  const pos = [], tri = (a, da, b, db, c, dc) => pos.push(a[0], a[1], Z(a, da), b[0], b[1], Z(b, db), c[0], c[1], Z(c, dc)), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > p[1] !== P[j][1] > p[1] && p[0] < ((P[j][0] - P[i][0]) * (p[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const caps = [];
  const key = (p) => Math.round(p[0] * 1e6) * 1e7 + Math.round(p[1] * 1e6), rimPts = new Set(); // points shared with the window walls stay as they are
  const long = (a, b, back) => { const l = len(a, b); if (l < 0.0075 && rimPts.has(key(a)) && rimPts.has(key(b))) return false; const m = mid(a, b), r = Math.hypot(...m); let q = 0.013; if (!back && r > 0.215) { let g = (((Math.atan2(m[1], m[0]) - phase) % (2 * H)) + 2 * H) % (2 * H); g = Math.min(Math.abs(g - 0.333), Math.abs(g - 2 * H + 0.333)) * r; q = Math.min(0.013, 0.0042 + 0.9 * Math.max(0, g - 0.006, 0.236 - r)); } return l > q; };
  // front and back faces, split finely enough to follow the dish and the crests; neighbours always split a shared edge alike
  const face_ = (T, sg) => { for (let n = 0; n < 9; n++) { const U = []; for (const [a, b, c] of T) { const x = long(a, b, sg < 0), y = long(b, c, sg < 0), z = long(c, a, sg < 0), p = mid(a, b), q = mid(b, c), r = mid(c, a); if (x && y && z) U.push([a, p, r], [p, b, q], [r, q, c], [p, q, r]); else if (x && y) U.push([p, b, q], [a, p, q], [a, q, c]); else if (y && z) U.push([q, c, r], [b, q, r], [b, r, a]); else if (z && x) U.push([r, a, p], [c, r, p], [c, p, b]); else if (x) U.push([a, p, c], [p, b, c]); else if (y) U.push([b, q, a], [q, c, a]); else if (z) U.push([c, r, b], [r, a, b]); else U.push([a, b, c]); } if (U.length === T.length) break; T = U; } return T; };
  for (const [k, sg] of [[0, 1], [last, -1]]) { const [d, by] = levels[k], disc = circlePts(0, 0, k ? 0.2565 : 0.2795, k ? 240 : 480), hs = holes.map(([P, m]) => inset(P, by * (by < 0 ? 1 : m))), v = (l) => l.map((p) => new THREE.Vector2(...p)), all = [disc, ...hs].flat(); rimPts.clear(); all.forEach((p) => rimPts.add(key(p))); const flat = []; for (const t of THREE.ShapeUtils.triangulateShape(v(disc), hs.map(v))) { let [a, b, c] = t.map((i) => all[i]); const A = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(A) < 1e-10) continue; if (A < 0) [b, c] = [c, b]; const h = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; if (!hs.some((P) => inside(h, P))) flat.push([a, b, c]); } for (const [a, b, c] of face_(flat, sg)) for (const p of sg > 0 ? [a, b, c] : [a, c, b]) caps.push(p[0], p[1], Z(p, d)); }
  for (const [P, m] of holes) for (let k = 0; k < last; k++) { const [d0, b0] = levels[k], [d1, b1] = levels[k + 1], A = inset(P, b0 * (b0 < 0 ? 1 : m)), B = inset(P, b1 * m); A.forEach((a, i) => { const j = (i + 1) % A.length; tri(a, d0, A[j], d0, B[i], d1); tri(A[j], d0, B[j], d1, B[i], d1); }); }
  const buf = (p, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; }, weld = (p) => { const g = mergeVertices(buf(p), 2e-6); g.computeVertexNormals(); return g; }, g = weld(pos.concat(caps)); // one skin with shared normals: no facets
  { const q = g.attributes.position, n = g.attributes.normal, e = 4e-4; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); if (Math.abs(q.getZ(i) - Z([x, y], 0)) > 4e-6) continue; const v = new THREE.Vector3((Z([x - e, y], 0) - Z([x + e, y], 0)) / (2 * e), (Z([x, y - e], 0) - Z([x, y + e], 0)) / (2 * e), 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); } } // exact normals on the visible face
  const f = face, b = inner, barrel = lathe('z', [[0.2535, f - 0.009], [0.2665, f - 0.006], [0.279, f - 0.0009], [0.2795, f - 0.0005], [0.2815, f - 0.0002], [0.283, f - 0.0002], [0.2842, f - 0.0008], [0.2849, f - 0.002], [0.285, f - 0.0035], [0.285, f - 0.014], [0.275, f - 0.02], [0.268, f - 0.055], [0.262, f - 0.09], [0.262, b + 0.06], [0.269, b + 0.03], [0.284, b + 0.012], [0.284, b], [0.275, b], [0.26, b + 0.03], [0.2555, b + 0.06], [0.2555, f - 0.074], [0.238, f - 0.061], [0.2364, f - 0.058], [0.236, f - 0.053], [0.2362, f - 0.042], [0.2372, f - 0.0385], [0.2395, f - 0.036], [0.2445, f - 0.0335], [0.2468, f - 0.032], [0.2484, f - 0.029], [0.2515, f - 0.012], [0.2535, f - 0.009]], 0, 0, 0, 240, 0.75);
  const hub = lathe('z', [[0.05, f - 0.14], [0.074, f - 0.14], [0.0665, f - 0.075], [0.05, f - 0.075], [0.05, f - 0.14]]);
  const out = merge(g, barrel, hub), valve = merge(cyl('z', -0.243, 0, f - 0.026, 0.0045, 0.02, 14));
  return (s < 0 ? [out, valve].map(mirror) : [out, valve]);
}

/** Outer profile of the tyre as [radius, distance from its middle]. */
const WALL = [[0.283, 0.155], [0.29, 0.1625], [0.3, 0.168], [0.313, 0.17], [0.327, 0.1665], [0.34, 0.158], [0.35, 0.146], [0.3565, 0.128], [0.3592, 0.105]];
const wallAt = (() => { const s = [0]; WALL.forEach((p, i) => i && s.push(s[i - 1] + Math.hypot(p[0] - WALL[i - 1][0], p[1] - WALL[i - 1][1]))); const a = monotone(s, WALL.map((p) => p[0])), b = monotone(s, WALL.map((p) => p[1])), L = s[s.length - 1]; return (t) => [a(t * L), b(t * L)]; })();
/** Road tyre centred on z = mid: smooth sidewalls, three grooves round the tread, and slots over the shoulders. */
export function tyre(mid, s) {
  const side = Array.from({ length: 25 }, (_, i) => wallAt(i / 24)), gr = [0.056, 0, -0.056].flatMap((z) => [[0.3598, z + 0.0055], [0.3535, z + 0.0045], [0.3535, z - 0.0045], [0.3598, z - 0.0055]]);
  const body = lathe('z', [...side, ...gr, ...side.map(([r, z]) => [r, -z]).reverse(), side[0]], 0, 0, 0, 160, 0.7).translate(0, 0, mid);
  // strips laid just above the surface, from sidewall position t0 to t1, skewed along the way
  const strip = (n, t0, t1, w, skew, sg, K = 6) => { const pos = []; for (let i = 0; i < n; i++) { const P = Array.from({ length: K + 1 }, (_, k) => { const t = t0 + ((t1 - t0) * k) / K, [r, z] = wallAt(t), a = (i / n) * 6.28319 + skew * (k / K) ** 2, h = (w * (1 - 0.45 * (1 - k / K))) / 2 / r; return [-h, h].map((q) => [(r + 0.0005) * Math.cos(a + q), (r + 0.0005) * Math.sin(a + q), mid + sg * (z + 0.0005)]); }); for (let k = 0; k < K; k++) { const [a, b] = P[k], [c, d] = P[k + 1]; for (const p of sg < 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]) pos.push(...p); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return toCreasedNormals(g, 0.5); };
  const rib = (n, z0, z1, w, skew, off) => { const pos = []; for (let i = 0; i < n; i++) { const a = ((i + off) / n) * 6.28319, h = w / 2 / 0.36, p = (z, q) => [0.3603 * Math.cos(a + q), 0.3603 * Math.sin(a + q), mid + z], A = p(z0, -h), B = p(z0, h), C = p(z1, skew - h), D = p(z1, skew + h); pos.push(...(z1 > z0 ? [A, B, C, B, D, C] : [A, C, B, B, C, D]).flat()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
  const slots = merge(strip(46, 0.62, 1, 0.007, 0.05, 1), strip(46, 0.62, 1, 0.007, 0.05, -1), rib(46, 0.105, 0.068, 0.0055, 0.03, 0.37), rib(46, -0.105, -0.068, 0.0055, 0.03, 0.37), rib(46, 0.044, 0.014, 0.0045, 0.05, 0), rib(46, -0.044, -0.014, 0.0045, 0.05, 0.5));
  return s < 0 ? [body, slots].map(mirror) : [body, slots];
}
