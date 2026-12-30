// The car's outer body, glass, cabin and wheels, loaded from public/models/gt3rs.glb.
// Each node in that file is one part; this table says what it is and how it comes off.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mats } from '../materials.js';
import { add, parts } from '../registry.js';
import { rim, tyre } from './rim.js';
import { box, lathe, merge, mirror } from '../geo.js';
import { AX, RF } from './dims.js';

const spin = (k) => (p, s) => { p.inner.rotation.z = -s[k]; };
// id: [system, name, travel, description, options]. "*" ids exist once per side; z travel is mirrored.
const T = {
  hood: ['body', 'Front lid', [0.8, 1.35, 0], 'Carbon-fibre lid. There is no luggage space underneath, because the radiator sits there.'],
  hood_vents: ['body', 'Front lid air outlets', [1.1, 1.0, 0], 'Hot air from the radiator leaves through these two openings.'],
  roof: ['body', 'Roof panel', [0, 1.75, 0], 'Carbon-fibre roof with side fins that steer hot air away from the engine intake.'],
  'fender_*': ['body', 'Front wing', [0.5, 0.45, 1.25], 'Carbon-fibre wing, cut away behind the wheel to let air escape.'],
  'fender_louvre_*': ['aero', 'Front wing louvres', [0.5, 0.95, 1.25], 'Release the pressure that builds up inside the wheel arch.'],
  'door_*': ['body', 'Door', [0, 0.15, 1.55], 'Carbon-fibre reinforced door with a flush handle.'],
  'doorseal_*': ['body', 'Door window seal', [0, 0.5, 1.4], 'Trim strip along the base of the side window.'],
  'mirror_*': ['body', 'Door mirror', [0.25, 0.4, 1.8], 'Aerodynamic exterior mirror.'],
  'shell_*': ['body', 'Body side frame', [-0.35, 0.75, 0.85], 'Rear quarter, sill, roof rail and pillars. On the real car this is welded to the shell and never unbolts.'],
  bumper_f: ['body', 'Front bumper cover', [1.5, 0.05, 0], 'Painted nose section.'],
  bumper_f_low: ['aero', 'Front splitter & intake', [1.95, -0.02, 0], 'Divides the air above and below the car and feeds the single central radiator.'],
  bumper_f_mesh: ['aero', 'Front intake mesh', [2.3, 0, 0], 'Keeps stones out of the radiator.'],
  bumper_r: ['body', 'Rear bumper cover', [-1.35, 0.1, 0], 'Painted rear section.'],
  bumper_r_low: ['aero', 'Rear lower valance', [-1.75, 0, 0], 'Surrounds the exhaust and the arch outlets.'],
  bumper_r_mesh: ['aero', 'Rear outlet mesh', [-1.1, 0.1, 0], 'Covers the wheel-arch air outlets.'],
  diffuser: ['aero', 'Rear diffuser', [-2.15, -0.02, 0], 'Expands air leaving the underfloor, pulling the car to the road.'],
  'skirt_*': ['aero', 'Side skirt & blade', [0, -0.03, 1.2], 'Seals the floor edge; the blade guides air leaving the front wheel.'],
  underbody: ['aero', 'Underbody & arch liners', [0, -0.03, 0], 'Smooth floor and wheel housings.', { win: [0.6, 0.85] }],
  ducktail: ['body', 'Tail panel', [-1.05, 0.7, 0], 'Fixed rear deck edge below the wing.'],
  reardeck: ['body', 'Engine bay surround', [-0.75, 0.95, 0], 'Painted frame around the engine lid.'],
  englid: ['body', 'Engine lid', [-0.9, 1.25, 0], 'Lets the engine breathe from above.'],
  baytrim: ['body', 'Engine bay trim', [-0.7, 0.7, 0], 'Air guides, seals and catches under the lid.'],
  cowl: ['body', 'Wipers & cowl', [0.7, 1.15, 0], 'Wiper arms and the panel at the base of the windscreen.'],
  lettering: ['body', 'Rear lettering', [-1.9, 0.35, 0], 'Applied to the tail below the light bar.'],
  wing_main: ['aero', 'Rear wing main plane', [-0.95, 1.2, 0], 'Sits higher than the roof line.'],
  wing_flap: ['aero', 'Rear wing DRS flap', [-1.4, 1.5, 0], 'Hydraulic upper element. Press DRS in Drive to raise it.', { pivot: [-2.08, 1.302, 0], anim: (p, s) => { p.inner.rotation.z = -s.drs * 0.5; } }],
  'wing_end_*': ['aero', 'Rear wing end plate', [-1.0, 1.2, 0.5], 'Reduces the vortex at the wing tip.'],
  'wing_neck_*': ['aero', 'Swan-neck wing support', [-0.75, 0.85, 0.12], 'Holds the wing from above so its working underside stays clean.'],
  windscreen: ['glass', 'Windscreen', [0.75, 1.05, 0], 'Laminated glass, bonded to the shell.'],
  rearwindow: ['glass', 'Rear window', [-0.6, 1.5, 0], 'Lightweight glass ahead of the engine lid.'],
  'doorglass_*': ['glass', 'Door window', [0, 0.55, 1.3], 'Frameless side glass.'],
  'quarterglass_*': ['glass', 'Rear side window', [-0.35, 0.7, 1.15], 'Fixed lightweight glass.'],
  'windowtrim_*': ['body', 'Side window surround', [-0.15, 0.85, 1.0], 'Black trim and seals around the side windows.'],
  'headlamp_*': ['glass', 'Headlamp module', [1.0, 0.4, 0.45], 'LED unit with the four-point daytime light.'],
  'lens_*': ['glass', 'Headlamp lens', [1.3, 0.55, 0.55], 'Clear outer cover.'],
  'drl_*': ['glass', 'Front light strip', [1.75, 0.25, 0.35], 'Daytime light and indicator in the bumper.'],
  taillight: ['glass', 'Rear light bar', [-1.6, 0.3, 0], 'Full-width LED light strip.'],
  thirdlight: ['glass', 'High brake light', [-1.0, 1.45, 0], 'Third brake light on the engine lid.'],
  'reflector_*': ['glass', 'Rear reflector', [-1.95, 0.15, 0.25], 'Reflector and number-plate light.'],
  dash: ['interior', 'Dashboard', [0.4, 0.1, 0], 'Dash with central display.'],
  console: ['interior', 'Centre console', [0, 0.3, 0], 'Houses the gear selector and controls.'],
  cluster: ['interior', 'Instrument cluster', [0.12, 0.42, 0], 'Central rev counter, red line at 9,000.'],
  needle: ['interior', 'Rev counter needle', [-0.05, 0.45, 0], 'Moves with engine speed. Look at it from the driver\'s seat.', { pivot: [0.436, 0.878, -0.3435], anim: (p, s) => { p.inner.quaternion.copy(p.tilt).multiply(TURN.setFromAxisAngle(AXIS, NEEDLE(s.rpm))); } }],
  steering: ['interior', 'Steering wheel', [-0.25, 0.4, 0], 'Rotary dials adjust damping, differential and traction control while driving.', { anim: (p, s) => { if (p.axis) p.inner.quaternion.setFromAxisAngle(p.axis, s.wheelAngle || 0); } }],
  stalk: ['interior', 'Indicator stalk', [-0.1, 0.5, -0.15], 'Column stalk.'],
  selector: ['interior', 'Gear selector', [0, 0.55, 0], 'PDK selector lever.'],
  gaspedal: ['interior', 'Accelerator pedal', [0.3, 0, -0.1], 'Moves with your throttle input.', { pivot: [0.82, 0.25, -0.145], anim: (p, s) => { p.inner.rotation.z = -s.throttle * 0.25; } }],
  brakepedal: ['interior', 'Brake pedal', [0.3, 0.1, -0.1], 'Pressed during a burnout and while braking.', { pivot: [0.84, 0.58, -0.23], anim: (p, s) => { p.inner.rotation.z = s.brake * 0.2; } }],
  'seat_*': ['interior', 'Bucket seat', [0, 0.15, 0.5], 'One-piece carbon full bucket seat.'],
  'belt_*': ['interior', 'Seat belt', [-0.2, 0.35, 0.55], 'Three-point belt.'],
  'doorpanel_*': ['interior', 'Door trim', [0, -0.9, 0.62], 'Lightweight panel.'],
  'trim_*': ['interior', 'Cabin side trim', [0.1, -0.35, 0.35], 'Pillar, sill and speaker trim.'],
  'mat_*': ['interior', 'Floor mat', [0.3, -0.5, 0.45], 'Removable mat.'],
  'visor_*': ['interior', 'Sun visor', [0.3, 0.8, 0.1], 'Folding visor.'],
  headliner: ['interior', 'Headliner', [0, 0.85, 0], 'Roof and pillar lining.'],
  roofconsole: ['interior', 'Roof console', [0.15, 1.0, 0], 'Cabin lights and switches.'],
  rearview: ['interior', 'Rear-view mirror', [0.45, 0.65, 0], 'Mostly a view of the wing.'],
  carpet: ['interior', 'Carpet', [0, -0.75, 0], 'Thin carpet to save weight.'],
  enginefans: ['cooling', 'Engine bay fans', [-3.6, 2.5, 0], 'Pull hot air out of the engine bay.'],
  'tip_*': ['exhaust', 'Tailpipe', [-0.85, 0, 0.12], 'Central twin outlets. Flames appear here on the overrun.'],
  tipframe: ['exhaust', 'Tailpipe surround', [-0.5, 0.05, 0], 'Titanium-look trim around the twin outlets.'],
};
const wheel = (sx) => { const x = AX * sx, k = sx > 0 ? 'wheelF' : 'wheelR', e = 0.3 * sx, f = sx > 0; return { pivot: [x, RF, null], anim: spin(k), e, f, k }; };
const W = {
  tyre: ['wheels', 'Tyre', 1.7, (f) => (f ? '275/35 R20 track-focused road tyre.' : '335/30 R21 track-focused road tyre. This is the pair that makes the smoke.')],
  rim: ['wheels', 'Wheel', 1.32, () => 'Forged light-alloy wheel with five twin spokes that curve in towards the hub, held by a single centre nut.'],
  lock: ['wheels', 'Centre lock', 2.05, () => 'A single nut holds each wheel, as on the race cars.'],
  disc: ['brakes', 'Brake disc', 0.95, () => 'Drilled and internally vented. Carbon-ceramic discs are an option.'],
  bell: ['brakes', 'Disc bell', 1.08, () => 'Aluminium centre that bolts the disc to the hub.'],
  caliper: ['brakes', 'Brake caliper', 0.95, (f) => `${f ? 'Six' : 'Four'}-piston fixed caliper.`],
};
const NEEDLE = (rpm) => -2.04 + (rpm / 10000) * 4.08, AXIS = new THREE.Vector3(1, 0, 0), TURN = new THREE.Quaternion(); // matches the printed dial

const cache = new Map();
function material(m, id) {
  const n = m.name.replace(/^(m:)+/, '').replace('TwiXeR_992_', '');
  if (/^headlamp/.test(id)) { if (/^led_lights/.test(n)) return mats.lamp; if (/^headlight_high/.test(n)) return mats.beam; if (/^headlight_1/.test(n)) return mats.drl; }
  if (/^lens_/.test(id)) return mats.lens;
  if (/^drl_/.test(id)) return mats.strip;
  if (id === 'thirdlight') return mats.stop;
  if (/^reflector/.test(id) && /^(brakelight|taillight|red)/.test(n)) return mats.reflector;
  if (id !== 'needle' && cache.has(n)) return cache.get(n);
  let r = m;
  if (n.startsWith('carPaint.003')) r = mats.paint;
  else if (n.startsWith('glass')) r = n.startsWith('glass.002') ? mats.clear : mats.glass;
  else if (/^(brakelight|taillight|red)/.test(n)) r = mats.tail;
  else if (/caliper/.test(n)) r = mats.caliper;
  else if (/^led_lights/.test(n)) r = mats.drl;
  else if (/^gps_screen/.test(n)) r = mats.screen;
  else { r.name = 'm:' + n; r.side = THREE.DoubleSide; if (/plastic|rubber|leather|fabric|carpet|alc/i.test(n)) { r.metalness = 0; r.roughness = Math.max(0.55, r.roughness); } if (r.transparent) r.depthWrite = false; }
  if (/^gauges_9000.001_0/.test(n)) { r.emissive.set('#ffffff'); r.emissiveMap = r.map; r.emissiveIntensity = 0.9; }
  if (/^gauges_1/.test(n)) { r.color.set('#07090b'); r.metalness = 0; r.roughness = 0.35; }
  else if (/brake\.002/.test(n)) { r.color.set('#7f8488'); r.metalness = 0.6; r.roughness = 0.46; }
  else if (/^ID09_rubbertrim/.test(n)) r.color.set('#17191b');
  else if (/^wheels_chrome/.test(n)) { r.color.set('#85898d'); r.roughness = 0.4; }
  else if (/^ID05_leather_coarse/.test(n)) { r.color.set('#1d2023'); r.metalness = 0.25; r.roughness = 0.45; }
  else if (/^(ID02|ID04|plastic\.004|plastic_2|rubbertrim|seat_leather|upper_leather|carpet\.002)/.test(n) && r.color.r < r.color.g * 2) r.color.multiplyScalar(0.3); // black cabin, as on the real car
  if (r === mats.paint || r === mats.clear || r === mats.glass) r.side = THREE.DoubleSide;
  cache.set(n, r); return r;
}
const label = (n) => (/carbon/.test(n) ? 'Carbon fibre' : /glass/i.test(n) ? 'Glass' : /carPaint/.test(n) ? 'Painted panel' : /leather/.test(n) ? 'Leather' : /fabric|carpet|alc|belt/.test(n) ? 'Textile' : /Scene/.test(n) ? 'Rubber compound' : /wheels|GT3RS|caliper|misc/.test(n) ? 'Aluminium alloy' : /brake\./.test(n) ? 'Brake disc material' : /exhaust/.test(n) ? 'Titanium' : /radiator/.test(n) ? 'Metal mesh' : 'Engineering plastic');

const MARK = 0.009, made = new Map(), once = (k, s, f) => (made.has(k) || made.set(k, f()), made.get(k).map((g) => (s < 0 ? mirror(g.clone()) : g.clone()))); // all four wheels share one shape, mirrored on the left
export async function buildShell() {
  const face = new THREE.Vector3(-1, 0, 0);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + 'models/gt3rs.glb');
  gltf.scene.updateMatrixWorld(true);
  const nodes = new Map(); mats.glass.depthWrite = mats.clear.depthWrite = false;
  gltf.scene.traverse((o) => { if (!o.isMesh || /glass_int/.test(o.material.name)) return; let q = o; while (q.parent && q.parent !== gltf.scene) q = q.parent; (nodes.get(q.name) || nodes.set(q.name, []).get(q.name)).push(o); });
  for (const [id, meshes] of nodes) {
    const c = id.match(/^(tyre|rim|lock|disc|bell|caliper)_([FR])([LR])$/), side = c ? c[3] : id.match(/_([LR])$/)?.[1], s = side === 'L' ? -1 : 1;
    const w = c && wheel(c[2] === 'F' ? 1 : -1), def = c ? W[c[1]] : T[id] || T[id.replace(/_[LR]$/, '_*')];
    if (!def) { console.warn('Unlisted part in model:', id); continue; }
    const geos = meshes.map((o) => {
      // unpack compressed attributes and move into car space
      const g = new THREE.BufferGeometry(), src = o.geometry;
      for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = src.attributes[k]; if (!a) continue; const f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) { f[i * n] = a.getX(i); f[i * n + 1] = a.getY(i); if (n > 2) f[i * n + 2] = a.getZ(i); } g.setAttribute(k, new THREE.BufferAttribute(f, n)); }
      g.setIndex(src.index); g.applyMatrix4(o.matrixWorld);
      return [g, material(o.material, id)];
    });
    // the model's wheels and tyres are too coarse up close: detailed ones take their place
    if (c && c[1] === 'rim') { const [r, valve] = once('rim', s, () => rim(0.948, 0.604, 1)); geos.splice(0, geos.length, [r, mats.wheel], [valve, mats.rubber]); for (const [g] of geos) g.translate(w.pivot[0], RF, 0); }
    if (c && c[1] === 'tyre') { const [body, slots] = once('tyre', s, () => tyre(0.772, 1)); geos.splice(0, geos.length, [body, mats.tyre], [slots, mats.hole]); for (const [g] of geos) g.translate(w.pivot[0], RF, 0); }
    if (c && c[1] === 'disc') { // round friction ring with a vented edge
      let hi = 0; for (const [g] of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) hi = Math.max(hi, Math.hypot(p.getX(i) - w.pivot[0], p.getY(i) - RF)); }
      const a = 0.743, b = 0.7925, vanes = Array.from({ length: 48 }, (_, i) => box(hi - 0.02, 0, 0.768, 0.034, 0.003, 0.02, 0.0005).rotateZ((i / 48) * 6.28319));
      const g = merge(lathe('z', [[0.122, a], [hi - 0.001, a], [hi, a + 0.001], [hi, 0.758], [0.13, 0.758], [0.122, a]], 0, 0, 0, 180, 0.6), lathe('z', [[0.122, b], [0.13, 0.778], [hi, 0.778], [hi, b - 0.001], [hi - 0.001, b], [0.122, b]], 0, 0, 0, 180, 0.6), lathe('z', [[0.122, a], [0.13, a], [0.13, b], [0.122, b], [0.122, a]], 0, 0, 0, 120), vanes);
      if (s < 0) g.copy(mirror(g)); const hat = lathe('z', [[0.05, 0.772], [0.123, 0.772], [0.1235, 0.784], [0.118, 0.7885], [0.05, 0.7885], [0.05, 0.772]], 0, 0, 0, 120, 0.6); if (s < 0) hat.copy(mirror(hat));
      geos.splice(0, geos.length, [g.translate(w.pivot[0], RF, 0), geos[0][1]], [hat.translate(w.pivot[0], RF, 0), mats.lamp]);
    }
    if (c && c[1] === 'lock') for (const [g] of geos) g.translate(0, 0, -0.018 * s); // sits deep in the dished wheel
    if (id === 'hood_vents') { // solid duct behind each mesh, so the outlets do not show the inside of the nose
      const i = geos.findIndex(([, m]) => /radiator/.test(m.name)), b = new THREE.BufferGeometry().copy(geos[i][0]).translate(-0.004, -0.012, 0); geos.push([b, mats.vent]);
    }
    if (id === 'cluster') face.set(-0.991, 0.13, 0).normalize(); // the dials lean back slightly
    if (id === 'steering') { // yellow band at twelve o'clock
      const g = geos.find(([, m]) => /carpet/.test(m.name))[0], p = g.attributes.position, x = g.index, a = [], b = []; g.computeBoundingBox(); const top = g.boundingBox.max.y, zc = (g.boundingBox.min.z + g.boundingBox.max.z) / 2;
      for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)], y = Math.min(...t.map((q) => p.getY(q))), z = Math.max(...t.map((q) => Math.abs(p.getZ(q) - zc))); (y > top - 0.06 && z < MARK ? b : a).push(...t); }
      const h = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) h.setAttribute(k, g.attributes[k].clone()); h.setIndex(b); g.setIndex(a); geos.push([h.toNonIndexed(), mats.marker]);
    }
    const lab = label(meshes[0].material.name);
    if (c) {
      const pos = `${w.f ? 'front' : 'rear'} ${side === 'L' ? 'left' : 'right'}`, still = c[1] === 'caliper';
      add(def[0], `${def[1]}, ${pos}`, geos, null, { raw: true, material: lab, ex: [still ? -0.4 : c[1] === 'disc' || c[1] === 'bell' ? 0 : w.e, 0.05, def[2] * s], pivot: still ? null : [w.pivot[0], RF, 0.77 * s], anim: still ? null : w.anim, d: def[3](w.f) });
    } else {
      const [sys, name, ex, d, o = {}] = def;
      add(sys, side ? `${name}, ${side === 'L' ? 'left' : 'right'}` : name, geos, null, { raw: true, material: lab, ex: [ex[0], ex[1], ex[2] * (side ? s : 1)], d, ...o });
    }
  }
  // The model's needle sits half inside the dial: replace it with one in front of the face, long enough to reach the marks.
  const p = parts.find((q) => q.name === 'Rev counter needle'); p.tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), face); p.pivot.addScaledVector(face, 0.011);
  { // the rim lies in a plane: the direction it is thinnest in is the steering column
    const w = parts.find((q) => q.name === 'Steering wheel'), pts = w.meshes.flatMap((m) => { const a = m.geometry.attributes.position, o = []; for (let i = 0; i < a.count; i += 7) if (Math.hypot(a.getY(i), a.getZ(i)) > 0.13) o.push([a.getX(i), a.getY(i)]); return o; }); let mx = 0, my = 0, xy = 0, yy = 0; for (const [x, y] of pts) { mx += x / pts.length; my += y / pts.length; } for (const [x, y] of pts) { xy += (x - mx) * (y - my); yy += (y - my) ** 2; } w.axis = new THREE.Vector3(-1, xy / yy, 0).normalize();
  }
  p.meshes.slice(1).forEach((m) => p.inner.remove(m)); p.meshes.length = 1; const hand = new THREE.CylinderGeometry(0.0008, 0.0018, 0.05, 8).scale(0.5, 1, 1).translate(0, 0.013, 0), hub = new THREE.CylinderGeometry(0.0062, 0.0066, 0.004, 28).rotateZ(Math.PI / 2);
  p.meshes[0].geometry = hand; p.meshes[0].material = p.meshes[0].userData.base = mats.pointer;
  const cap = new THREE.Mesh(hub, mats.alu); cap.userData = { part: p, base: mats.alu }; p.meshes.push(cap); p.inner.add(cap);
}
