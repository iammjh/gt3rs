// What the car does when you start it up on the spot. Standing still, start, idle, short revs and burnout play the recordings
// as they are and the needle is read from them. In gear, or held on the throttle, the engine model decides and the recordings follow.
import { send } from './audio.js';
import { bank, curve, find } from './takes.js';
import { Car } from './game/physics.js';
import { DriveSound } from './game/sound.js';
import { RATIOS, FINAL, CIRC } from './ratios.js';
export const sim = { rpm: 0, crank: 0, wheelF: 0, wheelR: 0, throttle: 0, brake: 0, drs: 0, running: false, cranking: 0, gear: 0, speed: 0, slip: 0, mode: 'neutral', phase: 'off', rev: false, burn: false, denied: 0, tunnel: false, time: 0, top: 0, drsOpen: false, onPop: () => {}, marks: 0, oil: 20, limit: 6500 };
const s = sim, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), car = new Car(), snd = new DriveSound(); let P = null, blip = 0, ph = 0, popT = 0, popN = 0, ease = false; snd.onPop = (big) => s.onPop(big);
/** Oil temperature sets the idle speed and the rev limit: both reach normal at 70 °C. Shared with the driving mode. */
export function warm(dt, load) { const hot = s.running; s.oil += ((hot ? 96 : 20) - s.oil) * (1 - Math.exp(-dt * (hot ? 0.026 + 0.11 * load : 0.0015))); const w = clamp((s.oil - 20) / 50, 0, 1); s.idle = 1150 - 300 * w; s.limit = Math.round((6500 + 2500 * w) / 50) * 50; }
/** Go to a moment in a recording. rpm: engine speed right now; the take starts at that speed and eases to its own. */
function go(id, t, { rpm, fade = 0.08, gain = 1, loop, to = 1, ease = 0.35 } = {}) {
  const c = Math.max(1, curve(id, t)), rate = rpm ? clamp(rpm / c, 0.6, 1.5) : to;
  P = { id, t, rate, to, ease, loop }; send({ play: { id, t, rate, fade, gain, loop, period: 60 / Math.max(700, rpm || c) }, cut: 0, vol: 1 });
}
const phase = (p) => { s.phase = p; ph = 0; }, COLD = [1.45, 2.9];
/** Cold: the fast idle from the recorded start. Warm: the settled idle. */
const idle = (rpm) => { phase('idle'); const cold = s.idle > 940; if (cold) go('start', COLD[0] + Math.random() * 0.4, { rpm, loop: COLD, fade: 0.25, to: s.idle / 1000, ease: 0.6 }); else go('idle1', 0.03 + Math.random() * 0.3, { rpm, loop: [0.03, 1.27], fade: 0.22, to: s.idle / 745, ease: 0.5 }); P.cold = cold; };
const rise = () => { blip = (blip % 3) + 1; phase('rise'); go('blip' + blip, s.rpm > 1000 ? find('blip' + blip, 0.12, 0.42, s.rpm) : 0.12, { rpm: s.rpm, fade: 0.05, ease: 0.12 }); };
const fall = () => { phase('fall'); const b = 'blip' + (blip || 1); go(b, find(b, 0.45, 1.05, s.rpm), { rpm: s.rpm, fade: 0.12, ease: 0.25 }); };
// burnout: the recorded pull up to the limiter
const climb = () => { phase('climb'); if (s.rpm > 7300) { phase('top'); go('high', find('high', 2.4, 4, s.rpm), { rpm: s.rpm, fade: 0.08 }); } else go('gears', find('gears', 0.1, 2.6, s.rpm), { rpm: s.rpm, fade: 0.09, ease: 0.2 }); };
const lift = () => { if (s.rpm < 5000) return fall(); phase('lift'); go('run', 1.5, { rpm: s.rpm, fade: 0.03, to: 0.6, ease: 0.42 }); s.onPop(); };
/** Hand the engine to the model; the sound carries on from the same revs. */
const model = (gear) => { if (s.phase !== 'car') { car.reset(0, 0, 0); car.u = s.speed; car.w = car.w.map(() => s.speed / 0.36); car.rpm = s.rpm; car.thr = s.rev ? 1 : 0; snd.begin(s.rpm); P = null; phase('car'); } car.gear = gear; };
export function stop() { if (s.phase === 'off' || s.phase === 'stop') return; s.running = s.tunnel = false; s.cranking = 0; s.mode = 'neutral'; s.gear = 0; s.burn = s.rev = false; phase('stop'); P = null; send({ stop: 0.6, cut: 0, vol: 1 }); }
export function startStop() {
  if (s.phase !== 'off' && s.phase !== 'stop') return stop();
  if (!bank.T) return; s.speed = 0; s.cranking = 0.72; phase('start'); go('start', 0.02, { fade: 0.01 });
}
/** Up and down through the gears without stopping, until switched off. */
export function tunnelRun(on) {
  if (!s.running || on === s.tunnel) return; s.tunnel = on; s.burn = s.rev = ease = false;
  if (on) { s.speed = Math.max(30, s.speed); s.mode = 'pull'; s.time = s.top = 0; s.rpm = (s.speed / CIRC) * 60 * RATIOS[2] * FINAL; model(3); } else s.mode = 'coast';
}
/** Full throttle from first gear to 250 km/h, then braking back to a stop. A second press brakes early. */
export function pull() {
  if (!s.running || s.mode === 'burn') return;
  if (s.mode === 'pull') { s.mode = 'coast'; return; }
  if (s.speed < 1) s.time = s.top = 0; s.mode = 'pull'; model(car.gear > 0 && s.phase === 'car' ? car.gear : 1);
}
/** Paddles. Up from neutral engages first; down from first gives neutral. */
export function shift(d) {
  if (!s.running || s.mode === 'burn') return false;
  if (s.tunnel) { if (d > 0 || !car.shift(-1)) { s.denied = car.denied; return false; } ease = true; return true; }
  if (s.mode !== 'man') { if (!s.gear && d < 0) return false; const from = s.gear; if (!from) { s.time = s.top = 0; } s.mode = 'man'; model(from || 1); if (!from) { s.gear = 1; return true; } }
  if (d < 0 && car.gear === 1) { s.mode = 'neutral'; car.gear = 0; return true; }
  const ok = car.shift(d); if (!ok) s.denied = car.denied; return ok;
}
/** Bang from the tailpipes on top of whatever is playing. */
const burst = (gain) => { s.onPop(true); send({ bang: { t: bank.T.run.bang, gain, rate: 0.92 + Math.random() * 0.2 } }); };
export function step(dt) {
  const k = (r) => 1 - Math.exp(-r * dt); ph += dt; if (s.denied > 0) s.denied -= dt; warm(dt, s.throttle * (s.rpm / 9000));
  const park = s.running && !s.tunnel && s.mode !== 'man' && s.mode !== 'pull' && s.mode !== 'coast' && s.speed < 1, burning = s.running && s.burn && (s.mode === 'burn' || park), want = s.running && (burning || (s.rev && s.mode === 'neutral')); let last = 0;
  if (burning && s.mode !== 'burn') { s.mode = 'burn'; s.gear = 2; s.speed = 0; popT = 0.5; if (s.phase === 'car') climb(); }
  // burnout: bursts of one to three bangs with flames, while the engine is high up
  if (burning && s.rpm > 5200) { popT -= dt; if (popT <= 0) { if (popN <= 0) popN = 1 + Math.floor(Math.random() * 3); popN--; burst(0.75 + Math.random() * 0.35); popT = popN > 0 ? 0.075 + Math.random() * 0.06 : 0.3 + Math.random() * 0.45; } }
  if (!burning && s.mode === 'burn') { s.mode = 'neutral'; s.gear = 0; }
  if (s.phase === 'car') drive(dt);
  else if (P) {
    last = P.t; P.t += dt * P.rate; P.rate += (P.to - P.rate) * (1 - Math.exp(-dt / P.ease));
    if (P.loop && P.t > P.loop[1]) P.t = P.loop[0] + (P.t - P.loop[1]);
    s.rpm = curve(P.id, P.t) * P.rate; send({ rate: P.rate });
  } else if (s.phase === 'stop') { s.rpm = Math.max(0, s.rpm - (420 + s.rpm * 3.6) * dt); if (!s.rpm) phase('off'); }
  const past = (t) => last < t && P.t >= t;
  switch (s.phase) {
    case 'start': if (s.cranking > 0) { s.cranking = Math.max(0, 0.72 - P.t); if (P.t >= 0.72) { s.cranking = 0; s.running = true; } } else if (want && P.t > 1) rise(); else if (P.t > (s.idle > 940 ? 1.6 : 3.2)) idle(s.rpm); break;
    case 'idle': P.to = s.idle / (P.cold ? 1000 : 745); s.rpm += Math.sin(performance.now() * 0.004) * 6; if (P.cold && s.idle < 930) idle(s.rpm); if (want) rise(); break;
    case 'rise': if (P.t > 0.45) { if (!want) phase('fall'); else if (burning) climb(); else model(0); } break; // a tap plays the whole recorded rev, untouched
    case 'climb': if (!burning) lift(); else if (P.t > 2.55) { phase('top'); go('high', find('high', 2.4, 4, s.rpm), { rpm: s.rpm, fade: 0.1 }); } break;
    case 'top': if (!burning) lift(); else if (P.t > 4.05) { phase('limit'); go('high', 3.62, { rpm: s.rpm, fade: 0.06, to: 1.03, loop: [3.6, 4.06] }); send({ cut: 1 }); } break;
    case 'limit': if (!burning) lift(); else P.to = 0.97 + 0.05 * Math.sin(ph * 2.3); break;
    case 'lift': if (burning && ph > 0.15) climb(); else if (want && ph > 0.15) model(0); else if (s.rpm < 4500 || ph > 0.75) fall(); break;
    case 'fall': if (past(1.28)) s.onPop(); if (want && ph > 0.12) { if (s.rpm > 3300) burning ? climb() : model(0); else rise(); } else if (P.t > bank.T[P.id].dur - 0.27) idle(s.rpm); break;
  }
  const inCar = s.phase === 'car', on = s.running && ['rise', 'climb', 'top', 'limit'].includes(s.phase);
  s.throttle = inCar ? car.thr : s.throttle + ((on ? 1 : 0) - s.throttle) * k(on ? 20 : 28);
  s.brake = inCar ? car.brk : s.brake + ((burning ? 1 : 0) - s.brake) * k(10);
  s.drs += ((s.drsOpen ? 1 : 0) - s.drs) * k(7);
  if (!inCar && s.mode !== 'burn') s.speed = Math.max(0, s.speed - 11 * dt);
  const vR = burning ? (s.rpm / 60 / RATIOS[1] / FINAL) * CIRC * Math.min(1, s.brake * 1.1) : s.speed;
  s.vR = (s.vR || 0) + (vR - (s.vR || 0)) * k(burning ? 10 : 6);
  s.slip += ((burning ? Math.min(1, s.vR / 18) : 0) - s.slip) * k(burning ? 5 : 7);
  s.kmh = (s.mode === 'burn' ? s.vR : s.speed) * 3.6;
  if (s.speed > 0.5 && s.mode !== 'burn') { s.time += dt; s.top = Math.max(s.top, s.kmh); }
  // Slowed to 1/40 so that the eye can follow the parts
  s.crank += ((s.rpm / 60) * 2 * Math.PI * dt) / 40;
  s.wheelR += Math.min(34, s.vR / 0.36) * dt; s.wheelF += Math.min(34, (s.mode === 'burn' ? 0 : s.speed) / 0.36) * dt;
  s.marks = Math.min(1, s.marks + s.slip * dt * 0.22); send({ slip: s.slip, road: s.speed / 60 });
}
/** The model on an endless straight road. */
function drive(dt) {
  const m = s.mode, i = { steer: 0, throttle: 0, brake: 0, hand: 0 }; car.auto = m !== 'man'; car.park = true; car.idle = s.idle; car.cut = s.limit; car.drs = s.drsOpen;
  if (s.tunnel) { // full throttle to the top of fourth, off and down the gears, and again
    if (!ease && car.gear >= 5) ease = true; else if (ease && car.u < 32) ease = false; i.throttle = ease ? 0 : 1; i.brake = ease ? 0.4 : 0;
  } else if (m === 'pull') { i.throttle = 1; if (car.kmh > 250) s.mode = 'coast'; } else if (m === 'coast') i.brake = 0.7;
  else if (m === 'man') { i.throttle = s.rev ? 1 : 0; i.brake = s.burn ? 0.75 : 0; } else { car.auto = false; i.throttle = s.rev ? 1 : 0; i.brake = 0.5; }
  car.step(dt, i); car.x = car.z = car.yaw = car.r = car.v = 0; s.rpm = car.rpm; s.speed = Math.max(0, car.u); s.gear = car.gear; snd.update(dt, car); if (car.denied > 0) s.denied = car.denied;
  if (m === 'coast' && !s.tunnel && car.u < 0.6) { s.mode = 'neutral'; car.gear = s.gear = 0; }
  if (s.mode === 'neutral' && !s.rev && car.gear === 0 && s.rpm < 4400) { if (s.rpm > 1500) fall(); else idle(s.rpm); }
}
