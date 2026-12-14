'use strict';
// Authored emulator audio/API fixtures. No game, reference DLL or listening input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const player = require('../lib/it-bass-player');
const renderer = require('../lib/it-renderer');
const {moduleBytes: base, cell} = require('./test-it-renderer');
const sd = require('./test-it-note-delay-6184.cjs');
const q = require('./test-it-retrigger-6172.cjs');
// Literal ABI table, independent of production mask expressions.
const flags = [
  [0, false, false], [4, true, false], [0x200, false, true], [0x204, true, true],
  [0x10000, false, false], [0x10004, true, false], [0x10200, false, true], [0x10204, true, true],
];
const unknown = [0x100000,0x200000,8,0x101,0x400,0x800,0x1000,0x2000,0x4000,0x8000,
  0xffff,0x1000b,0x1000a,0x10008,0x10400,0x20000,0x40000,0x80000,
  0x100000,0x200000,0x400000,0x800000,0x1000000,0x80000000,0xffffffff];
const invalid = [-1,-0x100000000,0x100000000,0x100000204,.5,NaN,Infinity,-Infinity,undefined,null,'65536',true,1n];
const clone = x => structuredClone(x);
function moduleBytes(o={}) {
  return base({speed:1,c5:[8363,8363],channelPan:0,
    samples:[{pcm:[64,32,-32,-64]},{pcm:[-64,-32,32,64]}],
    rows:[[cell(null,null,60,1,64)]],...o});
}
function literal(count, ramp=false) {
  // Nearest rounds position, four-sample loop, unchanged 8363/8000 policy.
  const wave=[8192,4096,-4096,-8192],out=Buffer.alloc(count*4);
  let cursor=0;
  for(let f=0;f<count;f++) {out.writeInt16LE(Math.trunc(wave[Math.min(3,Math.floor(cursor+.5))]*(ramp?Math.min(1,(f+1)/8):1)),f*4);cursor=(cursor+8363/8000)%4;}
  return out;
}
function browser(changes={}) {
  const ctx={Uint8Array,Int8Array,Float32Array,DataView,SharedArrayBuffer};
  for(const name of ['it-instrument-decoder','it-pattern-decoder','it-sample-decoder','it-sequencer',
    'it-voice-effects','it-voice-state','it-pcm-mixer','it-renderer','it-bass-player']) {
    let text=fs.readFileSync(require.resolve('../lib/'+name),'utf8');
    if(changes[name]){const [from,to]=changes[name];assert(text.includes(from),'mutation anchor '+name);text=text.replace(from,to);}
    vm.runInNewContext(text,ctx,{filename:name+'.js'});
  }
  return {player:ctx.ITBassPlayer,renderer:ctx.ITRenderer};
}
function admission(api=player) {
  const bytes=moduleBytes();
  for(const [flag,loop,ramp] of flags){const s=api.create(bytes,8000,flag);assert.equal(s.loop,loop);assert.equal(s.ramp,ramp);api.dispose(s);}
  for(const flag of [...unknown,...invalid])assert.throws(()=>api.create(bytes,8000,flag),e=>e.bassError===20,'flag '+String(flag));
}
function transport(api=player) {
  const raw=moduleBytes();
  for(const [flag,loop,ramp] of flags) {
    const input=Buffer.from(raw),s=api.create(input,8000,flag);input.fill(0xcc);
    assert.deepEqual(Buffer.from(s.bytes),raw,'private input copy');
    assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,ramp),'ALL literal nearest PCM '+flag);
    const saved=clone(s),expected=api.pull(s,31),state=clone(api.inspect(s));
    assert.deepEqual(Buffer.from(api.pull(saved,31)),Buffer.from(expected));
    assert.deepEqual(clone(api.inspect(saved)),state,'complete frontier state');
    api.reset(s);assert.equal(s.frame,0);assert.equal(s.ended,false);
    assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,ramp),'restart preserves loop/ramp/nearest');
    assert.equal(s.loop,loop);assert.equal(s.ramp,ramp);
    for(let i=0;i<4;i++)api.pull(s,2048);const boundary=api.pull(s,2048);
    assert.equal(boundary.length,(loop?2048:(ramp?8:0))*4,'loop/ramp survive restart across song boundary');
    assert.equal(s.ended,!loop);
    api.dispose(saved);api.dispose(s);assert.equal(s.bytes,null);assert.equal(s.state,0);
    assert.throws(()=>api.pull(s,1));
  }
  // Every finite repeat cap must remain explicit; NONINTER does not widen it.
  for(const flag of [4,0x10004,0x204,0x10204]) {
    const s=api.create(moduleBytes({rows:[[cell(null,null,60,1)],[cell(2,0)]]}),8000,flag);
    assert.throws(()=>{for(let i=0;i<32;i++)api.pull(s,2048);},e=>e.code==='LIMIT');api.dispose(s);
  }
  for(const ramp of [false,true]) {
    const s=api.create(moduleBytes({c5:[8000,8000],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]}),8000,0x10000+(ramp?0x200:0));
    const out=Buffer.from(api.pull(s,2048));assert.equal(out.length,(320+(ramp?8:0))*4);
    assert.equal(s.ended,true);assert.equal(api.pull(s,2048).length,0,'C00 zero drain');
    if(ramp)assert.deepEqual([...Array(8)].map((_,i)=>out.readInt16LE((320+i)*4)),[-7168,-6144,-5120,-4096,-3072,-2048,-1024,0]);
    api.reset(s);assert.equal(s.ended,false);api.dispose(s);
  }
}
function compare(bytes,flag,api=player,baseline=player) {
  const a=api.create(bytes,8000,flag|0x10000),b=baseline.create(bytes,8000,flag);
  assert.deepEqual(clone(a),clone(b),'no new serialized fields');
  for(const n of [1,7,151,1,160,1,319,2,160,640,8]) {
    assert.deepEqual(Buffer.from(api.pull(a,n)),Buffer.from(baseline.pull(b,n)),'ALL byte PCM');
    assert.deepEqual(clone(api.inspect(a)),clone(baseline.inspect(b)),'ALL state/events/RNG');
    assert.deepEqual(clone(a),clone(b),'entire private record');
    const c=clone(a);assert.deepEqual(Buffer.from(api.pull(c,17)),Buffer.from(api.pull(clone(b),17)),'private rebuild');api.dispose(c);
  }
  api.reset(a);baseline.reset(b);assert.deepEqual(clone(a),clone(b));
  assert.deepEqual(Buffer.from(api.pull(a,160)),Buffer.from(baseline.pull(b,160)));
  api.dispose(a);baseline.dispose(b);assert.deepEqual(clone(a),clone(b));
}
function atomicHost(createHostImports=require('../lib/host-imports').createHostImports) {
  // Direct host API admission remains atomic too, independent of WAT's guard.
  const raw=moduleBytes(),memory=new ArrayBuffer(1024*1024),ctx={getMemory:()=>memory,sharedAudio:{}};
  new Uint8Array(memory,32,raw.length).set(raw);
  const host=createHostImports(ctx).host,h=host.bass_music_load(32,raw.length,0x10000,8000)>>>0;
  assert.equal(h>>>24,0xb3);const before=clone(ctx._bassMusicSnapshot.capture());
  for(const flag of unknown){assert.equal(host.bass_music_load(32,raw.length,flag,8000),-20);assert.deepEqual(ctx._bassMusicSnapshot.capture(),before,'host failure publishes no record or handle increment');}
  assert.equal(Object.keys(ctx._voices._map).length,0,'load/fail produces no voice');
  assert.equal(host.bass_music_control(h,8,0),1);ctx.stopAudio?.();
}
function formats(api=player,baseline=player) {
  let count=0;
  for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [0,0x200]) {
    compare(v.bytes,flag,api,baseline);const s=api.create(v.bytes,8000,flag|0x10000);
    const output=Buffer.concat([Buffer.from(api.pull(s,2048)),Buffer.from(api.pull(s,2048))]);
    assert.deepEqual(output,source.literalFormat(v,!!flag),v.name+' ALL independent literal PCM');
    assert.equal(api.pull(s,2048).length,0);api.dispose(s);count++;
  }
  for(const nna of [0,1,2,3])for(const flag of [0,4,0x200,0x204])for(const effect of [q.q(0x62),sd.sd(2,64,2),cell(19,0xe1),cell(19,0x61)]) {
    compare(sd.moduleBytes({nna:[nna,nna],random:[17,13],swing:[57,57],
      rows:[[sd.key()],[sd.key(64)],[effect],[cell(3,0)]]}),flag,api,baseline);count++;
  }
  console.log('PASS '+count+' private format/Q/SD/SE/S6/NNA/ramp/loop cases; complete state/events/RNG/PCM/rebuild/reset/dispose');
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music');
  const a=fixture(module);try {
    const {call,alloc,put}=a,raw=moduleBytes(),p=alloc(raw.length),path=alloc(64);
    assert.equal(call('BASS_Init',[-1,8000,0,0,0]),1);
    for(let tid=1;tid<=16;tid++) {
      const t=a.thread(tid);assert.equal(call('GetCurrentThreadId',[],t),tid);
      for(const [flag,loop,ramp] of flags)for(const file of [false,true]) {
        put(p,raw,t);put(path,Buffer.from('C:\\noninter.it\0'),t);
        a.vfs.files.set('c:\\noninter.it',{data:Buffer.from(raw),attrs:32});
        const n=a.records.length,h=call('BASS_MusicLoad',[file?0:1,file?path:p,0,0,file?0:raw.length,flag,8000],t);
        assert.equal(h>>>24,0xb3,'public admission '+flag);assert.equal(call('BASS_ErrorGetCode',[],t),0);
        assert.equal(a.records.length,n,'load produces no output');
        put(p,Buffer.alloc(raw.length,0xcc),t);a.vfs.files.get('c:\\noninter.it').data.fill(0xcc);
        const s=a.music().records.get(h);assert.deepEqual(Buffer.from(s.bytes),raw);assert.equal(s.loop,loop);assert.equal(s.ramp,ramp);
        assert.equal(call('BASS_ChannelPlay',[h,1],t),1);
        assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literal(4096,ramp),'ALL submitted literal PCM');
        const at=a.records.length;assert.equal(call('BASS_ChannelPlay',[h,1],t),1);
        assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literal(4096,ramp),'public restart');
        const live=clone(a.music()),voices=Object.keys(a.ctx._voices._map),outputs=a.records.length;
        for(const bad of unknown){assert.equal(call('BASS_MusicLoad',[1,p,0,0,raw.length,bad,8000],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),20);}
        assert.deepEqual(a.music(),live,'unknown combinations atomic records/next handle');assert.deepEqual(Object.keys(a.ctx._voices._map),voices);assert.equal(a.records.length,outputs);
        assert.equal(call('BASS_ChannelStop',[h],t),1);assert.equal(s.frame,0);
        assert.equal(call('BASS_MusicFree',[h],t),1);assert.equal(s.bytes,null);
        assert.equal(call('BASS_MusicFree',[h],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),5);
      }
    }
    // Independent literal format oracles precede any hashes. These end at C00,
    // including the bounded ramp tail, then remain drained at zero frames.
    for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [0x10000,0x10200]) {
      const ptr=alloc(v.bytes.length);put(ptr,v.bytes);
      const h=call('BASS_MusicLoad',[1,ptr,0,0,v.bytes.length,flag,8000]);assert.equal(h>>>24,0xb3);
      put(ptr,Buffer.alloc(v.bytes.length,0xcc));const n=a.records.length;assert.equal(call('BASS_ChannelPlay',[h,1]),1);
      assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),source.literalFormat(v,!!(flag&0x200)),v.name+' public ALL literal NONINTER');
      a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),0);assert.equal(call('BASS_MusicFree',[h]),1);
    }
    const song=sd.moduleBytes({speed:9,nna:[1,1],random:[17,13],swing:[57,57],
      rows:[[sd.key()],[sd.key(64)],[sd.sd(15,60,2,31),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]});
    const ptr=alloc(song.length);put(ptr,song);const h=call('BASS_MusicLoad',[1,ptr,0,0,song.length,0x10204,8000]);
    assert.equal(h>>>24,0xb3);put(ptr,Buffer.alloc(song.length,0xcc));call('BASS_ChannelPlay',[h,1]);
    let state=player.inspect(a.music().records.get(h));assert(state.voice.delayedNotes.some(d=>!d.fired));assert(state.voice.voices.filter(v=>v&&!v.ended).length>=2);
    const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});
    const saved=registry.save(),ms=a.ms,n=a.records.length;a.tick(400);
    const continuation=a.records.slice(n).map(r=>r.pcm),digest=registry.digests().audio;
    await registry.restore(saved);a.ms=ms;const m=a.records.length;a.tick(400);
    assert.deepEqual(a.records.slice(m).map(r=>r.pcm),continuation);assert.equal(registry.digests().audio,digest,'pending SD/live NNA full audio digest');
    state=player.inspect(a.music().records.get(h));assert.equal(state.mixer.interpolation,'nearest');
    const record=a.music().records.get(h);call('BASS_ChannelStop',[h]);assert.equal(record.frame,0);call('BASS_MusicFree',[h]);assert.equal(record.bytes,null);
    call('BASS_Free');assert.equal(a.music().records.size,0);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked PE public BASS TIDs1..16/all8 flags/memory+file destroyed before play/ALL literal PCM/22 Q+SD formats/C00 drain/restart/pending SD+live NNA snapshot/atomic negatives/stop/free');
}
function mutants() {
  for(const [name,from,to] of [
    ['wrong bit','~0x10307','~0x20304'],['overbroad','~0x10307','~0x1ffff'],
    ['discard loop','repeat: s.loop ? 100 : 0','repeat: 0'],
    ['discard ramp','ramp: !!s.ramp','ramp: false'],['ramp crossbit','!!(flags & 0x200)','!!(flags & 0x10000)'],
    ['loop crossbit','!!(flags & 4)','!!(flags & 0x200)'],
    ['default linear','ramp: !!s.ramp','ramp: !!s.ramp, interpolation: \'linear\''],
    ['retain input','new Uint8Array(bytes)','bytes'],
  ]) {
    const m=browser({'it-bass-player':[from,to]}).player;
    assert.throws(()=>{admission(m);transport(m);},'mutant must be RED: '+name);
  }
  const path=require('node:path'),{createRequire}=require('node:module');
  function load(file,change,overrides={}) {
    const filename=require.resolve(file),local=createRequire(filename),m={exports:{}};
    let text=fs.readFileSync(filename,'utf8');if(change){assert(text.includes(change[0]));text=text.replace(...change);}
    vm.runInThisContext('(function(require,module,exports,__filename,__dirname){'+text+'\n})',{filename})(p=>overrides[p]||local(p),m,m.exports,filename,path.dirname(filename));return m.exports;
  }
  const audio=load('../lib/host-audio',['music = _itBass.create','st.next++; music = _itBass.create']);
  const host=load('../lib/host-imports',null,{'./host-audio':audio});
  assert.throws(()=>atomicHost(host.createHostImports),'half-created handle/record mutant RED');
  console.log('PASS 9 semantic admission/quality/persistence/input/half-allocation mutants RED');
}
function suite() {
  admission();transport();formats();atomicHost();const b=browser();admission(b.player);transport(b.player);
  const raw=moduleBytes(),nearest=renderer.createRenderer(raw,8000),linear=renderer.createRenderer(raw,8000,{interpolation:'linear'});
  assert.notDeepEqual(nearest.render(17).pcm,linear.render(17).pcm,'optional JS linear remains distinct');nearest.dispose();linear.dispose();
  mutants();console.log('PASS documented NONINTER nearest admission; omitted defaults/schema unchanged; unsupported flags remain errors');
}
module.exports={flags,unknown,invalid,moduleBytes,literal,browser,admission,transport,compare,formats,atomicHost,publicSuite,suite};
if(require.main===module)suite();
