'use strict';
// A real DOM RMB drag while the guest confines its Win32 cursor must still
// produce physical DirectInput axes. Settlers III uses this combination.
const assert = require('node:assert/strict');
const {Win98Renderer} = require('../lib/renderer');
const regions = require('../lib/region-map.generated');
const listeners = new Map(), noop = () => {};
const add = (n,f) => {if(!listeners.has(n)) listeners.set(n,new Set());listeners.get(n).add(f);};
const emit = (n,e) => {for(const f of [...listeners.get(n)||[]]) f(e);};
const ctx = new Proxy({}, {get:(_,k)=>k==='measureText'?()=>({width:0}):noop});
const canvas = {width:640,height:480,style:{},getContext:()=>ctx,
 getBoundingClientRect:()=>({left:0,top:0,width:640,height:480}),
 addEventListener:add,removeEventListener:(n,f)=>listeners.get(n)?.delete(f),
 setAttribute:noop,focus:noop,classList:{toggle:noop}};
global.window={addEventListener:add,removeEventListener:noop};
global.document={pointerLockElement:null,body:{},documentElement:{},activeElement:canvas,
 visibilityState:'visible',addEventListener:add,getElementById:()=>null,
 querySelectorAll:()=>[],elementFromPoint:()=>canvas};
const oldInterval=global.setInterval;global.setInterval=()=>({unref:noop});
try {
 const r=new Win98Renderer(canvas), memory=new WebAssembly.Memory({initial:Math.ceil((regions.BASE.DI_MOUSE_INPUT_STATE+512)/65536),maximum:8192,shared:true});
 r.wasmMemory=memory;let clip=false;
 const wasm={exports:{get_capture_hwnd:()=>0,get_authoritative_capture_hwnd:()=>0,wnd_top_level:h=>h,
 clip_cursor_active:()=>+clip,clip_cursor_left:()=>100,clip_cursor_top:()=>100,
 clip_cursor_right:()=>101,clip_cursor_bottom:()=>101}};
 r.wasm=wasm;r.windows[7]={hwnd:7,visible:true,isChild:false,x:0,y:0,w:640,h:480,hasCaption:false,style:0,zOrder:1,wasm};
 require('../lib/browser-input').wireCanvasInput(canvas,r,{runningApps:[{wine:{running:true}}],debugMode:false});
 const ev=(x,y,buttons=2)=>({button:2,buttons,clientX:x,clientY:y,preventDefault:noop,stopPropagation:noop});
 canvas.onmousemove(ev(100,100,0));canvas.onmousedown(ev(100,100));clip=true;
 emit('mousemove',ev(120,110));emit('mousemove',ev(135,105));
 assert.deepEqual([r._mouseX,r._mouseY],[100,100],'Win32 cursor stays confined');
 const words=new Int32Array(memory.buffer),b=regions.BASE.DI_MOUSE_INPUT_STATE>>>2;
 assert.deepEqual([words[b],words[b+1]],[35,5],'DOM physical motion survives single-pixel clipping');
 const records=()=>Array.from({length:words[b+3]-words[b+2]},(_,i)=>words[b+4+(words[b+2]+i)%64]);
 assert(records().some(v=>(v>>>28)===5),'buffered X motion exists');
 emit('mouseup',ev(135,105,0));assert.equal(r.peekAsyncKeyState(2),0,'RMB release balanced');
 clip=false;canvas.onmousemove(ev(140,110,0));
 assert.deepEqual([words[b],words[b+1]],[40,10],'unclip does not synthesize a jump');
 r.handleMouseMove(300,300,{teleport:true});r.handleMouseMove(302,303);
 assert.deepEqual([words[b],words[b+1]],[42,13],'touch teleport reanchors without physical motion');
 console.log('PASS DOM clipped RMB DirectInput motion, buffered axes, Win32 confinement, release, unclip and teleport');
} finally {global.setInterval=oldInterval;}
