'use strict';

// Storage policy only. The ordinary snapshot encoder remains authoritative;
// reference storage compares its complete encoded pieces, including META.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const equal = require('node:util').isDeepStrictEqual;
const storage = require('./perf-capture-storage.cjs');
const format = require('../lib/snapshot/format');
const references = require('../lib/snapshot/references');
const writeSnapshot = format.writeSnapshot;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const check = (v, m) => { if (!v) throw Error('perf snapshot retention: ' + m); };

function identity(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    check(stat.isFile(), 'regular identity file');
    const bytes = fs.readFileSync(fd);
    check(bytes.length === stat.size, 'identity length');
    return {path: path.resolve(file), bytes: bytes.length, sha256: hash(bytes)};
  } finally { fs.closeSync(fd); }
}
function validate(output, options) {
  check(options && /^[a-f0-9]{40}$/.test(options.source), 'full source identity');
  const module = options.module;
  check(module && path.isAbsolute(module.path) && Number.isSafeInteger(module.bytes) &&
    /^[a-f0-9]{64}$/.test(module.sha256), 'complete module identity');
  check(equal(identity(module.path), module), 'module identity drift');
  check(path.isAbsolute(options.root) && path.resolve(options.root) === options.root &&
    path.resolve(output).startsWith(options.root + '/'), 'owned output root');
  check(Number.isSafeInteger(options.totalBytes) && options.totalBytes > 65536, 'finite family cap');
  check(Number.isSafeInteger(options.minimumFreeBytes) && options.minimumFreeBytes >= 1500000000,
    'actual disk floor');
  check(options.mode === 'raw' || options.mode === 'reference', 'explicit storage mode');
  if (options.mode === 'reference') check(path.isAbsolute(options.base) &&
    path.resolve(options.base) !== path.resolve(output), 'distinct absolute raw base');
  check(!fs.existsSync(output) && !fs.existsSync(output + '.payload') &&
    !fs.existsSync(output + '.retention.json'), 'fresh output required');
}
function guard(options) {
  return storage.install({root: options.root, totalBytes: options.totalBytes,
    reserveBytes: 65536, minimumFreeBytes: options.minimumFreeBytes});
}
function finish(output, options, produced) {
  const physical = identity(output);
  const encoded = fs.readFileSync(output);
  const logical = options.mode === 'raw' ? encoded : references.read(output, encoded);
  check(logical.toString('latin1', 0, 4) === 'WSNP', 'complete raw encoded snapshot');
  const receipt = {bytes: produced?.bytes ?? physical.bytes, ...produced,
    schema: 1, kind: 'exact-snapshot-retention', source: options.source,
    module: options.module, mode: options.mode, physical,
    logical: {bytes: logical.length, sha256: hash(logical)},
    family: {root: options.root, totalBytes: options.totalBytes}, produced: produced ?? null,
    policy: 'Ordinary encoded bytes, including every META byte. Exact base pieces or literal changes; no state transformation.'};
  if (options.mode === 'reference') {
    const manifest = JSON.parse(encoded);
    check(manifest.original.bytes === logical.length && manifest.original.sha256 === hash(logical),
      'complete logical recovery identity');
    receipt.base = manifest.base;
    receipt.payload = manifest.payload || null;
  }
  // Recheck identity after encoding/recovery and before publishing the receipt.
  check(equal(identity(options.module.path), options.module), 'module changed');
  fs.writeFileSync(output + '.retention.json', JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
  for (const file of [output, output + '.retention.json', path.dirname(output)]) {
    const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  return receipt;
}
function save(output, chunks, options) {
  validate(output, options);
  const g = guard(options);
  try {
    const reference = options.mode === 'reference' ? {base: options.base,
      maxOutputBytes: options.totalBytes, minimumFreeBytes: options.minimumFreeBytes} : undefined;
    const produced = writeSnapshot(output, chunks, reference);
    check(!produced?.then, 'ordinary synchronous encoder required');
    g.budget.admit();
    return finish(output, options, produced);
  } catch (error) { cleanup(output); throw error; }
  finally { g.uninstall(); }
}

// Existing genuine encoded capsules can exercise the identical reference
// transport without decoding memory or re-encoding any snapshot field.
function* encodedPieces(bytes) {
  check(bytes.length >= 44 && bytes.toString('latin1', 0, 4) === 'WSNP' && bytes.readUInt32LE(4) === 1,
    'raw version-1 source');
  yield {key: 'header', bytes: bytes.subarray(0, 8)};
  let at = 8; const keys = new Set();
  while (bytes.toString('latin1', at, at + 4) !== 'WEND') {
    const start = at;
    check(at + 8 <= bytes.length, 'source framing');
    const tag = bytes.toString('latin1', at, at + 4), idLength = bytes.readUInt32LE(at + 4); at += 8;
    check(at + idLength + 52 <= bytes.length, 'source framing');
    const id = bytes.toString('utf8', at, at + idLength); at += idLength;
    const length = bytes.readUInt32LE(at + 12) + bytes.readUInt32LE(at + 16) * 2 ** 32;
    check(Number.isSafeInteger(length) && length <= bytes.length - at - 52, 'source payload bound');
    at += 52 + length;
    const key = tag + '/' + id;
    check(!keys.has(key), 'duplicate source part'); keys.add(key);
    yield {key, bytes: bytes.subarray(start, at)};
  }
  check(bytes.length - at === 36, 'source trailer framing');
  yield {key: 'trailer', bytes: bytes.subarray(at)};
}
function referenceFile(input, output, options) {
  validate(output, options); check(options.mode === 'reference', 'reference mode required');
  const before = identity(input), bytes = fs.readFileSync(input), g = guard(options);
  try {
    const produced = references.write(output, encodedPieces(bytes), {base: options.base,
      maxOutputBytes: options.totalBytes, minimumFreeBytes: options.minimumFreeBytes});
    const recovered = references.read(output);
    check(recovered.equals(bytes), 'every original encoded byte');
    check(equal(identity(input), before), 'source input changed');
    const receipt = finish(output, options, produced);
    check(receipt.logical.sha256 === before.sha256 && receipt.logical.bytes === before.bytes,
      'original source identity');
    return {...receipt, everyEncodedByteCompared: true, input: before};
  } catch (error) { cleanup(output); throw error; }
  finally { g.uninstall(); }
}
function cleanup(output) {
  for (const file of [output + '.retention.json', output, output + '.payload'])
    try { fs.unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
function recover(output, expected) {
  check(expected && /^[a-f0-9]{40}$/.test(expected.source), 'expected source identity');
  const receipt = JSON.parse(fs.readFileSync(output + '.retention.json'));
  check(receipt.schema === 1 && receipt.kind === 'exact-snapshot-retention' &&
    receipt.source === expected.source && equal(receipt.module, expected.module), 'source/module identity mismatch');
  check(equal(identity(expected.module.path), expected.module), 'module identity drift');
  check(equal(identity(output), receipt.physical), 'physical identity drift');
  const encoded = fs.readFileSync(output);
  const bytes = receipt.mode === 'raw' ? encoded : references.read(output, encoded);
  check(bytes.length === receipt.logical.bytes && hash(bytes) === receipt.logical.sha256,
    'complete recovered identity');
  return bytes;
}
module.exports = {save, referenceFile, identity, recover};
