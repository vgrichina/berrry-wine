'use strict';
const assert = require('node:assert/strict');
const {moduleBytes: periodic} = require('./test-it-sample-vibrato-5920.cjs');
const {cell,browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const live = t => t.voices.filter(v=>!v.ended);
// CC0 authored IT/sample; no original assets. Reference formulas derived from
// it2play 4ff2781 Random/UpdateAutoVibrato, BSD-3-Clause: attribution and full
// notice in docs/re-notes/it-random-sample-vibrato-5936-20261214.md.
function moduleBytes(o={}) {return periodic({vibrato:[[1,64,64,3],[64,64,64,3]],...o});}
// Independent BigInt register machine: explicit uint16 assignment after EVERY
// operation, rather than the implementation's simplified expression. This
// mirrors the pinned C's register operations (including dead r2/r3 results).
function reference(seed=0x56781234) {
  let a=BigInt(seed&65535),b=BigInt(seed>>>16),draws=0;
  const u=n=>BigInt.asUintN(16,n);
  return {next() {
    let r1=a,r2=b,r3=b,r4=b;
    r1=u(r1+r2);r1=u((r1<<(r3&15n))|(r1>>((16n-r3)&15n)));
    r1=u(r1^r4);r3=u((r3>>8n)|(r3<<8n));r2=u(r2+r3);
    r4=u(r4+r2);r3=u(r3+r1);r1=u(r1-r4-(r2&1n));r2=u((r2<<15n)|(r2>>1n));
    a=r1;b=r4;draws++;return Number(a&127n)-64;
  },state(){return {word1:Number(a),word2:Number(b),draws};}};
}
function suite(api=renderer) {
  const make=(o={},opts={})=>{ const r=api.createRenderer(moduleBytes(o),8000,opts);
    return {...r,render(n){const out=r.render(n);return {...out,events:plain(out.events)};}}; };
  const waves=[10,6,43,15,12,-45,-1,-52,10,-18,-15,5];
  const r=reference();assert.deepEqual(waves.map(()=>r.next()),waves);
  let p=make(),out=p.render(1920),vs=out.events.map(t=>live(t)[0]);
  assert.deepEqual(vs.map(v=>v.sampleVibrato.phase),Array(12).fill(0));
  assert.deepEqual(vs.map(v=>v.sampleVibrato.accumulator),[64,128,192,256,320,384,448,512,576,640,704,768]);
  assert.deepEqual(vs.map(v=>v.sampleVibrato.slide),[0,0,0,0,0,-1,-1,-2,0,-1,-1,0]);
  assert.deepEqual(plain(p.getState().voice.effects.sampleVibratoRng),{algorithm:'it2play-4ff2781-random16-sample-only',seed:0x56781234,...r.state()});
  // Nonzero speed is an enable flag. Integer depth zero STILL consumes draws;
  // rate zero consumes draws with no pitch. Zero depth/speed consumes none.
  for(const speed of [1,17,64]) {
    const x=make({vibrato:[[speed,64,64,3]]});assert.deepEqual(x.render(1920).pcm,out.pcm);
    assert.equal(x.getState().voice.effects.sampleVibratoRng.draws,12);
  }
  for(const vib of [[1,0,64,3],[0,64,64,3],[1,64,0,3],[64,0,255,255]]) {
    const x=make({vibrato:[vib]}),y=make({vibrato:[[0,0,0,0]]});
    assert.deepEqual(x.render(1920).pcm,y.render(1920).pcm);
    assert.equal(x.getState().voice.effects.sampleVibratoRng.draws,vib[0]&&vib[1]?12:0);
  }
  // Independent register and sweep vectors: diverse seeds including zero,
  // saturation with fractional carry, 512 ticks; no host RNG or pan coupling.
  for(const seed of [0,1,0xffffffff,0x56781234,0x12345678]) {
    const x=make({speed:8,vibrato:[[3,2,63,3]]},{sampleVibratoSeed:seed});
    const ref=reference(seed);let acc=0;
    for(let n=0;n<32;n++) for(const t of x.render(2560).events) {
      acc+=63;acc=Math.min(Math.floor(acc/256),2)*256+acc%256;
      const wave=ref.next(),a=live(t)[0].sampleVibrato;
      assert.equal(a.accumulator,acc);assert.equal(a.phase,0);
      assert.equal(a.slide,Math.floor(wave*Math.floor(acc/256)/64)||0);
    }
    const state=x.getState().voice.effects.sampleVibratoRng;
    for(const k of ['word1','word2','draws'])assert.equal(state[k],ref.state()[k]);
    if(seed!==0x56781234&&seed!==0)assert.notDeepEqual(make({}, {sampleVibratoSeed:seed}).render(1920).pcm,out.pcm);
  }
  for(const seed of [-1,0x100000000,NaN,1.5,'1',null])assert.throws(()=>make({}, {sampleVibratoSeed:seed}),e=>e.code==='INVALID');
  assert.deepEqual(make({}, {rngSeed:567,rngState:891}).render(1920).pcm,out.pcm,'random-pan state is separate');
  for(const flags of [5,13,21,29,37,45,53,61]) for(const rows of [
    [[cell(8,0x48,60,1)],[cell(8,0)],[cell(4,2)]],
    [[cell(null,null,60,1)],[cell(7,4,72)],[cell(7,0)]]]) {
    const o={flags,speed:4,rows,c5:[13842,44100],envelopes:[[1,'pitch',[[0,0],[20,12]]]]};
    const a=make(o).render(1920),b=make({...o,vibrato:[[0,0,0,0]]}).render(1920);
    assert.notDeepEqual(a.pcm,b.pcm);
    a.events.forEach((t,i)=>{const x=live(t)[0],y=live(b.events[i])[0];
      assert.equal(x.effects.period,y.effects.period);assert.equal(x.effects.vibratoPeriod,y.effects.vibratoPeriod);
      assert.equal(x.effects.pitchBend128-y.effects.pitchBend128,x.sampleVibrato.slide*200);
      assert.ok(Math.abs(x.effects.mixPeriod/y.effects.mixPeriod-2**(-x.sampleVibrato.slide/768))<1e-14);
    });
  }
  // Foregrounds and released NNA backgrounds consume the shared SAMPLE stream
  // in stable slot order, with independent age/depth and copied public state.
  const o={speed:4,nna:[2,1],rows:[[cell(null,null,60,1)],[cell(7,4,72)],
    [cell(null,null,64,2)],[cell(null,null,255)],[cell(null,null,60,1)]]};
  p=make(o);out=p.render(3200);let ref=reference(),accs=new Map(),draws=0;
  for(const t of out.events)for(const v of live(t)) {
    const acc=Math.min((accs.get(v.id)||0)+64,64*256);accs.set(v.id,acc);
    assert.equal(v.sampleVibrato.accumulator,acc);
    assert.equal(v.sampleVibrato.slide,Math.floor(ref.next()*Math.floor(acc/256)/64)||0);draws++;
  }
  assert.equal(live(out.events[7])[0].id,1);
  assert.deepEqual(live(out.events[8]).map(v=>[v.id,v.foreground,v.sampleVibrato.accumulator]),[[1,false,576],[2,true,64]]);
  assert.equal(live(out.events[12]).find(v=>v.id===2).sampleReleased,true);
  assert.equal(p.getState().voice.effects.sampleVibratoRng.draws,draws);
  const copy=p.getState();copy.voice.voices[0].sampleVibrato.accumulator=999;
  copy.voice.effects.sampleVibratoRng.word1=999;
  assert.notEqual(p.getState().voice.voices[0].sampleVibrato.accumulator,999);
  assert.notEqual(p.getState().voice.effects.sampleVibratoRng.word1,999);
  const two=make({rows:[[cell(null,null,60,1)],[],[],[],[cell(null,null,60,1,null,1)]]});
  assert.deepEqual(live(two.render(960).events[5]).map(v=>v.sampleVibrato.accumulator),[384,128]);
  assert.equal(two.getState().voice.effects.sampleVibratoRng.draws,8);
  // Ended sample stops drawing. A new incarnation in the reused slot starts
  // its sweep anew without rewinding the player stream.
  const ended=make({speed:1,rows:[[cell(null,null,60,1)],[],[cell(null,null,60,1)]],
    samples:[{pcm:[64,-64,0,0],loop:null}]},{maxVoices:1});
  const ends=ended.render(480);assert.deepEqual(ends.events.map(t=>live(t).map(v=>v.id)),[[1],[],[2]]);
  assert.equal(ended.getState().voice.effects.sampleVibratoRng.draws,2);
  for(const ramp of [false,true]) {
    const a=make(o,{ramp}),b=make(o,{ramp}),x=a.render(3200),chunks=[];
    for(const n of [1,158,2,997,17,1024,1001])chunks.push(b.render(n));
    assert.deepEqual(Float32Array.from(chunks.flatMap(c=>Array.from(c.pcm))),x.pcm);
    assert.deepEqual(plain(b.getState()),plain(a.getState()));assert.deepEqual(plain(chunks.flatMap(c=>c.events)),plain(x.events));
    assert.notDeepEqual(x.pcm,make({...o,vibrato:[[0,0,0,0],[0,0,0,0]]},{ramp}).render(3200).pcm);
    const state=plain(a.getState().voice.effects.sampleVibratoRng);
    a.reset();assert.deepEqual(a.render(3200).pcm,x.pcm);assert.deepEqual(plain(a.getState().voice.effects.sampleVibratoRng),state);
    a.stop();assert.equal(a.getState().voice,null);a.reset();assert.deepEqual(a.render(3200).pcm,x.pcm);a.dispose();
  }
  p=make({speed:1,rows:[[cell(null,null,60,1)],[cell(2,0)]]},{repeat:1});
  const repeated=p.render(640).events;
  assert.deepEqual(repeated.map(t=>live(t)[0].sampleVibrato.accumulator),[64,128,64,128]);
  // A new trigger resets sweep, while ordinary B00 repeat keeps the stream.
  assert.deepEqual(plain(repeated[0].voices[0].sampleVibrato),plain(repeated[2].voices[0].sampleVibrato));
  const loop={speed:4,rows:[[cell(null,null,60,1)],[],[cell(2,0)]]};
  const loopA=make(loop,{repeat:1}),loopB=make(loop,{repeat:1}),whole=loopA.render(3840),pieces=[];
  for(const n of [3,1997,1,1839])pieces.push(loopB.render(n));
  assert.deepEqual(Float32Array.from(pieces.flatMap(x=>Array.from(x.pcm))),whole.pcm);
  assert.deepEqual(plain(loopB.getState()),plain(loopA.getState()));
  ref=reference();let tickIndex=0;
  for(const t of whole.events){const depth=Math.floor(((tickIndex++%12)+1)*64/256);
    assert.equal(live(t)[0].sampleVibrato.slide,Math.floor(ref.next()*depth/64)||0);}
  assert.equal(loopA.getState().voice.effects.sampleVibratoRng.draws,24);
  loopA.reset();assert.deepEqual(loopA.render(3840).pcm,whole.pcm);
  const mixed=make({speed:4,nna:[1,1],vibrato:[[1,64,64,3],[64,64,64,0]],
    rows:[[cell(null,null,60,1)],[cell(null,null,60,2)],[]]});
  mixed.render(1920);assert.equal(mixed.getState().voice.effects.sampleVibratoRng.draws,12,'periodic tail adds no random draws');
  for(const vib of [[1,64,64,4],[65,4,64,3],[64,65,64,3],[64,4,65,3]]) {
    const r=make({rows:[[],[cell(null,null,60,1)]],vibrato:[vib]});r.render(160);
    assert.throws(()=>r.render(1),e=>e.code==='UNSUPPORTED'&&e.context.row===1&&e.context.sample===1);
  }
}
function main() {
  suite();suite(browser().renderer);
  for(const [name,from,to] of [
    ['wrong generator','return (random1 & 127) - 64;','return (random2 & 127) - 64;'],
    ['missing advance','randomDraws++;','randomDraws++; random1 = sampleVibratoSeed & 65535;'],
    ['extra advance','a.waveform === 3 ? sampleRandom()','a.waveform === 3 ? (sampleRandom(), sampleRandom())'],
    ['wrong phase','if (a.waveform !== 3) a.phase','if (true) a.phase'],
    ['depth gate','if (!a.speed) return;','if (!a.speed || !(a.accumulator >> 8)) return;']]) {
    assert.throws(()=>suite(browser({'it-voice-effects':[from,to]}).renderer),undefined,name+' must be RED');
  }
  const shared=browser({'it-voice-state':['v.sampleVibrato = effects.initialSampleVibrato(sample,',
    'v.sampleVibrato = (prev && prev.sampleVibrato) || effects.initialSampleVibrato(sample,']}).renderer;
  assert.throws(()=>suite(shared),undefined,'shared NNA state must be RED');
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
  console.log('PASS IT random sample vibrato: independent reference/literal vectors, 5 seeds, tick/NNA/copies, PCM chunks/reset/seek; 6 mutants RED');
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry');
  const {registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module),raw=moduleBytes({speed:4});
  try {
    const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
    const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);
    assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const s=a.music().records.get(h);
    const pcm=Buffer.concat(a.records.map(r=>r.pcm)),control=player.create(moduleBytes({speed:4,vibrato:[[0,0,0,0]]}),8000,0x204);
    assert.notDeepEqual(pcm,Buffer.concat([Buffer.from(player.pull(control,2048)),Buffer.from(player.pull(control,2048))]));player.dispose(control);
    assert(player.inspect(s).voice.effects.sampleVibratoRng.draws>0);
    const rng=plain(player.inspect(s).voice.effects.sampleVibratoRng);
    const before=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(before).map(r=>r.pcm)),pcm);
    assert.deepEqual(plain(player.inspect(s).voice.effects.sampleVibratoRng),rng);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});
    const snap=registry.save(),savedMs=a.ms,n=a.records.length;a.tick(91);
    const expected=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const m=a.records.length;a.tick(91);
    assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
    const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);
    assert.equal(player.inspect(restored).voice.effects.sampleVibratoRng.draws,0);
    a.call('BASS_ChannelPlay',[h,1]);const state=player.inspect(restored);assert(state.voice.effects.sampleVibratoRng.draws>0);
    assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    console.log('PASS checked-PE public BASS random sample vibrato submitted PCM/restart/snapshot/lifetime');
  }finally{a.close();}
}
if(require.main===module)main();
module.exports={moduleBytes,reference,suite,publicSuite};
