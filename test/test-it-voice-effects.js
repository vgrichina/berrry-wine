'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const effects = require('../lib/it-voice-effects');
const voice = require('../lib/it-voice-state');
const {loadITInstrumentTable} = require('../lib/it-instrument-decoder');
const {parseSampleHeader} = require('../lib/it-sample-decoder');
const {loadITPatternTable} = require('../lib/it-pattern-decoder');
const {createSequencer} = require('../lib/it-sequencer');
const effectSource = fs.readFileSync(require.resolve('../lib/it-voice-effects'), 'utf8');
const voiceSource = fs.readFileSync(require.resolve('../lib/it-voice-state'), 'utf8');
// Authored literal IT wire bytes; no retained-run dependencies or song tables.
// Cells are [channel,note,instrument,volume,command,parameter], null absent.
const cell = (command = null, parameter = null, note = null, instrument = null, volume = null, channel = 0) =>
  [channel,note,instrument,volume,command,parameter];
function moduleBytes({rows = [], flags = 13, speed = 4, nna = [0,0], c5 = [8363,16726], envelope = false} = {}) {
  const packed = [];
  for (let r = 0; r < 64; r++) {
    for (const [channel,note,ins,vol,fx,p] of rows[r] || []) {
      let mask = 0; const b = [];
      if (note !== null) { mask |= 1; b.push(note); }
      if (ins !== null) { mask |= 2; b.push(ins); }
      if (vol !== null) { mask |= 4; b.push(vol); }
      if (fx !== null) { mask |= 8; b.push(fx,p); }
      packed.push(129 + channel,mask,...b);
    }
    packed.push(0);
  }
  const ip = 214, sp = ip + 1108, pp = sp + 160, data = pp + 8 + packed.length;
  const b = Buffer.alloc(data + 128);
  b.write('IMPM'); b.writeUInt16LE(2,32); b.writeUInt16LE(2,34); b.writeUInt16LE(2,36); b.writeUInt16LE(1,38);
  b.writeUInt16LE(0x216,40); b.writeUInt16LE(0x214,42); b.writeUInt16LE(flags,44);
  b.set([128,48,speed,125,128],48); b.fill(32,64,128); b.fill(64,128,192); b.set([0,255],192);
  for (const [at,p] of [[194,ip],[198,ip+554],[202,sp],[206,sp+80],[210,pp]]) b.writeUInt32LE(p,at);
  for (let j=0;j<2;j++) {
    const p = ip + j*554; b.write('IMPI',p); b[p+17]=nna[j]; b[p+23]=60; b[p+24]=128; b[p+25]=160;
    for (let k=0;k<120;k++) b.set([k,j+1],p+64+k*2);
    if (envelope) { b.set([3,2,0,1,0,0,64,0,0,32,4,0],p+304); }
    const s = sp+j*80; b.write('IMPS',s); b.set([64,17,32],s+17); b[s+46]=1; b[s+47]=32;
    b.writeUInt32LE(64,s+48); b.writeUInt32LE(64,s+56); b.writeUInt32LE(c5[j],s+60); b.writeUInt32LE(data+j*64,s+72);
    for (let k=0;k<64;k++) b[data+j*64+k] = k<32 ? 32 : 224;
  }
  b.writeUInt16LE(packed.length,pp); b.writeUInt16LE(64,pp+2); b.set(packed,pp+8); return b;
}
function decode(b) {
  const header = loadITInstrumentTable(b);
  return {header, patterns: loadITPatternTable(b), samples: {compatibleVersion: header.compatibleVersion, flags: header.flags,
    samples: header.sampleOffsets.map((p,j) => ({...parseSampleHeader(b,p),index:j+1}))}};
}
function play(b, count, api = voice, options = {}) {
  const f = decode(b), seq = createSequencer(f.header,f.patterns);
  const core = api.createVoiceState(f.header,f.samples,{effects:true,...options});
  const outputs = [], effectStates = [];
  for (let n=0;n<count;n++) {
    outputs.push(core.advance(seq.advance({maxTicks:1}).events).outputs[0]);
    effectStates.push(core.getState().effects);
  }
  return {outputs, core, seq, effectStates};
}
const current = (o, ch = 0) => o.voices.find(v => v.foreground && !v.ended && v.channel === ch);
function browser(es = effectSource, vs = voiceSource) {
  const c = {}; vm.runInNewContext(es,c); vm.runInNewContext(vs,c);
  return {effects:c.ITVoiceEffects,voice:c.ITVoiceState};
}
function suite(eapi, vapi) {
  const run = (rows,n=12,opts={}) => play(moduleBytes({rows,...opts}),n,vapi);
  let r = run([[cell(4,0x02,60,1)]],4);
  assert.deepEqual(r.outputs.map(o=>current(o).volume),[32,30,28,26]);
  r = run([[cell(4,0x20,60,1)],[cell(4,0)],[cell(null,null,62)]],12);
  assert.deepEqual(r.outputs.map(o=>current(o).volume),[32,34,36,38,38,40,42,44,44,44,44,44]);
  r = run([[cell(4,0x3f,60,1)],[cell(4,0)],[cell(4,0xf2)]],12);
  assert.deepEqual(r.outputs.map(o=>current(o).volume),[35,35,35,35,38,38,38,38,36,36,36,36]);
  for (const [p,expected] of [[0x0f,[17,2,0,0]],[0xf0,[47,62,64,64]],[0xff,[47,47,47,47]],[0x12,[32,33,34,35]]]) {
    r=run([[cell(4,p,60,1)]],4); assert.deepEqual(r.outputs.map(o=>current(o).volume),expected);
  }
  r=run([[cell(4,0x02,60,1),cell(4,0x30,60,1,null,1)],[cell(4,0),cell(4,0,null,null,null,1)]],8);
  assert.deepEqual(r.outputs.map(o=>[current(o).volume,current(o,1).volume]),[[32,32],[30,35],[28,38],[26,41],[26,41],[24,44],[22,47],[20,50]]);
  for (const flags of [5,13,21,29]) {
    r=run([[cell(5,4,60,1)],[cell(6,0)],[cell(5,0xf3)],[cell(6,0xe2)],[cell(5,0)],[cell(null,null,60)]],24,{flags});
    const base=flags&8?2880:428;
    assert.deepEqual(r.outputs.map(o=>current(o).effects.period-base),[0,4,8,12,12,8,4,0,3,3,3,3,2.5,2.5,2.5,2.5,3,3,3,3,0,0,0,0]);
    r=run([[cell(8,0x48,60,1)],[cell(8,0)],[cell(8,0x02)],[cell(8,0x80)]],16,{flags});
    assert.deepEqual(r.outputs.slice(0,4).map(o=>current(o).effects.vibratoPeriod),flags&16?[0,0,6,11]:[0,-3,-5,-7]);
    assert.deepEqual(Array.from(r.core.getState().effects.channels.slice(0,1),c=>[c.speed,c.depth]),[[8,2]]);
    // New note resets phase, empty row removes modulation, H00 resumes memory.
    r=run([[cell(8,0x48,60,1)],[cell(8,0,62)],[cell()],[cell(8,0)]],16,{flags});
    assert.equal(current(r.outputs[4]).effects.phase,0);
    for (const o of r.outputs.slice(8,12)) assert.equal(current(o).effects.vibratoPeriod,0);
  }
  // Fine/extra-fine zero amount remains zero, rather than borrowing a nibble.
  r=run([[cell(5,0xf3,60,1)],[cell(5,0xf0)],[cell(6,0xe0)]],12);
  assert.deepEqual(r.outputs.map(o=>current(o).effects.period),Array(12).fill(2883));
  r=run([[cell(5,1,60,1),cell(6,3,60,1,null,1)],[cell(5,0),cell(6,0,null,null,null,1)]],8);
  assert.deepEqual([current(r.outputs[7]).effects.period,current(r.outputs[7],1).effects.period],[2886,2862]);
  r=run([[cell(8,0x24,60,1),cell(8,0x68,60,1,null,1)],[cell(8,0),cell(8,0x02,null,null,null,1)]],8);
  assert.deepEqual(Array.from(r.core.getState().effects.channels.slice(0,2),c=>[c.speed,c.depth,c.phase]),[[2,4,16],[6,2,48]]);
  r=run([[cell(8,0x48,60,1)],[cell(null,null,62,2)]],8,{nna:[1,1]});
  assert.equal(r.outputs[4].voices.find(v=>!v.foreground).effects.vibratoPeriod,0);
  r=run([[cell(null,null,60,2)]],1);assert.equal(current(r.outputs[0]).effects.frequencyHz,16726);
  r=run([[cell(null,null,60,1)]],1,{c5:[13842,44100]});assert.equal(current(r.outputs[0]).effects.frequencyHz,13838.187252908752); // pinned quantized C5
  // NNA effects belong to the foreground; background base pitch and volume
  // freeze while its envelope keeps advancing. The PREVIOUS NNA wins.
  r=run([[cell(5,4,60,1)],[cell(4,2,62,2)],[cell(8,0x48,64,1)]],12,{nna:[1,1],envelope:true});
  const bg=r.outputs[11].voices.find(v=>!v.foreground&&v.note===60);
  assert.equal(bg.effects.period,2892); assert.equal(bg.volume,32); assert.equal(bg.effects.vibratoPeriod,0);
  assert.equal(bg.envelopes.volume.position,1);
  assert.equal(current(r.outputs[4]).pitchBase.c5Speed,16726); assert.equal(current(r.outputs[4]).pan,128);
  // Effects precede scaling; note-only retrigger retains the SLID volume.
  r=run([[cell(4,2,60,1)],[cell(null,null,62)],[cell(null,null,64,1)]],12,{envelope:true});
  assert.equal(current(r.outputs[3]).volumeQ16,Math.trunc(26*40*65536/64));
  assert.equal(current(r.outputs[4]).volume,26); assert.equal(current(r.outputs[8]).volume,32);
  // S30/31/32 deterministic wave selection, retained on later H rows.
  for (const [wave,offset] of [[0,-3],[1,-6],[2,-7]]) {
    r=run([[cell(19,0x30+wave,60,1)],[cell(8,0x48)]],8);
    assert.equal(current(r.outputs[5]).effects.vibratoPeriod,offset);
  }
  r=run(Array.from({length:32},(_,j)=>[cell(6,0xdf,j?null:119,j?null:1)]),64); assert.equal(current(r.outputs[63]).effects.period,0);
  assert.ok(Number.isFinite(current(r.outputs[63]).effects.frequencyHz));
  r=run(Array.from({length:32},(_,j)=>[cell(5,0xdf,j?null:0,j?null:1)]),100); assert.equal(current(r.outputs[99]).effects.period,7680);
  r=run([[cell(7,1,60,1)],[cell(7,1,64)],[cell(12,1)]],12);
  assert.equal(current(r.outputs[0]).effects.period,2880);
  assert.equal(current(r.outputs[5]).effects.period,2879);
  assert.deepEqual(Array.from(r.outputs.slice(8,12),o=>[current(o).effects.period,current(o).volume]),[[2877,32],[2876,31],[2875,30],[2874,29]]);
  for (const extra of [cell(26,1),cell(19,0x33),cell(19,0x34),cell(19,0x72),cell(26,2),cell(null,null,null,null,125),cell(null,null,null,null,127)]) {
    assert.throws(()=>run([[extra]],1),e=>e.code==='UNSUPPORTED');
  }
  const f=decode(moduleBytes()),s=vapi.createVoiceState(f.header,f.samples,{effects:true});
  const t={type:'tick',order:0,pattern:0,row:0,tick:0,rowStart:true,commands:[{channel:0,note:60,instrument:1,volume:null,command:26,parameter:1,applied:true,muted:false,timingApplied:false,disposition:'transport'}]};
  assert.throws(()=>s.advance([t]),e=>e.code==='UNSUPPORTED'); assert.equal(s.getState().voices.filter(Boolean).length,0);
  assert.throws(()=>s.advance([]),e=>e.code==='STATE'); s.reset(); assert.equal(s.getState().effects.ticks,0);
  t.commands[0].command=4;t.commands[0].parameter=2;t.commands[0].applied=false;
  s.advance([t]);assert.equal(s.getState().effects.channels[0].volumeMemory,0);
  r=run([[cell(8,0x48,60,1)]],2); const snap=r.core.getState(); snap.effects.channels[0].phase=99;snap.voices[0].effects.period=99;
  assert.equal(r.core.getState().effects.channels[0].phase,8);assert.equal(r.core.getState().voices[0].effects.period,2880);
  for(const [k,v] of Object.entries(eapi.LIMITS)) assert.throws(()=>eapi.createVoiceEffects(13,{[k]:v+1}),e=>e.code==='INVALID');
  for (const n of [NaN,Infinity,-1,1.5]) assert.throws(()=>eapi.createVoiceEffects(n),e=>e.code==='INVALID');
  for(const options of [{maxTicks:0},{maxWork:0}]) {
    const stage=eapi.createVoiceEffects(13,options);
    assert.throws(()=>stage.advance({tick:0,rowStart:true,commands:[]},Array(64).fill({}),[]),e=>e.code==='LIMIT');
  }
  r=run([[cell(4,2,60,1)]],1);r.core.reset();assert.equal(r.core.getState().effects.channels[0].volumeMemory,0);
  const input=createSequencer(f.header,f.patterns).advance({maxTicks:1}).events;
  const bounded=vapi.createVoiceState(f.header,f.samples,{effects:true});
  assert.equal(bounded.advance(input,{maxWork:0}).consumed,0);assert.equal(bounded.getState().effects.ticks,0);
}
function main() {
  suite(effects,voice); const b=browser();suite(b.effects,b.voice);
  const mutants=[['D memory','if (p) c.volumeMemory = p','if (true) c.volumeMemory = p'],
    ['pitch memory','c.parameter = c.pitchMemory','c.parameter = p'],
    ['direction','c.command === 5 ? 1 : -1','c.command === 5 ? -1 : 1'],
    ['fine ordering','if (first) amount = lo;','if (!first) amount = lo;'],
    ['extra fine','amount = lo / 4','amount = lo'],
    ['nibble memory','if (p & 15) c.depth = p & 15','if (true) c.depth = p & 15'],
    ['wave','\n            const wave = c.waveform === 0 ? sine[c.phase]','\n            const wave = c.waveform === 0 ? -sine[c.phase]'],
    ['old flag','e.vibratoPeriod = offset === 0 ? 0 : old ? offset : -offset;','e.vibratoPeriod = offset === 0 ? 0 : old ? -offset : offset;'],
    ['old depth','\n            const offset = c.speed ? Math.trunc(wave * c.depth * 4 / (old ? 512 : 1024)) : 0;','\n            const offset = c.speed ? Math.trunc(wave * c.depth * 4 / (old ? 1024 : 512)) : 0;'],
    ['phase order','\n            const wave = c.waveform === 0 ? sine[c.phase]','\n            const wave = c.waveform === 0 ? sine[(c.phase + c.speed) & 63]'],
    ['note reset','if (c.command !== 11) c.phase = 0;','if (c.command !== 11) c.phase = c.phase;'],
    ['background','if (!v.foreground) continue;','if (false) continue;'],
    ['volume clamp','clamp(v.volume + delta, 0, 64)','v.volume + delta'],
    ['linear clamp','clamp(e.period, 0, 7680)','e.period']];
  for(const [name,from,to] of mutants) {
    assert.ok(effectSource.includes(from),name+' anchor');const m=browser(effectSource.replace(from,to));
    assert.throws(()=>suite(m.effects,m.voice),undefined,name+' must be RED');
  }
  console.log('PASS IT D/E/F/H authored literal modules, voice integration, browser UMD, bounds/refusals and '+mutants.length+' causal mutants RED');
}
if (require.main === module) main();
module.exports = {moduleBytes,cell,decode,play,current,suite,browser};
