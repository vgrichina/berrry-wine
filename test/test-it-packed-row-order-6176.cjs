'use strict';
// Primary cache contract, not an it2play encounter-order or whole-player oracle.
// Literal authored IT bytes; no retained-run dependency or original game data.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const decoder=require('../lib/it-pattern-decoder'),seq=require('../lib/it-sequencer');
const instruments=require('../lib/it-instrument-decoder'),renderer=require('../lib/it-renderer');
const base=require('./test-it-delay-ordering-6156.cjs').moduleBytes;
const plain=x=>JSON.parse(JSON.stringify(x));
function packedModule(rows,options={}){
 const raw=base({...options,rows:[]}),h=instruments.loadITInstrumentTable(raw);
 const payload=Buffer.from([...rows.flat(),...Array(32-rows.length).fill(0)]),head=Buffer.alloc(8);
 head.writeUInt16LE(payload.length);head.writeUInt16LE(32,2);
 const out=Buffer.concat([raw,head,payload]);
 out.writeUInt32LE(raw.length,192+out.readUInt16LE(32)+4*(h.instrumentCount+h.sampleCount));
 return out;
}
function permutations(xs){return xs.length?xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>j!==i)).map(p=>[x,...p])):[[]];}
const orderRecords=[[140,8,1,2],[130,8,1,7],[170,8,20,200],[192,8,20,100]];
function make(raw,apis={decoder,seq}){return apis.seq.createSequencer(instruments.loadITInstrumentTable(raw),apis.decoder.loadITPatternTable(raw),{sampleRate:8000});}
function read(raw,n=12,apis){return make(raw,apis).advance({maxTicks:n}).events;}
function cacheSuite(apis={decoder,seq}){
 let count=0;
 for(const records of permutations(orderRecords)){
  const raw=packedModule([[...records.flat(),0],[129,8,3,0,0]],{speed:3});
  assert.deepEqual(plain(apis.decoder.loadITPatternTable(raw).patterns[0].rows[0].map(x=>x.channel)),[1,11,41,63]);
  const e=read(raw,5,apis);assert.deepEqual(plain(e[0].commands.map(x=>x.channel)),[1,11,41,63]);
  assert.deepEqual([e[0].speed,e[0].tempo,e[0].frames],[2,100,200]);
  assert.deepEqual(plain(e.map(x=>[x.row,x.tick,x.startFrame,x.endFrame])),[[0,0,0,200],[0,1,200,400],[1,0,400,600],[1,1,600,800]]);count++;
 }
 // Duplicate markers overwrite supplied fields only, including explicit zero.
 // Mask persists across rows; command/note/instrument reuse are channel-local.
 const rows=[
  [170,15,60,1,32,1,3,130,8,20,125,170,8,1,2,170,1,67,0],
  [170,0x90,0], // last note and last command A02 reused together
  [42,0],       // previous mask reused without a mask byte
  [170,0x22,2,170,0x88,22,64,0], // literal before reuse, last V40
  [170,0,0], // no-op marker creates no row cell
  [129,8,3,0,0]
 ];
 const raw=packedModule(rows,{speed:1}),p=apis.decoder.loadITPatternTable(raw),r=p.patterns[0].rows;
 assert.deepEqual(plain(r.slice(0,5).map(x=>x.map(e=>[e.channel,e.note,e.instrument,e.volume,e.command,e.parameter]))),[
 [[1,null,null,null,20,125],[41,67,1,32,1,2]],[[41,67,null,null,1,2]],[[41,67,null,null,1,2]],[[41,null,2,null,22,64]],[]]);
 const events=read(raw,12,apis);assert.equal(events[0].commands.length,2);assert.equal(events[0].speed,2);assert.equal(events[0].commands[1].note,67);
 // Reuse reads last *field*, not the last merged cell. Omitted note is absent.
 assert.equal(r[3][0].note,null);assert.equal(r[3][0].parameter,64);assert.equal(r[4].length,0);
 const s=make(raw,apis),before=plain(s.getState());assert.equal(s.advance({maxCommands:1,maxTicks:1}).yieldReason,'command-budget');assert.deepEqual(plain(s.getState()),before);
 count+=6;
 // End marker consumes only one row; all 64 logical channels remain distinct.
 const all=packedModule([[...Array.from({length:64},(_,i)=>[128+i+1,8,1,i+1]).reverse().flat(),0]]);
 assert.equal(apis.decoder.loadITPatternTable(all).patterns[0].rows[0].length,64);assert.equal(read(all,1,apis)[0].speed,64);
 // Literal first numeric SE wins, even when it is the last packed record.
 for(const records of permutations([[170,8,19,0xe2],[130,8,19,0xe0],[192,8,19,0x62],[140,8,3,0]])){
  const e=read(packedModule([[...records.flat(),0]],{speed:1}),10,apis);
  assert.equal(e.length,3);assert(e.every(t=>t.row===0&&t.rowCycle===0));assert.equal(e[0].speed,1);assert.equal(e.at(-1).endFrame,480);count++;
 }
 // Last duplicate SE wins within its cached channel BEFORE first channel wins.
 for(const [a,b]of [[0xe0,0xe2],[0xe2,0xe0]]){
  const e=read(packedModule([[170,8,19,a,130,8,19,0xef,170,8,19,b,192,8,19,0x62,140,8,3,0,0]],{speed:1}),60,apis);
  // ch1 SEF precedes ch41, so delay is always 15: 3 * 16 ticks.
  assert.equal(e.length,48);assert.equal(e.at(-1).endFrame,7680);
 }
 for(const [a,b,ticks]of [[0xe0,0xe2,9],[0xe2,0xe0,3]]){
  const e=read(packedModule([[130,8,19,a,170,8,19,0xef,130,8,19,b,192,8,19,0x62,140,8,3,0,0]],{speed:1}),60,apis);
  assert.equal(e.length,ticks);assert.equal(e.at(-1).endFrame,ticks*160);
 }
 return count;
}
function boundarySuite(d=decoder){
 const ok=Uint8Array.from([170,15,60,1,32,1,2,170,240,0,...Array(31).fill(0)]);
 const before=Buffer.from(ok);d.decodePackedPattern(ok,32);assert.deepEqual(Buffer.from(ok),before);
 for(let n=0;n<ok.length;n++)assert.throws(()=>d.decodePackedPattern(ok.subarray(0,n),32),e=>['TRUNCATED','UNSUPPORTED'].includes(e.code));
 for(const mask of [16,32,64,128])assert.throws(()=>d.decodePackedPattern(Uint8Array.from([129,mask,0,...Array(31).fill(0)]),32),e=>e.code==='UNSUPPORTED');
 for(const cap of ['maxWork','maxRows','maxPackedBytes','maxEvents'])assert.throws(()=>d.decodePackedPattern(ok,32,{[cap]:0}),e=>e.code==='LIMIT');
 assert.throws(()=>d.decodePackedPattern(Uint8Array.from([...ok,0]),32),e=>e.code==='INVALID');
 const empty=d.decodePackedPattern(new Uint8Array(32),32);assert.equal(empty.eventCount,0);assert.equal(empty.work,64);
 const keys=['rowCount','rows','packedBytes','endOffset','work','eventCount'];assert.deepEqual(Object.keys(empty),keys);
}
function transportSuite(apis={decoder,seq}){
 for(const [command,key,values]of [[2,'jump',[3,1,2]],[3,'breakRow',[17,7,9]],[20,'tempo',[200,100,125]],[1,'speed',[7,2,3]]]){
  const cells=[[170,8,command,values[0]],[130,8,command,values[1]],[192,8,command,values[2]]];
  for(const records of permutations(cells)){
   const s=make(packedModule([[...records.flat(),0]],{speed:1}),apis);s.advance({maxTicks:1});assert.equal(s.getState()[key],values[2]);
  }
 }
 // Only the final field supplied on the cached channel seeds playback S00.
 const s=make(packedModule([[170,8,19,0x6f,170,8,19,0x80,0],[170,8,19,0,0],[170,8,19,0xb2,170,8,19,0xb0,0],[170,8,19,0,0],[129,8,3,0,0]],{speed:1}),apis);
 const e=s.advance({maxTicks:8}).events;assert.deepEqual(plain(e.map(t=>[t.row,t.tick,t.startFrame])),[[0,0,0],[1,0,160],[2,0,320],[3,0,480],[4,0,640]]);assert.equal(s.getState().loops[41].count,0);
 // SE repeats never re-emit cached notes; S6 and deferred C keep 6156 policy.
 const q=make(packedModule([[192,8,19,0x62,170,8,19,0xe2,140,8,3,0,130,7,60,1,32,0]],{speed:1}),apis),o=q.advance({maxTicks:20}).events;
 assert.equal(o.length,9);assert.equal(o[0].commands.length,4);assert(o.slice(1).every(t=>!t.rowStart&&!t.commands.length));assert.equal(o.at(-1).endFrame,1440);
}
const constant=Int8Array.from({length:1024},()=>64);
function literalPCM(ramp=false,ticks=3){return require('./test-it-delay-ordering-6156.cjs').literalPCM(ramp,ticks,constant);}
function signalModule(reverse=false){
 // Duplicate note A then B must yield ONE incarnation at note60, not two NNA
 // allocations. Final SE0 at ch1 wins before SEF at ch41, irrespective of stream.
 const controls=[[170,8,19,0xef],[130,8,19,0xe0],[192,8,19,0x62],[140,8,3,0]];
 const records=reverse?controls.slice().reverse():controls;
 return packedModule([[129,7,67,1,32,129,1,60,...records.flat(),0]],{speed:1,nna:[1,1],samples:[{pcm:constant},{pcm:constant}]});
}
function signalSuite(api=renderer){
 for(const reverse of [false,true])for(const ramp of [false,true]){
  const raw=signalModule(reverse),r=api.createRenderer(raw,8000,{ramp}),x=r.render(481+(ramp?8:0));
  assert.equal(x.musicFrames,480+(ramp?8:0));assert.deepEqual(plain(x.events.map(t=>[t.row,t.tick,t.rowCycle,t.startFrame,t.endFrame])),[[0,0,0,0,160],[0,1,0,160,320],[0,2,0,320,480]]);
  assert(x.events.every(t=>t.voices.length===1&&t.voices[0].id===1&&t.voices[0].note===60));
  const b=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((v,i)=>b.writeInt16LE(Math.trunc(v*16384),i*2));
  assert.deepEqual(b.subarray(0,literalPCM(ramp).length),literalPCM(ramp));
  r.reset();assert.deepEqual(Buffer.from(r.render(481+(ramp?8:0)).pcm.buffer),Buffer.from(x.pcm.buffer));r.dispose();
  const q=api.createRenderer(raw,8000,{ramp}),parts=[],events=[];for(const n of [0,1,159,79,241,1,...(ramp?[8]:[])]){const o=q.render(n);parts.push(Buffer.from(o.pcm.buffer));events.push(...o.events);}
  assert.deepEqual(Buffer.concat(parts),Buffer.from(x.pcm.buffer));assert.deepEqual(plain(events),plain(x.events));q.stop();q.reset();assert.deepEqual(Buffer.from(q.render(481+(ramp?8:0)).pcm.buffer),Buffer.from(x.pcm.buffer));q.dispose();
 }
}
function voicesSuite(api=renderer,effects=[9,18,21,25]){
 let cases=0;
 // Cache equivalence, including overwritten notes: one initialization per
 // final channel, numeric IDs/RNG draws, and the unchanged voice/effects phases.
 for(const effect of effects)for(const nna of [0,1,2,3])for(const ramp of [false,true]){
  const records=[[170,15,60,1,32,effect,0x42],[130,15,67,2,48,22,96],[140,15,72,1,16,23,1]];
  const second=[192,8,19,0x62,170,15,67,1,32,effect,0,130,15,60,2,48,19,0xe1,140,15,60,1,16,23,0,0];
  const options={speed:2,nna:[nna,nna],random:[13,13],swing:[25,50],pps:[8,-8],vibrato:[[1,64,64,3],[2,32,63,0]]};
  const sorted=records.slice().sort((a,b)=>a[0]-b[0]);
  const left=packedModule([[...records.flat(),0],second,[129,8,3,0,0]],options);
  // The earlier duplicate must have no allocation, NNA, memory, or RNG effect.
  const right=packedModule([[170,15,72,2,64,22,16,...sorted.flat(),0],second,[129,8,3,0,0]],options);
  const a=api.createRenderer(left,8000,{ramp}),b=api.createRenderer(right,8000,{ramp});
  for(const n of [1,159,321,800]){
   const x=a.render(n),y=b.render(n);assert.deepEqual(plain(x),plain(y));assert.deepEqual(plain(a.getState()),plain(b.getState()));
   if(n===1){assert.deepEqual(plain(x.events[0].voices.map(v=>[v.id,v.channel,v.note])),[[1,1,67],[2,11,72],[3,41,60]]);assert.equal(a.getState().voice.rng.draws,3);assert.equal(a.getState().voice.volumeSwingRng.draws,3);}
  }
  a.dispose();b.dispose();cases++;
 }
 return cases;
}
function liveModule(){return packedModule([
 [170,7,60,1,32,130,7,67,2,16,0],
 [170,7,67,1,32,130,7,60,2,16,191,8,19,0x6f,192,8,19,0xef,140,8,3,0,0]
 ],{speed:1,nna:[1,1],random:[13,13],swing:[25,50]});}
function playerSuite(){
 const p=require('../lib/it-bass-player'),raw=liveModule();let cases=0;
 for(const flags of [0,0x200])for(const frontier of [0,1,79,159,160,319,320,480,800,1023,2048]){
  const a=p.create(raw,8000,flags);for(let n=frontier;n;){const k=Math.min(n,2048);p.pull(a,k);n-=k;}
  const b={...a,bytes:new Uint8Array(a.bytes)};assert.deepEqual(p.inspect(a),p.inspect(b));assert.deepEqual(Buffer.from(p.pull(a,513)),Buffer.from(p.pull(b,513)));assert.deepEqual(p.inspect(a),p.inspect(b));
  p.reset(a);const c=p.create(raw,8000,flags);assert.deepEqual(Buffer.from(p.pull(a,1024)),Buffer.from(p.pull(c,1024)));for(const v of [a,b,c])p.dispose(v);cases++;
 }return cases;
}
function mutants(){
 const src=fs.readFileSync(require.resolve('../lib/it-pattern-decoder'),'utf8');
 const changes=[['encounter sort removal','.sort((a, b) => a.channel - b.channel)',''],['first duplicate wins','if (values[0] !== null) { event.note','if (values[0] !== null && event.note === null) { event.note'],['drop duplicate field writes','// Multiple markers for one row/channel update that cell in stream order.','if (event.command !== null) continue;'],['mask memory reset','const mask = masks[channel],','masks[channel] = marker & 128 ? masks[channel] : 0; const mask = masks[channel],'],['command reuse omission','values[field] = last[channel][field];','values[field] = field === 3 ? null : last[channel][field];'],['field memory corruption','last[channel][field] = value;','last[channel][field] = field === 0 ? 0 : value;']];
 for(const [name,from,to]of changes){assert(src.includes(from),name);const ctx={Uint8Array,DataView,SharedArrayBuffer};vm.runInNewContext(src.replace(from,to),ctx);assert.throws(()=>cacheSuite({decoder:ctx.ITPatternDecoder,seq}),undefined,name+' RED');}
 return changes.length;
}
async function publicSuite(module,flags=0){
 const {fixture}=require('./test-bass-it-music'),a=fixture(module);
 try{a.call('BASS_Init',[-1,8000,0,0,0]);for(const reverse of [false,true])for(const memory of [true,false]){
  const raw=signalModule(reverse),p=a.alloc(raw.length);a.put(p,raw);let h;
  if(memory)h=a.call('BASS_MusicLoad',[1,p,0,0,raw.length,flags,8000]);else {const name='C:\\packed-order.it',v=a.alloc(64);a.put(v,Buffer.from(name+'\0'));a.vfs.files.set(name.toLowerCase(),{data:Buffer.from(raw),attrs:32});h=a.call('BASS_MusicLoad',[0,v,0,0,0,flags,8000]);a.vfs.files.get(name.toLowerCase()).data.fill(0);}
  assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(raw.length));let n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);a.tick(1000);
  assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalPCM(!!(flags&0x200)));assert.equal(a.call('BASS_ChannelIsActive',[h]),0);
  n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);a.tick(1000);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalPCM(!!(flags&0x200)));
  a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);
 }
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part'),player=require('../lib/it-bass-player');
 const raw=liveModule(),p=a.alloc(raw.length);a.put(p,raw);const h=a.call('BASS_MusicLoad',[1,p,0,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(raw.length));a.call('BASS_ChannelPlay',[h,1]);
 assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=4);
 const reg=createSnapshotRegistry();registerAudioPart(reg,a.ctx,{session:true});const snap=reg.save(),saved=a.ms;let n=a.records.length;a.tick(91);const tail=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=reg.digests().audio;
 await reg.restore(snap);a.ms=saved;n=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(n).map(r=>r.pcm.toString('hex')),tail);assert.equal(reg.digests().audio,digest);
 const record=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(record.frame,0);a.call('BASS_ChannelPlay',[h,1]);a.call('BASS_MusicFree',[h]);assert.equal(record.bytes,null);
 a.call('BASS_Free');}finally{a.close();}
 console.log('PASS public cached packed order ALL literal PCM/memory-file/privateinput/C00drain/restart/stopfree ramp='+flags);
}
module.exports={packedModule,permutations,orderRecords,make,read,cacheSuite,boundarySuite,transportSuite,signalSuite,voicesSuite,signalModule,liveModule,playerSuite,literalPCM,publicSuite};
if(require.main===module){const n=cacheSuite();boundarySuite();transportSuite();signalSuite();const v=voicesSuite(),p=playerSuite();const browser=require('./test-it-renderer').browser();signalSuite(browser.renderer);voicesSuite(browser.renderer);console.log('PASS cached packed primary policy vectors='+n+' / voices='+v+' / player frontiers='+p+' / literalPCM / chunks-reset / UMD / '+mutants()+' meaningful mutants RED; no production change');}
