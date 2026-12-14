'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {moduleBytes: baseBytes, cell, play, current, browser, decode} = require('./test-it-voice-effects');
const voice = require('../lib/it-voice-state');
const effects = require('../lib/it-voice-effects');
// Entirely authored wire modules. No original modules or retained-run inputs.
function moduleBytes(options = {}) {
  const b = baseBytes(options);
  for (const [instrument,key,note,sample] of options.maps || [])
    b.set([note,sample],214+(instrument-1)*554+64+key*2);
  if (options.carry) for (let j=0;j<2;j++) b[214+j*554+304] |= 8;
  if (options.secondVolume !== undefined) b[214+554+24]=options.secondVolume;
  if (options.release) for (let j=0;j<2;j++) {
    const p=214+j*554; b.set([5,2,0,0,0,0,64,0,0,32,12,0],p+304); b.writeUInt16LE(4,p+20);
  }
  return b;
}
const cases = [];
for (const flags of [5,13,21,29,37,45,53,61]) {
  for (const [name,rows,count] of [
    ['rise',[[cell(null,null,60,1)],[cell(7,4,64)],[cell(7,0)],[cell(7,255,61)]],16],
    ['fall',[[cell(null,null,64,1)],[cell(7,4,60)],[cell(7,0)],[cell(7,255,63)]],16],
    ['same',[[cell(null,null,60,1)],[cell(7,32,60)],[cell(7,0)]],12],
    ['no-target',[[cell(7,7)],[cell(7,0)],[cell(7,0,60,1)],[cell(7,0)]],16],
    ['memory',[[cell(null,null,60,1)],[cell(7,3,72)],[cell(5,5)],[cell(7,0)],[cell(6,0)],[cell(5,0xf2)],[cell(7,0)],[cell(6,0xe3)],[cell(12,2)]],36],
    ['combined',[[cell(4,2,60,1)],[cell(7,5,72)],[cell(12,0)],[cell(12,0x3f)],[cell(12,0)],[cell(12,0xf2)],[cell(4,0)]],28],
    ['volume',[[cell(null,null,60,1)],[cell(null,null,72,null,195)],[cell(null,null,null,null,193)],[cell(7,3,64,null,196)],[cell(12,2,72,null,193)],[cell(5,2,null,null,194)],[cell(8,0x48,null,null,195)]],28],
    ['same-ins',[[cell(null,null,60,1)],[cell(7,4,64,1)],[cell(7,0,null,1)]],12],
    ['new-ins',[[cell(null,null,60,1)],[cell(7,4,64,2)],[cell(7,0,null,2)],[cell(7,0,62)]],16],
    ['instrument-only',[[cell(null,null,60,1)],[cell(7,4,null,2)],[cell(7,0,62)]],12],
    ['release',[[cell(null,null,60,1)],[cell(null,null,255)],[cell(7,4,64)],[cell(7,0)]],16]
  ]) cases.push({name:name+'-'+flags,flags,rows,count,envelope:true,...(name==='release'?{release:true}:{})});
}
for (let volume=193;volume<=202;volume++) cases.push({name:'speed-'+volume,rows:[[cell(null,null,60,1)],[cell(null,null,84,null,volume)],[cell(null,null,48,null,193)]],count:12});
for (const flags of [13,45]) for (const nna of [0,1,2,3]) cases.push({name:'nna-'+flags+'-'+nna,flags,nna:[nna,nna],envelope:true,rows:[[cell(5,4,60,1)],[cell(null,null,62,1)],[cell(7,5,72)],[cell(12,2)],[cell(7,0,66,2)]],count:20});
for (const flags of [13,45]) for (const carry of [false,true]) cases.push({name:'carry-'+flags+'-'+carry,flags,carry,envelope:true,rows:[[cell(null,null,60,1)],[cell(7,4,64,1)],[cell(7,0,null,1)]],count:12});
cases.push({name:'C5',c5:[13842,44100],rows:[[cell(null,null,60,1)],[cell(7,4,64)],[cell(7,0,67,2)]],count:12});
cases.push({name:'pitchmap',maps:[[1,64,67,1],[1,65,69,2]],rows:[[cell(null,null,60,1)],[cell(7,4,64)],[cell(7,0,65)],[cell(7,0,65,1)]],count:16});
for (const flags of [5,13,37,45]) {
  cases.push({name:'same-sample-newins-'+flags,flags,maps:Array.from({length:120},(_,key)=>[2,key,key,1]),envelope:true,rows:[[cell(null,null,60,1)],[cell(7,4,64,2)],[cell(7,0)]],count:12});
  for (const nna of [0,1,2,3]) cases.push({name:'same-ins-newsample-'+flags+'-'+nna,flags,nna:[nna,nna],maps:[[1,64,67,2]],envelope:true,rows:[[cell(5,4,60,1)],[cell(7,4,64,1)],[cell(7,0)]],count:12});
  cases.push({name:'after-clamp-'+flags,flags,rows:[[cell(null,null,60,1)],[cell(7,255,61)],[cell(5,4)],[cell(7,0)],[cell(12,2)]],count:20});
  cases.push({name:'release-explicit-'+flags,flags,envelope:true,rows:[[cell(null,null,60,1)],[cell(null,null,255)],[cell(7,4,64,1)],[cell(7,0,null,1)]],count:16});
  cases.push({name:'active-instrument-only-'+flags,flags,c5:[16726,8363],rows:[[cell(null,null,60,1)],[cell(7,4,72)],[cell(7,0,null,2)]],count:12});
}
for (const flags of [1,9,33,41]) cases.push({name:'sample-mode-'+flags,flags,rows:[[cell(null,null,60,1)],[cell(7,4,64)],[cell(7,0,66,2)],[cell(12,2)]],count:16});
cases.push({name:'NNA-same-sample-change',nna:[1,0],secondVolume:64,maps:Array.from({length:120},(_,key)=>[2,key,key,1]),envelope:true,rows:[[cell(null,null,60,1)],[cell(7,4,64,2)],[cell(null,null,67,2)]],count:12});
for (const flags of [5,13,37,45]) {
  cases.push({name:'L-edges-'+flags,flags,rows:[[cell(null,null,60,1)],[cell(7,3,72)],[cell(12,0x0f)],[cell(12,0xf0)],[cell(12,0xff)]],count:20});
  cases.push({name:'C5-rounding-'+flags,flags,c5:[13842,44100],rows:[[cell(null,null,60,1)],[cell(7,4,64)],[cell(7,0,67,2)]],count:12});
  for (const command of [5,6]) for (const parameter of [6,0xe3,0xf2])
    cases.push({name:'EFG-'+flags+'-'+command+'-'+parameter,flags,rows:[[cell(command,parameter,60,1)],[cell(7,0,72)],[cell(12,2)],[cell(command,0)]],count:16});
}
function suite(api = voice) {
  const run=(rows,n,opts={})=>play(moduleBytes({rows,...opts}),n,api);
  let r=run([[cell(null,null,60,1)],[cell(7,10,64)],[cell(7,0)]],12);
  assert.deepEqual(Array.from(r.outputs,o=>current(o).effects.period),[2880,2880,2880,2880,2880,2870,2860,2850,2850,2840,2830,2820]);
  assert.ok(r.outputs.every(o=>o.voices.length===1 && current(o).id===1 && current(o).age===o.totalTicks));
  assert.equal(current(r.outputs[11]).effects.targetPeriod,2816);
  const boundedModule=moduleBytes({nna:[1,1],rows:[[cell(null,null,60,1)],[cell(7,4,64)],[cell(12,2,66)]]});
  const one=play(boundedModule,12,api,{maxVoices:1});assert.equal(one.core.getState().voices.filter(Boolean).length,1);
  const decoded=decode(boundedModule),seq=require('../lib/it-sequencer').createSequencer(decoded.header,decoded.patterns);
  const batched=api.createVoiceState(decoded.header,decoded.samples,{effects:true,maxVoices:1});
  const events=seq.advance({maxTicks:12}).events;
  assert.equal(batched.advance(events,{maxWork:0}).consumed,0);assert.equal(batched.getState().totalTicks,0);
  const batch=batched.advance(events);assert.equal(JSON.stringify(batch.outputs),JSON.stringify(one.outputs));
  r=run([[cell(null,null,60,1)],[cell(7,4,72)],[cell(7,0,null,2)]],12,{c5:[16726,8363]});
  assert.equal(current(r.outputs[8]).effects.period,2676);
  assert.equal(current(r.outputs[9]).effects.period,2880); // direction is chosen before the instrument-only target replacement.
  r=run([[cell(null,null,60,1)],[cell(7,4,null,2)]],8);
  assert.equal(current(r.outputs[7]).effects.period,2880); // instrument-only without an active target changes the sample, not the pitch.
  r=run([[cell(5,4,60,1)],[cell(7,4,64,1)]],6,{nna:[1,1],maps:[[1,64,67,2]]});
  assert.equal(r.outputs[4].voices.filter(v=>!v.ended).length,1);
  assert.equal(current(r.outputs[4]).sample,2);assert.equal(current(r.outputs[4]).effects.period,2624);
  assert.equal(current(r.outputs[5]).effects.period,2620);assert.equal(current(r.outputs[5]).effects.targetPeriod,2576);
  r=play(moduleBytes(cases.find(c=>c.name==='NNA-same-sample-change')),12,api);
  assert.equal(r.outputs[8].voices.filter(v=>!v.foreground&&!v.ended).length,1);
  assert.equal(r.outputs[8].voices.find(v=>!v.foreground&&!v.ended).nna,1);
  r=run([[cell(null,null,60,1),cell(null,null,60,1,null,1)],
    [cell(7,4,72),cell(7,8,48,null,null,1)],[cell(5,6),cell(7,0,null,null,null,1)]],12);
  assert.deepEqual(Array.from(r.outputs.slice(8,10),o=>[current(o).effects.period,current(o,1).effects.period]),[[2868,2904],[2874,2912]]);
  assert.equal(r.effectStates[8].channels[1].portamentoMemory,8);
  r=run([[cell(null,null,60,1)],[cell(7,255,61)],[cell(7,0,59)],[cell(7,0,59)]],16);
  assert.deepEqual(Array.from(r.outputs.slice(4,8),o=>current(o).effects.period),[2880,2864,2864,2864]);
  assert.deepEqual(Array.from(r.outputs.slice(8,12),o=>current(o).effects.period),[2864,2896,2896,2896]);
  r=run([[cell(7,3)],[cell(7,0)],[cell(7,0,60,1)]],12);
  assert.equal(r.outputs[0].voices.length,0); assert.equal(current(r.outputs[11]).effects.period,2880);
  for (const flags of [13,45]) {
    r=run([[cell(null,null,60,1)],[cell(7,3,72)],[cell(5,5)],[cell(7,0)],[cell(6,0)]],20,{flags});
    assert.deepEqual(Array.from(r.effectStates.slice(4,5),s=>[s.channels[0].portamentoMemory,s.channels[0].pitchMemory]),flags&32?[[3,0]]:[[3,3]]);
    assert.equal(r.effectStates[12].channels[0].toneSpeed,flags&32?3:5);
    r=run([[cell(null,null,60,1)],[cell(7,4,72)],[cell(5,0xf2)],[cell(7,0)]],16,{flags});
    assert.equal(r.effectStates[12].channels[0].toneSpeed,4);
    assert.equal(r.effectStates[12].channels[0].pitchMemory,flags&32?0xf2:4);
  }
  r=run([[cell(4,2,60,1)],[cell(7,4,72)],[cell(12,0)],[cell(12,0x3f)]],16);
  assert.deepEqual(Array.from(r.outputs.slice(8,12),o=>[current(o).volume,current(o).effects.period]),[[26,2868],[24,2864],[22,2860],[20,2856]]);
  assert.deepEqual(Array.from(r.outputs.slice(12,16),o=>[current(o).volume,current(o).effects.period]),[[23,2856],[23,2852],[23,2848],[23,2844]]);
  for (const [volume,speed] of [[193,0],[194,1],[195,4],[196,8],[197,16],[198,32],[199,64],[200,96],[201,128],[202,255]]) {
    r=run([[cell(null,null,60,1)],[cell(null,null,84,null,volume)],[cell(null,null,null,null,193)]],12);
    assert.equal(r.effectStates[4].channels[0].toneSpeed,speed);assert.equal(r.effectStates[8].channels[0].toneSpeed,speed);
    assert.equal(current(r.outputs[5]).effects.period,2880-speed);
  }
  r=run([[cell(null,null,60,1)],[cell(7,3,72,null,195)]],8);
  assert.equal(current(r.outputs[5]).effects.period,2873);
  for (const flags of [13,45]) {
    r=run([[cell(null,null,60,1)],[cell(7,4,64,1)]],5,{flags,envelope:true});
    assert.equal(current(r.outputs[4]).envelopes.volume.position,flags&32?0:4);
    r=run([[cell(null,null,60,1)],[cell(7,4,64,1)]],5,{flags,envelope:true,carry:true});
    assert.equal(current(r.outputs[4]).envelopes.volume.position,0); // first carry starts at 1; loop wraps at tick 5.
  }
  r=run([[cell(5,4,60,1)],[cell(null,null,62,1)],[cell(7,4,72)]],12,{nna:[1,1]});
  const bg=r.outputs[11].voices.find(v=>!v.foreground&&!v.ended);assert.ok(bg);assert.equal(bg.effects.period,2892);assert.equal(bg.age,12);
  const snap=r.core.getState();snap.voices[1].effects.targetPeriod=1;snap.effects.channels[0].portamentoMemory=255;
  assert.equal(r.core.getState().effects.channels[0].portamentoMemory,4);
  assert.equal(r.core.getState().voices[1].effects.targetPeriod,2688);
  r.core.reset();assert.equal(r.core.getState().effects.channels[0].portamentoMemory,0);
  const stage=effects.createVoiceEffects(13),channels=Array.from({length:64},()=>({noteVolume:32}));
  const broken={...current(r.outputs[11]),effects:{...current(r.outputs[11]).effects,targetPeriod:NaN}};
  assert.throws(()=>stage.advance({rowStart:true,tick:0,commands:[{channel:0,note:60,volume:null,command:7,parameter:4,applied:true}]},channels,[broken]),e=>e.code==='INVALID');
  for (const extra of [cell(26,1,60,1),cell(26,2,60,1),cell(19,0xc1,60,1),cell(null,null,60,1,203)])
    assert.throws(()=>run([[extra]],1),e=>e.code==='UNSUPPORTED');
  const f=decode(moduleBytes({rows:[[cell(7,1,60,1)]]}));
  const legacy=api.createVoiceState(f.header,f.samples);
  const {createSequencer}=require('../lib/it-sequencer');
  assert.throws(()=>legacy.advance(createSequencer(f.header,f.patterns).advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
  const panFixture=decode(moduleBytes({flags:45,rows:[[cell(null,null,60,1)],[cell(7,4,64,2)]]}));
  panFixture.header.instruments[1].randomPan=64;
  const panCore=api.createVoiceState(panFixture.header,panFixture.samples,{effects:true});
  panCore.advance(createSequencer(panFixture.header,panFixture.patterns).advance({maxTicks:5}).events);
  assert.equal(panCore.getState().rng.draws,0); assert.equal(panCore.getState().voices[0].pan256,128);
  for (const change of [i=>i.dct=1,i=>i.randomVolume=1,i=>i.pitchPanSeparation=1,
    i=>i.initialFilterCutoff.enabled=true,i=>i.midi.channel=1]) {
    const f=decode(moduleBytes({flags:45,rows:[[cell(null,null,60,1)],[cell(7,4,64,2)]]}));
    change(f.header.instruments[1]);
    const core=api.createVoiceState(f.header,f.samples,{effects:true}),seq=createSequencer(f.header,f.patterns);
    core.advance(seq.advance({maxTicks:4}).events);
    assert.throws(()=>core.advance(seq.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
  }
  for (const flags of [13,45]) {
    r=run([[cell(null,null,60,1)],[cell(null,null,255)],[cell(7,4,64,1)],[cell(7,0,null,1)]],16,{flags,envelope:true});
    const v=current(r.outputs[8]);assert.equal(v.id,1);assert.equal(v.sampleReleased,true);
    assert.equal(v.envelopeReleased,!(flags&32));
    assert.equal(current(r.outputs[13]).effects.period,flags&32?2864:2860);
  }
}
function main() {
  suite();suite(browser().voice);
  const es=fs.readFileSync(require.resolve('../lib/it-voice-effects'),'utf8'),vs=fs.readFileSync(require.resolve('../lib/it-voice-state'),'utf8');
  const mutants=[['target','effects.setTarget(prev, map.note)','effects.setTarget(prev, prev.mappedNote)','voice'],
    ['retrigger','if (activeTone && (!explicit','if (false && activeTone && (!explicit','voice'],
    ['memory','if (p) c.portamentoMemory = p','if (true) c.portamentoMemory = p'],
    ['sharing','!compatibleG && c.pitchMemory','compatibleG && c.pitchMemory'],
    ['fine memory','c.pitchMemory < 0xe0','c.pitchMemory <= 255'],
    ['overshoot','Math.min(e.period + c.toneSpeed, e.targetPeriod)','e.period + c.toneSpeed'],
    ['tick zero','!first && e.targetPeriod > 0','e.targetPeriod > 0'],
    ['L volume','e.command === 4 || e.command === 12','e.command === 4'],
    ['volume speed','0, 1, 4, 8, 16, 32, 64, 96, 128, 255','0, 2, 4, 8, 16, 32, 64, 96, 128, 255'],
    ['envelope reset','else if (explicit && (flags & 32))','else if (explicit)','voice'],
    ['NNA ownership','prev.instrument = i.index;','prev.instrument = i.index; prev.nna = i.nna;','voice'],
    ['sample release','prev.envelopeReleased = false;','prev.sampleReleased = false; prev.envelopeReleased = false;','voice'],
    ['release speed','prev.effects.retainToneSpeed = true','prev.effects.retainToneSpeed = false','voice'],
    ['direction order','e.directionTarget === null ? e.targetPeriod : e.directionTarget','e.targetPeriod']];
  for(const [name,from,to,kind] of mutants) {
    const source=kind==='voice'?vs:es;assert.ok(source.includes(from),name+' anchor');
    const api=browser(kind==='voice'?es:es.replace(from,to),kind==='voice'?vs.replace(from,to):vs).voice;
    assert.throws(()=>suite(api),undefined,name+' must be RED');
  }
  console.log('PASS IT G/L and volume-column G literal integration, UMD, memories, bounds, lifecycle refusals; '+mutants.length+' mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,cell,play,current,cases,suite};
