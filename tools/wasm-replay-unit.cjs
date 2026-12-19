#!/usr/bin/env node
'use strict';
// One finite RPC: node tools/wasm-replay-unit.cjs run CONFIG.json
// CONFIG schema is documented in docs/re-notes/bounded-warp-replay-units-5556-20261214.md.
// Linux only. No shell, retry, daemon, relaxed replay or fallback custody mode.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process'), crypto = require('node:crypto');
const {performance} = require('node:perf_hooks');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const fail = s => { throw Error(s); };
const exact = (o, keys, label) => {
  if (!o || Array.isArray(o) || typeof o !== 'object' || Object.keys(o).sort().join() !== keys.slice().sort().join()) fail('schema: ' + label);
};
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
const hash = h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h);
const vector = a => Array.isArray(a) && a.length <= 32 && a.every(s => typeof s === 'string' && s.length <= 4096 && !s.includes('\0'));
function identity(pid) {
  const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const f = s.slice(s.lastIndexOf(')') + 2).split(/\s+/);
  return {pid, start: f[19], state: f[0]};
}
function alive(who) {
  try { const now = identity(who.pid); return now.start === who.start && !['Z','X'].includes(now.state); } catch { return false; }
}
function config(c) {
  exact(c, ['schema','unitID','engine','module','warp','wasnap','fixed','warmup','repeats','runtimeMs','apiEnvelopeMs','deadlineMs','receipt'], 'unit');
  if (c.schema !== 1 || !/^[A-Za-z0-9_-]{1,80}$/.test(c.unitID)) fail('schema: unitID/version');
  exact(c.engine, ['kind','path','sha256','args','versionArgs','version'], 'engine');
  if (!['node','d8','sm'].includes(c.engine.kind) || !vector(c.engine.args) || !vector(c.engine.versionArgs) ||
      typeof c.engine.version !== 'string' || !c.engine.version || c.engine.version.length > 4096) fail('schema: engine');
  for (const f of [c.engine,c.module,c.warp,c.wasnap]) {
    if (f !== c.engine) exact(f, ['path','sha256'], 'file');
    if (!path.isAbsolute(f.path || '') || !hash(f.sha256)) fail('schema: path/hash');
  }
  exact(c.fixed, ['counts','runCalls','firstMark','lastMark','hash'], 'fixed');
  exact(c.fixed.counts, ['xcalls','icalls','mem','memBytes','insts'], 'counts');
  if (!Object.values(c.fixed.counts).every(n => integer(n,0,1e12)) || !integer(c.fixed.runCalls,1,1e9) ||
      !integer(c.fixed.firstMark,0,0xffffffff) || !integer(c.fixed.lastMark,c.fixed.firstMark,0xffffffff) ||
      !Array.isArray(c.fixed.hash) || c.fixed.hash.length !== 2 || !c.fixed.hash.every(n => integer(n,0,0xffffffff))) fail('schema: fixed');
  if (!integer(c.warmup,0,1) || !integer(c.repeats,1,3) || !integer(c.runtimeMs,1100,20000) ||
      !integer(c.apiEnvelopeMs,c.runtimeMs+3000,30000) || !integer(c.deadlineMs,1,Number.MAX_SAFE_INTEGER) ||
      !path.isAbsolute(c.receipt || '')) fail('schema: explicit finite budget/receipt');
  return c;
}
// This grammar is shared by publication and aggregation; stderr is never input.
function counter(raw) {
  if(typeof raw!=='string' || Buffer.byteLength(raw)>128) fail('CPU counter protocol: size/type');
  const m=/^REPLAY-CPU ((?:0|[1-9]\d{0,7})\.\d{2}) ((?:0|[1-9]\d{0,7})\.\d{2}) 0\n$/.exec(raw);
  if(!m || m[0]!==raw) fail('CPU counter protocol: canonical single successful counter required');
  return {userMs:Math.round(Number(m[1])*1000),systemMs:Math.round(Number(m[2])*1000)};
}
function same(a,b) { return JSON.stringify(a) === JSON.stringify(b); }
// Companion verification is intentionally limited to raw module-only WASNAP.
// Compressed/session snapshots need their established reader, not a weaker one.
function snapshot(bytes) {
  if(bytes.length<44 || bytes.toString('ascii',0,4)!=='WSNP' || bytes.readUInt32LE(4)!==1) fail('WASNAP header');
  let p=8; const digests=[],tags=[];
  const take=n=>{if(!integer(n,0,bytes.length-p))fail('WASNAP truncated');const at=p;p+=n;return at;};
  while(bytes.toString('ascii',p,p+4)!=='WEND') {
    const at=take(8), tag=bytes.toString('ascii',at,at+4), id=bytes.readUInt32LE(at+4);
    if(!['META','MEMM','GLOB'].includes(tag)||tags.includes(tag)||id!==0)fail('WASNAP module-only schema');
    tags.push(tag);
    const head=take(20);
    if(bytes[head]!==0 || bytes.readUInt32LE(head+8)!==0 || bytes.readUInt32LE(head+16)!==0)fail('WASNAP raw chunks required');
    const size=bytes.readUInt32LE(head+4);
    if(size!==bytes.readUInt32LE(head+12))fail('WASNAP length');
    const digest=bytes.subarray(take(32),p), raw=bytes.subarray(take(size),p);
    if(sha(raw)!==digest.toString('hex'))fail('WASNAP chunk checksum');
    digests.push(digest);
  }
  if(bytes.length-p!==36 || tags.sort().join()!=='GLOB,MEMM,META' || sha(Buffer.concat(digests))!==bytes.subarray(p+4).toString('hex'))fail('WASNAP trailer/schema/checksum');
}
function row(r, c) {
  exact(r, ['schema','unitID','ordinal','phase','result'], 'engine row');
  const n = r.ordinal, x = r.result;
  if (r.schema !== 1 || r.unitID !== c.unitID || !integer(n,0,c.warmup+c.repeats-1) ||
      r.phase !== (n < c.warmup ? 'warmup' : 'measured')) fail('engine row identity/ordinal');
  exact(x, ['ok','hash','windowMs','totalMs','marks','firstMark','lastMark','counts','hashMode','looseMismatches','settings','flushed','runMs','runImportMs','pureMs','runCalls'], 'replay result');
  exact(x.hash, ['recorded','replayed','ok'], 'full hash');
  if (x.ok !== true || x.hash.ok !== true || x.hashMode !== 'full' || x.flushed !== false ||
      !same(x.settings,[]) || !same(x.looseMismatches,{}) || !same(x.hash.recorded,c.fixed.hash) ||
      !same(x.hash.replayed,c.fixed.hash) || !same(x.counts,c.fixed.counts) || x.runCalls !== c.fixed.runCalls ||
      x.firstMark !== c.fixed.firstMark || x.lastMark !== c.fixed.lastMark || !integer(x.marks,2,1e9)) fail('fixed work/state mismatch');
  for (const k of ['windowMs','totalMs','runMs','runImportMs','pureMs']) if (!Number.isFinite(x[k]) || x[k] < 0) fail('invalid timing');
  return r;
}
function script(c) {
  const lib = ['wasm-sigs.js','log-format.js','replay-core.js'].map(n =>
    fs.readFileSync(path.join(__dirname,'wasm-replay',n),'utf8').replace(/^if \(typeof module.*$/m,'')).join('\n');
  const read = {node: 'new Uint8Array(require("node:fs").readFileSync(p))', d8: 'new Uint8Array(readbuffer(p))', sm: 'os.file.readFile(p,"binary")'}[c.engine.kind];
  return lib + `\nfunction unitRead(p){return ${read};}\n` +
    `var unitBytes=unitRead(${JSON.stringify(c.module.path)}), unitLog=unitRead(${JSON.stringify(c.warp.path)});\n` +
    `for(var unitN=0;unitN<${c.warmup+c.repeats};unitN++){\n` +
    `var unitResult=WarpReplay.run({wasm:unitBytes,log:new Uint32Array(unitLog.buffer,unitLog.byteOffset,unitLog.byteLength/4),hash:'full',now:function(){return performance.now();}});\n` +
    `var unitLine='REPLAY-UNIT '+JSON.stringify({schema:1,unitID:${JSON.stringify(c.unitID)},ordinal:unitN,phase:unitN<${c.warmup}?'warmup':'measured',result:unitResult});\n` +
    (c.engine.kind === 'node' ? 'console.log(unitLine);' : 'print(unitLine);') + '\n}\n';
}
// Runs as PID 1 in an owned PID namespace. Exiting kills all its members,
// including fast forks/setsid descendants that a sampled process table misses.
// /proc remains the host view, allowing a PID+start-token driver race check.
function guard(parent, deadline, command) {
  if (!alive(parent) || Date.now() >= deadline) return process.exit(125);
  const child = cp.spawn(command[0], command.slice(1), {stdio:'inherit'});
  const timer = setInterval(() => {
    if (!alive(parent) || Date.now() >= deadline) process.exit(125);
  }, 10);
  child.on('error', () => process.exit(126));
  child.on('exit', (code, signal) => { clearInterval(timer); process.exit(signal ? 127 : code ?? 126); });
}
async function run(input) {
  // The monotonic budget starts before validation, hashing, version or startup.
  const start = performance.now(), startedAt = Date.now();
  let c, dir, active, cancelled = null, overflow = false;
  const observations = [];
  const stop = sig => { cancelled ??= sig; if (active) active.kill('SIGKILL'); };
  const signals = ['SIGTERM','SIGINT','SIGHUP'];
  const handlers=signals.map(s=>()=>stop(s));
  signals.forEach((s,i) => process.on(s,handlers[i]));
  try {
    c = config(input);
    if (process.platform !== 'linux') fail('Linux PID namespace required');
    // Reserve cleanup INSIDE the <=20 s runtime and leave API transport slack.
    const totalEnd = Math.min(startedAt + c.runtimeMs - 1000, c.deadlineMs - 2000);
    const remaining = () => Math.min(totalEnd-Date.now(), c.runtimeMs-1000-(performance.now()-start));
    const check = () => { if (cancelled || remaining() <= 0) fail(cancelled ? 'cancelled: '+cancelled : 'deadline'); };
    if (c.deadlineMs > startedAt+c.apiEnvelopeMs || remaining() < 50) fail('deadline outside API envelope or expired');
    if (fs.existsSync(c.receipt)) fail('receipt exists; no retry/overwrite');
    const parent = identity(process.pid);
    dir = fs.mkdtempSync(path.join(os.tmpdir(),'wasm-replay-unit-'));
    async function file(f) {
      check(); const h=crypto.createHash('sha256'); let size=0;
      for await (const chunk of fs.createReadStream(f.path)) { size+=chunk.length; if(size>256*1024*1024) fail('input size bound'); h.update(chunk); check(); }
      if(h.digest('hex')!==f.sha256) fail('SHA256 mismatch: '+f.path);
    }
    for (const f of [c.engine,c.module,c.warp,c.wasnap]) await file(f);
    const fd=fs.openSync(c.engine.path,'r'), magic=Buffer.alloc(4);
    try { fs.readSync(fd,magic,0,4,0); } finally { fs.closeSync(fd); }
    if(magic.toString('hex')!=='7f454c46') fail('actual ELF engine required');
    // WASNAP is an authenticated companion artifact; execution restores the
    // WARP's embedded SNAP. No claim of CLI/session restore or equivalence.
    const warp=fs.readFileSync(c.warp.path);
    if(warp.length<32 || warp.length%4 || warp.readUInt32LE(0)!==0x50524157 || warp.readUInt32LE(4)>3 || warp.readUInt32LE(4)<1) fail('WARP header');
    const snap=fs.readFileSync(c.wasnap.path);
    snapshot(snap);
    check();
    async function command(argv, cpu) {
      check();
      // New namespace and new engine for each invocation, all within ONE budget.
      // Exclusive mode-0600 file in a mode-0700 per-run directory. Only GNU
      // time receives its path; engine stdout/stderr never supply timer bytes.
      // GNU time may inherit its file descriptor: this separates channels,
      // not arbitrary engine filesystem access.
      const timerPath=cpu?path.join(dir,'cpu-'+crypto.randomUUID()):null;
      let timerIdentity=null;
      if(cpu){const f=fs.openSync(timerPath,'wx',0o600);try{const st=fs.fstatSync(f);timerIdentity={dev:st.dev,ino:st.ino};}finally{fs.closeSync(f);}}
      const args=['--pdeathsig','KILL','--','unshare','--user','--map-root-user','--pid','--fork','--kill-child=SIGKILL','--',
        process.execPath,__filename,'--guard',JSON.stringify(parent),String(totalEnd),JSON.stringify(cpu ? ['/usr/bin/time','-o',timerPath,'-f','REPLAY-CPU %U %S %x','--',...argv] : argv)];
      let out='',err='',status=null,spawnError=null;
      const streams={out:[],err:[]},received={out:0,err:0},retained={out:0,err:0};
      const retainLimit=256*1024;
      const observation={phase:cpu?'execution':'version',argv,stdout:'',stderr:'',closure:null,spawnError:null,overflow:false,streams:null,timer:null};
      observations.push(observation);
      const child=cp.spawn('setpriv',args,{stdio:['ignore','pipe','pipe'],env:{...process.env,LC_ALL:'C'}}); active=child;
      const startedIdentity=child.pid ? identity(child.pid) : null;
      const timer=setTimeout(()=>{cancelled ??= 'deadline'; child.kill('SIGKILL');},Math.max(1,remaining()));
      const collect=(which,b)=>{
        // Preserve the entire crossing chunk (5572), up to a separate honest
        // retention cap. Count all bytes observed through EOF, including excess.
        received[which]+=b.length;
        const keep=b.subarray(0,Math.max(0,retainLimit-retained[which]));
        streams[which].push(keep);retained[which]+=keep.length;
        if(received.out+received.err>65536){overflow=true;child.kill('SIGKILL');}
      };
      child.stdout.on('data',b=>collect('out',b)); child.stderr.on('data',b=>collect('err',b));
      const closure=await new Promise(resolve=>{
        child.on('error',e=>{spawnError=e.message;});
        child.on('exit',(code,signal)=>{status={code,signal};});
        child.on('close',()=>resolve({exit:status,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));
        // Cleanup is separately bounded inside the declared absolute deadline.
        const hard=setTimeout(()=>{child.kill('SIGKILL');child.stdout.destroy();child.stderr.destroy();resolve(null);},Math.max(1,Math.min(c.deadlineMs-Date.now()-250,remaining()+750)));
        child.once('close',()=>clearTimeout(hard));
      });
      clearTimeout(timer); active=null;
      out=Buffer.concat(streams.out).toString();err=Buffer.concat(streams.err).toString();
      const streamInfo=Object.fromEntries(['out','err'].map(k=>[k,{receivedBytes:received[k],retainedBytes:retained[k],truncated:received[k]!==retained[k],base64:Buffer.concat(streams[k]).toString('base64')}]));
      let timerRecord=null;
      if(cpu){
        try{
          const f=fs.openSync(timerPath,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
          try{
            const st=fs.fstatSync(f),bytes=Buffer.alloc(129),n=fs.readSync(f,bytes,0,129,0);
            timerRecord={channel:'private-exclusive-file-v1',sameFile:st.isFile()&&st.nlink===1&&st.dev===timerIdentity.dev&&st.ino===timerIdentity.ino,
              bytes:st.size,overflow:st.size>128,raw:bytes.subarray(0,n).toString('utf8')};
          }finally{fs.closeSync(f);}
        }catch(e){timerRecord={channel:'private-exclusive-file-v1',error:e.code};}
      }
      Object.assign(observation,{streams:streamInfo,timer:timerRecord,stdout:out,stderr:err,closure,spawnError,overflow});
      if(!closure || !closure.stdoutEOF || !closure.stderrEOF || !status || status.code!==0 || status.signal || spawnError || overflow || cancelled) fail('unit command failed/closure unknown: '+JSON.stringify({closure,spawnError,overflow,cancelled,err}));
      if(startedIdentity && alive(startedIdentity)) fail('namespace launcher still alive');
      check();
      return {out,err,timer:timerRecord,closure:{...closure,launcher:startedIdentity,launcherAbsent:true,descendants:'kernel PID namespace teardown',parentDeath:'setpriv KILL + unshare kill-child + init parent identity guard'}};
    }
    const version=await command([c.engine.path,...c.engine.versionArgs],false);
    if(version.out.trim()!==c.engine.version || version.err.trim()) fail('engine version mismatch');
    const js=path.join(dir,'unit.js'); fs.writeFileSync(js,script(c)); check();
    const execution=await command([c.engine.path,...c.engine.args,js],true);
    const lines=execution.out.trim().split('\n');
    if(lines.length!==c.warmup+c.repeats || lines.some(l=>!l.startsWith('REPLAY-UNIT '))) fail('short/extra engine output');
    const rows=lines.map((l,i)=>{const r=row(JSON.parse(l.slice(12)),c);if(r.ordinal!==i)fail('row order/duplicate');return r;});
    const timer=execution.timer;
    if(!timer || timer.error || !timer.sameFile || timer.overflow) fail('CPU counter protocol: private file missing/replaced/oversize');
    const cpu=counter(timer.raw);
    // Detect ordinary input mutation during startup/execution before accepting.
    for(const f of [c.engine,c.module,c.warp,c.wasnap]) await file(f);
    check();
    const receipt={schema:2,status:'complete',unitID:c.unitID,engine:c.engine,module:c.module,warp:c.warp,wasnap:c.wasnap,fixed:c.fixed,
      warmup:c.warmup,repeats:c.repeats,rows,observations,cpu:{...cpu,channel:timer.channel,raw:timer.raw,resolutionMs:10,
        scope:'whole engine process and waited descendants: startup, read, parse, compile, restore, warmup, measured work, full checks; not isolated measured-work CPU',
        parseCompileRuns:c.warmup+c.repeats,warmupRuns:c.warmup,measuredRuns:c.repeats},
      startedAt,finishedAt:Date.now(),elapsedMs:performance.now()-start,runtimeMs:c.runtimeMs,apiEnvelopeMs:c.apiEnvelopeMs,deadlineMs:c.deadlineMs,
      closure:{version:version.closure,execution:execution.closure}};
    // Same-directory exclusive publication: no partial receipt or overwrite.
    const encoded=JSON.stringify(receipt)+'\n';
    if(Buffer.byteLength(encoded)>256*1024)fail('receipt size bound');
    const pending=c.receipt+'.'+crypto.randomUUID()+'.pending';
    try {const f=fs.openSync(pending,'wx',0o600);try{fs.writeFileSync(f,encoded);fs.fsyncSync(f);}finally{fs.closeSync(f);}check();fs.linkSync(pending,c.receipt);}
    finally{fs.rmSync(pending,{force:true});}
    return receipt;
  } catch (e) {
    // Keep streams separate for every rejection, including row/schema/version
    // errors after a successful process exit. Never turn observations into CPU.
    e.message += '\nobservations: '+JSON.stringify(observations);
    throw e;
  } finally {
    if(active) active.kill('SIGKILL');
    signals.forEach((s,i)=>process.removeListener(s,handlers[i]));
    if(dir)fs.rmSync(dir,{recursive:true,force:true});
  }
}
function aggregate(receipts) {
  if(!Array.isArray(receipts)||!receipts.length||receipts.length>10000)fail('aggregate size');
  const ids=new Set();let key;
  for(const r of receipts){
    exact(r,['schema','status','unitID','engine','module','warp','wasnap','fixed','warmup','repeats','rows','observations','cpu','startedAt','finishedAt','elapsedMs','runtimeMs','apiEnvelopeMs','deadlineMs','closure'],'receipt');
    config({...Object.fromEntries(['schema','unitID','engine','module','warp','wasnap','fixed','warmup','repeats','runtimeMs','apiEnvelopeMs','deadlineMs'].map(k=>[k,r[k]])),schema:1,receipt:'/unused'});
    if(r.schema!==2||r.status!=='complete'||ids.has(r.unitID))fail('partial/cancelled/duplicate receipt');ids.add(r.unitID);
    const k=JSON.stringify([r.engine,r.module,r.warp,r.wasnap,r.fixed,r.warmup,r.repeats]);
    if(key!==undefined&&key!==k)fail('mixed receipts');key=k;
    if(!Array.isArray(r.rows)||r.rows.length!==r.warmup+r.repeats)fail('partial rows');
    r.rows.forEach((v,i)=>{row(v,r);if(v.ordinal!==i)fail('row order');});
    for(const c of [r.closure?.version,r.closure?.execution])if(!c||!same(c.exit,{code:0,signal:null})||c.stdoutEOF!==true||c.stderrEOF!==true||c.launcherAbsent!==true||c.descendants!=='kernel PID namespace teardown')fail('unclosed receipt');
    exact(r.cpu,['userMs','systemMs','channel','raw','resolutionMs','scope','parseCompileRuns','warmupRuns','measuredRuns'],'CPU');
    if(r.cpu.channel!=='private-exclusive-file-v1' || !same(counter(r.cpu.raw),{userMs:r.cpu.userMs,systemMs:r.cpu.systemMs}))fail('invalid timer channel/counter');
    if(!Array.isArray(r.observations)||r.observations.length!==2)fail('missing observations');
    for(const o of r.observations){
      if(o.overflow||o.spawnError||!o.closure||!same(o.closure.exit,{code:0,signal:null})||!o.closure.stdoutEOF||!o.closure.stderrEOF)fail('invalid observation closure');
      for(const [k,text] of [['out',o.stdout],['err',o.stderr]]){
        const v=o.streams?.[k];
        if(!v||v.truncated||!integer(v.receivedBytes,0,65536)||v.retainedBytes!==v.receivedBytes||typeof v.base64!=='string')fail('invalid stream bounds');
        const bytes=Buffer.from(v.base64,'base64');
        if(bytes.toString('base64')!==v.base64||bytes.length!==v.receivedBytes||bytes.toString()!==text)fail('invalid retained stream');
      }
    }
    const timer=r.observations[1].timer;
    if(r.observations[0].phase!=='version'||r.observations[1].phase!=='execution'||!timer||timer.error||!timer.sameFile||timer.overflow||timer.raw!==r.cpu.raw||timer.bytes!==Buffer.byteLength(timer.raw))fail('invalid private timer observation');
    if(!['userMs','systemMs'].every(k=>Number.isFinite(r.cpu[k])&&r.cpu[k]>=0)||r.cpu.resolutionMs!==10||typeof r.cpu.scope!=='string'||!r.cpu.scope.startsWith('whole engine process and waited descendants:')||r.cpu.parseCompileRuns!==r.warmup+r.repeats||r.cpu.measuredRuns!==r.repeats||r.cpu.warmupRuns!==r.warmup)fail('invalid CPU receipt');
    if(!integer(r.runtimeMs,1100,20000)||!integer(r.apiEnvelopeMs,r.runtimeMs+3000,30000)||!Number.isFinite(r.elapsedMs)||r.elapsedMs<0||r.elapsedMs>r.runtimeMs||r.finishedAt>r.deadlineMs||r.finishedAt<r.startedAt||r.finishedAt-r.startedAt>r.runtimeMs||r.deadlineMs-r.startedAt>r.apiEnvelopeMs)fail('invalid receipt budget');
  }
  return {schema:2,status:'complete',unitIDs:[...ids],units:receipts.length,cpuScope:receipts[0].cpu.scope,
    userMs:receipts.reduce((s,r)=>s+r.cpu.userMs,0),systemMs:receipts.reduce((s,r)=>s+r.cpu.systemMs,0)};
}
module.exports={run,aggregate,config,script,counter};
if(require.main===module){
  if(process.argv[2]==='--guard')guard(JSON.parse(process.argv[3]),Number(process.argv[4]),JSON.parse(process.argv[5]));
  else (async()=>{
    const args=process.argv.slice(2);
    if(args[0]==='run'&&args.length===2){const c=JSON.parse(fs.readFileSync(args[1],'utf8'));const r=await run(c);console.log(JSON.stringify({schema:1,unitID:r.unitID,status:r.status,receipt:c.receipt}));}
    else if(args[0]==='aggregate'&&args.length>1)console.log(JSON.stringify(aggregate(args.slice(1).map(p=>JSON.parse(fs.readFileSync(p,'utf8'))))));
    else fail('usage: run CONFIG.json | aggregate RECEIPT...');
  })().catch(e=>{console.error('replay-unit: '+e.message);process.exitCode=1;});
}
