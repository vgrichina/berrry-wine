#!/usr/bin/env node
'use strict';

// Recover only pinned individual members. Never download the enclosing ZIP.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const candidate = require('../test/candidate-corpus/manifest.json').candidates
  .find(row => row.id === 'simcity-classic-win3x');
const digest = data => crypto.createHash('sha256').update(data).digest('hex');

function validatePackages(packages) {
  assert.equal(packages.length, 43, 'exact nonmusic member inventory required');
  const destinations = new Set();
  for (const row of packages) {
    assert.equal(row.type, 'file');
    const url = new URL(row.url);
    assert.equal(url.origin, 'https://archive.org');
    const prefix = '/download/scwin30/SCWIN30.ZIP/';
    assert(url.pathname.startsWith(prefix), 'individual archive member required');
    const member = decodeURIComponent(url.pathname.slice(prefix.length));
    assert(!url.search && !url.hash && !/[\\\x00]/.test(member));
    assert(!member.split('/').some(part => !part || part === '.' || part === '..'));
    assert(!/SCWMUSIC/i.test(member), 'music is excluded');
    assert(member === 'WINDOWS/RMTOOLS.DLL' || member.startsWith('WIN16APP/SIMCITYW/'));
    const relative = member === 'WINDOWS/RMTOOLS.DLL' ? 'RMTOOLS.DLL' : member.slice('WIN16APP/SIMCITYW/'.length);
    assert.equal(row.destination, 'installed/' + relative);
    assert(!destinations.has(row.destination)); destinations.add(row.destination);
    assert(Number.isSafeInteger(row.size) && row.size > 0);
    assert(/^[a-f0-9]{64}$/.test(row.sha256));
  }
  for (const name of ['SCW.EXE', 'RMTOOLS.DLL', 'SCW.INI']) assert(destinations.has('installed/' + name));
  return packages;
}

function verify(row, data) {
  assert.equal(data.length, row.size, 'member byte count: ' + row.destination);
  assert.equal(digest(data), row.sha256, 'member SHA-256: ' + row.destination);
  if (/\.(EXE|DLL)$/.test(row.destination)) {
    assert.equal(data.toString('ascii', 0, 2), 'MZ');
    assert.equal(data.toString('ascii', data.readUInt32LE(0x3c), data.readUInt32LE(0x3c) + 2), 'NE');
  }
  if (row.destination === 'installed/SCW.INI') assert(/^Music=No\s*$/m.test(data.toString('latin1')));
}

async function fetchMember(row) {
  const response = await fetch(row.url, {signal: AbortSignal.timeout(30000)});
  assert(response.ok, 'HTTP ' + response.status);
  const type = response.headers.get('content-type') || '';
  if (/html|zip/i.test(type)) { await response.body.cancel(); throw new Error('unexpected member content type'); }
  const length = response.headers.get('content-length');
  if (length !== null && Number(length) !== row.size) { await response.body.cancel(); throw new Error('unexpected member length'); }
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert(size <= row.size, 'member exceeded pinned size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function recover({directory = path.join(root, 'test/binaries/candidates/simcity-classic-win3x'),
  packages = candidate.packages, retrieve = fetchMember, verifyOnly = false,
  readFree = dir => {const st = fs.statfsSync(dir); return st.bavail * st.bsize;} } = {}) {
  validatePackages(packages);
  const rows = [];
  for (const row of packages) {
    const file = path.join(directory, row.destination);
    const present = fs.existsSync(file);
    if (!present && verifyOnly) throw new Error('missing member: ' + row.destination);
    const data = present ? fs.readFileSync(file) : await retrieve(row);
    verify(row, data);
    if (!present) {
      assert(readFree(directory) - data.length >= 6000000000, '6 GB disk floor');
      fs.mkdirSync(path.dirname(file), {recursive: true});
      const fd = fs.openSync(file, 'wx');
      try {fs.writeFileSync(fd, data); fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
    }
    rows.push({destination: row.destination, bytes: data.length, sha256: digest(data), status: present ? 'verified-existing' : 'recovered'});
  }
  return {pass: true, source: candidate.sourcePage, individualMembersOnly: true, musicExcluded: true, rows};
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--verify')) throw new Error('usage: node tools/fetch-simcity-win3x.js [--verify]');
  // Creating the empty candidate directory does not alter any original member.
  const directory = path.join(root, 'test/binaries/candidates/simcity-classic-win3x');
  if (!args.includes('--verify')) fs.mkdirSync(directory, {recursive: true});
  recover({verifyOnly: args.includes('--verify')}).then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => {console.error(String(error)); process.exitCode = 1;});
}
module.exports = {validatePackages, verify, recover};
