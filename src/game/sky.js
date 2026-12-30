// Three photographed skies. They light the paint, fill the background, and their brightest point sets where the sun or moon stands.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
export const TIMES = {
  day: { label: 'Day', az: 0.95, sun: ['#fff0d8', 3.0], hemi: ['#cfe0f2', '#77784f', 0.75], env: 0.5, back: 0.62, fog: ['#b4c6d6', 260, 2600], lamp: 0, shade: 0.5, smoke: 1 },
  sunset: { label: 'Sunset', az: 0.16, sun: ['#ffb070', 2.3], hemi: ['#c0a8c0', '#5d5440', 0.55], env: 0.5, back: 0.42, fog: ['#a8796a', 200, 3000], lamp: 0.6, shade: 0.28, smoke: 0.72 },
  night: { label: 'Night', az: -0.42, sun: ['#a8c4ff', 0.22], hemi: ['#5c78a8', '#1c2026', 0.42], env: 0.13, back: 0.035, fog: ['#0c1624', 60, 1300], lamp: 4.2, shade: 0.2, smoke: 0.34 },
};
const cache = {};
export async function loadSky(name, renderer) {
  return (cache[name] ||= (async () => {
    const t = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}env/${name}.hdr`), { data, width: w, height: h } = t.image, f = THREE.DataUtils.fromHalfFloat; let best = -1, bi = 0;
    for (let y = 0; y < h / 2; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4, l = f(data[i]) + f(data[i + 1]) + f(data[i + 2]); if (l > best) { best = l; bi = y * w + x; } }
    const u = ((bi % w) + 0.5) / w, v = 1 - (Math.floor(bi / w) + 0.5) / h, a = (u - 0.5) * 2 * Math.PI, el = (v - 0.5) * Math.PI;
    t.mapping = THREE.EquirectangularReflectionMapping; const gen = new THREE.PMREMGenerator(renderer), env = gen.fromEquirectangular(t).texture; gen.dispose();
    return { tex: t, env, az: a, el };
  })());
}
