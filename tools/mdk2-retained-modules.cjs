'use strict';
// tools/mdk2-retained-modules.cjs -- the historical control modules that
// test/test-mdk2-native-pending-context.js runs its disabled-parity program on.
//
//   tl;dr
//   const retained = require('./mdk2-retained-modules.cjs');
//   retained.MODULES        // [{path, bytes, sha256}]: build/*.wasm of commit SOURCE
//   retained.load(row)      // the module bytes, size- and SHA-checked;
//                           //   rebuilt from Git on a cache miss (~1 min)
//   node tools/mdk2-retained-modules.cjs   // build the cache now, print the rows
//
// The modules were retained in scratch/runs/20261104-mdk2-fresh-pending-scene
// (runtime-pins.json.gz moduleFiles), lost with scratch on 2026-12-01. They
// are the build of SOURCE and that build reproduces byte for byte: a detached
// temporary worktree at SOURCE, `bash tools/build.sh`, nothing else. Their
// identities are the original manifest's, recorded in the repo:
// tools/mdk2-immutable-runtime-resolver.cjs (BINDING oldSHA256 rows) and
// docs/re-notes/mdk2-immutable-runtime-resolver-20261104.md (sizes). A build
// that does not reproduce them is refused; current outputs never substitute.
// The cache lives in scratch/retained-modules/ (ignored, regenerable).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = '1329b1ba6eb00144ff77d4cd92a8513d4fc953ad';
const CACHE = path.join(ROOT, 'scratch/retained-modules');
const MODULES = Object.freeze([
  {path: 'build/wine-assembly.wasm', bytes: 2143540,
    sha256: 'cffca869b541e6eff12ae3a6b74c4476977e0a7e23cd43d8ec5ba8faecd4bcee'},
  {path: 'build/wine-assembly.compat.wasm', bytes: 2146153,
    sha256: '580f49f3c78d26e6855efa0beb37046d03ea24690ff98cfcb3e94ce5e6cb1ee3'},
].map(row => Object.freeze(row)));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const cacheFile = row => path.join(CACHE, `mdk2-${row.sha256}.wasm`);

function check(row, bytes) {
  assert.equal(bytes.length, row.bytes, `retained module size mismatch: ${row.path}`);
  assert.equal(sha(bytes), row.sha256, `retained module mismatch: ${row.path}`);
  return bytes;
}
// Build SOURCE in a temporary detached worktree; keep only matching modules.
function rebuild() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdk2-retained-'));
  const git = args => cp.execFileSync('git', args, {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe']});
  git(['worktree', 'add', '--detach', dir, SOURCE]);
  try {
    process.stderr.write(`mdk2-retained-modules: building ${SOURCE.slice(0, 9)} in ${dir}\n`);
    const r = cp.spawnSync('bash', ['tools/build.sh'], {cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26});
    assert.equal(r.status, 0, `historical build failed:\n${(r.stdout + r.stderr).slice(-4000)}`);
    fs.mkdirSync(CACHE, {recursive: true});
    for (const row of MODULES) {
      const bytes = check(row, fs.readFileSync(path.join(dir, row.path)));
      const tmp = cacheFile(row) + '.tmp-' + process.pid;
      fs.writeFileSync(tmp, bytes); fs.renameSync(tmp, cacheFile(row));
    }
  } finally {
    git(['worktree', 'remove', '--force', dir]);
  }
}
function load(row) {
  assert(MODULES.includes(row), 'not a retained module row');
  if (!fs.existsSync(cacheFile(row))) rebuild();
  return check(row, fs.readFileSync(cacheFile(row)));
}
module.exports = {SOURCE, MODULES, load, rebuild};
if (require.main === module) {
  for (const row of MODULES) { load(row); console.log(`${row.path} ${row.bytes} ${row.sha256} ${path.relative(ROOT, cacheFile(row))}`); }
}
