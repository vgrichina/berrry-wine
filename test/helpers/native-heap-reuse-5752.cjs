'use strict';
// Authored Win98 guest heap/thread compatibility. No host input or game binary.
function fixture() {
  const { MiniPe } = require('./mini-pe');
  const p = new MiniPe({ imports: { 'KERNEL32.dll': [
    'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree',
    'InitializeCriticalSection','MakeCriticalSectionGlobal','EnterCriticalSection',
    'LeaveCriticalSection','DeleteCriticalSection','GetCurrentThreadId','CreateThread',
    'WaitForSingleObject','GetExitCodeThread','CloseHandle','Sleep','OutputDebugStringA',
    'ExitThread','ExitProcess',
  ] } });
  const state=p.data('state',128), fields=Object.fromEntries([
    'heap','block','hole','oldHandle','oldTid','ready','entered','finished','oldCode',
    'reused','mainTid','workerTid','stage','newHandle','newTid','newCode','newDone',
    'expectedOld','expectedNew','expectedChecksum','omitReplacement',
  ].map((n,i)=>[n,state+4*i]));
  const f=fields, mem=at=>({at});
  const call=(name,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.at):p.push(a);p.callImport(name);};
  const eq=n=>{p.cmpEax(n);p.jnz('failure');};
  const word=(at,n)=>{p.loadEax(at);eq(n);};
  const store=(at,n)=>{p.movEax(n);p.storeEax(at);};
  const same=at=>{p._b(0x3b,0x05);p._d(at);p.jnz('failure');};
  const note=text=>call('OutputDebugStringA',[p.data('note-'+text,'5752:'+text)]);
  const read=off=>{p.loadEax(f.block);p._b(0x8b,0x40,off);};
  const write=(off,n)=>{p.loadEax(f.block);p._b(0xc7,0x40,off);p._d(n);};
  const sleep=n=>{for(let i=0;i<n;i++)call('Sleep',[1]);};
  const alloc=(n,at)=>{call('HeapAlloc',[mem(f.heap),8,n]);p.testEax();p.jz('failure');p.storeEax(at);};
  const create=(label,h,t)=>{p.push(t);p.push(0);p.push(0);p.pushLabel(label);p.push(0);p.push(0);p.callImport('CreateThread');p.testEax();p.jz('failure');p.storeEax(h);};
  const oldCompletion=()=>{call('WaitForSingleObject',[mem(f.oldHandle),0]);eq(0);call('GetExitCodeThread',[mem(f.oldHandle),f.oldCode]);eq(1);p.loadEax(f.oldCode);same(f.expectedOld);};
  p.label('entry');call('GetCurrentThreadId');eq(1);p.storeEax(f.mainTid);
  store(f.expectedOld,0x57520002);store(f.expectedNew,0x57523702);store(f.expectedChecksum,0x5752cafe);
  call('HeapCreate',[0x04000000,4096,0]);p.testEax();p.jz('failure');p.storeEax(f.heap);
  alloc(64,f.block);alloc(24,f.hole);call('HeapFree',[mem(f.heap),0,mem(f.hole)]);eq(1);
  call('InitializeCriticalSection',[mem(f.block)]);call('MakeCriticalSectionGlobal',[mem(f.block)]);
  write(32,0x57521234);write(36,0x89abcdef);
  call('EnterCriticalSection',[mem(f.block)]);call('EnterCriticalSection',[mem(f.block)]);
  create('old',f.oldHandle,f.oldTid);word(f.oldTid,2);
  // Public CS LockCount is the barrier; no scheduler or identity mutation.
  p.label('queued');call('Sleep',[1]);read(4);p.cmpEax(2);p.jnz('queued');note('pending-CS');sleep(32);
  word(f.ready,1);word(f.entered,0);word(f.workerTid,2);
  call('HeapSize',[mem(f.heap),0,mem(f.block)]);eq(64);
  call('HeapValidate',[mem(f.heap),0,mem(f.block)]);eq(1);
  read(8);eq(2);read(12);eq(1);call('LeaveCriticalSection',[mem(f.block)]);
  read(8);eq(1);word(f.entered,0);call('LeaveCriticalSection',[mem(f.block)]);
  call('WaitForSingleObject',[mem(f.oldHandle),10000]);eq(0);oldCompletion();
  word(f.finished,1);word(f.entered,1);note('old-completed');
  for(let i=0;i<24;i++){call('Sleep',[1]);call('HeapValidate',[mem(f.heap),0,mem(f.block)]);eq(1);}
  oldCompletion();note('before-replacement');
  p.loadEax(f.omitReplacement);p.testEax();p.jnz('omitted');create('replacement',f.newHandle,f.newTid);
  // Retain the allocator's actual public ID, including any legitimate nonreuse.
  oldCompletion();call('GetExitCodeThread',[mem(f.newHandle),f.newCode]);eq(1);word(f.newCode,259);
  call('WaitForSingleObject',[mem(f.newHandle),10000]);eq(0);
  call('GetExitCodeThread',[mem(f.newHandle),f.newCode]);eq(1);p.loadEax(f.newCode);same(f.expectedNew);
  p.label('omitted');oldCompletion();word(f.newDone,1);call('CloseHandle',[mem(f.oldHandle)]);eq(1);
  call('CloseHandle',[mem(f.newHandle)]);eq(1);sleep(24);
  call('HeapValidate',[mem(f.heap),0,0]);eq(1);read(4);eq(0xffffffff);read(8);eq(0);read(12);eq(0);
  read(40);same(f.expectedChecksum);read(44);eq(0x57523737);
  note('final-retired-valid');call('DeleteCriticalSection',[mem(f.block)]);
  call('HeapFree',[mem(f.heap),0,mem(f.block)]);eq(1);call('HeapValidate',[mem(f.heap),0,0]);eq(1);
  p.incMem(f.stage);note('PASS');call('ExitProcess',[37]);
  p.label('old');call('GetCurrentThreadId');eq(2);p.storeEax(f.workerTid);p.incMem(f.ready);
  call('EnterCriticalSection',[mem(f.block)]);p.incMem(f.entered);read(12);eq(2);read(8);eq(1);
  call('EnterCriticalSection',[mem(f.block)]);read(8);eq(2);write(40,0x5752cafe);
  call('LeaveCriticalSection',[mem(f.block)]);call('LeaveCriticalSection',[mem(f.block)]);
  p.incMem(f.finished);note('old-return');call('ExitThread',[0x57520002]);
  p.label('replacement');call('GetCurrentThreadId');same(f.newTid);sleep(8);
  call('HeapSize',[mem(f.heap),0,mem(f.block)]);eq(64);
  call('HeapValidate',[mem(f.heap),0,mem(f.block)]);eq(1);
  read(32);eq(0x57521234);read(36);eq(0x89abcdef);read(40);same(f.expectedChecksum);
  alloc(24,f.reused);p.loadEax(f.reused);same(f.hole);
  call('HeapFree',[mem(f.heap),0,mem(f.reused)]);eq(1);
  alloc(24,f.reused);p.loadEax(f.reused);same(f.hole);
  call('HeapFree',[mem(f.heap),0,mem(f.reused)]);eq(1);
  call('EnterCriticalSection',[mem(f.block)]);read(12);same(f.newTid);read(8);eq(1);
  write(44,0x57523737);call('LeaveCriticalSection',[mem(f.block)]);p.incMem(f.newDone);
  note('replacement-return');p.movEax(0x57523702);p.ret(4);
  p.label('failure');note('FAIL');call('ExitProcess',[254]);
  return {bytes:p.build('entry'),state,fields};
}
module.exports={fixture};

if(process.env.HEAP5752_OBSERVE==='1') {
  const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
  const Module=require('node:module'),wt=require('node:worker_threads'),crypto=require('node:crypto');
  const codec=require('../../lib/snapshot/codec'),format=require('../../lib/snapshot/format');
  const dir=process.env.HEAP5752_EVIDENCE,load=Module._load,patched=new WeakSet();
  const emit=r=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,`reuse5752-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,observer:wt.threadId,at:process.hrtime.bigint().toString(),...r})+'\n');
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const identities=new WeakMap(),retired=new WeakSet();let runtime,manager,access,censusIndex=0,staleChecked=false;
  const persist=(name,state)=>{const packed=codec.encode(state);fs.writeFileSync(path.join(dir,name+'.host'),format.encodeHost(packed.json,packed.blobs));};
  Module._load=function(...args) {
    const e=load.apply(this,args);
    if(e?.NamedEventAuthority&&!patched.has(e.NamedEventAuthority)) {
      patched.add(e.NamedEventAuthority);const p=e.NamedEventAuthority.prototype,control=p.control;
      p.control=async function(request,...options) {
        const result=await control.call(this,request,...options);
        if(request.op==='commit'&&access?.owner()===this) {
          // Restore commits the heap and its identities together, without
          // registering candidate births over the still-live bootstrap heap.
          // Observe the actual committed census rather than cached requests.
          const client=access.client(),session=client._call({op:'heapSession'});
          const state=await control.call(this,{op:'export',sessions:[session]});
          const identity=state.identities.find(p=>p.session===session);
          assert(identity);const before=identities.get(client);assert(before);
          for(const key of ['process','session','incarnation'])assert.equal(identity[key],before[key]);
          identities.set(client,structuredClone(identity));
          emit({type:'heap-restore-census',identity});
        }
        return result;
      };
    }
    if(e?.ThreadManager&&!patched.has(e.ThreadManager)) {
      patched.add(e.ThreadManager);const p=e.ThreadManager.prototype,create=p.createThread;
      p.createThread=function(...a) {
        emit({type:'public-create',threads:[...this.threads].map(([handle,t])=>({handle,tid:t.tid+1,
          state:t.state,retirementComplete:t.link?._retirementComplete,cleanupComplete:t._exitCleanup?.complete}))});
        return create.apply(this,a);
      };
    }
    if(e?.NamedEventClient&&!patched.has(e.NamedEventClient)) {
      patched.add(e.NamedEventClient);const p=e.NamedEventClient.prototype,call=p._call;
      p._call=function(request) {
        const before=identities.get(this),result=call.call(this,request);
        if(request.op==='heapRegister') {
          identities.set(this,structuredClone(request.identity));emit({type:'heap-identity',identity:request.identity});
          const old=before?.threads.find(t=>t.tid===2),next=request.identity.threads.find(t=>t.tid===2);
          if(!staleChecked&&old&&next&&old.incarnation!==next.incarnation&&before.incarnation===request.identity.incarnation) {
            // Supported current-client actor validation, with the actual retired
            // birth. Never invoke a retired link/mailbox or optional credentials.
            assert.throws(()=>call.call(this,{op:'sharedHeap',action:6,a:0,b:0,c:0,d:0,actor:old}),error=>error.code==='ESHAREDHEAP_IDENTITY');
            staleChecked=true;emit({type:'retired-actor-negative',old,next,code:'ESHAREDHEAP_IDENTITY'});
          }
        }
        return result;
      };
    }
    if(e?.createHeapParticipant&&!patched.has(e)) {
      patched.add(e);const create=e.createHeapParticipant;
      e.createHeapParticipant=function(m,a) {
        manager=m;access=a;runtime=create(m,a);const native=runtime.nativeOperation;
        runtime.nativeOperation=function(link,endpoint,...values) {
          const result=native.call(this,link,endpoint,...values);
          const identity=identities.get(a.client());
          emit({type:'heap-native',slot:link.slot,endpoint,worker:link.worker.threadId,
            action:values[0],actor:link._heapImportContext.read(values[0],endpoint),
            birth:identity?.threads.find(t=>t.tid===link._heapImportContext.read(values[0],endpoint).tid)});
          return result;
        };return runtime;
      };
    }
    if(e?.GuestThreadHost&&!patched.has(e.GuestThreadHost)) {
      patched.add(e.GuestThreadHost);const p=e.GuestThreadHost.prototype,drop=p.dropThread;
      p.dropThread=function(link,...values) {
        return drop.call(this,link,...values).then(async result=>{
          if(runtime&&link._retirementComplete&&!retired.has(link)) {
            retired.add(link);const identity=identities.get(access.client());
            const state=await access.owner().control({op:'export',sessions:[identity.session]});
            const name='retirement-'+(++censusIndex);persist(name,state);
            emit({type:'retirement-census',name,slot:link.slot,endpoint:link.endpointIdentity,
              retirementComplete:link._retirementComplete,identity,state:{identities:state.identities,
                sections:state.sections,live:state.live,free:state.free,bytesSHA256:hash(state.bytes)},
              threads:[...manager.threads].map(([handle,t])=>({handle,tid:t.tid+1,state:t.state,
                cleanupComplete:t._exitCleanup?.complete,retirementComplete:t.link?._retirementComplete}))});
          }
          return result;
        });
      };
    }
    if(e?.createSnapshotSession&&!patched.has(e)) {
      patched.add(e);const create=e.createSnapshotSession;
      e.createSnapshotSession=function(options) {
        const snap=create(options),bind=snap.bindMemory,prepare=snap.prepareBytes,set=snap.setWorkers,restore=snap.restoreAtStart;
        let memory,globals,backend;
        snap.bindMemory=m=>{memory=m;return bind(m);};
        snap.prepareBytes=b=>{
          globals=require('../../lib/snapshot/wasm-state').mutableGlobals(b);const prepared=prepare(b),sha=hash(prepared);
          const archive=path.join(path.dirname(dir),'prepared-'+sha+'.wasm.gz'),z=require('node:zlib');
          if(!fs.existsSync(archive))fs.writeFileSync(archive,z.gzipSync(prepared));
          assert.equal(hash(z.gunzipSync(fs.readFileSync(archive))),sha);
          fs.writeFileSync(path.join(dir,'prepared-module.json'),JSON.stringify({input:hash(b),prepared:sha,archive}));return prepared;
        };
        snap.setWorkers=(b,...a)=>{backend=b;return set(b,...a);};
        snap.restoreAtStart=async function(...a) {
          const batch=await restore(...a);
          if(snap.loading) {
            const w=require('../../lib/snapshot/wasm-state');
            fs.writeFileSync(path.join(dir,'restored-memory.bin'),w.saveMemory(memory).data);
            fs.writeFileSync(path.join(dir,'restored-globals.json'),JSON.stringify(w.saveGlobals(snap.natives.map(n=>n.exports),globals)));
            fs.writeFileSync(path.join(dir,'restored-workers.json'),JSON.stringify(await backend.snapshotSave()));
            const part=snap.registry.get('shared-heap');await part.settle();
            const heap=part.save();fs.writeFileSync(path.join(dir,'restored-heap.host'),format.encodeHost(heap.json,heap.blobs));
          }
          return batch;
        };return snap;
      };
    }
    return e;
  };
}
