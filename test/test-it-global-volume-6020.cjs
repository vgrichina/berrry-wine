'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,vol=64)=>cell(null,null,n,i,vol,ch);
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===0);
// CC0 authored IT214 compressed samples, no external or retained-run inputs.
function moduleBytes(o={}) {return base({speed:3,rows:[[cell(22,96,60,1,64)],[cell(23,2)],[cell(23,0)]],...o});}
// Independently classified byte table, including explicit FF priority and F0/0F.
function referenceDelta(p,t) {
  if(p===255)return t===0?15:0;
  if(p%16===0)return t===0?0:p/16;
  if(p<16)return t===0?0:-p;
  if(p%16===15)return t===0?Math.floor(p/16):0;
  if(p>=241)return t===0?-(p-240):0;
  return 0;
}
function matrix(api=require('../lib/it-voice-effects')) {
  let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const initial of [0,1,15,64,113,127,128])
    for(const speed of [1,3])for(const active of [false,true])for(let p=0;p<256;p++) {
      const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({volume:37,foreground:null})),player={globalVolume:initial};
      cs[0].foreground=active?0:null;
      const vs=active?[{id:1,channel:0,foreground:true,ended:false,volume:53,channelVolume:37,mappedNote:60,pitchBase:{c5Speed:8000}}]:[];
      let expected=initial;
      for(let tick=0;tick<speed;tick++) {
        e.advance({rowStart:!tick,tick,commands:tick?[]:[{channel:0,applied:true,volume:null,command:23,parameter:p,note:null}]},cs,vs,player);
        expected=Math.max(0,Math.min(128,expected+referenceDelta(p,tick)));
        assert.equal(player.globalVolume,expected,`W${p.toString(16)} tick${tick} init${initial} flags${flags}`);
        assert.equal(cs[0].volume,37);
        if(active){assert.equal(vs[0].channelVolume,37);assert.equal(vs[0].volume,53);assert.equal(vs[0].id,1);}
        count++;
      }
      assert.equal(e.getState().channels[0].globalVolumeMemory,p);assert.equal(e.getState().sampleVibratoRng.draws,0);
    }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Literal PCM and player gain before aggregate signal comparisons.
  for(const [command,p,expected] of [[22,0,[0,0,0]],[22,128,[128,128,128]],[22,64,[64,64,64]],
    [22,129,[80,80,80]],[22,255,[80,80,80]],
    [23,2,[80,78,76]],[23,0x20,[80,82,84]],[23,0x2f,[82,82,82]],
    [23,0xf2,[78,78,78]],[23,0xff,[95,95,95]],[23,0xf0,[80,95,110]],
    [23,0x0f,[80,65,50]],[23,0x12,[80,80,80]],[23,0,[80,80,80]]]) {
    const r=make({globalVolume:80,rows:[[cell(command,p,60,1,64)]],samples:[{pcm:[64,64,64,64]}]}),out=r.render(480);
    assert.equal(r.getState().voice.globalVolume??80,expected[2]);
    for(let i=0;i<3;i++){assert.equal(fg(out.events[i]).channelVolume,64);assert.equal(fg(out.events[i]).volume,64);assert.deepEqual(Array.from(out.pcm.slice(i*320,i*320+2)),[expected[i]/512,expected[i]/512]);}
    assert.equal(r.getState().voice.rng.draws,0);assert.equal(r.getState().voice.volumeSwingRng.draws,0);
  }
  for(let p=0;p<256;p++) {const r=make({globalVolume:19,rows:[[cell(22,p,60,1,64)]],samples:[{pcm:[64,64]}]}),out=r.render(1);assert.equal(r.getState().voice.globalVolume??19,p<=128?p:19);assert.equal(out.pcm[0],(p<=128?p:19)/512);}
  for(const [initial,p,expected] of [[0,2,[0,0,0]],[128,0x20,[128,128,128]],[1,0xf2,[0,0,0]],[127,0x2f,[128,128,128]]]) {
    const r=make({globalVolume:initial,rows:[[cell(23,p,60,1,64)]],samples:[{pcm:[64,64]}]}),out=r.render(480);
    assert.deepEqual([0,320,640].map(i=>out.pcm[i]),expected.map(x=>x/512));
  }
  for(const p of [2,0x20,0x0f,0xf0,0x2f,0xf2,0xff,0x12]){
    const r=make({globalVolume:64,speed:1,rows:[[cell(23,p,60,1,64)]]});r.render(160);assert.equal(r.getState().voice.globalVolume??64,({47:66,242:62,255:79})[p]??64);
  }
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o){const f=decode(moduleBytes(o));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  function trace(o){const {p,s}=voice(o);const t=s.advance({maxTicks:o.rows.length*(o.speed??3)}).events;return {p,out:p.advance(t).outputs};}
  // Two channels clamp sequentially on EVERY tick, fine W interleaves with V.
  for(const [initial,row,expected] of [
    [127,[cell(23,0x20),cell(23,2,null,null,null,1)],[127,126,126]],
    [1,[cell(23,2),cell(23,0x20,null,null,null,1)],[1,2,2]],
    [127,[cell(23,0x2f),cell(23,0xf2,null,null,null,1)],[126,126,126]],
    [80,[cell(23,0x2f),cell(22,32,null,null,null,1)],[32,32,32]],
    [80,[cell(22,32),cell(23,0x2f,null,null,null,1)],[34,34,34]]]) {
    assert.deepEqual(plain(trace({globalVolume:initial,rows:[row]}).out.map(t=>t.globalVolume)),expected);
  }
  for(const [byte,expected] of [[0x2f,[82,82,84,84,84,84,86,86]],[0x12,[80,80,80,80,80,80,80,80]]])assert.deepEqual(plain(trace({globalVolume:80,speed:2,rows:[[cell(23,byte)],[cell(23,0)],[],[cell(23,0)]]}).out.map(t=>t.globalVolume)),expected);
  {const o={globalVolume:96,rows:[[cell(22,48,60,1,64),cell(24,255,60,1,32,1)]],samples:[{pcm:[64,64,64,64]}],channelPan:0},a=make(o),b=make({...o,rows:[[key(),cell(24,255,60,1,32,1)]]}),x=a.render(317),y=b.render(317);assert.deepEqual(Array.from(x.pcm),Array.from(y.pcm,n=>n/2));assert.equal(x.pcm[0],0.1878662109375);assert.equal(x.pcm[1],0.0933837890625);assert.deepEqual(a.getState().mixer.voices.filter(Boolean).map(v=>[v.id,v.cursor]),b.getState().mixer.voices.filter(Boolean).map(v=>[v.id,v.cursor]));}
  const rows=[[cell(23,2,60,1,64)],[cell(23,0)],[],[cell(4,3)],[cell(5,4)],[cell(6,5)],
    [cell(7,6)],[cell(8,0x48)],[cell(16,0x20)],[cell(14,0x20)],[cell(22,64)],[cell(23,0)]];
  let {p,out:tr}=trace({globalVolume:80,speed:2,rows});
  assert.deepEqual(plain(tr.slice(0,6).map(t=>t.globalVolume)),[80,78,78,76,76,76]);
  assert.deepEqual(plain(tr.slice(-4).map(t=>t.globalVolume)),[64,64,64,62]);
  let st=p.getState().effects.channels[0];assert.equal(st.globalVolumeMemory,2);assert.equal(st.channelVolumeMemory,0x20);assert.equal(st.volumeMemory,3);assert.equal(st.panSlideMemory,0x20);
  ({p,out:tr}=trace({globalVolume:80,speed:2,rows:[[cell(23,2),cell(23,0x20,null,null,null,1)],[cell(23,0),cell(23,0,null,null,null,1)],[cell(22,0)],[cell(23,0,null,null,null,1)],[key()]]}));
  assert.deepEqual(plain(tr.map(t=>t.globalVolume)),[80,80,80,80,0,0,0,2,2,2]);st=p.getState().effects.channels;assert.equal(st[0].globalVolumeMemory,2);assert.equal(st[1].globalVolumeMemory,0x20);assert(!('globalVolumeMemory'in st[2]));assert.equal(fg(tr[8]).volume,64);
  // Muted header channel still participates, its note has no audible output.
  let r=make({channelPan:160,globalVolume:80,rows:[[cell(23,2,60,1,64),key(60,1,1)]]}),out=r.render(480);
  assert.equal(r.getState().voice.globalVolume,76);assert.equal(fg(out.events[0]).muted,true);
  assert.equal(r.getState().mixer.voices.find(v=>v&&v.id===2).volume,76/128);
  // Composed fractional gain: header is replaced, RV/IV/SV/channel/envelope stay once.
  r=make({channelVolume:48,globalVolume:96,secondVolume:83,pps:[8,0],random:[13,0],swing:[100,0],
    samples:[{pcm:[64,64,64,64],volume:29,globalVolume:41}],envelopes:[[1,'volume',[[0,39]],1],[1,'pan',[[0,16]],1]],
    rows:[[cell(22,48,68,1,37)]]});out=r.render(1);let v=fg(out.events[0]);
  assert.equal(v.channelVolume,48);assert.equal(v.volume,37);assert.equal(v.volumeQ16,1477632);assert.equal(v.volumeSwing.gain,48);assert.equal(v.pan256,184);
  assert.deepEqual(Array.from(out.pcm),[0.005225077271461487,0.013352975249290466]);
  assert.equal(r.getState().voice.rng.draws,1);assert.equal(r.getState().voice.volumeSwingRng.draws,1);
  r=make({channelVolume:23,globalVolume:95,envelopes:[[1,'volume',[[0,39]],1]],samples:[{pcm:[64,64,64,64]}],rows:[[cell(22,95,60,1,37)]]});out=r.render(1);
  assert.deepEqual(Array.from(out.pcm),[0.02349134534597397,0.02349134534597397]);
  r=make({channelVolume:23,globalVolume:64,speed:1,fadeouts:[[1,16]],envelopes:[[1,'volume',[[0,39]],1]],samples:[{pcm:[64,64,64,64]}],rows:[[cell(22,95,60,1,37)],[cell(23,0,253)]]});out=r.render(161);
  assert.equal(fg(out.events[1]).fade,64512);assert.deepEqual(Array.from(out.pcm.slice(320,322)),[0.023124292492866516,0.023124292492866516]);
  // Every NNA incarnation gets the GLOBAL gain, but retains captured M/N gains.
  for(const nna of [1,2,3]) {
    const o={speed:2,nna:[nna,0],fadeouts:[[1,4]],envelopes:[[1,'volume',[[0,64],[32,48]],1]],
      rows:[[cell(13,48,60,1,64)],[cell(13,24,60,1,64)],[cell(22,64,60,1,64)],[cell(22,0)],[cell(22,128)],[key()]]};
    r=make(o);out=r.render(1761);const control=make({...o,rows:o.rows.map(row=>row.map(([ch,n,i,vol,c,b])=>cell(c===22?null:c,c===22?null:b,n,i,vol,ch)))}),off=control.render(1761);
    for(const i of [4,6,8,10]){
      const at=out.events[i];assert.deepEqual(plain(at.voices),plain(off.events[i].voices));
      for(const voice of at.voices.filter(v=>!v.ended)){assert.equal(voice.channelVolume,voice.id===1?48:24);assert.equal(voice.age,i-[0,2,4,10][voice.id-1]+1);}
    }
    assert(out.events[8].voices.filter(v=>!v.ended).length===3);assert.equal(fg(out.events[10]).id,4);
    assert(out.pcm.slice(960*2,1280*2).every(x=>x===0));
    assert.deepEqual(Array.from(out.pcm.slice(640*2,960*2)),Array.from(off.pcm.slice(640*2,960*2),x=>x/2));
    assert.deepEqual(out.pcm.slice(1280*2),off.pcm.slice(1280*2));
    const a=r.getState().mixer.voices.filter(v=>v&&!v.ended),b=control.getState().mixer.voices.filter(v=>v&&!v.ended);
    assert.deepEqual(a.map(v=>[v.id,v.cursor,v.step]),b.map(v=>[v.id,v.cursor,v.step]));
  }
  // Nondefault initial zero can be raised; temporary zero never kills tails.
  r=make({globalVolume:0,speed:1,nna:[1,0],samples:[{pcm:[64,64,64,64]}],rows:[[cell(22,128,60,1,64)],[key()],[cell(22,0)],[cell(22,128)]]});out=r.render(481);assert.equal(out.events[3].voices.filter(v=>!v.ended).length,2);assert(out.pcm[960]!==0);
  const finite={speed:2,samples:[{pcm:[64,64,64,64],loop:null}],rows:[[cell(22,0,60,1,64)],[],[cell(22,128)], [key()]]};
  r=make(finite,{maxVoices:1});out=r.render(1280);assert.deepEqual(plain(out.ended.map(e=>[e.id,e.frame])),[[1,4],[2,964]]);assert.equal(fg(out.events[6]).id,2);
  {const a=make({rows:[[cell(22,0,60,1,64)]]}),b=make({rows:[[key()]]});a.render(317);b.render(317);assert.equal(a.getState().mixer.voices[0].cursor,b.getState().mixer.voices[0].cursor);assert.equal(a.getState().voice.voices[0].age,2);}
  // G volume targets retain the incarnation, then V/fine W changes its gain.
  for(const flags of [13,45]){r=make({flags,globalVolume:64,speed:2,rows:[[key()],[cell(23,0x2f,72,null,195)],[cell(7,0,72)]]});out=r.render(960);assert(out.events.every(t=>fg(t).id===1));assert.equal(r.getState().voice.globalVolume,66);assert.equal(r.getState().voice.effects.channels[0].portamentoMemory,4);}
  for(const cmd of [22,23])for(const parameter of [-1,256,1.5,NaN]){const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());t[0].commands[0].command=cmd;t[0].commands[0].parameter=parameter;assert.throws(()=>p.advance(t),e=>e.code==='INVALID');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);}
  for(const o of [{pps:[8,0]},{swing:[100,0]},{dct:[1,0],nna:[1,1]}]) {
    const {p,s}=voice({...o,speed:1,rows:[[key()],[cell(23,0x1f,72,null,195)]]});p.advance(s.advance({maxTicks:1}).events);const before=plain(p.getState());assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const o of [{dct:[1,0],nna:[0,0]},{dct:[1,0],nna:[1,0],pps:[8,0]},{dct:[1,0],nna:[1,0],swing:[100,0]}])assert.throws(()=>make({...o,rows:[[cell(22,32,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
  for(const byte of [0x33,...Array.from({length:14},(_,i)=>0x92+i)])assert.throws(()=>make({rows:[[cell(19,byte,60,1,64)]]}).render(1),e=>e.code==='UNSUPPORTED');
  for(const note of [null,254,255])assert.throws(()=>make({rows:[[key()],[cell(23,0x1f,note,2)]]}).render(960),e=>e.code==='UNSUPPORTED');
  {const {p,s}=voice({random:[13,0],swing:[100,0]}),t=s.advance({maxTicks:1}).events,before=plain(p.getState());assert.equal(p.advance(t,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);t[0].commands[0].applied=false;p.advance(t);assert.equal(p.getState().rng.draws,0);assert(!('globalVolume'in p.getState()));}
  r=make({globalVolume:80,speed:1,rows:[[cell(23,0x2f,60,1,64)],[cell(2,0)]]},{repeat:2});r.render(321);assert.equal(r.getState().voice.globalVolume,84);assert.equal(r.getState().voice.effects.channels[0].globalVolumeMemory,0x2f);r.reset();r.render(1);assert.equal(r.getState().voice.globalVolume,82);
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows:[[cell(22,80,60,1,64)],[cell(23,2,62,1,64)],[cell(23,0x2f,64,1,64)],[cell(23,0xf2)],[cell(23,0)],[cell(2,0)]]};
  const offSong={...song,rows:song.rows.map(row=>row.map(([ch,n,i,vol,c,b])=>cell([22,23].includes(c)?null:c,[22,23].includes(c)?null:b,n,i,vol,ch)))};
  {const a=make(song),b=make(offSong);a.render(1920);b.render(1920);for(const field of ['rng','volumeSwingRng'])assert.deepEqual(plain(a.getState().voice[field]),plain(b.getState().voice[field]));assert.deepEqual(plain(a.getState().voice.effects.sampleVibratoRng),plain(b.getState().voice.effects.sampleVibratoRng));}
  for(const ramp of [false,true]){
    const bytes=moduleBytes(song),opts={ramp,repeat:3},a=api.createRenderer(bytes,8000,opts),b=api.createRenderer(bytes,8000,opts),whole=a.render(4300),pcm=[],events=[];
    for(const n of [0,1,159,3,477,0,320,1340,2000]){const z=b.render(n);pcm.push(...z.pcm);events.push(...plain(z.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(b.getState()),plain(a.getState()));b.reset();assert(!('globalVolume'in b.getState().voice));assert.deepEqual(b.render(4300).pcm,whole.pcm);b.stop();b.reset();assert.deepEqual(b.render(4300).pcm,whole.pcm);assert(b.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(bytes,8000,ramp?0x204:4);player.pull(s,1001);assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);
    const saved=plain(s),expected=player.pull(s,1777);saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,1777),expected);assert.deepEqual(plain(player.inspect(saved)),plain(player.inspect(s)));for(const v of [s,saved])player.dispose(v);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],rows:[[cell(22,80,60,1,64),key(60,1,1)],[cell(23,2,60,1,64),cell(23,0x1f,null,null,null,1)],[cell(23,0x2f,60,1,64)],[cell(23,0xf2)],[cell(23,0)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    function control(bytes){const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    assert.deepEqual(pcm,control(raw));
    for(const [cmd,param] of [[null,null],[22,0],[22,128],[23,0x20],[23,0x2f],[23,0xf2],[23,0]]){const rows=o.rows.map(row=>row.map(([ch,n,i,v])=>cell(cmd,param,n,i,v,ch)));assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));}
    assert(player.inspect(s).voice.voices.filter(v=>v&&!v.ended).length>1);assert.equal(player.inspect(s).voice.effects.channels[0].globalVolumeMemory,0xf2);
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert(!('globalVolume' in player.inspect(restored).voice));assert.equal(player.inspect(restored).voice.rng.draws,0);assert(!('globalVolumeMemory' in player.inspect(restored).voice.effects.channels[0]));assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
    a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE public BASS V/W submitted PCM/OFF/mute/max/coarse/fine/memory/restart/live-NNA snapshot/stop/free');
}
function main(){
  suite();const b=browser();suite(b.renderer,b.voice);const vectors=matrix();
  const mutations=[
    ['direction','it-voice-effects','player.globalVolume + high','player.globalVolume - high'],
    ['scale','it-voice-effects','player.globalVolume + high','player.globalVolume + high * 2'],
    ['priority','it-voice-effects','if (low === 15) globalVolume(player, player.globalVolume + high);','if (low === 15) globalVolume(player, player.globalVolume + (high === 15 ? -low : high));'],
    ['coarse tick','it-voice-effects','if (t.tick > 0) for (const c of channels)','if (t.tick >= 0) for (const c of channels)'],
    ['fine tick','it-voice-effects','if (c.command !== 23 || !c.parameter) continue;','if (c.command !== 23 || !c.parameter) continue;\n          if (c.parameter === 0x2f) globalVolume(player, player.globalVolume + 2);'],
    ['memory','it-voice-effects','c.parameter = c.globalVolumeMemory;','c.parameter = p;'],
    ['cross channel memory','it-voice-effects','c.parameter = c.globalVolumeMemory;','c.parameter = channels[0].globalVolumeMemory || 0;'],
    ['V ignored','it-voice-effects','if (p <= 128) globalVolume(player, p);','if (p <= 255) globalVolume(player, p);'],
    ['V mute','it-voice-effects','if (p <= 128) globalVolume(player, p);','if (p && p <= 128) globalVolume(player, p);'],
    ['gain order','it-renderer','v.channelVolume / 64 * defaults.globalVolume / 128','Math.floor(v.channelVolume * defaults.globalVolume / 128) / 64'],
    ['double gain','it-renderer','v.channelVolume / 64 * defaults.globalVolume / 128','v.channelVolume / 64 * defaults.globalVolume / 128 * defaults.globalVolume / 128'],
    ['scope','it-renderer','v.channelVolume / 64 * defaults.globalVolume / 128','v.channelVolume / 64 * (v.foreground ? defaults.globalVolume : 128) / 128'],
    ['transport','it-renderer','defaults.globalVolume = a.outputs[0].globalVolume;','void a;'],
    ['lifetime','it-voice-state','player.globalVolumeActive ? 128 : globalVolume','player.globalVolumeActive ? player.globalVolume : globalVolume'],
    ['coarse row order','it-voice-effects','if (t.tick > 0) for (const c of channels)','if (t.tick > 0) for (const c of [...channels].reverse())'],
    ['row order','it-voice-effects','if (p <= 128) globalVolume(player, p);','if (p <= 128) globalVolume(player, p + (channels[0].command === 23 && channels[0].parameter === 0x2f ? 2 : 0));']
  ];
  for(const [name,file,from,to] of mutations){const b=browser({[file]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log(`PASS IT V/W literal PCM/player/channel/voice/identity/RNG/lifecycle; ${vectors} independent vectors; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,suite,matrix,referenceDelta,publicSuite};
