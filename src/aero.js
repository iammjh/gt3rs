// Airflow picture: lines that follow the real shape of the body. An illustration, not a flow calculation.
import * as THREE from 'three';
import { parts, carRoot } from './registry.js';

const X0 = -4.2, X1 = 3.9, NX = 163, Z1 = 1.12, NZ = 45, Y1 = 1.4, NY = 36, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smax = (a, b, k) => { const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1); return b * (1 - h) + a * h + k * h * (1 - h); };
export class Airflow {
  constructor() { this.t = 0; this.on = false; this.o = null; this.sets = []; }
  /** Reads the outline of the body: height seen from above, half width seen from the side. */
  measure() {
    const top = new Float32Array(NX * NZ), side = new Float32Array(NX * NY), raster = (u0, v0, w0, u1, v1, w1, u2, v2, w2, F, NU, NV) => {
      const a = Math.max(0, Math.ceil(Math.min(u0, u1, u2))), b = Math.min(NU - 1, Math.floor(Math.max(u0, u1, u2))), c = Math.max(0, Math.ceil(Math.min(v0, v1, v2))), d = Math.min(NV - 1, Math.floor(Math.max(v0, v1, v2))), q = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2); if (Math.abs(q) < 1e-9) return;
      for (let v = c; v <= d; v++) for (let u = a; u <= b; u++) { const l = ((v1 - v2) * (u - u2) + (u2 - u1) * (v - v2)) / q, m = ((v2 - v0) * (u - u2) + (u0 - u2) * (v - v2)) / q; if (l < -0.01 || m < -0.01 || l + m > 1.01) continue; const w = l * w0 + m * w1 + (1 - l - m) * w2, i = v * NU + u; if (w > F[i]) F[i] = w; }
    };
    const U = (x) => ((x - X0) / (X1 - X0)) * (NX - 1), VZ = (z) => ((z + Z1) / (2 * Z1)) * (NZ - 1), VY = (y) => (y / Y1) * (NY - 1);
    for (const p of parts) if ((['body', 'aero', 'glass', 'wheels'].includes(p.sys)) && !/^Rear wing|^Swan|mirror/i.test(p.name)) for (const m of p.meshes) {
      const a = m.geometry.attributes.position, x = m.geometry.index, n = x ? x.count : a.count, P = p.pivot, off = m.position;
      for (let i = 0; i < n; i += 3) { const v = [0, 1, 2].map((k) => { const j = x ? x.getX(i + k) : i + k; return [a.getX(j) + P.x + off.x, a.getY(j) + P.y + off.y, a.getZ(j) + P.z + off.z]; }), [A, B, C] = v, uA = U(A[0]), uB = U(B[0]), uC = U(C[0]); raster(uA, VZ(A[2]), A[1], uB, VZ(B[2]), B[1], uC, VZ(C[2]), C[1], top, NX, NZ); raster(uA, VY(A[1]), Math.abs(A[2]), uB, VY(B[1]), Math.abs(B[2]), uC, VY(C[1]), Math.abs(C[2]), side, NX, NY); }
    }
    // air starts to rise ahead of the car and cannot drop as steeply behind it
    const dx = (X1 - X0) / (NX - 1), env = (F, NV, ahead, behind) => { for (let v = 0; v < NV; v++) { for (let u = NX - 2; u >= 0; u--) F[v * NX + u] = Math.max(F[v * NX + u], F[v * NX + u + 1] - behind * dx); for (let u = 1; u < NX; u++) F[v * NX + u] = Math.max(F[v * NX + u], F[v * NX + u - 1] - ahead * dx); } for (let r = 0; r < 3; r++) { const G = F.slice(); for (let v = 0; v < NV; v++) for (let u = 0; u < NX; u++) { let s = 0, c = 0; for (let k = -2; k <= 2; k++) for (let j = -1; j <= 1; j++) if (u + k >= 0 && u + k < NX && v + j >= 0 && v + j < NV) { s += G[(v + j) * NX + u + k]; c++; } F[v * NX + u] = s / c; } } };
    env(top, NZ, 0.75, 0.33); env(side, NY, 0.6, 0.22);
    const at = (F, NV, u, v) => { u = clamp(u, 0, NX - 1.001); v = clamp(v, 0, NV - 1.001); const i = u | 0, j = v | 0, f = u - i, g = v - j; return (F[j * NX + i] * (1 - f) + F[j * NX + i + 1] * f) * (1 - g) + (F[(j + 1) * NX + i] * (1 - f) + F[(j + 1) * NX + i + 1] * f) * g; };
    this.H = (x, z) => at(top, NZ, U(x), VZ(z)); this.S = (x, y) => at(side, NY, U(x), VY(y));
  }
  build(raised) {
    if (!this.H) this.measure();
    const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const lines = [], lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
    const wing = (x, y, z) => { if (Math.abs(z) > 0.86) return y; const push = (y > 1.27 ? 0.07 : -0.05) * bell(x, -2.08, 0.2), wash = x < -1.98 ? (raised ? 0.62 : 0.26) * (1 - Math.exp((x + 1.98) / 0.7)) : 0; return y + bell(y, 1.27, 0.2) * (push + wash); };
    const run = (f, r = 0.0085, N = 150) => { const p = []; for (let i = 0; i < N; i++) p.push(f(X1 - ((X1 - X0) * i) / (N - 1))); lines.push({ p, r }); };
    // over the car: one broad stream up the bonnet, over the roof and down to the wing
    const top = (x, z) => wing(x, smax(this.H(x, z) + 0.05, 0.6 - 0.1 * sm(2.2, 3.9, x), 0.16), z), pinch = (x) => 1 - 0.1 * sm(0.6, -1.6, x);
    for (const z of lin(-0.36, 0.36, 8)) run((x) => [x, top(x, z * pinch(x)), z * pinch(x)], 0.0105);
    // above the wing, and over each front wing and along the edge of the roof
    for (const z of lin(-0.6, 0.6, 5)) run((x) => [x, wing(x, smax(this.H(x, z) + 0.07, 1.4 - 0.2 * sm(0.6, 3.9, x), 0.1), z), z]);
    for (const s of [-1, 1]) for (const z0 of [0.56, 0.7]) run((x) => { const z = z0 - 0.1 * sm(1.0, 0.1, x) + 0.1 * sm(-0.7, -1.6, x); return [x, top(x, z), s * z]; });
    // along each side: round the front wheel, down the door and past the rear wing
    for (const s of [-1, 1]) for (const [y0, z0] of [[0.4, 0.6], [0.52, 0.66], [0.66, 0.7], [0.8, 0.74]]) run((x) => { const y = y0 + 0.07 * bell(x, 1.15, 0.55) * bell(y0, 0.5, 0.2) - 0.04 * bell(x, -0.1, 0.7) + 0.05 * sm(-1.7, -4, x); return [x, y, s * smax(this.S(x, y) + 0.03, z0, 0.12)]; });
    // under the car: one broad stream along the flat floor and out of the diffuser, and lines turned outwards behind the front wheels
    const low = (x) => 0.112 + (x < -2.12 ? 0.46 * (Math.hypot(x + 2.12, 0.35) - 0.35) : 0);
    for (const z of lin(0.03, 0.5, 8)) run((x) => [x, low(x), -z], 0.0105, 110);
    for (const [s, zs] of [[1, [0.3, 0.39, 0.48]], [-1, [0.585, 0.65]]]) zs.forEach((z0, i) => { const q = zs.length - 1 - i, zi = Math.min(z0, 0.56); run((x) => { const k = 0.74 - q * 0.13, out = sm(k, k - 0.3, x), z = zi + (0.8 - q * 0.05 - zi) * out, round = sm(-0.5, -0.95, x) * (1.06 + 0.05 * i - 0.8 + q * 0.05); return [x, 0.112 + 0.17 * sm(-0.55, -1.2, x) + 0.3 * sm(-1.5, -4.2, x), s * (z + round)]; }); });
    const pos = [], nor = [], info = [], rad = [], idx = []; let base = 0;
    lines.forEach(({ p, r }, li) => { const N = p.length, K = 8; let s = 0; const seed = (li * 0.618) % 1; for (let i = 0; i < N; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, z = (b[2] - a[2]) / l; if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]);
      const end = Math.min(1, i / 10, (N - 1 - i) / 18); let h = Math.hypot(x, y) || 1; const ux = -y / h, uy = x / h, wx = y * 0 - z * uy, wy = z * ux, wz = x * uy - y * ux;
      for (let k = 0; k < K; k++) { const c = Math.cos((k / K) * 6.2832), q = Math.sin((k / K) * 6.2832); pos.push(...p[i]); nor.push(ux * c + wx * q, uy * c + wy * q, wz * q); info.push(s, 0, seed, end); rad.push(r); if (i < N - 1) { const o = base + i * K, k1 = (k + 1) % K; idx.push(o + k, o + k1, o + K + k, o + k1, o + K + k1, o + K + k); } } } base += N * K; });
    // soft glow around both broad streams: sheets that fade towards their edges
    const sheet = (f) => { const N = 110, M = 15; for (let i = 0; i < N; i++) { const x = X1 - ((X1 - X0) * i) / (N - 1), end = Math.min(1, i / 16, (N - 1 - i) / 24); for (let k = 0; k < M; k++) { const u = (k / (M - 1)) * 2 - 1; pos.push(...f(x, u)); nor.push(0, 0, 0); info.push(0, 1, u, end); rad.push(0); if (i < N - 1 && k < M - 1) { const o = base + i * M + k; idx.push(o, o + 1, o + M, o + 1, o + M + 1, o + M); } } } base += N * M; };
    sheet((x, u) => [x, low(x) + 0.014, -0.265 - u * 0.4]); sheet((x, u) => { const z = u * 0.52 * pinch(x); return [x, top(x, z) - 0.004, z]; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('nor', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 4)); g.setAttribute('rad', new THREE.Float32BufferAttribute(rad, 1)); g.setIndex(idx);
    return g;
  }
  show(raised) {
    const g = (this.sets[+raised] ||= this.build(raised)); this.raised = raised; if (this.o) { this.o.geometry = g; return; }
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 }, night: { value: 0 }, px: { value: 0 } },
      // tubes never get thinner than about a pixel, so they do not break up at a distance
      vertexShader: 'attribute vec3 nor; attribute vec4 info; attribute float rad; uniform float px; varying vec4 I; varying float F; void main(){ I=info; vec4 c=modelViewMatrix*vec4(position,1.); vec3 n=normalMatrix*nor; F=n.y*.5+n.z*.5; c.xyz+=n*max(rad,-c.z*px); gl_Position=projectionMatrix*c; }',
      fragmentShader: `varying vec4 I; varying float F; uniform float t,k,night;
        void main(){ vec3 c; float a;
          if(I.y>.5){ c=mix(vec3(.05,.6,.7),vec3(.1,.7,.85),night); a=.42*pow(max(0.,1.-I.z*I.z),1.6); }
          else { if(!gl_FrontFacing) discard; float q=fract(I.x*.42-t*.9+I.z), p=smoothstep(.25,.95,q)*(1.-smoothstep(.95,1.,q)); c=mix(vec3(.1,.33,.52),vec3(.5,.78,.92),clamp(.42+F*.9+p*.4,0.,1.)); a=.92; }
          gl_FragColor=vec4(c,a*I.w*k);
          #include <colorspace_fragment>
        }` });
    this.o = new THREE.Mesh(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 4; this.o.onBeforeRender = (r, s, c) => { this.m.uniforms.px.value = 1.1 / (c.projectionMatrix.elements[5] * r.domElement.height); }; carRoot.add(this.o);
  }
  update(dt, show, raised, night, calm) {
    if (show && (!this.o || this.raised !== raised)) this.show(raised); if (!this.o) return false;
    const u = this.m.uniforms, k0 = u.k.value; u.k.value = clamp(k0 + (show ? dt : -dt) * 3, 0, 1); this.t += dt * (calm ? 0.25 : 1); u.t.value = this.t; u.night.value = night; this.o.visible = u.k.value > 0; return this.o.visible || k0 > 0;
  }
}
