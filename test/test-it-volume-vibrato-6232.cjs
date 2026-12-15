'use strict';
// Authored synthetic IT inputs. Expectations are literal arithmetic, never run data.
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-volume-slides-6212.cjs');
const {cell,browser}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const {event,tick,fg}=require('./test-it-note-delay-6184.cjs');
const voice=require('../lib/it-voice-state'),renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const column=(v,n=null,i=null,c=null,p=null,ch=0)=>cell(c,p,n,i,v,ch);
const flagsList=[5,13,21,29,37,45,53,61];
function moduleBytes(o={}){return base({c5:[8363,8363],...o});}
function wave(phase,w){return w===0?Math.trunc(255*Math.sin(phase*Math.PI/32)):w===1?255-phase*8:phase<32?255:0;}
function offset(phase,speed,depth,old,w=0){
 // Integer signed division independently pins truncation, including fine depths.
 const scaled=BigInt(Math.round(depth*4));
 const value=speed?Number(BigInt(wave(phase,w))*scaled/BigInt(old?512:1024)):0;
 return value===0?0:old?value:-value;
}
function host(va=voice,flags=13,opts={}){const f=decode(moduleBytes({flags,...opts}));return va.createVoiceState(f.header,f.samples,{effects:true});}
function step(a,row,t=0,c=[]){return a.advance([tick(row,t,c.map(event))]).outputs[0];}
function sweep(va=voice,full=true){let count=0;
 for(const flags of flagsList)for(const cmd of [8,21])for(const p of full?Array.from({length:256},(_,i)=>i):[0,1,0x10,0x48,0xff])for(let col=203;col<=212;col++){
  const a=host(va,flags),old=!!(flags&16),speed=p>>4;
  step(a,0,0,[column(null,60,1,cmd,p)]);
  let phase=old?0:speed,depth=col===203?(p&15)/(cmd===21?4:1):(col-203)/(old?2:1);
  for(let t=0;t<5;t++){
   const out=step(a,1,t,t?[]:[column(col)]),v=fg(out),c=a.getState().effects.channels[0];
   assert.equal(c.speed,speed);assert.equal(c.depth,depth);assert.equal(v.effects.phase,phase);
   assert.equal(v.effects.vibratoPeriod,offset(phase,speed,depth,old));
   assert.equal(v.effects.period,flags&8?2880:428);assert.equal(v.effects.basePeriod,v.effects.period);assert.equal(v.effects.targetPeriod,v.effects.period);
   const delta=offset(phase,speed,depth,old),raw=flags&8?-delta*800:153600*Math.log(428/(428+delta))/Math.LN2,bend=flags&8?raw:(raw<0?-Math.round(-raw):Math.round(raw)),mix=13696/2**((60+bend/12800)/12);
   assert.equal(v.effects.pitchBend128,bend||0);assert.equal(v.effects.mixPeriod,mix);assert.equal(v.effects.frequencyHz,428*8363/mix);assert.equal(v.effects.publicPeriod,Math.max(4096,Math.min(2147483647,Math.trunc(mix*4096))));
   if(t||!old)phase=(phase+speed)&63;assert.equal(c.phase,phase);count++;
  }
  const o=step(a,2,0,[column(null)]);assert.equal(fg(o).effects.vibratoPeriod,0);assert.equal(a.getState().effects.channels[0].phase,phase);assert.equal(a.getState().effects.channels[0].volumeColumnVibrato,undefined);
 }
 return count;
}
function suite(r=renderer,va=voice){
 const make=(o={},opts={})=>r.createRenderer(moduleBytes(o),8000,opts);
 for(const flags of flagsList)for(const w of [0,1,2]){
  const a=host(va,flags),old=!!(flags&16);step(a,0,0,[cell(19,0x30+w)]);step(a,1,0,[cell(8,0x48,60,1)]);step(a,1,1);
  let phase=old?4:8;
  for(let col=203;col<=212;col++){
   const d=col===203?8:(col-203)/(old?2:1);
   for(let t=0;t<17;t++){
    const o=step(a,col,t,t?[]:[column(col)]),v=fg(o),c=a.getState().effects.channels[0];
    assert.equal(v.effects.vibratoPeriod,offset(phase,4,d,old,w));assert.equal(v.effects.waveform,w);
    if(t||!old)phase=(phase+4)&63;assert.equal(c.phase,phase);
   }
  }
 }
 // Independent literals at new note, no-note continuation, neutral restoration.
 {const p=make({rows:[[cell(8,0x48,60,1)],[column(209)],[column(null)],[column(203)]]}),o=p.render(1920);
  assert.deepEqual(Array.from(o.events,x=>fg(x).effects.vibratoPeriod),[0,-3,-5,-5,-5,-5,0,0,0,-4,-2,0]);
 }
 for(const flags of flagsList){
  const a=host(va,flags);step(a,0,0,[cell(8,0x48,60,1)]);step(a,0,1);const before=a.getState().effects.channels[0];
  const fresh=step(a,1,0,[column(209,64,2)]);assert.equal(fg(fresh).effects.phase,0);assert.equal(a.getState().effects.channels[0].depth,flags&16?3:6);assert(before.phase>0);
  // Shared effective depth survives into H00/U00/K, no separate volume memory.
  for(const cmd of [8,21,11]){const o=step(a,cmd+2,0,[cell(cmd,0)]);assert.equal(a.getState().effects.channels[0].depth,flags&16?3:6);assert(fg(o));}
 }
 // No foreground still remembers depth; suppressed cells do not. Inspection copies.
 {const a=host(va);step(a,0,0,[column(212)]);assert.equal(a.getState().effects.channels[0].depth,9);assert.equal(a.getState().effects.channels[0].phase,0);
  const c=a.getState();c.effects.channels[0].volumeColumnVibrato.offset=999;assert.equal(a.getState().effects.channels[0].volumeColumnVibrato.offset,0);
  a.advance([tick(1,0,[{...event(column(204)),applied:false}])]);assert.equal(a.getState().effects.channels[0].depth,9);
 }
 for(const speed of [1,2,3,6,16,255])for(const flags of flagsList){const p=make({flags,speed,rows:[[cell(8,0x48,60,1)],[column(209)],[column(null)]]});const x={events:[]};for(let left=speed*480;left>0;){const n=Math.min(left,4096);x.events.push(...p.render(n).events);left-=n;}let phase=flags&16?(speed-1)*4%64:speed*4%64;for(let t=0;t<speed;t++){assert.equal(fg(x.events[speed+t]).effects.phase,phase);if(t||!(flags&16))phase=(phase+4)&63;}}
 // Independent A-D and E/F memories, defaults, old NNA tails, sample vibrato.
 for(const flags of flagsList){const p=make({flags,nna:[1,1],rows:[[cell(8,0x48,60,1)],[column(93)],[column(109)],[column(209,64,2)],[column(85)]]}),x=p.render(2400),s=p.getState();
  assert.equal(s.voice.effects.channels[0].volumeColumnMemory,8);assert.equal(s.voice.effects.channels[0].pitchMemory,16);
  for(const e of x.events.slice(9)){const v=e.voices.find(v=>v.id===1);assert.equal(v.effects.vibratoPeriod,0);assert.equal(v.foreground,false);}
 }
 // SC must step the host before cut; SD dispatch uses initialization timing.
 for(const flags of flagsList)for(const d of [0,1,2,15]){
  const a=host(va,flags),old=!!(flags&16);step(a,0,0,[cell(8,0x48,60,1)]);step(a,0,1);const start=a.getState().effects.channels[0].phase;
  step(a,1,0,[column(209,null,null,19,0xc0+d)]);let phase=(start+(old?0:4))&63;
  for(let t=1;t<=16;t++){const o=step(a,1,t);if(t<=Math.max(1,d))phase=(phase+4)&63;assert.equal(a.getState().effects.channels[0].phase,phase);assert.equal(!!fg(o),t<Math.max(1,d));}
  const p=make({flags,speed:17,nna:[1,1],rows:[[cell(8,0x48,60,1)],[column(209,64,2,19,0xd0+d)]]}),x=p.render(5440);for(let t=0;t<17;t++){const v=fg(x.events[17+t]);assert.equal(v.id,t<Math.max(1,d)?1:2);if(t===Math.max(1,d))assert.equal(v.effects.phase,0);}
 }
 {const p=make({speed:1,rows:[[cell(8,0x48,60,1)],[column(209,null,null,19,0x62)]]}),o=p.render(640);assert.deepEqual(Array.from(o.events,e=>fg(e).effects.phase),[0,4,8,12]);}
 {const p=make({rows:[[cell(8,0x48,60,1)],[column(209,null,null,19,0xe1)]]}),o=p.render(1440);assert.equal(fg(o.events[6]).effects.vibratoPeriod,0);assert.equal(fg(o.events[7]).effects.phase,24);}
 // Q and D compose once with temporary pitch; neither changes the pitch base.
 for(const cmd of [4,17]){const p=make({rows:[[cell(8,0x48,60,1)],[column(209,null,null,cmd,cmd===4?0x10:0x91)]]}),o=p.render(960);for(const e of o.events)assert.equal(fg(e).effects.period,2880);assert.equal(fg(o.events[4]).effects.phase,16);}
 // Independent automatic sample vibrato/envelope state and RNG are unaffected.
 for(const flags of flagsList)for(const sampleWave of [0,1,2,3]){
  const common={flags,nna:[1,1],random:[17,13],swing:[19,13],vibrato:[[1,64,64,sampleWave],[1,64,64,sampleWave]],envelopes:[[1,'pitch',[[0,1],[9,-1]],1]],rows:[[cell(8,0x48,60,1)],[column(209,64,2)],[column(203)],[column(null)]]},a=make(common),b=make({...common,rows:[[cell(8,0x48,60,1)],[column(null,64,2)],[column(null)],[column(null)]]});
  const x=a.render(1920),y=b.render(1920);assert.deepEqual(a.getState().voice.rng,b.getState().voice.rng);assert.deepEqual(a.getState().voice.volumeSwingRng,b.getState().voice.volumeSwingRng);assert.deepEqual(a.getState().voice.effects.sampleVibratoRng,b.getState().voice.effects.sampleVibratoRng);
  for(let i=0;i<x.events.length;i++)for(let j=0;j<x.events[i].voices.length;j++){const v=x.events[i].voices[j],z=y.events[i].voices[j];assert.deepEqual(v.sampleVibrato,z.sampleVibrato);assert.deepEqual(v.envelopes,z.envelopes);assert.equal(v.effects.period,z.effects.period);}
 }
 // Every unqualified combination refuses atomically, before note/default/RNG.
 for(const flags of flagsList)for(let col=203;col<=212;col++)for(const [cmd,param] of [[5,4],[6,4],[7,4],[8,0x48],[10,0x47],[11,0],[12,0],[21,0x12],[9,0x11],[18,0x12],[25,0x12],[15,1],[16,1],[24,32],[19,0x33],[19,0x30],[19,0xa0],[4,0x22]]){
  const a=host(va,flags);step(a,0,0,[cell(8,0x48,60,1)]);const b=plain(a.getState());assert.throws(()=>step(a,1,0,[column(col,67,2,cmd,param)]),e=>e.code==='UNSUPPORTED');const after=plain(a.getState());after.status=b.status;assert.deepEqual(after,b);
 }
 // All64 host memories remain independent, including hosts without a voice.
 {const a=host(va);step(a,0,0,Array.from({length:64},(_,ch)=>column(203+ch%10,null,null,null,null,ch)));for(let ch=0;ch<64;ch++){const c=a.getState().effects.channels[ch];assert.equal(c.depth,ch%10);assert.equal(c.speed,0);assert.equal(c.phase,0);}}
 for(const flags of flagsList)for(const note of [120,254,255]){const a=host(va,flags);step(a,0,0,[cell(8,0x48,60,1)]);step(a,0,1);const phase=a.getState().effects.channels[0].phase;const o=step(a,1,0,[column(209,note)]);if(fg(o))assert.equal(fg(o).effects.phase,phase);else assert.equal(a.getState().effects.channels[0].phase,phase);}
 // Rebuild/chunks/reset across pending delay and live NNA frontiers.
 for(const ramp of [false,true])for(const f of [1,801,959,960,961,1121]){const o={nna:[1,1],rows:[[cell(8,0x48,60,1)],[column(209,64,2)],[column(203,60,1,19,0xd1)],[column(null)]]},a=make(o,{ramp}),b=make(o,{ramp});a.render(f);b.render(1);if(f>1)b.render(f-1);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(plain(a.render(512)),plain(b.render(512)));a.reset();b.reset();assert.deepEqual(plain(a.render(777)),plain(b.render(777)));}
 return true;
}
function direct(api=require('../lib/it-voice-effects')){let count=0;const seen=new Set();
 for(const flags of flagsList)for(let w=0;w<3;w++)for(let rate=0;rate<16;rate++)for(let col=203;col<=212;col++){
  const a=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({foreground:null,volume:64,noteVolume:64})),v={id:1,channel:0,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:64,pitchEnvelopeCents:0};
  a.advance({rowStart:true,tick:0,commands:[event(cell(19,0x30+w))]},cs,[]);cs[0].foreground=0;
  a.advance({rowStart:true,tick:0,commands:[event(cell(8,rate*16+15,60,1))]},cs,[v]);
  const old=!!(flags&16),depth=col===203?15:(col-203)/(old?2:1);let phase=old?0:rate;
  for(let t=0;t<65;t++){
   a.advance({rowStart:t===0,tick:t,commands:t?[]:[event(column(col))]},cs,[v]);
   assert.equal(v.effects.vibratoPeriod,offset(phase,rate,depth,old,w));assert.equal(v.effects.phase,phase);assert.equal(v.effects.period,flags&8?2880:428);seen.add(phase);
   if(t||!old)phase=(phase+rate)&63;assert.equal(a.getState().channels[0].phase,phase);count++;
  }
 }
 assert.equal(seen.size,64);console.log('PASS '+count+' direct all64phases/16rates/10bytes/3waves/8flags literal vectors');return count;
}
function mutants(){const cases=[
 ['digit','const c = channels[e.channel], digit = e.volume - 203;','const c = channels[e.channel], digit = e.volume - 202;'],
 ['zero','if (digit) c.depth = digit / (old ? 2 : 1);','if (digit >= 0) c.depth = digit / (old ? 2 : 1);'],
 ['old-depth','digit / (old ? 2 : 1)','digit'],
 ['wrong-memory','if (digit) c.depth = digit / (old ? 2 : 1);','if (digit) c.speed = digit;'],
 ['tick0','vibrato(e.channel, true);','vibrato(e.channel, false);'],
 ['phase','d.phase = c.phase; d.waveform = c.waveform;','d.phase = (c.phase+1)&63; d.waveform = c.waveform;'],
 ['newkey','if (c.voiceId !== v.id) { c.voiceId = v.id; c.phase = 0; }','if (c.voiceId !== v.id) { c.voiceId = v.id; }'],
 ['double','vibrato(ch, false);','vibrato(ch, false); vibrato(ch, false);'],
 ['copy','volumeColumnVibrato: {...c.volumeColumnVibrato}','volumeColumnVibrato: c.volumeColumnVibrato'],
 ['defaults','(!effects && e.volume !== null && e.volume >= 193)','(e.volume !== null && e.volume >= 193)'],
 ];for(const [name,from,to]of cases){const b=browser({[name==='defaults'?'it-voice-state':'it-voice-effects']:[from,to]});let red;try{sweep(b.voice,false);suite(b.renderer,b.voice);}catch(e){red=e;}assert(red,name+' semantic RED');assert.equal(red.code,name==='defaults'?'UNSUPPORTED':'ERR_ASSERTION',name+' must reach semantic assertion');}console.log('PASS '+cases.length+' meaningful volume vibrato mutants RED');}
module.exports={moduleBytes,column,offset,sweep,suite,direct,mutants};
if(require.main===module){direct();console.log('PASS '+sweep()+' literal volume depth/recall/phase/tick vectors');suite();const b=browser();suite(b.renderer,b.voice);mutants();}

function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[column(32,60,1,8,0x48)],[column(209)],[column(203)],[cell(3,0)]];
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
function literalFormat(vector,ramp=false,loop=false,format=0){
 const {left,right,bits,channels}=vector.literal,count=loop?4096:1920+(ramp?8:0),out=Buffer.alloc(count*(format===256?8:format===1?2:4)),unit=bits===16?32768:128;
 // The mixer accumulates from +0, including the final zero-valued ramp tail.
 const write=(value,f,c)=>format===256?out.writeFloatLE(Math.fround(value+0)/2,f*8+c*4):format===1?out.writeUInt8(128+Math.max(-128,Math.min(127,Math.trunc(Math.fround(value)*64))),f*2+c):out.writeInt16LE(Math.trunc(Math.fround(value)*16384),f*4+c*2);
 const periods=[2880,2877,2875,2875,2875,2875,2876,2878,2880,2880,2880,2880];let cursor=0,last=[0,0],released=[0,0];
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
 }console.log('PASS22 volume vibrato formats ALL literal PCM OFF/ON');}

Object.assign(module.exports,{formatVectors,literalFormat,formats});
async function publicSuite(module){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');const a=fixture(module),vectors=formatVectors(),capacity=Math.max(65536,...vectors.map(v=>v.bytes.length)),input=a.alloc(capacity),path=a.alloc(64),threads=Array.from({length:16},(_,i)=>a.thread(i+1));
 function load(bytes,flags,t=a.e){assert(bytes.length<=capacity);const p=input;a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xcc));return h;}
 try{a.call('BASS_Init',[-1,8000,0,0,0]);
 for(const format of [0,256,1])for(const bits of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]){
  const flags=bits|format,ramp=!!(bits&0x200),loop=!!(bits&4);
  for(let j=0;j<vectors.length;j++){
   const v=vectors[j],t=threads[j%16];assert.equal(a.call('GetCurrentThreadId',[],t),j%16+1);const h=load(v.bytes,flags,t),expected=literalFormat(v,ramp,loop,format);
   for(let restart=0;restart<2;restart++){const n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected,v.name+'/'+format+'/'+bits);}
   if(!loop){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h],t),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}
   assert.equal(a.call('BASS_ChannelStop',[h],t),1);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);
  }
  const v=vectors[0],p=path;a.put(p,Buffer.from('C:\\vibrato.it\0'));a.vfs.files.set('c:\\vibrato.it',{data:Buffer.from(v.bytes),attrs:32});const h=a.call('BASS_MusicLoad',[0,p,0,0,0,flags,8000]);assert.equal(h>>>24,0xb3);a.vfs.files.get('c:\\vibrato.it').data.fill(0xcc);const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalFormat(v,ramp,loop,format));a.call('BASS_MusicFree',[h]);
 }
 for(const flags of [0,0x200,256,0x300,1,0x201]){
  const pending=moduleBytes({speed:9,nna:[1,1],rows:[[cell(8,0x48,60,1)],[column(209,64,1)],[column(203,60,2,19,0xdf),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]}),h=load(pending,flags);a.call('BASS_ChannelPlay',[h,1]);const st=player.inspect(a.music().records.get(h));assert(st.voice.delayedNotes.some(d=>!d.fired));assert(st.voice.voices.filter(v=>v&&!v.ended).length>=2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(400);const continuation=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=saved;const again=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);a.call('BASS_ChannelStop',[h]);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
 }
 a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS volume vibrato checkedPE/TIDs1..16/22formats/8flag combinations/ALLliteralPCM16+FLOAT+8BIT/private inputs destroyed/restart/C00tail/zeroend/pendingSD+liveNNA snapshot/stopfree');
}
module.exports.publicSuite=publicSuite;
if(require.main===module)formats();
