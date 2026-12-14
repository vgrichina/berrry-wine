'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {moduleBytes: base, cell, browser} = require('./test-it-renderer');
const {loadITInstrumentTable} = require('../lib/it-instrument-decoder');
const {loadITSampleTable} = require('../lib/it-sample-decoder');
const {loadITPatternTable} = require('../lib/it-pattern-decoder');
const {createSequencer} = require('../lib/it-sequencer');
const voice = require('../lib/it-voice-state'), renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
// Whole authored compressed modules. RP is an instrument byte; never patch an
// original song, substitute PCM, or read retained-run data in a tracked test.
function moduleBytes(o = {}) {
  const b = base(o), h = loadITInstrumentTable(b);
  for (let j = 0; j < 2; j++) {
    b[h.instrumentOffsets[j] + 27] = (o.amounts || [64,13])[j];
    if (o.instrumentPans?.[j] !== undefined) b[h.instrumentOffsets[j]+25] = o.instrumentPans[j];
  }
  return b;
}
const current = t => t.voices.find(v => v.foreground && !v.ended);
function core(bytes, opts = {}, api = voice) {
  const h = loadITInstrumentTable(bytes), s = loadITSampleTable(bytes);
  return {player: api.createVoiceState(h,s,{effects:true,...opts}),
    events: createSequencer(h,loadITPatternTable(bytes)).advance({maxTicks:128}).events};
}
function suite(vapi = voice, rapi = renderer) {
  const first = (o,opts={}) => {
    const c=core(moduleBytes({speed:1,rows:[[cell(null,null,60,1)]],...o}),opts,vapi);
    return {v:current(c.player.advance(c.events.slice(0,1)).outputs[0]), p:c.player};
  };
  // Literal inverse-step states produce EXACT low/middle/high uint32 draws.
  // Range is inclusive 0..RP, integer division toward zero before scaling.
  for (const [state,raw] of [[142607360,0],[71303680,2147483648],[4169137152,4294967264]]) {
    for (const [amount,swings] of [[0,[0,0,0]],[1,[0,1,1]],[13,[-6,1,7]],[32,[-16,0,16]],[64,[-32,0,32]]]) {
      const idx=raw===0?0:raw===2147483648?1:2, {v,p}=first({amounts:[amount,0]},{rngState:state});
      assert.equal(v.randomPan,swings[idx]);assert.equal(v.pan,128);
      assert.equal(v.pan256,Math.max(0,Math.min(255,128+swings[idx]*4)));
      assert.equal(p.getState().rng.draws,amount?1:0);
      assert.equal(p.getState().rng.state,amount?raw:state);
    }
  }
  const rows=Array.from({length:8},()=>[cell(null,null,60,1)]);
  let c=core(moduleBytes({speed:1,rows}),{rngSeed:1},vapi);
  const seq=c.player.advance(c.events.slice(0,8)).outputs;
  assert.deepEqual(Array.from(seq,t=>current(t).randomPan),[-32,-32,-28,-32,-31,-14,-28,-20]);
  assert.equal(c.player.getState().rng.state,832114880);assert.equal(c.player.getState().rng.draws,8);
  const snap=c.player.getState();snap.rng.state=99;snap.voices[0].randomPan=99;
  for(let j=0;j<20;j++) c.player.getState();
  assert.equal(c.player.getState().rng.state,832114880);
  c.player.reset();assert.equal(c.player.getState().rng.state,1);assert.equal(c.player.getState().rng.draws,0);
  assert.deepEqual(plain(c.player.advance(c.events.slice(0,8)).outputs),plain(seq));
  // Separate players, split tick batches, zero work and snapshots cannot
  // consume the sequence or couple the streams.
  const a=core(moduleBytes({speed:1,rows}),{rngSeed:1},vapi),b=core(moduleBytes({speed:1,rows}),{rngSeed:1},vapi);
  assert.equal(a.player.advance(a.events.slice(0,1),{maxWork:0}).consumed,0);
  assert.equal(a.player.getState().rng.draws,0);
  const split=[];
  for(let j=0;j<8;j++) {
    split.push(...a.player.advance(a.events.slice(j,j+1)).outputs);
    b.player.advance(b.events.slice(j,j+1));b.player.getState();
  }
  assert.deepEqual(plain(split),plain(seq));
  assert.equal(first({}, {rngSeed:0}).p.getState().rng.state,262176);
  assert.notEqual(first({}, {rngSeed:4169137152}).v.pan256,first({}, {rngSeed:1}).v.pan256);
  // Default precedence: channel -> instrument -> sample. Envelope uses the
  // UNSWUNG base; swing is added afterward, then clamped. It never feeds back.
  for(const [options,basePan] of [[{channelPan:8},32],[{channelPan:8,instrumentPans:[48]},192],
    [{channelPan:8,instrumentPans:[48],samples:[{pan:128|16}]},64]]) {
    const {v,p}=first({...options,amounts:[13,0],envelopes:[[1,'pan',[[0,16]],1]]},{rngState:4169137152});
    assert.equal(v.pan,basePan);assert.equal(p.getState().channels[0].pan,basePan);
    assert.equal(v.pan256,basePan+Math.trunc((128-Math.abs(basePan-128))/2)+28);
  }
  assert.equal(first({channelPan:64},{rngState:4169137152}).v.pan256,255);
  assert.equal(first({channelPan:0},{rngState:142607360}).v.pan256,0);
  // Explicit volume pan overrides swing (FX_SETPAN) without another draw.
  let bytes=moduleBytes({speed:1,rows:[[cell(null,null,60,1,144)],[cell(null,null,null,null,176)]]});
  c=core(bytes,{rngState:4169137152},vapi);
  let out=c.player.advance(c.events.slice(0,2)).outputs;
  assert.deepEqual(Array.from(out,t=>[current(t).pan,current(t).pan256]),[[64,64],[192,192]]);
  assert.equal(c.player.getState().rng.draws,1);
  // The G early-return branch has the same explicit-pan override and never
  // re-samples a target, even with an explicit instrument number.
  c=core(moduleBytes({speed:1,rows:[[cell(null,null,60,1)],[cell(7,4,72,1,144)]]}),{rngState:4169137152},vapi);
  out=c.player.advance(c.events.slice(0,2)).outputs;
  assert.equal(current(out[0]).randomPan,32);assert.equal(current(out[1]).randomPan,0);
  assert.equal(current(out[1]).pan256,64);assert.equal(c.player.getState().rng.draws,1);
  // Surround still consumes a required trigger draw but ignores ordinary pan
  // at the PCM adapter. A subsequent explicit pan clears surround, keeps draw.
  const surround=moduleBytes({speed:1,channelPan:100,rows:[[cell(null,null,60,1)],[cell(null,null,null,null,160)]]});
  let p=rapi.createRenderer(surround,8000,{rngState:4169137152}),r=p.render(160);
  assert.ok(r.pcm.some(x=>x!==0));for(let j=0;j<r.pcm.length;j+=2)assert.ok(r.pcm[j]===-r.pcm[j+1]);
  r=p.render(160);assert.equal(current(r.events[0]).surround,false);assert.equal(p.getState().voice.rng.draws,1);
  for(const [options,pan] of [[{separation:64},191.5],[{flags:12},128]]) {
    p=rapi.createRenderer(moduleBytes({speed:1,rows:[[cell(null,null,60,1)]],...options}),8000,{rngState:4169137152});
    p.render(1);assert.equal(p.getState().mixer.voices[0].pan,pan);assert.equal(p.getState().voice.rng.draws,1);
  }
  // G/L/volume G: same sample, changed instrument on same sample, compatible
  // ignored instrument, and instrument-only target changes draw ONLY on a
  // genuine sample trigger, using the existing compatibility flag policy.
  for(const flags of [5,13,21,29,37,45,53,61]) for(const command of [[7,4,null],[12,2,null],[null,null,195]]) {
    const [fx,param,vol]=command;
    for(const sameSample of [false,true]) {
      const maps=sameSample?Array.from({length:120},(_,key)=>[2,key,key,1]):[];
      bytes=moduleBytes({flags,speed:1,maps,rows:[[cell(null,null,60,1)],[cell(fx,param,64,2,vol)],
        [cell(fx,param,null,2,vol)],[cell(null,null,255)]]});
      c=core(bytes,{rngState:4169137152},vapi);out=c.player.advance(c.events.slice(0,4)).outputs;
      const initial=current(out[0]),target=current(out[1]),last=current(out[3]);
      const triggers=(flags&32)||sameSample?1:2;
      assert.equal(c.player.getState().rng.draws,triggers);
      assert.equal(target.id===initial.id,triggers===1);
      if(triggers===1)assert.equal(target.randomPan,initial.randomPan);
      assert.equal(last.randomPan,target.randomPan);assert.equal(last.sampleReleased,true);
    }
  }
  // The new channel draw is copied into its departing NNA foreground before
  // the foreground's later effects; targets/releases do not draw again.
  for(const nna of [1,2,3]) {
    c=core(moduleBytes({speed:1,nna:[nna,0],rows:[[cell(null,null,60,1)],
      [cell(null,null,62,2)],[cell(7,4,67)],[cell(null,null,255)]]}),{rngState:4169137152},vapi);
    out=c.player.advance(c.events.slice(0,4)).outputs;
    const old=current(out[0]);
    for(const t of out.slice(1))assert.equal(t.voices.find(v=>v.id===old.id).randomPan,-6);
    assert.equal(c.player.getState().rng.draws,2);
  }
  // Sample mode ignores instrument RP; absent/unmapped/suppressed notes do
  // not draw. All unrelated unsupported controls still fail explicitly.
  c=core(moduleBytes({flags:9,speed:1,rows:[[cell(null,null,60,1)]]}),{},vapi);
  assert.equal(current(c.player.advance(c.events.slice(0,1)).outputs[0]).randomPan,0);
  assert.equal(c.player.getState().rng.draws,0);
  const noInstrument=moduleBytes({flags:9,speed:1,rows:[[cell(null,null,60,1)]]}), nh=loadITInstrumentTable(noInstrument);
  nh.instrumentCount=0;nh.instruments=[];
  const np=vapi.createVoiceState(nh,loadITSampleTable(noInstrument),{effects:true});np.advance(c.events.slice(0,1));
  assert.equal(np.getState().rng.draws,0);assert.equal(np.getState().voices[0].randomPan,0);
  c=core(moduleBytes({speed:1,maps:[[1,60,60,0]],rows:[[cell(null,null,60,1)]]}),{},vapi);
  assert.equal(c.player.advance(c.events.slice(0,1)).outputs[0].voices.length,0);assert.equal(c.player.getState().rng.draws,0);
  c=core(moduleBytes({speed:1,rows:[[cell(null,null,60,1)]]}),{},vapi);
  c.events[0].commands[0].applied=false;c.player.advance(c.events.slice(0,1));assert.equal(c.player.getState().rng.draws,0);
  for(const rows of [[[cell(null,null,null,1)]],[[cell(null,null,60)]]]) {
    c=core(moduleBytes({speed:1,rows}),{},vapi);assert.throws(()=>c.player.advance(c.events.slice(0,1)),e=>e.code==='UNSUPPORTED');
    assert.equal(c.player.getState().rng.draws,0);
  }
  c=core(moduleBytes({speed:1,rows:[[cell(7,4,60,1)]]}),{},vapi);
  assert.equal(current(c.player.advance(c.events.slice(0,1)).outputs[0]).randomPan,-32);assert.equal(c.player.getState().rng.draws,1);
  for(const request of [{maxOutputs:0},{maxTicks:0},{maxCommands:0},{maxWork:0}]) {
    c=core(moduleBytes({speed:1,rows:[[cell(null,null,60,1)]]}),{},vapi);
    assert.equal(c.player.advance(c.events.slice(0,1),request).consumed,0);assert.equal(c.player.getState().rng.draws,0);
  }
  c=core(moduleBytes({speed:1,rows:[[cell(null,null,60,1)]]}),{maxVoices:0},vapi);
  assert.throws(()=>c.player.advance(c.events.slice(0,1)),e=>e.code==='LIMIT');assert.equal(c.player.getState().rng.draws,0);
  for(const value of [-1,65,NaN,1.5,Infinity]) {
    const f=moduleBytes(),h=loadITInstrumentTable(f);h.instruments[0].randomPan=value;
    assert.throws(()=>vapi.createVoiceState(h,loadITSampleTable(f)),e=>e.code==='INVALID');
  }
  for(const field of ['rngSeed','rngState']) for(const value of [-1,4294967296,NaN,1.5,Infinity,null,{}]) {
    assert.throws(()=>core(moduleBytes(),{[field]:value},vapi),e=>e.code==='INVALID');
    assert.throws(()=>rapi.createRenderer(moduleBytes(),8000,{[field]:value}),e=>e.code==='INVALID');
  }
  for(const [offset,value] of [[18,1],[22,1],[26,1],[58,128|32]]) {
    bytes=moduleBytes({rows:[[cell(null,null,60,1)]]});const h=loadITInstrumentTable(bytes);bytes[h.instrumentOffsets[0]+offset]=value;
    if(offset===22||offset===26) { bytes[h.instrumentOffsets[0]+18]=1; bytes[h.instrumentOffsets[0]+17]=1; } // DCT+PPS/swing remains unsupported.
    p=rapi.createRenderer(bytes,8000);assert.throws(()=>p.render(1),e=>e.code==='UNSUPPORTED');
  }
  // Renderer uses REAL decoded RP for stereo PCM; arbitrary chunk partition,
  // reset, stop/reset and two interleaved players reproduce exactly.
  bytes=moduleBytes({speed:1,rows});
  const renderParts=(p,parts)=>parts.flatMap(n=>Array.from(p.render(n).pcm));
  p=rapi.createRenderer(bytes,8000,{rngSeed:71303680});
  const whole=renderParts(p,[1280]),end=plain(p.getState().voice.rng);
  p.reset();assert.equal(p.getState().voice.rng.draws,0);
  assert.deepEqual(renderParts(p,[1,7,152,311,9,800]),whole);assert.deepEqual(plain(p.getState().voice.rng),end);
  p.stop();p.reset();assert.deepEqual(renderParts(p,[1280]),whole);
  const q=rapi.createRenderer(bytes,8000,{rngSeed:71303680});
  assert.deepEqual(renderParts(q,[1280]),whole);q.reset();p.reset();
  for(let j=0;j<8;j++){q.render(0);q.getState();assert.deepEqual(Array.from(p.render(160).pcm),Array.from(q.render(160).pcm));}
  const low=rapi.createRenderer(bytes,8000,{rngState:142607360}).render(1).pcm;
  const high=rapi.createRenderer(bytes,8000,{rngState:4169137152}).render(1).pcm;
  assert.ok(low[0]>low[1]);assert.ok(high[0]<high[1]);
  p=rapi.createRenderer(bytes,8000,{maxWork:0});assert.throws(()=>p.render(1),e=>e.code==='LIMIT');assert.equal(p.getState().voice.rng.draws,0);
}
function main() {
  suite();const b=browser();suite(b.voice,b.renderer);
  const mutants=[
    ['ignore','randomPan: randomPan(i ? i.randomPan : 0)','randomPan: 0'],
    ['range','(amount + 1) * rngState','amount * rngState'],
    ['odd midpoint','Math.floor(amount / 2)','amount / 2'],
    ['scale','v.randomPan * 4','v.randomPan'],
    ['clamp','+ v.randomPan * 4, 0, 255)','+ v.randomPan * 4, -128, 383)'],
    ['order','Math.abs(audiblePan - 128)','Math.abs(audiblePan + v.randomPan * 4 - 128)'],
    ['advance','if (!amount) return 0;','if (false) return 0;'],
    ['reset','rngState = rngInitialState; rngDraws = 0;','rngState = rngState === undefined ? rngInitialState : rngState; rngDraws = 0;'],
    ['step','n << 5) >>> 0','n ^ (n << 5)) >>> 0'],
    ['background','if (prev && !prev.ended) prev.randomPan = v.randomPan;','if (prev && !prev.ended) prev.randomPan = 0;'],
    ['target','effects.setTarget(prev, map.note);','prev.randomPan = randomPan(i ? i.randomPan : 0); effects.setTarget(prev, map.note);'],
    ['snapshot','function getState() {','function getState() { randomPan(64);']
    ,['explicit pan','c.pan = v.pan; v.randomPan = 0;','c.pan = v.pan;']
    ,['G explicit pan','c.pan = prev.pan; prev.randomPan = 0;','c.pan = prev.pan;']
    ,['cross-player','let n = rngState || 1;\n      n ^= n << 13; n ^= n >>> 17;\n      rngState = (n << 5) >>> 0;',
      'let n = globalThis.__itPanShared || rngState || 1;\n      n ^= n << 13; n ^= n >>> 17;\n      rngState = globalThis.__itPanShared = (n << 5) >>> 0;']
  ];
  for(const [name,from,to] of mutants) {
    assert.ok(fs.readFileSync(require.resolve('../lib/it-voice-state'),'utf8').includes(from),name);
    const m=browser({'it-voice-state':[from,to]});assert.throws(()=>suite(m.voice,m.renderer),undefined,name+' must be RED');
  }
  const m=browser({'it-renderer':['maxTicks: cap.maxTicks, rngSeed, rngState','maxTicks: cap.maxTicks']});
  assert.throws(()=>suite(m.voice,m.renderer),undefined,'renderer seed hook must be RED');
  console.log('PASS IT random pan literal ranges, seeded triggers/NNA/flags, stereo PCM, UMD/chunks/reset/caps; '+(mutants.length+1)+' mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,cell,suite};
