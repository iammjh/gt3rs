import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mats } from './materials.js';
import { parts, carRoot, SYSTEMS } from './registry.js';
import { buildShell } from './car/shell.js';
import { buildRunning } from './car/running.js';
import { buildEngine } from './car/engine.js';
import { buildBay } from './car/bay.js';
import { buildInterior } from './car/interior.js';
import { buildFloor } from './car/floor.js';
import { sim, step, startStop, stop, pull, shift, tunnelRun } from './sim.js';
import { buildExtras, drawInstruments } from './car/extras.js';
import { Airflow } from './aero.js';
import { Tunnel } from './tunnel.js';
import { Lights } from './lights.js';
import { initAudio, listen, audio } from './audio.js';
import { Smoke, Flames } from './fx.js';
import { Game } from './game/index.js';

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => t * t * (3 - 2 * t), V = (...a) => new THREE.Vector3(...a);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
await new Promise((r) => setTimeout(r, 30)); // let the loading screen paint

// ---------- scene
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.82;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.08, 140);
const DAY = new THREE.Color('#d5d8d8'), NIGHT = new THREE.Color('#14171a');
scene.background = DAY.clone(); scene.fog = new THREE.Fog(DAY.clone(), 15, 34);
{ // studio reflections: soft overhead strips on a neutral room
  const env = new THREE.Scene(); env.background = new THREE.Color('#5d6468');
  const pan = (w, h, i, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: 2 })); m.position.set(...p); m.lookAt(0, 0, 0); env.add(m); };
  pan(9, 1.6, 9, [0, 5, 2.2]); pan(9, 1.6, 9, [0, 5, -2.2]); pan(7, 1.4, 5, [0, 1.8, 7]); pan(7, 1.4, 5, [0, 1.8, -7]); pan(3, 2, 4, [8, 2.5, 0]); pan(3, 2, 4, [-8, 2.5, 0]);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: '#3a3e40', side: 2 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -2; env.add(fl);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.03).texture;
}
const sun = new THREE.DirectionalLight('#fff', 1.7); sun.position.set(3.5, 11, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8.5, right: 8.5, top: 7, bottom: -7, near: 1, far: 26 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 4;
scene.add(sun, sun.target);
const belly = new THREE.DirectionalLight('#fff8f0', 0); belly.position.set(4, -6, 1.5); scene.add(belly); // only used when looking from below
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshBasicMaterial({ color: DAY, toneMapped: false })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
const shade = new THREE.Mesh(floor.geometry, new THREE.ShadowMaterial({ opacity: 0.24 })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.001; shade.receiveShadow = true; scene.add(shade);
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return new THREE.CanvasTexture(c); };
const decal = (w, d, tex, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: '#000' })); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m; };
const contact = decal(5.6, 2.9, cv(256, 128, (g) => { g.filter = 'blur(11px)'; g.fillStyle = '#000'; g.roundRect(30, 26, 196, 76, 20); g.fill(); }), 0.002);
const markTex = cv(256, 64, (g) => { for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.3})`; g.fillRect(Math.random() * 256, 6 + Math.random() * 52, 20 + Math.random() * 60, 1); } g.globalCompositeOperation = 'destination-in'; const q = g.createLinearGradient(0, 0, 256, 0); q.addColorStop(0, '#0000'); q.addColorStop(0.4, '#000'); q.addColorStop(0.93, '#000'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, 256, 64); });
const marks = [-1, 1].map((s) => { const m = decal(1.5, 0.34, markTex, 0.004); m.position.set(-1.8, 0.004, 0.765 * s); m.material.opacity = 0; return m; });

await buildShell(); buildRunning(); buildEngine(); buildBay(); buildInterior(); buildFloor(); await buildExtras();
scene.add(carRoot);
const air = new Airflow(), tunnel = new Tunnel(scene), lights = new Lights(scene), smoke = new Smoke(scene), flames = new Flames(carRoot);
sim.onPop = (big) => { if (mode === 'drive' && !hiddenSys.has('exhaust')) flames.fire(big); };
// Driving: the whole outer body casts, glass included, so that the shadow is one solid shape without holes
const casts = (p) => ['body', 'aero', 'glass'].includes(p.sys) || /^Tyre/.test(p.name);

// ---------- lay-flat layout: every part on the floor, thinnest side up, grouped by system
{
  const gap = 0.045, up = V(0, 1, 0);
  const items = parts.map((p) => {
    const s = p.size, q = new THREE.Quaternion();
    if (s.z <= s.x && s.z < s.y) { q.setFromAxisAngle(V(1, 0, 0), ((p.pivot.z < -0.02 ? 1 : -1) * Math.PI) / 2); if (p.pivot.z < -0.02) q.premultiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI)); } else if (s.x < s.z && s.x < s.y) q.setFromAxisAngle(V(0, 0, 1), ((p.pivot.x < -0.6 ? -1 : 1) * Math.PI) / 2); // outer face up on either side of the car
    const turned = () => p.box.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    let b = turned(), d = b.getSize(V());
    if (d.z > d.x) { q.premultiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2)); b = turned(); d = b.getSize(V()); }
    return { p, q, b, d };
  }).sort((a, b) => b.d.z - a.d.z);
  const W = Math.sqrt(items.reduce((n, { d }) => n + (d.x + gap) * (d.z + gap), 0) * 2.5);
  let x = 0, z = 0, row = 0, maxX = 0;
  for (const { p, q, b, d } of items) {
    if (x + d.x > W) { x = 0; z += row + gap; row = 0; }
    p.flatQ = q; p.flat = V(x - b.min.x, 0.004 - b.min.y, z - b.min.z); x += d.x + gap; row = Math.max(row, d.z); maxX = Math.max(maxX, x);
  }
  z += row; for (const p of parts) { p.flat.x -= maxX / 2; p.flat.z -= z / 2; }
  carRoot.userData.flatX = maxX;
  carRoot.userData.flatZ = z;
}

// ---------- state
let mode = 'menu', prog = 0, progT = 0, flat = 0, flatT = 0, sel = null, hover = null, isolate = false, xray = false, night = 0.98, dirty = 3, playing = 0;
const hiddenSys = new Set(), touch = () => { dirty = 3; };
const ctl = new OrbitControls(cam, renderer.domElement);
Object.assign(ctl, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.53, minDistance: 0.25, maxDistance: 60, zoomToCursor: true }); ctl.addEventListener('change', touch);
let fly = null, under = false, haze = 0;
const flyTo = (pos, tgt, t = 1.1) => { fly = { p0: cam.position.clone(), t0: ctl.target.clone(), p1: pos, t1: tgt, k: 0, t: calm ? 0.01 : t }; };
// free area of the window once the panels are taken off
const free = () => { const wide = innerWidth > 900, t = mode === 'teardown'; if (mode === 'menu') return wide ? { l: Math.min(560, innerWidth * 0.38), r: 0, t: 20, b: 20 } : innerHeight > 520 ? { l: 0, r: 0, t: 50, b: 370 } : { l: innerWidth * 0.46, r: 0, t: 10, b: 10 }; return t ? (wide ? { l: 296, r: 20, t: 70, b: 130 } : { l: 0, r: 0, t: innerWidth > 560 ? 110 : 150, b: 150 }) : { l: 0, r: 0, t: 40, b: wide ? 90 : 230 }; };
const fit = () => { const f = free(), w = innerWidth - f.l - f.r, h = innerHeight - f.t - f.b; return Math.max(1, 1.5 * h / w) * Math.min(1.7, innerHeight / h) * 0.92; };
const flatView = () => { const f = free(), t = Math.tan((cam.fov * Math.PI) / 360), h = innerHeight - f.t - f.b, w = innerWidth - f.l - f.r, d = Math.max((carRoot.userData.flatZ / 2 / t) * (innerHeight / h), (carRoot.userData.flatX / 2 / t) * (innerHeight / w)) * 1.06; return [V(0, d, d * 0.12), V(0, 0, 0)]; };
// the car turns to show what each menu choice is about
const PEEK = { front: [5.6, 1.45, 5.6], teardown: [5.2, 2.6, 6.2], drive: [-6.4, 1.2, 4.4], game: [7.2, 0.75, 3.4] }; let peek = 'front';
const home = () => { const e = ease(progT), f = fit(); if (mode === 'menu') return [V(...PEEK[peek]).multiplyScalar(f), V(0, 0.55, 0)]; return flatT ? flatView() : under ? [V(3.4 + e * 2, -4.5 - e * 5, 5.4 + e * 4).multiplyScalar(f), V(-0.05, 0.4, 0)] : [V(5.6 + e * 2.2, 2.0 + e * 4.2, 6.2 + e * 7.4).multiplyScalar(f), V(-0.05 - e * 1.1, 0.42 + e * 0.35, 0)]; };
const goHome = (t) => flyTo(...home(), t);
ctl.addEventListener('start', () => { fly = null; });

// ---------- parts: placement and look
const glow = new Map(), ghost = new THREE.MeshPhysicalMaterial({ color: '#7e8b92', transparent: true, opacity: 0.09, depthWrite: false, roughness: 0.4 });
const lit = (m, k) => { const id = m.name + k; if (!glow.has(id)) { const c = m.clone(); c.emissive = new THREE.Color('#e0a800'); c.emissiveIntensity = k ? 0.55 : 0.2; if (c.transparent) c.opacity = Math.max(c.opacity, 0.5); glow.set(id, c); } return glow.get(id); };
// With the car closed, the mechanical parts inside are not drawn, so nothing shows through vents and wheel arches.
const INNER = new Set(['chassis', 'cooling', 'electrical', 'engine', 'gearbox', 'exhaust']), inside = (p) => /^(Top mount|Coil spring), front/.test(p.name) || INNER.has(p.sys) && !/^Tailpipe|^Engine bay fans/.test(p.name); let shut = true;
const isShut = () => prog < 0.002 && progT < 0.002 && !flat && !flatT && !xray && !isolate && !hiddenSys.size && !(sel && inside(sel)) && !(mode === 'drive' && view === 'bay') && !parts.some((p) => p.out || p.outTarget);
function look() {
  shut = isShut();
  for (const p of parts) {
    const shell = (xray || (mode === 'drive' && view === 'bay')) && ['body', 'aero', 'glass'].includes(p.sys), gone = p.out > 0.99 || hiddenSys.has(p.sys), veil = (isolate && sel && p !== sel) || (shell && p !== sel);
    p.outer.visible = !gone && !(shut && inside(p)) && !(isolate && sel && p !== sel && mode === 'teardown' && flat > 0.5);
    for (const m of p.meshes) { m.material = p === sel ? lit(m.userData.base, 1) : veil ? ghost : p === hover ? lit(m.userData.base, 0) : m.userData.base; m.castShadow = mode === 'game' ? casts(p) && m.userData.base !== mats.print : !veil && !m.userData.base.transparent; }
  }
  contact.visible = !isolate && !hiddenSys.has('body') && !hiddenSys.has('chassis'); touch();
}
const tmp = V(), qI = new THREE.Quaternion();
function place() {
  const f = ease(flat);
  for (const p of parts) {
    const S = SYSTEMS[p.sys], [a, b] = p.win || S.win, w = b - a, sysK = ease(clamp((prog - a) / w)), own = ease(clamp((prog - a - w * 0.35) / (w * 1.15)));
    tmp.copy(p.pivot); tmp.x += S.off[0] * sysK + p.ex.x * own; tmp.y += S.off[1] * sysK + p.ex.y * own; tmp.z += S.off[2] * sysK + p.ex.z * own;
    tmp.y = Math.max(tmp.y, Math.min(p.pivot.y, 0.01 + p.size.y / 2));
    tmp.addScaledVector(p.animPos, 1 - f);
    if (f > 0) tmp.lerp(p.flat, f), (tmp.y += Math.sin(f * Math.PI) * 0.6);
    if (p.out > 0) tmp.y += ease(p.out) * 0.7;
    p.outer.position.copy(tmp); p.outer.quaternion.copy(qI).slerp(p.flatQ, f); p.outer.scale.setScalar(1 - 0.98 * ease(clamp(p.out * 1.4 - 0.4)));
  }
  haze = f; contact.material.opacity = 0.62 * (1 - ease(clamp(prog * 3))) * (1 - f); touch();
}
const animated = parts.filter((p) => p.anim);

// ---------- selection
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const pick = (e) => { mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(mouse, cam); const list = []; for (const p of parts) if (p.outer.visible) for (const m of p.meshes) if (m.material !== ghost) list.push(m); return ray.intersectObjects(list, false)[0]?.object.userData.part || null; };
function select(p, scroll = true) {
  sel?.btn.classList.remove('sel'); sel = p; if (!p) isolate = false;
  $('#info').hidden = !p; $('#iso').setAttribute('aria-pressed', isolate);
  if (p) {
    $('#isys').textContent = SYSTEMS[p.sys].name; $('#iname').textContent = p.name; $('#idesc').textContent = p.d; $('#imat').textContent = p.material;
    $('#isize').textContent = p.size.toArray().map((q) => Math.max(1, Math.round(q * 1000))).join(' × ') + ' mm'; $('#rem').textContent = p.outTarget ? 'Put back' : 'Remove';
    p.btn.classList.add('sel'); if (scroll) { p.btn.closest('details').open = true; p.btn.scrollIntoView({ block: 'nearest' }); }
  }
  look();
}
const zoomTo = (p) => { const c = p.outer.position.clone(), d = clamp(p.size.length() * 2.6, 0.5, 7) * fit(), dir = cam.position.clone().sub(c).normalize(); dir.y = under ? Math.min(dir.y, -0.25) : Math.max(dir.y, 0.25); flyTo(c.clone().addScaledVector(dir.normalize(), d), c, 0.9); };
let down = null, hoverT = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => { if (mode === 'teardown' && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) select(pick(e)); down = null; });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (mode !== 'teardown' || e.pointerType === 'touch' || e.buttons || performance.now() - hoverT < 60) return; hoverT = performance.now();
  const h = pick(e), t = $('#tip'); if (h !== hover) { hover = h; look(); } t.hidden = !h; if (h) { t.textContent = h.name; t.style.left = Math.min(e.clientX, innerWidth - 240) + 'px'; t.style.top = e.clientY + 'px'; }
});
renderer.domElement.addEventListener('pointerleave', () => { hover = null; $('#tip').hidden = true; look(); });

// ---------- interface
$('#count').textContent = `${parts.length} pieces, one by one`;
for (const [k, S] of Object.entries(SYSTEMS)) {
  const mine = parts.filter((p) => p.sys === k), d = document.createElement('details'), s = document.createElement('summary'), c = document.createElement('input'), n = document.createElement('span');
  c.type = 'checkbox'; c.checked = true; c.setAttribute('aria-label', `Show ${S.name}`); n.textContent = mine.length; s.append(c, S.name, n); d.append(s);
  c.onclick = (e) => e.stopPropagation(); c.onchange = () => { c.checked ? hiddenSys.delete(k) : hiddenSys.add(k); look(); };
  for (const p of mine) { const b = (p.btn = document.createElement('button')); b.textContent = p.name; b.onclick = () => { select(p, false); zoomTo(p); $('#list').classList.remove('open'); }; d.append(b); }
  $('#tree').append(d);
}
$('#q').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); $$('#tree details').forEach((d) => { let n = 0; d.querySelectorAll('button').forEach((b) => { const ok = b.textContent.toLowerCase().includes(q); b.hidden = !ok; n += ok; }); d.hidden = !n; d.open = !!q && n > 0; }); };
[['Silver', '#c9cdd0'], ['White', '#eceded'], ['Red', '#a80f14'], ['Green', '#3f9b2f'], ['Blue', '#0f63b5'], ['Black', '#101214']].forEach(([n, c], i) => {
  const b = document.createElement('button'); b.innerHTML = `<i style="background:${c}"></i>`; b.setAttribute('aria-label', `${n} paint`); b.title = n; b.setAttribute('aria-pressed', !i);
// wheel colour that stands out against each paint: silver, white, red, green, blue, black
const RIMS = [['#b3121f', 0.45], ['#b3121f', 0.45], ['#d4d8db', 0.6], ['#a98545', 0.7], ['#e4e7e9', 0.35], ['#b3121f', 0.45]];
  b.onclick = () => { mats.paint.color.set(c); mats.paint.metalness = i === 0 ? 0.35 : 0.05; for (const k of [0, 1]) glow.delete('paint' + k); mats.print.color.set(['#c3141b', '#c3141b', '#15191d', '#15191d', '#e9ecee', '#c3141b'][i]); { const [w, metal] = RIMS[i]; mats.wheel.color.set(w); mats.wheel.metalness = metal; } for (const k of [0, 1]) { glow.delete('print' + k); glow.delete('wheel' + k); } $$('#paints button').forEach((q) => q.setAttribute('aria-pressed', q === b)); look(); }; $('#paints').append(b);
});
const stops = [[0, 'Assembled'], [0.1, 'Wheels off'], [0.26, 'Aero and body off'], [0.44, 'Interior out'], [0.56, 'Brakes and suspension'], [0.68, 'Engine out'], [0.98, 'Every piece']];
stops.forEach(([t, n], i) => { const s = document.createElement('span'); s.textContent = n; s.style.left = `${t * 100}%`; if (!i) s.style.transform = 'none'; if (i === stops.length - 1) { s.style.left = '100%'; s.style.transform = 'translateX(-100%)'; } $('#ticks').append(s); });
const setProg = (v, cam_ = true) => { progT = clamp(v); $('#slide').value = progT * 1000; $('#stage').textContent = flatT ? 'Every piece, laid flat' : stops.filter(([t]) => t <= progT + 0.001).pop()[1]; $('#play').textContent = progT > 0.5 ? 'Put it together' : 'Take it apart'; if (cam_ && !sel) goHome(0.9); };
$('#slide').oninput = (e) => { playing = 0; if (flatT) setFlat(0); setProg(e.target.value / 1000); };
const setFlat = (v) => { flatT = v; if (v) offUnder(); $('#flat').setAttribute('aria-pressed', !!v); setProg(progT, false); goHome(1.6); };
$('#flat').onclick = () => { playing = 0; select(null); setFlat(flatT ? 0 : 1); };
$('#play').onclick = () => { if (flatT) setFlat(0); select(null); playing = progT > 0.5 ? -1 : 1; if (calm) { setProg(playing > 0 ? 1 : 0); playing = 0; } };
const reset = () => { playing = 0; isolate = xray = false; $('#xray').setAttribute('aria-pressed', false); parts.forEach((p) => { p.outTarget = 0; p.btn.classList.remove('out'); }); hiddenSys.clear(); $$('#tree summary input').forEach((c) => (c.checked = true)); select(null); flatT = 0; $('#flat').setAttribute('aria-pressed', false); setProg(0); };
$('#reset').onclick = reset;
$('#xray').onclick = () => { xray = !xray; $('#xray').setAttribute('aria-pressed', xray); look(); };
$('#close').onclick = () => select(null);
$('#iso').onclick = () => { isolate = !isolate; $('#iso').setAttribute('aria-pressed', isolate); look(); if (isolate) zoomTo(sel); };
$('#rem').onclick = () => { sel.outTarget = sel.outTarget ? 0 : 1; sel.btn.classList.toggle('out', !!sel.outTarget); select(sel.outTarget ? null : sel); };
$('#foc').onclick = () => zoomTo(sel);
$('#openlist').onclick = () => { const o = $('#list').classList.toggle('open'); $('#openlist').setAttribute('aria-expanded', o); };

const offUnder = () => { under = false; $('#under').setAttribute('aria-pressed', false); };
/** Look at the car from below: the ground is taken away while the camera is under it. */
const setUnder = (v) => { if (v === under) return; if (v) { if (flatT) setFlat(0); if (tunnel.on) setTunnel(false); if (mode === 'drive' && view !== 'out') setView('out'); } under = v; $('#under').setAttribute('aria-pressed', v); if (mode === 'drive' && !v) setView('out'); else goHome(1.4); };
$('#under').onclick = () => setUnder(!under);
const views = { out: () => [V(-2.3, 1.25, 7.6).multiplyScalar(fit()), V(-0.55, 0.62, 0)], tail: () => [V(-4.1, 0.62, 0.75), V(-1.6, 0.6, 0)], bay: () => [V(-2.95, 1.45, 1.75).multiplyScalar(Math.max(1, fit() * 0.9)), V(-1.5, 0.42, 0)], cab: () => [V(-0.06, 1.045, -0.345), V(0.45, 0.93, -0.345)] };
let view = 'out';
const setView = (v, t) => { offUnder(); view = v; $$('[data-v]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); ctl.minDistance = 0.1; cam.fov = v === 'cab' ? 62 : 32; cam.updateProjectionMatrix(); flyTo(...views[v](), t); if (mode === 'drive') scene.environmentIntensity = v === 'cab' ? 1.5 : 0.6; look(); };
$$('[data-v]').forEach((b) => (b.onclick = () => setView(b.dataset.v)));
const setTunnel = (v) => { if (v && !sim.running) return; tunnelRun(v); if (tunnel.on === v) return; if (v && under) { offUnder(); fly = null; ctl.maxPolarAngle = 1.53; } tunnel.set(v); $('#tun').setAttribute('aria-pressed', v); ctl.enabled = true; if (v) { fly = null; if (view === 'out') look(); } else { cam.fov = view === 'cab' ? 62 : 32; cam.updateProjectionMatrix(); scene.background.lerpColors(DAY, NIGHT, night); scene.fog.color.copy(scene.background); place(); if (view === 'out') setView('out', 0.01); } touch(); };
$('#tun').onclick = () => setTunnel(!tunnel.on);
const setAir = (v) => { air.on = v; $('#aero').setAttribute('aria-pressed', v); $('#legend').hidden = !v; if (v && mode === 'teardown' && (progT > 0 || flatT)) reset(); touch(); };
$('#aero').onclick = () => setAir(!air.on);
const TITLES = { teardown: 'Take apart', drive: 'Start up' };
const showMode = (m) => { mode = m; document.body.dataset.mode = m; $('#title').textContent = TITLES[m] || ''; };
const setMode = (m) => {
  if (m === mode) return; if (mode === 'game') leaveGame(); if (m === 'game') return enterGame();
  offUnder(); setTunnel(false); if (m === 'menu') setAir(false); showMode(m); sim.rev = sim.burn = false; hover = null; $('#tip').hidden = true; $('#list').classList.remove('open'); $('#openlist').setAttribute('aria-expanded', false); if (m !== 'drive') stop(); peek = 'front'; reset();
  if (m === 'drive') setView('out', 1.5); else { view = 'out'; if (m === 'menu') { pickPlace(false); if (night === 1) scene.environmentIntensity = 0.6; } cam.fov = 32; cam.updateProjectionMatrix(); goHome(1.2); }
};
const pickPlace = (v) => { $('#choices').hidden = v; $('#places').hidden = !v; };
const setPeek = (k) => { if (mode !== 'menu' || peek === k) return; peek = k; progT = k === 'teardown' ? 0.14 : 0; goHome(1.3); };
const game = new Game({ scene, cam, renderer, carRoot, parts, sun, smoke, flames, touch, calm, lamps: () => lamps() });
const TINT = [mats.glass.opacity, mats.clear.opacity];
game.lit = () => lights.on;
game.onView = (cab) => { game.envK = cab ? 1.5 : 1; game.ambient(); mats.glass.opacity = cab ? 0.1 : TINT[0]; mats.clear.opacity = cab ? 0.05 : TINT[1]; };
const enterGame = async () => {
  offUnder(); setTunnel(false); setAir(false); stop(); sim.rev = sim.burn = false; hover = null; $('#tip').hidden = true; fly = null; showMode('game'); reset(); fly = null; prog = progT = flat = flatT = 0; for (const p of parts) p.out = 0; place(); night = 0; floor.visible = shade.visible = belly.visible = false; marks.forEach((m) => (m.visible = false)); ctl.enabled = false; off.x = off.y = 0; lens(); document.activeElement?.blur(); look(); setRatio(most = Math.min(1, Math.sqrt(2.1e6 / (innerWidth * innerHeight * Math.min(devicePixelRatio, 1.6) ** 2)))); size(); retries = 3; await game.enter(); // very large windows start slightly coarser
};
const leaveGame = () => { game.onView(false); game.exit(); showMode('teardown'); setRatio(1); night = 0; scene.background = DAY.clone(); scene.fog.color.copy(DAY); scene.environmentIntensity = 1; sun.intensity = 1.7; floor.material.color.copy(DAY); shade.material.opacity = 0.24; floor.visible = shade.visible = belly.visible = true; ctl.enabled = true; cam.fov = 32; { const [p, t] = home(); cam.position.copy(p); ctl.target.copy(t); } sim.crank = 0; animate(); place(); look(); size(); };
$$('[data-go]').forEach((b) => (b.onclick = () => setMode(b.dataset.go)));
$$('[data-peek]').forEach((b) => { b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') setPeek(b.dataset.peek); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) setPeek(b.dataset.peek); }); });
$('#toplay').onclick = () => { setPeek('game'); pickPlace(true); $('#places button').focus({ focusVisible: false }); }; $('#unplay').onclick = () => { pickPlace(false); $('#toplay').focus({ focusVisible: false }); };
$$('[data-place]').forEach((b) => (b.onclick = () => { game.kind = b.dataset.place; setMode('game'); }));
$('#home').onclick = $('#gleave').onclick = () => setMode('menu');
const ignition = async () => { try { await initAudio(); } catch (e) { console.error('Sound unavailable', e); } startStop(); };
$('#start').onclick = ignition; const lamps = () => { lights.on = !lights.on; $$('.lamps').forEach((b) => b.setAttribute('aria-pressed', lights.on)); touch(); }; $$('.lamps').forEach((b) => (b.onclick = lamps));
const hold = (el, key) => { const f = (v) => (e) => { if (v && !sim.running) return; e.preventDefault?.(); sim[key] = v; }; el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); f(true)(e); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, f(false)); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') f(true)(e); }); el.addEventListener('keyup', f(false)); el.addEventListener('blur', f(false)); };
hold($('#rev'), 'rev'); hold($('#burn'), 'burn');
$('#pull').onclick = pull; $('#up').onclick = () => shift(1); $('#down').onclick = () => shift(-1); $('#cred').onclick = () => $('#credits').showModal(); $('#drs').onclick = () => { sim.drsOpen = !sim.drsOpen; $('#drs').setAttribute('aria-pressed', sim.drsOpen); };
$$('.vol').forEach((v) => (v.oninput = (e) => { audio.volume = e.target.value / 100; $$('.vol').forEach((q) => (q.value = e.target.value)); }));
addEventListener('keydown', (e) => {
  if (mode === 'game') return; // the driving mode has its own keys
  if (mode === 'menu') { if (e.key === 'Escape' && !$('#places').hidden && !$('#credits').open) $('#unplay').click(); return; }
  if (e.key === 'Escape') select(null);
  if (e.code === 'KeyA' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.target.matches('input')) setAir(!air.on);
  if (mode !== 'drive' || e.repeat || e.metaKey || e.ctrlKey || e.target.matches('input')) { if (mode === 'drive' && e.code === 'Space') e.preventDefault(); return; }
  if (e.code === 'Space' && !(e.target.matches('button') && e.target.id !== 'start' && !sim.running)) { if (sim.running) { e.preventDefault(); sim.rev = true; } }
  if (e.code === 'KeyK') ignition(); if (e.code === 'KeyB' && sim.running) sim.burn = true; if (e.code === 'KeyG') pull(); if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); shift(e.code === 'ArrowUp' ? 1 : -1); } if (e.code === 'KeyD') $('#drs').click(); if (e.code === 'KeyL') lamps(); if (e.code === 'KeyT') setTunnel(!tunnel.on);
});
addEventListener('keyup', (e) => { if (e.code === 'Space') { if (mode === 'drive' && sim.running) e.preventDefault(); sim.rev = false; } if (e.code === 'KeyB') sim.burn = false; });
addEventListener('blur', () => { sim.rev = sim.burn = false; });
{ let h = ''; for (let i = 0; i <= 50; i++) { const a = ((-135 + i * 5.4) * Math.PI) / 180, M = i % 5 === 0, r = M ? 96 : 101, sn = Math.sin(a), cs = -Math.cos(a); h += `<line x1="${120 + sn * r}" y1="${120 + cs * r}" x2="${120 + sn * 108}" y2="${120 + cs * 108}" stroke="${i >= 45 ? '#e2443a' : 'currentColor'}" stroke-width="${M ? 3 : 1.4}"/>`; if (M) h += `<text x="${120 + sn * 80}" y="${120 + cs * 80}">${i / 5}</text>`; } $('#dial').innerHTML = h; }

// ---------- loop
const off = { x: 0, y: 0 }, DIALS = V(0.43, 0.88, -0.2);
const lens = () => { cam.setViewOffset(innerWidth, innerHeight, -off.x, -off.y, innerWidth, innerHeight); };
let ratio = 1; const setRatio = (v) => { ratio = v; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6) * v); };
const size = () => { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; lens(); smoke.m.uniforms.h.value = (renderer.domElement.height / 2 / Math.tan((cam.fov * Math.PI) / 360)); touch(); };
addEventListener('resize', size); size();
{ const [p, t] = home(); cam.position.copy(p); ctl.target.copy(t); }
let tick = 0, last = performance.now(), wasOn = null;
const animate = () => animated.forEach((p) => p.anim(p, sim));
let slow = 0, seen = 0, calmFor = 0, retries = 3, most = 1;
/** One frame of the driving mode. */
function drive(dt) {
  if (game.busy || !game.time) return; game.padMenu();
  if (game.paused) { if (dirty > 0) { dirty--; const d = dirty; game.update(1e-4); lights.update(1e-4, { day: 0.25, sunset: 0.65, night: 1 }[game.time], sim.brake, cam); renderer.shadowMap.needsUpdate = true; game.render(); dirty = d; } return; }
  game.update(dt); animate(); lights.update(dt, { day: 0.25, sunset: 0.65, night: 1 }[game.time], sim.brake, cam); if (shut !== isShut()) look(); flames.update(dt); contact.visible = true; smoke.o.visible = smoke.live > 0;
  if (game.view === 2) drawInstruments({ rpm: sim.rpm, gear: sim.gear, kmh: sim.kmh, time: sim.time, top: sim.top });
  listen(game.view === 2 ? 2.2 : cam.position.distanceTo(TAIL), game.view === 2 ? 2 : cam.position.distanceTo(MOTOR), game.view === 2, false); dials();
  // if the computer cannot keep up, draw slightly coarser rather than stutter
  seen += dt; if (dt > 0.021) slow += dt; if (seen > 2.5) { const part = slow / seen; if (part > 0.35 && ratio > 0.6) { setRatio(ratio - 0.15); size(); calmFor = 0; } else if (part < 0.05 && ratio < most - 0.01 && retries > 0) { if (++calmFor >= 4) { retries--; calmFor = 0; setRatio(Math.min(most, ratio + 0.15)); size(); } } else calmFor = 0; seen = slow = 0; } // ten smooth seconds: try finer again
  renderer.shadowMap.needsUpdate = true; game.render();
}
const TAIL = V(-2.2, 0.34, 0), MOTOR = V(-1.6, 0.5, 0);
const dials = () => { const deg = -135 + (sim.rpm / 1000) * 27; $('#needle').style.transform = `rotate(${deg}deg)`; $('#rpm').textContent = Math.round(sim.rpm / 10) * 10; $('#gear').textContent = sim.gear || 'N'; $('#kmh').textContent = Math.round(sim.kmh || 0) + ' km/h'; const o = sim.running && sim.oil < 70 ? `Cold, limit ${sim.limit.toLocaleString('en')}` : ''; if ($('#oil').textContent !== o) $('#oil').textContent = o; };
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  if (mode === 'game') { drive(dt); requestAnimationFrame(frame); return; }
  step(dt);
  if (playing) { const v = clamp(progT + playing * dt * 0.13); setProg(v, false); if (!sel && !fly) { const [p, t] = home(); cam.position.lerp(p, 0.04); ctl.target.lerp(t, 0.04); } if (v === 0 || v === 1) playing = 0; }
  const moving = sim.rpm > 1 || Math.abs(sim.drs - +sim.drsOpen) > 0.002 || sim.throttle > 0.002 || sim.brake > 0.002 || sim.vR > 0.01;
  if (moving) animate();
  let mv = moving;
  if (Math.abs(prog - progT) > 0.0003) { prog += (progT - prog) * (calm ? 1 : 1 - Math.exp(-9 * dt)); mv = true; } else if (prog !== progT) { prog = progT; mv = true; }
  if (flat !== flatT) { flat = clamp(flat + Math.sign(flatT - flat) * dt * (calm ? 99 : 0.75)); mv = true; if (flat === flatT) look(); }
  for (const p of parts) if (p.out !== p.outTarget) { p.out = clamp(p.out + Math.sign(p.outTarget - p.out) * dt * 2.2); mv = true; if (p.out === p.outTarget || p.out < 0.1) look(); }
  if (mv) place();
  const nT = mode === 'teardown' ? 0 : 1;
  if (night !== nT) { night = clamp(night + Math.sign(nT - night) * dt * 1.3); scene.background.lerpColors(DAY, NIGHT, night); scene.fog.color.copy(scene.background); floor.material.color.copy(DAY).lerp(new THREE.Color('#3b4044'), night); shade.material.opacity = 0.24 + 0.3 * night; scene.environmentIntensity = 1 - (view === 'cab' ? 0.1 : 0.4) * night; sun.intensity = 1.7 - 0.5 * night; touch(); }
  // body reacts to the engine
  const live = mode === 'drive' ? 1 : 0, sh = calm ? 0 : live * (sim.running ? 0.0004 + 0.0011 * sim.throttle + 0.002 * sim.slip : 0);
  carRoot.rotation.z = live * (0.011 * sim.slip + (sim.mode === 'pull' ? 0.006 : 0)); carRoot.position.set(0, (Math.random() - 0.5) * sh, live * (Math.sin(now * 0.0021) * 0.03 * sim.slip + (Math.random() - 0.5) * sh)); carRoot.rotation.y = live * Math.sin(now * 0.0017) * 0.014 * sim.slip;
  if (lights.update(dt, night, mode === 'drive' ? sim.brake : 0, cam)) touch(); if (shut !== isShut()) look();
  if (air.update(dt, air.on && prog < 0.002 && !flat, sim.drsOpen, night, calm)) touch();
  if (tunnel.on && !sim.tunnel) setTunnel(false);
  if (tunnel.on) { const k = tunnel.update(dt, sim.speed); sun.intensity = 0.95 * (calm ? 1 : k); scene.background.copy(tunnel.color); scene.fog.color.copy(tunnel.color); scene.fog.near = 25; scene.fog.far = 125; touch(); }
  else if (mode === 'drive' && night === 1) sun.intensity = 1.2;
  if (cam.position.distanceToSquared(DIALS) < 5 && drawInstruments({ rpm: sim.rpm, gear: sim.gear, kmh: sim.kmh || 0, time: sim.time, top: sim.top })) touch();
  marks.forEach((m) => { m.visible = live > 0 && !tunnel.on; m.material.opacity = sim.marks * 0.9; });
  smoke.update(dt, live * sim.slip * sim.slip); smoke.o.visible = live > 0; if (smoke.live && live) touch(); if (flames.update(dt)) touch();
  { const f = free(), cab = mode === 'drive' && view === 'cab', tx = cab ? 0 : (f.l - f.r) / 2, ty = cab ? 0 : (f.t - f.b) / 2, k = calm ? 1 : 1 - Math.exp(-6 * dt); if (Math.abs(tx - off.x) + Math.abs(ty - off.y) > 0.3) { off.x += (tx - off.x) * k; off.y += (ty - off.y) * k; lens(); touch(); } }
  if (fly) { fly.k = Math.min(1, fly.k + dt / fly.t); const k = ease(fly.k); cam.position.lerpVectors(fly.p0, fly.p1, k); ctl.target.lerpVectors(fly.t0, fly.t1, k); if (fly.k === 1) fly = null; touch(); }
  ctl.maxPolarAngle = under || fly ? 3.1 : 1.53; const low = !tunnel.on && cam.position.y < 0.01; floor.visible = !low && !tunnel.on; shade.visible = contact.visible = !low; belly.intensity = low ? 7 - 2.5 * night : 0; if (low) marks.forEach((m) => (m.visible = false));
  if (!tunnel.on) { const d = Math.max(0, cam.position.distanceTo(ctl.target) - 10); scene.fog.near = 15 + 60 * haze + d; scene.fog.far = 34 + 90 * haze + d; } // the haze always starts behind the car
  const by = tunnel.on && view === 'out'; ctl.enabled = !by;
  if (by) { // standing at the kerb with a zoom lens while the car goes past
    cam.position.set(tunnel.x, 1.0, 3.5); cam.lookAt(0, 0.6, 0); cam.fov = 58 - 46 * clamp((Math.abs(tunnel.x) - 3) / 50); cam.updateProjectionMatrix();
  } else ctl.update();
  const c = cam.position, eng = parts.find((p) => p.name === 'Crankshaft').outer.position, tp = parts.find((p) => p.name === 'Tailpipe, left').outer.position;
  listen(c.distanceTo(tp), c.distanceTo(eng), mode === 'drive' && Math.abs(c.z) < 0.7 && c.x > -0.8 && c.x < 0.6 && c.y < 1.25, tunnel.on);
  dials();
  const on = sim.running, lab = on ? 'Stop engine' : sim.cranking > 0 ? 'Starting' : 'Start engine';
  if (lab + tunnel.on !== wasOn) { wasOn = lab + tunnel.on; $('#start').innerHTML = `${lab} <kbd>K</kbd>`; $('#drive').classList.toggle('on', on); for (const q of ['#rev', '#burn', '#pull', '#tun']) $(q).disabled = !on || (tunnel.on && q !== '#tun'); }
  $('#rev').classList.toggle('held', sim.rev); $('#burn').classList.toggle('held', sim.burn); { const l = sim.denied > 0 ? 'Not in this gear' : 'Shift down', n = $('#down span'); if (n.textContent !== l) n.textContent = l; } $('#down').disabled = !on || sim.gear < (sim.mode === 'man' ? 1 : 2) || sim.mode === 'burn'; $('#up').disabled = !on || sim.gear > 6 || sim.mode === 'burn' || tunnel.on; for (const [q, a, b] of [['#rev span', 'Accelerate', 'Rev'], ['#burn span', 'Brake', 'Burnout']]) { const l = sim.mode === 'man' ? a : b, n = $(q); if (n.textContent !== l) n.textContent = l; } $('#pull').classList.toggle('held', sim.mode === 'pull' && !tunnel.on);
  if (dirty > 0) { if (mode !== 'drive' || !sim.running || ++tick % 4 === 0) renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); dirty--; }
  requestAnimationFrame(frame);
}
animate(); place(); look(); requestAnimationFrame(frame);
fly = null; { const [p, t] = home(); cam.position.copy(p); ctl.target.copy(t); const f = free(); off.x = (f.l - f.r) / 2; off.y = (f.t - f.b) / 2; lens(); }
$('#load').classList.add('done');
if (import.meta.env.DEV) window.__app = { game, parts, sim, lights, tunnel, air, setTunnel, setAir, setUnder, scene, renderer, cam, ctl, setProg, setFlat, setMode, setView, select, home, goHome, carRoot };
