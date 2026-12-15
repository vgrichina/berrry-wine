'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/it-voice-state'), 'utf8');
const api = require('../lib/it-voice-state');
const plain = x => JSON.parse(JSON.stringify(x));
function env(kind, points = [], flags = 0, loop = [0, 0], sustain = [0, 0]) {
  return {kind, flags, enabled: !!(flags & 1), carry: !!(flags & 8), filter: !!(flags & 128),
    nodeCount: points.length, nodes: points.map(([tick, value]) => ({tick, value})),
    loop: {enabled: !!(flags & 2), start: loop[0], end: loop[1]},
    sustainLoop: {enabled: !!(flags & 4), start: sustain[0], end: sustain[1]}};
}
function fixture() {
  const instrument = {index: 1, present: true, nna: 0, dct: 0, dca: 0, fadeout: 0,
    randomVolume: 0, randomPan: 0, pitchPanSeparation: 0, pitchPanCenter: 60, globalVolume: 128,
    defaultPan: {enabled: false, value: 32}, initialFilterCutoff: {enabled: false},
    initialFilterResonance: {enabled: false}, midi: {channel: 0},
    noteMap: Array.from({length: 120}, (_, key) => ({key, note: key, sample: 1})),
    envelopes: {volume: env('volume'), pan: env('pan'), pitch: env('pitch')}};
  return {header: {compatibleVersion: 0x214, flags: 13, mode: 'instrument', instrumentCount: 1, sampleCount: 2,
    globalVolume: 128, channels: Array.from({length: 64}, (_, index) => ({index, muted: false, pan: 32, surround: false, volume: 64})),
    instruments: [instrument]}, samples: {compatibleVersion: 0x214, flags: 13,
    samples: [1, 2].map(index => ({index, present: true, length: 20000, c5Speed: index === 1 ? 8363 : 16726,
      defaultVolume: index === 1 ? 64 : 32, globalVolume: 64, defaultPan: 32}))}};
}
const cell = (note = null, instrument = null, extra = {}) => ({channel: 0, note, instrument,
  volume: null, command: null, parameter: null, applied: true, timingApplied: true, muted: false, disposition: 'voice-pending', ...extra});
const tick = (commands = [], row = 0, t = 0) => ({type: 'tick', order: 0, pattern: 0, row, tick: t, rowStart: t === 0, commands});
function suite(d) {
  const make = (f = fixture(), opts) => d.createVoiceState(f.header, f.samples, opts);
  const bad = (fn, code) => assert.throws(fn, e => e.name === 'ITVoiceError' && (!code || e.code === code));
  const step = (s, commands = []) => s.advance([tick(commands)]).outputs[0];
  const current = s => s.getState().voices.find(v => v && v.foreground && !v.ended);
  const values = (f, n, key = 'volume', actions = {}) => {
    const s = make(f), out = [];
    for (let j = 0; j < n; j++) {
      const o = step(s, j === 0 ? [cell(60, 1)] : actions[j] || []);
      const v = o.voices[0]; out.push([v.envelopes[key].position, v.envelopes[key].value]);
    }
    return plain(out);
  };
  // Literal vectors independently calculated from authored points, C integer
  // interpolation, inclusive IT loops and before-evaluation advancement.
  let f = fixture(); f.header.instruments[0].envelopes.volume = env('volume', [[0, 64], [3, 0]], 1);
  assert.deepEqual(values(f, 5), [[0,64],[1,43],[2,22],[3,0],[4,0]]);
  f = fixture(); f.header.instruments[0].envelopes.volume = env('volume', [[0, 1], [4, 8], [7, 5]], 1);
  assert.deepEqual(values(f, 9), [[0,1],[1,2],[2,4],[3,6],[4,8],[5,7],[6,6],[7,5],[8,5]]);
  f.header.instruments[0].envelopes.volume = env('volume', [[2, 9], [2, 30], [5, 60]], 1);
  assert.deepEqual(values(f, 7), [[0,9],[1,9],[2,30],[3,40],[4,50],[5,60],[6,60]]);
  f.header.instruments[0].envelopes.volume = env('volume', [[0, 37]], 1);
  assert.deepEqual(values(f, 3), [[0,37],[1,37],[2,37]]);
  f.header.instruments[0].envelopes.volume = env('volume', [[0, 64], [2, 32], [4, 16]], 3, [1, 2]);
  assert.deepEqual(values(f, 8), [[0,64],[1,48],[2,32],[3,24],[4,16],[2,32],[3,24],[4,16]]);
  f.header.instruments[0].envelopes.volume = env('volume', [[0,64],[2,32],[4,16]], 5, [0,0], [1,1]);
  assert.deepEqual(values(f, 8, 'volume', {4:[cell(255)]}), [[0,64],[1,48],[2,32],[2,32],[2,32],[3,24],[4,16],[5,16]]);
  f.header.instruments[0].envelopes.volume = env('volume', [[0,64],[2,32],[4,16]], 7, [0,2], [1,2]);
  assert.deepEqual(values(f, 9, 'volume', {5:[cell(255)]}), [[0,64],[1,48],[2,32],[3,24],[4,16],[2,32],[3,24],[4,16],[0,64]]);
  f.header.instruments[0].envelopes.pan = env('pan', [[0,-3],[4,4],[8,-3]], 1);
  assert.deepEqual(values(f, 9, 'pan'), [[0,-3],[1,-2],[2,0],[3,2],[4,4],[5,3],[6,1],[7,-1],[8,-3]]);
  sPanCheck();
  function sPanCheck() {
    const panState=make(f);
    assert.equal(step(panState,[cell(60,1)]).voices[0].pan256,116);
    assert.equal(step(panState).voices[0].pan256,120);
  }
  f.header.instruments[0].envelopes.pitch = env('pitch', [[0,-3],[4,4],[8,-3]], 1);
  assert.deepEqual(values(f, 9, 'pitch'), [[0,-150],[1,-63],[2,25],[3,112],[4,200],[5,113],[6,25],[7,-62],[8,-150]]);
  f=fixture(); f.header.instruments[0].envelopes.pitch=env('pitch',[[0,0],[1,2],[3,-2]],7,[0,2],[1,2]);
  assert.deepEqual(values(f,9,'pitch',{4:[cell(255)]}),[[0,0],[1,100],[2,0],[3,-100],[1,100],[2,0],[3,-100],[0,0],[1,100]]);
  f.header.instruments[0].envelopes.pan=env('pan',[[0,0],[1,2],[3,-2]],3,[1,2]);
  assert.deepEqual(values(f,8,'pan'),[[0,0],[1,2],[2,0],[3,-2],[1,2],[2,0],[3,-2],[1,2]]);
  // Pan and pitch have their own sustain loops; fade note doesn't release.
  f = fixture(); f.header.instruments[0].envelopes.pan = env('pan', [[0,0],[1,4],[3,-4]], 5, [0,0], [1,2]);
  assert.deepEqual(values(f, 8, 'pan', {3:[cell(120)],6:[cell(255)]}), [[0,0],[1,4],[2,0],[3,-4],[1,4],[2,0],[3,-4],[4,-4]]);
  // Carry resumes NEXT tick on same instrument, reset after a cut, instrument
  // change resets all envelopes. No caller-owned aliases survive construction.
  f = fixture(); const ins = f.header.instruments[0];
  ins.envelopes.volume = env('volume', [[0,64],[4,32]], 9);
  ins.envelopes.pan = env('pan', [[0,0],[4,8]], 1);
  let s = make(f); step(s,[cell(60,1)]); step(s); let o = step(s,[cell(62,1)]), v = o.voices[0];
  assert.equal(v.envelopes.volume.position,3); assert.equal(v.envelopes.volume.value,40);
  assert.equal(v.envelopes.pan.position,0); assert.equal(v.fade,65536); assert.equal(v.age,1);
  assert.equal(v.envelopes.volume.flags,9);
  step(s,[cell(254)]); v = step(s,[cell(64,1)]).voices[0]; assert.equal(v.envelopes.volume.position,0);
  const ins2 = plain(ins); ins2.index=2; f.header.instruments.push(ins2); f.header.instrumentCount=2;
  s=make(f); step(s,[cell(60,1)]); step(s); v=step(s,[cell(62,2)]).voices[0]; assert.equal(v.envelopes.volume.position,0);
  f=fixture(); s=make(f); f.header.instruments[0].noteMap[60].sample=2; f.samples.samples[0].c5Speed=1;
  o=step(s,[cell(60,1)]); assert.equal(o.voices[0].sample,1); assert.equal(o.voices[0].pitchBase.c5Speed,8363);
  o.voices[0].envelopes.volume.position=999; o.voices[0].pitchBase.c5Speed=2;
  const snap=s.getState(); snap.channels[0].foreground=null; snap.voices[0].envelopes.pan.value=32;
  assert.equal(current(s).envelopes.volume.position,0); assert.equal(current(s).pitchBase.c5Speed,8363);
  // Keyboard mapping preserves input pitch, transpose, sample C5 independently.
  f=fixture(); f.header.instruments[0].noteMap[0]={key:0,note:119,sample:2};
  s=make(f); v=step(s,[cell(0,1)]).voices[0];
  assert.deepEqual([v.note,v.mappedNote,v.mappedNoteOffset,v.sample,v.pitchBase.semitonesFromC5,v.pitchBase.c5Speed,v.volume], [0,119,119,2,59,16726,32]);
  f.header.instruments[0].noteMap[1].sample=0; s=make(f); step(s,[cell(0,1)]); o=step(s,[cell(1,1)]);
  assert.equal(o.rawCommands[0].stateDisposition,'unmapped-note'); assert.equal(current(s).note,0);
  // Key-off, cut, EVERY other special byte is fade, fade subtracts on same tick.
  f=fixture(); f.header.instruments[0].fadeout=128;
  s=make(f); step(s,[cell(60,1)]); v=step(s,[cell(255)]).voices[0];
  assert.deepEqual([v.keyReleased,v.sampleReleased,v.envelopeReleased,v.fade], [true,true,true,57344]);
  for(let j=0;j<7;j++) step(s); assert.equal(s.getState().voices[0].noteEnded,true); assert.equal(s.getState().voices[0].ended,false); assert.equal(s.getState().voices[0].fade,0);
  for(const note of [120,121,253]) { s=make(f); step(s,[cell(60,1)]); v=step(s,[cell(note)]).voices[0]; assert.equal(v.fading,true); assert.equal(v.keyReleased,false); assert.equal(v.fade,57344); }
  s=make(f); step(s,[cell(60,1)]); v=step(s,[cell(254)]).voices[0]; assert.equal(v.endReason,'note-cut'); assert.equal(v.age,1);
  // Non-looping volume release waits for envelope END before starting fade;
  // nonzero final node starts fade strictly AFTER its tick, zero marks a logical end AT it, retaining the foreground owner.
  f.header.instruments[0].envelopes.volume=env('volume',[[0,64],[2,32]],1);
  s=make(f); step(s,[cell(60,1)]); assert.equal(step(s,[cell(255)]).voices[0].fade,65536);
  assert.equal(step(s).voices[0].fade,65536); assert.equal(step(s).voices[0].fade,57344);
  f.header.instruments[0].envelopes.volume=env('volume',[[0,64],[2,0]],1);
  s=make(f); step(s,[cell(60,1)]); step(s); v=step(s).voices[0]; assert.equal(v.noteEnded,true); assert.equal(v.ended,false); assert.equal(v.volumeQ16,0);
  // Disabled envelopes retain flags but do not evaluate declared nodes.
  f.header.instruments[0].envelopes.volume=env('volume',[[0,0]],8);
  s=make(f); assert.equal(step(s,[cell(60,1)]).voices[0].envelopes.volume.value,64);
  // All NNA values use the PREVIOUS voice's action, channels remain independent.
  for(const nna of [0,1,2,3]) {
    f=fixture(); f.header.instruments[0].nna=nna; f.header.instruments[0].fadeout=128;
    s=make(f); step(s,[cell(60,1)]); o=step(s,[cell(62,1)]);
    if(nna===0) assert.equal(o.voices.length,1);
    else { assert.equal(o.voices.length,2); const old=o.voices[0]; assert.equal(old.foreground,false);
      assert.equal(old.keyReleased,nna===2); assert.equal(old.fading,nna===3); assert.equal(old.fade,nna===1?65536:57344); }
    if(nna===2) assert.equal(o.voices[0].sampleReleased,false);
    assert.equal(current(s).note,62);
  }
  // Reusing an ended slot must disconnect its old channel pointer.
  s=make(); step(s,[cell(60,1)]); step(s,[cell(254)]); step(s,[cell(62,1,{channel:1})]);
  step(s,[cell(254)]); assert.equal(current(s).channel,1); assert.equal(current(s).ended,false);
  // Sample mode uses real sample indexes; no instrument/envelope fabrication.
  f=fixture(); f.header.mode='sample'; f.header.flags=9; f.samples.flags=9; f.header.instrumentCount=0; f.header.instruments=[];
  s=make(f); step(s,[cell(60,2)]); v=step(s,[cell(62)]).voices[0];
  assert.equal(v.instrument,0); assert.equal(v.sample,2); assert.equal(v.envelopes.volume.flags,0); assert.equal(v.volume,32);
  v=step(s,[cell(255)]).voices[0]; assert.equal(v.keyReleased,true); assert.equal(v.fade,65536); assert.equal(v.sampleEndKnown,false);
  // Note-only retrigger keeps channel note volume; an explicit instrument or
  // prior cut restores sample default. This is separate from channel volume.
  for(const sampleMode of [false,true]) {
    f=fixture(); if(sampleMode){f.header.mode='sample';f.header.flags=9;f.samples.flags=9;f.header.instruments=[];f.header.instrumentCount=0;}
    s=make(f);step(s,[cell(60,1,{volume:16})]);
    assert.equal(step(s,[cell(62)]).voices[0].volume,16);
    assert.equal(step(s,[cell(64,1)]).voices[0].volume,64);
    step(s,[cell(null,null,{volume:8})]);step(s,[cell(254)]);
    assert.equal(step(s,[cell(65)]).voices[0].volume,64);
  }
  // Pan hierarchy: channel -> instrument -> sample -> volume-column pan.
  f=fixture(); f.header.instruments[0].defaultPan={enabled:true,value:16}; f.samples.samples[0].defaultPan=128|48;
  s=make(f); v=step(s,[cell(60,1)]).voices[0]; assert.equal(v.pan,192);
  v=step(s,[cell(null,null,{volume:128+8})]).voices[0]; assert.equal(v.pan256,32);
  v=step(s,[cell(null,null,{volume:0})]).voices[0]; assert.equal(v.volumeQ16,0); assert.equal(v.ended,false);
  // Raw effects stay private and explicitly pending. Suppressed notes never run.
  s=make(); o=step(s,[cell(60,1,{command:4,parameter:0x12})]);
  assert.equal(o.rawCommands[0].effectsPending,true); assert.equal(o.rawCommands[0].parameter,0x12);
  o=step(s,[cell(254,null,{applied:false})]); assert.equal(current(s).ended,false); assert.equal(o.rawCommands[0].stateDisposition,'suppressed');
  for(const extra of [{command:7,parameter:1},{command:12,parameter:0},{command:17,parameter:1},
    {command:19,parameter:0x70},{command:19,parameter:0xc2},{command:19,parameter:0xd1},{volume:193}]) {
    s=make(); bad(()=>step(s,[cell(60,1,extra)]),'UNSUPPORTED'); bad(()=>step(s),'STATE'); s.reset(); assert.equal(s.getState().totalTicks,0);
  }
  f=fixture(); f.header.instruments[0].randomPan=64; s=make(f);
  assert.equal(step(s,[cell(60,1)]).voices[0].pan256,0); assert.equal(s.getState().rng.draws,1);
  for(const [k,value] of [['randomVolume',1],['pitchPanSeparation',1]]) {
    f=fixture(); f.header.instruments[0][k]=value;
    if(k==='pitchPanSeparation') f.header.instruments[0].randomVolume=1;
    f.header.instruments[0].dct=1; f.header.instruments[0].nna=1; // DCT+swing remains unsupported.
    s=make(f);
    assert.throws(()=>step(s,[cell(60,1)]),e=>e.code==='UNSUPPORTED'&&e.context.channel===0&&e.context.note===60);
  }
  f=fixture(); f.header.instruments[0].envelopes.pitch=env('pitch',[[0,0]],129); bad(()=>step(make(f),[cell(60,1)]),'UNSUPPORTED');
  f=fixture(); f.header.instruments[0].envelopes.volume=env('volume',[[0,32]],9); s=make(f);
  step(s,[cell(60,1)]); v=step(s,[cell(62,1)]).voices[0]; assert.equal(v.envelopes.volume.position,0); assert.equal(v.fade,65536);
  for(const value of [NaN,Infinity,-1,1.5]) {f=fixture(); f.header.instruments[0].envelopes.volume=env('volume',[[value,32]],1);bad(()=>make(f),'INVALID');}
  for(const commands of [[cell(60)],[cell(null,1)],[cell(255,1)]]) bad(()=>step(make(),commands),'UNSUPPORTED');
  // Caps yield BEFORE mutation and permit exact resumption. Exhaustion never
  // silently steals a voice. All caps can be lowered, never raised.
  s=make(fixture(),{maxTicks:1}); step(s,[cell(60,1)]); bad(()=>step(s),'LIMIT');
  for(const k of Object.keys(d.LIMITS)) bad(()=>make(fixture(),{[k]:d.LIMITS[k]+1}),'INVALID');
  bad(()=>make(fixture(),{maxNodes:0,maxWork:0}),'LIMIT');
  f=fixture(); f.header.instruments[0].envelopes.pan=env('pan',[[0,0]],1); bad(()=>make(f,{maxNodes:0}),'LIMIT');
  s=make(fixture(),{maxVoices:0}); bad(()=>step(s,[cell(60,1)]),'LIMIT');
  f=fixture(); f.header.instruments[0].nna=1; s=make(f,{maxVoices:1}); step(s,[cell(60,1)]); bad(()=>step(s,[cell(62,1)]),'LIMIT');
  for(const request of [{maxOutputs:0},{maxTicks:0},{maxCommands:0},{maxWork:0}]) {
    s=make(); const input=[tick([cell(60,1)])]; const b=s.advance(input,request);
    assert.equal(b.consumed,0); assert.equal(s.getState().totalTicks,0); assert.equal(s.advance(input).consumed,1);
  }
  s=make(fixture(),{maxTicksPerAdvance:1}); bad(()=>s.advance([tick(),tick()]),'LIMIT');
  // Input corruption and shape/node/loop bounds are rejected, without native
  // errors or allocating from attacker-declared lengths.
  const corruptions=[f=>f.header.flags=64,f=>f.header.mode='sample',f=>f.samples.flags=9,
    f=>f.header.channels.pop(),f=>f.header.channels[0].volume=65,f=>f.samples.samples[0].defaultPan=255,
    f=>f.header.instruments[0].noteMap.pop(),f=>f.header.instruments[0].noteMap[0].note=120,
    f=>f.header.instruments[0].noteMap[0].sample=3,
    f=>f.header.instruments[0].envelopes.pan=env('pan',[[0,33]],1),
    f=>f.header.instruments[0].envelopes.volume=env('volume',[[1,32],[0,64]],1),
    f=>f.header.instruments[0].envelopes.volume=env('volume',[[10000,32]],1),
    f=>f.header.instruments[0].envelopes.volume=env('volume',[],1),
    f=>f.header.instruments[0].envelopes.volume=env('volume',[[0,32]],3,[0,1]),
    f=>f.header.instruments[0].envelopes.volume=env('volume',Array.from({length:26},(_,j)=>[j,32]),1)];
  for(const change of corruptions) { f=fixture(); change(f); bad(()=>make(f)); }
  f=fixture(); f.header.instruments[0].envelopes.volume=env('volume',Array.from({length:25},(_,j)=>[j,32]),1); step(make(f),[cell(60,1)]);
  for(const input of [null,{},tick([cell(256)]),tick([cell(60,3)]),tick([cell(60,1),cell(62,1)]),tick([cell(60,1)],0,1)]) {
    s=make(); bad(()=>s.advance([input]),'INVALID');
  }
  s=make(); const e=tick([cell(60,1)]); s.advance([e]); e.commands[0].note=99; assert.equal(current(s).note,60);
}
suite(api);
const browser = {}; vm.runInNewContext(source,browser); suite(browser.ITVoiceState);
// Deliberate production corruptions must fail the SAME literal suite.
const mutants=[['advance','state.position + 1','state.position + 2'],['loop end','x > ns[loop.end].tick','x >= ns[loop.end].tick'],
  ['sustain','x === ns[sus.end].tick + 1','x === ns[sus.end].tick'],['fade scale','i.fadeout * 64','i.fadeout * 32'],
  ['mapping','mappedNote: map.note','mappedNote: e.note'],['pitch scale',"kind === 'pitch' ? 50 : 1","kind === 'pitch' ? 1 : 1"],
  ['carry','i && i.envelopes[k].carry && !c.cut','false && i.envelopes[k].carry && !c.cut'],['pan sign','audiblePan + Math.trunc','audiblePan - Math.trunc'],
  ['key-off','else if (e.note === 255) off(prev, true);','else if (e.note === 255) prev.fading = true;'],
  ['cut','end(prev, \'note-cut\')','off(prev, true)'],['fade end','ve.position > e.nodes','ve.position >= e.nodes'],
  ['note volume memory','explicit || c.cut ? sample.defaultVolume : c.noteVolume','true ? sample.defaultVolume : c.noteVolume'],
  ['C truncation','Math.trunc((b.value - a.value)','Math.floor((b.value - a.value)']];
for(const [name,from,to] of mutants) {
  assert.ok(source.includes(from),name+' mutation anchor'); const context={}; vm.runInNewContext(source.replace(from,to),context);
  assert.throws(()=>suite(context.ITVoiceState),undefined,name+' must be RED');
}
console.log('PASS IT voice/envelope literal vectors, browser UMD, bounds/lifetimes/aliases and '+mutants.length+' corruption controls RED');
