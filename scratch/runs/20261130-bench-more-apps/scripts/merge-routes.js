#!/usr/bin/env node
'use strict';
// tl;dr: build the sweep's routes.json: tier-stack's three already-verified
// gameplay routes (spelhd level 1, h2g adventure map, starcraft mission;
// apps-tier.json, with its 'sc'/'spelhd' input tokens expanded) plus every
// entry of ../routes/*.json (route finders' outputs; keys starting with '_'
// and entries with "skip": true are left out). Extra fields (note, userWin,
// ...) are kept; bsweep/vroute ignore them.
//   node merge-routes.js OUT.json
const fs = require('fs');
const path = require('path');
const tier = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps-tier.json'), 'utf8'));
const SC_INPUT = ['100:focus-main-window', '120:keydown:27', '125:keyup:27', '300:keydown:27', '305:keyup:27',
  '600:keydown:27', '605:keyup:27', '900:keydown:13', '905:keyup:13', '1200:keydown:27', '1205:keyup:27',
  '4400:mousemove:545:393', '4410:mousedown:545:393', '4420:mouseup:545:393',
  '4800:mousemove:198:261', '4810:mousedown:198:261', '4820:mouseup:198:261'];
const out = {
  spelhd: { ...tier.spelhd, input: 'spelhd-input.txt', note: 'tier-stack route: Spelunky HD level 1' },
  h2g: { ...tier.h2g, note: 'tier-stack route: Heroes II adventure map' },
  sc: { ...tier.starcraft_shareware, input: SC_INPUT, note: 'tier-stack route: StarCraft Terran mission (Tips dialog at window start)' },
};
const dir = path.join(__dirname, '..', 'routes');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && !/probe/.test(f)).sort()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const [k, v] of Object.entries(r)) {
    if (k.startsWith('_') || !v || v.skip || !v.args || !v.win) continue;
    if (out[k]) console.error(`duplicate route ${k} in ${f}; keeping the later one`);
    out[k] = { ...v, from: f };
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + '\n');
console.log(Object.entries(out).map(([k, v]) => `${k}:${v.b}:${v.win}`).join('\n'));
