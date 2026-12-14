'use strict';
const assert=require('node:assert/strict');
const {moduleBytes:base}=require('./test-it-pan-commands-5984.cjs');
const {cell,browser}=require('./test-it-renderer');
const renderer=require('../lib/it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x));
const key=(n=60,i=1,ch=0,v=64)=>cell(null,null,n,i,v,ch);
const wave=(length=1024)=>Array.from({length},(_,i)=>i===0?64:i===256?32:i===512?-64:i===65280?96:(i%31)-15);
function moduleBytes(o={}) {return base({speed:1,rows:[[cell(15,1,60,1,64)]],samples:[{pcm:wave(),loop:null}],...o});}
const fg=t=>t.voices.find(v=>v.foreground&&!v.ended&&v.channel===0);
function matrix(api=require('../lib/it-voice-effects')) {
  let count=0;
  for(const flags of [5,13,21,29,37,45,53,61])for(const end of [1,255,256,257,511,512,513,65280,65281,65536])for(let memory=0;memory<256;memory++) {
    const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({foreground:null}));
    const row=(ch,p)=>e.advance({rowStart:true,tick:0,commands:[{channel:ch,applied:true,volume:null,command:15,parameter:p,note:null}]},cs,[]);
    row(0,memory);
    for(const [ch,p] of [[0,0],[0,1],[0,255],[1,0],[1,2]]) {
      const raw=(p||(ch===0?memory:0))*256,expected=raw<end?raw:(flags&16)?end-1:0;
      assert.equal(e.sampleOffset(ch,p,end),expected);count++;
    }
    assert.equal(e.getState().channels[0].sampleOffsetMemory,memory);
    assert(!('sampleOffsetMemory' in e.getState().channels[1]));
    assert.equal(e.getState().sampleVibratoRng.draws,0);
  }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o){const f=decode(moduleBytes(o));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  // Literal first markers, unit256, O00 without prior memory and OFF.
  for(const [p,offset,first] of [[0,0,.25],[1,256,.125],[2,512,-.25],[255,65280,.375]]) {
    const r=make({rows:[[cell(15,p,60,1,64)]],samples:[{pcm:wave(65536),loop:null}]});
    assert.equal(r.render(0).events.length,0);const out=r.render(1),v=fg(out.events[0]),m=r.getState().mixer.voices.find(Boolean);
    assert.equal(v.sampleOffset,offset);assert.deepEqual(Array.from(out.pcm),[first,first]);
    assert.equal(m.cursor,offset+1.0001514500105975);assert.equal(m.direction,1);
    assert.equal(m.step,1.0001514500105975);assert.equal(v.effects.tuning128,-98);
    assert.equal(r.getState().voice.rng.draws,0);assert.equal(r.getState().voice.volumeSwingRng.draws,0);
  }
  const off=make({rows:[[key()]]});assert.deepEqual(Array.from(off.render(1).pcm),[.25,.25]);assert(!('sampleOffset' in off.getState().voice.voices[0]));
  // Primary active endpoint bound (not byte length or modulo wrapping).
  for(const flags of [5,13,21,29,37,45,53,61])for(const length of [1,255,256,257,511,512,513])for(const p of [0,1,2,255]) {
    const raw=p*256,expected=raw<length?raw:(flags&16)?length-1:0;
    const r=make({flags,rows:[[cell(15,p,60,1,64)]],samples:[{pcm:wave(length),loop:null}]});const out=r.render(1);
    assert.equal(fg(out.events[0]).sampleOffset,expected);assert.equal(out.pcm[0],wave(length)[expected]/256);
    if(expected===length-1)assert.equal(out.ended[0].frame,1);
  }
  for(const flags of [5,21])for(const loop of [[200,512],[200,512,true]])for(const sustain of [undefined,[300,768],[300,768,true]])for(const p of [0,1,2,3,255]) {
    const end=sustain?768:512,offset=p*256<end?p*256:flags&16?end-1:0;
    const r=make({flags,rows:[[cell(15,p,60,1,64)]],samples:[{pcm:wave(),loop,sustain}]}),o=r.render(1);
    assert.equal(fg(o.events[0]).sampleOffset,offset);assert.equal(o.pcm[0],wave()[offset]/256);
    assert.equal(r.getState().mixer.voices.find(Boolean).direction,(loop[2]&&!sustain&&offset===511)||(sustain?.[2]&&offset===767)?-1:1);
  }
  // Independent three-frame loop phase/direction literals, starting at256.
  // Existing C5 quantization is retained: rate is 1.0001514500105975.
  for(const [loop,expected,direction] of [
    [[250,257],252.0004543500318,1],
    [[250,257,true],253.9995456499682,-1]
  ]) {
    const r=make({rows:[[cell(15,1,60,1,64)]],samples:[{pcm:wave(),loop}]});r.render(3);
    const m=r.getState().mixer.voices.find(Boolean);assert(Math.abs(m.cursor-expected)<1e-12);assert.equal(m.direction,direction);
  }
  {const r=make({speed:3,rows:[[cell(15,1,60,1,64)]],samples:[{pcm:wave(),loop:null}]});r.render(321);let cursor=256;for(let i=0;i<321;i++)cursor+=1.0001514500105975;assert.equal(r.getState().mixer.voices.find(Boolean).cursor,cursor);}
  // Memory is channel-local even without a voice; ordinary notes without O
  // start at zero. Explicit/new instruments and mapped pitches do not scale it.
  let r=make({rows:[[cell(15,2),cell(15,1,null,null,null,1)],[cell(15,0,60,1,64),cell(15,0,60,1,64,1)],[key()],[cell(15,0,60,2,64)]],samples:[{pcm:wave(),loop:null},{pcm:wave(),loop:null}]});
  let out=r.render(481);assert.equal(out.events[0].voices.length,0);assert.equal(fg(out.events[1]).sampleOffset,512);
  assert.equal(out.events[1].voices.find(v=>v.channel===1).sampleOffset,256);assert(!('sampleOffset' in fg(out.events[2])));
  assert.equal(fg(out.events[3]).sampleOffset,512);assert.equal(fg(out.events[3]).sample,2);
  for(const c5 of [4000,8000,13842,49384]) {
    r=make({c5:[c5,c5],maps:[[1,60,72,2]],samples:[{pcm:wave(),loop:null},{pcm:wave(),loop:null}]});out=r.render(1);
    assert.equal(fg(out.events[0]).sampleOffset,256);assert.equal(fg(out.events[0]).mappedNote,72);assert.equal(out.pcm[0],.125);
    const m=r.getState().mixer.voices.find(Boolean);assert.equal(m.cursor,256+m.step);assert.equal(m.step,428*8363/8000/fg(out.events[0]).effects.mixPeriod);
  }
  // Resolve the NEW instrument/map's endpoint, never the old sample's bound.
  for(const flags of [5,21])for(const mapped of [false,true]) {
    const o={flags,maps:mapped?[[1,61,72,2]]:[],rows:[[key()],[cell(15,2,mapped?61:60,mapped?1:2,64)]],samples:[{pcm:wave(),loop:null},{pcm:wave(257),loop:null}]};
    const r=make(o),out=r.render(161),v=fg(out.events[1]);assert.equal(v.sample,2);assert.equal(v.sampleOffset,flags&16?256:0);assert.equal(out.pcm[320],flags&16?.125:.25);
  }
  {const o={rows:[[cell(15,1,60,1,64)],[cell(7,4,72)],[key()]],samples:[{pcm:wave(4096),loop:null}]},r=make(o);const out=r.render(321);
    assert.equal(fg(out.events[1]).id,1);assert.equal(fg(out.events[1]).sampleOffset,256);assert.equal(fg(out.events[1]).age,2);assert.equal(fg(out.events[2]).id,2);assert(!('sampleOffset' in fg(out.events[2])));assert.equal(r.getState().voice.effects.channels[0].sampleOffsetMemory,1);assert.equal(out.pcm[640],.25);
  }
  // Note-less commands never rewind a live/released/silent foreground, nor
  // any disowned NNA cursor. Actual new voice only, including reuse after end.
  for(const nna of [0,1,2,3]) {
    const o={nna:[nna,0],random:[13,0],swing:[50,0],vibrato:[[1,64,64,3]],rows:[[key()],[cell(15,2)],[cell(15,1,60,1,64)],[cell(15,0,255)],[cell(15,2)]]};
    const a=make(o),b=make({...o,rows:[[key()],[cell()],[key()],[cell(null,null,255)],[cell()]]});
    a.render(320);b.render(320);assert.deepEqual(plain(a.getState().mixer),plain(b.getState().mixer));
    a.render(1);b.render(1);let x=a.getState(),y=b.getState();const old=x.mixer.voices.find(v=>v&&v.id===1),oldB=y.mixer.voices.find(v=>v&&v.id===1);
    if(nna){assert.deepEqual(plain(old),plain(oldB));assert(!("sampleOffset" in x.voice.voices.find(v=>v&&v.id===1)));}
    assert.equal(x.voice.voices.find(v=>v&&v.id===2).sampleOffset,256);
    assert.equal(x.mixer.voices.find(v=>v&&v.id===2).cursor,256+y.mixer.voices.find(v=>v&&v.id===2).cursor);
    a.render(479);b.render(479);x=a.getState().voice;y=b.getState().voice;
    assert.deepEqual(plain(x.rng),plain(y.rng));assert.deepEqual(plain(x.volumeSwingRng),plain(y.volumeSwingRng));assert.deepEqual(plain(x.effects.sampleVibratoRng),plain(y.effects.sampleVibratoRng));
    assert.equal(x.voices.find(v=>v&&v.id===2).sampleOffset,256);
  }
  r=make({rows:[[cell(15,1,60,1,64)],[cell(15,2)],[cell(15,0,60,1,64)]],samples:[{pcm:wave(257),loop:null}]},{maxVoices:1});out=r.render(321);
  assert.deepEqual(plain(out.ended.map(e=>[e.id,e.frame])),[[1,1]]);assert.equal(fg(out.events[2]).id,2);assert.equal(fg(out.events[2]).sampleOffset,0);assert.equal(out.pcm[640],.25);
  // Release from a bidirectional sustain uses the existing normal-loop
  // normalization, including direction and fractional phase. No O reapply.
  for(const normal of [null,[100,320],[100,320,true]]) {
    const o={rows:[[cell(15,2,60,1,64)],[cell(15,0,255)]],samples:[{pcm:wave(),loop:normal,sustain:[500,520,true]}]};
    const a=make(o),b=make({...o,rows:[[cell(15,2,60,1,64)],[cell(null,null,255)]]});a.render(160);b.render(160);
    assert.deepEqual(plain(a.getState().mixer),plain(b.getState().mixer));
    assert.deepEqual(Array.from(a.render(161).pcm),Array.from(b.render(161).pcm));assert.deepEqual(plain(a.getState().mixer),plain(b.getState().mixer));
  }
  // Exact negative-state checks: O+G, S33/S92, instrument-only/special+instrument,
  // Q retrigger, and prior G/DCT/PPS/RV boundaries are not blanket relaxed.
  for(const random of [false,true])for(const next of [cell(15,1,72,1,195),cell(15,0,null,null,193),cell(15,1,null,2),cell(15,1,255,2),cell(19,0x33),cell(19,0x92),cell(17,1)]) {
    const {p,s}=voice({...(random?{random:[13,0],swing:[50,0]}:{}),rows:[[key()],[next]]});p.advance(s.advance({maxTicks:1}).events);const before=plain(p.getState());
    assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const o of [{pps:[8,0]},{swing:[50,0]},{dct:[1,0],nna:[1,0]}]) {
    const {p,s}=voice({...o,rows:[[cell(15,1,60,1,64)],[cell(7,4,72)]]});p.advance(s.advance({maxTicks:1}).events);const before=plain(p.getState());
    assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Validate unsupported O combinations across the entire row before even
  // a lower channel may allocate/draw/change instrument or command memory.
  for(const bad of [cell(15,1,null,2,null,1),cell(15,1,72,1,195,1),cell(19,0xa1,72,1,195,1)]) {
    const {p,s}=voice({random:[13,0],swing:[50,0],rows:[[cell(15,2,60,1,64),bad]]});const before=plain(p.getState());
    assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Logically silent/released old foregrounds cannot receive a new note's
  // offset. Actual physical ends retain per-incarnation identity and age.
  for(const previous of [key(60,1,0,0),cell(null,null,60,1,64)]) {
    const r=make({nna:[1,0],rows:[[previous],[cell(null,null,255)],[cell(15,1,60,1,64)]]});r.render(321);const st=r.getState();
    const current=st.voice.voices.find(v=>v&&v.id===2);assert.equal(current.sampleOffset,256);assert.equal(current.sampleReleased,false);
    const old=st.voice.voices.find(v=>v&&v.id===1);assert(!('sampleOffset' in old));assert.equal(current.age,1);
  }
  for(const parameter of [-1,256,1.5,NaN]){const {p,s}=voice({});const t=s.advance({maxTicks:1}).events;t[0].commands[0].parameter=parameter;const before=plain(p.getState());assert.throws(()=>p.advance(t),e=>e.code==='INVALID');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);}
  for(const bits of [14,4,6]){const b=moduleBytes(),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b);b[h.sampleOffsets[0]+18]|=bits;b[h.sampleOffsets[0]+46]=0;assert.throws(()=>api.createRenderer(b,8000),e=>e.code==='UNSUPPORTED');}
  {const {p,s}=voice({});const t=s.advance({maxTicks:1}).events,before=plain(p.getState());assert.equal(p.advance(t,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);t[0].commands[0].applied=false;p.advance(t);assert(!('sampleOffsetMemory' in p.getState().effects.channels[0]));assert.equal(p.getState().voices.filter(Boolean).length,0);}
  {const {p,s}=voice({maps:[[1,60,60,0]],rows:[[key(61)],[cell(15,2,60,1)]]});p.advance(s.advance({maxTicks:2}).events);assert.equal(p.getState().voices.filter(Boolean).length,1);assert(!('sampleOffset' in p.getState().voices[0]));assert.equal(p.getState().effects.channels[0].sampleOffsetMemory,2);}
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],samples:[{pcm:wave(),loop:[100,700,true]}],rows:[[cell(15,1,60,1,64)],[cell(15,2,62,1,64)],[cell(15,0,64,1,64)],[cell(15,3)],[cell(15,0,65,1,64)],[cell(2,0)]]};
  const a=make(song,{repeat:1}),b=make(song,{repeat:1}),all=a.render(1701),chunks=[],events=[],ends=[];
  for(const n of [0,1,158,1,321,0,7,93,480,640]){const q=b.render(n);chunks.push(...q.pcm);events.push(...q.events);ends.push(...q.ended);}
  assert.deepEqual(chunks,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ends),plain(all.ended));assert.deepEqual(plain(a.getState()),plain(b.getState()));
  a.reset();assert.deepEqual(Array.from(a.render(1701).pcm),Array.from(all.pcm));a.stop();assert.equal(a.getState().voice,null);a.reset();assert.deepEqual(Array.from(a.render(1701).pcm),Array.from(all.pcm));
  const player=require('../lib/it-bass-player'),raw=moduleBytes(song),x=player.create(raw,8000,4);player.pull(x,961);const y={...x,bytes:new Uint8Array(x.bytes)},expected=player.pull(x,700);assert.deepEqual(player.pull(y,700),expected);assert.deepEqual(plain(player.inspect(x)),plain(player.inspect(y)));player.dispose(x);player.dispose(y);
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const sample of [{pcm:wave(),loop:null},{pcm:wave(),loop:[200,512,true]},{pcm:wave(),loop:[100,320],sustain:[500,768,true]}]) {
    const a=fixture(module),o={nna:[1,1],samples:[sample],rows:[[cell(15,1,60,1,64)],[cell(15,2,60,1,64)],[cell(15,0,60,1,64)],[cell(15,1)],[cell(15,0,60,1,64)]]},raw=moduleBytes(o);
    try {
      const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
      const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
      function control(bytes){const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
      assert.deepEqual(pcm,control(raw));for(const p of [null,0,1,255]){const rows=o.rows.map(row=>row.map(([ch,n,i,v])=>cell(p===null?null:15,p,n,i,v,ch)));assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));}
      assert.equal(player.inspect(s).voice.effects.channels[0].sampleOffsetMemory,1);
      const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
      const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);assert(!('sampleOffsetMemory' in player.inspect(restored).voice.effects.channels[0]));assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
      a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    }finally{a.close();}
  }
  console.log('PASS checked-PE public BASS O-memory/OFF/end/loop submitted PCM/restart/snapshot/stop/free');
}
function main(){
  suite();const b=browser();suite(b.renderer,b.voice);const vectors=matrix();
  const mutations=[
    ['unit','it-voice-effects','* 256;','* 128;'],
    ['memory','it-voice-effects','parameter || channels[channel].sampleOffsetMemory || 0','parameter || 0'],
    ['channel memory','it-voice-effects','channels[channel].sampleOffsetMemory','channels[0].sampleOffsetMemory'],
    ['O00 erase','it-voice-effects','if (p || c.sampleOffsetMemory === undefined)','if (true)'],
    ['bounds','it-voice-effects','offset < end ? offset : old ? end - 1 : 0','offset <= end ? offset : old ? end - 1 : 0'],
    ['old effects','it-voice-effects','old ? end - 1 : 0','old ? 0 : end - 1'],
    ['loop endpoint','it-voice-state','int(sample.offsetEnd, 1, sample.length,','int(sample.length, 1, sample.length,'],
    ['selection order','it-voice-state','int(sample.offsetEnd, 1, sample.length,','int(samples[0].offsetEnd, 1, samples[0].length,'],
    ['sustain priority','it-voice-state','s.sustainLoop && s.sustainLoop.enabled ? s.sustainLoop.end','s.sustainLoop && s.sustainLoop.enabled ? s.length'],
    ['transport','it-renderer','{cursor: v.sampleOffset}','{cursor: 0}'],
    ['double apply','it-pcm-mixer','v.cursor += v.direction * v.step;','v.cursor += v.direction * v.step + 256;'],
    ['copy to NNA','it-voice-state','if (sampleOffset !== null) v.sampleOffset = sampleOffset;','if (sampleOffset !== null) { v.sampleOffset = sampleOffset; if(prev) prev.sampleOffset = sampleOffset; }'],
    ['G boundary','it-voice-effects','if ((e.command === 15 || highOffset) && e.volume >= 193 && e.volume <= 202)','if (false)']
  ];
  for(const [name,file,from,to] of mutations){const b=browser({[file]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log(`PASS IT O literal first PCM/cursor/phase/memory/channel/NNA/release/end/loop/chunk/reset/seek; ${vectors} independent vectors; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,suite,matrix,publicSuite};
