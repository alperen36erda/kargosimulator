// node tools/build.mjs  -> index.html (tek dosya). three ve esbuild gerekir: npm i
import { build } from 'esbuild'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(R, f)), b = f => rd(f).toString('base64');
const o = await build({ entryPoints: [R + '/src/main.js'], bundle: true, minify: !process.env.DEV, format: 'iife', write: false, target: 'es2022', charset: 'utf8', legalComments: 'inline', nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean) });
const snd = Object.fromEntries(fs.readdirSync(R + '/data/audio').filter(f => f.endsWith('.mp3')).map(f => [f.slice(0, -4), b('data/audio/' + f)]));
const data = `window.__DATA={map:JSON.parse(document.getElementById('d-map').textContent),bin:document.getElementById('d-bin').textContent,man:${rd('data/models.json')},loops:${rd('data/audio/loops.json')},snd:${JSON.stringify(snd)}};`;
const js = o.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); let h = rd('src/index.html').toString(); for (const [k, v] of [['CSS', rd('src/style.css').toString()], ['MAP', rd('data/map.json').toString()], ['BIN', b('data/models.bin')], ['DATA', data], ['JS', js]]) h = h.replace(`/*${k}*/`, () => v);
fs.writeFileSync(R + '/index.html', h); console.log('index.html', (h.length / 1048576).toFixed(2), 'MB, kod', (js.length / 1024 | 0), 'KB');
