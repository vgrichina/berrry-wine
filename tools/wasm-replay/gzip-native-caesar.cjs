'use strict';
// Caesar ACTIVE100: separate explicit 110-minute transport. The maintained
// default transport and Elasto deadline remain unchanged. Protocol, custody,
// hashing, CPU scope and cleanup match frozen cf640457 bytes.


// Node owns zlib and authentication. Shells own replay. The anonymous pipe is
// private to these children: no endpoints, raw files, caches or shell decoders.
// Only one verified segment and one 16 KiB hex chunk are transferred at once.
const { spawn } = require('node:child_process');
const { createGzipReader, MAX_SEGMENT_BYTES } = require('./gzip-reader.cjs');
const accounting = require('./native-accounting.cjs');
// Full endpoints retain every global in every interpreter instance. Heroes
// has >35,000 mutable-global rows per endpoint. Keep a finite stdout budget
// large enough for that proof; diagnostics retain the smaller stderr budget.
const CHUNK = 16 * 1024, OUTPUT_LIMIT = 1024 * 1024, PROOF_LIMIT = 4 * OUTPUT_LIMIT;

// Both d8 and SpiderMonkey provide synchronous readline() on stdin. Hex keeps
// line framing independent of binary stdin support and JS string encodings.
const shellReader = `
var __gzipNext = 0;
function __gzipSegment(n) {
  if (n !== __gzipNext++) throw Error('gzip pipe segment order');
  print('WARP-GZIP-SEG ' + n);
  var h = readline(), m = /^WARP-GZIP ([0-9]+) ([0-9]+)$/.exec(h);
  if (!m || +m[1] !== n || +m[2] < 12 || +m[2] % 4 || +m[2] > ${MAX_SEGMENT_BYTES})
    throw Error('gzip pipe header');
  var b = new Uint8Array(+m[2]), at = 0;
  while (at < b.length) {
    var s = readline(), count = Math.min(${CHUNK}, b.length - at);
    if (typeof s !== 'string' || s.length !== count * 2 || !/^[0-9a-f]+$/.test(s))
      throw Error('gzip pipe chunk/EOF');
    for (var k = 0; k < count; k++) b[at + k] = parseInt(s.slice(k * 2, k * 2 + 2), 16);
    at += count;
  }
  if (readline() !== 'WARP-GZIP-END ' + n) throw Error('gzip pipe terminator');
  return new Uint32Array(b.buffer);
}
`;

async function runNative({ log, maxSegmentBytes, executable, args, timeoutMs = 900000, counter, engineIdentity }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 6600000)
    throw Error('gzip native invalid deadline');
  const due = Date.now() + timeoutMs;
  const reader = createGzipReader(log, { maxSegmentBytes });
  reader.verifyAll(() => { if (Date.now() >= due) throw Error('gzip native preflight deadline'); });
  // Own the wrapper AND native engine group, so terminating a jsvu wrapper
  // cannot orphan the engine while it keeps stdout/stderr open.
  const grouped = process.platform !== 'win32';
  const actual = accounting.identity(executable), identity=engineIdentity || actual;
  if(identity.realpath!==actual.realpath||identity.sha256!==actual.sha256)throw Error('gzip engine identity drift');
  counter = counter || accounting.counterPath();
  const child = spawn(counter, [identity.realpath, ...args], { detached: grouped, env:{...process.env,...identity.environment}, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', lines = '', requested = 0, done = false;
  let failure = null, chain = Promise.resolve(), queued = 0;
  let stdoutBytes = 0, stderrBytes = 0, killTimer;
  const signal = name => {
    try { if (grouped && child.pid) process.kill(-child.pid, name); else child.kill(name); }
    catch (e) { if (e.code !== 'ESRCH') throw e; }
  };
  const fail = e => {
    if (failure) return;
    failure = e;
    child.stdin.destroy();
    signal('SIGTERM');
    killTimer = setTimeout(() => signal('SIGKILL'), 1000);
  };
  // An adapter timeout must drain its separately grouped engine before the
  // transport exits. The outer supervisor still owns hard-death cleanup.
  const interrupted = () => fail(Error('gzip native transport interrupted'));
  process.on('SIGTERM',interrupted);process.on('SIGINT',interrupted);
  const finishCustody = accounting.watch(child, identity, counter, fail);
  const timer = setTimeout(() => fail(Error('gzip native deadline')), Math.max(1, due - Date.now()));
  const write = s => new Promise((resolve, reject) => {
    child.stdin.write(s, e => e ? reject(e) : resolve());
  });
  child.stdin.on('error', fail);
  child.on('error', fail);
  function line(s) {
    const m = /^WARP-GZIP-SEG ([0-9]+)$/.exec(s);
    if (m) {
      const n = Number(m[1]);
      if (done || n !== requested++ || n >= reader.segments || queued >= 2)
        return fail(Error('gzip native request order/limit'));
      queued++;
      chain = chain.then(async () => {
        if (failure) return;
        const words = reader.segment(n);
        const b = Buffer.from(words.buffer, words.byteOffset, words.byteLength);
        await write('WARP-GZIP ' + n + ' ' + b.length + '\n');
        for (let at = 0; at < b.length; at += CHUNK)
          await write(b.subarray(at, at + CHUNK).toString('hex') + '\n');
        await write('WARP-GZIP-END ' + n + '\n');
        queued--;
      }).catch(fail);
    } else if (s === 'WARP-GZIP-DONE') {
      if (done || requested !== reader.segments) return fail(Error('gzip native incomplete chain'));
      done = true;
      chain = chain.then(() => child.stdin.end()).catch(fail);
    } else if (s.startsWith('WARP-GZIP')) fail(Error('gzip native protocol'));
    else stdout += s + '\n';
  }
  child.stdout.on('data', b => {
    stdoutBytes += b.length;
    if (stdoutBytes > PROOF_LIMIT) return fail(Error('gzip native stdout limit'));
    lines += b.toString('utf8');
    let end;
    while ((end = lines.indexOf('\n')) >= 0) {
      const s = lines.slice(0, end); lines = lines.slice(end + 1); line(s);
    }
  });
  child.stderr.on('data', b => {
    stderrBytes += b.length;
    if (stderrBytes > OUTPUT_LIMIT) return fail(Error('gzip native stderr limit'));
    stderr += b.toString('utf8');
  });
  // close, unlike exit, follows BOTH pipe EOFs. Never publish success or leave
  // this process (and wait4 scope) until the child and transfer have drained.
  const closed = await new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal })));
  await chain;
  clearTimeout(timer); clearTimeout(killTimer);
  process.off('SIGTERM',interrupted);process.off('SIGINT',interrupted);
  if (lines) stdout += lines;
  const closure = { ...closed, stdoutEOF: child.stdout.readableEnded,
    stderrEOF: child.stderr.readableEnded, requested, segments: reader.segments, done };
  const custody = finishCustody();
  let cpu = null;
  try { cpu = accounting.accept(stderr, closure, custody); } catch(e) { failure ||= e; }
  const error = failure || (closed.code !== 0 || closed.signal || !done ||
    !closure.stdoutEOF || !closure.stderrEOF ? Error('gzip native child/closure failure') : null);
  return { stdout, stderr, closure, custody, cpu, error: error?.message || null };
}

module.exports = { runNative, shellReader };
if (require.main === module) {
  const [log, cap, executable, ...args] = process.argv.slice(2);
  runNative({ log, maxSegmentBytes: cap === '' ? undefined : Number(cap), executable, args })
    .then(r => {
      process.stdout.write(r.stdout);
      process.stderr.write(r.stderr + 'WARP-GZIP-CLOSURE ' + JSON.stringify(r.closure) + '\n');
      process.stderr.write('WARP-ENGINE-ACCOUNTING ' + JSON.stringify({custody:r.custody,cpu:r.cpu}) + '\n');
      if (r.error) { process.stderr.write(r.error + '\n'); process.exitCode = 1; }
    }).catch(e => { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
}
