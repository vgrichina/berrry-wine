'use strict';
const assert = require('node:assert/strict');
const {moduleBytes: base, cell, browser} = require('./test-it-renderer');
const {loadITInstrumentTable} = require('../lib/it-instrument-decoder');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const key = (n=60,i=1,ch=0) => cell(null,null,n,i,null,ch);
const live = t => t.voices.filter(v=>!v.ended);
// CC0 authored compressed IT/sample bytes. No external media or run inputs.
function moduleBytes(o={}) {
  const b=base({speed:1,nna:[1,1],fadeouts:[[1,16],[2,16]],
    envelopes:[[1,'volume',[[0,64],[8,0]],5,[0,0],[0,0]],
      [2,'volume',[[0,64],[8,0]],5,[0,0],[0,0]]],
    rows:[[key()],[key(64)],[key()]],...o});
  const h=loadITInstrumentTable(b);
  for(let j=0;j<2;j++) b.set([o.dct?.[j]??1,o.dca?.[j]??0],h.instrumentOffsets[j]+18);
  return b;
}
function suite(api=renderer) {
  const make=(o={},opts={})=>{const r=api.createRenderer(moduleBytes(o),8000,opts);
    return {...r,render(n){const x=r.render(n);return {...x,events:plain(x.events)};}};};
  // Expected identities derive from raw authored keys and mapped samples,
  // independently of production predicates. Before PCM, inspect every tick.
  for(const dct of [1,2,3]) for(const dca of [0,1,2]) {
    const o={dct:[dct,0],dca:[dca,0],rows:[[key()],[key(64)],[key()]]};
    const p=make(o),out=p.render(480);
    assert.deepEqual(live(out.events[0]).map(v=>v.id),[1]);
    const counts=dca===0?(dct===1?[1,2,2]:[1,1,1]):[1,2,3];
    assert.deepEqual(out.events.map(t=>live(t).length),counts);
    const old=live(out.events[2]).find(v=>v.id===1);
    if(dca===0) assert.equal(old,undefined);
    else {
      assert.equal(old.foreground,false);assert.equal(old.sampleReleased,false);
      assert.equal(old.envelopeReleased,dca===1);assert.equal(old.fading,dca===2);
      assert.equal(old.envelopes.volume.position,dca===1?(dct===1?1:2):0);
      assert.equal(old.fade,dca===2?(dct===1?64512:63488):65536);
      const different=live(out.events[2]).find(v=>v.id===2);
      assert.equal(different.envelopeReleased,dca===1&&dct!==1);
      assert.equal(different.fading,dca===2&&dct!==1);
    }
    assert.equal(live(out.events[2]).find(v=>v.foreground).id,3);
    // Signal distinctions are causal vs DCT OFF, not only state labels.
    const off=make({...o,dct:[0,0]}).render(1280).pcm;
    const a=make(o).render(1280).pcm;assert.notDeepEqual(a,off);
    for(const other of [0,1,2].filter(x=>x!==dca))
      assert.notDeepEqual(a,make({...o,dca:[other,0]}).render(1280).pcm);
  }
  // Raw keys mapping to the SAME translated pitch: note DCT must NOT match.
  // Sample DCT sees the mapped sample, not the instrument's default sample.
  for(const dct of [1,2,3]) {
    const maps=[[1,60,72,2],[1,64,72,2]];
    const out=make({maps,dct:[dct,0],rows:[[key()],[key(64)]]}).render(320);
    assert.equal(live(out.events[1]).length,dct===1?2:1);
    assert.equal(live(out.events[1]).at(-1).sample,2);
    const diff=make({maps:[[1,64,72,2]],dct:[dct,0],rows:[[key()],[key(64)]]}).render(320);
    assert.equal(live(diff.events[1]).length,dct===3?1:2);
  }
  // Same raw key with another instrument using the SAME sample is excluded;
  // another host channel's foreground AND detached tails are excluded too.
  for(const dct of [1,2,3]) for(const dca of [0,1,2]) {
    const out=make({dct:[dct,dct],dca:[dca,dca],maps:[[2,60,60,1]],
      rows:[[key(),key(60,1,1)],[key(60,2),key(64,2,1)],[key(60,1)]]}).render(480);
    const end=live(out.events[2]);
    assert(end.some(v=>v.id===2&&v.channel===1));assert(end.some(v=>v.instrument===2));
    assert.equal(end.find(v=>v.id===2).envelopeReleased,false);
    assert.equal(end.find(v=>v.id===2).fading,false);
  }
  // Overlaps: every eligible tail is affected, including the just-detached
  // foreground. Cut frees a slot BEFORE allocation, with no silent stealing.
  const overlap={dct:[1,0],rows:[[key()],[key(64)],[key(67)],[key()]]};
  let out=make(overlap,{maxVoices:3}).render(640);
  assert.deepEqual(live(out.events[3]).map(v=>v.id),[4,2,3]);
  const dense={dct:[2,0],rows:[[key()],[key(64)],[key(67)]]};
  out=make(dense,{maxVoices:1}).render(480);
  assert.deepEqual(out.events.map(t=>live(t).map(v=>v.id)),[[1],[2],[3]]);
  for(const dca of [1,2]) assert.throws(()=>make({...dense,dca:[dca,0]},{maxVoices:1}).render(320),e=>e.code==='LIMIT');
  // A cut tail not chosen for reuse retains its semantic end reason.
  out=make({dct:[3,0],rows:[[key(60,2)],[key()],[key(61)]]}).render(480);
  // Slot0 belongs to another instrument; the duplicate in slot1 is reused.
  assert.deepEqual(live(out.events[2]).map(v=>v.id),[1,3]);
  out=make({dct:[3,0],rows:[[key(60,2),key(60,1,1)],
    [key(254,null),key(61,1,1)]]}).render(320);
  assert.equal(out.events[1].voices.find(v=>v.id===2).endReason,'duplicate-cut');
  assert.deepEqual(live(out.events[1]).map(v=>v.id),[3]);
  // Physical end removes a candidate; silent foreground still matches until
  // displacement. DCA OFF releases envelopes immediately (no sustain delay).
  out=make({rows:[[key()],[key()]],samples:[{pcm:[32,0],loop:null}]}).render(320);
  assert.equal(out.ended[0].reason,'sample-end');assert.equal(out.events[1].voices[0].id,2);
  out=make({dca:[1,0],rows:[[key()],[key()]],samples:[{globalVolume:0}]}).render(320);
  assert.equal(out.events[1].voices.find(v=>v.id===1).endReason,'silent-background');
  out=make({dca:[1,0],rows:[[key()],[key()]],samples:[{sustain:[2,4,true]}]}).render(320);
  assert.equal(out.events[1].voices[0].envelopeReleased,true);
  assert.equal(out.events[1].voices[0].releasePending,false);
  assert.equal(out.events[1].voices[0].sampleReleased,false);
  for(const release of [255,253]) {
    out=make({dca:[2,0],rows:[[key()],[key(release,null)],[key()]]}).render(480);
    assert.equal(live(out.events[2]).find(v=>v.id===1).fading,true);
  }
  out=make({dca:[2,0],fadeouts:[[1,128]],rows:[[key()],[key()]]}).render(1600);
  assert.equal(out.events[8].voices.find(v=>v.id===1).endReason,'silent-background');
  out=make({maps:[[1,64,72,0]],rows:[[key()],[key(64)]]}).render(320);
  assert.deepEqual(out.events.map(t=>live(t).map(v=>v.id)),[[1],[1]]);
  // Primary slave release/fade flags persist across later NONmatches; this
  // is deliberately not libxmp's mutable virtual-action multitrigger policy.
  for(const dca of [1,2]) {
    out=make({dca:[dca,0],rows:[[key()],[key()],[key(64)]]}).render(480);
    const tail=live(out.events[2]).find(v=>v.id===1);
    assert(tail);assert.equal(dca===1?tail.envelopeReleased:tail.fading,true);
    assert.equal(tail.envelopes.volume.position,dca===1?2:0);
  }
  // A changed instrument supplies DCT/DCA, never the departing instrument.
  out=make({dct:[3,0],rows:[[key()],[key(60,2)],[key(60,2)]]}).render(480);
  assert.equal(live(out.events[2]).length,3);
  // Unsupported combinations refuse without channel/voice/RNG mutation.
  const {decode}=require('./test-it-voice-effects');
  const vapi=api===renderer?require('../lib/it-voice-state'):browser().voice;
  for(const nna of [0,2,3]) {
    const f=decode(moduleBytes({nna:[nna,1]}));
    const c=vapi.createVoiceState(f.header,f.samples,{effects:true});
    const seq=require('../lib/it-sequencer').createSequencer(f.header,f.patterns);
    const before=plain(c.getState());assert.throws(()=>c.advance(seq.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  {
    const f=decode(moduleBytes()),c=vapi.createVoiceState(f.header,f.samples,{effects:true,maxVoices:4});
    const seq=require('../lib/it-sequencer').createSequencer(f.header,f.patterns);
    const events=seq.advance({maxTicks:1}).events,before=plain(c.getState());
    assert.equal(c.advance(events,{maxWork:591}).consumed,0);assert.deepEqual(plain(c.getState()),before);
    assert.equal(c.advance(events,{maxWork:592}).consumed,1);
  }
  for(const field of ['dct','dca']) for(const value of [-1,4,NaN,1.5]) {
    const f=decode(moduleBytes());f.header.instruments[0][field]=value;
    assert.throws(()=>vapi.createVoiceState(f.header,f.samples),e=>e.code==='INVALID');
  }
  for(const [field,value] of [['dct',4],['dca',3]]) {
    const b=moduleBytes(),h=loadITInstrumentTable(b);b[h.instrumentOffsets[0]+(field==='dct'?18:19)]=value;
    assert.throws(()=>api.createRenderer(b,8000),e=>e.code==='INVALID');
  }
  for(const flags of [13,45]) for(const row of [cell(7,4,64,1),cell(7,4,null,1),cell(7,4,64,2),cell(7,4,64)]) {
    assert.throws(()=>make({flags,rows:[[key()],[row]]}).render(320),e=>e.code==='UNSUPPORTED');
  }
  for(const flags of [13,45]) for(const row of [cell(7,4,64,1),cell(7,4,null,2),cell(7,4,64)]) {
    const f=decode(moduleBytes({flags,rows:[[key()],[row]]}));
    const c=vapi.createVoiceState(f.header,f.samples,{effects:true});
    const seq=require('../lib/it-sequencer').createSequencer(f.header,f.patterns);
    c.advance(seq.advance({maxTicks:1}).events);const before=plain(c.getState());
    assert.throws(()=>c.advance(seq.advance({maxTicks:1}).events),e=>e.code==='UNSUPPORTED');
    const after=plain(c.getState());after.status=before.status;assert.deepEqual(after,before);
  }
  // Same/different instrument G with DCT OFF preserves the existing path.
  for(const flags of [13,45]) for(const i of [1,2]) {
    out=make({flags,dct:[0,0],maps:[[2,64,64,1]],rows:[[key()],[cell(7,4,64,i)]]}).render(320);
    assert.deepEqual(out.events.map(t=>live(t).map(v=>v.id)),[[1],[1]]);
  }
  // PCM partition invariance, reset/stop/restart, explicit B00 repeat and
  // BASS saved-frontier reconstruction/seek, including release/fade tails.
  for(const ramp of [false,true]) for(const dca of [0,1,2]) {
    const b=moduleBytes({dca:[dca,0],rows:[[key()],[key(64)],[key()],[cell(2,0)]]});
    const a=api.createRenderer(b,8000,{repeat:2,ramp}),p=api.createRenderer(b,8000,{repeat:2,ramp});
    const whole=a.render(1700),pcm=[],events=[];
    for(const n of [1,159,3,477,0,320,740]) {const x=p.render(n);pcm.push(...x.pcm);events.push(...plain(x.events));}
    assert.deepEqual(pcm,Array.from(whole.pcm));assert.deepEqual(events,plain(whole.events));
    assert.deepEqual(plain(p.getState()),plain(a.getState()));
    p.reset();assert.deepEqual(p.render(1700).pcm,whole.pcm);p.stop();p.reset();assert.deepEqual(p.render(1700).pcm,whole.pcm);
    const player=require('../lib/it-bass-player'),s=player.create(b,8000,ramp?0x204:4);
    player.pull(s,1001);const saved=plain(s),expected=player.pull(s,777);
    saved.bytes=new Uint8Array(s.bytes);assert.deepEqual(player.pull(saved,777),expected);
    player.reset(s);const fresh=player.create(b,8000,ramp?0x204:4);
    assert.deepEqual(player.pull(s,1001),player.pull(fresh,1001));
    for(const x of [saved,s,fresh]) player.dispose(x);
  }
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry');
  const {registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const dca of [0,1,2]) {
    const a=fixture(module),options={dca:[dca,0],fadeouts:[[1,1]],
      envelopes:[[1,'volume',[[0,64],[64,0]],5,[0,0],[0,0]]]},raw=moduleBytes(options);
    try {
      const ptr=a.alloc(raw.length);a.put(ptr,raw);assert.equal(a.call('BASS_Init',[-1,8000,0,0,0]),1);
      const h=a.call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);
      assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const s=a.music().records.get(h);
      const pcm=Buffer.concat(a.records.map(r=>r.pcm)),control=player.create(moduleBytes({...options,dct:[0,0]}),8000,0x204);
      assert.notDeepEqual(pcm,Buffer.concat([Buffer.from(player.pull(control,2048)),Buffer.from(player.pull(control,2048))]));player.dispose(control);
      if(dca) {const tails=player.inspect(s).voice.voices.filter(v=>v&&!v.ended&&!v.foreground);
        const duplicate=tails.find(v=>v.id===1),nonmatch=tails.find(v=>v.id===2);
        assert(duplicate);assert.equal(dca===1?duplicate.envelopeReleased:duplicate.fading,true);
        assert(nonmatch);assert.equal(nonmatch.envelopeReleased,false);assert.equal(nonmatch.fading,false);}
      const before=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(before).map(r=>r.pcm)),pcm);
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});
      const snap=registry.save(),savedMs=a.ms,n=a.records.length;a.tick(91);
      const expected=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
      await registry.restore(snap);a.ms=savedMs;const m=a.records.length;a.tick(91);
      assert.deepEqual(a.records.slice(m).map(r=>r.pcm.toString('hex')),expected);assert.equal(registry.digests().audio,digest);
      const restored=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(restored.frame,0);
      assert.equal(player.inspect(restored).voice.voices.filter(Boolean).length,0);
      a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(restored.bytes,null);
      assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    } finally {a.close();}
  }
  console.log('PASS checked-PE BASS DCT all actions submitted PCM/restart/snapshot/stop/free/lifetime');
}
function main() {
  suite();suite(browser().renderer);
  const mutations=[
    ['raw key','duplicate.note === note','duplicate.mappedNote === map.note'],
    ['sample','duplicate.sample === map.sample','duplicate.sample === i.index'],
    ['channel','duplicate.channel !== e.channel','false'],
    ['instrument','duplicate.instrument !== i.index','false'],
    ['new foreground','if (prev) prev.foreground = false;','if (prev) prev.foreground = true;'],
    ['action',"if (i.dca === 0) end(duplicate, 'duplicate-cut');","if (i.dca === 0) duplicate.fading = true;"],
    ['off','off(duplicate, false)','off(duplicate, true)'],
    ['fade','else duplicate.fading = true;','else duplicate.fading = false;']
  ];
  for(const [name,from,to] of mutations) assert.throws(()=>suite(browser({'it-voice-state':[from,to]}).renderer),undefined,name+' must fail');
  console.log('PASS IT DCT1..3 x DCA0..2 NNA-continue semantics/PCM/chunks/reset/seek; 8 mutants RED');
}
if(require.main===module) main();
module.exports={moduleBytes,suite,publicSuite};
