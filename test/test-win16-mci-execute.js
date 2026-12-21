'use strict';
// Authored NE calls to the public Win16 MMSYSTEM export. No game code.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b:base}=modalImage(),b=Buffer.alloc(0x2000);base.copy(b);b.fill(0,0x200);
 const w=(p,v)=>b.writeUInt16LE(v,p);
 w(0x9e,3);w(0x114,12);b[0x13c]=8;b.write('MMSYSTEM',0x13d);b[0x145]=10;b.write('MCIEXECUTE',0x146);
 w(0x9a,3);w(0x9c,3);for(const [p,v]of [[0xd0,0x1c0],[0xd2,0x400],[0xd4,1],[0xd6,0x1000]])w(p,v);
 const c=[],rel=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},ptr=o=>{emit(0x1e);push(o);};
 const api=(m,n,named=false)=>{emit(0x9a);rel.push({at:c.length,m,n,named});word(0xffff);word(0);};
 const store=o=>{emit(0xa3);word(o);};
 const done=()=>{emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);};
 ptr(0x300);api(2,47);emit(0x50);ptr(0x320);api(2,50);store(0x280);emit(0x89,0x16);word(0x282);done();
 for(const [entry,mode]of [[0x100,0],[0x200,1],[0x300,2],[0x400,3]]){
  while(c.length<entry)emit(0x90);
  if(mode===3){push(0);push(0);}else{emit(0xff,0x36);word(0x82);push(0x600);}
  if(mode===2){emit(0xff,0x1e);word(0x280);}else api(3,mode===1?21:712,mode===1);
  store(0x100);emit(0x89,0x26);word(0x102);emit(0x8c,0xd8);store(0x104);done();
 }
 b.set(c,0x200);w(0x1200,rel.length);rel.forEach((r,i)=>b.set([3,r.named?2:1,r.at&255,r.at>>>8,r.m,0,r.n&255,r.n>>>8],0x1202+i*8));
 b.write('MMSYSTEM\0',0x1b00);b.write('mciExecute\0',0x1b20);return b;
}
async function main(){
 const h=await bootRenderHarness({prebuiltModule:await WebAssembly.compile(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')),fonts:'none'});
 const {exports:e,hostCtx:ctx}=h,b=image();new Uint8Array(h.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),cs=e.get_sreg_cs(),ds=e.win16_sreg(3),ss=e.get_sreg_ss(),stack=e.win16_far_to_guest(ss,0),sp=e.get_esp();assert.notEqual(ds,ss);
 const get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8),put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
 const run=()=>{for(let i=0;i<20&&get(0xf0)!==0x600d;i++)e.run(2000);};
 const resume=off=>{put(0xf0,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+off);e.clear_yield();};
 run();assert.equal(get(0xf0),0x600d);assert(get(0x280)||get(0x282),'mixed-case GetProcAddress resolves MCIEXECUTE');
 const midi=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,0x90,60,100,96,0x80,60,0,0,255,47,0]);ctx.vfs.files.set(ctx.vfs._resolvePath('song.mid'),{data:midi,attrs:0x20});
 function call(cmd,entry=0x100,inputStack=false,error=false){
  const at=(inputStack?stack:data)+0x600;for(let i=0;i<=cmd.length;i++)e.guest_write8(at+i,i<cmd.length?cmd.charCodeAt(i):0);put(0x82,inputStack?ss:ds);resume(entry);run();
  if(error){assert.equal(get(0xf0),0,'error must await dismissal');assert.equal(e.win16_pump_parked(),1);const dlg=e.modal_dialog_hwnd();assert(dlg,'real native error dialog');e.post_message_q(dlg,0x111,1,0);e.clear_yield();run();}
  assert.equal(get(0xf0),0x600d,'original far continuation');assert.equal(get(0x100),error?0:1,'BOOL return');assert.equal(get(0x102),sp&65535,'Pascal cleanup');assert.equal(get(0x104),ds,'DS preserved');
 }
 call('open song.mid type sequencer alias tune',0x200,true);assert.equal(ctx._mci.devices.size,1);assert(ctx._mci.devices.values().next().value.smf,'real MIDI parsed');
 call('play tune',0x300);assert.equal(ctx._mci.devices.values().next().value.state,'playing');call('stop tune');call('close tune');assert.equal(ctx._mci.devices.size,0);
 call('madeup tune',0x100,false,true);call('',0x400,false,true);call('open song.mid type sequencer alias again');call('close all');
 call('open song.mid');call('play SONG.MID',0x300);assert.equal(ctx._mci.devices.values().next().value.state,'playing');call('stop song.mid');call('close song.mid');assert.equal(ctx._mci.devices.size,0);
 console.log('PASS MMSYSTEM712 ordinal/name/GetProcAddress, real MIDI state, far SS/DS, Pascal BOOL, error dialog dismissal and recovery');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={image,main};
