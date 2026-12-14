'use strict';
// Authored synthetic modules; literal pitch/PCM expectations, no run dependencies.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-volume-slides-6212.cjs');
const {cell,browser}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const {event,tick,fg}=require('./test-it-note-delay-6184.cjs');
const voice=require('../lib/it-voice-state'),renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const slide=(v,n=null,i=null,c=null,p=null,ch=0)=>cell(c,p,n,i,v,ch);
function moduleBytes(o={}){return base({c5:[8363,8363],...o});}
const flagsList=[5,13,21,29,37,45,53,61];
function sweep(api=voice,full=true){let count=0;
 for(const flags of flagsList){const f=decode(moduleBytes({flags}));
 for(let col=105;col<=124;col++)for(const note of full?Array.from({length:120},(_,i)=>i):[0,60,119]){
  const a=api.createVoiceState(f.header,f.samples,{effects:true});let expected=flags&8?(240-note)*16:13696/2**(note/12);
  for(let t=0;t<12;t++){
   if(t)expected+=(col<115?1:-1)*((col-105)%10)*4;
   if(flags&8)expected=Math.max(0,Math.min(7680,expected));
   const o=a.advance([tick(0,t,t?[]:[event(slide(col,note,1))])]).outputs[0];assert.equal(fg(o).effects.period,expected,`${flags}/${col}/${note}/${t}`);
   assert.equal(fg(o).effects.targetPeriod,flags&8?(240-note)*16:13696/2**(note/12));
   assert.equal(a.getState().effects.channels[0].pitchMemory,((col-105)%10)*4);count++;
  }
  a.advance([tick(1,0)]);const before=a.getState().voices[0].effects.period;a.advance([tick(1,1)]);assert.equal(a.getState().voices[0].effects.period,before);
  assert.equal(a.getState().effects.channels[0].volumeColumnPitch,undefined);
 }
 }return count;
}
function suite(r=renderer,va=voice){
 const make=(o={},opts={})=>r.createRenderer(moduleBytes(o),8000,opts);
 const periods=p=>p.events.map(e=>fg(e)?.effects.period);
 // Literal sign and scaling, shared E/F full-byte zero recall (not fine).
 for(const flags of flagsList){const b=flags&8?2880:428;
  let p=make({flags,rows:[[slide(106,60,1)],[slide(116)],[slide(105)],[slide(115)]]});
  assert.deepEqual(plain(periods(p.render(1920))),[b,b+4,b+8,b+8,b+4,b,b,b+4,b+8,b+8,b+4,b]);
  for(const param of [1,4,36,0xdf,0xe0,0xe3,0xf0,0xf3,0xff])for(const column of [105,115]){
   p=make({flags,rows:[[slide(null,60,1,5,param)],[slide(column)]]});const x=p.render(960),hi=param>>4,lo=param&15;
   const start=b+(hi===15?lo:hi===14?lo/4:2*param),d=column===105?param:-param,clamp=x=>flags&8?Math.max(0,Math.min(7680,x)):x;
   assert.deepEqual(plain(periods(x).slice(3)),[clamp(start),clamp(start+d),clamp(clamp(start+d)+d)]);
  }
  // Volume init then main E/F memory, main fine on tick0, vol ordinary later.
  for(const cmd of [5,6])for(const col of [105,109,115,119])for(const param of [0,1,0x24,0xe3,0xf3,0xff]){
   p=make({flags,rows:[[slide(col,60,1,cmd,param)]]});const byte=param||((col-105)%10)*4,hi=byte>>4,lo=byte&15,dir=cmd===5?1:-1,vd=col<115?1:-1;let expected=b;
   for(let t=0;t<3;t++){
    const clamp=x=>flags&8?Math.max(0,Math.min(7680,x)):x;
    if(t)expected=clamp(expected+vd*byte);
    expected=clamp(expected+dir*(hi>=14?(t?0:lo/(hi===14?4:1)):(t?byte:0)));
    const o=p.render(160);assert.equal(fg(o.events[0]).effects.period,expected);
   }
   assert.equal(p.getState().voice.effects.channels[0].pitchMemory,byte);
  }
 }
 // Empty/suppressed hosts, all64 hosts independent, independent A-D/D/H/U memory.
 {const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});
  const cmds=Array.from({length:64},(_,ch)=>event(slide(106+ch%9,null,null,null,null,ch)));
  a.advance([tick(0,0,cmds)]);const before=a.getState();assert.equal(before.voices.filter(Boolean).length,0);
  a.advance([tick(1,0,Array.from({length:64},(_,ch)=>({...event(slide(124,null,null,null,null,ch)),applied:false})))]);
  for(let ch=0;ch<64;ch++)assert.equal(a.getState().effects.channels[ch].pitchMemory,(1+ch%9)*4);
 }
 {const p=make({rows:[[slide(93,60,1,4,0x10)],[slide(109,null,null,8,0x48)],[slide(115,null,null,21,0x12)],[slide(85)]]});p.render(1920);const c=p.getState().voice.effects.channels[0];assert.equal(c.volumeColumnMemory,8);assert.equal(c.volumeMemory,16);assert.equal(c.pitchMemory,16);assert.equal(c.speed,1);assert.equal(c.depth,0.5);}
 // Shared versus compatible G memory; historical fine E/F behavior stays exact
 // when volume pitch is absent. New pitch writes the shared byte, not G when compatible.
 for(const flags of flagsList){const p=make({flags,rows:[[slide(null,60,1,7,9)],[slide(109)],[cell(7,0,72)]]});p.render(1440);const c=p.getState().voice.effects.channels[0];assert.equal(c.pitchMemory,16);assert.equal(c.portamentoMemory,flags&32?9:16);}
 // H/U/J/K/D compose with foreground base; old NNA tails keep original pitch.
 for(const flags of flagsList)for(const cmd of [4,8,10,11,21]){
  const p=make({flags,nna:[1,1],rows:[[slide(null,60,1)],[slide(109,64,2,cmd,cmd===4||cmd===11?0x10:0x47)]]}),o=p.render(960),b=flags&8?2816:13696/2**(64/12);
  for(let t=0;t<3;t++){const e=o.events[3+t],old=e.voices.find(v=>v.id===1);assert.equal(old.effects.period,flags&8?2880:428);assert.equal(fg(e).effects.period,b+t*16);}
 }
 // Digit0 is live shared memory: no new defaults/schema beyond this descriptor.
 {const p=make({rows:[[slide(109,60,1)]]});p.render(160);const copy=p.getState();copy.voice.effects.channels[0].volumeColumnPitch.direction=-99;assert.equal(fg(p.render(160).events[0]).effects.period,2896);}
 // Actual speed1..255 schedules, new note/instrument defaults and neutral rows.
 for(const speed of [1,2,3,6,16])for(const col of [105,106,114,115,116,124]){
  const p=make({speed,rows:[[slide(col,60,1)],[slide(null)],[slide(col,60,2)],[slide(null)]]}),o={events:[]},d=(col<115?1:-1)*((col-105)%10)*4;
  for(let n=0;n<speed*4;n++)o.events.push(...p.render(160).events);
  for(let row=0;row<4;row++)for(let t=0;t<speed;t++){const start=row<2?2880:2880;assert.equal(fg(o.events[row*speed+t]).effects.period,start+d*(row%2?speed-1:t));}
 }
 // SD initializes at dispatch; SC steps old foreground before retirement.
 for(const flags of flagsList)for(const d of [0,1,2,15]){
  const b=flags&8?2880:428,p=make({flags,speed:17,nna:[1,1],rows:[[slide(106,60,1)],[slide(119,60,2,19,0xd0+d)]]}),o=p.render(5440),due=d||1;
  for(let t=0;t<17;t++){const e=o.events[17+t];assert.equal(fg(e).id,t<due?1:2);assert.equal(fg(e).effects.period,t<due?b+64:b-16*(t-due));}
 }
 for(const d of [0,1,2,15]){const p=make({speed:17,rows:[[slide(106,60,1,19,0xc0+d)]]}),o=p.render(2720);for(let t=0;t<17;t++)assert.equal(!!fg(o.events[t]),t<(d||1));}
 // SE reuses active descriptor without reinitializing volume; S6 extends ticks.
 {const p=make({speed:3,rows:[[slide(109,60,1,19,0xe1)]]}),o=p.render(960);assert.deepEqual(plain(periods(o)),[2880,2896,2912,2912,2928,2944]);}
 {const p=make({speed:1,rows:[[slide(109,60,1,19,0x62)]]}),o=p.render(480);assert.deepEqual(plain(periods(o)),[2880,2896,2912]);}
 {const p=make({speed:3,rows:[[slide(109,60,1,19,0x61)],[slide(115,null,null,19,0)]]}),o=p.render(1280);assert.deepEqual(plain(periods(o)),[2880,2896,2912,2928,2928,2912,2896,2880]);}
 // Q changes volume/cursor independently from base pitch.
 {const p=make({rows:[[slide(109,60,1,17,0x91)]]}),o=p.render(480);assert.deepEqual(plain(periods(o)),[2880,2896,2912]);assert.deepEqual(plain(o.events.map(e=>fg(e).volume)),[64,64,64]);}
 // Unsupported combinations and undefined volume bytes remain atomic before defaults/RNG.
 for(const [cmd,param]of [[7,4],[12,0],[9,0x11],[18,0x12],[25,0x12],[15,1],[16,1],[24,32],[19,0x30],[19,0xa0],[19,0x80]]){
  const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(null,60,1))])]);const b=plain(a.getState());assert.throws(()=>a.advance([tick(1,0,[event(slide(109,67,2,cmd,param))])]),e=>e.code==='UNSUPPORTED');const after=plain(a.getState());after.status=b.status;assert.deepEqual(after,b);
 }
 for(const col of [125,127]){const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});assert.throws(()=>a.advance([tick(0,0,[event(slide(col,60,1))])]),e=>e.code==='UNSUPPORTED');}
 {const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples);assert.throws(()=>a.advance([tick(0,0,[event(slide(109,60,1))])]),e=>e.code==='UNSUPPORTED');}
 // Rebuild/chunk/reset frontiers with pending SD and live NNA.
 for(const ramp of [false,true])for(const frontier of [1,801,959,960,961,1121]){const o={nna:[1,1],rows:[[slide(109,60,1)],[slide(119,64,2)],[slide(105,60,1,19,0xd1)],[slide(null)]]},a=make(o,{ramp}),b=make(o,{ramp});a.render(frontier);b.render(1);if(frontier>1)b.render(frontier-1);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(plain(a.render(512)),plain(b.render(512)));a.reset();b.reset();assert.deepEqual(plain(a.render(777)),plain(b.render(777)));}
 // Ambiguous D/K two-nonzero bytes and their zero recalls refuse before
 // allocation/defaults/RNG, matching the bounded6212 source policy.
 for(const flags of flagsList)for(let col=105;col<=124;col++)for(const cmd of [4,11])for(const recalled of [false,true]){
  const f=decode(moduleBytes({flags})),a=va.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(null,60,1,4,0x22))])]);const b=plain(a.getState());assert.throws(()=>a.advance([tick(1,0,[event(slide(col,67,2,cmd,recalled?0:0x22))])]),e=>e.code==='UNSUPPORTED');const after=plain(a.getState());after.status=b.status;assert.deepEqual(after,b);
 }
 // Repeated SD: old descriptor steps BEFORE departure/NNA on dispatch.
 {const f=decode(moduleBytes({nna:[1,1]})),a=va.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(null,60,1))])]);for(let cycle=0;cycle<2;cycle++)for(let t=0;t<3;t++){const out=a.advance([tick(1,t,!cycle&&!t?[event(slide(109,60,1,19,0xd1))]:[],cycle)]).outputs[0];if(cycle===1&&t===1){const old=out.voices.find(v=>v.id===2);assert.equal(old.foreground,false);assert.equal(old.effects.period,2912);assert.equal(fg(out).effects.period,2880);}}}
 return true;
}
function mutants(){const cases=[
 ['D-K-admission','e.volume < 65 || e.volume > 124) continue;','e.volume < 65 || e.volume > 104) continue;'],
 ['scale','c.pitchMemory = digit * 4','c.pitchMemory = digit'],
 ['sign','direction: e.volume < 115 ? 1 : -1','direction: e.volume < 115 ? -1 : 1'],
 ['zero','if (digit) c.pitchMemory','if (digit >= 0) c.pitchMemory'],
 ['tick','if (t.tick > 0) advancePitch','if (t.tick < 0) advancePitch'],
 ['fine-recall','d.direction * c.pitchMemory','d.direction * (c.pitchMemory & 15)'],
 ['shared-G','if (!compatibleG) c.portamentoMemory = c.pitchMemory','if (compatibleG) c.portamentoMemory = c.pitchMemory'],
 ['empty-memory','if (digit) c.pitchMemory','if (v && digit) c.pitchMemory'],
 ['copy','volumeColumnPitch: {...c.volumeColumnPitch}','volumeColumnPitch: c.volumeColumnPitch'],
 ['SD','if (!(e.command === 19 && e.parameter >> 4 === 13)) init(e);','init(e);'],
 ];for(const [name,from,to]of cases){const b=browser({'it-voice-effects':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' semantic RED');}console.log('PASS '+cases.length+' meaningful pitch semantic mutants RED');}
module.exports={moduleBytes,slide,sweep,suite,mutants};
if(require.main===module){console.log('PASS '+sweep()+' pitch literals');suite();const b=browser();suite(b.renderer,b.voice);mutants();}

function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[slide(32,60,1)],[slide(109)],[slide(119)],[cell(3,0)]];
 for(const bits of [8,16])for(const channels of [1,2]){
  const left=Array.from({length:128},(_,i)=>bits===8?(i*73)%256-128:(i*1073)%65536-32768),right=[...left].reverse(),samples=channels===1?[{pcm:left,loop:[0,128]},{pcm:left,loop:[0,128]}]:[{left,right,loop:[0,128]},{left:right,right:left,loop:[0,128]}];
  const first=result.length,o={rows,samples,speed:3,channelPan:16,c5:[8363,8363],literal16:bits===16};
  const b=channels===2?stereo.moduleBytes(o,bits):bits===16?signed.moduleBytes(o):raw8.moduleBytes(o);
  result.push({name:`signed${bits}x${channels}`,bytes:b,baseline:b});
  for(const [name,bytes]of [['unsigned',unsigned.moduleBytes(o,bits,channels)],['delta',delta.moduleBytes(o,bits,channels)]])result.push({name:`${name}${bits}x${channels}`,bytes,baseline:b});
  if(bits===16)for(const mode of [2,3]){endian.setMode(mode);result.push({name:`endian${mode}x${channels}`,bytes:endian.moduleBytes(o,bits,channels),baseline:b});}
  if(channels===2)for(const mode of [214,215])result.push({name:`compressed${mode}-${bits}x2`,bytes:comp.moduleBytes(o,bits,mode),baseline:b});
  if(channels===1&&bits===16)for(const [name,bytes]of [['byteDelta',byte.moduleBytes(o)],['compressed16',comp16.moduleBytes(o)]])result.push({name,bytes,baseline:b});
  for(let i=first;i<result.length;i++)result[i].literal={left,right,bits,channels};
 }
 return result;
}
function literalFormat(vector,ramp=false,loop=false,float=false){
 const {left,right,bits,channels}=vector.literal,count=loop?4096:1920+(ramp?8:0),out=Buffer.alloc(count*(float?8:4)),unit=bits===16?32768:128;
 // The mixer accumulates from +0, including the final zero-valued ramp tail.
 const write=(value,f,c)=>float?out.writeFloatLE(Math.fround(value+0)/2,f*8+c*4):out.writeInt16LE(Math.trunc(Math.fround(value)*16384),f*4+c*2);
 const periods=[2880,2880,2880,2880,2896,2912,2912,2896,2880,2880,2880,2880];let cursor=0,last=[0,0],released=[0,0];
 for(let f=0;f<count;f++){
  const local=loop?f%1920:f;
  if(local>=1920){for(let c=0;c<2;c++)write(last[c]*(7-(local-1920))/8,f,c);continue;}
  if(local===0){cursor=0;if(f)released=last.slice();}
  const tick=Math.floor(local/160),gain=ramp?Math.min(1,(local+1)/8):1,index=Math.min(127,Math.floor(cursor+.5));
  last=[left[index]/unit*.5*.75*gain,(channels===2?right:left)[index]/unit*.5*.25*gain];
  for(let c=0;c<2;c++){const tail=ramp&&f>=1920&&local<8?released[c]*(7-local)/8:0;write(last[c]+tail,f,c);}
  // Literal note60/C5=8363, linear sixteen-period-unit semitone, before hashes.
  const mixPeriod=13696/2**((60+(2880-periods[tick])/16)/12);
  cursor=(cursor+(428*8363/8000/mixPeriod))%128;
 }return out;
}
function formats(){for(const ramp of [false,true])for(const v of formatVectors()){
 const a=renderer.createRenderer(v.bytes,8000,{ramp}),b=renderer.createRenderer(v.baseline,8000,{ramp}),x=a.render(1920),y=b.render(1920);assert.deepEqual(x,y);assert.deepEqual(a.getState(),b.getState());const pcm=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((s,i)=>pcm.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(pcm,literalFormat(v,ramp).subarray(0,7680),v.name+' ALL literal');
 }console.log('PASS22 pitch formats ALL literal PCM OFF/ON');}
async function publicSuite(module){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');const a=fixture(module);
 function load(bytes,flags,t=a.e){const p=a.alloc(bytes.length);a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xcc));return h;}
 try{a.call('BASS_Init',[-1,8000,0,0,0]);
 for(let tid=1;tid<=16;tid++){const t=a.thread(tid);assert.equal(a.call('GetCurrentThreadId',[],t),tid);
  for(const flags of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]){const v=formatVectors()[0],h=load(v.bytes,flags,t),at=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literalFormat(v,!!(flags&0x200),!!(flags&4)),'TID'+tid);a.call('BASS_ChannelStop',[h],t);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);}
 }
 for(const flags of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]){const ramp=!!(flags&0x200);
  for(const v of formatVectors()){const h=load(v.bytes,flags),at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literalFormat(v,ramp,!!(flags&4)),v.name);const rn=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r=>r.pcm)),literalFormat(v,ramp,!!(flags&4)));if(!(flags&4)){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}else a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);}
  const v=formatVectors()[0],path=a.alloc(64);a.put(path,Buffer.from('C:\\pitch.it\0'));a.vfs.files.set('c:\\pitch.it',{data:Buffer.from(v.bytes),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);assert.equal(fh>>>24,0xb3);a.vfs.files.get('c:\\pitch.it').data.fill(0xcc);const at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literalFormat(v,ramp,!!(flags&4)));a.call('BASS_MusicFree',[fh]);
  // Constant samples independently prove foreground+older-tail gains through
  // C00 and loop/restart. Pitch correctness is checked in period/frequency and
  // varying-signal ALL-byte format literals, not inferred from constant PCM.
  const raw=moduleBytes({nna:[1,1],rows:[[slide(109,60,1)],[slide(119,60,2)],[slide(105)],[cell(3,0)]]}),nh=load(raw,flags),ns=a.records.length;a.call('BASS_ChannelPlay',[nh,1]);const actual=Buffer.concat(a.records.slice(ns).map(r=>r.pcm)),count=flags&4?4096:1920+(ramp?8:0),expected=Buffer.alloc(count*4);let last=[0,0];
  for(let f=0;f<count;f++)for(let c=0;c<2;c++){const base=c?.125:.375;let value=0;if(!(flags&4)&&f>=1920)value=last[c]*(7-(f-1920))/8;else{for(let cycle=0;cycle<=Math.floor(f/1920);cycle++){const age=f-cycle*1920;value+=base*(ramp?Math.min(1,(age+1)/8):1);if(age>=480)value-=base*(ramp?Math.min(1,(age-480+1)/8):1);}last[c]=value;}expected.writeInt16LE(Math.trunc(Math.fround(value)*16384),f*4+c*2);}
  assert.deepEqual(actual,expected,'ALL literal old tail/C00');a.call('BASS_MusicFree',[nh]);
  const pending=moduleBytes({speed:9,nna:[1,1],rows:[[slide(109,60,1)],[slide(119,64,1)],[slide(105,60,2,19,0xdf),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]}),h=load(pending,flags);a.call('BASS_ChannelPlay',[h,1]);const st=player.inspect(a.music().records.get(h));assert(st.voice.delayedNotes.some(d=>!d.fired));assert(st.voice.voices.filter(v=>v&&!v.ended).length>=2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(400);const continuation=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=saved;const again=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);a.call('BASS_ChannelStop',[h]);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
 }a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}console.log('PASS checkedPE pitch all22formats/8flags/TIDs1..16/ALLliteralPCM/privateinputs/restart/C00tail/zeroend/pendingSD+liveNNA/snapshot/stopfree');
}
function transportSweep(){const {createSequencer}=require('../lib/it-sequencer');let count=0;for(let column=105;column<=124;column++){const ch=(column-105)%64,f=decode(moduleBytes({rows:[[slide(column,60,1,null,null,ch)]]}));for(let speed=1;speed<=255;speed++){f.header.initialSpeed=speed;const a=createSequencer(f.header,f.patterns,{sampleRate:8000}),ticks=a.advance({maxTicks:speed+1}).events;assert.equal(ticks[0].commands[0].volume,column);for(let t=0;t<speed;t++){assert.equal(ticks[t].tick,t);assert.equal(ticks[t].startFrame,t*160);count++;}assert.equal(ticks[speed].row,1);}}console.log('PASS '+count+' actual pitch transport ticks speed1..255');return count;}
Object.assign(module.exports,{formatVectors,literalFormat,formats,publicSuite,transportSweep});
if(require.main===module){formats();transportSweep();}
function boundsAndFrequencies(api=voice){
 for(const flags of flagsList)for(const col of [106,116]){
  const f=decode(moduleBytes({flags})),a=api.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(col,60,1))])]);const v=fg(a.advance([tick(0,1)]).outputs[0]),p=(flags&8?2880:428)+(col===106?4:-4);
  const bend=flags&8?800*(2880-p):Math.round(153600*Math.log(428/p)/Math.LN2),hz=8363*2**(bend/153600);
  assert.equal(v.effects.period,p);assert(Math.abs(v.effects.frequencyHz-hz)<1e-8);assert.equal(v.effects.publicPitchbend,Math.floor(bend/128));assert.equal(v.effects.publicPeriod,Math.max(4096,Math.min(2147483647,Math.trunc(428/2**(bend/153600)*4096))));
 }
 for(const flags of flagsList)for(const col of [114,124]){
  const f=decode(moduleBytes({flags})),a=api.createVoiceState(f.header,f.samples,{effects:true});let expected=flags&8?2880:428;
  for(let t=0;t<255;t++){if(t)expected+=(col===114?36:-36);if(flags&8)expected=Math.max(0,Math.min(7680,expected));const v=fg(a.advance([tick(0,t,t?[]:[event(slide(col,60,1))])]).outputs[0]);assert.equal(v.effects.period,expected);assert.equal(v.effects.pitchMuted,expected<.25);}
 }
 // Public mixer finite pitch/step limits remain explicit refusals. No silently
 // invented clamp replaces the historical -19200..19200 cents boundary.
 for(const [col,reason]of [[124,'sample step'],[114,'pitchCents']]){const p=renderer.createRenderer(moduleBytes({speed:255,rows:[[slide(col,60,1)]]}),8000);assert.throws(()=>{for(let i=0;i<255;i++)p.render(160);},e=>e.code==='INVALID'&&e.message.includes(reason));}
}
module.exports.boundsAndFrequencies=boundsAndFrequencies;
if(require.main===module)boundsAndFrequencies();
function effectMatrix(){
 const api=require('../lib/it-voice-effects');let count=0;
 for(const flags of flagsList)for(let col=105;col<=124;col++)for(let byte=0;byte<=255;byte++)for(const cmd of [5,6])for(const base of [0,.25,428,2880,7679,7680]){
  const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({foreground:null,noteVolume:64,volume:64}));cs[0].foreground=0;
  const v={id:1,channel:0,volume:64,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},pitchEnvelopeCents:0};v.effects=e.initial?e.initial(v):null;
  // Ordinary neutral initializes historical pitch state without a new field.
  e.advance({rowStart:true,tick:0,commands:[]},cs,[v],{globalVolume:128});v.effects.period=base;
  const effective=byte||((col-105)%10)*4,hi=effective>>4,lo=effective&15,dir=cmd===5?1:-1,vd=col<115?1:-1,clip=x=>flags&8?Math.max(0,Math.min(7680,x)):x;let expected=base;
  for(let t=0;t<3;t++){
   if(t)expected=clip(expected+vd*effective);
   expected=clip(expected+dir*(hi>=14?(t?0:lo/(hi===14?4:1)):(t?effective:0)));
   e.advance({rowStart:t===0,tick:t,commands:t?[]:[{...event(slide(col,null,null,cmd,byte))}]},cs,[v],{globalVolume:128});assert.equal(v.effects.period,expected,`${flags}/${col}/${byte}/${cmd}/${base}/${t}`);count++;
  }
 }
 console.log('PASS '+count+' exact E/F pitch-memory/order/fine/ordinary/base-boundary literals');return count;
}
module.exports.effectMatrix=effectMatrix;
if(require.main===module)effectMatrix();

function admissionMatrix(){const api=require('../lib/it-voice-effects');let count=0;for(const flags of flagsList)for(let col=105;col<=124;col++)for(let hi=1;hi<15;hi++)for(let lo=1;lo<15;lo++)for(const cmd of [4,11])for(const recalled of [false,true]){const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({foreground:null,noteVolume:64,volume:64}));e.advance({rowStart:true,tick:0,commands:[event(slide(null,null,null,4,hi*16+lo))]},cs,[],{globalVolume:128});const before=e.getState();assert.throws(()=>e.validateCommands([event(slide(col,67,2,cmd,recalled?0:hi*16+lo))]),x=>x.code==='UNSUPPORTED');assert.deepEqual(e.getState(),before);count++;}console.log('PASS '+count+' ambiguous D/K atomic preflight literals');return count;}
module.exports.admissionMatrix=admissionMatrix;
if(require.main===module)admissionMatrix();

async function publicFloatSuite(module){
 const {fixture}=require('./test-bass-it-music'),a=fixture(module),vectors=formatVectors();
 try{a.call('BASS_Init',[-1,8000,0,0,0]);
  for(const oldFlags of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]){
   const flags=oldFlags|0x100;
   for(const [index,v]of [...vectors,...Array.from({length:16},()=>vectors[0])].entries()){
    const tid=index<vectors.length?1:index-vectors.length+1,t=a.thread(tid);assert.equal(a.call('GetCurrentThreadId',[],t),tid);
    const p=a.alloc(v.bytes.length);a.put(p,v.bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,v.bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(v.bytes.length,0xcc));
    const expected=literalFormat(v,!!(flags&0x200),!!(flags&4),true);
    for(let restart=0;restart<2;restart++){const n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected,'FLOAT '+v.name+'/'+flags+'/'+tid);}
    if(!(flags&4)){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h],t),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}
    a.call('BASS_ChannelStop',[h],t);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);
   }
   const v=vectors[0],p=a.alloc(64);a.put(p,Buffer.from('C:\\float-pitch.it\0'));a.vfs.files.set('c:\\float-pitch.it',{data:Buffer.from(v.bytes),attrs:32});const h=a.call('BASS_MusicLoad',[0,p,0,0,0,flags,8000]);assert.equal(h>>>24,0xb3);a.vfs.files.get('c:\\float-pitch.it').data.fill(0xcc);const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalFormat(v,!!(flags&0x200),!!(flags&4),true));a.call('BASS_MusicFree',[h]);
  }
  a.call('BASS_Free');
 }finally{a.close();}
 console.log('PASS newpitch FLOAT TIDs1..16/22formats/8flag combinations/ALLliteralPCM/private input destroyed/restart/C00tail/zeroend/stopfree');
}
module.exports.publicFloatSuite=publicFloatSuite;
