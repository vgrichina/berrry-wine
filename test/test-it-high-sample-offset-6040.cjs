'use strict';
const assert = require('node:assert/strict');
const {moduleBytes: base} = require('./test-it-pan-commands-5984.cjs');
const {cell, browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const key = (n=60,i=1,ch=0,v=64) => cell(null,null,n,i,v,ch);
const sa = (h,n=null,i=null,ch=0,v=null) => cell(19,0xa0+h,n,i,v,ch);
const oo = (p,n=60,i=1,ch=0,v=64) => cell(15,p,n,i,v,ch);
const fg = (t,ch=0) => t.voices.find(v=>v.foreground&&!v.ended&&v.channel===ch);
let longWave;
// CC0 authored, nonperiodic integer hash plus distinct literal markers in
// every high segment. No source audio, external fixture or retained-run input.
function wave(length=1049000) {
  if (!longWave) {
    longWave = Int8Array.from({length:1049000},(_,i)=>((Math.imul(i^(i>>>11),0x45d9f3b)>>>17)&255)-128);
    for(let h=0;h<16;h++) for(const [j,p] of [0,1,255].entries())
      longWave[h*65536+p*256] = -112+h*7+j;
    longWave[65535]=91;longWave[1048575]=-93;
  }
  return length<=longWave.length ? longWave.subarray(0,length) : Int8Array.from({length},(_,i)=>i<longWave.length?longWave[i]:(i*17^(i>>>9))&127);
}
function moduleBytes(o={}) {return base({speed:1,rows:[[sa(1)],[oo(1)]],samples:[{pcm:wave(),loop:null}],...o});}
function matrix(api=require('../lib/it-voice-effects')) {
  let count=0;
  for(const flags of [5,13,21,29,37,45,53,61]) for(let h=0;h<16;h++) for(let mem=0;mem<256;mem++) {
    const e=api.createVoiceEffects(flags),cs=Array.from({length:64},()=>({foreground:null}));
    const row=(ch,cmd,p)=>e.advance({rowStart:true,tick:0,commands:[{channel:ch,applied:true,volume:null,command:cmd,parameter:p,note:null}]},cs,[]);
    row(0,15,mem);row(0,19,0xa0+h);
    for(const end of [1,65535,65536,65537,65792,1048320,1048575,1048576,4194304]) for(const p of [0,1,255]) for(const ch of [0,1]) {
      const raw=Number((BigInt(ch===0?h:0)<<16n) | (BigInt(p||(ch===0?mem:0))<<8n));
      assert.equal(e.sampleOffset(ch,p,end),raw<end?raw:flags&16?end-1:0);count++;
    }
    assert.equal(e.getState().channels[0].sampleOffsetMemory,mem);
    assert.equal(e.getState().channels[0].highSampleOffsetMemory,h);
    assert(!('highSampleOffsetMemory' in e.getState().channels[1]));
    row(0,19,0xa0);assert.equal(e.sampleOffset(0,0,4194304),mem*256);
    e.reset();assert.equal(e.sampleOffset(0,0,4194304),0);
  }
  return count;
}
function suite(api=renderer,vapi=require('../lib/it-voice-state')) {
  const make=(o={},opts={})=>api.createRenderer(moduleBytes(o),8000,opts);
  // Every high nibble and O00/O01/OFF: literal independent markers prove
  // the actual first PCM frame, not merely metadata on a periodic waveform.
  const rows=[];
  for(let h=0;h<16;h++) {rows.push([sa(h)]);for(const p of [0,1,255])rows.push([oo(p)]);}
  const r=make({rows}),out=r.render(10081);
  for(let h=0;h<16;h++) for(const [j,p] of [0,1,255].entries()) {
    const row=h*4+j+1,low=p||(h?255:0),offset=h*65536+low*256;
    assert.equal(fg(out.events[row]).sampleOffset,offset);
    assert.equal(out.pcm[row*320],wave()[offset]/256);
    assert.equal(out.pcm[row*320+1],wave()[offset]/256);
  }
  // Independent literals across 64K and the largest nibble, including exact
  // integer/fraction0 at start and one existing C5-quantized step thereafter.
  for(const [h,p,offset,first] of [[1,0,65536,-105/256],[1,1,65792,-104/256],[15,255,1048320,-5/256]]) {
    const a=make({rows:[[sa(h)],[oo(p)]]});a.render(160);const o=a.render(1),m=a.getState().mixer.voices.find(Boolean);
    assert.equal(fg(o.events[0]).sampleOffset,offset);assert.deepEqual(Array.from(o.pcm),[first,first]);
    assert.equal(m.cursor,offset+1.0001514500105975);assert.equal(m.direction,1);
    assert.equal(m.step,1.0001514500105975);assert.equal(fg(o.events[0]).effects.tuning128,-98);
  }
  const {decode}=require('./test-it-voice-effects'),{createSequencer}=require('../lib/it-sequencer');
  function voice(o) {const f=decode(moduleBytes({samples:[{pcm:wave(257),loop:null}],...o}));return {p:vapi.createVoiceState(f.header,f.samples,{effects:true}),s:createSequencer(f.header,f.patterns)};}
  // SA writes only high memory, with OR without a note. No implicit O,
  // no current-cursor reset, no reuse of low memory on a normal note.
  const memRows=[[oo(2)],[sa(1)],[sa(2,60,1,0,64)],[oo(0)],[key()],[sa(0)],[oo(0)]];
  const a=make({rows:memRows}),b=make({rows:[[oo(2)],[cell()],[key()],[oo(0)],[key()],[cell()],[oo(0)]]});
  a.render(320);b.render(320);assert.deepEqual(plain(a.getState().mixer),plain(b.getState().mixer));
  let o=a.render(641);assert(!('sampleOffset' in fg(o.events[0])));assert.equal(o.pcm[0],-112/256);
  assert.equal(fg(o.events[1]).sampleOffset,131584);assert(!('sampleOffset' in fg(o.events[2])));
  assert.equal(fg(o.events[4]).sampleOffset,512);
  assert.equal(a.getState().voice.effects.channels[0].highSampleOffsetMemory,0);
  assert.equal(a.getState().voice.effects.channels[0].sampleOffsetMemory,2);
  // High and low memories belong to hosts, independently of other S/effect
  // families, channel count, instrument, noteMap, C5 and sample selection.
  const c=make({rows:[[sa(1),sa(2,null,null,1)],[oo(1,60,1),oo(255,60,1,1)],[sa(0)],[oo(0,60,2),oo(0,60,1,1)]],samples:[{pcm:wave(),loop:null},{pcm:wave(257),loop:null}]});
  const co=c.render(481);assert.equal(fg(co.events[1]).sampleOffset,65792);assert.equal(fg(co.events[1],1).sampleOffset,196352);
  assert.equal(fg(co.events[3]).sampleOffset,256);assert.equal(fg(co.events[3],1).sampleOffset,196352);
  const bounds = decode(moduleBytes());
  for(const flags of [5,13,21,29,37,45,53,61]) for(const end of [65535,65536,65537,65792,1048320,1048575,1048576]) for(const h of [1,15]) for(const p of [0,1,255]) {
    const table={...bounds.samples,flags,samples:bounds.samples.samples.map(s=>({...s,length:end}))};
    const core=vapi.createVoiceState({...bounds.header,flags},table,{effects:true});
    const ticks=[sa(h),oo(p)].map(([channel,note,instrument,volume,command,parameter],row)=>({type:'tick',rowStart:true,tick:0,order:0,pattern:0,row,commands:[{channel,note,instrument,volume,command,parameter,applied:true,muted:false,timingApplied:false,disposition:'voice-pending'}]}));
    const x=core.advance(ticks).outputs[1],raw=h*65536+p*256;
    assert.equal(fg(x).sampleOffset,raw<end?raw:flags&16?end-1:0);
  }
  // Actual PCM at active sustain/normal/physical endpoints, equality, Old
  // Effects, first normalization and release. A loop never modulo-wraps O.
  for(const flags of [5,21]) for(const loop of [null,[65520,65537],[65520,65537,true]]) for(const sustain of [undefined,[65530,65792],[65530,65792,true]]) {
    const end=sustain?65792:loop?65537:65540,raw=65792,offset=raw<end?raw:flags&16?end-1:0;
    const spec={pcm:wave(65540+(sustain?300:0)),loop,sustain};
    const x=make({flags,rows:[[sa(1)],[oo(1)],[cell(null,null,255)]],samples:[spec]});x.render(160);const q=x.render(1);
    assert.equal(fg(q.events[0]).sampleOffset,offset);assert.equal(q.pcm[0],wave()[offset]/256);
    const y=make({flags,rows:[[sa(1)],[oo(1)],[oo(0,255,null,0,null)]],samples:[spec]});y.render(161);
    assert.deepEqual(Array.from(x.render(321).pcm),Array.from(y.render(321).pcm));assert.deepEqual(plain(x.getState().mixer),plain(y.getState().mixer));
  }
  for(const [loop,cursor,direction] of [[[65530,65537],65532.00045435004,1],[[65530,65537,true],65533.99954564996,-1]]) {
    const x=make({rows:[[sa(1)],[oo(0)]],samples:[{pcm:wave(65540),loop}]});x.render(160);x.render(3);const m=x.getState().mixer.voices.find(Boolean);
    assert(Math.abs(m.cursor-cursor)<1e-9);assert.equal(m.direction,direction);
  }
  // No high metadata is copied to the departing or any older NNA cursor;
  // repeated SA and note-less O preserve their complete mixer identity.
  for(const nna of [0,1,2,3]) {
    const opts={nna:[nna,nna],samples:[{pcm:wave(),loop:null}],rows:[[key()],[sa(1)],[oo(1)],[sa(2)],[oo(0)]]};
    const x=make(opts),y=make({...opts,rows:[[key()],[cell()],[key()],[cell()],[key()]]});
    x.render(320);y.render(320);assert.deepEqual(plain(x.getState().mixer),plain(y.getState().mixer));
    x.render(1);y.render(1);const old=x.getState().mixer.voices.find(v=>v&&v.id===1),oldY=y.getState().mixer.voices.find(v=>v&&v.id===1);
    assert.deepEqual(plain(old),plain(oldY));if(nna)assert(!('sampleOffset' in x.getState().voice.voices.find(v=>v.id===1)));
    const before=x.getState().mixer.voices.find(v=>v&&v.id===2);x.render(160);const after=x.getState().mixer.voices.find(v=>v&&v.id===2);
    let expected=before.cursor;for(let i=0;i<160;i++)expected+=before.step;assert.equal(after.cursor,expected);
    x.render(160);assert.equal(x.getState().voice.voices.find(v=>v&&v.id===3).sampleOffset,131328);
  }
  // Full-row validation precedes lower-channel allocation/memory/RNG.
  for(const bad of [cell(19,0x33),sa(1,72,2,1,195),sa(1,null,2,1),sa(1,255,2,1),cell(26,1),cell(19,0x92),cell(19,0xb0+16)]) {
    const {p,s}=voice({random:[13,0],swing:[50,0],rows:[[oo(2),bad[0]===0?[1,...bad.slice(1)]:bad]]});const before=plain(p.getState());
    assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Existing G restrictions remain in both old and proposed instruments.
  for(const opt of [{pps:[8,0]},{swing:[50,0]},{dct:[1,0],nna:[1,0]}]) {
    const {p,s}=voice({...opt,rows:[[sa(1,60,1)],[cell(7,4,72)]]});p.advance(s.advance({maxTicks:1}).events);const before=plain(p.getState());
    assert.throws(()=>p.advance(s.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  for(const bits of [14,4,6]) {const raw=moduleBytes({samples:[{pcm:wave(257),loop:null}]}),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(raw);raw[h.sampleOffsets[0]+18]|=bits;raw[h.sampleOffsets[0]+46]=0;assert.throws(()=>api.createRenderer(raw,8000),e=>e.code==='UNSUPPORTED');}
  {const raw=moduleBytes({samples:[{pcm:wave(257),loop:null}]}),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(raw);raw.writeUInt32LE(4194305,h.sampleOffsets[0]+48);assert.throws(()=>api.createRenderer(raw,8000),e=>e.code==='LIMIT');}
  for(const parameter of [-1,256,1.5,NaN]) {
    const {p,s}=voice({rows:[[sa(1)]]}),ticks=s.advance({maxTicks:1}).events,before=plain(p.getState());ticks[0].commands[0].parameter=parameter;
    assert.throws(()=>p.advance(ticks),e=>e.code==='INVALID');const after=plain(p.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  {const {p,s}=voice({rows:[[sa(1)]]}),ticks=s.advance({maxTicks:1}).events,before=plain(p.getState());assert.equal(p.advance(ticks,{maxWork:0}).consumed,0);assert.deepEqual(plain(p.getState()),before);ticks[0].commands[0].applied=false;p.advance(ticks);assert(!('highSampleOffsetMemory' in p.getState().effects.channels[0]));}
  {const {p,s}=voice({maps:[[1,61,61,0]],rows:[[key()],[sa(2,61,1)],[oo(0)]],samples:[{pcm:wave(),loop:null}]});const o=p.advance(s.advance({maxTicks:3}).events).outputs;assert.equal(fg(o[1]).id,1);assert(!('sampleOffset' in fg(o[1])));assert.equal(fg(o[2]).sampleOffset,131072);}
  for(const note of [254,255,253]) {
    const x=make({rows:[[key()],[sa(1,note)],[oo(0)]]});const q=x.render(321);assert.equal(fg(q.events[2]).sampleOffset,65536);assert.equal(fg(q.events[2]).sampleReleased,false);
  }
  {const z=make({rows:[[oo(0)],[oo(1,null,null,0,null)],[sa(2)],[cell(2,0)]]},{repeat:1}),q=z.render(641);assert.equal(fg(q.events[0]).sampleOffset,0);assert.equal(fg(q.events[4]).sampleOffset,131328);z.reset();assert.equal(fg(z.render(1).events[0]).sampleOffset,0);}
  const song={nna:[1,1],random:[13,13],swing:[50,50],vibrato:[[1,64,64,3]],rows:[[sa(1)],[oo(1)],[sa(2,62,1)],[oo(0,64)],[sa(0)],[oo(0,65)],[cell(2,0)]]};
  const x=make(song,{repeat:1}),y=make(song,{repeat:1}),all=x.render(2401),pcm=[],events=[],ends=[];
  for(const n of [0,1,158,1,321,0,7,93,480,640,700]) {const q=y.render(n);pcm.push(...q.pcm);events.push(...q.events);ends.push(...q.ended);}
  assert.deepEqual(pcm,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ends),plain(all.ended));assert.deepEqual(plain(x.getState()),plain(y.getState()));
  x.reset();assert.deepEqual(Array.from(x.render(2401).pcm),Array.from(all.pcm));x.stop();x.reset();assert.deepEqual(Array.from(x.render(2401).pcm),Array.from(all.pcm));
  const control=make({...song,rows:song.rows.map(row=>row.map(([ch,n,i,v,cmd,p])=>cell(cmd===19?null:cmd,cmd===19?null:p,n,i,v,ch)))},{repeat:1}),rngPlayer=make(song,{repeat:1});control.render(1701);rngPlayer.render(1701);
  for(const k of ['rng','volumeSwingRng'])assert.deepEqual(plain(rngPlayer.getState().voice[k]),plain(control.getState().voice[k]));
  assert.deepEqual(plain(rngPlayer.getState().voice.effects.sampleVibratoRng),plain(control.getState().voice.effects.sampleVibratoRng));
  const player=require('../lib/it-bass-player'),raw=moduleBytes(song),p=player.create(raw,8000,4);player.pull(p,961);const q={...p,bytes:new Uint8Array(p.bytes)},expected=player.pull(p,700);
  assert.deepEqual(player.pull(q,700),expected);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const sample of [{pcm:wave(65800),loop:null},{pcm:wave(65800),loop:[65530,65792,true]},{pcm:wave(66000),loop:[100,320],sustain:[65530,65792,true]}]) {
    const a=fixture(module),o={flags:21,nna:[1,1],samples:[sample],rows:[[sa(1)],[oo(1)],[oo(0)],[sa(0)],[oo(0)],[oo(255)]]},raw=moduleBytes(o);
    try {
      const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
      const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm));
      function control(bytes) {const p=player.create(bytes,8000,0x204);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
      assert.deepEqual(pcm,control(raw));
      for(const rows of [o.rows.map(r=>r.map(([ch,n,i,v])=>key(n,i,ch,v))),o.rows.map(r=>r.map(([ch,n,i,v,cmd,p])=>cell(cmd===19?null:cmd,cmd===19?null:p,n,i,v,ch))),o.rows.map(r=>r.map(([ch,n,i,v,cmd,p])=>cell(cmd,cmd===15?0:p,n,i,v,ch)))]) assert.notDeepEqual(pcm,control(moduleBytes({...o,rows})));
      assert.equal(player.inspect(s).voice.effects.channels[0].highSampleOffsetMemory,0);
      const n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),savedMs=a.ms,m=a.records.length;a.tick(91);const expected=a.records.slice(m).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=savedMs;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
      const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert(!('highSampleOffsetMemory' in player.inspect(restored).voice.effects.channels[0]));assert.equal(restored.frame,0);
      a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    } finally {a.close();}
  }
  // Finite order end and physical sample end through actual public calls.
  // Old Effects clamps O to length-1; the only nonzero frame is the literal
  // marker at frame160, followed by queued silence until C00 ends the song.
  {const a=fixture(module),raw=moduleBytes({flags:21,rows:[[sa(1)],[oo(1)],[cell(3,0)]],samples:[{pcm:wave(65540),loop:null}]});
    try {
      const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0,8000]);assert.equal(h>>>24,0xb3);assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);
      const s=a.music().records.get(h),pcm=Buffer.concat(a.records.map(r=>r.pcm)),p=player.create(raw,8000,0);
      try {assert.deepEqual(pcm,Buffer.from(player.pull(p,2048)));}finally{player.dispose(p);}
      assert.equal(pcm.readInt16LE(160*4),wave()[65539]*64);assert.equal(pcm.readInt16LE(161*4),0);assert.equal(s.ended,true);
      a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);
      const n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);
      assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    } finally {a.close();}
  }
  console.log('PASS checked-PE public BASS SA/O memory submitted PCM/OFF/end/loop/restart/snapshot/stop/free');
}
function main() {
  suite();const b=browser();suite(b.renderer,b.voice);const vectors=matrix();
  const mutations=[
    ['units','it-voice-effects','* 65536 +','* 32768 +'],
    ['shift','it-voice-effects','c.highSampleOffsetMemory = p & 15;','c.highSampleOffsetMemory = p & 7;'],
    ['high recall','it-voice-effects','c.highSampleOffsetMemory = p & 15;','c.highSampleOffsetMemory = (p & 15) || c.highSampleOffsetMemory;'],
    ['host memory','it-voice-effects','channels[channel].highSampleOffsetMemory','channels[0].highSampleOffsetMemory'],
    ['O00','it-voice-effects','parameter || channels[channel].sampleOffsetMemory || 0','parameter || 0'],
    ['O clears high','it-voice-effects','if (p || c.sampleOffsetMemory === undefined) c.sampleOffsetMemory = p;','if (p || c.sampleOffsetMemory === undefined) c.sampleOffsetMemory = p; c.highSampleOffsetMemory = 0;'],
    ['endpoint','it-voice-effects','offset < end ? offset','offset <= end ? offset'],
    ['old effects','it-voice-effects','old ? end - 1 : 0','old ? 0 : end - 1'],
    ['loop endpoint','it-voice-state','int(sample.offsetEnd, 1, sample.length,','int(sample.length, 1, sample.length,'],
    ['SA note order','it-voice-state','effects && e.command === 15 ?','effects && (e.command === 15 || e.command === 19) ?'],
    ['transport','it-renderer','{cursor: v.sampleOffset}','{cursor: 0}'],
    ['double add','it-pcm-mixer','v.cursor += v.direction * v.step;','v.cursor += v.direction * v.step + 65536;'],
    ['copy to NNA','it-voice-state','if (sampleOffset !== null) v.sampleOffset = sampleOffset;','if (sampleOffset !== null) {v.sampleOffset = sampleOffset; if(prev) prev.sampleOffset = sampleOffset;}'],
    ['SA G boundary','it-voice-effects','(e.command === 15 || highOffset) && e.volume >= 193','e.command === 15 && e.volume >= 193']
  ];
  for(const [name,file,from,to] of mutations) {const b=browser({[file]:[from,to]});assert.throws(()=>suite(b.renderer,b.voice),undefined,name+' must be RED');}
  console.log(`PASS IT SAx all16 high nibbles/PCM/cursor/O memory/NNA/endpoints/chunks/reconstruction; ${vectors} independent vectors; ${mutations.length} mutants RED`);
}
if(require.main===module)main();
module.exports={moduleBytes,wave,suite,matrix,publicSuite};
