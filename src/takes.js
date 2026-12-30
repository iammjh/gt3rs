// Engine speed at each moment of the recordings.
import { takes } from './audio.js';
export const bank = { T: null };
takes.then((m) => { bank.T = m.takes; }, () => {});
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const curve = (id, t) => { const c = bank.T[id].rpm; let i = 1; while (i < c.length - 1 && c[i][0] < t) i++; const [a, x] = c[i - 1], [b, y] = c[i]; return x + (y - x) * clamp((t - a) / (b - a || 1), 0, 1); };
export const find = (id, a, b, rpm) => { let best = a, e = 1e9; for (let t = a; t <= b; t += 0.01) { const d = Math.abs(curve(id, t) - rpm); if (d < e) { e = d; best = t; } } return best; };
