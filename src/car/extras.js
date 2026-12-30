// Live instruments, the dashboard clock and the side print. All are drawn on canvases.
import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { mats } from '../materials.js';
import { add, LR, parts } from '../registry.js';
import { AX, RF } from './dims.js';
import { cyl, merge, ring, rod, sampleGrid, panel, tube, extrude } from '../geo.js';

const V = (...a) => new THREE.Vector3(...a), named = (n) => parts.find((p) => p.name === n), FONT = '"Archivo Variable", system-ui, sans-serif';
const basis = (n) => { const z = n.clone().normalize(), x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
const attach = (part, mesh) => { mesh.userData = { part, base: mesh.material }; part.meshes.push(mesh); part.inner.add(mesh); };
/** A lit display on a part. at: car space, n: the way it faces, w/h: metres. */
function display(name, part, at, n, w, h, px, round = w === h) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / w); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.Mesh(round ? new THREE.CircleGeometry(w / 2, 64) : new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false })); m.material.name = name; m.position.copy(at).sub(part.pivot); m.quaternion.copy(basis(n)); attach(part, m);
  return { g: c.getContext('2d'), w: c.width, h: c.height, map };
}
const text = (g, s, x, y, size, color = '#fff', weight = 600, align = 'center') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const hand = (g, a, r, back, w, color) => { g.save(); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(-w / 2, back); g.lineTo(-w / 5, -r); g.lineTo(w / 5, -r); g.lineTo(w / 2, back); g.fill(); g.restore(); };
const clockText = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;
const disc = (g, x, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, 0, r, 0, Math.PI * 2); g.fill(); };
const grooves = (g, a, b, c) => { g.strokeStyle = c; g.lineWidth = 1.5; for (let r = a; r < b; r += 5) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); } };
const hub = (g, r) => { const q = g.createLinearGradient(-r, -r, r, r); q.addColorStop(0, '#fff'); q.addColorStop(0.5, '#9ba1a6'); q.addColorStop(1, '#e8ebed'); disc(g, 0, r, q); };
/** The fixed print on the rev counter. 0 to 10 spans the same sweep as the needle in shell.js. */
function revFace(w) {
  const c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d'), R = w / 2, a = (v) => -2.04 + v * 0.408; g.translate(R, R);
  disc(g, 0, R, '#0b0c0e'); disc(g, 0, R * 0.775, '#c4141a'); grooves(g, R * 0.56, R * 0.77, '#0000001f');
  for (let i = 0; i <= 100; i++) { const M = i % 10 === 0, red = i >= 90; g.save(); g.rotate(a(i / 10)); g.fillStyle = red ? '#ff2a22' : M ? '#fff' : '#e0b030'; const k = M ? 0.15 : i % 5 === 0 ? 0.1 : 0.075; g.fillRect(M ? -4 : -1.6, -R * 0.955, M ? 8 : 3.2, R * k); g.restore(); }
  g.strokeStyle = '#e01a1c'; g.lineWidth = R * 0.03; g.beginPath(); g.arc(0, 0, R * 0.825, a(9) - Math.PI / 2, a(10) - Math.PI / 2); g.stroke();
  for (let i = 0; i <= 10; i++) text(g, i, Math.sin(a(i)) * R * 0.665, -Math.cos(a(i)) * R * 0.665, 56, '#fff', 700);
  disc(g, 0, R * 0.555, '#0a0b0d'); g.save(); g.beginPath(); g.arc(0, 0, R * 0.535, 0, Math.PI * 2); g.clip(); g.fillStyle = '#4a0709'; g.fillRect(-R, 58, w, R); g.restore(); g.strokeStyle = '#ffffff55'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, R * 0.55, 0, Math.PI * 2); g.stroke();
  g.save(); g.transform(1.25, 0, -0.42, 1, 0, -84); text(g, 'GT3', -34, 0, 50, '#f2f4f5', 700); g.lineWidth = 2.4; g.strokeStyle = '#f2f4f5'; g.strokeText('RS', 50, 0); g.restore(); text(g, '1/min × 1000', 0, R * 0.875, 24, '#e8eaeb', 600); return c;
}
let D = null, last = 0, minute = -1;

/** A small stand-in for a mesh with only the triangles over one area (car space), so that rays need not test the whole part. */
function near(mesh, x0, x1, z1) {
  const g = mesh.geometry, p = g.attributes.position, x = g.index, n = x ? x.count : p.count, keep = [], v = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  const box = new THREE.Box2(new THREE.Vector2(x0, -z1), new THREE.Vector2(x1, z1)), b = new THREE.Box2(), q = new THREE.Vector2();
  for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => (x ? x.getX(i + k) : i + k)); b.makeEmpty(); for (const k of t) b.expandByPoint(q.set(v[k].x, v[k].z)); if (b.intersectsBox(box)) keep.push(...t); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setIndex(keep); const m = new THREE.Mesh(o, mesh.material); m.matrixWorld.copy(mesh.matrixWorld); return m;
}
export async function buildExtras() {
  await Promise.all([400, 600, 750].map((w) => document.fonts.load(`${w} 40px "Archivo Variable"`))).catch(() => {});
  // --- instruments either side of the rev counter
  const c = named('Instrument cluster'), up = (x, y, z, n, d) => V(x, y, z).addScaledVector(n.clone().normalize(), d), nl = V(-0.97, 0.13, 0.2), nr = V(-0.97, 0.13, -0.2), pin = named('Rev counter needle'), nm = V(-1, 0, 0).applyQuaternion(pin.tilt);
  for (const m of c.meshes.filter((q) => /gauges_9000\.001|gauges_screen/.test(q.userData.base.name))) { c.inner.remove(m); c.meshes.splice(c.meshes.indexOf(m), 1); } // the model's own dial print
  D = { speed: display('speedo', c, up(0.4365, 0.875, -0.466, nl, 0.003), nl, 0.1, 0.1, 512), timer: display('chrono', c, up(0.4365, 0.875, -0.223, nr, 0.003), nr, 0.1, 0.1, 512), rev: display('revs', c, up(0.436, 0.8778, -0.3435, nm, 0.0068), nm, 0.1015, 0.1015, 768) };
  // --- Sport Chrono clock: a leather hood growing out of the dash, stitched seams either side
  const n = V(-0.97, 0.2, -0.14).normalize(), at = V(0.625, 0.9575, 0), M = new THREE.Matrix4().makeRotationFromQuaternion(basis(n)).setPosition(at), put = (g) => g.applyMatrix4(M);
  // One smooth teardrop: full arch over the dial, fading to nothing along the dash, with a small fillet where it lands.
  const hoodAt = (u, v, o = V(0, 0, 0)) => {
    u = Math.min(1, Math.max(0, u)); const t = ((-64 + 308 * v) * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t), wide = sn < 0 ? Math.sign(c) * Math.pow(Math.abs(c), 0.25) : c;
    const fade = 1 - u * u * (3 - 2 * u), h = (Math.max(-0.044, sn * 0.0505) + 0.044) * fade, floor = -0.0455 + 0.034 * u - 0.0085 * u * u * u;
    return o.set(wide * 0.0515 * (1 - 0.3 * u * u) + Math.sign(c) * 0.006 * Math.exp(-h / 0.006) * Math.min(1, Math.abs(c) * 3) * Math.pow(1 - u, 1.5), floor + h, (0.006 + 0.03 * Math.pow(Math.max(0, sn), 1.3)) * Math.pow(1 - u, 1.4) - 0.115 * u);
  };
  const hood = panel(sampleGrid(hoodAt, 48, 72, 0, 1), [], 0.0045), lip = tube([...Array(33)].map((_, i) => hoodAt(0, i / 32).toArray()).map(([x, y, z]) => [x * 0.958, y * 0.958, z]), 0.0033, 90, 12);
  // seams lie on the dash leather itself
  parts[0].outer.parent.updateMatrixWorld(true); const ray = new THREE.Raycaster(), dash = named('Dashboard').meshes.map((m) => near(m, 0.45, 0.64, 0.06)), seams = [];
  const lay = (x, z) => { ray.set(V(x, 1.03, z), V(0, -1, 0)); const h = ray.intersectObjects(dash, false)[0]; return [x, (h ? h.point.y : 0.912) + 0.0005, z]; };
  for (const s of [-1, 1]) for (const z of [0.0385, 0.0435]) for (let i = 0; i < 30; i++) { const p = (q) => lay(0.622 - 0.0052 * q, s * (z + 0.00012 * q)); seams.push(rod(p(i), p(i + 0.66), 0.0007, 0.0007, 6)); }
  const clock = add('interior', 'Sport Chrono clock', [[merge(put(hood), put(lip)), 'leather'], [put(merge(cyl('z', 0, 0, -0.0012, 0.0425, 0.002, 48))), 'black'], [put(ring('z', 0, 0, 0.0005, 0.0425, 0.0395, 0.006, 64)), 'cage'], [merge(seams), 'stitch']], null, { ex: [0.2, 0.75, 0], material: 'Leather over aluminium', d: 'Built into the dashboard under a stitched leather hood. The digits show your real local time and the hand counts the seconds.' });
  { const m = new THREE.MeshStandardMaterial({ color: '#303030', roughness: 0.95, metalness: 0 }); m.name = 'hood'; clock.meshes[0].material = clock.meshes[0].userData.base = m; } // same shade as the dash leather
  D.clock = display('clock', clock, at.clone().addScaledVector(n, 0.0012), n, 0.0795, 0.0795, 640);
  // --- red fabric door pulls on a carbon handle
  LR.forEach(([s, side]) => {
    const w = 0.668, z = (d) => s * (w - d), loop = (o) => [[0.013 + o, 0.838 - o], [0.021 + o, 0.822], [0.026 + o, 0.785], [0.0235 + o, 0.75], [0.017, 0.738 - o], [0.0115 - o, 0.752], [0.0105 - o, 0.79], [0.007 - o, 0.826]].map(([d, y]) => [z(d), y]);
    const grip = new THREE.SphereGeometry(1, 40, 20).scale(0.1, 0.021, 0.016).translate(0.115, 0.833, z(0.001));
    add('interior', `Door pull, ${side}`, [[extrude(loop(0.0011), 0.026, 'zy', 0.085, { holes: [loop(-0.0011)], smooth: true }), 'strap'], [grip, 'carbon']], null, { ex: [0.1, -0.05, 0.12 * s], material: 'Woven nylon and carbon fibre', d: 'Pull the red loop to open the door from inside. Fabric weighs less than a metal handle.' });
  });
  await sidePrint(); brakePrint(); drawInstruments({ rpm: 0, gear: 0, kmh: 0, time: 0, top: 0 }, true);
}

async function sidePrint() {
  // the car's own stripe: lettering cut out of a long band
  const map = await new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'decals/gt3rs-side.png'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  Object.assign(mats.print, { map, needsUpdate: true });
  parts[0].outer.parent.updateMatrixWorld(true);
  for (const s of [-1, 1]) for (const n of ['Door', 'Body side frame']) {
    const part = named(`${n}, ${s < 0 ? 'left' : 'right'}`), mesh = part.meshes.find((m) => m.userData.base === mats.paint);
    const d = new DecalGeometry(mesh, V(-0.045, 0.385, 0.85 * s), new THREE.Euler(0, s < 0 ? Math.PI : 0, 0), V(1.36, 0.129, 0.12)), p = d.attributes.position, m = d.attributes.normal, u = d.attributes.uv, keep = [];
    for (let i = 0; i < p.count; i += 3) if ((m.getZ(i) + m.getZ(i + 1) + m.getZ(i + 2)) * s > 1.5) keep.push(i, i + 1, i + 2); // outer skin only
    if (!keep.length) continue;
    const o = new THREE.BufferGeometry(), pick = (a, k) => new THREE.Float32BufferAttribute(keep.flatMap((i) => (k === 3 ? [a.getX(i), a.getY(i), a.getZ(i)] : [a.getX(i), a.getY(i)])), k); o.setAttribute('position', pick(p, 3)); o.setAttribute('normal', pick(m, 3)); o.setAttribute('uv', pick(u, 2));
    o.applyMatrix4(mesh.matrixWorld.clone().invert()).translate(0, 0, 0.0008 * s); const k = new THREE.Mesh(o, mats.print); k.receiveShadow = true; k.renderOrder = 1; attach(part, k);
  }
}

/** RS caps on the centre locks, PORSCHE on the calipers, drilled discs. */
function brakePrint() {
  const T = Math.PI * 2, canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const cap = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.25, map: canvas(512, 512, (g) => {
    g.translate(256, 256); disc(g, 0, 256, '#0c0d0f'); g.strokeStyle = '#3c4145'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 252, 0, T); g.stroke();
    const ringText = (s, mid) => { g.font = `650 29px ${FONT}`; const step = 0.093, a0 = mid - ((s.length - 1) * step) / 2; [...s].forEach((ch, i) => { g.save(); g.rotate(a0 + i * step); text(g, ch, 0, -216, 29, '#eef0f1', 650); g.restore(); }); };
    ringText('LÖSEN · LOOSEN', 0); ringText('ANZIEHEN · TIGHTEN', Math.PI); for (const a of [1, -1]) { g.save(); g.rotate((a * Math.PI) / 2); g.fillStyle = '#eef0f1'; g.beginPath(); g.arc(0, -216, 6, 0, T); g.fill(); g.restore(); }
    const q = g.createLinearGradient(-150, -180, 150, 180); q.addColorStop(0, '#e3e6e8'); q.addColorStop(0.5, '#b4b9bd'); q.addColorStop(1, '#d5d9dc'); disc(g, 0, 182, q); g.strokeStyle = '#6c7277'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 180, 0, T); g.stroke();
    g.transform(1.3, 0, -0.42, 1, 0, 4); text(g, 'RS', 0, 0, 158, '#0b0c0e', 750);
  }) }); cap.name = 'cap';
  mats.brakeText.map = canvas(1024, 200, (g) => { if ('fontStretch' in g) g.fontStretch = 'expanded'; if ('letterSpacing' in g) g.letterSpacing = '22px'; g.font = `700 150px ${FONT}`; const w = g.measureText('PORSCHE').width - 22; g.translate(512, 106); g.scale(980 / w, 1); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText('PORSCHE', -w / 2, 0); }); mats.brakeText.needsUpdate = true;
  for (const [ax, fr] of [[AX, 'front'], [-AX, 'rear']]) for (const [s, side] of LR) {
    const at = `${fr} ${side}`, lock = named(`Centre lock, ${at}`), cal = named(`Brake caliper, ${at}`), rotor = named(`Brake disc, ${at}`);
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.0318, 72), cap); m.position.set(ax, RF, 0.8996 * s).sub(lock.pivot); m.quaternion.copy(basis(V(0, 0, s))); m.receiveShadow = true; attach(lock, m);
    for (const q of cal.meshes.filter((k) => /metal_radiator/.test(k.userData.base.name))) { // the model's blank logo panel
      const g = (q.geometry = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry), p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 + cal.pivot.x - ax > -0.15) keep.push(i, i + 1, i + 2);
      g.setIndex(keep);
    }
    // letters stand with their tops away from the hub, as on the car
    const body = cal.meshes.find((k) => k.userData.base === mats.caliper), n = V(0, 0, s), y = V(-1, 0, 0), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(n), y, n));
    const o = new DecalGeometry(body, V(ax - 0.1795, RF - 0.013, 0.862 * s), e, V(0.092, 0.021, 0.03)), nz = o.attributes.normal, keep = []; for (let i = 0; i < nz.count; i += 3) if ((nz.getZ(i) + nz.getZ(i + 1) + nz.getZ(i + 2)) * s > 1.2) keep.push(i, i + 1, i + 2);
    o.setIndex(keep); o.applyMatrix4(body.matrixWorld.clone().invert()).translate(0, 0, 0.0006 * s); const k = new THREE.Mesh(o, mats.brakeText); k.renderOrder = 1; attach(cal, k);
    const holes = [], edge = rotor.size.y / 2; for (const f of [1, -1]) for (let i = 0; i < 40; i++) for (let j = 0; j < 5; j++) {
      const a = ((i + j * 0.42) / 40) * T, r = 0.143 + j * 0.0148, x = ax + Math.cos(a) * r, h = RF + Math.sin(a) * r; const z = (f > 0 ? 0.7925 : 0.743) * s; if (r > edge) continue; // the two flat faces of the disc made in shell.js
      const c = new THREE.CircleGeometry(0.0027, 10); if (f * s < 0) c.rotateY(Math.PI); holes.push(c.translate(x, h, z + 0.0005 * f * s));
    }
    if (holes.length) attach(rotor, new THREE.Mesh(merge(holes).translate(-rotor.pivot.x, -rotor.pivot.y, -rotor.pivot.z), mats.hole));
  }
}

/** s: { rpm, gear, kmh, time (stopwatch), top (fastest km/h this run) } */
export function drawInstruments(s, force) {
  if (!D) return; const now = performance.now(); if (!force && now - last < 60) return; last = now; const T = Math.PI * 2;
  { // speed, with gear and digital speed inside
    const { g, w, map } = D.speed, a = (v) => ((-125 + (v / 350) * 250) * Math.PI) / 180; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2);
    g.fillStyle = '#07090b'; g.beginPath(); g.arc(0, 0, 252, 0, T); g.fill(); g.lineWidth = 5; g.strokeStyle = '#6d757b'; g.stroke();
    for (let v = 0; v <= 350; v += 10) { const M = v % 50 === 0; g.save(); g.rotate(a(v)); g.fillStyle = M ? '#fff' : '#d8ad2e'; g.fillRect(M ? -3.5 : -1.5, -240, M ? 7 : 3, M ? 30 : 17); g.restore(); if (M) text(g, v, Math.sin(a(v)) * 180, -Math.cos(a(v)) * 180, 40, '#fff', 600); }
    hand(g, a(Math.min(350, s.kmh)), 226, -96, 13, '#ffc414');
    text(g, s.gear || 'N', 0, -30, 118, '#ffcf26', 750); text(g, Math.round(s.kmh), 0, 62, 66, '#fff', 750); text(g, 'km/h', 0, 112, 30, '#aeb6bb', 400); map.needsUpdate = true;
  }
  { // stopwatch
    const { g, w, map } = D.timer; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#07090b'; g.beginPath(); g.arc(0, 0, 252, 0, T); g.fill(); g.lineWidth = 5; g.strokeStyle = '#6d757b'; g.stroke();
    for (let i = 0; i < 60; i++) { const M = i % 5 === 0; g.save(); g.rotate((i / 60) * T); g.fillStyle = i <= s.time % 60 && s.time > 0 ? '#ffcf26' : M ? '#fff' : '#8f7628'; g.fillRect(M ? -3.5 : -1.5, -240, M ? 7 : 3, M ? 28 : 16); g.restore(); }
    for (const i of [15, 30, 45, 60]) text(g, i, Math.sin((i / 60) * T) * 186, -Math.cos((i / 60) * T) * 186, 36, '#cfd5d8', 600);
    text(g, 'Run time', 0, -76, 32, '#aeb6bb', 400); text(g, clockText(s.time), 0, -22, 78, '#fff', 750); text(g, 'Top speed', 0, 50, 32, '#aeb6bb', 400); text(g, `${Math.round(s.top)} km/h`, 0, 96, 46, '#ffcf26', 700); map.needsUpdate = true;
  }
  { // rev counter: red ring, gear and speed in the window below the hub
    const { g, w, map } = D.rev, key = `${s.gear}|${Math.round(s.kmh)}`; if (key !== D.key) { D.key = key; D.face ??= revFace(w); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(D.face, 0, 0); g.translate(w / 2, w / 2);
      text(g, s.gear || 'N', -94, 112, 92, '#ffcf26', 750); text(g, Math.round(s.kmh), 118, 112, 92, '#fff', 750, 'right'); text(g, 'km/h', 0, 172, 30, '#e3b9b9', 500); map.needsUpdate = true; }
  }
  const d = new Date(), sec = d.getSeconds(); if (sec !== minute || force) {
    minute = sec; const { g, w, map } = D.clock, R = w / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.translate(R, R); disc(g, 0, R, '#07080a'); disc(g, 0, R * 0.76, '#45494d'); grooves(g, R * 0.5, R * 0.75, '#0003');
    for (let i = 0; i < 60; i++) { const M = i % 5 === 0; g.save(); g.rotate((i / 60) * T); g.fillStyle = M ? '#fff' : '#e2c21f'; g.fillRect(M ? -2.5 : -1.5, -R * 0.93, M ? 5 : 3, R * (M ? 0.13 : 0.08)); g.restore(); }
    for (let i = 1; i <= 12; i++) text(g, i * 5, Math.sin((i / 12) * T) * R * 0.63, -Math.cos((i / 12) * T) * R * 0.63, 44, '#fff', 600);
    disc(g, 0, R * 0.49, '#050607'); text(g, `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 0, R * 0.29, 60, '#e6f1ff', 650);
    hand(g, (sec / 60) * T, R * 0.82, R * 0.2, 17, '#fff'); hand(g, (sec / 60) * T, R * 0.78, 0, 11, '#ffd21c'); hub(g, R * 0.085); map.needsUpdate = true; return true;
  }
}
