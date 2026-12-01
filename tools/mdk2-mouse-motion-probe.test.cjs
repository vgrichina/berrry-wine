'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {motion}=require(process.env.MDK2_MOTION_MODULE||'./mdk2-mouse-motion.cjs');
function fixture(fault){
 const calls=[],at=Date.now(),intent={kind:'motion',code:1,button:0,mode:'game',reviewed:true,
  reviewedAt:at,imageSHA256:'a'.repeat(64),nonce:'one',x:10,y:20};
 const never=()=>new Promise(()=>{});
 return {calls,args:{intent,evaluate:async()=>({}),
  prepare:async()=>{calls.push('prepare');if(fault==='producer')return never();return {state:'PREPARED',prepared:{deadline:Date.now()+80}};},
  send:async()=>{calls.push('send');if(fault==='dispatch')return never();},
  observe:async()=>{calls.push('observe');if(fault==='native consumption')return never();return {state:'CONSUMED'};},
  closeScope:()=>calls.push('close'),release:{arm:async()=>({at}),due:()=>calls.push('due'),
   cancel:()=>calls.push('cancel'),finish:async()=>{calls.push('joined-UP');return {};}}}};
}
for(const fault of ['producer','dispatch','native consumption'])test('unanswered '+fault+' closes once and joins independent UP',async()=>{
 const {args,calls}=fixture(fault),start=performance.now();let timer;
 try{await assert.rejects(Promise.race([motion(args),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('TEST: operation exceeded fence')),900))]),new RegExp('UNKNOWN motion '+fault+' deadline'));}
 finally{clearTimeout(timer);}
 assert(performance.now()-start<800);assert.equal(calls.filter(c=>c==='close').length,1);
 assert.equal(calls.at(-1),'joined-UP');assert(!calls.includes('due'));
 if(fault==='producer'){assert(!calls.includes('send'));assert(calls.includes('cancel'));}
});
test('ordinary completed receipt schedules release without closing',async()=>{
 const {args,calls}=fixture();const r=await motion(args);assert.equal(r.mouseDowns,0);
 assert.deepEqual(calls,['prepare','send','observe','due','joined-UP']);
});
test('public PREPARED status without private deadline keeps a finite intent fence',async()=>{
 const {args,calls}=fixture();let observedEnd;
 args.prepare=async()=>({state:'PREPARED',prepared:{state:'PREPARED',noReplay:true}});
 args.observe=async(nonce,end)=>{observedEnd=end;return {state:'CONSUMED'};};
 const before=Date.now();args.now=()=>before;await motion(args);
 assert.equal(observedEnd,before+500);
 assert(!calls.includes('close'));assert.equal(calls.at(-1),'joined-UP');
});
test('public PREPARED status cannot leave unanswered dispatch unbounded',async()=>{
 const {args,calls}=fixture('dispatch');
 args.prepare=async()=>({state:'PREPARED',prepared:{state:'PREPARED',noReplay:true}});
 const before=performance.now();let timer;
 try{await assert.rejects(Promise.race([motion(args),new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('TEST: operation exceeded public receipt fence')),900);
 })]),/UNKNOWN motion dispatch deadline/);}finally{clearTimeout(timer);}
 assert(performance.now()-before>=400);assert(performance.now()-before<800);
 assert.equal(calls.at(-1),'joined-UP');assert.equal(calls.filter(c=>c==='close').length,1);
});
test('15s review refuses before any input',async()=>{
 const {args,calls}=fixture();args.intent.reviewedAt-=15001;
 await assert.rejects(motion(args),/review expired/);assert.deepEqual(calls,[]);
});
for(const stage of ['mapping','release arm','producer','dispatch','native consumption'])test(stage+' cannot extend remaining review',async()=>{
 const {args,calls}=fixture();
 args.intent.reviewedAt=Date.now()-14930;
 const never=()=>new Promise(()=>{});
 if(stage==='mapping')args.evaluate=never;
 if(stage==='release arm')args.release.arm=never;
 if(stage==='producer')args.prepare=never;
 if(stage==='dispatch')args.send=never;
 if(stage==='native consumption')args.observe=never;
 const start=performance.now();
 let timer;try{await assert.rejects(Promise.race([motion(args),new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('TEST: operation exceeded review fence')),900);
 })]),new RegExp('UNKNOWN motion '+stage+' deadline'));}finally{clearTimeout(timer);}
 assert(performance.now()-start<400);
 assert.equal(calls.filter(c=>c==='close').length,1);
 assert(!calls.includes('due'));
});
test('late producer completion cannot dispatch after scope closes',async()=>{
 const {args,calls}=fixture();let complete;
 args.prepare=()=>new Promise(r=>complete=r);
 let timer;try{await assert.rejects(Promise.race([motion(args),new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('TEST: operation exceeded producer fence')),900);
 })]),/UNKNOWN motion producer deadline/);}finally{clearTimeout(timer);}
 complete({state:'PREPARED',prepared:{deadline:Date.now()+500}});
 await new Promise(r=>setImmediate(r));
 assert(!calls.includes('send'));assert(!calls.includes('observe'));
 assert.equal(calls.filter(c=>c==='close').length,1);
 assert.equal(calls.at(-1),'joined-UP');
});
