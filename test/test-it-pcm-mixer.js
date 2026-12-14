'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../lib/it-pcm-mixer'), 'utf8');
const plain = x => JSON.parse(JSON.stringify(x));
function sample(pcm = [0,32,-64,96], loop = null, sustain = null, c5Speed = 8000) {
  const l = x => ({enabled: !!x, pingPong: !!x?.[2], start: x?.[0] || 0, end: x?.[1] || 0});
  return {index: 1, present: true, bits: 8, channels: 1, pcm: new Int8Array(pcm), length: pcm.length, c5Speed,
    flags: 1 | (loop ? 16 : 0) | (loop?.[2] ? 64 : 0) | (sustain ? 32 : 0) | (sustain?.[2] ? 128 : 0), loop: l(loop), sustainLoop: l(sustain)};
}
const voice = (extra = {}) => ({id: 1, sample: 1, note: 60, pitchCents: 0, volume: 1, pan: 0, ...extra});
function suite(api) {
  const make = (s = sample(), o = {}) => api.createMixer({samples: [s]}, {sampleRate: 8000, ...o});
  const start = (s, v = {}, o) => {const m = make(s, o); m.startVoice(voice(v)); return m;};
  const left = r => Array.from(r.pcm).filter((_, i) => !(i & 1));
  const vector = (s, n, expected, v = {}) => {
    const m = start(s, v), r = m.render(n);
    assert.deepEqual(left(r), expected.map(x => x / 128));
    assert.deepEqual(Array.from(r.pcm).filter((_,i) => i & 1), Array(n).fill(0)); return {m,r};
  };
  const bad = f => assert.throws(f, e => e.name === 'ITPCMError');
  let {m,r} = vector(sample(), 7, [0,32,-64,96,0,0,0]);
  assert.deepEqual(plain(r.ended), [{id:1,reason:'sample-end',frame:4}]);
  assert.equal(m.getState().voices[0].cursor, 4); assert.equal(m.render(1).ended.length, 0);
  vector(sample(), 8, [0,32,32,-64,-64,96,96,96], {note:48});
  vector(sample(), 4, [0,-64,0,0], {note:72});
  vector(sample(), 4, [0,-64,0,0], {pitchCents:1200});
  vector(sample(undefined,null,null,16000), 4, [0,-64,0,0]);
  const rate = api.createMixer({samples:[sample(undefined,null,null,16000)]},{sampleRate:16000});
  rate.startVoice(voice()); assert.deepEqual(left(rate.render(4)),[0,.25,-.5,.75]);
  vector(sample([1,2,3,4,5],[1,4]), 12, [1,2,3,4,2,3,4,2,3,4,2,3]);
  vector(sample([1,2,3,4,5],[1,4]), 8, [1,3,2,4,3,2,4,3], {note:72});
  vector(sample([1,2,3,4,5],[1,4],null,8000*20), 6, [1,3,2,4,3,2]);
  vector(sample([1,2,3,4,5],[1,4,true]), 14, [1,2,3,4,4,3,2,3,4,4,3,2,3,4]);
  // Half-step rounds ties upward in both directions. Tail sample5 is visible
  // at cursor3.5; nearest has no interpolation-only loop padding.
  vector(sample([1,2,3,4,5],[1,4,true]), 16, [1,2,2,3,3,4,4,5,4,4,3,3,2,3,3,4], {note:48});
  vector(sample([1,2,3,4,5],[1,4,true],null,8000*17), 8, [1,3,4,2,4,3,3,4]);
  vector(sample([9,17,30],[1,2]), 7, [9,17,17,17,17,17,17]);
  vector(sample([9,17,30],[1,2,true]), 7, [9,17,17,17,17,17,17]);
  vector(sample([9,17,30],[1,2,true]), 7, [9,17,17,17,17,17,17], {note:48});
  m = start(sample([1,2,3,4,5,6],[1,5],[2,4,true]));
  assert.deepEqual(left(m.render(4)),[1,2,3,4].map(x=>x/128));
  assert.equal(m.getState().voices[0].direction,-1);
  m.updateVoice(1,{released:true});
  assert.deepEqual(left(m.render(6)),[4,5,2,3,4,5].map(x=>x/128));
  m = start(sample([1,2,3,4,5,6],null,[2,4,true])); m.render(4); m.updateVoice(1,{released:true});
  r=m.render(6); assert.deepEqual(left(r),[4,5,6,0,0,0].map(x=>x/128));
  assert.deepEqual(plain(r.ended),[{id:1,reason:'sample-end',frame:7}]);
  m = start(sample([1,2,3,4,5,6],[1,5,true],[2,4,true])); m.render(4); m.updateVoice(1,{released:true});
  assert.deepEqual(left(m.render(7)),[4,3,2,3,4,5,5].map(x=>x/128));
  m = start(sample([1,2,3,4,5,6],[0,2],[3,6])); m.render(4); m.updateVoice(1,{released:true});
  assert.deepEqual(left(m.render(4)),[1,2,1,2].map(x=>x/128));
  // Signed amplitude, zero silence, pan sum and floating cancellation.
  m=start(sample([-128,0,64,-64]),{pan:128,volume:.5});
  assert.deepEqual(Array.from(m.render(4).pcm),[-.25,-.25,0,0,.125,.125,-.125,-.125]);
  m=start(sample([64]),{pan:256}); assert.deepEqual(Array.from(m.render(1).pcm),[0,.5]);
  m=start(sample([64,-64],[0,2]),{surround:true,pan:0});
  assert.deepEqual(Array.from(m.render(2).pcm),[.25,-.25,-.25,.25]);
  m.updateVoice(1,{surround:false,pan:256});
  assert.deepEqual(Array.from(m.render(2).pcm),[0,.5,0,-.5]);
  bad(()=>m.updateVoice(1,{surround:1}));bad(()=>start(undefined,{surround:1}));
  m=start(sample([64,-64],[0,2]),{pan:64});
  assert.deepEqual(Array.from(m.render(2).pcm),[.375,.125,-.375,-.125]);
  const a=sample([64,0,-64]), b={...sample([-64,0,64]),index:2};
  m=api.createMixer({samples:[a,b]},{sampleRate:8000});m.startVoice(voice());m.startVoice(voice({id:2,sample:2}));
  assert.deepEqual(Array.from(m.render(3).pcm),[0,0,0,0,0,0]);
  for(const clip of ['none','hard']) {
    m=start(sample([-128,127]),{}, {gain:4,clip});m.startVoice(voice({id:2}));
    assert.deepEqual(left(m.render(2)),clip==='hard'?[-1,1]:[-8,7.9375]);
  }
  m=start(sample([0,0,0],[0,3]));assert.deepEqual(left(m.render(12)),Array(12).fill(0));
  m=start(sample([64],[0,1]),{volume:0});assert.deepEqual(left(m.render(2)),[0,0]);assert.equal(m.getState().voices[0].ended,false);
  m=start(sample([1,2,3,4],[0,4]));m.render(1);m.updateVoice(1,{note:72,volume:.5,pan:256});
  assert.deepEqual(Array.from(m.render(2).pcm),[0,2/256,0,4/256]);
  // Caller descriptors, PCM and returned states are never live aliases.
  const s=sample([64,-64],[0,2]);m=start(s);s.pcm.fill(0);s.loop.end=1;
  const state=m.getState();state.voices[0].cursor=NaN;state.voices[0].direction=-1;
  const meta=m.getSamples();meta[0].loop.end=0;
  assert.deepEqual(left(m.render(2)),[.5,-.5]);assert.equal(m.getSamples()[0].loop.end,2);
  const disabled=sample([1,2,3]);disabled.flags|=192;disabled.loop.pingPong=disabled.sustainLoop.pingPong=true;
  disabled.loop.start=0xffffffff;disabled.loop.end=0xfffffffe;
  m=start(disabled);assert.deepEqual(plain(m.getSamples()[0].loop),plain(disabled.loop));
  assert.deepEqual(left(m.render(4)),[1,2,3,0].map(x=>x/128));
  // Exact partition invariance: neither nearest rounding, loop phase nor end
  // time is reinitialized by render boundaries, including zero frames.
  for(const s of [sample(),sample([1,2,3,4,5],[1,4]),sample([1,2,3,4,5],[1,4,true])]) {
    for(const cents of [0,-1200,700,3900]) {
      const whole=start(s,{pitchCents:cents}), parts=start(s,{pitchCents:cents});
      const w=whole.render(111), output=[], ends=[];
      for(const n of [0,1,3,0,17,29,61]){const r=parts.render(n);output.push(...r.pcm);ends.push(...plain(r.ended));}
      assert.deepEqual(output,Array.from(w.pcm));assert.deepEqual(ends,plain(w.ended));
      assert.deepEqual(plain(parts.getState()),plain(whole.getState()));
    }
  }
  m=start();m.render(2);m.reset();m.startVoice(voice());assert.deepEqual(left(m.render(4)),[0,.25,-.5,.75]);
  m.reset();m.startVoice(voice());assert.deepEqual(plain(m.stopVoice(1)),{id:1,reason:'stopped',frame:0});
  assert.deepEqual(left(m.render(2)),[0,0]);m.startVoice(voice());assert.equal(m.stop().length,1);bad(()=>m.render(1));bad(()=>m.startVoice(voice()));m.reset();m.startVoice(voice());
  bad(()=>m.startVoice(voice()));bad(()=>m.updateVoice(99,{}));bad(()=>m.updateVoice(1,{released:1}));
  m.updateVoice(1,{released:true});bad(()=>m.updateVoice(1,{released:false}));
  m=start(sample(),{cursor:4});assert.deepEqual(plain(m.render(1).ended),[{id:1,reason:'sample-end',frame:0}]);
  for(const v of [NaN,Infinity,-1,1.5,Number.MAX_SAFE_INTEGER+1])bad(()=>make().render(v));
  for(const [field,values] of Object.entries({note:[NaN,-1,120,.5],pitchCents:[NaN,Infinity,19201],volume:[NaN,-.1,1.1],pan:[NaN,-1,257],id:[0,1.5,Infinity],sample:[0,2],cursor:[NaN,-1,5]}))
    for(const value of values)bad(()=>start(undefined,{[field]:value}));
  for(const value of [0,7999,192001,NaN,Infinity,8000.5])bad(()=>make(undefined,{sampleRate:value}));
  bad(()=>make(undefined,{gain:NaN}));bad(()=>make(undefined,{gain:17}));bad(()=>make(undefined,{clip:'auto'}));bad(()=>make(undefined,{interpolation:'linear'}));
  bad(()=>make(undefined,{maxVoices:257}));bad(()=>make(undefined,{maxFrames:16385}));
  bad(()=>start(sample(undefined,null,null,0)));bad(()=>start(sample(undefined,null,null,0xffffffff),{note:119}));bad(()=>start(sample(),{note:0,pitchCents:-19200}));
  for(const change of [s=>s.length++,s=>s.pcm=new Uint8Array(4),s=>s.bits=16,s=>s.channels=2,s=>s.c5Speed=NaN,s=>s.present=false,s=>s.flags=17,s=>s.loop.enabled=true,s=>s.loop.pingPong=true,s=>s.loop.start=-1,s=>s.sustainLoop.end=Infinity]) {
    const s=sample();change(s);bad(()=>make(s));
  }
  for(const loop of [[2,2],[3,2],[0,5]])bad(()=>make(sample(undefined,loop)));
  if(typeof SharedArrayBuffer!=='undefined'){const s=sample();s.pcm=new Int8Array(new SharedArrayBuffer(4));bad(()=>make(s));}
  bad(()=>make(undefined,{maxSamples:0}));bad(()=>make(undefined,{maxSampleFrames:3}));bad(()=>make(undefined,{maxTotalSampleFrames:3}));
  bad(()=>api.createMixer({samples:Array(1)}));
  m=make(undefined,{maxVoices:1});m.startVoice(voice());bad(()=>m.startVoice(voice({id:2})));m.render(4);m.startVoice(voice({id:2}));
  m=make(undefined,{maxWork:1});bad(()=>m.render(1));assert.equal(m.getState().totalFrames,0);
  m=make(undefined,{maxFrames:1,maxTotalFrames:1});m.render(1);bad(()=>m.render(1));
  // Rejected mutations to parameters are atomic and leave playback intact.
  m=start();bad(()=>m.updateVoice(1,{volume:.2,pan:NaN}));assert.equal(m.getState().voices[0].volume,1);
  for(const field of ['command','parameter','effectsPending','rawCommands','direction']) {
    bad(()=>start(undefined,{[field]:1}));bad(()=>m.updateVoice(1,{[field]:1}));
  }
  // Voices accumulate before gain/clipping; a large positive and negative
  // pair cancels without per-voice saturation or an unsigned DC bias.
  m=api.createMixer({samples:[sample([-128]),{...sample([127]),index:2}]},{sampleRate:8000,gain:16,clip:'hard'});
  m.startVoice(voice());m.startVoice(voice({id:2,sample:2}));assert.deepEqual(left(m.render(1)),[-.125]);
}
suite(require('../lib/it-pcm-mixer'));
function browser(text) {const c={Int8Array,Float32Array,SharedArrayBuffer};vm.runInNewContext(text,c);return c.ITPCMMixer;}
suite(browser(source));
const mutations = [
  ['cursor reset','v.cursor += v.direction * v.step;','v.cursor = v.step;'],
  ['floor instead of nearest','Math.floor(v.cursor + 0.5)','Math.floor(v.cursor)'],
  ['wrong C5','note - 60 + pitchCents / 100','note - 48 + pitchCents / 100'],
  ['wrong rate',' / sampleRate;',' / 44100;'],
  ['no signed samples','const unit = s.pcm[index] /','const unit = (s.pcm[index] & 255) /'],
  ['wrong loop span','mod(v.cursor - l.start, length)','mod(v.cursor - l.start, length + 1)'],
  ['wrong pingpong period','2 * length - 1','2 * length'],
  ['wrong direction','v.direction = phase < length ? 1 : -1;','v.direction = 1;'],
  ['no sustain exit','!v.released && s.sustainLoop.enabled','s.sustainLoop.enabled'],
  ['early end','v.cursor >= s.length','v.cursor >= s.length - 1'],
  ['pan swapped','amplitude * (v.surround ? 0.5 : (256 - v.pan) / 256)','amplitude * (v.surround ? 0.5 : v.pan / 256)'],
  ['gain ignored','left *= gain; right *= gain;','left *= 1; right *= 1;'],
  ['empty PCM','const amplitude = unit * v.volume;','const amplitude = 0;'],
  ['per voice clipping','left += amplitude * (v.surround ? 0.5 : (256 - v.pan) / 256);','left = Math.max(-1, Math.min(1, left + amplitude * (v.surround ? 0.5 : (256 - v.pan) / 256)));'],
  ['surround sign','v.surround ? -0.5','v.surround ? 0.5']
];
for(const [name,from,to] of mutations){assert.ok(source.includes(from),name+' mutation anchor');assert.throws(()=>suite(browser(source.replace(from,to))),undefined,name+' must be RED');}
console.log('PASS IT PCM literal vectors, bounds, UMD, partition invariance; '+mutations.length+' production corruption controls RED');
