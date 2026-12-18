#!/usr/bin/env node
'use strict';

// Fetch the original public trial only. Installation remains a separate step.
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { plan, loadInputs } = require('./fetch-fixture.js');
const ID = 'civilization_3_demo_preparation';
const PAGE = 'https://www.gamepressure.com/download/sid-meiers-civilization-iii-game-of-the-year-edition-demo/zfaf8';
const FLOOR = 1500000000;
const HASHES = ['sha1', 'sha256'];

function allowed(url) {
  const u = new URL(url);
  return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
    ((u.origin === new URL(PAGE).origin && u.pathname === new URL(PAGE).pathname) ||
     (u.hostname === 'metrocf.gameplay.pl' && u.pathname === '/c/Civ3-GameoftheYear.exe'));
}

function request(url, options = {}) {
  if (!allowed(url)) return Promise.reject(new Error('Unexpected Civ3 download address'));
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: options.method || 'GET', headers: options.headers }, resolve);
    const deadline = setTimeout(() => req.destroy(new Error('Civ3 request deadline')), 120000);
    req.once('close', () => clearTimeout(deadline));
    req.setTimeout(30000, () => req.destroy(new Error('Civ3 HTTP timeout')));
    req.on('error', reject);
    req.end(options.body);
  });
}

async function pageRequest(options, cookies, deps) {
  const response = await deps.request(PAGE, { ...options, headers: {
    'Content-Type': 'application/x-www-form-urlencoded', Referer: PAGE,
    Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; '),
  } });
  if (response.statusCode !== 200) { response.destroy(); throw new Error(`Civ3 page HTTP ${response.statusCode}`); }
  for (const cookie of response.headers['set-cookie'] || []) {
    const pair = cookie.split(';', 1)[0], separator = pair.indexOf('=');
    if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
  const chunks = [];
  let bytes = 0;
  try {
    for await (const chunk of response) {
      bytes += chunk.length;
      if (bytes > 1048576) throw new Error('Civ3 page byte limit exceeded');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally { response.destroy(); }
}

async function resolveDownload(deps = { request, sleep }) {
  const cookies = new Map();
  await pageRequest({}, cookies, deps);
  const waiting = await pageRequest({ method: 'POST', body: 'FORM_TYPE=POBIERZ_ZA_DARMO&IS_MOBILE=0' }, cookies, deps);
  const seconds = Number(/\bvar\s+timelimit\s*=\s*(\d+)\s*;/.exec(waiting)?.[1]);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60) throw new Error('Unrecognized Civ3 download waiting page');
  await deps.sleep(seconds * 1000);
  const ready = await pageRequest({ method: 'POST', body: 'FORM_TYPE=POBIERZ_TERAZ&IS_MOBILE=0' }, cookies, deps);
  const links = [...new Set(ready.match(/https:\/\/metrocf\.gameplay\.pl\/c\/Civ3-GameoftheYear\.exe\?st=[A-Za-z0-9_-]+/g) || [])];
  if (links.length !== 1 || !allowed(links[0])) throw new Error('Unrecognized Civ3 download link');
  return links[0];
}

function freeBytes(directory) {
  const s = fs.statfsSync(directory);
  return s.bavail * s.bsize;
}

async function recover(inputs = loadInputs(), options = {}) {
  const first = plan(ID, inputs);
  if (options.planOnly || first.status === 'preparation-package-verified') return { ...first, downloaded: false };
  if (first.status !== 'preparation-media-missing') throw new Error('Original installer is invalid or metadata is incomplete; preserved without download');
  if (first.provenance.sourcePage !== PAGE) throw new Error('Unexpected Civ3 source page');
  const pkg = first.recovery.package, filename = path.resolve(inputs.root, pkg.destination), parent = path.dirname(filename);
  const deps = { request, sleep, freeBytes, ...options };
  // The planner checks path containment and symlinks. Check again after mkdir.
  fs.mkdirSync(parent, { recursive: true });
  plan(ID, inputs);
  if (deps.freeBytes(parent) - pkg.size - 65536 < FLOOR) throw new Error('Insufficient disk space above the 1.5GB floor');
  const lock = filename + '.fetch-lock';
  fs.mkdirSync(lock); // Existing locks belong to another fetch; never remove them.
  let stage, response;
  try {
    if (plan(ID, inputs).status !== 'preparation-media-missing') throw new Error('Installer appeared before download; preserved');
    stage = fs.mkdtempSync(path.join(parent, '.civ3-fetch-'));
    const url = await resolveDownload(deps);
    response = await deps.request(url, { headers: { Referer: PAGE } });
    if (response.statusCode !== 200) throw new Error(`Civ3 installer HTTP ${response.statusCode}`);
    if (response.headers['content-length'] !== undefined && Number(response.headers['content-length']) !== pkg.size) throw new Error('Civ3 installer Content-Length mismatch');
    const temporary = path.join(stage, 'original.exe'), hashes = Object.fromEntries(HASHES.map(a => [a, crypto.createHash(a)]));
    const fd = fs.openSync(temporary, 'wx', 0o600);
    let bytes = 0;
    try {
      for await (const chunk of response) {
        bytes += chunk.length;
        if (bytes > pkg.size) throw new Error('Civ3 installer byte limit exceeded');
        if (deps.freeBytes(parent) - chunk.length - 65536 < FLOOR) throw new Error('Civ3 download disk floor reached');
        fs.writeFileSync(fd, chunk);
        for (const hash of Object.values(hashes)) hash.update(chunk);
      }
      if (bytes !== pkg.size) throw new Error('Civ3 installer truncated');
      for (const algorithm of HASHES) if (hashes[algorithm].digest('hex') !== pkg[algorithm]) throw new Error(`Civ3 installer ${algorithm} mismatch`);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    // Hard-link publication cannot overwrite a concurrent laptop sync.
    if (plan(ID, inputs).status !== 'preparation-media-missing') throw new Error('Installer appeared during download; preserved');
    fs.linkSync(temporary, filename);
    fs.unlinkSync(temporary);
    const directory = fs.openSync(parent, 'r');
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
    const final = plan(ID, inputs);
    if (final.status !== 'preparation-package-verified') throw new Error('Published original did not verify');
    return { ...final, downloaded: true, download: { sourcePage: PAGE, bytes, verifiedAlgorithms: HASHES } };
  } finally {
    response?.destroy();
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
    fs.rmdirSync(lock);
  }
}

async function main(args) {
  if (args.length > 1 || (args[0] && !['--plan', '--status', '--help'].includes(args[0]))) throw new Error('usage: node tools/fetch-civ3-installer.cjs [--plan|--status]');
  if (args[0] === '--help') {
    console.log('Fetch and verify only the original Civ3 GOTY trial installer. --plan/--status never download. Existing invalid/partial files are preserved. No extraction, installation, game launch or gameplay readiness.');
    return;
  }
  const result = await recover(loadInputs(), { planOnly: Boolean(args.length) });
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'preparation-package-verified') process.exitCode = 2;
}

module.exports = { recover, resolveDownload, request, allowed, PAGE, FLOOR };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(JSON.stringify({ status: 'error', reason: error.message })); process.exitCode = 1; });
