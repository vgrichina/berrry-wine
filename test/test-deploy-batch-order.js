#!/usr/bin/env node
'use strict';

// Every upload batch goes live on its own, so a deploy that stops part-way
// serves a prefix of the plan. The page code and the module must never be
// split across that boundary by unrelated files.

const assert = require('assert');
const { deployStage, planDeployBatches } = require('../tools/deploy-berrry');

const MB = 1024 * 1024;
const text = (name, bytes = 10) => ({ name, content: 'x'.repeat(bytes) });
const bin = (name, bytes = 10) =>
  ({ name, content: Buffer.alloc(bytes).toString('base64'), encoding: 'base64' });

const RUNTIME = ['index.html', 'host.js', 'build-info.js', 'sw-coi.js', 'lib/apps.js',
  'lib/region-map.generated.js', 'build/wine-assembly.wasm', 'build/wine-assembly.compat.wasm'];
for (const name of RUNTIME) assert.strictEqual(deployStage(name), 'runtime', name);
for (const name of ['binaries/calc.exe', 'test/binaries/shareware/mcm/a.dll', 'fonts/a.woff2',
  'icons/apps/mcm.png']) assert.strictEqual(deployStage(name), 'assets', name);
for (const name of ['docs/re-notes/a.html', 'apps/mcm.html', 'sources.html', 'sitemap.xml',
  'screenshots/a.png', 'src/main.watx']) assert.strictEqual(deployStage(name), 'pages', name);

// The order collectTextFiles() and collectBinaries() really produce: code,
// far more notes than one batch holds, then binaries with the module last.
const files = [
  ...RUNTIME.filter(n => !n.endsWith('.wasm')).map(n => text(n)),
  ...Array.from({ length: 5 }, (_, i) => text(`docs/note-${i}.html`, 9 * MB)),
  bin('test/binaries/shareware/new-game/data.pak', 12 * MB),
  ...RUNTIME.filter(n => n.endsWith('.wasm')).map(n => bin(n, 3 * MB)),
];
const batches = planDeployBatches(files).map(b => b.map(f => f.name));

assert.deepStrictEqual(batches.flat().sort(), files.map(f => f.name).sort(),
  'every file is sent exactly once');
const holding = batches.filter(b => b.some(n => RUNTIME.includes(n)));
assert.strictEqual(holding.length, 1, 'the runtime lands in one batch');
assert.deepStrictEqual([...holding[0]].sort(), [...RUNTIME].sort(), 'and shares it with nothing');
const at = name => batches.findIndex(b => b.includes(name));
assert(at('test/binaries/shareware/new-game/data.pak') < at('index.html'),
  'a game is there before the page that offers it');
assert(at('docs/note-0.html') > at('index.html'), 'pages wait until the code is live');
assert.deepStrictEqual(planDeployBatches([]), [], 'nothing to send is no batches');

console.log('test-deploy-batch-order: all checks passed');
