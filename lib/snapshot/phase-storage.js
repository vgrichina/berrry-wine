'use strict';

// Storage only: use the maintained zstd --patch-from recovery path. Neither
// WASNAP metadata nor a single state byte is interpreted or changed here.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { Transform, Writable, Readable } = require('node:stream');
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
async function command(args, sink, timeoutMs, source) {
  const child = spawn('zstd', args, { stdio: [source ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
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
  const transfer = async p => { try { await p; } catch (e) { pipeError ||= e; child.kill('SIGKILL'); } };
  await Promise.all([transfer(pipeline(child.stdout, ...sink)),
    ...(source ? [transfer(pipeline(Readable.from(source), child.stdin))] : [])]);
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

// The original encoded pieces are already immutable buffers owned by the
// paused snapshot save. Feed those bytes directly to the maintained encoder;
// never first create a duplicate full capsule on disk.
async function archiveChunks(chunks, base, output, options) {
  const l = limits(options), gate = guard(output, l), basePin = identity(base);
  check(Array.isArray(chunks) && chunks.every(Buffer.isBuffer), 'encoded buffers required');
  check(path.resolve(output) !== basePin.path, 'distinct base/patch paths required');
  const h = sha(); let bytes = 0;
  for (const b of chunks) { bytes += b.length; h.update(b); }
  check(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= require('node:buffer').constants.MAX_LENGTH, 'original bound');
  const original = { bytes, sha256: h.digest('hex') };
  const fd = fs.openSync(output, 'wx'), destination = fs.createWriteStream(output, { fd });
  let ok = false;
  try {
    const encode = await command(['-q', '-T1', '-3', '--long=27', '--stdout', '--stream-size=' + bytes, '--patch-from=' + basePin.path],
      [gate, destination], l.timeoutMs, chunks);
    durable(output);
    const manifest = { schema: 1, kind: 'exact-snapshot-zstd-delta', original, base: basePin,
      patch: identity(output), encode };
    let index = 0, offset = 0, at = 0; const decoded = sha();
    manifest.decode = await decode(manifest, [new Writable({ write(b, enc, done) {
      try {
        check(at + b.length <= bytes, 'decoded length overflow');
        let p = 0;
        while (p < b.length) {
          while (index < chunks.length && offset === chunks[index].length) { index++; offset = 0; }
          check(index < chunks.length, 'decoded source exhausted');
          const n = Math.min(b.length - p, chunks[index].length - offset);
          check(b.subarray(p, p + n).equals(chunks[index].subarray(offset, offset + n)), 'decoded bytes differ');
          p += n; offset += n;
        }
        at += b.length; decoded.update(b); done();
      } catch (e) { done(e); }
    }})], l.timeoutMs);
    check(at === bytes && decoded.digest('hex') === original.sha256, 'complete decoded bytes required');
    verified(basePin); verified(manifest.patch); ok = true; return manifest;
  } finally { destination.destroy(); if (!ok) fs.unlinkSync(output); }
}

// Synchronous container reader, matching ordinary readSnapshot. Its bounded
// decoder returns the complete original bytes in memory, never a disk copy.
function readBuffer(manifest) {
  check(manifest?.schema === 1 && manifest.kind === 'exact-snapshot-zstd-delta', 'recovery format');
  const original = manifest.original;
  check(original && Number.isSafeInteger(original.bytes) && original.bytes > 0 &&
    original.bytes <= require('node:buffer').constants.MAX_LENGTH - 1 && /^[a-f0-9]{64}$/.test(original.sha256), 'original bound');
  verified(manifest.base); verified(manifest.patch);
  const r = spawnSync('zstd', ['-q', '-d', '--long=27', '--stdout', '--patch-from=' + manifest.base.path, manifest.patch.path],
    { timeout: 60000, maxBuffer: original.bytes + 1, killSignal: 'SIGKILL' });
  check(!r.error && r.status === 0 && r.signal === null, 'bounded recovery decoder failed');
  check(r.stdout.length === original.bytes && sha().update(r.stdout).digest('hex') === original.sha256, 'complete decoded bytes required');
  verified(manifest.base); verified(manifest.patch); return r.stdout;
}
module.exports = { identity, verified, archive, restore, archiveChunks, readBuffer };
