#!/usr/bin/env node
'use strict';
/* Quiet original-game WARP batches. No local timing mode.
 * plan MANIFEST.json: validates/pins >=2 reviewed perf-suite recipe directories.
 * run MANIFEST.json OUTPUT: creates a unique wine-bench-TASK-YYYYMMDDHHMM box,
 *   installs jsvu v8 + sm, uploads ONLY pinned replay inputs and wasm-replay JS,
 *   verifies every repetition, fetches receipts, then stops in finally.
 * cleanup OUTPUT: fetch and verify the owned box is stopped/archived.
 * Manifest: {task, recipes:[directory,...], repeats:5, cpuMetric:"user"} (5..31 odd repeats).
 * cpuMetric is user|user+system; omission preserves combined CPU.
 * All CPU is whole engine process (startup/compile/restore/hash included),
 * measured by the existing WARP wait4 counter, in integer microseconds.
 * Native ELF identity and independent /proc custody are mandatory. No elapsed
 * time performance claims. Each repetition is a separate perf-suite record set.
 * A detached watchdog starts BEFORE allocation; on parent death or its deadline
 * it fetches known unique results before stopping. Server TTL is also <=3h.
 * Locks/reservations are shared across invocations on this ops host. Listing
 * every API page counts running wine-bench-* boxes globally. Verified stopped
 * reservations are released. Unknown allocation keeps its reservation.
 * Credentials and signed transfer URLs are never stored in receipts/errors.
 * Native-profile callers use closeNativeProfiles AFTER collection/postprocess
 * close, with {root, closed:true, requiredPaths:[EVERY required logical file],
 * output:REMOTE_ARCHIVE_OUTSIDE_ROOT, maxBytes, guardBytes, timeoutMs}.
 * The existing lease/watchdog/cleanup path then retains the complete directory
 * inventory via packClosedEvidence and verifies it via verifyRetainedEvidence.
 * requiredPaths must come from the complete trial plan, including failed trials;
 * directory discovery adds unexpected evidence but cannot prove planned coverage.
 * Transfer identity is a storage gate, never native/runtime/cohort qualification.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const API = 'https://boat.dev/api/v1';
const CAP = 3 * 60 * 60 * 1000;
const CLEANUP_MARGIN = 20 * 60 * 1000;
const LOCK = '/tmp/wine-bench-box.lock';
const REGISTRY = '/tmp/wine-bench-box-reservations.json';
const NAME = /^wine-bench-[a-z0-9]+(?:-[a-z0-9]+)*-\d{12}$/;
const {cpuMetric,selectedCpuMicroseconds}=require('./perf-suite.js');
const cpuScope=metric=>'whole native engine process wait4 '+cpuMetric(metric)+'; startup/compile/restore/tier-up/verification included';
function cpuValues(cpu,metric) {
  metric=cpuMetric(metric);
  check(cpu && [cpu.userMicroseconds,cpu.systemMicroseconds].every(n=>Number.isSafeInteger(n)&&n>=0) && Number.isSafeInteger(cpu.userMicroseconds+cpu.systemMicroseconds),'invalid CPU microseconds');
  const selected=selectedCpuMicroseconds(cpu,metric);
  check(selected>0,'selected CPU must be positive');
  return {cpuMetric:metric,cpuMilliseconds:selected/1000,userCpuMilliseconds:cpu.userMicroseconds/1000,systemCpuMilliseconds:cpu.systemMicroseconds/1000};
}
const check = (v, m) => { if (!v) throw Error(m); };
const json = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, v) => { const t = p + '.tmp-' + process.pid; fs.writeFileSync(t, JSON.stringify(v, null, 2) + '\n', {mode:0o600}); fs.renameSync(t, p); };
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function fileHash(p) { const h = crypto.createHash('sha256'); for await (const b of fs.createReadStream(p)) h.update(b); return h.digest('hex'); }
function owned(box, lease) {
  check(Number.isFinite(lease.startedAt) && Number.isFinite(lease.deadline) && lease.deadline>lease.startedAt && lease.deadline-lease.startedAt<=CAP,'invalid three-hour lease');
  check(box && /^bx_[a-z0-9]+$/.test(box.id) && box.id !== 'bx_69aem736' && NAME.test(box.name), 'foreign box rejected');
  check(box.name === lease.name && (!lease.id || box.id === lease.id), 'box identity mismatch');
  check(Number.isFinite(Date.parse(box.createdAt)) && Date.parse(box.createdAt) >= lease.startedAt - 1000 && Date.parse(box.createdAt) <= lease.deadline, 'box creation identity mismatch');
  return box;
}
function verifiedStop(lease) {
  return typeof lease.id==='string' && lease.id.trim().length>0 &&
    lease.stopReceipt?.boxId===lease.id && ['archived','stopped'].includes(lease.stopReceipt.verifiedState);
}
function capacity(boxes, reservations) {
  check(Array.isArray(boxes), 'unrecognized sandbox list');
  const active = boxes.filter(b => b.name?.startsWith('wine-bench-') && !['deleted','archived','stopped'].includes(b.state));
  const unmatched = reservations.filter(r => !r.deletedAt &&
    !verifiedStop(r) &&
    !boxes.some(b => b.name === r.name));
  check(active.length + unmatched.length < 2, 'global two bench-box limit (including unresolved reservations)');
}
async function withLock(fn, lock = LOCK) {
  const child = spawn('flock', ['-x', '-w', '60', lock, process.execPath, '-e', 'process.stdout.write("LOCKED\\n");process.stdin.resume()'], {stdio:['pipe','pipe','pipe']});
  let entered = false;
  try {
    await new Promise((resolve,reject) => {
      let out = ''; child.stdout.on('data', b => { out += b; if (out === 'LOCKED\n') {entered=true;resolve();} });
      child.once('error', reject); child.once('exit', () => {if (!entered) reject(Error('benchmark lock unavailable'));});
    });
    return await fn();
  } finally { child.stdin.end(); await new Promise(r => child.exitCode !== null ? r() : child.once('exit', r)); }
}
class Boat {
  constructor(key, transport = fetch) { check(key, 'Boat key unavailable'); this.key=key; this.transport=transport; }
  async call(method, route, body, allow404=false) {
    // Do not include HTTP bodies/URLs/transport exceptions in errors: may contain secrets.
    let r; try { r = await this.transport(API+route, {method, signal:AbortSignal.timeout(60000), headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json',...(method==='DELETE'?{'X-Ascii-Confirm-Delete':route.split('/').pop()}: {})},body:body===undefined?undefined:JSON.stringify(body)}); }
    catch { throw Error('Boat transport failed: '+method+' '+route.split('?')[0]); }
    if (allow404 && r.status===404) return null;
    if(!r.ok){
      const error=Error('Boat HTTP '+r.status+' '+method+' '+route.split('?')[0]);
      // Retain only the known permission code, never a response body or URL.
      try{const j=await r.json();if(j.code==='api_key_action_forbidden')error.code=j.code;}catch{}
      throw error;
    }
    if (r.status===204) return {};
    try {return await r.json();} catch {throw Error('Boat response is not JSON');}
  }
  async list() {
    let route='/sandboxes', out=[], pages=0;const cursors=new Set(),ids=new Set();
    while (route) {
      check(++pages<=1000, 'sandbox pagination overflow');
      const j=await this.call('GET',route); check(Array.isArray(j.sandboxes), 'unrecognized sandbox list'); for(const box of j.sandboxes){check(!ids.has(box.id),'duplicate sandbox page');ids.add(box.id);}out.push(...j.sandboxes);
      if (j.pageInfo?.hasMore) {check(typeof j.pageInfo.nextCursor==='string', 'sandbox pagination cursor unavailable'); check(!cursors.has(j.pageInfo.nextCursor),'repeated sandbox cursor');cursors.add(j.pageInfo.nextCursor);route='/sandboxes?cursor='+encodeURIComponent(j.pageInfo.nextCursor);}
      else { check(j.pageInfo?.hasMore===false, 'unknown sandbox pagination'); route=null; }
    }
    check(new Set(out.map(b=>b.id)).size===out.length,'duplicate sandbox page'); return out;
  }
  async verify(lease, allowMissing=false) {
    check(lease.id && lease.id!=='bx_69aem736' && NAME.test(lease.name), 'foreign lease rejected');
    const j=await this.call('GET','/sandboxes/'+lease.id,undefined,allowMissing);
    if (j===null) return null;
    return owned(j.sandbox || j,lease);
  }
  async execJSON(lease, script, timeoutMs=60000) {
    const nonce=crypto.randomBytes(16).toString('hex');
    // Synchronous writes finish before process exit, including partial writes.
    // The nonce, length, digest and end marker bind one complete JSON response.
    const command=nodeCommand(`const __value=(()=>{${script}\n})();const __b=Buffer.from(JSON.stringify(__value));if(__b.length>900000)throw Error('JSON response bound');const __n=${JSON.stringify(nonce)},__h=require('crypto').createHash('sha256').update(__b).digest('hex');const __f=Buffer.concat([Buffer.from(__n+' '+__b.length+' '+__h+'\\n'),__b,Buffer.from('\\n'+__n+' END\\n')]);for(let __i=0;__i<__f.length;){const __w=require('fs').writeSync(1,__f,__i,__f.length-__i);if(__w<=0)throw Error('JSON write incomplete');__i+=__w;}`);
    const raw=await Boat.prototype.exec.call(this,lease,command,timeoutMs,{nonce});
    try {return JSON.parse(raw);} catch {throw Error('remote framed response is not JSON');}
  }
  async exec(lease, command, timeoutMs=120000, frame=null) {
    // Validate before verification/network I/O; never shorten a command's deadline.
    const timeoutError='command timeoutMs must be a finite positive number converting to 1..600 timeoutSeconds';
    check(Number.isFinite(timeoutMs) && timeoutMs>0, timeoutError);
    const timeoutSeconds=Math.ceil(timeoutMs/1000);
    check(timeoutSeconds>=1 && timeoutSeconds<=600, timeoutError);
    check(Date.now()+timeoutMs < lease.deadline-CLEANUP_MARGIN, 'insufficient box lifetime');
    await this.verify(lease);
    const route='/sandboxes/'+lease.id+'/commands', due=Date.now()+timeoutMs;
    const j=await this.call('POST',route,{command,detached:true,timeoutSeconds});
    check(j.success===true && j.type==='command.started' && j.command===command && typeof j.startedAt==='string' && Number.isSafeInteger(j.processId) && j.processId>0,'remote command start UNKNOWN; scope closed');
    const identity={processId:j.processId,command:j.command,startedAt:j.startedAt};
    const observations=[];let incomplete=0;
    const fail=message=>{const e=Error(message);e.transportDiagnostics={schemaVersion:1,processId:j.processId,observations};throw e;};
    while(Date.now()<due){
      const r=await this.call('GET',route+'/'+j.processId+'?tailBytes=1048576');
      observations.push({status:r.status,exitCode:r.exitCode??null,stdoutBytes:typeof r.stdout==='string'?Buffer.byteLength(r.stdout):null,stdoutSha256:typeof r.stdout==='string'?sha(r.stdout):null,stdoutTruncated:r.stdoutTruncated,stderrTruncated:r.stderrTruncated});
      if(observations.length>12)observations.shift();
      if(!(r.known===true && Object.keys(identity).every(k=>r[k]===identity[k])))fail('remote command identity UNKNOWN; scope closed');
      if(r.status==='exited'){
        if(!(r.exitCode===0 && r.stdoutTruncated===false && r.stderrTruncated===false && !r.signal && !r.oomKilled && typeof r.stdout==='string'))fail('remote command failed/UNKNOWN; scope closed');
        if(!frame)return r.stdout;
        const bytes=Buffer.from(r.stdout),line=bytes.indexOf(10);
        if(bytes.length>1048576)fail('remote JSON frame exceeds bound; scope closed');
        if(line>=0){
          const match=new RegExp('^'+frame.nonce+' ([0-9]{1,6}) ([a-f0-9]{64})$').exec(bytes.subarray(0,line).toString());
          if(!match)fail('remote JSON frame header invalid; scope closed');
          const size=Number(match[1]),end=Buffer.from('\n'+frame.nonce+' END\n'),total=line+1+size+end.length;
          if(size>900000 || bytes.length>total)fail('remote JSON frame size invalid; scope closed');
          if(bytes.length===total){
            const body=bytes.subarray(line+1,line+1+size);
            if(!bytes.subarray(line+1+size).equals(end) || sha(body)!==match[2])fail('remote JSON frame digest/end mismatch; scope closed');
            this.lastJSONTransport={schemaVersion:1,processId:j.processId,bytes:size,sha256:match[2],observations};
            return body.toString('utf8');
          }
        }
        // A known successful process may be visible before its output collector
        // publishes the complete snapshot. Observe the SAME identity only;
        // never rerun the producer or concatenate overlapping tail snapshots.
        if(++incomplete>=10)fail('remote JSON frame incomplete after bounded collection; scope closed');
        await new Promise(resolve=>setTimeout(resolve,100));continue;
      }
      if(r.status!=='running')fail('remote command UNKNOWN; scope closed');
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    fail('remote command deadline; scope closed');
  }
  async upload(lease, entry) {
    await this.verify(lease);
    check(await fileHash(entry.local)===entry.sha256, 'input changed before upload');
    const j=await this.call('POST','/sandboxes/'+lease.id+'/files/upload-url',{path:entry.remote,ttlSeconds:900});
    check(typeof j.url==='string' && j.url.startsWith('https://'), 'invalid upload capability');
    let r; try {r=await this.transport(j.url,{method:'PUT',body:fs.createReadStream(entry.local),duplex:'half',signal:AbortSignal.timeout(180000)});} catch {throw Error('input upload transport failed');}
    check(r.ok,'input upload failed');
  }
  async download(lease, remote) {
    await this.verify(lease);
    const j=await this.call('POST','/sandboxes/'+lease.id+'/files/download-url',{path:remote,ttlSeconds:300});
    check(typeof j.url==='string' && j.url.startsWith('https://'),'invalid download capability');
    let r; try {r=await this.transport(j.url,{signal:AbortSignal.timeout(30000)});} catch {throw Error('result fetch transport failed');}
    check(r.ok,'result fetch failed');
    const chunks=[];let n=0; for await(const b of r.body){n+=b.length;check(n<=4*1024*1024,'result too large');chunks.push(b);}return Buffer.concat(chunks);
  }
  async downloadTo(lease, remote, destination, {expectedBytes, timeoutMs, guardBytes}) {
    check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'invalid transfer deadline');
    const due=Date.now()+timeoutMs;
    const remaining=()=>{check(Date.now()<due,'retained transfer deadline');return due-Date.now();};
    await this.verify(lease);
    remaining();
    const j=await this.call('POST','/sandboxes/'+lease.id+'/files/download-url',{path:remote,ttlSeconds:300});
    check(typeof j.url==='string' && j.url.startsWith('https://'),'invalid download capability');
    let response;
    const left=remaining();
    try {response=await this.transport(j.url,{signal:AbortSignal.timeout(left)});}
    catch {throw Error('retained download transport failed');}
    check(response.ok,'retained download failed');
    await receiveRetained(response.body,destination,{expectedBytes,timeoutMs:remaining(),guardBytes});
  }
}

// Executed only after ALL collector/postprocessor scopes have closed. Walk
// every file, including failed trials, PID/index/address/module bindings,
// observers, samples and unanticipated diagnostics. No suffix exclusions.
function enumerateClosedProfiles({root, requiredPaths, closed, timeoutMs=120000}) {
  check(closed===true && Array.isArray(requiredPaths) && requiredPaths.length>0,'explicit closed required-file enumeration required');
  const safe=p=>typeof p==='string' && p.length>0 && !path.isAbsolute(p) && !p.includes('\\') && p.split('/').every(s=>s && s!=='.' && s!=='..');
  check(requiredPaths.every(safe) && new Set(requiredPaths).size===requiredPaths.length,'invalid required-file enumeration');
  check(fs.lstatSync(root).isDirectory() && !fs.lstatSync(root).isSymbolicLink(),'regular evidence root required');
  check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'invalid enumeration deadline');
  const due=Date.now()+timeoutMs,files=[],closedPipes=[];
  const tick=()=>check(Date.now()<due,'native enumeration deadline');
  function walk(dir,base='') {
    for(const entry of fs.readdirSync(dir).sort()) {
      tick();
      const relative=base+entry,file=path.join(dir,entry),st=fs.lstatSync(file);
      check(!st.isSymbolicLink(),'evidence symlink refused');
      if(st.isDirectory())walk(file,relative+'/');
      // collect leaves these closed control FIFOs behind. They have no file
      // contents; record their names/types, never open a FIFO or drop data files.
      else if(st.isFIFO() && ['control','ack'].includes(entry))closedPipes.push({path:relative,type:'fifo'});
      else {
        check(st.isFile() && safe(relative) && files.length<10000,'regular bounded evidence required');
        const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW),h=crypto.createHash('sha256'),buf=Buffer.alloc(262144);
        try {let n;while((n=fs.readSync(fd,buf,0,buf.length,null))){tick();h.update(buf.subarray(0,n));}}
        finally {fs.closeSync(fd);}
        check(fs.statSync(file).size===st.size,'closed evidence changed');
        files.push({path:relative,file,bytes:st.size,sha256:h.digest('hex')});
      }
    }
  }
  walk(root);
  const names=new Set(files.map(f=>f.path));
  return {files,closedPipes,missing:requiredPaths.filter(p=>!names.has(p))};
}
// Existing lifecycle caller: persist retrieval intent BEFORE the one packaging
// command. On command failure cleanup uses file capabilities only, never exec.
async function closeNativeProfiles(boat,lease,out,config) {
  check(!lease.nativeEvidence,'native evidence already closed/attempted');
  check(config.closed===true && Array.isArray(config.requiredPaths) && config.requiredPaths.length>0,'explicit closed required-file enumeration required');
  check(path.isAbsolute(config.root) && path.isAbsolute(config.output) && !config.output.startsWith(config.root+'/'),'archive must be outside evidence root');
  const maxBytes=config.maxBytes,guardBytes=config.guardBytes??1560000000,timeoutMs=config.timeoutMs??120000;
  check(Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=100000000,'invalid transfer cap');
  check(Number.isSafeInteger(guardBytes)&&guardBytes>=1500000000,'invalid transfer disk guard');
  check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'invalid transfer deadline');
  lease.nativeEvidence={inventory:config.output+'.json',archive:config.output,requiredPaths:config.requiredPaths,maxBytes,guardBytes,timeoutMs};
  write(path.join(out,'lease.json'),lease);
  const source=`const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const check=${check.toString()},enumerateClosedProfiles=${enumerateClosedProfiles.toString()};
const c=${JSON.stringify({...config,guardBytes,timeoutMs})};
const inventory=enumerateClosedProfiles(c);const save=()=>fs.writeFileSync(c.output+'.json',JSON.stringify(inventory));save();
if(inventory.missing.length)throw Error('required native evidence missing');
const {packClosedEvidence}=require('/home/user/bench/tools/wasm-replay-profile.cjs');
const report=packClosedEvidence({files:inventory.files,output:c.output,maxBytes:c.maxBytes,guardBytes:c.guardBytes,timeoutMs:c.timeoutMs});
if(JSON.stringify(enumerateClosedProfiles(c))!==JSON.stringify(inventory))throw Error('closed enumeration changed');
inventory.archive={bytes:report.bytes,sha256:report.sha256};save();`;
  try {await boat.exec(lease,nodeCommand(source),timeoutMs);}
  catch(e) {
    lease.nativeEvidenceCommandFailure=e.message;
    write(path.join(out,'native-close-error.json'),{error:e.message,scopeClosed:true});
    write(path.join(out,'lease.json'),lease);throw e;
  }
  const fetched=await fetchNativeEvidence(boat,lease,out);
  check(lease.nativeEvidenceVerified,'native evidence transfer failed');return fetched;
}
async function receiveRetained(body,destination,{expectedBytes,timeoutMs,guardBytes}) {
  check(Number.isSafeInteger(expectedBytes)&&expectedBytes>0&&expectedBytes<=100000000,'invalid archive size');
  check(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'invalid transfer deadline');
  check(Number.isSafeInteger(guardBytes)&&guardBytes>=1500000000,'invalid transfer disk guard');
  const due=Date.now()+timeoutMs,parent=path.dirname(destination);
  const tick=reserve=>{const s=fs.statfsSync(parent);check(Date.now()<due,'retained transfer deadline');check(s.bavail*s.bsize-reserve>=guardBytes,'retained transfer disk guard');};
  tick(expectedBytes+4096);
  const fd=fs.openSync(destination,'wx',0o600);let bytes=0,timer;
  const iterator=body[Symbol.asyncIterator]();
  try {
    for(;;) {
      const next=await Promise.race([iterator.next(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('retained transfer deadline')),Math.max(1,due-Date.now()));})]);
      clearTimeout(timer);if(next.done)break;
      const b=Buffer.from(next.value);bytes+=b.length;check(bytes<=expectedBytes,'retained transfer overflow');tick(b.length+4096);
      let at=0;while(at<b.length)at+=fs.writeSync(fd,b,at,b.length-at);
    }
    check(bytes===expectedBytes,'retained transfer truncated');tick(4096);fs.fsyncSync(fd);
  } finally {clearTimeout(timer);fs.closeSync(fd);Promise.resolve(iterator.return?.()).catch(()=>{});/* Partial bytes are diagnostics, never qualification. */}
}
async function fetchNativeEvidence(boat,lease,out) {
  const c=lease.nativeEvidence,target=path.join(out,'native-evidence.wce'),partial=target+'.partial';
  lease.nativeEvidenceVerified=false;
  try {
    check(Number.isSafeInteger(c.maxBytes)&&c.maxBytes>0&&c.maxBytes<=100000000&&Number.isSafeInteger(c.guardBytes)&&c.guardBytes>=1500000000,'invalid retained transfer bounds');
    // Always re-read the independently enumerated closed-file identities.
    const raw=await boat.download(lease,c.inventory);
    const disk=fs.statfsSync(out);
    check(raw.length<=4*1024*1024&&disk.bavail*disk.bsize-raw.length-4096>=c.guardBytes,'retained transfer disk guard');
    fs.writeFileSync(path.join(out,'native-inventory.json'),raw,{mode:0o600});
    const inventory=JSON.parse(raw),files=inventory.files;
    check(Array.isArray(files)&&files.length>0&&files.length<=10000&&Array.isArray(inventory.missing)&&inventory.missing.length===0,'incomplete native enumeration');
    const names=new Set(files.map(f=>f.path));
    check(names.size===files.length&&c.requiredPaths.every(p=>names.has(p)),'required unique native file missing');
    check(files.every(f=>typeof f.path==='string'&&Number.isSafeInteger(f.bytes)&&f.bytes>=0&&/^[a-f0-9]{64}$/.test(f.sha256)),'invalid native file identity');
    const a=inventory.archive;
    check(a&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=c.maxBytes&&/^[a-f0-9]{64}$/.test(a.sha256),'missing archive identity');
    if(!fs.existsSync(target)) {
      check(!fs.existsSync(partial),'previous retained transfer failed; diagnostics preserved');
      await boat.downloadTo(lease,c.archive,partial,{expectedBytes:a.bytes,timeoutMs:c.timeoutMs,guardBytes:c.guardBytes});
    }
    const report=require('./wasm-replay-profile.cjs').verifyRetainedEvidence(fs.existsSync(target)?target:partial,{expectedBytes:a.bytes,expectedSha256:a.sha256,timeoutMs:c.timeoutMs});
    const actual=new Map(report.manifest.files.map(f=>[f.path,f]));
    check(actual.size===files.length&&files.every(f=>actual.get(f.path)?.bytes===f.bytes&&actual.get(f.path)?.sha256===f.sha256),'every logical native file must match enumeration');
    if(!fs.existsSync(target)){fs.linkSync(partial,target);fs.unlinkSync(partial);}
    check(!lease.nativeEvidenceCommandFailure,'native packaging scope failed; verified archive retained as diagnostics');
    lease.nativeEvidenceVerified=true;lease.nativeEvidenceReceipt={bytes:report.bytes,sha256:report.sha256,files:files.map(({path,bytes,sha256})=>({path,bytes,sha256}))};
    write(path.join(out,'native-transfer.json'),{verified:true,...lease.nativeEvidenceReceipt});
    return [{name:'native-evidence.wce',sha256:report.sha256}];
  } catch(e) {
    lease.nativeEvidenceFailure=e.message;
    write(path.join(out,'native-transfer.json'),{verified:false,error:e.message,diagnosticsPreserved:true});
    return [{name:'native-evidence.wce',error:e.message}];
  } finally {write(path.join(out,'lease.json'),lease);}
}
const quote = s => "'"+s.replace(/'/g,"'\\''")+"'";
const nodeCommand = source => 'node -e '+quote(source);
function addFile(files, local, remote, expected) {
  check(fs.lstatSync(local).isFile() && !fs.lstatSync(local).isSymbolicLink(), 'regular input required');
  check(/\.(?:wasm|wasnap)$/.test(local) || /\.warp(?:\.gz)?(?:\.s[1-9]\d*|\.transport\.json)?$/.test(local) || local.startsWith(path.join(ROOT,'tools','wasm-replay')), 'non replay input rejected');
  files.push({local:fs.realpathSync(local),remote,sha256:expected});
}
function globalProof(loaded, {memory=false}={}) {
  const S=require('./wasm-replay/wasm-sigs.js'),L=require('./wasm-replay/log-format.js');
  const r=loaded.recipe,base=loaded.captureDirectory||loaded.directory;
  check(!loaded.qualification,'all-global endpoints require original module');
  const e=json(loaded.artifacts.evidence);
  // A complete recipe binds the capture itself and its recording/module by
  // hash. Its pinned raw-log inventory is authoritative regardless of producer
  // directory layout (for example a nested record/ directory). Never search
  // the filesystem or choose the first candidate. Partial legacy callers still
  // need the original path/explicit-producer binding below.
  const capturePinned=!!r.evidence;
  if(capturePinned) {
    check(sha(fs.readFileSync(loaded.artifacts.evidence))===r.evidence.sha256 &&
      /^[a-f0-9]{64}$/.test(r.replay?.sha256) && e.replaySha256===r.replay.sha256 &&
      /^[a-f0-9]{64}$/.test(r.wasm?.sha256) && e.wasmSha256===r.wasm.sha256,
      'raw global capture identity mismatch');
  }
  // Recognize the raw observer formats in the pinned inventory. For partial
  // legacy callers, bind them to the recording directory or declared producer;
  // those callers cannot promote logs from unrelated calibration subtrees.
  const replay=r.replay?.path || 'window.warp',directory=path.dirname(replay);
  // A capsule may rename its WARP while retaining the original observer
  // filenames. Admit that pair only through an independently pinned producer
  // sidecar whose window, final hash and crossing counters match the capture.
  const renamedProducer=x=>{
    if(!capturePinned || !/\.warp\.globals\.jsonl$/.test(x.path))return false;
    const side=e.logs.filter(a=>a.path===x.path.replace(/\.globals\.jsonl$/,'.json'));
    if(side.length!==1)return false;
    const file=fs.realpathSync(path.resolve(base,side[0].path));
    check(file.startsWith(fs.realpathSync(base)+path.sep) && sha(fs.readFileSync(file))===side[0].sha256,'raw global producer identity mismatch');
    const p=json(file),w=e.replayWindow;
    return !!w && p.from===r.work.startBatch && p.to===r.work.endBatch &&
      JSON.stringify(p.hash)===JSON.stringify(w.hash) &&
      p.xcalls===w.counts.xcalls && p.icalls===w.counts.icalls &&
      p.memBytes===w.counts.memBytes && p.instances===w.counts.insts;
  };
  const matches=e.logs.filter(x=>{
    const parent=path.dirname(x.path),name=path.basename(x.path);
    const adjacent=parent===directory;
    const captureLogs=directory==='.' && ['capture-logs','logs'].includes(parent);
    const producerPinned=e.producer?.globals?.path===x.path && e.producer.globals.sha256===x.sha256;
    return (capturePinned || adjacent || captureLogs || producerPinned) &&
      (name===path.basename(replay)+'.globals.jsonl' || /^(?:log-[0-9]+-)?boundary-globals\.jsonl$/.test(name) || renamedProducer(x));
  });
  check(matches.length===1,'unique pinned raw global endpoints required');
  const entry=matches[0],file=fs.realpathSync(path.resolve(base,entry.path));
  check(file.startsWith(fs.realpathSync(base)+path.sep) && sha(fs.readFileSync(file))===entry.sha256,'raw global endpoint identity mismatch');
  const raw=fs.readFileSync(file,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  // Original window producers carry expectedCounts instead of replayWindow.
  // Obtain those counts through the strict pinned-receipt projection, which
  // checks END, hashes, crossings and both boundaries before admitting them.
  const counts=e.replayWindow?.counts || require('./perf-suite.js').projectCapture(loaded).expected.counts;
  const globals=S.parse(fs.readFileSync(loaded.artifacts.wasm)).globals.filter(g=>g.mutable);
  check(globals.length>0 && raw.length===2,'both all-global endpoints required');
  const boundaries=raw.map((b,k)=>{
    check(b.batch===(k?r.work.endBatch:r.work.startBatch),'raw global batch mismatch');
    const rows=b.rows||b.instances;
    check(Array.isArray(rows) && rows.length===counts.insts,'raw global instance mismatch');
    return {batch:b.batch,instances:rows.map((row,i)=>{
      check(row.instance===i,'raw global instance order mismatch');
      const words=[];
      if(Array.isArray(row.globals)) {
        check(row.globals.length===globals.length,'raw global count mismatch');
        globals.forEach((g,j)=>{
          const v=row.globals[j];check(v.name==='__wrg'+g.index && Array.isArray(v.words) && v.words.length===S.words(g.type) && v.words.every(n=>Number.isInteger(n)&&n>=-0x80000000&&n<=0x7fffffff),'raw global words mismatch');
          words.push(g.index,g.type,...v.words);
        });
      } else {
        check(row.globals && Object.keys(row.globals).length===globals.length,'raw global count mismatch');
        globals.forEach(g=>{
          const name='__wrg'+g.index;check(Object.hasOwn(row.globals,name),'missing raw global');
          let v=row.globals[name];if(g.type===0x7e){check(v&&typeof v.bigint==='string','raw i64 global required');v=BigInt(v.bigint);check(BigInt.asIntN(64,v)===v,'raw i64 global out of range');}else {
            check(typeof v==='number' && Number.isFinite(v),'raw numeric global required');
            if(g.type===0x7f)check(Number.isInteger(v)&&v>=-0x80000000&&v<=0x7fffffff,'raw i32 global out of range');
          }
          words.push(g.index,g.type,...L.valueWords(g.type,v));
        });
      }
      return L.hashWords(words,0,words.length);
    })};
  });
  if(memory) return raw.map(b=>{
    check(Number.isSafeInteger(b.memoryBytes) && b.memoryBytes>0 && Array.isArray(b.memoryHash) && b.memoryHash.length===2 && b.memoryHash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff),'raw FULL memory endpoint missing');
    return {batch:b.batch,bytes:b.memoryBytes,hash:b.memoryHash};
  });
  return {sourceSha256:entry.sha256,globalsPerInstance:globals.length,boundaries};
}
// Serialized into each engine shell. Read every mutable global in every
// actual instance at BOTH MARK endpoints; never write a guest/global value.
function globalObserver(proof,globals,instances,hashWords,valueWords,memoryProof) {
  const observed=[],memoryObserved=[];
  return {
    memory(kind,batch,u32) {
      const expected=memoryProof?.find(b=>b.batch===batch);if(!expected)return;
      const actual={batch,bytes:u32.byteLength,hash:hashWords(u32,0,u32.length)};
      if(kind!==1 || memoryObserved.some(b=>b.batch===batch) || JSON.stringify(actual)!==JSON.stringify(expected))throw Error('FULL memory endpoint mismatch');
      memoryObserved.push(actual);
    },
    finishMemory() {
      if(JSON.stringify(memoryObserved)!==JSON.stringify(memoryProof))throw Error('both FULL memory endpoints not observed');
      return memoryObserved;
    },
    mark(kind,batch) {
      const expected=proof.boundaries.find(b=>b.batch===batch);if(!expected)return;
      if(kind!==1 || globals.length!==proof.globalsPerInstance || instances.length!==expected.instances.length || observed.some(b=>b.batch===batch))throw Error('all-global endpoint shape mismatch');
      const actual={batch,instances:instances.map(instance=>{
        const words=[];for(const g of globals)words.push(g.index,g.type,...valueWords(g.type,instance.exports['__wrg'+g.index].value));
        return hashWords(words,0,words.length);
      })};
      if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('all-global endpoint mismatch');
      observed.push(actual);
    },
    finish() {
      if(JSON.stringify(observed)!==JSON.stringify(proof.boundaries))throw Error('both all-global endpoints not observed');
      return {sourceSha256:proof.sourceSha256,globalsPerInstance:proof.globalsPerInstance,boundaries:observed};
    }
  };
}
async function plan(manifest) {
  const metric=cpuMetric(manifest.cpuMetric);
  check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.task), 'invalid task name');
  check(Number.isInteger(manifest.repeats) && manifest.repeats>=5 && manifest.repeats<=31 && manifest.repeats%2===1, '5..31 odd repetitions required');
  check(Array.isArray(manifest.recipes) && manifest.recipes.length>=1, 'verified gameplay captures required before allocation');
  const suite=require('./perf-suite.js'), files=[], games=[];
  for(const directory of manifest.recipes) {
    const l=suite.loadRecipe(path.resolve(directory));
    const e=suite.projectCapture(l), r=l.recipe, w=e.expected;
    const compressed=r.replayTransport?.cpuScope==='engine-process';
    check(manifest.recipes.length>=2||compressed,'single-game batch requires full compressed qualification for both engines and every repetition');
    const captureDirectory=l.captureDirectory||l.directory;
    if(manifest.requireAllGlobals===true&&!compressed)w.globalBoundaries=globalProof(l);
    if(manifest.requireFullMemoryEndpoints===true&&!compressed)w.memoryBoundaries=globalProof(l,{memory:true});
    if(l.qualification) addFile(files,l.qualification.sourceWasm,'/home/user/bench/'+r.app+'/recording-module.wasm',l.qualification.sourceWasmSha256);
    check(w && Array.isArray(w.hash) && w.hash.length===2 && w.hash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff), r.app+': missing full replay hash');
    check(w.firstMark===r.work.startBatch && w.lastMark===r.work.endBatch && w.runCalls===r.work.replayCalls, r.app+': replay call/mark mismatch');
    check(w.counts && ['xcalls','icalls','mem','memBytes','insts'].every(k=>Number.isSafeInteger(w.counts[k])&&w.counts[k]>=0), 'complete crossing counts required');
    const remote='/home/user/bench/'+r.app;
    addFile(files,l.artifacts.wasm,remote+'/module.wasm',r.wasm.sha256);
    addFile(files,l.artifacts.snapshot,remote+'/game.wasnap',r.snapshot.sha256);
    addFile(files,l.artifacts.replay,remote+'/window.warp',r.replay.sha256);
    if(compressed)addFile(files,path.join(l.directory,r.replayTransport.manifest.path),remote+'/window.warp.transport.json',r.replayTransport.manifest.sha256);
    check(Array.isArray(e.segments),'explicit replay segment list required');
    for(const [i,s] of e.segments.entries()){
      check(s.path===r.replay.path+'.s'+(i+1),'noncontiguous replay segment chain');
      const segment=fs.realpathSync(path.join(captureDirectory,s.path));
      check(segment.startsWith(fs.realpathSync(captureDirectory)+path.sep) && /^[a-f0-9]{64}$/.test(s.sha256) && await fileHash(segment)===s.sha256,'segment identity mismatch');
      addFile(files,segment,remote+'/window.warp.s'+(i+1),s.sha256);
    }
    check(!fs.existsSync(l.artifacts.replay+'.s'+(e.segments.length+1)), 'unpinned replay segment present');
    games.push({directory:l.directory,...(compressed?{compressed:true,maxSegmentBytes:r.replayTransport.maxSegmentBytes,memoryReader:require('./perf-compressed-measurement.cjs').load(l).plan.memoryReader}:{}),...(l.qualification?{qualification:l.qualification.artifact,sourceModuleSha256:l.qualification.sourceWasmSha256}:{}),app:r.app,commit:r.commit,recipeSha256:l.recipeSha256,work:r.work,presentationDenominator:e.presentationDenominator,expected:w,moduleSha256:r.wasm.sha256,recordingSha256:r.replay.sha256,segmentSha256:e.segments.map(s=>s.sha256)});
  }
  check(new Set(games.map(g=>g.app)).size===games.length,'duplicate game in batch');
  // Only standalone WARP JS dependencies are needed; no C compiler helper,
  // game files, input scripts, captures, source patches, or repository copy.
  for(const name of ['wasm-sigs.js','log-format.js','replay-core.js',...(games.some(g=>g.compressed)?['gzip-reader.cjs','gzip-transport.cjs','output-budget.cjs','gzip-native.cjs','native-accounting.cjs','native-reference-pipe.cjs','snapshot-gzip-store.cjs','byte-spans.cjs']:[])]) {
    const p=path.join(ROOT,'tools','wasm-replay',name); addFile(files,p,'/home/user/bench/tools/wasm-replay/'+name,await fileHash(p));
  }
  for(const f of files) check(await fileHash(f.local)===f.sha256,'pinned input hash mismatch');
  // Existing native custody counter, compiled via stdin as an orchestration
  // command before any replay. No additional file upload or repository copy.
  const counterSource=fs.readFileSync(path.join(ROOT,'tools/wat-microbench/cpurun.c'),'utf8');
  return {cpuMetric:metric,task:manifest.task,repeats:manifest.repeats,games,files,counterSource,counterSourceSha256:sha(counterSource),runnerSha256:await fileHash(__filename)};
}
function validateReplay(row, expected) {
  check(row?.ok===true && row.hashMode==='full' && row.hash?.ok===true,'replay full hash failed');
  for(const k of ['recorded','replayed']) check(JSON.stringify(row.hash[k])===JSON.stringify(expected.hash),'exact replay hash mismatch');
  for(const k of ['firstMark','lastMark','runCalls']) check(row[k]===expected[k],'replay '+k+' mismatch');
  check(row.marks===expected.lastMark-expected.firstMark+1 && row.flushed===false && Array.isArray(row.settings) && row.settings.length===0 && Object.keys(row.looseMismatches||{}).length===0,'changed replay rejected');
  check(Object.keys(row.counts||{}).length===Object.keys(expected.counts).length && Object.keys(expected.counts).every(k=>row.counts[k]===expected.counts[k]),'exact replay counts mismatch');
  if(expected.globalBoundaries)check(require('node:util').isDeepStrictEqual(row.globalBoundaries,expected.globalBoundaries),'all-global endpoint receipt mismatch');
  if(expected.memoryBoundaries)check(require('node:util').isDeepStrictEqual(row.memoryBoundaries,expected.memoryBoundaries),'FULL memory endpoint receipt mismatch');
  return row;
}
function shellSource(game,engine) {
  const dir='/home/user/bench/'+game.app;
  const proof=game.expected?.globalBoundaries;
  const observer=proof?`var __native=WebAssembly.Instance,__instances=[],__globals=WasmSigs.parse(__wasm).globals.filter(function(g){return g.mutable;});
WebAssembly.Instance=new Proxy(__native,{construct:function(t,args){var i=Reflect.construct(t,args,t);__instances.push(i);return i;}});
var __observer=(${globalObserver.toString()})(${JSON.stringify(proof)},__globals,__instances,WarpLog.hashWords,WarpLog.valueWords,${JSON.stringify(game.expected?.memoryBoundaries)});` : '';
  return `var __read=${engine==='v8'?'function(p){return new Uint8Array(readbuffer(p));}':"function(p){return os.file.readFile(p,'binary');}"};\n`+
    `var __base=${JSON.stringify(dir)};function __words(p){var b=__read(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);}\n`+
    `var __wasm=__read(__base+'/module.wasm');${observer}\n`+
    `var __r;try{__r=WarpReplay.run({wasm:__wasm,log:__words(__base+'/window.warp'),segment:function(n){return __words(WarpLog.segmentPath(__base+'/window.warp',n));},now:function(){return performance.now();},logWasm:${game.qualification||game.testedBuild?"__read(__base+'/recording-module.wasm')":'null'},strictCandidate:${!!game.testedBuild},hash:'full'${proof?',onMark:__observer.mark':''}${game.expected?.memoryBoundaries?',onEndpoint:__observer.memory':''}});${proof?'__r.globalBoundaries=__observer.finish();':''}${game.expected?.memoryBoundaries?'__r.memoryBoundaries=__observer.finishMemory();':''}}finally{${proof?'WebAssembly.Instance=__native;':''}}print('WARP-RESULT '+JSON.stringify(__r));`;
}
// These functions are also serialized into remote orchestration commands.
// /proc custody follows the native-supervise process-group/polling model,
// independently of guest JSON. It is not a kernel fork/exit journal. An engine
// too short to observe, a descendant, or an identity gap fails shut.
function nativeIdentity(executable,flags=[],environment={}) {
  const fs=require('fs'),cp=require('child_process'),c=require('crypto');
  const realpath=fs.realpathSync(executable),bytes=fs.readFileSync(realpath);
  if(bytes.subarray(0,4).toString('hex')!=='7f454c46')throw Error('native ELF engine required');
  const version=cp.spawnSync(realpath,[...flags,'--version'],{env:{...process.env,...environment},encoding:'utf8',timeout:5000,maxBuffer:65536});
  if(version.error||version.status!==0||version.signal||!version.stdout.trim())throw Error('native version query failed');
  return {realpath,sha256:c.createHash('sha256').update(bytes).digest('hex'),format:'ELF',version:version.stdout.trim(),flags,environment};
}
async function nativeReplay(config) {
  const fs=require('fs'),cp=require('child_process'),c=require('crypto');
  const {output:p,identity,counter,script,timeoutMs=180000}=config;
  if(config.jobSha256!==undefined&&(typeof config.jobSha256!=='string'||!/^[a-f0-9]{64}$/.test(config.jobSha256)))throw Error('invalid native receipt job binding');
  const digest=f=>c.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  if(fs.realpathSync(identity.realpath)!==identity.realpath||digest(identity.realpath)!==identity.sha256||digest(counter)!==config.counterSha256)throw Error('native identity changed before execution');
  const child=cp.spawn(counter,[identity.realpath,...identity.flags,script],{detached:true,env:{...process.env,...identity.environment},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',error=false,overflow=false,timedOut=false,observations=0,enginePid=null,token=null,descendants=[],custodyError=null;
  const descendantTokens=new Map();
  const startToken=pid=>{const s=fs.readFileSync('/proc/'+pid+'/stat','utf8');return s.slice(s.lastIndexOf(')')+2).split(/\s+/)[19];};
  const kill=()=>{
    try{process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')custodyError=e.code;}
    for(const [pid,start] of descendantTokens)try{if(startToken(pid)===start)process.kill(pid,'SIGKILL');}catch(e){if(!['ENOENT','ESRCH'].includes(e.code))custodyError=e.code;}
  };
  const collect=(which,b)=>{if(which==='stdout')stdout+=b;else stderr+=b;if(Buffer.byteLength(stdout)+Buffer.byteLength(stderr)>2097152){overflow=true;kill();}};
  child.stdout.on('data',b=>collect('stdout',b));child.stderr.on('data',b=>collect('stderr',b));
  child.on('error',()=>{error=true;});
  const children=pid=>fs.readdirSync('/proc/'+pid+'/task').flatMap(t=>fs.readFileSync('/proc/'+pid+'/task/'+t+'/children','utf8').trim().split(/\s+/).filter(Boolean).map(Number));
  const poll=()=>{
    try{
      const ids=[...new Set(children(child.pid))];
      if(!ids.length)return;
      if(ids.length!==1)throw Error('counter child ambiguity');
      const pid=ids[0],exe=fs.realpathSync('/proc/'+pid+'/exe');
      if(enginePid===null && exe===counter)return; // fork before exec
      if(exe!==identity.realpath)throw Error('actual engine executable mismatch');
      const start=startToken(pid);
      if(enginePid!==null&&(enginePid!==pid||token!==start))throw Error('engine process identity changed');
      enginePid=pid;token=start;observations++;
      const queue=children(pid);
      while(queue.length){const descendant=queue.shift();if(descendantTokens.has(descendant))continue;descendants.push(descendant);descendantTokens.set(descendant,startToken(descendant));queue.push(...children(descendant));}
      if(descendants.length)throw Error('engine descendants unsupported');
    }catch(e){if(!['ENOENT','ESRCH'].includes(e.code)){custodyError=e.message;kill();}}
  };
  const timer=setInterval(poll,1),deadline=setTimeout(()=>{timedOut=true;kill();},timeoutMs);
  const ended=await new Promise(resolve=>child.once('close',(status,signal)=>resolve({status,signal})));
  clearInterval(timer);clearTimeout(deadline);
  const termination={...ended,error,timedOut,overflow};
  let leaked=false;try{process.kill(-child.pid,0);leaked=true;kill();}catch(e){if(e.code!=='ESRCH')leaked=true;}
  const custody={schemaVersion:1,source:'independent-proc-task-children-poll',target:'engine-process',counterPid:child.pid,enginePid,startToken:token,observations,descendants:[...new Set(descendants)],descendantTokens:Object.fromEntries(descendantTokens),leaked,custodyError,identity,counterSha256:config.counterSha256,identityUnchanged:digest(identity.realpath)===identity.sha256&&digest(counter)===config.counterSha256};
  // Optional intake binding joins one job to the exact three sibling receipts.
  // Ordinary bench receipts keep their existing schema and admission defaults.
  if(config.jobSha256!==undefined){const hash=v=>c.createHash('sha256').update(v).digest('hex');custody.receiptBinding={jobSha256:config.jobSha256,stdoutSha256:hash(stdout),stderrSha256:hash(stderr),terminationSha256:hash(JSON.stringify(termination))};}
  for(const [suffix,value] of Object.entries({stdout,stderr,'termination.json':JSON.stringify(termination),'custody.json':JSON.stringify(custody)}))fs.writeFileSync(p+'.'+suffix,value);
  if(error||ended.status!==0||ended.signal||timedOut||overflow||!observations||descendants.length||leaked||custodyError||!custody.identityUnchanged)throw Error('native engine scope failed; receipts retained');
}
function remoteReplay(game,engine,label) {
  if(game.compressed){
    const inputs=require('./perf-compressed-measurement.cjs').load(require('./perf-suite.js').loadRecipe(game.directory)).inputs;
    const portable={...inputs,loaded:{...inputs.loaded,artifacts:{...inputs.loaded.artifacts,wasm:'/home/user/bench/'+game.app+'/module.wasm'}}};
    const source=require('./perf-compressed-endpoint-consumer.cjs').nativeSource(portable,engine==='v8'?'d8':'sm',game.memoryReader);
    return nodeCommand(`const fs=require('fs');const p=${JSON.stringify('/home/user/bench/results/'+label)};
fs.writeFileSync(p+'.js',${JSON.stringify(source)});
const env=JSON.parse(fs.readFileSync('/home/user/bench/results/environment.json'));
const identity=env.engines.${engine};
require('/home/user/bench/tools/wasm-replay/gzip-native.cjs').runNative({log:${JSON.stringify('/home/user/bench/'+game.app+'/window.warp')},maxSegmentBytes:${game.maxSegmentBytes},executable:identity.realpath,engineIdentity:identity,args:[...identity.flags,p+'.js'],counter:'/home/user/bench/cpurun',timeoutMs:570000}).then(r=>{
const termination={status:r.closure.code,signal:r.closure.signal,error:!!r.error,timedOut:!!r.error&&r.error.includes('deadline'),overflow:!!r.error&&r.error.includes('limit')};
r.custody.transportClosure=r.closure;
for(const [suffix,value] of Object.entries({stdout:r.stdout,stderr:r.stderr,'termination.json':JSON.stringify(termination),'custody.json':JSON.stringify(r.custody)}))fs.writeFileSync(p+'.'+suffix,value);
if(r.error)throw Error(r.error);
}).catch(e=>{console.error(e.message);process.exitCode=1;});`);
  }
  const output='/home/user/bench/results/'+label;
  return nodeCommand(`const fs=require('fs');const p=${JSON.stringify(output)};
const lib=['wasm-sigs.js','log-format.js','replay-core.js'].map(n=>fs.readFileSync('/home/user/bench/tools/wasm-replay/'+n,'utf8').replace(/^if \\(typeof module.*$/m,'')).join('\\n');
fs.writeFileSync(p+'.js',lib+'\\n'+${JSON.stringify(shellSource(game,engine))});
const env=JSON.parse(fs.readFileSync('/home/user/bench/results/environment.json','utf8'));
(${nativeReplay.toString()})({output:p,script:p+'.js',identity:env.engines.${engine},counter:'/home/user/bench/cpurun',counterSha256:env.counterSha256}).catch(e=>{console.error(e.message);process.exitCode=1;});`);
}
// Shared native-child admission; replay correctness stays with each explicit
// caller. Ordinary acceptSample below still requires full/no-settings replay.
function acceptProcess(stderr,termination,custody,identity,counterSha256,{cpuMetric:metric}={}) {
  metric=cpuMetric(metric);
  check(termination.status===0 && termination.signal===null && termination.error===false && termination.timedOut===false && termination.overflow===false,'engine termination unverified');
  const linesCpu=stderr.split(/\r?\n/).filter(l=>l.startsWith('CPURUN'));
  const m=linesCpu.length===1 && /^CPURUN (\d+) (\d+) 0$/.exec(linesCpu[0]);check(m,'missing/failed wait4 CPU receipt');
  const [userMicroseconds,systemMicroseconds]=[Number(m[1]),Number(m[2])];
  check([userMicroseconds,systemMicroseconds,userMicroseconds+systemMicroseconds].every(Number.isSafeInteger) && userMicroseconds+systemMicroseconds>0,'invalid CPU microseconds');
  check(identity?.format==='ELF' && path.isAbsolute(identity.realpath) && /^[a-f0-9]{64}$/.test(identity.sha256) && identity.version?.trim(),'native executable identity missing');
  check(custody?.schemaVersion===1 && custody.source==='independent-proc-task-children-poll' && custody.target==='engine-process' && Number.isSafeInteger(custody.enginePid) && custody.enginePid>0 && Number.isSafeInteger(custody.counterPid) && custody.counterPid>0 && custody.enginePid!==custody.counterPid && /^\d+$/.test(custody.startToken) && Number.isSafeInteger(custody.observations) && custody.observations>0 && Array.isArray(custody.descendants) && custody.descendants.length===0 && custody.leaked===false && custody.custodyError===null && custody.identityUnchanged===true && require('node:util').isDeepStrictEqual(custody.identity,identity) && /^[a-f0-9]{64}$/.test(counterSha256) && custody.counterSha256===counterSha256,'independent native no-descendant receipt required');
  const cpu={source:'process-user-system',scope:'whole-process',allThreads:true,descendants:'none',counterApi:'wait4(child).ru_utime+ru_stime',target:'engine-process',userMicroseconds,systemMicroseconds};
  return {cpu,...cpuValues(cpu,metric)};
}
function acceptSample(stdout,stderr,termination,expected,custody,identity,counterSha256,{cpuMetric:metric}={}) {
  metric=cpuMetric(metric);
  check(termination.status===0 && termination.signal===null && termination.error===false && termination.timedOut===false && termination.overflow===false,'engine termination unverified');
  const lines=stdout.split(/\r?\n/).filter(l=>l.startsWith('WARP-RESULT '));check(lines.length===1,'ambiguous replay result');
  const replay=validateReplay(JSON.parse(lines[0].slice(12)),expected);
  return {replay,...acceptProcess(stderr,termination,custody,identity,counterSha256,{cpuMetric:metric})};
}
function median(xs){const a=[...xs].sort((a,b)=>a-b);check(a.length>0 && a.length%2===1,'odd samples required');return a[a.length>>1];}
function environmentCommand(batch){
  check(sha(batch.counterSource)===batch.counterSourceSha256,'counter source changed');
  return nodeCommand(`const fs=require('fs'),cp=require('child_process'),c=require('crypto'),os=require('os');
const source=${JSON.stringify(batch.counterSource)};
cp.execFileSync('cc',['-O2','-x','c','-o','/home/user/bench/cpurun','-'],{input:source,timeout:30000});
const nativeIdentity=${nativeIdentity.toString()};
const base=process.env.HOME+'/.jsvu/engines/';
const engines={v8:nativeIdentity(base+'v8/v8',['--snapshot_blob='+base+'v8/snapshot_blob.bin','--experimental-wasm-return-call']),sm:nativeIdentity(base+'spidermonkey/spidermonkey',[],{LD_LIBRARY_PATH:base+'spidermonkey'})};
fs.writeFileSync('/home/user/bench/results/environment.json',JSON.stringify({lscpu:JSON.parse(cp.execFileSync('lscpu',['-J'],{encoding:'utf8'})),cores:os.cpus().length,architecture:os.arch(),host:os.hostname()+' '+os.platform()+' '+os.release(),engines,counterSourceSha256:c.createHash('sha256').update(source).digest('hex'),counterSha256:c.createHash('sha256').update(fs.readFileSync('/home/user/bench/cpurun')).digest('hex')}));`);
}
async function fetchResults(boat,lease,out, budgetMs=120000) {
  const until=Date.now()+budgetMs;
  const fetched=lease.nativeEvidence?await fetchNativeEvidence(boat,lease,out):[];
  for(const name of lease.results) {
    if(Date.now()>=until){fetched.push({name,error:'retrieval deadline'});continue;}
    const target=path.join(out,'remote',name);fs.mkdirSync(path.dirname(target),{recursive:true});
    if(fs.existsSync(target)){fetched.push({name,sha256:await fileHash(target)});continue;}
    try {const bytes=await boat.download(lease,'/home/user/bench/results/'+name);if(lease.nativeEvidence){const s=fs.statfsSync(out);check(s.bavail*s.bsize-bytes.length-4096>=lease.nativeEvidence.guardBytes,'retained transfer disk guard');}fs.writeFileSync(target,bytes,{flag:'wx',mode:0o600});fetched.push({name,sha256:sha(bytes)});}
    catch(e){fetched.push({name,error:e.message});}
  }
  write(path.join(out,'fetch-'+process.pid+'.json'),fetched);return fetched;
}
async function cleanup(boat,lease,out) {
  if(lease.deletedAt) return lease;
  // Never run commands against a failed runtime; fetch via file capabilities.
  const box=await boat.verify(lease,true);
  if(box===null){lease.deletedAt=new Date().toISOString();lease.deletionReceipt={status:'already-absent',verified404:true};return lease;}
  const retrieval=await fetchResults(boat,lease,out);
  const missing=retrieval.filter(r=>r.error && (lease.nativeEvidence || !r.error.includes('HTTP 404')));
  lease.missingResults=retrieval.filter(r=>r.error);
  write(path.join(out,'lease.json'),lease);
  check(missing.length===0 || Date.now()>=lease.deadline-CLEANUP_MARGIN,'unique result retrieval incomplete; independent deadline cleanup remains armed');
  await stopOwned(boat,lease,out);return lease;
}
async function stopOwned(boat,lease,out){
  let box=await boat.verify(lease),operation=null;
  if(!['archived','stopped'].includes(box.state)){
    check(!lease.stopDenied,'stop permission denied; confirmed server TTL remains armed');
    try{operation=await boat.call('POST','/sandboxes/'+lease.id+'/stop',{});}
    catch(error){if(error.code==='api_key_action_forbidden'){lease.stopDenied=true;write(path.join(out,'lease.json'),lease);}throw error;}
    const until=Date.now()+60000;
    while(Date.now()<until){box=await boat.verify(lease);if(['archived','stopped'].includes(box.state))break;await new Promise(r=>setTimeout(r,500));}
  }
  check(['archived','stopped'].includes(box.state),'stop not verified; server TTL remains armed');
  lease.stopReceipt={boxId:lease.id,verifiedState:box.state,stoppedAt:box.stoppedAt||lease.stopReceipt?.stoppedAt||null,verifiedAt:new Date().toISOString(),operationId:operation?.operation?.id||lease.stopReceipt?.operationId||null};
  write(path.join(out,'stop-receipt.json'),lease.stopReceipt);
}
function assembleRecord(game,engine,sample,environment,runnerSha256,logs){
  const perf=require('./perf-suite.js'),loaded=perf.loadRecipe(game.directory),r=loaded.recipe,projection=perf.projectCapture(loaded);
  if(game.expected.globalBoundaries)projection.expected.globalBoundaries=globalProof(loaded);
  if(game.expected?.memoryBoundaries)projection.expected.memoryBoundaries=globalProof(loaded,{memory:true});
  check(loaded.recipeSha256===game.recipeSha256,'capture changed after planning');
  check(require('node:util').isDeepStrictEqual(game.qualification,loaded.qualification?.artifact),'qualification changed after planning');
  check(require('node:util').isDeepStrictEqual(game.work,r.work) && require('node:util').isDeepStrictEqual(game.expected,projection.expected),'planned work changed');
  check(require('node:util').isDeepStrictEqual(game.presentationDenominator,projection.presentationDenominator),'presentation provenance changed');
  check(/^[a-f0-9]{64}$/.test(runnerSha256),'runner identity missing');
  const identity=environment.engines[engine],name=engine==='v8'?'d8':'spidermonkey';
  const record={schemaVersion:1,kind:'game-measurement',synthetic:false,app:r.app,commit:r.commit,recipeSha256:loaded.recipeSha256,
    ...Object.fromEntries(['input','wasm','snapshot','replay'].map(k=>[k+'Sha256',r[k].sha256])),sourcePatchSha256:r.sourcePatch&&r.sourcePatch.sha256,
    runnerSha256,engine:{name,version:identity.version,tier:'default mixed tiering (compile/restore/tier-up included)',architecture:environment.architecture,host:environment.host,executableSha256:identity.sha256},
    status:'complete',exitCode:0,signal:null,replayVerified:true,snapshotRestored:true,work:r.work,cpu:sample.cpu,
    engineTermination:{status:'verified',source:'wait4-child-receipt',exitCode:0,signal:null},correctness:sample.replay,presentationDenominator:projection.presentationDenominator,logs,
    ...(game.compressed?{compressedObservation:sample.compressedObservation,nativeAccounting:sample.nativeAccounting}:{})};
  if(game.testedBuild){
    require('./canonical-cpu-gate.cjs').verifyCandidate(game.testedBuild);
    record.testedBuild=game.testedBuild;record.commit=game.testedBuild.commit;record.wasmSha256=game.moduleSha256;
    loaded.testedBuild=game.testedBuild;
  }
  perf.validateRecord(record,loaded,name,{cpuMetric:sample.cpuMetric});return record;
}
function retainSample(batch,out,g,engine,rep,environment){
  check(sha(fs.readFileSync(__filename))===batch.runnerSha256,'runner changed since planning');
  const directory=path.join(out,'records','rep-'+rep),label=g.app+'.'+engine+'.'+rep,p=path.join(out,'remote',label+'.');
  const stdout=fs.readFileSync(p+'stdout','utf8'),stderr=fs.readFileSync(p+'stderr','utf8'),termination=json(p+'termination.json'),custody=json(p+'custody.json');
  let sample;
  if(g.compressed){
    const inputs=require('./perf-compressed-measurement.cjs').load(require('./perf-suite.js').loadRecipe(g.directory)).inputs;
    const compressedObservation=require('./perf-compressed-endpoint-consumer.cjs').acceptNative({stdout,stderr,closure:custody.transportClosure,error:termination.error?'native failure':null},inputs);
    sample={...acceptProcess(stderr,termination,custody,environment.engines[engine],environment.counterSha256,{cpuMetric:batch.cpuMetric}),
      replay:compressedObservation.result,compressedObservation,nativeAccounting:{stderr,closure:custody.transportClosure,custody}};
  }else sample=acceptSample(stdout,stderr,termination,g.expected,custody,environment.engines[engine],environment.counterSha256,{cpuMetric:batch.cpuMetric});
  const raw=JSON.stringify({stdout,stderr,termination,custody,environment,runnerSha256:batch.runnerSha256});
  fs.mkdirSync(path.join(directory,'logs'),{recursive:true});
  const log='logs/'+label+'.log';fs.writeFileSync(path.join(directory,log),raw);
  const record=assembleRecord(g,engine,sample,environment,batch.runnerSha256,[{path:log,sha256:sha(raw)}]);
  write(path.join(directory,g.app+'.'+record.engine.name+'.json'),record);
  return {app:g.app,engine,repetition:rep,cpu:sample.cpu,...cpuValues(sample.cpu,batch.cpuMetric),
    legacyPureMilliseconds:sample.replay.pureMs??null,windowMilliseconds:sample.replay.windowMs??null};
}
function progressRows(batch,completed){
  const metric=cpuMetric(batch.cpuMetric),rows=[];
  // Re-derive from raw counters and reject stale or cross-mode aliases.
  const normalized=completed.map(s=>{
    check(cpuMetric(s.cpuMetric)===metric,'sample CPU metric mismatch');
    const values=cpuValues(s.cpu,metric);
    for(const k of ['cpuMilliseconds','userCpuMilliseconds','systemCpuMilliseconds'])
      check(s[k]===undefined || s[k]===values[k],'sample CPU arithmetic mismatch');
    return {...s,...values};
  });
  for(const g of batch.games)for(const engine of ['v8','sm']){
    const observations=normalized.filter(s=>s.app===g.app&&s.engine===engine);
    if(!observations.length)continue;
    const complete=observations.length===batch.repeats;
    const samples=observations.map(s=>s.cpuMilliseconds),pure=observations.map(s=>s.legacyPureMilliseconds);
    check(observations.length<=batch.repeats,'too many samples');
    const middle=complete?[...observations].sort((a,b)=>selectedCpuMicroseconds(a.cpu,metric)-selectedCpuMicroseconds(b.cpu,metric))[batch.repeats>>1]:null;
    const cpuMs=middle?.cpuMilliseconds??null;
    const pureMs=complete&&pure.every(n=>Number.isFinite(n)&&n>0)?median(pure):null;
    rows.push({app:g.app,engine,cpuMetric:metric,complete,sampleCount:observations.length,requestedSamples:batch.repeats,presentationDenominator:g.presentationDenominator,moduleSha256:g.moduleSha256,recordingSha256:g.recordingSha256,segmentSha256:g.segmentSha256,samples,observations,
      medianCpuMilliseconds:cpuMs,medianRepetition:middle?.repetition??null,
      userCpuMilliseconds:middle?.userCpuMilliseconds??null,systemCpuMilliseconds:middle?.systemCpuMilliseconds??null,medianLegacyPureMilliseconds:pureMs,
      cpuMsPerGuestSecond:cpuMs===null?null:cpuMs*1000/g.work.guestMilliseconds,
      cpuMsPerPresentedFrame:cpuMs===null?null:cpuMs/g.work.presentedFrames,
      cpuGuestSpeedRatio:cpuMs===null?null:g.work.guestMilliseconds/cpuMs,
      cpuPresentationFpsCeiling:cpuMs===null?null:g.work.presentedFrames*1000/cpuMs,
      legacyPureGuestSpeedRatio:pureMs===null?null:g.work.guestMilliseconds/pureMs,
      legacyPurePresentationFpsCeiling:pureMs===null?null:g.work.presentedFrames*1000/pureMs,
      medianPureMs:pureMs,replaySpeed:pureMs===null?null:g.work.guestMilliseconds/pureMs,
      presents:g.work.presentedFrames,fpsCeiling:pureMs===null?null:g.work.presentedFrames*1000/pureMs,
      diagnosticScope:'medianPureMs/replaySpeed/fpsCeiling exclude host imports and startup; diagnostics, not suite CPU or achieved FPS',
      work:g.work,windowReview:g.app==='captain_claw_demo'&&g.work.replayCalls===8&&g.work.presentedFrames===2?'SUSPECT: representative gameplay window still needs verification':'reviewed canonical capture; no steady-state FPS claim'});
  }
  return rows;
}
function checkpoint(batch,out,completed){
  // Written before the next engine starts, independently of final cleanup.
  // Individual records/logs are already durable when this index is committed.
  const progress={schemaVersion:1,cpuMetric:cpuMetric(batch.cpuMetric),completedSamples:completed.length,requestedSamples:batch.games.length*2*batch.repeats,rows:progressRows(batch,completed),
    cpuScope:cpuScope(batch.cpuMetric),
    legacyPureScope:'diagnostic run export time minus host imports; excludes startup/compile/restore; never suite CPU',
    fpsScope:'ceilings from actual recorded presentation counts, not marks/runCalls or achieved browser FPS'};
  write(path.join(out,'progress.json'),progress);return progress;
}
function summarize(batch,out,environment){
  const perf=require('./perf-suite.js'),all=[];
  check(sha(fs.readFileSync(__filename))===batch.runnerSha256,'runner changed since planning');
  for(let rep=0;rep<batch.repeats;rep++){
    const directory=path.join(out,'records','rep-'+rep);fs.mkdirSync(path.join(directory,'logs'),{recursive:true});
    for(const g of batch.games)for(const engine of ['v8','sm']){
      all.push(retainSample(batch,out,g,engine,rep,environment));
    }
    const suite=batch.games.map(g=>({...perf.loadRecipe(g.directory),testedBuild:g.testedBuild}));
    // Exercise the same retained-artifact reader and aggregate gate consumers use.
    perf.aggregate(suite,perf.readRecords(directory,suite),{cpuMetric:batch.cpuMetric});
  }
  return progressRows(batch,all);
}
function api(){return new Boat(fs.readFileSync(path.join(os.homedir(),'.config/wine-ops/boat-key'),'utf8').trim());}
async function discover(boat,lease) {
  if(lease.id)return lease;
  const found=(await boat.list()).filter(b=>b.name===lease.name);check(found.length<=1,'ambiguous allocation');
  if(found.length){owned(found[0],lease);lease.id=found[0].id;lease.createdAt=found[0].createdAt;}return lease;
}
function parentAlive(pid){try{process.kill(pid,0);return true;}catch{return false;}}
async function watchdog(out,{boat=api(),lock=LOCK,registry=REGISTRY,alive=parentAlive,pollMs=1000}={}) {
  const file=path.join(out,'lease.json');
  for(;;){
    let lease=json(file);if(lease.deletedAt || lease.noAllocation)return;
    if(verifiedStop(lease) || !alive(lease.parentPid) || Date.now()>=lease.deadline-CLEANUP_MARGIN){
      try {
        await withLock(async()=>{
          lease=json(file);if(lease.deletedAt)return;
          if(!verifiedStop(lease)){
            await discover(boat,lease);
            if(lease.id){await cleanup(boat,lease,out);write(file,lease);}
            else if(!lease.allocationAttempted){lease.noAllocation=true;write(file,lease);}
            else write(path.join(out,'allocation-unknown.json'),{name:lease.name,id:null,unresolved:true});
          }
          if(lease.deletedAt || verifiedStop(lease)){
            const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));
            const result=path.join(out,'result.json'),progressFile=path.join(out,'progress.json');
            const progress=fs.existsSync(progressFile)?json(progressFile):null;
            let environment=null;try{environment=json(path.join(out,'remote','environment.json'));}catch{}
            const previous=fs.existsSync(result)?json(result):{status:'interrupted',benchmarkVerified:false,error:'owner process terminated or deadline reached; scopes closed',rows:progress?.rows||[],completedSamples:progress?.completedSamples||0,environment,cpuMetric:progress?.cpuMetric??'user+system',cpuScope:progress?.cpuScope||null,legacyPureScope:progress?.legacyPureScope||null,fpsScope:progress?.fpsScope||null,recordsDirectory:'records',recordSetsMayBePartial:true};
            const qualified=previous.benchmarkVerified && (!lease.nativeEvidence || lease.nativeEvidenceVerified===true);
            write(result,{...previous,benchmarkVerified:qualified,status:qualified?'complete':lease.nativeEvidenceFailure?'failed':previous.status,error:qualified?null:lease.nativeEvidenceFailure||previous.error,boxId:lease.id,boxState:lease.deletedAt?'deleted':lease.stopReceipt.verifiedState,createdAt:lease.createdAt||null,expiry:lease.expiry||null,hardDeadline:new Date(lease.deadline).toISOString(),deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,deletionDenied:lease.deletionDenied||previous.deletionDenied||null,missingResults:lease.missingResults||[]});
          }
        },lock);
        if(lease.deletedAt || lease.noAllocation || verifiedStop(lease))return;
      } catch(e){write(path.join(out,'watchdog-error.json'),{error:e.message,at:new Date().toISOString(),deadline:lease.deadline});}
      if(Date.now()>=lease.deadline){write(path.join(out,'watchdog-unresolved.json'),{id:lease.id,name:lease.name,deadline:lease.deadline,serverTtlSeconds:10200});return;}
      await new Promise(r=>setTimeout(r,Math.min(pollMs*10,10000)));
    }else await new Promise(r=>setTimeout(r,pollMs));
  }
}
function startGuard(out){
  // Separate OS process; survives SIGKILL of runner, no inherited PTY/pipe.
  const fd=fs.openSync(path.join(out,'watchdog.log'),'wx',0o600);
  const guard=spawn(process.execPath,[__filename,'_watchdog',out],{detached:true,stdio:['ignore',fd,fd]});fs.closeSync(fd);guard.unref();
}
async function run(batch,out,{boat=api(),lock=LOCK,registry=REGISTRY,startWatchdog=startGuard}={}) {
  cpuMetric(batch.cpuMetric);
  fs.mkdirSync(out,{recursive:false});write(path.join(out,'plan.json'),batch);
  const stamp=new Date().toISOString().replace(/[-:T]/g,'').slice(0,12);
  const startedAt=Date.now();
  const lease={name:'wine-bench-'+batch.task+'-'+stamp,id:null,startedAt,deadline:startedAt+CAP,parentPid:process.pid,results:[],deletedAt:null};
  const file=path.join(out,'lease.json');write(file,lease);
  startWatchdog(out);
  let failure=null, summaries=[],environment=null,completed=[];
  checkpoint(batch,out,completed);
  try {
    await withLock(async()=>{
      const boxes=await boat.list(),reservations=fs.existsSync(registry)?json(registry):[];capacity(boxes,reservations);
      check(!boxes.some(b=>b.name===lease.name)&&!reservations.some(r=>r.name===lease.name),'box name already reserved');
      lease.allocationAttempted=true;write(file,lease);write(registry,[...reservations,lease]);
      const j=await boat.call('POST','/sandboxes',{name:lease.name,ttlSeconds:10200});
      const b=owned(j.sandbox||j,lease);lease.id=b.id;lease.createdAt=b.createdAt;write(file,lease);write(registry,[...reservations,lease]);
      check(Number.isInteger(b.ttlSeconds) && b.ttlSeconds>0 && b.ttlSeconds<=10200,'server did not confirm bounded TTL');
      lease.expiry=new Date(Date.parse(b.createdAt)+b.ttlSeconds*1000).toISOString();write(file,lease);
    },lock);
    await boat.verify(lease);
    // Install first; no timed process can overlap engine installation/uploads.
    await boat.exec(lease,'mkdir -p /home/user/bench/results /home/user/bench/tools/wasm-replay && npx --yes jsvu --os=linux64 --engines=v8,spidermonkey',300000);
    for(const g of batch.games)await boat.exec(lease,'mkdir -p '+quote('/home/user/bench/'+g.app));
    for(const f of batch.files)await boat.upload(lease,f);
    const pins=batch.files.map(({remote,sha256})=>({remote,sha256}));
    await boat.exec(lease,nodeCommand(`const fs=require('fs'),c=require('crypto');(async()=>{for(const p of ${JSON.stringify(pins)}){const h=c.createHash('sha256');for await(const b of fs.createReadStream(p.remote))h.update(b);if(h.digest('hex')!==p.sha256)throw Error('remote pin mismatch');}console.log('all input pins verified');})().catch(()=>process.exit(1));`),180000);
    lease.results.push('environment.json');write(file,lease);
    await boat.exec(lease,environmentCommand(batch));
    await fetchResults(boat,{...lease,results:['environment.json']},out);
    environment=json(path.join(out,'remote','environment.json'));
    check(Number.isSafeInteger(environment.cores) && environment.cores>0 && Array.isArray(environment.lscpu?.lscpu) && environment.lscpu.lscpu.some(r=>r.field==='Model name:' && typeof r.data==='string' && r.data.trim()),'CPU model/core metadata missing');
    check(['v8','sm'].every(e=>environment.engines?.[e]?.format==='ELF' && path.isAbsolute(environment.engines[e].realpath) && /^[a-f0-9]{64}$/.test(environment.engines[e].sha256) && environment.engines[e].version?.trim()),'native engine identities missing');
    check(environment.counterSourceSha256===batch.counterSourceSha256 && /^[a-f0-9]{64}$/.test(environment.counterSha256),'native counter identity missing');
    for(const g of batch.games)for(let rep=0;rep<batch.repeats;rep++)for(const engine of ['v8','sm']) {
      const label=g.app+'.'+engine+'.'+rep;
      for(const suffix of ['stdout','stderr','custody.json','termination.json'])lease.results.push(label+'.'+suffix);write(file,lease);
      await boat.exec(lease,remoteReplay(g,engine,label),g.compressed?600000:240000);
      await fetchResults(boat,{...lease,results:lease.results.filter(n=>n.startsWith(label+'.'))},out);
      completed.push(retainSample(batch,out,g,engine,rep,environment));
      checkpoint(batch,out,completed);
    }
    // Only form accepted medians after EVERY exact replay and exit has passed.
    summaries=summarize(batch,out,environment);
  }catch(e){failure=e.message;write(path.join(out,'failure.json'),{at:new Date().toISOString(),message:e.message,stack:e.stack?.split('\n').slice(0,12).join('\n'),transportDiagnostics:e.transportDiagnostics||null});}
  finally {
    try{await withLock(async()=>{if(!lease.allocationAttempted){lease.noAllocation=true;write(file,lease);}else await discover(boat,lease);if(lease.id){await cleanup(boat,lease,out);write(file,lease);}const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));},lock);}
    catch(e){failure ||= e.message;write(path.join(out,'cleanup-error.json'),{error:e.message,watchdogDeadline:lease.deadline});}
  }
  if(lease.nativeEvidence && lease.nativeEvidenceVerified!==true)failure ||= lease.nativeEvidenceFailure||'native evidence unverified';
  const benchmarkVerified=summaries.length===batch.games.length*2 && summaries.every(r=>r.complete) && (!lease.nativeEvidence || lease.nativeEvidenceVerified===true);
  const result={status:failure?(benchmarkVerified?'cleanup-required':'failed'):'complete',benchmarkVerified,error:failure,boxId:lease.id,boxState:lease.deletedAt?'deleted':lease.stopReceipt?.verifiedState|| (lease.id?'unknown':lease.allocationAttempted?'unknown-allocation':null),createdAt:lease.createdAt||null,expiry:lease.expiry||null,hardDeadline:lease.allocationAttempted?new Date(lease.deadline).toISOString():null,deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,deletionDenied:lease.deletionDenied||null,missingResults:lease.missingResults||[],environment,cpuMetric:cpuMetric(batch.cpuMetric),cpuScope:cpuScope(batch.cpuMetric),records:benchmarkVerified?Array.from({length:batch.repeats},(_,i)=>'records/rep-'+i):[],completedSamples:completed.length,rows:progressRows(batch,completed)};
  write(path.join(out,'result.json'),result);check(!failure,failure);return result;
}
async function main(){
  const [cmd,a,b]=process.argv.slice(2);
  if(cmd==='_watchdog'){await watchdog(path.resolve(a));return;}
  if(cmd==='cleanup'){check(a,'owned output directory required');await cleanupExisting(path.resolve(a));return;}
  check(['plan','run'].includes(cmd)&&a,'usage: bench-box.js plan MANIFEST | run MANIFEST NEW_OUTPUT');
  const batch=await plan(json(a));
  if(cmd==='plan')console.log(JSON.stringify(batch,null,2));
  else{check(b,'new output directory required');const r=await run(batch,path.resolve(b));console.log(JSON.stringify({status:r.status,boxId:r.boxId,boxState:r.boxState}));}
}
async function cleanupExisting(out,{boat=api(),lock=LOCK,registry=REGISTRY}={}){
  await withLock(async()=>{
    const lease=json(path.join(out,'lease.json'));
    // Stop/verify only. Historical deletion denials remain untouched.
    await cleanup(boat,lease,out);write(path.join(out,'lease.json'),lease);
    const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));
    const result=path.join(out,'result.json');
    if(fs.existsSync(result)){
      const previous=json(result);
      const qualified=previous.benchmarkVerified && (!lease.nativeEvidence || lease.nativeEvidenceVerified===true);
      write(result,{...previous,benchmarkVerified:qualified,status:(lease.deletedAt||lease.stopReceipt)&&qualified?'complete':lease.nativeEvidenceFailure?'failed':previous.status,error:qualified?null:lease.nativeEvidenceFailure||previous.error,boxState:lease.deletedAt?'deleted':lease.stopReceipt?.verifiedState||'unknown',deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,deletionDenied:lease.deletionDenied||null});
    }
    check(lease.deletedAt||lease.stopReceipt,'owned box stop not verified');
  },lock);
}
module.exports={enumerateClosedProfiles,closeNativeProfiles,receiveRetained,globalProof,globalObserver,shellSource,owned,capacity,withLock,Boat,plan,validateReplay,acceptProcess,acceptSample,median,nativeIdentity,nativeReplay,environmentCommand,remoteReplay,retainSample,progressRows,cleanup,cleanupExisting,fetchResults,run,watchdog,summarize,NAME,CAP};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
