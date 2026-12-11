#!/usr/bin/env node
'use strict';

// Describe an original Setup.exe -> Recommended -> Finish VFS export.
// This does not extract cabinets, edit guest files, or generate configuration.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GAME = 'program files/black isle/icewind dale demo/';
const PINS = {
  'iddemo.exe': 'b94816d10029cb99c0315f175330c917be2fff298394e853e2764973d8d13af4',
  'chitin.key': 'c04920810d6663f6e23779c16dadbed88408b4a0528fd79c686d81fd535f6292',
  'dialog.tlk': '852f6e4fad50c76e626e8488911dcb348f5cf4f63f45fa3755b118cf4c9853cd',
  'icewind.ini': 'eec07e40a941ea22c9ebf19631250bac021ecc57cdb8b251b3506b2c004be9fb',
};

function prepare(directory, registryFile) {
  const root = path.resolve(directory);
  for (const [name, expected] of Object.entries(PINS)) {
    const bytes = fs.readFileSync(path.join(root, GAME, name));
    const actual = crypto.createHash('sha256').update(bytes).digest('hex');
    if (actual !== expected) throw Error(`Original installed ${name} hash mismatch`);
  }
  const registry = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
  if (!registry || Array.isArray(registry) || typeof registry !== 'object')
    throw Error('Expected the original completed installer registry export');
  const files = [];
  function walk(relative) {
    for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
      const name = relative + entry.name;
      if (entry.isDirectory()) walk(name + '/');
      else if (entry.isFile() && name !== GAME + 'iddemo.exe') {
        const bytes = fs.readFileSync(path.join(root, name));
        files.push({ url: name, vfsPath: 'c:\\' + name.replace(/\//g, '\\'),
          size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
      }
    }
  }
  walk(GAME);
  if (files.length !== 1078 ||
      files.filter(file => file.url.startsWith(GAME + 'sounds/') && /\.wav$/i.test(file.url)).length !== 640 ||
      files.filter(file => file.url.startsWith(GAME + 'override/')).length !== 246)
    throw Error('Incomplete Recommended export: expected 1079 files, 640 sound-set WAVs and 246 overrides');
  files.sort((a, b) => a.url.localeCompare(b.url));
  const manifest = { schemaVersion: 1, files, registry };
  const output = path.join(root, '.wine-assembly-browser.json');
  fs.writeFileSync(output, JSON.stringify(manifest, null, 2) + '\n');
  return { output, files: files.length, registryKeys: Object.keys(registry).length };
}

if (require.main === module) {
  const [directory, registry] = process.argv.slice(2);
  if (!directory || !registry) {
    console.error('usage: node tools/prepare-icewind-dale-installed.js COMPLETED_VFS_EXPORT REGISTRY_EXPORT');
    process.exitCode = 2;
  } else console.log(JSON.stringify(prepare(directory, registry)));
}

module.exports = { prepare, GAME, PINS };
