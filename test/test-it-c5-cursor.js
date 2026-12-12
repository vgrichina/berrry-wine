'use strict';
const assert = require('node:assert/strict');
const {moduleBytes, cell, browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const pcm = require('../lib/it-pcm-mixer');
const close = (a,b,epsilon=1e-8) => assert.ok(Math.abs(a-b)<epsilon, `${a} / ${b}`);
// Literal observations of unmodified libxmp 5c63c2f period.c and full player.
// C5 is bytes/sec in ITTECH; 1/128-semitone truncation is our explicit pinned
// player compatibility policy, not a Windows or universal IT numeric oracle.
const calibrations = [
  [4000,48,-1634,894.7054968430219,4000.6058000423882],
  [8000,60,-98,447.3527484215108,8001.211600084779],
  [8363,60,0,428,8363], [8364,60,0,428,8363],
  [13842,68,1116,258.6584452560885,13838.187252908752],
  [16726,72,1536,214,16726],
  [44100,88,3684,81.17870870410448,44092.39882155238],
  [49384,90,3935,72.4853746896877,49380.49938105964]
];
function cases() {
  const out=[];
  for(const flags of [5,13,21,29,37,45,53,61]) {
    for(const c5 of [4000,8000,8363,8364,13842,44100,49384])
      out.push({name:`C5-${flags}-${c5}`,flags,c5:[c5,8363],speed:2,rows:[[cell(null,null,60,1,64)],[cell(null,null,72,1,64)],[cell(null,null,48,1,64)]],count:6});
    out.push({name:`effects-${flags}`,flags,c5:[13842,44100],speed:3,rows:[
      [cell(5,6,60,1,64)],[cell(6,0xe3)],[cell(5,0xf2)],
      [cell(7,4,64)],[cell(7,0,67,2)],[cell(8,0x48)],
      [cell(null,null,65,1,64)],[cell(6,0xf3)],[cell(5,0xe2)]],count:27});
    out.push({name:`mapped-${flags}`,flags,c5:[49384,13842],speed:2,maps:[[1,60,64,2]],rows:[[cell(null,null,60,1,64)],[cell(7,6,72)],[cell(8,0x48)],[cell(null,null,255)]],envelopes:[[1,'pitch',[[0,0],[4,2],[8,-2]]]],count:8});
  }
  for(const loop of [[0,64],[1,63,true]])out.push({name:`loop-${loop[2]?'ping':'forward'}`,c5:[16726,8363],speed:2,rows:[[cell(null,null,60,1,64)]],samples:[{loop}],count:8});
  for(const loop of [null,[1,63],[1,63,true]])out.push({name:`release-${JSON.stringify(loop)}`,c5:[13842,8363],speed:2,rows:[[cell(null,null,60,1,64)],[cell(null,null,255)]],samples:[{loop,sustain:[3,59,true]}],count:8});
  for(const nna of [0,1,2,3])out.push({name:`NNA-${nna}`,c5:[49384,13842],nna:[nna,0],speed:2,rows:[[cell(null,null,60,1,64)],[cell(null,null,64,2,64)],[cell(7,4,72)]],count:8});
  return out;
}
function suite(api=renderer, mapi=pcm) {
  for(const [c5,note,tuning,period,hz] of calibrations) {
    const p=api.createRenderer(moduleBytes({c5:[c5,8363],rows:[[cell(null,null,60,1,64)]]}),44100);
    p.render(1);const s=p.getState(),v=s.voice.voices[0],m=s.mixer.voices[0];
    assert.equal(v.effects.tunedNote,note);assert.equal(v.effects.tuning128,tuning);
    close(v.effects.mixPeriod,period);close(v.effects.frequencyHz,hz);
    close(m.step,hz/44100,1e-14);assert.equal(m.itMixPeriod,v.effects.mixPeriod);
    p.dispose();
  }
  // Frozen measured raw-C5 cursor discrepancy on an authored loop with the
  // original tuning/note; expectation independently observed in native player.
  const bytes=moduleBytes({c5:[49384,8363],rows:[[cell(null,null,64,1,64)]],
    samples:[{pcm:Array.from({length:1200},(_,i)=>(i%8-4)*16),loop:[0,1128]}]});
  const one=api.createRenderer(bytes,44100),parts=api.createRenderer(bytes,44100);
  const all=one.render(882),audio=[];
  // Independent native nearest PCM, signed16 scaling Float32*16384. Keep
  // short onset literals distinct from longer Q16-vs-double read choices.
  assert.deepEqual(Array.from(all.pcm.slice(0,32),x=>x*16384),
    [-4096,-4096,-3072,-3072,-1024,-1024,0,0,2048,2048,3072,3072,-4096,-4096,-2048,-2048,
      -1024,-1024,1024,1024,2048,2048,-4096,-4096,-3072,-3072,-2048,-2048,0,0,1024,1024]);
  for(const n of [0,1,7,111,0,763])audio.push(...parts.render(n).pcm);
  assert.deepEqual(audio,Array.from(all.pcm));
  close(one.getState().mixer.voices[0].cursor,116.31061249035675);
  assert.equal(one.getState().mixer.voices[0].direction,1);
  assert.deepEqual(parts.getState().mixer,one.getState().mixer);
  parts.reset();assert.deepEqual(Array.from(parts.render(882).pcm),Array.from(all.pcm));
  assert.deepEqual(Array.from(api.createRenderer(bytes,44100).render(882).pcm),Array.from(all.pcm));
  // Public standalone PCM stays raw-C5, with arbitrary non-dyadic rates. The
  // adapter can be explicitly entered/exited; updates are atomic on rejection.
  const sample={index:1,present:true,flags:17,length:6,bits:8,channels:1,c5Speed:13842,
    pcm:new Int8Array([16,32,48,64,80,96]),loop:{enabled:true,pingPong:false,start:0,end:6},
    sustainLoop:{enabled:false,pingPong:false,start:0,end:0}};
  const m=mapi.createMixer({samples:[sample]},{sampleRate:8363});
  m.startVoice({id:1,sample:1,note:60,pitchCents:0,volume:1,pan:0});
  assert.equal(m.getState().voices[0].step,13842/8363);
  m.render(3);close(m.getState().voices[0].cursor,4.965443022838694);
  m.updateVoice(1,{itMixPeriod:428});assert.equal(m.getState().voices[0].step,1);
  m.render(2);close(m.getState().voices[0].cursor,.965443022838694);
  m.updateVoice(1,{itMixPeriod:null});assert.equal(m.getState().voices[0].step,13842/8363);
  for(const value of [0,-1,Infinity,NaN])assert.throws(()=>m.updateVoice(1,{itMixPeriod:value}));
  assert.equal(m.getState().voices[0].itMixPeriod,null);
  // Non-dyadic loop crossing, reversal, multiple wraps, release, chunking and
  // reset remain literal PCM contracts in test-it-pcm-mixer (all 15 mutants).
  one.dispose();parts.dispose();
}
function main() {
  suite();const b=browser();suite(b.renderer); // browser adapter follows same literals
  const mutations=[
    ['raw C5 adapter','it-renderer','itMixPeriod: v.effects.mixPeriod','itMixPeriod: null'],
    ['unmodulated rate','it-renderer','itMixPeriod: v.effects.mixPeriod','itMixPeriod: 428'],
    ['C5 rounded','it-voice-effects','Math.trunc(1536 * Math.log(c5 / 8363) / Math.LN2)','Math.round(1536 * Math.log(c5 / 8363) / Math.LN2)'],
    ['negative fine sign','it-voice-effects','fine / 128','Math.abs(fine) / 128'],
    ['final cursor rounded','it-pcm-mixer','v.cursor += v.direction * v.step;','v.cursor = Math.round(v.cursor + v.direction * v.step);'],
    ['loop endpoint','it-pcm-mixer','mod(v.cursor - l.start, length)','mod(v.cursor - l.start, length + 1)'],
    ['chunk reset','it-pcm-mixer','const pcm = new Float32Array(frames * 2), ended = [];','for (const v of voices) if (v) v.cursor = 0; const pcm = new Float32Array(frames * 2), ended = [];']
  ];
  for(const [name,file,from,to] of mutations)assert.throws(()=>suite(browser({[file]:[from,to]}).renderer),undefined,name+' RED');
  console.log('PASS IT C5 literal reference tuning/rates/cursor + raw PCM contract, UMD/chunks/reset/two players; '+mutations.length+' mutants RED');
}
if(require.main===module)main();
module.exports={suite,cases};
