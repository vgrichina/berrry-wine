'use strict';
// test-cli-snapshot-freerun.js -- parallel --threads saves are never refused, and
// each one loads and runs to completion on a serial schedule.
//
//   tl;dr
//   Fixture test/binaries/snapshot/freerun-spin.exe (generator
//   test/helpers/freerun-spin-pe.js): two Worker threads spin forever, one
//   loops on LoadLibraryA of a missing DLL (a Worker DLL lookup), main sleeps
//   150 x 5 ms and exits. Parallel runs are not deterministic, so VERIFY
//   cannot compare them; instead, for each of several batches:
//   - a --threads (parallel) run saves at exactly that batch: no refusal,
//     no slide;
//   - a --threads --threads-serial run loads that file (the fingerprint
//     admits the schedule switch) and runs to [Exit] code=0.
//   Also: the committed exe is exactly what the generator writes.
//   Outputs go to OUT_DIR (argv[2], default a temp dir).
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { build } = require('./helpers/freerun-spin-pe');

const root = path.resolve(__dirname, '..');
const exe = 'test/binaries/snapshot/freerun-spin.exe';
assert.ok(Buffer.from(build().bytes).equals(fs.readFileSync(path.join(root, exe))), 'fixture matches its generator');
const out = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'snap-freerun-')));
fs.mkdirSync(out, { recursive: true });
const common = [`--exe=${exe}`, '--threads', '--max-batches=400', '--stuck-after=0', '--quiet-api', '--quiet-blocks'];
const run = (name, args) => {
  const r = spawnSync(process.execPath, ['test/run.js', ...common, ...args],
    { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 26 });
  const text = (r.stdout || '') + (r.stderr || '');
  fs.writeFileSync(path.join(out, name + '.txt'), text);
  return { status: r.status, text };
};

for (const batch of [3, 9, 17, 26, 35, 44]) {
  const file = path.join(out, `fr-${batch}.wasnap`);
  const saved = run(`save-${batch}`, [`--snapshot-save=${batch}:${file}`, '--snapshot-save-exit']);
  assert.match(saved.text, new RegExp(`\\[snapshot\\] saved batch ${batch} `), `batch ${batch}: saved, not refused (save-${batch}.txt)`);
  assert.doesNotMatch(saved.text, /\[snapshot\] .*(not quiet|refus)/, `batch ${batch}: no refusal`);
  const loaded = run(`load-${batch}`, ['--threads-serial', `--snapshot-load=${file}`]);
  assert.match(loaded.text, new RegExp(`\\[snapshot\\] loaded .*batch ${batch},`), `batch ${batch}: loads (load-${batch}.txt)`);
  assert.match(loaded.text, /\[Exit\] code=0/, `batch ${batch}: the serial continuation runs to completion`);
  console.log(`batch ${batch}: saved, loaded, ran to exit`);
}
console.log(`test-cli-snapshot-freerun: ok (${out})`);
