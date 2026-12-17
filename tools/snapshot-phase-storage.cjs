'use strict';

// Storage only: use the maintained zstd --patch-from recovery path. Neither
// WASNAP metadata nor a single state byte is interpreted or changed here.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { Transform, Writable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { isDeepStrictEqual: equal } = require('node:util');
const check = (v, m) => { if (!v) throw Error('snapshot phase storage: ' + m); };
const sha = () => crypto.createHash('sha256');

function identity(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd), h = sha(), b = Buffer.alloc(1 << 20);
    check(s.isFile(), 'regular input required');
    for (let n; (n = fs.readSync(fd, b)) > 0;) h.update(b.subarray(0, n));
    return { path: path.resolve(file), bytes: s.size, sha256: h.digest('hex') };
  } finally { fs.closeSync(fd); }
}
function verified(pin) {
  check(pin && path.isAbsolute(pin.path) && Number.isSafeInteger(pin.bytes) &&
    /^[a-f0-9]{64}$/.test(pin.sha256), 'complete absolute pin required');
  check(equal(identity(pin.path), pin), 'input drift ' + pin.path);
  return pin.path;
}
function limits(options) {
  const { maxOutputBytes, minimumFreeBytes, timeoutMs = 60000 } = options;
  check(Number.isSafeInteger(maxOutputBytes) && maxOutputBytes > 0, 'finite output bound required');
  check(Number.isSafeInteger(minimumFreeBytes) && minimumFreeBytes >= 1500000000, 'owner disk floor required');
  check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 60000, 'finite timeout <=60000 required');
  return { maxOutputBytes, minimumFreeBytes, timeoutMs };
}
function guard(file, options) {
  const l = limits(options); let bytes = 0;
  function admit(n) {
    bytes += n;
    check(bytes <= l.maxOutputBytes, 'output cap exceeded');
    const s = fs.statfsSync(path.dirname(file));
    check(s.bavail * s.bsize - n >= l.minimumFreeBytes, 'actual free disk below reserved floor');
  }
  admit(0);
  return new Transform({ transform(b, enc, done) {
    try { admit(b.length); done(null, b); } catch (e) { done(e); }
  }});
}
async function command(args, sink, timeoutMs) {
  const child = spawn('zstd', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '', error, eof = false;
  const closed = new Promise(resolve => {
    child.once('error', e => { error = e; });
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  child.stderr.on('data', b => {
    if (stderr.length + b.length > 65536) { error = Error('bounded zstd stderr exceeded'); child.kill('SIGKILL'); }
    else stderr += b.toString();
  });
  child.stderr.once('end', () => { eof = true; });
  const timer = setTimeout(() => { error = Error('zstd phase timeout'); child.kill('SIGKILL'); }, timeoutMs);
  let pipeError;
  try { await pipeline(child.stdout, ...sink); }
  catch (e) { pipeError = e; child.kill('SIGKILL'); }
  const close = await closed; clearTimeout(timer);
  if (pipeError) throw pipeError;
  if (error) throw error;
  check(close.code === 0 && close.signal === null && eof && child.stdout.readableEnded,
    'zstd phase did not close with both EOF: ' + JSON.stringify({ ...close, stderr }));
  return { ...close, stdoutEOF: true, stderrEOF: eof, stderr };
}
function durable(file) {
  const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  const dir = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
}
async function decode(manifest, sink, timeoutMs) {
  verified(manifest.base); verified(manifest.patch);
  check(manifest.schema === 1 && manifest.kind === 'exact-snapshot-zstd-delta', 'recovery format');
  return command(['-q', '-d', '--long=27', '--stdout', '--patch-from=' + manifest.base.path, manifest.patch.path], sink, timeoutMs);
}
async function archive(file, base, output, options) {
  const l = limits(options), gate = guard(output, l);
  const original = identity(file), basePin = identity(base);
  check(original.path !== basePin.path && path.resolve(output) !== original.path && path.resolve(output) !== basePin.path,
    'distinct base/original/patch paths required');
  // Open before starting the subprocess, and never unlink an existing path.
  const fd = fs.openSync(output, 'wx');
  const destination = fs.createWriteStream(output, { fd }); let ok = false;
  try {
    const encode = await command(['-q', '-T1', '-3', '--long=27', '--stdout', '--patch-from=' + basePin.path, original.path],
      [gate, destination], l.timeoutMs);
    durable(output);
    const manifest = { schema: 1, kind: 'exact-snapshot-zstd-delta', original, base: basePin,
      patch: identity(output), encode };
    // Independent decoder reads the sealed patch. Compare EVERY decoded byte
    // with the still-retained original, in bounded blocks, before retirement.
    const source = fs.openSync(file, 'r'), h = sha(); let at = 0;
    try {
      manifest.decode = await decode(manifest, [new Writable({ write(b, enc, done) {
        try {
          check(at + b.length <= original.bytes, 'decoded length overflow');
          const want = Buffer.allocUnsafe(b.length);
          check(fs.readSync(source, want, 0, b.length, at) === b.length && want.equals(b), 'decoded bytes differ');
          h.update(b); at += b.length; done();
        } catch (e) { done(e); }
      }})], l.timeoutMs);
    } finally { fs.closeSync(source); }
    check(at === original.bytes && h.digest('hex') === original.sha256, 'complete decoded bytes required');
    verified(original); verified(basePin); verified(manifest.patch);
    durable(output); ok = true;
    return manifest;
  } finally {
    destination.destroy();
    if (!ok) fs.unlinkSync(output);
  }
}
async function restore(manifest, output, options) {
  const l = limits(options), gate = guard(output, l);
  // Validate inputs before opening a destination, including failures which
  // occur before a pipeline exists to close its writable.
  verified(manifest.base); verified(manifest.patch);
  const fd = fs.openSync(output, 'wx');
  const destination = fs.createWriteStream(output, { fd });
  let ok = false, bytes = 0; const h = sha();
  try {
    const count = new Transform({ transform(b, enc, done) {
      bytes += b.length;
      if (bytes > manifest.original.bytes) return done(Error('snapshot phase storage: decoded length overflow'));
      h.update(b); done(null, b);
    }});
    const receipt = await decode(manifest, [count, gate, destination], l.timeoutMs);
    check(bytes === manifest.original.bytes && h.digest('hex') === manifest.original.sha256, 'restored bytes differ');
    durable(output); ok = true; return receipt;
  } finally { destination.destroy(); if (!ok) fs.unlinkSync(output); }
}
module.exports = { identity, verified, archive, restore };
