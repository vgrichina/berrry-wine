'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {fixture}=require('./helpers/native-apc-snapshot-5736.cjs'),format=require('../lib/snapshot/format'),codec=require('../lib/snapshot/codec'),{REGIONS}=require('../lib/region-map.generated');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const state=c=>{const p=format.decodeHost(c.data.subarray(c.data.indexOf(0)+1));return codec.decode(p.json,p.blobs,{classes:{ThreadManager:require('../lib/thread-manager').ThreadManager}});};
function memory(data){const n=data.readUInt32LE(),map=new Map();let off=8+Math.ceil(n/8);for(let p=0;p<n;p++)if(data[8+(p>>3)]&(1<<(p&7))){map.set(p,off);off+=4096;}assert.equal(off,data.length);return {word:a=>{const at=map.get(a>>>12);return at===undefined?0:data.readUInt32LE(at+(a&4095));},write:(a,v)=>{assert(map.has(a>>>12));data.writeUInt32LE(v>>>0,map.get(a>>>12)+(a&4095));}};}
const physical=a=>REGIONS.GUEST_BASE.base+a-0x400000;
// Every physical word is compared; differences are retained verbatim and then
// explained by the exact observed transport values. No rewritten memory image.
function diffMemory(a,b){const x=memory(a),y=memory(b),rows=[];assert.equal(a.readUInt32LE(),b.readUInt32LE());for(let p=0;p<a.readUInt32LE()*4096;p+=4){const source=x.word(p),fresh=y.word(p);if(source!==fresh)rows.push({address:p,source,fresh,region:Object.entries(REGIONS).find(([,r])=>p>=r.base&&p<r.end)?.[0]});}return rows;}
function waitWords(rows){const r=rows.filter(r=>r.type==='wait-entry').at(-1);assert(r);const e=r.entry,b=crypto.createHash('sha256').update(JSON.stringify([e.version,e.sequence,e.slot,e.handle,e.timeout,e.clock?.tick,e.clock?.domain,e.error])).digest();return new Map([28,29,30,31,34,35,36,37].map((w,i)=>[require('../lib/guest-rpc').RPC_BASE+e.slot*256+w*4,b.readUInt32LE(i*4)]));}
async function stage(dir,label,serial,exe,spec,flags,expected=37){
 const out=path.join(dir,label),workers=path.join(out,'workers');fs.mkdirSync(workers,{recursive:true});
 const avail=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1]),disk=fs.statfsSync('/home');assert(avail>=2500*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
 const wasm=path.resolve(process.env.APC5736_WASM||'build/wine-assembly.wasm'),files=['test/run.js','lib/thread-manager.js','lib/guest-thread-host.js','lib/guest-worker.js','lib/host-imports.js','lib/worker-imports.js','lib/snapshot/session.js','lib/snapshot/registry.js','lib/snapshot/wasm-state.js','lib/snapshot/format.js','lib/snapshot/codec.js','lib/snapshot/run-wiring.js','lib/guest-rpc.js','lib/snapshot/shared-heap-part.js','test/helpers/mini-pe.js','test/helpers/cli-worker-observer.cjs','test/helpers/native-apc-snapshot-5736.cjs','test/test-native-apc-snapshot-5736.cjs'];
 const pins=()=>Object.fromEntries(files.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])),before=pins(),module=sha(fs.readFileSync(wasm));
 const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--threads',...(serial?['--threads-serial']:[]),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--batch-size=1000','--thread-batch-size=1000','--max-seconds=20','--max-batches=200','--clock=batch','--tick-ms-per-batch=1','--stuck-after=0','--entropy-seed=5736','--dump=0x'+spec.state.toString(16)+':'+Object.keys(spec.fields).length*4,...flags];
 const specPath=path.join(out,'fixture.json');fs.writeFileSync(specPath,JSON.stringify({...spec,bytes:undefined}));
 fs.writeFileSync(path.join(out,'consumption.json'),JSON.stringify({node:process.version,nodePath:process.execPath,args,module,exe:sha(fs.readFileSync(exe)),snapshotInputs:Object.fromEntries(flags.filter(f=>f.startsWith('--snapshot-load=')).map(f=>[f.slice(16),sha(fs.readFileSync(f.slice(16)))])),sources:before,resources:{availableKiB:avail,freeBytes:disk.bavail*disk.bsize,weightedSlots:2,guestContexts:2}},null,2));
 let terminal,stdout='',stderr='';const attempts=[];
 for(const pair of [[1,2],[1,3],[2,3]]){const now=Date.now()/1000;const p=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${pair[0]}.lock`,'flock','-n','-E','75',`/tmp/wine-emu-slot-${pair[1]}.lock`,process.execPath,'tools/native-supervise.cjs',path.join(out,'native'),String(now+35),String(now+45),'--grace=2','--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{cwd:root,env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,CLI_WORKER_RECEIPTS:workers,APC5736_OBSERVE:'1',APC5736_SPEC:specPath,APC5736_OUT:out,NODE_OPTIONS:'--require='+path.join(__dirname,'helpers/cli-worker-observer.cjs')+' --require='+path.join(__dirname,'helpers/native-apc-snapshot-5736.cjs')},stdio:['ignore','pipe','pipe']});
 p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({pid:p.pid,code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});attempts.push({pair,...terminal});if(terminal.code!==75)break;}
 fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,attempts},null,2));assert.notEqual(terminal.code,75,'WAIT75 no runtime');
 const receipt=JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json')));assert.equal(receipt.leaked,false);assert(terminal.stdoutEOF&&terminal.stderrEOF);
 const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));fs.writeFileSync(path.join(out,'events.json'),JSON.stringify(rows,null,2));
 const joins=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joins.length);for(const w of joins){assert.notEqual(w.exit,null,w.label);assert(w.joins.length,w.label);}assert.equal(joins.filter(w=>w.label==='guest-worker').length,1);
 const ids=new Map(rows.filter(r=>r.type==='observer-start').map(r=>[r.pid,r.start]));ids.set(receipt.targetScope.rootPid,receipt.targetScope.rootStartToken);const audit=[...ids].map(([pid,start])=>{let current=null;try{current=fs.readFileSync('/proc/'+pid+'/stat','utf8').split(') ')[1].split(' ')[19];}catch(e){if(e.code!=='ENOENT')throw e;}return{pid,start,current,absentOrReused:current!==start};});fs.writeFileSync(path.join(out,'pid-audit.json'),JSON.stringify(audit));assert(audit.every(r=>r.absentOrReused));
 const after=pins();fs.writeFileSync(path.join(out,'source-after.json'),JSON.stringify(after));assert.deepEqual(after,before);assert.equal(sha(fs.readFileSync(wasm)),module);
 assert.equal(terminal.code,0,stdout+stderr);assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);assert.match(stdout,new RegExp('\\[Exit\\] code='+expected));assert.match(stdout,new RegExp('5736:'+(expected===37?'PASS':'FAIL')));
 return{out,stdout,rows,joins,terminal};
}
async function run(dir,{serial=true,controls=true}={}){
 assert(Number(process.versions.node.split('.')[0])>=24);fs.mkdirSync(dir,{recursive:true});const spec=fixture(),exe=path.join(dir,'guest.exe');fs.writeFileSync(exe,spec.bytes);
 const pending=path.join(dir,'pending.wasnap'),final=path.join(dir,'final.wasnap');
 const original=await stage(dir,'original',serial,exe,spec,['--snapshot-save=16+16:'+pending+',100+16:'+final]);
 const chunks=format.readSnapshot(pending),meta=JSON.parse(chunks.find(c=>c.tag==='META').data),mem=memory(chunks.find(c=>c.tag==='MEMM').data),fields=Object.fromEntries(Object.entries(spec.fields).map(([k,a])=>[k,mem.word(physical(a))]));
 assert.equal(fields.count,0);assert.equal(fields.phase,0);assert.equal(chunks.filter(c=>c.tag==='WRKR').length,1);assert.equal(meta.workers.workers.length,1);
 const threads=state(chunks.find(c=>c.tag==='HOST'&&c.id==='threads'));
 fs.writeFileSync(path.join(dir,'pending-state.json'),JSON.stringify({fields,threads,worker:JSON.parse(chunks.find(c=>c.tag==='WRKR').data)},null,2));
 const target=[...threads.threads.values()][0];assert.equal(target.state,'active');assert.equal(target.parkedWait.waitStackBytes,12);assert.equal(target.parkedWait.waitHandle,fields.event);assert.equal(target.parkedWait.trapped,null);
 const queue=REGIONS.LOCK_TABLE.base+0x1c0+4,head=mem.word(queue);assert(head,'actual saved pending TID2 inbox');assert.equal(mem.word(physical(head)),0);assert.equal(mem.word(physical(head+4)),0x5736abcd);assert.equal(mem.word(physical(head+20)),1);
 fs.writeFileSync(path.join(dir,'pending-proof.json'),JSON.stringify({head,queue,node:Array.from({length:6},(_,i)=>mem.word(physical(head+4*i))),wait:target.parkedWait,notificationFlag:target.userApcAlertPending,count:fields.count},null,2));
 const notification=original.rows.find(r=>r.type==='notification');assert(notification?.pending);assert.equal(notification.tid,2);assert.equal(notification.wait.waitStackBytes,12);assert.equal(notification.wait.waitHandle,fields.event);assert(original.rows.some(r=>r.type==='native-parked'&&r.count===0));
 const savedRow=original.rows.find(r=>r.type==='saved'&&r.path===pending),created=original.rows.find(r=>r.type==='worker-created'&&r.label==='guest-worker'),exited=original.rows.find(r=>r.type==='worker-exit'&&r.label==='guest-worker');assert(savedRow&&created&&exited);assert(BigInt(created.at)<BigInt(savedRow.at)&&BigInt(exited.at)>BigInt(savedRow.at),'actual native Worker live at capture');assert.equal(notification.worker,created.id);
 const registration=original.rows.find(r=>r.type==='registration');assert.equal(registration.values.get_current_thread_id,2);assert.equal(registration.worker,created.id);assert(Number.isSafeInteger(registration.endpoint));
 assert(BigInt(original.rows.find(r=>r.type==='public'&&r.text==='5736:callback').at)>BigInt(savedRow.at),'callback after pending capture');
 const freshFinal=path.join(dir,'fresh-final.wasnap'),fresh=await stage(dir,'fresh',serial,exe,spec,['--snapshot-load='+pending,'--snapshot-save=100+16:'+freshFinal]);assert.match(fresh.stdout,/\[snapshot\] loaded/);assert.doesNotMatch(fresh.stdout,/5736:queued/);
 const publicLines=s=>s.split('\n').filter(l=>l.startsWith('[5736-public]'));
 const marker=original.stdout.indexOf('[snapshot] saved batch '+meta.batch+' ');assert(marker>=0);assert.deepEqual(publicLines(fresh.stdout),publicLines(original.stdout.slice(original.stdout.indexOf('\n',marker)+1)));
 assert.equal(fresh.rows.filter(r=>r.type==='public'&&r.text==='5736:callback').length,1);
 const end=format.readSnapshot(final),after=format.readSnapshot(freshFinal);const glob=cs=>cs.filter(c=>c.tag==='GLOB').map(c=>c.data.toString());
 fs.writeFileSync(path.join(dir,'comparison.json'),JSON.stringify({pendingBatch:meta.batch,memoryOriginal:sha(end.find(c=>c.tag==='MEMM').data),memoryFresh:sha(after.find(c=>c.tag==='MEMM').data),globalsOriginal:glob(end),globalsFresh:glob(after)},null,2));
 const raw=diffMemory(end.find(c=>c.tag==='MEMM').data,after.find(c=>c.tag==='MEMM').data),wx=waitWords(original.rows),wy=waitWords(fresh.rows);
 fs.writeFileSync(path.join(dir,'final-raw-memory-diff.json'),JSON.stringify({rows:raw,masks:[],classification:'exact observed finite wait entry SHA words'},null,2));
 for(const r of raw){if(r.address===require('../lib/guest-rpc').RPC_BASE+256+11*4){assert.equal(r.fresh,r.source+1,'extra read-only adopted Worker SNAP request');}else{assert.equal(r.source,wx.get(r.address),'source transport word');assert.equal(r.fresh,wy.get(r.address),'fresh transport word');}}
 const w=JSON.parse(fs.readFileSync(path.join(fresh.out,'restored-workers.json'))).workers[0].snap,old=JSON.parse(chunks.find(c=>c.tag==='WRKR').data);assert.deepEqual(w.globals,old.globals,'all adopted native Worker mutable globals');assert.deepEqual(w.js,old.js,'all adopted native Worker JS');
 const restoredMemory=fs.readFileSync(path.join(fresh.out,'restored-memory.bin')),rd=diffMemory(chunks.find(c=>c.tag==='MEMM').data,restoredMemory);fs.writeFileSync(path.join(dir,'adoption-raw-memory-diff.json'),JSON.stringify({rows:rd,masks:[]},null,2));
 for(const r of rd){assert.equal(r.address,require('../lib/guest-rpc').RPC_BASE+256+11*4,'only adoption observation MAIL');assert.equal(r.fresh,r.source+1);}
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(fresh.out,'restored-globals.json'))),JSON.parse(chunks.find(c=>c.tag==='GLOB').data),'all adopted main mutable globals');
 const restoredHost=format.decodeHost(fs.readFileSync(path.join(fresh.out,'restored-threads.host')));assert.deepEqual(codec.decode(restoredHost.json,restoredHost.blobs,{classes:{ThreadManager:require('../lib/thread-manager').ThreadManager}}),threads,'all restored logical thread state');
 fs.writeFileSync(path.join(dir,'physical-registrations.json'),JSON.stringify({source:original.rows.filter(r=>r.type==='registration'),fresh:fresh.rows.filter(r=>r.type==='registration'),note:'endpointSequence is module local and is not serialized; no equality/inequality contract across fresh processes; no optional callExport credential contract'},null,2));
 if(controls){const outcomes=[];for(const name of ['omission','duplicate','wrongtarget','data','waitcontinuation','nonalertableprematuredelivery']){
 const cs=chunks.map(c=>({...c,data:Buffer.from(c.data),compress:true})),m=memory(cs.find(c=>c.tag==='MEMM').data);
 if(name==='omission')m.write(queue,0);
 if(name==='duplicate'){for(let i=0;i<6;i++)m.write(physical(spec.controlNode+4*i),mem.word(physical(head+4*i)));m.write(physical(spec.controlNode),head);m.write(queue,spec.controlNode);}
 if(name==='wrongtarget'){m.write(queue-4,head);m.write(queue,0);}
 if(name==='data')m.write(physical(head+4),0xbad);
 if(name==='waitcontinuation')m.write((mem.word(REGIONS.GUEST_PAGE_TABLE.base+((target.parkedWait.esp>>>10)&0x3ffffc))&0xfffff000)+(target.parkedWait.esp&4095),spec.failEntry);
 if(name==='nonalertableprematuredelivery')m.write(physical(spec.fields.count),1);
 const file=path.join(dir,name+'.wasnap');format.writeSnapshot(file,cs);format.readSnapshot(file);const result=await stage(dir,name,serial,exe,spec,['--snapshot-load='+file],254);outcomes.push({name,sha256:sha(fs.readFileSync(file)),guestExit:254,closed:result.terminal});}
 fs.writeFileSync(path.join(dir,'controls.json'),JSON.stringify(outcomes,null,2));}assert.deepEqual(glob(end),glob(after),'all final mutable globals');
 assert.deepEqual(state(end.find(c=>c.tag==='HOST'&&c.id==='threads')),state(after.find(c=>c.tag==='HOST'&&c.id==='threads')),'all final thread state');
 console.log('PASS native pending APC '+(serial?'serial':'parallel')+' original/fresh');return{original,fresh,fields,threads};
}
module.exports={run,stage,memory,state,physical};
if(require.main===module)run(path.resolve(process.env.APC5736_EVIDENCE||fs.mkdtempSync(path.join(os.tmpdir(),'apc5736-'))),{serial:!process.argv.includes('--parallel'),controls:!process.argv.includes('--no-controls')}).catch(e=>{console.error(e);process.exitCode=1;});
