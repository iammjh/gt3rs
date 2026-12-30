import * as THREE from 'three';
const N = 620;
// cloud pattern, worked out once instead of for every pixel
const cloud = () => { const S = 128, d = new Uint8Array(S * S * 4), grid = (n) => { const g = Array.from({ length: n * n }, Math.random); return (x, y) => { const u = (x / S) * n, v = (y / S) * n, i = u | 0, j = v | 0, e = (t) => t * t * (3 - 2 * t), f = e(u - i), h = e(v - j), q = (a, b) => g[(b % n) * n + (a % n)]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - h) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * h; }; }, a = grid(8), b = grid(18), c = grid(40); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d.fill((a(x, y) * 0.55 + b(x, y) * 0.3 + c(x, y) * 0.15) * 255, (y * S + x) * 4, (y * S + x) * 4 + 4); const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
export class Smoke {
  constructor(scene) {
    const g = (this.g = new THREE.BufferGeometry());
    this.p = new Float32Array(N * 3); this.a = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.life = new Float32Array(N).fill(9); this.max = new Float32Array(N).fill(1); this.i = 0; this.acc = 0; this.live = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('data', new THREE.BufferAttribute(this.a, 3)); // size, alpha, seed
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, tint: { value: new THREE.Color('#d5dade') }, map: { value: cloud() } },
      vertexShader: `attribute vec3 data; varying float vA; varying float vS; varying float vY; uniform float h;
        void main(){ vA=data.y; vS=data.z; vY=position.y; vec4 m=modelViewMatrix*vec4(position.x,max(position.y,data.x*.3),position.z,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(520., data.x*h/-m.z); }`,
      fragmentShader: `varying float vA; varying float vS; varying float vY; uniform vec3 tint; uniform sampler2D map;
        void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; if(r>1.) discard; float c=cos(vS*6.3),s=sin(vS*6.3); vec2 k=mat2(c,-s,s,c)*q*3.4+vS*40.;
          float d=texture2D(map,k*.125).r; float a=smoothstep(1.,.15,r+(.5-d)*.75)*vA;
          float light=.62+.38*smoothstep(.5,-.5,q.y+(d-.5)*.6); gl_FragColor=vec4(tint*light,a);
          #include <colorspace_fragment>
        }`,
    });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 5; scene.add(this.o);
  }
  clear() { this.life.fill(9); this.a.fill(0); this.live = this.acc = 0; this.g.attributes.data.needsUpdate = true; }
  /** emit(p, v, k): optional, places a new puff somewhere other than behind the parked car. */
  update(dt, rate, emit) {
    this.acc += rate * 150 * dt;
    while (this.acc > 1) {
      this.acc--; const i = this.i++ % N, s = Math.random() < 0.5 ? -1 : 1, r = Math.random;
      this.p.set([-1.35 - r() * 0.3, 0.06 + r() * 0.22, s * (0.765 + (r() - 0.5) * 0.3)], i * 3);
      this.v.set([-1.6 - r() * 2.4, 0.25 + r() * 0.9, s * (0.1 + r() * 0.9)], i * 3); emit?.(this.p, this.v, i * 3);
      this.life[i] = 0; this.max[i] = 2.6 + r() * 2.8; this.a[i * 3 + 2] = r();
    }
    this.live = 0;
    for (let i = 0; i < N; i++) {
      const t = (this.life[i] += dt) / this.max[i];
      if (t >= 1) { this.a[i * 3 + 1] = 0; continue; }
      this.live++;
      const k = Math.exp(-1.25 * dt);
      for (let j = 0; j < 3; j++) { this.v[i * 3 + j] *= k; this.p[i * 3 + j] += this.v[i * 3 + j] * dt; }
      this.v[i * 3 + 1] += 0.32 * dt; this.v[i * 3] += 0.25 * dt;
      this.a[i * 3] = 0.3 + 2.0 * Math.pow(t, 0.6); this.a[i * 3 + 1] = Math.min(1, t * 14) * Math.pow(1 - t, 1.6) * 0.27;
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.data.needsUpdate = true;
  }
}
/** Tapered flame along -x: soft at the edge and tip, wobbling more the further it is from the pipe. */
const flame = (r, l) => { const g = new THREE.CylinderGeometry(1, 1, l, 24, 18, true).rotateZ(Math.PI / 2).translate(-l / 2, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, -p.getX(i) / l)), w = r * (0.62 + 1.1 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5)) * Math.pow(1 - t, 0.75) + 1e-4; p.setY(i, p.getY(i) * w); p.setZ(i, p.getZ(i) * w); } g.computeVertexNormals(); return g; };
export class Flames {
  constructor(root) {
    this.t = 0; this.len = 0.1; this.big = 1; this.g = new THREE.Group(); this.g.visible = false; this.seed = { value: 0 }; this.fade = { value: 1 };
    const m = (c, o, l) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, o: { value: o }, l: { value: l }, seed: this.seed, fade: this.fade },
      vertexShader: `varying float t; varying float f; uniform float l; uniform float seed;
        void main(){ t=-position.x/l; vec3 p=position; p.y+=(sin(t*9.+seed)*.022+sin(t*17.+seed*2.3)*.012)*t; p.z+=sin(t*11.+seed*1.7)*.024*t; p.yz*=1.+.22*sin(t*23.+seed*3.1)*t;
          vec4 v=modelViewMatrix*vec4(p,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(-v.xyz))); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying float t; varying float f; uniform vec3 c; uniform float o; uniform float fade;
        void main(){ gl_FragColor=vec4(c,o*fade*smoothstep(.05,.95,f)*pow(max(0.,1.-t),1.1));
          #include <colorspace_fragment>
        }`,
    });
    for (const s of [-1, 1]) for (const [c, o, r, l] of [['#ff5a12', 0.75, 0.06, 0.62], ['#ffa63a', 0.9, 0.042, 0.44], ['#fff3d2', 1, 0.026, 0.26], ['#3f7bff', 0.7, 0.045, 0.13]]) {
      const f = new THREE.Mesh(flame(r, l), m(c, o, l)); f.position.set(-2.3, 0.34, 0.055 * s); f.renderOrder = 6; f.frustumCulled = false; this.g.add(f);
    }
    this.light = new THREE.PointLight('#ff8a3a', 0, 2.4); this.light.position.set(-2.85, 0.25, 0); root.add(this.g, this.light);
  }
  fire(big) { this.t = this.len = big ? 0.15 : 0.1; this.big = big ? 1.35 : 0.85; }
  update(dt) {
    this.t = Math.max(0, this.t - Math.max(0, dt)); const on = this.t > 0; this.g.visible = on; this.light.intensity = on ? 3.2 * this.big : 0;
    if (on) { this.seed.value = Math.random() * 60; this.fade.value = Math.min(1, (this.t / this.len) * 1.8 + 0.2); const k = this.big * (0.8 + Math.random() * 0.45), w = this.big * (0.85 + Math.random() * 0.3); this.g.children.forEach((f) => f.scale.set(k, w, w)); }
    return on;
  }
}
