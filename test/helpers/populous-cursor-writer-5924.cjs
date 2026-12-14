'use strict';
// Diagnostic controller for EXISTING instruction watchpoints. No guest writes,
// calls, clock controls or scheduling. The caller resumes its ordinary runner.
function create({enabled=false,manager,capacity=2,maxResumes=4}={}) {
  if(!Number.isInteger(capacity)||capacity<1||capacity>2)throw Error('capacity 1..2');
  if(!Number.isInteger(maxResumes)||maxResumes<0||maxResumes>4)throw Error('resumes 0..4');
  let closed=false,armed=false,pending=false,resumes=0,owner=null,address=0,previous=0,serial=0;
  const identities=new Map(),records=[],errors=[];
  const live=e=>manager.mainInstance?.exports===e||[...manager.threads.values()].some(t=>t.state==='active'&&t.instance?.exports===e);
  const id=e=>{if(!identities.has(e))identities.set(e,++serial);return identities.get(e);};
  const read=(e,a)=>{if(!Number.isInteger(a)||a<1||a>0xfffffffc)throw Error('bounded address');return e.guest_read32(a)>>>0;};
  const banks=()=>[manager.mainInstance.exports,...[...manager.threads.values()].filter(t=>t.state==='active').map(t=>t.instance.exports)];
  function disarm(){for(const e of identities.keys())if(live(e)&&e.get_watch_addr()>>>0===address)e.set_instruction_watchpoint(0);armed=false;}
  return {
    arm(e,a){if(!enabled)return false;if(closed||armed||owner||!live(e))throw Error('one current owning instance required');
      for(const b of banks())if(b.get_watch_addr())throw Error('foreign watch already armed');
      owner={e,tid:e.get_current_thread_id()>>>0,id:id(e)};address=a;previous=read(e,a);
      // Capture existing current instances only. Future instances must be
      // explicitly admitted by the caller; no inherited global state is changed.
      for(const b of banks()){id(b);b.set_instruction_watchpoint(a);}armed=true;return true;
    },
    sample(e,extra={}){if(!enabled||closed||!armed||pending)return null;
      if(!owner||!live(owner.e)||owner.e.get_current_thread_id()>>>0!==owner.tid){errors.push('stale owning instance');disarm();return null;}
      if(!identities.has(e)||!live(e)){errors.push('foreign instance');return null;}
      if(e.get_last_run_halt()!==5||e.get_watch_addr()>>>0!==address)return null;
      const value=read(e,address);if(value===previous)return null;
      const registers=Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi'].map(k=>[k,e['get_'+k]()>>>0]));
      const row={sequence:records.length+1,instance:id(e),tid:e.get_current_thread_id()>>>0,ownerInstance:owner.id,ownerTID:owner.tid,
        address,old:previous,value,halt:e.get_last_run_halt(),previousInstruction:e.get_dbg_prev_eip()>>>0,registers,
        instructionBytes:Array.from({length:8},(_,i)=>e.guest_read8((e.get_dbg_prev_eip()>>>0)+i)),
        y:read(e,address+4),deltas:[read(e,address+8),read(e,address+12)],
        stack:Array.from({length:12},(_,i)=>read(e,registers.esp+4*i)),
        callstack:Array.from({length:Math.min(e.get_callstack_depth(),12)},(_,i)=>e.get_callstack_entry(i)>>>0),extra:JSON.parse(JSON.stringify(extra))};
      if(Buffer.byteLength(JSON.stringify(row))>4096)throw Error('row cap');records.push(row);previous=value;pending=true;
      // Shared-memory baselines must agree before the normal next slice.
      for(const b of identities.keys())if(live(b)&&b.get_watch_addr()>>>0===address)b.set_watchpoint(address);
      if(records.length===capacity)disarm();return JSON.parse(JSON.stringify(row));
    },
    resume(){if(!enabled||closed||!pending)return false;if(resumes>=maxResumes)throw Error('resume cap');resumes++;pending=false;return true;},
    snapshot(){return JSON.parse(JSON.stringify({enabled,closed,armed,pending,resumes,records,errors,
      limit:'Instruction debug halts and normal resumes perturb pacing; no normal wait timing qualification. Same-value stores are invisible.'}));},
    close(){if(!closed){if(enabled&&address)disarm();closed=true;}return this.snapshot();}
  };
}
module.exports={create};
