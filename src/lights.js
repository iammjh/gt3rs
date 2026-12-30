// Lamps: which parts glow, the halo around them and the light they throw on the floor.
import * as THREE from 'three';
import { mats } from './materials.js';
import { parts, carRoot } from './registry.js';

const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.12, '#ffffffb0'); q.addColorStop(0.4, '#ffffff30'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const add = { map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0, fog: false };
const named = (n) => parts.find((p) => p.name === n);
export class Lights {
  constructor(scene) {
    const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#ffffffc0'); q.addColorStop(0.5, '#ffffff50'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.on = true; this.k = 0; this.b = 0; this.h = []; this.pool = [];
    const halo = (part, pos, size, color, dir, gain, brake) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, color, depthTest: false })); s.scale.set(size[0], size[1], 1); s.position.set(...pos).sub(part.pivot); part.inner.add(s); this.h.push({ s, part, dir: new THREE.Vector3(...dir).normalize(), gain, brake }); };
    for (const s of [-1, 1]) halo(named(`Headlamp lens, ${s < 0 ? 'left' : 'right'}`), [1.7, 0.737, 0.7 * s], [0.62, 0.62], '#dbe9ff', [1, 0.1, 0.18 * s], 0.85);
    const bar = named('Rear light bar'); for (const [z, w] of [[-0.62, 0.7], [0.62, 0.7], [0, 1.9]]) halo(bar, [z ? -2.08 : -2.19, 0.81, z], [w, z ? 0.42 : 0.26], '#ff1408', [-1, 0.1, z * 0.4], z ? 0.5 : 0.35, 0.45);
    halo(named('High brake light'), [-1.92, 1.02, 0], [0.4, 0.2], '#ff1408', [-1, 0.1, 0], 0, 0.7);
    const pool = (x, z, w, d, color, gain, brake) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ ...add, map: soft, color })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); scene.add(m); this.pool.push({ m, gain, brake }); };
    for (const s of [-1, 1]) pool(5.2, 0.85 * s, 6.6, 2.6, '#cfe0ff', 0.3, 0);
    pool(-3.0, 0, 2.2, 3.0, '#ff1a0a', 0.16, 0.2);
  }
  /** night: 0 in the bright workshop, 1 when driving. brake: 0..1. Returns true while something changes. */
  update(dt, night, brake, cam) {
    const k0 = this.k, b0 = this.b; this.k += Math.sign(+this.on - this.k) * Math.min(Math.abs(+this.on - this.k), dt * 6); this.b = this.on || brake > 0.02 ? brake : 0;
    const k = this.k, b = this.b;
    mats.drl.emissiveIntensity = k * (2.2 + night * 2); mats.beam.emissiveIntensity = k * (1.6 + night * 2.4); mats.strip.emissiveIntensity = k * (0.5 + night * 0.7);
    mats.tail.emissiveIntensity = 0.04 + k * (0.75 + night * 0.35) + b * 0.9; mats.stop.emissiveIntensity = b * 2;
    const v = new THREE.Vector3(), closed = carRoot.rotation.y;
    for (const { s, part, dir, gain, brake: bg = 0 } of this.h) { s.getWorldPosition(v); const f = Math.max(0, v.subVectors(cam.position, v).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -closed).dot(dir)); s.material.opacity = (gain * k + bg * b) * (0.12 + 0.88 * night) * f * f; s.visible = part.outer.visible && part.meshes[0].material === part.meshes[0].userData.base && s.material.opacity > 0.004; }
    for (const { m, gain, brake: bg } of this.pool) { m.material.opacity = night * (gain * k + bg * b); m.visible = m.material.opacity > 0.004; }
    return k0 !== this.k || Math.abs(b0 - this.b) > 0.001;
  }
}
