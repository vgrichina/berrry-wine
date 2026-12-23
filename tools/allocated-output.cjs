'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Sample owned output roots, including external temporary workspaces. This is
// not an atomic filesystem snapshot. A disappearing child is normal when a
// queue publishes via rename: rescan once so its destination can be counted.
// Missing roots and all other I/O errors remain fatal to the caller's guard.
function allocatedOutputBytes(roots) {
  if (!Array.isArray(roots) || !roots.length ||
      roots.some(p => typeof p !== 'string' || !p || p.includes('\0')))
    throw new TypeError('expected nonempty output root paths');
  const paths = roots.map(p => path.resolve(p));
  const counted = new Set();
  let bytes = 0;
  for (let pass = 0; pass < 2; pass++) {
    const directories = new Set();
    let vanished = false;
    function walk(file, isRoot = false) {
      let stat;
      try { stat = fs.lstatSync(file); }
      catch (error) {
        if (!isRoot && error.code === 'ENOENT') { vanished = true; return; }
        throw error;
      }
      const identity = `${stat.dev}:${stat.ino}`;
      if (!counted.has(identity)) {
        counted.add(identity);
        bytes += Number.isSafeInteger(stat.blocks) ? stat.blocks * 512 : stat.size;
      }
      if (!stat.isDirectory() || directories.has(identity)) return;
      directories.add(identity);
      let names;
      try { names = fs.readdirSync(file); }
      catch (error) {
        if (!isRoot && error.code === 'ENOENT') { vanished = true; return; }
        throw error;
      }
      for (const name of names) walk(path.join(file, name));
    }
    for (const root of paths) walk(root, true);
    if (!vanished) break;
  }
  return bytes;
}

module.exports = { allocatedOutputBytes };
