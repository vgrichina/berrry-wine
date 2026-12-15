'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,vol=64)=>cell(null,null,n,i,vol,ch);
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===0);
// CC0 authored IT214 compressed samples; no retained-run inputs.
function moduleBytes(o={}) {return base({speed:3,rows:[[cell(13,32,60,1,64)],[cell(14,2)],[cell(14,0)]],...o});}
// Independent command-class table, including literal FF and coarse F endpoints.
// This models the pinned IT channel-volume contract, not D or P arithmetic.
function referenceDelta(p,t) {
  if(p===0xff)return t===0?15:0;
  if(p%16===0)return t===0?0:p/16;
  if(p<16)return t===0?0:-p;
  if(p%16===15)return t===0?Math.floor(p/16):0;
  if(p>=0xf1)return t===0?-(p-0xf0):0;
  return 0;
}
function matrix(api=require('../lib/it-voice-effects')) {
  let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const initial of [0,1,15,32,49,63,64])
    for(const speed of [1,3])for(const active of [false,true])for(let p=0;p<256;p++) {
      const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({volume:64,foreground:null}));
      cs[0]={volume:initial,foreground:active?0:null};
      const vs=active?[{id:1,channel:0,foreground:true,ended:false,volume:53,channelVolume:initial,mappedNote:60,pitchBase:{c5Speed:8000}}]:[];
      let expected=initial;
      for(let tick=0;tick<speed;tick++) {
        e.advance({rowStart:!tick,tick,commands:tick?[]:[{channel:0,applied:true,volume:null,command:14,parameter:p,note:null}]},cs,vs);
        expected=Math.max(0,Math.min(64,expected+referenceDelta(p,tick)));
        assert.equal(cs[0].volume,expected,`N${p.toString(16)} tick${tick} init${initial} flags${flags}`);
        if(active){assert.equal(vs[0].channelVolume,expected);assert.equal(vs[0].volume,53);assert.equal(vs[0].id,1);}
        count++;
      }
      assert.equal(e.getState().channels[0].channelVolumeMemory,p);assert.equal(e.getState().sampleVibratoRng.draws,0);
    }
  // N reads host memory, not a stale/different slave gain. A zero-distance
  // recalled slide still copies the host gain on later ticks. Ended slots
  // cannot be revived, and a disowned slave on the same host is untouched.
  for(const parameter of [0,2,0x20,0xff,0x12])for(const ended of [false,true]) {
    const e=api.createVoiceEffects(13),cs=Array.from({length:64},()=>({volume:32,foreground:null}));cs[0].foreground=0;
    const v={id:1,channel:0,foreground:true,ended,volume:53,channelVolume:48,mappedNote:60,pitchBase:{c5Speed:8000}},tail={...v,id:2,foreground:false,ended:false};
    const vs=[v,tail];let host=32,slave=48;
    for(let tick=0;tick<3;tick++){
      e.advance({rowStart:!tick,tick,commands:tick?[]:[{channel:0,applied:true,volume:null,command:14,parameter,note:null}]},cs,vs);
      host=Math.max(0,Math.min(64,host+referenceDelta(parameter,tick)));
      if(!ended&&((parameter===0&&tick>0)||referenceDelta(parameter,tick)!==0))slave=host;
      assert.equal(cs[0].volume,host);assert.equal(v.channelVolume,slave);assert.equal(tail.channelVolume,48);
    }
  }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal channel/voice gain and PCM BEFORE whole-signal comparisons.
  for(const [command,p,expected] of [[13,0,[0,0,0]],[13,64,[64,64,64]],[13,32,[32,32,32]],
    [13,65,[40,40,40]],[13,255,[40,40,40]],
    [14,0x02,[40,38,36]],[14,0x20,[40,42,44]],[14,0x2f,[42,42,42]],
    [14,0xf2,[38,38,38]],[14,0xff,[55,55,55]],[14,0xf0,[40,55,64]],
    [14,0x0f,[40,25,10]],[14,0x12,[40,40,40]],[14,0,[40,40,40]]]) {
    const r=make({channelVolume:40,rows:[[cell(command,p,60,1,64)]],samples:[{pcm:[64,64,64,64]}]}),out=r.render(480);
    assert.deepEqual(plain(out.events.map(t=>fg(t).channelVolume)),expected);
    for(let i=0;i<3;i++){assert.equal(fg(out.events[i]).volume,64);assert.deepEqual(Array.from(out.pcm.slice(i*320,i*320+2)),[expected[i]/256,expected[i]/256]);}
    assert.equal(r.getState().voice.channels[0].volume,expected[2]);
    assert.equal(r.getState().voice.rng.draws,0);assert.equal(r.getState().voice.volumeSwingRng.draws,0);
  }
  for(let p=0;p<256;p++) {const r=make({channelVolume:19,rows:[[cell(13,p,60,1,64)]]}),out=r.render(1);assert.equal(fg(out.events[0]).channelVolume,p<=64?p:19);assert.equal(r.getState().voice.channels[0].volume,p<=64?p:19);}
  for(const [initial,p,expected] of [[0,2,[0,0,0]],[64,0x20,[64,64,64]],[1,0xf2,[0,0,0]],[63,0x2f,[64,64,64]]]) {
    assert.deepEqual(plain(make({channelVolume:initial,rows:[[cell(14,p,60,1,64)]]}).render(480).events.map(t=>fg(t).channelVolume)),expected);
  }
  for(const p of [2,0x20,0x0f,0xf0,0x2f,0xf2,0xff,0x12])assert.equal(fg(make({channelVolume:32,speed:1,rows:[[cell(14,p,60,1,64)]]}).render(160).events[0]).channelVolume,({47:34,242:30,255:47})[p]??32);
  // N memory survives unrelated effect bytes, M, empty rows and song repeat.
  const rows=[[cell(14,2,60,1,64)],[cell(14,0)],[],[cell(4,3)],[cell(5,4)],[cell(6,5)],
    [cell(7,6)],[cell(8,0x48)],[cell(16,0x20)],[cell(13,32)],[cell(14,0)]];
  let r=make({speed:2,rows}),out=r.render(rows.length*320);
  assert.deepEqual(plain(out.events.slice(0,6).map(t=>fg(t).channelVolume)),[64,62,62,60,60,60]);
  assert.deepEqual(plain(out.events.slice(-4).map(t=>fg(t).channelVolume)),[32,32,32,30]);
  let st=r.getState().voice.effects.channels[0];assert.equal(st.channelVolumeMemory,2);assert.equal(st.volumeMemory,3);assert.equal(st.pitchMemory,6);assert.equal(st.portamentoMemory,6);assert.equal(st.panSlideMemory,0x20);assert.equal(st.speed,4);
  for(const [byte,expected] of [[0x2f,[34,34,36,36,36,36,38,38]],[0x12,[32,32,32,32,32,32,32,32]]]){
    r=make({channelVolume:32,speed:2,rows:[[cell(14,byte,60,1,64)],[cell(14,0)],[],[cell(14,0)]]});out=r.render(1280);assert.deepEqual(plain(out.events.map(t=>fg(t).channelVolume)),expected);assert.equal(r.getState().voice.effects.channels[0].channelVolumeMemory,byte);
  }
  r=make({channelVolume:40,speed:2,rows:[[cell(14,0,60,1,64)],[cell(14,2)],[cell(2,0)]]},{repeat:1});out=r.render(1280);
  assert.deepEqual(plain(out.events.map(t=>fg(t).channelVolume)),[40,40,40,38,38,38,38,36]);
  r.stop();r.reset();assert.deepEqual(plain(r.render(320).events.map(t=>fg(t).channelVolume)),[40,40]);
  r=make({speed:2,rows:[[cell(13,32),cell(13,24,null,null,null,1)],[cell(14,2),cell(14,0x20,null,null,null,1)],[cell(14,0),cell(14,0,null,null,null,1)],[key(),key(60,1,1)]]});out=r.render(1280);
  assert.equal(out.events[0].voices.length,0);assert.equal(fg(out.events[6]).channelVolume,28);assert.equal(out.events[6].voices.find(v=>v.channel===1).channelVolume,28);
  st=r.getState().voice.effects.channels;assert.equal(st[0].channelVolumeMemory,2);assert.equal(st[1].channelVolumeMemory,0x20);assert(!('channelVolumeMemory' in st[2]));
  // Trigger defaults/RV/PPS precede M/N; envelope/fade and global gain follow.
  for(const cmd of [13,14]) {
    r=make({channelVolume:48,globalVolume:96,secondVolume:83,pps:[8,0],random:[13,0],swing:[100,0],
      samples:[{pcm:[64,64,64,64],volume:29,globalVolume:41}],envelopes:[[1,'volume',[[0,39]],1],[1,'pan',[[0,16]],1]],
      rows:[[cell(cmd,cmd===13?24:0xf8,68,1,37)]]});out=r.render(1);const v=fg(out.events[0]);
    assert.equal(v.channelVolume,cmd===13?24:40);assert.equal(v.volume,37);assert.equal(v.volumeQ16,1477632);assert.equal(v.volumeSwing.gain,48);assert.equal(v.pan,160);assert.equal(v.pan256,184);
    assert.deepEqual(Array.from(out.pcm),cmd===13?[0.005225077271461487,0.013352975249290466]:[0.008708462119102478,0.022254958748817444]);
    assert.equal(r.getState().voice.rng.draws,1);assert.equal(r.getState().voice.volumeSwingRng.draws,1);
  }
  r=make({globalVolume:95,envelopes:[[1,'volume',[[0,39]],1]],samples:[{pcm:[64,64,64,64]}],rows:[[cell(13,23,60,1,37)]]});out=r.render(1);
  assert.deepEqual(Array.from(out.pcm),[0.02349134534597397,0.02349134534597397]);
  r=make({globalVolume:95,speed:1,fadeouts:[[1,16]],envelopes:[[1,'volume',[[0,39]],1]],samples:[{pcm:[64,64,64,64]}],rows:[[cell(13,23,60,1,37)],[cell(14,0,253)]]});out=r.render(161);
  assert.equal(fg(out.events[1]).fade,64512);assert.equal(fg(out.events[1]).channelVolume,23);
  assert.deepEqual(Array.from(out.pcm.slice(320,322)),[0.023124292492866516,0.023124292492866516]);
  // Inherited/captured channel gain is per incarnation, for ALL active NNAs.
  for(const nna of [1,2,3]) {
    const o={speed:2,nna:[nna,0],fadeouts:[[1,4]],envelopes:[[1,'volume',[[0,64],[16,48]],1]],
      rows:[[cell(13,48,60,1,64)],[cell(13,24,60,1,64)],[cell(14,2)],[cell(14,0x2f,60,1,64)],[cell(13,0)]]};
    r=make(o);out=r.render(1600);
    const at=out.events[8],old=at.voices.find(v=>v.id===1),tail=at.voices.find(v=>v.id===2),cur=fg(at);
    assert(old&&!old.ended);assert(tail&&!tail.ended);assert.equal(old.channelVolume,48);assert.equal(tail.channelVolume,22);assert.equal(cur.channelVolume,0);assert.equal(cur.id,3);assert.equal(old.foreground,false);assert.equal(tail.foreground,false);assert.equal(cur.foreground,true);
    assert.equal(old.age,9);assert.equal(tail.age,7);assert.equal(old.envelopes.volume.position,8);assert.equal(tail.envelopes.volume.position,6);
    assert.equal(old.sampleReleased,false);assert.equal(old.envelopeReleased,nna===2);if(nna===3)assert(old.fade<65536);
    // Same exact old incarnations/envelope/fade/cursor survive foreground mute.
    const off=make({...o,rows:o.rows.slice(0,4).concat([[]])}).render(1600);
    for(const id of [1,2])assert.deepEqual(plain(out.events[9].voices.find(v=>v.id===id)),plain(off.events[9].voices.find(v=>v.id===id)));
    assert(out.pcm[1280]>0); // audible tails remain while foreground is muted
  }
  // Gain-zero foreground still advances its sample, envelope and lifetime.
  for(const command of [13,14]){
    r=make({rows:[[cell(command,command===13?0:0xf8,60,1,0)]]});out=r.render(480);assert.equal(fg(out.events[2]).age,3);assert.equal(fg(out.events[2]).channelVolume,command===13?0:56);assert(out.pcm.every(x=>x===0));
  }
  const finite={speed:2,samples:[{pcm:[64,64,64,64],loop:null}],rows:[[key()],[cell(13,0)],[cell(14,0x2f)],[key()]]};
  r=make(finite,{maxVoices:1});out=r.render(1280);assert.deepEqual(plain(out.ended.map(e=>[e.id,e.frame])),[[1,4],[2,964]]);assert.equal(out.events[5].voices[0].channelVolume,64);assert.equal(fg(out.events[6]).channelVolume,2);assert.equal(fg(out.events[6]).id,2);
  const mute=make({...finite,rows:[[cell(13,0,60,1,64)],[],[],[]]}).render(1280);assert.equal(mute.ended[0].frame,4);assert.equal(mute.ended[0].reason,'sample-end');
  {const p=make({rows:[[cell(13,0,60,1,64)]]}),q=make({rows:[[key()]]});p.render(317);q.render(317);const x=p.getState().mixer.voices.filter(Boolean)[0],y=q.getState().mixer.voices.filter(Boolean)[0];assert.equal(x.cursor,y.cursor);assert.equal(x.step,y.step);assert.equal(x.id,y.id);assert.equal(x.released,y.released);}
  r=make({speed:2,maps:[[1,61,61,0]],rows:[[key()],[cell(13,24,61,1)]]});out=r.render(640);assert.equal(fg(out.events[3]).id,1);assert.equal(fg(out.events[3]).channelVolume,24);
  // Supported G keeps the incarnation/cursor; channel gain writes do not
  // replace G memory. Retrigger's departing NNA gain is captured BEFORE M.
  for(const flags of [13,45]){r=make({flags,speed:2,rows:[[cell(13,40,60,1,64)],[cell(14,0x2f,72,null,195)],[cell(7,0,72)]]});out=r.render(960);assert(out.events.every(t=>fg(t).id===1));assert.equal(fg(out.events[3]).channelVolume,42);assert.equal(r.getState().voice.effects.channels[0].portamentoMemory,4);}
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o){const f=decode(moduleBytes(o));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  for(const cmd of [13,14])for(const parameter of [-1,256,1.5,NaN]){const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());t[0].commands[0].command=cmd;t[0].commands[0].parameter=parameter;assert.throws(()=>p.advance(t),e=>e.code==='INVALID');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);}
  for(const o of [{pps:[8,0]},{swing:[100,0]},{dct:[1,0],nna:[1,1]}]) {
    const {p,s}=voice({...o,speed:1,rows:[[key()],[cell(14,0x1f,72,null,195)]]});p.advance(s.advance({maxTicks:1}).events);const before=plain(p.getState());assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const o of [{dct:[1,0],nna:[0,0]},{dct:[1,0],nna:[1,0],pps:[8,0]},{dct:[1,0],nna:[1,0],swing:[100,0]}])assert.throws(()=>make({...o,rows:[[cell(13,32,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
  for(const byte of [0x33,...Array.from({length:14},(_,i)=>0x92+i)])assert.throws(()=>make({rows:[[cell(19,byte,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
  for(const note of [null,254,255])assert.throws(()=>make({rows:[[key()],[cell(14,0x1f,note,2)]]}).render(960),e=>e.code==='UNSUPPORTED');
  {const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());assert.equal(p.advance(t,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);t[0].commands[0].applied=false;p.advance(t);assert.equal(p.getState().rng.draws,0);assert(!('channelVolumeMemory' in p.getState().effects.channels[0]));}
  // No extra draw in any of the three isolated streams.
  {const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,-8],vibrato:[[1,64,64,3]],rows:[[cell(13,40,68,1,64)],[cell(14,2,52,1,64)],[cell(14,0x2f,76,2,64)],[cell(14,0x12)]]},p=make(o),q=make({...o,rows:o.rows.map(row=>row.map(([ch,n,i,v])=>cell(null,null,n,i,v,ch)))});p.render(1920);q.render(1920);const a=p.getState().voice,b=q.getState().voice;assert.deepEqual(plain(a.rng),plain(b.rng));assert.deepEqual(plain(a.volumeSwingRng),plain(b.volumeSwingRng));assert.deepEqual(plain(a.effects.sampleVibratoRng),plain(b.effects.sampleVibratoRng));}
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows:[[cell(13,40,60,1,64)],[cell(14,2,62,1,64)],[cell(14,0x2f,64,1,64)],[cell(14,0xf2)],[cell(14,0)],[cell(2,0)]]};
  for(const ramp of [false,true]){
    const bytes=moduleBytes(song),opts={ramp,repeat:3},p=api.createRenderer(bytes,8000,opts),q=api.createRenderer(bytes,8000,opts),whole=p.render(4300),pcm=[],events=[];
    for(const n of [0,1,159,3,477,0,320,1340,2000]){const z=q.render(n);pcm.push(...z.pcm);events.push(...plain(z.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(q.getState()),plain(p.getState()));q.reset();assert.deepEqual(q.render(4300).pcm,whole.pcm);q.stop();q.reset();assert.deepEqual(q.render(4300).pcm,whole.pcm);assert(q.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(bytes,8000,ramp?0x204:4);player.pull(s,1001);assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);
    const saved=plain(s),expected=player.pull(s,1777);saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,1777),expected);for(const v of [s,saved])player.dispose(v);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],rows:[[cell(13,40,60,1,64)],[cell(14,2,60,1,64)],[cell(14,0x2f,60,1,64)],[cell(14,0xf2)],[cell(14,0)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    function control(bytes){const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    assert.deepEqual(pcm,control(raw));
    for(const [cmd,param] of [[null,null],[13,0],[13,64],[14,0x20],[14,0x2f],[14,0xf2],[14,0]]){const rows=o.rows.map(row=>row.map(([ch,n,i,v])=>cell(cmd,param,n,i,v,ch)));assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));}
    assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);assert.equal(player.inspect(s).voice.effects.channels[0].channelVolumeMemory,0xf2);
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert.equal(player.inspect(restored).voice.rng.draws,0);assert(!('channelVolumeMemory' in player.inspect(restored).voice.effects.channels[0]));assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
    a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS M/N submitted PCM/OFF/mute/max/coarse/fine/memory/restart/live-NNA snapshot/stop/free');
}
function main(){
  suite();const b=browser();suite(b.renderer,b.voice);const vectors=matrix();
  const mutations=[
    ['direction','delta = lo === 0 ? hi : -lo;','delta = lo === 0 ? -hi : lo;'],
    ['scale','owned.volume + delta, 0, 64','owned.volume + delta / 2, 0, 64'],
    ['priority','if (lo === 15) delta = hi;','if (lo === 15) delta = hi === 15 ? -lo : hi;'],
    ['coarse tick','if (!t.tick) continue;\n            delta = lo === 0 ? hi : -lo;', 'delta = lo === 0 ? hi : -lo;'],
    ['fine tick','if (t.tick) continue;\n            if (lo === 15) delta = hi;', 'if (lo === 15) delta = hi;'],
    ['memory','c.parameter = c.channelVolumeMemory;','c.parameter = p;'],
    ['channel scope','owned.volume = volume;','void volume;'],
    ['voice scope','if (v && !v.ended) v.channelVolume = volume;','for (const v of voices) if (v && !v.ended) v.channelVolume = volume;'],
    ['M ignored','if (p <= 64) channelVolume','if (p <= 255) channelVolume'],
    ['M mute','if (p <= 64) channelVolume','if (p && p <= 64) channelVolume'],
    ['gain order','v.channelVolume / 64 * defaults.globalVolume / 128','Math.floor(v.channelVolume * defaults.globalVolume / 128) / 64'],
    ['double gain','v.channelVolume / 64 * defaults.globalVolume / 128','v.channelVolume / 64 * v.channelVolume / 64 * defaults.globalVolume / 128']
  ];
  for(const [name,from,to] of mutations){const b=browser({[name.includes('gain')?'it-renderer':'it-voice-effects']:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log(`PASS IT M/N literal PCM/channel/voice/identity/RNG/lifecycle; ${vectors} independent vectors; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,suite,matrix,referenceDelta,publicSuite};
