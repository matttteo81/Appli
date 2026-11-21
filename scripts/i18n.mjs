#!/usr/bin/env node
// Outil des traductions de Fil (src/i18n/locales/*.json).
//
//   node scripts/i18n.mjs merge <lang> <fichier.json>  fusionne des clés (objet imbriqué ou à plat « a.b.c »)
//   node scripts/i18n.mjs missing <lang>               clés présentes en français mais absentes dans <lang>
//   node scripts/i18n.mjs check                        bilan de toutes les langues + variables {{x}} cohérentes
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src/i18n/locales');
const file = (l) => path.join(DIR, `${l}.json`);
const read = (l) => (fs.existsSync(file(l)) ? JSON.parse(fs.readFileSync(file(l), 'utf8')) : {});
const write = (l, o) => fs.writeFileSync(file(l), JSON.stringify(sort(o), null, 2) + '\n');
const sort = (o) =>
  typeof o !== 'object' || o === null
    ? o
    : Object.fromEntries(Object.keys(o).sort().map((k) => [k, sort(o[k])]));

function flat(o, pre = '', out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object') flat(v, key, out);
    else out[key] = v;
  }
  return out;
}
function setPath(o, key, v) {
  const parts = key.split('.');
  let cur = o;
  for (const p of parts.slice(0, -1)) cur = cur[p] = typeof cur[p] === 'object' && cur[p] ? cur[p] : {};
  cur[parts.at(-1)] = v;
}
const langs = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const vars = (s) => [...String(s).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort().join(',');
// Clés de pluriel : « x_one », « x_other »… comptent comme la clé de base.
const base = (k) => k.replace(/_(zero|one|two|few|many|other)$/, '');

const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'merge') {
  const cur = read(a);
  const add = flat(JSON.parse(fs.readFileSync(b, 'utf8')));
  for (const [k, v] of Object.entries(add)) setPath(cur, k, v);
  write(a, cur);
  console.log(`${a}: +${Object.keys(add).length} clés`);
} else if (cmd === 'missing') {
  const fr = flat(read('fr'));
  const have = flat(read(a));
  const haveBase = new Set(Object.keys(have).map(base));
  const out = {};
  for (const [k, v] of Object.entries(fr)) if (!(k in have) && !haveBase.has(base(k))) out[k] = v;
  console.log(JSON.stringify(out, null, 1));
} else if (cmd === 'check') {
  const fr = flat(read('fr'));
  const frBase = new Set(Object.keys(fr).map(base));
  let bad = 0;
  for (const l of langs()) {
    const have = flat(read(l));
    const haveBase = new Set(Object.keys(have).map(base));
    const missing = [...frBase].filter((k) => !haveBase.has(k));
    const extra = [...haveBase].filter((k) => !frBase.has(k));
    const wrongVars = Object.keys(have).filter((k) => {
      const ref = fr[k] ?? fr[`${base(k)}_other`] ?? fr[base(k)];
      return ref !== undefined && vars(ref).replace('count', '') !== vars(have[k]).replace('count', '');
    });
    if (missing.length || extra.length || wrongVars.length) bad++;
    console.log(
      `${l.padEnd(3)} ${String(haveBase.size).padStart(5)}/${frBase.size}` +
        (missing.length ? `  manquantes: ${missing.length}` : '') +
        (extra.length ? `  en trop: ${extra.slice(0, 5).join(' ')}` : '') +
        (wrongVars.length ? `  variables: ${wrongVars.slice(0, 5).join(' ')}` : ''),
    );
  }
  process.exit(bad ? 1 : 0);
} else {
  console.log('usage: merge <lang> <file> | missing <lang> | check');
}
