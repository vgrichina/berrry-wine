'use strict';

// Preloaded by tools/run-core-tests.js through NODE_OPTIONS, so it is in every
// node process a test starts (test/run.js children included). It records each
// path inside the checkout that a test tried to READ and found missing, one
// absolute path per line, to $WA_MISSING_FIXTURE_LOG. It changes nothing
// else: the error still reaches the test exactly as before.
//
// The runner, not this file, decides what a record means. A test that exits
// non-zero after reading a missing *gitignored fixture* (test/binaries/...,
// which CI never has) is reported as SKIP with that path as the reason, instead
// of FAIL; a missing build output or tracked file stays a FAIL. Probes that
// only ask whether a file exists (existsSync, access) are not recorded.
//
// realpath is recorded: test/static-server.js resolves every request with it
// before stat, so a browser test fetching binaries/<app>.exe (the tracked
// symlink to the gitignored test/binaries) failed there, nothing was recorded,
// and the page's wait for an app that never booted ran out as a FAIL.

const fs = require('fs');
const path = require('path');

const LOG = process.env.WA_MISSING_FIXTURE_LOG;
const ROOT = path.resolve(__dirname, '..');

if (LOG) {
  const seen = new Set();
  const record = (target) => {
    if (typeof target !== 'string' && !(target instanceof URL) && !Buffer.isBuffer(target)) return;
    let abs;
    try { abs = path.resolve(String(target instanceof URL ? target.pathname : target)); } catch (_) { return; }
    if (!abs.startsWith(ROOT + path.sep) || seen.has(abs)) return;
    seen.add(abs);
    try { fs.appendFileSync(LOG, abs + '\n'); } catch (_) { /* best effort */ }
  };
  // copyFile's first argument is the path it reads; its ENOENT may instead be a
  // missing destination directory, so only an absent source is recorded.
  const isMissing = (err, target, name) => err && err.code === 'ENOENT' &&
    (!String(name).startsWith('copyFile') || !fs.existsSync(target));

  for (const name of ['readFileSync', 'openSync', 'statSync', 'readdirSync', 'opendirSync', 'copyFileSync', 'realpathSync']) {
    const original = fs[name];
    if (typeof original !== 'function') continue;
    const patched = fs[name] = function patchedSync(target, ...rest) {
      try {
        const out = original.call(this, target, ...rest);
        // statSync(p, { throwIfNoEntry: false }) reports absence by undefined.
        if (out === undefined && name === 'statSync') record(target);
        return out;
      } catch (err) {
        if (isMissing(err, target, name)) record(target);
        throw err;
      }
    };
    Object.assign(patched, original); // keeps fs.realpathSync.native
  }

  for (const name of ['readFile', 'open', 'stat', 'readdir', 'copyFile', 'realpath']) {
    const original = fs[name];
    if (typeof original !== 'function') continue;
    const patched = fs[name] = function patchedAsync(target, ...rest) {
      const cbIndex = rest.length - 1;
      if (cbIndex >= 0 && typeof rest[cbIndex] === 'function') {
        const cb = rest[cbIndex];
        rest[cbIndex] = function wrappedCallback(err, ...out) {
          if (isMissing(err, target, name)) record(target);
          return cb.call(this, err, ...out);
        };
      }
      return original.call(this, target, ...rest);
    };
    Object.assign(patched, original); // keeps fs.realpath.native
  }

  const promises = fs.promises;
  for (const name of ['readFile', 'open', 'stat', 'readdir', 'copyFile', 'realpath']) {
    const original = promises[name];
    if (typeof original !== 'function') continue;
    promises[name] = function patchedPromise(target, ...rest) {
      return original.call(this, target, ...rest).catch((err) => {
        if (isMissing(err, target, name)) record(target);
        throw err;
      });
    };
  }
}
