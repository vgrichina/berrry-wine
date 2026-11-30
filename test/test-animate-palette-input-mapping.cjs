#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const root=process.cwd(),{bootRenderHarness}=require(path.join(root,'test/render-helper'));
const apiTable=require(path.join(root,'src/api_table.json'));
// The oracle is literal PALETTEENTRY bytes and public GetPaletteEntries/GetPixel.
// Existing flags, rather than replacement flags, determine animation eligibility.
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-animatepalette
// https://learn.microsoft.com/en-us/windows/win32/gdi/palette-animation
const extraWat=String.raw`
 (func (export "ap_init")
  (global.set $thunk_guest_base (i32.add (global.get $image_base) (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE))))
  (call $update_thunk_end))
 (func (export "ap_regs") (result i32) (global.get $reg_base))
 (func (export "ap_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "ap_heap_alloc") (param i32) (result i32) (call $heap_alloc (local.get 0)))
 (func (export "ap_heap_free") (param i32) (result i32)
  (call $heap_free_impl (local.get 0) (i32.const 0)))
 (func (export "ap_heap_live") (result i64)
  (local $i i32) (local $rec i32) (local $live i64)
  (block $done (loop $scan
   (br_if $done (i32.ge_u (local.get $i) (i32.atomic.load (global.get $HEAP_ARENAS))))
   (local.set $rec (i32.add (global.get $HEAP_ARENAS) (i32.add (i32.const 16) (i32.mul (local.get $i) (i32.const 16)))))
   (if (i32.atomic.load (local.get $rec)) (then
    (local.set $live (i64.add (local.get $live) (i64.extend_i32_u (i32.atomic.load offset=12 (local.get $rec)))))))
   (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
  (local.get $live))
 (func (export "ap_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096) (local.get 1) (i32.const 4)))
 (func (export "ap_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "ap_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "ap_call") (param i32)
  (global.set $eip (i32.const 0x456789ab))
  (call $win32_dispatch (i32.shr_u (i32.sub (local.get 0) (global.get $thunk_guest_base)) (i32.const 3))))
`;
const initial=[0x01112233,0x00445566,0x05778899,0x04aabbcc,0x01c1d2e3,0x00e4d5c6];
const replacements=[0x00a31245,0x01b45678,0x02c789ab,0x01da1b2c,0x04ed4e5f,0x01f06172];
const animated=[0x01a31245,0x00445566,0x05c789ab,0x04aabbcc,0x01ed4e5f,0x00e4d5c6];
const packed=xs=>{const b=Buffer.alloc(xs.length*4);xs.forEach((x,i)=>b.writeUInt32LE(x>>>0,i*4));return b;};
function literal(old,start,count,values){const result=old.slice();for(let i=0;i<count;i++)if(old[start+i]&0x01000000)result[start+i]=((old[start+i]&0xff000000)|(values[i]&0xffffff))>>>0;return result;}
async function run(options={}){
 const stats={calls:0,queries:0,comparisons:0,mappingFailures:0,controlFailures:0,pixelChecks:0,examples:[]};
 function compare(a,b,label,mapping=false){stats.comparisons++;if(Buffer.isBuffer(a)?a.equals(b):JSON.stringify(a)===JSON.stringify(b))return;stats[mapping?'mappingFailures':'controlFailures']++;if(stats.examples.length<20)stats.examples.push({label,actual:Buffer.isBuffer(a)?a.toString('hex').slice(0,100):a,expected:Buffer.isBuffer(b)?b.toString('hex').slice(0,100):b});}
 assert.deepEqual(literal(initial,0,6,replacements),animated,'independent literal reserved/nonreserved result');
 const h=await bootRenderHarness({extraWat:options.prebuiltModule?'':extraWat,prebuiltModule:options.prebuiltModule||null,fonts:'none',width:32,height:16}),{exports:e,memory}=h;
 e.init_thread(1,0x400000,0,0,0,0,0);e.heap_init(0x800000);e.ap_init();e.set_api_log(0);
 const mem=new Uint8Array(memory.buffer),view=new DataView(memory.buffer),regs=e.ap_regs()>>>0;
 const wa=p=>e.guest_to_wasm(p)>>>0,alloc=n=>{const p=e.guest_alloc(n)>>>0;assert.ok(p);return p;};
 const put=(p,b)=>b.forEach((x,i)=>e.guest_write8((p+i)>>>0,x));
 const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8((p+i)>>>0)));
 const str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);put(p,b);return p;};
 const frame=alloc(256),stack=frame+64,other=alloc(64),control=alloc(1032),out=alloc(1040),direct=alloc(8192),bmi=alloc(1064),bits=alloc(16);
 const entries=new Map();
 for(const[dll,names]of[['GDI32.DLL',['AnimatePalette','CreatePalette','GetPaletteEntries','SetPaletteEntries','ResizePalette','SelectPalette','RealizePalette','CreateCompatibleDC','DeleteDC','DeleteObject','GetCurrentObject','SaveDC','RestoreDC','CreateDIBSection','SelectObject','GetPixel','StretchDIBits']],['USER32.DLL',['GetDC','ReleaseDC']]]){
  view.setUint32(regs+16,stack,true);const module=e.ap_module(str(dll))>>>0;assert.ok(module);
  for(const name of names){view.setUint32(regs+16,stack,true);const thunk=e.ap_resolve(module,str(name))>>>0,row=apiTable.find(r=>r.name===name);assert.ok(thunk,name);assert.equal(row.convention,'stdcall');assert.equal(e.guest_read32(thunk+4),row.id);entries.set(name,{thunk,nargs:row.nargs});}
 }
 function call(name,args){const row=entries.get(name);assert.equal(args.length,row.nargs,name+' arity');mem.fill(0x6d,wa(frame),wa(frame)+256);e.guest_write32(stack,0x12345678);args.forEach((x,i)=>e.guest_write32(stack+4+i*4,x));const before=read(frame,256),unrelated=read(other,64),seed=[0x81234567,0x12345678,0x23456789,0x3456789a,stack,0x456789ab,0x56789abc,0x6789abcd];seed.forEach((x,i)=>view.setUint32(regs+i*4,x,true));e.ap_call(row.thunk);stats.calls++;assert.equal(e.get_esp()>>>0,stack+4+args.length*4,name+' ESP');assert.equal(e.get_eip()>>>0,0x456789ab,name+' EIP');for(const i of[1,2,3,5,6,7])assert.equal(view.getUint32(regs+i*4,true),seed[i],name+' register '+i);assert.deepEqual(read(frame,256),before,name+' whole stack');assert.deepEqual(read(other,64),unrelated);return e.get_eax()>>>0;}
 function create(xs){e.guest_write16(control,0x300);e.guest_write16(control+2,xs.length);put(control+4,packed(xs));const p=call('CreatePalette',[control]);assert.ok(p);return p;}
 function get(p,n){put(out,Buffer.alloc(1040,0xac));assert.equal(call('GetPaletteEntries',[p,0,n,out+8]),n);assert.deepEqual(read(out,8),Buffer.alloc(8,0xac));assert.deepEqual(read(out+8+n*4,1032-n*4),Buffer.alloc(1032-n*4,0xac));return read(out+8,n*4);}
 function reset(p,xs){put(control,packed(xs));assert.equal(call('SetPaletteEntries',[p,0,xs.length,control]),xs.length);}
 const palette=create(initial),independent=create([0x01020304,0x00506070]),plain=create(initial.map(x=>x&0xffffff)),largeInitial=Array.from({length:256},(_,i)=>((i%3===0?0x01000000:0)|((i*0x10203+0x112233)&0xffffff))>>>0),large=create(largeInitial),zero=create([]),deleted=create(initial);assert.equal(call('DeleteObject',[deleted]),1);
 const dcA=call('CreateCompatibleDC',[0]),dcB=call('CreateCompatibleDC',[0]);assert.ok(dcA&&dcB);assert.equal(call('SelectPalette',[dcA,palette,0]),0x3001f);assert.equal(call('SelectPalette',[dcB,independent,0]),0x3001f);
 assert.equal(call('RealizePalette',[dcA]),6);assert.equal(call('RealizePalette',[dcB]),2);
 const fragmented=0x30000000,adjacent=0x31000000,decoys=[0x28000000,0x29000000];
 for(const p of[fragmented,...decoys,fragmented+4096])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);assert.equal(e.test_virtual_map_commit(adjacent,8192)>>>0,adjacent);
 assert.equal(wa(decoys[0]),wa(fragmented)+4096);assert.equal(wa(decoys[1]),wa(fragmented)+8192);assert.notEqual(wa(fragmented+4096),wa(fragmented)+4096);assert.equal(wa(adjacent+4096),wa(adjacent)+4096);
 const spans=[[wa(direct),8192],[wa(fragmented),4096],[wa(fragmented+4096),4096],...decoys.map(p=>[wa(p),4096]),[wa(adjacent),8192],[wa(0),128]],backing=spans.map(([p,n])=>Buffer.from(memory.buffer,p,n)),before=backing.map(b=>Buffer.alloc(b.length));
 function query(p,label,{start=0,count=6,handle=palette,old=initial,values=replacements,result=1,mapping=false}={}){
  stats.queries++;backing.forEach((b,i)=>b.fill(0x91+i));reset(handle===palette?palette:large,handle===palette?initial:largeInitial);
  if(p){const b=packed(values),cut=4096-(p&4095);if(mapping&&cut<b.length)mem.set(Buffer.alloc(b.length-cut,0x5e),wa(p)+cut);put(p,b);}backing.forEach((b,i)=>b.copy(before[i]));
  const error=(0xa0010000+stats.queries)>>>0,heapBefore=e.heap_stat(0)-e.heap_stat(1);e.ap_error(error);compare(call('AnimatePalette',[handle,start,count,p]),result,label+' BOOL',mapping);compare(e.test_get_last_error()>>>0,error,label+' error');
  compare(Number(e.heap_stat(0)-e.heap_stat(1)-heapBefore),0,label+' temporary allocation balance');
  const wanted=result&&p?literal(old,start,count,values):old;
  compare(get(handle,old.length),packed(wanted),label+' literal palette',mapping);compare(get(independent,2),packed([0x01020304,0x00506070]),label+' independent palette');
  backing.forEach((b,i)=>compare(b,before[i],label+' entire physical backing '+i));assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
  assert.equal(call('GetCurrentObject',[dcA,5]),palette);assert.equal(call('GetCurrentObject',[dcB,5]),independent);
 }
 for(let phase=0;phase<4096;phase++)for(const base of[direct,adjacent,fragmented])query(base+phase,'phase '+phase+'/'+base,{mapping:base===fragmented&&phase>4072});
 for(let cut=1;cut<24;cut++)for(const base of[adjacent,fragmented])for(const[start,count]of[[0,6],[1,4],[2,1],[4,2],[5,1]])query(base+4096-cut,'cut '+cut+'/'+base+'/'+start+'/'+count,{start,count,mapping:base===fragmented});
 for(let i=0;i<4;i++)query(fragmented+4095,'repeat '+i,{mapping:true});
 const many=Array.from({length:256},(_,i)=>(0xff000000|((0xa14567+i*0x30507)&0xffffff))>>>0);
 for(let phase=0;phase<4096;phase++)for(const base of[direct,adjacent,fragmented])query(base+phase,'large phase '+phase+'/'+base,{handle:large,old:largeInitial,values:many,count:256,mapping:base===fragmented&&phase>3072});
 for(let cut=1;cut<1024;cut++)for(const base of[adjacent,fragmented])query(base+4096-cut,'large bytecut '+cut+'/'+base,{handle:large,old:largeInitial,values:many,count:256,mapping:base===fragmented});
 for(const[start,count]of[[255,1],[254,2],[256,0],[1,255],[128,128]])query(fragmented+4093,'large range '+start+'/'+count,{handle:large,old:largeInitial,values:many,count,start,mapping:true});
 // Two guest pages can alias one physical page. Re-publish the same guest
 // range with different backing to catch stale translation assumptions.
 const alias=0x33000000;
 for(const [first,second]of[[fragmented,fragmented],[fragmented+4096,fragmented],[adjacent,adjacent+4096]]){
  assert.equal(e.ap_alias(alias,wa(first)),1);assert.equal(e.ap_alias(alias+4096,wa(second)),1);
  assert.equal(wa(alias),wa(first));assert.equal(wa(alias+4096),wa(second));
  for(let cut=1;cut<24;cut++)query(alias+4096-cut,'alias '+first+'/'+second+'/'+cut,{mapping:first!==adjacent});
  for(const cut of[1,3,4,17,255,511,1023])query(alias+4096-cut,'large alias '+first+'/'+second+'/'+cut,{handle:large,old:largeInitial,values:many,count:256,mapping:first!==adjacent});
 }
 for(const[start,count,result]of[[0,0,1],[6,0,1],[6,1,0],[7,0,0],[5,2,0],[0,7,0],[0,0xffffffff,0],[0xffffffff,0,0],[0xffffffff,2,0],[0x40000000,0x40000000,0],[0,0x40000000,0]])for(const base of[direct,fragmented])query(base+4093,'range '+start+'/'+count+'/'+base,{start,count,result,mapping:false});
 for(const p of[0,direct,fragmented+4093])for(const handle of[0,0xdeadbeef,0x3001f,deleted,zero])for(const count of[0,1,0xffffffff]){const snap=backing.map(b=>Buffer.from(b));e.ap_error(0xa1234567);compare(call('AnimatePalette',[handle,0,count,p]),handle===zero&&p&&count===0?1:0,'invalid/empty '+handle+'/'+count+'/'+p);compare(e.test_get_last_error()>>>0,0xa1234567,'invalid error');backing.forEach((b,i)=>compare(b,snap[i],'invalid source '+i));}
 for(const count of[0,1,6,0xffffffff])query(0,'NULL '+count,{count,result:0});
 // No reserved old entries means no entry input is consumed, even when the
 // supplied range crosses a mapping boundary. Replacement flags cannot opt in.
 put(fragmented+4095,packed(replacements));for(let i=0;i<3;i++){assert.equal(call('AnimatePalette',[plain,0,6,fragmented+4095]),1);compare(get(plain,6),packed(initial.map(x=>x&0xffffff)),'nonreserved old flags');}
 const isolated=0x32000000;assert.equal(e.test_virtual_map_commit(isolated,4096)>>>0,isolated);
 // The unread continuation is deliberately unmapped. No read or gather of
 // nonreserved input bytes is permitted, regardless of replacement flags.
 e.guest_write8(isolated+4095,0x7e);for(let i=0;i<3;i++)assert.equal(call('AnimatePalette',[plain,0,6,isolated+4095]),1);
 compare(get(plain,6),packed(initial.map(x=>x&0xffffff)),'unmapped nonreserved continuation');
 const mixed=create([0x01112233,0x02000001]);e.guest_write32(isolated+4092,0xffa1b2c3);
 for(let i=0;i<3;i++){assert.equal(call('AnimatePalette',[mixed,0,2,isolated+4092]),1);compare(get(mixed,2),packed([0x01a1b2c3,0x02000001]),'reserved input only; PC_EXPLICIT preserved');}assert.equal(call('DeleteObject',[mixed]),1);
 // Pixel controls use independently assembled DIB_PAL_COLORS input. A 32-bit
 // destination observes logical colors. Screen pixels at 8bpp retain realized
 // indices and must recolor on AnimatePalette without another drawing call.
 function info(bpp,colors){put(bmi,Buffer.alloc(1064));e.guest_write32(bmi,40);e.guest_write32(bmi+4,6);e.guest_write32(bmi+8,-1);e.guest_write16(bmi+12,1);e.guest_write16(bmi+14,bpp);e.guest_write32(bmi+32,colors.length);colors.forEach((x,i)=>e.guest_write16(bmi+40+i*2,x));}
 info(32,[]);const dib=call('CreateDIBSection',[dcA,bmi,0,out,0,0]),dibBits=e.guest_read32(out)>>>0;assert.ok(dib&&dibBits);const oldBitmap=call('SelectObject',[dcA,dib]);
 function draw(dc){info(8,[0,1,2,3,4,5]);put(bits,Buffer.from([0,1,2,3,4,5,0,0]));assert.equal(call('StretchDIBits',[dc,0,0,6,1,0,0,6,1,bits,bmi,1,0x00cc0020]),1);}
 function pixels(dc,wanted,label,mapping=false){for(let x=0;x<6;x++)compare(call('GetPixel',[dc,x,0]),wanted[x]&0xffffff,label+' pixel '+x,mapping);stats.pixelChecks+=6;}
 reset(palette,initial);draw(dcA);pixels(dcA,initial,'DIB before');put(fragmented+4093,packed(replacements));assert.equal(call('AnimatePalette',[palette,0,6,fragmented+4093]),1);draw(dcA);pixels(dcA,animated,'DIB after',true);
 e.set_desktop_color_depth(8);const hwnd=0x10001;
 h.renderer.createWindow(hwnd,0x10000000,0,0,32,16,'AnimatePalette input',0);e.wnd_table_set(hwnd,0);e.ctrl_set_geom(hwnd,0,0,32,16);e.wnd_set_style_export(hwnd,0x10000000);e.test_gdi_client_rect_set(hwnd,0,0,32,16);
 const screen=call('GetDC',[hwnd]);assert.ok(screen);assert.equal(call('SelectPalette',[screen,palette,0]),0x3001f);reset(palette,initial);assert.ok(call('RealizePalette',[screen])!==0xffffffff);draw(screen);pixels(screen,initial,'realized before');
 const record=e.test_gdi_window_surface_record(hwnd)>>>0;assert.equal(view.getUint32(record+24,true),8);const indexedBits=view.getUint32(record+16,true),indexedStride=view.getUint32(record+20,true),indices=()=>Buffer.from(mem.subarray(indexedBits,indexedBits+indexedStride*16));
 const savedScreen=call('SaveDC',[screen]);assert.ok(savedScreen);const savedB=call('SaveDC',[dcB]);assert.ok(savedB);
 for(let repeat=0;repeat<3;repeat++){reset(palette,initial);assert.ok(call('RealizePalette',[screen])!==0xffffffff);draw(screen);const oldIndices=indices();put(fragmented+4093,packed(replacements));assert.equal(call('AnimatePalette',[palette,0,6,fragmented+4093]),1);pixels(screen,animated,'realized immediate '+repeat,true);compare(indices(),oldIndices,'animation preserves all pixel indices');compare(get(independent,2),packed([0x01020304,0x00506070]),'realized independent');if(options.capture)options.capture('realized-'+repeat,h.renderer.getWindowCanvas(hwnd).canvas.toBuffer('image/png'));}
 put(direct,packed([0xffa1b2c3]));assert.equal(call('AnimatePalette',[independent,0,1,direct]),1);compare(get(independent,2),packed([0x01a1b2c3,0x00506070]),'independent selected palette animates');pixels(screen,animated,'unrealized independent animation leaves realized colors',true);reset(independent,[0x01020304,0x00506070]);
 for(const[start,count,result]of[[6,0,1],[6,1,0],[0,0xffffffff,0]]){assert.equal(call('AnimatePalette',[palette,start,count,fragmented+4093]),result);pixels(screen,animated,'realized range control '+start+'/'+count,true);}
 assert.equal(call('RestoreDC',[screen,-1]),1);assert.equal(call('RestoreDC',[dcB,-1]),1);assert.equal(call('GetCurrentObject',[dcB,5]),independent);
 call('SelectPalette',[screen,0x3001f,0]);assert.equal(call('ReleaseDC',[hwnd,screen]),1);e.set_desktop_color_depth(32);
 call('SelectObject',[dcA,oldBitmap]);assert.equal(call('DeleteObject',[dib]),1);
 // Exhaust the actual heap, retain input and object storage, and ensure a
 // failed temporary allocation leaves palette and source unchanged. Affine
 // inputs and zero-count/invalid requests still require no allocation.
 if(!options.skipPressure){reset(palette,initial);put(fragmented+4093,packed(replacements));put(direct,packed(replacements));const pressure=[],beforePressure=e.ap_heap_live();
 try{for(const n of[8*1024*1024,65536,4096,1024,64,32,24,16,8]){let p,k=0;while((p=e.ap_heap_alloc(n)>>>0)){pressure.push(p);assert.ok(++k<1000000);}}
  const net=e.heap_stat(0)-e.heap_stat(1),snap=backing.map(b=>Buffer.from(b));
  for(let i=0;i<3;i++){reset(palette,initial);compare(call('AnimatePalette',[palette,0,6,fragmented+4093]),0,'real temporary allocation failure');compare(get(palette,6),packed(initial),'failure palette unchanged');assert.equal(e.guest_span_cursor_bytes(),0);}
  compare(Number(e.heap_stat(0)-e.heap_stat(1)-net),0,'failure heap balance');backing.forEach((b,i)=>compare(b,snap[i],'failure source '+i));
  compare(call('AnimatePalette',[palette,6,0,fragmented+4093]),1,'zero count under pressure');compare(call('AnimatePalette',[palette,0,6,direct]),1,'affine no allocation under pressure');compare(get(palette,6),packed(literal(initial,0,6,replacements)),'affine pressure literal');stats.allocationFailureCalls=3;
 }finally{for(const p of pressure)assert.equal(e.ap_heap_free(p),1,'actual retained pressure block freed');}
 // Arena retirement frees unused tails that were never heap_alloc results,
 // so allocation/free call counts are not a global live-allocation census.
 compare(Number(e.ap_heap_live()-beforePressure),0,'all real pressure allocation bytes freed');
 const recovered=e.ap_heap_alloc(24)>>>0;assert.ok(recovered,'heap reusable after real allocation failures');assert.equal(e.ap_heap_free(recovered),1);
 compare(Number(e.ap_heap_live()-beforePressure),0,'recovery allocation bytes freed');stats.pressureAllocationsFreed=pressure.length;}
 for(const dc of[dcA,dcB]){call('SelectPalette',[dc,0x3001f,0]);assert.equal(call('DeleteDC',[dc]),1);}for(const p of[palette,independent,plain,large,zero])assert.equal(call('DeleteObject',[p]),1);
 console.log(JSON.stringify(stats));return stats;
}
module.exports={run,initial,replacements,extraWat};
if(require.main===module)run().then(s=>{assert.equal(s.controlFailures,0);assert.equal(s.mappingFailures,0);console.log('PASS AnimatePalette reserved-entry guest input mapping, realized indexed colors and public ABI');}).catch(e=>{console.error(e);process.exitCode=1;});
