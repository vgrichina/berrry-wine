#!/usr/bin/env node
'use strict';
// USER.190 compatibility for emulated guest games. No original binaries,
// external Windows runtime, or real user input. All far calls are NE imports.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const root=require('path').resolve(__dirname,'..');
// Entire NE image and its real USER/GDI imports are authored below.
const dir=process.env.WIN16_QUERY_OUTPUT || null;
const {neLifecycleImage}=require(root+'/test/helpers/ne-lifecycle-image');
const {createHostImports}=require(root+'/lib/host-imports');
const {compileSrcWasm}=require(root+'/test/compile-src');
const ctx={createHostImports,require:require('module').createRequire(root+'/host.js'),console:{log(){},error(){}}};
vm.runInNewContext(fs.readFileSync(root+'/host.js','utf8')+'\n;globalThis.Host=WineAssembly;',ctx);
const extra=`
(func (export "probe_wide") (param i32) (result i32) (call $win16_h32 (local.get 0)))
(func (export "probe_slot") (param i32) (result i32) (call $wnd_table_find (local.get 0)))
(func (export "probe_flags") (param i32) (result i32) (call $nc_flags_test (local.get 0)))
(func (export "probe_dirty") (param i32) (result i32) (call $update_get_rect (local.get 0) (i32.const 0)))
(func (export "probe_dc") (param i32) (result i32) (call $gdi_dc_state_entry (local.get 0) (i32.const 0)))
(func (export "probe_mapping") (param $full i32) (result i32)
 (local $i i32) (local $count i32)
 (local.set $i (i32.const 1))
 (block $done (loop $next
  (br_if $done (i32.gt_u (local.get $i) (call $win16_handle_next_get)))
  (if (i32.eq (i32.load (i32.add (call $win16_handle_table) (i32.shl (local.get $i) (i32.const 2)))) (local.get $full))
   (then (local.set $count (i32.add (local.get $count) (i32.const 1)))))
  (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $next)))
 (local.get $count))
(func (export "probe_stride") (result i32) (global.get $GDI_DC_STATE_STRIDE))
`;
function fixture({mode,handled,own,erase=1,nullRect=false,renew=false}) {
 const b=Buffer.alloc(0x3400),n=0x80,w=(p,v)=>b.writeUInt16LE(v&65535,p);
 neLifecycleImage({dependencies:['USER','GDI']}).copy(b,0,0,0x200);
 for(const [o,v] of [[12,1],[0x14,0],[0x18,0xff00],[0x1a,2],[0x42,0x2000],[0x44,0x100],[0x46,0x2000],[0x48,0x260],[0x4a,0xe00],[0x4c,1],[0x4e,0]])w(n+o,v);
 const c=[],rel=[],emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o);};
 const far=o=>{emit(0x1e);push(o);};
 const call=(ord,mod=1)=>{emit(0x9a);rel.push([c.length,ord,mod]);word(0xffff);word(0);};
 const save=o=>{emit(0xa3);word(o);};
 const set=(o,v)=>{emit(0xc7,6);word(o);word(v);};
 const create=()=>{far(0x180);far(0x190);push(0x1000);push(0);for(const v of [0,0,120,100,0,0,0,0,0])push(v);call(41);};
 const validate=o=>{mem(o);push(0);push(0);call(127);};
 const invalidate=(o,r)=>{mem(o);far(r);push(1);call(125);};
 const paint=(o,ps,ord)=>{mem(o);far(ps);call(ord);};
 emit(0x8b,0xc4);save(0x80);
 emit(0x0e,0x58);save(0x104);emit(0x1e,0x58);save(0x118);
 far(0x100);call(57);save(4);create();save(0);validate(0);invalidate(0,0x200);
 // Stop here to inspect the actual initial HWND/table slot, before the call.
 emit(0xeb,0);const start=c.length;emit(0x90);
 emit(0xbb,0x55,0x55,0xbe,0x66,0x66,0xbf,0x77,0x77,0xbd,0x44,0x44);
 mem(0);if(nullRect){push(0);push(0);}else far(0x280);push(erase);call(190);
 save(0x10);emit(0x89,0x16,0x12,0,0x8b,0xc4);save(0x82);
 // Observe remaining damage without erasing it, after the outer callback.
 mem(mode==='replace'&&erase?2:0);far(0x340);push(0);call(190);save(0x348);
 emit(0x8b,0xc4);save(0x84);set(0x86,0x600d);
 emit(0xeb,0);const done=c.length;emit(0xeb,0xfe);
 while(c.length<0x1000)emit(0x90);
 // Real FAR Pascal WNDPROC: BP+14 HWND, BP+12 message, BP+10 HDC.
 emit(0x55,0x89,0xe5,0x53,0x56,0x57,0x83,0x7e,0x0c,0x14,0x0f,0x85);const skip=c.length;word(0);
 emit(0xff,6,0x20,0,0x8b,0x46,0x0a);save(0x22);
 emit(0x8b,0x46,0x0e);save(0x30);emit(0x8b,0x46,6);save(0x32);emit(0x8b,0x46,8);save(0x34);
 mem(0x22);far(0x300);call(77,2);save(0x308);
 emit(0xeb,0);const firstStop=c.length;emit(0xeb,0xfe);
 if(mode!=='live'){emit(0xff,0x76,0x0e);call(53);save(0x24);}
 if(mode==='replace'){
   create();save(2);validate(2);invalidate(2,0x210);mem(2);call(66);save(0x26);
   mem(0x26);far(0x310);call(77,2);save(0x318);
 }
 // Reentry on the same window cannot resend the erase being serviced.
 if(mode==='live'){mem(0);far(0x360);push(1);call(190);save(0x368);}
 if(renew && mode==='live')invalidate(0,0x210);
 set(0x28,0xface);
 // Inspection checkpoint before RETF; resume only this authored guest loop.
 // This lets the test compare replacement DC state across the API completion.
 emit(0xeb,0);const callbackStop=c.length;emit(0xeb,0xfe);
 emit(0xb8);word(handled);emit(0xba);word(handled>>>16);
 emit(0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 const other=c.length;c[skip]=(other-skip-2)&255;c[skip+1]=(other-skip-2)>>>8;
 // Observe both actual destruction notifications without recursively destroying.
 emit(0x83,0x7e,0x0c,2,0x75,4,0xff,6,0x2a,0);
 emit(0x81,0x7e,0x0c,0x82,0,0x75,4,0xff,6,0x2c,0);
 emit(0xb8,1,0,0x31,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
 b.set(c,0x200);w(0x2200,rel.length);rel.forEach(([at,ord,mod],i)=>{const p=0x2202+i*8;b[p]=3;b[p+1]=1;w(p+2,at);w(p+4,mod);w(p+6,ord);});
 w(0x2600+0x100,own?0x20:0);w(0x2600+0x102,0x1000);w(0x2600+0x116,0x180);
 b.write('NE_ERASE\0',0x2600+0x180);b.write('Erase lifetime\0',0x2600+0x190);
 w(0x2600+0x27e,0x1234);w(0x2600+0x288,0x5678);
 [3,4,12,15].forEach((v,i)=>w(0x2600+0x200+i*2,v));[21,16,30,23].forEach((v,i)=>w(0x2600+0x210+i*2,v));
 return {b,start,done,callbackStop,firstStop};
}
let checks=0;const failures=[];
function eq(a,b,label){checks++;try{assert.deepEqual(a,b,label);}catch(error){failures.push({label,actual:a,expected:b});}}
async function run(module,options) {
 const wine=new ctx.Host();wine.memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});wine.logToUI=()=>{};
 const imports=wine.getImports({detached:true,threadId:1});imports.host.memory=wine.memory;
 imports.host.get_window_client_size=()=>120|(100<<16);
 imports.host.get_window_rect=(_h,p)=>[20,20,140,120].forEach((x,i)=>new DataView(wine.memory.buffer).setInt32(p+4*i,x,true));
 const {exports:e}=await WebAssembly.instantiate(module,imports);wine.instance={exports:e};
 const {b,start,done,callbackStop,firstStop}=fixture(options);if(dir)fs.writeFileSync(dir+'/fixture-'+Object.values(options).join('-')+'.ne',b);
 new Uint8Array(wine.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);
 const code=e.get_eip(),data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
 const finish=off=>{e.clear_yield();e.set_bp(code+off);for(let i=0;i<100&&e.get_eip()!==code+off;i++)e.run(200);if(e.get_eip()!==code+off)console.error({options,eip:e.get_eip(),esp:e.get_esp(),words:Array.from({length:24},(_,i)=>get(i*2))});eq(e.get_eip(),code+off,'finite real guest continuation');e.clear_bp();return e.get_eip()===code+off;};
 finish(start);const old=e.probe_wide(get(0)),slot=e.probe_slot(old),dcBefore=e.gdi_dc_state_used();console.log({options,start,done,old,slot,flags:e.probe_flags(old),dirty:e.probe_dirty(old)});
 let next=0,nextDC=0,snapshot=null,borrowed=0;
 if(options.erase){
   if(!finish(firstStop)){
     // A baseline that skips erasure reaches the caller's final loop instead.
     // End this finite instance; never fake a callback by advancing into it.
     eq(get(0x20),1,'required far callback entered');
     eq(get(0x86),0x600d,'missing-callback baseline returned to guest');
     console.log(JSON.stringify({missingEraseCallback:true,options}));return;
   }
   borrowed=e.probe_wide(get(0x22));assert(borrowed);assert(e.probe_dc(borrowed));
   e.set_eip(code+firstStop+2);
   finish(callbackStop);eq(get(0x20),1,'one synchronous far erase');eq(get(0x28),0xface,'callback completes nested API work');
   if(options.mode==='replace'){
     next=e.probe_wide(get(2));nextDC=e.probe_wide(get(0x26));eq(e.probe_slot(next),slot,'actual CreateWindow reuses same table slot');assert(next!==old);assert(nextDC);
     const p=e.probe_dc(nextDC);assert(p);snapshot=Buffer.from(new Uint8Array(wine.memory.buffer,p,e.probe_stride()));
   }
 }
 if(options.erase)e.set_eip(code+callbackStop+2);
 finish(done);
 eq(get(0x86),0x600d,'guest caller completed');eq([get(0x82),get(0x84)],[get(0x80),get(0x80)],'balanced Pascal callback/API stack');
 eq([e.get_ebx()&65535,e.get_esi()&65535,e.get_edi()&65535,e.get_ebp()&65535],[0x5555,0x6666,0x7777,0x4444],'caller nonvolatile registers');eq(e.get_sync_msg_depth(),0,'no leaked Win32 callback frame');
 eq(get(0x10),1,'query finds damage before callback');eq(get(0x12),0,'BOOL result clears DX');
 eq([get(0x27e),get(0x288)],[0x1234,0x5678],'RECT16 guards');
 if(options.nullRect)eq([0,2,4,6].map(o=>get(0x280+o)),[0,0,0,0],'NULL RECT leaves destination untouched');
 if(!options.nullRect)eq([0,2,4,6].map(o=>get(0x280+o)),[3,4,12,15],'RECT16 snapshot survives callback');
 eq(get(0x20),options.erase?1:0,'synchronous far erase count');
 if(options.erase){
   eq([get(0x30),get(0x32),get(0x34)],[get(0),0,0],'callback HWND and zero LPARAM');
   eq(get(0x308),2,'borrowed clip simple');eq([0,2,4,6].map(o=>get(0x300+o)),[3,4,12,15],'borrowed clip exact');
   eq(!!e.probe_dc(borrowed),options.mode==='live'&&options.own,'temporary DC retired / private DC preserved');
   eq(e.probe_mapping(borrowed),options.mode==='live'&&options.own?1:0,'temporary narrow DC mapping retired / private mapping retained');
 }
 if(!options.erase || options.mode==='live'){
   eq(e.probe_slot(old),slot,'live window');eq(e.probe_dirty(old),1,'query never validates damage');
   eq(e.probe_flags(old)&2,!options.erase||!options.handled||options.renew?2:0,'erase result and fresh erase retained');
   eq([0,2,4,6].map(o=>get(0x340+o)),options.erase&&options.renew?[3,4,30,23]:[3,4,12,15],'remaining exact damage');
   if(options.erase)eq(get(0x368),1,'nested same-window query finds damage without recursive erase');
 }else{
   eq(get(0x24),1,'DestroyWindow succeeded');eq(e.probe_slot(old),-1,'old full HWND dead');
   eq(e.probe_flags(old)&2,0,'no stale erase');eq(e.probe_dirty(old),0,'no stale damage');
   if(options.mode==='replace'){
     eq(e.probe_flags(next)&2,2,'replacement erase retained');eq(e.probe_dirty(next),1,'replacement damage retained');
     eq([0,2,4,6].map(o=>get(0x340+o)),[21,16,30,23],'replacement exact damage');
     const p=e.probe_dc(nextDC);assert(p);eq(Buffer.from(new Uint8Array(wine.memory.buffer,p,e.probe_stride())),snapshot,'replacement entire private DC unchanged');
   }
 }
 eq(e.gdi_dc_state_used(),options.erase&&(options.mode==='replace'||options.mode==='live'&&options.own)?1:0,'exact DC occupancy');
 const row={...options,old,slot,next,nextDC,borrowed,narrowOld:get(0),narrowNext:get(2),narrowDC:get(0x22),dcBefore,dcAfter:e.gdi_dc_state_used(),checks};
 if(dir)fs.appendFileSync(dir+'/'+(process.env.RUN_TAG||'probe')+'-rows.jsonl',JSON.stringify(row)+'\n');console.log(JSON.stringify(row));
}
(async()=>{
 const bytes=process.env.WIN16_QUERY_MODULE?fs.readFileSync(process.env.WIN16_QUERY_MODULE):
   compileSrcWasm((f,s)=>f==='13-exports.wat'?s+extra:s);
 if(dir)fs.writeFileSync(dir+'/module.wasm',bytes);
 console.log('module '+crypto.createHash('sha256').update(bytes).digest('hex'));
 const module=await WebAssembly.compile(bytes);
 for(const own of [false,true])for(const mode of ['live','destroy','replace'])for(const handled of [0,7,0x10000])
   for(const erase of [0,1,2])for(const nullRect of [false,true])await run(module,{mode,handled,own,erase,nullRect});
 for(const own of [false,true])for(const handled of [0,7,0x10000])await run(module,{mode:'live',handled,own,erase:1,renew:true});
 console.log(JSON.stringify({checks,failures}));console.log((failures.length?'FAIL ':'PASS ')+checks+' checks');if(failures.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
