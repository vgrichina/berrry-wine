'use strict';
// Initialization-only attribution, using the existing two-change watcher.
// Read-only guest inspection; the ordinary runner supplies every resume.
const watchCreate=require('./populous-cursor-writer-5924.cjs').create;
const clone=x=>JSON.parse(JSON.stringify(x));
function create({enabled=false,manager,config,maxResumes=4}={}) {
  if(!Number.isInteger(maxResumes)||maxResumes<0||maxResumes>4)throw Error('resume cap 0..4');
  const watch=watchCreate({enabled,manager,capacity:2,maxResumes});
  let closed=false,boundary=null,owner=null,resumes=0,reason=null;const captures=[];
  function bytes(e,a,n){if(!Number.isInteger(a)||a<1||a+n>0x100000000)throw Error('bounded address');
    return Array.from({length:n},(_,i)=>{const w=e.guest_to_wasm(a+i)>>>0;if(w<256||w>=manager.memory.buffer.byteLength)throw Error('unmapped point/frame');return e.guest_read8(a+i);});}
  const u32=b=>Buffer.from(b).readUInt32LE(0);
  const words=(e,a,n)=>Array.from({length:n},(_,i)=>u32(bytes(e,a+4*i,4)));
  const live=e=>manager.mainInstance.exports===e&&e.get_current_thread_id()===1;
  function stop(s){reason??=s;watch.close();}
  function resume(){if(resumes>=maxResumes)throw Error('total resume cap');resumes++;}
  const snapshot=()=>clone({enabled,closed,boundary,resumes,reason,captures,watch:watch.snapshot(),limit:'Two real X changes only; same-value stores invisible. Debug halts perturb pacing. No motion or ordinary timing claim.'});
  return {
    boundary(e){if(!enabled)return false;if(closed||boundary||!live(e))throw Error('one live main boundary');
      if(e.get_last_run_halt()!==5||(e.get_eip()>>>0)!==config.entry||(e.get_bp_addr()>>>0)!==config.entry)throw Error('initial breakpoint identity');
      if(u32(bytes(e,config.object,4))!==config.vtable)throw Error('authentic object/vtable');
      owner=e;boundary={tid:1,pc:config.entry,object:config.object,vtable:config.vtable,initialX:u32(bytes(e,config.object+32,4)),esp:e.get_esp()>>>0};
      watch.arm(e,config.object+32);e.clear_bp();resume();return true;
    },
    sample(e){if(!enabled||closed||!boundary||reason)return null;
      if(!live(owner)){stop('stale main instance');return null;}
      const hit=watch.sample(e);if(!hit)return null;
      const raw={wrapperEBP:hit.registers.ebp,frameWords:null,pointBytes:null,dimensionBytes:null},derived={valid:false,source:null},row={hit,raw,derived};captures.push(row);
      try {
        // Setter and clamp are frameless. Require their exact return slots,
        // frame distance, operand object and the wrapper's checked prologue.
        const prologue=bytes(e,config.wrapper+6,3);
        raw.frameWords=words(e,raw.wrapperEBP,6);
        if(e!==owner||hit.tid!==1||hit.previousInstruction!==config.store||hit.registers.eip!==config.store+3||
           hit.registers.esi!==config.object||hit.registers.ebp-hit.registers.esp!==60||
           hit.stack[2]!==config.clampReturn||hit.stack[7]!==config.setterReturn||
           JSON.stringify(prologue)!=='[85,139,236]'||JSON.stringify(hit.instructionBytes.slice(0,3))!=='[137,78,32]')throw Error('wrong wrapper frame');
        const f=raw.frameWords,p=f[2];
        raw.pointBytes=bytes(e,p,8);raw.dimensionBytes=config.dimensions.map(a=>bytes(e,a,2));
        const point=[u32(raw.pointBytes.slice(0,4)),u32(raw.pointBytes.slice(4))];
        const dimensions=raw.dimensionBytes.map(b=>Buffer.from(b).readInt16LE());
        if(p!==raw.wrapperEBP+12||hit.stack[8]!==p||point[0]!==hit.registers.ecx||point[1]!==hit.registers.eax||point[0]!==hit.value)throw Error('invalid point/frame coherence');
        const candidate=config.sources.find(s=>s.wrapperReturn===f[1]&&s.outerReturn===f[5]);
        if(!candidate){derived.source='other';throw Error('other caller');}
        raw.callerBytes=[bytes(e,f[1]-5,5),bytes(e,f[5]-5,5)];
        function callTarget(b,ret){if(b[0]!==0xe8)throw Error('caller is not CALL rel32');return (ret+Buffer.from(b).readInt32LE(1))>>>0;}
        if(callTarget(raw.callerBytes[0],f[1])!==config.wrapper||callTarget(raw.callerBytes[1],f[5])!==candidate.entry)throw Error('caller target mismatch');
        const expected=candidate.kind==='fixed'?[100,100]:dimensions.map(v=>Math.trunc(v/2));
        if(JSON.stringify(point)!==JSON.stringify(expected))throw Error('source point mismatch');
        Object.assign(derived,{valid:true,source:candidate.kind,wrapperReturn:f[1],outerReturn:f[5],point,dimensions,expected});
      }catch(x){derived.error=x.message;stop(x.message);}
      resume();if(!reason&&!watch.resume())throw Error('watch resume missing');return clone(row);
    },
    snapshot,
    close(){if(!closed){watch.close();closed=true;}return snapshot();}
  };
}
module.exports={create};
