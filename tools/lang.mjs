// Finds every sentence the game can show: node tools/lang.mjs lists them, node tools/lang.mjs missing it lists what Italian still lacks.
import { parseAst } from 'rolldown/parseAst';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
const files = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const SKIP = /^(look|fx|sight|gun|arena|scenery|walls|ground|moves|nav|ragdoll|weld|props|math|fit|waves|snow|canyon|desert|winter|dressing|field|optics|crowd|land|diorama|skyline|city|rigged|hands|map|ship|atlas|audio|picture|lang|settings\.css)\.js$/;
export const found = new Map(); const odd = new Set();
const add = (s, f) => { s = s.replace(/\s+/g, ' ').trim(); if (!/[A-Za-z]{2}/.test(s) || found.has(s)) return; found.set(s, f); };
const prose = (s) => /[A-Za-z]{2}/.test(s) && !/[<>=#_]|;(?! )|\.(js|glb|jpg|png|mp3|ogg|webp|svg|html)|^\W*[a-z]+[-.:/]|\bpx\b|rgba|var\(|^M\d|^(Key|Digit|Arrow|Shift|Control|Alt)[A-Z]/.test(s) && (/^[A-Z“{]/.test(s) ? !/^[A-Z][a-z]+[A-Z]|^[A-Z]{1,3}$|^[A-Z_]{4,}$/.test(s) : /^[a-z,.’'(: ]/.test(s) && / /.test(s.trim()) && !/^[a-z]+( [a-z-]+)?$/.test(s.trim()));
const cook = (n) => n.type === 'Literal' ? (typeof n.value === 'string' ? n.value : null) : n.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.cooked).join('{}') : null;
const walk = (n, f, up) => {
  if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { for (const c of n) walk(c, f, up); return; } if (!n.type) return;
  if (/^(Import|ExportAll)/.test(n.type)) return; if (n.type === 'CallExpression' && /^(querySelector|querySelectorAll|getElementById|hit|held|setAttribute|toggle|add|remove|dispatchEvent|addEventListener|warn|error)$/.test(n.callee.property?.name || n.callee.name || '') && n.arguments.every((a) => a.type === 'Literal')) return;
  if (n.type === 'ThrowStatement') return; const s = cook(n); if (s !== null) { if (prose(s)) add(s, f); else if (process.argv[2] === 'odd' && /[a-z]{3}/i.test(s) && (/^[A-Z][a-z]+$| /.test(s))) odd.add(`${f}|${s}`); }
  for (const k in n) { if (k === 'type' || k === 'start' || k === 'end' || (k === 'key' && !n.computed)) continue; if (k === 'test' && n.type !== 'x') { /* a comparison shows nothing */ if (n[k]?.type === 'BinaryExpression') continue; } walk(n[k], f, n); }
};
for (const p of files('src').filter((p) => p.endsWith('.js') && !SKIP.test(basename(p)) && !p.includes('langs') && !/deck|hulks/.test(p))) walk(parseAst(readFileSync(p, 'utf8')).body, p.replaceAll('\\', '/').replace('src/', ''));
for (const p of ['index.html', 'war.html']) { const b = readFileSync(p, 'utf8').replace(/<(style|script|svg)[\s\S]*?<\/\1>/g, ''); for (const m of b.matchAll(/>([^<>]+)</g)) add(m[1].replace(/&amp;/g, '&'), p); for (const m of b.matchAll(/(?:aria-label|placeholder|title)="([^"]+)"/g)) add(m[1], p); }
for (const p of files('src/war/maps').filter((p) => p.endsWith('.json'))) { const d = JSON.parse(readFileSync(p, 'utf8')); const go = (o) => { for (const k in o) { if ((k === 'name' || k === 'title' || k === 'text' || k === 'label') && typeof o[k] === 'string') add(o[k], basename(p)); else if (o[k] && typeof o[k] === 'object') go(o[k]); } }; go(d); }
if (process.argv[1].endsWith('lang.mjs')) {
  const L = process.argv[3], have = L && existsSync(`src/langs/${L}.js`) ? (await import(`../src/langs/${L}.js`)).default : {}; let was = ''; for (const [s, f] of found) { if (process.argv[2] === 'missing' && s in have) continue; if (f !== was) console.log(`## ${(was = f)}`); console.log(s); }
  if (process.argv[2] === 'odd') { console.log('--- not counted as text'); for (const s of odd) console.log(s); }
}
