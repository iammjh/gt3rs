// Geometry kernel: primitives, plus lofted surfaces that can be cut into panels.
// Axes: +x = front of car, +y = up, +z = car's right. Units: metres.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const clean = (g) => {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.clearGroups();
  return g;
};
export const merge = (...list) => {
  const l = list.flat(Infinity).filter(Boolean).map(clean);
  return l.length === 1 ? l[0] : mergeGeometries(l);
};
const orient = (g, axis) => (axis === 'x' ? g.rotateZ(-Math.PI / 2) : axis === 'z' ? g.rotateX(Math.PI / 2) : g);

export const box = (x, y, z, w, h, d, r = 0.006) =>
  clean(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))).translate(x, y, z);

/** Round bar with a small chamfer at both ends; few sides (bolt heads) stay sharp. */
export const cyl = (axis, x, y, z, r, len, seg = 40, r2 = r) => {
  if (seg < 14) return clean(orient(new THREE.CylinderGeometry(r2, r, len, seg), axis)).translate(x, y, z);
  const c = Math.min(r * 0.12, r2 * 0.12, len * 0.2, 0.0018), h = len / 2;
  return lathe(axis, [[0, -h], [r - c, -h], [r, c - h], [r2, h - c], [r2 - c, h], [0, h]], x, y, z, seg);
};

export const sphere = (x, y, z, r, seg = 28) => clean(new THREE.SphereGeometry(r, seg, seg / 2)).translate(x, y, z);

export const torus = (axis, x, y, z, R, r, seg = 48, tseg = 10) => {
  const g = new THREE.TorusGeometry(R, r, tseg, seg);
  if (axis === 'x') g.rotateY(Math.PI / 2);
  if (axis === 'y') g.rotateX(Math.PI / 2);
  return clean(g).translate(x, y, z);
};

/** Revolve [radius, axial] points about an axis. */
export const lathe = (axis, pts, x = 0, y = 0, z = 0, seg = 48, crease = 0.6) => {
  // keep faces pointing outward whichever way the profile was drawn
  let area = 0;
  pts.forEach(([a, b], i) => { const [c, d] = pts[(i + 1) % pts.length]; area += a * d - c * b; });
  if (area < 0) pts = [...pts].reverse();
  let g = new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(Math.max(r, 1e-5), a)), seg);
  g = toCreasedNormals(clean(g), crease);
  return orient(g, axis).translate(x, y, z);
};
/** Hollow ring */
export const ring = (axis, x, y, z, ro, ri, len, seg = 40) =>
  lathe(axis, [[ri, -len / 2], [ro, -len / 2], [ro, len / 2], [ri, len / 2], [ri, -len / 2]], x, y, z, seg);

export const tube = (pts, r, seg = 32, rseg = 10, closed = false) => {
  rseg = Math.max(rseg, r > 0.012 ? 22 : r > 0.006 ? 14 : 9); seg = Math.max(seg, Math.min(110, pts.length * 11)); // round enough to look smooth close up
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const g = clean(new THREE.TubeGeometry(c, seg, r, rseg, closed));
  if (closed) return g;
  const caps = [0, 1].map((t) => {
    const p = c.getPoint(t), n = c.getTangent(t).multiplyScalar(t ? 1 : -1);
    const d = new THREE.CircleGeometry(r, rseg);
    d.lookAt(n);
    return clean(d).translate(p.x, p.y, p.z);
  });
  return merge(g, caps);
};
/** Straight rod between points */
export const rod = (a, b, r, r2 = r, seg = 26) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const g = clean(new THREE.CylinderGeometry(r2, r, d.length(), seg));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
};
export const spring = (a, b, R, r, turns) => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  class Helix extends THREE.Curve {
    getPoint(t, o = new THREE.Vector3()) {
      const w = t * turns * Math.PI * 2, e = 0.9 / turns, y = t < e ? (t * t) / (2 * e) : t > 1 - e ? 1 - e - ((1 - t) ** 2) / (2 * e) : t - e / 2; // closed end coils
      return o.set(Math.cos(w) * R, (y / (1 - e)) * len, Math.sin(w) * R);
    }
  }
  const g = clean(new THREE.TubeGeometry(new Helix(), Math.round(turns * (r > 0.004 ? 36 : 18)), r, r > 0.004 ? 14 : 7));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(A.x, A.y, A.z);
};

/** Extrude a 2D outline. plane 'xy' extrudes along z, 'zy' along x, 'xz' along y. `at` = centre on the extruded axis. */
export const extrude = (pts, depth, plane = 'xy', at = 0, { bevel = 0, holes = [], smooth = false } = {}) => {
  const mk = (p, C) => {
    const s = new C();
    if (smooth) { s.moveTo(...p[0]); s.splineThru([...p.slice(1), p[0]].map((q) => new THREE.Vector2(...q))); }
    else { p.forEach((q, i) => (i ? s.lineTo(...q) : s.moveTo(...q))); s.closePath(); }
    return s;
  };
  const s = mk(pts, THREE.Shape);
  s.holes = holes.map((h) => mk(h, THREE.Path));
  let g = new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10, steps: 1,
  });
  g = toCreasedNormals(clean(g), 0.6);
  { const p = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < p.count; i += 3) { const z = p.getZ(i), s = Math.abs(z + bevel) < 1e-6 ? -1 : Math.abs(z - depth + bevel) < 1e-6 ? 1 : 0; if (s && Math.abs(p.getZ(i + 1) - z) < 1e-6 && Math.abs(p.getZ(i + 2) - z) < 1e-6) for (let k = 0; k < 3; k++) m.setXYZ(i + k, 0, 0, s); } } // flat faces stay flat
  g.translate(0, 0, -depth / 2 + bevel);
  if (plane === 'zy') g.rotateY(-Math.PI / 2).translate(at, 0, 0); // shape x -> +z
  else if (plane === 'xz') g.rotateX(Math.PI / 2).translate(0, at, 0); // shape y -> +z
  else g.translate(0, 0, at);
  return g;
};
export const circlePts = (cx, cy, r, n = 24) =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);

/** Rounded corners. pts: [x, y] or [x, y, own radius]. */
export const fillet = (pts, r, n = 6) => pts.flatMap((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), c = (u[0] * v[0] + u[1] * v[1]) / (lu * lv), h = Math.acos(Math.max(-1, Math.min(1, c))) / 2, q = p[2] ?? r;
  if (q <= 0 || h > 1.55) return [[p[0], p[1]]];
  const d = Math.min(q / Math.tan(h), lu * 0.49, lv * 0.49), A = [p[0] + (u[0] / lu) * d, p[1] + (u[1] / lu) * d], B = [p[0] + (v[0] / lv) * d, p[1] + (v[1] / lv) * d], R = d * Math.tan(h), m = [(A[0] + B[0]) / 2 - p[0], (A[1] + B[1]) / 2 - p[1]], lm = Math.hypot(...m), O = [p[0] + (m[0] / lm) * (R / Math.sin(h)), p[1] + (m[1] / lm) * (R / Math.sin(h))];
  const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let da = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  return Array.from({ length: n + 1 }, (_, k) => [O[0] + R * Math.cos(a0 + (da * k) / n), O[1] + R * Math.sin(a0 + (da * k) / n)]);
});
/** Rounded rectangle outline centred on 0. */
export const rrect = (w, h, r) => fillet([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, 4);
/** Section [side, up] carried along a path whose corners are rounded by r. For beams and rails. */
export const sweep = (pts, sec, r = 0.05, up = [0, 1, 0]) => {
  const P = pts.map((p) => new THREE.Vector3(...p)), U = new THREE.Vector3(...up), path = [P[0]];
  for (let i = 1; i < P.length - 1; i++) { const p = P[i], a = P[i - 1].clone().sub(p), b = P[i + 1].clone().sub(p), d = Math.min(r, a.length() * 0.45, b.length() * 0.45), A = p.clone().addScaledVector(a.normalize(), d), B = p.clone().addScaledVector(b.normalize(), d); for (let k = 0; k <= 8; k++) { const t = k / 8; path.push(A.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(B, t * t)); } }
  path.push(P[P.length - 1]); let area = 0; sec.forEach(([a, b], i) => { const [c, d] = sec[(i + 1) % sec.length]; area += a * d - c * b; }); if (area < 0) sec = [...sec].reverse();
  const rings = path.map((p, i) => { const t = (path[i + 1] || p).clone().sub(path[i - 1] || p).normalize(), s = t.clone().cross(U).normalize(), v = s.clone().cross(t); return sec.map(([a, b]) => p.clone().addScaledVector(s, a).addScaledVector(v, b)); }), pos = [], tri = (...l) => l.forEach((q) => pos.push(q.x, q.y, q.z)), n = sec.length;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j]; tri(a, c, b); tri(a, d, c); }
  const f = THREE.ShapeUtils.triangulateShape(sec.map((q) => new THREE.Vector2(...q)), []), E = rings[rings.length - 1]; for (let [a, b, c] of f) { if ((sec[b][0] - sec[a][0]) * (sec[c][1] - sec[a][1]) - (sec[b][1] - sec[a][1]) * (sec[c][0] - sec[a][0]) < 0) [b, c] = [c, b]; tri(rings[0][a], rings[0][b], rings[0][c]); tri(E[a], E[c], E[b]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return toCreasedNormals(g, 0.6);
};
/** Belt or chain around round wheels, seen along x. wheels: [z, y, radius] in counter-clockwise order. links: number of chain links. */
export const belt = (wheels, th, w, x, links = 0) => {
  const N = wheels.map((a, i) => { const b = wheels[(i + 1) % wheels.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), k = (a[2] - b[2]) / L, q = Math.sqrt(1 - k * k); return Math.atan2((dy / L) * k - (dx / L) * q, (dx / L) * k + (dy / L) * q); });
  const line = (o) => wheels.flatMap(([z, y, r], i) => { const a0 = N[(i + wheels.length - 1) % wheels.length]; let da = N[i] - a0; while (da < 0) da += Math.PI * 2; const n = Math.max(2, Math.ceil(da / 0.12)); return Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (da * k) / n; return [z + (r + o) * Math.cos(a), y + (r + o) * Math.sin(a)]; }); });
  const inner = line(0); if (!links) return extrude(line(th), w, 'zy', x, { holes: [inner] });
  const len = [0]; inner.forEach((p, i) => { const q = inner[(i + 1) % inner.length]; len.push(len[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); const L = len[inner.length], at = (d) => { d = ((d % L) + L) % L; let i = 0; while (len[i + 1] < d) i++; const p = inner[i], q = inner[(i + 1) % inner.length], t = (d - len[i]) / (len[i + 1] - len[i] || 1); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
  return merge(Array.from({ length: links }, (_, i) => { const m = i % 2, a = at((i / links) * L), b = at(((i + 1) / links) * L), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ww = m ? w : w * 0.55; return box(0, 0, 0, ww, th * 1.5, l * 1.28, th * 0.5).rotateX(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); }));
};
/** Hex bolt with washer. dir: +1/-1 = which way the head points along the axis; x, y, z = seat. */
export const bolt = (axis, x, y, z, r = 0.006, dir = 1) => { const o = (d) => [x + (axis === 'x' ? d * dir : 0), y + (axis === 'y' ? d * dir : 0), z + (axis === 'z' ? d * dir : 0)]; return merge(cyl(axis, ...o(r * 0.1), r * 1.35, r * 0.5, 18), cyl(axis, ...o(r * 0.7), r, r * 0.9, 6)); };
const sgn = (c, n) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
/** Smooth shell along x. rows: [x, y centre, half width, half height, squareness]. For sampleGrid. */
export const ductX = (rows, z0 = 0) => { const k = rows.map((_, i) => i / (rows.length - 1)), f = [0, 1, 2, 3, 4].map((j) => monotone(k, rows.map((r) => r[j]))); return (u, v, o = new THREE.Vector3()) => { const a = v * Math.PI * 2, n = f[4](u); return o.set(f[0](u), f[1](u) + f[3](u) * sgn(Math.sin(a), n), z0 + f[2](u) * sgn(Math.cos(a), n)); }; };
export const oval = (cx, cy, a, b, n = 3, N = 72) => Array.from({ length: N }, (_, i) => { const t = (i / N) * Math.PI * 2; return [cx + a * sgn(Math.cos(t), n), cy + b * sgn(Math.sin(t), n)]; });

/** Spur gear about an axis */
export const gear = (axis, x, y, z, r, w, teeth, bore = r * 0.35) => {
  const pts = [], h = Math.min((r * 3.2) / teeth, 0.012);
  for (let i = 0; i < teeth; i++)
    for (const [o, rr] of [[0, r - h], [0.22, r], [0.5, r], [0.72, r - h]]) {
      const a = ((i + o) / teeth) * Math.PI * 2;
      pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
    }
  const g = extrude(pts, w, 'xy', 0, { holes: [circlePts(0, 0, bore)] });
  if (axis === 'x') g.rotateY(Math.PI / 2);
  if (axis === 'y') g.rotateX(Math.PI / 2);
  return g.translate(x, y, z);
};

export const mirror = (g) => {
  g = g.clone();
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k].array;
    for (let i = 0; i < a.length; i += 9) {
      for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; }
      for (let j = 2; j < 9; j += 3) a[i + j] = -a[i + j];
    }
  }
  return g;
};

// ---- lofted surface --------------------------------------------------------
export function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const a = xs[i] - xs[i - 1], b = xs[i + 1] - xs[i];
      m[i] = (3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
    }
  }
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = Math.min(1, Math.max(0, (x - xs[i]) / h)), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
/** rows: {X, bow, pts:[[z,y],...]} front to rear. Returns S(u,v,out), u 0..1, v -1..1 (sign = side). */
export function loft(rows, { zref, pow, post }) {
  const k = [0];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    k.push(k[i - 1] + Math.hypot(a.X - b.X, a.pts[0][1] - b.pts[0][1]) + 0.02);
  }
  const L = k[k.length - 1], ks = k.map((q) => q / L), n = rows[0].pts.length;
  const X = monotone(ks, rows.map((r) => r.X)), B = monotone(ks, rows.map((r) => r.bow));
  const Z = [], Y = [];
  for (let j = 0; j < n; j++) { Z.push(monotone(ks, rows.map((r) => r.pts[j][0]))); Y.push(monotone(ks, rows.map((r) => r.pts[j][1]))); }
  let cu = -1, zs, ys, x0, bw;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  return (u, v, o = new THREE.Vector3()) => {
    u = Math.min(1, Math.max(0, u));
    if (u !== cu) { cu = u; zs = Z.map((f) => f(u)); ys = Y.map((f) => f(u)); x0 = X(u); bw = B(u); }
    const sg = v < 0 ? -1 : 1, q = Math.min(1, Math.abs(v)) * (n - 1), i = Math.min(n - 2, Math.floor(q)), t = q - i;
    const zA = i ? zs[i - 1] : -zs[1], yA = i ? ys[i - 1] : ys[1];
    const zD = i < n - 2 ? zs[i + 2] : 2 * zs[n - 1] - zs[n - 2], yD = i < n - 2 ? ys[i + 2] : 2 * ys[n - 1] - ys[n - 2];
    const z = cr(zA, zs[i], zs[i + 1], zD, t), y = cr(yA, ys[i], ys[i + 1], yD, t);
    o.set(x0 - bw * Math.pow(Math.max(0, z) / zref, pow), y, z);
    if (post) post(o);
    o.z *= sg;
    return o;
  };
}
/** Sample a surface once so that many panels can be cut from the same grid. */
export function sampleGrid(S, nu, nv, v0, v1) {
  const G = [], e = 0.0015, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) {
    const row = [];
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = v0 + ((v1 - v0) * j) / nv, p = S(u, v).clone();
      S(Math.min(1, u + e), v, a); S(Math.max(0, u - e), v, b);
      S(u, Math.min(1, v + e), c); S(u, Math.max(-1, v - e), d);
      const N = a.sub(b).cross(c.sub(d)).normalize();
      row.push([p.x, p.y, p.z, N.x, N.y, N.z]);
    }
    G.push(row);
  }
  return G;
}
/** Cut a panel: keep where every clip(x,y,z) >= 0, then give it thickness and closed edges. */
export function panel(G, clips, th = 0.004, lift = 0) {
  const tris = [];
  const lerp = (p, q, t) => p.map((a, i) => a + (q[i] - a) * t);
  for (let i = 0; i < G.length - 1; i++)
    for (let j = 0; j < G[0].length - 1; j++) {
      const A = G[i][j], B = G[i + 1][j], C = G[i + 1][j + 1], D = G[i][j + 1];
      for (let poly of [[A, B, C], [A, C, D]]) {
        for (const f of clips) {
          const s = poly.map((p) => f(p[0], p[1], p[2]));
          if (s.every((q) => q >= 0)) continue;
          if (s.every((q) => q < 0)) { poly = []; break; }
          const out = [];
          poly.forEach((p, n) => {
            const m = (n + 1) % poly.length;
            if (s[n] >= 0) out.push(p);
            if (s[n] >= 0 !== s[m] >= 0)
              out.push(s[n] >= 0 ? lerp(p, poly[m], s[n] / (s[n] - s[m])) : lerp(poly[m], p, s[m] / (s[m] - s[n])));
          });
          poly = out;
        }
        for (let n = 1; n < poly.length - 1; n++) tris.push([poly[0], poly[n], poly[n + 1]]);
      }
    }
  const pos = [], nor = [], edges = new Map(), ids = new Map(), M = 2 ** 26;
  const key = (p) => { const k = ((Math.round(p[0] * 2e4) + 65536) * 131072 + Math.round(p[1] * 2e4) + 65536) * 131072 + Math.round(p[2] * 2e4) + 65536; let i = ids.get(k); if (i === undefined) ids.set(k, (i = ids.size)); return i; }; // numbers are much quicker to look up than text
  const off = (p, d) => [p[0] + p[3] * d, p[1] + p[4] * d, p[2] + p[5] * d];
  for (const t of tris) {
    const K = t.map(key);
    if (K[0] === K[1] || K[1] === K[2] || K[0] === K[2]) continue;
    for (const p of t) { pos.push(...off(p, lift)); nor.push(p[3], p[4], p[5]); }
    for (const p of [t[0], t[2], t[1]]) { pos.push(...off(p, lift - th)); nor.push(-p[3], -p[4], -p[5]); }
    for (let n = 0; n < 3; n++) {
      const a = K[n], b = K[(n + 1) % 3];
      if (!edges.delete(b * M + a)) edges.set(a * M + b, [t[n], t[(n + 1) % 3]]);
    }
  }
  for (const [p, q] of edges.values()) {
    const a = off(p, lift), b = off(q, lift), c = off(q, lift - th), d = off(p, lift - th);
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], N = [e[1] * p[5] - e[2] * p[4], e[2] * p[3] - e[0] * p[5], e[0] * p[4] - e[1] * p[3]];
    const l = Math.hypot(...N) || 1;
    for (const r of [a, d, c, a, c, b]) { pos.push(...r); nor.push(N[0] / l, N[1] / l, N[2] / l); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
