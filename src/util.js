export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const dampA = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const approach = (a, b, d) => a < b ? Math.min(a + d, b) : Math.max(a - d, b);
export const hyp = Math.hypot;
export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export const rnd = (a, b, r = Math.random) => a + r() * (b - a);
export function shuffle(a, r = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const $ = id => document.getElementById(id);
export const money = v => '₺' + Math.round(v).toLocaleString('tr-TR');
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export function b64(s) { const t = atob(s.trim()); const a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
export function curve(xs, ys) { return x => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x < xs[i]) return lerp(ys[i - 1], ys[i], (x - xs[i - 1]) / (xs[i] - xs[i - 1])); return ys[ys.length - 1]; }; }
export function weighted(l, r = Math.random) { let t = 0; for (const x of l) t += x.w; let q = r() * t; for (const x of l) if ((q -= x.w) <= 0) return x; return l[l.length - 1]; }
