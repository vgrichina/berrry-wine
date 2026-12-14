'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {moduleBytes: base, cell} = require('./test-it-portamento');
const api = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
// Authored whole modules: encode signed8 deltas as literal nine-bit IT214
// tokens. No reference output, mocked states or retained media is an input.
function moduleBytes(options = {}) {
  const raw = base({...options, c5: options.c5 || [8000,8000]}), header = require('../lib/it-instrument-decoder').loadITInstrumentTable(raw);
  const out = Buffer.from(raw.subarray(0, raw.length - 128)), blocks = [];
  let at = out.length;
  for (let j = 0; j < 2; j++) {
    const s = header.sampleOffsets[j], spec = options.samples?.[j] || {};
    const wave = spec.pcm || Array.from({length:64},(_,i)=>i<16?64:i<32?-64:0);
    const bits = [];
    for (let start=0; start<wave.length; start+=32768) {
      const count = Math.min(32768,wave.length-start), payload = Buffer.alloc(Math.ceil(count*9/8));
      let prev = 0;
      for (let i=0;i<count;i++) {
        const n = wave[start+i], delta = (n-prev)&255; prev=n;
        for (let bit=0;bit<9;bit++) if (delta & 1<<bit) payload[(i*9+bit)>>3] |= 1<<((i*9+bit)&7);
      }
      const len = Buffer.alloc(2);len.writeUInt16LE(payload.length);bits.push(len,payload);
    }
    const data = Buffer.concat(bits), loop = spec.loop === undefined ? [0,wave.length] : spec.loop;
    const sustain = spec.sustain;
    out[s+18] = 9 | (loop?16:0) | (loop?.[2]?64:0) | (sustain?32:0) | (sustain?.[2]?128:0);
    out.writeUInt32LE(wave.length,s+48);out.writeUInt32LE(at,s+72);
    for (const [offset,value] of [[52,loop?.[0]||0],[56,loop?.[1]||0],[64,sustain?.[0]||0],[68,sustain?.[1]||0]]) out.writeUInt32LE(value,s+offset);
    if (spec.volume!==undefined) out[s+19]=spec.volume;
    if (spec.pan!==undefined) out[s+47]=spec.pan;
    if (spec.globalVolume!==undefined) out[s+17]=spec.globalVolume;
    blocks.push(data);at+=data.length;
  }
  if (options.globalVolume!==undefined) out[48]=options.globalVolume;
  if (options.mixVolume!==undefined) out[49]=options.mixVolume;
  if (options.separation!==undefined) out[52]=options.separation;
  if (options.channelPan!==undefined) out[64]=options.channelPan;
  if (options.channelVolume!==undefined) out[128]=options.channelVolume;
  for (const [ins,kind,points,flags=1,loop=[0,0],sus=[0,0]] of options.envelopes || []) {
    const p = header.instrumentOffsets[ins-1]+{volume:304,pan:386,pitch:468}[kind];
    out.fill(0,p,p+82);out.set([flags,points.length,...loop,...sus],p);
    points.forEach(([tick,value],i)=>{out[p+6+3*i]=value&255;out.writeUInt16LE(tick,p+7+3*i);});
  }
  for (const [ins,fade] of options.fadeouts || []) out.writeUInt16LE(fade,header.instrumentOffsets[ins-1]+20);
  return Buffer.concat([out,...blocks]);
}
const active = p => p.getState().voice?.voices.filter(v=>v&&!v.ended) || [];
function browser(changes = {}) {
  const c={Uint8Array,Int8Array,Float32Array,DataView,SharedArrayBuffer};
  for(const name of ['it-instrument-decoder','it-pattern-decoder','it-sample-decoder','it-sequencer','it-voice-effects','it-voice-state','it-pcm-mixer','it-renderer']) {
    let text=fs.readFileSync(require.resolve('../lib/'+name),'utf8');
    if(changes[name]){const [from,to]=changes[name];assert.ok(text.includes(from),name+' mutation anchor');text=text.replace(from,to);}
    vm.runInNewContext(text,c);
  }
  return {renderer:c.ITRenderer,voice:c.ITVoiceState};
}
function suite(r = api, vapi = require('../lib/it-voice-state')) {
  const make=(o={},limits={})=>r.createRenderer(moduleBytes(o),8000,limits);
  const bad=(f,code)=>assert.throws(f,e=>!code||e.code===code);
  let p=make({speed:1,rows:[[cell(null,null,60,1,64)]],samples:[{pcm:[64,-64,0,0],loop:null}]},{maxVoices:1});
  let out=p.render(160);
  assert.deepEqual(Array.from(out.pcm.slice(0,12)),[.25,.25,-.25,-.25,0,0,0,0,0,0,0,0]);
  assert.deepEqual(plain(out.ended),[{id:1,reason:'sample-end',frame:4,epoch:1,slot:0,sample:1}]);
  assert.equal(active(p).length,0);assert.equal(p.getState().voice.voices[0].sampleEndFrame,4);
  const age=p.getState().voice.voices[0].age;
  p.render(160);assert.equal(p.getState().voice.voices[0].age,age);
  // End mid-tick, D/H/G without a live foreground, then a new note reuses the
  // ONLY slot. Ended voices must not get effects or become portamento targets.
  for(const effect of [[4,2],[8,0x48],[7,4]]) {
    p=make({speed:1,rows:[[cell(null,null,60,1)],[cell(...effect)],[cell(7,4,60,1)]],
      samples:[{pcm:[64,-64,0,0],loop:null}]},{maxVoices:1});
    const a=p.render(480);assert.deepEqual(plain(a.events.map(t=>t.voices.filter(v=>!v.ended).map(v=>v.id))),[[1],[],[2]]);
    assert.deepEqual(plain(a.ended.map(e=>[e.id,e.frame])),[[1,4],[2,324]]);
    assert.equal(p.getState().voice.channels[0].foreground,null);
  }
  // Ordinary notes retrigger. G/L and volume G preserve sample incarnation,
  // cursor and age, while changing pitch on the following tick.
  p=make({speed:2,rows:[[cell(null,null,60,1,64)],[cell(7,4,72)],[cell(12,2,70)],[cell(null,null,67,null,195)]]});
  out=p.render(1280);assert.ok(out.events.every(t=>t.voices.filter(v=>!v.ended).length===1));
  assert.ok(out.events.every(t=>t.voices[0].id===1));
  assert.equal(out.events[3].voices[0].effects.period,out.events[0].voices[0].effects.period-4);
  assert.equal(out.events[5].voices[0].volume,62);
  assert.equal(active(p)[0].age,8);
  p=make({speed:1,rows:[[cell(null,null,60,1)],[cell(null,null,60)]]});out=p.render(320);
  assert.deepEqual(plain(out.events.map(t=>t.voices.find(v=>!v.ended).id)),[1,2]);
  // NNA tails use serial identity independently from reused foreground slots.
  // Non-looped old sample ends AFTER new sample begins. Its end cannot kill it.
  p=make({speed:1,nna:[1,0],rows:[[cell(null,null,60,1)],[cell(null,null,60,2)],[cell(null,null,60,2)]],
    samples:[{pcm:Array.from({length:240},(_,i)=>i%4===0?64:i%4===1?-64:0),loop:null}]},{maxVoices:2});
  out=p.render(480);assert.equal(out.events[1].voices.filter(v=>!v.ended).length,2);
  assert.ok(out.ended.some(e=>e.id===1&&e.frame===240));assert.equal(active(p)[0].id,3);
  assert.equal(active(p)[0].sample,2);assert.equal(active(p)[0].slot,0);
  // Silent foregrounds retain their channel memory, but once displaced by
  // NNA continue, zero mixed-volume backgrounds must relinquish their slot.
  for (const samples of [[],[{globalVolume:0}], [{globalVolume:1}]]) {
    p=make({speed:1,nna:[1,0],rows:[[cell(null,null,60,1,1)],[cell(null,null,60,2,64)]],samples});
    out=p.render(320);assert.equal(active(p).length,samples.length?1:2);
    if(samples.length)assert.equal(p.getState().voice.voices[0].endReason,'silent-background');
  }
  // All NNA policies and bounded exhaustion go through the real sample mixer.
  for(const nna of [0,1,2,3]) {
    p=make({speed:1,nna:[nna,0],rows:[[cell(null,null,60,1)],[cell(null,null,60,2)]],fadeouts:[[1,128]]});
    out=p.render(320);const tail=out.events[1].voices.find(v=>v.id===1);
    assert.equal(!!tail&&!tail.ended,nna!==0);
    if(nna===2)assert.equal(tail.sampleReleased,false);
    if(nna===3)assert.equal(tail.fade,57344);
  }
  p=make({speed:1,nna:[1,0],rows:[[cell(null,null,60,1)],[cell(null,null,60,2)]]},{maxVoices:1});
  bad(()=>p.render(320),'LIMIT');assert.equal(p.getState().status,'error');bad(()=>p.render(1),'STATE');
  // Sustain ping-pong release exits into the normal forward loop, or physical
  // end. It never resets the old cursor. Zero final samples avoid click tails.
  for(const loop of [null,[1,5],[1,5,true]]) {
    p=make({speed:1,rows:[[cell(null,null,60,1,64)],[cell(null,null,255)]],
      samples:[{pcm:[16,32,48,64,80,0],loop,sustain:[2,4,true]}]});
    p.render(160);const before=p.getState().mixer.voices[0].cursor;assert.ok(before>=2&&before<=4);
    out=p.render(160);assert.equal(out.events[0].voices[0].sampleReleased,true);
    if(!loop){assert.equal(active(p).length,0);assert.ok(out.ended.some(e=>e.reason==='sample-end'));}
    else {assert.equal(active(p).length,1);assert.equal(p.getState().mixer.voices[0].released,true);}
  }
  // Instrument keyboard map, independent C5, real pan/pitch/volume envelopes,
  // effects and all gain stages affect the actual output rather than labels.
  const mapped={maps:[[1,60,72,2]],c5:[8000,4000],speed:1,rows:[[cell(null,null,60,1,64)]]};
  p=make(mapped);p.render(1);assert.equal(active(p)[0].sample,2);assert.equal(p.getState().mixer.voices[0].step,1.0001514500105975); // pinned C5=4000, mapped C6, rate8000
  p=make({speed:1,rows:[[cell(5,4,60,1,64)],[cell(8,0x48)],[cell(6,4)]],
    envelopes:[[1,'pan',[[0,-16],[4,16]]],[1,'volume',[[0,64],[4,32]]],[1,'pitch',[[0,0],[4,4]]]]});
  out=p.render(480);assert.equal(out.pcm[0],.375);assert.equal(out.pcm[1],.125);
  assert.ok(p.getState().mixer.voices[0].step!==1);assert.equal(out.events[2].voices[0].envelopes.pitch.value,100);
  p=make({rows:[[cell(null,null,60,1,64)]],globalVolume:64,channelVolume:32,mixVolume:24,
    samples:[{globalVolume:32}],secondVolume:64,channelPan:0});
  out=p.render(1);assert.equal(out.pcm[0],1/32);assert.equal(out.pcm[1],0);
  p=make({rows:[[cell(null,null,60,1,64)]],channelPan:0,separation:0});assert.deepEqual(Array.from(p.render(1).pcm),[.25,.25]);
  p=make({speed:1,channelPan:100,rows:[[cell(null,null,60,1,64)],[cell(null,null,null,null,128)]],samples:[{pcm:[64,-64]}]});
  assert.deepEqual(Array.from(p.render(1).pcm),[.25,-.25]);p.render(159);
  assert.deepEqual(Array.from(p.render(1).pcm),[.5,0]);assert.equal(active(p)[0].surround,false);
  p=make({speed:1,channelPan:100,rows:[[cell(null,null,60,1,64)]],samples:[{pan:128|16}]});
  assert.deepEqual(Array.from(p.render(1).pcm),[.375,.125]);assert.equal(active(p)[0].surround,false);
  p=make({speed:1,rows:[[cell(null,null,60,1,192)],[cell(7,4,72)]],samples:[{pan:128|16}]});
  p.render(160);p.render(1);assert.equal(active(p)[0].pan256,255);
  // A logical envelope end retains ownership, but a keyed G starts afresh.
  p=make({speed:1,rows:[[cell(null,null,60,1)],[cell()],[cell(7,4,72)]],envelopes:[[1,'volume',[[0,64],[1,0]]]]});
  p.render(320);assert.equal(active(p)[0].noteEnded,true);p.render(1);assert.equal(active(p)[0].id,2);assert.equal(active(p)[0].mappedNote,72);assert.equal(active(p)[0].envelopes.volume.position,0);
  // Tick timing/loops/tempo/partial requests: byte-for-byte PCM and complete
  // event/end sequence equality for arbitrary partitions, including zeros.
  const song={speed:2,rows:[[cell(null,null,60,1,64),cell(19,0xb0,null,null,null,1)],
    [cell(20,127)],[cell(19,0xb1)],[cell(7,5,72)],[cell(12,2)],[cell(null,null,62,1)]]};
  const bytes=moduleBytes(song),one=r.createRenderer(bytes,8000),parts=r.createRenderer(bytes,8000);
  const whole=one.render(3000),audio=[],events=[],ends=[];
  for(const n of [0,1,159,1,311,0,53,475,2000]) {const o=parts.render(n);audio.push(...o.pcm);events.push(...o.events);ends.push(...o.ended);}
  assert.deepEqual(audio,Array.from(whole.pcm));assert.deepEqual(plain(events),plain(whole.events));assert.deepEqual(plain(ends),plain(whole.ended));
  assert.deepEqual(plain(parts.getState()),plain(one.getState()));
  assert.deepEqual(plain(whole.events.filter(e=>e.rowStart).slice(0,8).map(e=>e.row)),[0,1,2,0,1,2,3,4]);
  assert.equal(whole.events[2].frames,157);
  // Reset, stop, dispose, input/output aliasing and independent players.
  const original=Buffer.from(bytes),a=r.createRenderer(bytes,8000),b=r.createRenderer(bytes,8000);
  bytes.fill(0);assert.deepEqual(Array.from(a.render(43).pcm),Array.from(b.render(43).pcm));
  a.reset();const fresh=r.createRenderer(original,8000);assert.deepEqual(Array.from(a.render(600).pcm),Array.from(fresh.render(600).pcm));
  const state=a.getState();state.voice.voices[0].volume=0;state.mixer.voices[0].cursor=9999;
  assert.notEqual(active(a)[0].volume,0);assert.notEqual(a.getState().mixer.voices[0].cursor,9999);
  a.stop();assert.equal(a.getState().voice,null);assert.equal(a.getState().mixer,null);bad(()=>a.render(1),'STATE');
  a.reset();assert.deepEqual(Array.from(a.render(43).pcm),Array.from(r.createRenderer(original,8000).render(43).pcm));
  a.dispose();assert.equal(a.getState().status,'disposed');bad(()=>a.reset(),'DISPOSED');a.dispose();
  // Match epoch, serial, slot AND sample. Reset reuses serial1/slot0; an old
  // end must still fail. Tests use actual whole-module decoded tick/voice state.
  const h=require('../lib/it-instrument-decoder').loadITInstrumentTable(original),
    s=require('../lib/it-sample-decoder').loadITSampleTable(original),
    table=require('../lib/it-pattern-decoder').loadITPatternTable(original),
    seq=require('../lib/it-sequencer').createSequencer(h,table),core=vapi.createVoiceState(h,s,{effects:true});
  const t=seq.advance({maxTicks:1}).events;core.advance(t);
  const end={epoch:core.getState().epoch,id:1,slot:0,sample:1,frame:4,cursor:4};
  for(const corrupt of [{id:2},{sample:2},{epoch:0}])assert.equal(core.retireSampleEnd({...end,...corrupt}),false);
  core.reset();core.advance(t);assert.equal(core.retireSampleEnd(end),false);
  assert.equal(core.retireSampleEnd({...end,epoch:core.getState().epoch}),true);
  // End orders and explicit backward B repeat policy, with bounded repeats.
  for(const explicit of [false,true]) {
    const rows=[[cell(null,null,60,1)]];if(explicit)rows[1]=[cell(2,0)];
    for(const repeat of [0,1]) {
      p=make({speed:1,rows},{repeat});let e=0,music=0;
      for(let i=0;i<30&&p.getState().status==='running';i++){const o=p.render(1000);e+=o.events.length;music+=o.musicFrames;}
      assert.equal(p.getState().status,'ended');assert.equal(e,(explicit?2:64)*(repeat+1));
      assert.equal(music,e*160);assert.ok(p.render(3).pcm.every(x=>x===0));
    }
  }
  // Malformed data/caps fail before large allocation. Unsupported mandatory
  // effects keep exact context, poison the player and release all engines.
  for(const options of [{maxInputBytes:0},{maxDecodedBytes:2}])bad(()=>make({},options),'LIMIT');
  for(const options of [{maxVoices:0},{maxTicks:0},{maxTicksPerCall:0},{maxWork:0}]) {
    p=make({rows:[[cell(null,null,60,1)]]},options);bad(()=>p.render(1),'LIMIT');
  }
  p=make({}, {maxFrames:1,maxTotalFrames:1});bad(()=>p.render(2),'INVALID');p.render(1);bad(()=>p.render(1),'LIMIT');
  for(const n of [-1,NaN,Infinity,1.5])bad(()=>make().render(n),'INVALID');
  for(const [k,hi] of Object.entries(r.LIMITS))bad(()=>make({},{[k]:hi+1}),'INVALID');
  bad(()=>make({},{interpolation:'linear'}),'UNSUPPORTED');bad(()=>r.createRenderer(new Uint8Array(0),8000));
  bad(()=>r.createRenderer(new Uint8Array(new SharedArrayBuffer(200)),8000),'UNSUPPORTED');
  for(const extra of [cell(26,1,60,1),cell(19,0xc1,60,1),cell(null,null,60,1,203),cell(26,2,60,1)]) {
    p=make({rows:[[extra]]});assert.throws(()=>p.render(1),e=>e.code==='UNSUPPORTED'&&e.context.order===0&&e.context.row===0&&e.context.channel===0);
    assert.equal(p.getState().voice,null);bad(()=>p.render(1),'STATE');
  }
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);
  const mutants=[
    ['end retirement','it-renderer','core.retireSampleEnd({...b,','false && core.retireSampleEnd({...b,'],
    ['sample identity','it-voice-state','v.sample !== event.sample','false'],
    ['end serial','it-voice-state','v.id !== event.id','false'],
    ['end epoch','it-voice-state','event.epoch !== epoch','false'],
    ['dead effects','it-voice-state',"end(v, 'sample-end');","v.ended = false;"],
    ['pitch adaptation','it-renderer','itMixPeriod: v.effects.mixPeriod','itMixPeriod: 428'],
    ['pan adaptation','it-renderer','(v.pan256 - 128)','(128 - v.pan256)'],
    ['chunk cursor','it-pcm-mixer','v.cursor += v.direction * v.step;','v.cursor = v.step;'],
    ['tick scheduler','it-renderer','remaining -= n','remaining = 0'],
    ['transport','it-sequencer','Math.floor(sampleRate * 5 / (2 * s.tempo))','160'],
    ['NNA lifetime','it-voice-state','prev.foreground = false;','prev.foreground = false; prev.ended = true;']
    ,['silent NNA','it-voice-state',"end(v, 'silent-background');",'v.ended = false;']
  ];
  for(const [name,file,from,to] of mutants){const m=browser({[file]:[from,to]});assert.throws(()=>suite(m.renderer,m.voice),undefined,name+' must be RED');}
  console.log('PASS streaming whole-module PCM, tick/chunk/lifetime/epoch/NNA/effects/limits/UMD; '+mutants.length+' mutants RED');
}
if(require.main===module)main();
module.exports={moduleBytes,cell,suite,browser};
