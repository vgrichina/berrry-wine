#!/usr/bin/env node
'use strict';
// Per-second blocking-RPC table for a Threads browser run.
//
//   node tools/profile-web-frames.js --app=ID --threads --query='?rpc-census' \
//     --sample-eval="$(cat tools/page-probes/read-rpc-waits.js)" \
//     --report-eval="$(cat tools/page-probes/read-rpc-waits.js)" > run.txt
//   node tools/rpc-waits-report.js run.txt [--json] [--top=N]
//
// Differences the probe's two readings (start and end of the sample) and
// prints, per guest Worker, guest ms/s, blocking calls/s, ms/s waited and
// Worker-local answers/s, then each import's calls/s and wait ms/s, ordered
// by wait. Counts are load-immune; wait ms is not (it includes the page being
// busy elsewhere), so compare wait between arms run on the same quiet box.
const fs = require('fs');

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: rpc-waits-report.js RUN.txt [--json] [--top=N]'); process.exit(2); }
const topArg = args.find(a => a.startsWith('--top='));
const TOP = topArg ? +topArg.slice(6) : 12;
const txt = fs.readFileSync(file, 'utf8');
const grab = (tag) => {
  const m = txt.match(new RegExp('^' + tag + ': (\\{.*\\})$', 'm'));
  return m ? JSON.parse(m[1]) : null;
};
const a = grab('sample-eval'), b = grab('report-eval');
if (!a || !b) { console.error(`${file}: missing sample-eval/report-eval readings`); process.exit(1); }
const secs = (b.t - a.t) / 1000;
const pres = txt.match(/^\s+(directdraw|gdi|gpu|glide)\s+(\d+) presents\s+([\d.]+)\/s/m);
const out = { file, secs: +secs.toFixed(2), presentsPerS: pres ? +pres[3] : null, links: [] };
const r1 = x => +x.toFixed(1), r2 = x => +x.toFixed(2);
for (const lb of b.links || []) {
  if (!lb) continue;
  const la = (a.links || []).find(l => l && l.tag === lb.tag) || {};
  const d = k => (lb[k] || 0) - (la[k] || 0);
  const rows = [];
  for (const [n, [c, ms]] of Object.entries(lb.byName || {})) {
    const p = (la.byName || {})[n] || [0, 0];
    if (c - p[0] > 0) rows.push({ name: n, perS: r1((c - p[0]) / secs), waitMsPerS: r2((ms - p[1]) / secs) });
  }
  rows.sort((x, y) => y.waitMsPerS - x.waitMsPerS);
  out.links.push({ tag: lb.tag, guestMsPerS: r1(d('guestMs') / secs), syncPerS: r1(d('rpcSync') / secs),
    waitMsPerS: r2(d('rpcWaitMs') / secs), localPerS: r1(d('rpcLocal') / secs), rows });
}
if (args.includes('--json')) { console.log(JSON.stringify(out)); process.exit(0); }
console.log(`${file}: ${out.secs}s sampled, presents/s ${out.presentsPerS}`);
for (const l of out.links) {
  if (!l.syncPerS && !l.rows.length) continue;
  console.log(`  ${l.tag}: guest ${l.guestMsPerS} ms/s, sync ${l.syncPerS}/s, wait ${l.waitMsPerS} ms/s, local ${l.localPerS}/s`);
  for (const r of l.rows.slice(0, TOP)) {
    console.log(`     ${r.name.padEnd(28)} ${String(r.perS).padStart(8)}/s ${String(r.waitMsPerS).padStart(8)} ms/s`);
  }
}
