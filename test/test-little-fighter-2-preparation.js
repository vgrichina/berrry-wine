#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareDebugWeb } = require('./test-little-fighter-2-candidate');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf2-preparation-'));
try {
  const source = path.join(dir, 'source'), target = path.join(dir, 'prepared');
  fs.mkdirSync(path.join(source, 'data'), { recursive: true });
  fs.mkdirSync(path.join(source, 'windows'), { recursive: true });
  // Authored fixture: preserve every row, comments, CRLF and non-text bytes.
  const index = Buffer.from('<object>\r\n' + Array.from({ length: 24 }, (_, i) =>
    `id: ${i} type: 0 file: data\\fighter${i}.dat\r\n`).join('') +
    '<object_end>\r\n<background>\r\nid: 12 file: bg\\template\\3\\bg.dat\r\n# original comment\x80\xff');
  fs.writeFileSync(path.join(source, 'data', 'data.txt'), index);
  fs.writeFileSync(path.join(source, 'lf2.exe'), Buffer.from([0x4d, 0x5a, 0, 0xff]));
  fs.writeFileSync(path.join(source, 'lf2_v19.exe'), 'installer must be excluded');
  fs.writeFileSync(path.join(source, 'windows', 'private.dll'), 'system file excluded');
  fs.mkdirSync(path.join(target, 'data'), { recursive: true });
  fs.linkSync(path.join(source, 'data', 'data.txt'), path.join(target, 'data', 'data.txt'));
  prepareDebugWeb(source, target);
  const output = path.join(target, 'data', 'data.txt');
  assert.deepEqual(fs.readFileSync(output), index);
  assert.notEqual(fs.statSync(output).ino, fs.statSync(path.join(source, 'data', 'data.txt')).ino);
  assert.equal(fs.statSync(output).nlink, 1);
  const manifestPath = path.join(target, '.wine-assembly-browser.json');
  const manifestRecovery = path.join(dir, 'old-manifest-hardlink');
  fs.linkSync(manifestPath, manifestRecovery);
  const originalManifest = fs.readFileSync(manifestRecovery);
  const recovery = path.join(dir, 'old-hardlink');
  fs.linkSync(output, recovery);
  const originalInode = fs.statSync(output).ino;
  const updated = Buffer.concat([index, Buffer.from('\r\nretained new stock row\r\n')]);
  fs.writeFileSync(path.join(source, 'data', 'data.txt'), updated);
  prepareDebugWeb(source, target);
  assert.notEqual(fs.statSync(output).ino, originalInode);
  assert.equal(fs.statSync(output).nlink, 1);
  assert.deepEqual(fs.readFileSync(recovery), index, 'pre-existing shared inode was mutated');
  assert.deepEqual(fs.readFileSync(output), updated);
  assert.deepEqual(fs.readFileSync(path.join(source, 'data', 'data.txt')), updated);
  assert.deepEqual(fs.readFileSync(manifestRecovery), originalManifest);
  assert.notEqual(fs.statSync(manifestPath).ino, fs.statSync(manifestRecovery).ino);
  assert.equal(fs.statSync(manifestPath).nlink, 1);
  assert.deepEqual(fs.readFileSync(path.join(target, 'lf2.exe')), Buffer.from([0x4d, 0x5a, 0, 0xff]));
  const manifest = JSON.parse(fs.readFileSync(path.join(target, '.wine-assembly-browser.json')));
  assert.deepEqual(manifest.files.map(f => f.url).sort(), ['data/data.txt', 'lf2.exe']);
  assert.equal(manifest.files.find(f => f.url === 'data/data.txt').vfsPath, 'c:\\data\\data.txt');
  console.log('PASS LF2 preparation: all index bytes/rows retained, manifest intact, existing hardlink preserved');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
