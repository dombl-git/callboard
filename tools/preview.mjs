#!/usr/bin/env node
// Folds the site into one file, preview.html, that opens without a server. Still locked.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const docs = join(dirname(fileURLToPath(import.meta.url)), '../docs');
const read = (f, e = 'utf8') => readFileSync(join(docs, f), e);
const pics = Object.fromEntries(readdirSync(join(docs, 'img')).filter((f) => f.endsWith('.webp')).map((f) => [f.slice(0, -5), `data:image/webp;base64,${read(`img/${f}`, 'base64')}`]));
const inline = (s) => s.replace(/img\/([\w-]+)\.webp/g, (_, n) => pics[n]);
const css = inline(read('styles.css')).replace(/url\((fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${read(f, 'base64')})`);
const strip = (s) => s.replace(/^import .*$/gm, '').replace(/^export /gm, '');
// Each file keeps its own scope, handing over only the names app.js imports.
const names = (s) => [...s.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]);
const mod = (f) => { const s = read(f); return `const {${names(s)}} = (() => {${strip(s)}\nreturn {${names(s)}};})();`; };
const js = `globalThis.CALLBOARD_IMG = ${JSON.stringify(pics)};\nglobalThis.CALLBOARD_VAULT = ${read('vault.json').trim()};\n${mod('engine.js')}\n${mod('lock.js')}\n${strip(read('app.js'))}`.replaceAll('</script', '<\\/script');
const html = inline(read('index.html'))
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '').replace(/<link rel="preload"[^>]*>\n/, '')
  .replace(/href="icon.svg"/, `href="data:image/svg+xml;base64,${read('icon.svg', 'base64')}"`)
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="app.js"></script>', '')
  .replace('</body>', () => `<script type="module">${js}</script>\n</body>`);
writeFileSync(join(docs, '../preview.html'), html);
console.log(`preview.html, ${Math.round(html.length / 1024)} KB`);
