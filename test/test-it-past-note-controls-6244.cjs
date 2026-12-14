'use strict';
// Authored synthetic IT modules and independent literal expectations.
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer'),{decode}=require('./test-it-voice-effects');
const {event,tick,fg}=require('./test-it-note-delay-6184.cjs');
const renderer=require('../lib/it-renderer'),voice=require('../lib/it-voice-state');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,v=47,ch=0)=>cell(null,null,n,i,v,ch);
const past=(action,n=null,i=null,v=null,ch=0)=>cell(19,0x70+action,n,i,v,ch);
function moduleBytes(o={}){const b=base({speed:1,nna:[1,1],c5:[8000,8000],channelPan:16,samples:[{pcm:[64,64,64,64]},{pcm:[-64,-64,-64,-64]}],fadeouts:[[1,8],[2,8]],rows:[[key()],[key(64)],[past(0)]],...o,samples:(o.samples||[{pcm:[64,64,64,64]},{pcm:[-64,-64,-64,-64]}]).map(s=>({volume:64,...s}))});b.fill(16,64,128);return b;}
module.exports={moduleBytes,key,past};
function lifecycle(api=voice,full=true){let count=0;
 const hosts=full?Array.from({length:64},(_,i)=>i):[0,17,63];
 for(const flags of [5,13,21,29,37,45,53,61])for(const nna of [0,1,2,3])for(const action of [0,1,2])for(const ch of hosts)for(const newNote of [false,true])for(const enabled of [false,true]){
  const other=(ch+1)%64,f=decode(moduleBytes({flags,nna:[nna,nna],fadeouts:[[1,0],[2,0]],envelopes:enabled?[[1,'volume',[[0,64],[2,32],[8,0]],5,[0,0],[0,0]]]:[]})),a=api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:8});
  a.advance([tick(0,0,[event(key(60,1,47,ch))])]);
  a.advance([tick(1,0,[event(key(64,1,31,ch)),event(key(67,2,17,other))].sort((a,b)=>a.channel-b.channel))]);
  const before=a.getState(),oldForeground=before.channels[ch].foreground,bg=before.voices.filter(v=>v&&!v.ended&&!v.foreground&&v.channel===ch).map(v=>v.id);
  if(newNote&&nna)bg.push(before.voices[oldForeground].id);
  const o=a.advance([tick(2,0,[event(past(action,newNote?69:null,newNote?1:null,null,ch))])]).outputs[0],s=a.getState();
  const current=fg(o,ch),foreign=fg(o,other);assert(current);assert.equal(current.id,newNote?4:(ch<other?2:3));assert.equal(current.keyReleased,false);assert.equal(current.fading,false);assert.equal(current.volume,newNote?64:31);assert.equal(current.envelopes.volume.position,enabled?0:newNote?0:1);
  assert.equal(foreign.note,67);assert.equal(foreign.volume,17);assert.equal(foreign.keyReleased,false);assert.equal(foreign.fading,false);assert.equal(foreign.age,2);
  for(const id of bg){const v=o.voices.find(v=>v.id===id);assert(v);assert.equal(v.foreground,false);assert.equal(v.channel,ch);assert.equal(v.sampleReleased,false);assert.equal(v.releasePending,false);assert.equal(v.volume,v.note===60?47:31);assert.equal(v.pan,64);assert.equal(v.fade,65536);
   if(action===0){assert.equal(v.ended,true);assert.equal(v.endReason,'past-note-cut');assert.equal(v.age,v.note===60?2:1);}
   else{assert.equal(v.ended,false);assert.equal(v.keyReleased,action===1||nna===2);assert.equal(v.envelopeReleased,action===1||nna===2);assert.equal(v.fading,action===2||nna===3);assert.equal(v.envelopes.volume.position,enabled?(action===1||nna===2?(v.note===60&&nna===2?2:1):0):(v.note===60?2:1));}
  }
  assert.equal(s.channels[ch].noteVolume,newNote?64:31);assert.equal(s.channels[ch].pan,64);assert.equal(o.rawCommands[0].parameter,0x70+action);assert.equal(s.rng.draws,0);assert.equal(s.volumeSwingRng.draws,0);assert.equal(s.effects.sampleVibratoRng.draws,0);count++;
 }
 return count;
}
function suite(api=renderer,vapi=voice){const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
 // Literal held envelope release, fade, zero fade and envelope-disabled behavior.
 for(const action of [0,1,2])for(const enabled of [false,true])for(const fade of [0,8,128]){
  const a=make({fadeouts:[[1,fade],[2,fade]],envelopes:enabled?[[1,'volume',[[0,64],[2,32],[8,0]],5,[0,0],[0,0]]]:[],rows:[[key()],[key(64,1,31)],[past(action)]]}),o=a.render(480),v=o.events[2].voices.find(v=>v.id===1);
  assert.equal(fg(o.events[2]).id,2);assert.equal(fg(o.events[2]).volume,31);assert.equal(fg(o.events[2]).pan,64);
  if(!action){assert(v.ended);assert.equal(v.fade,65536);assert.equal(v.envelopes.volume.position,enabled?0:1);assert.equal(o.ended.length,1);assert.equal(o.ended[0].frame,320);}
  else{assert.equal(v.fade,65536-(action===2||!enabled?fade*64:0));assert.equal(v.envelopes.volume.position,enabled?(action===1?1:0):2);assert.equal(v.envelopes.volume.value,enabled&&action===1?48:64);assert.equal(v.sampleReleased,false);assert.equal(v.volume,47);assert.equal(v.pan,64);assert.equal(v.fading,action===2);assert.equal(v.envelopeReleased,action===1);}
 }
 // Normal envelope loop continues after OFF but starts instrument fade.
 // Pan and pitch sustain are released on the same tick as volume sustain.
 for(const action of [1,2])for(const fade of [0,8]){const a=make({fadeouts:[[1,fade]],envelopes:[[1,'volume',[[0,64],[2,32],[8,0]],7,[0,2],[0,0]],[1,'pan',[[0,0],[2,16],[8,32]],5,[0,0],[0,0]],[1,'pitch',[[0,0],[2,2],[8,4]],5,[0,0],[0,0]]],rows:[[key()],[key(64)],[past(action)]]}),o=a.render(480),v=o.events[2].voices.find(v=>v.id===1);assert.equal(v.fade,65536-fade*64);for(const k of ['volume','pan','pitch'])assert.equal(v.envelopes[k].position,action===1?1:0);assert.equal(v.fading,action===2);}
 // An ordinary note on this cell is initialized FIRST: both earlier voices
 // are past notes at the scan; the newly allocated foreground survives.
 for(const action of [0,1,2])for(const note of [69,null,254,255,253]){
  const a=make({rows:[[key()],[key(64,1,31)],[past(action,note,note===69?2:null)]]}),o=a.render(480),t=o.events[2];
  const old=t.voices.find(v=>v.id===1);assert.equal(old.ended,action===0);assert.equal(old.keyReleased,action===1);assert.equal(old.fading,action===2);
  if(note===69){assert.equal(fg(t).id,3);assert.equal(fg(t).sample,2);assert.equal(fg(t).keyReleased,false);assert.equal(fg(t).fading,false);const displaced=t.voices.find(v=>v.id===2);assert.equal(displaced.ended,action===0);assert.equal(displaced.keyReleased,action===1);assert.equal(displaced.fading,action===2);}
  else if(note===254)assert.equal(fg(t),undefined);else {assert.equal(fg(t).id,2);assert.equal(fg(t).keyReleased,note===255);assert.equal(fg(t).fading,note===253);}
 }
 for(const action of [0,1,2])for(const volume of [17,160]){const a=make({fadeouts:[[1,0]],rows:[[key()],[key(64,1,31)],[past(action,69,2,volume)]]}),o=a.render(480),t=o.events[2],v=fg(t);assert.equal(v.id,3);assert.equal(v.volume,volume===17?17:64);assert.equal(v.pan,volume===160?128:64);assert.equal(v.keyReleased,false);assert.equal(v.fading,false);for(const id of [1,2]){const old=t.voices.find(v=>v.id===id);assert.equal(old.volume,id===1?47:31);assert.equal(old.pan,64);}}
 // Past note OFF is a virtual envelope action, unlike explicit keyoff: no
 // sustain-start delay and NO rebinding of the old sample's sustain loop.
 for(const action of [1,2])for(const ping of [false,true]){
  const a=make({samples:[{pcm:[16,32,48,64,80,96,112,0],loop:[0,8],sustain:[2,5,ping]}],fadeouts:[[1,0]],envelopes:[[1,'volume',[[0,64],[2,32],[8,0]],5,[0,0],[0,0]]],rows:[[key()],[key(64,1,31)],[past(action)]]}),o=a.render(480),old=o.events[2].voices.find(v=>v.id===1);
  assert.equal(old.sampleReleased,false);assert.equal(old.releasePending,false);assert.equal(old.envelopes.volume.position,action===1?1:0);assert.equal(old.envelopes.volume.value,action===1?48:64);
  const m=a.getState().mixer.voices.find(v=>v&&v.id===1);assert(m);assert.equal(m.released,false);
 }
 // Literal constant-signal output and bounded8-frame tail, independently of
 // the state assertions above. The new foreground has the opposite signal.
 for(const ramp of [false,true])for(const action of [0,1,2]){
  const a=make({rows:[[key(60,1,64)],[key(60,2,32)],[past(action)],[cell(3,0)]]},{ramp}),o=a.render(640);
  for(let f=0;f<640;f++){let old=.5,now=f>=160?-.25:0;if(ramp){old*=Math.min(1,(f+1)/8);if(f>=160)now*=Math.min(1,(f-159)/8);}if(f>=320){if(action===0)old=ramp&&f<328?.5*(327-f)/8:0;else old*= (65536-(action===2||action===1?512*(Math.floor((f-320)/160)+(ramp?Math.min(1,((f-320)%160+1)/8):1)):0))/65536;}
   const mix=old+now;assert.equal(o.pcm[f*2],Math.fround(mix*.75));assert.equal(o.pcm[f*2+1],Math.fround(mix*.25));}
  assert.equal(o.ended.length,action===0?1:0);
 }
 // Empty/ended/reused slots are never acted on as a past incarnation of
 // their former owner. Physical retirement matches epoch/id/sample together.
 {const f=decode(moduleBytes()),a=vapi.createVoiceState(f.header,f.samples,{effects:true,maxVoices:2});a.advance([tick(0,0,[event(key())])]);a.advance([tick(1,0,[event(key(64))])]);const s=a.getState(),old=s.voices.find(v=>v.id===1),end={epoch:s.epoch,slot:old.slot,id:old.id,sample:old.sample,frame:1,cursor:4};assert(a.retireSampleEnd(end));a.advance([tick(2,0,[event(key(67,1,17,1))])]);assert.equal(a.retireSampleEnd(end),false);const o=a.advance([tick(3,0,[event(past(0))])]).outputs[0];assert.equal(fg(o,1).note,67);assert.equal(fg(o).id,2);}
 for(const action of [0,1,2]){const a=make({rows:[[past(action)],[key()],[past(action)]]}),o=a.render(480);assert.equal(o.events[0].voices.length,0);assert.equal(fg(o.events[2]).id,1);assert.equal(fg(o.events[2]).keyReleased,false);assert.equal(fg(o.events[2]).fading,false);}
 // S00 recalls a whole byte in BOTH transport and lifecycle. S6/SC/SD must
 // replace that memory instead of reviving an obsolete past-note command.
 for(const action of [0,1,2])for(const sub of [0x61,0xc1,0xd1,0xe1,0x80]){
  const a=make({speed:2,rows:[[key()],[past(action,64,1,31)],[cell(19,sub)],[cell(19,0,67,2,17)]]}),o=a.render(2000);const recalls=o.events.filter(t=>t.row===3);assert(recalls.length);assert.equal(recalls[0].commands[0].parameter,0);if(sub===0xc1)assert.equal(fg(recalls[1]),undefined);if(sub===0xd1)assert.equal(fg(recalls[0]).note,64);}
 for(const action of [0,1,2]){const a=make({fadeouts:[[1,0]],rows:[[key()],[past(action,64,1,31)],[cell(19,0,69,2,17)]]}),o=a.render(480),t=o.events[2];assert.equal(t.commands[0].parameter,0);assert.equal(fg(t).id,3);const v=t.voices.find(v=>v.id===2);assert.equal(v.ended,action===0);assert.equal(v.keyReleased,action===1);assert.equal(v.fading,action===2);}
 for(const action of [0,1,2]){const a=make({speed:1,rows:[[cell(19,0x61)],[past(action,60,1,47)],[cell(19,0,64,1,31)],[cell(3,0)]]}),o=a.render(800);assert.equal(o.events.filter(t=>t.row===0).length,2);assert.equal(o.events.filter(t=>t.row===1).length,1);assert.equal(o.events.filter(t=>t.row===2).length,1);assert.equal(fg(o.events.find(t=>t.row===2)).id,2);}
 // SE reinitializes S with note/volume fields masked. No new incarnation,
 // default/RNG reset, double fade decrement or foreground release on repeats.
 for(const action of [0,1,2])for(const fine of [0,2])for(const repeat of [1,2]){
  const a=make({speed:2,rows:[[key()],[past(action,64,1,31),cell(19,0x60+fine,null,null,null,1),cell(19,0xe0+repeat,null,null,null,2)],[cell(3,0)]]}),o=a.render(160*(2+(2+fine)*(repeat+1))),all=o.events.filter(t=>t.row===1);assert.equal(all.length,(2+fine)*(repeat+1));for(const t of all){assert.equal(fg(t).id,2);assert.equal(fg(t).volume,31);assert.equal(fg(t).keyReleased,false);assert.equal(fg(t).fading,false);const v=t.voices.find(v=>v.id===1);if(action===0)assert(v.ended);else assert.equal(v.fade,65536-512*(all.indexOf(t)+1));}}
 // Independent SC/SD/Q channels do not expand S7 ownership. A snapshot
 // frontier contains actual delayed and live past voices, rebuilt exactly.
 for(const ramp of [false,true])for(const frontier of [319,320,321,639,641]){
  const o={speed:2,rows:[[key(),key(67,1,31,1),key(72,2,17,2)],[key(64),cell(19,0xd1,69,1,31,1),cell(17,0x92,null,null,null,2)],[past(1),cell(19,0xc1,null,null,null,1)],[past(2)],[cell(3,0)]]},a=make(o,{ramp}),b=make(o,{ramp});a.render(1);a.render(frontier-1);b.render(frontier);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(a.render(1000),b.render(1000));assert.deepEqual(a.getState(),b.getState());a.reset();b.reset();assert.deepEqual(a.render(frontier),b.render(frontier));a.stop();a.reset();assert.deepEqual(a.render(frontier).pcm,make(o,{ramp}).render(frontier).pcm);
 }
 // Other-channel PAST voices are semantic controls, including multiple
 // generations whose own foreground and base controls differ.
 for(const action of [0,1,2]){const a=make({fadeouts:[[1,0],[2,0]],rows:[[key(60,1,47),key(65,2,23,1)],[key(64,1,31),key(67,2,19,1)],[key(69,1,29),key(72,2,17,1)],[past(action)]]}),o=a.render(640),t=o.events[3];for(const id of [1,3]){const v=t.voices.find(v=>v.id===id);assert.equal(v.ended,action===0);assert.equal(v.keyReleased,action===1);assert.equal(v.fading,action===2);}for(const id of [2,4,6]){const v=t.voices.find(v=>v.id===id);assert.equal(v.channel,1);assert.equal(v.ended,false);assert.equal(v.keyReleased,false);assert.equal(v.fading,false);assert.equal(v.fade,65536);assert.equal(v.pan,64);assert.equal(v.volume,id===2?23:id===4?19:17);}assert.equal(fg(t).id,5);assert.equal(fg(t).volume,29);}
 // Applied=false cannot seed memory or perform a past action. Muted is
 // descriptive and does not suppress an applied command.
 for(const action of [0,1,2])for(const applied of [false,true]){const f=decode(moduleBytes({fadeouts:[[1,0]]})),a=vapi.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(key())])]);a.advance([tick(1,0,[event(key(64))])]);const e=event(past(action));e.applied=applied;e.muted=true;const o=a.advance([tick(2,0,[e])]).outputs[0],v=o.voices.find(v=>v.id===1);assert.equal(v.ended,applied&&action===0);assert.equal(v.keyReleased,applied&&action===1);assert.equal(v.fading,applied&&action===2);}
 // Dead incarnation stays physically retired, even when its slot is not reused.
 {const f=decode(moduleBytes()),a=vapi.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});a.advance([tick(0,0,[event(key())])]);a.advance([tick(1,0,[event(key(64))])]);const v=a.getState().voices[0];assert(a.retireSampleEnd({epoch:a.getState().epoch,slot:v.slot,id:v.id,sample:v.sample,frame:13,cursor:4}));const o=a.advance([tick(2,0,[event(past(0))])]).outputs[0],dead=o.voices.find(v=>v.id===1);assert.equal(dead.endReason,'sample-end');assert.equal(dead.sampleEndFrame,13);assert.equal(dead.age,2);}
 // Host vibrato and per-sample vibrato retain independent phases and bases.
 for(const action of [1,2]){const rows=[[cell(8,0x48,60,1,47)],[key(64,1,31)],[past(action)]],opts={speed:2,vibrato:[[1,3,7,0]]},a=make({...opts,rows}),b=make({...opts,rows:[rows[0],rows[1],[cell(null,null)]]});const x=a.render(960),y=b.render(960);for(let t=4;t<6;t++)for(const v of x.events[t].voices){const w=y.events[t].voices.find(w=>w.id===v.id);assert.equal(v.effects.basePeriod,w.effects.basePeriod);assert.equal(v.effects.phase,w.effects.phase);assert.deepEqual(plain(v.sampleVibrato),plain(w.sampleVibrato));}}
 // All refusals preflight the WHOLE row before memory/defaults/NNA/RNG.
 for(const bad of [...Array.from({length:13},(_,i)=>past(i+3,60,1,null,1)),past(0,null,1,null,1),past(1,255,1,null,1),...[65,74,85,104,105,124,193,202,203,212].map(v=>past(1,60,1,v,1))]){
  const f=decode(moduleBytes({random:[13,13],swing:[57,57]})),a=vapi.createVoiceState(f.header,f.samples,{effects:true}),before=a.getState();assert.throws(()=>a.advance([tick(0,0,[event(key()),event(bad)])]),e=>e.code==='UNSUPPORTED');const after=a.getState();after.status=before.status;assert.deepEqual(plain(after),plain(before));
 }
 for(const action of [0,1,2]){const a=make({dct:[1,0],rows:[[past(action,60,1)]]});assert.throws(()=>a.render(1),e=>e.code==='UNSUPPORTED');}
 // Inspection is copied; empty default state gains no field or RNG draw.
 {const a=make(),s=a.getState();assert.equal(s.voice.effects.channels[0].parameter,0);assert.equal(s.voice.delayedNotes,undefined);a.render(320);const before=plain(a.getState()),copy=a.getState();copy.voice.voices[0].envelopes.volume.position=999;copy.voice.voices[0].channel=63;assert.deepEqual(plain(a.getState()),before);}
 return true;
}
Object.assign(module.exports,{lifecycle,suite});
if(require.main===module){console.log('PASS '+lifecycle()+' literal channel/voice/lifecycle vectors');suite();const b=browser();suite(b.renderer,b.voice);}
function formatVectors(action=0){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[key(60,1,32)],[key(60,1,16)],[past(action)],[cell(null,null)],[cell(3,0)]];
 for(const bits of [8,16])for(const channels of [1,2]){
  const left=Array.from({length:128},(_,i)=>bits===8?(i*73)%256-128:(i*1073)%65536-32768),right=[...left].reverse(),samples=channels===1?[{pcm:left,loop:[0,128]},{pcm:left,loop:[0,128]}]:[{left,right,loop:[0,128]},{left:right,right:left,loop:[0,128]}],first=result.length,o={rows,samples,nna:[1,1],speed:1,channelPan:16,c5:[8000,8000],literal16:bits===16,fadeouts:[[1,8],[2,8]]};
  const b=channels===2?stereo.moduleBytes(o,bits):bits===16?signed.moduleBytes(o):raw8.moduleBytes(o);result.push({name:`signed${bits}x${channels}`,bytes:b,baseline:b});
  for(const [name,bytes]of [['unsigned',unsigned.moduleBytes(o,bits,channels)],['delta',delta.moduleBytes(o,bits,channels)]])result.push({name:`${name}${bits}x${channels}`,bytes,baseline:b});
  if(bits===16)for(const mode of [2,3]){endian.setMode(mode);result.push({name:`endian${mode}x${channels}`,bytes:endian.moduleBytes(o,bits,channels),baseline:b});}
  if(channels===2)for(const mode of [214,215])result.push({name:`compressed${mode}-${bits}x2`,bytes:comp.moduleBytes(o,bits,mode),baseline:b});
  if(channels===1&&bits===16)for(const [name,bytes]of [['byteDelta',byte.moduleBytes(o)],['compressed16',comp16.moduleBytes(o)]])result.push({name,bytes,baseline:b});
  for(let i=first;i<result.length;i++)result[i].literal={left,right,bits,channels,action};
 }
 assert.equal(result.length,22);return result;
}
function literalFormat(vector,ramp=false,loop=false,format=0,mono=false,interpolation='nearest'){
 const {left,right,bits,channels,action}=vector.literal,count=loop?4096:800+(ramp?8:0),out=Buffer.alloc(count*(format===256?4:format===1?1:2)*(mono?1:2)),unit=bits===16?32768:128;let last=[0,0],released=[0,0],oldCursor=0,newCursor=0,tailCursor=0;
 // C5=8000 quantizes to tuning128=-98 (truncation toward zero).
 const step=(428*8363/8000)/(13696/2**((60-98/128)/12));
 const sample=(wave,cursor)=>{const index=Math.floor(cursor);return interpolation==='linear'? (wave[index]+(wave[(index+1)%128]-wave[index])*(cursor-index))/unit:wave[Math.min(127,Math.floor(cursor+.5))]/unit;};
 const write=(value,f,c)=>{const index=f*(mono?1:2)+c;return format===256?out.writeFloatLE(Math.fround(value+0)/2,index*4):format===1?out.writeUInt8(128+Math.max(-128,Math.min(127,Math.trunc((mono?value:Math.fround(value))*64))),index):out.writeInt16LE(Math.max(-32768,Math.min(32767,Math.trunc((mono?value:Math.fround(value))*16384))),index*2);};
 for(let f=0;f<count;f++){
  const local=loop?f%800:f;let values;
  if(loop){
   // C00 looping repeats the transport, keeping NNA voices. At each cycle
   // A is disowned by B; the preceding cycle's B is disowned by A. Their
   // first past-note command is respectively 320 and 960 frames after birth.
   values=[0,0];for(let birth=0;birth<=f;birth+=160){if(birth%800!==0&&birth%800!==160)continue;const isA=birth%800===0,age=f-birth,commandAge=isA?320:960,volume=isA?.5:.25;
    if(action===0&&age>=commandAge){if(ramp&&age<commandAge+8){const cursor=((commandAge-1)*step)%128;for(let c=0;c<2;c++)values[c]+=sample(c===1&&channels===2?right:left,cursor)*volume*(c===0?.75:.25)*(commandAge+7-age)/8;}continue;}
    const after=age-commandAge,target=after<0?1:1-(Math.floor(after/160)+1)/128,previous=after<0?1:target+1/128,fade=after<0||!ramp?target:previous+(target-previous)*Math.min(1,(after%160+1)/8),attack=ramp?Math.min(1,(age+1)/8):1;
    // Repeated nearest coordinates cannot reach a half-frame boundary in
    // this finite 4096-frame literal. Multiplication has the same index.
    const cursor=(age*step)%128;for(let c=0;c<2;c++)values[c]+=sample(c===1&&channels===2?right:left,cursor)*volume*fade*attack*(c===0?.75:.25);
   }
  }
  else if(local>=800)values=last.map(x=>x*(7-(local-800))/8);
  else{
   if(local===0){oldCursor=0;newCursor=0;if(f)released=last.slice();}
   const age=Math.floor((local-320)/160)+1,gain=local<320?1:action===0?0:(65536-512*(age-1+(ramp?Math.min(1,((local-320)%160+1)/8):1)))/65536;
   values=[0,1].map(c=>{const wave=c===1&&channels===2?right:left,pan=c===0?.75:.25;
    const old=sample(wave,oldCursor)*.5*gain*(ramp?Math.min(1,(local+1)/8):1),now=local<160?0:sample(wave,newCursor)*.25*(ramp?Math.min(1,(local-159)/8):1),tail=ramp&&action===0&&local>=320&&local<328?sample(wave,tailCursor)*.5*(327-local)/8:0;
    return (old+now)*pan+tail*pan;
   });if(local===319)tailCursor=oldCursor;oldCursor=(oldCursor+step)%128;if(local>=160)newCursor=(newCursor+step)%128;last=values.slice();
   if(ramp&&f>=800&&local<8)values=values.map((x,c)=>x+released[c]*(7-local)/8);
  }
  if(mono)write((Math.fround(values[0])+Math.fround(values[1]))/2,f,0);else for(let c=0;c<2;c++)write(values[c],f,c);
 }
 return out;
}
function formats(api=renderer){for(const action of [0,1,2])for(const ramp of [false,true])for(const v of formatVectors(action))for(const interpolation of ['nearest','linear']){
 const a=api.createRenderer(v.bytes,8000,{ramp,interpolation}),b=api.createRenderer(v.baseline,8000,{ramp,interpolation}),x=a.render(800),y=b.render(800);assert.deepEqual(x,y);assert.deepEqual(a.getState(),b.getState());const pcm=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((s,i)=>pcm.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(pcm,literalFormat(v,ramp,false,0,false,interpolation).subarray(0,3200),v.name+' ALL literal '+action+'/'+ramp+'/'+interpolation);
 }console.log('PASS3 past controls/22 formats ALL literal PCM nearest+optionalJSlinear OFF/ON');}
Object.assign(module.exports,{formatVectors,literalFormat,formats});
async function publicSuite(module){
 const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part'),a=fixture(module),vectors=[0,1,2].flatMap(formatVectors),capacity=Math.max(65536,...vectors.map(v=>v.bytes.length)),input=a.alloc(capacity),filePath=a.alloc(64),threads=Array.from({length:16},(_,i)=>a.thread(i+1));
 function load(bytes,flags,t=a.e){assert(bytes.length<=capacity);a.put(input,bytes);const h=a.call('BASS_MusicLoad',[1,input,0,0,bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(input,Buffer.alloc(bytes.length,0xcc));return h;}
 try{a.call('BASS_Init',[-1,8000,0,0,0]);
 for(const format of [0,256,1])for(const bits of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204])for(const mono of [false,true]){
  const flags=bits|format|(mono?2:0),ramp=!!(bits&0x200),loop=!!(bits&4);
  for(let j=0;j<vectors.length;j++){
   const v=vectors[j],t=threads[j%16];assert.equal(a.call('GetCurrentThreadId',[],t),j%16+1);const h=load(v.bytes,flags,t),expected=literalFormat(v,ramp,loop,format,mono);
   for(let restart=0;restart<2;restart++){const n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected,v.name+'/'+v.literal.action+'/'+format+'/'+bits+'/'+mono);}
   if(!loop){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h],t),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}
   assert.equal(a.call('BASS_ChannelStop',[h],t),1);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);
  }
  const v=vectors[0];a.put(filePath,Buffer.from('C:\\pastnote.it\0'));a.vfs.files.set('c:\\pastnote.it',{data:Buffer.from(v.bytes),attrs:32});const h=a.call('BASS_MusicLoad',[0,filePath,0,0,0,flags,8000]);assert.equal(h>>>24,0xb3);a.vfs.files.get('c:\\pastnote.it').data.fill(0xcc);const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literalFormat(v,ramp,loop,format,mono));a.call('BASS_MusicFree',[h]);
 }
 for(const flags of [0,0x200,256,0x300,1,0x201,2,0x202]){
  const pending=moduleBytes({speed:9,rows:[[key()],[key(64)],[past(1),cell(19,0xdf,60,2,17,1),cell(19,0x6f,null,null,null,2)],[past(2)],[past(0)],[cell(3,0)]]}),h=load(pending,flags);a.call('BASS_ChannelPlay',[h,1]);const st=player.inspect(a.music().records.get(h));assert(st.voice.delayedNotes.some(d=>!d.fired));assert(st.voice.voices.filter(v=>v&&!v.ended).length>=2);
  const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(400);const continuation=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=saved;const again=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);a.call('BASS_ChannelStop',[h]);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
 }
 a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}
 console.log('PASS S70..72 checkedPE/TIDs1..16/22formats/8flag combinations/ALLliteralPCM16+FLOAT+8BIT+MONO/private inputs destroyed/restart/C00tail/zeroend/pendingSD+liveNNA snapshot/stopfree');
}
module.exports.publicSuite=publicSuite;
if(require.main===module)formats();

function mutants(){const cases=[
 ['owner','it-voice-state','past.channel !== e.channel','past.channel === e.channel'],
 ['foreground','it-voice-state','past.foreground || past.channel','false || past.channel'],
 ['new-row-order','it-voice-state','past.ended || past.foreground','past.ended || past === prev || past.foreground'],
 ['older-voice','it-voice-state','past.ended || past.foreground','past.ended || past.id === 1 || past.foreground'],
 ['cut-off','it-voice-state',"end(past, 'past-note-cut');",'off(past, false);'],
 ['off-fade','it-voice-state','off(past, false);','past.fading = true;'],
 ['off-sample','it-voice-state','off(past, false);','off(past, true);'],
 ['fade-off','it-voice-state','else past.fading = true;','else off(past, false);'],
 ['duplicate','it-voice-state','else past.fading = true;','else {past.fading = true;past.fade -= past.fadeStep;}'],
 ['default-reset','it-voice-state','else past.fading = true;','else {past.fading = true;past.volume=64;past.pan=128;}'],
 ['dead-incarnation','it-voice-state','!past || past.ended || past.foreground','!past || past.foreground'],
 ['copy','it-voice-state','envelopes: Object.fromEntries(kinds.map(k => [k, {...v.envelopes[k]}]))','envelopes: v.envelopes'],
 ['S00-transport','it-sequencer','(p >= 0x70 && p <= 0x72) || ',''],
 ['S00-effect','it-voice-effects','if (e.command === 19 && p) specialMemory.set(e.channel, p);','if (e.command === 19 && p && (p < 0x70 || p > 0x72)) specialMemory.set(e.channel, p);']
 ];const b=browser();suite(b.renderer,b.voice);for(const[name,file,from,to]of cases){const b=browser({[file]:[from,to]});let red;try{lifecycle(b.voice,false);suite(b.renderer,b.voice);}catch(e){red=e;}assert(red,name+' semantic RED');assert.equal(red.code,'ERR_ASSERTION',name+' must reach literal semantic assertion');}console.log('PASS '+cases.length+' meaningful past-note semantic mutants RED');return cases.length;}
module.exports.mutants=mutants;
if(require.main===module)mutants();
