'use strict';
// EXT_compiled_vertex_array (src/09a8e-gl-state.wat): advertised in
// GL_EXTENSIONS, glLockArraysEXT/glUnlockArraysEXT resolve through both
// wglGetProcAddress and GetProcAddress, keep their lock range as queryable
// client state with the extension's errors, execute immediately inside
// GL_COMPILE, and leave drawing unchanged. Quake III takes its glDrawElements
// path only when this extension exists; the draw-equivalence case below is
// its R_DrawStripElements fallback (glArrayElement strips) against the
// locked glDrawElements of the same triangles, compared pixel for pixel.
const {ownedAnswer,ownedRenderer}=require('./helpers/gl-owned-host');
const assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..'),req=p=>require(path.join(root,p));
const {bootRenderHarness}=req('test/render-helper');
const Stream=req('lib/gl-command-stream');
const extraWat=`
 (func (export "cva_init")
   (global.set $thunk_guest_base (i32.add (global.get $image_base) (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE))))
   (call $update_thunk_end))
 (func (export "cva_regs") (result i32) (global.get $reg_base))
 (func (export "cva_module") (param $name i32) (result i32)
   (call $handle_LoadLibraryA (local.get $name) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "cva_lookup") (param $module i32) (param $name i32) (result i32)
   (call $handle_GetProcAddress (local.get $module) (local.get $name) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "cva_invoke") (param $thunk i32) (result i32)
   (call $win32_dispatch (i32.div_u (i32.sub (local.get $thunk) (global.get $thunk_guest_base)) (i32.const 8))) (i32.load (global.get $reg_base)))
 (func (export "cva_dc") (result i32)
   (call $handle_GetDC (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
   (drop (call $gdi_dc_set_field (i32.load (global.get $reg_base)) (i32.const 92) (i32.const 42) (i32.const 0)))
   (i32.load (global.get $reg_base)))`;

async function run(){
 const bytes=req('test/compile-src').compileSrcWasm((file,source)=>file==='13-exports.wat'?source+extraWat:source);
 let memory;
 const h=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes),width:64,height:64,extraHostOverrides:{gpu_gl_call(op,at,n){
  if(op===Stream.WAT_STREAM_FLUSH_OPCODE)return ownedAnswer(memory,at,n);
  return 0;
 }}});
 memory=h.memory;const e=h.exports,dv=()=>new DataView(memory.buffer),wa=p=>e.guest_to_wasm(p)>>>0;
 e.init_thread(1,0x400000,0,0,0,0,0);e.heap_init(0x800000);
 ownedRenderer(()=>e,{42:{hwnd:42,w:64,h:64,clientRect:{w:64,h:64}}});
 e.cva_init();
 const regs=e.cva_regs(),stackGuest=e.guest_alloc(256)>>>0,stack=wa(stackGuest),output=e.guest_alloc(64)>>>0;
 const str=s=>{const p=e.guest_alloc(s.length+1)>>>0;new Uint8Array(memory.buffer,wa(p),s.length+1).set(Buffer.from(s+'\0'));return p;};
 const cstr=p=>{const u=new Uint8Array(memory.buffer);let s='';for(let q=wa(p);u[q];q++)s+=String.fromCharCode(u[q]);return s;};
 const table=req('src/api_table.json'),module=e.cva_module(str('opengl32.dll'));assert(module,'opengl32 module');
 const resolved=new Map();
 const thunkId=p=>dv().getUint32(wa(p)+4,true);
 function invoke(thunk,name,args,float){
  const v=dv();for(let i=0;i<8;i++)v.setUint32(regs+i*4,0x55660000+i,true);
  v.setUint32(regs+16,stackGuest,true);new Uint8Array(memory.buffer,stack,256).fill(0xa5);
  v.setUint32(stack,0x12345678,true);
  args.forEach((x,i)=>float&&float.includes(i)?v.setFloat32(stack+4+i*4,x,true):v.setUint32(stack+4+i*4,x>>>0,true));
  const value=e.cva_invoke(thunk)>>>0;
  assert.strictEqual(dv().getUint32(regs+16,true),stackGuest+4*(args.length+1),'stdcall '+name);
  for(let i=1;i<8;i++)if(i!==4)assert.strictEqual(dv().getUint32(regs+i*4,true),0x55660000+i,'register '+name);
  return value;
 }
 function call(name,args=[],float=null){
  if(!resolved.has(name)){dv().setUint32(regs+16,stackGuest,true);const p=e.cva_lookup(module,str(name))>>>0;
   assert(p,'GetProcAddress '+name);assert.strictEqual(thunkId(p),table.find(a=>a.name===name).id,name+' identity');resolved.set(name,p);}
  return invoke(resolved.get(name),name,args,float);
 }
 const dc=e.cva_dc()>>>0,context=call('wglCreateContext',[dc]);assert(context);assert.strictEqual(call('wglMakeCurrent',[dc,context]),1);
 e.gl_sw_set_default_size(64,64);

 // 1. Advertised, and both lookup routes return the real APIs.
 const ext=cstr(call('glGetString',[0x1f03])).split(' ').filter(Boolean);
 assert(ext.includes('GL_EXT_compiled_vertex_array'),'GL_EXTENSIONS advertises EXT_compiled_vertex_array: '+ext);
 assert(ext.includes('GL_ARB_multitexture'),'ARB_multitexture still advertised');
 for(const name of ['glLockArraysEXT','glUnlockArraysEXT']){
  const viaWgl=call('wglGetProcAddress',[str(name)]);
  assert(viaWgl,'wglGetProcAddress '+name);assert.strictEqual(thunkId(viaWgl),table.find(a=>a.name===name).id,name+' wgl identity');
  resolved.set(name,viaWgl);
 }

 // 2. Lock range state, errors, and immediate execution inside GL_COMPILE.
 const LOCK_FIRST=0x81a8,LOCK_COUNT=0x81a9,INVALID_VALUE=0x501,INVALID_OPERATION=0x502;
 const q=p=>{call('glGetIntegerv',[p,output]);return dv().getInt32(wa(output),true);};
 const lock=()=>[q(LOCK_FIRST),q(LOCK_COUNT)];
 const err=()=>call('glGetError');
 assert.deepStrictEqual(lock(),[0,0],'initially unlocked');assert.strictEqual(err(),0);
 call('glLockArraysEXT',[2,5]);assert.strictEqual(err(),0);assert.deepStrictEqual(lock(),[2,5],'lock range queryable');
 call('glGetFloatv',[LOCK_COUNT,output]);assert.strictEqual(dv().getFloat32(wa(output),true),5,'float query');
 call('glLockArraysEXT',[0,1]);assert.strictEqual(err(),INVALID_OPERATION,'double lock');assert.deepStrictEqual(lock(),[2,5],'failed lock leaves range');
 call('glUnlockArraysEXT');assert.strictEqual(err(),0);assert.deepStrictEqual(lock(),[0,0],'unlock clears range');
 call('glUnlockArraysEXT');assert.strictEqual(err(),INVALID_OPERATION,'unlock without lock');
 call('glLockArraysEXT',[-1,3]);assert.strictEqual(err(),INVALID_VALUE,'negative first');
 call('glLockArraysEXT',[0,0]);assert.strictEqual(err(),INVALID_VALUE,'zero count');
 assert.deepStrictEqual(lock(),[0,0],'rejected locks leave it unlocked');
 call('glBegin',[4]);call('glLockArraysEXT',[0,3]);call('glEnd');
 assert.strictEqual(err(),INVALID_OPERATION,'lock inside Begin/End');assert.deepStrictEqual(lock(),[0,0]);
 const list=call('glGenLists',[1]);call('glNewList',[list,0x1300]);call('glLockArraysEXT',[1,2]);call('glEndList');
 assert.strictEqual(err(),0);assert.deepStrictEqual(lock(),[1,2],'not compiled into the list: executed immediately');
 call('glUnlockArraysEXT');call('glCallList',[list]);assert.deepStrictEqual(lock(),[0,0],'the list replays no lock');
 assert.strictEqual(err(),0);

 // 3. Drawing: Quake III's strip fallback vs its locked glDrawElements.
 call('glViewport',[0,0,64,64]);
 call('glMatrixMode',[0x1701]);call('glLoadIdentity');call('glOrtho',[0,0,0,0x40500000,0,0,0,0x40500000,0,0xbff00000,0,0x3ff00000]);
 call('glMatrixMode',[0x1700]);call('glLoadIdentity');
 const N=6,vtx=e.guest_alloc(N*16)>>>0,col=e.guest_alloc(N*4)>>>0,idx=e.guest_alloc(64)>>>0;
 // A 3x2 grid of vertices (stride 16 like tess.xyz), distinct RGBA bytes each.
 const pts=[[4,4],[32,6],[60,4],[6,60],[30,58],[60,60]];
 pts.forEach(([x,y],i)=>{dv().setFloat32(wa(vtx)+i*16,x,true);dv().setFloat32(wa(vtx)+i*16+4,y,true);dv().setFloat32(wa(vtx)+i*16+8,0,true);
  dv().setUint32(wa(col)+i*4,[0xff2040e0,0xff40e020,0xffe02040,0xff808080,0xff10c0c0,0xffc010c0][i],true);});
 const tris=[0,3,1, 1,3,4, 1,4,2, 2,4,5];
 new Uint32Array(memory.buffer,wa(idx),tris.length).set(tris);
 call('glVertexPointer',[3,0x1406,16,vtx]);call('glColorPointer',[4,0x1401,0,col]);
 call('glEnableClientState',[0x8074]);call('glEnableClientState',[0x8076]);
 call('glDisable',[0xb71]);call('glDisable',[0xb44]);call('glShadeModel',[0x1d01]);
 const frame=()=>{call('glFinish');const entry=e.gl_sw_entry()>>>0,v=dv(),pitch=v.getUint16(entry+18,true),height=v.getUint16(entry+14,true),dib=v.getUint32(entry+20,true);
  return Buffer.from(new Uint8Array(memory.buffer,dib,pitch*height));};
 const draw=fn=>{call('glClearColor',[0,0,0,1],[0,1,2,3]);call('glClear',[0x4100]);fn();assert.strictEqual(err(),0,'draw raised no error');return frame();};
 const blank=draw(()=>{});
 // R_DrawStripElements: the triangle list walked as strips of glArrayElement.
 const strips=draw(()=>{call('glBegin',[5]);for(const i of [0,3,1,4,2,5])call('glArrayElement',[i]);call('glEnd');});
 const elements=draw(()=>{call('glBegin',[4]);for(const i of tris)call('glArrayElement',[i]);call('glEnd');});
 const locked=draw(()=>{call('glLockArraysEXT',[0,N]);call('glDrawElements',[4,tris.length,0x1405,idx]);call('glUnlockArraysEXT');});
 const unlocked=draw(()=>call('glDrawElements',[4,tris.length,0x1405,idx]));
 assert(!strips.equals(blank),'the mesh draws');
 assert(strips.equals(elements),'strips of glArrayElement == glArrayElement triangles');
 assert(locked.equals(elements),'locked glDrawElements == the glArrayElement path, pixel for pixel');
 assert(unlocked.equals(locked),'locking changes nothing drawn');
 // Data written while locked is still what the next draw reads (no stale cache).
 const moved=draw(()=>{call('glLockArraysEXT',[0,N]);call('glDrawElements',[4,tris.length,0x1405,idx]);
  dv().setUint32(wa(col)+4*4,0xff000000,true);call('glDrawElements',[4,tris.length,0x1405,idx]);call('glUnlockArraysEXT');});
 assert(!moved.equals(locked),'a draw after a locked-data change reads the new data');
 assert.strictEqual(call('wglDeleteContext',[context]),1);
 console.log(JSON.stringify({pass:true,extensions:ext}));
}
run().catch(err=>{console.error(err);process.exitCode=1;});
