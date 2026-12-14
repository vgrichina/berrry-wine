'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer'),sequencer=require('../lib/it-sequencer');
const plain=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0)=>cell(null,null,n,i,32,ch);
const s6=(n,ch=1)=>cell(19,0x60+n,null,null,null,ch);
const wave=Int8Array.from({length:1024},(_,i)=>((i*73 ^ i>>>2)&255)-128);
// CC0 authored synthetic input. No media or retained evidence dependencies.
function moduleBytes(o={}){const b=base({speed:3,c5:[8000,8000],channelPan:16,samples:[{pcm:wave},{pcm:wave}],rows:[[key(),s6(2)],[cell(3,0)]],...o});if(o.tempo!==undefined)b[51]=o.tempo;return b;}
const decode=b=>{const h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b),p=require('../lib/it-pattern-decoder').loadITPatternTable(b);return {h,p};};
function transport(api=sequencer,full=true){
  const make=(o={},opts={})=>{const {h,p}=decode(moduleBytes(o));return api.createSequencer(h,p,{sampleRate:8000,...opts});};
  const take=(s,n)=>s.advance({maxTicks:n}).events;
  let vectors=0;
  // Independent literal row schedule: a list of exactly base+sum tick ordinals.
  for(const speed of full?Array.from({length:255},(_,i)=>i+1):[1,2,3,7,254,255])for(let n=0;n<16;n++){
    const s=make({speed,rows:[[s6(n)]]}),e=take(s,speed+n+1);
    assert.deepEqual(plain(e.map(t=>[t.row,t.tick,t.rowCycle,t.rowStart,t.speed,t.startFrame,t.endFrame])),
      [...Array.from({length:speed+n},(_,i)=>[0,i,0,i===0,speed,i*160,(i+1)*160]),[1,0,0,true,speed,(speed+n)*160,(speed+n+1)*160]]);
    assert.equal(e[0].commands[0].disposition,'transport');assert(e.slice(1,speed+n).every(t=>!t.commands.length));vectors++;
  }
  // Additive across all64 channels; sorted transport rejects duplicate cells.
  {const s=make({speed:255,rows:[Array.from({length:64},(_,i)=>s6(15,i))]}),e=take(s,1216);assert.equal(e[1214].tick,1214);assert.equal(e[1215].row,1);assert.equal(e[1215].speed,255);}
  for(const list of [[s6(2,0),s6(5,63)],[s6(5,0),s6(2,63)]]){const e=take(make({speed:1,rows:[list]}),9);assert.equal(e[7].row,0);assert.equal(e[8].row,1);}
  // Last duplicate in packed input wins BEFORE scheduling; wire order is
  // normalized to numeric channels (deliberate existing decoder policy).
  for(const row of [[s6(2,3),s6(5,3)],[s6(5,3),s6(2,3)]]){const last=row.at(-1)[5]&15,e=take(make({speed:1,rows:[row]}),last+2);assert.equal(e[last+1].row,1);}
  for(const row of [[cell(1,4,null,null,null,63),s6(5,0)],[s6(5,63),cell(1,4,null,null,null,0)]]){const e=take(make({speed:1,rows:[row]}),10);assert(e.slice(0,9).every(t=>t.row===0&&t.speed===4));assert.equal(e[9].row,1);}
  // A changes the BASE; fine delay is neither overwritten nor persisted.
  {const e=take(make({rows:[[s6(4,0),cell(1,1,null,null,null,1)],[cell(1,2)]]}),8);assert.deepEqual(plain(e.map(t=>[t.row,t.tick,t.speed])),[[0,0,1],[0,1,1],[0,2,1],[0,3,1],[0,4,1],[1,0,2],[1,1,2],[2,0,2]]);}
  // SE repeats the extended cycle. There is only one initial command list.
  for(const n of [0,1,15])for(const delay of [1,2,15]){const len=3+n,e=take(make({rows:[[s6(n),cell(19,0xe0+delay,null,null,null,2)]]}),len*(delay+1)+1);assert.deepEqual(plain(e.map(t=>[t.row,t.tick,t.rowCycle,t.rowStart])),[...Array.from({length:len*(delay+1)},(_,i)=>[0,i%len,Math.floor(i/len),i===0]),[1,0,0,true]]);assert.equal(e.slice(1,-1).flatMap(t=>t.commands).length,0);}
  // Tempo is per tick, including added ticks; no fractional frame carry.
  for(const tempo of [32,127,255])for(const slide of [0,1,15,0x10,0x12,0x1f]){const s=make({tempo,rows:[[cell(20,slide),s6(5)],[cell(20,0),s6(2)]]},{sampleRate:44101}),e=take(s,14);let bpm=tempo,frame=0;for(const t of e){if(t.tick)bpm=Math.max(32,Math.min(255,bpm+(slide>=16?(slide&15):-slide)));const frames=Number(220505n/(2n*BigInt(bpm)));assert.equal(t.tempo,bpm);assert.equal(t.frames,frames);assert.equal(t.startFrame,frame);frame+=frames;assert.equal(t.endFrame,frame);}}
  {const e=take(make({rows:[[cell(20,177),s6(2)],[cell(20,199)]]}),6);assert.deepEqual(plain(e.map(t=>t.tempo)),[177,177,177,177,177,199]);}
  // Whole-byte S00 recall: S60 explicitly replaces a previous S6F memory.
  {const e=take(make({speed:1,rows:[[s6(15,0)],[cell(19,0)],[s6(0,0)],[cell(19,0)]]}),35);assert.deepEqual(plain(e.filter(t=>t.rowStart).map(t=>[t.row,t.startFrame])),[[0,0],[1,2560],[2,5120],[3,5280],[4,5440]]);}
  for(const replace of [0x30,0x40,0x50,0x80,0x90,0xa0]){const e=take(make({speed:1,rows:[[s6(3,0)],[cell(19,replace)],[cell(19,0)]]}),7);assert.deepEqual(plain(e.filter(t=>t.rowStart).map(t=>[t.row,t.startFrame])),[[0,0],[1,640],[2,800],[3,960]]);}
  // Jump/break waits for the extra ticks; loop visit extends each actual row.
  for(const command of [2,3]){const s=make({speed:1,rows:[[cell(command,0),s6(3)]]}),e=take(s,5);if(command===2)assert.equal(e[4].row,0);else assert.equal(e.length,4);}
  {const e=take(make({speed:1,rows:[[cell(19,0xb0),s6(2)],[cell(19,0xb2),s6(1)],[cell(3,0)]]}),20);assert.deepEqual(plain(e.filter(t=>t.rowStart).map(t=>t.row)),[0,1,0,1,0,1,2]);assert.equal(e.length,16);}
  // Atomic refusal of unresolved SE ordering; earlier A/T/S cannot mutate.
  for(const more of [[cell(19,0xe0,null,null,null,2)],[cell(19,0xe1,null,null,null,2),cell(2,0,null,null,null,3)],[cell(19,0xe2,null,null,null,2),cell(19,0xb1,null,null,null,3)]]){const s=make({rows:[[cell(1,7),s6(3),...more]]}),before=plain(s.getState());assert.throws(()=>take(s,1),e=>e.code==='UNSUPPORTED');const after=plain(s.getState());after.status=before.status;assert.deepEqual(after,before);}
  {const {h,p}=decode(moduleBytes());p.patterns[0].rows[0].push({...p.patterns[0].rows[0][0]});assert.throws(()=>api.createSequencer(h,p),e=>e.code==='INVALID');}
  {const {h,p}=decode(moduleBytes({speed:1,rows:Array.from({length:32},(_,i)=>i===31?[s6(3)]:[])}));p.patterns[0].rows=p.patterns[0].rows.slice(0,32);p.patterns[0].rowCount=32;p.patterns.push({...p.patterns[0],index:1,rows:p.patterns[0].rows.map(()=>[])});p.orders=[{index:0,value:0,kind:'pattern',pattern:0},{index:1,value:254,kind:'skip',pattern:null},{index:2,value:1,kind:'pattern',pattern:1},{index:3,value:255,kind:'end',pattern:null}];const e=take(api.createSequencer(h,p,{sampleRate:8000}),36);assert.deepEqual(plain(e.slice(31).map(t=>[t.order,t.row,t.tick])),[[0,31,0],[0,31,1],[0,31,2],[0,31,3],[2,0,0]]);}
  // Empty order lists and separator-only loop lists end without tick output.
  for(const orders of [[],[255],[254,255]]){const {h,p}=decode(moduleBytes());p.orders=orders.map((value,index)=>({index,value,kind:value===255?'end':'skip',pattern:null}));const s=api.createSequencer(h,p,{loop:true});assert.equal(take(s,10).length,0);}
  {const s=make({rows:[[s6(15)]]}),before=plain(s.getState());assert.equal(s.advance({maxCommands:0}).yieldReason,'command-budget');assert.deepEqual(plain(s.getState()),before);assert.equal(take(s,1)[0].tick,0);s.reset();assert.equal(take(s,1)[0].startFrame,0);}
  return vectors;
}
function literalPCM(ramp=false){
  // Two rows: speed3+S62=5 ticks, then C00's ordinary3 ticks. No effect,
  // envelope or resampler engine is used by this independent integer oracle.
  const frames=8*160,tail=ramp?8:0,out=Buffer.alloc((frames+tail)*4);let last;
  for(let f=0;f<frames;f++){const value=wave[f%wave.length]/256,fade=ramp?Math.min(1,(f+1)/8):1;last=[value*.75*fade,value*.25*fade];for(let ch=0;ch<2;ch++)out.writeInt16LE(Math.trunc(Math.fround(last[ch])*16384),f*4+ch*2);}
  for(let f=0;f<tail;f++)for(let ch=0;ch<2;ch++)out.writeInt16LE(Math.trunc(Math.fround(last[ch]*(7-f)/8)*16384),(frames+f)*4+ch*2);return out;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')){
  const make=(o={},opt={})=>api.createRenderer(moduleBytes(o),8000,opt);
  {const a=make(),o=a.render(1281);assert.equal(o.musicFrames,1280);assert.equal(o.status,'ended');assert.deepEqual(plain(o.events.map(t=>[t.row,t.tick,t.rowStart])),[[0,0,true],[0,1,false],[0,2,false],[0,3,false],[0,4,false],[1,0,true],[1,1,false],[1,2,false]]);for(let f=0;f<1280;f++){assert.equal(o.pcm[f*2],Math.fround(wave[f%1024]/256*.75));assert.equal(o.pcm[f*2+1],Math.fround(wave[f%1024]/256*.25));}assert.equal(o.pcm[2560],0);assert(o.events.every(t=>t.voices[0].id===1));assert.deepEqual(plain(o.events.map(t=>t.voices[0].age)),[1,2,3,4,5,6,7,8]);}
  // Row length can exceed255. No late effect-stage rejection after allocation.
  {const a=make({speed:255,rows:[[key(),...Array.from({length:63},(_,i)=>s6(15,i+1))],[cell(3,0)]]});let ticks=[];for(let i=0;i<48;i++){const o=a.render(4096);ticks.push(...o.events);if(o.status==='ended')break;}assert(ticks.some(t=>t.tick===1199));assert(ticks.every(t=>t.voices[0].id===1));a.dispose();}
  // Extra ticks are the same effect/envelope/sample clock as a longer base
  // row. Compare every field apart from raw row commands/transport speed.
  for(const flags of [5,13,21,29,37,45,53,61])for(const cmd of [18,9,25,21,8])for(const nna of [0,1,2,3]){
    const rows=[[key()],[cell(cmd,0x42),s6(4)],[key(67)],[cell(cmd,0)],[cell(3,0)]],o={flags,nna:[nna,nna],random:[13,0],swing:[25,0],vibrato:[[5,64,64,3]],envelopes:[[1,'volume',[[0,64],[60,8]],1],[1,'pitch',[[0,2],[60,-3]],1]]};
    const a=make({...o,rows}),literalRows=rows.map((r,i)=>[...r.filter(c=>!(c[4]===19&&(c[5]>>4)===6)),cell(1,i===1?7:3,null,null,null,63)]),b=make({...o,rows:literalRows});
    for(let i=0;i<4;i++){const x=a.render(800),y=b.render(800);assert.deepEqual(Buffer.from(x.pcm.buffer),Buffer.from(y.pcm.buffer));assert.deepEqual(plain(x.events.map(t=>t.voices)),plain(y.events.map(t=>t.voices)));const sa=a.getState(),sb=b.getState();assert.deepEqual(plain(sa.mixer),plain(sb.mixer));assert.deepEqual(plain(sa.voice?.rng),plain(sb.voice?.rng));}
    a.dispose();b.dispose();
  }
  // Row-repeat tick0 is retained, no fresh note/NNA on a delayed cycle.
  {const a=make({nna:[1,1],rows:[[key(),s6(2),cell(19,0xe2,null,null,null,2)],[cell(3,0)]]}),o=a.render(2400);assert.equal(o.events.length,15);assert.equal(new Set(o.events.flatMap(t=>t.voices.map(v=>v.id))).size,1);assert.deepEqual(plain(o.events.filter(t=>t.tick===0).map(t=>[t.rowCycle,t.rowStart])),[[0,true],[1,false],[2,false]]);}
  // Unsupported later cell is preflighted before earlier note/host/RNG writes.
  {const {decode}=require('./test-it-voice-effects'),f=decode(moduleBytes()),v=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=sequencer.createSequencer(f.header,f.patterns),t=s.advance({maxTicks:1}).events[0];t.commands.push({...t.commands[1],channel:63,command:19,parameter:0xf1});const before=plain(v.getState());assert.throws(()=>v.advance([t]),e=>e.code==='UNSUPPORTED');const after=plain(v.getState());after.status=before.status;assert.deepEqual(after,before);}
  // Exact chunking, zero pull, reset, stop/restart and replayed seek frontier.
  const o={nna:[1,1],rows:[[key(),s6(5)],[key(67),s6(1)],[cell(21,0x42),s6(4)],[cell(3,0)]]},a=make(o),b=make(o),all=a.render(3001),parts=[],events=[];let left=3001;
  for(const size of [0,1,79,80,240,513,128,1960]){const q=b.render(Math.min(left,size));parts.push(Buffer.from(q.pcm.buffer));events.push(...q.events);left-=q.frames;}if(left){const q=b.render(left);parts.push(Buffer.from(q.pcm.buffer));events.push(...q.events);}assert.deepEqual(Buffer.concat(parts),Buffer.from(all.pcm.buffer));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(a.getState()),plain(b.getState()));
  a.reset();assert.deepEqual(Buffer.from(a.render(3001).pcm.buffer),Buffer.from(all.pcm.buffer));a.stop();assert.throws(()=>a.render(1));a.reset();assert.deepEqual(Buffer.from(a.render(3001).pcm.buffer),Buffer.from(all.pcm.buffer));
  const x=make(o),y=make(o);x.render(1961);y.render(1600);y.render(361);assert.deepEqual(plain(x.getState()),plain(y.getState()));assert.deepEqual(Buffer.from(x.render(519).pcm.buffer),Buffer.from(y.render(519).pcm.buffer));for(const p of [a,b,x,y])p.dispose();
}
async function publicSuite(module,flags=0){
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const control=bytes=>{const p=player.create(bytes,8000,flags);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}};
  const a=fixture(module),raw=moduleBytes({nna:[1,1],rows:[[key(),s6(4)],[key(67),s6(3)],[cell(21,0x42),s6(3)],[cell(19,0),s6(1,2)]]});
  try{a.call('BASS_Init',[-1,8000,0,0,0]);const ptr=a.alloc(raw.length);a.put(ptr,raw);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(ptr,Buffer.alloc(raw.length));a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.map(r=>r.pcm));assert.deepEqual(pcm,control(raw));assert.notDeepEqual(pcm,control(moduleBytes({rows:[[key()],[key(67)]]})));
    const start=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(start).map(r=>r.pcm)),pcm);assert(player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended).length>=2);
    const reg=createSnapshotRegistry();registerAudioPart(reg,a.ctx,{session:true});const snap=reg.save(),saved=a.ms,n=a.records.length;a.tick(91);const tail=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=reg.digests().audio;await reg.restore(snap);a.ms=saved;const m=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),tail);assert.equal(reg.digests().audio,digest);
    const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_ChannelPlay',[h,1]);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
    const simple=moduleBytes(),expected=literalPCM(!!(flags&0x200)),sp=a.alloc(simple.length);a.put(sp,simple);const sh=a.call('BASS_MusicLoad',[1,sp,0,0,simple.length,flags,8000]);a.put(sp,Buffer.alloc(simple.length));const st=a.records.length;a.call('BASS_ChannelPlay',[sh,1]);assert.deepEqual(Buffer.concat(a.records.slice(st).map(r=>r.pcm)),expected,'ALL submitted independent literal extra tick PCM including C00 and physical release drain');a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[sh]),0);a.call('BASS_MusicFree',[sh]);
    const path=a.alloc(64);a.put(path,Buffer.from('C:\\fine-delay.it\0'));a.vfs.files.set('c:\\fine-delay.it',{data:Buffer.from(simple),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);a.vfs.files.get('c:\\fine-delay.it').data.fill(0);const sf=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(sf).map(r=>r.pcm)),expected);a.call('BASS_MusicFree',[fh]);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}console.log('PASS checked PE public BASS S6 submitted PCM/literal/OFF/private memory+file/C00drain/restart/liveNNA snapshot/stop/free ramp='+flags);
}
if(require.main===module){const n=transport();suite();const umd=browser();suite(umd.renderer,umd.voice);
 const mutations=[
 ['whole-row','s.tick >= s.speed + (s.fineDelay || 0)','s.tick >= s.speed * (1 + (s.fineDelay || 0))'],
 ['off-by-one','s.tick >= s.speed + (s.fineDelay || 0)','s.tick > s.speed + (s.fineDelay || 0)'],
 ['first-wins','(s.fineDelay || 0) + n','s.fineDelay === undefined ? n : s.fineDelay'],
 ['last-wins','(s.fineDelay || 0) + n','n'],
 ['speed-reset','if (e.command === 1 && e.parameter) s.speed = e.parameter;','if (e.command === 1 && e.parameter) { s.speed = e.parameter; s.fineDelay = 0; }'],
 ['tick0-retrigger','const rowStart = !s.entered && !s.rowDelaySet;','const rowStart = true;'],
 ['tempo-extra','if (s.tick !== 0) {','if (s.tick !== 0 && s.tick < s.speed) {'],
 ['early-order','s.tick >= s.speed + (s.fineDelay || 0)','s.tick >= s.speed'],
 ['memory','|| sub === 6 || sub === 11','|| sub === 11'],
 ['repeat-cycle','if (s.delayRemaining) {','if (s.delayRemaining) { delete s.fineDelay;'],
 ];
 for(const [name,from,to]of mutations){const src=fs.readFileSync(require.resolve('../lib/it-sequencer'),'utf8');assert(src.includes(from),name+' anchor');const c={};require('vm').runInNewContext(src.replace(from,to),c);assert.throws(()=>transport(c.ITSequencer,false),undefined,name+' must be RED');}
 for(const [part,from,to]of [
 ['it-voice-effects','[6, 11, 14].includes(e.parameter >> 4)','[11, 14].includes(e.parameter >> 4)'],
 ['it-voice-effects',"integer(t.tick, 0, 1214, 'tick');","integer(t.tick, 0, 254, 'tick');"],
 ['it-voice-state',"k === 'tick' ? 1214 : 255","k === 'tick' ? 254 : 255"]
 ]){const b=browser({[part]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,part+' admission/ordinal mutant RED');}
 console.log('PASS IT S6 '+n+' literal all-nibble/speed vectors; sequencer/renderer/UMD/PCM/effect+NNA clocks/lifecycle; '+(mutations.length+3)+' semantic mutants RED');}
module.exports={moduleBytes,transport,suite,publicSuite,literalPCM,wave};
