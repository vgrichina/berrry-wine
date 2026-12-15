'use strict';
// Authored synthetic modules only. Literal scheduler vectors do not read runs.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const renderer=require('../lib/it-renderer'),voice=require('../lib/it-voice-state'),transport=require('../lib/it-sequencer');
const plain=x=>JSON.parse(JSON.stringify(x));
const sd=(d,n=null,i=null,v=null,ch=0)=>cell(19,0xd0+d,n,i,v,ch);
const key=(n=60,i=1,v=64,ch=0)=>cell(null,null,n,i,v,ch);
function moduleBytes(o={}) {return base({speed:3,c5:[8000,8000],channelPan:16,
 samples:[{pcm:[64,64,64,64]},{pcm:[-64,-64,-64,-64]}],rows:[[sd(2,60,1,64)]],...o});}
const fg=(t,ch=0)=>t.voices.find(v=>v&&v.foreground&&!v.ended&&v.channel===ch);
function event(e){return {channel:e[0],note:e[1],instrument:e[2],volume:e[3],command:e[4],parameter:e[5],applied:true,timingApplied:true,muted:false,disposition:'voice-pending'};}
const tick=(row,t,commands=[],rowCycle=0)=>({type:'tick',order:0,pattern:0,row,tick:t,rowCycle,rowStart:t===0&&rowCycle===0,commands});
function schedule(api=voice,full=true) {
 const f=decode(moduleBytes()),speeds=full?Array.from({length:255},(_,i)=>i+1):[1,2,3,6,15,16,255];let count=0;
 // A separate literal machine: one original action, armed each cycle;
 // ordinal0 never dispatches, max(1,nibble) must be INSIDE this cycle.
 for(const speed of speeds)for(let d=0;d<16;d++) {
  const ch=(speed+d)%64,a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});
  const due=d||1,note=[60,254,255,253,null][(speed+d)%5];
  a.advance([tick(0,0,[event(key(60,1,63,ch))])]);
  const before=a.getState(),old=fg({voices:before.voices},ch),id=old.id;
  const last=Math.min(speed-1,16);
  for(let t=0;t<=last;t++) {
   const o=a.advance([tick(1,t,t===0?[event(sd(d,note,note===60?2:null,31,ch))]:[])]).outputs[0];
   const v=fg(o,ch),fired=t>=due;
   if(!fired){assert.equal(v.id,id);assert.equal(v.volume,63);assert.equal(v.keyReleased,false);assert.equal(v.fading,false);assert.equal(v.age,t+2);}
   else if(note===254)assert.equal(v,undefined);
   else {assert(v);assert.equal(v.id,note===60?id+1:id);assert.equal(v.volume,31);
    if(note===60){assert.equal(v.sample,2);assert.equal(v.envelopes.volume.position,t-due);assert.equal(v.age,t-due+1);}
    if(note===255)assert.equal(v.keyReleased,true);if(note===253)assert.equal(v.fading,true);}
   const state=a.getState();assert.equal(state.rng.draws,0);assert.equal(state.volumeSwingRng.draws,0);assert.equal(state.effects.sampleVibratoRng.draws,0);count++;
  }
  // Direct next-row cancellation even for an ordinal not reached here.
  a.advance([tick(2,0)]);assert.equal(a.getState().delayedNotes,undefined);
  a.advance([tick(2,due)]);assert.equal(a.getState().delayedNotes,undefined);
  a.reset();assert.equal(a.getState().delayedNotes,undefined);
 }
 // Every note class/channel at both sides of the delay/row boundary.
 for(const ch of [0,1,63])for(const speed of [1,2,3,6,16,255])for(let d=0;d<16;d++)for(const n of [60,254,255,253,null]) {
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(key(60,1,64,ch))])]);
  a.advance([tick(1,0,[event(sd(d,n,n===60?2:null,17,ch))])]);
  const due=d||1;if(due<speed){const o=a.advance([tick(1,due)]).outputs[0],v=fg(o,ch);if(n===254)assert.equal(v,undefined);else {assert.equal(v.volume,17);assert.equal(v.id,n===60?2:1);}}
 }
 // Pending survives repeated tick0, rearms once per SE cycle, and never
 // accumulates across cycles whose length cannot reach the delay.
 for(const d of [0,1,2,15])for(const length of [1,2,3,16]) {
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:8});let serial=0;
  for(let cycle=0;cycle<3;cycle++)for(let t=0;t<length;t++){
   const o=a.advance([tick(0,t,!cycle&&!t?[event(sd(d,60,1,64))]:[],cycle)]).outputs[0];
   if(t===(d||1))serial++;const v=fg(o);assert.equal(v?.id||0,serial);
  }
 }
 // Host instrument selection precedes a dropped note; default volume and
 // slave allocation do not. This is separate from unsupported instrument-only.
 {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(key())])]);
  a.advance([tick(1,0,[event(sd(15,60,2,17))])]);assert.equal(a.getState().channels[0].instrument,2);assert.equal(fg(a.getState()).sample,1);assert.equal(fg(a.getState()).volume,64);
  const o=a.advance([tick(2,0,[event(key(60,null,null))])]).outputs[0];assert.equal(fg(o).sample,2);assert.equal(fg(o).volume,64);}
 // Full-row atomic unsupported preflight, before memory/RNG/pending writes.
 for(const bad of [sd(2,60,1,193,1),sd(2,null,1,null,1),sd(2,255,1,null,1),cell(19,0x77,60,1,null,1),cell(19,0xf0,60,1,null,1)]) {
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4}),before=a.getState();
  assert.throws(()=>a.advance([tick(0,0,[event(sd(1,60,1)),event(bad)])]),e=>e.code==='UNSUPPORTED');
  const after=a.getState();after.status=before.status;assert.deepEqual(plain(after),plain(before));
 }
 // Budget yield must preserve the pending frontier exactly.
 {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(sd(1,60,1))])]);const s=a.getState();assert.equal(a.advance([tick(0,1)],{maxWork:0}).consumed,0);assert.deepEqual(a.getState(),s);assert.equal(fg(a.advance([tick(0,1)]).outputs[0]).id,1);}
 {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(sd(2,60,1))])]);a.reset();assert.equal(a.getState().delayedNotes,undefined);}
 for(const vol of [0,31,64,128,160,192]) {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});const before=a.getState().channels[0];a.advance([tick(0,0,[event(sd(2,null,null,vol))])]);assert.deepEqual(a.getState().channels[0],before);a.advance([tick(0,2)]);const s=a.getState();assert(s.voices.every(v=>v===null));if(vol<=64)assert.equal(s.channels[0].noteVolume,vol);else assert.equal(s.channels[0].pan,Math.min(255,(vol-128)*4));}
 return count;
}
function transportSweep(){let count=0;
 for(let d=0;d<16;d++){const f=decode(moduleBytes({rows:[[sd(d,60,1)]]}));for(let speed=1;speed<=255;speed++){
  f.header.initialSpeed=speed;const a=transport.createSequencer(f.header,f.patterns,{sampleRate:8000}),events=a.advance({maxTicks:speed+1}).events;
  assert.equal(events[speed].row,1);for(let t=0;t<speed;t++){assert.equal(events[t].row,0);assert.equal(events[t].tick,t);assert.equal(events[t].startFrame,t*160);assert.equal(events[t].commands.length,t===0?1:0);count++;}
 }}
 console.log('PASS '+count+' actual sequencer ticks all16 SD x speeds1..255/row-boundary/framefloor');return count;
}
function suite(api=renderer) {
 const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 // Literal float PCM before any hashes: no voice/cursor/envelope at tick0;
 // only tick2 allocates, at the exact first frame of that tick.
 for(const d of [0,1,2,3,15])for(const speed of [1,2,3,6,16])for(const ramp of [false,true]) {
  const a=make({speed,rows:[[sd(d,60,1,64)]]},{ramp}),out=a.render(speed*160),due=d||1;
  for(let f=0;f<speed*160;f++) {const age=f-due*160,g=age<0?0:ramp?Math.min(1,(age+1)/8):1;
   assert.equal(out.pcm[f*2],Math.fround(.375*g));assert.equal(out.pcm[f*2+1],Math.fround(.125*g));}
  for(const t of out.events){const v=fg(t);if(t.tick<due)assert.equal(v,undefined);else {assert.equal(v.id,1);assert.equal(v.age,t.tick-due+1);assert.equal(v.envelopes.volume.position,t.tick-due);}}
 }
 // Preceding foreground keeps playing until due. Explicit volume overrides
 // the incoming default at due, never attenuating the preceding foreground.
 {const a=make({rows:[[key(60,1,64)],[sd(2,60,2,32)]]}),o=a.render(960);
  assert.deepEqual(plain(o.events.map(t=>fg(t).id)),[1,1,1,1,1,2]);
  for(let f=0;f<960;f++){assert.equal(o.pcm[f*2],f<800?.375:-.1875);assert.equal(o.pcm[f*2+1],f<800?.125:-.0625);}
  assert.equal(fg(o.events[5]).age,1);const b=make({rows:[[key(60,2,32)]]});b.render(160);
  assert.equal(a.getState().mixer.voices.find(v=>v&&v.id===2).cursor,b.getState().mixer.voices.find(Boolean).cursor);
 }
 // S00 recalls the WHOLE SD byte. Other S commands replace it. Transport's
 // private mirror must agree: a recalled SD must not become stale SE/S6.
 for(const d of [0,1,2,15]) {
  const rows=[[sd(d,60,1,64)],[cell(19,0,60,2,32)],[cell(19,0x80)],[cell(19,0,60,1,64)]];
  const a=make({speed:16,rows}),o=a.render(10240);assert.equal(o.events[16].voices.filter(v=>!v.ended).length,1);
  const t=o.events[16+(d||1)];assert.equal(fg(t).sample,2);assert.equal(fg(t).age,1);assert.equal(fg(o.events[48]).sample,1);assert.equal(fg(o.events[48]).pan,0);
 }
 {const a=make({rows:[[cell(19,0x61)],[sd(1,60,1)],[cell(19,0,60,2)]]}),o=a.render(1760);
  assert.deepEqual(plain(o.events.map(t=>t.row)),[0,0,0,0,1,1,1,2,2,2,3]);}
 {const a=make();a.render(1);assert(a.getState().voice.delayedNotes.some(d=>!d.fired));a.reset();assert.equal(a.getState().voice.delayedNotes,undefined);}
 // The packed cache keeps the last supplied field, in numeric channel order.
 // Duplicate markers still yield ONE delayed action per canonical host.
 {const raw=require('./test-it-packed-row-order-6176.cjs').packedModule([
  [129,15,60,1,63,19,0xd2,129,8,19,0xd1,129,1,64,0],
  [129,0xf0,0]],{speed:3}),a=api.createRenderer(raw,8000),o=a.render(960);
  assert.deepEqual(plain(o.events.map(t=>fg(t)?.id||0)),[0,1,1,1,2,2]);assert.equal(fg(o.events[1]).note,64);assert.equal(fg(o.events[4]).note,64);}
 // A speed change on the next actual row cannot rescue a dropped delay.
 {const a=make({speed:1,rows:[[key()],[sd(2,60,2)],[cell(1,3)],[cell(3,0)]]}),o=a.render(1280);assert(o.events.every(t=>fg(t).id===1));}
 // Pattern loops revisit real rows (new pending event); B/C controls retain
 // their existing target policies and cannot carry a pending note to a target.
 for(const flow of [[19,0xb1],[2,1],[3,0]]) {const a=make({speed:1,rows:[[key()],[sd(2,60,2),cell(...flow,null,null,null,1)]]}),o=a.render(960);assert(o.events.every(t=>!fg(t)||fg(t).sample===1));}
 // SE/S6 cycle length, exact per-cycle note retriggers, no cumulative delay.
 for(const speed of [1,3])for(const fine of [0,2,15])for(const repeats of [0,1,2])for(const d of [0,1,2,15]) {
  const row=[sd(d,60,1,64),cell(19,0x60+fine,null,null,null,1),cell(19,0xe0+repeats,null,null,null,2)],length=speed+fine;
  const a=make({speed,rows:[row]}),o=a.render(length*(repeats+1)*160);let id=0;
  for(const t of o.events){if(t.tick===(d||1))id++;assert.equal(fg(t)?.id||0,id);assert.equal(t.frames,160);}
 }
 // NNA/trigger RNG/envelopes and current Q/I/R/Y/U modulation remain live
 // up to due. Literal trigger counts then independent non-SD schedule PCM.
 for(const nna of [0,1,2,3])for(const prior of [[17,0x92],[9,0x11],[18,0xf7],[25,0xf7],[21,0x42]]) {
  const o={nna:[nna,nna],random:[17,17],swing:[57,57],pps:[8,8],vibrato:[[1,64,64,3],[1,64,64,3]],
   envelopes:[[1,'volume',[[0,64],[20,32]],1],[2,'volume',[[0,64],[20,32]],1]],rows:[[cell(...prior,60,1,63)],[sd(2,60,2,31)]]};
  const a=make(o),b=make({...o,rows:[[cell(...prior,60,1,63)],[cell(null,null)]]});
  a.render(800);b.render(800);const s=a.getState(),z=b.getState();assert.deepEqual(s.voice.rng,z.voice.rng);assert.deepEqual(s.voice.volumeSwingRng,z.voice.volumeSwingRng);assert.deepEqual(s.voice.effects.sampleVibratoRng,z.voice.effects.sampleVibratoRng);assert.deepEqual(s.mixer,z.mixer);
  const x=a.render(1),v=fg(x.events[0]),tail=x.events[0].voices.find(v=>v.id===1);assert.equal(v.id,2);assert.equal(v.age,1);assert.equal(v.envelopes.volume.position,0);assert.equal(v.volume,31);
  assert.equal(a.getState().voice.rng.draws,s.voice.rng.draws+1);assert.equal(a.getState().voice.volumeSwingRng.draws,s.voice.volumeSwingRng.draws+1);
  if(nna===0)assert(!tail||tail.ended);else {assert(!tail.foreground);assert.equal(tail.id,1);if(nna===2)assert(tail.envelopeReleased);if(nna===3)assert(tail.fading);}
 }
 for(const loop of [null,[0,8],[0,8,true]])for(const release of [254,255,253,null]) {
  const a=make({samples:[{pcm:[16,32,48,64,80,96,32,0],loop,sustain:[2,5,true]}],rows:[[key()],[sd(2,release,null,32)]]});a.render(800);const before=a.getState(),out=a.render(1),v=fg(out.events[0]);
  if(release===254)assert.equal(v,undefined);else {assert.equal(v.id,1);assert.equal(v.age,6);assert.equal(v.envelopes.volume.position,5);if(release===255)assert(v.keyReleased);if(release===253)assert(v.fading);if(release===null)assert.equal(v.volume,32);}
  assert.equal(before.voice.voices.filter(v=>v&&!v.ended).length,1);
 }
 // Delayed volume/pan with no new note must replace a retained Y temporary
 // pan at due; instrument-only/DCT/G/unproven combinations remain refused.
 {const a=make({rows:[[cell(25,0xf7,60,1,64)],[sd(2,null,null,128)]]}),b=make({rows:[[cell(25,0xf7,60,1,64)],[cell(null,null)]]});
  assert.deepEqual(a.render(800).pcm,b.render(800).pcm);assert.deepEqual(a.getState().mixer,b.getState().mixer);
  const o=a.render(1);assert.equal(fg(o.events[0]).pan256,0);assert.deepEqual(Array.from(o.pcm),[.5,0]);}
 for(const bad of [{rows:[[sd(1,60,1,193)]]},{rows:[[sd(1,null,1)]]},{dct:[1,0],nna:[1,0],rows:[[sd(1,60,1)]]}]) {const a=make(bad);assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');}
 // Pending plus live NNA: save before due by a frame frontier, reconstruct
 // in a fresh player, then compare complete continuation and cursor state.
 for(const ramp of [false,true]) {
  const o={speed:3,nna:[1,1],random:[17,13],swing:[57,57],rows:[[key()],[key(64)],[sd(2,60,2,31)],[cell(2,0)]]};
  const a=make(o,{ramp,repeat:1}),chunks=[];for(const n of [1,158,2,319,17,704])chunks.push(a.render(n).pcm);
  assert(a.getState().voice.delayedNotes.some(d=>!d.fired));assert(a.getState().voice.voices.filter(v=>v&&!v.ended).length>=2);
  const b=make(o,{ramp,repeat:1});b.render(1201);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(a.render(1000),b.render(1000));assert.deepEqual(plain(a.getState()),plain(b.getState()));
  a.reset();assert.equal(a.getState().voice.delayedNotes,undefined);const first=a.render(1201);const c=make(o,{ramp,repeat:1});c.reset();assert.deepEqual(first,c.render(1201));a.stop();a.reset();assert.deepEqual(a.render(1201).pcm,first.pcm);
 }
 return true;
}
function mutants(){
 const cases=[
 ['wrongtick','it-voice-state','Math.max(1, e.parameter & 15)','Math.max(1, e.parameter & 15) + 1'],
 ['SD0 tick0','it-voice-state','Math.max(1, e.parameter & 15)','e.parameter & 15'],
 ['eager allocation','it-voice-state',"stateDisposition: delayed ? 'note-delayed' : command",'stateDisposition: command'],
 ['premature RNG','it-voice-state','if (delayed) {','if (delayed) { randomPan(1);'],
 ['reset pending','it-voice-state','delayedNotes = new Map();','delayedNotes = delayedNotes || new Map();'],
 ['repeated dispatch','it-voice-state','!d.fired && t.tick === d.tick','t.tick >= d.tick'],
 ['nextrow leak','it-voice-state','if (t.rowStart || rowIdentity !== delayedRow) delayedNotes.clear();','if (false) delayedNotes.clear();'],
 ['SE no rearm','it-voice-state','d.fired = false;','d.fired = true;'],
 ['volume order','it-voice-state','command(d.cell, {...ctx, channel: d.cell.channel});','command({...d.cell, volume:null}, {...ctx, channel: d.cell.channel});'],
 ['premature pan','it-voice-effects','!(e.command === 19 && p >> 4 === 13) &&','true &&'],
 ['S memory','it-sequencer','sub === 13 ||','false ||'],
 ['delay as length','it-sequencer','sub === 6) {','(sub === 6 || sub === 13)) {'],
 ];
 for(const [name,file,from,to]of cases) {assert(fs.readFileSync(require.resolve('../lib/'+file),'utf8').includes(from),name+' anchor');
  assert.throws(()=>{const b=browser({[file]:[from,to]});if(name==='reset pending'||name==='nextrow leak')schedule(b.voice,false);else suite(b.renderer);},undefined,name+' must be RED');}
 console.log('PASS '+cases.length+' meaningful SD production mutants RED');
}
module.exports={moduleBytes,sd,key,event,tick,fg,schedule,suite,mutants,transportSweep};
if(require.main===module){transportSweep();const n=schedule();suite();suite(browser().renderer);mutants();console.log('PASS SD literal scheduler '+n+' ticks, PCM/lifecycle/memory/SE/S6/RNG/NNA/chunks/reset/frontiers/UMD');}
function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[sd(2,60,1,63)],[sd(1,60,1,31)],[sd(0,255)],[cell(3,0)]];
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
function literalFormat(vector,ramp=false){
 const {left,right,bits,channels}=vector.literal,out=Buffer.alloc((1920+(ramp?8:0))*4);let cursor=0,last=[0,0],tail=[0,0],since=0,vol=63;
 for(let f=320;f<1920;f++){
  if(f===640){cursor=0;since=0;tail=last;vol=31;}
  const gain=ramp?Math.min(1,(since+1)/8):1,index=Math.min(127,Math.floor(cursor+.5)),unit=bits===16?32768:128;
  last=[left[index]/unit*vol/64*.75*gain,(channels===2?right:left)[index]/unit*vol/64*.25*gain];
  for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]+(ramp?tail[c]*Math.max(0,(7-since)/8):0))*16384),f*4+c*2);
  cursor=(cursor+8363/8000)%128;since++;
 }
 if(ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]*(7-f)/8)*16384),(1920+f)*4+c*2);
 return out;
}
function formats(){for(const ramp of [false,true])for(const v of formatVectors()){
 const a=renderer.createRenderer(v.bytes,8000,{ramp}),b=renderer.createRenderer(v.baseline,8000,{ramp});const x=a.render(1920),y=b.render(1920);assert.deepEqual(x,y,v.name);assert.deepEqual(a.getState(),b.getState(),v.name);
 const actual=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((s,i)=>actual.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(actual,literalFormat(v,ramp).subarray(0,1920*4),v.name+' independent literal');
 }console.log('PASS SD '+formatVectors().length+' formats ALL literal PCM OFF/ON');}
async function publicSuite(module,ramp=0){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 const a=fixture(module),flags=ramp?0x200:0;
 function load(bytes){const p=a.alloc(bytes.length);a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xcc));return h;}
 function output(bytes){const h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));a.call('BASS_MusicFree',[h]);return pcm;}
 try{
  a.call('BASS_Init',[-1,8000,0,0,0]);
  for(const vector of formatVectors())assert.deepEqual(output(vector.bytes),literalFormat(vector,!!ramp),vector.name+' ALL submitted independent literal SD PCM');
  const bytes=moduleBytes({rows:[[key()],[sd(2,60,2,32)],[cell(3,0)]]}),h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected=Buffer.alloc((1440+(ramp?8:0))*4);let last=[0,0],tail=[0,0];
  for(let f=0;f<1440;f++){const due=f>=800,at=due?f-800:f;if(f===800)tail=last;const g=ramp?Math.min(1,(at+1)/8):1;last=due?[-.1875*g,-.0625*g]:[.375*g,.125*g];for(let c=0;c<2;c++)expected.writeInt16LE(Math.trunc(Math.fround(last[c]+(ramp?tail[c]*Math.max(0,(7-at)/8):0))*16384),f*4+c*2);}
  if(ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)expected.writeInt16LE(Math.trunc(last[c]*(7-f)/8*16384),(1440+f)*4+c*2);
  assert.deepEqual(pcm,expected,'preceding foreground and delayed default/volume ALL literal/C00/tail');
  const off=moduleBytes({rows:[[key()],[key(60,2,32)],[cell(3,0)]]});assert.notDeepEqual(pcm,output(off));
  const path=a.alloc(64);a.put(path,Buffer.from('C:\\delay.it\0'));a.vfs.files.set('c:\\delay.it',{data:Buffer.from(bytes),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);a.vfs.files.get('c:\\delay.it').data.fill(0xcc);const fn=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(fn).map(r=>r.pcm)),pcm);a.call('BASS_MusicFree',[fh]);
  const rn=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r=>r.pcm)),pcm);a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_MusicFree',[h]);
  // The actual public queue starts with4096 frames. At speed13, two prior
  // NNA keys consume4160 frames; add a short S6-adjusted first row instead
  // so frontier4096 lies after live NNA and BEFORE SDf's due tick.
  const song={speed:9,nna:[1,1],random:[17,13],swing:[57,57],rows:[[key()],[key(64)],[sd(15,60,2,31),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]};
  const l=load(moduleBytes(song));a.call('BASS_ChannelPlay',[l,1]);let s=player.inspect(a.music().records.get(l));assert(s.voice.delayedNotes.some(d=>!d.fired));assert(s.voice.voices.filter(v=>v&&!v.ended).length>=2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,at=a.records.length;a.tick(400);const continuation=a.records.slice(at).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
  await registry.restore(snap);a.ms=saved;const st=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(st).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);
  s=player.inspect(a.music().records.get(l));assert(s.voice.voices.some(v=>v&&v.id===3));a.call('BASS_ChannelStop',[l]);assert.equal(a.music().records.get(l).frame,0);assert.equal(player.inspect(a.music().records.get(l)).voice.delayedNotes,undefined);const rec=a.music().records.get(l);a.call('BASS_MusicFree',[l]);assert.equal(rec.bytes,null);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS checkedPE public SD ALLliteral22formats/OFF/private-memory/file/C00/drain/restart/pending+liveNNA snapshot/stopfree ramp='+ramp);
}
Object.assign(module.exports,{formatVectors,literalFormat,formats,publicSuite});
if(require.main===module)formats();
