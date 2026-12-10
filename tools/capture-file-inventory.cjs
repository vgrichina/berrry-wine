'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert/strict');

// Closed, trusted-local evidence only. Callers name required files and complete
// directory trees explicitly; there is no label matching or optional/missing input.
// Output paths are root-relative POSIX paths, ordered by JS string comparison.
// The output is atomic and deterministic (no timestamp). It is not a guest proof.
function captureFileInventory({ root, files = [], trees = [], output }) {
  root = fs.realpathSync(root);
  assert(fs.statSync(root).isDirectory(), 'root must be a directory');
  assert(Array.isArray(files) && Array.isArray(trees) && files.length + trees.length,
    'explicit files or trees required');
  assert(typeof output === 'string' && output, 'output required');
  // Resolve the parent too: alternate spellings/symlinked output parents must
  // exclude exactly the same destination when it is inside a selected tree.
  const requested = path.resolve(output);
  const destination = path.join(fs.realpathSync(path.dirname(requested)), path.basename(requested));
  const temporary = destination + '.tmp';
  const excluded = new Set([destination, temporary]);
  const optionalStat = file => {
    try { return fs.lstatSync(file, { bigint: true }); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  };
  const oldOutput = optionalStat(destination);
  assert(!oldOutput || (oldOutput.isFile() && oldOutput.nlink === 1n),
    'output must be a regular file without hardlink aliases');
  const select = name => {
    assert(typeof name === 'string' && name && !path.isAbsolute(name) &&
      name.split('/').every(s => s && s !== '.' && s !== '..') && !name.includes('\\'),
    'expected root-relative POSIX input path');
    let file = root;
    for (const part of name.split('/')) {
      file = path.join(file, part);
      assert(!fs.lstatSync(file).isSymbolicLink(), 'symlink input: ' + name);
    }
    assert(!excluded.has(file), 'explicit input overlaps output: ' + name);
    return file;
  };
  const selectedFiles = files.map(select);
  const selectedTrees = trees.map(select);
  const stamp = st => [st.dev, st.ino, st.size, st.mtimeNs, st.ctimeNs, st.mode, st.nlink].join(':');
  function discover() {
    // Recheck selector ancestors too, rather than following a directory alias
    // introduced after the initial argument validation.
    files.forEach(select);
    trees.forEach(select);
    const found = new Set();
    function walk(file, isTree) {
      if (excluded.has(file)) return;
      const st = fs.lstatSync(file, { bigint: true });
      if (st.isFile()) {
        assert(!isTree, 'tree must be a directory: ' + file);
        found.add(file);
      } else {
        assert(st.isDirectory(), 'non-regular input: ' + file);
        for (const name of fs.readdirSync(file).sort()) walk(path.join(file, name), false);
      }
    }
    for (const file of selectedFiles) {
      assert(fs.lstatSync(file).isFile(), 'file must be regular: ' + file);
      walk(file, false);
    }
    for (const tree of selectedTrees) walk(tree, true);
    return [...found].sort();
  }
  function pin(file) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    select(relative);
    // O_NONBLOCK prevents a swapped FIFO from hanging before fstat rejects it.
    const before = fs.lstatSync(file, { bigint: true });
    assert(before.isFile(), 'non-regular input: ' + file);
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const opened = fs.fstatSync(fd, { bigint: true });
      assert(opened.isFile() && stamp(before) === stamp(opened), 'input replaced: ' + file);
      assert(opened.size <= BigInt(Number.MAX_SAFE_INTEGER), 'input too large: ' + file);
      const hash = crypto.createHash('sha256');
      const buffer = Buffer.allocUnsafe(1024 * 1024);
      let bytes = 0;
      while (bytes < Number(opened.size)) {
        const n = fs.readSync(fd, buffer, 0, Math.min(buffer.length, Number(opened.size) - bytes), bytes);
        assert(n > 0, 'incomplete read: ' + file);
        hash.update(buffer.subarray(0, n));
        bytes += n;
      }
      assert.equal(fs.readSync(fd, buffer, 0, 1, bytes), 0, 'input grew: ' + file);
      assert.equal(stamp(fs.fstatSync(fd, { bigint: true })), stamp(opened), 'input changed: ' + file);
      select(relative);
      assert.equal(stamp(fs.lstatSync(file, { bigint: true })), stamp(opened), 'input replaced: ' + file);
      return { path: relative, bytes, sha256: hash.digest('hex') };
    } finally { fs.closeSync(fd); }
  }
  // Reserve only our exact temporary path. A stale/foreign temp is an error,
  // never something silently deleted or ingested as evidence.
  const fd = fs.openSync(temporary, 'wx', 0o600);
  let published = false;
  try {
    const names = discover();
    const inventory = { schemaVersion: 1, files: names.map(pin) };
    fs.writeFileSync(fd, JSON.stringify(inventory, null, 2) + '\n');
    fs.fsyncSync(fd);
    // Full second read catches changes to earlier files while later ones hash,
    // and a second enumeration catches added/removed files. Never drop failures.
    assert.deepEqual(discover(), names, 'input membership changed');
    assert.deepEqual(names.map(pin), inventory.files, 'source bytes changed');
    assert.equal(stampOptional(optionalStat(destination)), stampOptional(oldOutput), 'output changed');
    fs.renameSync(temporary, destination);
    published = true;
    const dir = fs.openSync(path.dirname(destination), 'r');
    try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    return inventory;
  } finally {
    fs.closeSync(fd);
    if (!published) fs.unlinkSync(temporary);
  }
  function stampOptional(st) { return st ? stamp(st) : null; }
}

module.exports = { captureFileInventory };
