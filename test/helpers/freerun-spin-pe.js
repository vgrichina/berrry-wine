#!/usr/bin/env node
'use strict';
// freerun-spin-pe.js -- the free-run snapshot fixture
// (test/binaries/snapshot/freerun-spin.exe; test-cli-snapshot-freerun.js).
//
//   tl;dr
//   node test/helpers/freerun-spin-pe.js [OUT.exe]   writes the fixture
//   main      starts two spinner threads and a loader thread, then
//             Sleep(5) x 150 (counter 'ticks') and ExitProcess(0).
//   spinners  increment their counter forever, never yielding: under
//             free-run --threads a Worker slice of each is in flight at
//             nearly every host loop top.
//   loader    LoadLibraryA("nosuch.dll") (a Worker DLL lookup that misses),
//             counts it, Sleep(1), forever.
//   Counters: ticks, spinA, spinB, loads (absolute addresses, layout()).
//   Deterministic bytes: test-cli-snapshot-freerun.js compares the committed exe
//   with this generator's output.
const { MiniPe } = require('./mini-pe');

function build() {
  const pe = new MiniPe({ imports: {
    'KERNEL32.dll': ['CreateThread', 'Sleep', 'ExitProcess', 'LoadLibraryA'],
  } });
  for (const n of ['ticks', 'spinA', 'spinB', 'loads']) pe.data(n, 4);
  pe.data('dllName', 'nosuch.dll');
  const startThread = label => {
    pe.push(0); pe.push(0); pe.push(0); pe.pushLabel(label); pe.push(0); pe.push(0);
    pe.callImport('CreateThread');
  };
  pe.label('main');
  startThread('spinA'); startThread('spinB'); startThread('loader');
  pe.label('tick');
  pe.push(5); pe.callImport('Sleep');
  pe.incMem('ticks'); pe.loadEax('ticks'); pe.cmpEax(150); pe.jnz('tick');
  pe.push(0); pe.callImport('ExitProcess');

  pe.label('spinA'); pe.incMem('spinA'); pe.jmp('spinA');
  pe.label('spinB'); pe.incMem('spinB'); pe.jmp('spinB');

  pe.label('loader');
  pe.pushData('dllName'); pe.callImport('LoadLibraryA'); pe.incMem('loads');
  pe.push(1); pe.callImport('Sleep'); pe.jmp('loader');

  const layout = Object.fromEntries(['ticks', 'spinA', 'spinB', 'loads'].map(n => [n, pe.addr(n)]));
  return { bytes: pe.build('main'), layout };
}

if (require.main === module) {
  const out = process.argv[2] || require('path').join(__dirname, '../binaries/snapshot/freerun-spin.exe');
  require('fs').mkdirSync(require('path').dirname(out), { recursive: true });
  const { bytes, layout } = build();
  require('fs').writeFileSync(out, bytes);
  console.log(`wrote ${out} (${bytes.length} bytes)`, JSON.stringify(Object.fromEntries(
    Object.entries(layout).map(([k, v]) => [k, '0x' + v.toString(16)]))));
}

module.exports = { build };
