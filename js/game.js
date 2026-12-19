import * as THREE from '../lib/three.module.min.js';

// =====================================================================
//  YARDIMCILAR
// =====================================================================
const $ = id => document.getElementById(id);
const rand = Math.random;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const srand = mulberry32(20261218); // dünya her seferinde aynı şehir olsun diye sabit tohum
const pick = (arr, r = rand) => arr[Math.floor(r() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
function angleLerp(a, b, t) { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * t; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const stars = s => '★'.repeat(s) + '☆'.repeat(5 - s);
const fmtMoney = v => '₺' + Math.round(v).toLocaleString('tr-TR');
function weighted(list) { let t = 0; for (const x of list) t += x.w; let r = rand() * t; for (const x of list) { r -= x.w; if (r <= 0) return x; } return list[list.length - 1]; }

// =====================================================================
//  OYUN VERİLERİ
// =====================================================================
const RANKS = [
  { name: 'Çaylak Kurye',     xp: 0,     cap: 2, zone: 1, badge: '🥉', color: 0xf2a516, perk: 'Depo çevresinde kısa teslimatlar.' },
  { name: 'Kurye',            xp: 250,   cap: 3, zone: 2, badge: '🥈', color: 0xe8862a, perk: '3 paket kapasite · Kırılgan ve ağır paketler · Daha geniş bölge' },
  { name: 'Kıdemli Kurye',    xp: 800,   cap: 4, zone: 3, badge: '🥇', color: 0xd9472b, perk: '4 paket kapasite · Ekspres siparişler · Tüm şehir' },
  { name: 'Usta Kurye',       xp: 1800,  cap: 5, zone: 3, badge: '🎖️', color: 0x2b7bd9, perk: '5 paket kapasite · Soğuk zincir paketler' },
  { name: 'Bölge Sorumlusu',  xp: 3500,  cap: 6, zone: 3, badge: '🏅', color: 0x2bb673, perk: '6 paket kapasite · Değerli (VIP) paketler' },
  { name: 'Lojistik Şefi',    xp: 6000,  cap: 7, zone: 3, badge: '⭐', color: 0x7b3fc4, perk: '7 paket kapasite · Kazançlarda ek prim' },
  { name: 'Kargo Efsanesi',   xp: 10000, cap: 8, zone: 3, badge: '👑', color: 0x111111, perk: '8 paket kapasite · Şehrin efsanesi sensin' },
];

const TYPES = {
  standard: { name: 'Standart',     icon: '📦', color: 0xc49a6c, pay: 1.0, xp: 1.0, minRank: 0, w: 6,   dmg: 0.015 },
  fragile:  { name: 'Kırılgan',     icon: '🍷', color: 0xf3e6c4, pay: 1.4, xp: 1.3, minRank: 1, w: 2.2, dmg: 0.07 },
  heavy:    { name: 'Ağır',         icon: '🏋️', color: 0x7a5a3a, pay: 1.5, xp: 1.3, minRank: 1, w: 2,   dmg: 0.01, slow: 0.58, scale: 1.35 },
  express:  { name: 'Ekspres',      icon: '⚡', color: 0xf2c230, pay: 1.8, xp: 1.5, minRank: 2, w: 2,   dmg: 0.02, timed: true },
  cold:     { name: 'Soğuk Zincir', icon: '🧊', color: 0x7ec8e3, pay: 1.6, xp: 1.4, minRank: 3, w: 1.5, dmg: 0.02, decay: true },
  valuable: { name: 'Değerli',      icon: '💎', color: 0x9b59b6, pay: 2.6, xp: 1.8, minRank: 4, w: 1,   dmg: 0.09 },
};

const WEATHERS = {
  sunny:  { name: 'Güneşli',  icon: '☀️', light: 1.0,  fog: [110, 380], grip: 1.0,  rain: false, pay: 1.0,  sky: null },
  cloudy: { name: 'Bulutlu',  icon: '☁️', light: 0.62, fog: [80, 290],  grip: 1.0,  rain: false, pay: 1.0,  sky: 0x9aa6b2 },
  rain:   { name: 'Yağmurlu', icon: '🌧️', light: 0.45, fog: [45, 200],  grip: 0.68, rain: true,  pay: 1.15, sky: 0x6c7682 },
  fog:    { name: 'Sisli',    icon: '🌫️', light: 0.55, fog: [6, 80],    grip: 0.9,  rain: false, pay: 1.2,  sky: 0xb9c0c6 },
};

const UPGRADES = {
  engine: { name: 'Motor',      icon: '⚙️', desc: '+3 m/s azami hız',           costs: [300, 800, 1800] },
  susp:   { name: 'Süspansiyon', icon: '🛞', desc: 'Paket hasarı %20 azalır',     costs: [250, 650, 1500] },
  shelf:  { name: 'Bagaj Rafı', icon: '🗄️', desc: '+1 paket kapasitesi',          costs: [500, 1300, 3000] },
};

const H_STREETS = ['Lale', 'Gül', 'Menekşe', 'Papatya', 'Zambak', 'Nergis', 'Kardelen', 'Orkide'].map(s => s + ' Sokak');
const V_STREETS = ['Akasya', 'Çınar', 'Ihlamur', 'Cumhuriyet', 'İstiklal', 'Barış', 'Defne', 'Zeytin'].map(s => s + ' Caddesi');
const FIRST = ['Ayşe', 'Mehmet', 'Fatma', 'Ahmet', 'Zeynep', 'Mustafa', 'Elif', 'Emre', 'Hatice', 'Murat', 'Selin', 'Burak', 'Deniz', 'Can', 'Ece', 'Kemal', 'Gamze', 'Oğuz', 'Sevgi', 'Tolga', 'Derya', 'Yusuf', 'Merve', 'Hakan', 'Esra', 'Serkan', 'Nur', 'Cem', 'Pınar', 'Volkan', 'Berk', 'İrem', 'Okan', 'Leyla', 'Sinan', 'Gizem'];
const LAST = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Erdem', 'Güneş', 'Tekin'];
const NOTES = ['Zile basmayın, bebek uyuyor.', 'Kapı önüne bırakabilirsiniz.', 'Köpeğim havlar ama ısırmaz.', 'Lütfen dikkatli taşıyın!', 'Bana elden teslim edin.', 'Acil lazım!', 'Doğum günü hediyesi, sürpriz!', 'Kapı zili bozuk, kapıyı çalın.', 'Evdeyim, bekliyorum.', 'Annem teslim alacak.', '', '', ''];
const REACT = {
  5: ['Harikasın, çok teşekkürler!', 'Tam zamanında, süpersin!', 'En iyi kurye sensin!', 'Mükemmel hizmet!', 'Eline sağlık!'],
  4: ['Teşekkürler, iyi günler.', 'Gayet iyi, sağ ol.', 'Güzel, teşekkür ederim.'],
  3: ['İdare eder.', 'Biraz gecikti ama olsun.', 'Eh, geldi sonunda.'],
  2: ['Paket biraz hasarlı...', 'Bu ne hal böyle?', 'Pek memnun kalmadım.'],
  1: ['Berbat! Şikâyet edeceğim!', 'Kutu paramparça olmuş!', 'Bir daha sizden almam!'],
};

// =====================================================================
//  KAYIT
// =====================================================================
const SAVE_KEY = 'kargo_sim_save_v1';
function defaultSave() { return { xp: 0, money: 0, deliveries: 0, starsSum: 0, shifts: 0, perfectShifts: 0, upgrades: { engine: 0, susp: 0, shelf: 0 }, recent: [], visits: {}, tod: 8.5, earned: 0 }; }
let save = (() => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s.xp === 'number') return Object.assign(defaultSave(), s); } catch (e) { } return defaultSave(); })();
function persist() { try { save.tod = tod; localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }
function rankIndex(xp = save.xp) { let r = 0; for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) r = i; return r; }
const capacity = () => RANKS[rankIndex()].cap + save.upgrades.shelf;
const vanMaxSpeed = () => 20 + save.upgrades.engine * 3 + rankIndex() * 0.6;

// =====================================================================
//  RENDER
// =====================================================================
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec9f0);
scene.fog = new THREE.Fog(0x8ec9f0, 110, 380);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight(0xd8ecff, 0x4f6b35, 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 320 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
function textTexture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// =====================================================================
//  ŞEHİR
// =====================================================================
const N = 7, B = 60, R = 14, STEP = B + R, W = N * STEP + R, HALF = W / 2;
const roadPos = k => -HALF + R / 2 + k * STEP;
const blockC = i => -HALF + R + B / 2 + i * STEP;
const DEPOT_I = 3, DEPOT_J = 3;
function inBlock(x, z) {
  const u = (x + HALF - R) / STEP, v = (z + HALF - R) / STEP;
  if (u < 0 || v < 0 || u >= N || v >= N) return false;
  return (u - Math.floor(u)) * STEP < B && (v - Math.floor(v)) * STEP < B;
}
const groundY = (x, z) => inBlock(x, z) ? 0.2 : 0;

const colliders = [];   // statik engeller {x0,x1,z0,z1}
let rwColliders = [];   // yol çalışması engelleri
function addBox(cx, cz, hx, hz, list = colliders) { const c = { x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz }; list.push(c); return c; }

// Zemin
{
  const g = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), lam(0x5d9a45)); g.rotation.x = -Math.PI / 2; g.position.y = -0.06; g.receiveShadow = true; scene.add(g);
  const a = new THREE.Mesh(new THREE.PlaneGeometry(W, W), lam(0x3b3d42)); a.rotation.x = -Math.PI / 2; a.position.y = 0.04; a.receiveShadow = true; scene.add(a);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
function setInst(mesh, i, x, y, z, ry, sx, sy, sz) { _p.set(x, y, z); _q.setFromEuler(_e.set(0, ry, 0)); _s.set(sx, sy, sz); _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m); }
function localToWorld(h, lx, lz) { const c = Math.cos(h.rot), s = Math.sin(h.rot); return [h.x + lx * c + lz * s, h.z - lx * s + lz * c]; }

// Bloklar (kaldırım + çim)
const parkBlocks = new Set();
while (parkBlocks.size < 3) { const i = Math.floor(srand() * N), j = Math.floor(srand() * N); if (Math.max(Math.abs(i - DEPOT_I), Math.abs(j - DEPOT_J)) >= 1) parkBlocks.add(i + ',' + j); }
{
  const boxG = new THREE.BoxGeometry(1, 1, 1);
  const side = new THREE.InstancedMesh(boxG, lam(0xb9b7ae), N * N);
  const grass = new THREE.InstancedMesh(boxG, lam(0xffffff), N * N);
  let k = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    setInst(side, k, blockC(i), 0.1, blockC(j), 0, B, 0.2, B);
    setInst(grass, k, blockC(i), 0.205, blockC(j), 0, B - 5, 0.02, B - 5);
    const isDepot = i === DEPOT_I && j === DEPOT_J;
    grass.setColorAt(k, _c.set(isDepot ? 0x55585c : parkBlocks.has(i + ',' + j) ? 0x4f9a3a : 0x6aa84f));
    k++;
  }
  side.receiveShadow = grass.receiveShadow = true;
  scene.add(side, grass);

  // şerit çizgileri
  const dashes = [];
  for (let l = 0; l <= N; l++) for (let x = -HALF; x < HALF; x += 6) {
    const cx = x + 1.5; let inter = false;
    for (let k2 = 0; k2 <= N; k2++) if (Math.abs(cx - roadPos(k2)) < R / 2 + 1) inter = true;
    if (!inter) { dashes.push([cx, roadPos(l), 0]); dashes.push([roadPos(l), cx, 1]); }
  }
  const dm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), lam(0xeeeeee), dashes.length);
  dashes.forEach((d, i) => setInst(dm, i, d[0], 0.07, d[1], d[2] ? Math.PI / 2 : 0, 3, 1, 0.3));
  dm.receiveShadow = true; scene.add(dm);
}

// Evler
const houses = [];
const trees = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  const cx = blockC(i), cz = blockC(j);
  if (i === DEPOT_I && j === DEPOT_J) continue;
  if (parkBlocks.has(i + ',' + j)) {
    for (let t = 0; t < 22; t++) trees.push([cx + (srand() - .5) * (B - 10), cz + (srand() - .5) * (B - 10), 0.8 + srand() * 0.7]);
    continue;
  }
  const slots = [
    { side: 'S', lx: -14 }, { side: 'S', lx: 14 }, { side: 'N', lx: -14 }, { side: 'N', lx: 14 }, { side: 'E', lx: 0 }, { side: 'W', lx: 0 },
  ];
  for (const sl of slots) {
    const ew = sl.side === 'E' || sl.side === 'W';
    const w = ew ? 13 + srand() * 5 : 14 + srand() * 6, d = 11 + srand() * 3;
    const off = 30 - 4 - d / 2;
    if (srand() < 0.07) { trees.push([cx + (ew ? (sl.side === 'E' ? 1 : -1) * off : sl.lx), cz + (ew ? 0 : (sl.side === 'S' ? 1 : -1) * off), 1.1]); continue; }
    const tall = srand() < 0.35;
    const h = tall ? 7.8 + srand() * 1.8 : 4.8 + srand() * 1.5;
    let x, z, rot, street, odd, key;
    if (sl.side === 'S') { x = cx + sl.lx; z = cz + off; rot = 0; street = H_STREETS[j + 1]; odd = true; key = x; }
    else if (sl.side === 'N') { x = cx + sl.lx; z = cz - off; rot = Math.PI; street = H_STREETS[j]; odd = false; key = x; }
    else if (sl.side === 'E') { x = cx + off; z = cz; rot = Math.PI / 2; street = V_STREETS[i + 1]; odd = true; key = z; }
    else { x = cx - off; z = cz; rot = -Math.PI / 2; street = V_STREETS[i]; odd = false; key = z; }
    const hs = { id: houses.length, x, z, rot, w, d, h, floors: tall ? 2 : 1, street, odd, key, bi: i, bj: j,
      roofH: 2.2 + srand() * 1.4, chimney: srand() < 0.5,
      color: pick([0xf4e1c1, 0xe9c9a8, 0xd8e2dc, 0xf2d0a9, 0xcfe0e8, 0xf6f1e7, 0xe3b5a4, 0xc9d7b8, 0xefd9a0, 0xd6c4e0], srand),
      roof: pick([0x9c3b2f, 0x6b3a2a, 0x3f4a5a, 0x8a5a2b, 0x4d5d3a, 0xa0522d], srand),
      owner: pick(FIRST, srand) + ' ' + pick(LAST, srand) };
    const [dx, dz] = localToWorld(hs, 0, d / 2 + 2.3); hs.dx = dx; hs.dz = dz;
    const [ddx, ddz] = localToWorld(hs, 0, d / 2 + 0.07); hs.doorX = ddx; hs.doorZ = ddz;
    const ex = ew ? d / 2 : w / 2, ez = ew ? w / 2 : d / 2;
    addBox(x, z, ex, ez);
    houses.push(hs);
  }
  // arka bahçe ağaçları
  for (let t = 0; t < 2; t++) trees.push([cx + (srand() - .5) * 18, cz + (srand() - .5) * 16, 0.9 + srand() * 0.5]);
}
// Numaralar
{
  const groups = {};
  for (const h of houses) (groups[h.street] ||= []).push(h);
  for (const arr of Object.values(groups)) {
    arr.filter(h => h.odd).sort((a, b) => a.key - b.key).forEach((h, i) => h.no = 2 * i + 1);
    arr.filter(h => !h.odd).sort((a, b) => a.key - b.key).forEach((h, i) => h.no = 2 * i + 2);
  }
  for (const h of houses) h.addr = `${h.street} No:${h.no}`;
}
// Ev meshleri
const windowMat = new THREE.MeshLambertMaterial({ color: 0x3a4a5c, emissive: 0xffd27a, emissiveIntensity: 0 });
{
  const n = houses.length;
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lam(0xffffff), n);
  const roof = new THREE.InstancedMesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), lam(0xffffff), n);
  const door = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lam(0x5a3a22), n);
  const wins = [], chims = [];
  houses.forEach((h, i) => {
    setInst(body, i, h.x, 0.2, h.z, h.rot, h.w, h.h, h.d); body.setColorAt(i, _c.set(h.color));
    setInst(roof, i, h.x, 0.2 + h.h, h.z, h.rot, h.w + 0.8, h.roofH, h.d + 0.8); roof.setColorAt(i, _c.set(h.roof));
    setInst(door, i, h.doorX, 1.5, h.doorZ, h.rot, 1.6, 2.6, 0.14);
    const fz = h.d / 2 + 0.06;
    const ys = h.floors === 2 ? [2.4, 5.8] : [2.6];
    for (const y of ys) for (const lx of [-h.w * 0.3, h.w * 0.3]) { const [wx, wz] = localToWorld(h, lx, fz); wins.push([wx, y, wz, h.rot, 1.8, 1.3, 0.1]); }
    if (h.floors === 2) { const [wx, wz] = localToWorld(h, 0, fz); wins.push([wx, 5.8, wz, h.rot, 1.4, 1.3, 0.1]); }
    for (const sx of [-1, 1]) { const [wx, wz] = localToWorld(h, sx * (h.w / 2 + 0.06), 0); wins.push([wx, 2.6, wz, h.rot, 0.1, 1.3, 1.8]); }
    if (h.chimney) { const [cx, cz] = localToWorld(h, h.w * 0.25, -h.d * 0.12); chims.push([cx, 0.2 + h.h + h.roofH * 0.2, cz, h.rot, 0.8, h.roofH * 0.8, 0.8]); }
  });
  const win = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), windowMat, wins.length);
  wins.forEach((w, i) => setInst(win, i, ...w));
  const chim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lam(0x7a4a3a), chims.length);
  chims.forEach((w, i) => setInst(chim, i, ...w));
  for (const m of [body, roof, door, chim]) { m.castShadow = true; m.receiveShadow = true; }
  scene.add(body, roof, door, win, chim);
}

// =====================================================================
//  DEPO (KARGO MERKEZİ)
// =====================================================================
const COUNTER = { x: 0, z: -9.6 };
const TERMINAL = { x: -12, z: -9.2 };
const VAN_SPAWN = { x: 7, z: 3, h: 0 };
const PLAYER_SPAWN = { x: 0, z: -7.5 };
let counterIcon;
{
  const g = new THREE.Group(); scene.add(g);
  const wallM = lam(0xe8e2d6), trimM = lam(0xf08c14);
  const box = (w, h, d, x, y, z, m = wallM, col = true, shadow = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; g.add(b); if (col) addBox(x, z, w / 2, d / 2); return b; };
  // zemin + otopark
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(56, 32), lam(0x45474c)); lot.rotation.x = -Math.PI / 2; lot.position.set(0, 0.222, 12); lot.receiveShadow = true; g.add(lot);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), lam(0xcfc8b8)); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.224, -17); fl.receiveShadow = true; g.add(fl);
  for (let i = -3; i <= 3; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 7), lam(0xffffff)); l.rotation.x = -Math.PI / 2; l.position.set(i * 4 + 2, 0.226, 3); g.add(l); }
  // duvarlar
  box(34, 8, 0.6, 0, 4.2, -28);
  box(0.6, 8, 22, -17, 4.2, -17);
  box(0.6, 8, 22, 17, 4.2, -17);
  box(11, 8, 0.6, -11.5, 4.2, -6);
  box(11, 8, 0.6, 11.5, 4.2, -6);
  box(12, 3, 0.6, 0, 6.7, -6, wallM, false);
  box(35.5, 0.6, 23.5, 0, 8.4, -17, lam(0x8a8f96), false);
  box(35.6, 0.8, 0.7, 0, 7.6, -5.6, trimM, false, false);
  // tabela
  const signTex = textTexture(1024, 160, (x, w, h) => { x.fillStyle = '#f08c14'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = 'bold 92px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('📦 KARGO MERKEZİ', w / 2, h / 2 + 6); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.8), new THREE.MeshBasicMaterial({ map: signTex })); sign.position.set(0, 10.3, -5.7); g.add(sign);
  const signPole = box(18.4, 3.2, 0.3, 0, 10.3, -5.9, trimM, false);
  // tezgah + raflar
  box(9, 1.15, 1.4, 0, 0.78, -12, lam(0x9b6b3e));
  box(9.4, 0.12, 1.7, 0, 1.4, -12, lam(0x6e4a2a), false);
  const boxM = [lam(0xc49a6c), lam(0xb5875a), lam(0xd4aa7a)];
  for (let s = -1; s <= 1; s++) {
    box(8, 5, 1.6, s * 10, 2.7, -26.6, lam(0x5b6470));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (srand() < 0.8) { const sz = 0.9 + srand() * 0.5; const b = new THREE.Mesh(new THREE.BoxGeometry(sz * 1.4, sz, sz), boxM[(r + c) % 3]); b.position.set(s * 10 - 3 + c * 2, 0.7 + r * 1.65 + sz / 2, -25.4); b.castShadow = true; g.add(b); }
  }
  for (let i = 0; i < 9; i++) { const sz = 0.8 + srand() * 0.6; const b = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), boxM[i % 3]); b.position.set(-14 + srand() * 4, 0.2 + sz / 2 + (i % 3) * 0.01, -24 + srand() * 6); b.rotation.y = srand(); b.castShadow = true; g.add(b); }
  addBox(-12, -21, 2.6, 3.4);
  // terminal
  box(1.4, 1.6, 1, TERMINAL.x, 1.0, TERMINAL.z - 1.4, lam(0x2d3540));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial({ color: 0x3cff8a })); scr.position.set(TERMINAL.x, 1.65, TERMINAL.z - 0.88); scr.rotation.x = -0.4; g.add(scr);
  // iç ışık
  const pl = new THREE.PointLight(0xfff1d6, 60, 40, 1.4); pl.position.set(0, 7, -17); g.add(pl);
  // tezgah üstünde dönen paket simgesi
  counterIcon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshLambertMaterial({ color: 0xffb030, emissive: 0xff8c00, emissiveIntensity: 0.6 }));
  counterIcon.position.set(0, 3, -12); g.add(counterIcon);
  // depo bloğu ağaçları
  for (const t of [[-25, -25], [25, -25], [-25, 25], [25, 25], [-25, -10], [25, -10]]) trees.push([t[0], t[1], 1.1]);
}

// Ağaçlar
{
  const n = trees.length;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 6).translate(0, 0.5, 0), lam(0x6b4a2b), n);
  const leaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lam(0xffffff), n);
  trees.forEach((t, i) => {
    const [x, z, s] = t; const th = 2.2 * s;
    setInst(trunk, i, x, 0.2, z, 0, s, th, s);
    setInst(leaf, i, x, 0.2 + th + 1.3 * s, z, srand() * 3, 2.2 * s, 2.4 * s, 2.2 * s);
    leaf.setColorAt(i, _c.setHSL(0.27 + srand() * 0.08, 0.5, 0.28 + srand() * 0.1));
    addBox(x, z, 0.45 * s, 0.45 * s);
  });
  trunk.castShadow = leaf.castShadow = true;
  scene.add(trunk, leaf);
}

// Sokak lambaları
const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff3c0, emissive: 0xffe08a, emissiveIntensity: 0 });
{
  const pos = [];
  for (let k = 0; k <= N; k++) for (let l = 0; l <= N; l++) for (const [sx, sz] of [[1, 1], [-1, -1]]) {
    const x = roadPos(k) + sx * (R / 2 + 1.2), z = roadPos(l) + sz * (R / 2 + 1.2);
    if (inBlock(x, z)) pos.push([x, z]);
  }
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 6).translate(0, 3, 0), lam(0x444a50), pos.length);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.35, 0.7), lampMat, pos.length);
  pos.forEach((p, i) => { setInst(pole, i, p[0], 0.2, p[1], 0, 1, 1, 1); setInst(head, i, p[0], 6.3, p[1], 0, 1, 1, 1); addBox(p[0], p[1], 0.2, 0.2); });
  pole.castShadow = true; scene.add(pole, head);
}

// Şehir sınırı
const LIMIT = HALF + 18;

// =====================================================================
//  MİNİBÜS
// =====================================================================
const van = { x: VAN_SPAWN.x, z: VAN_SPAWN.z, y: 0.2, heading: VAN_SPAWN.h, speed: 0, steer: 0, wheels: [], frontPivots: [] };
const vanBodyMat = lam(RANKS[rankIndex()].color); // rütbe rengi: yan şerit
{
  // Kompakt panelvan (Courier tipi): eğimli kısa kaput, yüksek düz tavan, penceresiz yük bölümü
  const g = new THREE.Group();
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const WID = 1.9;
  // yan profil (x = ileri, y = yukarı) -> genişlik boyunca ekstrüzyon
  const profile = (pts, width) => {
    const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 })
      .rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
  };
  const white = lam(0xf4f5f2);
  add(profile([[-2.25, 0.42], [2.2, 0.42], [2.3, 0.62], [2.28, 0.95], [2.05, 1.12], [1.3, 1.3], [0.45, 1.98], [0.2, 2.05], [-2.15, 2.05], [-2.25, 1.95]], WID), white, 0, 0, 0);
  // camlar (ön cam + ön kapı camları tek parça, gövdeden biraz geniş)
  const glass = lam(0x1a2633, { emissive: 0x0a1520 });
  add(profile([[1.27, 1.33], [0.5, 1.95], [-0.55, 1.95], [-0.55, 1.4], [0.35, 1.33]], WID + 0.02), glass, 0, 0, 0);
  // B direği ve tavan çizgisi
  add(new THREE.BoxGeometry(WID + 0.1, 0.72, 0.1), white, 0, 1.66, -0.6);
  // siyah alt kaplama, tamponlar, çamurluk kaplamaları
  const black = lam(0x232527);
  add(new THREE.BoxGeometry(WID + 0.12, 0.32, 0.25), black, 0, 0.58, 2.28);
  add(new THREE.BoxGeometry(WID + 0.12, 0.32, 0.22), black, 0, 0.58, -2.3);
  add(new THREE.BoxGeometry(WID + 0.1, 0.16, 3.0), black, 0, 0.5, 0);
  for (const [x, z] of [[1, 1.4], [-1, 1.4], [1, -1.4], [-1, -1.4]]) add(new THREE.BoxGeometry(0.06, 0.55, 1.05), black, x * (WID / 2 + 0.03), 0.72, z);
  // ızgara + farlar
  add(new THREE.BoxGeometry(1.0, 0.22, 0.08), black, 0, 0.92, 2.3);
  const hl = lam(0xffffff, { emissive: 0xfff2c0, emissiveIntensity: 0.4 });
  for (const sx of [-1, 1]) { const h = add(new THREE.BoxGeometry(0.42, 0.2, 0.3), hl, sx * 0.68, 1.0, 2.17); h.rotation.x = -0.35; h.rotation.y = sx * 0.25; }
  // stoplar (arka köşelerde dikey)
  const tl = lam(0xaa0000, { emissive: 0xff0000, emissiveIntensity: 0.5 });
  van.tailMat = tl;
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.2, 0.62, 0.06), tl, sx * 0.82, 1.3, -2.3);
  // arka kapı çizgisi + kolu
  add(new THREE.BoxGeometry(0.03, 1.5, 0.03), black, 0, 1.25, -2.3);
  add(new THREE.BoxGeometry(0.25, 0.06, 0.05), black, 0.18, 1.25, -2.31);
  // yan aynalar
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.22, 0.2, 0.12), black, sx * (WID / 2 + 0.12), 1.45, 1.1);
  // kapı kolları
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.05, 0.2), black, sx * (WID / 2 + 0.02), 1.25, 0.1);
  // rütbe renginde yan şerit
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.02, 0.16, 4.35), vanBodyMat, sx * (WID / 2 + 0.045), 0.95, -0.02);
  // yan logo (yük bölümü)
  const logo = textTexture(512, 192, (x, w, h) => { x.fillStyle = '#f4f5f2'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d2b3a'; x.font = 'bold 92px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('📦 KARGO', w / 2, h / 2 - 8); x.font = '28px sans-serif'; x.fillText('hızlı · güvenli · kapına', w / 2, h - 24); });
  const lm = new THREE.MeshLambertMaterial({ map: logo });
  const l1 = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.8), lm); l1.position.set(WID / 2 + 0.045, 1.5, -1.3); l1.rotation.y = Math.PI / 2; g.add(l1);
  const l2 = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.8), lm); l2.position.set(-WID / 2 - 0.045, 1.5, -1.3); l2.rotation.y = -Math.PI / 2; g.add(l2);
  const backLogo = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), lm); backLogo.position.set(0, 1.75, -2.33); backLogo.rotation.y = Math.PI; g.add(backLogo);
  // tekerlekler
  const wg = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 16).rotateZ(Math.PI / 2);
  const wm = lam(0x151515), rim = lam(0xb8bcc2);
  for (const [x, z] of [[0.83, 1.4], [-0.83, 1.4], [0.83, -1.4], [-0.83, -1.4]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.38, z); g.add(pivot);
    const w = new THREE.Mesh(wg, wm); w.castShadow = true; pivot.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10).rotateZ(Math.PI / 2), rim); w.add(hub);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.36, 0.07), rim); w.add(spoke);
    van.wheels.push(w); if (z > 0) van.frontPivots.push(pivot);
  }
  const spot = new THREE.SpotLight(0xfff2d0, 0, 55, 0.6, 0.5, 1.2);
  spot.position.set(0, 1.0, 2.4); spot.target.position.set(0, 0, 14); g.add(spot); g.add(spot.target);
  van.spot = spot;
  van.mesh = g; scene.add(g);
}
const vanFwd = () => [Math.sin(van.heading), Math.cos(van.heading)];
function vanLocal(lx, lz) { const c = Math.cos(van.heading), s = Math.sin(van.heading); return [van.x + lx * c + lz * s, van.z - lx * s + lz * c]; }
const trunkPos = () => vanLocal(0, -3.0);
const vanDoorPos = () => vanLocal(1.65, 0.6);

// =====================================================================
//  OYUNCU
// =====================================================================
const player = { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z, y: 0.2, heading: Math.PI, walk: 0 };
{
  const g = new THREE.Group();
  const uni = lam(0xf08c14), dark = lam(0x2b3340), skin = lam(0xe0ac80);
  const add = (geo, m, parent, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  add(new THREE.BoxGeometry(0.72, 0.9, 0.42), uni, g, 0, 1.3, 0);
  add(new THREE.BoxGeometry(0.46, 0.48, 0.46), skin, g, 0, 2.0, 0);
  add(new THREE.BoxGeometry(0.5, 0.14, 0.5), uni, g, 0, 2.28, 0);
  add(new THREE.BoxGeometry(0.5, 0.06, 0.28), uni, g, 0, 2.24, 0.3);
  add(new THREE.BoxGeometry(0.1, 0.08, 0.02), dark, g, 0.1, 2.05, 0.235); add(new THREE.BoxGeometry(0.1, 0.08, 0.02), dark, g, -0.1, 2.05, 0.235);
  player.legs = []; player.arms = [];
  for (const sx of [-1, 1]) {
    const lp = new THREE.Group(); lp.position.set(sx * 0.18, 0.86, 0); g.add(lp);
    add(new THREE.BoxGeometry(0.26, 0.84, 0.3), dark, lp, 0, -0.42, 0); player.legs.push(lp);
    const ap = new THREE.Group(); ap.position.set(sx * 0.48, 1.7, 0); g.add(ap);
    add(new THREE.BoxGeometry(0.2, 0.78, 0.22), uni, ap, 0, -0.36, 0); player.arms.push(ap);
  }
  const cb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.6), lam(0xc49a6c)); cb.position.set(0, 1.35, 0.55); cb.castShadow = true; cb.visible = false; g.add(cb);
  player.box = cb;
  player.mesh = g; scene.add(g);
}

// =====================================================================
//  TRAFİK
// =====================================================================
const cars = [];
let blocked = new Set();
const segKey = (a, b) => { const A = a[0] * 16 + a[1], Bk = b[0] * 16 + b[1]; return A < Bk ? A + '-' + Bk : Bk + '-' + A; };
function neighbors(n) { const r = []; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = n[0] + dx, l = n[1] + dz; if (k >= 0 && k <= N && l >= 0 && l <= N) r.push([k, l]); } return r; }
function makeCar(color) {
  const g = new THREE.Group();
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const bm = lam(color);
  add(new THREE.BoxGeometry(2.0, 0.8, 4.3), bm, 0, 0.75, 0);
  add(new THREE.BoxGeometry(1.8, 0.7, 2.2), bm, 0, 1.5, -0.25);
  add(new THREE.BoxGeometry(1.84, 0.5, 2.0), lam(0x1d2b3a), 0, 1.5, -0.25);
  const wm = lam(0x111111);
  for (const [x, z] of [[0.95, 1.4], [-0.95, 1.4], [0.95, -1.4], [-0.95, -1.4]]) add(new THREE.BoxGeometry(0.3, 0.7, 0.7), wm, x, 0.35, z);
  add(new THREE.BoxGeometry(0.4, 0.2, 0.05), lam(0xffffff, { emissive: 0xfff2c0, emissiveIntensity: 0.4 }), 0.65, 0.85, 2.16);
  add(new THREE.BoxGeometry(0.4, 0.2, 0.05), lam(0xffffff, { emissive: 0xfff2c0, emissiveIntensity: 0.4 }), -0.65, 0.85, 2.16);
  add(new THREE.BoxGeometry(0.4, 0.2, 0.05), lam(0x990000, { emissive: 0xff0000, emissiveIntensity: 0.5 }), 0.65, 0.85, -2.16);
  add(new THREE.BoxGeometry(0.4, 0.2, 0.05), lam(0x990000, { emissive: 0xff0000, emissiveIntensity: 0.5 }), -0.65, 0.85, -2.16);
  scene.add(g); return g;
}
function nodeXZ(n) { return [roadPos(n[0]), roadPos(n[1])]; }
function carPose(c) {
  const [ax, az] = nodeXZ(c.a), [bx, bz] = nodeXZ(c.b);
  const dx = (bx - ax) / STEP, dz = (bz - az) / STEP;
  return { x: lerp(ax, bx, c.t) - dz * 3.5, z: lerp(az, bz, c.t) + dx * 3.5, dx, dz, h: Math.atan2(dx, dz) };
}
for (let i = 0; i < 22; i++) {
  const a = [Math.floor(rand() * (N + 1)), Math.floor(rand() * (N + 1))];
  const c = { a, b: pick(neighbors(a)), t: rand(), v: 0, cruise: 9 + rand() * 5, stopT: 0, wait: 0, ghost: 0 };
  c.mesh = makeCar(pick([0xc0392b, 0x2980b9, 0x27ae60, 0xecf0f1, 0x34495e, 0x8e44ad, 0xf1c40f, 0x7f8c8d, 0x16a085, 0xd35400, 0x1a1a1a]));
  const p = carPose(c); c.x = p.x; c.z = p.z; c.h = p.h; c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = c.h;
  cars.push(c);
}
function updateCars(dt) {
  for (const c of cars) {
    const p = carPose(c);
    let want = c.cruise;
    if (c.stopT > 0) { c.stopT -= dt; want = 0; }
    if (c.ghost > 0) c.ghost -= dt;
    const obstacles = [];
    obstacles.push([van.x, van.z, 2.8]);
    if (mode === 'foot') obstacles.push([player.x, player.z, 1.6]);
    if (c.ghost <= 0) for (const o of cars) if (o !== c) obstacles.push([o.x, o.z, 2.4]);
    let blockedAhead = false;
    for (const [ox, oz, wdt] of obstacles) {
      const rx = ox - c.x, rz = oz - c.z;
      const along = rx * p.dx + rz * p.dz, lat = Math.abs(-rx * p.dz + rz * p.dx);
      if (along > 0 && along < 9 && lat < wdt) { blockedAhead = true; want = Math.min(want, Math.max(0, (along - 4.5) * 1.5)); }
    }
    if (blockedAhead && c.v < 0.5) { c.wait += dt; if (c.wait > 3) { c.ghost = 2.5; c.wait = 0; } } else c.wait = 0;
    c.v += clamp(want - c.v, -16 * dt, 5 * dt);
    c.t += c.v * dt / STEP;
    if (c.t >= 1) {
      c.t -= 1; const prev = c.a; c.a = c.b;
      let opts = neighbors(c.a).filter(n => !(n[0] === prev[0] && n[1] === prev[1]) && !blocked.has(segKey(c.a, n)));
      if (!opts.length) opts = [prev];
      c.b = pick(opts);
    }
    const q = carPose(c);
    const k = 1 - Math.exp(-8 * dt);
    c.x = lerp(c.x, q.x, k); c.z = lerp(c.z, q.z, k); c.h = angleLerp(c.h, q.h, 1 - Math.exp(-7 * dt));
    c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = c.h;
  }
}

// =====================================================================
//  YOL ÇALIŞMASI
// =====================================================================
const rwGroup = new THREE.Group(); scene.add(rwGroup);
const coneGeo = new THREE.ConeGeometry(0.35, 0.9, 10).translate(0, 0.45, 0), coneMat = lam(0xff6a00);
const barTex = textTexture(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#e53935'; x.beginPath(); x.moveTo(i * 40 - 20, h); x.lineTo(i * 40 + 20, 0); x.lineTo(i * 40 + 60, 0); x.lineTo(i * 40 + 20, h); x.fill(); } });
const barMat = new THREE.MeshLambertMaterial({ map: barTex });
let roadworks = [];
function placeRoadworks(count) {
  rwGroup.clear(); rwColliders = []; blocked = new Set(); roadworks = [];
  let tries = 0;
  while (roadworks.length < count && tries++ < 100) {
    const a = [Math.floor(rand() * (N + 1)), Math.floor(rand() * (N + 1))];
    const b = pick(neighbors(a));
    const near = n => n[0] >= 3 && n[0] <= 4 && n[1] >= 3 && n[1] <= 4;
    if (near(a) || near(b) || blocked.has(segKey(a, b))) continue;
    blocked.add(segKey(a, b));
    const [ax, az] = nodeXZ(a), [bx, bz] = nodeXZ(b);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, horiz = a[1] === b[1];
    roadworks.push({ x: mx, z: mz, horiz });
    addBox(mx, mz, horiz ? 1.0 : R / 2, horiz ? R / 2 : 1.0, rwColliders);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(R - 1, 0.9, 0.25), barMat); bar.position.set(mx, 1.0, mz); bar.rotation.y = horiz ? Math.PI / 2 : 0; bar.castShadow = true; rwGroup.add(bar);
    for (let i = -3; i <= 3; i++) for (const s of [-1.6, 1.6]) {
      const cone = new THREE.Mesh(coneGeo, coneMat); cone.castShadow = true;
      cone.position.set(mx + (horiz ? s : i * 2), 0.02, mz + (horiz ? i * 2 : s)); rwGroup.add(cone);
    }
    const legs = lam(0x555555);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.0, 0.15), legs); l.position.set(mx + (horiz ? 0 : s * (R / 2 - 1)), 0.5, mz + (horiz ? s * (R / 2 - 1) : 0)); rwGroup.add(l); }
  }
  for (const c of cars) if (blocked.has(segKey(c.a, c.b))) { const t = c.a; c.a = c.b; c.b = t; c.t = 1 - c.t; }
}

// =====================================================================
//  İŞARETLER
// =====================================================================
const beams = [];
for (let i = 0; i < 10; i++) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 70, 16, 1, true).translate(0, 35, 0), m); g.add(c);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85, depthWrite: false })); ring.position.y = 0.25; g.add(ring);
  g.visible = false; g.userData = { m, ring }; scene.add(g); beams.push(g);
}
const trunkRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7cfc9a, transparent: true, opacity: 0.85, depthWrite: false }));
scene.add(trunkRing);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb030 }));
scene.add(arrow);

// =====================================================================
//  YAĞMUR
// =====================================================================
const RAIN_N = 2500;
const rainGeo = new THREE.BufferGeometry();
const rainArr = new Float32Array(RAIN_N * 3);
for (let i = 0; i < RAIN_N; i++) { rainArr[i * 3] = (rand() - .5) * 80; rainArr[i * 3 + 1] = rand() * 35; rainArr[i * 3 + 2] = (rand() - .5) * 80; }
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainArr, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xaecbe6, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);

// =====================================================================
//  SES
// =====================================================================
const audio = {
  ctx: null, muted: false, engOsc: null, engGain: null, engFilter: null,
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth'; this.engOsc.frequency.value = 40;
      this.engFilter = this.ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 300;
      this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
      this.engOsc.connect(this.engFilter); this.engFilter.connect(this.engGain); this.engGain.connect(this.master); this.engOsc.start();
    } catch (e) { this.ctx = null; }
  },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; },
  engine(on, frac) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(on ? 0.07 + frac * 0.05 : 0, t, 0.1);
    this.engOsc.frequency.setTargetAtTime(38 + frac * 90, t, 0.1);
    this.engFilter.frequency.setTargetAtTime(250 + frac * 700, t, 0.1);
  },
  tone(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.3) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (rand() * 2 - 1) * (1 - i / d.length);
    const s = this.ctx.createBufferSource(); s.buffer = buf; const g = this.ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(t);
  },
  horn() { this.tone(392, 0.35, 'square', 0.08); this.tone(330, 0.35, 'square', 0.08); },
  pickup() { this.tone(660, 0.12, 'triangle', 0.15); },
  load() { this.tone(220, 0.15, 'square', 0.08); this.noise(0.08, 0.15); },
  ding() { [880, 1108, 1318].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.18, i * 0.09)); },
  cash() { [1318, 1760].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, 0.3 + i * 0.07)); },
  crash() { this.noise(0.35, 0.5); this.tone(90, 0.3, 'sawtooth', 0.12); },
  rankup() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.18, i * 0.13)); },
  bad() { this.tone(200, 0.3, 'square', 0.1); this.tone(150, 0.4, 'square', 0.1, 0.15); },
};

// =====================================================================
//  OYUN DURUMU
// =====================================================================
let mode = 'menu';            // menu | foot | drive
let paused = false;
let panelOpen = null;         // 'upgrade' | null
let shift = null;
let carrying = null;
let tod = save.tod || 8.5;    // saat
let weatherKey = 'sunny', weather = WEATHERS.sunny;
let gameClock = 0;
let camYaw = 0, lookOffset = 0, camDist = 9, shake = 0;
let nightF = 0;
let pkgSeq = 1;

function eligibleHouses() {
  const z = RANKS[rankIndex()].zone;
  return houses.filter(h => Math.max(Math.abs(h.bi - DEPOT_I), Math.abs(h.bj - DEPOT_J)) <= z);
}
function rollType() {
  const r = rankIndex();
  const list = Object.entries(TYPES).filter(([, t]) => t.minRank <= r).map(([k, t]) => ({ k, w: t.w }));
  return weighted(list).k;
}
function setWeather(k) {
  weatherKey = k; weather = WEATHERS[k]; rain.visible = !!weather.rain;
}
function startShift() {
  const cap = capacity();
  const n = Math.max(1, cap - (cap >= 4 && rand() < 0.35 ? 1 : 0));
  const elig = eligibleHouses();
  const lim = Math.max(0, Math.min(40, elig.length - n - 4));
  const recent = new Set(save.recent.slice(-lim));
  let pool = shuffle(elig.filter(h => !recent.has(h.id)));
  if (pool.length < n) pool = shuffle(elig.slice());
  const chosen = pool.slice(0, n);
  const pk = chosen.map(h => {
    const type = rollType(); const T = TYPES[type];
    const manh = Math.abs(h.x) + Math.abs(h.z);
    return { id: pkgSeq++, house: h, type, state: 'depot', loaded: false, damage: 0, created: gameClock, limit: T.timed ? Math.round(75 + manh / 4.5) : 0, note: pick(NOTES), bonus: 1 };
  });
  for (const h of chosen) save.recent.push(h.id);
  save.recent = save.recent.slice(-60);
  const wk = weighted([{ k: 'sunny', w: 5 }, { k: 'cloudy', w: 2 }, { k: 'rain', w: 2 }, { k: 'fog', w: 1 }]).k;
  setWeather(wk);
  placeRoadworks(rankIndex() >= 1 ? 2 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2));
  shift = { packages: pk, startClock: gameClock, eventDone: false, eventRoll: rand(), crashes: 0 };
  audio.pickup();
  toast(`<b>Yeni vardiya!</b> ${pk.length} paket · Hava: ${weather.icon} ${weather.name}${weather.pay > 1 ? ` (+%${Math.round((weather.pay - 1) * 100)} prim)` : ''}<br><span class="small">${roadworks.length} noktada yol çalışması var, haritada kırmızı ile işaretli.</span>`, 'info', 4.5);
  persist();
}
function takeFromCounter() {
  const p = shift.packages.find(p => p.state === 'depot');
  if (!p) return;
  p.state = 'carried'; carrying = p; audio.pickup();
}
function returnToCounter() { carrying.state = 'depot'; carrying = null; audio.load(); }
function loadToVan() {
  carrying.state = 'van'; carrying.loaded = true; carrying = null; audio.load();
  const left = shift.packages.filter(p => p.state === 'depot').length;
  if (left === 0 && shift.packages.every(p => p.state !== 'carried')) toast('Tüm paketler yüklendi. Araca bin ve yola çık!', 'good');
}
function nearestVanPackage(x, z) {
  let best = null, bd = 1e9;
  for (const p of shift?.packages || []) if (p.state === 'van') { const d = dist2(x, z, p.house.dx, p.house.dz); if (d < bd) { bd = d; best = p; } }
  return best;
}
function takeFromVan() {
  const p = nearestVanPackage(player.x, player.z);
  if (!p) return; p.state = 'carried'; carrying = p; audio.pickup();
}
function enterVan() { mode = 'drive'; player.mesh.visible = false; lookOffset = 0; audio.tone(120, 0.15, 'square', 0.06); }
function exitVan() {
  if (Math.abs(van.speed) > 3) { flashHint('Önce aracı durdur!'); return; }
  const [x, z] = vanDoorPos(); player.x = x; player.z = z; pushCircle(player, 0.45);
  player.heading = van.heading; camYaw = van.heading; mode = 'foot'; player.mesh.visible = true;
}

function deliver(p) {
  const T = TYPES[p.type], h = p.house;
  const elapsed = gameClock - p.created;
  let s = 5;
  s -= Math.floor(p.damage / 20);
  let late = false;
  if (T.timed && elapsed > p.limit) { s -= 2; late = true; }
  let coldF = 1;
  if (T.decay) { coldF = 1 - clamp((elapsed - 150) / 300, 0, 0.5); if (elapsed > 240) s -= 1; }
  if (p.type === 'valuable' && p.damage > 5) s -= 1;
  s = clamp(s, 1, 5);
  const r = rankIndex();
  const manh = Math.abs(h.x) + Math.abs(h.z);
  let pay = (30 + manh * 0.12) * T.pay * (1 + r * 0.12) * (0.4 + 0.6 * s / 5) * weather.pay * coldF * p.bonus;
  if (T.timed && !late) pay *= 1.15;
  const night = nightF > 0.5; if (night) pay *= 1.2;
  let tip = 0;
  if (s >= 4 && rand() < (s === 5 ? 0.45 : 0.2)) tip = Math.round((5 + rand() * 25) * (1 + r * 0.25));
  const xp = Math.round((18 + manh * 0.04) * T.xp * s / 3);
  pay = Math.round(pay);
  save.money += pay + tip; save.earned += pay + tip;
  save.deliveries++; save.starsSum += s;
  const visits = (save.visits[h.id] || 0) + 1; save.visits[h.id] = visits;
  p.state = 'delivered'; p.stars = s; carrying = null;
  audio.ding(); audio.cash();
  const greet = visits > 1 ? `Yine sen! (${visits}. teslimat) ` : '';
  const react = pick(REACT[s]);
  toast(`<div class="stars">${stars(s)}</div><b>${h.owner}</b>: “${greet}${react}”<br>+${fmtMoney(pay)}${tip ? ` <span style="color:#7CFC9A">+${fmtMoney(tip)} bahşiş</span>` : ''} · +${xp} XP${late ? ' · <span style="color:#ff6b6b">GEÇ KALDIN</span>' : ''}${night ? ' · 🌙 gece primi' : ''}`, s >= 4 ? 'good big' : s <= 2 ? 'bad big' : 'big', 4.5);
  addXP(xp);
  if (shift.packages.every(q => q.state === 'delivered')) finishShift();
  persist();
}
function finishShift() {
  const n = shift.packages.length;
  const avg = shift.packages.reduce((a, p) => a + p.stars, 0) / n;
  let bonus = n * 12, xpB = n * 5;
  const perfect = avg >= 4.5 && shift.crashes === 0;
  if (perfect) { bonus *= 2; xpB += 40; save.perfectShifts++; }
  save.money += bonus; save.earned += bonus; save.shifts++;
  setTimeout(() => toast(`<b>${perfect ? '🏆 KUSURSUZ VARDİYA!' : '✅ Vardiya tamamlandı!'}</b><br>Ortalama ${avg.toFixed(1)}★ · Vardiya primi +${fmtMoney(bonus)} · +${xpB} XP<br>Yeni vardiya için depoya dön.`, 'good big', 5.5), 1600);
  shift = null;
  addXP(xpB);
  persist();
}
function addXP(v) {
  const before = rankIndex();
  save.xp += v;
  const after = rankIndex();
  if (after > before) showRankUp(after);
}
function showRankUp(r) {
  const R0 = RANKS[r];
  $('ruBadge').textContent = R0.badge; $('ruName').textContent = R0.name; $('ruPerk').textContent = R0.perk;
  $('rankUp').classList.remove('hidden');
  vanBodyMat.color.set(R0.color);
  audio.rankup();
  setTimeout(() => $('rankUp').classList.add('hidden'), 6000);
}
$('rankUp').addEventListener('click', () => $('rankUp').classList.add('hidden'));

function damagePackages(impact) {
  if (!shift) return;
  const susp = 1 - save.upgrades.susp * 0.2;
  let fragileHit = false;
  for (const p of shift.packages) if (p.state === 'van') {
    const T = TYPES[p.type]; const d = impact * impact * T.dmg * 0.25 * susp;
    p.damage = clamp(p.damage + d, 0, 100);
    if (T.dmg >= 0.05 && d > 2) fragileHit = true;
  }
  if (fragileHit) toast('💥 Kırılgan paketler hasar aldı! Dikkatli sür.', 'bad', 2.5);
}

// Rastgele olay: müşteri adres değiştirir
function checkEvents() {
  if (!shift || shift.eventDone || mode !== 'drive') return;
  if (dist2(van.x, van.z, 0, 0) < 70) return;
  shift.eventDone = true;
  if (shift.eventRoll > 0.22) return;
  const cand = shift.packages.filter(p => p.state === 'van');
  if (cand.length < 1) return;
  const p = pick(cand);
  const used = new Set(shift.packages.map(q => q.house.id));
  const opts = eligibleHouses().filter(h => !used.has(h.id));
  if (!opts.length) return;
  const old = p.house; p.house = pick(opts); p.bonus = 1.3;
  audio.tone(1200, 0.1, 'square', 0.08); audio.tone(1200, 0.1, 'square', 0.08, 0.18);
  toast(`📞 <b>${old.owner}</b> aradı: “Paketi ${p.house.owner} teslim alacak!”<br>Yeni adres: <b>${p.house.addr}</b> · +%30 ek ücret`, 'info', 6);
}

// =====================================================================
//  ÇARPIŞMA
// =====================================================================
function resolveList(pos, r, list, acc) {
  for (const c of list) {
    if (pos.x + r < c.x0 || pos.x - r > c.x1 || pos.z + r < c.z0 || pos.z - r > c.z1) continue;
    const qx = clamp(pos.x, c.x0, c.x1), qz = clamp(pos.z, c.z0, c.z1);
    const dx = pos.x - qx, dz = pos.z - qz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 < 1e-8) {
      const l = pos.x - c.x0, rr = c.x1 - pos.x, t = pos.z - c.z0, b = c.z1 - pos.z, m = Math.min(l, rr, t, b);
      if (m === l) { pos.x = c.x0 - r; acc.nx -= 1; } else if (m === rr) { pos.x = c.x1 + r; acc.nx += 1; } else if (m === t) { pos.z = c.z0 - r; acc.nz -= 1; } else { pos.z = c.z1 + r; acc.nz += 1; }
    } else { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; acc.nx += dx / d; acc.nz += dz / d; }
    acc.hit = true;
  }
}
function pushCircle(pos, r) {
  const acc = { hit: false, nx: 0, nz: 0 };
  resolveList(pos, r, colliders, acc); resolveList(pos, r, rwColliders, acc);
  if (Math.abs(pos.x) > LIMIT) { pos.x = Math.sign(pos.x) * LIMIT; acc.hit = true; acc.nx -= Math.sign(pos.x); }
  if (Math.abs(pos.z) > LIMIT) { pos.z = Math.sign(pos.z) * LIMIT; acc.hit = true; acc.nz -= Math.sign(pos.z); }
  return acc.hit ? acc : null;
}
function pushFromCircle(pos, r, ox, oz, or) {
  const dx = pos.x - ox, dz = pos.z - oz, d = Math.hypot(dx, dz), m = r + or;
  if (d >= m || d < 1e-6) return null;
  const k = (m - d) / d; pos.x += dx * k; pos.z += dz * k;
  return { nx: dx / d, nz: dz / d };
}

// =====================================================================
//  GİRDİ
// =====================================================================
const keys = {};
let interactPressed = false;
const touch = { x: 0, y: 0, run: false };
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (mode === 'menu') return;
  if (e.code === 'Escape' && panelOpen) { closeUpgrades(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || panelOpen) return;
  if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') interactPressed = true;
  if (e.code === 'KeyH') audio.horn();
  if (e.code === 'KeyM') { audio.setMuted(!audio.muted); toast(audio.muted ? '🔇 Ses kapalı' : '🔊 Ses açık', '', 1.5); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const axisFwd = () => clamp(((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0) + touch.y, -1, 1);
const axisSide = () => clamp(((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0) + touch.x, -1, 1);

let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x; drag.x = e.clientX;
  if (mode === 'drive') lookOffset = clamp(lookOffset - dx * 0.006, -Math.PI, Math.PI); else camYaw -= dx * 0.006;
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.01, 5, 18); }, { passive: true });

// Dokunmatik
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
{
  const joy = $('joy'), knob = $('joyKnob'); let jid = null, jx0 = 0, jy0 = 0;
  const move = t => { let dx = t.clientX - jx0, dy = t.clientY - jy0; const m = Math.hypot(dx, dy), RR = 50; if (m > RR) { dx *= RR / m; dy *= RR / m; } touch.x = dx / RR; touch.y = -dy / RR; knob.style.transform = `translate(${dx}px,${dy}px)`; };
  joy.addEventListener('touchstart', e => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); jx0 = r.left + r.width / 2; jy0 = r.top + r.height / 2; move(t); e.preventDefault(); }, { passive: false });
  joy.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) move(t); e.preventDefault(); }, { passive: false });
  const end = e => { for (const t of e.changedTouches) if (t.identifier === jid) { jid = null; touch.x = touch.y = 0; knob.style.transform = ''; } };
  joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
  const btn = (id, down, up) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); down(); }, { passive: false }); b.addEventListener('touchend', e => { e.preventDefault(); up && up(); }, { passive: false }); b.addEventListener('mousedown', down); b.addEventListener('mouseup', () => up && up()); };
  btn('tE', () => { interactPressed = true; });
  btn('tRun', () => { touch.run = true; }, () => { touch.run = false; });
  btn('tHorn', () => audio.horn());
}

// =====================================================================
//  ETKİLEŞİM
// =====================================================================
let hintText = '', hintTimer = 0;
function flashHint(t) { hintText = t; hintTimer = 2; audio.bad(); }
function computeAction() {
  if (mode === 'drive') return { label: 'Araçtan in', fn: exitVan };
  const px = player.x, pz = player.z;
  const [tx, tz] = trunkPos(), [vx, vz] = vanDoorPos();
  const nearTrunk = dist2(px, pz, tx, tz) < 2.4;
  const nearDoor = dist2(px, pz, vx, vz) < 2.2;
  const nearCounter = dist2(px, pz, COUNTER.x, COUNTER.z) < 2.8;
  const nearTerminal = dist2(px, pz, TERMINAL.x, TERMINAL.z) < 2.2;
  if (carrying) {
    const h = carrying.house;
    if (carrying.loaded && dist2(px, pz, h.dx, h.dz) < 3.2) return { label: `Teslim et → ${h.owner}`, fn: () => deliver(carrying) };
    if (nearTrunk) return { label: carrying.loaded ? 'Paketi bagaja geri koy' : 'Paketi bagaja yükle', fn: loadToVan };
    if (nearCounter && !carrying.loaded) return { label: 'Paketi tezgaha geri koy', fn: returnToCounter };
    if (nearDoor) return { hint: 'Elin dolu! Önce paketi bagaja koy.' };
    if (!carrying.loaded) return null;
    for (const p of shift.packages) if (p !== carrying && p.state === 'van' && dist2(px, pz, p.house.dx, p.house.dz) < 3.2) return { hint: `Yanlış paket! Bu paket ${h.addr} adresine ait.` };
    return null;
  }
  if (nearCounter) {
    if (!shift) return { label: `Vardiya al (${capacity()} paketlik araç)`, fn: startShift };
    const left = shift.packages.filter(p => p.state === 'depot').length;
    if (left) return { label: `Paketi al (${shift.packages.length - left + 1}/${shift.packages.length})`, fn: takeFromCounter };
  }
  if (nearTrunk && shift && shift.packages.some(p => p.state === 'van')) {
    const p = nearestVanPackage(px, pz);
    return { label: `Bagajdan al: ${TYPES[p.type].icon} ${p.house.addr}`, fn: takeFromVan };
  }
  if (nearDoor) return { label: 'Araca bin', fn: enterVan };
  if (nearTerminal) return { label: 'Garaj terminali', fn: openUpgrades };
  return null;
}
function objective() {
  const [tx, tz] = trunkPos(), [vx, vz] = vanDoorPos();
  if (!shift) return { x: COUNTER.x, z: COUNTER.z, text: carrying ? '' : '🏢 Depoya git, tezgahtan vardiya al' };
  if (carrying) {
    if (!carrying.loaded) return { x: tx, z: tz, text: '📦 Paketi aracın bagajına yükle', trunk: true };
    return { x: carrying.house.dx, z: carrying.house.dz, text: `🚪 Teslim et: ${carrying.house.addr} (${carrying.house.owner})` };
  }
  const total = shift.packages.length, atDepot = shift.packages.filter(p => p.state === 'depot').length;
  if (atDepot) return { x: COUNTER.x, z: COUNTER.z, text: `🏢 Tezgahtan paketleri al (${total - atDepot}/${total} yüklendi)` };
  const p = nearestVanPackage(van.x, van.z);
  if (!p) return { x: COUNTER.x, z: COUNTER.z, text: '' };
  if (mode === 'drive') return { x: p.house.dx, z: p.house.dz, text: `🚐 Sür: ${p.house.addr}` };
  if (dist2(van.x, van.z, p.house.dx, p.house.dz) < 32) return { x: tx, z: tz, text: '📦 Bagajdan paketi al', trunk: true };
  return { x: vx, z: vz, text: '🚐 Araca bin' };
}

// =====================================================================
//  GÜNCELLEME
// =====================================================================
function updatePlayer(dt) {
  const f = axisFwd(), s = axisSide();
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  let mx = fx * f + rx * s, mz = fz * f + rz * s; const len = Math.hypot(mx, mz);
  let speed = (keys.ShiftLeft || keys.ShiftRight || touch.run) ? 9 : 5.2;
  if (carrying) speed *= TYPES[carrying.type].slow || 0.9;
  const moving = len > 0.08;
  if (moving) {
    mx /= Math.max(1, len); mz /= Math.max(1, len);
    player.x += mx * speed * dt; player.z += mz * speed * dt;
    player.heading = angleLerp(player.heading, Math.atan2(mx, mz), 1 - Math.exp(-12 * dt));
    player.walk += dt * speed * 1.5;
  } else player.walk = lerp(player.walk, Math.round(player.walk / Math.PI) * Math.PI, 1 - Math.exp(-10 * dt));
  pushCircle(player, 0.45);
  for (const oz of [1.15, -1.15]) { const [cx, cz] = vanLocal(0, oz); pushFromCircle(player, 0.45, cx, cz, 1.12); }
  for (const c of cars) pushFromCircle(player, 0.45, c.x, c.z, 1.6);
  player.y = lerp(player.y, groundY(player.x, player.z), 1 - Math.exp(-15 * dt));
  // animasyon
  const sw = Math.sin(player.walk) * (moving ? 0.7 : 0);
  player.legs[0].rotation.x = sw; player.legs[1].rotation.x = -sw;
  if (carrying) { player.arms[0].rotation.x = player.arms[1].rotation.x = -1.25; }
  else { player.arms[0].rotation.x = -sw * 0.8; player.arms[1].rotation.x = sw * 0.8; }
  player.box.visible = !!carrying;
  if (carrying) { const T = TYPES[carrying.type]; player.box.material.color.set(T.color); const sc = T.scale || 1; player.box.scale.set(sc, sc, sc); }
  player.mesh.position.set(player.x, player.y + Math.abs(Math.sin(player.walk)) * (moving ? 0.06 : 0), player.z);
  player.mesh.rotation.y = player.heading;
}

function updateVan(dt, driving) {
  const thr = driving ? axisFwd() : 0, st = driving ? axisSide() : 0;
  const hb = driving && (keys.Space || touch.run);
  const maxV = vanMaxSpeed(), grip = weather.grip;
  if (thr > 0) { if (van.speed < -0.2) van.speed += 28 * grip * dt; else van.speed += 12 * thr * dt * Math.max(0, 1 - van.speed / maxV); }
  else if (thr < 0) { if (van.speed > 0.2) van.speed -= 28 * grip * dt; else van.speed = Math.max(-8, van.speed - 7 * dt); }
  else { van.speed -= van.speed * 0.9 * dt; if (Math.abs(van.speed) < 0.15) van.speed = 0; }
  if (hb) { van.speed -= van.speed * 3.2 * grip * dt; if (Math.abs(van.speed) < 0.4) van.speed = 0; }
  const maxSteer = 0.62 / (1 + Math.abs(van.speed) * 0.07);
  van.steer = lerp(van.steer, -st * maxSteer, 1 - Math.exp(-8 * dt));
  const slip = hb ? 1.35 : 1;
  van.heading += van.speed / 3.3 * Math.tan(van.steer) * slip * dt;
  const [fx, fz] = vanFwd();
  van.x += fx * van.speed * dt; van.z += fz * van.speed * dt;
  // çarpışma
  let impact = 0, n = null;
  for (const oz of [1.15, -1.15]) {
    const [cx, cz] = vanLocal(0, oz); const c = { x: cx, z: cz };
    const hit = pushCircle(c, 1.12);
    if (hit) { van.x += c.x - cx; van.z += c.z - cz; n = hit; }
  }
  for (const car of cars) for (const oz of [1.15, -1.15]) {
    const [cx, cz] = vanLocal(0, oz); const c = { x: cx, z: cz };
    const hit = pushFromCircle(c, 1.12, car.x, car.z, 1.7);
    if (hit) { van.x += c.x - cx; van.z += c.z - cz; n = hit; car.stopT = 2.5; if (Math.abs(van.speed) > 4 && !car.honked) { car.honked = true; audio.horn(); setTimeout(() => car.honked = false, 3000); } }
  }
  if (n) {
    const l = Math.hypot(n.nx, n.nz) || 1; const dot = Math.abs((fx * n.nx + fz * n.nz) / l);
    impact = Math.abs(van.speed) * dot;
    van.speed *= 1 - 0.85 * dot;
    if (impact > 4) {
      shake = Math.min(1, impact / 15); audio.crash(); damagePackages(impact);
      if (shift && impact > 7) shift.crashes++;
    }
  }
  van.y = lerp(van.y, groundY(van.x, van.z), 1 - Math.exp(-12 * dt));
  van.mesh.position.set(van.x, van.y, van.z);
  van.mesh.rotation.y = van.heading;
  van.mesh.rotation.z = lerp(van.mesh.rotation.z, -van.steer * van.speed * 0.006, 0.1);
  for (const w of van.wheels) w.rotation.x += van.speed * dt / 0.45;
  for (const p of van.frontPivots) p.rotation.y = van.steer;
  van.tailMat.emissiveIntensity = (thr < 0 && van.speed > 0) || hb ? 2.5 : 0.5 + nightF;
}

function updateDayNight(dt) {
  tod = (tod + dt / 30) % 24; // 1 oyun saati = 30 saniye
  const ang = (tod - 6) / 12 * Math.PI;
  const el = Math.sin(ang);
  const dayF = smoothstep(-0.08, 0.3, el);
  nightF = 1 - smoothstep(-0.15, 0.12, el);
  const dusk = Math.exp(-Math.pow(el / 0.22, 2));
  const sky = new THREE.Color(0x0b1530).lerp(new THREE.Color(0x8ec9f0), dayF);
  sky.lerp(new THREE.Color(0xf08a4b), dusk * 0.55);
  if (weather.sky) sky.lerp(new THREE.Color(weather.sky).multiplyScalar(0.25 + 0.75 * dayF), 0.7);
  scene.background.copy(sky); scene.fog.color.copy(sky);
  scene.fog.near = lerp(scene.fog.near, weather.fog[0], 0.05); scene.fog.far = lerp(scene.fog.far, weather.fog[1], 0.05);
  const focusX = mode === 'drive' ? van.x : player.x, focusZ = mode === 'drive' ? van.z : player.z;
  const sx = Math.cos(ang) * 0.75, sy = Math.max(0.25, Math.abs(el)), sz = 0.45;
  sun.position.set(focusX + sx * 120, sy * 120, focusZ + sz * 120);
  sun.target.position.set(focusX, 0, focusZ);
  sun.intensity = (0.25 + 2.1 * dayF) * weather.light;
  sun.color.set(el > 0 ? 0xffffff : 0x8fa8ff).lerp(new THREE.Color(0xffb070), dusk * 0.6);
  hemi.intensity = (0.35 + 0.85 * dayF) * (0.6 + 0.4 * weather.light);
  windowMat.emissiveIntensity = nightF * 1.6;
  lampMat.emissiveIntensity = nightF * 2.5;
  const lightsOn = nightF > 0.3 || weatherKey === 'fog' || weatherKey === 'rain';
  van.spot.intensity = lightsOn ? 120 : 0;
}

function updateCamera(dt) {
  let tx, ty, tz, lx, ly, lz;
  if (mode === 'drive') {
    if (!drag) lookOffset = lerp(lookOffset, 0, 1 - Math.exp(-1.5 * dt));
    camYaw = angleLerp(camYaw, van.heading + lookOffset + (van.speed < -1 ? Math.PI : 0), 1 - Math.exp(-3.5 * dt));
    const d = 9.5 + Math.abs(van.speed) * 0.12;
    tx = van.x - Math.sin(camYaw) * d; tz = van.z - Math.cos(camYaw) * d; ty = van.y + 4.2 + Math.abs(van.speed) * 0.04;
    lx = van.x; ly = van.y + 1.8; lz = van.z;
  } else if (mode === 'foot') {
    tx = player.x - Math.sin(camYaw) * camDist; tz = player.z - Math.cos(camYaw) * camDist; ty = player.y + 3.2 + camDist * 0.22;
    lx = player.x; ly = player.y + 1.6; lz = player.z;
  } else {
    const t = performance.now() * 0.00004;
    tx = Math.sin(t) * 190; tz = Math.cos(t) * 190; ty = 110; lx = 0; ly = 0; lz = 0;
  }
  const k = mode === 'menu' ? 1 : 1 - Math.exp(-10 * dt);
  camera.position.x = lerp(camera.position.x, tx, k); camera.position.y = lerp(camera.position.y, ty, k); camera.position.z = lerp(camera.position.z, tz, k);
  if (shake > 0) { camera.position.x += (rand() - .5) * shake; camera.position.y += (rand() - .5) * shake; shake = Math.max(0, shake - dt * 2.5); }
  camera.lookAt(lx, ly, lz);
}

function updateMarkers(obj, t) {
  // hedef evler
  let bi = 0;
  if (shift) for (const p of shift.packages) {
    if (!p.loaded || p.state === 'delivered' || bi >= beams.length) continue;
    const b = beams[bi++]; b.visible = true; b.position.set(p.house.dx, 0, p.house.dz);
    const col = TYPES[p.type].color; b.userData.m.color.set(col); b.userData.ring.material.color.set(col);
    const pulse = 1 + Math.sin(t * 4) * 0.1; b.userData.ring.scale.set(pulse, 1, pulse);
    b.userData.m.opacity = carrying === p ? 0.5 : 0.25;
  }
  for (; bi < beams.length; bi++) beams[bi].visible = false;
  // bagaj halkası
  const [tx, tz] = trunkPos();
  trunkRing.visible = mode === 'foot' && !!obj.trunk;
  trunkRing.position.set(tx, groundY(tx, tz) + 0.05, tz);
  // tezgah simgesi
  const needCounter = !carrying && (!shift || shift.packages.some(p => p.state === 'depot'));
  counterIcon.visible = needCounter;
  counterIcon.rotation.y = t * 1.5; counterIcon.position.y = 3 + Math.sin(t * 3) * 0.25;
  // ok
  const ax = mode === 'drive' ? van.x : player.x, az = mode === 'drive' ? van.z : player.z;
  const ay = mode === 'drive' ? van.y + 3.8 : player.y + 3.1;
  const dx = obj.x - ax, dz = obj.z - az, d = Math.hypot(dx, dz);
  arrow.visible = mode !== 'menu' && d > 6 && !!obj.text;
  arrow.position.set(ax, ay + Math.sin(t * 4) * 0.12, az);
  arrow.rotation.y = Math.atan2(dx, dz);
  arrow.scale.setScalar(mode === 'drive' ? 1.6 : 1);
}

function updateRain(dt) {
  if (!rain.visible) return;
  const a = rainGeo.attributes.position.array;
  for (let i = 0; i < RAIN_N; i++) { a[i * 3 + 1] -= 32 * dt; if (a[i * 3 + 1] < 0) a[i * 3 + 1] += 35; }
  rainGeo.attributes.position.needsUpdate = true;
  rain.position.set(camera.position.x, 0, camera.position.z);
}

// =====================================================================
//  HUD
// =====================================================================
const mm = $('minimap'), mctx = mm.getContext('2d');
const MM = 200, mmScale = MM / (W + 30);
const toMap = (x, z) => [(x + HALF + 15) * mmScale, (z + HALF + 15) * mmScale];
const mmBg = document.createElement('canvas'); mmBg.width = mmBg.height = MM;
{
  const c = mmBg.getContext('2d');
  c.fillStyle = '#4a7f3a'; c.fillRect(0, 0, MM, MM);
  const [ox, oz] = toMap(-HALF, -HALF); c.fillStyle = '#3b3d42'; c.fillRect(ox, oz, W * mmScale, W * mmScale);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const [x, z] = toMap(blockC(i) - B / 2, blockC(j) - B / 2);
    c.fillStyle = i === DEPOT_I && j === DEPOT_J ? '#f08c14' : parkBlocks.has(i + ',' + j) ? '#3f8a32' : '#7a9a6a';
    c.fillRect(x, z, B * mmScale, B * mmScale);
  }
  c.fillStyle = '#c9b8a0';
  for (const h of houses) { const ew = Math.abs(Math.sin(h.rot)) > 0.5; const [x, z] = toMap(h.x - (ew ? h.d : h.w) / 2, h.z - (ew ? h.w : h.d) / 2); c.fillRect(x, z, (ew ? h.d : h.w) * mmScale, (ew ? h.w : h.d) * mmScale); }
}
function drawMinimap(obj) {
  mctx.drawImage(mmBg, 0, 0);
  mctx.strokeStyle = '#ff3b30'; mctx.lineWidth = 2;
  for (const r of roadworks) { const [x, z] = toMap(r.x, r.z); mctx.beginPath(); mctx.moveTo(x - 3, z - 3); mctx.lineTo(x + 3, z + 3); mctx.moveTo(x + 3, z - 3); mctx.lineTo(x - 3, z + 3); mctx.stroke(); }
  mctx.fillStyle = 'rgba(255,255,255,.55)';
  for (const c of cars) { const [x, z] = toMap(c.x, c.z); mctx.fillRect(x - 1, z - 1, 2, 2); }
  if (shift) for (const p of shift.packages) if (p.loaded && p.state !== 'delivered') {
    const [x, z] = toMap(p.house.dx, p.house.dz);
    mctx.fillStyle = '#' + new THREE.Color(TYPES[p.type].color).getHexString();
    mctx.beginPath(); mctx.arc(x, z, 4, 0, 7); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke();
  }
  if (obj && obj.text) { const [x, z] = toMap(obj.x, obj.z); const t = performance.now() / 300; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(x, z, 6 + Math.sin(t) * 1.5, 0, 7); mctx.stroke(); }
  const drawTri = (x, z, h, col) => { const [mx, mz] = toMap(x, z); mctx.save(); mctx.translate(mx, mz); mctx.rotate(-h); mctx.fillStyle = col; mctx.beginPath(); mctx.moveTo(0, 6); mctx.lineTo(4, -4); mctx.lineTo(-4, -4); mctx.closePath(); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke(); mctx.restore(); };
  drawTri(van.x, van.z, van.heading, '#4fc3f7');
  if (mode === 'foot') { const [x, z] = toMap(player.x, player.z); mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.arc(x, z, 3, 0, 7); mctx.fill(); mctx.stroke(); }
}

let lastOrdersSig = '';
function renderOrders() {
  const el = $('orders');
  if (!shift) { if (lastOrdersSig !== 'none') { el.innerHTML = ''; lastOrdersSig = 'none'; } return; }
  const parts = shift.packages.map(p => {
    const T = TYPES[p.type];
    const st = { depot: 'Depoda', carried: 'Elinde', van: 'Araçta', delivered: `Teslim edildi ${stars(p.stars || 0)}` }[p.state];
    let timer = '';
    if (T.timed && p.state !== 'delivered') { const left = Math.ceil(p.limit - (gameClock - p.created)); timer = left >= 0 ? `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `⏱ GEÇ`; }
    if (T.decay && p.state !== 'delivered') { const e = gameClock - p.created; timer = e < 150 ? '🧊 taze' : e < 240 ? '🧊 ısınıyor' : '🧊 bozuluyor'; }
    const dmg = p.damage > 1 ? ` · hasar %${Math.round(p.damage)}` : '';
    return { html: `<div class="order ${p.state === 'delivered' ? 'done' : ''} ${timer.includes('GEÇ') ? 'late' : ''}" style="border-left-color:#${new THREE.Color(T.color).getHexString()}"><span class="timer">${timer}</span><div class="t">${T.icon} ${p.house.addr}</div><div class="s">${p.house.owner} · ${T.name} · ${st}${dmg}</div>${p.note && p.state !== 'delivered' ? `<div class="s">“${p.note}”</div>` : ''}</div>`, sig: p.state + timer + Math.round(p.damage) + p.house.id };
  });
  const sig = parts.map(p => p.sig).join('|');
  if (sig === lastOrdersSig) return;
  lastOrdersSig = sig;
  el.innerHTML = `<div class="ordersHead">📋 Vardiya: ${shift.packages.filter(p => p.state === 'delivered').length}/${shift.packages.length} teslim</div>` + parts.map(p => p.html).join('');
}

function updateHUD(action, obj) {
  const r = rankIndex(), R0 = RANKS[r], R1 = RANKS[r + 1];
  $('rankBadge').textContent = R0.badge; $('rankName').textContent = R0.name;
  const prog = R1 ? (save.xp - R0.xp) / (R1.xp - R0.xp) : 1;
  $('xpFill').style.width = (prog * 100).toFixed(1) + '%';
  $('xpText').textContent = R1 ? `${save.xp} / ${R1.xp} XP → ${R1.name}` : `${save.xp} XP · En yüksek rütbe`;
  $('money').textContent = fmtMoney(save.money);
  $('deliv').textContent = `${save.deliveries} teslimat · ort. ${save.deliveries ? (save.starsSum / save.deliveries).toFixed(1) : '-'}★`;
  $('objective').textContent = obj.text || '';
  const pr = $('prompt');
  const ph = action && action.label ? `<span class="key">${isTouch ? 'E' : 'E'}</span>${action.label}` : '';
  if (pr.innerHTML !== ph) pr.innerHTML = ph;
  const ht = hintTimer > 0 ? hintText : (action && action.hint) || '';
  if ($('hint').textContent !== ht) $('hint').textContent = ht;
  const hh = Math.floor(tod), mi = Math.floor((tod - hh) * 60);
  $('clock').textContent = `${nightF > 0.5 ? '🌙' : '☀️'} ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')} · ${weather.icon} ${weather.name}`;
  const sp = $('speedo');
  if (mode === 'drive') {
    const kmh = Math.round(Math.abs(van.speed) * 3.6);
    const loaded = shift ? shift.packages.filter(p => p.state === 'van').length : 0;
    sp.innerHTML = `<div class="v">${kmh}</div><div class="u">km/s ${van.speed < -0.5 ? '· GERİ' : ''}</div><div class="c">📦 ${loaded}/${capacity()} bagajda</div>`;
  } else if (sp.innerHTML) sp.innerHTML = '';
  renderOrders();
}

function toast(html, cls = '', dur = 3.2) {
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.innerHTML = html; $('toasts').appendChild(d);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => d.classList.add('out'), dur * 1000); setTimeout(() => d.remove(), dur * 1000 + 600);
}

// Garaj / geliştirme paneli
function openUpgrades() { panelOpen = 'upgrade'; renderUpgrades(); $('upgradePanel').classList.remove('hidden'); }
function closeUpgrades() { panelOpen = null; $('upgradePanel').classList.add('hidden'); }
function renderUpgrades() {
  $('upMoney').textContent = fmtMoney(save.money);
  $('upList').innerHTML = Object.entries(UPGRADES).map(([k, u]) => {
    const lv = save.upgrades[k], max = lv >= u.costs.length, cost = u.costs[lv];
    return `<div class="upItem"><div><div class="n">${u.icon} ${u.name} <span class="lv">Seviye ${lv}/${u.costs.length}</span></div><div class="d">${u.desc}</div></div><button data-up="${k}" ${max || save.money < cost ? 'disabled' : ''}>${max ? 'MAKS' : fmtMoney(cost)}</button></div>`;
  }).join('') + `<p class="small">Mevcut: ${capacity()} paket kapasite · Azami hız ${Math.round(vanMaxSpeed() * 3.6)} km/s</p>`;
  $('upList').querySelectorAll('button[data-up]').forEach(b => b.onclick = () => {
    const k = b.dataset.up, cost = UPGRADES[k].costs[save.upgrades[k]];
    if (save.money >= cost) { save.money -= cost; save.upgrades[k]++; audio.cash(); persist(); renderUpgrades(); toast(`${UPGRADES[k].icon} ${UPGRADES[k].name} geliştirildi!`, 'good'); }
  });
}
$('upClose').onclick = closeUpgrades;

// Duraklatma
function togglePause() {
  paused = !paused;
  $('pausePanel').classList.toggle('hidden', !paused);
  if (paused) {
    const r = rankIndex();
    const avg = save.deliveries ? (save.starsSum / save.deliveries).toFixed(2) : '-';
    $('stats').innerHTML = [
      ['Rütbe', `${RANKS[r].badge} ${RANKS[r].name}`], ['XP', save.xp], ['Bakiye', fmtMoney(save.money)], ['Toplam kazanç', fmtMoney(save.earned)],
      ['Teslimat', save.deliveries], ['Ortalama puan', avg + '★'], ['Vardiya', save.shifts], ['Kusursuz vardiya', save.perfectShifts],
      ['Kapasite', capacity() + ' paket'], ['Azami hız', Math.round(vanMaxSpeed() * 3.6) + ' km/s'],
    ].map(([a, b]) => `<div>${a}<span>${b}</span></div>`).join('');
    $('btnMute').textContent = audio.muted ? 'Ses: Kapalı' : 'Ses: Açık';
  }
}
$('btnResume').onclick = () => togglePause();
$('btnMute').onclick = () => { audio.setMuted(!audio.muted); $('btnMute').textContent = audio.muted ? 'Ses: Kapalı' : 'Ses: Açık'; };
function resetSave() { if (!confirm('Tüm ilerleme silinsin mi?')) return; localStorage.removeItem(SAVE_KEY); location.reload(); }
$('btnReset').onclick = resetSave; $('btnReset2').onclick = resetSave;
document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'foot' || mode === 'drive') && !paused) togglePause(); });

// Başlangıç
{
  const r = rankIndex();
  if (save.deliveries > 0) { $('btnStart').textContent = 'Devam Et'; $('saveInfo').textContent = `Kayıt: ${RANKS[r].badge} ${RANKS[r].name} · ${save.deliveries} teslimat · ${fmtMoney(save.money)}`; }
  else $('btnReset').classList.add('hidden');
}
$('btnStart').onclick = () => {
  audio.init();
  $('startScreen').classList.add('hidden'); $('hud').classList.remove('hidden');
  if (isTouch) $('touchUI').classList.remove('hidden');
  mode = 'foot'; camYaw = Math.PI; player.heading = Math.PI;
  camera.position.set(player.x, 8, player.z + 10);
  if (save.deliveries === 0) {
    setTimeout(() => toast('👋 Hoş geldin! İçerideki <b>turuncu paket</b> işaretli tezgaha git ve <b>E</b> ile vardiya al.', 'info', 7), 600);
  } else toast(`Tekrar hoş geldin, ${RANKS[rankIndex()].name}!`, 'info');
};

// =====================================================================
//  ANA DÖNGÜ
// =====================================================================
setWeather('sunny');
let last = performance.now(), hudT = 0, elapsedT = 0, saveT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const active = (mode === 'foot' || mode === 'drive') && !paused && !panelOpen;
  if (mode === 'menu' || active) {
    elapsedT += dt;
    updateDayNight(dt);
    updateCars(dt);
    if (mode === 'drive') updateVan(dt, true);
    else { updateVan(dt, false); if (mode === 'foot') updatePlayer(dt); }
    updateRain(dt);
  }
  let obj = { x: 0, z: 0, text: '' }, action = null;
  if (active) {
    gameClock += dt;
    hintTimer = Math.max(0, hintTimer - dt);
    checkEvents();
    obj = objective();
    action = computeAction();
    if (interactPressed && action && action.fn) action.fn();
    audio.engine(mode === 'drive', Math.min(1, Math.abs(van.speed) / vanMaxSpeed()));
    saveT += dt; if (saveT > 10) { saveT = 0; persist(); }
  } else audio.engine(false, 0);
  interactPressed = false;
  if (mode !== 'menu') { updateMarkers(obj, elapsedT); hudT += dt; if (hudT > 0.08 || active) { hudT = 0; updateHUD(action, obj); drawMinimap(obj); } }
  else { arrow.visible = false; trunkRing.visible = false; }
  updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// test/hata ayıklama erişimi
window.__kargo = { get mode() { return mode; }, get shift() { return shift; }, get carrying() { return carrying; }, player, van, save, houses, cars, setTod: t => tod = t, setWeather, teleport: (x, z) => { player.x = x; player.z = z; }, vanTo: (x, z, h = 0) => { van.x = x; van.z = z; van.heading = h; van.speed = 0; }, press: () => interactPressed = true, keys };
