#!/usr/bin/env node
'use strict';
// node /absolute/tools/wasm-replay-invoke.cjs /absolute/invocation.json SHA256
// Invocation pins a helper and unit-config bytes. Unit paths are relative to
// the unit config's directory, independent of eval origin and launcher cwd.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function exact(o, keys) {
  if (!o || typeof o !== 'object' || Array.isArray(o) ||
      Object.keys(o).sort().join() !== keys.sort().join()) throw Error('invocation schema');
}
function pinned(file, expected) {
  if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected)) throw Error('invocation SHA256 required');
  const b = fs.readFileSync(file);
  if (sha(b) !== expected) throw Error('invocation SHA256 mismatch: ' + file);
  return b;
}
function resolve(base, value) {
  if (typeof value !== 'string' || !value || value.includes('\0')) throw Error('invocation path');
  return path.resolve(base, value);
}
async function invoke(file, expected) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) throw Error('absolute invocation config required');
  const manifest = JSON.parse(pinned(file, expected));
  exact(manifest, ['schema', 'helper', 'config']);
  if (manifest.schema !== 1) throw Error('invocation schema version');
  for (const f of [manifest.helper, manifest.config]) exact(f, ['path', 'sha256']);
  if (typeof manifest.helper.path !== 'string' || !path.isAbsolute(manifest.helper.path)) throw Error('absolute helper required');
  const helper = manifest.helper.path;
  pinned(helper, manifest.helper.sha256);
  const configPath = resolve(path.dirname(file), manifest.config.path);
  const c = JSON.parse(pinned(configPath, manifest.config.sha256));
  for (const key of ['engine', 'module', 'warp', 'wasnap']) {
    if (!c[key] || typeof c[key] !== 'object') throw Error('unit input missing: ' + key);
    c[key].path = resolve(path.dirname(configPath), c[key].path);
  }
  c.receipt = resolve(path.dirname(configPath), c.receipt);
  // Validate with the maintained runner; do not duplicate or relax acceptance.
  const unit = require(helper);
  const result = await unit.run(unit.config(c));
  return {schema: 1, unitID: result.unitID, status: result.status, receipt: c.receipt};
}
module.exports = {invoke};
if (require.main === module) {
  (async () => {
    if (process.argv.length !== 4) throw Error('usage: ABSOLUTE_INVOCATION.json SHA256');
    console.log(JSON.stringify(await invoke(process.argv[2], process.argv[3])));
  })().catch(e => { console.error('replay-invoke: ' + e.stack); process.exitCode = 1; });
}
