#!/usr/bin/env node
'use strict';
// tl;dr: load-drift-robust deltas for gsweep results. The box is shared, so
// whole-run user CPU on an E-core drifts 30%+ with other users' load. An app's
// arms run back to back inside one round (rep), so pair them: per rep r,
// ratio = user(arm, r) / user(D, r); report the median and the spread
// (min..max) of the ratios over reps, for whole-run user and the cpu-window.
// The null band is the D2 row.
//
//   node gpaired.js RESULTS.jsonl [...] [--md=OUT] [--json=OUT]
const fs = require('fs');
const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
const flag = n => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : null; };
const rows = files.flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse))
  .filter(r => r.code === 0 && r.user != null);
const ORDER = ['D', 'D2', 'T', 'X', 'XB', 'XC', 'XBC', 'XCS', 'XBCS', 'XC4', 'DN', 'XCN', 'XC4N', 'O', 'F', 'G', 'S', 'FL', 'Z', 'Ss', 'L'];
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const win = r => r.wins && r.wins.length ? r.wins.reduce((t, w) => t + w.user, 0) : null;
const p = x => x == null ? '   -  ' : (x >= 0 ? '+' : '') + (100 * x).toFixed(1) + '%';
const apps = [...new Set(rows.map(r => r.app))];
let md = ''; const out = {};
for (const app of apps) {
  const rs = rows.filter(r => r.app === app);
  const D = new Map(rs.filter(r => r.arm === 'D').map(r => [r.rep, r]));
  const arms = [...new Set(rs.map(r => r.arm))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  md += `\n== ${app}\n  arm  n  paired-dUser (min..max)          paired-dWin (min..max)\n`;
  out[app] = {};
  for (const a of arms) {
    const pr = rs.filter(r => r.arm === a && D.has(r.rep));
    const u = pr.map(r => r.user / D.get(r.rep).user - 1);
    const w = pr.filter(r => win(r) && win(D.get(r.rep))).map(r => win(r) / win(D.get(r.rep)) - 1);
    const o = { n: pr.length, dUser: med(u), uMin: Math.min(...u), uMax: Math.max(...u), dWin: med(w), wMin: Math.min(...w), wMax: Math.max(...w) };
    out[app][a] = o;
    md += `  ${a.padEnd(3)} ${String(o.n).padStart(2)}  ${p(o.dUser).padStart(7)} (${p(o.uMin)}..${p(o.uMax)})`.padEnd(42) +
      `${p(o.dWin).padStart(7)} (${p(o.wMin)}..${p(o.wMax)})\n`;
  }
}
process.stdout.write(md);
if (flag('md')) fs.writeFileSync(flag('md'), md);
if (flag('json')) fs.writeFileSync(flag('json'), JSON.stringify(out, null, 1));
