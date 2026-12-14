'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const q=(p,n=null,i=null,ch=0,v=null)=>cell(17,p,n,i,v,ch);
const key=(n=60,i=1,ch=0,v=63)=>cell(null,null,n,i,v,ch);
const wave=Int8Array.from({length:4096},(_,i)=>((i*73 ^ i>>>2)&255)-128);
function moduleBytes(o={}){return base({speed:3,c5:[8363,8363],channelPan:16,samples:[{pcm:wave},{pcm:wave}],rows:[[q(0x62,60,1,0,63)],[q(0)],[q(0)]],...o});}
const fg=(t,ch=0)=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
// Literal table independently expressed as rational multipliers/addends.
const transforms=[[1,1,0],[1,1,-1],[1,1,-2],[1,1,-4],[1,1,-8],[1,1,-16],[2,3,0],[1,2,0],[1,1,0],[1,1,1],[1,1,2],[1,1,4],[1,1,8],[1,1,16],[3,2,0],[2,1,0]];
function volume(v,kind){const [m,d,a]=transforms[kind],n=Number(BigInt(v)*BigInt(m)/BigInt(d))+a;return n>=128?0:Math.min(64,Math.max(0,n));}
function direct(api=require('../lib/it-voice-effects'),full=true){
 const event=(p,ch=0,n=null,applied=true)=>({channel:ch,applied,command:17,parameter:p,note:n,instrument:null,volume:null});
 const host=()=>Array.from({length:64},()=>({foreground:null,volume:64}));
 const voice=(id=1,ch=0)=>({id,channel:ch,foreground:true,ended:false,mappedNote:60,pitchBase:{c5Speed:8363},volume:63,pitchEnvelopeCents:0});
 let count=0;
 for(const flags of full?[5,13,21,29,37,45,53,61]:[13,29])for(let p=0;p<256;p++)for(const start of full?Array.from({length:65},(_,i)=>i):[0,1,3,31,43,63,64]){
  const a=api.createVoiceEffects(flags),cs=host(),v=voice();v.volume=start;cs[0].foreground=0;let left=p&15,vol=start,g=0;
  for(let tick=0;tick<8;tick++){
   const first=tick===0;const commands=first?[event(p,0,60)]:[];
   a.advance({rowStart:first,tick,commands},cs,[v]);
   if(tick&&--left<=0){left=p&15;vol=volume(vol,p>>4);g++;}
   assert.equal(v.volume,vol,`Q${p.toString(16)} volume ${start}/${tick}`);assert.equal(v.retriggerGeneration||0,g);
   assert.equal(a.getState().channels[0].retriggerCount,left);assert.equal(v.id,1);assert.equal(v.effects.basePeriod,flags&8?2880:428);count++;
  }
  assert.equal(a.getState().sampleVibratoRng.draws,0);
 }
 // All whole-byte memory chains: zero recalls everything, Qx0 and Q0y
 // overwrite BOTH nibbles. No live slave is needed to remember a byte.
 for(let prev=0;prev<256;prev++)for(let next=0;next<256;next++){
  const a=api.createVoiceEffects(13),cs=host();for(const p of [prev,next,0])a.advance({rowStart:true,tick:0,commands:[event(p)]},cs,[]);
  assert.equal(a.getState().channels[0].retriggerMemory,next||prev);assert.equal(a.getState().channels[1].retriggerMemory,undefined);
 }
 for(const ch of [0,1,63]){
  const a=api.createVoiceEffects(13),cs=host(),v=voice(1,ch);cs[ch].foreground=0;
  a.advance({rowStart:true,tick:0,commands:[event(0x93,ch)]},cs,[v]);assert.equal(v.retriggerGeneration,1);assert.equal(v.volume,64);
  a.advance({rowStart:true,tick:0,commands:[event(0x12,ch,60,false)]},cs,[v]);assert.equal(a.getState().channels[ch].retriggerMemory,0x93);
  a.advance({rowStart:true,tick:0,commands:[{...event(0,ch),command:null,parameter:null}]},cs,[v]);
  a.advance({rowStart:true,tick:0,commands:[event(0,ch)]},cs,[v]);assert.equal(a.getState().channels[ch].retriggerCount,2);
  // Detached old NNA tails retain their captured base volume and reset count.
  v.foreground=false;const tail=plain(v),w=voice(2,ch);cs[ch].foreground=1;
  a.advance({rowStart:true,tick:0,commands:[event(0x91,ch,60)]},cs,[v,w]);
  a.advance({rowStart:false,tick:1,commands:[]},cs,[v,w]);assert.equal(w.retriggerGeneration,1);assert.equal(v.retriggerGeneration,tail.retriggerGeneration);assert.equal(v.volume,tail.volume);
  a.reset();assert.equal(a.getState().channels[ch].retriggerMemory,undefined);
 }
 for(const p of [-1,256,1.5,NaN])assert.throws(()=>api.validateCommands([event(p)]),e=>e.code==='INVALID');
 for(let v=193;v<=202;v++)assert.throws(()=>api.validateCommands([{...event(1),volume:v}]),e=>e.code==='UNSUPPORTED');
 return count;
}
function literal(ramp=false,tickCount=9,end=false){
 const pcm=new Float32Array((tickCount*160+(end&&ramp?8:0))*2),vols=[63,63,42,42,28,28,18,18,12,12,12,12];let cursor=0,last=[0,0],old=[0,0];
 for(let f=0;f<tickCount*160;f++){
  const tick=Math.floor(f/160),local=f%160,reset=local===0&&tick>0&&tick<9&&tick%2===0;
  if(reset){cursor=0;old=last;}
  const gain=ramp?Math.min(1,(tick>=9?160:(tick%2)*160+local+1)/8):1;
  const s=wave[Math.min(wave.length-1,Math.floor(cursor+.5))]/128*vols[tick]/64;
  last=[s*.75*gain,s*.25*gain];
  for(let c=0;c<2;c++)pcm[f*2+c]=last[c]+(ramp&&reset||ramp&&local<8&&tick>0&&tick<9&&tick%2===0?old[c]*Math.max(0,(7-local)/8):0);
  cursor+=8363/8000;
 }
 if(end&&ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)pcm[tickCount*320+f*2+c]=last[c]*(7-f)/8;
 return pcm;
}
function suite(api=renderer){
 const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 for(const ramp of [false,true]){
  const a=make({}, {ramp}),out=a.render(1440);assert.deepEqual(plain(out.events.map(t=>fg(t).volume)),[63,63,42,42,28,28,18,18,12]);
  assert.deepEqual(plain(out.events.map(t=>fg(t).retriggerGeneration||0)),[0,0,1,1,2,2,3,3,4]);
  assert(out.events.every(t=>fg(t).id===1));assert.deepEqual(out.pcm,literal(ramp));
  const state=a.getState();assert.equal(state.voice.serial,undefined);assert.equal(state.voice.rng.draws,0);assert.equal(state.voice.volumeSwingRng.draws,0);
  const cursor=state.mixer.voices.find(Boolean).cursor;assert(Math.abs(cursor-160*8363/8000)<1e-10);
  const b=make({}, {ramp}),chunks=[];for(const n of [0,1,159,161,319,3,157,640])chunks.push(b.render(n).pcm);
  assert.deepEqual(Buffer.concat(chunks.map(x=>Buffer.from(x.buffer))),Buffer.from(out.pcm.buffer));assert.deepEqual(plain(b.getState()),plain(state));
  a.reset();assert.deepEqual(a.render(1440).pcm,out.pcm);a.stop();a.reset();assert.deepEqual(a.render(1440).pcm,out.pcm);
 }
 for(const flags of [5,13,21,29,37,45,53,61])for(const speed of [1,3]){
  const rows=[[key()],[q(0x92)],[q(0)],[cell(null,null)],[q(0)],[q(0,67,1)],[q(0)]];
  const a=make({flags,speed,rows}),out=a.render(rows.length*speed*160);let left=0,g=0,id=1,vol=63,mem=0;
  for(const t of out.events){const v=fg(t);if(t.row===5&&t.tick===0){id++;g=0;vol=32;left=2;}
   if([1,2,4,5,6].includes(t.row)){mem=0x92;if(!(t.row===5&&t.tick===0)&&--left<=0){left=2;g++;vol=volume(vol,9);}}
   assert.equal(v.volume,vol);assert.equal(v.id,id);assert.equal(v.retriggerGeneration||0,g);
  }
 }
 // S6 extends the cycle; SE repeats it with the key suppressed. Neither
 // transport tick0 nor a renderer synchronization is a musical note reset.
 {const a=make({speed:1,rows:[[q(0x92,60,1,0,63),cell(19,0x62,null,null,null,1),cell(19,0xe2,null,null,null,2)]]}),out=a.render(1440);
  assert.equal(out.events.length,9);assert(out.events.every(t=>fg(t).id===1));assert.deepEqual(plain(out.events.map(t=>fg(t).retriggerGeneration||0)),[0,0,1,1,2,2,3,3,4]);}
 for(const nna of [0,1,2,3]){
  const o={nna:[nna,nna],random:[17,0],swing:[57,0],vibrato:[[1,64,64,3]],envelopes:[[1,'volume',[[0,64],[50,32]],1]],rows:[[key()],[key(67)],[q(0x92)],[q(0)]]};
  const a=make(o),b=make({...o,rows:o.rows.map(row=>row.map(c=>c[4]===17?cell(null,null):c))});
  const x=a.render(1920),y=b.render(1920),s=a.getState().voice,z=b.getState().voice;
  assert.deepEqual(s.rng,z.rng);assert.deepEqual(s.volumeSwingRng,z.volumeSwingRng);assert.deepEqual(s.effects.sampleVibratoRng,z.effects.sampleVibratoRng);
  for(let i=0;i<x.events.length;i++){const v=fg(x.events[i]),w=fg(y.events[i]);assert.equal(v.id,w.id);for(const field of ['envelopes','fade','fading','sampleReleased','sampleVibrato','pitchBase'])assert.deepEqual(plain(v[field]),plain(w[field]));
   const tails=t=>t.voices.filter(v=>!v.foreground);assert.deepEqual(plain(tails(x.events[i])),plain(tails(y.events[i])));}
  const c=make(o);c.render(997);const tail=c.render(923);const d=make(o);d.render(997);assert.deepEqual(d.render(923).pcm,tail.pcm);assert.deepEqual(plain(d.getState()),plain(c.getState()));
 }
 // Q never revives a physical sample end or a cut; a logical envelope end
 // retains its silent physical cursor and never restarts its envelope/fade.
 for(const stop of [null,254]){const rows=[[key()],[...(stop?[cell(null,null,stop)]:[])],[q(0x91)],[q(0)]];const a=make({rows,samples:[{pcm:[11,22,33],loop:null},{pcm:wave}]});const out=a.render(1920);assert(out.events.slice(1).every(t=>!fg(t)));}
 {const a=make({envelopes:[[1,'volume',[[0,64],[1,0]],1]],rows:[[key()],[q(0x91)]]});const out=a.render(960);assert(out.events.slice(1).every(t=>fg(t).noteEnded));assert(out.pcm.subarray(320).every(v=>v===0));assert.equal(fg(out.events[5]).envelopes.volume.position,5);}
 // Whole-row atomic preflight: later unsupported Q/DCT or Q/G cannot
 // allocate an earlier channel, seed Q memory or draw any random streams.
 for(const extra of [{dct:[1,0],nna:[1,1]},{volume:193}]){
  const a=make({...extra,rows:[[key(),q(0x92,60,1,1,extra.volume??null)]]});assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');assert.equal(a.getState().voice,null);
 }
 // Offset is immutable starting metadata. Q seeks to ZERO only once; it
 // never reuses O01 at the next synchronization or allocates a new note.
 {const a=make({rows:[[cell(15,1,60,1,63)],[q(0x02)],[cell(null,null)]]});a.render(481);const s=a.getState();assert.equal(s.voice.voices[0].sampleOffset,256);assert(s.mixer.voices.find(Boolean).cursor<2);a.render(160);assert(a.getState().mixer.voices.find(Boolean).cursor>160);}
 return true;
}
function mixerSuite(mixer=require('../lib/it-pcm-mixer')){
 // This test uses the same public mixer descriptors as ordinary PCM tests.
 const s={index:1,present:true,flags:81,length:16,bits:8,channels:1,c5Speed:8363,conversion:1,pcm:Int8Array.from({length:16},(_,i)=>i*7),loop:{enabled:true,start:0,end:16,pingPong:true},sustainLoop:{enabled:false,start:0,end:0,pingPong:false}};
 for(const ramp of [false,true]){const m=mixer.createMixer({samples:[s]},{sampleRate:8000,ramp});m.startVoice({id:1,sample:1,note:60,pitchCents:0,volume:1,pan:64});m.render(20);const before=m.getState().voices[0];assert.equal(before.direction,-1);assert(before.cursor%1);m.updateVoice(1,{retrigger:true});const v=m.getState().voices[0];assert.equal(v.cursor,0);assert.equal(v.direction,-1);assert.equal(v.id,1);assert.equal(v.released,false);if(ramp){assert.equal(v.gainL,0);assert(m.getState().tails.some(x=>x!==0));}m.render(1);assert(m.getState().voices[0].cursor>0);}
}
if(require.main===module){const n=direct();suite();suite(browser().renderer);mixerSuite();console.log('PASS Qxy '+n+' literal interval/volume ticks; whole-byte memory/channels/flags/SE/S6/PCM/ramp/NNA/end/lifecycle/UMD');}
module.exports={moduleBytes,direct,suite,mixerSuite,wave,literal,q,volume};
async function publicSuite(module,ramp=0){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
 const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 const a=fixture(module),flags=ramp?0x200:0;
 function load(bytes){const p=a.alloc(bytes.length);a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xCC));return h;}
 function output(bytes){const h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));a.call('BASS_MusicFree',[h]);return pcm;}
 try{
  a.call('BASS_Init',[-1,8000,0,0,0]);
  const bytes=moduleBytes({rows:[[q(0x62,60,1,0,63)],[q(0)],[q(0)],[cell(3,0)]]}),expectedFloat=literal(!!ramp,12,true),expected=Buffer.alloc(expectedFloat.length*2);
  for(let i=0;i<expectedFloat.length;i++)expected.writeInt16LE(Math.trunc(expectedFloat[i]*16384),i*2);
  const h=load(bytes),n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.deepEqual(pcm,expected,'ALL submitted independent Q62 PCM including C00 and zero drain');
  a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);const rec=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
  const path=a.alloc(64);a.put(path,Buffer.from('C:\\retrigger.it\0'));a.vfs.files.set('c:\\retrigger.it',{data:Buffer.from(bytes),attrs:32});const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);a.vfs.files.get('c:\\retrigger.it').data.fill(0xCC);const fn=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(fn).map(r=>r.pcm)),expected);a.call('BASS_MusicFree',[fh]);
  const rows=[[key()],[key(67)],[q(0x93)],[q(0)],[q(0x70)],[q(0)],[q(0x02)],[q(0)],[cell(3,0)]],song={nna:[1,1],rows};
  const l=load(moduleBytes(song)),start=a.records.length;a.call('BASS_ChannelPlay',[l,1]);const got=Buffer.concat(a.records.slice(start).map(r=>r.pcm));
  const expanded=rows.map((row,i)=>i===3?[q(0x93)]:i===5?[q(0x70)]:i===7?[q(0x02)]:row);
  assert.deepEqual(got,output(moduleBytes({...song,rows:expanded})));
  const off=rows.map(row=>row.map(c=>c[4]===17?cell(null,null):c));assert.notDeepEqual(got,output(moduleBytes({...song,rows:off})));
  const wrong=rows.map((row,i)=>i===4?[q(0x73)]:row);assert.notDeepEqual(got,output(moduleBytes({...song,rows:wrong})));
  const rn=a.records.length;a.call('BASS_ChannelPlay',[l,1]);assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r=>r.pcm)),got);
  assert(player.inspect(a.music().records.get(l)).voice.voices.filter(v=>v&&!v.ended).length>=2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,at=a.records.length;a.tick(91);const tail=a.records.slice(at).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
  await registry.restore(snap);a.ms=saved;const st=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(st).map(r=>r.pcm.toString('hex')),tail);assert.equal(registry.digests().audio,digest);
  a.call('BASS_ChannelStop',[l]);assert.equal(a.music().records.get(l).frame,0);a.call('BASS_MusicFree',[l]);
  for(const vector of formatVectors())assert.deepEqual(output(vector.bytes),literalFormat(vector,!!ramp),vector.name+' ALL submitted independent literal Q PCM');
  assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS checkedPE public Q literal/whole-byte memory/OFF/private-memory/file/C00/drain/restart/liveNNA snapshot/stopfree ramp='+ramp);
}
module.exports.publicSuite=publicSuite;
function mutants(){
 const cases=[
 ['whole byte','it-voice-effects','if (p || c.retriggerMemory === undefined) c.retriggerMemory = p;','c.retriggerMemory = p;'],
 ['nibble memory','it-voice-effects','c.retriggerMemory = p;','c.retriggerMemory = ((p >> 4 || (c.retriggerMemory || 0) >> 4) << 4) | ((p & 15) || (c.retriggerMemory || 0) & 15);'],
 ['interval offbyone','it-voice-effects','c.retriggerCount <= 0','c.retriggerCount < 0'],
 ['tick0','it-voice-effects','if (c.command === 17 && !','if (t.tick > 0 && c.command === 17 && !'],
 ['new note','it-voice-effects','if (e.note !== null && slot !== null','if (false && slot !== null'],
 ['scope','it-voice-effects','if (!v.foreground) continue;','if (!v.foreground && c.command !== 17) continue;'],
 ['volume table','it-voice-effects','volume -= 2 ** (kind - 1)','volume -= kind'],
 ['rounding','it-voice-effects','Math.trunc(volume * 2 / 3)','Math.round(volume * 2 / 3)'],
 ['signed clamp','it-voice-effects','volume >= 128 ? 0 : clamp(volume, 0, 64)','clamp(volume, 0, 64)'],
 ['generation','it-voice-effects','v.retriggerGeneration = (v.retriggerGeneration || 0) + 1;','v.retriggerGeneration = 1;'],
 ['reset epoch','it-voice-effects','channels = Array.from','channels = channels || Array.from'],
 ['missing cursor','it-pcm-mixer','v.cursor = 0;','v.cursor = Math.trunc(v.cursor);'],
 ['direction','it-pcm-mixer','v.cursor = 0;','v.cursor = 0; v.direction = 1;'],
 ['no ramp reset','it-pcm-mixer','if (retrigger) {','if (retrigger && !ramp) {'],
 ['sync repeats','it-renderer','generation !== (b.retriggerGeneration || 0)','generation > 0'],
 ['no transport','it-renderer','{retrigger: true}','{retrigger: false}'],
 ];
 for(const [name,file,from,to]of cases){const source=fs.readFileSync(require.resolve('../lib/'+file),'utf8');assert(source.includes(from),name+' anchor');
  assert.throws(()=>{if(file==='it-voice-effects')direct(require('./test-it-voice-effects').browser(source.replace(from,to)).effects,false);
   else if(file==='it-pcm-mixer'){const c={Int8Array,Int16Array,Float32Array,SharedArrayBuffer};require('node:vm').runInNewContext(source.replace(from,to),c);mixerSuite(c.ITPCMMixer);suite(browser({[file]:[from,to]}).renderer);}
   else suite(browser({[file]:[from,to]}).renderer);},undefined,name+' must be RED');
 }
 console.log('PASS '+cases.length+' meaningful Q production mutants RED');
}
if(require.main===module)mutants();
module.exports.mutants=mutants;
function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[q(0x62,60,1,0,63)],[q(0)],[q(0x90)],[q(0)],[cell(null,null,255)],[cell(3,0)]];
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
function formats(){for(const ramp of [false,true])for(const v of formatVectors()){
 const a=renderer.createRenderer(v.bytes,8000,{ramp}),b=renderer.createRenderer(v.baseline,8000,{ramp});const x=a.render(2880),y=b.render(2880);assert.deepEqual(x,y,v.name);assert.deepEqual(a.getState().voice,b.getState().voice,v.name);
 }console.log('PASS Q PCM + full voice state in '+formatVectors().length+' raw signed/unsigned/delta/endian/byte-delta/compressed mono/stereo formats OFF/ON');}
if(require.main===module)formats();module.exports.formatVectors=formatVectors;module.exports.formats=formats;
function literalFormat(vector,ramp=false){
 const {left,right,bits,channels}=vector.literal,out=Buffer.alloc((2880+(ramp?8:0))*4),vols=[63,63,42,42,28,28,29,30,31,32,33,34,34,34,34,34,34,34];let cursor=0,last=[0,0],tail=[0,0],since=0;
 for(let f=0;f<2880;f++){
  const tick=Math.floor(f/160),local=f%160,reset=local===0&&(tick===2||tick===4||tick>=6&&tick<=11);
  if(reset){cursor=0;since=0;tail=last;}
  const gain=ramp?Math.min(1,(since+1)/8):1,index=Math.min(127,Math.floor(cursor+.5)),unit=bits===16?32768:128;
  last=[left[index]/unit*vols[tick]/64*.75*gain,(channels===2?right:left)[index]/unit*vols[tick]/64*.25*gain];
  for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]+(ramp?tail[c]*Math.max(0,(7-since)/8):0))*16384),f*4+c*2);
  cursor=(cursor+8363/8000)%128;since++;
 }
 if(ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]*(7-f)/8)*16384),(2880+f)*4+c*2);
 return out;
}
module.exports.literalFormat=literalFormat;
