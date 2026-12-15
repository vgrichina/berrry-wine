'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const mixer = require('../lib/it-pcm-mixer');
const renderer = require('../lib/it-renderer');
const {moduleBytes, cell} = require('./test-it-renderer');
const fractions = [0, .125, .25, .5, .75, .875];
const plain = x => JSON.parse(JSON.stringify(x));
function sample(wave = [0,64,-32,96], {bits = 8, right, loop, sustain, c5Speed = 1000} = {}) {
  const typed = x => bits === 8 ? new Int8Array(x) : new Int16Array(x);
  const descriptor = x => ({enabled: !!x, pingPong: !!x?.[2], start: x?.[0] ?? 0, end: x?.[1] ?? 0});
  return {index: 1, present: true, bits, channels: right ? 2 : 1,
    ...(right ? {pcmChannels: [typed(wave), typed(right)]} : {pcm: typed(wave)}),
    length: wave.length, c5Speed,
    flags: 1 | (bits === 16 ? 2 : 0) | (right ? 4 : 0) | (loop ? 16 : 0) |
      (loop?.[2] ? 64 : 0) | (sustain ? 32 : 0) | (sustain?.[2] ? 128 : 0),
    loop: descriptor(loop), sustainLoop: descriptor(sustain)};
}
const voice = extra => ({id: 1, sample: 1, note: 60, pitchCents: 0, volume: 1, pan: 0, ...extra});
function make(api, s = sample(), options = {}, v = {}) {
  const m = api.createMixer({samples: [s]}, {sampleRate: 8000, interpolation: 'linear', ...options});
  m.startVoice(voice(v)); return m;
}
const left = r => Array.from(r.pcm).filter((_, i) => !(i & 1));
function suite(api = mixer) {
  // Literal signed sample math, separate from the source-backed compiled test.
  for (const [j, f] of fractions.entries()) {
    const m = make(api, sample(undefined, {right: [96,-64,32,-128]}), {}, {cursor: 1+f, pan: 128});
    assert.deepEqual(Array.from(m.render(1).pcm),
      [[.25,-.25],[.203125,-.203125],[.15625,-.15625],[.0625,-.0625],[-.03125,.03125],[-.078125,.078125]][j]);
    assert.equal(m.getState().voices[0].cursor, 1+f+.125);
    const wide = make(api, sample([0,16384,-8192,24576], {bits:16, right:[24576,-16384,8192,-32768]}), {}, {cursor:1+f,pan:128});
    assert.deepEqual(Array.from(wide.render(1).pcm),
      [[.25,-.25],[.203125,-.203125],[.15625,-.15625],[.0625,-.0625],[-.03125,.03125],[-.078125,.078125]][j]);
  }
  // Ramp, impulse and saw: all Float32 PCM values checked before any hashing.
  for (const [wave, values] of [
    [[0,64], [0,8,16,32,48,56]],
    [[127,0], [127,111.125,95.25,63.5,31.75,15.875]],
    [[-128,127], [-128,-96.125,-64.25,-.5,63.25,95.125]]]) {
    for (const [j,f] of fractions.entries()) {
      const m = make(api, sample(wave), {}, {cursor:f});
      assert.deepEqual(Array.from(m.render(1).pcm), [Math.fround(values[j]/128),0]);
    }
  }
  // Exhaust every signed8 and signed16 word and all eighth fractions against
  // an independently written weighted-sum oracle; last physical guard repeats.
  for (const bits of [8,16]) {
    const rail = 2 ** (bits-1), wave = Array.from({length:rail*2}, (_,i)=>i-rail);
    const m = make(api, sample(wave,{bits}));
    let frame = 0;
    while (frame < wave.length*8) {
      const n = Math.min(16384,wave.length*8-frame), r = m.render(n);
      for (let k=0;k<n;k++) {
        const x=frame+k, i=Math.floor(x/8), q=x%8;
        const a=i-rail, b=Math.min(i+1,wave.length-1)-rail;
        assert.equal(r.pcm[k*2],Math.fround(((8-q)*a+q*b)/(8*rail)));
        assert.equal(r.pcm[k*2+1],0);
      }
      frame += n;
    }
    assert.equal(m.getState().voices[0].cursor,wave.length);
    assert.equal(m.getState().voices[0].ended,true);
  }
  const wave = [0,16,48,112,-128];
  // Literal upper-edge epilogues distinguish physical sample, wrapping and
  // ping-pong endpoint repeat, without changing nearest's physical tap policy.
  for (const [loop, expected] of [[null,[112,82,52,-8,-68,-98]],
    [[1,4],[112,100,88,64,40,28]], [[1,4,true],[112,112,112,112,112,112]]]) {
    for (const [j,f] of fractions.entries()) {
      const m=make(api,sample(wave,{loop}),{},{cursor:3+f});
      assert.deepEqual(Array.from(m.render(1).pcm),[expected[j]/128,0]);
    }
  }
  // Reverse is reached by the real loop transition, never a private direction
  // setter. Spatial interpolation remains floor/fraction on the falling edge.
  for (const f of fractions) {
    const m=make(api,sample(wave,{loop:[1,4,true],c5Speed:8000*(1+f)}),{},{cursor:3});
    m.render(1); assert.equal(m.getState().voices[0].direction,-1);
    assert.equal(m.getState().voices[0].cursor,3-f);
    const expected=f===0 ? 112 : 48*f+112*(1-f);
    assert.deepEqual(Array.from(m.render(1).pcm),[expected/128,0]);
  }
  for (const ping of [false,true]) {
    const m=make(api,sample(wave,{loop:[1,2,ping]}),{},{cursor:1.875});
    assert.deepEqual(left(m.render(9)),Array(9).fill(16/128));
  }
  for (const loop of [null,[0,3],[0,3,true]]) {
    const m=make(api,sample(wave,{loop,sustain:[1,4,true]}),{},{cursor:3.75});
    assert.deepEqual(left(m.render(1)),[112/128]);
    m.updateVoice(1,{released:true});
    const r=m.render(1);
    assert.equal(r.pcm[0],loop ? (loop[2] ? 20/128 : 14/128) : -98/128);
  }
  const physical=make(api,sample(wave),{},{cursor:4.875});
  assert.deepEqual(Array.from(physical.render(2).pcm),[-1,0,0,0]);
  assert.deepEqual(plain(physical.render(0).ended),[]);
  const atEnd=make(api,sample(wave),{},{cursor:5});
  assert.deepEqual(Array.from(atEnd.render(1).pcm),[0,0]);
  assert.deepEqual(plain(atEnd.getState().voices[0].cursor),5);
  for(const [loop,cursor,value] of [[[1,4],4,16],[[1,4],5,48],[[1,4,true],4,112],[[1,4,true],5,48]])
    assert.deepEqual(Array.from(make(api,sample(wave,{loop}),{},{cursor}).render(1).pcm),[value/128,0]);
  const empty=api.createMixer({samples:[sample([])]},{interpolation:'linear'});
  assert.throws(()=>empty.startVoice(voice()),e=>e.code==='INVALID');
  assert.deepEqual(Array.from(empty.render(1).pcm),[0,0]);
  // Interpolation before volume/pan/ramp/master gain/clipping and tails.
  const ramp=make(api,sample([-128,127],{loop:[0,2]}),{ramp:true,gain:16,clip:'hard'},{cursor:.5,pan:128});
  assert.deepEqual(Array.from(ramp.render(1).pcm),[-.00390625,-.00390625]);
  ramp.stopVoice(1);
  assert.deepEqual(Array.from(ramp.render(8).pcm),
    [-.00341796875,-.00341796875,-.0029296875,-.0029296875,-.00244140625,-.00244140625,
      -.001953125,-.001953125,-.00146484375,-.00146484375,-.0009765625,-.0009765625,
      -.00048828125,-.00048828125,0,0]);
  const clipped=make(api,sample([-128,127]),{gain:16,clip:'hard'},{cursor:.875});
  assert.deepEqual(Array.from(clipped.render(1).pcm),[1,0]);
  for(const sampleRate of [8000,16000,48000,96000]) {
    const m=make(api,sample([0,64],{c5Speed:sampleRate/8}),{sampleRate});
    assert.deepEqual(left(m.render(8)),[0,.0625,.125,.1875,.25,.3125,.375,.4375]);
  }
  assert.deepEqual(left(make(api,sample([0,64],{c5Speed:11025}),{sampleRate:44100}).render(4)),[0,.125,.25,.375]);
  for(const volume of [.37,.123456789]) for(const cursor of [.125,.25,.875]) {
    const m=make(api,sample([32767,-12347],{bits:16}),{gain:1.234},{cursor,volume,pan:93});
    const weighted=((1-cursor)*32767+cursor*-12347)/32768;
    assert.deepEqual(Array.from(m.render(1).pcm),
      [Math.fround(weighted*volume*(163/256)*1.234),Math.fround(weighted*volume*(93/256)*1.234)]);
  }
  // Real Q resets fraction once, keeps direction, then normalizes as before.
  const q=make(api,sample(wave,{loop:[1,4,true],c5Speed:10000}),{},{cursor:3});
  q.render(1); assert.equal(q.getState().voices[0].direction,-1);
  q.updateVoice(1,{retrigger:true});
  assert.equal(q.getState().voices[0].cursor,0); assert.equal(q.getState().voices[0].direction,-1);
  q.render(1); assert.notEqual(q.getState().voices[0].cursor,0);
  for (const loop of [null,[1,4],[1,4,true]]) for (const ramp of [false,true]) for (const rate of [1000,4000,8000,12000,17000]) {
    const s=sample(wave,{loop,c5Speed:rate}), a=make(api,s,{ramp}), b=make(api,s,{ramp});
    const all=a.render(111), output=[], ends=[];
    for(const n of [0,1,7,0,19,3,81]) {const r=b.render(n);output.push(...r.pcm);ends.push(...plain(r.ended));}
    assert.deepEqual(output,Array.from(all.pcm));assert.deepEqual(ends,plain(all.ended));
    assert.deepEqual(plain(a.getState()),plain(b.getState()));
    a.stop();a.reset();a.startVoice(voice());assert.equal(a.getState().interpolation,'linear');
    assert.deepEqual(Array.from(a.render(7).pcm),Array.from(make(api,s,{ramp}).render(7).pcm));
  }
  for(const interpolation of ['sinc','LINEAR',null,false,1,{}])
    assert.throws(()=>api.createMixer({samples:[]},{interpolation}),e=>e.code==='UNSUPPORTED');
}
function rendererSuite(api=renderer) {
  // Genuine maintained JS rendering path, independent literal signal. The
  // authored module has mix volume48/48 and centered pan1/2. C5=8363
  // avoids IT tuning-period quantization; rate16726 yields exact half steps.
  const literalBytes=moduleBytes({speed:1,c5:[8363,8363],
    rows:[[cell(null,null,60,1,64)],[cell(3,0)]],samples:[{pcm:[0,64,-32,96],loop:null}]});
  const literalRenderer=api.createRenderer(literalBytes,16726,{interpolation:'linear'});
  const literal=literalRenderer.render(320), expected=new Float32Array(640);
  [0,.125,.25,.0625,-.125,.125,.375,.375].forEach((v,i)=>{expected[i*2]=v;expected[i*2+1]=v;});
  assert.deepEqual(Array.from(literal.pcm),Array.from(expected));literalRenderer.dispose();
  const bytes=moduleBytes({speed:2,c5:[4000,4000],rows:[[cell(null,null,60,1,64)],[cell(17,0x93)],[cell(null,null,64,1,64)]],
    samples:[{pcm:[-128,127,32,-64],loop:[0,4,true]}]});
  for(const ramp of [false,true]) {
    const options={interpolation:'linear',ramp,repeat:1};
    const a=api.createRenderer(bytes,8000,options), b=api.createRenderer(bytes,8000,options);
    options.interpolation='nearest'; // constructor captures effective option
    const whole=a.render(1120), output=[], events=[], ended=[];
    for(const n of [0,1,79,80,7,153,320,480]) {const r=b.render(n);output.push(...r.pcm);events.push(...plain(r.events));ended.push(...plain(r.ended));}
    assert.deepEqual(output,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));assert.deepEqual(ended,plain(whole.ended));
    assert.deepEqual(plain(a.getState()),plain(b.getState()));
    assert.equal(a.getState().mixer.interpolation,'linear');
    a.reset(); assert.equal(a.getState().mixer.interpolation,'linear');
    assert.deepEqual(Array.from(a.render(1120).pcm),Array.from(whole.pcm));
    b.stop();b.reset();assert.equal(b.getState().mixer.interpolation,'linear');
    // Reconstruct from the effective serializable option and an elapsed
    // frontier. No private mixer cursor writes or invented snapshot API.
    const saved=b.render(137), state=plain(b.getState());
    assert.equal(state.mixer.interpolation,'linear');
    const restored=api.createRenderer(bytes,8000,{interpolation:state.mixer.interpolation,ramp,repeat:1});
    while(restored.getState().epoch<state.epoch)restored.reset();
    restored.render(saved.endFrame);
    assert.deepEqual(plain(restored.getState()),state);
    assert.deepEqual(plain(restored.render(319)),plain(b.render(319)));
    restored.dispose();
    a.dispose();b.dispose();
  }
  const nearest=api.createRenderer(bytes,8000), linear=api.createRenderer(bytes,8000,{interpolation:'linear'});
  assert.notDeepEqual(Array.from(nearest.render(50).pcm),Array.from(linear.render(50).pcm));
  nearest.dispose();linear.dispose();
  assert.throws(()=>api.createRenderer(bytes,8000,{interpolation:'sinc'}),e=>e.code==='UNSUPPORTED');
  for(const ramp of [false,true])for(const nna of [0,1,2,3]) {
    const bytes=moduleBytes({speed:2,c5:[8363,8363],nna:[nna,nna],
      rows:[[cell(null,null,60,1,64)],[cell(null,null,67,1,64)],[cell(17,0x93)],[cell(2,0)]],
      samples:[{pcm:[0,127,-128,32,64,-64],loop:[0,6,true]}]});
    const options={interpolation:'linear',ramp,repeat:1}, a=api.createRenderer(bytes,8000,options);
    a.render(677);const state=plain(a.getState()), b=api.createRenderer(bytes,8000,{...options,interpolation:state.mixer.interpolation});
    b.render(677);assert.deepEqual(plain(b.getState()),state);
    assert.deepEqual(plain(a.render(1283)),plain(b.render(1283)));
    a.reset();assert.equal(a.getState().mixer.interpolation,'linear');a.dispose();b.dispose();
  }
}
function browser(source) {
  const c={Int8Array,Int16Array,Float32Array,SharedArrayBuffer};vm.runInNewContext(source,c);return c.ITPCMMixer;
}
function formatSuite(api=renderer) {
  const {formatVectors}=require('./test-it-retrigger-6172.cjs');
  for(const ramp of [false,true])for(const vector of formatVectors()) {
    const r=api.createRenderer(vector.bytes,8000,{interpolation:'linear',ramp});
    const got=r.render(2880+(ramp?8:0)), expected=new Float32Array(got.pcm.length);
    const {left,right,bits,channels}=vector.literal, scale=bits===16?32768:128;
    const volumes=[63,63,42,42,28,28,29,30,31,32,33,34,34,34,34,34,34,34];
    let position=0,age=0,last=[0,0],tail=[0,0];
    for(let frame=0;frame<2880;frame++) {
      const tick=Math.floor(frame/160);
      if(frame%160===0&&(tick===2||tick===4||tick>=6&&tick<=11)){position=0;age=0;tail=last;}
      const index=Math.floor(position), fraction=position-index, next=(index+1)%128;
      const unit=plane=>((1-fraction)*plane[index]+fraction*plane[next])/scale;
      const gain=ramp?Math.min(1,(age+1)/8):1;
      last=[unit(left)*volumes[tick]/64*.75*gain,unit(channels===2?right:left)*volumes[tick]/64*.25*gain];
      for(let channel=0;channel<2;channel++)expected[frame*2+channel]=last[channel]+(ramp?tail[channel]*Math.max(0,(7-age)/8):0);
      position+=8363/8000;if(position>=128)position-=128;age++;
    }
    if(ramp)for(let f=0;f<8;f++)for(let c=0;c<2;c++)expected[(2880+f)*2+c]=0+last[c]*(7-f)/8;
    assert.deepEqual(Array.from(got.pcm),Array.from(expected),vector.name+' ALL literal linear Float32 PCM ramp='+ramp);
    r.dispose();
  }
}
function main() {
  suite();rendererSuite();formatSuite();
  const source=fs.readFileSync(require.resolve('../lib/it-pcm-mixer'),'utf8');
  suite(browser(source));
  const mutations=[
    ['fraction phase','v.cursor - index','v.cursor - index + .5'],
    ['tap index','Math.floor(v.cursor), fraction','Math.floor(v.cursor + .5), fraction'],
    ['reverse tap','let next = index + 1;','let next = index + v.direction;'],
    ['physical guard','Math.min(s.length - 1, next)','Math.min(s.length, next)'],
    ['loop wrap','l.pingPong ? l.end - 1 : l.start','l.end - 1'],
    ['ping-pong guard','l.pingPong ? l.end - 1 : l.start','l.start'],
    ['normalization','(a + (b - a) * fraction) / (s.bits === 16 ? 32768 : 128)','(a + (b - a) * fraction) / 256'],
    ['clamp source','a + (b - a) * fraction','Math.max(0, a + (b - a) * fraction)'],
    ['interpolate after Float32 gain','(a + (b - a) * fraction) / (s.bits === 16 ? 32768 : 128)',
      '(Math.fround(a / (s.bits === 16 ? 32768 : 128) * v.volume) * (1-fraction) + Math.fround(b / (s.bits === 16 ? 32768 : 128) * v.volume) * fraction) / v.volume'],
    ['stereo crossfeed','linearSample(s, v, s.pcmRight)','linearSample(s, v, s.pcm)'],
    ['ramp interpolation','unit * v.gainL','Math.round(unit) * v.gainL'],
    ['ignore option',"interpolation === 'linear' ? linearSample(s, v, s.pcm)",'false ? linearSample(s, v, s.pcm)']
  ];
  for(const [name,from,to] of mutations) {assert.ok(source.includes(from),name);assert.throws(()=>suite(browser(source.replace(from,to))),undefined,name+' must be RED');}
  const {browser: renderBrowser}=require('./test-it-renderer');
  rendererSuite(renderBrowser().renderer);
  assert.throws(()=>rendererSuite(renderBrowser({'it-renderer':['gain: h.mixVolume / 48, ramp, interpolation','gain: h.mixVolume / 48, ramp']}).renderer));
  assert.throws(()=>rendererSuite(renderBrowser({'it-renderer':['gain: h.mixVolume / 48, ramp, interpolation','gain: h.mixVolume / 48, ramp, interpolation: options.interpolation']}).renderer));
  console.log('PASS opt-in linear: literal Float32 PCM, 22 formats OFF/ON, all signed8/16 words, fractions, loops/reverse/release/end/Q/ramp, chunk/reset/renderer; '+(mutations.length+2)+' mutants RED');
}
if(require.main===module)main();
module.exports={sample,voice,make,suite,rendererSuite,formatSuite,fractions};
