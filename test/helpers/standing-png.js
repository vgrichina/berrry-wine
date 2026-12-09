'use strict';
// Read a png-standing.json evidence manifest and point each pinned codec file
// at this checkout's own node_modules.
//
// The manifests recorded absolute paths on the box that captured them
// (/home/user/wine-assembly/scratch/usage-watch/.../node_modules/pngjs/...),
// which exist nowhere else (issue #43). The bytes they pin are the locked
// pngjs 7.0.0 from package-lock.json, so the callers keep verifying every
// file's size and SHA-256 — only the location is resolved here. The recorded
// path stays available as `recordedPath`.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

module.exports = function standingPng(manifestPath) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.standingReadonlyPNG = manifest.standingReadonlyPNG.map(entry => {
    const at = entry.path.lastIndexOf('/node_modules/');
    if (at < 0) throw Error('standing PNG entry outside node_modules: ' + entry.path);
    return { ...entry, recordedPath: entry.path, path: path.join(ROOT, entry.path.slice(at + 1)) };
  });
  return manifest;
};
