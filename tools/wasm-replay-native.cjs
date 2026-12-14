'use strict';
// Maintained native extraction core. Shared by the local synchronous API and
// portable replay-only callers; no source serialization or checkout imports.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process'), crypto = require('node:crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function moduleFunctionFacts(bytes) {
  let p = 8;
  const u32 = () => {
    let r = 0, s = 0, b;
    do { b = bytes[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80);
    return r;
  };
  const name = () => { const n = u32(); const t = bytes.toString('utf8', p, p + n); p += n; return t; };
  const limits = () => { const f = bytes[p++]; u32(); if (f & 1) u32(); };
  let imports = 0, defined = 0;
  const exports = new Map();
  while (p < bytes.length) {
    const id = bytes[p++]; const size = u32(); const end = p + size;
    if (id === 2) {
      for (let n = u32(); n > 0; n--) {
        name(); name();
        const kind = bytes[p++];
        if (kind === 0) { u32(); imports++; }
        else if (kind === 1) { p++; limits(); }
        else if (kind === 2) limits();
        else if (kind === 3) p += 2;
        else if (kind === 4) { p++; u32(); }
        else throw Error(`unknown import kind ${kind}`);
      }
    } else if (id === 3) {
      defined = u32();
    } else if (id === 7) {
      for (let n = u32(); n > 0; n--) {
        const field = name(); const kind = bytes[p++]; const index = u32();
        if (kind === 0) exports.set(field, index);
      }
    }
    p = end;
  }
  return { imports, defined, exports };
}

// V8 uses the declaration name when a name section is present, for example
// JS:uop_fast-1618-turbofan. The trailing index remains the module index;
// declaration names can themselves contain hyphens and numbers.
function parseV8Jitdump(b) {
  const check = (v, m) => { if (!v) throw Error('V8 jitdump: ' + m); };
  check(b.length >= 40 && b.readUInt32LE(0) === 0x4a695444, 'invalid header');
  let at = b.readUInt32LE(8), out = 0;
  check(at >= 40 && at <= b.length, 'invalid header size');
  const chunks = [], segments = [], seen = new Set();
  while (at < b.length) {
    check(at + 16 <= b.length, 'truncated record header');
    const id = b.readUInt32LE(at), size = b.readUInt32LE(at + 4), end = at + size;
    check(size >= 16 && end <= b.length, 'truncated/invalid record');
    if (id === 0) {
      check(size >= 57, 'truncated code record');
      const codeSize = Number(b.readBigUInt64LE(at + 40)), nameAt = at + 56;
      const nul = b.indexOf(0, nameAt);
      check(nul >= nameAt && nul < end && Number.isSafeInteger(codeSize) && nul + 1 + codeSize === end, 'invalid code/name extent');
      const name = b.toString('latin1', nameAt, nul);
      const plain = /^JS:wasm-function\[(\d+)\](?:-(\d+)-(?:turbofan|liftoff))?$/.exec(name);
      const named = !name.startsWith('JS:wasm-function[') && /^JS:.+-(\d+)-(?:turbofan|liftoff)$/.exec(name);
      if (plain || named) {
        check(!name.endsWith('-liftoff'), 'Liftoff code is not TurboFan evidence');
        check(!plain || plain[2] === undefined || plain[1] === plain[2], 'conflicting function indices');
        const index = Number((plain || named)[1]);
        check(Number.isSafeInteger(index) && index >= 0 && !seen.has(index), 'invalid/duplicate function index');
        seen.add(index); chunks.push(b.subarray(nul + 1, end));
        segments.push([index, out, out + codeSize]); out += codeSize;
      }
    }
    at = end;
  }
  validateSegments(segments, out);
  return { code: Buffer.concat(chunks), segments };
}

function validateSegments(segments, byteLength) {
  if (!Array.isArray(segments) || !segments.length) throw Error('no native function segments');
  const seen = new Set();
  for (const s of segments) {
    if (!Array.isArray(s) || s.length !== 3 || !s.every(Number.isSafeInteger) ||
        s[0] < 0 || seen.has(s[0]) || s[1] < 0 || s[2] <= s[1] || s[2] > byteLength) {
      throw Error('invalid/duplicate native function segment or code extent');
    }
    seen.add(s[0]);
  }
  return segments;
}

function smScript(wasmPath, tier, outBin) {
  const script = `
const bytes = os.file.readFile(${JSON.stringify(wasmPath)}, 'binary');
const mod = new WebAssembly.Module(bytes);
const c = wasmExtractCode(mod, ${JSON.stringify(tier)});
if (!c) { print('ERR no code for tier ${tier}'); quit(1); }
const segs = c.segments.filter(s => s.funcIndex !== undefined);
// The segment offsets are not always offsets into c.code: an x64 shell
// (SpiderMonkey 157) puts 64 bytes in front, so every function read 64 bytes
// early -- the previous function's tail on top, this one's last 64 bytes cut.
// Nothing in the result reports that base, but every normal entry opens with
// the same prologue, so pick the skew at which the most entries agree.
let skew = 0, best = -1;
for (let k = 0; k <= 512; k += 4) {
  const seen = new Map();
  for (const s of segs.slice(0, 400)) {
    const at = s.funcBodyBegin + k;
    const key = c.code[at] | (c.code[at + 1] << 8) | (c.code[at + 2] << 16) | (c.code[at + 3] << 24);
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  const mode = Math.max(...seen.values());
  if (mode > best) { best = mode; skew = k; }
}
os.file.writeTypedArrayToFile(${JSON.stringify(outBin)}, c.code);
print('JSON' + JSON.stringify(segs.map(s =>
  [s.funcIndex, s.funcBodyBegin + skew, s.funcBodyEnd + skew])));
`;
  return script;
}

// Drain both pipes independently. Counts include discarded bytes; retained
// prefixes are raw bytes, never UTF-8 round trips. EOF is an observed 'end',
// exit is an observed 'exit', and close is a separate child-process event.
async function command(exe, args, {cwd, timeoutMs = 15000, captureLimit = 1 << 20, cancelFile} = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 15000 ||
      !Number.isInteger(captureLimit) || captureLimit < 1 || captureLimit > (4 << 20)) throw Error('invalid native command bounds');
  const record = {exe, args, pid:null, startToken:null, exit:null, signal:null,
    exitObserved:false, closeObserved:false, spawnError:null, termination:null,
    stdout:{bytes:0, base64:'', truncated:false, eof:false},
    stderr:{bytes:0, base64:'', truncated:false, eof:false},
    custody:{method:process.platform === 'linux'
      ? 'sampled Linux ancestry/process group; no complete fork census'
      : 'direct child handle only; no descendant census', tracked:[], survivors:[]}};
  const streams = {};
  const table = () => {
    const rows = new Map();
    if (process.platform !== 'linux') return rows;
    for (const n of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(n)) continue;
      try {
        const s = fs.readFileSync('/proc/'+n+'/stat','utf8');
        const f = s.slice(s.lastIndexOf(')')+2).split(/\s+/);
        rows.set(Number(n), {state:f[0], parent:Number(f[1]), group:Number(f[2]), token:f[19]});
      } catch {}
    }
    return rows;
  };
  const child = cp.spawn(exe, args, {cwd, detached:true, stdio:['ignore','pipe','pipe']});
  record.pid = child.pid ?? null;
  const known = new Map();
  let rows = table();
  if (rows.has(child.pid)) {
    record.startToken = rows.get(child.pid).token;
    known.set(child.pid, record.startToken);
  }
  const survivors = () => {
    rows = table();
    const anchored = [...known].some(([pid, token]) => rows.get(pid)?.token === token && rows.get(pid).group === child.pid);
    for (const [pid,r] of rows) {
      if (known.has(pid)) continue;
      if ((anchored && r.group === child.pid) || known.get(r.parent) === rows.get(r.parent)?.token && rows.has(r.parent)) known.set(pid,r.token);
    }
    return [...known].filter(([pid,t]) => rows.get(pid)?.token === t && !['Z','X'].includes(rows.get(pid).state)).map(([pid])=>pid);
  };
  const kill = () => {
    for (const pid of survivors()) {
      try { process.kill(pid, 'SIGKILL'); } catch(e) { if(e.code !== 'ESRCH') record.killError = e.message; }
    }
    // On non-Linux hosts there is no /proc identity census. The direct ChildProcess
    // handle remains valid until exit; report that weaker custody explicitly.
    if (process.platform !== 'linux' && !record.exitObserved) child.kill('SIGKILL');
  };
  const stop = reason => { record.termination ??= reason; kill(); };
  for (const key of ['stdout','stderr']) {
    const chunks = []; streams[key] = chunks;
    child[key].on('data', b => {
      const r = record[key], remaining = Math.max(0,captureLimit-r.bytes);
      if (remaining) chunks.push(b.subarray(0,remaining));
      r.bytes += b.length; r.truncated = r.bytes > captureLimit;
    });
    child[key].on('end', () => { record[key].eof = true; });
  }
  let resolveClosed;
  const closed = new Promise(resolve => { resolveClosed = resolve; });
  child.on('error', e => { record.spawnError = {code:e.code ?? null, message:e.message}; });
  child.on('exit', (code,signal) => {
    Object.assign(record,{exit:code,signal,exitObserved:true});
    if (survivors().length) stop('descendants after exit');
  });
  child.on('close', () => { record.closeObserved = true; resolveClosed(); });
  const began = Date.now(), deadline = began+timeoutMs, cleanup = deadline+2000;
  Object.assign(record,{startedAt:new Date(began).toISOString(),deadline,cleanupDeadline:cleanup,captureLimit});
  const incoming = sig => stop('cancel signal '+sig);
  const signals = ['SIGTERM','SIGINT','SIGHUP'];
  for (const s of signals) process.on(s,incoming);
  const poll = setInterval(() => {
    survivors();
    if (cancelFile && fs.existsSync(cancelFile)) stop('cancel file');
    if (Date.now() >= deadline && !record.closeObserved) stop('timeout');
  },20);
  const hard = setTimeout(() => {
    stop('cleanup deadline');
    child.stdout.destroy(); child.stderr.destroy(); resolveClosed();
  },Math.max(1,cleanup-Date.now()));
  try {
    await closed;
    kill();
    while (survivors().length && Date.now() < cleanup) await new Promise(r=>setTimeout(r,10));
  } finally {
    clearInterval(poll); clearTimeout(hard);
    for (const s of signals) process.removeListener(s,incoming);
    for (const key of ['stdout','stderr']) record[key].base64 = Buffer.concat(streams[key]).toString('base64');
    record.custody.tracked = [...known].map(([pid,startToken])=>({pid,startToken}));
    record.custody.survivors = survivors();
    record.custody.final = [...known].map(([pid,startToken])=>({pid,startToken,
      sameIdentity:rows.get(pid)?.token === startToken,state:rows.get(pid)?.state ?? null}));
    record.elapsedMs = Date.now()-began;
  }
  if (record.spawnError || record.exit !== 0 || record.signal || record.termination ||
      !record.exitObserved || !record.closeObserved || !record.stdout.eof || !record.stderr.eof ||
      (process.platform === 'linux' && record.pid !== null && record.startToken === null) ||
      record.custody.survivors.length || record.stdout.truncated || record.stderr.truncated) {
    const e = Error('native child failed: '+(record.termination || record.spawnError?.message || record.signal || record.exit));
    e.child = record; throw e;
  }
  return record;
}

async function capture(engine, exe, input, output, tier, options = {}) {
  const info = {engine,tier,input:path.resolve(input),output:path.resolve(output),
    moduleSHA256:null,consumedModuleSHA256:null,inputPostSHA256:null,child:null};
  let dir, failure, segments, journalDir, journalPath, journalWritten = false;
  // An early observation is deliberately NOT a qualification receipt. Reserve
  // an exclusive attempt before launching the engine; link a complete bounded
  // file atomically so concurrent callers cannot replace retained evidence.
  const persistStage = error => {
    if (!journalDir || journalWritten) return;
    const bytes = Buffer.from(JSON.stringify({schema:1,phase:'engine-observation',qualified:false,
      error:error?.message ?? null,capture:info}));
    if (bytes.length > (12 << 20)) throw Error('native stage journal exceeds bound');
    const pending = path.join(journalDir,'observation.json');
    fs.writeFileSync(pending,bytes,{flag:'wx',mode:0o600});
    fs.linkSync(pending,journalPath);
    journalWritten = true;
  };
  try {
    if (options.stageJournalPath !== undefined) {
      if (typeof options.stageJournalPath !== 'string' || !options.stageJournalPath) throw Error('invalid stage journal path');
      journalPath = path.resolve(options.stageJournalPath);
      if ([info.input,info.output].includes(journalPath)) throw Error('stage journal overlaps input/output');
      if (fs.existsSync(journalPath)) throw Error('native stage journal already exists');
      const reservation = journalPath+'.pending';
      fs.mkdirSync(reservation,{mode:0o700});
      journalDir = reservation;
    }
    if (engine !== 'v8' && engine !== 'sm') throw Error('invalid native engine');
    if (engine === 'v8' ? tier !== 'turbofan' : !['ion','baseline'].includes(tier)) throw Error('invalid native tier');
    // Resolve against the caller's cwd before constructing any temporary script.
    info.input = fs.realpathSync(info.input);
    if (exe.includes(path.sep)) exe = path.resolve(exe);
    const bytes = fs.readFileSync(info.input);
    info.moduleSHA256 = sha(bytes);
    if (options.expectedModuleSHA256 && options.expectedModuleSHA256 !== info.moduleSHA256) throw Error('module SHA-256 mismatch');
    if (bytes.subarray(0,8).toString('hex') !== '0061736d01000000') throw Error('invalid WASM magic/version');
    const facts = moduleFunctionFacts(bytes);
    info.moduleFacts = {imports:facts.imports,defined:facts.defined,exports:[...facts.exports]};
    dir = fs.mkdtempSync(path.join(os.tmpdir(),'wasm-native-'));
    const wasm = path.join(dir,'input.wasm'), bin = path.join(dir,'native.bin'), script = path.join(dir,'compile.js');
    // The engine consumes this private, pinned byte copy. Verify it and the
    // caller input again after exit, even when the child/parser failed.
    fs.writeFileSync(wasm,bytes,{mode:0o400});
    info.consumedModuleSHA256 = sha(fs.readFileSync(wasm));
    const source = engine === 'v8'
      ? `new WebAssembly.Module(readbuffer(${JSON.stringify(wasm)}));\n`
      : smScript(wasm,tier,bin);
    fs.writeFileSync(script,source);
    const args = engine === 'v8' ? ['--perf-prof','--no-liftoff','--no-wasm-lazy-compilation',script]
      : [`--wasm-compiler=${tier}`,script];
    let stageFailure;
    try {
      info.child = await command(exe,args,{...options,cwd:dir,
        cancelFile:options.cancelFile ? path.resolve(options.cancelFile) : undefined});
      let code;
      if (engine === 'v8') {
        const dumps = fs.readdirSync(dir).filter(f=>/^jit-\d+\.dump$/.test(f));
        if (dumps.length !== 1) throw Error('d8 wrote no unique jitdump (--perf-prof)');
        const parsed = parseV8Jitdump(fs.readFileSync(path.join(dir,dumps[0])));
        code = parsed.code; segments = parsed.segments;
      } else {
        const lines = Buffer.from(info.child.stdout.base64,'base64').toString('utf8').split('\n').filter(l=>l.startsWith('JSON'));
        if (lines.length !== 1) throw Error('the shell produced no unique segment table');
        code = fs.readFileSync(bin);
        segments = validateSegments(JSON.parse(lines[0].slice(4)),code.length);
      }
      info.segments = segments;
      info.codeBytes = code.length; info.codeSHA256 = sha(code);
      if (segments.some(s=>s[0] < facts.imports || s[0] >= facts.imports+facts.defined)) throw Error('native function index outside module');
      // Publication happens only after the post-input checks below.
      fs.writeFileSync(bin,code);
    } catch (e) {
      info.child ??= e.child ?? null;
      stageFailure = e;
    } finally {
      // Persist closed-engine diagnostics and any parsed code facts BEFORE
      // post-read checks, publication, or caller assertions can fail.
      try { persistStage(stageFailure); }
      catch (e) { info.stageJournalError = e.message; stageFailure ??= e; }
      // Check both paths even if one disappeared. A post-check failure must
      // reject publication without hiding an earlier engine/parser failure.
      for (const [file,field,errorField] of [
        [wasm,'consumedModulePostSHA256','consumedModulePostError'],
        [info.input,'inputPostSHA256','inputPostError'],
      ]) {
        try { info[field] = sha(fs.readFileSync(file)); }
        catch (e) {
          info[errorField] = {code:e.code ?? null,message:e.message};
          stageFailure ??= Error('post-input check failed: '+e.message);
        }
      }
    }
    if (stageFailure) throw stageFailure;
    if (info.moduleSHA256 !== info.inputPostSHA256 || info.moduleSHA256 !== info.consumedModulePostSHA256) throw Error('module changed during extraction');
    fs.writeFileSync(info.output,fs.readFileSync(bin));
  } catch(e) {
    info.child ??= e.child ?? null;
    failure = e;
  } finally {
    try { persistStage(failure); }
    catch(e) { info.stageJournalError = e.message; failure ??= e; }
    if (journalDir) try { fs.rmSync(journalDir,{recursive:true}); }
    catch(e) { info.stageJournalCleanupError = e.message; failure ??= e; }
    if (dir) try { fs.rmSync(dir,{recursive:true,force:true}); }
    catch(e) { info.cleanupError = e.message; failure ??= e; }
  }
  if (failure) { failure.capture = info; throw failure; }
  return {segments,capture:info};
}

// Sync compatibility facade. The maintained async helper drains and joins its
// actual engine child; this outer subprocess only transports its JSON result.
function syncCapture(engine,exe,input,output,tier,options) {
  const request = {engine,exe,input:path.resolve(input),output:path.resolve(output),tier,options};
  const r = cp.spawnSync(process.execPath,[__filename,'--capture',JSON.stringify(request)],
    {encoding:'utf8',timeout:19500,maxBuffer:16 << 20});
  let result;
  try { result = JSON.parse(r.stdout); } catch {
    const e = Error('native extraction helper did not return a receipt');
    e.capture = {...request,child:null,helper:{exit:r.status,signal:r.signal,error:r.error?.message ?? null,
      stdoutBase64:Buffer.from(r.stdout || '').toString('base64'),stderrBase64:Buffer.from(r.stderr || '').toString('base64'),
      eof:null}};
    throw e;
  }
  if (!result.ok || r.status !== 0 || r.signal || r.error) {
    const e = Error(result.error || 'native extraction helper failed'); e.capture = result.capture; throw e;
  }
  Object.defineProperty(result.segments,'capture',{value:result.capture});
  return result.segments;
}
function extract(exe,input,tier,output,options) { return syncCapture('sm',exe,input,output,tier,options); }
function extractV8(exe,input,output,options) { return syncCapture('v8',exe,input,output,'turbofan',options); }
module.exports = {extract,extractV8,capture,command,parseV8Jitdump,moduleFunctionFacts};
if (require.main === module) {
  const r = JSON.parse(process.argv[3]);
  capture(r.engine,r.exe,r.input,r.output,r.tier,r.options).then(
    result=>process.stdout.write(JSON.stringify({ok:true,...result})),
    e=>{ process.stdout.write(JSON.stringify({ok:false,error:e.message,capture:e.capture})); process.exitCode=1; });
}
