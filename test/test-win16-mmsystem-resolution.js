'use strict';
// Authored NE imports and indirect far calls through the production loader.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {neLifecycleImage}=require('./helpers/ne-lifecycle-image');
const {bootRenderHarness}=require('./render-helper');
const {createNeLifecycle}=require('../lib/ne-lifecycle');
const {MiniPe}=require('./helpers/mini-pe');
function image(dll=false){
 const b=Buffer.alloc(0x2000),n=0x80,w=(p,v)=>b.writeUInt16LE(v,p);
 neLifecycleImage().copy(b);b.fill(0,n+0x40);b.write('NE',n);
 for(const [o,v]of [[4,0x60],[6,37],[12,dll?0x8001:1],[14,2],[16,0],[18,0],[20,dll?0:0x40],[22,1],[24,0xf00],[26,3],[28,3],[30,1],[34,0x40],[38,0xa0],[40,0xb0],[42,0xc0],[50,4]])w(n+o,v);
 for(const [o,v]of [[0x40,0x20],[0x42,0x1000],[0x44,0x100],[0x46,0x1000],[0x48,0x180],[0x4a,0x400],[0x4c,1],[0x4e,0x1000],[0x50,0x1c0],[0x52,0x400],[0x54,1],[0x56,0x1000]])w(n+o,v);
 const entries=[0,0x100,0x20,0x200,0x300,0x400,0x500,0x600,0x700,0x800,0x900];
 b[n+0x60]=entries.length;b[n+0x61]=1;
 entries.forEach((v,i)=>{b[n+0x62+3*i]=1;w(n+0x63+3*i,v);});
 b[n+0xa0]=6;b.write('MMTEST',n+0xa1);w(n+0xb0,0);b[n+0xc0]=6;b.write('KERNEL',n+0xc1);
 b.set([0xb8,1,0,0xcb],0x200);b.set([0xb8,1,0,0xca,2,0],0x220);
 b.set([0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe],0x240);
 const relocs=[],ops={load:0x100,lookup:0x200,free:0x300,device:0x400,send:0x500,error:0x600,sound:0x700,usage:0x800,query:0x900};
 for(const [op,start]of Object.entries(ops)){
  const c=[],emit=(...a)=>c.push(...a),word=v=>emit(v&255,v>>>8&255);
  const mp=o=>{emit(0xff,0x36);word(o);},push=v=>{emit(0x68);word(v);};
  const api=ord=>{emit(0x9a);relocs.push({at:start+c.length,ord});word(0xffff);word(0);};
  const snap=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+4*r);}for(const [v,d]of [[0xd8,32],[0xc0,34],[0xd0,36],[0xc8,38]]){emit(0x8c,v,0xa3);word(o+d);}};
  for(const [r,v]of [[1,0x12345678],[3,0x23456789],[5,0x3456789a],[6,0x456789ab],[7,0x56789abc]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
  push(0xa6a6);snap(0x100);
  if(op==='load'||op==='query'){emit(0x1e);push(0x300);api(op==='load'?95:47);}
  if(op==='lookup'){mp(0x20);mp(0x24);mp(0x22);api(50);}
  if(op==='free'||op==='usage'){mp(0x20);api(op==='free'?96:48);}
  if(op==='device'){mp(0x34);mp(0x32);}
  if(op==='send'){for(const o of [0x34,0x32,0x38,0x36,0x3a,0x3c])mp(o);}
  if(op==='error'){push(0);push(0x101);for(const o of [0x38,0x36,0x3a])mp(o);}
  if(op==='sound'){mp(0x34);mp(0x32);mp(0x3a);}
  if(['device','send','error','sound'].includes(op)){emit(0xff,0x1e);word(0x28);}
  emit(0xa3);word(0x40);emit(0x89,0x16);word(0x42);snap(0x140);
  emit(0x58,0xa3);word(0x44);
  if(dll)emit(0xcb);else emit(0xc7,6,0xf0,0,0x0d,0x60,0xeb,0xfe);
  assert(c.length<0x100,op+' block');b.set(c,0x200+start);
 }
 w(0x1200,relocs.length);relocs.forEach((r,i)=>{const p=0x1202+i*8;b.set([3,1],p);w(p+2,r.at);w(p+4,1);w(p+6,r.ord);});
 b.write('MMSYSTEM.DLL\0',0x1b00);return {b,ops};
}
// Small uncompressed video with no audio stream, adapted from the existing
// authored Win16 MCI string regression. Kept local so no other test runs.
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
async function exercise(module,bridged){
 const h=await bootRenderHarness({prebuiltModule:module,fonts:'none',width:16,height:16});
 try{
  const e=h.exports,ctx=h.hostCtx,{b,ops}=image(bridged);let life,id,data,ds,ss,code,cs,sp;
  if(bridged){
   const p=new MiniPe({imports:{}});p.label('entry');p.ret();const pe=p.build('entry');
   new Uint8Array(h.memory.buffer).set(pe,e.get_staging());assert(e.load_pe(pe.length));
   e.set_esp((e.guest_stack_alloc(65536)>>>0)+65000);
   life=createNeLifecycle(e,h.memory,[['MMTEST',b]]);id=life.load('MMTEST');
   // Module metadata is readable only under the owning lifecycle scope.
   const token=e.win16_bridge_frame_begin();assert(token);
   try{assert(e.win16_bridge_scope_begin(token));ds=e.win16_bridge_module_data(id);assert(ds);}
   finally{assert(e.win16_bridge_frame_end(token));}
   data=e.win16_far_to_guest(ds,0);
  }else{
   new Uint8Array(h.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
   ds=e.win16_sreg(3);ss=e.get_sreg_ss();cs=e.get_sreg_cs();sp=e.get_esp();assert.notEqual(ds,ss);
   // Translate selectors explicitly: win16_seg_base_of takes a segment
   // register index (2 is SS), not the image's NE segment number.
   data=e.win16_far_to_guest(ds,0);code=e.win16_far_to_guest(cs,0);
  }
  const get=(g,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(g+i)));
  const rd=o=>get(data+o,2).readUInt16LE(),wr=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
  const str=(g,s)=>{for(let i=0;i<=s.length;i++)e.guest_write8(g+i,i<s.length?s.charCodeAt(i):0);};
  function run(op){
   const args=get(data+0x20,0x20);
   // Entries 1 and 3 are LibEntry and WEP; operation entries start at 2.
   if(bridged)life.call(id,op==='load'?2:Object.keys(ops).indexOf(op)+3);
   else{wr(0xf0,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+ops[op]);e.clear_yield();for(let i=0;i<8&&rd(0xf0)!==0x600d;i++)e.run(2048);assert.equal(rd(0xf0),0x600d,'far continuation '+op+' '+JSON.stringify({eip:e.get_eip()>>>0,code,cs:e.get_sreg_cs(),ds:e.win16_sreg(3),ss:e.get_sreg_ss(),esp:e.get_esp(),reason:e.get_yield_reason(),marker:rd(0xf0)}));assert.equal(e.get_esp(),sp,'Pascal cleanup '+op);}
   const pre=get(data+0x100,40),post=get(data+0x140,40);
   assert.equal(rd(0x44),0xa6a6,'far return leaves caller stack guard intact '+op);
   assert.deepEqual(get(data+0x20,0x20),args,'argument storage unchanged '+op);
   for(const r of [1,3,4,5,6,7])assert.equal(post.readUInt32LE(4*r),pre.readUInt32LE(4*r),'preserved register '+r+' '+op);
   assert.deepEqual(post.subarray(32),pre.subarray(32),'DS/ES/SS/CS '+op);
   return rd(0x40)|(rd(0x42)<<16);
  }
  const load=()=>{run('load');const v=rd(0x40);assert(v>=32);wr(0x20,v);return v;};
  let handle=load();assert.equal(load(),handle,'same identity with two acquisitions');
  if(bridged){wr(0x20,handle);run('usage');assert.equal(rd(0x40),2,'two counted acquisitions');}
  run('query');assert.equal(rd(0x40),handle,'GetModuleHandle returns acquired identity');
  function lookup(proc,h=handle,stackName=false){
   wr(0x20,h);if(typeof proc==='string'){
    const sel=stackName?ss:ds,off=0x400;str(e.win16_far_to_guest(sel,off),proc);wr(0x22,off);wr(0x24,sel);
   }else{wr(0x22,proc);wr(0x24,0);}
   const v=run('lookup')>>>0;return v;
  }
  for(const [ord,name]of [[2,'sndPlaySound'],[701,'mciSendCommand'],[702,'mciSendString'],
   [703,'mciGetDeviceID'],[712,'mciExecute'],[706,'mciGetErrorString'],[201,'midiOutGetNumDevs'],
   [401,'waveOutGetNumDevs'],[402,'waveOutGetDevCaps'],[404,'waveOutOpen'],[405,'waveOutClose'],
   [406,'waveOutPrepareHeader'],[407,'waveOutUnprepareHeader'],[408,'waveOutWrite'],
   [411,'waveOutReset'],[418,'waveOutSetPlaybackRate']]){
   const v=lookup(ord);assert.notEqual(v,0,'ordinal '+ord);assert.equal(lookup(name),v,'name parity '+name);
   if(!bridged)assert.equal(lookup(name,handle,true),v,'SS name far pointer');
  }
  for(const ord of [101,102,103,104,105,106,107,202,409,410,412,415,416,417,
   602,603,604,605,606,607,1210,1211,1212,1214,1215,1219,1223,1224])
   assert(lookup(ord),'existing ordinal-only dispatcher '+ord);
  for(const proc of [0,403,413,414,419,420,601,704,705,715,1213,1216,1220,1226,65535,'madeUp','mciGetDeviceIDFromElementID'])assert.equal(lookup(proc),0,'honest unavailable '+proc);
  for(const h0 of [0,1,31,0x100,0xfffe,0xffff])assert.equal(lookup(703,h0),0,'invalid/nonmodule '+h0);
  if(bridged){wr(0x20,handle);run('usage');assert.equal(rd(0x40),2,'queries and failed lookups do not acquire refs');}
  const select=n=>{const v=lookup(n);assert(v);wr(0x28,v&65535);wr(0x2a,v>>>16);};
  function send(command){select(702);str(data+0x500,command);wr(0x32,0x500);wr(0x34,ds);wr(0x36,0x600);wr(0x38,ds);wr(0x3a,32);wr(0x3c,0);return run('send')>>>0;}
  // An authored silent PCM input, no melody or supplied game media.
  const wave=Buffer.alloc(60);wave.write('RIFF');wave.writeUInt32LE(52,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(8000,24);wave.writeUInt32LE(8000,28);wave.writeUInt16LE(1,32);wave.writeUInt16LE(8,34);wave.write('data',36);wave.writeUInt32LE(16,40);wave.fill(128,44);
  ctx.vfs.files.set(ctx.vfs._resolvePath('silence.wav'),{data:wave,attrs:0x20});
  assert.equal(send('open silence.wav type waveaudio alias probe'),0,'real nonmusic alias open');
  function device(alias,sel=ds){select(703);const ptr=e.win16_far_to_guest(sel,0x500);str(ptr,alias);const before=get(ptr,alias.length+1);wr(0x32,0x500);wr(0x34,sel);run('device');assert.deepEqual(get(ptr,alias.length+1),before,'const alias');return rd(0x40);}
  const deviceId=device('PrObE');assert(deviceId>0);assert.equal(deviceId,ctx._mci.aliases.get('probe'));
  assert.equal(device('missing'),0);if(!bridged)assert.equal(device('probe',ss),deviceId,'SS alias selector');
  select(703);wr(0x32,0xbeef);wr(0x34,0);run('device');assert.equal(rd(0x40),0,'null selector ignores offset');
  assert.equal(send('close probe'),0);assert.equal(device('probe'),0,'closed alias retires');
  assert.equal(ctx._mci.aliases.size,0,'host alias owner retired');
  // Exercise the other half of the existing shared resolver using a silent,
  // authored two-frame AVI. No original media or replacement backend state.
  ctx.vfs.files.set(ctx.vfs._resolvePath('tiny.avi'),{data:avi(),attrs:0x20});
  assert.equal(send('open tiny.avi type avivideo alias clip'),0,'real WAT MCIAVI open');
  const clip=device('ClIp');assert(clip>=0x7f00,'WAT-owned alias returns its real device ID');
  assert.equal(ctx._mci.aliases.size,0,'WAT alias is not a host alias');
  assert.equal(send('status clip mode'),0);assert.equal(get(data+0x600,8).toString('ascii'),'stopped\0');
  assert.equal(send('status '+clip+' mode'),0,'returned ID addresses the real WAT device');
  assert.equal(get(data+0x600,8).toString('ascii'),'stopped\0');
  assert.equal(send('close '+clip),0);assert.equal(device('clip'),0,'WAT alias retires on numeric-ID close');
  assert.equal(send('open silence.wav type waveaudio alias probe'),0,'host alias can reopen');
  const reopened=device('probe');assert(reopened>0);assert.equal(reopened,ctx._mci.aliases.get('probe'));
  assert.equal(send('close probe'),0);assert.equal(device('probe'),0);
  select(706);wr(0x36,0x600);wr(0x38,ds);wr(0x3a,32);run('error');assert.equal(rd(0x40),0,'existing unsupported error text reports FALSE');
  select(2);str(data+0x500,'silence.wav');wr(0x32,0x500);wr(0x34,ds);wr(0x3a,3);run('sound');assert.equal(rd(0x40),1,'authored nonmusic PCM accepted');
  assert(Object.values(ctx._voices._map).some(v=>v?.snapshotKind==='play-sound'),'real host voice owns the PCM request');
  select(2);wr(0x32,0);wr(0x34,0);wr(0x3a,0);run('sound');assert.equal(rd(0x40),1,'null sound stops actual backend');
  assert(!Object.values(ctx._voices._map).some(v=>v?.snapshotKind==='play-sound'),'stop retires real voice');
  wr(0x20,handle);run('free');assert(lookup(703),'one remaining acquisition');
  if(bridged){wr(0x20,handle);run('usage');assert.equal(rd(0x40),1,'one counted acquisition remains');}
  wr(0x20,handle);run('free');
  if(bridged){assert.equal(lookup(703),0,'stale counted bridge module handle');assert.equal(lookup('mciGetDeviceID'),0,'stale by name');run('query');assert.equal(rd(0x40),0,'unloaded query does not reacquire');wr(0x20,handle);run('usage');assert.equal(rd(0x40),0);}
  else assert(lookup(703),'standalone fileless system module remains resident');
  const again=load();assert.equal(again,handle,'stable module identity on reacquire');assert(lookup(703));wr(0x20,handle);run('free');
  if(bridged)life.release(id);
  console.log('PASS '+(bridged?'bridged':'standalone')+' MMSYSTEM resolution + real 703 far Pascal alias contract');
 }finally{h.hostCtx.stopAudio?.();}
}
async function main(){const m=await WebAssembly.compile(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm'));await exercise(m,false);await exercise(m,true);}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,avi,main};
