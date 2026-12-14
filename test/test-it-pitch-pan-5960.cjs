'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base,cell,browser}=require('./test-it-renderer');
const {loadITInstrumentTable}=require('../lib/it-instrument-decoder');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,vol=64)=>cell(null,null,n,i,vol,ch);
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended);
// CC0 authored complete compressed IT modules. No media or scratch inputs.
function moduleBytes(o={}) {
  const b=base({speed:1,rows:[[key(68)]],...o}),h=loadITInstrumentTable(b);
  for(let j=0;j<2;j++) {
    const p=h.instrumentOffsets[j];
    b[p+22]=(o.pps?.[j]??8)&255;b[p+23]=o.centers?.[j]??60;
    if(o.pans?.[j]!==undefined)b[p+25]=o.pans[j];
    b[p+27]=o.random?.[j]??0;b[p+18]=o.dct?.[j]??0;
  }
  return b;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  const first=(o={},opts={})=>{const p=make(o,opts),out=p.render(1);return {p,out,v:fg(out.events[0])};};
  // Literal expectations, in 0..255 units; these do NOT calculate PPS again.
  for(const [note,pps,pan] of [[59,8,124],[60,8,128],[61,8,132],
    [59,-8,132],[60,-8,128],[61,-8,124],[59,3,124],[61,-3,124],
    [59,-3,128],[61,3,128],[0,32,0],[119,32,255],[0,-32,255],[119,-32,0]]) {
    const {v,out,p}=first({rows:[[key(note)]],pps:[pps,0]});
    assert.equal(v.note,note);assert.equal(v.pan,pan);assert.equal(v.pan256,pan);
    assert.equal(v.envelopes.pan.position,0);assert.equal(v.envelopes.pan.value,0);
    assert.equal(p.getState().voice.channels[0].pan,128);assert.equal(p.getState().voice.rng.draws,0);
    if(pan===124)assert.deepEqual(Array.from(out.pcm),[.2578125,.2421875]);
    if(pan===128)assert.deepEqual(Array.from(out.pcm),[.25,.25]);
    if(pan===132)assert.deepEqual(Array.from(out.pcm),[.2421875,.2578125]);
    if(pan===0)assert.deepEqual(Array.from(out.pcm),[.5,0]);
    if(pan===255)assert.deepEqual(Array.from(out.pcm),[.001953125,.498046875]);
  }
  let x=first({maps:[[1,68,48,1]]});assert.equal(x.v.mappedNote,48);assert.equal(x.v.pan,160);
  x=first({centers:[68,60]});assert.equal(x.v.pan,128);
  // Default precedence and the 64/right endpoint must be resolved BEFORE PPS.
  for(const [o,pan,memory] of [[{channelPan:8},64,32],[{channelPan:8,pans:[48]},224,192],
    [{channelPan:8,pans:[48],samples:[{pan:128|16}]},96,64],
    [{channelPan:64,rows:[[key(59)]],pps:[1,0]},252,255]]) {
    x=first(o);assert.equal(x.v.pan,pan);assert.equal(x.p.getState().voice.channels[0].pan,memory);
  }
  x=first({channelPan:100,random:[13,0]},{rngState:4169137152});
  assert.equal(x.v.surround,true);assert.equal(x.v.pan,128);assert.equal(x.p.getState().voice.rng.draws,1);
  assert.deepEqual(Array.from(x.out.pcm),[.25,-.25]);
  x=first({channelPan:100,pans:[48]});assert.equal(x.v.surround,false);assert.equal(x.v.pan,224);
  x=first({channelPan:100,samples:[{pan:128|16}]});assert.equal(x.v.surround,false);assert.equal(x.v.pan,96);
  // PPS base -> envelope -> existing independent RP -> final clamp.
  x=first({random:[13,0],envelopes:[[1,'pan',[[0,16]],1]]},{rngState:4169137152});
  assert.equal(x.v.pan,160);assert.equal(x.v.randomPan,7);assert.equal(x.v.pan256,236);
  assert.deepEqual(Array.from(x.out.pcm),[.0390625,.4609375]);
  x=first({pps:[32,0],rows:[[key(119)]],random:[64,0],envelopes:[[1,'pan',[[0,-32]],1]]},{rngState:142607360});
  assert.equal(x.v.pan,255);assert.equal(x.v.pan256,126);
  x=first({pps:[32,0],rows:[[key(0)]],random:[64,0],envelopes:[[1,'pan',[[0,32]],1]]},{rngState:4169137152});
  assert.equal(x.v.pan,0);assert.equal(x.v.pan256,128);
  // Explicit volume pan overrides PPS/surround/swing, but still evaluates the
  // envelope on that explicit base. X/S8/S9 remain explicit unsupported effects.
  for(const volume of [128,144,176,192]) {
    x=first({rows:[[key(68,1,0,volume)]],random:[13,0],envelopes:[[1,'pan',[[0,16]],1]]},{rngState:4169137152});
    const pans={128:[0,0],144:[64,96],176:[192,224],192:[255,255]};
    assert.deepEqual([x.v.pan,x.v.pan256],pans[volume]);assert.equal(x.v.randomPan,0);
    assert.equal(x.p.getState().voice.rng.draws,1);
  }
  for(const [cmd,param] of [[19,0x92],[19,0x9e],[19,0x9f]])
    assert.throws(()=>make({rows:[[cell(cmd,param,68,1)]]}).render(1),e=>e.code==='UNSUPPORTED');
  // New notes keep channel/default memory free of prior PPS. Every NNA has
  // its old identity/base/envelope; ONLY the established RP copy crosses.
  for(const nna of [0,1,2,3]) {
    const p=make({nna:[nna,0],fadeouts:[[1,1]],random:[64,0],
      envelopes:[[1,'pan',[[0,0],[10,10]],1]],rows:[[key(68)],[key(52)],[key(76)]]});
    const out=p.render(480),a=out.events;
    assert.equal(fg(a[0]).pan,160);assert.equal(fg(a[1]).pan,96);assert.equal(fg(a[2]).pan,192);
    assert.equal(fg(a[2]).id,3);assert.equal(p.getState().voice.channels[0].pan,128);
    assert.equal(p.getState().voice.rng.draws,3);
    if(nna) {
      const old=a[2].voices.find(v=>v.id===1),departing=a[2].voices.find(v=>v.id===2);
      assert.equal(old.pan,160);assert.equal(old.foreground,false);assert.equal(old.envelopes.pan.position,2);
      assert.equal(old.randomPan,-32);assert.equal(departing.pan,96);assert.equal(departing.randomPan,-28);
      assert.equal(old.envelopeReleased,nna===2);assert.equal(old.fading,nna===3);
    }
  }
  let out=make({nna:[1,1],pans:[48,16],pps:[8,-8],rows:[[key(68)],[key(68,2)]]}).render(320);
  assert.deepEqual(plain(out.events[1].voices.map(v=>[v.id,v.pan,v.foreground])),[[1,224,false],[2,32,true]]);
  for(const release of [255,253]) {
    out=make({nna:[1,1],fadeouts:[[1,1]],rows:[[key(68)],[key(release,null)],[key(52)]]}).render(480);
    const old=out.events[2].voices.find(v=>v.id===1);assert.equal(old.pan,160);assert.equal(old.foreground,false);
    assert.equal(release===255?old.envelopeReleased:old.fading,true);
  }
  out=make({nna:[1,1],samples:[{globalVolume:0}],rows:[[key(68)],[key(52)]]}).render(320);
  assert.equal(out.events[1].voices.find(v=>v.id===1).endReason,'silent-background');
  out=make({samples:[{pcm:[64,0],loop:null}],rows:[[key(68)],[key(52)]]}).render(320);
  assert.equal(out.ended[0].reason,'sample-end');assert.equal(fg(out.events[1]).id,2);assert.equal(fg(out.events[1]).pan,96);
  x=first({maps:[[1,68,68,0]]});assert.equal(x.out.events[0].voices.length,0);assert.equal(x.p.getState().voice.rng.draws,0);
  // Refusals happen before channel memory, identity, envelopes or RNG change.
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  for(const flags of [13,45]) for(const row of [cell(7,4,72),cell(12,2,72,2),cell(null,null,72,2,195),cell(7,4,null,2)]) {
    const f=decode(moduleBytes({flags,rows:[[key(68)],[row]],random:[13,13]}));
    const c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=createSequencer(f.header,f.patterns);
    c.advance(s.advance({maxTicks:1}).events);const before=plain(c.getState());
    assert.throws(()=>c.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Proposed PPS is refused even when the previous voice has PPS OFF and G
  // would otherwise keep its sample, or compatible G would ignore the proposal.
  for(const flags of [13,45]) for(const maps of [[],[[2,72,72,1]]]) {
    const f=decode(moduleBytes({flags,pps:[0,8],maps,rows:[[key(68)],[cell(7,4,72,2)]]}));
    const c=vapi.createVoiceState(f.header,f.samples,{effects:true}),s=createSequencer(f.header,f.patterns);
    c.advance(s.advance({maxTicks:1}).events);const before=plain(c.getState());
    assert.throws(()=>c.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const samples of [[{pcm:[64,0],loop:null}],[{globalVolume:0}]]) {
    const p=make({samples,rows:[[key(68)],[cell(7,4,72)]]});p.render(160);
    assert.throws(()=>p.render(1),e=>e.code==='UNSUPPORTED');
    assert.equal(p.getState().status,'error');assert.equal(p.getState().voice,null);
  }
  for(const dct of [1,2,3]) {
    const f=decode(moduleBytes({nna:[1,1],dct:[dct,0]})),c=vapi.createVoiceState(f.header,f.samples,{effects:true});
    const before=plain(c.getState());assert.throws(()=>c.advance(createSequencer(f.header,f.patterns).advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const [field,values] of [['pitchPanSeparation',[-33,33,NaN,1.5]],['pitchPanCenter',[-1,120,NaN,1.5]]]) for(const value of values) {
    const f=decode(moduleBytes());f.header.instruments[0][field]=value;
    assert.throws(()=>vapi.createVoiceState(f.header,f.samples),e=>e.code==='INVALID');
  }
  for(const [offset,value] of [[22,33],[22,223],[23,120]]) {
    const b=moduleBytes(),h=loadITInstrumentTable(b);b[h.instrumentOffsets[0]+offset]=value;
    assert.throws(()=>api.createRenderer(b,8000),e=>e.code==='INVALID');
  }
  // Authored PPS song moves actual stereo energy; center and OFF coincide.
  const energy=pcm=>{const e=[0,0];for(let j=0;j<pcm.length;j++)e[j%2]+=pcm[j]**2;return e;};
  const right=make().render(160).pcm,off=make({pps:[0,0]}).render(160).pcm,center=make({centers:[68,60]}).render(160).pcm;
  assert.deepEqual(off,center);const er=energy(right),eo=energy(off);assert(er[1]>eo[1]&&er[0]<eo[0]);
  const rngSong={random:[13,13],nna:[1,1],rows:[[key(68)],[key(52)],[key(76)]]};
  const on=make(rngSong),disabled=make({...rngSong,pps:[0,0]});on.render(480);disabled.render(480);
  assert.deepEqual(plain(on.getState().voice.rng),plain(disabled.getState().voice.rng));
  for(const ramp of [false,true]) {
    const opts={ramp},o={nna:[1,1],random:[13,13],rows:[[key(68)],[key(52)],[key(76)],[cell(2,0)]]};
    const b=moduleBytes(o),a=api.createRenderer(b,8000,{...opts,repeat:3}),p=api.createRenderer(b,8000,{...opts,repeat:3});
    const whole=a.render(1700),pcm=[],events=[];
    for(const n of [1,159,3,477,0,320,740]){const r=p.render(n);pcm.push(...r.pcm);events.push(...plain(r.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(p.getState()),plain(a.getState()));
    p.reset();assert.deepEqual(p.render(1700).pcm,whole.pcm);p.stop();p.reset();assert.deepEqual(p.render(1700).pcm,whole.pcm);
    assert(p.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(b,8000,ramp?0x204:4);
    player.pull(s,1001);const saved=plain(s),expected=player.pull(s,777);saved.bytes=new Uint8Array(s.bytes);
    assert.deepEqual(player.pull(saved,777),expected);player.reset(s);const fresh=player.create(b,8000,ramp?0x204:4);
    assert.deepEqual(player.pull(s,1001),player.pull(fresh,1001));for(const q of [s,saved,fresh])player.dispose(q);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],random:[13,13],rows:[[key(68)],[key(52)],[key(76)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);
    assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    const active=player.create(raw,8000,0x204);
    assert.deepEqual(pcm,Buffer.concat([Buffer.from(player.pull(active,2048)),Buffer.from(player.pull(active,2048))]));player.dispose(active);
    const off=player.create(moduleBytes({...o,pps:[0,0]}),8000,0x204),control=Buffer.concat([Buffer.from(player.pull(off,2048)),Buffer.from(player.pull(off,2048))]);
    assert.notDeepEqual(pcm,control);player.dispose(off);
    const voices=player.inspect(s).voice.voices.filter(v=>v&&!v.ended);assert.equal(voices.find(v=>v.id===1).pan,160);
    assert.equal(voices.find(v=>v.id===2).pan,96);assert.equal(voices.find(v=>v.id===3).pan,192);
    const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;
    a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);
    assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert.equal(player.inspect(restored).voice.rng.draws,0);
    assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
    a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked-PE BASS PPS submitted stereo PCM/OFF/restart/live-NNA snapshot/stop/free/lifetime');
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);
  const mutations=[
    ['key','(note - i.pitchPanCenter)','(map.note - i.pitchPanCenter)'],
    ['sign','* i.pitchPanSeparation / 8','* -i.pitchPanSeparation / 8'],
    ['round','Math.floor((note - i.pitchPanCenter)','Math.trunc((note - i.pitchPanCenter)'],
    ['clamp','), 0, 64) * 4', '), 0, 63) * 4'],
    ['endpoint','pan === 255 ? 64 : pan / 4','pan / 4'],
    ['default order','c.pan = pan;','pan = c.pan; c.pan = pan;'],
    ['copy','if (prev && !prev.ended) prev.randomPan = v.randomPan;','if (prev && !prev.ended) { prev.randomPan = v.randomPan; prev.pan = v.pan; }'],
    ['envelope order','Math.abs(audiblePan - 128)','Math.abs(audiblePan + v.randomPan * 4 - 128)']
  ];
  for(const [name,from,to] of mutations){const b=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log('PASS IT pitch-pan primary arithmetic/defaults/envelope/RNG/NNA/PCM/chunks/reset/repeat/seek; 8 mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,suite,publicSuite};
