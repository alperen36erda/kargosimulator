// Ortak malzeme eklentileri, prosedürel dokular
import * as THREE from 'three';
import { rng, clamp, lerp, smooth } from './util.js';
export const U = { uTime: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uLamp: { value: null }, uRect: { value: new THREE.Vector4() }, uLampC: { value: new THREE.Color(1.0, .72, .42).multiplyScalar(3.3) }, uCloud: { value: 0 }, uNoise: { value: null }, uHour: { value: 9 }, uWind: { value: 1 }, uCam: { value: new THREE.Vector3() } };
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogP;\n#endif'; C.fog_vertex = '#ifdef USE_FOG\n vFogP = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogP; uniform float fogNear; uniform float fogFar;\n#endif';
C.fog_fragment = `#ifdef USE_FOG
 float fD=length(vFogP); float fF=1.-exp(-pow(fD*fogNear,1.4)); vec3 fC=fogColor;
 #if defined(STANDARD) && NUM_DIR_LIGHTS>0
  float fS=max(dot(vFogP/max(fD,.001),directionalLights[0].direction),0.); fC+=directionalLights[0].color*fogFar*(pow(fS,10.)*.5+fS*fS*.10);
 #endif
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fC,fF);
#endif`;
export function patch(mat, o = {}) {
  mat.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k]; if (o.uniforms) for (const k in o.uniforms) s.uniforms[k] = o.uniforms[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime,uWind; uniform vec3 uCam; ${o.vp || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vb || ''}`)
      .replace('#include <project_vertex>', `vec4 wFX=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wFX=instanceMatrix*wFX;\n#endif\n wFX=modelMatrix*wFX; vWP=wFX.xyz;\n#include <project_vertex>\n${o.ve || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime,uWet,uNight,uCloud,uHour; uniform sampler2D uLamp,uNoise; uniform vec4 uRect; uniform vec3 uLampC,uCam;\nfloat h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}\n${o.fp || ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.fc || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.fr || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.fm || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fn || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fe || ''}\n${o.noWet ? '' : 'float wU=uWet*smoothstep(.25,.85,inverseTransformDirection(normal,viewMatrix).y); roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.46),wU); diffuseColor.rgb*=mix(1.,.55,wU);'}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec2 lu=(vWP.xz-uRect.xy)/uRect.zw; vec3 li=texture2D(uLamp,lu).r*uLampC*uNight; reflectedLight.indirectDiffuse+=li*BRDF_Lambert(material.diffuseColor)*${o.lampV || '1.'}; }\n${o.fl || ''}`);
    if (o.post) o.post(s); mat.userData.s = s;
  };
  mat.customProgramCacheKey = () => o.key || mat.uuid; return mat;
}
export const std = (c, r = .8, m = 0, o = {}) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }), { key: 'std' });
// ------------------------------------------------------------------ gürültü
export function noise(N, cells, seed, oct = 4, gain = .5) { // döşenebilir fbm 0..1
  const o = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let q = 0; q < oct; q++) { const c = cells << q; if (c > N) break; const r = rng(seed + q * 131), L = new Float32Array(c * c); for (let i = 0; i < L.length; i++) L[i] = r(); const xi = new Int32Array(N), xf = new Float32Array(N); for (let i = 0; i < N; i++) { const u = i * c / N; xi[i] = u | 0; const f = u - xi[i]; xf[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) { const a = xi[y] * c, b = ((xi[y] + 1) % c) * c, g = xf[y]; for (let x = 0; x < N; x++) { const i = xi[x], j = (i + 1) % c, f = xf[x]; const t = L[a + i] + (L[a + j] - L[a + i]) * f, u = L[b + i] + (L[b + j] - L[b + i]) * f; o[y * N + x] += (t + (u - t) * g) * amp; } } tot += amp; amp *= gain; }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
export function dataTex(d, w, h, o = {}) { const t = new THREE.DataTexture(d, w, h, o.f || THREE.RGBAFormat, o.t || THREE.UnsignedByteType); t.wrapS = t.wrapT = o.w || THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = o.mip !== false; t.anisotropy = o.a || 4; t.needsUpdate = true; return t; }
// katman: h yükseklik(0..1), c(x,y,h)->[r,g,b] 0..1, r(x,y,h)->pürüzlülük, k normal gücü
function layer(N, A, M, z, h, col, rough, k) {
  const o = z * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, p = o + i * 4, H = h[i], dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * k, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), c = col(x, y, H, i); A[p] = clamp(c[0], 0, 1) * 255; A[p + 1] = clamp(c[1], 0, 1) * 255; A[p + 2] = clamp(c[2], 0, 1) * 255; A[p + 3] = clamp(rough(x, y, H, i), 0, 1) * 255; M[p] = (-dx * l * .5 + .5) * 255; M[p + 1] = (-dy * l * .5 + .5) * 255; M[p + 2] = clamp(H, 0, 1) * 255; M[p + 3] = 255; }
}
function arr(d, N, z) { const t = new THREE.DataArrayTexture(d, N, N, z); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
export function groundTextures(N = 512) { // 0 asfalt 1 kilit parke 2 kaldırım 3 çim 4 toprak 5 beton
  const Z = 6, A = new Uint8Array(N * N * 4 * Z), M = new Uint8Array(N * N * 4 * Z), n1 = noise(N, 4, 1, 5), n2 = noise(N, 64, 2, 3, .7), n3 = noise(N, 16, 3, 4), n4 = noise(N, 128, 4, 2, .8), r = rng(5);
  const ag = new Float32Array(N * N); for (let k = 0; k < N * N * .09; k++) { const x = r() * N | 0, y = r() * N | 0, s = r() < .3 ? 2 : 1, v = r(); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) ag[((y + j) % N) * N + (x + i) % N] = v; }
  const cr = new Float32Array(N * N); for (let k = 0; k < 7; k++) { let x = r() * N, y = r() * N, a = r() * 6.28; for (let i = 0; i < 260; i++) { a += (r() - .5) * .7; x += Math.cos(a); y += Math.sin(a); const p = ((y | 0) % N + N) % N * N + ((x | 0) % N + N) % N; cr[p] = 1; cr[(p + 1) % (N * N)] = Math.max(cr[(p + 1) % (N * N)], .5); } }
  let h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = clamp(.45 + (n2[i] - .5) * .5 + ag[i] * .35 - cr[i] * .4, 0, 1);
  layer(N, A, M, 0, h, (x, y, H, i) => { const b = .205 + (n1[i] - .5) * .09 + (n4[i] - .5) * .10 + ag[i] * .13 - cr[i] * .06; return [b * 1.02, b, b * .985]; }, (x, y, H, i) => .86 + (n3[i] - .5) * .16, 1.7);
  // I tipi kilit parke
  const bw = N / 16, bh = N / 8, block = (x, y) => { const c = Math.floor(x / bw), oy = c % 2 ? bh / 2 : 0, yy = (y + oy) % N, q = Math.floor(yy / bh), u = (x % bw) / bw, v = (yy % bh) / bh, wv = .07 * (Math.abs(v - .5) < .27 ? 1 : -1), e = Math.min(u + wv, 1 - u + wv * -1 + (c % 2 ? 0 : 0), v, 1 - v); return [clamp(e / .09, 0, 1), c * 31 + q * 17]; }, bl = new Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) bl[y * N + x] = block(x, y); for (let i = 0; i < h.length; i++) h[i] = clamp(smooth(0, 1, bl[i][0]) * .75 + (n2[i] - .5) * .22 + .08, 0, 1);
  const hs = k => { const s = Math.sin(k * 127.1) * 43758.5; return s - Math.floor(s); };
  layer(N, A, M, 1, h, (x, y, H, i) => { const t = hs(bl[i][1]), b = .40 + (t - .5) * .10 + (n1[i] - .5) * .16 + (n4[i] - .5) * .12, g = 1 - .62 * (1 - smooth(.0, .8, bl[i][0])); return [b * g * 1.01, b * g * .985, b * g * .94]; }, () => .88, 3.4);
  // kaldırım karosu (kırmızı/gri)
  const T = N / 8, tl = (x, y) => { const u = (x % T) / T, v = (y % T) / T; return [clamp(Math.min(u, 1 - u, v, 1 - v) / .045, 0, 1), Math.floor(x / T) * 13 + Math.floor(y / T) * 57, Math.abs((u * 4) % 1 - .5) < .12 || Math.abs((v * 4) % 1 - .5) < .12 ? 0 : 1]; }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) bl[y * N + x] = tl(x, y); for (let i = 0; i < h.length; i++) h[i] = clamp(smooth(0, 1, bl[i][0]) * (.62 + bl[i][2] * .16) + (n2[i] - .5) * .2 + .06, 0, 1);
  layer(N, A, M, 2, h, (x, y, H, i) => { const t = hs(bl[i][1]), red = t < .0 ? 1 : 0, b = .47 + (hs(bl[i][1] + 3) - .5) * .09 + (n1[i] - .5) * .18 + (n4[i] - .5) * .08, g = 1 - .55 * (1 - smooth(0, .9, bl[i][0])); return [b * g * (red ? 1 : 1.0), b * g * (red ? .6 : .975), b * g * (red ? .5 : .92)]; }, () => .84, 2.8);
  const gr = noise(N, 128, 11, 2, .9), g2 = noise(N, 32, 12, 3); for (let i = 0; i < h.length; i++) h[i] = clamp(gr[i] * .7 + g2[i] * .35 - .02, 0, 1);
  layer(N, A, M, 3, h, (x, y, H, i) => { const c = mixc(hex(0x35461c), hex(0x6f8238), clamp(H * 1.3 - .15, 0, 1)), d = mixc(c, hex(0x8f8a52), smooth(.56, .74, n1[i]) * .75); const k = .72 + H * .5; return [d[0] * k, d[1] * k, d[2] * k]; }, () => .95, 3.2);
  for (let i = 0; i < h.length; i++) h[i] = clamp(n3[i] * .6 + gr[i] * .5 - .05, 0, 1);
  layer(N, A, M, 4, h, (x, y, H, i) => { const c = mixc(hex(0x4a3a28), hex(0x86704f), clamp(n3[i] * 1.2 - .1, 0, 1)), l = ag[i] > .55 ? mixc(c, hex(0x7a5428), .6) : c, k = .7 + H * .5; return [l[0] * k, l[1] * k, l[2] * k]; }, () => .96, 3);
  for (let i = 0; i < h.length; i++) h[i] = clamp(.6 + (n2[i] - .5) * .35 - cr[i] * .16, 0, 1);
  layer(N, A, M, 5, h, (x, y, H, i) => { const b = .50 + (n1[i] - .5) * .22 + (n4[i] - .5) * .08 - cr[i] * .07; return [b, b * .985, b * .95]; }, () => .85, 1.4);
  return { a: arr(A, N, Z), n: arr(M, N, Z) };
}
export function wallTextures(N = 512) { // 0 sıva 1 oluklu sac 2 taş kaplama 3 tuğla 4 kiremit 5 membran/çakıl 6 ahşap 7 düz
  const Z = 8, A = new Uint8Array(N * N * 4 * Z), M = new Uint8Array(N * N * 4 * Z), n1 = noise(N, 4, 21, 5), n2 = noise(N, 64, 22, 3, .75), n3 = noise(N, 16, 23, 4), h = new Float32Array(N * N), hs = k => { const s = Math.sin(k * 127.1 + 3.7) * 43758.5; return s - Math.floor(s); };
  for (let i = 0; i < h.length; i++) h[i] = clamp(.5 + (n2[i] - .5) * .9, 0, 1); layer(N, A, M, 0, h, (x, y, H, i) => { const b = .93 + (n1[i] - .5) * .22 + (n2[i] - .5) * .06; return [b, b, b * .99]; }, (x, y, H, i) => .88 + (n3[i] - .5) * .1, .9);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N * 10) % 1; h[y * N + x] = u < .12 ? u / .12 : u < .5 ? 1 : u < .62 ? 1 - (u - .5) / .12 : 0; } layer(N, A, M, 1, h, (x, y, H, i) => { const b = .84 + (n1[i] - .5) * .12 + H * .05; return [b, b, b * 1.01]; }, () => .46, 5);
  { const RW = N / 8, px = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.floor(y / RW), W = N / (3 + r % 2), o = hs(r) * W, xx = (x + o) % N, c = Math.floor(xx / W), u = (xx % W) / W, v = (y % RW) / RW, e = Math.min(u * W, (1 - u) * W, v * RW, (1 - v) * RW); px.push([clamp(e / 5, 0, 1), r * 7 + c * 3]); } for (let i = 0; i < h.length; i++) h[i] = clamp(px[i][0] * (.45 + hs(px[i][1]) * .3) + (n3[i] - .5) * .5 * px[i][0], 0, 1); layer(N, A, M, 2, h, (x, y, H, i) => { const t = hs(px[i][1] + 9), b = (.62 + (t - .5) * .22 + (n3[i] - .5) * .25) * (.55 + .45 * px[i][0]); return [b * 1.03, b * .96, b * .85]; }, () => .86, 3.2); }
  { const RW = N / 16, W = N / 6, px = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.floor(y / RW), xx = (x + (r % 2) * W / 2) % N, c = Math.floor(xx / W), u = xx % W, v = y % RW, e = Math.min(u, W - u, v, RW - v); px.push([clamp((e - 1) / 2.2, 0, 1), r * 11 + c * 5]); } for (let i = 0; i < h.length; i++) h[i] = clamp(px[i][0] * .7 + (n2[i] - .5) * .35, 0, 1); layer(N, A, M, 3, h, (x, y, H, i) => { const t = hs(px[i][1]), k = .8 + (t - .5) * .3 + (n3[i] - .5) * .25, m = 1 - px[i][0]; return [lerp(.70 * k, .6, m), lerp(.40 * k, .57, m), lerp(.28 * k, .52, m)]; }, () => .9, 2.4); }
  { const TW = N / 8, TH = N / 6, px = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.floor(y / TH), u = (x % TW) / TW, v = (y % TH) / TH, a = Math.sin(u * Math.PI); px.push([a, v, r * 13 + Math.floor(x / TW) * 7]); } for (let i = 0; i < h.length; i++) h[i] = clamp(px[i][0] * .62 + (px[i][1]) * .34 + (n2[i] - .5) * .1, 0, 1); layer(N, A, M, 4, h, (x, y, H, i) => { const t = hs(px[i][2]), k = (.78 + (t - .5) * .30 + (n3[i] - .5) * .3) * (.45 + .55 * smooth(0, .5, px[i][0])) * (.62 + .38 * smooth(0, .16, px[i][1])); return [.92 * k, .92 * k, .92 * k]; }, () => .8, 4.2); }
  for (let i = 0; i < h.length; i++) h[i] = clamp(n2[i], 0, 1); layer(N, A, M, 5, h, (x, y, H, i) => { const b = .42 + (n1[i] - .5) * .3 + (n2[i] - .5) * .25; return [b, b * .98, b * .95]; }, () => .95, 2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = Math.floor(x / (N / 6)), u = (x % (N / 6)) / (N / 6), i = y * N + x; h[i] = clamp((Math.min(u, 1 - u) < .03 ? 0 : .7) + (n3[(y >> 3) * N + x] - .5) * .4, 0, 1); } layer(N, A, M, 6, h, (x, y, H, i) => { const c = Math.floor(x / (N / 6)), k = (.75 + hs(c) * .3 + (n3[(y >> 4) * N + x] - .5) * .5) * (H < .2 ? .35 : 1); return [.60 * k, .40 * k, .24 * k]; }, () => .55, 1.8);
  h.fill(.5); layer(N, A, M, 7, h, () => [1, 1, 1], () => .7, 0); return { a: arr(A, N, Z), n: arr(M, N, Z) };
}
export function canvasTex(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: false }); draw(x, w, h, c); const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = o.a || 4; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flip === false) t.flipY = false; return t; }
// UV türevinden teğet uzayı (dizi dokular için)
export const TBN = `vec3 pNrm(vec3 n,vec2 uv,vec2 m,float s){vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 a=dFdx(uv),b=dFdy(uv);vec3 c=cross(q1,n),d=cross(n,q0);vec3 T=c*a.x+d*b.x,Bt=c*a.y+d*b.y;float dt=max(dot(T,T),dot(Bt,Bt));float k=dt==0.?0.:inversesqrt(dt);return normalize(T*(m.x*k*s)+Bt*(m.y*k*s)+n);}`;
