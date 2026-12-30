// What you see when the engine lid is off: airbox, ribbed intake manifold, silencers. Follows Porsche's cutaway picture.
import * as THREE from 'three';
import { add, LR } from '../registry.js';
import { bank } from './engine.js';
import { box, cyl, lathe, ring, tube, rod, extrude, circlePts, merge, mirror, monotone, sampleGrid, panel, fillet, bolt } from '../geo.js';

const T = Math.PI * 2, pow = (c, n) => Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
/** Hollow oval duct. rows: [position along axis, centre a, centre b, half-width a, half-width b]. axis 'z': a = x, b = y. axis 'y': a = x, b = z. */
function duct(axis, rows, n = 2.7) {
  const k = rows.map((_, i) => i / (rows.length - 1)), f = [0, 1, 2, 3, 4].map((j) => monotone(k, rows.map((r) => r[j])));
  return (u, v, o = new THREE.Vector3()) => { const t = v * T * (axis === 'z' ? -1 : 1), a = f[1](u) + f[3](u) * pow(Math.cos(t), n), b = f[2](u) + f[4](u) * pow(Math.sin(t), n); return axis === 'z' ? o.set(a, b, f[0](u)) : o.set(a, f[0](u), b); };
}
const AXB = -1.985, YB = 0.605;

export function buildBay() {
  const E = 'engine', X = 'exhaust';
  // --- airbox: two barrels joined in the middle, a horn on top of each
  const body = sampleGrid(duct('z', [[0.1, AXB, 0.622, 0.044, 0.044], [0.15, AXB, 0.62, 0.05, 0.048], [0.19, AXB, 0.61, 0.08, 0.068], [0.23, AXB, YB, 0.088, 0.078], [0.33, AXB, YB, 0.09, 0.08], [0.44, AXB, YB, 0.09, 0.08], [0.475, AXB, YB, 0.082, 0.072], [0.488, AXB, YB, 0.055, 0.045], [0.4885, AXB, YB, 0.002, 0.002]]), 64, 64, 0, 1);
  const horn = sampleGrid(duct('y', [[0.655, AXB + 0.012, 0.385, 0.036, 0.05], [0.7, AXB + 0.014, 0.39, 0.034, 0.052], [0.745, AXB + 0.018, 0.4, 0.04, 0.066], [0.785, AXB + 0.022, 0.41, 0.05, 0.088], [0.797, AXB + 0.022, 0.41, 0.053, 0.092]], 2.3), 24, 48, 0, 1);
  const open = (x, y, z) => { const a = Math.atan2(y - YB, -(x - AXB)); return Math.max(0.228 - z, z - 0.442, (-0.75 - a) * 0.08, (a - 0.95) * 0.08); }; // window in the rear face
  const band = (a, b) => (x, y, z) => Math.min(z - a, b - z);
  LR.forEach(([s, n]) => {
    const cut = s > 0 ? [open] : [], side = (g) => (s > 0 ? g : mirror(g));
    const shell = merge(panel(body, cut, 0.004), [[0.214, 0.227], [0.443, 0.456]].map(([a, b]) => panel(body, [band(a, b)], 0.009, 0.007)), panel(horn, [], 0.004), panel(horn, [(x, y) => y - 0.784], 0.01, 0.006),
      [0.28, 0.33, 0.39].map((z) => panel(body, [band(z - 0.0025, z + 0.0025), ...cut], 0.006, 0.004)), [[AXB - 0.05, 0.69], [AXB + 0.07, 0.67]].map(([x, y]) => cyl('y', x, y, 0.22, 0.006, 0.03, 10)));
    add(E, `Air filter box, ${n}`, side(shell), 'mould', { ex: [-0.35, 1.05, 0.55 * s], d: s > 0 ? 'Draws air in through the horn on top. This side is shown cut open so you can see the filter.' : 'Draws air in through the horn on top.' });
    const star = []; for (let i = 0; i < 104; i++) { const a = (i / 104) * T, r = i % 2 ? 0.069 : 0.059; star.push([AXB + Math.cos(a) * r, YB + Math.sin(a) * r]); }
    add(E, `Air filter element, ${n}`, [[extrude(star, 0.2, 'xy', 0.33 * s, { holes: [circlePts(AXB, YB, 0.045, 32)] }), 'filter'], [merge([0.228, 0.434].map((z) => ring('z', AXB, YB, z * s, 0.073, 0.044, 0.014, 48))), 'alu']], null, { ex: [-0.72, 0.8, 0.55 * s], d: 'Pleated paper-and-mesh filter. Everything the engine breathes goes through these two.' });
    // --- intake manifold: ribbed black dome over the six throttle bodies
    const xc = -1.675, { xm } = bank(s), prof = (e) => fillet( [[0, 0.575], [0.262, 0.566], [0.284 + e, 0.592], [0.276 + e, 0.622 + e], [0.235 + e * 0.5, 0.652 + e], [0.16, 0.674 + e], [0.07, 0.684 + e], [0, 0.686 + e]].map(([a, b], i) => [a * s, b, i === 0 || i === 7 ? 0 : i === 1 ? 0.006 : undefined]), 0.05);
    add(E, `Intake plenum, ${n}`, merge(extrude(prof(0), 0.25, 'zy', xc, { bevel: 0.006 }), [...Array(9)].map((_, i) => extrude(prof(0.0075), 0.008, 'zy', xc - 0.112 + i * 0.028, { bevel: 0.002 })), box(xm, 0.557, 0.225 * s, 0.35, 0.024, 0.085, 0.01), [-0.15, -0.05, 0.05, 0.15].map((q) => cyl('y', xm + q, 0.566, 0.276 * s, 0.007, 0.03, 10))), 'mould', { ex: [0, 1.0, 0.4 * s], d: 'One half of the ribbed intake manifold. It shares air out to three cylinders.' });
    // --- silencers
    const xs = -2.092, ys = 0.4, can = [[0, 0.165], [0.034, 0.165], [0.036, 0.18], [0.066, 0.19], [0.083, 0.21], [0.085, 0.225], [0.09, 0.229], [0.09, 0.237], [0.085, 0.241], [0.085, 0.345], [0.0885, 0.35], [0.0885, 0.358], [0.085, 0.363], [0.085, 0.47], [0.09, 0.474], [0.09, 0.482], [0.084, 0.488], [0.072, 0.512], [0.05, 0.53], [0.042, 0.545], [0, 0.545]].map(([r, z]) => [r, z * s]);
    add(X, `Rear silencer, ${n}`, merge(lathe('z', can, xs, ys, 0, 56, 0.5)), 'can', { ex: [-0.15, 0.4, 0.45 * s], d: 'Lightweight stainless steel can. One on each side of the car.' });
    add(X, `Link pipe, ${n}`, merge(tube([[-2.05, 0.26, 0.4 * s], [-2.077, 0.26, 0.408 * s], [-2.098, 0.263, 0.44 * s], [-2.103, 0.277, 0.52 * s], [-2.102, 0.297, 0.585 * s], [-2.095, 0.335, 0.622 * s], [xs, 0.385, 0.605 * s], [xs, ys, 0.545 * s]], 0.041, 70, 30)), 'can', { ex: [-0.1, 0.12, 0.8 * s], d: 'Wide bend that turns the gas from the catalytic converter into the silencer.' });
    add(X, `Silencer clamp, ${n}`, merge(ring('z', xs, ys, 0.55 * s, 0.052, 0.042, 0.016), rod([xs - 0.02, ys + 0.054, 0.55 * s], [xs + 0.025, ys + 0.054, 0.55 * s], 0.0045), cyl('x', xs + 0.027, ys + 0.054, 0.55 * s, 0.008, 0.008, 6)), 'steel', { ex: [-0.3, 0.55, 0.85 * s], d: 'V-band clamp, so the silencer comes off with one bolt.' });
    add(X, `Outlet pipe, ${n}`, tube([[xs, ys - 0.02, 0.18 * s], [-2.105, 0.365, 0.135 * s], [-2.115, 0.335, 0.09 * s], [-2.122, 0.325, 0.058 * s]], 0.027, 24, 18), 'steel', { ex: [-0.45, 0.25, 0.25 * s], d: 'Feeds the tailpipe in the middle of the car.' });
  });
  const y = 0.622;
  add(E, 'Intake Y-pipe', merge([-1, 1].map((s) => tube([[AXB, y, 0.115 * s], [AXB + 0.004, y, 0.07 * s], [AXB + 0.03, y + 0.008, 0.025 * s], [AXB + 0.09, y + 0.022, 0]], 0.045, 24, 24)), [-1, 1].map((s) => ring('z', AXB, y, 0.102 * s, 0.054, 0.044, 0.014))), 'mould', { ex: [-0.3, 1.0, 0], d: 'Joins both filter boxes.' });
  const slant = (g) => g.translate(1.85, -0.648, 0).rotateZ(0.16).translate(-1.85, 0.648, 0), rib = [[0, -0.055]]; for (let i = 0; i <= 10; i++) { const a = -0.053 + i * 0.0106; rib.push([0.047, a - 0.002], [0.056, a + 0.001], [0.056, a + 0.004], [0.047, a + 0.007]); } rib.push([0, 0.062]);
  add(E, 'Intake hose', slant(lathe('x', rib, -1.85, 0.648, 0, 48, 0.5)), 'hose', { ex: [-0.15, 1.2, 0], d: 'Corrugated rubber, so the engine can move without cracking the airbox.' });
  add(E, 'Intake collar', slant(merge(ring('x', -1.787, 0.648, 0, 0.061, 0.047, 0.022, 48), ring('x', -1.803, 0.648, 0, 0.066, 0.05, 0.005, 48), box(-1.79, 0.648, 0.073, 0.034, 0.045, 0.028, 0.006), [0.8, 2.3, 3.9, 5.5].map((a) => cyl('x', -1.803, 0.648 + Math.sin(a) * 0.06, Math.cos(a) * 0.06, 0.006, 0.014, 6)))), 'alu', { ex: [0, 1.3, 0], d: 'Aluminium joint between the hose and the manifold.' });
  add(E, 'Oil filler neck', merge(tube([[-1.79, 0.405, -0.065], [-1.8, 0.45, -0.085], [-1.82, 0.52, -0.12], [-1.835, 0.6, -0.15], [-1.85, 0.68, -0.18], [-1.88, 0.745, -0.22]], 0.017, 28, 14), rod([-1.876, 0.735, -0.215], [-1.89, 0.768, -0.236], 0.026, 0.026, 20)), 'mould', { ex: [-0.2, 0.9, -0.3], d: 'Engine oil is topped up here.' });
  add('cooling', 'Engine coolant hose', tube([[-1.624, 0.38, 0.265], [-1.624, 0.42, 0.29], [-1.64, 0.51, 0.335], [-1.71, 0.59, 0.36], [-1.82, 0.6, 0.37], [-1.885, 0.5, 0.35], [-1.9, 0.38, 0.28], [-1.92, 0.29, 0.17]], 0.019, 50, 14), 'hose', { ex: [-4.1, 1.0, 0.95], d: 'Carries coolant from the cylinder heads to the pump.' });
  add('electrical', 'Engine wiring harness', merge([-1, 1].map((s) => tube([[-1.53, 0.6, 0.1 * s], [-1.535, 0.6, 0.25 * s], [-1.6, 0.6, 0.302 * s], [-1.72, 0.588, 0.31 * s], [-1.84, 0.56, 0.31 * s]], 0.0075, 50, 8)), [-1, 1].map((s) => [-1.6, -1.7, -1.8].map((x) => merge(tube([[x, 0.595, 0.306 * s], [x - 0.01, 0.52, 0.35 * s], [x - 0.02, 0.4, 0.41 * s], [x - 0.02, 0.33, 0.43 * s]], 0.0045, 20, 7), box(x - 0.02, 0.34, 0.43 * s, 0.022, 0.03, 0.02, 0.004)))), tube([[-1.53, 0.6, -0.1], [-1.52, 0.6, 0], [-1.53, 0.6, 0.1]], 0.0075, 12, 8)), 'black', { ex: [-2.7, 1.9, 0], d: 'Links the control unit to the coils, injectors and sensors.' });
  add(X, 'Silencer carrier', merge(extrude(fillet([[-0.215, 0.488], [0.215, 0.488], [0.17, 0.462], [0.1, 0.452], [-0.1, 0.452], [-0.17, 0.462]], 0.014), 0.11, 'zy', -2.085, { bevel: 0.004 }), [-0.13, -0.065, 0, 0.065, 0.13].map((z) => box(-2.085, 0.498, z, 0.1, 0.026, 0.006, 0.002)), [-1, 1].map((s) => ring('z', -2.092, 0.4, 0.2 * s, 0.096, 0.086, 0.022, 48))), 'cast', { ex: [-0.2, 0.85, 0], d: 'Cast bracket that holds both silencers.' });
}
