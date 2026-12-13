#!/usr/bin/env node
'use strict';
// Rare event orders through the actual controller, with authored DOM/renderer.
// No native browser, game or Windows policy claim. See the separate web test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.env.OVERLAP_LOCK_SOURCE || require.resolve('../lib/browser-input'), 'utf8');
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
      count(k) {return (listeners.get(k)||[]).length;},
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
    handleMouseDown(x,y,b){calls.push(['down',x,y,b]);held.add(b);this._mouseX=x;this._mouseY=y;},
    handleMouseUp(x,y,b){calls.push(['up',x,y,b]);held.delete(b);},
    handleMouseMove(x,y){calls.push(['absolute',x,y]);this._mouseX=x;this._mouseY=y;},
    handleRelativeMouseMove(x,y,o){assert.equal(o.guestCounts,true);calls.push(['relative',x,y]);}};
  const timers=[];
  const ctx=vm.createContext({window:win,document:doc,module:{exports:{}},
    setInterval:f=>(timers.push(f),timers.length),clearInterval(){},setTimeout:()=>1,clearTimeout(){}});
  vm.runInContext(source,ctx);ctx.module.exports.wireCanvasInput(c,renderer,{runningApps:apps});
  function event(extra={}){return{clientX:10,clientY:20,button:0,buttons:1,isTrusted:true,
    movementX:7,movementY:-3,preventDefault(){},stopPropagation(){this.stopped=true;},...extra};}
  function down(extra={}){const e=event(extra);physical=e.isTrusted;try{win.emit('mousedown',e);if(!e.stopped)c.onmousedown(e);}finally{physical=false;}}
  let physicalX=10,physicalY=20;
  function up(button=0,buttons=0){const e=event({clientX:physicalX,clientY:physicalY,button,buttons});win.emit('mouseup',e);if(!e.stopped)c.onmouseup(e);}
  function move(x=80,y=90,buttons=1){physicalX=x;physicalY=y;const e=event({clientX:x,clientY:y,buttons});win.emit('mousemove',e);if(!e.stopped)c.onmousemove(e);}
  function lock(on){doc[prefixed?'webkitPointerLockElement':'pointerLockElement']=on?c:null;doc.emit(prefixed?'webkitpointerlockchange':'pointerlockchange');}
  return{win,doc,c,app,apps,calls,held,down,up,move,lock,timers,
    error:()=>doc.emit(prefixed?'webkitpointerlockerror':'pointerlockerror'),
    request:f=>request=f,counts:()=>({requests,exits})};
}
async function main(){
  let cases=0;
  for(const prefixed of [false,true])for(const automatic of [false,true]){
    for(const mode of ['throw','void','reject','error-reject'])for(const reverse of [false,true]){
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>{if(mode==='throw')throw Error('controlled');return mode==='void'?undefined:a.promise;});
      f.down();f.down({button:2,buttons:3});
      assert.deepEqual(f.calls,[['down',10,20,0],['down',10,20,2]],'second physical button retains first without UP');
      if(mode!=='throw'){
        f.move(30,40,3);assert.equal(f.calls.length,2,'shared pending gate');
        if(mode!=='void')a.reject(Error('controlled'));
        if(mode==='void'||mode==='error-reject')f.error();await Promise.resolve();
      }
      f.move(80,90,3);f.up(reverse?2:0,reverse?1:2);f.move(100,110,reverse?1:2);f.up(reverse?0:2);
      assert.deepEqual(f.calls,[['down',10,20,0],['down',10,20,2],['absolute',80,90],
        ['up',80,90,reverse?2:0],['absolute',100,110],['up',100,110,reverse?0:2]],'literal two-button fallback/latest physical UP');
      assert.equal(f.held.size,0);assert.equal(f.win.count('mousemove'),0);assert.equal(f.win.count('mouseup'),0);
      assert.equal(f.counts().requests,mode==='throw'?2:1,'requests only on trusted downs, shared until settlement');cases++;
    }
    {
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);f.down();f.down({button:2,buttons:3});
      f.lock(true);a.resolve();await Promise.resolve();f.move(1,2,3);f.up(0,2);f.move(2,3,2);
      assert.deepEqual(f.calls,[['down',10,20,0],['down',10,20,2],['up',10,20,0]],'native grant gates chord until last UP');
      f.up(2);f.move(2,3,0);assert.deepEqual(f.calls.slice(-2),[['up',10,20,2],['relative',7,-3]]);
      assert.equal(f.counts().requests,1);assert.equal(f.held.size,0);cases++;
    }
    for(const retired of [false,true]){
      const f=fixture(prefixed,automatic),a=deferred();f.request(()=>a.promise);f.down();f.down({button:2,buttons:3});f.win.emit('blur');
      const pair=[['down',10,20,0],['down',10,20,2],['up',10,20,0],['up',10,20,2]];
      assert.deepEqual(f.calls,pair,'blur clears both ownerships before callbacks');f.up(0,2);f.up(2);f.win.emit('blur');assert.deepEqual(f.calls,pair,'late physical UPs retired once');
      if(retired){f.app.wine.running=false;f.apps.length=0;}
      f.lock(true);a.resolve();await Promise.resolve();f.lock(true);f.move(1,2,0);f.lock(false);
      assert.deepEqual(f.calls,pair,'cancelled/retired obsolete stream suppressed');assert.equal(f.counts().exits,1);assert.equal(f.held.size,0);cases++;
    }
    {
      const f=fixture(prefixed,automatic),old=deferred();f.request(()=>old.promise);f.down();f.down({button:2,buttons:3});f.win.emit('blur');f.up(0,2);f.up(2);
      f.calls.length=0;f.down();f.down({button:2,buttons:3});old.reject(Error('late'));await Promise.resolve();f.error();
      f.move(80,90,3);f.up(0,2);f.move(100,110,2);f.up(2);
      assert.deepEqual(f.calls,[['down',10,20,0],['down',10,20,2],['absolute',80,90],['up',80,90,0],['absolute',100,110],['up',100,110,2]],'stale settlement leaves fresh ordinary chord ownership');
      const next=deferred();f.request(()=>next.promise);f.down();f.down({button:2,buttons:3});f.error();const n=f.calls.length;f.move(80,90,3);assert.equal(f.calls.length,n,'old untagged error cannot clear new Promise gate');
      f.lock(true);next.resolve();await Promise.resolve();f.up(2,1);f.up(0);assert.equal(f.held.size,0);assert.equal(f.counts().requests,2);cases++;
    }
    {
      const f=fixture(prefixed,automatic);f.request(()=>{throw Error('denied');});f.down();f.down({button:2,buttons:3});
      f.move(80,90,2);assert.deepEqual(f.calls.slice(-2),[['up',10,20,0],['absolute',80,90]],'physical bitmap retires only missing button');
      assert.deepEqual([...f.held],[2]);f.up(2);assert.equal(f.held.size,0);assert.equal(f.win.count('mousemove'),0);cases++;
    }
  }
  console.log('PASS '+cases+' authored two-button failure/ownership cases (supplementary DOM/renderer, native JS Promises)');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
