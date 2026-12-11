#!/usr/bin/env node
'use strict';

// test/missing-fixture.js must record a gitignored file that a browser test
// asks the shared static server for through the tracked `binaries` symlink.
// The server resolves every request with fs.promises.realpath before it stats
// anything, so before realpath was recorded a CI checkout (no test/binaries
// media) answered 404, logged nothing, and the browser test FAILed waiting for
// an app that could never boot instead of SKIPping on the missing fixture.

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const MISSING = path.join(fs.realpathSync(ROOT), 'binaries', 'no-such-missing-fixture-probe.exe');

if (process.argv[2] === '--child') {
  const { startStaticServer } = require('./static-server');
  (async () => {
    const server = await startStaticServer({ root: ROOT });
    const status = await new Promise((resolve, reject) => {
      http.get({ port: server.address().port, path: '/binaries/' + path.basename(MISSING) }, res => {
        res.resume();
        resolve(res.statusCode);
      }).on('error', reject);
    });
    server.close();
    assert.strictEqual(status, 404);
    try { fs.realpathSync(MISSING + '.sync'); } catch (_) {}
    assert.strictEqual(typeof fs.realpathSync.native, 'function', 'realpathSync.native survives the patch');
    assert.strictEqual(typeof fs.realpath.native, 'function', 'realpath.native survives the patch');
  })().catch(err => { console.error(err); process.exit(1); });
  return;
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-missing-fixture-'));
const log = path.join(dir, 'missing.log');
try {
  const r = spawnSync(process.execPath, ['-r', path.join(__dirname, 'missing-fixture.js'), __filename, '--child'], {
    env: { ...process.env, WA_MISSING_FIXTURE_LOG: log }, encoding: 'utf8', timeout: 30000,
  });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  const recorded = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
  assert(recorded.includes(MISSING), `static-server realpath miss recorded: ${recorded.join(', ')}`);
  assert(recorded.includes(MISSING + '.sync'), 'realpathSync miss recorded');
  console.log('PASS  missing-fixture records realpath misses, including the static server behind binaries/');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
