// Plays whole, uncut recordings of a 911 GT3. The simulation picks the moment in the recording; this only
// plays it and joins one take to the next, lined up on the combustion pulses so that the join is not heard.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
class Reso { constructor(f, q) { this.f = 2 * Math.sin((Math.PI * f) / sampleRate); this.q = 1 / q; this.l = 0; this.b = 0; } run(x) { this.l += this.f * this.b; const h = x - this.l - this.q * this.b; this.b += this.f * h; return this.b; } }
class Engine extends AudioWorkletProcessor {
  constructor() {
    super(); this.v = []; this.b = []; this.slip = this.slipT = this.road = this.roadT = this.n1 = this.n2 = 0; this.cut = 0; this.gate = 1; this.vol = this.volT = 1; this.rough = this.roughT = 0; this.n3 = 0; this.hit = 0; this.hp = 0; this.ph = 0;
    this.sq = [0, 0, 0]; this.wob = 0; this.sb = new Reso(950, 5); this.sb2 = new Reso(1500, 4);
    this.port.onmessage = ({ data: d }) => {
      if (d.bank) { this.m = d.bank.meta; this.l = d.bank.l; this.r = d.bank.r; if (this.want) { const [w, f] = this.want; w.t += (currentFrame - f) / sampleRate; this.want = null; this.play(w); } return; }
      if (d.play) { if (this.m) this.play(d.play); else this.want = [d.play, currentFrame]; }
      if (d.bang && this.m) { const T = this.m.takes.run; this.b.push({ p: (T.at + d.bang.t - 0.012) * sampleRate, r: d.bang.rate, k: d.bang.gain, n: 0 }); if (this.b.length > 5) this.b.shift(); }
      if (d.rate) { const c = this.v.at(-1); if (c && !c.out) c.rT = d.rate; }
      if ('slip' in d) this.slipT = d.slip;
      if ('road' in d) this.roadT = d.road;
      if ('cut' in d) this.cut = d.cut;
      if ('vol' in d) this.volT = d.vol;
      if ('rough' in d) this.roughT = d.rough;
      if (d.hit) this.hit = d.hit;
      if (d.stop) { this.want = null; for (const c of this.v) { c.out = true; c.gs = -c.g / (d.stop * sampleRate); c.rT = 0.42; c.loop = null; } }
    };
  }
  /** t: seconds into the take. rate: playback speed. fade: seconds. loop: [from, to] in the take. period: one engine turn, seconds. */
  play({ id, t, rate = 1, fade = 0.08, gain = 1, loop, period = 0.02 }) {
    const T = this.m.takes[id], sr = sampleRate, a = T.at * sr, z = (T.at + T.dur) * sr, L = this.l; let p = clamp(a + t * sr, a, z - 64), corr = 0;
    const old = this.v.reduce((m, c) => (!m || c.g > m.g ? c : m), null);
    if (old && old.g > 0.05) {
      const K = 220, span = clamp(period, 0.006, 0.075) * sr, st = Math.max(2, (span * 1.6) / K), ref = new Float32Array(K); let e0 = 1e-9; for (let k = 0; k < K; k++) { ref[k] = L[(old.p + k * st * old.r) | 0] || 0; e0 += ref[k] ** 2; }
      const score = (q) => { let c = 0, e = 1e-9; for (let k = 0; k < K; k++) { const y = L[(q + k * st * rate) | 0] || 0; c += ref[k] * y; e += y * y; } return c / Math.sqrt(e * e0); };
      let b = -2, bp = p; const lo = Math.max(a, p - span / 2), hi = Math.min(z - 64, p + span / 2), s1 = Math.max(3, span / 220); for (let q = lo; q <= hi; q += s1) { const c = score(q); if (c > b) { b = c; bp = q; } }
      const m = bp; for (let q = Math.max(lo, m - s1); q <= Math.min(hi, m + s1); q += 1) { const c = score(q); if (c > b) { b = c; bp = q; } }
      p = bp; corr = clamp(b, 0, 1);
    }
    const n = Math.max(1, fade * sr); for (const c of this.v) { c.out = true; c.gs = -c.g / n; c.loop = null; c.pw = corr > 0.55 ? 1 : 0.5; }
    this.v.push({ p, r: rate, rT: rate, g: old ? 0 : 0.0001, gs: 1 / n, k: gain, z, loop: loop && [a + loop[0] * sr, a + loop[1] * sr], pw: corr > 0.55 ? 1 : 0.5, id, a, period, fade });
    if (this.v.length > 6) this.v.shift();
  }
  process(_, outs) {
    const [eng, tyre] = outs, n = eng[0].length; if (!this.m) return true;
    const L = this.l, R = this.r, G = this.m.gain ?? 1, lim = 1 - Math.exp(-1 / (0.004 * sampleRate));
    for (const c of [...this.v]) if (c.loop && !c.out && c.p >= c.loop[1]) { const [x, y] = c.loop; this.play({ id: c.id, t: (x - c.a + Math.random() * 0.25 * (y - x)) / sampleRate, rate: c.r, fade: Math.min(0.16, ((c.z - c.p) / sampleRate) * 0.9), gain: c.k, loop: [(x - c.a) / sampleRate, (y - c.a) / sampleRate], period: c.period }); this.v.at(-1).rT = c.rT; }
    for (let i = 0; i < n; i++) {
      let l = 0, r = 0;
      for (const c of this.v) {
        if (c.p >= c.z - 2) { c.g = 0; c.out = true; continue; }
        c.g = clamp(c.g + c.gs, 0, 1); c.r += (c.rT - c.r) * 0.0006;
        const q = c.p | 0, f = c.p - q, w = (c.pw === 1 ? c.g : Math.sqrt(c.g)) * c.k * Math.min(1, (c.z - c.p) / 480); l += (L[q] * (1 - f) + L[q + 1] * f) * w; r += (R[q] * (1 - f) + R[q + 1] * f) * w; c.p += c.r;
      }
      // rev limiter: short ignition cuts
      let gt = 1; if (this.cut) { this.ph = (this.ph + 13 / sampleRate) % 1; gt = this.ph < 0.36 ? 0.55 : 1; } this.gate += (gt - this.gate) * lim;
      this.vol += (this.volT - this.vol) * 0.0006; l *= this.gate * this.vol; r *= this.gate * this.vol;
      // exhaust bangs: short cuts of the recorded one, laid over the engine
      for (const c of this.b) { const q = c.p | 0, f = c.p - q, t = c.n++ / sampleRate, w = c.k * Math.min(1, t / 0.004) * (t < 0.05 ? 1 : Math.exp(-(t - 0.05) / 0.06)); l += (L[q] * (1 - f) + L[q + 1] * f) * w; r += (R[q] * (1 - f) + R[q + 1] * f) * w; c.p += c.r; }
      eng[0][i] = l * G; eng[1][i] = r * G;
      this.slip += (this.slipT - this.slip) * 0.0006; const s = this.slip, w = Math.random() * 2 - 1; let sq = 0;
      if (s > 0.001) { this.wob = (this.wob + (Math.random() - 0.5) * 0.02) * 0.9995; for (let j = 0; j < 3; j++) { this.sq[j] = (this.sq[j] + ((640 + 520 * this.wob) * (1 + j * 0.043) + w * 260) / sampleRate) % 1; sq += this.sq[j] * 2 - 1; } }
      tyre[0][i] = s > 0.001 ? Math.tanh(this.sb.run(sq * 0.12 + w * 0.36) * 0.5 + this.sb2.run(sq * 0.06 + w * 0.28) * 0.4) * s * 0.3 : 0;
      this.road += (this.roadT - this.road) * 0.0003; if (this.road > 0.01) { this.n1 += (w - this.n1) * 0.11; this.n2 += (this.n1 - this.n2) * 0.004; tyre[0][i] += (this.n1 - this.n2) * this.road * this.road * 0.5; } // tyre and wind rush
      // driving only: rumble from grass, gravel and kerbs, and the thud of a barrier
      this.rough += (this.roughT - this.rough) * 0.0008; if (this.rough > 0.005) { this.n3 += (w - this.n3) * 0.03; tyre[0][i] += Math.tanh(this.n3 * 9) * this.rough * 0.45 + w * this.rough * 0.05; }
      if (this.hit > 0.004) { this.hp += (52 + 40 * this.hit) / sampleRate; tyre[0][i] += Math.tanh(Math.sin(this.hp * 6.2832) * 1.6 + w * 0.7 * this.hit) * this.hit; this.hit *= 0.99985; }
    }
    this.v = this.v.filter((c) => !(c.out && c.g <= 0)); this.b = this.b.filter((c) => c.n < 0.4 * sampleRate); return true;
  }
}
registerProcessor('flat-six', Engine);
