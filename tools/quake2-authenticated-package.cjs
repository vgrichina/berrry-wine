'use strict';
// Package-only compatibility loader. Never resolves through disk or require.cache.
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const path = require('node:path').posix;
const vm = require('node:vm');
const Module = require('node:module');
const sha256 = b => crypto.createHash('sha256').update(b).digest('hex');
const URL = 'https://registry.npmjs.org/pngjs/-/pngjs-7.0.0.tgz';
const SRI = 'sha512-LKWqWJRhstyYo9pGvgor/ivk2w94eSjE3RGVuzLGlr3NmD8bf7RcYGze1mNdEHRP6TRP6rMuDHk5t44hnTRyow==';
const authenticatedPackages = new WeakMap();

function authenticate(lockBytes, archive) {
  const lock = JSON.parse(lockBytes);
  const pin = lock.packages?.['node_modules/pngjs'];
  if (!pin || pin.version !== '7.0.0' || pin.resolved !== URL || pin.integrity !== SRI)
    throw Error('LOCK_PIN_MISMATCH');
  if (!Buffer.isBuffer(archive) || archive.length > 2000000) throw Error('ARCHIVE_LIMIT');
  const actual = 'sha512-' + crypto.createHash('sha512').update(archive).digest('base64');
  if (actual !== pin.integrity) throw Error('ARCHIVE_INTEGRITY');
  // Integrity precedes decompression and every interpretation of tar bytes.
  const tar = zlib.gunzipSync(archive, {maxOutputLength: 8000000});
  const files = new Map();
  const string = b => b.toString('utf8').replace(/\0.*$/s, '');
  const octal = b => {
    const s = string(b).trim();
    if (!/^[0-7]+$/.test(s)) throw Error('TAR_OCTAL');
    return parseInt(s, 8);
  };
  let end = false;
  for (let at = 0; at + 512 <= tar.length;) {
    const h = tar.subarray(at, at + 512);
    if (h.every(x => x === 0)) {end = true; break;}
    const expected = octal(h.subarray(148, 156));
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== expected) throw Error('TAR_CHECKSUM');
    const prefix = string(h.subarray(345, 500));
    const name = (prefix ? prefix + '/' : '') + string(h.subarray(0, 100));
    const size = octal(h.subarray(124, 136));
    const type = h[156];
    const rootDirectory = name === 'package' && type === 53 && size === 0;
    if ((!rootDirectory && !name.startsWith('package/')) || name.includes('\\') || name.split('/').includes('..') ||
        path.normalize(name) !== name || at + 512 + size > tar.length)
      throw Error('TAR_PATH_OR_SIZE ' + JSON.stringify({name, size, at, type}));
    if (type !== 0 && type !== 48 && type !== 53) throw Error('TAR_ENTRY_TYPE');
    if (type !== 53) {
      const key = 'node_modules/pngjs/' + name.slice(8);
      if (files.has(key)) throw Error('TAR_DUPLICATE');
      files.set(key, Buffer.from(tar.subarray(at + 512, at + 512 + size)));
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  if (!end) throw Error('TAR_UNTERMINATED');
  const pkg = JSON.parse(files.get('node_modules/pngjs/package.json'));
  if (pkg.name !== 'pngjs' || pkg.version !== '7.0.0' || Object.keys(pkg.dependencies || {}).length)
    throw Error('PACKAGE_METADATA');
  const main = path.normalize('node_modules/pngjs/' + (pkg.main || 'index.js'));
  if (!main.startsWith('node_modules/pngjs/')) throw Error('PACKAGE_MAIN_PATH');
  const authenticated = Object.freeze({files, main,
    archiveSha256: sha256(archive), lockSha256: sha256(lockBytes)});
  authenticatedPackages.set(authenticated, new Map([...files].map(([p, b]) => [p, sha256(b)])));
  return authenticated;
}

function consumer({authenticated, sources, pins}) {
  const packagePins = authenticatedPackages.get(authenticated);
  if (!packagePins) throw Error('UNAUTHENTICATED_PACKAGE');
  // Carry the actual authenticated Map, including its original pins, through
  // the consumer. Re-extracting here would conceal active-byte deletion/drift.
  const files = authenticated.files;
  const expected = new Map(packagePins);
  for (const [p, b] of sources) {
    if (p.startsWith('node_modules/') || expected.has(p) || pins.get(p) !== sha256(b))
      throw Error('SOURCE_AUTHENTICATION ' + p);
    expected.set(p, pins.get(p));
  }
  for (const p of pins.keys()) if (!sources.has(p)) throw Error('MISSING_ACTIVE_BYTES ' + p);
  const cache = new Map(), imported = [];
  let fatal;
  function fail(message) {fatal ||= Error(message); throw fatal;}
  function check() {
    if (fatal) throw fatal;
    for (const [p, hash] of expected) {
      const b = p.startsWith('node_modules/') ? files.get(p) : sources.get(p);
      if (!b) fail('MISSING_ACTIVE_BYTES ' + p);
      if (sha256(b) !== hash) fail('AUTHENTICATED_BYTES_DRIFT ' + p);
    }
  }
  function resolve(parent, request) {
    if (Module.isBuiltin(request)) return request;
    let base;
    if (request === 'pngjs') base = authenticated.main;
    else if (request.startsWith('.')) base = path.normalize(path.join(path.dirname(parent), request));
    else return fail('UNAUTHENTICATED_IMPORT ' + request);
    for (const p of [base, base + '.js', base + '.json', base + '/index.js'])
      if (expected.has(p)) return p;
    return fail('MISSING_ACTIVE_IMPORT ' + parent + ' -> ' + request);
  }
  function load(p) {
    check();
    if (!expected.has(p)) return fail('UNAUTHENTICATED_ENTRY ' + p);
    if (cache.has(p)) return cache.get(p).exports;
    const b = p.startsWith('node_modules/') ? files.get(p) : sources.get(p);
    const mod = {exports: {}};
    cache.set(p, mod); imported.push(p);
    try {
      if (p.endsWith('.json')) mod.exports = JSON.parse(b);
      else {
        const req = request => {
          check();
          const target = resolve(p, request);
          return Module.isBuiltin(target) ? require(target) : load(target);
        };
        const fn = vm.runInThisContext(Module.wrap(b.toString('utf8')), {filename: 'authenticated:/' + p});
        fn.call(mod.exports, mod.exports, req, mod, '/authenticated/' + p, '/authenticated/' + path.dirname(p));
      }
    } catch (e) {fatal ||= e; throw fatal;}
    check();
    return mod.exports;
  }
  check();
  return {load, check, imported, archiveSha256: authenticated.archiveSha256,
    lockSha256: authenticated.lockSha256,
    packagePins: [...files].map(([p, b]) => ({path: p, bytes: b.length, sha256: sha256(b)}))};
}
module.exports = {authenticate, consumer, sha256, URL, SRI};
