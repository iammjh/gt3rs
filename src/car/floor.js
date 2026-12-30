// Flat underfloor: what the air sees from below. Seams, fasteners, fins and frame follow photos, they are not measured.
import * as THREE from 'three';
import { add, LR, parts } from '../registry.js';
import { box, cyl, extrude, lathe, merge } from '../geo.js';

const T = 0.006, Y = 0.178, B = Y - T / 2; // main panel centre and its lower face
const dome = (x, y, z, r = 0.0135) => lathe('y', [[0, 0.002], [r, 0.002], [r, -0.001], [r * 0.8, -0.004], [r * 0.4, -0.0052], [0, -0.0055]], x, y, z, 18, 0.9);
const domes = (y, l, r) => merge(l.map(([x, z]) => dome(x, y, z, r)));
const sinks = (y, l) => merge(l.map(([x, z]) => cyl('y', x, y - 0.0052, z, 0.0045, 0.0016, 6)));
/** Flat bar between two points, h deep below y. */
const bar = (y, x0, z0, x1, z1, w, h) => { const l = Math.hypot(x1 - x0, z1 - z0); return box(0, -h / 2, 0, l, h, w, 0.002).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, y, (z0 + z1) / 2); };
/** Upright crescent fin: an arc around cx, cz. */
const crescent = (cx, cz, r, a0, a1, w, y, h) => { const n = 18, p = []; for (const q of [1, -1]) for (let i = 0; i <= n; i++) { const k = q > 0 ? i / n : 1 - i / n, a = a0 + (a1 - a0) * k, R = r + q * w * (0.15 + 0.85 * Math.sin(Math.PI * k)); p.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]); } return extrude(p, h, 'xz', y - h / 2); };

export function buildFloor() {
  for (const [s, side] of LR) {
    const o = [[0.88, 0.002], [0.88, 0.5], [0.8, 0.62], [0.76, 0.79], [-0.72, 0.79], [-0.78, 0.63], [-0.88, 0.56], [-0.88, 0.002]].map(([x, z]) => [x, z * s]), on = (l) => l.map(([x, z]) => [x, z * s]);
    const edge = on([0.42, 0.3, 0.1, -0.02, -0.22, -0.34, -0.54].flatMap((x) => [[x, 0.755]]).concat([0.34, 0.12, -0.1, -0.3, -0.5].map((x) => [x, 0.665]), [[0.8, 0.06], [0.8, 0.2], [0.56, 0.06], [0.34, 0.1], [0.12, 0.06], [-0.13, 0.1], [-0.36, 0.06], [-0.6, 0.1], [-0.82, 0.06], [0.24, 0.42], [0.16, 0.42], [-0.16, 0.42], [-0.44, 0.42], [-0.52, 0.42], [-0.82, 0.3], [-0.82, 0.5], [0.02, 0.27], [-0.7, 0.27]]));
    const jack = on([[0.6, 0.72], [-0.63, 0.7]]);
    const fins = [0.3, 0.355, 0.41, 0.465, 0.52].map((r, i) => crescent(1.06, 0.6 * s, r, Math.PI + s * (0.12 - i * 0.02), Math.PI + s * (0.86 - i * 0.07), 0.0055, B + 0.001, 0.02));
    add('aero', `Underfloor panel, ${side}`, [
      [merge(extrude(o, T, 'xz', Y, { bevel: 0.0015 }), box(-0.06, B, 0.7 * s, 1.24, 0.005, 0.011, 0.002), box(-0.12, B, 0.18 * s, 1.28, 0.005, 0.011, 0.002), domes(B, edge), jack.map(([x, z]) => cyl('y', x, B - 0.0015, z, 0.05, 0.005, 40))), 'underfloor'],
      [fins, 'underfloor'],
      [merge(box(0.0, B, 0.39 * s, 0.004, 0.0016, 0.76, 0.0006), box(-0.4, B, 0.225 * s, 0.76, 0.0016, 0.0035, 0.0006), sinks(B, edge)), 'hole'],
      [merge(jack.map(([x, z]) => box(x, B - 0.007, z, 0.042, 0.01, 0.042, 0.004))), 'plate'], [merge(jack.map(([x, z]) => cyl('y', x, B - 0.0122, z, 0.009, 0.001, 18))), 'hole'],
    ], null, { ex: [0, -0.1, 1.95 * s], d: 'Smooth cover under the cabin. A flat floor lets air run fast and undisturbed towards the diffuser, which helps pull the car to the road. The curved fins turn the air outwards behind the front wheel; the metal pads are jacking points.' });
  }
  // the front and rear pieces pass just below the subframes
  { const y = 0.16, b = y - T / 2, h = [[0.92, 0.42], [1.02, 0.34], [1.24, 0.35], [1.48, 0.35], [1.72, 0.4], [1.86, 0.5], [1.86, 0.22], [0.92, 0.16]].flatMap(([x, z]) => [[x, z], [x, -z]]), o = [[0.87, 0.5], [0.96, 0.4], [1.62, 0.4], [1.92, 0.56]];
    add('aero', 'Front underfloor panel', [[merge(extrude(o.concat(o.map(([x, z]) => [x, -z]).reverse()), T, 'xz', y, { bevel: 0.0015 }), domes(b, h, 0.011)), 'underfloor'], [sinks(b, h), 'hole']], null, { ex: [2.75, -0.08, 0], d: 'Carries the air from the splitter, between the front wheels, to the flat floor.' });
    const c = [[1.38, 0.17], [1.42, 0.215], [1.74, 0.235], [1.78, 0.2]], p = [[1.5, 0.1], [1.5, -0.1], [1.62, 0.1], [1.62, -0.1]];
    add('aero', 'Front service cover', [[merge(extrude(c.concat(c.map(([x, z]) => [x, -z]).reverse()), 0.005, 'xz', b - 0.003, { bevel: 0.0015 })), 'plate'], [merge(p.map(([x, z]) => cyl('y', x, b - 0.006, z, 0.017, 0.0012, 24))), 'hole']], null, { ex: [2.75, -0.115, 0], d: 'Metal plate in the front floor, with access holes.' }); }
  { const y = 0.16, b = y - T / 2 + 0.001, o = [[-0.87, 0.5], [-0.98, 0.36], [-1.34, 0.36]], m = (f) => [-1, 1].map(f), H = 0.017;
    const frame = merge(bar(b, -0.9, -0.44, -0.9, 0.44, 0.016, H), bar(b, -1.32, -0.35, -1.32, 0.35, 0.016, H), bar(b, -1.12, -0.35, -1.12, 0.35, 0.01, H), m((s) => [bar(b, -0.9, 0.43 * s, -0.985, 0.35 * s, 0.014, H), bar(b, -0.985, 0.35 * s, -1.32, 0.35 * s, 0.014, H), bar(b, -0.9, 0.03 * s, -1.32, 0.1 * s, 0.01, H), bar(b, -0.9, 0.03 * s, -1.12, 0.2 * s, 0.01, H), bar(b, -1.12, 0.2 * s, -1.32, 0.1 * s, 0.01, H), Array.from({ length: 7 }, (_, i) => bar(b, -0.95 - i * 0.024, (0.17 + i * 0.012) * s, -0.95 - i * 0.024, (0.355 - (i < 2 ? 0 : 0.012)) * s, 0.005, 0.011)), Array.from({ length: 5 }, (_, i) => bar(b, -1.155 - i * 0.032, 0.22 * s, -1.155 - i * 0.032, 0.335 * s, 0.005, 0.009))]));
    add('aero', 'Rear underfloor frame', [[merge(extrude(o.concat(o.map(([x, z]) => [x, -z]).reverse()).reverse(), T, 'xz', y, { bevel: 0.0015 }), frame), 'underfloor']], null, { ex: [-2.9, -0.08, 0], d: 'Ribbed frame that joins the flat floor to the diffuser. The gaps at each side leave room for the suspension arms.' }); }
  // fins that hang from the diffuser, shaped to its surface
  const dif = parts.find((p) => p.name === 'Rear diffuser'); if (!dif) return;
  dif.outer.updateMatrixWorld(true); const ray = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0), pos = [], N = 26;
  for (const z0 of [-0.52, -0.39, -0.26, -0.13, 0, 0.13, 0.26, 0.39, 0.52]) {
    const row = []; for (let i = 0; i <= N; i++) { const k = i / N, x = -1.36 - 0.74 * k, z = z0 * (0.8 + 0.28 * k * k); ray.set(new THREE.Vector3(x, 0, z), up); const h = ray.intersectObjects(dif.meshes, false)[0]; row.push(h && h.point.y < 0.36 ? [x, h.point.y, z, 0.034 * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.62)) ** 0.8] : null); }
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < N; i++) { const a = row[i], b = row[i + 1]; if (!a || !b || Math.abs(a[1] - b[1]) > 0.03) continue; const w = 0.0035, p = (q, s, l) => [q[0], l ? Math.max(0.125, q[1] - q[3]) : q[1] + 0.004, q[2] + s * w * (l ? 0.6 : 1)]; quad(p(a, 1, 0), p(b, 1, 0), p(b, 1, 1), p(a, 1, 1)); quad(p(b, -1, 0), p(a, -1, 0), p(a, -1, 1), p(b, -1, 1)); quad(p(a, 1, 1), p(b, 1, 1), p(b, -1, 1), p(a, -1, 1)); if (!row[i - 1]) quad(p(a, -1, 0), p(a, 1, 0), p(a, 1, 1), p(a, -1, 1)); if (!row[i + 2]) quad(p(b, 1, 0), p(b, -1, 0), p(b, -1, 1), p(b, 1, 1)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  add('aero', 'Diffuser fins', g, 'underfloor', { ex: [-2.15, -0.06, 0], d: 'Keep the fast air in separate channels as it expands out from under the car.' });
}
