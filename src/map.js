// Gerçek Nişantepe haritası: yükseklik, yol uzaklık alanı, çarpışma ve rota bulma
import { b64, clamp, hyp, lerp } from './util.js';
export const CURB = 0.13;
export class CityMap {
  constructor(d) {
    this.d = d; [this.x0, this.x1, this.z0, this.z1] = d.b;
    const h = d.h, raw = new Int16Array(b64(h.d).buffer); this.hc = { ...h, a: Float32Array.from(raw, v => v / 100) };
    // 4 m'lik görsel/fizik ızgarası (B-spline'dan örneklenir; tekerlek ile zemin birebir aynı yüzeyi kullanır)
    this.g = 4; this.gx0 = this.x0 - 80; this.gz0 = this.z0 - 80; this.gnx = Math.ceil((this.x1 - this.x0 + 160) / this.g) + 1; this.gnz = Math.ceil((this.z1 - this.z0 + 160) / this.g) + 1;
    const G = this.G = new Float32Array(this.gnx * this.gnz);
    for (let j = 0; j < this.gnz; j++) for (let i = 0; i < this.gnx; i++) G[j * this.gnx + i] = this.spline(this.gx0 + i * this.g, this.gz0 + j * this.g);
    this.names = d.names; this.nodes = d.nodes.map(n => ({ x: n[0] / 10, z: n[1] / 10, e: [] }));
    this.edges = d.edges.map((e, id) => {
      const A = this.nodes[e[0]], B = this.nodes[e[1]], p = [[A.x, A.z]]; for (let i = 0; i < e[6].length; i += 2) p.push([e[6][i] / 10, e[6][i + 1] / 10]); p.push([B.x, B.z]);
      const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      return { id, a: e[0], b: e[1], w: e[2] / 10, c: e[3], name: d.names[e[4]], ow: e[5], p, s, L: s[s.length - 1] };
    });
    for (const e of this.edges) { this.nodes[e.a].e.push(e); if (e.b !== e.a) this.nodes[e.b].e.push(e); }
    this.field(); this.hash(); this.cols = new Map(); this.circ = new Map();
  }
  spline(x, z) {
    const { x0, z0, s, nx, nz, a } = this.hc, u = (x - x0) / s, v = (z - z0) / s, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const b = t => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6], bu = b(f), bv = b(g); let r = 0;
    for (let q = 0; q < 4; q++) { const jj = clamp(j - 1 + q, 0, nz - 1) * nx; for (let p = 0; p < 4; p++) r += bv[q] * bu[p] * a[jj + clamp(i - 1 + p, 0, nx - 1)]; } return r;
  }
  H(x, z) { // üçgen ızgara yüksekliği
    const u = clamp((x - this.gx0) / this.g, 0, this.gnx - 1.001), v = clamp((z - this.gz0) / this.g, 0, this.gnz - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, n = this.gnx, k = j * n + i, G = this.G;
    const a = G[k], b = G[k + 1], c = G[k + n], d = G[k + n + 1]; return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  }
  field() { // yola işaretli uzaklık (negatif = yol içi)
    const R = this.fr = .8, nx = this.fnx = Math.ceil((this.x1 - this.x0) / R), nz = this.fnz = Math.ceil((this.z1 - this.z0) / R), S = this.sd = new Float32Array(nx * nz).fill(20), K = this.sk = new Float32Array(nx * nz).fill(1.7), T = this.st = new Uint8Array(nx * nz), M = 9, k = 3.2;
    for (const e of this.edges) {
      let ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9; for (const p of e.p) { ax = Math.min(ax, p[0]); bx = Math.max(bx, p[0]); az = Math.min(az, p[1]); bz = Math.max(bz, p[1]); }
      const m = e.w / 2 + M, i0 = Math.max(0, Math.floor((ax - m - this.x0) / R)), i1 = Math.min(nx - 1, Math.ceil((bx + m - this.x0) / R)), j0 = Math.max(0, Math.floor((az - m - this.z0) / R)), j1 = Math.min(nz - 1, Math.ceil((bz + m - this.z0) / R)), w = i1 - i0 + 1, t = new Float32Array(w * (j1 - j0 + 1)).fill(1e4);
      for (let q = 1; q < e.p.length; q++) {
        const [px, pz] = e.p[q - 1], [qx, qz] = e.p[q], dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz || 1e-6, a0 = Math.max(i0, Math.floor((Math.min(px, qx) - m - this.x0) / R)), a1 = Math.min(i1, Math.ceil((Math.max(px, qx) + m - this.x0) / R)), c0 = Math.max(j0, Math.floor((Math.min(pz, qz) - m - this.z0) / R)), c1 = Math.min(j1, Math.ceil((Math.max(pz, qz) + m - this.z0) / R));
        for (let j = c0; j <= c1; j++) { const z = this.z0 + (j + .5) * R; for (let i = a0; i <= a1; i++) { const x = this.x0 + (i + .5) * R, u = clamp(((x - px) * dx + (z - pz) * dz) / l, 0, 1), d = hyp(x - px - u * dx, z - pz - u * dz), o = (j - j0) * w + i - i0; if (d < t[o]) t[o] = d; } }
      }
      const parke = e.c === 3 && (e.id * 7919 % 100) < 34 ? 255 : 0, sk = e.c >= 4 ? .22 : e.w < 5.4 ? .9 : 1.7;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = t[(j - j0) * w + i - i0] - e.w / 2; if (d > M) continue; const o = j * nx + i, c = S[o]; if (d < c) { T[o] = parke; K[o] = sk; } const h = Math.max(k - Math.abs(d - c), 0) / k; S[o] = Math.min(d, c) - h * h * k * .25; }
    }
  }
  SD(x, z) { const u = clamp((x - this.x0) / this.fr - .5, 0, this.fnx - 1.01), v = clamp((z - this.z0) / this.fr - .5, 0, this.fnz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * this.fnx + i, S = this.sd; return lerp(lerp(S[k], S[k + 1], f), lerp(S[k + this.fnx], S[k + this.fnx + 1], f), g); }
  surfY(x, z) { const s = this.SD(x, z); return this.H(x, z) + (s > 0 ? Math.min(1, s / .12) * CURB : 0); }
  isParke(x, z) { const i = clamp((x - this.x0) / this.fr | 0, 0, this.fnx - 1), j = clamp((z - this.z0) / this.fr | 0, 0, this.fnz - 1); return this.st[j * this.fnx + i] > 0; }
  // --- kenar arama
  hash() { this.sc = 20; this.sh = new Map(); for (const e of this.edges) for (let i = 1; i < e.p.length; i++) { const [a, b] = e.p[i - 1], [c, d] = e.p[i], n = Math.max(1, Math.ceil(hyp(c - a, d - b) / 10)); let last; for (let t = 0; t <= n; t++) { const k = this.key(lerp(a, c, t / n), lerp(b, d, t / n), 20); if (k === last) continue; last = k; let l = this.sh.get(k); if (!l) this.sh.set(k, l = []); l.push(e, i); } } }
  key(x, z, s) { return Math.floor(x / s) * 4096 + Math.floor(z / s); }
  nearest(x, z, r = 2, filt) { // en yakın yol noktası
    let best = null, bd = 1e9; const cx = Math.floor(x / 20), cz = Math.floor(z / 20);
    for (let q = 0; q <= r; q++) { for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== q) continue; const l = this.sh.get((cx + i) * 4096 + cz + j); if (l) for (let n = 0; n < l.length; n += 2) { const e = l[n]; if (filt && !filt(e)) continue; const k = l[n + 1], [a, b] = e.p[k - 1], [c, d] = e.p[k], dx = c - a, dz = d - b, u = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1e-6), 0, 1), D = hyp(x - a - u * dx, z - b - u * dz); if (D < bd) { bd = D; best = { e, s: e.s[k - 1] + u * (e.s[k] - e.s[k - 1]), d: D, x: a + u * dx, z: b + u * dz, dx, dz }; } } } if (best && bd < q * 20) break; }
    return best;
  }
  at(e, s, o = 0) { // kenar üzerinde s metresi, o kadar sağa kaydırılmış
    s = clamp(s, 0, e.L); let i = 1; while (i < e.s.length - 1 && e.s[i] < s) i++; const [a, b] = e.p[i - 1], [c, d] = e.p[i], l = e.s[i] - e.s[i - 1] || 1e-6, t = (s - e.s[i - 1]) / l, dx = (c - a) / l, dz = (d - b) / l; return { x: a + (c - a) * t - dz * o, z: b + (d - b) * t + dx * o, dx, dz };
  }
  // --- A* rota (yayalar tek yönü önemsemez)
  route(ax, az, bx, bz) {
    const A = this.nearest(ax, az, 5), B = this.nearest(bx, bz, 5); if (!A || !B) return null; const N = this.nodes, SP = [15, 13, 11, 7.5, 5];
    const pts = (e, s0, s1) => { const o = []; if (s0 <= s1) { const p = this.at(e, s0); o.push([p.x, p.z]); for (let i = 0; i < e.s.length; i++) if (e.s[i] > s0 + .5 && e.s[i] < s1 - .5) o.push(e.p[i]); const q = this.at(e, s1); o.push([q.x, q.z]); } else { const r = pts(e, s1, s0); r.reverse(); return r; } return o; };
    if (A.e === B.e && (!A.e.ow || B.s >= A.s)) return this.mk([{ e: A.e, p: pts(A.e, A.s, B.s) }]);
    const g = new Map(), from = new Map(), open = [], push = (n, c, f) => { if (c < (g.get(n) ?? 1e9)) { g.set(n, c); from.set(n, f); open.push([c + hyp(N[n].x - bx, N[n].z - bz) / 15, n]); } };
    if (!A.e.ow) push(A.e.a, A.s / SP[A.e.c], null); push(A.e.b, (A.e.L - A.s) / SP[A.e.c], null); let bestC = 1e9, bestN = -1; const done = new Set();
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [f, n] = open.splice(m, 1)[0]; if (done.has(n)) continue; done.add(n); if (f > bestC) break; const c = g.get(n);
      if (n === B.e.a) { const t = c + B.s / SP[B.e.c]; if (t < bestC) { bestC = t; bestN = n; } } if (n === B.e.b && !B.e.ow) { const t = c + (B.e.L - B.s) / SP[B.e.c]; if (t < bestC) { bestC = t; bestN = n; } }
      for (const e of N[n].e) { const o = e.a === n ? e.b : e.a; if (e.ow && e.a !== n) continue; push(o, c + e.L / SP[e.c] + .6, [n, e]); }
    }
    if (bestN < 0) return null; const seg = []; let n = bestN; seg.push({ e: B.e, p: n === B.e.a && !(n === B.e.b && B.s > B.e.L / 2) ? pts(B.e, 0, B.s) : pts(B.e, B.e.L, B.s) });
    while (from.get(n)) { const [pn, e] = from.get(n); seg.push({ e, p: e.a === pn && e.b === n ? pts(e, 0, e.L) : pts(e, e.L, 0) }); n = pn; } seg.push({ e: A.e, p: n === A.e.b ? pts(A.e, A.s, A.e.L) : pts(A.e, A.s, 0) }); return this.mk(seg.reverse());
  }
  mk(seg) { const P = [], turns = []; let L = 0; const S = [];
    for (let k = 0; k < seg.length; k++) { const q = seg[k].p; for (let i = 0; i < q.length; i++) { const p = q[i], l = P[P.length - 1]; if (l) { const d = hyp(p[0] - l[0], p[1] - l[1]); if (d < .3) continue; L += d; } P.push(p); S.push(L); }
      if (k < seg.length - 1) { const a = q[q.length - 2] || q[0], b = q[q.length - 1], n = seg[k + 1].p, c = n[1] || n[0], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); let t = v - u; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; if (Math.abs(t) > .5 || seg[k].e.name !== seg[k + 1].e.name && Math.abs(t) > .3) turns.push({ s: L, a: t, name: seg[k + 1].e.name, x: b[0], z: b[1] }); } }
    return { p: P, s: S, L, turns }; }
  // --- çarpışma
  addWall(ax, az, bx, bz) { const l = hyp(bx - ax, bz - az); if (l < .05) return; const w = { ax, az, bx, bz, l, tx: (bx - ax) / l, tz: (bz - az) / l }; w.nx = w.tz; w.nz = -w.tx; const n = Math.ceil(l / 5); let last; for (let i = 0; i <= n; i++) { const k = this.key(lerp(ax, bx, i / n), lerp(az, bz, i / n), 10); if (k === last) continue; last = k; let a = this.cols.get(k); if (!a) this.cols.set(k, a = []); if (!a.includes(w)) a.push(w); } return w; }
  addPoly(p) { let A = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; A += p[i][0] * q[1] - q[0] * p[i][1]; } if (A < 0) p = p.slice().reverse(); for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; this.addWall(p[i][0], p[i][1], q[0], q[1]); } }
  addCircle(x, z, r, o) { const c = { x, z, r, ...o }, k = this.key(x, z, 10); let a = this.circ.get(k); if (!a) this.circ.set(k, a = []); a.push(c); return c; }
  collide(x, z, r, cb) { // cb(nx,nz,derinlik,px,pz,nesne)
    const cx = Math.floor(x / 10), cz = Math.floor(z / 10), seen = new Set();
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (cx + i) * 4096 + cz + j, W = this.cols.get(k), C = this.circ.get(k);
      if (W) for (const w of W) { if (seen.has(w)) continue; seen.add(w); const t = (x - w.ax) * w.tx + (z - w.az) * w.tz, d = (x - w.ax) * w.nx + (z - w.az) * w.nz; if (t >= 0 && t <= w.l) { if (d < r && d > -1.1) cb(w.nx, w.nz, r - d, x - w.nx * d, z - w.nz * d, w); } else if (d > -.6) { const qx = t < 0 ? w.ax : w.bx, qz = t < 0 ? w.az : w.bz, D = hyp(x - qx, z - qz); if (D < r && D > 1e-4) cb((x - qx) / D, (z - qz) / D, r - D, qx, qz, w); } }
      if (C) for (const c of C) { if (c.off) continue; const D = hyp(x - c.x, z - c.z); if (D < r + c.r && D > 1e-4) cb((x - c.x) / D, (z - c.z) / D, r + c.r - D, c.x + (x - c.x) / D * c.r, c.z + (z - c.z) / D * c.r, c); } }
  }
  ray(ax, az, bx, bz) { // duvarla ilk kesişme oranı (kamera için)
    let best = 1; const L = hyp(bx - ax, bz - az), n = Math.ceil(L / 6), seen = new Set(); for (let s = 0; s <= n; s++) { const x = lerp(ax, bx, s / n), z = lerp(az, bz, s / n), cx = Math.floor(x / 10), cz = Math.floor(z / 10); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const W = this.cols.get((cx + i) * 4096 + cz + j); if (W) for (const w of W) { if (seen.has(w)) continue; seen.add(w); const dx = bx - ax, dz = bz - az, q = dx * w.tz - dz * w.tx; if (Math.abs(q) < 1e-6) continue; const ex = w.ax - ax, ez = w.az - az, t = (ex * w.tz - ez * w.tx) / q, u = (ex * dz - ez * dx) / q; if (t > 0 && t < best && u >= 0 && u <= w.l) best = t; } } } return best;
  }
}
