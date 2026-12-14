'use strict';
// Authored synthetic modules; independent literal ticks and PCM, no retained-run reads.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const renderer=require('../lib/it-renderer'),voice=require('../lib/it-voice-state'),transport=require('../lib/it-sequencer');
const {key,event,tick,fg}=require('./test-it-note-delay-6184.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
const sc=(d,n=null,i=null,v=null,ch=0)=>cell(19,0xc0+d,n,i,v,ch);
function moduleBytes(o={}){return base({speed:3,c5:[8000,8000],channelPan:16,samples:[{pcm:[64,64,64,64]},{pcm:[-64,-64,-64,-64]}],rows:[[sc(2,60,1,63)]],...o});}
function schedule(api=voice,full=true){
 const f=decode(moduleBytes());let count=0;
 for(const speed of full?Array.from({length:255},(_,i)=>i+1):[1,2,3,6,16,255])for(let d=0;d<16;d++)for(const note of [60,254,255,253,null]){
  const ch=(speed+d)%64,a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});
  a.advance([tick(0,0,[event(key(60,1,63,ch))])]);
  const due=d||1,expectedID=note===60?2:1,live=note!==254;
  for(let t=0;t<Math.min(speed,17);t++){
   const o=a.advance([tick(1,t,t===0?[event(sc(d,note,note===60?2:null,31,ch))]:[])]).outputs[0];
   const s=a.getState(),v=fg(o,ch),cut=live&&t>=due;
   if(live&&!cut){assert(v);assert.equal(v.id,expectedID);assert.equal(v.volume,31);assert.equal(v.envelopes.volume.position,note===60?t:t+1);if(note===255)assert(v.keyReleased);if(note===253)assert(v.fading);}
   else assert.equal(v,undefined);
   if(cut){const ended=o.voices.find(v=>v.id===expectedID);assert(ended.ended);assert.equal(ended.endReason,'note-cut-effect');assert.equal(ended.volume,31);assert.equal(ended.age,note===60?due:due+1);assert.equal(ended.foreground,false);assert.equal(s.channels[ch].foreground,null);}
   assert.equal(s.noteCuts[0].counter,live?(t<due?(d-t)&255:d===0?255:0):d);
   assert.equal(s.channels[ch].noteVolume,note===254?63:31);
   assert.equal(s.rng.draws,0);assert.equal(s.volumeSwingRng.draws,0);assert.equal(s.effects.sampleVibratoRng.draws,0);count++;
  }
  a.advance([tick(2,0)]);assert.equal(a.getState().noteCuts,undefined);a.advance([tick(2,due)]);assert.equal(a.getState().noteCuts,undefined);
  a.reset();assert.equal(a.getState().noteCuts,undefined);
 }
 {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(sc(2,60,1))])]);assert(a.getState().noteCuts);a.reset();assert.equal(a.getState().noteCuts,undefined);}
 // Empty hosts neither decrement nor create notes. Applied/muted masks are independent.
 for(let ch=0;ch<64;ch++)for(let d=0;d<16;d++)for(const applied of [true,false]){
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4}),e=event(sc(d,null,null,31,ch));e.applied=applied;e.muted=true;
  a.advance([tick(0,0,[e])]);a.advance([tick(0,1)]);assert(a.getState().voices.every(v=>v===null));assert.equal(a.getState().noteCuts?.[0].counter,applied?d:undefined);
 }
 // SE reinitializes the nibble but cannot resurrect a cut voice. A short
 // cycle restarts the counter; it must not accumulate toward a later cut.
 for(const d of [0,1,2,15])for(const length of [1,2,3,16]){
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});let live=true;
  for(let cycle=0;cycle<3;cycle++)for(let t=0;t<length;t++){
   const o=a.advance([tick(0,t,!cycle&&!t?[event(sc(d,60,1,31))]:[],cycle)]).outputs[0];
   if(t===(d||1))live=false;assert.equal(!!fg(o),live);assert.equal(a.getState().serial,undefined);
   assert.equal(a.getState().noteCuts[0].counter,live?(d-t)&255:t===0?d:((d||1)<length&&cycle===0?(d===0?255:0):d));
  }
 }
 // Whole-row refusal before host memory, RNG, pending SD, NNA or defaults.
 for(const bad of [sc(1,60,1,193,1),sc(1,null,1,null,1),sc(1,255,1,null,1),cell(19,0x71,60,1,null,1),cell(19,0xf0,60,1,null,1)]){
  const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4}),before=a.getState();
  assert.throws(()=>a.advance([tick(0,0,[event(sc(2,60,1)),event(bad)])]),e=>e.code==='UNSUPPORTED');const after=a.getState();after.status=before.status;assert.deepEqual(plain(after),plain(before));
 }
 {const a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(sc(2,60,1))])]);const before=a.getState();assert.equal(a.advance([tick(0,1)],{maxWork:0}).consumed,0);assert.deepEqual(a.getState(),before);}
 return count;
}
function transportSweep(){let count=0;
 for(let d=0;d<16;d++){const f=decode(moduleBytes({rows:[[sc(d,60,1)]]}));for(let speed=1;speed<=255;speed++){
  f.header.initialSpeed=speed;const a=transport.createSequencer(f.header,f.patterns,{sampleRate:8000}),events=a.advance({maxTicks:speed+1}).events;
  assert.equal(events[speed].row,1);for(let t=0;t<speed;t++){assert.equal(events[t].row,0);assert.equal(events[t].tick,t);assert.equal(events[t].startFrame,t*160);count++;}
 }}return count;}
function suite(api=renderer){
 const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 for(const d of [0,1,2,3,15])for(const speed of [1,2,3,6,16])for(const ramp of [false,true])for(const flags of [5,13,21,29]){
  const a=make({flags,speed,rows:[[sc(d,60,1,64)]]},{ramp}),out=a.render(speed*160),due=(d||1)*160;
  for(let f=0;f<speed*160;f++){
   const g=f<due?(ramp?Math.min(1,(f+1)/8):1):ramp?Math.max(0,(7-(f-due))/8):0;
   assert.equal(out.pcm[f*2],Math.fround(.375*g));assert.equal(out.pcm[f*2+1],Math.fround(.125*g));
  }
  assert.equal(out.ended.length,due<speed*160?1:0);if(out.ended.length)assert.equal(out.ended[0].frame,due);
 }
 // Base volume is preserved across the musical cut, and a later G note
 // starts a fresh incarnation rather than targeting a silent old cursor.
 {const a=make({speed:3,rows:[[sc(1,60,1,17)],[cell(7,4,67)]]}),o=a.render(640);assert.equal(fg(o.events[1]),undefined);assert.equal(fg(o.events[3]).id,2);assert.equal(fg(o.events[3]).volume,17);assert.equal(fg(o.events[3]).mappedNote,67);assert.equal(fg(o.events[3]).envelopes.volume.position,0);}
 // S00 whole byte recall, literal SC0, other-family overwrite, speed1 drop.
 for(const d of [0,1,2,15]){
  const a=make({speed:16,rows:[[sc(d,60,1,63)],[cell(19,0,60,2,31)],[cell(19,0x80)],[cell(19,0,60,1,64)]]}),o=a.render(10240);
  assert.equal(fg(o.events[16]).sample,2);assert.equal(fg(o.events[16+(d||1)]),undefined);assert.equal(fg(o.events[48]).sample,1);assert.equal(fg(o.events[48]).pan,0);
 }
 {const a=make({speed:1,rows:[[sc(2,60,1)],[cell(1,3)],[cell(3,0)]]}),o=a.render(960);assert(o.events.every(t=>fg(t)?.id===1));}
 {const a=make({rows:[[cell(19,0x61)],[sc(1,60,1)],[cell(19,0,60,2)]]}),o=a.render(1760);assert.deepEqual(plain(o.events.map(t=>t.row)),[0,0,0,0,1,1,1,2,2,2,3]);}
 // An actual new row, including a transport destination, cancels the cut.
 for(const flow of [[19,0xb1],[2,1],[3,0]]){const a=make({speed:1,rows:[[sc(2,60,1),cell(...flow,null,null,null,1)]]}),o=a.render(960);assert(o.events.every(t=>fg(t)?.id===1||flow[0]===19));}
 for(const speed of [1,3])for(const fine of [0,2,15])for(const repeats of [0,1,2])for(const d of [0,1,2,15]){
  const length=speed+fine,a=make({speed,rows:[[sc(d,60,1),cell(19,0x60+fine,null,null,null,1),cell(19,0xe0+repeats,null,null,null,2)]]}),o=a.render(length*(repeats+1)*160);let live=true;
  for(const t of o.events){if(t.tick===(d||1))live=false;assert.equal(!!fg(t),live);assert.equal(t.frames,160);assert.equal(t.voices[0].id,1);}
  assert.equal(o.ended.length,(d||1)<length?1:0);
 }
 // Old NNA tails keep oscillator, envelope, cursor, base pan/volume and RNG.
 for(const nna of [0,1,2,3])for(const prior of [[17,0x92],[9,0x11],[18,0xf7],[25,0xf7],[21,0x42]]){
  const o={nna:[nna,nna],random:[17,17],swing:[57,57],pps:[8,8],vibrato:[[1,64,64,3],[1,64,64,3]],envelopes:[[1,'volume',[[0,64],[20,32]],1],[2,'volume',[[0,64],[20,32]],1]],rows:[[cell(...prior,60,1,63)],[sc(2,64,2,31)]]};
  const a=make(o),b=make({...o,rows:[[cell(...prior,60,1,63)],[key(64,2,31)]]});
  assert.deepEqual(a.render(800).pcm,b.render(800).pcm);assert.deepEqual(a.getState().mixer,b.getState().mixer);
  const x=a.render(160),y=b.render(160),s=a.getState(),z=b.getState();assert.equal(fg(x.events[0]),undefined);assert.equal(s.voice.rng.draws,z.voice.rng.draws);assert.deepEqual(s.voice.volumeSwingRng,z.voice.volumeSwingRng);assert.equal(s.voice.effects.sampleVibratoRng.draws,z.voice.effects.sampleVibratoRng.draws-1);
  const tail=x.events[0].voices.find(v=>v.id===1),control=y.events[0].voices.find(v=>v.id===1);assert.deepEqual(tail,control);if(nna)assert.deepEqual(s.mixer.voices.find(v=>v&&v.id===1),z.mixer.voices.find(v=>v&&v.id===1));
 }
 // Normal/sustain/bidirectional/released/physical-ended samples, SC twice.
 for(const loop of [null,[0,8],[0,8,true]])for(const release of [255,253,null])for(const ramp of [false,true]){
  const a=make({samples:[{pcm:[16,32,48,64,80,96,32,0],loop,sustain:[2,5,true]}],rows:[[key()],[sc(2,release)],[sc(1)]]},{ramp});const o=a.render(1440);assert.equal(fg(o.events[5]),undefined);assert(o.ended.filter(e=>e.id===1).length===1);assert(a.getState().mixer.voices.every(v=>!v));
 }
 // Physical sample end freezes, rather than decrementing, a host counter.
 {const a=make({samples:[{pcm:[16,32],loop:null}],rows:[[sc(2,60,1)]]});a.render(480);assert.equal(a.getState().voice.noteCuts[0].counter,2);}
 // Muted/applied and duplicate cached fields retain existing6176 policy.
 {const raw=require('./test-it-packed-row-order-6176.cjs').packedModule([[129,15,60,1,63,19,0xc2,129,8,19,0xc1,129,1,64,0]],{speed:3}),a=api.createRenderer(raw,8000),o=a.render(480);assert.equal(fg(o.events[0]).note,64);assert.equal(fg(o.events[1]),undefined);assert.equal(o.ended.length,1);}
 // Pending SC coexists with SD/Q on independent channels; a new row cancels
 // the old SD contract normally and a later Q cannot revive a cut voice.
 {const a=make({rows:[[sc(2,60,1),cell(19,0xd1,64,2,31,1),cell(17,0x92,67,1,31,2)],[cell(17,0x92)]]}),o=a.render(960);assert.equal(fg(o.events[0],1),undefined);assert(fg(o.events[1],1));assert.equal(fg(o.events[2],0),undefined);assert(fg(o.events[2],2));assert.equal(fg(o.events[3],0),undefined);assert.equal(a.getState().voice.delayedNotes,undefined);}
 for(const bad of [{rows:[[sc(1,60,1,193)]]},{rows:[[sc(1,null,1)]]},{dct:[1,0],nna:[1,0],rows:[[sc(1,60,1)]]}]){const a=make(bad);assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');}
 // Saved frame frontiers before due with live NNA: chunk/replay/reset/repeat.
 for(const ramp of [false,true])for(const frontier of [961,1119,1120,1201,1279]){
  const o={speed:3,nna:[1,1],random:[17,13],swing:[57,57],rows:[[key()],[key(64)],[sc(2,60,2,31)],[cell(2,0)]]},a=make(o,{ramp,repeat:1}),b=make(o,{ramp,repeat:1});
  a.render(1);a.render(frontier-1);b.render(frontier);assert(a.getState().voice.noteCuts);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(a.render(1000),b.render(1000));assert.deepEqual(a.getState(),b.getState());a.reset();assert.equal(a.getState().voice.noteCuts,undefined);const fresh=make(o,{ramp,repeat:1});fresh.reset();assert.deepEqual(a.render(frontier),fresh.render(frontier));a.stop();a.reset();assert.deepEqual(a.render(frontier).pcm,make(o,{ramp,repeat:1}).render(frontier).pcm);
 }
 return true;
}
function mutants(){const cases=[
 ['wrongtick','const cutting =','const cutting ='], // replaced below with an actual counter mutant
 ['eagercut','if (t.tick !== 0) for (const [channel, d] of noteCuts)','if (true) for (const [channel, d] of noteCuts)'],
 ['allvoices',"end(v, 'note-cut-effect');","for (const other of s.voices) if (other) end(other, 'note-cut-effect');"],
 ['volumeonly',"end(v, 'note-cut-effect'); v.foreground = false; c.foreground = null;",'v.volume = 0;'],
 ['noteoff',"end(v, 'note-cut-effect'); v.foreground = false; c.foreground = null;",'off(v, true);'],
 ['repeateddispatch','if (!v || v.ended) continue;','if (!v || v.ended) { d.counter = (d.counter - 1) & 255; continue; }'],
 ['nextrowleak','if (t.rowStart || rowIdentity !== delayedRow) noteCuts.clear();','if (false) noteCuts.clear();'],
 ['SEaccumulate','d.counter = d.initial;','d.counter = d.counter;'],
 ['pendingcancel','noteCuts = new Map();','noteCuts = noteCuts || new Map();'],
 ['basevolume',"end(v, 'note-cut-effect');","c.noteVolume = 0; end(v, 'note-cut-effect');"],
 ['rowlength','sub === 6) {','(sub === 6 || sub === 12)) {','it-sequencer'],
 ['memory','sub === 12 || sub === 13','false || sub === 13','it-sequencer'],
 ['ramptail','const active = a.outputs[0].voices.filter(v => !v.ended)','const active = a.outputs[0].voices.filter(v => true)','it-renderer'],
 ];cases[0]=['wrongtick','d.counter = (d.counter - 1) & 255;','d.counter = (d.counter - 2) & 255;'];
 for(const [name,from,to,file='it-voice-state']of cases){assert(fs.readFileSync(require.resolve('../lib/'+file),'utf8').includes(from),name+' anchor');assert.throws(()=>{const b=browser({[file]:[from,to]});if(['repeateddispatch','SEaccumulate','pendingcancel'].includes(name))schedule(b.voice,false);else suite(b.renderer);},undefined,name+' must be RED');}
 console.log('PASS '+cases.length+' meaningful SC mutants RED');}
module.exports={moduleBytes,sc,key,event,tick,fg,schedule,suite,transportSweep,mutants};
if(require.main===module){console.log('PASS SC transport '+transportSweep()+' ticks');console.log('PASS SC schedule '+schedule()+' ticks');suite();suite(browser().renderer);mutants();console.log('PASS SC literal ticks/PCM/lifecycle/NNA/RNG/chunk/reset/SE/S6/UMD');}

function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[sc(2,60,1,63)],[sc(1,60,1,31)],[sc(0,60,1,63)],[cell(3,0)]];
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
 const {left,right,bits,channels}=vector.literal,out=Buffer.alloc((1920+(ramp?8:0))*4);
 const notes=[[0,320,63],[480,640,31],[960,1120,63]],unit=bits===16?32768:128;
 for(const [start,end,vol]of notes){let cursor=0,last=[0,0];
  for(let f=start;f<end;f++){const age=f-start,g=ramp?Math.min(1,(age+1)/8):1,index=Math.min(127,Math.floor(cursor+.5));last=[left[index]/unit*vol/64*.75*g,(channels===2?right:left)[index]/unit*vol/64*.25*g];for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c])*16384),f*4+c*2);cursor=(cursor+8363/8000)%128;}
  if(ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]*(7-f)/8)*16384),(end+f)*4+c*2);
 }return out;
}
function formats(){for(const ramp of [false,true])for(const v of formatVectors()){
 const a=renderer.createRenderer(v.bytes,8000,{ramp}),b=renderer.createRenderer(v.baseline,8000,{ramp}),x=a.render(1920),y=b.render(1920);assert.deepEqual(x,y,v.name);assert.deepEqual(a.getState(),b.getState(),v.name);
 const actual=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((s,i)=>actual.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(actual,literalFormat(v,ramp).subarray(0,1920*4),v.name+' independent literal');
 }console.log('PASS SC '+formatVectors().length+' formats ALL literal PCM OFF/ON');}
async function publicSuite(module,ramp=0){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 const a=fixture(module),flags=ramp?0x200:0;
 function load(bytes){const p=a.alloc(bytes.length);a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xcc));return h;}
 function output(bytes){const h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));a.call('BASS_MusicFree',[h]);return pcm;}
 try{
  a.call('BASS_Init',[-1,8000,0,0,0]);
  for(const vector of formatVectors())assert.deepEqual(output(vector.bytes),literalFormat(vector,!!ramp),vector.name+' ALL submitted independent literal SC PCM');
  const bytes=moduleBytes({nna:[1,1],rows:[[key()],[sc(2,60,2,32)],[cell(3,0)]]}),h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected=Buffer.alloc((1440+(ramp?8:0))*4);
  for(let f=0;f<expected.length/4;f++)for(let c=0;c<2;c++){
   const base=c===0?.375:.125,lead=f<1440?base*(ramp?Math.min(1,(f+1)/8):1):ramp?base*(7-(f-1440))/8:0;
   const age=f-480,cut=f-800,front=age<0?0:cut<0?-base/2*(ramp?Math.min(1,(age+1)/8):1):ramp?-base/2*Math.max(0,(7-cut)/8):0;
   expected.writeInt16LE(Math.trunc(Math.fround(lead+front)*16384),f*4+c*2);
  }
  assert.deepEqual(pcm,expected,'NNA foreground SC cut and old tail ALL literal/C00/drain');assert.notDeepEqual(pcm,output(moduleBytes({nna:[1,1],rows:[[key()],[key(60,2,32)],[cell(3,0)]]})));
  const path=a.alloc(64);a.put(path,Buffer.from('C:\\cut.it\0'));a.vfs.files.set('c:\\cut.it',{data:Buffer.from(bytes),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);a.vfs.files.get('c:\\cut.it').data.fill(0xcc);const fn=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(fn).map(r=>r.pcm)),pcm);a.call('BASS_MusicFree',[fh]);
  const rn=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r=>r.pcm)),pcm);a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_MusicFree',[h]);
  // Public4096 frontier is in row2 BEFORE SCf at5280 with live old NNA.
  const song={speed:9,nna:[1,1],random:[17,13],swing:[57,57],rows:[[key()],[key(64)],[sc(15,60,2,31),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]};
  const l=load(moduleBytes(song));a.call('BASS_ChannelPlay',[l,1]);let s=player.inspect(a.music().records.get(l));assert(s.voice.noteCuts.some(d=>d.counter>0));assert(s.voice.voices.filter(v=>v&&!v.ended).length>=3);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,at=a.records.length;a.tick(400);const continuation=a.records.slice(at).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
  await registry.restore(snap);a.ms=saved;const st=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(st).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);
  s=player.inspect(a.music().records.get(l));assert(s.voice.voices.some(v=>v&&v.id===3&&v.ended));assert(s.voice.voices.some(v=>v&&v.id===1&&!v.ended));a.call('BASS_ChannelStop',[l]);assert.equal(a.music().records.get(l).frame,0);assert.equal(player.inspect(a.music().records.get(l)).voice.noteCuts,undefined);const rec=a.music().records.get(l);a.call('BASS_MusicFree',[l]);assert.equal(rec.bytes,null);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS checkedPE SC ALLliteral22formats/NNA/OFF/private-memory/file/C00/drain/restart/pending+liveNNA snapshot/stopfree ramp='+ramp);
}
Object.assign(module.exports,{formatVectors,literalFormat,formats,publicSuite});
if(require.main===module)formats();
