let ctx, node, delay, gWet, gEng, gTy, lp, shelf, master, ready;
export const audio = { volume: 0.8 };
const base = import.meta.env.BASE_URL, get = (f, k) => fetch(base + f).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r[k](); });
export const takes = get('audio/bank.json', 'json');
const bytes = get('audio/bank.flac', 'arrayBuffer'); bytes.catch(() => {}); // fetched early so that Start answers at once
export function initAudio() {
  if (ready) { ctx.resume(); return ready; }
  ctx = new AudioContext({ latencyHint: 'interactive' });
  ready = (async () => {
    await ctx.audioWorklet.addModule(base + 'engine-worklet.js');
    node = new AudioWorkletNode(ctx, 'flat-six', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1] });
    const G = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    [gEng, gTy, master] = [G(1.6), G(0.4), G(audio.volume)];
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 1800; shelf.gain.value = 0;
    delay = ctx.createDelay(1); delay.delayTime.value = 0; node.connect(shelf, 0).connect(lp).connect(delay).connect(gEng); node.connect(gTy, 1);
    // tunnel echo: hard walls close by, then a long tail that loses its treble
    const ir = ctx.createBuffer(2, ctx.sampleRate * 3.4, ctx.sampleRate), hall = ctx.createConvolver(); gWet = G(0);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / ctx.sampleRate, n = Math.random() * 2 - 1; l += (n - l) * (0.12 + 0.6 * Math.exp(-t * 2.2)); d[i] = l * Math.exp(-t * 2.3) * Math.min(1, t * 90); } for (const [t, a] of [[0.013, 0.9], [0.021, 0.7], [0.034, 0.6], [0.049, 0.45], [0.071, 0.35]]) d[Math.round((t + c * 0.0017) * ctx.sampleRate)] += a * 2; }
    hall.buffer = ir; delay.connect(hall); hall.connect(gWet);
    // only a safety limiter: the recordings keep their own dynamics
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -3; comp.knee.value = 3; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.12;
    gEng.connect(comp); gWet.connect(comp); gTy.connect(comp); comp.connect(master).connect(ctx.destination);
    if (import.meta.env.DEV) { const a = ctx.createAnalyser(), d = new Float32Array(2048); comp.connect(a); window.__level = () => { a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); }; }
    const [meta, raw] = await Promise.all([takes, bytes]), b = await ctx.decodeAudioData(raw), l = b.getChannelData(0).slice(), r = b.getChannelData(1).slice();
    node.port.postMessage({ bank: { meta, l, r } }, [l.buffer, r.buffer]);
  })();
  return ready;
}
/** Freeze the sound while the game is paused. */
export const hush = (v) => { if (ctx) v ? ctx.suspend() : ctx.resume(); };
export const send = (m) => node?.port.postMessage(m);
/** Mix by listening position: distances in metres to tailpipes and engine, and whether the ear is in the cabin. */
export function listen(dTail, dEng, cabin, tunnel) {
  if (!gEng) return;
  const t = ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.08);
  set(gEng.gain, cabin ? 1.3 : Math.min(2, 6.6 / (1.9 + Math.min(dTail, dEng + 0.6)))); set(gTy.gain, (cabin ? 0.15 : 0.4) * Math.min(1, 3 / (1.5 + dTail)));
  // sound takes time to arrive, which bends the pitch as the car goes past
  delay.delayTime.setTargetAtTime(tunnel && !cabin ? Math.min(0.9, dTail / 343) : 0, t, 0.05); set(gWet.gain, !tunnel ? 0 : cabin ? 0.35 : 1.5 / (1 + dTail / 26));
  set(lp.frequency, cabin ? 3200 : 20000); set(shelf.gain, cabin ? -4 : dEng < dTail ? 3 : 0); set(master.gain, audio.volume);
}
