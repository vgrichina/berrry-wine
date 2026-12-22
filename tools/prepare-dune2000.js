#!/usr/bin/env node
'use strict';
// Prepare the original German retail disc as a local-only emulator candidate.
// node tools/prepare-dune2000.js --iso=PATH [--out=DIR]
// The CD remains the caller's unmodified ISO; no game code is patched.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const iso9660 = require('../lib/iso9660');
const { readArchive, dosDate } = require('./is3-extract');
const { explode } = require('./mpq');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = Object.freeze({
  edition: 'German retail CD (1998)',
  size: 717129728,
  sha1: 'f270f46625d8a7046b40378b19537aa992b05551',
  sourcePage: 'https://archive.org/details/dune-2000.iso',
});
// Match the owner's PRIORITIES disk floor (8 GB, in decimal bytes).
const DISK_FLOOR = 8_000_000_000;
function check(value, message) { if (!value) throw new Error('prepare-dune2000: ' + message); }
function verifySource(size, sha1) {
  check(size === SOURCE.size && sha1 === SOURCE.sha1,
    'unsupported disc; expected the German retail ISO, SHA-1 ' + SOURCE.sha1);
}
function validateInstallFiles(files, archiveLength) {
  check(Array.isArray(files) && files.length > 0 && files.length <= 10000, 'invalid installer file count');
  const seen = new Set(); let total = 0;
  for (const f of files) {
    check(typeof f.path === 'string' && !/[\x00-\x1f:]/.test(f.path) && !/^[\\/]/.test(f.path), 'unsafe installer path');
    const parts = f.path.split(/[\\/]+/);
    check(parts.every(p => p && p !== '.' && p !== '..'), 'unsafe installer path');
    check(parts.length >= 2 && ['DUNE', 'API'].includes(parts[0]), 'unexpected installer directory');
    const key = parts.join('/').toLowerCase();
    check(!seen.has(key), 'duplicate installer path'); seen.add(key);
    check(Number.isSafeInteger(f.size) && f.size >= 0 && f.size <= 64 * 1024 ** 2, 'invalid expanded size');
    check(Number.isSafeInteger(f.offset) && Number.isSafeInteger(f.csize) && f.offset >= 255 &&
      f.csize > 0 && f.offset + f.csize <= archiveLength, 'invalid compressed extent');
    total += f.size;
  }
  check(total <= 128 * 1024 ** 2, 'installer exceeds preparation budget');
  for (const name of ['dune/dune2000.exe', 'dune/dune2000.dat', 'dune/mss32.dll']) {
    check(seen.has(name), 'missing original installer file ' + name);
  }
  return total;
}
function freeBytes(directory) {
  const s = fs.statfsSync(directory); return s.bavail * s.bsize;
}
function prepare(isoFile, output) {
  const input = fs.realpathSync(isoFile), out = path.resolve(output);
  check(!fs.lstatSync(out, { throwIfNoEntry: false }), 'output exists; use a fresh --out directory');
  const fd = fs.openSync(input, 'r'); let stage;
  try {
    const original = fs.fstatSync(fd), hash = crypto.createHash('sha1'), block = Buffer.alloc(4 * 1024 ** 2);
    check(original.size === SOURCE.size, 'unexpected ISO size');
    for (let offset = 0; offset < original.size;) {
      const n = fs.readSync(fd, block, 0, Math.min(block.length, original.size - offset), offset);
      check(n > 0, 'short ISO read'); hash.update(block.subarray(0, n)); offset += n;
    }
    verifySource(original.size, hash.digest('hex'));
    const provider = { size: original.size, readRange(offset, length) {
      const bytes = Buffer.alloc(length); let got = 0;
      while (got < length) {
        const n = fs.readSync(fd, bytes, got, length - got, offset + got);
        check(n > 0, 'short ISO extent'); got += n;
      }
      return bytes;
    } };
    const iso = iso9660.parseIso(provider);
    check(iso.volumeLabel === 'DUNE2000', 'unexpected CD volume');
    const entry = iso9660.findEntry(iso, 'SETUP\\SETUP.Z');
    check(entry && !entry.isDirectory, 'missing original SETUP.Z');
    const archiveBytes = Buffer.from(iso9660.readEntry(iso, entry));
    const { files } = readArchive(archiveBytes);
    const expandedBytes = validateInstallFiles(files, archiveBytes.length);
    const parent = path.dirname(out); fs.mkdirSync(parent, { recursive: true });
    check(freeBytes(parent) >= DISK_FLOOR + expandedBytes + 1024 ** 2, 'insufficient space above 8 GB floor');
    stage = fs.mkdtempSync(path.join(parent, '.dune2000-prep-'));
    const manifestFiles = [];
    for (const f of files) {
      check(freeBytes(stage) >= DISK_FLOOR + f.size, 'disk floor reached');
      const data = Buffer.from(explode(archiveBytes.subarray(f.offset, f.offset + f.csize)));
      check(data.length === f.size, 'expanded size mismatch: ' + f.path);
      const parts = f.path.split(/[\\/]+/), rel = 'installed/' + parts.join('/');
      const target = path.join(stage, ...rel.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data, { flag: 'wx' });
      fs.utimesSync(target, dosDate(f.dosTime), dosDate(f.dosTime));
      const guest = parts[0] === 'DUNE' ? parts.slice(1) : ['WOLAPI', ...parts.slice(1)];
      manifestFiles.push({ url: rel, vfsPath: 'c:\\' + guest.join('\\'),
        size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
    }
    const cd = path.join(stage, 'cd'); fs.mkdirSync(cd);
    fs.symlinkSync(input, path.join(cd, 'Dune2000.iso'));
    fs.writeFileSync(path.join(cd, 'Dune2000.cue'),
      'FILE "Dune2000.iso" BINARY\n  TRACK 01 MODE1/2048\n    INDEX 01 00:00:00\n');
    fs.writeFileSync(path.join(stage, '.wine-assembly-browser.json'), JSON.stringify({
      schemaVersion: 1, files: manifestFiles, trackSizes: { 'Dune2000.iso': original.size },
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(stage, '.candidate-source.json'), JSON.stringify({
      id: 'dune2000-de', ...SOURCE, iso: input, installerSha256:
        crypto.createHash('sha256').update(archiveBytes).digest('hex'), files: files.length, expandedBytes,
    }, null, 2) + '\n');
    const after = fs.fstatSync(fd);
    check(after.size === original.size && after.mtimeMs === original.mtimeMs &&
      after.ino === original.ino && after.dev === original.dev, 'source changed during preparation');
    check(!fs.lstatSync(out, { throwIfNoEntry: false }), 'output appeared during preparation');
    fs.renameSync(stage, out); stage = null;
    return { output: out, files: files.length, expandedBytes, edition: SOURCE.edition };
  } finally {
    fs.closeSync(fd);
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
  }
}
function main(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log('usage: node tools/prepare-dune2000.js --iso=PATH [--out=DIR]'); return;
  }
  check(args.every(a => a.startsWith('--iso=') || a.startsWith('--out=')), 'unknown argument');
  const iso = args.find(a => a.startsWith('--iso=')); check(iso && iso.slice(6), '--iso=PATH is required');
  const out = args.find(a => a.startsWith('--out='));
  console.log(JSON.stringify(prepare(path.resolve(iso.slice(6)), out ? path.resolve(out.slice(6)) :
    path.join(ROOT, 'test/binaries/candidates/dune2000-de')), null, 2));
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; } }
module.exports = { SOURCE, DISK_FLOOR, verifySource, validateInstallFiles, prepare, main };
