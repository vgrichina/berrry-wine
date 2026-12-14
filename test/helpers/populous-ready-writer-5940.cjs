'use strict';
// Scalar prerequisite only. No input, guest writes/calls, timer or tracing hook.
function create({now=Date.now,deadline,maxSamples=1200}={}) {
  if(!Number.isFinite(deadline)||!Number.isInteger(maxSamples)||maxSamples<1||maxSamples>1200)throw Error('finite readiness limits required');
  let owner=null,stage='WAIT_OWNER',reason=null,samples=0,closed=false,retired=null;
  const transitions=[];
  function move(next,s){if(stage!==next){stage=next;transitions.push({stage,sample:samples,tid:s?.tid??null,object:s?.object??null,coords:s?.coords??null,bounds:s?.bounds??null});}}
  function stop(why,s){reason=why;move('STOP_UNKNOWN',s);closed=true;return snapshot();}
  function snapshot(){return JSON.parse(JSON.stringify({stage,reason,samples,closed,transitions,owner:owner?{tid:owner.tid,schedulerTid:owner.schedulerTid,object:owner.object}:null}));}
  return {
    sample(s){
      if(closed)return snapshot();
      if(now()>=deadline||samples>=maxSamples)return stop('finite readiness deadline/sample cap',s);
      samples++;
      if(!s){if(owner)return stop('owning instance missing',s);return snapshot();}
      if(!s.live||!s.instance||!Number.isInteger(s.tid)||s.tid<2||s.tid!==s.schedulerTid+1)return stop('invalid/stale owning instance',s);
      if(owner&&(owner.instance!==s.instance||owner.tid!==s.tid||owner.object!==s.object||owner.schedulerTid!==s.schedulerTid))return stop('owning instance replaced',s);
      if(!Number.isInteger(s.object)||s.object<=0||s.object>0xffffffb0||!s.objectValid)return stop('invalid mouse object/vtable',s);
      owner??={instance:s.instance,tid:s.tid,schedulerTid:s.schedulerTid,object:s.object};
      const b=s.bounds,c=s.coords;
      if(!Array.isArray(b)||b.length!==4||!b.every(Number.isInteger)||!Array.isArray(c)||c.length!==2||!c.every(Number.isInteger)||
         b[0]!==0||b[1]!==0||!((b[2]===320&&b[3]===200)||(b[2]===639&&b[3]===479))||c[0]<0||c[1]<0||c[0]>b[2]||c[1]>b[3])return stop('invalid object bounds/coordinates',s);
      if(!s.setup){move('WAIT_SETUP',s);return snapshot();}
      if(!s.semaphore)return stop('missing object semaphore after setup',s);
      if(b[2]===320){move('TRANSIENT_320x200',s);return snapshot();}
      if(c[0]!==320||c[1]!==240){move('WAIT_INITIALIZED_CENTER',s);return snapshot();}
      move('READY',s);return snapshot();
    },
    snapshot,
    close(){if(!retired){closed=true;retired=snapshot();}return JSON.parse(JSON.stringify(retired));}
  };
}
module.exports={create};
