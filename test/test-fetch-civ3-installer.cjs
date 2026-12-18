#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { loadInputs } = require('../tools/fetch-fixture.js');
const { recover, allowed, PAGE, FLOOR } = require('../tools/fetch-civ3-installer.cjs');
const original = loadInputs();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-civ3-fetch-test-'));
const bytes = Buffer.from('Synthetic installer identity; never executed.');
const URL = 'https://metrocf.gameplay.pl/c/Civ3-GameoftheYear.exe?st=synthetic';
let serial = 0, passed = 0;

function fixture() {
  const inputs = { ...original, root: path.join(temp, String(++serial)), manifest: structuredClone(original.manifest) };
  const candidate = inputs.manifest.candidates.find(c => c.id === 'civilization-3-demo');
  const pkg = candidate.preparation.package;
  Object.assign(pkg, { size: bytes.length,
    sha1: crypto.createHash('sha1').update(bytes).digest('hex'),
    sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
  fs.mkdirSync(path.join(inputs.root, 'test/binaries/candidates'), { recursive: true });
  return { inputs, pkg, filename: path.join(inputs.root, pkg.destination) };
}

function response(data, headers = {}, statusCode = 200) {
  const r = Readable.from(Array.isArray(data) ? data : [Buffer.from(data)]);
  Object.assign(r, { headers, statusCode });
  return r;
}

function transport(f, changes = {}) {
  const calls = [], waits = [];
  const options = { freeBytes: () => FLOOR + 10000000,
    sleep: async milliseconds => { waits.push(milliseconds); },
    request: async (url, opts = {}) => {
      calls.push({ url, ...opts });
      if (url === URL) {
        changes.beforePackage?.();
        return changes.packageResponse?.() || response(bytes, { 'content-length': String(bytes.length) });
      }
      assert.equal(url, PAGE);
      if (!opts.method) return response('original page', { 'set-cookie': ['session=synthetic; Secure; HttpOnly'] });
      assert.equal(opts.headers.Cookie, 'session=synthetic');
      assert.equal(opts.headers.Referer, PAGE);
      if (opts.body.includes('POBIERZ_ZA_DARMO')) return changes.waitResponse?.() || response('var timelimit = 10;');
      assert.equal(opts.body, 'FORM_TYPE=POBIERZ_TERAZ&IS_MOBILE=0');
      return changes.readyResponse?.() || response(`<a href="${URL}">Download</a>`);
    }, ...changes.options };
  return { calls, waits, options };
}

function clean(f) {
  const parent = path.dirname(f.filename);
  if (fs.existsSync(parent)) assert.deepEqual(fs.readdirSync(parent).filter(n => n.startsWith('.civ3-fetch-') || n.endsWith('.fetch-lock')), []);
}

async function check(name, run) {
  await run(); passed++;
  console.log('PASS ' + name);
}

(async () => {
  await check('only the exact HTTPS source and installer path are accepted', () => {
    assert(allowed(PAGE)); assert(allowed(URL));
    for (const bad of ['http://metrocf.gameplay.pl/c/Civ3-GameoftheYear.exe',
      'https://user:pass@metrocf.gameplay.pl/c/Civ3-GameoftheYear.exe',
      'https://metrocf.gameplay.pl:8443/c/Civ3-GameoftheYear.exe',
      'https://example.test/c/Civ3-GameoftheYear.exe',
      'https://metrocf.gameplay.pl/c/Other.exe']) assert.equal(allowed(bad), false);
  });
  await check('normal session, free button and advertised wait fetch only the pinned package', async () => {
    const f = fixture(), t = transport(f), r = await recover(f.inputs, t.options);
    assert.deepEqual(fs.readFileSync(f.filename), bytes);
    assert.equal(r.status, 'preparation-package-verified'); assert.equal(r.downloaded, true);
    assert.equal(r.registeredApp, false); assert.equal(r.local.complete, false);
    assert.equal(r.recovery.installed.gameplayReady, false);
    assert.deepEqual(t.waits, [10000]); assert.equal(t.calls.length, 4);
    assert.equal(JSON.stringify(r).includes('session=synthetic'), false);
    clean(f);
  });
  await check('plan does not create media or contact the source', async () => {
    const f = fixture(), t = transport(f);
    const r = await recover(f.inputs, { ...t.options, planOnly: true });
    assert.equal(r.status, 'preparation-media-missing'); assert.equal(t.calls.length, 0);
    assert.equal(fs.existsSync(path.dirname(f.filename)), false);
  });
  await check('verified existing package is kept without network access', async () => {
    const f = fixture(), t = transport(f);
    fs.mkdirSync(path.dirname(f.filename)); fs.writeFileSync(f.filename, bytes);
    const ino = fs.statSync(f.filename).ino;
    const r = await recover(f.inputs, t.options);
    assert.equal(r.downloaded, false); assert.equal(t.calls.length, 0);
    assert.equal(fs.statSync(f.filename).ino, ino);
  });
  await check('invalid partial sync is never overwritten', async () => {
    const f = fixture(), t = transport(f);
    fs.mkdirSync(path.dirname(f.filename)); fs.writeFileSync(f.filename, 'partial');
    await assert.rejects(recover(f.inputs, t.options), /invalid|incomplete/);
    assert.equal(fs.readFileSync(f.filename, 'utf8'), 'partial'); assert.equal(t.calls.length, 0);
  });
  await check('existing fetch lock is preserved', async () => {
    const f = fixture(), t = transport(f);
    fs.mkdirSync(path.dirname(f.filename)); fs.mkdirSync(f.filename + '.fetch-lock');
    await assert.rejects(recover(f.inputs, t.options), /EEXIST/);
    assert(fs.existsSync(f.filename + '.fetch-lock')); assert.equal(t.calls.length, 0);
  });
  await check('disk reservation refuses before network access', async () => {
    const f = fixture(), t = transport(f);
    await assert.rejects(recover(f.inputs, { ...t.options, freeBytes: () => FLOOR + bytes.length }), /disk space/);
    assert.equal(t.calls.length, 0); clean(f);
  });
  for (const [name, changes, error] of [
    ['changed waiting page', { waitResponse: () => response('no countdown') }, /waiting page/],
    ['excessive waiting page', { waitResponse: () => response('var timelimit=61;') }, /waiting page/],
    ['oversized page', { waitResponse: () => response(Buffer.alloc(1048577)) }, /page byte limit/],
    ['page HTTP error', { waitResponse: () => response('', {}, 403) }, /page HTTP 403/],
    ['missing download link', { readyResponse: () => response('unavailable') }, /download link/],
    ['ambiguous download links', { readyResponse: () => response(URL + ' ' + URL.replace('synthetic', 'other')) }, /download link/],
    ['installer HTTP error', { packageResponse: () => response('', {}, 503) }, /installer HTTP 503/],
    ['wrong Content-Length', { packageResponse: () => response(bytes, { 'content-length': '1' }) }, /Content-Length/],
    ['truncated installer', { packageResponse: () => response(bytes.subarray(1)) }, /truncated/],
    ['oversized installer', { packageResponse: () => response(Buffer.concat([bytes, Buffer.from('extra')])) }, /byte limit/],
    ['same-size corruption', { packageResponse: () => response(Buffer.alloc(bytes.length, 1)) }, /sha1 mismatch/],
  ]) await check(name + ' cannot publish media', async () => {
    const f = fixture(), t = transport(f, changes);
    await assert.rejects(recover(f.inputs, t.options), error);
    assert.equal(fs.existsSync(f.filename), false); clean(f);
  });
  await check('SHA-256 is checked independently of SHA-1', async () => {
    const f = fixture(), t = transport(f); f.pkg.sha256 = '0'.repeat(64);
    await assert.rejects(recover(f.inputs, t.options), /sha256 mismatch/);
    assert.equal(fs.existsSync(f.filename), false); clean(f);
  });
  await check('falling disk headroom removes only the owned download stage', async () => {
    const f = fixture(), t = transport(f); let checks = 0;
    await assert.rejects(recover(f.inputs, { ...t.options, freeBytes: () => ++checks === 1 ? FLOOR + 10000000 : FLOOR }), /disk floor/);
    assert.equal(fs.existsSync(f.filename), false); clean(f);
  });
  await check('concurrent laptop sync wins without overwrite', async () => {
    const f = fixture(), t = transport(f, { beforePackage: () => fs.writeFileSync(f.filename, 'concurrent sync') });
    await assert.rejects(recover(f.inputs, t.options), /appeared during download/);
    assert.equal(fs.readFileSync(f.filename, 'utf8'), 'concurrent sync'); clean(f);
  });
  await check('a symlink introduced during download is rejected without touching its target', async () => {
    const f = fixture(), target = path.join(temp, 'retained-target');
    fs.writeFileSync(target, 'untouched');
    const t = transport(f, { beforePackage: () => fs.symlinkSync(target, f.filename) });
    await assert.rejects(recover(f.inputs, t.options), /symlink|symbolic/i);
    assert.equal(fs.readFileSync(target, 'utf8'), 'untouched');
    assert(fs.lstatSync(f.filename).isSymbolicLink()); clean(f);
  });
  console.log(`${passed} Civ3 installer fetch checks passed`);
})().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(temp, { recursive: true, force: true }));
