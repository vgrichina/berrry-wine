'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {PNG} = require('pngjs');
const {decode} = require('./lossless-capture-png.cjs');

// Original canvas bytes, never re-encoded. The existing decoder's 2MiB,
// 800x600 RGBA8 validation remains unchanged; encoder profiles are unrelated.
const MAX_BYTES = 2097152;
const PREFIX = 'data:image/png;base64,';
function syncDirectory(directory) {
  const fd = fs.openSync(directory, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

// Caller owns a NEW private directory inside its guarded output scope. reserve
// must admit these bytes against the caller's complete retained-output budget.
// Any failure is terminal. A returned reference is the only success receipt;
// incomplete/failed writes may remain as separate evidence, never as an ACK.
function createOriginalCaptureStore({directory, maxTotalBytes, reserve}) {
  assert(typeof directory === 'string' && path.isAbsolute(directory) &&
    path.resolve(directory) === directory &&
    fs.realpathSync(path.dirname(directory)) === path.dirname(directory), 'real absolute capture directory');
  assert(Number.isSafeInteger(maxTotalBytes) && maxTotalBytes > 0, 'finite capture total');
  assert.equal(typeof reserve, 'function', 'output reservation required');
  reserve(4096);
  fs.mkdirSync(directory, {mode: 0o700});
  const identity = fs.lstatSync(directory);
  assert(identity.isDirectory() && !identity.isSymbolicLink() &&
    identity.uid === process.getuid() && (identity.mode & 0o777) === 0o700, 'private owned capture directory');
  syncDirectory(directory);
  syncDirectory(path.dirname(directory));
  let total = 0, failure;
  function checkDirectory() {
    const st = fs.lstatSync(directory);
    assert(st.isDirectory() && !st.isSymbolicLink() && st.dev === identity.dev &&
      st.ino === identity.ino && st.uid === identity.uid && (st.mode & 0o777) === 0o700 &&
      fs.realpathSync(directory) === directory, 'capture directory changed');
  }
  return {
    persist({name, dataURL}) {
      if (failure) throw failure;
      try {
        assert(typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,95}\.png$/.test(name), 'capture basename');
        assert(typeof dataURL === 'string' && dataURL.startsWith(PREFIX) &&
          dataURL.length <= PREFIX.length + 4 * Math.ceil(MAX_BYTES / 3), 'bounded PNG data URL');
        const encoded = dataURL.slice(PREFIX.length);
        assert(encoded.length > 0 && encoded.length % 4 === 0 &&
          /^[A-Za-z0-9+/]*={0,2}$/.test(encoded), 'canonical PNG base64');
        const bytes = Buffer.from(encoded, 'base64');
        assert(bytes.length <= MAX_BYTES && bytes.toString('base64') === encoded, 'bounded canonical PNG bytes');
        const image = decode(PNG, bytes);
        assert(total + bytes.length <= maxTotalBytes, 'capture total byte limit');
        checkDirectory();
        reserve(bytes.length);
        checkDirectory();
        const file = path.join(directory, name);
        const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT |
          fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
        try {
          const st = fs.fstatSync(fd);
          assert(st.isFile() && st.nlink === 1 && st.uid === identity.uid, 'exclusive owned capture file');
          checkDirectory();
          fs.writeFileSync(fd, bytes);
          fs.fsyncSync(fd);
          const written = fs.lstatSync(file);
          assert(written.dev === st.dev && written.ino === st.ino && written.nlink === 1 &&
            written.size === bytes.length, 'capture file replaced');
        } finally { fs.closeSync(fd); }
        syncDirectory(directory);
        checkDirectory();
        total += bytes.length;
        return {file, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
          width: image.width, height: image.height};
      } catch (error) { failure = error; throw error; }
    },
  };
}

module.exports = {createOriginalCaptureStore, MAX_BYTES};
