'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base,cell,browser}=require('./test-it-renderer');
const {loadITInstrumentTable}=require('../lib/it-instrument-decoder');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,vol=64)=>cell(null,null,n,i,vol,ch);
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended);
// CC0 authored compressed IT; no game, retained run or external input.
function moduleBytes(o={}) {
  const b=base({speed:1,rows:[[key()]],...o}),h=loadITInstrumentTable(b);
  for(let j=0;j<2;j++) {
    const p=h.instrumentOffsets[j];b[p+26]=o.swing?.[j]??100;b[p+27]=o.random?.[j]??0;
    b[p+22]=(o.pps?.[j]??0)&255;b[p+23]=60;b[p+18]=o.dct?.[j]??0;
    b[p+24]=o.instrumentVolume?.[j]??128;
    if(o.vibrato?.[j])b.set(o.vibrato[j],h.sampleOffsets[j]+76);
  }
  return b;
}
// Independent uint16 register machine: intentionally retains all assignments,
// including the dead reference registers, using BigInt modulo operations.
function reference(seed,amount,sv=64,iv=128) {
  let a=BigInt(seed&65535),b=BigInt(seed>>>16),draws=0;
  return ()=>{
    const base=Number(BigInt(sv)*BigInt(iv)/64n);
    if(!amount)return {swing:null,rng:[Number(a),Number(b),draws]};
    const u=n=>BigInt.asUintN(16,n);
    let r1=a,r2=b,r3=b,r4=b;
    r1=u(r1+r2);r1=u((r1<<(r3&15n))|(r1>>((16n-r3)&15n)));r1=u(r1^r4);
    r3=u((r3>>8n)|(r3<<8n));r2=u(r2+r3);r4=u(r4+r2);r3=u(r3+r1);
    r1=u(r1-r4-(r2&1n));r2=u((r2<<15n)|(r2>>1n));a=r1;b=r4;draws++;
    const random=Number(BigInt.asIntN(8,a));
    const step=Number((BigInt(amount)*BigInt(random))>>6n)+1;
    const delta=Number(BigInt(step)*BigInt(base)/199n);
    return {swing:{random,base,step,delta,gain:Math.max(0,Math.min(128,base+delta))},rng:[Number(a),Number(b),draws]};
  };
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  const first=(o={},opts={})=>{const p=make(o,opts),out=p.render(1);return {p,out,v:fg(out.events[0])};};
  // Literal signed-byte/rounding/scale/clamp vectors before PCM/hash checks.
  // With second word0, the first byte is the low seed byte.
  for(const [amount,seed,base,gain,step,delta,pcm] of [
    [100,128,128,0,-199,-128,0],[100,127,128,128,199,128,.25],
    [100,255,128,128,-1,0,.25],[100,254,128,127,-3,-1,.248046875],
    [100,64,64,96,101,32,.1875],[100,192,64,33,-99,-31,.064453125],
    [1,128,128,128,-1,0,.25],[1,127,128,128,2,1,.25],
    [100,128,1,0,-199,-1,0],[100,127,1,2,199,1,.00390625],
    [100,127,0,0,199,0,0],[100,0,128,128,1,0,.25]
  ]) {
    const {v,p,out}=first({swing:[amount,0],instrumentVolume:[base,128]},{volumeSwingSeed:seed});
    assert.deepEqual(plain(v.volumeSwing),{random:seed<128?seed:seed-256,base,step,delta,gain});
    assert.equal(v.volume,64);assert.equal(v.volumeQ16,4194304);assert.equal(v.pan256,128);
    assert.deepEqual(Array.from(out.pcm),[pcm,pcm]);assert.equal(p.getState().voice.volumeSwingRng.draws,1);
  }
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  // Every legal amount with byte edges, combined-volume edges and independent
  // register arithmetic. Decode only once per descriptor; no per-sample draws.
  for(let amount=0;amount<=100;amount++)for(const iv of [0,1,31,64,127,128]) {
    const f=decode(moduleBytes({swing:[amount,0],instrumentVolume:[iv,128]}));
    const event=createSequencer(f.header,f.patterns).advance({maxTicks:1}).events;
    for(const seed of [0,1,63,64,127,128,129,192,254,255,0x56781234,0xffffffff]) {
      const p=vapi.createVoiceState(f.header,f.samples,{effects:true,volumeSwingSeed:seed}),out=p.advance(event),v=fg(out.outputs[0]);
      const expected=reference(seed,amount,64,iv)();assert.deepEqual(plain(v.volumeSwing),expected.swing);
      const rng=p.getState().volumeSwingRng;assert.deepEqual([rng.word1,rng.word2,rng.draws],expected.rng);
    }
  }
  // Default stream has signed values which differ from libxmp's reductions.
  let x=first({instrumentVolume:[64,128]});assert.deepEqual(plain(x.v.volumeSwing),{random:-54,base:64,step:-84,delta:-27,gain:37});
  assert.deepEqual(Array.from(x.out.pcm),[.072265625,.072265625]);
  // Sample/instrument combined gain is floored BEFORE signed modulation;
  // sample default/explicit volume and channel/envelope/fade remain separate.
  x=first({samples:[{globalVolume:31,volume:17}],instrumentVolume:[65,128],rows:[[key(60,1,0,null)]]},{volumeSwingSeed:64});
  assert.equal(x.v.volumeSwing.base,31);assert.equal(x.v.volumeSwing.gain,46);assert.equal(x.v.volume,17);
  assert.deepEqual(Array.from(x.out.pcm),[.02386474609375,.02386474609375]);
  for(const vol of [0,1,32,64]) {
    x=first({rows:[[key(60,1,0,vol)]],instrumentVolume:[64,128],globalVolume:64,channelVolume:32,
      envelopes:[[1,'volume',[[0,32],[8,32]],1]],pps:[8,0]},{volumeSwingSeed:64});
    assert.equal(x.v.volume,vol);assert.equal(x.v.volumeSwing.gain,96);assert.equal(x.v.pan,128);
    const expected=vol*3/8192;assert.deepEqual(Array.from(x.out.pcm),[expected,expected]);
  }
  x=first({rows:[[key(68)]],instrumentVolume:[64,128],pps:[8,0],random:[13,0],
    envelopes:[[1,'pan',[[0,16]],1]]},{volumeSwingSeed:64,rngState:4169137152});
  assert.equal(x.v.pan256,236);assert.equal(x.v.randomPan,7);assert.equal(x.v.volumeSwing.gain,96);
  assert.deepEqual(Array.from(x.out.pcm),[.029296875,.345703125]);
  x=first({channelPan:100,instrumentVolume:[64,128]},{volumeSwingSeed:64});
  assert.deepEqual(Array.from(x.out.pcm),[.1875,-.1875]);
  for(const nna of [0,1,2,3]) {
    const p=make({nna:[nna,0],instrumentVolume:[64,128],random:[64,0],fadeouts:[[1,1]],
      envelopes:[[1,'volume',[[0,64],[20,44]],1]],rows:[[key()],[key()],[key()]]});
    const out=p.render(480),a=out.events;assert.deepEqual(plain(a.map(t=>fg(t).volumeSwing.random)),[-54,-58,107]);
    assert.equal(fg(a[2]).id,3);assert.equal(p.getState().voice.volumeSwingRng.draws,3);
    if(nna) {
      const old=a[2].voices.find(v=>v.id===1),departing=a[2].voices.find(v=>v.id===2);
      assert.equal(old.volumeSwing.random,-54);assert.equal(departing.volumeSwing.random,-58);
      assert.equal(old.envelopes.volume.position,2);assert.equal(old.envelopeReleased,nna===2);assert.equal(old.fading,nna===3);
      assert.equal(old.fade,nna===3?65408:65536);assert.equal(old.sampleReleased,false);
      assert.equal(old.randomPan,-32);assert.equal(departing.randomPan,-28);
    }
  }
  // Same key/new sample is a real incarnation; RV0 turns off only the new
  // voice. Old tails retain their gain, sustain and independent identity.
  let out=make({nna:[1,1],swing:[100,0],instrumentVolume:[64,128],rows:[[key()],[key(60,2)]],
    samples:[{sustain:[2,4]}]}).render(320);
  assert.equal(out.events[1].voices[0].volumeSwing.gain,37);assert.equal(fg(out.events[1]).volumeSwing,null);
  assert.equal(fg(out.events[1]).sample,2);assert.equal(out.events[1].voices[0].sampleReleased,false);
  for(const samples of [[{globalVolume:0}],[{pcm:[64,0],loop:null}]]) {
    const p=make({nna:[1,1],samples,rows:[[key()],[key()],[key()]]},{maxVoices:2});out=p.render(480);
    assert.equal(fg(out.events[2]).id,3);assert.equal(p.getState().voice.volumeSwingRng.draws,3);
    if(samples[0].globalVolume===0)assert.equal(out.events[1].voices[0].endReason,'silent-background');
    else assert.equal(out.ended[0].reason,'sample-end');
  }
  for(const release of [255,253]) {
    out=make({nna:[1,1],fadeouts:[[1,1]],rows:[[key()],[key(release,null)],[key()]]}).render(480);
    assert.equal(out.events[1].voices[0].volumeSwing.random,-54);assert.equal(fg(out.events[2]).volumeSwing.random,-58);
  }
  x=first({maps:[[1,60,60,0]]});assert.equal(x.out.events[0].voices.length,0);assert.equal(x.p.getState().voice.volumeSwingRng.draws,0);
  // Memory is unswung note volume. A fresh key without an instrument retains
  // that memory while taking a new gain draw; ticks/releases do not draw.
  const memory=make({speed:2,nna:[1,1],samples:[{volume:17}],instrumentVolume:[64,64],
    rows:[[key(60,1,0,null)],[key(60,null,0,null)],[cell(null,null,null,null,32)]]});
  out=memory.render(960);assert.deepEqual(plain(out.events.map(t=>fg(t).volume)),[17,17,17,17,32,32]);
  assert.equal(memory.getState().voice.volumeSwingRng.draws,2);
  assert.equal(out.events[4].voices.find(v=>v.id===1).volume,17);
  assert.equal(fg(out.events[4]).volumeSwing.random,-58);
  const zero=make({nna:[1,1],instrumentVolume:[64,64],random:[13,13],rows:[[key()],[key()],[key()]]},{volumeSwingSeed:0});
  out=zero.render(480);assert.deepEqual(plain(out.events.map(t=>fg(t).volumeSwing.random)),[0,0,0]);
  assert.deepEqual(plain(out.events.map(t=>fg(t).volumeSwing.gain)),[64,64,64]);
  assert.deepEqual([zero.getState().voice.volumeSwingRng.word1,zero.getState().voice.volumeSwingRng.word2,zero.getState().voice.volumeSwingRng.draws],[0,0,3]);
  out=make({rows:[[key(60,1,1),key(60,2,0)]],instrumentVolume:[64,64]}).render(1);
  assert.equal(out.events[0].voices.find(v=>v.channel===1).volumeSwing.random,-58);
  assert.equal(out.events[0].voices.find(v=>v.channel===0).volumeSwing.random,-54);
  for(const flags of [9,13]) {
    const f=decode(moduleBytes({flags})),c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=createSequencer(f.header,f.patterns);
    const events=s.advance({maxTicks:1}).events;
    events[0].commands[0].applied=false;c.advance(events);assert.equal(c.getState().volumeSwingRng.draws,0);
    c.reset();events[0].commands[0].applied=true;
    assert.equal(c.advance(events,{maxWork:0}).consumed,0);assert.equal(c.getState().volumeSwingRng.draws,0);
    c.advance(events);assert.equal(c.getState().volumeSwingRng.draws,flags===9?0:1);
  }
  // Previous/proposed/remembered instrument, same/different sample, compatible
  // G, no foreground after physical end and silent NOTE_END all refuse before
  // mutation (except the public status error). Other DCT/G restrictions remain.
  for(const flags of [13,45])for(const swing of [[100,0],[0,100]])for(const row of [
    cell(7,4,72),cell(12,2,72,2),cell(null,null,72,2,195),cell(7,4,null,2)]) {
    // Proposed-only is relevant only when actually proposed.
    const f=decode(moduleBytes({flags,swing,rows:[[key()],[row]]}));
    const c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=createSequencer(f.header,f.patterns);
    c.advance(s.advance({maxTicks:1}).events);const before=plain(c.getState());
    const next=s.advance({maxTicks:1}).events;
    const proposed=next[0].commands[0].instrument;
    if(!swing[0]&&!proposed)continue;
    assert.throws(()=>c.advance(next),e=>e.code==='UNSUPPORTED');const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const samples of [[{globalVolume:0}],[{pcm:[64,0],loop:null}]]) {
    const p=make({samples,rows:[[key()],[cell(7,4,72,2)]]});p.render(160);assert.throws(()=>p.render(1),e=>e.code==='UNSUPPORTED');
  }
  for(const dct of [1,2,3]) {
    const f=decode(moduleBytes({nna:[1,1],dct:[dct,0]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true});
    const before=plain(c.getState());assert.throws(()=>c.advance(createSequencer(f.header,f.patterns).advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const value of [-1,101,NaN,1.5,Infinity]){const f=decode(moduleBytes());f.header.instruments[0].randomVolume=value;assert.throws(()=>vapi.createVoiceState(f.header,f.samples),e=>e.code==='INVALID');}
  for(const value of [-1,4294967296,NaN,1.5,Infinity,null,{}])assert.throws(()=>make({}, {volumeSwingSeed:value}),e=>e.code==='INVALID');
  const b=moduleBytes(),h=loadITInstrumentTable(b);b[h.instrumentOffsets[0]+26]=101;assert.throws(()=>api.createRenderer(b,8000),e=>e.code==='INVALID');
  // OFF has identical existing pan/pitch/RNG; ON changes amplitude only.
  const song={nna:[1,1],random:[13,13],instrumentVolume:[64,64],pps:[8,-8],rows:[[key(68)],[key(52)],[key(76)]]};
  const on=make(song),off=make({...song,swing:[0,0]}),a=on.render(480),z=off.render(480);assert.notDeepEqual(a.pcm,z.pcm);
  for(let j=0;j<a.events.length;j++)for(const v of a.events[j].voices){const w=z.events[j].voices.find(w=>w.id===v.id);assert.equal(v.pan256,w.pan256);assert.deepEqual(plain(v.effects),plain(w.effects));}
  assert.deepEqual(plain(on.getState().voice.rng),plain(off.getState().voice.rng));
  const modulated={...song,vibrato:[[1,64,64,3],[64,64,64,0]]};
  const m=make(modulated,{volumeSwingSeed:255}),n=make({...modulated,swing:[0,0]});
  m.render(480);n.render(480);assert.deepEqual(plain(m.getState().voice.effects),plain(n.getState().voice.effects));
  for(const v of m.getState().voice.voices.filter(Boolean)) {
    const w=n.getState().voice.voices.find(w=>w&&w.id===v.id);
    assert.deepEqual(plain(v.sampleVibrato),plain(w.sampleVibrato));assert.deepEqual(plain(v.effects),plain(w.effects));
  }
  // Deep-copy inspection cannot alter a live voice or the scoped stream.
  const state=on.getState();state.voice.voices[0].volumeSwing.gain=999;state.voice.volumeSwingRng.word1=999;
  assert.notEqual(on.getState().voice.voices[0].volumeSwing.gain,999);
  for(const ramp of [false,true]) {
    const o={...song,rows:[...song.rows,[cell(2,0)]]},bytes=moduleBytes(o),opts={ramp,repeat:3};
    const p=api.createRenderer(bytes,8000,opts),q=api.createRenderer(bytes,8000,opts),whole=p.render(1700),pcm=[],events=[];
    for(const n of [1,159,3,477,0,320,740]){const r=q.render(n);pcm.push(...r.pcm);events.push(...plain(r.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(q.getState()),plain(p.getState()));
    q.reset();assert.deepEqual(q.render(1700).pcm,whole.pcm);q.stop();q.reset();assert.deepEqual(q.render(1700).pcm,whole.pcm);assert(q.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(bytes,8000,ramp?0x204:4);player.pull(s,1001);
    const saved=plain(s),expected=player.pull(s,777);saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,777),expected);
    for(const v of [s,saved])player.dispose(v);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],random:[13,13],instrumentVolume:[64,64],pps:[8,-8],rows:[[key(68)],[key(52)],[key(76)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);
    assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    const active=player.create(raw,8000,0x204);
    assert.deepEqual(pcm,Buffer.concat([Buffer.from(player.pull(active,2048)),Buffer.from(player.pull(active,2048))]));player.dispose(active);
    const off=player.create(moduleBytes({...o,swing:[0,0]}),8000,0x204),control=Buffer.concat([Buffer.from(player.pull(off,2048)),Buffer.from(player.pull(off,2048))]);
    assert.notDeepEqual(pcm,control);player.dispose(off);
    const voices=player.inspect(s).voice.voices.filter(v=>v&&!v.ended);assert.equal(voices.find(v=>v.id===1).volumeSwing.random,-54);
    assert.equal(voices.find(v=>v.id===2).volumeSwing.random,-58);assert.equal(voices.find(v=>v.id===3).volumeSwing.random,107);
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;
    a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);
    assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert.equal(player.inspect(restored).voice.volumeSwingRng.draws,0);
    assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
    a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE BASS volume swing submitted stereo PCM/OFF/restart/live-NNA snapshot/stop/free/lifetime');
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);
  const mutations=[
    ['generator','const added = (volume2 + swapped) & 65535;','const added = (volume1 + swapped) & 65535;'],
    ['scale','amount * random / 64','amount * random / 128'],
    ['sign','amount * random / 64','amount * -random / 64'],
    ['floor','Math.floor(amount * random / 64)','Math.trunc(amount * random / 64)'],
    ['division','Math.trunc(step * base / 199)','Math.floor(step * base / 199)'],
    ['clamp','clamp(base + delta, 0, 128)','clamp(base + delta, 0, 127)'],
    ['copy','if (prev && !prev.ended) prev.randomPan = v.randomPan;','if (prev && !prev.ended) { prev.randomPan = v.randomPan; prev.volumeSwing = v.volumeSwing; }'],
    ['gain order','Math.floor(sampleVolume * instrumentVolume / 64)','sampleVolume * instrumentVolume / 64'],
    ['extra draw','function getState() {','function getState() { volumeSwing(100, 64, 128);']
  ];
  for(const [name,from,to] of mutations){const b=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log('PASS IT volume swing literal arithmetic/7272 independent vectors/NNA/PCM/RNG/chunks/reset/repeat/seek; 9 mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,reference,suite,publicSuite};
