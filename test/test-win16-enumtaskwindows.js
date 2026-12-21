'use strict';
// Win98 compatibility: authored NE tasks use actual public Win16 imports.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(child){
 const {b}=modalImage();b.fill(0,0x200);const c=[],rel=[],refs=[],labels={};
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v)},mem=o=>{emit(0xff,0x36);word(o)},save=o=>{emit(0xa3);word(o)},set=(o,v)=>{emit(0xc7,6);word(o);word(v)},ptr=o=>{emit(0x1e);push(o)};
 const api=(o,m=1)=>{emit(0x9a);rel.push({at:c.length,o,m});word(65535);word(0)},label=n=>labels[n]=c.length,ref=n=>{refs.push({at:c.length,n});word(0)},jump=(op,n)=>{if(op!==0xeb)emit(op^1,3);emit(0xe9);refs.push({at:c.length,n,relative:true});word(0)};
 const create=(out,style=0x8000,parent=0)=>{ptr(0xc0);ptr(child?0xe0:0xd0);push(style);push(0);push(1);push(2);push(40);push(30);parent?mem(parent):push(0);push(0);push(0);push(0);push(0);api(41);save(out)};
 const enumerate=(task,table,out,ordinal=225)=>{if(ordinal===225)mem(task);mem(0x52);mem(0x50);push(0x89ab);push(table);api(ordinal);save(out)};
 api(36,2);save(0x10);emit(0x0e,0x68);ref('callback');mem(0x10);api(51,2);save(0x50);emit(0x89,0x16,0x52,0);emit(0x1e,0x0e,0x1f);api(36,2);emit(0x1f);save(0x1c);create(4);create(6,0x4000,4);create(8,0x8000,4); // hidden owned popup is top-level
 if(child){set(0x7e,0xc11d);label('idle');ptr(0x500);push(0);push(0);push(0);api(108);emit(0x81,0x3e,2,5,1,4);jump(0x75,'idle');emit(0xb8,0,0x4c,0xcd,0x21)}else{
  ptr(0xf0);push(1);api(166,2);save(0x12);
  label('wait');ptr(0xc0);ptr(0xe0);api(50);emit(0x85,0xc0);jump(0x74,'wait');save(0x14);emit(0x50);api(224);save(0x16);
  emit(0x8b,0xc4);save(0x20);emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c);
  enumerate(0x10,0x200,0x30);enumerate(0x16,0x240,0x32);
  set(0x18,1);enumerate(0x10,0x280,0x34);set(0x18,2);enumerate(0x10,0x2c0,0x36);
  set(0x18,3);enumerate(0x10,0x340,0x38);set(0x18,0);enumerate(0x10,0x380,0x3a);
  // EnumWindows remains a separate API and sees both emulated tasks.
  enumerate(0,0x3c0,0x3c,54);set(0x18,4);enumerate(0x10,0x400,0x42);set(0x18,0);enumerate(0x10,0x440,0x44);
  emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0,0x8c,0xd8);save(0x2a);mem(0x14);push(0x401);push(0);push(0);push(0);api(110);set(0x7e,0x600d);label('waitExit');mem(0x14);api(224);emit(0x85,0xc0);jump(0x75,'waitExit');enumerate(0x16,0x480,0x46);mem(0x52);mem(0x50);api(52,2);set(0x7e,0x700d);label('idle');emit(0xeb,0xfe);
 }
 label('callback');save(0x2c);emit(0x55,0x8b,0xec,0x1e,0x8e,0xd8,0x53,0x56,0x57,0x06); // HWND BP+10, DWORD BP+6/+8
 emit(0x8b,0x5e,6,0x8b,0x07,0x8b,0xf0,0xd1,0xe6,0x8b,0x56,10,0x89,0x50,4,0xff,7,0x8b,0x46,8,0x89,0x47,2);
 emit(0x83,0x3e,0x18,0,1);jump(0x74,'stop');emit(0x83,0x3e,0x18,0,2);jump(0x75,'mutation');
 set(0x18,0);enumerate(0x16,0x300,0x40);set(0x18,2);jump(0xeb,'continue');
 label('mutation');emit(0x83,0x3e,0x18,0,4);jump(0x75,'parentMutation');emit(0xff,0x76,10);api(53);jump(0xeb,'continue');label('parentMutation');emit(0x83,0x3e,0x18,0,3);jump(0x75,'continue');
 // Destroy current and remaining original windows. Add a new top-level window
 // in the callback: it is outside this invocation's initial set.
 mem(4);api(53);mem(8);api(53);create(0x1a);set(0x18,0);
 label('continue');emit(0xb8,0,1,0xba,0xff,0xff);jump(0xeb,'return'); // AX=0x100 is TRUE; DX is irrelevant
 label('stop');emit(0x33,0xc0,0xba,1,0);label('return');emit(0x07,0x5f,0x5e,0x5b,0x1f,0xc9,0xca,6,0);
 for(const r of refs){assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255}assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(rel.length,0x1200);rel.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6)});
 b.write('STATIC\0',0x18c0);b.write('ENUM-PARENT\0',0x18d0);b.write('ENUM-CHILD\0',0x18e0);b.write('CHILD.EXE\0',0x18f0);return b;
}
(async()=>{
 const mod=new WebAssembly.Module(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm')),calls=[],exits=[],childBytes=image(true);let e,h;
 h=await bootRenderHarness({prebuiltModule:mod,fonts:'none',extraHostOverrides:{crash_unimplemented:(...a)=>{throw Error('UNIMPLEMENTED '+a.join(','))},exit_thread:c=>exits.push(c),process_ctl:()=>-1,win16_stage_module:(name,id)=>{new Uint8Array(h.memory.buffer).set(childBytes,e.win16_dll_staging(id));return childBytes.length},create_thread:(...a)=>{calls.push(a);return 2},log_i32:v=>{if(process.env.WINE_ENUM_TRACE)console.log('log_i32',v>>>0)}}});e=h.exports;
 for(const p of ['c:\\child.exe','c:\\windows\\child.exe'])h.hostCtx.vfs.files.set(p,{data:childBytes,attrs:0x20});
 const bytes=image(false);new Uint8Array(h.memory.buffer).set(bytes,e.get_staging());assert(e.load_ne(bytes.length));const base=e.win16_seg_base_of(3),get=(x,o)=>x.guest_read8(o)|(x.guest_read8(o+1)<<8),g=o=>get(e,base+o);
 for(let i=0;i<20&&!calls.length;i++){e.clear_yield();e.run(100)}assert.equal(calls.length,1);
 const child=(await WebAssembly.instantiate(mod,{host:h.host})).exports;child.init_thread(1,0,0,0,0,0,0,0);child.set_hwnd_base(0x18001);const stack=child.guest_stack_alloc(4096);child.guest_write32(stack+4092,calls[0][1]);child.guest_write32(stack+4088,0);child.set_esp(stack+4088);child.set_eip(calls[0][0]);
 for(let i=0;i<20;i++){child.clear_yield();child.run(1000);if(get(child,child.win16_seg_base_of(3)+0x7e)===0xc11d)break}
 const cb=child.win16_seg_base_of(3),cg=o=>get(child,cb+o);assert.equal(cg(0x7e),0xc11d);
 for(let i=0;i<30&&g(0x7e)!==0x600d;i++){e.clear_yield();e.run(1000)}assert.equal(g(0x7e),0x600d);
 const table=o=>Array.from({length:g(o)},(_,i)=>g(o+4+i*2)).sort((a,b)=>a-b),same=(a,b)=>assert.deepEqual(a,b.sort((x,y)=>x-y));
 assert.notEqual(g(0x10),cg(0x10));assert.equal(g(0x1c),g(0x10),'task identity is stable with a different DS');assert.equal(cg(0x1c),cg(0x10));assert.equal(g(0x440),0,'live task with no windows has no callbacks');assert.equal(g(0x44),1,'empty valid-task enumeration completes');assert.equal(g(0x16),cg(0x10),'GetWindowTask resolves actual foreign creator, not caller DS or HINSTANCE');
 // Originals may have been destroyed; handles remain in the authored task data.
 same(table(0x200),[g(4),g(8)]);same(table(0x240),[cg(4),cg(8)]);assert.equal(g(0x280),1);assert.equal(g(0x34),0);
 same(table(0x2c0),[g(4),g(8)]);assert.equal(g(0x300),4,'each outer callback independently reenters foreign enumeration');assert.equal(g(0x340),1,'destroyed pending windows are skipped and new windows excluded');
 same(table(0x380),[g(0x1a)]);same(table(0x3c0),[g(0x1a),cg(4),cg(8)]);
 for(const o of [0x30,0x32,0x36,0x38,0x3a,0x3c,0x40])assert.notEqual(g(o),0,'completed enumeration returns TRUE');
 for(const o of [0x200,0x240,0x280,0x2c0,0x300,0x340,0x380,0x3c0])assert.equal(g(o+2),0x89ab,'DWORD high word preserved');
 assert.equal(g(0x20),g(0x22),'Pascal cleanup after nested and mutating callbacks');assert.deepEqual([g(0x24),g(0x26),g(0x28)],[0x5a5a,0x6b6b,0x7c7c]);assert.equal(g(0x2a),g(0x10));assert.equal(g(0x2c),g(0x10),'callback AX supplies caller DGROUP for the far Pascal data prologue');
 for(let i=0;i<30&&!exits.length;i++){child.clear_yield();child.run(1000)}assert.deepEqual(exits,[0],'real child DOS termination');for(let i=0;i<30&&g(0x7e)!==0x700d;i++){e.clear_yield();e.run(1000)}assert.equal(g(0x7e),0x700d);assert.equal(g(0x480),0,'retired task cannot enumerate its old window records');
 console.log('PASS public NE USER225 real task ownership/top-level hidden popup/foreign exclusion/BOOL stop/nested callbacks/mutation/lifetime/DWORD/Pascal ABI; USER54 neighbor');
})().catch(err=>{console.error(err);process.exitCode=1});
