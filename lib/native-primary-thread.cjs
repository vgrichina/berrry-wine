'use strict';
// Parent-local references to the actual primary of an existing child emulator.
// IPC payload identities only fence that already-bound channel's incarnation.
class NativePrimaryReferences {
  constructor() { this.objects = new Map(); this.refs = new Map(); this.next = 1; this.pending = new Map(); }
  owns(handle) { return [0xe50000,0xe70000].includes((handle >>> 0) & 0xffff0000); }
  bind(id, pid, child, initial = 0, restored = false) {
    let object = this.objects.get(id);
    if (!object) {
      object = { id, count: initial & 4 ? 1 : 0, sequence: 0, exited: false, code: 259, closed: false };
      this.objects.set(id, object);
    }
    object.child = child;
    if (!restored) this.refs.set(0xe50000 | pid, { id, flags: 0 });
    return object;
  }
  entry(handle) { const ref=this.refs.get(handle >>> 0); return ref && { ref, object:this.objects.get(ref.id) }; }
  information(op,handle,packed) {
    const entry=this.entry(handle); if(!entry) return -6;
    if(op===21) {const mask=packed >>> 2 & 3;entry.ref.flags=(entry.ref.flags & ~mask)|(packed & mask);}
    return entry.ref.flags;
  }
  close(handle) {
    const entry=this.entry(handle); if(!entry || entry.ref.flags & 2) return false;
    this.refs.delete(handle >>> 0);this.retire(entry.object);return true;
  }
  retire(object) {
    if(object.closed && ![...this.refs.values()].some(ref=>ref.id===object.id)) this.objects.delete(object.id);
  }
  duplicate(handle,inherit,options,sameProcess) {
    const entry=this.entry(handle); if(!entry) return -6;
    let result;
    if(!sameProcess) result=-50;
    else if(options & ~3) result=-87;
    else if(!(options & 2)) result=-50;
    else if(this.next>0xffff) result=-4;
    else {result=0xe70000|this.next++;this.refs.set(result,{id:entry.ref.id,flags:+!!inherit});}
    if(options & 1) this.close(handle);
    return result;
  }
  change(handle,delta,caller=0) {
    const pending=this.pending.get(caller);
    if(pending) {
      if(pending.handle!==(handle>>>0) || delta!==1) return 0xffffffff;
      const object=this.objects.get(pending.id);
      if(!object || object.exited || object.closed || !object.child?.connected) {this.pending.delete(caller);return 0xffffffff;}
      if(pending.replay) {pending.replay=false;object.child.send({t:'primary-count',id:object.id,count:pending.count,sequence:pending.sequence},()=>{});}
      if(!pending.ready) return -997;
      this.pending.delete(caller);return pending.previous;
    }
    const entry=this.entry(handle),object=entry?.object;
    if(!object || object.exited || object.closed || !object.child?.connected) return 0xffffffff;
    const previous=object.count;
    if(delta>0 && previous>=127) return 0xffffffff;
    object.count=Math.max(0,previous+delta);
    object.sequence++;
    if(caller && delta>0 && previous===0) this.pending.set(caller,{id:object.id,handle:handle>>>0,count:object.count,sequence:object.sequence,previous,ready:false});
    object.child.send({t:'primary-count',id:object.id,count:object.count,sequence:object.sequence},()=>{});
    return this.pending.has(caller)?-997:previous;
  }
  receive(object,message) {
    if(!object.closed && message?.t==='primary-count-ack' && message.id===object.id) {
      for(const pending of this.pending.values()) if(pending.id===object.id && pending.sequence===message.sequence && pending.count===message.count) pending.ready=true;
      return;
    }
    if(object.closed || object.exited || message?.t!=='primary-exit' || message.id!==object.id ||
      !Number.isInteger(message.code) || message.code<0 || message.code>0xffffffff) return;
    object.exited=true;object.code=message.code >>> 0;
  }
  pruneCallers(live) {for(const caller of this.pending.keys()) if(!live(caller)) this.pending.delete(caller);}
  closed(object,forcedCode) {
    for(const [caller,pending] of this.pending) if(pending.id===object.id) this.pending.delete(caller);
    // Forced process teardown completes remaining guest threads only after the
    // bound child has actually closed; preserve any earlier primary result.
    if(!object.exited && forcedCode!=null) {object.exited=true;object.code=forcedCode>>>0;}
    object.closed=true;delete object.child;this.retire(object);}
  query(handle) {const entry=this.entry(handle);return entry?{status:1,code:entry.object.exited?entry.object.code:259}:{status:-6,code:0};}
  wait(handle,timeout) {const entry=this.entry(handle);return !entry?0xffffffff:entry.object.exited?0:timeout===0?258:0xffff;}
  save() {return {next:this.next,pending:[...this.pending],refs:[...this.refs],objects:[...this.objects].map(([id,{child,...state}])=>[id,state])};}
  restore(state) {this.next=state.next;this.pending=new Map((state.pending||[]).map(([caller,p])=>[caller,{...p,ready:false,replay:true}]));this.refs=new Map(state.refs);this.objects=new Map(state.objects);}
}
function childPrimary({id,initial=0,send}) {
  const state={count:initial,sequence:0,initialized:false,exited:false,code:259};
  return {
    state,
    receive(message) {
      if(state.exited || message?.t!=='primary-count' || message.id!==id ||
        !Number.isInteger(message.sequence) || message.sequence<1 ||
        !Number.isInteger(message.count) || message.count<0 || message.count>127) return;
      // FIFO on this bound channel makes an older replay already applied.
      // Acknowledge it without changing the later count restored by snapshot.
      if(message.sequence<state.sequence) {send({t:'primary-count-ack',id,sequence:message.sequence,count:message.count});return;}
      if(message.sequence===state.sequence && message.count!==state.count) return;
      state.sequence=message.sequence;state.count=message.count;
      send({t:'primary-count-ack',id,sequence:state.sequence,count:state.count});
    },
    complete(code) {if(state.exited)return;state.exited=true;state.code=code>>>0;send({t:'primary-exit',id,code:state.code});},
    restore(saved) {Object.assign(state,saved);},
  };
}
module.exports={NativePrimaryReferences,childPrimary};
