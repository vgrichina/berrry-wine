'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {moduleBytes: base, cell, browser} = require('./test-it-renderer');
const {loadITInstrumentTable} = require('../lib/it-instrument-decoder');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
// CC0 authored module/sample data. The existing encoder writes IMPI/IMPS,
// compressed signed IT214 deltas, and a real looped ramp, never game assets.
function moduleBytes(o = {}) {
  const b = base({speed:1, rows:[[cell(null,null,60,1)]],
    samples:[{pcm:Array.from({length:64},(_,i)=>(i-32)*3)}], ...o});
  const h = loadITInstrumentTable(b);
  for (let i=0;i<2;i++) b.set(o.vibrato?.[i] || [64,4,64,0],h.sampleOffsets[i]+76);
  if(o.version) b.writeUInt16LE(o.version,42);
  return b;
}
const live = t => t.voices.filter(v=>!v.ended);
function suite(api = renderer) {
  const make = (o={}, opts={}) => {
    const r=api.createRenderer(moduleBytes(o),8000,opts);
    return {...r,render(n) { const out=r.render(n);return {...out,events:plain(out.events)}; }};
  };
  let p=make(), out=p.render(1920), vs=out.events.map(t=>live(t)[0]);
  // Literal vectors from ITTECH's AL carry/AH depth accumulator and
  // it2play 4ff2781 UpdateAutoVibrato/FineSineData (advance phase BEFORE lookup).
  // Rate64, speed64: one depth step per four ticks, signed fine-linear slides.
  assert.deepEqual(vs.map(v=>v.sampleVibrato.phase),[64,128,192,0,64,128,192,0,64,128,192,0]);
  assert.deepEqual(vs.map(v=>v.sampleVibrato.accumulator),[64,128,192,256,320,384,448,512,576,640,704,768]);
  assert.deepEqual(vs.map(v=>v.sampleVibrato.slide),[0,0,0,0,1,0,-1,0,2,0,-2,0]);
  for(const [i,ratio] of [[4,1.0009029427989777],[6,0.9990978717712101],
    [8,1.0018067009036538],[10,0.9981965573777615]]) {
    assert.ok(Math.abs(vs[i].effects.frequencyHz/vs[0].effects.frequencyHz-ratio)<1e-14);
    assert.equal(vs[i].effects.period,vs[0].effects.period);
  }
  for(const version of [0x214,0x215]) for(const flags of [5,13,21,29,37,45,53,61]) {
    const a=make({version,flags}).render(1920).events.map(t=>live(t)[0]);
    assert.deepEqual(a.map(v=>v.sampleVibrato.slide),[0,0,0,0,1,0,-1,0,2,0,-2,0]);
    assert.equal(a[4].effects.frequencyHz/a[0].effects.frequencyHz,vs[4].effects.frequencyHz/vs[0].effects.frequencyHz);
  }
  // Ramp's negative products use arithmetic floor, including -1/64.
  out=make({vibrato:[[63,2,64,1]]}).render(1920);
  assert.deepEqual(out.events.map(t=>live(t)[0].sampleVibrato.phase),[63,126,189,252,59,122,185,248,55,118,181,244]);
  assert.deepEqual(out.events.map(t=>live(t)[0].sampleVibrato.slide),[0,0,0,-1,0,0,-1,-2,1,0,-1,-2]);
  out=make({vibrato:[[64,2,64,2]]}).render(1920);
  assert.deepEqual(out.events.map(t=>live(t)[0].sampleVibrato.slide),[0,0,0,1,1,0,0,2,2,0,0,2]);
  for(const waveform of [0,1,2]) {
    const a=make({vibrato:[[63,64,64,waveform]]}).render(8000);
    assert.notDeepEqual(a.pcm,make({vibrato:[[0,0,0,0]]}).render(8000).pcm);
    assert(a.pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
  }
  // Cap the integer depth, retain the fractional accumulator, keep cycling.
  out=make({vibrato:[[64,1,63,0]]}).render(1920);
  assert.deepEqual(out.events.map(t=>live(t)[0].sampleVibrato.accumulator),[63,126,189,252,315,378,441,504,311,374,437,500]);
  for(const vib of [[64,0,64,0],[64,4,0,0],[0,4,64,0]]) {
    const a=make({vibrato:[vib]}).render(1920), b=make({vibrato:[[0,0,0,0]]}).render(1920);
    assert.deepEqual(a.pcm,b.pcm); assert(a.events.every(t=>live(t)[0].sampleVibrato.slide===0));
  }
  assert.equal(live(make({vibrato:[[0,4,64,0]]}).render(1600).events[9])[0].sampleVibrato.accumulator,640);
  // Every phase, including small negative values near zero, uses the
  // independent literal quarter-sine from the reference table.
  const quarter=[0,2,3,5,6,8,9,11,12,14,16,17,19,20,22,23,
    24,26,27,29,30,32,33,34,36,37,38,39,41,42,43,44,
    45,46,47,48,49,50,51,52,53,54,55,56,56,57,58,59,
    59,60,60,61,61,62,62,62,63,63,63,64,64,64,64,64,64];
  p=make({speed:8,vibrato:[[1,64,64,0]]});
  const all=[];for(let i=0;i<32;i++)all.push(...p.render(2560).events.map(t=>live(t)[0]));
  for(let i=256;i<512;i++) {
    const phase=(i+1)&255, at=phase&127, magnitude=quarter[at<=64?at:128-at];
    assert.equal(all[i].sampleVibrato.slide,phase<128?magnitude: -magnitude || 0);
  }
  // Automatic modulation is applied once AFTER H/G/tuning/envelope pitch.
  for(const flags of [5,13,29]) for(const rows of [
    [[cell(8,0x48,60,1)],[cell(8,0)],[cell(4,2)]],
    [[cell(null,null,60,1)],[cell(7,4,72)],[cell(7,0)],[cell(12,2)]],
    [[cell(5,3,60,1)],[cell(6,0)],[cell(4,2)]]]) {
    const o={flags,speed:4,rows,c5:[13842,44100],envelopes:[[1,'pitch',[[0,0],[20,12]]]]};
    const a=make(o).render(1920).events,b=make({...o,vibrato:[[0,0,0,0]]}).render(1920).events;
    for(let i=0;i<a.length;i++) {
      const x=live(a[i])[0], y=live(b[i])[0];
      assert.equal(x.effects.period,y.effects.period);
      assert.equal(x.effects.vibratoPeriod,y.effects.vibratoPeriod);
      assert.equal(x.effects.pitchBend128-y.effects.pitchBend128,x.sampleVibrato.slide*200);
      assert.ok(Math.abs(x.effects.mixPeriod/y.effects.mixPeriod-2**(-x.sampleVibrato.slide/768))<1e-14);
    }
  }
  // NNA tails retain their own phase/depth/sample C5. G targets retain age;
  // a real new sample starts at zero while released backgrounds keep ticking.
  p=make({nna:[2,1],speed:4,c5:[8000,16000],rows:[
    [cell(null,null,60,1)],[cell(7,4,72)],[cell(null,null,64,2)],
    [cell(null,null,255)],[cell(null,null,60,1)]]});
  out=p.render(3200);
  assert.equal(live(out.events[7])[0].id,1);
  assert.deepEqual(live(out.events[8]).map(v=>[v.id,v.sampleVibrato.phase,v.sampleVibrato.accumulator,v.sampleVibrato.c5Speed]),[[1,64,576,8000],[2,64,64,16000]]);
  assert.equal(live(out.events[8])[0].foreground,false);
  assert.equal(live(out.events[12]).find(v=>v.id===2).sampleReleased,true);
  assert.equal(live(out.events[16]).find(v=>v.id===3).sampleVibrato.accumulator,64);
  // Separate channels/renderers, snapshot copies and deterministic reset.
  const separate=make({rows:[[cell(null,null,60,1)],[],[],[],[cell(null,null,60,1,null,1)]]});
  out=separate.render(960);
  assert.deepEqual(live(out.events[5]).map(v=>v.sampleVibrato.accumulator),[384,128]);
  const copy=separate.getState();copy.voice.voices[0].sampleVibrato.phase=999;
  assert.notEqual(separate.getState().voice.voices[0].sampleVibrato.phase,999);
  assert.equal(live(make().render(160).events[0])[0].sampleVibrato.phase,64);
  for(const ramp of [false,true]) {
    const o={speed:4,nna:[1,1],rows:[[cell(8,0x48,60,1)],[cell(7,4,72)],[cell(null,null,60,2)]]};
    const a=make(o,{ramp}), b=make(o,{ramp}), x=a.render(3200), chunks=[];
    for(const n of [1,158,2,997,17,1024,1001])chunks.push(b.render(n));
    assert.deepEqual(Float32Array.from(chunks.flatMap(c=>Array.from(c.pcm))),x.pcm);
    assert.deepEqual(plain(b.getState()),plain(a.getState()));
    assert.deepEqual(plain(chunks.flatMap(c=>c.events)),plain(x.events));
    assert(x.pcm.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));
    const off=make({...o,vibrato:[[0,0,0,0],[0,0,0,0]]},{ramp}).render(3200);
    assert.notDeepEqual(x.pcm,off.pcm,'actual PCM must be modulated');
    const first=a.getState();a.reset();const replay=a.render(3200);assert.deepEqual(replay.pcm,x.pcm);
    assert.equal(a.getState().voice.voices[0].sampleVibrato.accumulator,first.voice.voices[0].sampleVibrato.accumulator);
    a.stop();assert.equal(a.getState().voice,null);a.reset();assert.deepEqual(a.render(3200).pcm,x.pcm);a.dispose();assert.equal(a.getState().voice,null);
  }
  // A backward B00 repeats the actual trigger, not a pre-rendered PCM buffer.
  p=make({speed:1,rows:[[cell(null,null,60,1)],[cell(2,0)]]},{repeat:1});
  out=p.render(800);
  assert.deepEqual(out.events.map(t=>live(t)[0].sampleVibrato.accumulator),[64,128,64,128]);
  // Invalid/random sample controls refuse only on the actual trigger.
  for(const vib of [[64,4,64,3],[64,4,64,4],[65,4,64,0],[64,65,64,0],[64,4,65,0]]) {
    const r=make({rows:[[],[cell(null,null,60,1)]],vibrato:[vib]});r.render(160);
    assert.throws(()=>r.render(1),e=>e.code==='UNSUPPORTED'&&e.context.row===1&&e.context.sample===1);
    assert.equal(r.getState().voice,null);
  }
}
function main() {
  suite();suite(browser().renderer);
  for(const [name,from,to] of [
    ['phase order','a.phase = (a.phase + a.speed) & 255;','a.phase = (a.phase + a.speed + 1) & 255;'],
    ['sweep','a.accumulator + a.rate','a.accumulator + a.rate * 2'],
    ['negative floor','Math.floor(wave * depth / 64)','Math.trunc(wave * depth / 64)'],
    ['double pitch','a.slide * 200','a.slide * 400'],
    ['missing modulation','a.slide * 200','0'],
    ['fixed phase','a.phase = (a.phase + a.speed) & 255;','a.phase = 64;']]) {
    const altered=browser({'it-voice-effects':[from,to]}).renderer;
    assert.throws(()=>suite(altered),undefined,name+' must be RED');
  }
  const shared=browser({'it-voice-state':[
    'v.sampleVibrato = effects.initialSampleVibrato(sample,',
    'v.sampleVibrato = (prev && prev.sampleVibrato) || effects.initialSampleVibrato(sample,']}).renderer;
  assert.throws(()=>suite(shared),undefined,'shared NNA state must be RED');
  console.log('PASS IT periodic sample vibrato: literal vectors, PCM/chunks, H/G/tuning, NNA/copies/reset; 7 semantic controls RED');
  // Frozen BEFORE implementation: authored existing fixtures with auto OFF.
  const baselines=[
    ['plain',[],['0594cbefd827d588be6519da91746cc9c4cdb5f9b4905b4bff7015dc9766d40f','fe29f36b3502859a534436ee56bea26b577a93ff5a4a54e32c0880a83542bb79']],
    ['H',[[cell(8,0x48,60,1)],[cell(8,0)]],['ca64b8af157709096c276208376ca9b3424266d524e057b320235f2b2c03530b','091b4a5ad2f09593ca25720b4a3850c24126a05ab3cab85090111e44ff532f5f']],
    ['G',[[cell(null,null,60,1)],[cell(7,4,72)]],['022a2925dbfb161a5d17d3138f87bc21eef12a30b33145af8425edad7edec0da','5794fecd7a87f1ddb91bb920babb44a734db584ae64bf7091fc549f2c6ba4720']],
    ['D',[[cell(4,2,60,1)],[cell(4,0)]],['bc3da972c8e48eedcb2bdc8ae3823fd73cb13dae03538ef28b667f7a52a278db','e9aa3fdd862d462a312b88618ee540b20681e95c12c6630b040cf45cb52bb583']]];
  for(const [name,rows,expected] of baselines)for(const ramp of [false,true]) {
    const p=renderer.createRenderer(base({rows:rows.length?rows:[[cell(null,null,60,1)]],speed:4}),8000,{ramp});
    const pcm=p.render(1920).pcm;
    assert.equal(crypto.createHash('sha256').update(Buffer.from(pcm.buffer)).digest('hex'),expected[+ramp],name+' OFF baseline');p.dispose();
  }
  console.log('PASS 8 feature-OFF PCM baselines (plain/H/G/D with and without ramp) bit exact');
  // BASS library reconstruction is a deterministic seek to a saved frontier.
  // It owns no new state codec or oscillator and needs no WASM/host voice.
  const player=require('../lib/it-bass-player');
  for(const flags of [0,4,0x200,0x204]) {
    const s=player.create(moduleBytes({speed:4}),8000,flags);
    player.pull(s,113);player.pull(s,987);const saved={...s,bytes:new Uint8Array(s.bytes)};
    assert.deepEqual(player.pull(saved,1001),player.pull(s,1001));
    assert.deepEqual(plain(player.inspect(saved)),plain(player.inspect(s)));
    player.reset(s);const fresh=player.create(moduleBytes({speed:4}),8000,flags);
    assert.deepEqual(player.pull(s,1001),player.pull(fresh,1001));
    for(const x of [saved,s,fresh])player.dispose(x);
  }
  console.log('PASS BASS library sample-vibrato saved-frontier seek/restart/ramp/loop');
}
if(require.main===module)main();
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const a=fixture(module),raw=moduleBytes({speed:4});
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);
    assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);
    assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
    const s=a.music().records.get(h);assert.equal(s.ramp,true);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm)),off=player.create(moduleBytes({speed:4,vibrato:[[0,0,0,0]]}),8000,0x204);
    const control=Buffer.concat([Buffer.from(player.pull(off,2048)),Buffer.from(player.pull(off,2048))]);
    player.dispose(off);assert.notDeepEqual(pcm,control,'public submitted PCM carries sample vibrato');
    const frontier=player.inspect(s).voice.voices[0].sampleVibrato.accumulator;
    assert(frontier>0);
    const prior=a.records.length;a.call('BASS_ChannelPlay',[h,1]);
    assert.deepEqual(Buffer.concat(a.records.slice(prior).map(r=>r.pcm)),pcm);
    a.call('BASS_ChannelStop',[h]);assert.equal(s.frame,0);assert.equal(a.call('BASS_MusicFree',[h]),1);
    assert.equal(s.bytes,null);
    console.log('PASS public BASS 0x204 sample vibrato actual submitted PCM/control/restart/stop/free');
  }finally{a.close();}
}
module.exports={moduleBytes,suite,publicSuite};
