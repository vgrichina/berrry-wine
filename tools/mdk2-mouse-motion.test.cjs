'use strict';
const assert=require('node:assert/strict');
const {createBrowserNativeInput}=require('../lib/browser-native-input');
function fixture(){
 let wall=1000,mono=0,trust=true;
 const scene=[1,7,10,10,0,0,1,0,1,0],rect={left:20,top:30,right:660,bottom:510,width:640,height:480,toJSON(){return {...this,toJSON:undefined};}};
 const r={canvas:{width:640,height:480,getBoundingClientRect:()=>rect},windows:{},inputQueue:[],
  _mapExclusiveInputPoint:(x,y)=>({x:x+10,y:y+20,outside:false}),_clientOriginScreen:()=>({x:10,y:20}),
  peekKeyDownState:()=>0,handleMouseUp(){},handleMouseMove(x,y){this.inputQueue.push({hwnd:10,msg:512,wParam:0,lParam:(y<<16)|x});}};
 const instance={},wine={renderer:r,instance,memory:{buffer:new ArrayBuffer(128)},running:true,processId:7,
  _wasmModule:{},_processObject:{},guestWorker:{link:{slot:0,worker:{},endpointIdentity:1}},hostCtx:{getGlGpsBridge:()=>gps}};
 const gps={endpoint:{},presenter:{layer:{canvas:{}}}};r.windows[10]={hwnd:10,visible:true,processId:7,wasm:instance};
 const g=createBrowserNativeInput(wine,{now:()=>wall,monotonic:()=>mono,trusted:()=>trust});wine._browserNativeInput=g;
 const observe=()=>g.withActor(0,'check_input',()=>g.observe(scene));observe();const b=g.bind();
 const i={owner:b.owner,nonce:'motion',kind:'motion',code:1,button:0,x:100,y:120,reviewed:true,reviewedAt:wall,mode:'game',imageSHA256:'a'.repeat(64)};
 function consume(){const event=r.inputQueue.shift(),token=g.withActor(0,'check_input',()=>g.dequeued(event));
  if(!event)return 0;
  ['hwnd','msg','wParam','lParam'].forEach((k,n)=>new DataView(wine.memory.buffer).setUint32(32+n*4,event[k],true));
  return g.withActor(0,'input_consumed',()=>g.consumed(token,1,32,2,1,[...scene,32]));}
 return {g,r,wine,i,consume,observe,scene,clock:(w,m=w-1000)=>{wall=w;mono=m;},trust:v=>trust=v};
}
for(const fault of ['none','untrusted','before-motion','before-consumption','stale-producer','expired-intent','wrong-owner','wrong-focus','stale-review']){
 const f=fixture();
 if(fault==='stale-review')f.i.reviewedAt=-14001;
 if(fault==='stale-producer')f.clock(1251);
 if(fault==='stale-review'){assert.throws(()=>f.g.prepare(f.i));continue;}
 const p=f.g.prepare(f.i);if(fault==='stale-producer'){assert.equal(p.state,'CANCELLED');continue;}
 assert.equal(p.state,'PREPARED');
 if(fault==='before-motion')f.r.handleMouseUp(80,90,0);
 f.r.handleMouseMove(80,90);
 if(fault==='before-motion'){assert.notEqual(f.g.status('motion').state,'CONSUMED');continue;}
 if(fault==='before-consumption')f.r.handleMouseUp(80,90,0);
 if(fault==='expired-intent'){f.clock(1501);f.observe();}
 if(fault==='wrong-owner')f.wine.guestWorker.link.endpointIdentity++;
 if(fault==='wrong-focus'){f.scene[3]++;f.observe();}
 const allowed=['none','untrusted'].includes(fault);assert.equal(f.consume(),allowed?1:0,fault);
 if(fault==='untrusted')f.trust(false);
 f.r.handleMouseUp(80,90,0);
 if(fault==='none'){
  assert(f.g.status('motion').physicalUp?.trusted,'consumed motion needs its actual physical UP');
  assert.equal(f.g.release(f.i.owner,'motion').physicalUp.kind,'motion');
 }else assert.throws(()=>f.g.release(f.i.owner,'motion'),/incomplete|changed/);
}
console.log('PASS motion native receipt release; trusted UP, early UP, owner/focus,250ms/500ms/15s fences');
