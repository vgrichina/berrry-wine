'use strict';
// Diagnostics run on the real bound heap import, while its actual CPU Worker
// is parked on RPC. No guest-memory edits, alternate transport or fake exports.
if (process.env.NATIVE_HEAP5716_PROBE) {
  const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
  const Module=require('node:module'),wt=require('node:worker_threads');
  const emit=r=>fs.appendFileSync(path.join(process.env.CLI_WORKER_RECEIPTS,`actor5716-${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,observer:wt.threadId,at:process.hrtime.bigint().toString(),...r})+'\n');
  const load=Module._load,patched=new WeakSet(),retired=new WeakSet();let calls=0,lastIdentity=null,ownedRuntime=null;
  Module._load=function(...args){const e=load.apply(this,args);
    if(e?.GuestThreadHost&&!patched.has(e.GuestThreadHost)){
      patched.add(e.GuestThreadHost);const p=e.GuestThreadHost.prototype,drop=p.dropThread;
      p.dropThread=function(link,...values){return drop.call(this,link,...values).then(result=>{
        if(ownedRuntime&&link._retirementComplete&&!retired.has(link)){
          retired.add(link);const before=calls;
          assert.throws(()=>ownedRuntime.native(link,link.endpointIdentity,22,0,2,0,0),/native heap Worker retired/);
          assert.equal(calls,before,'actual retired incarnation rejects before authority request');
          emit({type:'heap-negative',name:'actual-retired-incarnation',retirementComplete:true,authorityRequests:0});
        }
        return result;
      });};
    }
    if(e?.NamedEventClient&&!patched.has(e.NamedEventClient)){
      patched.add(e.NamedEventClient);const p=e.NamedEventClient.prototype,call=p._call;
      p._call=function(request){calls++;const result=call.call(this,request);if(request.op==='heapRegister')lastIdentity=structuredClone(request.identity);return result;};
    }
    if(e?.createHeapParticipant&&!patched.has(e)){
      patched.add(e);const create=e.createHeapParticipant;
      e.createHeapParticipant=function(manager,access){const runtime=create(manager,access),native=runtime.nativeOperation,operation=runtime.operation;let controlled=false;
        ownedRuntime={native};
        runtime.operation=function(pid,ex,...values){const tid=ex?.get_current_thread_id();emit({type:'heap-main-actor',tid,action:values[0]});return operation(pid,ex,...values);};
        runtime.nativeOperation=function(link,endpoint,...values){
          const actor=link._heapImportContext.read(values[0],endpoint);
          emit({type:'heap-native-actor',...actor,action:values[0],actualWorker:link.worker.threadId,managerTid:manager.threads.get(manager._slotToHandle.get(link.slot))?.tid+1});
          if(!controlled&&values[0]>=20&&values[0]<=26){controlled=true;
            const words=new Int32Array(link._heapImportContext.buffer),backend=manager.workerBackend;
            const reject=(name,invoke,mutate=()=>{},restore=()=>{})=>{
              const before=calls;mutate();let error;
              try{assert.throws(invoke,e=>{error=e;return /ESHAREDHEAP_IDENTITY|owned import instance|heap caller|owned manager/.test(e.code+' '+e.message);},name);}
              finally{restore();}
              assert.equal(calls,before,name+' rejected before authority request');emit({type:'heap-negative',name,error:error.message,authorityRequests:0});
            };
            const valid=()=>native(link,endpoint,...values);
            const wrong=[...values];wrong[2]=1;
            reject('wrong-CS-actor',()=>native(link,endpoint,...wrong));
            for(const [name,index,replacement] of [['current-TID-inconsistent',2,3],['process-inconsistent',3,actor.pid+1],['CPU-inconsistent',4,actor.cpu+1]]){
              const old=Atomics.load(words,index);reject(name,valid,()=>Atomics.store(words,index,replacement),()=>Atomics.store(words,index,old));
            }
            reject('wrong-current-endpoint',()=>native(link,endpoint+1,...values));
            const owned=backend.threadLinks.get(link.slot);
            reject('stale-owned-slot',valid,()=>backend.threadLinks.delete(link.slot),()=>backend.threadLinks.set(link.slot,owned));
            const old=link._stopping;reject('retiring-Worker',valid,()=>{link._stopping=true;},()=>{link._stopping=old;});
            const client=access.client();assert(lastIdentity);
            for(const key of ['process','session','incarnation']){
              const identity={...structuredClone(lastIdentity),[key]:'forged-5716-'+key};
              assert.throws(()=>client._call({op:'heapRegister',identity}),e=>e.code==='ESHAREDHEAP_IDENTITY');
              emit({type:'heap-negative',name:'forged-'+key,authorityRejected:true});
            }
          }
          return native(link,endpoint,...values);
        };return runtime;};
    }
    return e;
  };
}
