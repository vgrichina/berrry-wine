'use strict';
// Authored synthetic IT inputs, literal expectations. No retained-run dependencies.
const assert = require('node:assert/strict');
const {moduleBytes: base} = require('./test-it-pan-commands-5984.cjs');
const {cell, browser} = require('./test-it-renderer');
const {decode} = require('./test-it-voice-effects');
const {event, tick, fg} = require('./test-it-note-delay-6184.cjs');
const renderer = require('../lib/it-renderer'), voice = require('../lib/it-voice-state');
const plain = x => JSON.parse(JSON.stringify(x));
function moduleBytes(o = {}) {
  return base({speed: 3, c5: [8000,8000], channelPan:16,
    samples:[{pcm:[64,64,64,64],volume:64},{pcm:[-64,-64,-64,-64],volume:64}], ...o});
}
const slide = (v, n = null, i = null, command = null, parameter = null, ch = 0) => cell(command, parameter, n, i, v, ch);
function sweep(api = voice, full = true) {
  let count = 0;
  for (const flags of full ? [5,13,21,29,37,45,53,61] : [5,21]) {
    const f = decode(moduleBytes({flags}));
    for (let column = 65; column <= 104; column++) for (let volume = 0; volume <= 64; volume++) {
      const a = api.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});
      a.advance([tick(0,0,[event(slide(volume,60,1))])]);
      const digit = (column - 65) % 10, family = Math.floor((column - 65) / 10);
      let expected = volume;
      for (let t = 0; t < 12; t++) {
        if ((family < 2 && t === 0) || (family >= 2 && t > 0))
          expected = Math.min(64,Math.max(0,expected + (family % 2 ? -digit : digit)));
        const o = a.advance([tick(1,t,t ? [] : [event(slide(column))])]).outputs[0];
        assert.equal(fg(o).volume,expected,`${flags}/${column}/${volume}/${t}`);
        assert.equal(a.getState().channels[0].noteVolume,expected);
        assert.equal(fg(o).channelVolume,64);
        assert.equal(o.globalVolume,128);
        assert.equal(a.getState().rng.draws,0);
        assert.equal(a.getState().volumeSwingRng.draws,0);
        assert.equal(a.getState().effects.sampleVibratoRng.draws,0);
        count++;
      }
      a.advance([tick(2,0)]);
      const before = a.getState().voices[0].volume;
      a.advance([tick(2,1)]); assert.equal(a.getState().voices[0].volume,before);
      assert.equal(a.getState().effects.channels[0].volumeColumnSlide,undefined);
    }
  }
  return count;
}
function suite(r = renderer, va = voice) {
  const make = (o = {}, opts = {}) => r.createRenderer(moduleBytes(o),8000,opts);
  // Shared A/B/C/D digit, independently from D/K/L, and independent hosts.
  for (const first of [65,75,85,95]) for (let digit=0;digit<10;digit++) for (const second of [65,75,85,95]) {
    const p = make({speed:2,rows:[[slide(32,60,1)],[slide(first+digit)],[slide(second)],[cell(4,0)]]});
    const o = p.render(1280), v = o.events.map(t=>fg(t).volume);
    const d1 = first===65||first===85 ? digit : -digit, d2 = second===65||second===85 ? digit : -digit;
    assert.deepEqual(plain(v),[32,32,32+(first<85?d1:0),32+d1,32+d1+(second<85?d2:0),32+d1+d2,32+d1+d2,32+d1+d2]);
    assert.equal(p.getState().voice.effects.channels[0].volumeMemory,0);
  }
  // Tick-zero fine precedes D/K/L; on later ticks C/D precedes D/K/L.
  for (const command of [4,11,12]) for (const column of [74,84,94,104]) for (const parameter of [0x1f,0xf1,0xf0,0x0f,0x10,0x01]) {
    const fine = column<85, up = column===74||column===94;
    for (const initial of [0,1,7,32,57,63,64]) {
      const p=make({speed:5,rows:[[slide(initial,60,1)],[slide(column,null,null,command,parameter)]]});
      const o=p.render(1600);let expected=initial, volActive=true, effectActive=true;
      for(let t=0;t<5;t++) {
        if(fine?t===0:t>0&&volActive){const raw=expected+(up?9:-9);if(!fine&&(raw<0||raw>64))volActive=false;expected=Math.min(64,Math.max(0,raw));}
        const hi=parameter>>4,lo=parameter&15;let delta=0;
        if(hi&&lo){if(!t)delta=lo===15?hi:-lo;}
        else if(t||hi===15||lo===15)delta=hi||-lo;
        if(effectActive||command===11){const raw=expected+delta;if(!(hi&&lo)&&(raw<0||raw>64))effectActive=false;expected=Math.min(64,Math.max(0,raw));}
        assert.equal(fg(o.events[5+t]).volume,expected,`${command}/${column}/${parameter}/${initial}/${t}`);
      }
    }
  }
  // Primary D/K/L byte memory survives all four volume-slot families.
  for(const column of [74,84,94,104]) {
    const p=make({speed:2,rows:[[slide(32,60,1,4,0x20)],[slide(column)],[cell(4,0)]]}),o=p.render(960);
    const last=fg(o.events[3]).volume;assert.equal(fg(o.events[4]).volume,last);assert.equal(fg(o.events[5]).volume,Math.min(64,last+2));
    assert.equal(p.getState().voice.effects.channels[0].volumeMemory,0x20);
  }
  // Main G and a volume slide retain the foreground incarnation and target.
  for(const column of [74,84,94,104]) {
    const p=make({speed:3,rows:[[slide(32,60,1)],[slide(column,72,null,7,4)]]}),o=p.render(960);
    assert(o.events.every(t=>fg(t).id===1));assert.notEqual(fg(o.events[4]).effects.period,fg(o.events[3]).effects.period);
    const delta=column===74||column===94?9:-9;assert.equal(fg(o.events[5]).volume,32+delta*(column<85?1:2));
  }
  // L pitch continuation and ambiguous D byte history remain atomic refusers.
  for(const bad of [[12,0],[4,0x22],[11,0x22]]){
    const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(32,60,1,7,4))])]);const before=plain(a.getState());assert.throws(()=>a.advance([tick(1,0,[event(slide(74,null,null,...bad))])]),e=>e.code==='UNSUPPORTED');const after=plain(a.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Empty-host memory is retained; suppressed cells never write it.
  {const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});a.advance([tick(0,0,[event(slide(32,60,1))])]);a.advance([tick(1,0,[event(slide(88))])]);const copy=a.getState();copy.effects.channels[0].volumeColumnSlide.amount=99;assert.equal(fg(a.advance([tick(1,1)]).outputs[0]).volume,35);}
  for(const column of [74,84,94,104]) {
    const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});
    a.advance([tick(0,0,[event(slide(column))])]);
    const e=event(slide(66));e.applied=false;
    a.advance([tick(1,0,[e])]);a.advance([tick(2,0,[event(slide(32,60,1))])]);
    assert.equal(fg(a.advance([tick(3,0,[event(slide(65))])]).outputs[0]).volume,41);
  }
  // Fine/ordinary speed1, new note/instrument default, neutral continuation.
  for(const flags of [5,13,21,29])for(const speed of [1,2,6])for(const column of [74,84,94,104]) {
    const p=make({flags,speed,rows:[[slide(column,60,1)],[slide(null)],[slide(column,64,2)],[slide(null)]]});
    const o=p.render(speed*640),d=column===74||column===94?9:-9,fine=column<85;
    for(let row=0;row<4;row++)for(let t=0;t<speed;t++){
      const val=Math.min(64,Math.max(0,64+(fine?d:d*t)));
      const expected=row%2===0?val:Math.min(64,Math.max(0,64+d*(fine?1:speed-1)));
      assert.equal(fg(o.events[row*speed+t]).volume,expected);
    }
  }
  // SD0/1/2 dispatches complete fine init at due, C/D starts next tick.
  for(const delay of [0,1,2,15])for(const column of [74,84,94,104]) {
    const p=make({speed:4,rows:[[slide(32,60,1)],[slide(column,60,2,19,0xd0+delay)],[slide(65)]]}),o=p.render(1920),due=delay||1;
    let value=32;
    for(let t=0;t<4;t++){
      if(t===due)value=64;
      if((column<85&&t===due)||(column>=85&&t>due))value=Math.min(64,Math.max(0,value+(column===74||column===94?9:-9)));
      assert.equal(fg(o.events[4+t]).volume,value);
      assert.equal(fg(o.events[4+t]).id,t<due?1:2);
    }
    assert.equal(fg(o.events[8]).volume,Math.min(64,value+(due<4?9:0)));
  }
  // SC's due tick applies ordinary volume BEFORE retirement, preserves base.
  for(const column of [74,84,94,104])for(const cut of [0,1,2,3]){
    const p=make({speed:4,rows:[[slide(32,60,1)],[slide(column,null,null,19,0xc0+cut)],[slide(null,64)]]}),o=p.render(1920),due=cut||1;
    const delta=column===74||column===94?9:-9;
    const expected=Math.min(64,Math.max(0,32+delta*(column<85?1:due)));
    assert.equal(o.events[4+due].voices[0].volume,expected);assert.equal(fg(o.events[4+due]),undefined);
    assert.equal(fg(o.events[8]).volume,expected);
  }
  // Q arithmetic follows ordinary volume; fine init precedes tick0 Q.
  {const p=make({speed:3,rows:[[slide(32,60,1)],[slide(104,null,null,17,0x91)],[slide(74,null,null,17,0x91)]]});
    assert.deepEqual(plain(p.render(1440).events.map(t=>fg(t).volume)),[32,32,32,33,25,17,27,28,29]);}
  // S00 whole-byte recall, S6 extends later ticks; SE masks fine init and
  // never rearms an ordinary volume slide once its endpoint was exceeded.
  for(const column of [74,84,94,104]) {
    const p=make({speed:2,rows:[[slide(32,60,1)],[slide(column,null,null,19,0x61)],[slide(column,null,null,19,0),cell(19,0xe1,null,null,null,1)]]}),o=p.render(1760);
    const d=column===74||column===94?9:-9;let v=32,active=true;
    for(const t of o.events){if(t.row===0)continue;if(t.row>2)break;
      if(t.row===1&&t.tick===0)active=true;
      if(t.row===2&&t.tick===0&&t.rowCycle===0)active=true;
      const apply=column<85?t.tick===0&&t.rowCycle===0:t.tick>0&&active;
      if(apply){const raw=v+d;if(raw<0||raw>64)active=false;v=Math.min(64,Math.max(0,raw));}
      assert.equal(fg(t).volume,v);
    }
  }
  // Previous volume slides do not contaminate volume G memory or targets.
  {const p=make({speed:2,rows:[[slide(32,60,1)],[slide(88,null,null,19,0xe1)]]});assert.deepEqual(plain(p.render(960).events.map(t=>fg(t).volume)),[32,32,32,35,35,38]);}
  // On SE's next SD dispatch, the old ordinary slide steps the departing
  // foreground before allocation/defaults, never the freshly dispatched note.
  {const p=make({speed:3,nna:[1,1],rows:[[slide(32,60,1)],[slide(104,60,2,19,0xd1),cell(19,0xe1,null,null,null,1)]]});
    const o=p.render(1440);assert.deepEqual(plain(o.events.map(t=>fg(t).volume)),[32,32,32,32,64,55,55,64,55]);assert.equal(o.events[7].voices.find(v=>v.id===2).volume,46);}
  {const p=make({speed:2,rows:[[slide(32,60,1)],[slide(84)],[slide(195,72)],[slide(65)]]});const o=p.render(1280);assert(o.events.every(t=>fg(t).id===1));assert.equal(fg(o.events[7]).volume,32);assert.equal(p.getState().voice.effects.channels[0].portamentoMemory,4);}
  // NNA tails retain their captured base volume, independent gains and RNG.
  for(const nna of [1,2,3])for(const column of [74,84,94,104]){
    const common={speed:3,nna:[nna,nna],random:[17,13],swing:[57,57],rows:[[slide(32,60,1)],[slide(column,64,2)]]};
    const a=make(common),b=make({...common,rows:[[slide(32,60,1)],[slide(null,64,2)]]});
    const x=a.render(960),y=b.render(960);for(let t=3;t<6;t++)assert.deepEqual(plain(x.events[t].voices.find(v=>v.id===1)),plain(y.events[t].voices.find(v=>v.id===1)));
    assert.deepEqual(plain(a.getState().voice.rng),plain(b.getState().voice.rng));assert.deepEqual(plain(a.getState().voice.volumeSwingRng),plain(b.getState().voice.volumeSwingRng));
  }
  // Atomic refusal of unqualified combinations, before NNA/default/RNG.
  for(const command of [5,6,8,9,10,15,16,18,20,21,24,25,26]){
    const f=decode(moduleBytes()),a=va.createVoiceState(f.header,f.samples,{effects:true});const before=plain(a.getState());
    assert.throws(()=>a.advance([tick(0,0,[event(slide(74,60,1)),event(slide(94,60,1,command,1,1))])]),e=>e.code==='UNSUPPORTED');const after=plain(a.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // All literal PCM, both ramps, nearest and optional JS linear. Constant
  // samples make the expected signal independent of resampler internals.
  for(const ramp of [false,true])for(const resampler of ['nearest','linear'])for(const column of [74,84,94,104]){
    const p=make({speed:3,rows:[[slide(32,60,1)],[slide(column)],[slide(null)],[cell(3,0)]]},{ramp,interpolation:resampler}),o=p.render(1920);
    const d=column===74||column===94?9:-9,volumes=[32,32,32,32+(column<85?d:0),32+d,32+(column<85?d:2*d),32+(column<85?d:2*d),32+(column<85?d:2*d),32+(column<85?d:2*d),32+(column<85?d:2*d),32+(column<85?d:2*d),32+(column<85?d:2*d)];
    let lastL=0,lastR=0;
    for(let f=0;f<1920;f++){
      const t=Math.floor(f/160),at=f%160,v=volumes[t],targetL=.375*v/64,targetR=.125*v/64;
      const prior=volumes[Math.max(0,t-1)],oldL=t?.375*prior/64:0,oldR=t?.125*prior/64:0;
      const g=ramp?Math.min(1,(at+1)/8):1;
      lastL=Math.fround(oldL+(targetL-oldL)*g);lastR=Math.fround(oldR+(targetR-oldR)*g);
      assert.equal(o.pcm[f*2],lastL,`PCM ${column}/${ramp}/${f}`);assert.equal(o.pcm[f*2+1],lastR);
    }
  }
  // Saved frontiers with pending SD and live NNA, restart and stop/reset.
  for(const ramp of [false,true])for(const frontier of [1,801,959,960,961,1121]){
    const o={nna:[1,1],rows:[[slide(32,60,1)],[slide(84,64,2)],[slide(104,60,1,19,0xd1)],[slide(null)]]},a=make(o,{ramp}),b=make(o,{ramp});
    a.render(frontier);b.render(1);if(frontier>1)b.render(frontier-1);assert.deepEqual(plain(a.getState()),plain(b.getState()));assert.deepEqual(plain(a.render(512)),plain(b.render(512)));
    const fresh=make(o,{ramp});a.reset();fresh.reset();assert.deepEqual(plain(a.render(777)),plain(fresh.render(777)));a.stop();a.reset();fresh.stop();fresh.reset();assert.deepEqual(plain(a.render(777)),plain(fresh.render(777)));
  }
  return true;
}
function mutants(){
  const cases=[
    ['copy','...(c.volumeColumnSlide ? {volumeColumnSlide: {...c.volumeColumnSlide}} : {})',''],
    ['zero-literal','c.volumeColumnMemory = digit;','c.volumeColumnMemory = digit; else c.volumeColumnMemory = 0;'],
    ['shared-D','if (digit || c.volumeColumnMemory === undefined) c.volumeColumnMemory = digit;','if (digit || c.volumeColumnMemory === undefined) { c.volumeColumnMemory = digit; c.volumeMemory = digit; }'],
    ['fine-later','v && kind < 2','v && kind >= 2'],
    ['ordinary-tick0','} else if (!dueOnly && t.tick > 0) {','} else if (!dueOnly && t.tick >= 0) {'],
    ['clamp','v.volume = clamp(value, 0, 64); ownedChannels','v.volume = value; ownedChannels'],
    ['endpoint-disable','d.active = false;','d.active = true;'],
    ['direction','kind & 1 ? -1 : 1','kind & 1 ? 1 : -1'],
    ['memory-no-slave','if (digit || c.volumeColumnMemory === undefined)','if (current(e.channel) && (digit || c.volumeColumnMemory === undefined))'],
    ['SD-eager','if (!(e.command === 19 && e.parameter >> 4 === 13)) init(e);','init(e);'],
    ['SC-order','if (effects) effects.advanceVolumeColumns({...t, commands}, s.channels, s.voices);','', 'it-voice-state'],
  ];
  for(const [name,from,to,file='it-voice-effects']of cases){const b=browser({[file]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log('PASS '+cases.length+' meaningful volume-slide semantic mutants RED');
}
module.exports={moduleBytes,slide,sweep,suite,mutants};
if(require.main===module){console.log('PASS '+sweep()+' literal digit/base/tick cases');suite();suite(browser().renderer,browser().voice);mutants();console.log('PASS volume-column literal state/PCM/lifecycle/memory/order/UMD');}

function formatVectors(){
 const result=[],signed=require('./test-it-raw16-mono-6056.cjs'),stereo=require('./test-it-raw-stereo-6096.cjs'),unsigned=require('./test-it-unsigned-raw-6116.cjs'),delta=require('./test-it-raw-delta-6132.cjs'),endian=require('./test-it-raw-endian-6140.cjs'),byte=require('./test-it-raw-byte-delta-6164.cjs'),comp=require('./test-it-compressed-stereo-6104.cjs'),comp16=require('./test-it-compressed16-mono-6072.cjs'),raw8=require('./test-it-uncompressed-sample-6044.cjs');
 const rows=[[slide(32,60,1)],[slide(73)],[slide(98)],[cell(3,0)]];
 for(const bits of [8,16])for(const channels of [1,2]){
  const left=Array.from({length:128},(_,i)=>bits===8?(i*73)%256-128:(i*1073)%65536-32768),right=[...left].reverse(),samples=channels===1?[{pcm:left,loop:[0,128]},{pcm:left,loop:[0,128]}]:[{left,right,loop:[0,128]},{left:right,right:left,loop:[0,128]}];
  const first=result.length,o={rows,samples,speed:3,channelPan:16,c5:[8363,8363],literal16:bits===16};
  const b=channels===2?stereo.moduleBytes(o,bits):bits===16?signed.moduleBytes(o):raw8.moduleBytes(o);
  result.push({name:`signed${bits}x${channels}`,bytes:b,baseline:b});
  for(const [name,bytes]of [['unsigned',unsigned.moduleBytes(o,bits,channels)],['delta',delta.moduleBytes(o,bits,channels)]])result.push({name:`${name}${bits}x${channels}`,bytes,baseline:b});
  if(bits===16)for(const mode of [2,3]){endian.setMode(mode);result.push({name:`endian${mode}x${channels}`,bytes:endian.moduleBytes(o,bits,channels),baseline:b});}
  if(channels===2)for(const mode of [214,215])result.push({name:`compressed${mode}-${bits}x2`,bytes:comp.moduleBytes(o,bits,mode),baseline:b});
  if(channels===1&&bits===16)for(const [name,bytes]of [['byteDelta',byte.moduleBytes(o)],['compressed16',comp16.moduleBytes(o)]])result.push({name,bytes,baseline:b});
  for(let i=first;i<result.length;i++)result[i].literal={left,right,bits,channels};
 }
 return result;
}
function literalFormat(vector,ramp=false,loop=false) {
  const {left,right,bits,channels}=vector.literal,count=loop?4096:1920+(ramp?8:0),out=Buffer.alloc(count*4),unit=bits===16?32768:128;
  const volumes=[32,32,32,40,40,40,40,37,34,34,34,34];let cursor=0,last=[0,0],released=[0,0];
  for(let f=0;f<count;f++){
    const local=loop?f%1920:f;
    if(local>=1920){for(let c=0;c<2;c++)out.writeInt16LE(Math.trunc(Math.fround(last[c]*(7-(local-1920))/8)*16384),f*4+c*2);continue;}
    if(local===0){cursor=0;if(f)released=last.slice();}
    const tick=Math.floor(local/160),at=local%160,prior=tick?volumes[tick-1]:0,target=volumes[tick],g=ramp?Math.min(1,(at+1)/8):1;
    const vol=prior+(target-prior)*g,index=Math.min(127,Math.floor(cursor+.5));
    last=[left[index]/unit*vol/64*.75,(channels===2?right:left)[index]/unit*vol/64*.25];
    for(let c=0;c<2;c++){const tail=ramp&&f>=1920&&local<8?released[c]*(7-local)/8:0;out.writeInt16LE(Math.trunc(Math.fround(last[c]+tail)*16384),f*4+c*2);}
    cursor=(cursor+8363/8000)%128;
  }
  return out;
}
function formats(){for(const ramp of [false,true])for(const v of formatVectors()){
  const a=renderer.createRenderer(v.bytes,8000,{ramp}),b=renderer.createRenderer(v.baseline,8000,{ramp}),x=a.render(1920),y=b.render(1920);assert.deepEqual(x,y,v.name);assert.deepEqual(a.getState(),b.getState(),v.name);
  const pcm=Buffer.alloc(x.pcm.length*2);x.pcm.forEach((s,i)=>pcm.writeInt16LE(Math.trunc(s*16384),i*2));assert.deepEqual(pcm,literalFormat(v,ramp).subarray(0,1920*4),v.name+' ALL literal');
}console.log('PASS volume-column '+formatVectors().length+' formats ALL literal PCM OFF/ON');}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const a=fixture(module);
  function load(bytes,flags,t=a.e){const p=a.alloc(bytes.length);a.put(p,bytes);const h=a.call('BASS_MusicLoad',[1,p,0,0,bytes.length,flags,8000],t);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(bytes.length,0xcc));return h;}
  try {
    a.call('BASS_Init',[-1,8000,0,0,0]);
    for(let tid=1;tid<=16;tid++) {
      const t=a.thread(tid);assert.equal(a.call('GetCurrentThreadId',[],t),tid);
      for(const flags of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]) {
        const ramp=!!(flags&0x200),vector=formatVectors()[0],h=load(vector.bytes,flags,t),at=a.records.length;
        assert.equal(a.call('BASS_ChannelPlay',[h,1],t),1);const pcm=Buffer.concat(a.records.slice(at).map(r=>r.pcm));assert.deepEqual(pcm,literalFormat(vector,ramp,!!(flags&4)),`ALL literal tid${tid} flags${flags}`);
        assert.equal(a.call('BASS_ChannelStop',[h],t),1);const rec=a.music().records.get(h);assert.equal(rec.frame,0);a.call('BASS_MusicFree',[h],t);assert.equal(rec.bytes,null);
      }
    }
    for(const flags of [0,4,0x200,0x204,0x10000,0x10004,0x10200,0x10204]) {
      const ramp=!!(flags&0x200);
      for(const vector of formatVectors()) {
        const h=load(vector.bytes,flags),at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const pcm=Buffer.concat(a.records.slice(at).map(r=>r.pcm));assert.deepEqual(pcm,literalFormat(vector,ramp,!!(flags&4)),vector.name+' ALL submitted');
        const rn=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(rn).map(r=>r.pcm)),pcm);if(!(flags&4)){a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);const n=a.records.length;a.tick(1000);assert.equal(a.records.length,n);}else a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);
      }
      const vector=formatVectors()[0],path=a.alloc(64);a.put(path,Buffer.from('C:\\volume.it\0'));a.vfs.files.set('c:\\volume.it',{data:Buffer.from(vector.bytes),attrs:32});
      const fh=a.call('BASS_MusicLoad',[0,path,0,0,0,flags,8000]);assert.equal(fh>>>24,0xb3);a.vfs.files.get('c:\\volume.it').data.fill(0xcc);const at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literalFormat(vector,ramp,!!(flags&4)));a.call('BASS_MusicFree',[fh]);
      // Literal old NNA tail plus changing foreground, through C00 release.
      const nnaRaw=moduleBytes({nna:[1,1],rows:[[slide(32,60,1)],[slide(84,60,2)],[slide(104)],[cell(3,0)]]}),nh=load(nnaRaw,flags),ns=a.records.length;
      a.call('BASS_ChannelPlay',[nh,1]);const actual=Buffer.concat(a.records.slice(ns).map(r=>r.pcm)),count=flags&4?4096:1920+(ramp?8:0),expected=Buffer.alloc(count*4);let last=[0,0];
      const level=age=>age<0?0:age<640?55:age<800?46:37;
      for(let f=0;f<count;f++)for(let c=0;c<2;c++){
        const base=c?.125:.375;let value=0;
        if(!(flags&4)&&f>=1920)value=last[c]*(7-(f-1920))/8;
        else {
          for(let cycle=0;cycle<=Math.floor(f/1920);cycle++){
            const age=f-cycle*1920;value+=base*.5*(ramp?Math.min(1,(age+1)/8):1);
            const front=age-480;if(front<0)continue;const tick=Math.floor(front/160),at=front%160,prior=tick?level((tick-1)*160):0,target=level(tick*160),g=ramp?Math.min(1,(at+1)/8):1;
            value-=base*(prior+(target-prior)*g)/64;
          }
          last[c]=value;
        }
        expected.writeInt16LE(Math.trunc(Math.fround(value)*16384),f*4+c*2);
      }
      assert.deepEqual(actual,expected,'ALL literal oldNNAtail/foreground/C00');a.call('BASS_MusicFree',[nh]);
      // 4096-frame frontier has pending SD and two live NNA tails.
      const raw=moduleBytes({speed:9,nna:[1,1],rows:[[slide(32,60,1)],[slide(84,64,1)],[slide(104,60,2,19,0xdf),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]}),h=load(raw,flags);
      a.call('BASS_ChannelPlay',[h,1]);let st=player.inspect(a.music().records.get(h));assert(st.voice.delayedNotes.some(d=>!d.fired));assert(st.voice.voices.filter(v=>v&&!v.ended).length>=2);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),saved=a.ms,start=a.records.length;a.tick(400);const continuation=a.records.slice(start).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=saved;const again=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),continuation);assert.equal(registry.digests().audio,digest);
      st=player.inspect(a.music().records.get(h));assert(st.voice.voices.some(v=>v&&v.id===1&&!v.ended));a.call('BASS_ChannelStop',[h]);assert.equal(a.music().records.get(h).frame,0);const rec=a.music().records.get(h);a.call('BASS_MusicFree',[h]);assert.equal(rec.bytes,null);
    }
    a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
  } finally {a.close();}
  console.log('PASS checkedPE volume-column ALLliteral22formats/TIDs1..16/8flags/private-memory-file/restart/C00-tail-drain/pendingSD+liveNNA snapshot/stopfree');
}
Object.assign(module.exports,{formatVectors,literalFormat,formats,publicSuite});
if(require.main===module)formats();
function transportSweep() {
  const {createSequencer}=require('../lib/it-sequencer');let count=0;
  for(let column=65;column<=104;column++) {
    const ch=(column-65)%64,bytes=moduleBytes({rows:[[slide(column,60,1,null,null,ch)]]}),f=decode(bytes);
    for(let speed=1;speed<=255;speed++) {
      f.header.initialSpeed=speed;const a=createSequencer(f.header,f.patterns,{sampleRate:8000});
      const ticks=a.advance({maxTicks:speed+1}).events;assert.equal(ticks[0].commands[0].volume,column);assert.equal(ticks[0].commands[0].channel,ch);assert.equal(ticks[0].commands[0].applied,true);
      for(let t=0;t<speed;t++){assert.equal(ticks[t].tick,t);assert.equal(ticks[t].row,0);assert.equal(ticks[t].startFrame,t*160);if(t)assert.equal(ticks[t].commands.length,0);count++;}assert.equal(ticks[speed].row,1);
    }
  }
  console.log('PASS volume-column decoder/transport '+count+' actual ticks, speed1..255');return count;
}
module.exports.transportSweep=transportSweep;
if(require.main===module)transportSweep();
