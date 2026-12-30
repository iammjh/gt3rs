// Picture finishing for the driving mode: bloom on everything that glows, light shafts from a low sun or moon,
// colour grading per time of day, and a little blur at the edges at speed. Everything before it is kept in linear HDR.
import * as THREE from 'three';
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
const pass = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: 'varying vec2 uv_; void main(){ uv_=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 uv_;' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
export const GRADES = {
  plain: { exposure: 0.95, bloom: 0, rays: 0, contrast: 1, sat: 1, low: [1, 1, 1], high: [1, 1, 1], vig: 0 },
  day: { exposure: 0.92, bloom: 0.1, rays: 0.12, contrast: 1.08, sat: 1.08, low: [0.96, 1.0, 1.06], high: [1.04, 1.01, 0.95], vig: 0.22 },
  sunset: { exposure: 0.86, bloom: 0.09, rays: 0.16, contrast: 1.12, sat: 1.12, low: [0.9, 0.97, 1.14], high: [1.12, 1.0, 0.86], vig: 0.32 },
  night: { exposure: 1.1, bloom: 0.26, rays: 0.12, contrast: 1.12, sat: 1.1, low: [0.88, 0.98, 1.18], high: [1.06, 1.0, 0.95], vig: 0.38 },
};
export class Post {
  constructor(renderer) {
    this.r = renderer; this.w = this.h = 0; const T = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.down = Array.from({ length: 6 }, T); this.up = Array.from({ length: 5 }, T); this.shaft = [T(), T()];
    // first step keeps only what is brighter than white, softly
    this.pick = pass('uniform sampler2D a; uniform vec2 px; void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 c=min(texture2D(a,uv_+px*vec2(i%2==0?-.5:.5,i<2?-.5:.5)).rgb,vec3(14.)); float m=max(c.r,max(c.g,c.b)); s+=c*smoothstep(.85,2.2,m)/(1.+m*.12); } gl_FragColor=vec4(s*.25,1.); }', U({ a: null, px: new THREE.Vector2() }));
    this.half = pass('uniform sampler2D a; uniform vec2 px; void main(){ vec3 s=texture2D(a,uv_).rgb*4.; for(int i=0;i<4;i++) s+=texture2D(a,uv_+px*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb; gl_FragColor=vec4(s/8.,1.); }', U({ a: null, px: new THREE.Vector2() }));
    this.grow = pass('uniform sampler2D a,b; uniform vec2 px; void main(){ vec3 s=vec3(0.); s+=texture2D(a,uv_+px*vec2(-2.,0.)).rgb+texture2D(a,uv_+px*vec2(2.,0.)).rgb+texture2D(a,uv_+px*vec2(0.,2.)).rgb+texture2D(a,uv_+px*vec2(0.,-2.)).rgb; s+=2.*(texture2D(a,uv_+px).rgb+texture2D(a,uv_-px).rgb+texture2D(a,uv_+px*vec2(1.,-1.)).rgb+texture2D(a,uv_+px*vec2(-1.,1.)).rgb); gl_FragColor=vec4(texture2D(b,uv_).rgb+s/12.*.85,1.); }', U({ a: null, b: null, px: new THREE.Vector2() }));
    // volumetric light: the bright sky around the sun is smeared away from it; whatever stands in front leaves a gap
    this.ray = pass('uniform sampler2D a; uniform vec2 sun; uniform float len; void main(){ vec2 d=(sun-uv_)*len/14.; vec2 p=uv_+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5); vec3 s=vec3(0.); float w=1.; for(int i=0;i<14;i++){ s+=texture2D(a,clamp(p,0.,1.)).rgb*w; w*=.91; p+=d; } gl_FragColor=vec4(s/9.,1.); }', U({ a: null, sun: new THREE.Vector2(), len: 0.8 }));
    this.end = pass(`uniform sampler2D a,b,c; uniform float exposure,bloom,rays,contrast,sat,vig,speed,time; uniform vec3 low,high,tint;
      vec3 film(vec3 x){ const mat3 m=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), n=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=m*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(n*x,0.,1.); }
      void main(){ vec2 q=uv_-.5; vec3 k=texture2D(a,uv_).rgb; float edge=speed*smoothstep(.22,.75,length(q*vec2(1.15,.9)));
        if(edge>.002){ for(int i=1;i<6;i++) k+=texture2D(a,uv_-q*edge*.05*float(i)).rgb; k/=6.; }
        k+=texture2D(b,uv_).rgb*bloom+texture2D(c,uv_).rgb*rays*tint; k=film(k*exposure*1.55);
        float l=dot(k,vec3(.2126,.7152,.0722)); k*=mix(low,high,smoothstep(.05,.75,l)); k=mix(vec3(l),k,sat); k=(k-.18)*contrast+.18; k*=1.-vig*smoothstep(.25,.95,length(q)*1.25);
        k=clamp(k,0.,1.); k=mix(k*12.92,1.055*pow(k,vec3(1./2.4))-.055,step(.0031308,k)); k+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.99,78.23)))*43758.5)-.5)/170.; gl_FragColor=vec4(k,1.); }`,
      U({ a: null, b: null, c: null, exposure: 1, bloom: 0, rays: 0, contrast: 1, sat: 1, vig: 0, speed: 0, time: 0, low: new THREE.Vector3(1, 1, 1), high: new THREE.Vector3(1, 1, 1), tint: new THREE.Color(1, 1, 1) }));
  }
  grade(name) { const g = GRADES[name], u = this.end.uniforms; for (const k of ['exposure', 'bloom', 'contrast', 'sat', 'vig']) u[k].value = g[k]; u.low.value.set(...g.low); u.high.value.set(...g.high); this.rays = g.rays; }
  size() { const v = this.r.getDrawingBufferSize(new THREE.Vector2()); if (v.x === this.w && v.y === this.h) return; this.w = v.x; this.h = v.y; this.scene.setSize(v.x, v.y); this.down.forEach((t, i) => t.setSize(Math.max(2, v.x >> (i + 1)), Math.max(2, v.y >> (i + 1)))); this.up.forEach((t, i) => t.setSize(this.down[i].width, this.down[i].height)); this.shaft.forEach((t) => t.setSize(this.down[1].width, this.down[1].height)); }
  run(m, to, set) { for (const k in set) { const u = m.uniforms[k]; u.value?.isVector2 && !set[k].isVector2 ? u.value.set(1 / set[k].width, 1 / set[k].height) : (u.value = set[k]); } quad.material = m; this.r.setRenderTarget(to); this.r.render(quad, eye); }
  /** sun: direction towards it in the car's axes. */
  render(scene, cam, { sun, speed = 0, time = 0, plain = false }) {
    this.size(); const r = this.r, { down, up, shaft } = this; r.setRenderTarget(this.scene); r.render(scene, cam); const auto = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    if (!plain) { this.run(this.pick, down[0], { a: this.scene.texture, px: this.scene }); for (let i = 1; i < 6; i++) this.run(this.half, down[i], { a: down[i - 1].texture, px: down[i - 1] });
    for (let i = 4; i >= 0; i--) this.run(this.grow, up[i], { a: (i === 4 ? down[5] : up[i + 1]).texture, b: down[i].texture, px: i === 4 ? down[5] : up[i + 1] }); }
    const p = (this.v ||= new THREE.Vector3()).copy(sun).multiplyScalar(500).add(cam.position), front = this.v2 ||= new THREE.Vector3(); cam.getWorldDirection(front); const f = Math.max(0, front.dot(sun)); p.project(cam); const k = this.rays * THREE.MathUtils.smoothstep(f, 0.55, 0.9); // fades as the sun leaves the picture
    if (k > 0.003) { const s = new THREE.Vector2(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); this.run(this.ray, shaft[0], { a: down[1].texture, sun: s, len: 0.75 }); this.run(this.ray, shaft[1], { a: shaft[0].texture, sun: s, len: 0.22 }); }
    this.run(this.end, null, { a: this.scene.texture, b: up[0].texture, c: shaft[1].texture, rays: k, speed, time: (time * 60) % 97 }); r.shadowMap.needsUpdate = auto && false;
  }
}
/** Mirror picture of what stands on the road, for wet tarmac. Only objects on layer 2 are drawn into it. */
export class Mirror {
  constructor() { this.t = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.c = new THREE.PerspectiveCamera(); this.c.layers.set(2); this.m = new THREE.Matrix4(); this.b = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); }
  render(r, scene, cam, w, h) {
    const c = this.c, W = Math.round(w * 0.45), H = Math.round(h * 0.45); if (this.t.width !== W || this.t.height !== H) this.t.setSize(W, H); cam.updateMatrixWorld(); const p = cam.position, d = cam.getWorldDirection(new THREE.Vector3()), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    c.position.set(p.x, -p.y, p.z); c.up.set(u.x, -u.y, u.z).negate(); c.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z); c.far = cam.far; c.near = cam.near; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); this.m.copy(this.b).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const s = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.setRenderTarget(this.t); r.render(scene, c); r.setRenderTarget(null); r.shadowMap.needsUpdate = s;
  }
}
