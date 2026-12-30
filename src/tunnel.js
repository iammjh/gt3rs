// A road tunnel. The car stays where it is and the tunnel moves, so every camera keeps working.
import * as THREE from 'three';
const STEP = 8, LEN = 288, SPAN = 95;
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const grain = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,215'},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } };
export class Tunnel {
  constructor(scene) {
    this.o = new THREE.Group(); this.o.visible = false; this.color = new THREE.Color('#1b1611'); this.d = 0; this.x = SPAN; this.on = false;
    // u runs along the tunnel, v from one kerb over the crown to the other
    const wall = canvas(512, 1024, (g) => {
      const q = g.createLinearGradient(0, 0, 0, 1024); [[0, '#4a4034'], [0.13, '#7d6d58'], [0.3, '#5a4d3e'], [0.42, '#7a6242'], [0.5, '#5b4a35'], [0.58, '#7a6242'], [0.7, '#5a4d3e'], [0.87, '#7d6d58'], [1, '#4a4034']].forEach(([p, c]) => q.addColorStop(p, c)); g.fillStyle = q; g.fillRect(0, 0, 512, 1024); grain(g, 512, 1024, 9000, 0.12);
      g.fillStyle = '#0006'; g.fillRect(0, 0, 5, 1024); g.fillRect(256, 0, 3, 1024); for (const y of [215, 805]) g.fillRect(0, y, 512, 4); g.fillStyle = '#d9b54a'; for (const y of [58, 960]) g.fillRect(0, y, 512, 7);
      for (const y of [404, 620]) { const r = g.createRadialGradient(256, y, 10, 256, y, 210); r.addColorStop(0, '#ffce7ab0'); r.addColorStop(1, '#ffce7a00'); g.fillStyle = r; g.fillRect(0, y - 210, 512, 420); g.fillStyle = '#fff3d6'; g.fillRect(130, y - 11, 252, 22); }
    }); wall.repeat.set(LEN / STEP, 1);
    const road = canvas(512, 512, (g) => { g.fillStyle = '#2b2824'; g.fillRect(0, 0, 512, 512); grain(g, 512, 512, 12000, 0.13); const r = g.createLinearGradient(0, 0, 0, 512); r.addColorStop(0, '#0008'); r.addColorStop(0.3, '#ffc97a1c'); r.addColorStop(0.7, '#ffc97a1c'); r.addColorStop(1, '#0008'); g.fillStyle = r; g.fillRect(0, 0, 512, 512); g.fillStyle = '#d8d2c4'; g.fillRect(0, 40, 512, 8); g.fillRect(0, 464, 512, 8); g.fillRect(60, 352, 230, 7); }); road.repeat.set(LEN / STEP, 1);
    const R = 5.6, cy = 0.9, a0 = Math.asin(cy / R), n = 48, pos = [], uv = [], idx = []; for (let i = 0; i <= n; i++) { const a = -a0 + ((Math.PI + 2 * a0) * i) / n; for (const e of [0, 1]) { pos.push((e - 0.5) * LEN, cy + Math.sin(a) * R, Math.cos(a) * R); uv.push(e, i / n); } if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.o.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: wall, side: THREE.DoubleSide })));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(LEN, R * 2), new THREE.MeshBasicMaterial({ map: road })); f.rotation.x = -Math.PI / 2; f.position.y = -0.012; this.o.add(f); scene.add(this.o);
  }
  set(on) { this.on = this.o.visible = on; this.x = SPAN; }
  /** Moves the tunnel. x is where a camera standing at the kerb is, measured from the car. */
  update(dt, speed) { this.d += speed * dt; this.o.position.x = -(this.d % STEP); this.x -= speed * dt; if (this.x < -SPAN) this.x += SPAN * 2; return 1 + 0.1 * Math.cos((this.d / STEP) * 6.2832); }
}
