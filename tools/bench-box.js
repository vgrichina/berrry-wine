#!/usr/bin/env node
'use strict';
/* Quiet original-game WARP batches. No local timing mode.
 * plan MANIFEST.json: validates/pins >=5 reviewed perf-suite recipe directories.
 * run MANIFEST.json OUTPUT: creates a unique wine-bench-TASK-YYYYMMDDHHMM box,
 *   installs jsvu v8 + sm, uploads ONLY pinned replay inputs and wasm-replay JS,
 *   verifies every repetition, fetches receipts, then deletes in finally.
 * cleanup OUTPUT: explicitly retry owned-box deletion after permissions change.
 * Manifest: {task, recipes:[directory,...], repeats:5} (5..31 odd repeats).
 * All CPU is whole engine process (startup/compile/restore/hash included),
 * measured by GNU time child user+system. No elapsed-time performance claims.
 * A detached watchdog starts BEFORE allocation; on parent death or its deadline
 * it fetches known unique results before deleting. Server TTL is also <=3h.
 * Locks/reservations are shared across invocations on this ops host. Listing
 * every API page counts all nondeleted wine-bench-* boxes globally, including
 * stopped/archived ones. Unknown allocation keeps its reservation, fails shut.
 * Credentials and signed transfer URLs are never stored in receipts/errors.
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
function capacity(boxes, reservations) {
  check(Array.isArray(boxes), 'unrecognized sandbox list');
  const active = boxes.filter(b => b.name?.startsWith('wine-bench-') && b.state !== 'deleted');
  const unmatched = reservations.filter(r => !r.deletedAt && !active.some(b => b.name === r.name));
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
  async exec(lease, command, timeoutMs=120000) {
    check(Date.now()+timeoutMs < lease.deadline-CLEANUP_MARGIN, 'insufficient box lifetime');
    await this.verify(lease);
    const route='/sandboxes/'+lease.id+'/commands', due=Date.now()+timeoutMs;
    const j=await this.call('POST',route,{command,detached:true,timeoutSeconds:Math.ceil(timeoutMs/1000)});
    check(j.success===true && j.type==='command.started' && j.command===command && typeof j.startedAt==='string' && Number.isSafeInteger(j.processId) && j.processId>0,'remote command start UNKNOWN; scope closed');
    const identity={processId:j.processId,command:j.command,startedAt:j.startedAt};
    while(Date.now()<due){
      const r=await this.call('GET',route+'/'+j.processId+'?tailBytes=1048576');
      check(r.known===true && Object.keys(identity).every(k=>r[k]===identity[k]),'remote command identity UNKNOWN; scope closed');
      if(r.status==='exited'){
        check(r.exitCode===0 && r.stdoutTruncated===false && r.stderrTruncated===false && !r.signal && !r.oomKilled && typeof r.stdout==='string','remote command failed/UNKNOWN; scope closed');return r.stdout;
      }
      check(r.status==='running','remote command UNKNOWN; scope closed');
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    throw Error('remote command deadline; scope closed');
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
}
const quote = s => "'"+s.replace(/'/g,"'\\''")+"'";
const nodeCommand = source => 'node -e '+quote(source);
function addFile(files, local, remote, expected) {
  check(fs.lstatSync(local).isFile() && !fs.lstatSync(local).isSymbolicLink(), 'regular input required');
  check(/\.(wasm|wasnap|warp)(\.s[1-9]\d*)?$/.test(local) || local.startsWith(path.join(ROOT,'tools','wasm-replay')), 'non replay input rejected');
  files.push({local:fs.realpathSync(local),remote,sha256:expected});
}
async function plan(manifest) {
  check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.task), 'invalid task name');
  check(Number.isInteger(manifest.repeats) && manifest.repeats>=5 && manifest.repeats<=31 && manifest.repeats%2===1, '5..31 odd repetitions required');
  check(Array.isArray(manifest.recipes) && manifest.recipes.length>=5, 'at least five verified gameplay captures required before allocation');
  const suite=require('./perf-suite.js'), files=[], games=[];
  for(const directory of manifest.recipes) {
    const l=suite.loadRecipe(path.resolve(directory));
    const e=json(l.artifacts.evidence), r=l.recipe, w=e.replayWindow;
    check(w && Array.isArray(w.hash) && w.hash.length===2 && w.hash.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff), r.app+': missing full replay hash');
    check(w.firstMark===r.work.startBatch && w.lastMark===r.work.endBatch && w.runCalls===r.work.replayCalls, r.app+': replay call/mark mismatch');
    check(w.counts && ['xcalls','icalls','mem','memBytes','insts'].every(k=>Number.isSafeInteger(w.counts[k])&&w.counts[k]>=0), 'complete crossing counts required');
    const remote='/home/user/bench/'+r.app;
    addFile(files,l.artifacts.wasm,remote+'/module.wasm',r.wasm.sha256);
    addFile(files,l.artifacts.snapshot,remote+'/game.wasnap',r.snapshot.sha256);
    addFile(files,l.artifacts.replay,remote+'/window.warp',r.replay.sha256);
    check(Array.isArray(e.replaySegments),'explicit replay segment list required');
    for(const [i,s] of e.replaySegments.entries()){
      check(s.path===r.replay.path+'.s'+(i+1),'noncontiguous replay segment chain');
      const segment=fs.realpathSync(path.join(l.directory,s.path));
      check(segment.startsWith(fs.realpathSync(l.directory)+path.sep) && /^[a-f0-9]{64}$/.test(s.sha256) && await fileHash(segment)===s.sha256,'segment identity mismatch');
      addFile(files,segment,remote+'/window.warp.s'+(i+1),s.sha256);
    }
    check(!fs.existsSync(l.artifacts.replay+'.s'+(e.replaySegments.length+1)), 'unpinned replay segment present');
    games.push({app:r.app,commit:r.commit,recipeSha256:l.recipeSha256,work:r.work,expected:w,moduleSha256:r.wasm.sha256,recordingSha256:r.replay.sha256,segmentSha256:e.replaySegments.map(s=>s.sha256)});
  }
  check(new Set(games.map(g=>g.app)).size===games.length,'duplicate game in batch');
  // Only standalone WARP JS dependencies are needed; no C compiler helper,
  // game files, input scripts, captures, source patches, or repository copy.
  for(const name of ['wasm-sigs.js','log-format.js','replay-core.js']) {
    const p=path.join(ROOT,'tools','wasm-replay',name); addFile(files,p,'/home/user/bench/tools/wasm-replay/'+name,await fileHash(p));
  }
  for(const f of files) check(await fileHash(f.local)===f.sha256,'pinned input hash mismatch');
  return {task:manifest.task,repeats:manifest.repeats,games,files};
}
function validateReplay(row, expected) {
  check(row?.ok===true && row.hashMode==='full' && row.hash?.ok===true,'replay full hash failed');
  for(const k of ['recorded','replayed']) check(JSON.stringify(row.hash[k])===JSON.stringify(expected.hash),'exact replay hash mismatch');
  for(const k of ['firstMark','lastMark','runCalls']) check(row[k]===expected[k],'replay '+k+' mismatch');
  check(row.marks===expected.lastMark-expected.firstMark+1 && row.flushed===false && Array.isArray(row.settings) && row.settings.length===0 && Object.keys(row.looseMismatches||{}).length===0,'changed replay rejected');
  check(Object.keys(row.counts||{}).length===Object.keys(expected.counts).length && Object.keys(expected.counts).every(k=>row.counts[k]===expected.counts[k]),'exact replay counts mismatch');
  return row;
}
function shellSource(game,engine) {
  const dir='/home/user/bench/'+game.app;
  return `var __read=${engine==='v8'?'function(p){return new Uint8Array(readbuffer(p));}':"function(p){return os.file.readFile(p,'binary');}"};\n`+
    `var __base=${JSON.stringify(dir)};function __words(p){var b=__read(p);return new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);}\n`+
    `var __r=WarpReplay.run({wasm:__read(__base+'/module.wasm'),log:__words(__base+'/window.warp'),segment:function(n){return __words(WarpLog.segmentPath(__base+'/window.warp',n));},now:function(){return performance.now();},hash:'full'});print('WARP-RESULT '+JSON.stringify(__r));`;
}
// Sent as an orchestration command, never as a repo or game-file copy.
// This helper executes one engine and saves every stdout/stderr/CPU receipt
// before returning. GNU time reports the child process and all of its threads.
function remoteReplay(game,engine,label) {
  const output='/home/user/bench/results/'+label;
  return nodeCommand(`const fs=require('fs'),cp=require('child_process');const p=${JSON.stringify(output)};
const lib=['wasm-sigs.js','log-format.js','replay-core.js'].map(n=>fs.readFileSync('/home/user/bench/tools/wasm-replay/'+n,'utf8').replace(/^if \\(typeof module.*$/m,'')).join('\\n');
fs.writeFileSync(p+'.js',lib+'\\n'+${JSON.stringify(shellSource(game,engine))});
const r=cp.spawnSync('/usr/bin/time',['-f','%U %S %x','-o',p+'.cpu',process.env.HOME+'/.jsvu/bin/${engine}',${engine==='v8'?"'--experimental-wasm-return-call',":''}p+'.js'],{encoding:'utf8',timeout:180000,maxBuffer:2097152,killSignal:'SIGKILL'});
fs.writeFileSync(p+'.stdout',r.stdout||'');fs.writeFileSync(p+'.stderr',r.stderr||'');
fs.writeFileSync(p+'.termination.json',JSON.stringify({status:r.status,signal:r.signal,error:r.error?true:false}));
console.log(JSON.stringify({status:r.status,signal:r.signal,error:r.error?true:false}));if(r.status!==0||r.signal||r.error)process.exit(1);`);
}
function acceptSample(stdout,cpu,termination,expected) {
  check(termination.status===0 && termination.signal===null && termination.error===false,'engine termination unverified');
  const lines=stdout.split(/\r?\n/).filter(l=>l.startsWith('WARP-RESULT '));check(lines.length===1,'ambiguous replay result');
  const replay=validateReplay(JSON.parse(lines[0].slice(12)),expected);
  const m=/^(\d+\.\d+) (\d+\.\d+) 0\s*$/.exec(cpu);check(m,'missing/failed engine CPU receipt');
  const cpuMilliseconds=Math.round((Number(m[1])+Number(m[2]))*1000);check(cpuMilliseconds>0,'empty CPU sample');
  return {replay,cpuMilliseconds};
}
function median(xs){const a=[...xs].sort((a,b)=>a-b);check(a.length>0 && a.length%2===1,'odd samples required');return a[a.length>>1];}
async function fetchResults(boat,lease,out, budgetMs=120000) {
  const until=Date.now()+budgetMs;
  const fetched=[];
  for(const name of lease.results) {
    if(Date.now()>=until){fetched.push({name,error:'retrieval deadline'});continue;}
    const target=path.join(out,'remote',name);fs.mkdirSync(path.dirname(target),{recursive:true});
    if(fs.existsSync(target)){fetched.push({name,sha256:await fileHash(target)});continue;}
    try {const bytes=await boat.download(lease,'/home/user/bench/results/'+name);fs.writeFileSync(target,bytes,{flag:'wx',mode:0o600});fetched.push({name,sha256:sha(bytes)});}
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
  const missing=retrieval.filter(r=>r.error && !r.error.includes('HTTP 404'));
  check(missing.length===0 || Date.now()>=lease.deadline-CLEANUP_MARGIN,'unique result retrieval incomplete; independent deadline cleanup remains armed');
  lease.missingResults=retrieval.filter(r=>r.error);
  if(lease.deletionDenied){await stopOwned(boat,lease,out);return lease;}
  let receipt;
  try{receipt=await boat.call('DELETE','/sandboxes/'+lease.id);}
  catch(error){
    if(error.code!=='api_key_action_forbidden')throw error;
    lease.deletionDenied={code:error.code,action:'sandbox.delete',at:new Date().toISOString()};
    write(path.join(out,'deletion-denied.json'),{boxId:lease.id,...lease.deletionDenied});
    write(path.join(out,'lease.json'),lease);
    await stopOwned(boat,lease,out);return lease;
  }
  const gone=await boat.verify(lease,true);check(gone===null || gone.state==='deleted','deletion not verified');
  lease.deletedAt=new Date().toISOString();lease.deletionReceipt={status:'deleted',response:{type:receipt.type||null,success:receipt.success??null},verifiedState:gone?.state||'absent'};
  write(path.join(out,'deletion-receipt.json'),{boxId:lease.id,deletedAt:lease.deletedAt,...lease.deletionReceipt});return lease;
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
  lease.stopReceipt={boxId:lease.id,verifiedState:box.state,stoppedAt:box.stoppedAt||null,verifiedAt:new Date().toISOString(),operationId:operation?.operation?.id||null};
  write(path.join(out,'stop-receipt.json'),lease.stopReceipt);
}
function summarize(batch,out){
  const rows=[];
  for(const g of batch.games)for(const engine of ['v8','sm']){
    const samples=[];
    for(let rep=0;rep<batch.repeats;rep++){
      const p=path.join(out,'remote',g.app+'.'+engine+'.'+rep+'.');
      samples.push(acceptSample(fs.readFileSync(p+'stdout','utf8'),fs.readFileSync(p+'cpu','utf8'),json(p+'termination.json'),g.expected).cpuMilliseconds);
    }
    const cpuMs=median(samples);rows.push({app:g.app,engine,moduleSha256:g.moduleSha256,recordingSha256:g.recordingSha256,segmentSha256:g.segmentSha256,samples,medianCpuMilliseconds:cpuMs,cpuMsPerGuestSecond:cpuMs*1000/g.work.guestMilliseconds,cpuMsPerPresentedFrame:cpuMs/g.work.presentedFrames,work:g.work});
  }
  return rows;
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
    let lease=json(file);if(lease.deletedAt || lease.noAllocation || lease.deletionDenied&&lease.stopReceipt)return;
    if(!alive(lease.parentPid) || Date.now()>=lease.deadline-CLEANUP_MARGIN){
      try {
        await withLock(async()=>{
          lease=json(file);if(lease.deletedAt)return;
          await discover(boat,lease);
          if(lease.id){await cleanup(boat,lease,out);write(file,lease);}
          else if(!lease.allocationAttempted){lease.noAllocation=true;write(file,lease);}
          else write(path.join(out,'allocation-unknown.json'),{name:lease.name,id:null,unresolved:true});
          if(lease.deletedAt || lease.deletionDenied&&lease.stopReceipt){
            const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));
            const result=path.join(out,'result.json');
            if(fs.existsSync(result))write(result,{...json(result),boxId:lease.id,boxState:lease.deletedAt?'deleted':lease.stopReceipt.verifiedState,createdAt:lease.createdAt||null,deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,missingResults:lease.missingResults||[]});
          }
        },lock);
        if(lease.deletedAt || lease.noAllocation || lease.deletionDenied&&lease.stopReceipt)return;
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
  fs.mkdirSync(out,{recursive:false});write(path.join(out,'plan.json'),batch);
  const stamp=new Date().toISOString().replace(/[-:T]/g,'').slice(0,12);
  const startedAt=Date.now();
  const lease={name:'wine-bench-'+batch.task+'-'+stamp,id:null,startedAt,deadline:startedAt+CAP,parentPid:process.pid,results:[],deletedAt:null};
  const file=path.join(out,'lease.json');write(file,lease);
  startWatchdog(out);
  let failure=null, summaries=[],environment=null;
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
    await boat.exec(lease,nodeCommand(`const fs=require('fs'),cp=require('child_process'),c=require('crypto');const run=(p,a)=>cp.execFileSync(p,a,{encoding:'utf8'}).trim();const engines={};for(const e of ['v8','sm']){const p=process.env.HOME+'/.jsvu/bin/'+e;engines[e]={version:run(p,['--version']),wrapperSha256:c.createHash('sha256').update(fs.readFileSync(p)).digest('hex')};}fs.writeFileSync('/home/user/bench/results/environment.json',JSON.stringify({lscpu:JSON.parse(run('lscpu',['-J'])),cores:osCores(),engines}));function osCores(){return require('os').cpus().length;}`));
    await fetchResults(boat,{...lease,results:['environment.json']},out);
    environment=json(path.join(out,'remote','environment.json'));
    check(Number.isSafeInteger(environment.cores) && environment.cores>0 && Array.isArray(environment.lscpu?.lscpu) && environment.lscpu.lscpu.some(r=>r.field==='Model name:' && typeof r.data==='string' && r.data.trim()),'CPU model/core metadata missing');
    check(['v8','sm'].every(e=>typeof environment.engines?.[e]?.version==='string' && environment.engines[e].version.trim()),'engine versions missing');
    for(const g of batch.games)for(let rep=0;rep<batch.repeats;rep++)for(const engine of ['v8','sm']) {
      const label=g.app+'.'+engine+'.'+rep;
      for(const suffix of ['stdout','stderr','cpu','termination.json'])lease.results.push(label+'.'+suffix);write(file,lease);
      await boat.exec(lease,remoteReplay(g,engine,label),240000);
      await fetchResults(boat,{...lease,results:lease.results.filter(n=>n.startsWith(label+'.'))},out);
      const read=s=>fs.readFileSync(path.join(out,'remote',label+'.'+s),'utf8');
      acceptSample(read('stdout'),read('cpu'),JSON.parse(read('termination.json')),g.expected);
    }
    // Only form accepted medians after EVERY exact replay and exit has passed.
    summaries=summarize(batch,out);
  }catch(e){failure=e.message;}
  finally {
    try{await withLock(async()=>{if(!lease.allocationAttempted){lease.noAllocation=true;write(file,lease);}else await discover(boat,lease);if(lease.id){await cleanup(boat,lease,out);write(file,lease);}const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));},lock);}
    catch(e){failure ||= e.message;write(path.join(out,'cleanup-error.json'),{error:e.message,watchdogDeadline:lease.deadline});}
  }
  if(lease.deletionDenied)failure||='Boat key cannot perform sandbox.delete; owned box stopped; owner deletion required';
  const benchmarkVerified=summaries.length===batch.games.length*2;
  const result={status:failure?(benchmarkVerified?'cleanup-required':'failed'):'complete',benchmarkVerified,error:failure,boxId:lease.id,boxState:lease.deletedAt?'deleted':lease.stopReceipt?.verifiedState|| (lease.id?'unknown':lease.allocationAttempted?'unknown-allocation':null),createdAt:lease.createdAt||null,expiry:lease.expiry||null,hardDeadline:lease.allocationAttempted?new Date(lease.deadline).toISOString():null,deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,deletionDenied:lease.deletionDenied||null,missingResults:lease.missingResults||[],environment,cpuScope:'whole engine process user+system; startup, compile, restore, tier-up and verification included; GNU time 10ms resolution',rows:benchmarkVerified?summaries:[]};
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
    // This explicit command is for a changed permission state; the watchdog
    // never clears a denial or retries a forbidden deletion by itself.
    delete lease.deletionDenied;
    await cleanup(boat,lease,out);write(path.join(out,'lease.json'),lease);
    const rs=fs.existsSync(registry)?json(registry):[];write(registry,rs.map(r=>r.name===lease.name?lease:r));
    const result=path.join(out,'result.json');
    if(fs.existsSync(result)){
      const previous=json(result);
      write(result,{...previous,status:lease.deletedAt&&previous.benchmarkVerified?'complete':previous.status,error:lease.deletedAt&&previous.benchmarkVerified?null:previous.error,boxState:lease.deletedAt?'deleted':lease.stopReceipt?.verifiedState||'unknown',deletedAt:lease.deletedAt,deletionReceipt:lease.deletionReceipt||null,stopReceipt:lease.stopReceipt||null,deletionDenied:lease.deletionDenied||null});
    }
    check(lease.deletedAt,'sandbox.delete permission still unavailable; owned box stopped');
  },lock);
}
module.exports={owned,capacity,withLock,Boat,plan,validateReplay,acceptSample,median,remoteReplay,cleanup,cleanupExisting,fetchResults,run,watchdog,summarize,NAME,CAP};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
