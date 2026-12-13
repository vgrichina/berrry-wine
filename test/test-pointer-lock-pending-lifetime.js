#!/usr/bin/env node
'use strict';
// Rare event orders through the actual controller, with authored DOM/renderer.
// No native browser, game or Windows policy claim. See the separate web test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.env.PENDING_LOCK_SOURCE || require.resolve('../lib/browser-input'), 'utf8');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a,b) => {resolve=a;reject=b;});
  return {promise,resolve,reject};
};
function fixture(prefixed, automatic) {
  function target() {
    const listeners = new Map();
    return {
      addEventListener(k,f,o) {const capture=o===true||!!o?.capture;
        const a=listeners.get(k)||[];if(!a.some(v=>v.f===f&&v.capture===capture))a.push({f,capture});listeners.set(k,a);},
      removeEventListener(k,f,o) {const capture=o===true||!!o?.capture;
        listeners.set(k,(listeners.get(k)||[]).filter(v=>v.f!==f||v.capture!==capture));},
      emit(k,e={}) {for(const {f} of [...(listeners.get(k)||[])].sort((a,b)=>b.capture-a.capture))f(e);},
    };
  }
  const win=target(), doc=Object.assign(target(),{body:{},documentElement:{},
    visibilityState:'visible',getElementById:()=>null,querySelectorAll:()=>[],elementFromPoint:()=>null});
  const c=Object.assign(target(),{width:640,height:480,style:{},classList:{toggle(){}},setAttribute(){},
    getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),focus(){doc.activeElement=c;}});
  doc.activeElement=c;
  const app={wine:{running:true},...(automatic?{}:{relativeMouse:true})},apps=[app];
  const calls=[],held=new Set();let physical=false,requests=0,exits=0,request=()=>undefined;
  c[prefixed?'webkitRequestPointerLock':'requestPointerLock']=function(...args){
    requests++;
    assert(physical,'request inside physical dispatch only');assert.equal(this,c);assert.deepEqual(args,[]);
    return request();
  };
  doc[prefixed?'webkitExitPointerLock':'exitPointerLock']=function(){assert.equal(this,doc);exits++;};
  const renderer={windows:{},_exclusiveTransform:{hwnd:1},_mouseX:320,_mouseY:240,
    wantsRelativeMouse:()=>true,_unmapExclusiveInputPoint:(x,y)=>({x,y}),handleMenuHover(){},
    handleMouseDown(x,y,b){calls.push(['down',b]);held.add(b);},
    handleMouseUp(x,y,b){calls.push(['up',b]);held.delete(b);},
    handleMouseMove(x,y){calls.push(['absolute',x,y]);this._mouseX=x;this._mouseY=y;},
    handleRelativeMouseMove(x,y,o){assert.equal(o.guestCounts,true);calls.push(['relative',x,y]);}};
  const timers=[];
  const ctx=vm.createContext({window:win,document:doc,module:{exports:{}},
    setInterval:f=>(timers.push(f),timers.length),clearInterval(){},setTimeout:()=>1,clearTimeout(){}});
  vm.runInContext(source,ctx);ctx.module.exports.wireCanvasInput(c,renderer,{runningApps:apps});
  function event(extra={}){return{clientX:10,clientY:20,button:0,buttons:1,isTrusted:true,
    movementX:7,movementY:-3,preventDefault(){},stopPropagation(){this.stopped=true;},...extra};}
  function down(extra={}){const e=event(extra);physical=e.isTrusted;try{win.emit('mousedown',e);if(!e.stopped)c.onmousedown(e);}finally{physical=false;}}
  function up(){const e=event({buttons:0});win.emit('mouseup',e);if(!e.stopped)c.onmouseup(e);}
  function move(){const e=event({clientX:80,clientY:90});win.emit('mousemove',e);if(!e.stopped)c.onmousemove(e);}
  function lock(on){doc[prefixed?'webkitPointerLockElement':'pointerLockElement']=on?c:null;doc.emit(prefixed?'webkitpointerlockchange':'pointerlockchange');}
  return{win,doc,c,app,apps,calls,held,down,up,move,lock,timers,
    error:()=>doc.emit(prefixed?'webkitpointerlockerror':'pointerlockerror'),
    request:f=>request=f,counts:()=>({requests,exits})};
}
async function main(){
  let cases=0;
  for(const prefixed of [false,true])for(const automatic of [false,true]){
    for(const cancel of ['blur','hidden','released-blur'])for(const outcome of ['grant','reject','error-reject']){
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);f.down();
      assert.deepEqual(f.calls,[['down',0]]);f.move();assert.equal(f.calls.length,1,'pending gate');
      if(cancel==='released-blur')f.up();
      if(cancel==='hidden'){f.doc.visibilityState='hidden';f.doc.emit('visibilitychange');f.doc.visibilityState='visible';}
      else f.win.emit('blur');
      assert.deepEqual(f.calls,[['down',0],['up',0]],'cancel releases once');
      f.down();f.move();assert.deepEqual(f.calls.slice(-2),[['down',0],['absolute',80,90]],'fresh ordinary press survives unresolved cancellation');
      assert.equal(f.counts().requests,1,'no retry while native outcome unknown');
      if(outcome==='grant'){
        f.lock(true);a.resolve();await Promise.resolve();
        assert.equal(f.counts().exits,1,'late grant exits once');
        const n=f.calls.length;f.lock(true);f.move();assert.equal(f.calls.length,n,'obsolete stream suppressed');
        f.lock(false);assert.equal(f.calls.length,n,'obsolete unlock leaves fresh press held');
      }else{
        if(outcome==='error-reject')f.error();a.reject(new Error('controlled denial'));await Promise.resolve();
      }
      assert(f.held.has(0),'fresh ownership retained');f.up();assert.equal(f.held.size,0);
      const b=deferred();f.request(()=>b.promise);f.down();
      // Realistic stale error: old native Promise rejected once, then its
      // untagged DOM error task arrives while a later request is pending.
      f.error();const n=f.calls.length;f.move();assert.equal(f.calls.length,n,'stale error cannot reopen later gate');
      f.lock(true);b.resolve();await Promise.resolve();f.up();f.move();
      assert.deepEqual(f.calls.at(-1),['relative',7,-3],'later trusted acquisition delivers counts');
      assert.equal(f.counts().requests,2);assert.equal(f.held.size,0);cases++;
    }
    {
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);
      f.down({isTrusted:false});assert.equal(f.counts().requests,0,'synthetic down cannot request native capture');
      f.up();f.down();f.up();f.win.emit('blur');f.apps[0]={relativeMouse:false,wine:{running:true}};
      const n=f.calls.length;f.lock(true);a.resolve();await Promise.resolve();f.move();f.lock(false);
      assert.equal(f.calls.length,n,'late callback cannot deliver to replacement guest');assert.equal(f.counts().exits,1);cases++;
    }
    {
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);f.down();f.win.emit('blur');
      f.up();f.win.emit('blur');assert.deepEqual(f.calls,[['down',0],['up',0]],'cancel and late physical UP release once');
      a.reject(new Error('once'));a.resolve();a.reject(new Error('twice'));await Promise.resolve();
      f.move();assert.equal(f.counts().requests,1,'settlement/move never retries');assert.equal(f.held.size,0);cases++;
    }
    {
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);f.down();f.win.emit('blur');
      f.app.wine.running=false;f.apps.length=0;
      const n=f.calls.length;f.lock(true);a.resolve();await Promise.resolve();f.move();f.lock(false);f.up();
      assert.equal(f.calls.length,n,'completion after cancelled guest closure cannot deliver input');
      assert.equal(f.counts().exits,1);assert.equal(f.counts().requests,1);assert.equal(f.held.size,0);cases++;
    }
  }
  console.log('PASS '+cases+' authored pending lifetime cases, actual controller handlers');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
