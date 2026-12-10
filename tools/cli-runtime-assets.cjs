'use strict';
// Non-JavaScript files opened by the ordinary CLI boot loaders. Source closure
// alone cannot describe this set: fonts are resolved through a data manifest.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {BUNDLED_BITMAP_FONTS, fontMounts, optionalFontMounts} = require('../lib/font-substitutions');
const {SYSTEM_DATA_FILES} = require('../lib/process-boot');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function assetPaths(root, {codePage = 0, files = []} = {}) {
  const substitutions = JSON.parse(fs.readFileSync(path.join(root, 'fonts/substitutions.json')));
  return [...new Set([
    'fonts/substitutions.json',
    ...BUNDLED_BITMAP_FONTS.map(name => 'fonts/' + name),
    ...fontMounts(substitutions, {subset: true}).map(mount => 'fonts/' + mount.file),
    ...optionalFontMounts(substitutions, {codePage,
      isAvailable: file => fs.existsSync(path.join(root, 'fonts', file))})
      .map(mount => 'fonts/' + mount.file),
    ...SYSTEM_DATA_FILES.filter(file => !file.localOnly || fs.existsSync(path.join(root, file.url)))
      .map(file => file.url),
    ...files,
  ])].sort();
}
function inventory(root, options) {
  return assetPaths(root, options).map(file => {
    const bytes = fs.readFileSync(path.join(root, file));
    return {file, bytes: bytes.length, sha256: sha(bytes)};
  });
}
function verify(root, expected, options) {
  // Compare the loader-derived set as well as every retained hash. A manifest
  // that omitted a required face must fail even if its own entries all exist.
  const want = assetPaths(root, options);
  const got = expected.map(row => row.file).sort();
  if (new Set(got).size !== got.length || JSON.stringify(want) !== JSON.stringify(got))
    throw Error('CLI runtime asset set differs from loaders');
  for (const row of expected) {
    const bytes = fs.readFileSync(path.join(root, row.file));
    if (bytes.length !== row.bytes || sha(bytes) !== row.sha256)
      throw Error('CLI runtime asset drift: ' + row.file);
  }
  return {pass: true, fileOnly: true, files: expected.length};
}
module.exports = {assetPaths, inventory, verify};
