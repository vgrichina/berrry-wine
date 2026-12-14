'use strict';
const assert = require('node:assert/strict');
const {moduleBytes: base, cell, browser} = require('./test-it-renderer');
const {loadITInstrumentTable} = require('../lib/it-instrument-decoder');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const key = (n=60,i=1,ch=0,vol=64) => cell(null,null,n,i,vol,ch);
const fg = t => t.voices.find(v=>v.foreground&&!v.ended&&v.channel===0);
// CC0 authored IT214 compressed samples. No original media or retained inputs.
function moduleBytes(o={}) {
  const b=base({speed:1,rows:[[cell(24,0,60,1,64)]],...o}),h=loadITInstrumentTable(b);
  for(let j=0;j<2;j++) {
    const p=h.instrumentOffsets[j];
    b[p+26]=o.swing?.[j]??0;b[p+27]=o.random?.[j]??0;
    b[p+22]=(o.pps?.[j]??0)&255;b[p+23]=60;b[p+18]=o.dct?.[j]??0;
    if(o.defaultPan?.[j]!==undefined)b[p+25]=o.defaultPan[j];
    if(o.vibrato?.[j])b.set(o.vibrato[j],h.sampleOffsets[j]+76);
  }
  return b;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  const first=(command,parameter,o={},volume=64)=>{
    const p=make({...o,rows:[[cell(command,parameter,60,1,volume)]]}),out=p.render(1);
    return {p,out,v:fg(out.events[0])};
  };
  // Independent literal endpoint/odd/center vectors and stereo PCM BEFORE
  // aggregate comparisons. IT XA4 is positional; S91 is phase surround.
  for(const [byte,pan,l,r] of [
    [0,0,.5,0],[1,0,.5,0],[2,4,.4921875,.0078125],
    [3,4,.4921875,.0078125],[126,128,.25,.25],[127,128,.25,.25],
    [128,128,.25,.25],[129,128,.25,.25],[130,132,.2421875,.2578125],
    [164,164,.1796875,.3203125],[253,252,.0078125,.4921875],
    [254,255,.001953125,.498046875],[255,255,.001953125,.498046875]
  ]) {
    const {p,out,v}=first(24,byte);assert.equal(v.pan,pan);assert.equal(v.pan256,pan);
    assert.equal(v.surround,false);assert.equal(p.getState().voice.channels[0].pan,pan);
    assert.deepEqual(Array.from(out.pcm),[l,r]);assert.equal(p.getState().voice.rng.draws,0);
  }
  const s8=[0,16,36,52,68,84,104,120,136,152,172,188,204,220,240,255];
  for(let n=0;n<16;n++) {
    const {p,out,v}=first(19,0x80+n,{channelPan:100,random:[13,0],pps:[8,0]});
    assert.equal(v.pan,s8[n]);assert.equal(v.pan256,s8[n]);assert.equal(v.randomPan,0);assert.equal(v.surround,false);
    assert.deepEqual(Array.from(out.pcm),[(256-s8[n])/512,s8[n]/512]);assert.equal(p.getState().voice.rng.draws,1);
  }
  let x=first(19,0x91,{pps:[8,0],random:[13,0]});
  assert.equal(x.v.pan,128);assert.equal(x.v.surround,true);assert.equal(x.v.randomPan,0);
  assert.deepEqual(Array.from(x.out.pcm),[.25,-.25]);
  const center=first(24,128);assert.deepEqual(Array.from(center.out.pcm),[.25,.25]);
  x=first(19,0x90,{channelPan:100});assert.equal(x.v.surround,true);assert.deepEqual(Array.from(x.out.pcm),[.25,-.25]);
  x=first(19,0x90,{channelPan:16,random:[13,0]});assert.equal(x.v.pan,64);assert.equal(x.v.randomPan,-6);
  assert.equal(x.v.surround,false);assert.equal(x.v.pan256,40);
  x=first(19,0x91,{flags:12});assert.equal(x.v.surround,true);assert.deepEqual(Array.from(x.out.pcm),[.25,.25]);
  for(const flags of [1,9,17,25,33,41,49,57])for(const [cmd,param,pan,surround] of [[24,255,255,false],[19,0x88,136,false],[19,0x91,128,true]]) {
    const {v}=first(cmd,param,{flags});assert.equal(v.pan,pan);assert.equal(v.surround,surround);assert.equal(v.instrument,0);
  }
  // Every X byte, not an accidentally accepted 00..80-only S3M subset.
  for(let byte=0;byte<256;byte++) {
    const {v}=first(24,byte);const expected=Math.min(255,Number((BigInt(byte)+2n)/4n)*4);
    assert.equal(v.pan,expected);
  }
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o) {const f=decode(moduleBytes(o));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  const bad=(f,code)=>assert.throws(f,e=>e.code===code);
  // Invalid direct ticks and reserved S9 subcommands fail BEFORE note/RNG.
  for(const [cmd,bytes,code] of [[24,[-1,256,1.5,NaN],'INVALID'],[19,[0x33,0x92,0x93,0x94,0x95,0x96,0x97,0x98,0x99,0x9a,0x9b,0x9c,0x9d,0x9e,0x9f],'UNSUPPORTED']])for(const byte of bytes) {
    const {p,s}=voice({random:[13,0],swing:[100,0]});const t=s.advance({maxTicks:1}).events;
    t[0].commands[0].command=cmd;t[0].commands[0].parameter=byte;
    const before=plain(p.getState());bad(()=>p.advance(t),code);const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  bad(()=>make({rows:[[cell(19,0x33)]]}).render(1),'UNSUPPORTED');
  // Tick zero only: do not repeat X each tick over a moving pan envelope.
  let p=make({speed:3,rows:[[cell(24,64,60,1,64)],[cell(24,0)],[cell(19,0x80)]],
    envelopes:[[1,'pan',[[0,0],[8,32]],1]]}),out=p.render(1440);
  assert.deepEqual(plain(out.events.map(t=>[fg(t).pan,fg(t).pan256])),[[64,64],[64,72],[64,80],[0,0],[0,0],[0,0],[0,0],[0,0],[0,0]]);
  // X00 is literal left after a right command; S80 also does not reuse S8F.
  p=make({rows:[[cell(24,255,60,1,64)],[cell(24,0)],[cell(19,0x8f)],[cell(19,0x80)],[cell(19,0x91)],[cell(19,0x90)],[cell(24,128)]]});out=p.render(1120);
  assert.deepEqual(plain(out.events.map(t=>[fg(t).pan,fg(t).surround])),[[255,false],[0,false],[255,false],[0,false],[128,true],[128,true],[128,false]]);
  // A note-less command owns the channel default even without an allocated
  // foreground; instrument/sample defaults on the later key still win.
  for(const [defaults,expected] of [[{},0],[{defaultPan:[16]},64],[{samples:[{pan:128|48}]},192]]) {
    p=make({...defaults,rows:[[cell(24,0)],[key()]]});out=p.render(320);assert.equal(out.events[0].voices.length,0);assert.equal(fg(out.events[1]).pan,expected);
  }
  p=make({rows:[[cell(19,0x91)],[key(68)],[cell(24,32)],[key(68)]],pps:[8,0]});out=p.render(640);
  assert.deepEqual(plain(out.events.slice(1).map(t=>[fg(t).pan,fg(t).surround])),[[128,true],[32,false],[64,false]]);
  p=make({maps:[[1,61,61,0]],random:[13,0],rows:[[key()],[cell(24,0,61,1)],[key(62)]]});out=p.render(480);
  assert.equal(fg(out.events[1]).id,1);assert.equal(fg(out.events[1]).pan,0);assert.equal(fg(out.events[2]).pan,0);
  assert.equal(p.getState().voice.rng.draws,2);
  // Same-row defaults/PPS/RV/RP precede explicit command, envelope follows.
  // The main pan command wins over the volume pan; no extra RNG draw.
  x=first(24,64,{defaultPan:[48],samples:[{pan:128|8}],pps:[8,0],swing:[100,0],random:[13,0],envelopes:[[1,'pan',[[0,16]],1]]},192);
  assert.equal(x.v.pan,64);assert.equal(x.v.pan256,96);assert.equal(x.v.randomPan,0);assert.equal(x.v.volumeSwing.random,-54);
  assert.deepEqual(Array.from(x.out.pcm),[.09033203125,.05419921875]);
  assert.equal(x.p.getState().voice.rng.draws,1);assert.equal(x.p.getState().voice.volumeSwingRng.draws,1);
  // Existing G early return still reaches pan processing. No target trigger
  // draws or background changes; PPS/RV/DCT+G restrictions remain explicit.
  for(const flags of [13,45])for(const cmd of [[24,64],[19,0x8f],[19,0x91],[19,0x90]]) {
    p=make({flags,random:[13,0],rows:[[key()],[cell(...cmd,72,null,195)]]});out=p.render(320);
    assert.equal(fg(out.events[1]).id,1);assert.equal(p.getState().voice.rng.draws,1);
    const v=fg(out.events[1]);assert.equal(v.pan,cmd[1]===64?64:cmd[1]===0x8f?255:128);
    assert.equal(v.surround,cmd[1]===0x91);
  }
  for(const o of [{pps:[8,0]},{swing:[100,0]},{dct:[1,0],nna:[1,1]}]) {
    const {p,s}=voice({...o,rows:[[key()],[cell(24,0,72,null,195)]]});p.advance(s.advance({maxTicks:1}).events);
    const before=plain(p.getState());bad(()=>p.advance(s.advance({maxTicks:1}).events),'UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Instrument-only and special-note+instrument remain explicit lifecycle
  // refusals. Selecting a new instrument WITH a key reapplies its defaults.
  for(const n of [null,254,255])bad(()=>make({rows:[[key()],[cell(24,64,n,2)]]}).render(320),'UNSUPPORTED');
  p=make({defaultPan:[16,48],samples:[{}, {pan:128|8}],rows:[[cell(24,0,60,1)],[key(60,2)]]});out=p.render(320);
  assert.equal(fg(out.events[1]).pan,32);assert.equal(fg(out.events[1]).sample,2);
  // Departing NNA voice retains its OWN base/surround/envelope and receives
  // only the established next RP copy, before the new foreground clears RP.
  for(const nna of [0,1,2,3]) {
    p=make({nna:[nna,0],random:[13,0],pps:[8,0],swing:[100,0],
      envelopes:[[1,'pan',[[0,0],[8,16]],1]],rows:[[key(68)],[cell(24,0,52,1)],[cell(19,0x91,76,1)],[cell(24,255)]]},{rngState:4169137152});out=p.render(640);
    const a=out.events;assert.equal(fg(a[0]).pan,160);assert.equal(fg(a[1]).pan,0);assert.equal(fg(a[2]).pan,128);assert.equal(fg(a[3]).pan,255);
    if(nna) {
      const old=a[3].voices.find(v=>v.id===1),departing=a[3].voices.find(v=>v.id===2);
      assert.equal(old.pan,160);assert.equal(old.surround,false);assert.equal(old.randomPan,-6);
      assert.equal(departing.pan,0);assert.equal(departing.surround,false);
      assert.equal(departing.randomPan,7);assert.equal(old.envelopes.pan.position,3);
    }
    assert.equal(p.getState().voice.rng.draws,3);assert.equal(p.getState().voice.volumeSwingRng.draws,3);
  }
  // Surround tails stay surround when the foreground becomes positional.
  p=make({nna:[1,0],rows:[[cell(19,0x91,60,1)],[cell(24,0,60,1)],[cell(24,255)]]});out=p.render(480);
  assert.equal(out.events[2].voices.find(v=>v.id===1).surround,true);
  p=make({nna:[1,0],samples:[{pcm:[64,64,64,64]}],rows:[[cell(19,0x91,60,1,64)],[cell(24,0,60,1,64)],[cell(24,255)]]});out=p.render(480);
  assert.deepEqual(Array.from(out.pcm.slice(0,2)),[.25,-.25]);
  assert.deepEqual(Array.from(out.pcm.slice(320,322)),[.75,-.25]);
  assert.deepEqual(Array.from(out.pcm.slice(640,642)),[.251953125,.248046875]);
  // Independent channel scope, including a no-voice neighbor's default.
  p=make({rows:[[key(60,1,0),key(60,1,1)],[cell(19,0x91),cell(24,0,null,null,null,2)]]});out=p.render(320);
  const state=p.getState().voice;assert.equal(state.channels[2].pan,0);assert.equal(state.channels[1].pan,128);
  assert.equal(out.events[1].voices.find(v=>v.channel===1).surround,false);
  // Physical end cannot make stale pan commands reach a reused incarnation.
  p=make({samples:[{pcm:[64,0],loop:null}],rows:[[key()],[cell(24,0)],[key()]]},{maxVoices:1});out=p.render(480);
  assert.equal(out.events[1].voices[0].pan,128);assert.equal(fg(out.events[2]).pan,0);assert.equal(fg(out.events[2]).id,2);
  // Suppressed events do not change defaults or allocate/draw; budget yields
  // also leave the complete state untouched.
  {const {p,s}=voice({random:[13,0],swing:[100,0]});const t=s.advance({maxTicks:1}).events,before=plain(p.getState());
    assert.equal(p.advance(t,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);
    t[0].commands[0].applied=false;p.advance(t);assert.equal(p.getState().voices.filter(Boolean).length,0);assert.equal(p.getState().channels[0].pan,128);assert.equal(p.getState().rng.draws,0);}
  {const o={random:[13,0],swing:[50,0],vibrato:[[1,64,64,3]]},a=make({...o,rows:[[key()],[cell(24,0)],[cell(19,0x91)],[cell(19,0x90)],[cell(19,0x8f)]]}),b=make({...o,rows:[[key()],[cell()],[cell()],[cell()],[cell()]]});
    a.render(800);b.render(800);const x=a.getState().voice,y=b.getState().voice;
    assert.deepEqual(plain(x.rng),plain(y.rng));assert.deepEqual(plain(x.volumeSwingRng),plain(y.volumeSwingRng));assert.deepEqual(plain(x.effects),plain(y.effects));}
  // Exact chunk/repeat/reset/stop+restart/saved-frontier reconstruction, with
  // all three independent random streams active and live NNA backgrounds.
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows:[[key()],[cell(24,0,62,1)],[cell(19,0x91,64,1)],[cell(19,0x8f)],[cell(19,0x90)],[cell(2,0)]]};
  for(const ramp of [false,true]) {
    const bytes=moduleBytes(song),opts={ramp,repeat:3},p=api.createRenderer(bytes,8000,opts),q=api.createRenderer(bytes,8000,opts),whole=p.render(2300),pcm=[],events=[];
    for(const n of [0,1,159,3,477,0,320,1340]){const r=q.render(n);pcm.push(...r.pcm);events.push(...plain(r.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(plain(q.getState()),plain(p.getState()));
    q.reset();assert.deepEqual(q.render(2300).pcm,whole.pcm);q.stop();q.reset();assert.deepEqual(q.render(2300).pcm,whole.pcm);assert(q.getState().repeats>0);
    const player=require('../lib/it-bass-player'),s=player.create(bytes,8000,ramp?0x204:4);player.pull(s,1001);
    const saved=plain(s),expected=player.pull(s,777);saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,777),expected);
    for(const v of [s,saved])player.dispose(v);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),o={nna:[1,1],random:[13,13],swing:[50,50],rows:[[cell(24,0,60,1)],[cell(24,255,60,1)],[cell(19,0x91,60,1)],[cell(19,0x90)],[cell(19,0x88)]]},raw=moduleBytes(o);
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);
    assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
    function control(bytes) {const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    assert.deepEqual(pcm,control(raw));
    // Keep every note, instrument, volume and row identical in the OFF and
    // fixed-position controls, so only the pan commands explain the change.
    for(const [cmd,param] of [[null,null],[24,0],[24,255],[19,0x91]]) {
      const rows=o.rows.map(row=>row.map(([ch,n,i,v])=>cell(cmd,param,n,i,v,ch)));
      assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));
    }
    const voices=player.inspect(s).voice.voices.filter(v=>v&&!v.ended);
    assert.equal(voices.find(v=>v.id===1).pan,0);assert.equal(voices.find(v=>v.id===2).pan,255);assert.equal(voices.find(v=>v.id===3).pan,136);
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
  console.log('PASS checked-PE public BASS IT pan submitted stereo PCM/OFF/left/right/surround/restart/live-NNA snapshot/stop/free/lifetime');
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);
  const mutations=[
    ['scale','((byte + 2) >> 2) * 4','((byte + 2) >> 3) * 4'],
    ['endpoint','Math.min(255, ((byte + 2) >> 2) * 4)','Math.min(254, ((byte + 2) >> 2) * 4)'],
    ['round','((byte + 2) >> 2) * 4','(byte >> 2) * 4'],
    ['S8 scale','(p & 15) * 17','(p & 15) * 16'],
    ['surround','const surround = e.command === 19 && p === 0x91;','const surround = false;'],
    ['S90 meaning','p !== 0x90','true'],
    ['zero memory','e.command === 24 || (e.command === 19','(e.command === 24 && p !== 0) || (e.command === 19'],
    ['default','owned.pan = pan; owned.surround = surround;','owned.surround = surround;'],
    ['RP reset','v.randomPan = 0; v.surround = surround;','v.surround = surround;'],
    ['scope','if (v && !v.ended) {\n                v.pan = pan;','for (const v of voices) if (v && !v.ended) {\n                v.pan = pan;']
  ];
  for(const [name,from,to] of mutations){const b=browser({'it-voice-effects':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  for(const [name,from,to] of [
    ['NNA base copy','if (prev && !prev.ended) prev.randomPan = v.randomPan;','if (prev && !prev.ended) { prev.randomPan = v.randomPan; prev.pan = v.pan; }'],
    ['order','const rawCommands = commands.map','effects.advance({...t, commands}, s.channels, s.voices); const rawCommands = commands.map']
  ]) {const b=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log('PASS IT pan literal X/S8/S90/S91, PCM/RNG/defaults/envelope/NNA/G/chunks/reset/repeat/seek; '+(mutations.length+2)+' mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,suite,publicSuite};
