#!/usr/bin/env node
'use strict';

// Local owner-provided portable-1.0 only. No downloads or executable edits.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const DEFAULT_ROOT = 'test/binaries/candidates/gta3/portable-1.0';
const MANIFEST = '.wine-assembly-browser.json';
const PINS = Object.freeze({
  'gta3.exe': { size: 2383872, sha256: '3b33e8248ca1d1ff0ea8e8d89f953e4b369ffc45968c51bf3489d42bfccc8f48' },
  'Mss32.dll': { sha256: 'd82c6770d80c04318cdba0a504443f233fb2347b428bc672adaa01f71f27b649' },
});

function createManifest(root, pins = PINS) {
  for (const [name, pin] of Object.entries(pins)) {
    const bytes = fs.readFileSync(path.join(root, name));
    if ((pin.size !== undefined && bytes.length !== pin.size) ||
        crypto.createHash('sha256').update(bytes).digest('hex') !== pin.sha256)
      throw new Error(`GTA III portable-1.0 identity mismatch: ${name}`);
  }
  const files = [];
  const seen = new Set();
  function walk(dir = '') {
    for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      if (item.name.startsWith('.')) continue; // Host metadata, never guest assets.
      const url = dir ? dir + '/' + item.name : item.name;
      if (item.isDirectory()) { walk(url); continue; }
      if (!item.isFile()) throw new Error(`GTA III manifest requires regular files: ${url}`);
      const key = url.toLowerCase();
      if (seen.has(key)) throw new Error(`GTA III duplicate guest path: ${url}`);
      seen.add(key);
      if (key === 'gta3.exe') continue; // Both hosts mount the registry's executable.
      const vfsPath = 'c:\\' + url.replaceAll('/', '\\');
      const row = { url, vfsPath, size: fs.statSync(path.join(root, url)).size };
      // Same bytes under the installed tree and the emulated CD drive. In
      // particular D:\AUDIO\HEAD.WAV must exist for the game's CD check.
      if (/^audio\/[^/]+$/i.test(url)) {
        delete row.vfsPath;
        row.vfsPaths = [vfsPath, 'D:\\AUDIO\\' + item.name.toUpperCase()];
      }
      files.push(row);
    }
  }
  walk();
  for (const required of ['audio/head.wav', 'models/gta3.img', 'models/gta3.dir', 'data/gta3.dat'])
    if (!seen.has(required)) throw new Error(`GTA III incomplete portable tree: ${required}`);
  return { schemaVersion: 1, files };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const root = args.find(arg => !arg.startsWith('--')) || DEFAULT_ROOT;
    if (args.some(arg => arg.startsWith('--') && arg !== '--check')) throw new Error('usage: gen-gta3-manifest.js [ROOT] [--check]');
    const text = JSON.stringify(createManifest(root), null, 2) + '\n';
    const target = path.join(root, MANIFEST);
    if (args.includes('--check')) {
      if (fs.readFileSync(target, 'utf8') !== text) throw new Error(`stale GTA III manifest: ${target}`);
    } else fs.writeFileSync(target, text);
    console.log(`PASS GTA III portable manifest ${args.includes('--check') ? 'checked' : 'written'}: ${target}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { createManifest, PINS, DEFAULT_ROOT };
