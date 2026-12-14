'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createMixer} = require('../lib/it-pcm-mixer');
const player = require('../lib/it-bass-player');
const {fixture,wire} = require('./test-bass-it-music');
const {createSnapshotRegistry} = require('../lib/snapshot/registry');
const {registerAudioPart} = require('../lib/snapshot/audio-part');
function dsp() {
  const loop={enabled:true,pingPong:false,start:0,end:64};
  const table={samples:[{index:1,length:64,pcm:new Int8Array(64).fill(64),bits:8,channels:1,
    present:true,c5Speed:8000,flags:17,loop,sustainLoop:{...loop,enabled:false}}]};
  const make=ramp=>createMixer(table,{sampleRate:8000,ramp});
  const start=(m,id=1)=>m.startVoice({id,sample:1,note:60,pitchCents:0,volume:1,pan:0});
  const m=make(true);start(m);
  assert.deepEqual([...m.render(8).pcm].filter((_,i)=>!(i%2)),[.0625,.125,.1875,.25,.3125,.375,.4375,.5]);
  m.updateVoice(1,{volume:.5,pan:256});
  assert.deepEqual([...m.render(8).pcm],[.4375,.03125,.375,.0625,.3125,.09375,.25,.125,.1875,.15625,.125,.1875,.0625,.21875,0,.25]);
  m.stopVoice(1);
  assert.deepEqual([...m.render(9).pcm].filter((_,i)=>i%2),[.21875,.1875,.15625,.125,.09375,.0625,.03125,0,0]);
  assert(m.getState().tails.every(x=>x===0));
  m.reset();start(m);assert.equal(m.render(1).pcm[0],.0625);
  // Retarget mid-ramp from its actual current gain, never its previous target.
  m.updateVoice(1,{volume:0});assert.equal(m.render(1).pcm[0],.0546875);
  m.stop();assert.throws(()=>m.render(1));m.reset();start(m);assert.equal(m.render(1).pcm[0],.0625);
  const plain=make(false);start(plain);assert.equal(plain.render(1).pcm[0],.5);
  function route(parts) {const x=make(true);start(x);const out=[];
    for(const n of parts)out.push(...x.render(n).pcm);x.stopVoice(1);start(x,2);
    for(const n of parts)out.push(...x.render(n).pcm);return {out,state:x.getState()};}
  assert.deepEqual(route([17]),route([1,2,3,4,7]),'partition including overlapping retired/new voice');
  // Physical end emits exactly one event and starts its tail at the next frame.
  const endTable={samples:[{...table.samples[0],length:2,pcm:new Int8Array([64,64]),flags:1,loop:{...loop,enabled:false}}]};
  const end=createMixer(endTable,{sampleRate:8000,ramp:true});start(end);
  const e=end.render(12);assert.equal(e.ended.length,1);assert.equal(e.ended[0].frame,2);
  assert.deepEqual([...e.pcm].filter((_,i)=>!(i%2)),[.0625,.125,.109375,.09375,.078125,.0625,.046875,.03125,.015625,0,0,0]);
  console.log('PASS literal ramp start/gain/pan/retarget/cut/physical end/overlap/partition/reset; fixed tail ring');
}
function rendererSuite() {
  const {createRenderer}=require('../lib/it-renderer');
  const {moduleBytes,cell}=require('./test-it-renderer');
  for(const nna of [0,1,2,3]) {
    const raw=moduleBytes({speed:1,nna:[nna,0],channelPan:0,
      rows:[[cell(null,null,60,1)],[cell(null,null,60,2)],[cell(null,null,254)]],
      samples:[{pcm:[64,64,64,64]},{pcm:[-64,-64,-64,-64]}]});
    const a=createRenderer(raw,8000,{ramp:true}),b=createRenderer(raw,8000,{ramp:true}),plain=createRenderer(raw,8000);
    const whole=a.render(10248),parts=[1,7,151,1,3,155,2,160,9760,8].flatMap(n=>[...b.render(n).pcm]);
    assert.deepEqual([...whole.pcm],parts,'NNA/end partition '+nna);
    const no=plain.render(10240);assert.deepEqual(whole.events,no.events,'ramp preserves ticks/voices/RNG '+nna);
    assert.equal(whole.musicFrames,10248,'finite song release tail');assert.equal(a.render(1).status,'ended');
    a.reset();assert.deepEqual(a.render(10248).pcm,whole.pcm);a.dispose();b.dispose();plain.dispose();
  }
  // Rebuild at every offset inside a tail using only serialized input/frontier.
  const raw=wire();for(const frame of [...Array.from({length:16},(_,i)=>315+i),...Array.from({length:16},(_,i)=>475+i)]) {
    const s=player.create(raw,8000,0x204);player.pull(s,frame);
    const copy={...s,bytes:new Uint8Array(s.bytes)};
    assert.deepEqual(player.pull(s,31),player.pull(copy,31),'frontier reconstruct '+frame);
    player.dispose(s);player.dispose(copy);
  }
  console.log('PASS renderer NNA0..3/song-tail/chunk partition/unchanged events/reset/frontier tail reconstruction');
}
async function publicSuite(module) {
  const a=fixture(module);try {
    const {call,alloc,put,e}=a,raw=wire(),p=alloc(raw.length),path=alloc(64);put(p,raw);
    put(path,Buffer.from('C:\\ramp.it\0'));a.vfs.files.set('c:\\ramp.it',{data:Buffer.from(raw),attrs:32});
    assert.equal(call('BASS_Init',[-1,8000,0,0,0]),1);
    for(const flag of [0x400,0x604,0x800000,0x80000000]) {assert.equal(call('BASS_MusicLoad',[1,p,0,0,raw.length,flag,8000]),0);assert.equal(call('BASS_ErrorGetCode'),20);}
    for(let tid=1;tid<=16;tid++) {
      const t=a.thread(tid);assert.equal(call('GetCurrentThreadId',[],t),tid);
      for(const file of [false,true]) {
        const h=call('BASS_MusicLoad',[file?0:1,file?path:p,0,0,file?0:raw.length,0x204,8000],t);
        assert.equal(h>>>24,0xb3,'original LOOP+RAMP handle');assert.equal(call('BASS_ChannelPlay',[h,1],t),1);
        let s=a.music().records.get(h);assert.equal(s.ramp,true);
        const b=a.records.at(-2).pcm;assert.deepEqual([b.readInt16LE(0),b.readInt16LE(4),b.readInt16LE(8),b.readInt16LE(12)],[1024,1024,-1536,-4096]);
        const baseline=player.create(raw,8000,4);const plain=Buffer.from(player.pull(baseline,2048));player.dispose(baseline);
        assert(!b.equals(plain),'flag changes actual submitted PCM');
        call('BASS_ChannelPause',[h],t);const f=s.frame;a.tick(100);assert.equal(s.frame,f);
        call('BASS_ChannelPlay',[h,0],t);a.tick(25);assert(s.frame>f);
        const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const saved=registry.save();
        const n=a.records.length;a.tick(37);const expected=a.records.slice(n).map(r=>r.pcm.toString('hex'));
        await registry.restore(saved);s=a.music().records.get(h);const n2=a.records.length;a.ms-=37;a.tick(37);
        assert.deepEqual(a.records.slice(n2).map(r=>r.pcm.toString('hex')),expected,'snapshot replays ramp history/tails');
        const n3=a.records.length;call('BASS_ChannelPlay',[h,1],t);assert(a.records[n3].pcm.equals(b),'restart PCM');
        assert(a.ctx._voices._map[s.voice].bytesWritten-a.ctx._voices.getPos(s.voice)<=16384);
        call('BASS_ChannelStop',[h],t);assert.equal(s.frame,0);assert.equal(call('BASS_MusicFree',[h],t),1);assert.equal(s.bytes,null);
      }
    }
    const exercise=ptr=>{put(ptr,raw);const h=call('BASS_MusicLoad',[1,ptr,0,0,raw.length,0x204,8000]);assert.equal(h>>>24,0xb3);assert.equal(call('BASS_ChannelPlay',[h,1]),1);assert.equal(a.records.at(-2).pcm.readInt16LE(0),1024);call('BASS_MusicFree',[h]);};
    const heap=call('HeapCreate',[0x04000000,4096,0]),q1=call('HeapAlloc',[heap,8,8192]),q2=call('HeapAlloc',[heap,8,8192]);
    assert.equal(q2,q1+8192);exercise(q2-128);call('HeapFree',[heap,0,q2]);call('HeapFree',[heap,0,q1]);call('HeapDestroy',[heap]);
    for(const va of [0x30000000,0x31000000,0x30010000])assert.equal(call('VirtualAlloc',[va,65536,0x3000,4]),va);
    assert.notEqual(e.guest_to_wasm(0x30010000),e.guest_to_wasm(0x30000000)+65536);exercise(0x30010000-128);
    put(0x30010000-4,Buffer.from('C:\\ramp.it\0'));const fh=call('BASS_MusicLoad',[0,0x30010000-4,0,0,0,0x204,8000]);assert.equal(fh>>>24,0xb3);call('BASS_MusicFree',[fh]);
    for(const va of [0x30000000,0x31000000,0x30010000])call('VirtualFree',[va,0,0x8000]);
    console.log('PASS checked public x86 0x204 memory/file TIDs1..16/real PCM/queue/pause/restart/snapshot/free/failclosed');
  }finally{a.close();}
}
if(require.main===module)(async()=>{dsp();rendererSuite();const module=await WebAssembly.compile(fs.readFileSync(process.env.WINE_WASM||'build/wine-assembly.wasm'));await publicSuite(module);await require('./test-bass-it-music').audioSuite(module,0x204);})().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={dsp,rendererSuite,publicSuite};
