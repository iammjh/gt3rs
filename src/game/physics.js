// The car as a rigid body on four tyres. Runs without any drawing, so it can be tested on its own.
// Body axes: x forward, z right; yaw + turns left. SI units.
import { near, surface, beyond, SURF } from './track.js';
import { RATIOS, FINAL } from '../ratios.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), G = 9.81;
// Published figures for the 992 GT3 RS where there are any: 1,450 kg, 386 kW at 8,500, 465 Nm at 6,300, 860 kg downforce at 285 km/h.
export const CAR = { m: 1525, Iz: 2150, a: 1.52, b: 0.937, tf: 0.79, tr: 0.775, h: 0.44, R: 0.36, front: 0.38, aero: 1.32, aeroF: 0.36, cda: 0.95, roll: 0.55, idle: 850, cut: 9000 };
const TORQUE = [[0, 0], [800, 230], [2000, 330], [3000, 385], [4000, 405], [5000, 432], [6300, 465], [7200, 455], [8500, 434], [9000, 402], [9400, 0]];
const torque = (r) => { let i = 1; while (i < TORQUE.length - 1 && TORQUE[i][0] < r) i++; const [a, x] = TORQUE[i - 1], [b, y] = TORQUE[i]; return x + (y - x) * clamp((r - a) / (b - a), 0, 1); };
const C = 1.38, B = Math.tan(Math.PI / (2 * C)); // tyre curve: peak grip at slip 1, about 84 % of it when sliding fully
const grip = (r) => Math.sin(C * Math.atan(B * r)), KP = 0.085, AF = 0.125, AR = 0.108, SUB = 1 / 480, LOCK = 0.56;
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
export class Car {
  constructor() { this.auto = true; this.assist = true; this.drs = false; this.wet = false; this.drift = false; // drift: show-car setup, more steering lock and less rear grip
    this.idle = CAR.idle; this.cut = CAR.cut; this.park = false; this.reset(0, 0, 0); }
  reset(x, z, yaw) {
    Object.assign(this, { x, z, yaw, u: 0, v: 0, r: 0, w: [0, 0, 0, 0], ax: 0, ay: 0, fx: 0, fy: 0, rpm: this.off ? 0 : this.idle, gear: 1, sport: 0, held: true, launch: false, why: '', clutch: 0, cutT: 0, blipT: 0, wait: 0, steer: 0, steerR: 0, thr: 0, brk: 0, hand: 0, tc: 1, denied: 0, slip: [0, 0, 0, 0], long: [0, 0, 0, 0], surf: [0, 0, 0, 0].map(() => SURF.road), load: [0, 0, 0, 0], limiter: false, hit: 0, at: near(x, z), pitch: 0, pitchV: 0, rollA: 0, rollV: 0, abs: false });
  }
  get speed() { return Math.hypot(this.u, this.v); }
  get kmh() { return this.speed * 3.6; }
  ratio(g = this.gear) { return g < 0 ? -3.42 * FINAL : g ? RATIOS[g - 1] * FINAL : 0; }
  /** Paddles: R, N, 1 to 7. Refused when the engine would be over-revved or would labour. */
  shift(d) {
    if (this.cutT > 0 || this.blipT > 0) return false; const g = this.gear + d; if (g > 7 || g < -1) return false;
    if (g === 0) { if (this.speed > 2.5 && this.gear > 0) return false; this.gear = 0; return true; } if (g < 0) { if (this.speed > 1.5) return false; this.gear = -1; return true; }
    return this.pick(g);
  }
  pick(g) {
    const from = this.gear; if (g === from) return false; if (from > 0) { const n = this.wheelRpm(g); if (g < from && n > this.cut + 100) { this.denied = 1; this.why = 'high'; return false; } if (g > from && n < 1250) { this.denied = 1; this.why = 'low'; return false; } if (g > from) this.cutT = 0.085; else this.blipT = 0.17; }
    this.gear = g; this.wait = g > from ? 0.35 : 0.24; return true;
  }
  /** What the automatic does. sport remembers how hard the car is being driven, so it holds gears between corners. */
  think(road, wr) {
    const { thr, brk, sport } = this, g = this.gear, R = (n) => (road * RATIOS[n - 1]) / RATIOS[g - 1];
    if (thr > 0.9 && g > 1) { let n = g; while (n > 1 && R(n - 1) < this.cut - 1100) n--; if (n < g) return this.pick(n); } // kick-down, straight to the right gear
    const top = this.cut - 130, up = thr > 0.85 ? top : 2700 + (top - 2900) * Math.max(thr * 0.9, sport * 0.75);
    if (g < 7 && brk < 0.1 && wr > up && road > up * (this.drift ? 0.55 : 0.88) && !(Math.abs(this.fy) > 6 && thr < 0.85 && wr < top - 500) && !(thr < 0.05 && sport > 0.5 && wr < top - 300)) return this.pick(g + 1);
    if (g > 1 && (brk > 0.25 ? R(g - 1) < this.cut - 1100 + 200 * brk && (g > 2 || R(1) < 5200) && (sport > 0.35 || R(g - 1) < 4500) : wr < 1500 + 2700 * sport)) return this.pick(g - 1);
  }
  wheelRpm(g = this.gear) { return Math.abs((this.w[2] + this.w[3]) / 2 * this.ratio(g)) * 9.5493; }
  /** in: steer -1..1 (left +), throttle, brake, hand 0..1 */
  step(dt, inp) { let t = Math.min(dt, 0.06); this.hit = 0; while (t > 1e-6) { const h = Math.min(SUB, t); this.sub(h, inp); t -= h; } this.at = near(this.x, this.z, this.at.i); }
  sub(dt, inp) {
    const c = CAR, k = (r) => 1 - Math.exp(-r * dt), sp = this.speed, go = Math.abs(this.u);
    // ---- driver's controls
    const back = this.gear < 0, gas = back && this.auto ? inp.brake : inp.throttle, stopIt = back && this.auto ? inp.throttle : inp.brake;
    this.thr += (gas - this.thr) * k(gas > this.thr ? 14 : 24); this.brk += (stopIt - this.brk) * k(stopIt > this.brk ? 16 : 30); this.hand += ((inp.hand || 0) - this.hand) * k(20);
    // the steering you get depends on speed: full lock when parking, just past the tyres' best angle when fast
    const lock = this.drift ? 0.92 : LOCK, need = Math.atan(((c.a + c.b) * (13 + sp * sp * 0.0085)) / Math.max(20, sp * sp)), range = Math.min(lock, need + (this.drift ? 0.3 : this.assist ? 0.075 : 0.13));
    const slipR = sp > 5 ? Math.atan2(this.v + this.r * c.b, Math.max(3, go)) : 0, extra = Math.sign(slipR) * Math.max(0, Math.abs(slipR) - 0.07); // wheels turn into a slide by themselves, as caster makes them do
    const want = clamp(inp.steer * range - extra * (this.u > 0 ? (this.drift ? 0.95 : 0.85) : 0), -lock, lock); this.steer += clamp((want - this.steer) * k(13), -(this.drift ? 4.5 : 2.6) * dt, (this.drift ? 4.5 : 2.6) * dt);
    this.steerR = this.drift ? 0 : this.steer * lerp(-0.1, 0.07, (go - 10) / 18); // rear-axle steering: against the fronts when slow, with them when fast
    // ---- gearbox and automatic
    if (this.denied > 0) this.denied -= dt; if (this.wait > 0) this.wait -= dt; if (this.cutT > 0) this.cutT -= dt; if (this.blipT > 0) this.blipT -= dt;
    const ratio = this.off ? 0 : this.ratio(), wr = this.wheelRpm();
    const mood = Math.max(this.thr, this.brk * 0.9, Math.min(1, Math.abs(this.fy) / 9)); this.sport += (mood - this.sport) * k(mood > this.sport ? 2.5 : 0.22);
    if (!this.off && this.wait <= 0 && this.cutT <= 0 && this.blipT <= 0) {
      const road = (go / c.R) * Math.abs(ratio) * 9.5493;
      if (this.auto) {
        if (this.gear > 0) { this.think(road, wr); if (!this.park && this.gear === 1 && sp < 0.6 && inp.brake > 0.5 && inp.throttle < 0.1 && !inp.dead) { this.gear = -1; this.wait = 0.4; } }
        else if (inp.throttle > 0.4 && this.u > -1 && !this.park) { this.gear = 1; this.wait = 0.3; }
      } else if (this.gear > 1 && road < 1050) this.pick(this.gear - 1); // even in manual it will not let the engine stall
    }
    // ---- loads on the four tyres (front left, front right, rear left, rear right)
    const q = this.u * this.u, dr = this.drs ? 1 : 0, dn = c.aero * q, dF = dn * c.aeroF * (1 - 0.1 * dr), dR = dn * (1 - c.aeroF) * (1 - 0.55 * dr), L = c.a + c.b, W = c.m * G;
    this.fx += (this.ax - this.fx) * k(18); this.fy += (this.ay - this.fy) * k(18);
    const lx = (c.m * this.fx * c.h) / L, ly = c.m * this.fy * c.h, F0 = W * c.front + dF - lx, R0 = W * (1 - c.front) + dR + lx, tf = (ly * c.roll) / (2 * c.tf), tr = (ly * (1 - c.roll)) / (2 * c.tr); // cornering right loads the left side
    const N = this.load; N[0] = Math.max(60, F0 / 2 + tf); N[1] = Math.max(60, F0 / 2 - tf); N[2] = Math.max(60, R0 / 2 + tr); N[3] = Math.max(60, R0 / 2 - tr);
    // ---- engine and clutch
    if (this.thr > 0.04) this.held = false; else if (sp < 0.3) this.held = true; // stands still until you touch the throttle
    const free = !ratio, slipC = !free && wr < (this.gear === 1 || back ? lerp(this.idle, this.assist ? 6000 : 7000, this.thr) : 1000);
    this.launch = this.assist && this.gear === 1 && sp < 0.6 && this.thr > 0.85 && this.brk > 0.4; // launch control: brake and full throttle together
    if (this.rpm > this.cut) this.limiter = true; else if (this.rpm < this.cut - 190) this.limiter = false;
    const live = this.cutT > 0 || this.limiter || inp.dead ? 0 : 1, pull = torque(Math.max(this.rpm, 900)), rub = 24 + this.rpm * 0.0105;
    if (this.off) this.rpm = Math.max(0, this.rpm - (420 + this.rpm * 3.6) * dt); // the clutches are open, so the car rolls on
    else if (free || this.launch) { // nothing to push: only the engine's own weight and friction
      const hold = this.launch && this.rpm > Math.min(6500, this.cut - 200) ? 0 : 1, low = this.rpm < this.idle ? clamp((this.idle - this.rpm) * 0.8, 0, 90) + rub : 0; this.rpm = Math.max(300, this.rpm + ((live * hold * this.thr * pull + low - rub) / 0.34) * 9.5493 * dt); if (this.thr < 0.02 && this.rpm < this.idle * 1.25) this.rpm += (this.idle - this.rpm) * k(5);
    } else { const target = slipC ? Math.max(this.idle, wr, lerp(this.idle, this.assist ? 6000 : 7000, this.thr)) : wr; this.rpm += (target - this.rpm) * k(slipC ? 8 : this.blipT > 0 ? 20 : this.cutT > 0 ? 32 : 60); }
    let T = this.launch ? 0 : live * this.thr * pull; if (slipC && !this.held && this.thr < 0.05 && this.brk < 0.05 && sp < 1.6 && !inp.dead) T = 14; const drag = !slipC && !free ? rub * (1 - this.thr) : 0; if (this.blipT > 0) T *= 0.4;
    // ---- traction and stability control
    const ks = Math.max(this.long[2], this.long[3]); let hold = [0, 0];
    if (this.assist && !this.drift) {
      this.tc += (clamp(1 - (ks - 0.09) * 8, 0.1, 1) - this.tc) * k(ks > 0.09 ? 60 : 16);
      const lim = (1.25 * G) / Math.max(6, go), ref = clamp((this.u * (this.steer - this.steerR)) / (L + 0.0022 * q), -lim, lim), err = this.r - ref; // turning faster than asked: slow the outside front wheel
      if (sp > 7 && this.u > 0) { const e = Math.max(0, Math.abs(err) - 0.06), s = Math.sign(err); if (e > 0 && s * this.r > 0) { hold[s > 0 ? 1 : 0] = clamp(e * 9000, 0, 3200); this.tc = Math.min(this.tc, clamp(1 - e * 2.6, 0.1, 1)); } }
    } else this.tc = 1;
    T *= this.tc; const Tw = ratio * (T * 0.9 - drag);
    const dw = this.w[2] - this.w[3], lockT = clamp(dw * 420, -1, 1) * Math.min(Math.abs(dw) * 420, 130 + Math.abs(Tw) * 0.38);
    // ---- tyres
    const pos = [[c.a, -c.tf], [c.a, c.tf], [-c.b, -c.tr], [-c.b, c.tr]], cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); let Fx = 0, Fz = 0, M = 0; this.abs = false;
    for (let i = 0; i < 4; i++) {
      const [px, pz] = pos[i], f = i < 2, d = f ? this.steer : this.steerR, cd = Math.cos(d), sd = Math.sin(d), vx = this.u + this.r * pz, vz = this.v - this.r * px, fw = vx * cd - vz * sd, sw = vx * sd + vz * cd;
      const wx = this.x + px * cs + pz * sn, wz = this.z - px * sn + pz * cs; let S = this.surf[i];
      if (this.tick % 8 === i || !this.tick) { const p = near(wx, wz, this.at.i); S = this.surf[i] = surface(p.i, p.d); }
      const Fn = N[i], base = f ? 3050 : 4750, mu = (f ? 1.44 : this.drift ? 1.16 : 1.5) * S.mu * (this.wet && S.mu > 0.9 ? 0.8 : 1) * (1 - 0.055 * (Fn / base - 1)), den = Math.max(Math.abs(fw), 2.6);
      const sl = (this.w[i] * c.R - fw) / den, kx = sl / KP, ky = sw / den / (f ? AF : AR), rho = Math.hypot(kx, ky) + 1e-6, F = mu * Fn * grip(rho), fx = (F * kx) / rho, fz = (-F * ky) / rho; this.long[i] = sl * Math.sign(fw || 1); this.slip[i] = Math.max(0, rho - 1) * clamp(Math.hypot(this.w[i] * c.R - fw, sw) / 5, 0, 1);
      // wheel: drive and brake against the road; solved with its own stiffness so that it stays stable at walking pace
      let bt = this.brk * (f ? 4700 : !this.assist && this.thr > 0.7 && go < 4 ? 0 : 2900) + (f ? 0 : this.hand * 5200) + (f ? hold[i] : 0) + S.drag * Fn * c.R * 0.5; if (this.assist && this.brk > 0.05 && go > 2.5 && sl * Math.sign(fw) < -0.075 && this.hand < 0.3) { bt *= clamp(1 + (sl * Math.sign(fw) + 0.075) * 14, 0.12, 1); this.abs = true; }
      const I = f ? 1.5 : 1.9 + (slipC || free || this.cutT > 0 ? 0 : (0.11 * ratio * ratio) / 2), drive = f ? 0 : Tw / 2 + (i === 2 ? -lockT : lockT), stiff = ((mu * Fn * B * C) / KP / den) * c.R * c.R * (rho < 1 ? 1 : 0.35);
      let w = this.w[i] + (dt * (drive - fx * c.R)) / (I + dt * stiff); const db = (dt * bt) / (I + dt * stiff); w = Math.abs(w) <= db ? 0 : w - Math.sign(w) * db; this.w[i] = w;
      const bx = fx * cd + fz * sd - S.drag * Fn * clamp(vx / 3, -1, 1), bz = -fx * sd + fz * cd - S.drag * Fn * clamp(vz / 3, -1, 1); Fx += bx; Fz += bz; M += pz * bx - px * bz;
    }
    if (this.drift && this.assist && sp > 5) { const over = Math.abs(slipR) - 0.62; if (over > 0 && Math.sign(slipR) * this.r > 0) M -= Math.sign(this.r) * Math.min(1, over * 3) * 9000 + this.r * 2600; } // catches the car before it spins
    this.tick = (this.tick || 0) + 1;
    // ---- air, rolling resistance, body
    Fx -= 0.6 * (c.cda - 0.2 * dr) * this.u * Math.abs(this.u) + 0.012 * W * clamp(this.u * 2, -1, 1); Fz -= 0.6 * 1.7 * this.v * Math.abs(this.v);
    this.ax = Fx / c.m; this.ay = Fz / c.m; this.u += (this.ax - this.r * this.v) * dt; this.v += (this.ay + this.r * this.u) * dt; this.r += (M / c.Iz) * dt;
    if (sp < 0.25 && this.thr < 0.03) { const s = Math.exp(-12 * dt); this.u *= s; this.v *= s; this.r *= s; }
    this.yaw += this.r * dt; const c2 = Math.cos(this.yaw), s2 = Math.sin(this.yaw); this.x += (this.u * c2 + this.v * s2) * dt; this.z += (-this.u * s2 + this.v * c2) * dt;
    // body lean, for the eye: springs and dampers
    this.pitchV += ((this.ax * 0.0021 - this.pitch) * 260 - this.pitchV * 19) * dt; this.pitch += this.pitchV * dt; this.rollV += ((this.ay * -0.0023 - this.rollA) * 260 - this.rollV * 19) * dt; this.rollA += this.rollV * dt;
    if (this.tick % 6 === 0) this.walls(c2, s2);
  }
  /** Barriers: the deepest corner is pushed back and loses speed against the rail. */
  walls(cs, sn) {
    let deep = 0, P = null; for (const [px, pz] of [[2.25, -0.95], [2.25, 0.95], [-2.2, -0.95], [-2.2, 0.95]]) { const wx = this.x + px * cs + pz * sn, wz = this.z - px * sn + pz * cs, p = beyond(wx, wz, this.at.i); if (p.o > deep) { deep = p.o; P = { px, pz, nx: p.nx, nz: p.nz }; } }
    if (!P) return; const { nx, nz } = P; // points back to the road
    this.x += nx * deep; this.z += nz * deep; const bx = nx * cs - nz * sn, bz = nx * sn + nz * cs, vx = this.u + this.r * P.pz, vz = this.v - this.r * P.px, vn = vx * bx + vz * bz; if (vn >= 0) return;
    const { m, Iz } = CAR, hit = (ex, ez, J) => { this.u += (J * ex) / m; this.v += (J * ez) / m; this.r += (J * (P.pz * ex - P.px * ez)) / Iz; }, eff = (ex, ez) => 1 / (1 / m + (P.pz * ex - P.px * ez) ** 2 / Iz), J = -1.22 * vn * eff(bx, bz), tx = -bz, tz = bx, vt = vx * tx + vz * tz;
    hit(bx, bz, J); hit(tx, tz, clamp(-vt * eff(tx, tz), -0.32 * J, 0.32 * J)); this.hit = Math.max(this.hit, -vn);
  }
}
