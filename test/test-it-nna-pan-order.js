'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {moduleBytes, cell} = require('./test-it-random-pan');
const {browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const key = (n=60,i=1,vol=null) => cell(null,null,n,i,vol);
// Whole authored modules; no retained-run data. The independent pinned-player
// comparison also consumes these cases. DCT=0 deliberately repeats identical
// keys/samples: equality alone must not cut or redraw existing backgrounds.
function cases() {
  const out=[];
  for(const flags of [5,13,21,29,37,45,53,61]) for(const nna of [0,1,2,3]) {
    for(const kind of ['ordinary','zero','explicit-pan','mapped','sustain','carry','released','silent','end']) {
      const c={name:kind+'-'+flags+'-'+nna,flags,nna:[nna,nna],speed:1,seed:4169137152,count:8,
        c5:[8363,8363],amounts:[64,13],rows:[[key()],[key(60,2)],[key(60,1)],[cell(7,4,67)],
          [cell(null,null,255)],[cell(null,null,253)],[],[]]};
      if(kind==='zero')c.amounts=[64,0];
      if(kind==='explicit-pan') {c.rows[1]=[key(60,2,144)];c.instrumentPans=[48,16];}
      if(kind==='mapped')c.maps=[[2,60,67,1]];
      if(kind==='sustain') {c.samples=[{sustain:[0,6]},{sustain:[0,6]}];c.envelopes=[[1,'volume',[[0,64],[1,48],[4,32]],5,[0,0],[1,1]]];}
      if(kind==='carry') {c.carry=true;c.envelopes=[[1,'volume',[[0,64],[8,48]],9],[2,'pan',[[0,16],[8,-16]],9]];}
      if(kind==='released') {c.rows.splice(1,0,[cell(null,null,255)]);c.rows.pop();}
      if(kind==='silent')c.envelopes=[[1,'volume',[[0,64],[1,0]],1]];
      if(kind==='end')c.samples=[{pcm:[16,32,-32,-16,0,0],loop:null}];
      out.push(c);
    }
  }
  for(const seed of [0,1,142607360,71303680,4169137152,0xffffffff]) for(const nna of [1,2,3])
    out.push({name:'duplicates-'+seed+'-'+nna,seed,nna:[nna,nna],speed:1,count:8,c5:[8363,8363],
      amounts:[64,13],rows:[[key()],[key()],[key()],[key(60,2)],[cell(7,4,67)],[cell(null,null,255)],[],[]]});
  for(const seed of [0,1,142607360,71303680,4169137152,0xffffffff]) for(const nna of [0,1,2,3])
    out.push({name:'pcm-'+seed+'-'+nna,seed,nna:[nna,nna],flags:13,speed:1,count:4,pcm:true,c5:[8363,8363],
      amounts:[64,13],rows:[[key()],[key()],[key()],[key(60,2,144)]],
      samples:[{pcm:[16,-16,16,-16]},{pcm:[-16,16,-16,16]}]});
  return out;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes({speed:1,c5:[8000,8000],nna:[1,1],
    rows:[[key()],[key()],[key()],[cell(7,4,72)],[cell(null,null,255)]],...o}),8000,{rngState:4169137152,...opts});
  let p=make(),o=p.render(800),t=o.events;
  const swings=t.map(t=>t.voices.filter(v=>!v.ended).map(v=>[v.id,v.randomPan]));
  // Draws are literal, not a second implementation of the PRNG. Each new
  // transition changes only its departing foreground. Older tails stay put.
  assert.deepEqual(plain(swings.slice(0,3)),[[[1,32]],[[1,-32],[2,-32]],[[1,-32],[2,32],[3,32]]]);
  assert.deepEqual(plain(swings[3]),plain(swings[2]));
  assert.deepEqual(plain(swings[4]),plain(swings[2]));
  assert.equal(p.getState().voice.rng.draws,3);
  for(const nna of [0,1,2,3]) {
    p=make({nna:[nna,0],instrumentPans:[32,48],rows:[[key()],[key(62,2,144)]]});o=p.render(320);
    const old=o.events[1].voices.find(v=>v.id===1),next=o.events[1].voices.find(v=>v.id===2);
    assert.equal(next.randomPan,0);assert.equal(next.pan,64);
    assert.equal(!!old,nna!==0);
    if(nna) {assert.equal(old.randomPan,-6);assert.equal(old.pan,128);assert.equal(old.pan256,104);}
    assert.equal(p.getState().voice.rng.draws,2);
  }
  p=make({amounts:[64,0],rows:[[key()],[key(60,2)]]});o=p.render(320);
  assert.deepEqual(plain(o.events[1].voices.map(v=>v.randomPan)),[0,0]);
  assert.equal(p.getState().voice.rng.draws,1);
  // Unmapped note has no setpatch/draw/copy, leaving the foreground untouched.
  p=make({maps:[[2,60,60,0]],rows:[[key()],[key(60,2)]]});o=p.render(320);
  assert.equal(o.events[1].voices.length,1);assert.equal(o.events[1].voices[0].randomPan,32);
  assert.equal(p.getState().voice.rng.draws,1);
  // Q retrigger and DCT with NNA-off remain outside the supported stage. Refuse
  // before a random draw or NNA transition, including repeated identical keys.
  for(const kind of ['retrigger','duplicate']) {
    const b=moduleBytes({speed:1,nna:[1,1],rows:[[key()],[kind==='retrigger'?cell(17,1,60,1):key()]]});
    if(kind==='duplicate'){const p=require('../lib/it-instrument-decoder').loadITInstrumentTable(b).instrumentOffsets[0];b[p+18]=1;b[p+17]=2;}
    const h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b);
    const core=vapi.createVoiceState(h,require('../lib/it-sample-decoder').loadITSampleTable(b),{effects:true,rngState:4169137152});
    const events=require('../lib/it-sequencer').createSequencer(h,require('../lib/it-pattern-decoder').loadITPatternTable(b)).advance({maxTicks:2}).events;
    if(kind==='retrigger')core.advance(events.slice(0,1));
    const before=plain(core.getState().rng);
    assert.throws(()=>core.advance(events.slice(kind==='retrigger'?1:0,kind==='retrigger'?2:1)),e=>e.code==='UNSUPPORTED');
    assert.deepEqual(plain(core.getState().rng),before);
  }
  // Full transition matrix runs through real decoder/transport/effects/mixer;
  // chunking, reset, two players and snapshots cannot add a draw or alter PCM.
  for(const c of cases()) {
    const bytes=moduleBytes(c),a=api.createRenderer(bytes,8363,{rngSeed:c.seed}),b=api.createRenderer(bytes,8363,{rngSeed:c.seed});
    const frames=167*c.count,whole=a.render(frames),parts=[];let left=frames,j=0;
    while(left) {const n=Math.min(left,[1,7,163,31,499][j++%5]);b.getState();b.render(0);parts.push(...b.render(n).pcm);left-=n;}
    assert.deepEqual(parts,Array.from(whole.pcm),c.name+' chunks');
    assert.deepEqual(plain(a.getState()),plain(b.getState()),c.name+' state');
    a.reset();assert.equal(a.getState().voice.rng.draws,0);
    assert.deepEqual(Array.from(a.render(frames).pcm),Array.from(whole.pcm),c.name+' reset');
    a.dispose();b.dispose();
  }
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);
  const mutants=[
    ['own old swing','if (prev && !prev.ended) prev.randomPan = v.randomPan;',''],
    ['copy after explicit pan','prev.randomPan = v.randomPan;','prev.randomPan = e.volume >= 128 && e.volume <= 192 ? 0 : v.randomPan;'],
    ['all backgrounds','if (prev && !prev.ended) prev.randomPan = v.randomPan;','for (const old of s.voices) if (old && !old.ended) old.randomPan = v.randomPan;'],
    ['copy base pan','prev.randomPan = v.randomPan;','{ prev.randomPan = v.randomPan; prev.pan = v.pan; }'],
    ['draw twice','prev.randomPan = v.randomPan;','prev.randomPan = randomPan(i ? i.randomPan : 0);'],
    ['omit zero copy','if (prev && !prev.ended) prev.randomPan = v.randomPan;','if (prev && !prev.ended && v.randomPan) prev.randomPan = v.randomPan;']
  ];
  for(const [name,from,to] of mutants) {
    assert.ok(fs.readFileSync(require.resolve('../lib/it-voice-state'),'utf8').includes(from),name);
    assert.throws(()=>suite(browser({'it-voice-state':[from,to]}).renderer),undefined,name+' RED');
  }
  console.log('PASS IT NNA pan copy order, literal foreground/background and '+cases().length+' transition modules, chunks/reset/UMD; '+mutants.length+' mutants RED');
}
if(require.main===module)main();
module.exports={cases,suite};
