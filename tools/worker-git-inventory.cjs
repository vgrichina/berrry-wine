'use strict';
// Opt-in authoring preload support. Read Git once on the parent, then inherit
// checked shared bytes. Does not patch fs, require, Worker, or desktop policy.
const cp = require('node:child_process');
const path = require('node:path'), crypto = require('node:crypto');
const wt = require('node:worker_threads');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function readPinnedGitBatch({root, commit, files, maxBuffer = 180e6}) {
  if (!path.isAbsolute(root) || !/^[a-f0-9]{40}$/.test(commit) || !Array.isArray(files) || !files.length)
    throw Error('invalid Git inventory identity');
  const seen = new Set();
  for (const f of files) {
    if (typeof f.path !== 'string' || path.isAbsolute(f.path) || path.normalize(f.path) !== f.path ||
        f.path.startsWith('../') || /[\r\n\0]/.test(f.path) || !/^[a-f0-9]{64}$/.test(f.sha256) || seen.has(f.path))
      throw Error('invalid Git inventory entry');
    seen.add(f.path);
  }
  const identity = sha(JSON.stringify({root, commit, files: files.map(f => [f.path, f.sha256])}));
  const key = 'wine-checked-git-inventory-v1:' + identity;
  let inherited = wt.getEnvironmentData(key), bytes;
  if (inherited) {
    if (inherited.identity !== identity || !(inherited.buffer instanceof SharedArrayBuffer))
      throw Error('invalid inherited Git inventory');
    bytes = Buffer.from(inherited.buffer);
  } else {
    // A Worker must never silently rebuild an absent parent inventory while
    // its parent is synchronously waiting for bootstrap readiness.
    if (!wt.isMainThread) throw Error('missing inherited Git inventory');
    const packed = cp.execFileSync('git', ['cat-file', '--batch'], {cwd: root,
      input: files.map(f => commit + ':' + f.path).join('\n') + '\n', maxBuffer,
      stdio: ['pipe', 'pipe', 'pipe']});
    const buffer = new SharedArrayBuffer(packed.length);
    bytes = Buffer.from(buffer); bytes.set(packed);
    inherited = {identity, buffer};
  }
  // Shared memory is never trusted merely because it was inherited. Validate
  // framing and every consumed pin in every isolate before exposing any byte.
  let at = 0;
  for (const f of files) {
    const end = bytes.indexOf(10, at);
    if (end < at) throw Error('invalid Git inventory framing');
    const header = bytes.subarray(at, end).toString().split(' '), size = Number(header[2]);
    if (header.length !== 3 || !/^[a-f0-9]{40}$/.test(header[0]) || header[1] !== 'blob' ||
        !Number.isSafeInteger(size) || size < 0 || end + size + 1 >= bytes.length ||
        bytes[end + size + 1] !== 10 || sha(bytes.subarray(end + 1, end + size + 1)) !== f.sha256)
      throw Error('Git inventory pin mismatch: ' + f.path);
    at = end + size + 2;
  }
  if (at !== bytes.length) throw Error('Git inventory trailing bytes');
  if (wt.isMainThread) wt.setEnvironmentData(key, inherited);
  return bytes;
}
module.exports = {readPinnedGitBatch};
