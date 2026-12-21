'use strict';
// Authored imported NE far calls, Microsoft Win16 MMSYSTEM.702 Pascal ABI.
// Real shared MCI and queued MM_MCINOTIFY; no replacement handlers/exports.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b:base}=modalImage(),b=Buffer.alloc(0x2000);base.copy(b);b.fill(0,0x200);
 const w=(p,v)=>b.writeUInt16LE(v,p);
 w(0x9e,3);w(0x114,12);b[0x13c]=8;b.write('MMSYSTEM',0x13d);
 b[0x145]=13;b.write('MCISENDSTRING',0x146);
 w(0x9a,3);w(0x9c,3);for(const [p,v]of [[0xd0,0x1c0],[0xd2,0x400],[0xd4,1],[0xd6,0x1000]])w(p,v);
 const c=[],relocs=[],emit=(...x)=>c.push(...x),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},mp=o=>{emit(0xff,0x36);word(o);};
 const api=(module,n,named=false)=>{emit(0x9a);relocs.push({at:c.length,module,n,named});word(0xffff);word(0);};
 const store=o=>{emit(0xa3);word(o);},ptr=o=>{emit(0x1e);push(o);};
 const done=()=>{emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);};
 ptr(0x300);ptr(0x310);push(0x8000);push(0);for(const v of [5,5,100,100,0,0,0,0,0])push(v);api(1,41);store(0x20);done();
 const snapshot=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+r*4);}emit(0x9c,0x58,0xa3);word(o+32);
  for(const [op,d]of [[0xd8,34],[0xc0,36],[0xd0,38],[0xc8,40]]){emit(0x8c,op,0xa3);word(o+d);}};
 for(const [entry,named]of [[0x400,0],[0x500,1],[0x600,2]]){
  while(c.length<entry)emit(0x90);assert.equal(c.length,entry);emit(0x1e,0x07,0x31,0xc0,0xf9);
  for(const [r,v]of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
  snapshot(0x100);emit(0x66,0xb8);word(0xcafe);word(0xa55a);
  // Pascal: input selector/offset, output selector/offset, WORD size, HWND.
  for(const o of [0x84,0x82,0x88,0x86,0x8a,0x8c])mp(o);
  if(named===2){emit(0xff,0x1e);word(0x280);}else api(3,named?21:702,!!named);snapshot(0x140);done();
 }
 while(c.length<0x700)emit(0x90);
 ptr(0x240);for(const v of [0,0,0,1])push(v);api(1,109);store(0x260);done();
 while(c.length<0x800)emit(0x90);
 ptr(0x330);api(2,47);emit(0x50);ptr(0x340);api(2,50);store(0x280);emit(0x89,0x16);word(0x282);done();
 assert(c.length<0x1000);b.set(c,0x200);w(0x1200,relocs.length);
 relocs.forEach((r,i)=>b.set([3,r.named?2:1,r.at&255,r.at>>>8,r.module,0,r.n&255,r.n>>>8],0x1202+i*8));
 b.write('STATIC\0',0x1b00);b.write('mci ABI\0',0x1b10);b.write('MMSYSTEM\0',0x1b30);b.write('mciSendString\0',0x1b40);return b;
}
function avi(){
 const u=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return b;};
 const chunk=(id,b)=>Buffer.concat([Buffer.from(id),u(b.length),b,Buffer.alloc(b.length&1)]);
 const list=(id,a)=>chunk('LIST',Buffer.concat([Buffer.from(id),...a]));
 const avih=Buffer.alloc(56),strh=Buffer.alloc(56),strf=Buffer.alloc(40);
 for(const [p,v]of [[0,100000],[12,16],[16,2],[24,1],[32,4],[36,4]])avih.writeUInt32LE(v,p);
 strh.write('vidsDIB ');for(const [p,v]of [[20,1],[24,10],[32,2]])strh.writeUInt32LE(v,p);strh.writeUInt16LE(4,52);strh.writeUInt16LE(4,54);
 for(const [p,v]of [[0,40],[4,4],[8,4],[20,48]])strf.writeUInt32LE(v,p);strf.writeUInt16LE(1,12);strf.writeUInt16LE(24,14);
 const index=Buffer.alloc(32);for(let i=0;i<2;i++){index.write('00db',i*16);index.writeUInt32LE(16,i*16+4);index.writeUInt32LE(4+i*56,i*16+8);index.writeUInt32LE(48,i*16+12);}
 return chunk('RIFF',Buffer.concat([Buffer.from('AVI '),list('hdrl',[chunk('avih',avih),list('strl',[chunk('strh',strh),chunk('strf',strf)])]),list('movi',[chunk('00db',Buffer.alloc(48,40)),chunk('00db',Buffer.alloc(48,80))]),chunk('idx1',index)]));
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 let ms=1000;
 const h=await bootRenderHarness({prebuiltModule:await WebAssembly.compile(wasm),fonts:'none',beforeInstantiate(ctx){ctx.sharedAudio={audioClockMs:()=>ms};ctx.guestNowMs=()=>ms;}});
 const {exports:e,hostCtx:ctx}=h,b=image();new Uint8Array(h.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),sp=e.get_esp(),cs=e.get_sreg_cs(),ds=e.win16_sreg(3),ss=e.get_sreg_ss(),stack=e.win16_far_to_guest(ss,0);
 assert.notEqual(ds,ss);
 const get=(g,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(g+i)));
 const put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
 const write=(g,s)=>{for(let i=0;i<=s.length;i++)e.guest_write8(g+i,i<s.length?s.charCodeAt(i):0);};
 const resume=off=>{put(0xf0,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+off);e.clear_yield();};
 const until=()=>{for(let i=0;i<8&&get(data+0xf0,2).readUInt16LE()!==0x600d;i++)e.run(2000);assert.equal(get(data+0xf0,2).readUInt16LE(),0x600d,'far continuation');};
 until();const hwnd=get(data+0x20,2).readUInt16LE();assert(hwnd);
 const midi=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,0x90,60,100,96,0x80,60,0,0,255,47,0]);
 ctx.vfs.files.set(ctx.vfs._resolvePath('song.mid'),{data:midi,attrs:0x20});
 resume(0x800);until();assert.notEqual(get(data+0x280,4).readUInt32LE(),0,'GetProcAddress mixed-case name');
 let calls=0;
 function call(cmd,{expected=0,result='',len=32,inputStack=false,outputStack=false,nullOut=false,cb=0,named=false,dynamic=false,park=false}={}){
  const inBase=inputStack?stack:data,outBase=outputStack?stack:data,input=inBase+0x600,output=outBase+0x900;
  for(let i=-8;i<300;i++)e.guest_write8(input+i,0xa6);write(input,cmd);write((inputStack?data:stack)+0x600,'unsupported decoy');
  for(let i=-8;i<80;i++)e.guest_write8(output+i,0xb7);
  const inBefore=get(input-8,308),outBefore=get(output-8,88);
  for(const [o,v]of [[0x80,0xbeef],[0x82,0x600],[0x84,inputStack?ss:ds],[0x86,0x900],[0x88,nullOut?0:outputStack?ss:ds],[0x8a,len],[0x8c,cb],[0x8e,0xface]])put(o,v);
  const args=get(data+0x80,16),guardAt=sp-80,guard=Buffer.alloc(32,0x69);guard.forEach((v,i)=>e.guest_write8(guardAt+i,v));
  resume(dynamic?0x600:named?0x500:0x400);
  if(park){e.run(2000);assert.equal(e.get_yield_reason(),14,'AVI wait park');assert.equal(e.get_esp(),sp-16,'intact far frame');assert.notEqual(e.get_sreg_cs(),cs,'parked on Win16 thunk');assert.equal(e.win16_sreg(3),ds);assert.equal(get(data+0xf0,2).readUInt16LE(),0,'no early continuation');const frame=get(sp-16,16);assert.deepEqual(get(output-8,88),outBefore,'no output during wait');e.clear_yield();e.run(2000);assert.equal(e.get_yield_reason(),14);assert.deepEqual(get(sp-16,16),frame,'retry owns same Pascal frame');ms+=250;e.clear_yield();}
  until();
  const pre=get(data+0x100,42),post=get(data+0x140,42);
  assert.equal(post.readUInt32LE(0),expected&65535,'AX '+cmd);assert.equal(post.readUInt32LE(8),expected>>>16,'DX '+cmd);
  for(const r of [1,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),'register '+r+' '+cmd);
  assert.deepEqual(post.subarray(34),pre.subarray(34),'DS/ES/SS/CS');assert.equal(post.readUInt16LE(32)&0xcd5,pre.readUInt16LE(32)&0xcd5,'flags');
  assert.deepEqual(get(guardAt,32),guard,'stack lower guard');assert.deepEqual(get(data+0x80,16),args,'args');assert.deepEqual(get(input-8,308),inBefore,'const command far extent');
  const wanted=Buffer.from(outBefore);if(!nullOut&&len){const s=Buffer.from(result).subarray(0,len-1);s.copy(wanted,8);wanted[8+s.length]=0;}
  assert.deepEqual(get(output-8,88),wanted,'bounded result and guards '+cmd);calls++;
 }
 const peek=()=>{resume(0x700);until();return get(data+0x260,2).readUInt16LE()?get(data+0x240,18):null;};
 const notifications=()=>{const a=[];for(let i=0;i<100;i++){const m=peek();if(!m)return a;if(m.readUInt16LE(2)===0x3b9)a.push([m.readUInt16LE(),m.readUInt16LE(4),m.readUInt32LE(6)]);}throw Error('queue did not drain');};
 call('open song.mid type sequencer alias tune',{inputStack:true,named:true});
 assert.equal(ctx._mci.devices.size,1);const id=ctx._mci.aliases.get('tune');assert(ctx._mci.devices.get(id).smf,'real MIDI parsed');
 for(const len of [0,1,4,32,0x8000])call('status tune mode',{result:'stopped',len,expected:len>0&&len<8?268:0,outputStack:true});
 call('status tune mode',{result:'stopped',nullOut:true,len:0xffff});
 call('play tune');call('status tune mode',{result:'playing',inputStack:true,outputStack:true});
 call('stop tune',{dynamic:true});call('status tune mode',{result:'stopped'});assert.deepEqual(notifications(),[],'no callback without notify');
 call('madeup tune',{expected:0x105});call('stop tune nonsense',{expected:0x103});call('play tune wait',{expected:0x112});
 call('play tune notify',{cb:hwnd});assert.deepEqual(notifications(),[],'not immediate');
 ms+=600;ctx.pumpAudioCompletions();assert.deepEqual(notifications(),[[hwnd,1,id]],'one real successful notification');
 ctx.pumpAudioCompletions();assert.deepEqual(notifications(),[],'exactly once');
 call('play tune notify',{cb:hwnd});call('stop tune');assert.deepEqual(notifications(),[[hwnd,4,id]],'stop aborts pending play');
 call('play tune notify',{cb:hwnd});call('play tune notify',{cb:hwnd});assert.deepEqual(notifications(),[[hwnd,2,id]],'new play supersedes prior notify');
 call('close tune');assert.deepEqual(notifications(),[[hwnd,4,id]],'close aborts pending play');
 assert.equal(ctx._mci.devices.size,0);assert.equal(ctx._mci.aliases.size,0);
 call('stop tune',{expected:0x107});call('close tune',{expected:0x107});call('status 65534 mode',{expected:0x101});call('',{expected:0x10b});
 call('open song.mid type sequencer alias first');call('open song.mid type sequencer alias second');call('play first notify',{cb:hwnd});const first=ctx._mci.aliases.get('first');call('close all');assert.equal(ctx._mci.devices.size,0);assert.equal(ctx._mci.aliases.size,0);assert.deepEqual(notifications(),[[hwnd,4,first]],'close all retires every device and notify');
 ctx.vfs.files.set(ctx.vfs._resolvePath('tiny.avi'),{data:avi(),attrs:0x20});
 call('open tiny.avi type avivideo alias clip',{nullOut:true});call('play clip wait',{park:true});call('close clip');
 console.log(`PASS ${calls} imported MMSYSTEM702 ordinal/name calls: Pascal DX:AX, far SS/DS, bounded buffers, state/errors and real MM_MCINOTIFY success/abort/supersede`);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={image,main};
