'use strict';
// Caller-owned, cooperative-instance diagnostic. No guest calls/writes or clock reads.
const install = require('../../tools/jig-owning-api-observer');
const apis = require('../../src/api_table.json');
function create({enabled=false, manager=null, capacity=128, byteLimit=65536, returnAddresses}) {
  if (!enabled) return {bindManager(){},prepare(){return {arm(){}};},attach(){}, snapshot:()=>({enabled:false,records:[]}), close(){return this.snapshot();}};
  if (!Number.isInteger(capacity)||capacity<1||capacity>256||!Number.isInteger(byteLimit)||byteLimit<1024||byteLimit>65536)
    throw Error('bounded observer limits required');
  const rows=[], bindings=new Map(), pending=new Map(), observers=[];
  let hadOwn=false, original=null;
  let closed=false, retired=null, serial=0, instanceSerial=0, suppressed=0;
  const rejected={unknown:0,identity:0,frame:0,duplicate:0,completion:0}, errors=[];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const error=x=>{if(errors.length<16)errors.push(String(x));};
  const size=()=>Buffer.byteLength(JSON.stringify(rows));
  function live(e) {
    if(manager.mainInstance?.exports===e) return e.get_current_thread_id()===1;
    for(const t of manager.threads.values())
      if(t.instance?.exports===e && t.state!=='exited' && ((t.tid|0)+1)===(e.get_current_thread_id()>>>0)) return true;
    return false;
  }
  function cpu(e){return {eax:e.get_eax()>>>0,esp:e.get_esp()>>>0,eip:e.get_eip()>>>0,yield:e.get_yield_reason()>>>0};}
  function word(e,a){
    if(!Number.isInteger(a)||a<1||a>0xfffffffc)throw Error('bounded DWORD required');
    const view=new Uint8Array(manager.memory.buffer);let value=0;
    for(let i=0;i<4;i++){const p=e.guest_to_wasm(a+i)>>>0;if(p<256||p>=view.length)throw Error('unmapped DWORD');value|=view[p]<<(i*8);}
    return value>>>0;
  }
  function frame(e,esp){return [0,4,8].map(n=>word(e,esp+n));}
  function add(row){if(rows.length>=capacity||size()+Buffer.byteLength(JSON.stringify(row))+2>byteLimit-1024){suppressed++;return false;}rows.push(row);return true;}
  function wrapper(e,result,stackBytes) {
    const b=bindings.get(e), p=pending.get(e);
    let before=null, valid=false;
    if(!closed) try {
      if(!b) rejected.unknown++;
      else if(!p) rejected.duplicate++;
      else if(!live(e)||(e.get_current_thread_id()>>>0)!==b.tid) rejected.identity++;
      else {
        before=cpu(e);
        valid=before.yield===1&&before.esp===p.entryESP&&stackBytes===12&&
          e.get_wait_handle()>>>0===p.handle&&e.get_wait_timeout()>>>0===p.timeout&&
          e.get_wait_stack_bytes()===12&&JSON.stringify(frame(e,before.esp))===JSON.stringify(p.savedFrame);
        if(!valid) rejected.frame++;
      }
    }catch(x){valid=false;error(x);}
    // Completion always runs exactly once, with its original receiver and arguments.
    const returned=Reflect.apply(original,this,arguments);
    if(!closed&&valid) try {
      const after=cpu(e);
      if(after.yield!==0||after.eax!==(result>>>0)||after.esp!==((before.esp+12)>>>0)||
         after.eip!==p.returnPC||(returned>>>0)!==p.returnPC) rejected.completion++;
      else {
        const final={type:'FINAL',value:after.eax,returnPC:after.eip,poppedESP:after.esp,stackBytes,registers:after};
        if(size()+Buffer.byteLength(JSON.stringify(final))+16<=byteLimit){p.final=final;p.state='FINAL';}
        else {p.state='CAPPED';suppressed++;}
      }
      pending.delete(e);
    }catch(x){pending.delete(e);error(x);}
    return returned;
  }
  function bindManager(m){
    if(closed||original)throw Error('manager already bound or closed');
    manager=m;hadOwn=Object.hasOwn(m,'_completeWait');original=m._completeWait;m._completeWait=wrapper;
  }
  if(manager)bindManager(manager);
  function prepare({host,getExports,getBuffer}) {
    if(closed) throw Error('observer closed');
    let e=null,b=null;
    const api=install({host,apis,names:['WaitForSingleObject'],returnAddresses,context:'5904 owning instance',
      getExports,getBuffer,g2w:a=>getExports().guest_to_wasm(a),onExit(r){
        if(closed||!live(e)||(e.get_current_thread_id()>>>0)!==b.tid){rejected.identity++;return;}
        if(pending.has(e)){error('new wait before completion');return;}
        const row={call:++serial,instance:b.id,tid:b.tid,apiSequence:r.sequence,apiCounter:e.get_api_calls()>>>0,
          handle:r.args[0],timeout:r.args[1],returnPC:r.returnAddress,entryESP:r.entry.esp,
          savedFrame:[r.returnAddress,...r.args],handler:{type:r.completed?'IMMEDIATE':'PENDING',registers:cpu(e)},
          state:r.completed?'IMMEDIATE':'PENDING',final:null};
        if(!r.completed && !(r.exit.yieldReason===1&&r.exit.esp===r.entry.esp&&
          e.get_wait_stack_bytes()===12&&e.get_wait_handle()>>>0===row.handle&&e.get_wait_timeout()>>>0===row.timeout)) {
          rejected.frame++;return;
        }
        if(!add(row))return;
        if(!r.completed) pending.set(e,row);
      }});
    observers.push(api);
    return {arm(){
      e=getExports();
      if(closed||!e||!manager||!live(e)||bindings.has(e))throw Error('one live owning instance required');
      b={id:++instanceSerial,tid:e.get_current_thread_id()>>>0};bindings.set(e,b);
      if(!api.snapshot().ownerPinned)api.bindBaseline();api.arm();return b.id;
    }};
  }
  function snapshot(){return clone({enabled:true,closed,records:rows,bytes:size(),suppressed,rejected,errors,
    pending:pending.size,apiPairing:observers.map(o=>{const s=o.snapshot();return {errors:s.errors,dropped:s.dropped,ambiguous:s.ambiguous};}),
    scope:'cooperative owning instances; FINAL only after actual _completeWait; no worker RPC/store coverage'});}
  return {bindManager,prepare,attach:options=>prepare(options).arm(),snapshot,close(){
    if(retired)return clone(retired);
    closed=true;for(const p of pending.values())p.state='CANCELLED';pending.clear();
    const restored=!!manager&&manager._completeWait===wrapper;
    if(restored){if(hadOwn)manager._completeWait=original;else delete manager._completeWait;}
    const hooks=observers.map(o=>o.close().restored);
    retired={...snapshot(),restored,hooks};bindings.clear();return clone(retired);
  }};
}
module.exports={create};
