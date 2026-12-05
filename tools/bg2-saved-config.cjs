'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const AUTOSAVE_FILES = Object.freeze([
  'baldur.gam', 'baldur.sav', 'worldmap.wmp', 'baldur.bmp', 'portrt0.bmp', 'portrt1.bmp',
]);

// Construct the original opening-party snapshot configuration independently of
// directory contents. Later quicksaves stay on disk but are not boot mounts.
function construct({autosaveDirectory, wasm, snapshot}) {
  for (const file of [autosaveDirectory, wasm, snapshot])
    if (typeof file !== 'string' || !path.isAbsolute(file)) throw Error('BG2_CONFIG_ABSOLUTE_PATH');
  return ['test/run.js', '--app=baldurs_gate2_demo', '--screen=800x600',
    '--batch-size=100000', '--control-stdin', '--frozen', '--quiet-api',
    '--quiet-blocks', '--no-close', '--stuck-after=0', '--no-build',
    ...AUTOSAVE_FILES.map(file => `--vfs-mount=${path.join(autosaveDirectory, file)}=c:\\save\\000000000-auto-save\\${file}`),
    '--clock=batch', '--tick-ms-per-batch=10', `--wasm=${wasm}`, `--snapshot-load=${snapshot}`];
}

// Use the caller's authenticated snapshot implementation for historical runs.
// moduleSha names the pre-transformation input, not the compiled snapshot twin.
function verify({args, metadata, moduleBytes, session}) {
  const moduleSha = crypto.createHash('sha256').update(moduleBytes).digest('hex');
  if (moduleSha !== metadata.moduleSha) throw Error('BG2_CONFIG_MODULE_MISMATCH');
  const fingerprint = session.runFingerprint(args);
  if (JSON.stringify(fingerprint) !== JSON.stringify(metadata.fingerprint))
    throw Error('BG2_CONFIG_FINGERPRINT_MISMATCH');
  return {moduleSha, fingerprint};
}
module.exports = {construct, verify, AUTOSAVE_FILES};
