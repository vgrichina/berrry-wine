'use strict';

// Run with Node 24 and a built module. Evidence destination is caller supplied;
// tracked tests never consume retained run folders.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { fixture } = require('./helpers/readfileex-alertable-snapshot-5664.cjs');
const format = require('../lib/snapshot/format');
const { REGIONS } = require('../lib/region-map.generated');
const root = path.resolve(__dirname, '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function inspect(file, spec) {
  const chunks = format.readSnapshot(file);
  const mem = chunks.find(c => c.tag === 'MEMM').data;
  const pages = mem.readUInt32LE(0), bitmapLength = Math.ceil(pages/8);
  const rows = new Map(); let offset = 8+bitmapLength;
  for (let page=0; page<pages; page++) if (mem[8+(page>>3)] & (1<<(page&7))) {
    rows.set(page, offset); offset += 4096;
  }
  assert.equal(offset, mem.length);
  const byte = address => {
    const at = rows.get(address>>>12); return at === undefined ? 0 : mem[at+(address&4095)];
  };
  const guest = address => REGIONS.GUEST_BASE.base + address - 0x400000;
  const word = address => Buffer.from(Array.from({length:4}, (_, i)=>byte(guest(address)+i))).readUInt32LE();
  const fields = Object.fromEntries(Object.entries(spec.fields).map(([k,v])=>[k,word(v)]));
  const globals = chunks.filter(c=>c.tag==='GLOB').map(c=>({id:c.id,sha256:sha(c.data)}));
  return { chunks, fields, globals, memorySHA256:sha(mem), meta:JSON.parse(chunks.find(c=>c.tag==='META').data),
    destination:Array.from({length:16},(_,i)=>byte(guest(spec.dest)+i)),
    overlapped:Array.from({length:20},(_,i)=>byte(guest(spec.ov)+i)) };
}

async function stage(dir, label, exe, wasm, flags, mode = [], expectedGuestExit = 37) {
  const out = path.join(dir,label); fs.mkdirSync(out,{recursive:true});
  const workers = path.join(out,'workers'); fs.mkdirSync(workers);
  const available = Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1])*1024;
  const disk = fs.statfsSync('/home');
  assert(available>=2500*1024*1024 && disk.bavail*disk.bsize>1560000000,'resource floor');
  const args = ['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build',
    ...(mode.length?mode:['--no-threads']),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio',
    '--batch-size=1000','--max-seconds=20','--max-batches=200', '--clock=batch',
    '--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5664',...flags];
  const sourceFiles = ['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/host-imports.js',
    'lib/filesystem.js','lib/snapshot/session.js','lib/snapshot/wasm-state.js',
    'src/09a7d-handlers-shell-file.wat','test/helpers/readfileex-alertable-snapshot-5664.cjs',
    'test/test-readfileex-alertable-snapshot-5664.cjs'];
  fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,
    module:sha(fs.readFileSync(wasm)),exe:sha(fs.readFileSync(exe)),
    sources:Object.fromEntries(sourceFiles.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))]))},null,2));
  let terminal, stdout='', stderr='', admitted=false;
  for (const slot of [1,2,3]) {
    const now=Date.now()/1000;
    const proc = spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${slot}.lock`,process.execPath,
      'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),
      '--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{
      cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,
        CLI_WORKER_RECEIPTS:workers,APC5664_TRANSCRIPT:'1',
        NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+
          ' --require='+path.join(__dirname,'helpers/readfileex-alertable-snapshot-5664.cjs')},
      stdio:['ignore','pipe','pipe']});
    proc.stdout.on('data',b=>stdout+=b); proc.stderr.on('data',b=>stderr+=b);
    terminal = await new Promise((resolve,reject)=>{
      proc.once('error',reject); proc.once('close',(code,signal)=>resolve({code,signal,
        stdoutEOF:proc.stdout.readableEnded,stderrEOF:proc.stderr.readableEnded}));
    });
    if (terminal.code!==75) { admitted=true; break; }
  }
  fs.writeFileSync(path.join(out,'stdout.log'),stdout); fs.writeFileSync(path.join(out,'stderr.log'),stderr);
  fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({args,terminal,admitted},null,2));
  assert(admitted,'WAIT: all emulator slots occupied; no guest runtime launched');
  const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));
  assert.equal(receipt.leaked,false); assert.equal(terminal.code,0,stdout+stderr);
  assert(terminal.stdoutEOF&&terminal.stderrEOF);
  for (const pid of receipt.tracked) assert.throws(()=>process.kill(pid,0),/ESRCH/);
  const workerRows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8')
    .trim().split('\n').map(JSON.parse));
  const joins=workerRows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);
  assert(joins.length>0,'actual infrastructure Worker observations');
  for (const w of joins) { assert.notEqual(w.exit,null,w.label); assert(w.joins.length,w.label+' terminate join'); }
  fs.writeFileSync(path.join(out,'joins.json'),JSON.stringify(joins,null,2));
  assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
  assert.match(stdout,new RegExp('\\[Exit\\] code='+expectedGuestExit));
  if(expectedGuestExit===37) { assert.match(stdout,/5664:PASS/);assert.doesNotMatch(stdout,/5664:FAIL/); }
  else { assert.match(stdout,/5664:FAIL/);assert.doesNotMatch(stdout,/5664:PASS/); }
  return {stdout, joins, guestExit:expectedGuestExit, terminal};
}

// Re-encode checksummed negative fixtures; no production fingerprint, refusal,
// digest or mirror check is disabled. The guest's public result must turn RED.
async function controls(dir, wasm) {
  const spec=fixture(),exe=path.join(dir,'resident.exe');
  const facts=JSON.parse(fs.readFileSync(path.join(root,'build/watx-facts.json')));
  assert.equal(sha(fs.readFileSync(wasm)),facts.artifact.sha256,'control global identities match consumed module');
  const mutable=facts.module.globals.filter(g=>g.mutable);
  const ordinal=name=>{const at=mutable.findIndex(g=>g.name===name);assert(at>=0,name);return at;};
  const originals=format.readSnapshot(path.join(dir,'pending.wasnap'));
  const glob=JSON.parse(originals.find(c=>c.tag==='GLOB').data);
  const head=glob[0][ordinal('$io_apc_head')];assert(head>0);
  const rows=[];
  for(const name of ['omitted-queue-globals','duplicate-callback','wrong-thread','wrong-error',
    'wrong-count','wrong-overlapped','prefix-replay','wrong-data','stale-callback-return']) {
    const chunks=originals.map(c=>({...c,data:Buffer.from(c.data),compress:true}));
    const globals=JSON.parse(chunks.find(c=>c.tag==='GLOB').data);
    const mem=chunks.find(c=>c.tag==='MEMM').data;
    const write=(address,value)=>{
      const physical=REGIONS.GUEST_BASE.base+address-0x400000,pg=physical>>>12;
      assert(mem[8+(pg>>3)]&(1<<(pg&7)),'mutation uses resident saved page');
      let offset=8+Math.ceil(mem.readUInt32LE()/8);
      for(let page=0;page<pg;page++)if(mem[8+(page>>3)]&(1<<(page&7)))offset+=4096;
      mem.writeUInt32LE(value>>>0,offset+(physical&4095));
    };
    if(name==='omitted-queue-globals')for(const n of ['$io_apc_head','$io_apc_tail'])globals[0][ordinal(n)]=0;
    if(name==='duplicate-callback')write(head,head);
    if(name==='wrong-thread')globals[0][ordinal('$current_thread_id')]=2;
    if(name==='wrong-error')write(head+4,38);
    if(name==='wrong-count')write(head+8,2);
    if(name==='wrong-overlapped')write(head+12,spec.ov+4);
    if(name==='prefix-replay')write(spec.fields.prefix,2);
    if(name==='wrong-data')write(spec.dest,0x000e0d0c);
    if(name==='stale-callback-return')write(spec.fields.callbackReturn,1);
    chunks.find(c=>c.tag==='GLOB').data=Buffer.from(JSON.stringify(globals));
    const file=path.join(dir,name+'.wasnap');format.writeSnapshot(file,chunks);
    const actual=await stage(dir,name,exe,wasm,['--snapshot-load='+file],[],254);
    rows.push({name,guestExit:actual.guestExit,publicFail:true});
  }
  fs.writeFileSync(path.join(dir,'negative-controls.json'),JSON.stringify(rows,null,2));
  return rows;
}

async function run(dir, { worker=false, wait='SleepEx', targetTid=2, reuse=false, checkpoints=[5,20,40], mode=[], label='cooperative' }={}) {
  assert(Number(process.versions.node.split('.')[0])>=24,'Node 24 is required for retained zstd snapshots');
  fs.mkdirSync(dir,{recursive:true});
  const spec=fixture({worker,wait,targetTid,reuse}),exe=path.join(dir,'resident.exe');fs.writeFileSync(exe,spec.bytes);
  fs.writeFileSync(path.join(dir,'fixture.json'),JSON.stringify({...spec,bytes:undefined},null,2));
  const wasm=path.resolve(process.env.APC5664_WASM||path.join(root,'build/wine-assembly.wasm'));
  const pending=path.join(dir,'pending.wasnap'),nested=path.join(dir,'callback.wasnap'),final=path.join(dir,'final.wasnap');
  const [pendingBatch,callbackBatch,finalBatch]=checkpoints;
  const original=await stage(dir,'original',exe,wasm,[`--snapshot-save=${pendingBatch}:${pending},${callbackBatch}:${nested},${finalBatch}:${final}`],mode);
  const a=inspect(pending,spec),b=inspect(nested,spec),end=inspect(final,spec);
  assert.equal(a.fields.stage,1,'snapshot has queued ReadFileEx before alertable delivery');
  assert.equal(a.fields.callbacks,0); assert.equal(a.fields.prefix,1);
  assert.equal(b.fields.stage,2,'snapshot is inside genuinely sleeping guest callback');
  assert.equal(b.fields.callbacks,1); assert.equal(b.fields.returned,0);assert.equal(b.fields.callbackReturn,0);
  assert.equal(end.fields.stage,3);assert.equal(end.fields.callbacks,1);assert.equal(end.fields.returned,1);
  assert.equal(end.fields.callbackReturn,1);assert.equal(end.fields.suffix,1);
  const results=[];
  for (const [name,file,saved] of [['pending',pending,a],['callback',nested,b]]) {
    const after=path.join(dir,name+'-final.wasnap');
    const fresh=await stage(dir,name+'-fresh',exe,wasm,[`--snapshot-load=${file}`,`--snapshot-save=${finalBatch}:${after}`],mode);
    assert.match(fresh.stdout,/\[snapshot\] loaded/); assert.doesNotMatch(fresh.stdout,/5664:prefix/,'no prefix replay');
    assert.equal((fresh.stdout.match(/\[5664-public\] 5664:callback\n/g)||[]).length,name==='pending'?1:0,'callback entry exactly once');
    const publicLines = text => text.split('\n').filter(line=>line.startsWith('[5664-public]'));
    const marker = `[snapshot] saved batch ${name==='pending'?pendingBatch:callbackBatch} `;
    const suffix = original.stdout.slice(original.stdout.indexOf('\n',original.stdout.indexOf(marker))+1);
    assert.deepEqual(publicLines(fresh.stdout),publicLines(suffix),'exact public debug suffix including callback-return');
    const actual=inspect(after,spec);
    assert.deepEqual(actual.fields,end.fields); assert.deepEqual(actual.destination,end.destination);
    assert.deepEqual(actual.overlapped,end.overlapped);
    assert.equal(actual.memorySHA256,end.memorySHA256,'all final WASM memory');
    assert.deepEqual(actual.globals,end.globals,'all final instance globals');
    const workerGlobals = chunks => chunks.filter(c=>c.tag==='WRKR').map(c=>
      ({id:c.id,globals:JSON.parse(c.data).globals}));
    assert.deepEqual(workerGlobals(actual.chunks),workerGlobals(end.chunks),'all final actual Worker globals');
    assert.deepEqual(actual.meta.fingerprint,end.meta.fingerprint);
    results.push({name,savedFields:saved.fields,finalFields:actual.fields,memorySHA256:actual.memorySHA256,
      globals:actual.globals,guestExit:fresh.guestExit,guestWorkers:fresh.joins.filter(w=>w.label==='guest-worker').length});
  }
  const result={label,worker,wait,targetTid:spec.targetTid,reuse,checkpoints,originalGuestExit:original.guestExit,results};
  fs.writeFileSync(path.join(dir,'outcome.json'),JSON.stringify(result,null,2));
  console.log('PASS '+label+' resident ReadFileEx queued and sleeping-callback fresh snapshots, exit37');
  return result;
}

module.exports={run,stage,inspect,controls};
if(require.main===module) {
  const supplied=process.env.APC5664_EVIDENCE;
  const dir=supplied||fs.mkdtempSync(path.join(os.tmpdir(),'wine-apc5664-'));
  run(dir).then(()=>controls(dir,path.resolve(process.env.APC5664_WASM||path.join(root,'build/wine-assembly.wasm'))))
    .then(()=>{if(!supplied)fs.rmSync(dir,{recursive:true,force:true});},error=>{console.error(error);process.exitCode=1;});
}
