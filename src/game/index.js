// Driving mode: reads the controls, runs the car, and places world, cameras, smoke and lap clock around it.
import * as THREE from 'three';
import { Car, CAR } from './physics.js';
import { track, choose } from './track.js';
import { buildWorld, beam, Skids } from './world.js';
import { TIMES, loadSky } from './sky.js';
import { Post, Mirror } from './post.js';
import { G } from './surface.js';
import { DriveSound } from './sound.js';
import { send, initAudio, hush } from '../audio.js';
import { sim, warm } from '../sim.js';
import { curve } from '../takes.js';
const $ = (q) => document.querySelector(q), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), V = (...a) => new THREE.Vector3(...a), Y = V(0, 1, 0), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clock = (t) => (t == null ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`), CAMS = ['Chase', 'Close', "Driver's seat", 'Bonnet'];
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', KeyB: 'back' };
const load = (k) => { try { return parseFloat(localStorage.getItem(k)) || null; } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window: not kept */ } };
/** The three places, each with the light and road it shows off best. */
const PLACES = {
  circuit: { label: 'Circuit', time: 'day', wet: false, lane: -2.6, back: 9, best: 'gt3rs-best-lap', help: 'Drive the circuit' },
  speed: { label: 'Top speed', time: 'sunset', wet: false, lane: 0, back: 6, best: 'gt3rs-best-speed', help: '8 km straight: hold the accelerator' },
  drift: { label: 'Drift arena', time: 'night', wet: true, lane: 0, back: 4, best: 'gt3rs-best-drift', help: 'Steer and hold full throttle to slide' },
};
export class Game {
  constructor({ scene, cam, renderer, carRoot, parts, sun, smoke, flames, lamps, touch, calm }) {
    Object.assign(this, { scene, cam, renderer, carRoot, parts, sun, smoke, flames, touch, calm }); this.car = new Car(); this.sound = new DriveSound(); this.sound.onPop = (big) => flames.fire(big); this.on = false; this.view = 0; this.held = {}; this.st = 0; this.worlds = {}; this.kind = 'circuit'; this.fx = true; this.envK = 1;
    this.hemi = new THREE.HemisphereLight('#fff', '#777', 1); this.look = { yaw: 0, pitch: 0, drag: null, t: 9 }; this.pad = {};
    // wheels stay on the ground while the body leans, and the front ones turn
    this.corners = parts.filter((p) => /, (front|rear) (left|right)$/.test(p.name) && (p.sys === 'wheels' || /^(Brake disc|Disc bell|Brake caliper|Brake pad|Hub|Upright)/.test(p.name))).map((p) => { const f = /front/.test(p.name), s = /left$/.test(p.name) ? -1 : 1; return { p, f, c: V(f ? 1.2285 : -1.2285, 0.36, 0.72 * s) }; });
    addEventListener('keydown', (e) => { if (!this.on || this.paused || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input[type=text],input[type=search]')) return; const k = KEYS[e.code]; if (k) { e.preventDefault(); this.held[k] = true; return; } if (e.repeat) return; const f = { Escape: () => this.pause(true), KeyP: () => this.pause(true), KeyK: () => this.engine(), KeyE: () => this.shift(1), KeyQ: () => this.shift(-1), KeyC: () => this.camera(), KeyR: () => this.rescue(), KeyM: () => this.gearbox(), KeyT: () => this.assists(), KeyF: () => this.drs(), KeyL: lamps, KeyN: () => this.setTime(Object.keys(TIMES)[(Object.keys(TIMES).indexOf(this.time) + 1) % 3]), KeyH: () => this.setWet(!this.wet), KeyG: () => this.effects(!this.fx), Digit1: () => this.go('circuit'), Digit2: () => this.go('speed'), Digit3: () => this.go('drift') }[e.code]; if (f) { e.preventDefault(); f(); } });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) { if (this.on) e.preventDefault(); this.held[k] = false; } }); addEventListener('blur', () => { this.held = {}; });
    for (const b of document.querySelectorAll('[data-pad]')) { const k = b.dataset.pad, set = (v) => (e) => { e.preventDefault(); this.held[k] = v; b.classList.toggle('held', v); }; b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true)(e); }); for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(q, set(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
    const el = renderer.domElement; el.addEventListener('pointerdown', (e) => { if (this.on) this.look.drag = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { this.look.drag = null; });
    el.addEventListener('pointermove', (e) => { const l = this.look; if (!this.on || !l.drag) return; l.yaw -= (e.clientX - l.drag[0]) * 0.006; l.pitch = clamp(l.pitch + (e.clientY - l.drag[1]) * 0.004, -0.2, 0.9); l.drag = [e.clientX, e.clientY]; l.t = 0; });
    $('#gcam').onclick = () => this.camera(); $('#gbox').onclick = () => this.gearbox(); $('#gassist').onclick = () => this.assists(); $('#gdrs').onclick = () => this.drs(); $('#greset').onclick = () => { this.rescue(); this.pause(false); }; $('#gpause').onclick = () => this.pause(true); $('#gstart').onclick = () => { $('#gstart').blur(); this.engine(); }; $('#geng').onclick = () => { this.pause(false); this.engine(); }; $('#gresume').onclick = () => this.pause(false); $('#pause').addEventListener('close', () => this.pause(false)); $('#gup').onclick = () => this.shift(1); $('#gdn').onclick = () => this.shift(-1);
    const fill = (q, o, f) => { for (const [k, v] of Object.entries(o)) { const b = document.createElement('button'); b.textContent = v.label; b.dataset.k = k; b.onclick = () => { b.blur(); f(k); }; $(q).append(b); } }; fill('#where', PLACES, (k) => this.go(k)); fill('#when', TIMES, (k) => this.setTime(k)); $('#gwet').onclick = () => this.setWet(!this.wet); $('#gfx').onclick = () => this.effects(!this.fx);
    // lamps near the car: one that follows the closest lamp post, and the headlamps with their light in the air
    const rig = (this.rig = new THREE.Group()); rig.visible = false; const lamp = (this.lamp = new THREE.SpotLight('#ffe2b8', 0, 46, 1.15, 0.7, 1.2)); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.02; Object.assign(lamp.shadow.camera, { near: 1, far: 46 }); const front = (this.front = new THREE.SpotLight('#dfe9ff', 0, 120, 0.5, 0.85, 1.35)); front.position.set(1.9, 0.72, 0); front.target.position.set(22, -0.6, 0); rig.add(lamp, lamp.target, front, front.target, this.hemi);
    this.beams = beam('#cfe0ff', 0.1); for (const z of [-0.68, 0.68]) { const g = new THREE.CylinderGeometry(1.5, 0.07, 11, 24, 1, true).translate(0, 5.5, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); const m = new THREE.Mesh(g.rotateZ(-Math.PI / 2 - 0.035), this.beams); m.position.set(1.95, 0.72, z); m.renderOrder = 4; rig.add(m); } scene.add(rig); for (const l of [sun, this.hemi, lamp, front]) l.layers.enable(2);
  }
  /** Build a place the first time it is chosen, so the workshop loads as fast as before. */
  build(kind) {
    choose(kind); this.kind = kind; for (const k in this.worlds) this.worlds[k].root.visible = false; const w = (this.place = this.worlds[kind] ||= buildWorld(kind)); if (!w.root.parent) this.scene.add(w.root); this.skids ||= new Skids(); this.post ||= new Post(this.renderer); this.mirror ||= new Mirror(); this.world = w.root; w.root.visible = true; w.root.add(this.skids.o, this.smoke.o); this.skids.clear(); this.smoke.clear();
    G.half.value = track.half; G.wall.value = track.wall; G.kind.value = kind === 'drift' ? 2 : kind === 'speed' ? 1 : 0; G.mirror.value = this.mirror.t.texture; G.mirrorM.value = this.mirror.m;
    const { x, z } = track, a = Math.min(...x), b = Math.max(...x), c = Math.min(...z), d = Math.max(...z), q = Math.max(b - a, (d - c) * 1.6) / 100, step = Math.ceil(track.N / 900), pts = [...x].map((v, i) => (i % step ? '' : `${v.toFixed(1)},${z[i].toFixed(1)}`)).join(' '), s = Math.round(track.start / track.ds);
    $('#map').innerHTML = `<svg viewBox="${a - 5 * q} ${c - 5 * q} ${b - a + 10 * q} ${d - c + 10 * q}" aria-hidden="true"><polygon points="${pts}" class="edge" style="stroke-width:${3.4 * q}"/><polygon points="${pts}" style="stroke-width:${1.5 * q}"/><line x1="${x[s]}" y1="${z[s] - 3.2 * q}" x2="${x[s]}" y2="${z[s] + 3.2 * q}" style="stroke-width:${1.3 * q}"/><circle r="${2.6 * q}" style="stroke-width:${0.7 * q}"/></svg>`; this.dot = $('#map circle'); // drawn seen from above
  }
  async go(kind) {
    if (this.busy) return; this.pause(false); this.busy = true; $('#wait').hidden = false; $('#wait p').textContent = `Building the ${PLACES[kind].label.toLowerCase()}`; await new Promise((r) => setTimeout(r, 40));
    try { this.build(kind); await this.setTime(PLACES[kind].time); if (!this.on) return; this.setWet(PLACES[kind].wet); this.car.drift = kind === 'drift'; this.car.assist = true; this.car.auto = true; this.begin(); this.update(0.001); this.render(); } finally { this.busy = false; $('#wait').hidden = true; }
  }
  /** Back to the start line with a clean slate. */
  begin() {
    const p = PLACES[this.kind]; this.best = load(p.best); this.put(Math.round((track.start - p.back) / track.ds), p.lane); this.skids.clear(); this.smoke.clear(); this.held = {}; this.look.yaw = this.look.pitch = 0; Object.assign(this, { lap: null, last: null, ok: true, cp: 0, bestAt: null, now: [], px: null, moved: 0, run: null, top: 0, marks: {}, pts: 0, chain: 0, grace: 0, total: 0, lastDrift: null, clipAt: {} }); sim.top = 0; this.say(''); this.labels(); $('#help').classList.remove('gone'); $('#help h2').textContent = p.help; for (const b of document.querySelectorAll('#where button')) b.setAttribute('aria-pressed', b.dataset.k === this.kind); this.setView(this.view);
  }
  async setTime(k) {
    if (!this.busy && !this.skies?.[k]) { this.say('Loading the sky', 9); await new Promise((r) => setTimeout(r, 40)); } const sky = await loadSky(k, this.renderer); if (!this.on) return; if (!(this.skies ||= {})[k]) { this.skies[k] = 1; this.say(''); } const T = TIMES[k], { scene, sun } = this; this.time = k; this.sky = sky; const el = Math.max(sky.el, 0.14); this.sunDir = V(Math.cos(sky.el) * Math.cos(sky.az), Math.sin(sky.el), Math.cos(sky.el) * Math.sin(sky.az)).applyAxisAngle(Y, -(T.az - sky.az)); this.turn = -(T.az - sky.az); this.sunLit = this.sunDir.clone().setY(0).normalize().multiplyScalar(Math.cos(el)).setY(Math.sin(el));
    scene.background = sky.tex; scene.environment = sky.env; scene.backgroundIntensity = T.back; scene.fog.color.set(T.fog[0]); scene.fog.near = T.fog[1]; scene.fog.far = T.fog[2]; sun.color.set(T.sun[0]); sun.intensity = T.sun[1]; this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.hemi[2] * (this.kind === 'drift' && k !== 'day' ? 2.2 : 1); G.lamp.value = T.lamp * (this.kind === 'drift' ? 0.8 : 1); this.lamp.shadow.autoUpdate = T.lamp > 1; if (T.lamp <= 1) this.lamp.intensity = 0; /* stays in the scene: removing a light would make every material be rebuilt */ this.place.setTime(T, this.sunLit, this.hemi.color); this.post.grade(this.fx ? k : 'plain'); this.ambient(); for (const b of document.querySelectorAll('#when button')) b.setAttribute('aria-pressed', b.dataset.k === k); this.touch();
  }
  ambient() { this.scene.environmentIntensity = TIMES[this.time || 'day'].env * this.envK; }
  setWet(v) { this.wet = v; this.car.wet = v; $('#gwet').setAttribute('aria-pressed', v); this.effects(this.fx); }
  effects(v) { this.fx = v; if (this.time) this.post.grade(v ? this.time : 'plain'); G.wet.value = this.wet && v ? 1 : 0; $('#gfx').setAttribute('aria-pressed', v); this.touch(); }
  render() {
    const { renderer: r, scene, cam } = this, size = r.getDrawingBufferSize(this.sz ||= new THREE.Vector2()); if (G.wet.value > 0) this.mirror.render(r, scene, cam, size.x, size.y);
    this.post.render(scene, cam, { plain: !this.fx, sun: this.sunNow, speed: !this.fx || this.calm || this.view === 2 ? 0 : clamp((this.car.speed - 28) / 60), time: performance.now() / 1000 });
  }
  async enter() {
    this.on = true; this.rig.visible = true; const { scene } = this; this.keep = { bg: scene.background, fog: scene.fog.color.clone(), env: scene.environment, near: this.cam.near, far: this.cam.far }; for (const p of this.parts) if (['body', 'aero', 'glass', 'wheels'].includes(p.sys)) for (const m of p.meshes) m.layers.enable(2);
    Object.assign(this.sun.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2 }); this.sun.shadow.camera.updateProjectionMatrix(); this.sun.shadow.radius = 5; this.cam.far = 3200; this.dead = 0; this.car.off = true; this.sound.kind = 'none'; await this.go(this.kind); if (!this.on) return;
    sim.oil = Math.max(sim.oil, 72); try { await initAudio(); } catch (e) { console.error('Sound unavailable', e); } 
  }
  /** K: the starter turns for as long as in the recording, then the engine pulls. Pressed again, it cuts out and the car rolls. */
  engine() {
    if (!this.on || this.busy) return; const c = this.car; if (!c.off || this.dead > 0) { c.off = true; this.dead = 0; c.drs = false; this.sound.stop(); } else { this.dead = 1.2; this.sound.start(); } this.labels();
  }
  /** Everything stands still behind the menu; the picture is only redrawn when a setting changes. */
  pause(v) {
    if (!this.on || this.busy || !!this.paused === v) return; this.paused = v; this.held = {}; hush(v); const d = $('#pause'); if (v) d.showModal(); else { if (d.open) d.close(); document.activeElement?.blur(); } this.touch();
  }
  /** The Start button of a controller opens and closes the menu. */
  padMenu() { const g = [...(navigator.getGamepads?.() || [])].find((q) => q?.connected && q.mapping === 'standard'), v = !!g?.buttons[9]?.pressed; if (v && !this.pad[9]) this.pause(!this.paused); this.pad[9] = v; }
  exit() {
    this.pause(false);
    this.on = false; this.rig.visible = false; if (this.world) this.world.visible = false; this.sound.stop(); this.renderer.setRenderTarget(null); const { scene, keep: k } = this; scene.background = k.bg; scene.backgroundIntensity = 1; scene.fog.color.copy(k.fog); scene.environment = k.env; scene.environmentRotation.set(0, 0, 0); scene.backgroundRotation.set(0, 0, 0); this.sun.color.set('#fff'); this.sun.position.set(3.5, 11, 5); Object.assign(this.sun.shadow.camera, { left: -8.5, right: 8.5, top: 7, bottom: -7 }); this.sun.shadow.camera.updateProjectionMatrix(); this.sun.shadow.radius = 4; this.cam.near = k.near; this.cam.far = k.far; this.cam.up.set(0, 1, 0); this.cam.updateProjectionMatrix(); scene.add(this.smoke.o); this.smoke.clear(); this.smoke.m.uniforms.tint.value.set('#d5dade');
    this.carRoot.position.set(0, 0, 0); this.carRoot.rotation.set(0, 0, 0); for (const { p } of this.corners) p.outer.quaternion.identity(); Object.assign(sim, { rpm: 0, gear: 0, speed: 0, kmh: 0, vR: 0, throttle: 0, brake: 0, drsOpen: false, wheelAngle: 0, time: 0, top: 0, running: false, phase: 'off' });
  }
  put(i, d = 0) { i = track.wrap(i); this.car.reset(track.x[i] - track.tz[i] * d, track.z[i] + track.tx[i] * d, Math.atan2(-track.tz[i], track.tx[i])); this.cy = this.car.yaw; this.skids.last.fill(null); }
  rescue() { if (this.kind !== 'circuit') { this.begin(); return; } this.put(this.car.at.i); if (this.lap != null) { this.ok = false; } this.held = {}; }
  shift(d) { if (this.car.auto) { this.car.auto = false; this.labels(); } this.car.shift(d); }
  gearbox() { this.car.auto = !this.car.auto; if (this.car.auto && !this.car.gear) this.car.gear = 1; this.labels(); this.note(this.car.auto ? 'Automatic' : 'Manual: E up, Q down'); }
  assists() { this.car.assist = !this.car.assist; this.labels(); this.note($('#gassist').textContent + (this.car.assist ? ' on' : ' off')); }
  drs() { this.car.drs = !this.car.drs; this.labels(); this.note(this.car.drs ? 'DRS open' : 'DRS closed'); }
  /** Names what a key just changed, as the buttons are out of sight while driving. */
  note(s) { if (!this.paused) this.say(s, 1.2); }
  camera() { this.setView((this.view + 1) % CAMS.length); }
  setView(v) { this.view = v; this.labels(); this.cam.near = v === 2 ? 0.08 : 0.3; this.fov = 0; this.onView?.(v === 2); }
  labels() { const c = this.car, stopped = c.off && !(this.dead > 0); $('#gstart').hidden = !stopped; $('#geng').setAttribute('aria-pressed', !stopped); const t = (q, s) => { $(q + ' span').textContent = s; }; t('#gcam', CAMS[this.view]); t('#gbox', c.auto ? 'Automatic' : 'Manual'); t('#gassist', this.kind === 'drift' ? 'Spin guard' : 'Assists'); t('#greset', this.kind === 'circuit' ? 'Back to track' : 'Start again'); $('#gassist').setAttribute('aria-pressed', c.assist); $('#gdrs').setAttribute('aria-pressed', c.drs); this.touch(); }
  say(s, t = 2.2) { const m = $('#msg'); m.textContent = s; m.hidden = !s; this.msgT = t; }
  input(dt) {
    const h = this.held, o = { steer: 0, throttle: h.up ? 1 : 0, brake: h.down ? 1 : 0, hand: h.hand ? 1 : 0, dead: this.dead > 0 }, k = (h.left ? 1 : 0) - (h.right ? 1 : 0);
    this.st += clamp(k - this.st, -dt * (k && k * this.st >= 0 ? 4.2 : 7.5), dt * (k && k * this.st >= 0 ? 4.2 : 7.5)); o.steer = this.st; // keys are eased in, like hands on a wheel
    const g = [...(navigator.getGamepads?.() || [])].find((q) => q?.connected && q.mapping === 'standard'); if (g) { const a = Math.abs(g.axes[0]) > 0.07 ? -Math.sign(g.axes[0]) * ((Math.abs(g.axes[0]) - 0.07) / 0.93) ** 1.5 : 0, b = (i) => g.buttons[i]?.value || 0, tap = (i, f) => { const v = b(i) > 0.5; if (v && !this.pad[i]) f(); this.pad[i] = v; }; if (a) o.steer = a; o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand = Math.max(o.hand, b(0)); tap(5, () => this.shift(1)); tap(4, () => this.shift(-1)); tap(3, () => this.camera()); tap(8, () => this.rescue()); tap(2, () => this.drs()); tap(12, () => this.engine()); }
    if (this.car.off) { if (o.throttle > 0.5 && this.dead <= 0) this.say('Press K to start the engine', 0.6); o.dead = true; o.throttle = 0; } return this.pilot ? this.pilot(o, this.car) : o;
  }
  update(dt) {
    const { car, world, carRoot, cam } = this; if (this.dead > 0 && (this.dead -= dt) <= 0) { this.car.off = false; this.labels(); } const inp = this.input(dt); warm(dt, car.thr * (car.rpm / 9000)); car.idle = sim.idle; car.cut = sim.limit; car.step(dt, inp); if (car.drs && car.brk > 0.15) { car.drs = false; this.labels(); }
    const sp = car.speed, kmh = car.kmh; this.sound.update(dt, car); if (this.sound.kind === 'start' && this.sound.c) car.rpm = curve('start', this.sound.c.t);
    // ---- what the rest of the site reads: dials, pedals, wing, lamps
    sim.running = !car.off; sim.rpm = car.rpm; sim.gear = car.gear < 0 ? 'R' : car.gear; sim.mode = 'neutral'; sim.speed = sp; sim.kmh = kmh; sim.throttle = car.thr; sim.brake = car.brk; sim.drsOpen = car.drs; sim.drs += ((car.drs ? 1 : 0) - sim.drs) * (1 - Math.exp(-7 * dt)); sim.wheelAngle = car.steer * 7.5; sim.time = this.lap || 0; sim.top = Math.max(sim.top || 0, kmh);
    const turn = (w) => clamp(w, -34, 34) * dt; sim.wheelF += turn((car.w[0] + car.w[1]) / 2); sim.wheelR += turn((car.w[2] + car.w[3]) / 2);
    // ---- the world moves the other way
    const cs = Math.cos(car.yaw), sn = Math.sin(car.yaw), toCar = (x, z) => [(x - car.x) * cs - (z - car.z) * sn, (x - car.x) * sn + (z - car.z) * cs]; world.rotation.y = -car.yaw; const o = toCar(0, 0); world.position.set(o[0], 0, o[1]);
    this.scene.backgroundRotation.set(0, this.turn - car.yaw, 0); this.scene.environmentRotation.set(0, this.turn - car.yaw, 0); this.sun.position.copy(this.sunLit).applyAxisAngle(Y, -car.yaw).multiplyScalar(13); this.sun.target.position.set(0, 0, 0); (this.sunNow ||= V()).copy(this.sunDir).applyAxisAngle(Y, -car.yaw); this.place.tick(dt, car.at.i * track.ds, sp);
    { // the closest lamp shines on the car and gives it a second, moving shadow
      const T = TIMES[this.time], hs = this.place.heads; let b = null, e = 1e9; if (T.lamp > 1) { const near = this.kind === 'drift' ? hs : [0, 1].map((q) => hs[Math.min(hs.length - 1, Math.floor(car.at.s / 48) + q)]); for (const h of near) { const d = (h[0].x - car.x) ** 2 + (h[0].z - car.z) ** 2; if (d < e) { e = d; b = h[0]; } } } if (b) { const [lx, lz] = toCar(b.x, b.z); this.lamp.position.set(lx, b.y, lz); this.lamp.target.position.set(0, 0, 0); if (this.kind === 'drift') { this.lamp.distance = 0; this.lamp.angle = 0.5; this.lamp.intensity = 260 * clamp(1.5 - Math.sqrt(e) / 110, 0.35, 1); } else { this.lamp.distance = 46; this.lamp.angle = 1.15; this.lamp.intensity = 210 * Math.exp(-e / 260); } }
      const on = this.lit() ? { day: 0, sunset: 0.35, night: 1 }[this.time] : 0; this.front.intensity = 1500 * on; this.beams.uniforms.k.value = 0.13 * on; }
    // ---- body lean; bumps from kerbs and grass
    const rough = car.surf.reduce((n, s) => n + (s.name === 'road' ? 0 : s.name === 'kerb' ? 0.7 : 1) * 0.25, 0), jolt = this.calm ? 0 : Math.min(1, sp / 25) * rough * 0.006 + (sp > 1 ? 0.0004 * Math.min(1, sp / 60) : 0), rnd = () => (Math.random() - 0.5) * 2; this.shake = (this.shake || 0) * Math.exp(-7 * dt) + (car.hit > 1 ? Math.min(0.09, car.hit * 0.008) : 0); if (this.calm) this.shake = 0;
    carRoot.rotation.set(car.rollA, 0, car.pitch + jolt * rnd() * 0.25); carRoot.position.set(0, jolt * rnd() * 0.5 - Math.min(0.012, sp * sp * 1.9e-6), 0); carRoot.updateMatrix();
    const inv = this.inv ||= new THREE.Quaternion(), yq = this.yq ||= new THREE.Quaternion(), p = this.tv ||= V(); inv.copy(carRoot.quaternion).invert();
    for (const { p: part, f, c } of this.corners) { yq.setFromAxisAngle(Y, f ? car.steer : car.steerR); p.copy(part.pivot).sub(c).applyQuaternion(yq).add(c).sub(carRoot.position).applyQuaternion(inv); part.outer.position.copy(p); part.outer.quaternion.copy(inv).multiply(yq); }
    // ---- tyre marks, smoke, dust and tyre noise
    const ax = [[CAR.a - 0.2915, -0.765], [CAR.a - 0.2915, 0.765], [-CAR.b - 0.2915, -0.765], [-CAR.b - 0.2915, 0.765]]; let squeal = 0, em = 0, dust = 0; const src = [];
    ax.forEach(([x, z], i) => { const S = car.surf[i], q = car.slip[i], wx = car.x + x * cs + z * sn, wz = car.z - x * sn + z * cs, road = S.name === 'road' || S.name === 'kerb', dir = car.yaw + (i < 2 ? car.steer : 0); this.skids.mark(i, wx, wz, Math.sin(dir), Math.cos(dir), road ? clamp(q * 0.9, 0, 0.62) : 0, i < 2 ? 0.12 : 0.15); if (road) { const a = clamp((q - 0.12) * 1.5); squeal = Math.max(squeal, clamp(q * 1.5 + (Math.hypot(car.v, 0) > 1.5 ? 0.12 : 0))); if (a > 0.05 && !(this.wet && this.kind !== 'drift')) { em += a; src.push([wx, wz, a, 0]); } } else if (sp > 4) { const a = clamp(sp / 30) * (S.name === 'gravel' ? 1 : 0.35); dust += a; src.push([wx, wz, a, 1]); } });
    const all = em + dust; this.smoke.m.uniforms.tint.value.lerp(this.tint ||= new THREE.Color(), 0.2); this.tint.set(dust > em ? '#b8a684' : '#dfe3e5').multiplyScalar(TIMES[this.time].smoke * (this.kind === 'drift' ? 1.15 : 1)); this.smoke.update(dt, all > 0 ? Math.min(1.25, all * 0.55) : 0, (P, Q, k) => { let r = Math.random() * all, s = src[0]; for (const q of src) { if ((r -= q[2]) <= 0) { s = q; break; } } const R = Math.random; P[k] = s[0] + (R() - 0.5) * 0.35; P[k + 1] = 0.08 + R() * 0.15; P[k + 2] = s[1] + (R() - 0.5) * 0.35; const vx = car.u * cs + car.v * sn, vz = -car.u * sn + car.v * cs; Q[k] = vx * 0.22 + (R() - 0.5) * 1.6; Q[k + 1] = 0.35 + R() * 0.9; Q[k + 2] = vz * 0.22 + (R() - 0.5) * 1.6; });
    send({ slip: squeal * clamp(sp / 5 + em), road: Math.min(1.25, sp / 60), rough: rough * clamp(sp / 18) * 0.7, ...(car.hit > 1 ? { hit: clamp(car.hit / 9, 0.15, 1) } : {}) });
    this.lapClock(dt); this.cameras(dt); this.hud(dt, kmh);
  }
  /** Lap times on the circuit, sprint times on the straight, points in the arena. */
  lapClock(dt) {
    if (this.kind === 'speed') return this.sprint(dt); if (this.kind === 'drift') return this.score(dt);
    const c = this.car, L = track.L, q = (c.at.s - track.start + L) % L; if (this.lap != null) { this.lap += dt; const i = Math.floor(q / 20); if (this.now[i] === undefined) this.now[i] = this.lap; if (this.cp === 0 && q > L * 0.3 && q < L * 0.5) this.cp = 1; if (this.cp === 1 && q > L * 0.65 && q < L * 0.85) this.cp = 2; }
    if (this.ok && c.surf.every((s) => s.name === 'grass' || s.name === 'gravel') && this.lap != null) { this.ok = false; this.say('Off the track: this lap will not count'); }
    if (this.px != null && this.px > L - 80 && q < 80 && c.u > 0) { if (this.lap != null && this.cp === 2) { this.laps++; this.last = this.lap; const good = this.ok && (this.best == null || this.lap < this.best); if (good) { this.best = this.lap; this.bestAt = this.now; keep('gt3rs-best-lap', this.lap.toFixed(3)); } this.say(`${good ? 'Best lap' : this.ok ? 'Lap' : 'Lap (not counted)'} ${clock(this.lap)}`, 4); } this.lap = 0; this.now = []; this.cp = 0; this.ok = true; }
    this.px = q; const dir = Math.cos(c.yaw) * track.tx[c.at.i] - Math.sin(c.yaw) * track.tz[c.at.i]; this.wrong = dir < -0.3 && c.u > 6 ? (this.wrong || 0) + dt : 0; if (this.wrong > 1.2) { this.say('Wrong way', 0.6); }
  }
  sprint(dt) {
    const c = this.car, v = c.kmh; if (v < 1) { if (this.run !== 0) { this.run = 0; this.from = c.at.s; } } else if (this.run != null) { this.run += dt; for (const q of [100, 200, 250, 290]) if (v >= q && !this.marks[q]) { this.marks[q] = this.run; if (q > 100) this.say(`0 to ${q} km/h in ${this.run.toFixed(1)} s`, 2.5); } }
    if (v < 1) this.marks = this.top > 60 ? this.marks : {}; this.top = Math.max(this.top, v); if (this.top > (this.best || 0) && v < this.top - 1.5 && this.top > 60) { this.best = this.top; keep('gt3rs-best-speed', this.top.toFixed(1)); this.say(`New top speed: ${Math.round(this.top)} km/h`, 3); }
  }
  score(dt) {
    const c = this.car, sp = c.speed, a = (Math.abs(Math.atan2(c.v, Math.max(0.5, c.u))) * 180) / Math.PI, good = sp > 6 && a > 12 && a < 100 && c.u > -1; this.angle = good ? a : 0;
    if (c.hit > 1.5 && this.pts > 0) { this.pts = this.chain = this.grace = 0; this.say('Hit the wall: drift lost', 2); }
    if (good) { this.chain += dt; this.grace = 0.9; this.pts += a * sp * dt * 0.35; this.place.clips.forEach((p, i) => { if (Math.hypot(p.x - c.x, p.z - c.z) < 3.2 && !(this.clipAt[i] > performance.now())) { this.clipAt[i] = performance.now() + 5000; this.pts += 250; this.say('Clipping point +250', 1.2); } }); }
    else if (this.pts > 0 && (this.grace -= dt) <= 0) { const n = Math.round(this.pts * this.mult()); this.total += n; this.lastDrift = n; if (n > (this.best || 0)) { this.best = n; keep('gt3rs-best-drift', n); this.say(`Best drift: ${n.toLocaleString('en')} points`, 3); } else if (n > 300) this.say(`Drift: ${n.toLocaleString('en')} points`, 2); this.pts = this.chain = 0; }
  }
  mult() { return Math.min(5, 1 + Math.floor(this.chain / 2.5)); }
  cameras(dt) {
    const { car, cam, look: l } = this, k = (r) => 1 - Math.exp(-r * dt), sp = car.speed; l.t += dt; if (!l.drag && l.t > 1.2 && sp > 2) { l.yaw += (0 - wrapA(l.yaw)) * k(3); l.pitch -= l.pitch * k(3); }
    const slide = sp > 4 && car.u > 0 ? clamp(Math.atan2(-car.v, car.u), -0.7, 0.7) : 0; this.cy += wrapA(car.yaw + slide * (this.kind === 'drift' ? 0.8 : 0.45) - this.cy) * k(this.kind === 'drift' ? 5 : 7); const rel = wrapA(this.cy - car.yaw) + l.yaw + (this.held.back ? Math.PI : 0), sh = this.shake + (this.calm ? 0 : Math.max(0, sp - 45) * 0.00006), j = () => (Math.random() - 0.5) * 2 * sh; this.pull = (this.pull || 0) + (clamp(car.ax / 10, -1, 1) - (this.pull || 0)) * k(4);
    let fov; cam.up.set(0, 1, 0);
    if (this.view < 2) { const d = (this.view ? 4.7 : 6.0) + this.pull * 0.35, h = (this.view ? 1.25 : 1.75) + Math.sin(l.pitch) * d; const c = Math.cos(l.pitch), t = innerWidth < innerHeight ? 1.35 : 1; cam.position.set(-d * t * c * Math.cos(rel) - 0.25, Math.max(0.35, h * t + j()), d * t * c * Math.sin(rel) + j()); cam.lookAt(0.7, 0.82 + j() * 0.5, 0); fov = 46 + 15 * clamp(sp / 80); }
    else { const cab = this.view === 2, p = cab ? V(-0.1, 1.06, -0.345) : V(1.02, 1.04, 0), a = rel * 1 + (cab ? car.steer * 0.35 : 0), t = V(Math.cos(a), cab ? -0.1 - l.pitch * 0.5 : -0.09, -Math.sin(a)); if (cab) p.x -= this.pull * 0.02; this.carRoot.updateMatrixWorld(); p.y += j() * 0.6; cam.position.copy(p).applyMatrix4(this.carRoot.matrixWorld); t.add(p).applyMatrix4(this.carRoot.matrixWorld); cam.up.set(0, 1, 0).applyQuaternion(this.carRoot.quaternion); cam.lookAt(t); fov = cab ? 64 : 58 + 10 * clamp(sp / 80); }
    this.fov = this.fov ? this.fov + (fov - this.fov) * k(5) : fov; if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
  hud(dt, kmh) {
    const c = this.car, t = (q, s) => { const e = (this.els ||= {})[q] ||= $(q); if (e.textContent !== s) e.textContent = s; }; let big, rows, d = ''; const sec = (q) => (this.marks[q] ? `${this.marks[q].toFixed(1)} s` : '–');
    if (this.kind === 'speed') { big = `${Math.round(this.top)} km/h`; const next = [100, 200, 290].find((q) => !this.marks[q]) || 290; rows = [...[100, 200, 290].filter((q) => q <= next).map((q) => [`0 to ${q} km/h`, sec(q)]), ['Best top speed', this.best ? `${Math.round(this.best)} km/h` : '–'], ['Straight left', `${Math.max(0, (8250 - c.at.s) / 1000).toFixed(1)} km`]]; }
    else if (this.kind === 'drift') { big = Math.round(this.pts * (this.pts ? this.mult() : 1)).toLocaleString('en'); if (this.pts) d = `${Math.round(this.angle)}° ×${this.mult()}`; rows = [['Last drift', this.lastDrift?.toLocaleString('en') ?? '–'], ['Best drift', this.best?.toLocaleString('en') ?? '–'], ['Total', this.total.toLocaleString('en')]]; }
    else { big = this.lap == null ? '0:00.00' : clock(this.lap); rows = [['Last lap', clock(this.last)], ['Best lap', clock(this.best)]]; if (this.bestAt && this.lap != null) { const i = this.now.length - 1, b = this.bestAt[i]; if (b !== undefined && i > 0) { const e = this.now[i] - b; d = (e >= 0 ? '+' : '−') + Math.abs(e).toFixed(2); $('#ldelta').dataset.s = e >= 0 ? 'slow' : 'fast'; } } }
    if (this.kind === 'drift') $('#ldelta').dataset.s = 'fast'; t('#lnow', big); t('#ldelta', d); $('#lnow').classList.toggle('bad', !this.ok); const h = rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); if (h !== this.rowsNow) $('#lrows').innerHTML = this.rowsNow = h;
    this.dot?.setAttribute('cx', c.x); this.dot?.setAttribute('cy', c.z); if (this.msgT > 0 && (this.msgT -= dt) <= 0) this.say(''); if (c.denied > 0.95) this.say(c.why === 'low' ? 'Too slow for that gear' : 'Revs too high for that gear', 1); if (c.launch) this.say('Launch control: let go of the brake', 0.3); if (kmh > 30) { this.moved += dt; if (this.moved > 4) $('#help').classList.add('gone'); }
    $('#gup').hidden = $('#gdn').hidden = c.auto; $('#gdrs').disabled = c.off;
  }
}
