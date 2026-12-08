'use strict';
// Exercise the real run-loop restore hook with a data-only snapshot session.
// A continuation may replace future inputs only AFTER canonical load proof.
const assert=require('node:assert/strict');
const codec=require('../lib/snapshot/codec.js');
const {createSnapshotRegistry}=require('../lib/snapshot/registry.js');
const {armRunLoop,runLoopInputCodec}=require('../lib/snapshot/run-wiring.js');
let checks=0;
async function scenario({inputArg='new',savedArg='old',onRestored=true,fail=false,loading=true}={}){
  const registry=createSnapshotRegistry(),requested=[{batch:2,action:'past'},{batch:9,action:'future'}],scheduled=requested.slice();
  const saved={inputArg:savedArg,scheduledInput:[{batch:8,action:'saved'}],inputEvent:1,inputQueue:[2],crossThreadMsgs:[3],lastInputEvent:4,
    batchesRun:7,apiCount:6,netWaits:0,goPending:false,BATCH_SIZE:1000,diagnosticActionSequence:5,stuck:[11,12,false,13,14,15,16,17,18]};
  let proved=false,step=0;
  const snap={active:true,loading,registry,controlled:false,atLoopTop:async()=>{step++;return null;},
    restoreAtStart:async()=>{if(loading)registry.get('run-loop').restore(codec.encode(saved),{batch:8});return loading?8:0;}};
  const callback=onRestored?async ({snap,batch})=>{
    assert.equal(batch,8);assert.equal(step,0);
    const encoded=snap.registry.get('run-loop').save();
    assert.deepEqual(codec.decode(encoded.json,encoded.blobs),saved);
    assert.deepEqual(scheduled,saved.scheduledInput);proved=true;
    if(fail)throw Error('preSTEP canonical mismatch');
  }:undefined;
  const pending=armRunLoop({snap,ctx:{snapshot:registry},threadManager:{},inputArg,scheduledInput:scheduled,onRestored:callback});
  if(fail){await assert.rejects(pending,/preSTEP canonical mismatch/);assert.equal(step,0);assert.equal(proved,true);return;}
  const loop=await pending;
  assert.equal(proved,loading&&onRestored);
  if(loading)assert.deepEqual(scheduled,inputArg===savedArg?saved.scheduledInput:[requested[1]]);
  else assert.deepEqual(scheduled,requested);
  if(loading){assert.equal(loop.start,8);assert.equal(loop.restored.batchesRun,7);assert.equal(loop.restored.BATCH_SIZE,1000);}
  await loop.top(loop.start,{...loop.restored,exports:{}});assert.equal(step,1);
}
(async()=>{
  // The actual CLI's last consumed key retains its queue owner. In a snapshot
  // module that owner can be a plain exports wrapper containing WASM memory.
  // Save it as an identity and bind every event to the new boot's instance.
  const oldMain={exports:{memory:new WebAssembly.Memory({initial:1}),run(){}}};
  const newMain={exports:{memory:new WebAssembly.Memory({initial:1}),run(){}}};
  const renderer={mainWasm:oldMain,wasm:oldMain};
  const registry=createSnapshotRegistry(),event={msg:0x100,wParam:87,keyboardOwner:oldMain};
  const schedule=[{batch:8,action:'keyup',code:87,keyboardOwner:oldMain}];
  const snap={active:true,loading:false,controlled:false,registry,restoreAtStart:async()=>0,atLoopTop:async()=>null};
  const loop=await armRunLoop({snap,ctx:{snapshot:registry,renderer},
    threadManager:{},inputArg:'route',scheduledInput:schedule});
  await loop.top(7,{exports:{},inputEvent:event,inputQueue:[event],crossThreadMsgs:[event],lastInputEvent:event,BATCH_SIZE:1000});
  const part=registry.get('run-loop'),saved=part.save();
  assert.equal(saved.blobs.length,0,'input owners must not duplicate WASM memory');
  assert(!JSON.stringify(saved.json).includes('memory'));
  renderer.mainWasm=renderer.wasm=newMain;
  // A new boot's restore must rebuild owner identity, not keep the old instance.
  const restoredRegistry=createSnapshotRegistry();
  const restoreSnap={...snap,loading:true,registry:restoredRegistry,
    restoreAtStart:async()=>{restoredRegistry.get('run-loop').restore(saved,{batch:7});return 7;}};
  const restoredLoop=await armRunLoop({snap:restoreSnap,
    ctx:{snapshot:restoredRegistry,renderer},
    threadManager:{},inputArg:'route',scheduledInput:[]});
  const state=restoredLoop.restored;
  for(const e of [state.inputEvent,...state.inputQueue,...state.crossThreadMsgs,state.lastInputEvent]){
    assert.equal(e.keyboardOwner,newMain);assert.equal(e.wParam,87);
  }
  assert.equal(state.inputEvent,state.lastInputEvent,'event aliases survive restore');
  await restoredLoop.top(7,{...state,exports:{}});
  assert.deepEqual(restoredRegistry.get('run-loop').save(),saved,'full canonical run-loop round trip');
  const foreign={exports:{memory:new WebAssembly.Memory({initial:1})}};
  await loop.top(7,{exports:{},lastInputEvent:{keyboardOwner:foreign}});
  assert.throws(()=>part.save(),/unlisted class Memory/,'unknown owner is not silently discarded');
  assert.throws(()=>runLoopInputCodec(renderer).revive({runLoopWasm:'foreign'}),/unknown input owner/);
  checks++;console.log('PASS queued and consumed keyboard owner identity across a new boot');
  for(const [name,options] of [
    ['changed continuation follows proof',{}],
    ['identical input keeps saved remaining schedule',{inputArg:'old'}],
    ['input-file bytes serve as exact input identity',{inputArg:'9:click:1:2',savedArg:'8:click:2:1'}],
    ['failed proof cannot return to step',{fail:true}],
    ['ordinary restore keeps existing continuation behavior',{onRestored:false}],
    ['fresh boot does not call restore proof',{loading:false}]
  ]){await scenario(options);checks++;console.log('PASS '+name);}
  console.log('PASS '+checks+' earned input ordering checks');
})().catch(e=>{console.error(e);process.exitCode=1;});
