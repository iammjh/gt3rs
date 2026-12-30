// Engine sound when the model runs the engine: the recordings follow it. A take is played from the moment with the matching
// revs, sped up or slowed down slightly, and swapped for a better moment before that can be heard.
import { send } from '../audio.js';
import { bank, curve, find } from '../takes.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TOP = 1.17;
const ON = [['gears', 0.1, 2.55], ['gears', 2.95, 4.45], ['gears', 4.85, 6.6], ['high', 0.15, 4.02]], REV = [['blip1', 0.2, 0.44], ['blip2', 0.2, 0.44], ['blip3', 0.2, 0.44], ['gears', 0.1, 2.55], ['high', 0.15, 4.02]], OFF = [['run', 1.95, 4.38], ['run', 4.95, 6.3], ['run', 6.85, 8.1], ['run', 8.5, 9.1]], LOW = [['blip1', 0.46, 1.5], ['blip2', 0.46, 1.5], ['blip3', 0.46, 1.5]];
export class DriveSound {
  constructor() { this.onPop = () => {}; this.turn = 0; this.begin(0); this.kind = 'none'; }
  /** Take over an engine that is already running. */
  begin(rpm) { this.c = null; this.kind = ''; this.age = 1; this.rpm = rpm; this.trend = 0; this.pop = 0; this.again = 0; this.next = 0; this.blip = false; }
  start() { this.begin(0); this.c = { id: 'start', t: 0.02, rate: 1, end: 3.3 }; this.kind = 'start'; this.age = 0; send({ play: { id: 'start', t: 0.02, rate: 1, fade: 0.01, period: 0.05 }, cut: 0, vol: 1 }); }
  stop() { this.c = null; this.kind = 'none'; send({ stop: 0.5, cut: 0, slip: 0, road: 0, rough: 0, vol: 1 }); }
  play(id, t, end, rpm, fade, loop) { const rate = clamp(rpm / Math.max(1, curve(id, t)), 0.5, 2); this.c = { id, t, end, rate, loop }; this.age = 0; send({ play: { id, t, rate, fade, loop, period: 60 / Math.max(700, rpm) }, cut: 0 }); }
  /** Best moment for these revs among the given stretches; bias > 1 starts lower so that a slow climb lasts longer. */
  seek(list, rpm, bias, fade) { const goal = rpm / bias; let best = null; list.forEach(([id, a, b], i) => { const t = find(id, a, b, goal), e = Math.abs(Math.log(curve(id, t) / goal)) + ((i + this.turn) % list.length) * 0.012 + (b - t < 0.12 ? 0.2 : 0); if (!best || e < best.e) best = { id, t, b, e }; }); this.turn++; this.play(best.id, best.t, best.b, rpm, fade); }
  bang(gain) { send({ bang: { t: bank.T.run.bang, gain, rate: 0.92 + Math.random() * 0.2 } }); this.onPop(gain > 0.6); }
  update(dt, car) {
    if (this.kind === 'none' || !bank.T) return; const rpm = car.rpm, thr = car.thr, c = this.c; this.trend += ((rpm - this.rpm) / Math.max(dt, 1e-3) - this.trend) * Math.min(1, dt * 14); this.rpm = rpm; this.age += dt; if (this.pop > 0) this.pop -= dt;
    if (c) { c.t += dt * c.rate; if (c.loop && c.t > c.loop[1]) c.t = c.loop[0]; }
    if (this.kind === 'start' && c.t < 1.15) return;
    const cut = car.cutT > 0, near = rpm > car.cut - 420 && thr > 0.5, blip = car.blipT > 0, was = this.kind, slow = rpm < 1300 && thr < 0.2 && !blip;
    const want = near && (car.limiter || was === 'lim') ? 'lim' : slow ? 'idle' : (thr > 0.12 && !cut) || blip ? 'on' : 'off', list = car.gear === 0 || blip || this.trend > 6000 ? REV : ON;
    if (blip && !this.blip) { this.kind = 'on'; this.seek(rpm > 4000 ? ON : REV, rpm, 0.92, 0.04); if (rpm > 3800 && this.pop <= 0) { this.bang(0.35 + Math.random() * 0.25); this.pop = 0.12; } } // throttle blip that matches the revs on the way down
    else if (want !== was && (this.age > 0.05 || want === 'lim')) {
      this.kind = want; if (want === 'lim') { const t = clamp(find('high', 2.4, 3.62, car.cut * 0.955), 2.4, 3.62); this.play('high', t, 9, rpm, 0.05, [t, t + 0.44]); } else if (want === 'idle') { const cold = rpm > 960; if (cold) this.play('start', 1.5, 9, rpm, 0.2, [1.45, 2.9]); else this.play('idle1', 0.03 + Math.random() * 0.3, 9, rpm, 0.2, [0.03, 1.27]); } else if (want === 'on') this.seek(list, rpm, this.trend > 1500 ? 1.02 : 1.09, was === 'idle' ? 0.12 : 0.06); else this.seek(rpm > 4700 ? OFF : LOW, rpm, 0.96, 0.07);
      if (want === 'off' && was !== 'idle' && rpm > 5400 && this.pop <= 0) { this.bang(cut ? 0.45 : 0.95); this.pop = 0.25; this.again = cut ? 0 : 1 + ((Math.random() * 3) | 0); this.next = 0.12; }
    } else if (c && (this.kind === 'on' || this.kind === 'off')) {
      const e = Math.log(rpm / Math.max(1, curve(c.id, c.t))), out = c.t > c.end - 0.12; // how far the take has to be bent
      if (out || (Math.abs(e) > Math.log(TOP) && this.age > 0.14)) { const up = this.trend > 1800, dn = this.trend < -900; this.seek(this.kind === 'on' ? list : rpm > 4700 ? OFF : LOW, rpm, this.kind === 'on' ? (up ? 0.93 : 1.12) : dn ? 0.98 : 0.89, 0.08); }
    }
    this.blip = blip; if (this.kind === 'on') this.again = 0;
    if (this.kind === 'off' && this.again > 0 && rpm > 3600) { this.next -= dt; if (this.next <= 0) { this.again--; this.next = 0.09 + Math.random() * 0.22; this.bang(0.3 + Math.random() * 0.4); } }
    if (this.kind === 'lim' && car.limiter && !this.was && Math.random() < 0.4) this.onPop(false); this.was = car.limiter; // spits flame on the limiter
    const n = this.c; if (!n) return; const rate = clamp(rpm / Math.max(1, curve(n.id, n.t)), 0.45, 2.1); n.rate = rate; send({ rate, cut: this.kind === 'lim' ? 1 : 0, vol: this.kind === 'on' ? 0.55 + 0.45 * Math.min(1, thr * 1.15) : this.kind === 'off' ? 0.8 : 1 });
  }
}
