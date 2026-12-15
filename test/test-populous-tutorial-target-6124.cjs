'use strict';
// Reuse the checked PE and independently scheduled DI/frontend, with literal
// tutorial coordinates. No original-game inputs or retained-run dependencies.
const assert=require('node:assert/strict');
const {asynchronousGate}=require('./test-populous-frontend-release-6112.cjs');
const {install}=require('../tools/populous-menu-frame-controller.cjs');
async function test(wasm){
 const target={start:[320,143],point:[320,353]},rows=[];
 for(const options of [{},{flag:64},{timeout:true},
   {corruptAck:{tile:1}},{corruptAck:{callback:1}},
   {corruptAck:{downSequence:0}},{corruptAck:{instance:{}}},
   {corruptAck:{action:3}},{corruptAck:{type:4}},
   {corruptAck:{returnSequence:0}},{corruptAck:{authenticated:false}}])
  rows.push(await asynchronousGate(wasm,{target,filtered:true,...options}));
 assert.deepEqual(rows[0].controller.events.map(r=>r.kind),['motion','down','up']);
 assert.deepEqual(rows[0].controller.events[0],{kind:'motion',dx:0,dy:210,sequence:rows[0].controller.events[0].sequence});
 for(const target of [{start:[0,0],point:[0,0]},{start:[640,0],point:[1,1]},{start:[0,0],point:[1,480]}])assert.throws(()=>install({target}),/target/);
 assert.throws(()=>install({frontendTarget:{tile:1,callback:2}}),/frontend target/);
 let reads=0;const off=install({target,requireFrontendAck:true,frontendTarget:{tile:1,callback:2},readState:()=>reads++});
 assert.equal(off.close().phase,'off');assert.equal(reads,0);
 return {pass:true,rows,defaultOff:true};
}
module.exports={test};
if(require.main===module)test(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});
