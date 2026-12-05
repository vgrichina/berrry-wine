'use strict';
// Finite dependency consumer, not a game launcher. All source comes from the
// caller's provenance-authenticated Maps; fd 3 transfers one private envelope.
const fs = require('node:fs');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path').posix;
const Module = require('node:module');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const LIMIT = 16000000;

function privateLoader(sources, pins, overrides = {}) {
  const cache = new Map();
  function check() {
    if (!(sources instanceof Map) || !(pins instanceof Map) || sources.size !== pins.size)
      throw Error('MAP_IDENTITY');
    for (const [file, pin] of pins) {
      if (typeof file !== 'string' || path.normalize(file) !== file || file.startsWith('/') || file.startsWith('../') || file.includes('\\')) throw Error('SOURCE_IDENTITY');
      const b = sources.get(file);
      if (!Buffer.isBuffer(b)) throw Error('MISSING_PRIVATE_BYTES ' + file);
      if (sha(b) !== pin) throw Error('PRIVATE_BYTES_DRIFT ' + file);
    }
  }
  function load(file) {
    check();
    if (!pins.has(file)) throw Error('UNPINNED_ENTRY ' + file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = {exports: {}}; cache.set(file, mod);
    const local = request => {
      check();
      if (Object.hasOwn(overrides, request)) return overrides[request];
      if (Module.isBuiltin(request)) return require(request);
      if (!request.startsWith('.')) throw Error('NO_LIVE_PACKAGE ' + request);
      const base = path.normalize(path.join(path.dirname(file), request));
      const choices = [base, base + '.js', base + '.cjs', base + '.json', base + '/index.js'].filter(x => pins.has(x));
      if (choices.length !== 1) throw Error('PRIVATE_IMPORT_IDENTITY ' + request);
      return load(choices[0]);
    };
    try {
      if (file.endsWith('.json')) mod.exports = JSON.parse(sources.get(file));
      else vm.compileFunction(sources.get(file).toString(), ['exports', 'require', 'module', '__filename', '__dirname'],
        {filename: 'private:/' + file})(mod.exports, local, mod, '/quake2-original/' + file, '/quake2-original/' + path.dirname(file));
      check(); return mod.exports;
    } catch (e) { cache.delete(file); throw e; }
  }
  check(); return {load, check};
}

// Serialized into the fresh child. Helpers themselves are authenticated bytes,
// evaluated by the private loader, never require()d from the checkout/cache.
async function consume(b) {
  function map(records) {
    if (!Array.isArray(records) || records.length > 512) throw Error('TRANSFER_RECORD_LIMIT');
    const result = new Map();
    for (const [file, value] of records) {
      if (result.has(file) || typeof value !== 'string' || value.length > LIMIT) throw Error('TRANSFER_RECORD_IDENTITY');
      const bytes = Buffer.from(value, 'base64');
      if (bytes.toString('base64') !== value) throw Error('TRANSFER_ENCODING');
      result.set(file, bytes);
    }
    return result;
  }
  const sources = map(b.sources), pins = new Map(b.pins), helpers = map(b.helpers), helperPins = new Map(b.helperPins);
  const helper = privateLoader(helpers, helperPins);
  const computed = helper.load('tools/quake2-computed-imports.cjs');
  privateLoader(sources, pins).check();
  const resolution = computed.createResolution({sources, pins, manifest: b.manifest, manifestPin: b.manifestPin});
  const pkg = helper.load('tools/quake2-authenticated-package.cjs');
  const lock = sources.get('package-lock.json');
  if (!lock || sha(lock) !== b.packageIdentity.lockSha256) throw Error('PACKAGE_LOCK_IDENTITY');
  const archive = Buffer.from(b.archive, 'base64');
  if (sha(archive) !== b.packageIdentity.archiveSha256) throw Error('PACKAGE_ARCHIVE_IDENTITY');
  const authenticated = pkg.authenticate(lock, archive);
  const raster = sources.get('lib/raster-canvas.js');
  const packageConsumer = pkg.consumer({authenticated,
    sources: new Map([['lib/raster-canvas.js', raster]]),
    pins: new Map([['lib/raster-canvas.js', pins.get('lib/raster-canvas.js')]])});
  // READY is after independent authentication, before the original consumer.
  console.log(JSON.stringify({ready: true, pid: process.pid, privateMap: sources instanceof Map,
    sources: sources.size, manifestPin: b.manifestPin, packageIdentity: b.packageIdentity}));
  await new Promise((resolve, reject) => {
    let text = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => { text += chunk; if (text.length > 16) reject(Error('CONTROL_LIMIT')); });
    process.stdin.once('error', reject);
    process.stdin.once('end', () => text === 'consume\n' ? resolve() : reject(Error('CONSUMPTION_NOT_AUTHORIZED')));
  });
  let value;
  if (b.operation === 'region') {
    value = await resolution.exercise(() => resolution.load(computed.PARENTS.regionOverride));
  } else if (b.operation === 'media') {
    const file = computed.PARENTS.mediaName, text = resolution.bytes(file).toString();
    const matches = computed.nodes(text, n => n.type === 'FunctionDeclaration' && n.id.name === 'mod');
    if (matches.length !== 1) throw Error('ORIGINAL_FUNCTION_IDENTITY');
    const mod = vm.runInNewContext('(' + text.slice(matches[0].start, matches[0].end) + ')',
      {require: resolution.siteRequire('mediaName')}, {filename: file + ':mod'});
    const sniff = await resolution.exercise(() => mod('./media-sniff', 'mediaSniff'));
    if (typeof sniff.sniffBytes !== 'function') throw Error('ORIGINAL_MEDIA_CONSUMER');
    value = {originalFunction: 'mod', selectedConsumer: 'mediaSniff', sniffBytes: typeof sniff.sniffBytes};
  } else if (b.operation === 'raster') {
    const canvas = packageConsumer.load('lib/raster-canvas.js');
    const c = canvas.createCanvas(2, 1);
    const pixels = c.getContext('2d').createImageData(2, 1);
    pixels.data.set([12, 34, 56, 255, 78, 90, 123, 255]);
    c.getContext('2d').putImageData(pixels, 0, 0);
    const png = c.toBufferSync(), decoded = await canvas.loadImage(png);
    const actual = [...decoded.getContext('2d').getImageData(0, 0, 2, 1).data];
    if (actual.join() !== [...pixels.data].join()) throw Error('ORIGINAL_RASTER_ROUNDTRIP');
    value = {originalConsumer: 'lib/raster-canvas.js', pixels: actual, pngBytes: png.length};
  } else throw Error('FINITE_OPERATION_REQUIRED');
  resolution.check(); packageConsumer.check(); helper.check();
  console.log(JSON.stringify({consumed: true, value, imported: resolution.imported,
    resolutions: resolution.resolutions, packageImported: packageConsumer.imported}));
}

function childProgram() {
  return `const fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),path=require('node:path').posix,Module=require('node:module');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),LIMIT=${LIMIT};
const privateLoader=${privateLoader.toString()}; const consume=${consume.toString()};
const chunks=[];let size=0;const input=fs.createReadStream(null,{fd:3});
input.on('data',b=>{size+=b.length;if(size>LIMIT){input.destroy(Error('TRANSFER_LIMIT'))}else chunks.push(b)});
const fail=e=>{console.error(e.stack);process.exitCode=1;process.stdin.destroy()};input.once('error',fail);
input.once('end',async()=>{try{const bytes=Buffer.concat(chunks);if(sha(bytes)!==process.argv[1])throw Error('ENVELOPE_AUTHENTICATION');
const b=JSON.parse(bytes);if(process.version!==b.nodeVersion)throw Error('NODE_IDENTITY');await consume(b)}catch(e){fail(e)}});`;
}

function observe(child, timeoutMs) {
  const state = {pid: child.pid, close: null, stdoutEOF: false, stderrEOF: false, kill0Absent: false, procAbsent: false, stdout: '', stderr: ''};
  let failure, total = 0;
  const fail = e => { failure ||= e; child.kill('SIGKILL'); };
  const timer = setTimeout(() => fail(Error('INDEPENDENT_CHILD_DEADLINE')), timeoutMs);
  const done = new Promise(resolve => {
    child.once('error', e => {failure ||= e;});
    child.once('close', (code, signal) => {
      clearTimeout(timer); state.close = {code, signal};
      try {process.kill(child.pid, 0);} catch (e) {state.kill0Absent = e.code === 'ESRCH';}
      state.procAbsent = !fs.existsSync('/proc/' + child.pid);
      if (!state.stdoutEOF || !state.stderrEOF || !state.kill0Absent || !state.procAbsent) failure ||= Error('CHILD_CLOSURE_UNKNOWN');
      resolve({state, failure});
    });
  });
  for (const name of ['stdout', 'stderr']) {
    child[name].once('end', () => {state[name + 'EOF'] = true;});
    child[name].on('error', fail);
    child[name].on('data', chunk => {
      total += chunk.length;
      if (total > 131072) fail(Error('CHILD_OUTPUT_LIMIT'));
      else state[name] += chunk.toString();
    });
  }
  return {state, done, fail};
}

function createTransfer(input) {
  if (typeof input.guard !== 'function') throw Error('EXPLICIT_BYTE_GUARD_REQUIRED');
  input.guard(32768);
  // Retain the active byte Maps, but freeze the authenticated identities at
  // admission. Changing the caller's pin Map cannot bless later byte drift.
  const o = {...input, pins: new Map(input.pins), helperPins: new Map(input.helperPins),
    packageIdentity: {...input.packageIdentity}, node: {...input.node}};
  const guard = o.guard;
  let used = false;
  function check() {
    guard(0);
    privateLoader(o.sources, o.pins).check(); privateLoader(o.helpers, o.helperPins).check();
    if (o.sources.size > 256 || o.helpers.size !== 2) throw Error('TRANSFER_SOURCE_LIMIT');
    const expectedHelpers = ['tools/quake2-authenticated-package.cjs', 'tools/quake2-computed-imports.cjs'];
    if (expectedHelpers.some(f => !o.helpers.has(f))) throw Error('TRANSFER_HELPER_IDENTITY');
    if (sha(Buffer.from(JSON.stringify(o.manifest))) !== o.manifestPin) throw Error('MANIFEST_AUTHENTICATION');
    if (!Buffer.isBuffer(o.archive) || o.archive.length > 2000000 || sha(o.archive) !== o.packageIdentity.archiveSha256 ||
        sha(o.sources.get('package-lock.json')) !== o.packageIdentity.lockSha256) throw Error('PACKAGE_IDENTITY');
  }
  check();
  return {async run({runDirectory, operation, totalMs = 3000, signal, setup, onReady} = {}) {
    if (used) throw Error('TRANSFER_SCOPE_CLOSED'); used = true;
    if (!Number.isInteger(totalMs) || totalMs < 100 || totalMs > 30000) throw Error('FINITE_DEADLINE_REQUIRED');
    if (!['raster', 'media', 'region'].includes(operation)) throw Error('FINITE_OPERATION_REQUIRED');
    if (signal?.aborted) throw Error('CANCELLED_BEFORE_SETUP');
    check();
    // Hash the pinned engine without retaining its bytes or trusting PATH.
    guard(65536);
    const fd = fs.openSync(o.node.file, 'r'), chunk = Buffer.alloc(65536), hash = crypto.createHash('sha256');
    try {let n; while ((n = fs.readSync(fd, chunk, 0, chunk.length, null))) hash.update(chunk.subarray(0, n));} finally {fs.closeSync(fd);}
    if (hash.digest('hex') !== o.node.sha256) throw Error('NODE_IDENTITY');
    const rawBytes = [...o.sources.values(), ...o.helpers.values(), o.archive].reduce((n, b) => n + b.length, 0);
    if (rawBytes > 8000000) throw Error('TRANSFER_LIMIT');
    guard(rawBytes * 3 + 262144);
    const encode = map => [...map].map(([f, b]) => [f, b.toString('base64')]);
    const payload = Buffer.from(JSON.stringify({sources: encode(o.sources), pins: [...o.pins], helpers: encode(o.helpers), helperPins: [...o.helperPins],
      manifest: o.manifest, manifestPin: o.manifestPin, archive: o.archive.toString('base64'), packageIdentity: o.packageIdentity,
      nodeVersion: o.node.version, operation}));
    if (payload.length > LIMIT) throw Error('TRANSFER_LIMIT');
    const digest = sha(payload);
    let child, observer, setupError, ready = false, consumed = false, receipt, supervisionError;
    const stop = e => {setupError ||= e; observer?.fail(e);};
    const scopedCP = {...cp, spawn(...args) {
      if (child) throw Error('MULTIPLE_NATIVE_CHILDREN');
      child = cp.spawn(...args); observer = observe(child, totalMs + 5000);
      child.stdin.on('error', e => {if (e.code !== 'EPIPE') stop(e);});
      child.stdio[3].on('error', stop);
      let pending = '';
      child.stdout.on('data', b => {
        pending += b.toString();
        if (pending.length > 131072) return stop(Error('PROTOCOL_LIMIT'));
        let at;
        while ((at = pending.indexOf('\n')) >= 0) {
          const line = pending.slice(0, at); pending = pending.slice(at + 1);
          try {
            const event = JSON.parse(line);
            if (event.ready) {
              if (ready || event.pid !== child.pid || !event.privateMap || event.manifestPin !== o.manifestPin) throw Error('CHILD_READY_IDENTITY');
              ready = true; onReady?.(event);
              if (signal?.aborted || setupError) throw Error('CANCELLED_BEFORE_CONSUMER');
              check(); child.stdin.end('consume\n');
            } else if (event.consumed && ready && !consumed) consumed = true;
            else throw Error('CHILD_PROTOCOL');
          } catch (e) {stop(e);}
        }
      });
      try {
        setup?.(child);
        if (signal?.aborted) throw Error('CANCELLED_DURING_SETUP');
        check(); child.stdio[3].end(payload);
      } catch (e) {stop(e); child.stdio[3].destroy(); child.stdin.destroy();}
      return child;
    }};
    // This executes the recovered original supervisor and proc helpers, with
    // only its spawn seam rebound to install observers and transfer the Map.
    const native = privateLoader(o.sources, o.pins, {'node:child_process': scopedCP, child_process: scopedCP}).load('tools/native-supervise.cjs');
    const abort = () => stop(Error('CANCELLED_NATIVE_TRANSFER'));
    signal?.addEventListener('abort', abort, {once: true});
    try {
      if (signal?.aborted) throw Error('CANCELLED_BEFORE_SPAWN');
      const now = Date.now() / 1000;
      try {
        guard(131072);
        receipt = await native.supervise(runDirectory, [o.node.file, '-e', childProgram(), digest], {
          deadline: now + totalMs / 1000, cleanup_deadline: now + totalMs / 1000 + 3, grace: 0.1,
          level: 'pgid', stdio: ['pipe', 'pipe', 'pipe', 'pipe'], env: {NODE_OPTIONS: '', NODE_PATH: '', PATH: '/usr/bin:/bin'},
          disk: {path: '/home', minFreeBytes: 6000000000, pollMs: 100}});
      } catch (e) {supervisionError = e; receipt = e.receipt;}
      const observed = observer ? await observer.done : null;
      const result = {receipt, observation: observed?.state || null, ready, consumed};
      const error = setupError || supervisionError || observed?.failure ||
        (!receipt || native.exitStatus(receipt) !== 0 || !ready || !consumed ? Error('NATIVE_CONSUMER_FAILED') : null);
      if (error) {error.result = result; throw error;}
      check(); return result;
    } finally {signal?.removeEventListener('abort', abort);}
  }};
}

module.exports = {createTransfer, privateLoader, sha};
