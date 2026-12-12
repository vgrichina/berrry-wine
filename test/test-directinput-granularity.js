'use strict';
// Object-scoped DirectInput granularity via the public production vtables.
// Public x86 COM calls and actual Win32 TIDs 1..16. No Windows VM oracle.
// Microsoft GetProperty/DIPROPDWORD document the axis unit and selectors:
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417908(v=vs.85)
// https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416636(v=vs.85)
// Failure controls require rejection and immutable storage, without inferring
// undocumented HRESULT precedence or LastError behavior.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {checkLoadPeEntry}=require('../lib/process-boot');
const apis=require('../src/api_table.json');
(async()=>{
 const wasm=fs.readFileSync(process.argv[2]||path.join(__dirname,'../build/wine-assembly.wasm'));
 const module=await WebAssembly.compile(wasm),h=await require('./render-helper').bootRenderHarness({prebuiltModule:module,fonts:'none'}),memory=h.memory,ctx=h.hostCtx,imports={host:h.host,gdi:h.gdi},owner=h.exports;
 const pe=fs.readFileSync(path.join(__dirname,'binaries/calc.exe'));new Uint8Array(memory.buffer).set(pe,owner.get_staging());
 assert(checkLoadPeEntry(owner.load_pe(pe.length)));owner.init_dx_com_thunks();
 let e=owner,calls=0;const failures=[];
 const rd=p=>e.guest_read32(p)>>>0,wr=(p,v)=>e.guest_write32(p,v>>>0),bytes=(p,n)=>Array.from({length:n},(_,i)=>e.guest_read8(p+i));
 const alloc=n=>{const p=owner.guest_alloc(n)>>>0;assert(p);return p;};
 const allocations=[],a=n=>{const p=alloc(n);allocations.push(p);return p;};
 const stack=a(8192)+4096,pc=a(128),result=a(8),out=a(8),guid=a(16),area=a(40),fmt=a(24),objs=a(48),info=a(324);
 function invoke(obj,slot,args,target){
  const code=[],word=v=>code.push(v&255,v>>>8&255,v>>>16&255,v>>>24);
  for(const v of args.slice().reverse()){code.push(0x68);word(v);}
  if(obj){assert.equal(rd(rd(rd(obj)+slot*4)),0xcaca0010);code.push(0xb8);word(obj);code.push(0x8b,0,0xff,0x90);word(slot*4);}
  else{code.push(0xb8);word(target);code.push(0xff,0xd0);}
  code.push(0xa3);word(result);code.push(0x89,0x25);word(result+4);code.push(0xc3);assert(code.length<=128);
  code.forEach((v,i)=>e.guest_write8(pc+i,v));e.invalidate_code_range(pc,128);
  for(const [r,v] of Object.entries({ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579}))e['set_'+r](v);
  wr(stack,0xdeadbeef);e.set_esp(stack);e.call_func(pc,0,0,0,0);
  for(let i=0;i<100&&e.get_eip();i++)e.run(10000);
  assert.equal(e.get_eip(),0,'bounded synthetic caller continuation');assert.equal(rd(result+4),stack-20,'stdcall');assert.equal(e.get_esp()>>>0,stack-16);assert.equal(rd(stack),0xdeadbeef);
  for(const [r,v] of Object.entries({ebx:0x13572468,ebp:0x24681357,esi:0x35792468,edi:0x46813579}))assert.equal(e['get_'+r]()>>>0,v,r);
  assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);calls++;return rd(result);
 }
 const com=(obj,slot,...args)=>invoke(obj,slot,[obj,...args]);

 const thunk=owner.get_thunk_base()>>>0,saved=rd(thunk+4);let root=0,mouse=0,keyboard=0,otherMouse=0;
 function eq(actual,expected,label){if(actual!==expected)failures.push({tid:e.get_current_thread_id(),label,actual,expected});}
 function query(object,how,obj,reject,value){
  for(let i=0;i<40;i++)e.guest_write8(area+i,0xa5);const p=area+8;
  [20,16,obj,how,0xdeadbeef].forEach((v,i)=>wr(p+i*4,v));const before=bytes(p,16);
  const result=com(object,5,3,p);if(reject)eq(result>>>31,1,'GetProperty rejected '+how+'/'+obj);else eq(result,0,'GetProperty granularity '+how+'/'+obj);
  eq(rd(p+16),reject?0xdeadbeef:value,'dwData');assert.deepEqual(bytes(p,16),before,'header immutable');assert.deepEqual([...bytes(area,8),...bytes(area+28,12)],Array(20).fill(165),'perimeter');
 }
 try{
  wr(thunk+4,apis.find(a=>a.name==='DirectInputCreateA').id);assert.equal(invoke(0,0,[0x400000,0x700,out,0],thunk),0);root=rd(out);assert(root);
 }finally{wr(thunk+4,saved);}
 try{
  [0x6f1d2b60,0x11cfd5a0,0x4544c7bf,0x00005453].forEach((v,i)=>wr(guid+i*4,v));assert.equal(com(root,3,guid,out,0),0);mouse=rd(out);
  assert.equal(com(root,3,guid,out,0),0);otherMouse=rd(out);assert.notEqual(otherMouse,mouse);
  wr(guid,0x6f1d2b61);assert.equal(com(root,3,guid,out,0),0);keyboard=rd(out);
  // The supported device inventory has no joystick. Never fabricate its axes.
  wr(guid,0x6f1d2b70);wr(out,0xdeadbeef);assert(com(root,3,guid,out,0)>>>31);assert.equal(rd(out),0);
  // Obtain physical IDs from public GetObjectInfo, independently of GetProperty.
  const ids=[];
  for(const ofs of [0,4,8]){wr(info,316);assert.equal(com(mouse,14,info,ofs,1),0);ids.push(rd(info+24));}
  assert.deepEqual(ids,[1,0x101,0x201]);
  [24,16,2,24,3,objs].forEach((v,i)=>wr(fmt+i*4,v));[[0,3],[4,0x103],[8,0x203]].forEach(([ofs,type],i)=>[0,ofs,type,0].forEach((v,j)=>wr(objs+i*16+j*4,v)));assert.equal(com(mouse,11,fmt),0);assert.equal(com(otherMouse,11,fmt),0);
  for(let tid=1;tid<=16;tid++){
   if(tid>1){e=(await WebAssembly.instantiate(module,imports)).exports;e.init_thread(tid-1,owner.get_image_base(),owner.get_code_start(),owner.get_code_end(),owner.get_thunk_base(),owner.get_thunk_end(),owner.get_num_thunks(),owner.get_rsrc_rva());}
   ctx.exports=e;assert.equal(e.get_current_thread_id(),tid);
   for(const [obj,value] of [[0,1],[4,1],[8,120]])query(mouse,1,obj,0,value);
   for(const [obj,value] of ids.map((id,i)=>[id,i===2?120:1]))query(mouse,2,obj,0,value);
   query(mouse,0,0,true);query(mouse,0,8,true);
   query(mouse,2,0x301,true); // nonexistent fourth axis
   query(mouse,2,0x304,true); // real mouse button, not an axis
   query(mouse,3,0x00010038,true); // HID wheel usage on legacy non-HID mouse
   query(keyboard,2,0x1e04,true); // real A key, not a mouse X/Y/Z axis
   query(otherMouse,1,8,0,120);query(mouse,1,12,true);query(mouse,1,7,true);query(mouse,3,8,true);query(mouse,4,8,true);query(keyboard,1,8,true);
   // Reorder all three axes. BYOFFSET resolves the device-owned format map;
   // BYID remains the physical object's identity.
   [24,16,2,24,3,objs].forEach((v,i)=>wr(fmt+i*4,v));[[20,3],[12,0x103],[4,0x203]].forEach(([ofs,type],i)=>[0,ofs,type,0].forEach((v,j)=>wr(objs+i*16+j*4,v)));assert.equal(com(mouse,11,fmt),0);
   query(mouse,1,4,0,120);query(otherMouse,1,4,0,1);query(otherMouse,1,8,0,120);query(mouse,1,12,0,1);query(mouse,1,20,0,1);query(mouse,1,8,true);query(mouse,2,0x201,0,120);
   // Caller descriptor edits do not change the installed object mapping.
   wr(objs+32+4,8);query(mouse,1,4,0,120);
   // Removing Z from a format removes only its offset, not physical identity.
   wr(fmt+16,2);assert.equal(com(mouse,11,fmt),0);
   query(mouse,1,4,true);query(mouse,2,ids[2],0,120);
   wr(objs+32+4,4);wr(fmt+16,3);assert.equal(com(mouse,11,fmt),0);
   // Granularity is read-only. Rejected SetProperty cannot change it.
   [20,16,4,1,7].forEach((v,i)=>wr(area+8+i*4,v));const readOnly=bytes(area,40);
   assert(com(mouse,6,3,area+8)>>>31);assert.deepEqual(bytes(area,40),readOnly);
   query(mouse,1,4,0,120);
   // Restore standard offsets for the next real thread.
   [[0,3],[4,0x103],[8,0x203]].forEach(([ofs,type],i)=>[0,ofs,type,0].forEach((v,j)=>wr(objs+i*16+j*4,v)));assert.equal(com(mouse,11,fmt),0);
   for(const [offset,bad] of [[0,0],[0,16],[0,19],[0,24],[4,0],[4,15],[4,20]]){[20,16,8,1,0xdeadbeef].forEach((v,i)=>wr(area+8+i*4,v));wr(area+8+offset,bad);const badBefore=bytes(area,40);eq(com(mouse,5,3,area+8)>>>31,1,'invalid header');assert.deepEqual(bytes(area,40),badBefore);}
   eq(com(mouse,5,3,0)>>>31,1,'null header');
  }
  // Match the declared units to real browser-input production delivery.
  // A property query must not consume queued relative movement.
  e=owner;ctx.exports=e;
  const state=a(40);assert.equal(com(mouse,7),0);
  assert.equal(com(mouse,9,24,state+8),0); // settle acquisition baseline
  for(const direction of [1,-1]){
   h.renderer.handleRelativeMouseMove(3,-2,{guestCounts:true});
   h.renderer.handleWheel(0,0,direction);
   query(mouse,1,0,0,1);query(mouse,1,8,0,120);
   for(let i=0;i<40;i++)e.guest_write8(state+i,0xa5);
   assert.equal(com(mouse,9,24,state+8),0);
   assert.equal(rd(state+8)|0,3);assert.equal(rd(state+12)|0,-2);
   assert.equal(rd(state+16)|0,-direction*120);
   assert.deepEqual([...bytes(state,8),...bytes(state+32,8)],Array(16).fill(165));
  }
  assert.equal(com(mouse,8),0);
 }finally{e=owner;ctx.exports=e;for(const obj of [keyboard,otherMouse,mouse,root])if(obj)assert.equal(com(obj,2),0);for(const p of allocations.reverse())owner.guest_free(p);ctx.stopAudio?.();}
 console.log(JSON.stringify({moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex'),tids:16,calls,failures}));assert.deepEqual(failures,[]);console.log('PASS public DirectInput granularity real TIDs1..16/object selection/custom map/guards/ABI/lifetime');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
