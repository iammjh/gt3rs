// Ground materials. Photographed colour, normal, roughness and occlusion maps, plus what depends on the place along the road:
// painted lines, the dark driven line, wet patches, the mirror image in them and pools of lamp light.
import * as THREE from 'three';
const base = import.meta.env.BASE_URL + 'env/', loader = new THREE.TextureLoader(), all = [];
const tex = (f, srgb) => { const t = loader.load(base + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const maps = {}; const set = (n) => (maps[n] ||= { map: tex(n + '_diff.jpg', true), normalMap: tex(n + '_nor_gl.jpg'), arm: tex(n + '_arm.jpg') });
/** Shared by every ground material: changed once per frame. */
export const G = { wet: { value: 0 }, lamp: { value: 0 }, mirror: { value: null }, mirrorM: { value: new THREE.Matrix4() }, gap: { value: 48 }, half: { value: 6.2 }, wall: { value: 17 }, kind: { value: 0 }, lampC: { value: new THREE.Color('#ffe2b8') } };
/** Soft random patches, worked out once; repeats every 64 units. */
const patches = (() => {
  const n = 512, U = 64, d = new Uint8Array(n * n), R = Array.from({ length: 3 }, () => Float32Array.from({ length: 256 * 256 }, Math.random)), f = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; [0.55, 0.28, 0.17].forEach((w, o) => { const m = U << o, px = (x / n) * m, py = (y / n) * m, i = Math.floor(px), j = Math.floor(py), a = f(px - i), b = f(py - j), q = (k, l) => R[o][((l % m) << 8) + (k % m)]; v += w * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); }); d[y * n + x] = v * 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return { value: t };
})();
const NOISE = `float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
uniform sampler2D gNoise; float fb(vec2 p){ return texture2D(gNoise,p/64.).r; }
// light pools of the lamp posts, which stand on alternate sides
float pools(vec2 q){ if(gKind>1.5){ vec2 a=abs(q); float s=.55; s+=exp(-dot(a-vec2(98,58),a-vec2(98,58))/1500.); s+=exp(-dot(vec2(a.x,a.y-60.),vec2(a.x,a.y-60.))/1700.); s+=exp(-dot(a,a)/2600.)*.7; return s; }
  float k=floor(q.x/gGap+.5), e=mod(k,2.)<.5?1.:-1.; float s=0.; for(int i=-1;i<2;i++){ float n=k+float(i); e=mod(n,2.)<.5?1.:-1.; vec2 d=vec2((q.x-n*gGap)/13.,(q.y-e*gHalf*.75)/8.5); s+=exp(-dot(d,d)); } return s; }`;
const PAINT = { // d across, s along, w: width of one pixel
  0: 'float l=line(abs(d),gHalf-.27,.1); float r=exp(-pow((d+1.7+sin(s*.013)*1.6)/1.5,2.))*.5+exp(-pow((d-1.9+sin(s*.013)*1.6)/1.3,2.))*.35;',
  1: 'float l=line(abs(d),gHalf-.35,.11)+line(abs(d),gHalf/3.,.075)*step(fract(s/12.),.42); float r=0.; for(int i=-1;i<2;i++){ float c=float(i)*gHalf*.667; r+=(exp(-pow((d-c-.8)/.45,2.))+exp(-pow((d-c+.8)/.45,2.)))*.22; }',
  2: 'float l=0.; float r=smoothstep(.35,.8,fb(vSd*.09))*.45;',
};
function material(name, { tile, paint = -1, tint = '#fff', wetness = 1, rough = 1, normal = 1, vary = 0.22, opts = {} }) {
  const { map, normalMap, arm } = set(name), m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, aoMap: arm, color: tint, roughness: rough, metalness: 0, normalScale: new THREE.Vector2(normal, normal), ...opts });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gWet: G.wet, gLamp: G.lamp, gMir: G.mirror, gMirM: G.mirrorM, gGap: G.gap, gHalf: G.half, gWall: G.wall, gKind: G.kind, gLampC: G.lampC, gNoise: patches, gTile: { value: tile } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sd; varying vec2 vSd; varying vec4 vMir; uniform mat4 gMirM; uniform float gTile;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vSd=sd; vMapUv=vNormalMapUv=vRoughnessMapUv=vAoMapUv=sd/gTile;').replace('#include <project_vertex>', '#include <project_vertex>\n vMir=gMirM*modelMatrix*vec4(transformed,1.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vSd; varying vec4 vMir; uniform sampler2D gMir; uniform float gWet,gLamp,gGap,gHalf,gWall,gKind; uniform vec3 gLampC; float puddle=0.,damp=0.;\n${NOISE}\nfloat line(float x,float c,float h){ float w=fwidth(x)+.002; return smoothstep(h+w,h-w,abs(x-c)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float s=vSd.x,d=vSd.y,big=fb(vSd*.045),mid=fb(vSd*.31+9.); diffuseColor.rgb*=1.+(big-.5)*${(vary * 2).toFixed(2)}+(mid-.5)*${vary.toFixed(2)}; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*texture2D(map,vMapUv*.23).rgb/max(vec3(.02),texture2D(map,vMapUv*.23,6.).rgb),.45);
          ${paint >= 0 ? `${PAINT[paint]} diffuseColor.rgb*=1.-clamp(r,0.,.6)*(.75+.5*mid); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.78,.74),clamp(l,0.,1.)*(.72+.28*smoothstep(.25,.5,mid)));` : ''}
          ${paint >= 0 ? 'diffuseColor.rgb*=' + [1.35, 1.35, 2.1][paint].toFixed(2) + '+gLamp*.22;' : ''}
          float low=smoothstep(.54,.66,fb(vSd*vec2(.11,.3)+3.)); puddle=gWet*low*${wetness.toFixed(2)}; damp=gWet*${wetness.toFixed(2)}*(.75+.25*low); diffuseColor.rgb*=mix(1.,.62,damp); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(roughnessFactor,.32,damp*.8),.06,puddle);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,puddle*.93+damp*.05));')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float mirK=0.; vec3 mirC=vec3(0.); ${wetness > 0.5 ? `if(gWet>.01){ vec2 mu=vMir.xy/vMir.w+(texture2D(normalMap,vMapUv).xy-.5)*mix(.05,.006,puddle); float lod=mix(3.6,.4,puddle); float str=mix(.04,.004,puddle);
          float jit=h2(gl_FragCoord.xy*.37)-.5; for(int i=-3;i<4;i++) mirC+=min(texture2D(gMir,mu+vec2(0.,(float(i)+jit)*str*.66),lod).rgb,vec3(7.)); mirC/=7.; float nv=clamp(dot(nonPerturbedNormal,normalize(vViewPosition)),0.,1.); mirK=gWet*mix(.3,.9,puddle)*(.03+.97*pow(1.-nv,mix(4.6,3.8,puddle))); reflectedLight.indirectSpecular*=1.-gWet*.85; }` : ''}
        ${paint < 0 ? 'reflectedLight.directSpecular*=.12; reflectedLight.indirectSpecular*=.35;' : 'reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(.8));'}
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*gLampC*pools(vSd)*gLamp;`)
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,mirC,clamp(mirK,0.,.92));\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => name + paint + wetness + vary + tile; all.push(m); return m;
}
const made = {}, once = (k, f) => (made[k] ||= f());
export const ground = {
  road: (paint) => once('road' + paint, () => material('asphalt', { tile: paint === 2 ? 7 : 5, paint, tint: ['#b9bbbe', '#c6c6c4', '#a2a4a8'][paint], opts: { polygonOffset: false } })),
  grass: () => once('grass', () => material('grass', { tile: 3.2, tint: '#a9c27c', wetness: 0.3, normal: 1.2, vary: 0.4 })),
  gravel: () => once('gravel', () => material('gravel', { tile: 2.6, tint: '#d9c8a6', wetness: 0.3, normal: 1.4, opts: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } })),
  concrete: () => once('concrete', () => material('concrete', { tile: 4, tint: '#c9c9c4', wetness: 0.8 })),
};
