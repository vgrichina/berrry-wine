'use strict';
// Authored synthetic IT. Expectations describe foreground-owned NNA, never
// derive the chosen action from the implementation under test.
const assert=require('node:assert/strict');
const {moduleBytes:base,key}=require('./test-it-past-note-controls-6244.cjs');
const {cell}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const {event,tick,fg}=require('./test-it-note-delay-6184.cjs');
const renderer=require('../lib/it-renderer'),voice=require('../lib/it-voice-state');
const plain=x=>JSON.parse(JSON.stringify(x));
const select=(choice,n=null,i=null,v=null,ch=0)=>cell(19,0x73+choice,n,i,v,ch);
function moduleBytes(o={}){return base({fadeouts:[[1,0],[2,0]],...o});}
function lifecycle(api=voice,full=true){let count=0;
 for(const flags of [5,13,21,29,37,45,53,61])for(const def of [0,1,2,3])for(const choice of [0,1,2,3])for(const ch of full?Array.from({length:64},(_,i)=>i):[0,17,63]){
  const f=decode(moduleBytes({flags,nna:[def,def]})),a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:16}),other=(ch+1)%64;
  const step=(row,cells)=>a.advance([tick(row,0,cells.map(event).sort((a,b)=>a.channel-b.channel))]).outputs[0];
  let o=step(0,[select(choice,null,null,null,ch)]);assert.equal(o.voices.length,0);
  o=step(1,[key(60,1,47,ch),key(67,2,23,other)]);assert.equal(fg(o,ch).nna,def);const first=fg(o,ch).id,foreign=fg(o,other).id;
  o=step(2,[select(choice,null,null,31,ch)]);assert.equal(fg(o,ch).nna,choice);assert.equal(fg(o,ch).id,first);assert.equal(fg(o,ch).volume,31);assert.equal(fg(o,ch).pan,64);assert.equal(fg(o,other).nna,def);assert.equal(fg(o,other).id,foreign);
  o=step(3,[]);assert.equal(fg(o,ch).nna,choice);
  o=step(4,[cell(null,null,255,null,null,ch)]);assert.equal(fg(o,ch).nna,choice);assert.equal(fg(o,ch).keyReleased,true);
  o=step(5,[cell(null,null,64,null,29,ch)]);assert.equal(fg(o,ch).nna,def);assert.equal(fg(o,ch).note,64);
  if(choice){const old=o.voices.find(v=>v.id===first);assert(old&&!old.foreground&&!old.ended);assert.equal(old.nna,choice);assert.equal(old.keyReleased,true);assert.equal(old.fading,choice===3);assert.equal(old.volume,31);}
  const second=fg(o,ch).id;
  o=step(6,[select(choice,69,2,17,ch)]);assert.equal(fg(o,ch).nna,choice);assert.equal(fg(o,ch).instrument,2);assert.equal(fg(o,ch).volume,17);
  if(def){const old=o.voices.find(v=>v.id===second);assert(old&&!old.foreground&&!old.ended);assert.equal(old.nna,def);assert.equal(old.keyReleased,def===2);assert.equal(old.fading,def===3);assert.equal(old.volume,29);}
  const current=fg(o,ch).id;
  o=step(7,[cell(19,0,72,2,13,ch)]);assert.equal(fg(o,ch).nna,choice);assert.notEqual(fg(o,ch).id,current);
  if(choice){const old=o.voices.find(v=>v.id===current);assert.equal(old.nna,choice);assert.equal(old.keyReleased,choice===2);assert.equal(old.fading,choice===3);assert.equal(old.volume,17);}
  assert.equal(fg(o,other).id,foreign);assert.equal(fg(o,other).nna,def);assert.equal(fg(o,other).volume,23);assert.equal(fg(o,other).pan,64);
  const s=a.getState();assert.equal(s.rng.draws,0);assert.equal(s.volumeSwingRng.draws,0);assert.equal(s.effects.sampleVibratoRng.draws,0);count++;
 }
 return count;
}
module.exports={moduleBytes,select,lifecycle};
function suite(api=renderer,vapi=voice){
 const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 for(const choice of [0,1,2,3]){
  // Multiple past generations on asymmetric channels keep their own NNA.
  const rows=[[key(60,1,47),key(65,2,23,1)],[key(64,1,31),key(67,2,19,1)],[select(choice,null,null,17),key(69,2,13,1)],[key(72,1,29)]];
  let a=make({rows}),o=a.render(640),t=o.events[2];
  assert.equal(fg(t).nna,choice);assert.equal(t.voices.find(v=>v.id===1).nna,1);assert.equal(t.voices.find(v=>v.id===2).nna,1);assert.equal(fg(t,1).nna,1);
  t=o.events[3];const departed=t.voices.find(v=>v.id===3);
  if(choice){assert(departed&&!departed.foreground&&!departed.ended);assert.equal(departed.keyReleased,choice===2);assert.equal(departed.fading,choice===3);assert.equal(departed.volume,17);assert.equal(departed.pan,64);}
  assert.equal(fg(t).nna,1);assert.equal(t.voices.find(v=>v.id===1).keyReleased,false);assert.equal(t.voices.find(v=>v.id===1).fading,false);
  // Selection never acts as cut/off/fade immediately, including held sustain.
  for(const enabled of [false,true])for(const fade of [0,8,128]){
   a=make({fadeouts:[[1,fade]],envelopes:enabled?[[1,'volume',[[0,64],[2,32],[8,0]],5,[0,0],[0,0]]]:[],rows:[[key()],[select(choice)],[key(64,1,31)]]});o=a.render(480);
   assert.equal(fg(o.events[1]).ended,false);assert.equal(fg(o.events[1]).keyReleased,false);assert.equal(fg(o.events[1]).fading,false);assert.equal(fg(o.events[1]).fade,65536);assert.equal(fg(o.events[1]).envelopes.volume.position,enabled?0:1);
   const old=o.events[2].voices.find(v=>v.id===1);
   if(choice){assert.equal(old.keyReleased,choice===2);assert.equal(old.fading,choice===3);assert.equal(old.sampleReleased,false);assert.equal(old.releasePending,false);assert.equal(old.envelopes.volume.position,enabled?(choice===2?1:0):2);assert.equal(old.fade,65536-(choice===3||(choice===2&&!enabled)?fade*64:0));}
   else {assert(o.ended.length);assert.equal(o.ended[0].frame,320);assert.equal(o.ended[0].reason,'voice-end');}
  }
  // Key cut removes the override; dead/reused slots cannot seed another host.
  const f=decode(moduleBytes()),v=vapi.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});
  v.advance([tick(0,0,[event(select(choice,60,1))])]);const s=v.getState(),first=s.voices[0];
  assert(v.retireSampleEnd({epoch:s.epoch,slot:first.slot,id:first.id,sample:first.sample,frame:13,cursor:4}));
  const before=plain(v.getState().voices[0]);v.advance([tick(1,0,[event(select(choice))])]);assert.deepEqual(plain(v.getState().voices[0]),before);
  const z=v.advance([tick(2,0,[event(key(67,1,17,1))])]).outputs[0];assert.equal(fg(z,1).nna,1);assert.equal(fg(z,1).note,67);
  for(const flags of [1,9,17,25,33,41,49,57]){a=make({flags,rows:[[select(choice,60,1,32)],[key(64,1,16)]]});o=a.render(320);assert.equal(fg(o.events[0]).nna,choice);assert.equal(o.events[1].voices.filter(v=>!v.ended).length,1);assert.equal(fg(o.events[1]).nna,0);}
  // Selection does not persist across explicit instrument change, even to
  // another descriptor with a different default, or a note-only allocation.
  a=make({nna:[1,3],rows:[[select(choice,60,1,32)],[key(64,2,16)],[cell(null,null,67)]]});o=a.render(480);assert.equal(fg(o.events[1]).nna,3);assert.equal(fg(o.events[2]).nna,3);
  // Empty-host memory is whole-byte playback memory, not a pending override.
  a=make({rows:[[select(choice)],[key()],[cell(19,0)],[key(64)]]});o=a.render(640);assert.equal(fg(o.events[1]).nna,1);assert.equal(fg(o.events[2]).nna,choice);assert.equal(fg(o.events[3]).nna,1);
  a=make({rows:[[select(choice,60,1,32)],[select((choice+1)%4,254)],[key(64)]]});o=a.render(480);assert.equal(o.events[1].voices.find(v=>v.id===1).nna,choice);assert.equal(fg(o.events[2]).nna,1);
  a=make({rows:[[cell(19,0x61)],[select(choice,60,1,32)],[cell(19,0,64,1,16)],[cell(3,0)]]});o=a.render(800);assert.equal(o.events.filter(t=>t.row===0).length,2);assert.equal(o.events.filter(t=>t.row===1).length,1);assert.equal(o.events.filter(t=>t.row===2).length,1);assert.equal(fg(o.events.find(t=>t.row===2)).nna,choice);
  for(const sub of [0x61,0x70,0x71,0x72,0x80,0xc1,0xd1,0xe1]){a=make({speed:2,rows:[[select(choice,60,1,32)],[cell(19,sub)],[cell(19,0,64,1,16)]]});o=a.render(2000);const r=o.events.filter(t=>t.row===2);assert.equal(r[0].commands[0].parameter,0);if(sub===0xc1)assert.equal(fg(r[1]),undefined);else if(sub===0xd1)assert.equal(fg(r[1]).nna,1);else assert.equal(fg(r[0]).nna,1);}
  for(const fine of [0,2])for(const repeats of [1,2]){a=make({speed:2,rows:[[key()],[select(choice,64,1,31),cell(19,0x60+fine,null,null,null,1),cell(19,0xe0+repeats,null,null,null,2)],[cell(3,0)]]});o=a.render(160*(2+(2+fine)*(repeats+1)));const ts=o.events.filter(t=>t.row===1);assert.equal(ts.length,(2+fine)*(repeats+1));for(const t of ts){assert.equal(fg(t).id,2);assert.equal(fg(t).nna,choice);assert.equal(fg(t).keyReleased,false);assert.equal(fg(t).fading,false);assert.equal(fg(t).volume,31);}}
 }
 // Whole row refusal precedes all memory/default/voice/RNG writes.
 for(const bad of [...Array.from({length:9},(_,i)=>cell(19,0x77+i,60,1,null,1)),select(0,null,1,null,1),select(1,255,1,null,1),...[65,74,85,104,105,124,193,202,203,212].map(v=>select(2,60,1,v,1))]){
  const f=decode(moduleBytes({random:[13,13],swing:[57,57]})),a=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=a.getState();assert.throws(()=>a.advance([tick(0,0,[event(key()),event(bad)])]),e=>e.code==='UNSUPPORTED');const after=a.getState();after.status=s.status;assert.deepEqual(plain(after),plain(s));
 }
 for(const choice of [0,1,2,3]){const a=make({dct:[1,0],rows:[[select(choice,60,1)]]});assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');}
 // Deep copies and reset/rebuild frontiers retain scalar NNA and pending SD.
 for(const ramp of [false,true])for(const frontier of [319,320,321,639,641]){
  const o={speed:2,rows:[[select(3,60,1,47),key(67,1,31,1)],[select(2),cell(19,0xd1,69,1,17,1)],[key(64),cell(19,0xc1,null,null,null,1)],[select(0)],[cell(3,0)]]},a=make(o,{ramp}),b=make(o,{ramp});a.render(1);a.render(frontier-1);b.render(frontier);assert.deepEqual(plain(a.getState()),plain(b.getState()));const s=plain(a.getState()),copy=a.getState();copy.voice.voices[0].nna=99;copy.voice.channels[0].pan=255;assert.deepEqual(plain(a.getState()),s);assert.deepEqual(a.render(1000),b.render(1000));assert.deepEqual(a.getState(),b.getState());a.reset();b.reset();assert.deepEqual(a.render(frontier),b.render(frontier));a.stop();a.reset();assert.deepEqual(a.render(frontier).pcm,make(o,{ramp}).render(frontier).pcm);
 }
 return true;
}
module.exports.suite=suite;
if(require.main===module){console.log('PASS IT NNA selection6256 literal lifecycle '+lifecycle());suite();const b=require('./test-it-renderer').browser();suite(b.renderer,b.voice);console.log('PASS selection state/renderer/browser literals');}

// Repack only the authored fixture's pattern, keeping each independently
// encoded sample format intact and fixing its wire data pointer by the delta.
function repattern(bytes,rows){const packed=[];for(let row=0;row<64;row++){for(const [ch,n,i,v,cmd,p]of rows[row]||[]){const values=[];let mask=0;for(const [value,bit]of [[n,1],[i,2],[v,4]])if(value!==null){mask|=bit;values.push(value);}if(cmd!==null){mask|=8;values.push(cmd,p);}packed.push(129+ch,mask,...values);}packed.push(0);}
 const at=bytes.readUInt32LE(210),end=at+8+bytes.readUInt16LE(at),header=Buffer.alloc(8);header.writeUInt16LE(packed.length);header.writeUInt16LE(64,2);const b=Buffer.concat([bytes.subarray(0,at),header,Buffer.from(packed),bytes.subarray(end)]),delta=b.length-bytes.length;
 for(const offset of [202,206]){const sample=b.readUInt32LE(offset),data=b.readUInt32LE(sample+72);assert(data>=end);b.writeUInt32LE(data+delta,sample+72);}return b;
}
function formatVectors(choice=0){return require('./test-it-past-note-controls-6244.cjs').formatVectors(0).map(v=>({...v,bytes:repattern(v.bytes,[[select(choice,60,1,32)],[cell(null,null)],[key(60,1,16)],[cell(null,null)],[cell(3,0)]]),literal:{...v.literal,choice}}));}
function literalPCM(vector,ramp=false,loop=false,format=0,mono=false,interpolation='nearest'){
 const {left,right,bits,channels,choice}=vector.literal,frames=loop?4096:800+(ramp?8:0),out=Buffer.alloc(frames*(format===256?4:format===1?1:2)*(mono?1:2)),unit=bits===16?32768:128;
 const step=(428*8363/8000)/(13696/2**((60-98/128)/12));let last=[0,0];
 const sample=(wave,position)=>{const index=Math.floor(position);return interpolation==='linear'?(wave[index]+(wave[(index+1)%128]-wave[index])*(position-index))/unit:wave[Math.min(127,Math.floor(position+.5))]/unit;};
 for(let frame=0;frame<frames;frame++){
  let values=[0,0];if(!loop&&frame>=800)values=last.map(v=>v*(807-frame)/8);else{
   for(let cycle=0;cycle*800<=frame;cycle++)for(const offset of [0,320]){
    const birth=cycle*800+offset;if(birth>frame)continue;const age=frame-birth,action=offset===0?choice:1,displaced=offset===0?320:480,volume=offset===0?.5:.25,after=age-displaced;
    if(action===0&&after>=0){if(ramp&&after<8){const position=((displaced-1)*step)%128;for(let c=0;c<2;c++)values[c]+=sample(c===1&&channels===2?right:left,position)*volume*(c===0?.75:.25)*(7-after)/8;}continue;}
    const fades=action>=2&&after>=0,fade=fades?1-(Math.floor(after/160)+(ramp?Math.min(1,(after%160+1)/8):1))/128:1,attack=ramp?Math.min(1,(age+1)/8):1,position=(age*step)%128;
    for(let c=0;c<2;c++)values[c]+=sample(c===1&&channels===2?right:left,position)*volume*fade*attack*(c===0?.75:.25);
   }
   last=values.slice();
  }
  const write=(value,ch)=>{const i=frame*(mono?1:2)+ch;if(format===256)out.writeFloatLE(Math.fround(value+0)/2,i*4);else if(format===1)out.writeUInt8(128+Math.max(-128,Math.min(127,Math.trunc((mono?value:Math.fround(value))*64))),i);else out.writeInt16LE(Math.max(-32768,Math.min(32767,Math.trunc((mono?value:Math.fround(value))*16384))),i*2);};
  if(mono)write((Math.fround(values[0])+Math.fround(values[1]))/2,0);else for(let c=0;c<2;c++)write(values[c],c);
 }
 return out;
}
function formats(api=renderer){for(const choice of [0,1,2,3])for(const ramp of [false,true])for(const v of formatVectors(choice))for(const interpolation of ['nearest','linear']){
 const a=api.createRenderer(v.bytes,8000,{ramp,interpolation}),o=a.render(800),pcm=Buffer.alloc(o.pcm.length*2);o.pcm.forEach((s,i)=>pcm.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(pcm,literalPCM(v,ramp,false,0,false,interpolation).subarray(0,3200),v.name+'/'+choice+'/'+ramp+'/'+interpolation);
 }console.log('PASS four choices/22 formats ALL literal PCM nearest+optionalJSlinear ramps OFF/ON');}
Object.assign(module.exports,{repattern,formatVectors,literalPCM,formats});
if(require.main===module)formats();

async function publicSuite(module){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part'),a=fixture(module),vectors=[0,1,2,3].flatMap(formatVectors),capacity=Math.max(65536,...vectors.map(v=>v.bytes.length)),input=a.alloc(capacity),file=a.alloc(64),threads=Array.from({length:16},(_,i)=>a.thread(i+1));
 const load=(bytes,flags,t=a.e)=>{a.put(input,bytes);const h=a.call('BASS_MusicLoad',[1,input,0,0,bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(input,Buffer.alloc(bytes.length,0xcc));return h;};
 try{a.call('BASS_Init',[-1,8000,0,0,0]);
 for(const format of [0,256,1])for(const bits of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204])for(const mono of [false,true]){
  const flags=bits|format|(mono?2:0),ramp=!!(bits&0x200),loop=!!(bits&4);
  for(let j=0;j<vectors.length;j++){
   const v=vectors[j],t=threads[j%16];assert.equal(a.call('GetCurrentThreadId',[],t),j%16+1);const h=load(v.bytes,flags,t),expected=literalPCM(v,ramp,loop,format,mono);
   for(let restart=0;restart<2;restart++){const n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected,v.name+'/'+v.literal.choice+'/'+format+'/'+bits+'/'+mono);}
   if(!loop){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h],t),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}
   assert.equal(a.call('BASS_ChannelStop',[h],t),1);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);a.records.length=0;
  }
  const v=vectors[0];a.put(file,Buffer.from('C:\\selection.it\0'));a.vfs.files.set('c:\\selection.it',{data:Buffer.from(v.bytes),attrs:32});const h=a.call('BASS_MusicLoad',[0,file,0,0,0,flags,8000]);assert.equal(h>>>24,0xb3);a.vfs.files.get('c:\\selection.it').data.fill(0xcc);const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalPCM(v,ramp,loop,format,mono));a.call('BASS_MusicFree',[h]);
 }
 for(const flags of [0,0x200,256,0x300,1,0x201,2,0x202]){
  const pending=moduleBytes({speed:9,rows:[[select(3,60,1,47)],[key(64)],[select(2),cell(19,0xdf,60,2,17,1),cell(19,0x6f,null,null,null,2)],[key(67)],[select(0)],[cell(3,0)]]}),h=load(pending,flags);a.call('BASS_ChannelPlay',[h,1]);const state=player.inspect(a.music().records.get(h));assert(state.voice.delayedNotes.some(d=>!d.fired));assert(state.voice.voices.filter(v=>v&&!v.ended).length>=2);assert.equal(state.voice.voices.find(v=>v.foreground&&v.channel===0).nna,2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(400);const continuation=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=saved;const again=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);a.call('BASS_ChannelStop',[h]);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
 }
 a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS S73..76 checked PE TIDs1..16/22formats/8flag combinations/ALLliteralPCM16+FLOAT+8BIT+MONO/input destroyed/restart/C00tail/zero drain/snapshot/stopfree');
}
module.exports.publicSuite=publicSuite;

function mutants(baseChanges={}){
 const fs=require('node:fs'),browser=require('./test-it-renderer').browser,cases=[
  ['wrong-owner','it-voice-state','v.nna = e.parameter - 0x73;','for (const other of s.voices) if(other && !other.ended && other.channel !== e.channel) other.nna = e.parameter - 0x73;'],
  ['old-past-voices','it-voice-state','v.nna = e.parameter - 0x73;','for (const other of s.voices) if(other && !other.ended && other.channel === e.channel) other.nna = e.parameter - 0x73;'],
  ['same-cell-order','it-voice-state','const explicit = e.instrument !== null','if (nnaSelection && prev && !prev.ended && !validateOnly) prev.nna = e.parameter - 0x73; const explicit = e.instrument !== null'],
  ['persistence','it-voice-state','const rawCommands = commands.map(e => {','for (const v of s.voices) if(v && !v.ended && v.instrument) v.nna = instruments[v.instrument-1].nna; const rawCommands = commands.map(e => {'],
  ['instrument-default','it-voice-state','nna: i ? i.nna : 0,','nna: prev ? prev.nna : (i ? i.nna : 0),'],
  ['keyoff-reset','it-voice-state','else if (e.note === 255) off(prev, true);','else if (e.note === 255) {off(prev, true);prev.nna = prev.instrument ? instruments[prev.instrument-1].nna : 0;}'],
  ['cut-off','it-voice-state',"end(prev, 'new-note-cut');",'off(prev, false);'],
  ['off-fade','it-voice-state','if (prev.nna === 2) off(prev, false);','if (prev.nna === 2) prev.fading = true;'],
  ['fade-off','it-voice-state','if (prev.nna === 3) prev.fading = true;','if (prev.nna === 3) off(prev, false);'],
  ['dead','it-voice-state','if (nnaSelection && v && !v.ended)','if (nnaSelection && v)'],
  ['sample-mode','it-voice-state',"mode === 'sample' || prev.nna === 0",'prev.nna === 0'],
  ['base-default','it-voice-state','v.nna = e.parameter - 0x73;','{v.nna = e.parameter - 0x73;v.volume=64;v.pan=128;}'],
  ['copy','it-voice-state','function voiceCopy(v) {','function voiceCopy(v) { if(v) return v;'],
  ['S00-transport','it-sequencer','(p >= 0x70 && p <= 0x76) ||','(p >= 0x70 && p <= 0x72) ||'],
  ['S00-effect','it-voice-effects','if (e.command === 19 && p) specialMemory.set(e.channel, p);','if (e.command === 19 && p && (p < 0x73 || p > 0x76)) specialMemory.set(e.channel, p);']
 ];
 for(const [name,file,from,to]of cases){const changes={...baseChanges},source=baseChanges[file]?.[1]||fs.readFileSync(require.resolve('../lib/'+file),'utf8');assert(source.includes(from),name+' anchor');changes[file]=[baseChanges[file]?.[0]||source,source.replace(from,to)];const b=browser(changes);let red;try{
  if(name==='copy'){const f=decode(moduleBytes()),a=b.voice.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(select(2,60,1))])]);const copy=a.getState();copy.voices[0].nna=99;assert.equal(a.getState().voices[0].nna,2);}
  else {lifecycle(b.voice,false);suite(b.renderer,b.voice);}
 }catch(e){red=e;}assert(red,name+' semantic RED');assert.equal(red.code,'ERR_ASSERTION',name+' must reach literal assertion');}
 console.log('PASS '+cases.length+' meaningful NNA semantic mutants RED');return cases.length;
}
module.exports.mutants=mutants;
if(require.main===module)mutants();
