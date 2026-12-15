'use strict';
// Authored Windows emulator audio fixtures; no reference DLL or game inputs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {createRequire} = require('node:module');
const player = require('../lib/it-bass-player');
const renderer = require('../lib/it-renderer');
const noninter = require('./test-bass-music-noninter-6204.cjs');
const {cell} = require('./test-it-renderer');
const sd = require('./test-it-note-delay-6184.cjs');
const q = require('./test-it-retrigger-6172.cjs');
const clone = x => structuredClone(x);
// Literal ABI table: FLOAT x LOOP x RAMP x NONINTER, independent of masks.
const flags = [0x100,0x104,0x300,0x304,0x10100,0x10104,0x10300,0x10304];
const bad = [...noninter.unknown,0x101,0x1008,0x108,0x110,0x180,0x500,0x10305,0x10308,0x1030c,0x40000100];
function moduleBytes(o={}) {return noninter.moduleBytes(o);}
function literal(count,ramp=false,c5=8363) {
  // Four signed 8-bit source samples, hard left, nearest C5 cursor. These words
  // are IEEE-754 encodings, not expected values computed by production code.
  const words=[0x3e800000,0x3e000000,0xbe000000,0xbe800000],b=Buffer.alloc(count*8);
  const rampWords=[0x3d000000,0x3d000000,0xbd400000,0xbe000000,0x3e200000,0x3dc00000,0xbde00000,0xbe800000];
  let cursor=0;
  for(let f=0;f<count;f++){b.writeUInt32LE(ramp&&f<8?rampWords[f]:words[Math.min(3,Math.floor(cursor+.5))],f*8);cursor=(cursor+c5/8000)%4;}
  return b;
}
function stereoModule(){
  const b=moduleBytes({samples:[{pcm:[-128,0,64,127]},{pcm:[127,64,0,-128]}],
    rows:[Array.from({length:8},(_,i)=>cell(null,null,60,i<4?1:2,64,i))]});
  b.fill(0,64,68);b.fill(64,68,72);return b;
}
function stereoLiteral(count){
  // IT pan 64 becomes 255: right voices retain 1/256 left gain.
  // L = [-2,0,1,127/64] + [127/64,1,0,-2]/256;
  // R = [127/64,1,0,-2] * 255/256.
  const left=[0xbfff0200,0x3b800000,0x3f800000,0x3ffd0000],right=[0x3ffd0200,0x3f7f0000,0,0xbfff0000],out=Buffer.alloc(count*8);let cursor=0;
  for(let f=0;f<count;f++){const i=Math.min(3,Math.floor(cursor+.5));out.writeUInt32LE(left[i],f*8);out.writeUInt32LE(right[i],f*8+4);cursor=(cursor+8363/8000)%4;}return out;
}
function load(file,change,overrides={}) {
  const filename=require.resolve(file),local=createRequire(filename),m={exports:{}};
  let text=fs.readFileSync(filename,'utf8');
  if(change){assert(text.includes(change[0]),'mutation anchor '+change[0]);text=text.replace(...change);}
  vm.runInThisContext('(function(require,module,exports,__filename,__dirname){'+text+'\n})',{filename})(p=>overrides[p]||local(p),m,m.exports,filename,path.dirname(filename));
  return m.exports;
}
function admission(api=player) {
  for(const flag of flags){const s=api.create(moduleBytes(),8000,flag);assert.equal(s.float,true);assert.equal(s.loop,!!(flag&4));assert.equal(s.ramp,!!(flag&0x200));api.dispose(s);}
  for(const flag of [...bad,...noninter.invalid])assert.throws(()=>api.create(moduleBytes(),8000,flag),e=>e.bassError===20,'unsupported/incompatible '+String(flag));
  for(const [flag] of noninter.flags){const s=api.create(moduleBytes(),8000,flag);assert.equal(Object.hasOwn(s,'float'),false,'no absent-format schema field');api.dispose(s);}
}
function boundary(change) {
  // Independent boundary oracle includes stereo, signed zero, endpoints,
  // overrange and a fraction which would be lost by a PCM16 intermediate.
  const pcm=new Float32Array([-4,4,-2,2,-1,1,-0,0,1/32768,-1/32768,1/65536,-1/65536]);
  const words=[0xc0000000,0x40000000,0xbf800000,0x3f800000,0xbf000000,0x3f000000,0x80000000,0,0x37800000,0xb7800000,0x37000000,0xb7000000];
  const fake={createRenderer(){return {render(){return {pcm,musicFrames:6,endFrame:6,status:'ended'};},dispose(){},getState(){return {};}};}};
  const api=load('../lib/it-bass-player',change,{'./it-renderer':fake}),s=api.create(new Uint8Array(1),8000,0x100),b=Buffer.from(api.pull(s,6));
  assert.equal(b.length,48);assert.deepEqual(Array.from({length:12},(_,i)=>b.readUInt32LE(i*4)),words,'ALL literal IEEE754LE words; no premature clip/quantize');
  assert.equal(s.frame,6);assert(s.ended);api.reset(s);assert(s.float);api.dispose(s);
  const t=api.create(new Uint8Array(1),8000,0),pcm16=Buffer.from(api.pull(t,6));
  assert.deepEqual(Array.from({length:12},(_,i)=>pcm16.readInt16LE(i*2)),[-32768,32767,-32768,32767,-16384,16384,0,0,0,0,0,0],'unchanged PCM16 clipping/truncation');api.dispose(t);
}
function transport(api=player) {
  const stereo=api.create(stereoModule(),8000,0x100);assert.deepEqual(Buffer.from(api.pull(stereo,2048)),stereoLiteral(2048),'actual stereo endpoints/overrange ALL literal words');api.dispose(stereo);
  for(const flag of flags){
    const raw=moduleBytes(),input=Buffer.from(raw),s=api.create(input,8000,flag);input.fill(0xcc);
    assert.deepEqual(Buffer.from(s.bytes),raw);assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,!!(flag&0x200)));
    const saved=clone(s),expected=api.pull(s,31);assert.deepEqual(Buffer.from(api.pull(saved,31)),Buffer.from(expected));assert.deepEqual(clone(api.inspect(saved)),clone(api.inspect(s)));
    api.reset(s);assert(s.float);assert.deepEqual(Buffer.from(api.pull(s,2048)),literal(2048,!!(flag&0x200)));
    for(let i=0;i<4;i++)api.pull(s,2048);
    assert.equal(api.pull(s,2048).length,((flag&4)?2048:((flag&0x200)?8:0))*8,'FLOAT loop/ramp end frame accounting');assert.equal(s.ended,!(flag&4));
    api.dispose(saved);api.dispose(s);assert(s.float);assert.equal(s.bytes,null);
  }
  let count=0;
  for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [0x100,0x300]) {
    const s=api.create(v.bytes,8000,flag),r=renderer.createRenderer(v.bytes,8000,{ramp:!!(flag&0x200)});
    for(const n of [1,7,151,1,160,1,319,2,160,640,8,2048]){
      const b=Buffer.from(api.pull(s,n)),out=r.render(n);assert.equal(b.length,out.musicFrames*8);
      for(let i=0;i<out.musicFrames*2;i++)assert.equal(b.readFloatLE(i*4),Math.fround(out.pcm[i]/2));
      assert.deepEqual(clone(api.inspect(s)),clone(r.getState()),'complete state/events/RNG');
      const copy=clone(s),next=clone(s);assert.deepEqual(api.pull(copy,17),api.pull(next,17));api.dispose(copy);api.dispose(next);
    }api.dispose(s);r.dispose();count++;
  }
  for(const flag of [0x100,0x300]){
    const s=api.create(moduleBytes({c5:[8000,8000],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]}),8000,flag),b=Buffer.from(api.pull(s,2048));
    assert.equal(b.length,(320+(flag===0x300?8:0))*8);assert(s.ended);assert.equal(api.pull(s,2048).length,0);
    if(flag===0x300)assert.deepEqual(Array.from({length:8},(_,i)=>b.readUInt32LE((320+i)*8)),[0xbe600000,0xbe400000,0xbe200000,0xbe000000,0xbdc00000,0xbd800000,0xbd000000,0]);
    api.dispose(s);
  }
  console.log('PASS FLOAT literal output/persistence/C00 tail/drain and '+count+' format state/events/RNG/rebuild cases');
}
function fakeAudioContext(){
  const buffers=[],sources=[],node=()=>({connect(){},disconnect(){}}),param=()=>({value:1});
  return {currentTime:0,state:'running',sampleRate:8000,destination:node(),buffers,sources,
    createGain(){return {...node(),gain:param()};},createStereoPanner(){return {...node(),pan:param()};},
    createBuffer(ch,n,rate){const planes=Array.from({length:ch},()=>new Float32Array(n)),b={numberOfChannels:ch,length:n,sampleRate:rate,duration:n/rate,getChannelData:i=>planes[i]};buffers.push(b);return b;},
    createBufferSource(){const s={...node(),playbackRate:param(),start(at,offset=0){this.at=at;this.offset=offset;},stop(){this.stopped=true;}};sources.push(s);return s;},
    addEventListener(){},removeEventListener(){},advance(dt){this.currentTime+=dt;for(const s of sources)if(!s.done&&s.at!==undefined&&s.at+s.buffer.duration-s.offset<=this.currentTime){s.done=true;s.onended?.();}},close(){this.state='closed';return Promise.resolve();}};
}
function consumer(createHostImports=require('../lib/host-imports').createHostImports) {
  const ac=fakeAudioContext(),memory=new ArrayBuffer(1024*1024),ctx={getMemory:()=>memory,_audioCtx:ac,sharedAudio:{audioClockMs:()=>0}},h=createHostImports(ctx).host;
  try{
    const raw=moduleBytes();new Uint8Array(memory,32,raw.length).set(raw);
    const handle=h.bass_music_load(32,raw.length,0x100,8000)>>>0;assert.equal(handle>>>24,0xb3);assert.equal(h.bass_music_control(handle,0,1),1);
    const s=ctx._bassMusicSnapshot.capture().records.get(handle),v=ctx._voices._map[s.voice];
    assert.equal(v.bits,32);assert.equal(v.channels,2);assert.equal(s.frame,4096);assert.equal(v.bytesWritten,32768);assert.equal(ac.buffers.length,2);
    const expected=literal(4096);
    ac.buffers.forEach((b,j)=>{assert.equal(b.length,2048);for(let f=0;f<b.length;f++){assert.equal(b.getChannelData(0)[f],expected.readFloatLE((j*2048+f)*8));assert.equal(b.getChannelData(1)[f],0);}});
    const before=clone(ctx._bassMusicSnapshot.capture());for(const flag of bad){assert.equal(h.bass_music_load(32,raw.length,flag,8000),-20);assert.deepEqual(ctx._bassMusicSnapshot.capture(),before);}
    // Test actual downstream consumer with independently authored stereo words,
    // a nonzero byte offset and overrange. It must neither clip nor rescale.
    const b=Buffer.from('000000c000000040000080bf0000803f000000800000000000008037000080b7','hex'),id=ctx._voices.open(8000,2,32);
    ctx._voices.writeStream(id,3,b.length,Buffer.concat([Buffer.alloc(3,0xcc),b]));const last=ac.buffers.at(-1);
    assert.equal(last.length,4);assert.deepEqual(Array.from(last.getChannelData(0)),[-2,-1,-0,1/65536]);assert.deepEqual(Array.from(last.getChannelData(1)),[2,1,0,-1/65536]);ctx._voices.close(id);
    const frame=s.frame;h.bass_music_control(0,5,0);h.bass_music_control(handle,3,0);assert.equal(s.frame,frame);h.bass_music_control(0,4,0);assert.equal(s.float,true);
    h.bass_music_control(handle,2,0);assert.equal(s.frame,0);assert(s.float);h.bass_music_control(handle,0,1);assert.equal(ctx._voices._map[s.voice].bits,32);
    h.bass_music_control(handle,8,0);assert.equal(s.bytes,null);
  }finally{ctx.stopAudio?.();}
}
async function publicSuite(module){
  const {fixture}=require('./test-bass-it-music'),ac=fakeAudioContext(),a=fixture(module,ac);
  try{
    const {call,alloc,put}=a,raw=moduleBytes(),p=alloc(raw.length),name=alloc(64);assert.equal(call('BASS_Init',[-1,8000,0,0,0]),1);
    for(let tid=1;tid<=16;tid++){const t=a.thread(tid);assert.equal(call('GetCurrentThreadId',[],t),tid);
      for(const flag of flags)for(const file of [false,true]){
        put(p,raw,t);put(name,Buffer.from('C:\\float.it\0'),t);a.vfs.files.set('c:\\float.it',{data:Buffer.from(raw),attrs:32});
        const n=a.records.length,h=call('BASS_MusicLoad',[file?0:1,file?name:p,0,0,file?0:raw.length,flag,8000],t);assert.equal(h>>>24,0xb3);assert.equal(call('BASS_ErrorGetCode',[],t),0);assert.equal(a.records.length,n);
        put(p,Buffer.alloc(raw.length,0xcc),t);a.vfs.files.get('c:\\float.it').data.fill(0xcc);
        const s=a.music().records.get(h);assert.deepEqual(Buffer.from(s.bytes),raw);assert(s.float);
        assert.equal(call('BASS_ChannelPlay',[h,1],t),1);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),literal(4096,!!(flag&0x200)),'ALL submitted public FLOAT bytes');
        const v=a.ctx._voices._map[s.voice];assert.equal(v.bits,32);assert.equal(v.channels,2);assert.equal(v.bytesWritten,32768);assert.equal(s.frame,4096);
        const live=clone(a.music()),outputs=a.records.length;for(const f of bad){assert.equal(call('BASS_MusicLoad',[1,p,0,0,raw.length,f,8000],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),20);}assert.deepEqual(a.music(),live);assert.equal(a.records.length,outputs);
        const at=a.records.length;assert.equal(call('BASS_ChannelPlay',[h,1],t),1);assert.equal(call('BASS_ErrorGetCode',[],t),0);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),literal(4096,!!(flag&0x200)));
        call('BASS_Pause',[],t);const frame=s.frame;a.tick(100);assert.equal(s.frame,frame);call('BASS_Start',[],t);assert(s.float);
        call('BASS_ChannelStop',[h],t);assert.equal(s.frame,0);assert(s.float);assert.equal(call('BASS_MusicFree',[h],t),1);assert.equal(s.bytes,null);assert.equal(call('BASS_ChannelPlay',[h,1],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),5);
      }
    }
    for(const flag of [0x100,0x300]){
      const bytes=moduleBytes({c5:[8000,8000],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]});put(p,bytes);const h=call('BASS_MusicLoad',[1,p,0,0,bytes.length,flag,8000]),n=a.records.length;call('BASS_ChannelPlay',[h,1]);
      const out=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.equal(out.length,(320+(flag===0x300?8:0))*8);assert.deepEqual(out.subarray(0,320*8),literal(320,flag===0x300,8000));
      if(flag===0x300)assert.deepEqual(Array.from({length:8},(_,i)=>out.readUInt32LE((320+i)*8)),[0xbe600000,0xbe400000,0xbe200000,0xbe000000,0xbdc00000,0xbd800000,0xbd000000,0]);
      a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),0);assert.equal(a.records.length,n+1);call('BASS_MusicFree',[h]);
    }
    const stereo=stereoModule(),sp=alloc(stereo.length);put(sp,stereo);const sh=call('BASS_MusicLoad',[1,sp,0,0,stereo.length,0x100,8000]),sn=a.records.length,ab=ac.buffers.length;put(sp,Buffer.alloc(stereo.length,0xcc));call('BASS_ChannelPlay',[sh,1]);
    const stereoExpected=stereoLiteral(4096);assert.deepEqual(Buffer.concat(a.records.slice(sn).map(r=>r.pcm)),stereoExpected);
    ac.buffers.slice(ab).forEach((b,j)=>{for(let f=0;f<b.length;f++)for(let ch=0;ch<2;ch++)assert.equal(b.getChannelData(ch)[f],stereoExpected.readFloatLE((j*2048+f)*8+ch*4),'actual downstream stereo/endpoints/overrange');});call('BASS_MusicFree',[sh]);
    for(const source of [q,sd])for(const v of source.formatVectors())for(const flag of [0x10100,0x10300]){
      const ptr=alloc(v.bytes.length);put(ptr,v.bytes);const h=call('BASS_MusicLoad',[1,ptr,0,0,v.bytes.length,flag,8000]);assert.equal(h>>>24,0xb3);put(ptr,Buffer.alloc(v.bytes.length,0xcc));
      const r=renderer.createRenderer(v.bytes,8000,{ramp:!!(flag&0x200)}),n=a.records.length;call('BASS_ChannelPlay',[h,1]);
      const out=Buffer.concat(a.records.slice(n).map(r=>r.pcm));let byte=0;
      for(let part=0;part<2;part++){const ref=r.render(2048);for(let i=0;i<ref.musicFrames*2;i++)assert.equal(out.readFloatLE(byte+i*4),Math.fround(ref.pcm[i]/2));byte+=ref.musicFrames*8;}assert.equal(out.length,byte);
      const submitted=a.records.length;a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),0);assert.equal(a.records.length,submitted);call('BASS_MusicFree',[h]);r.dispose();
    }
    const song=sd.moduleBytes({speed:9,nna:[1,1],random:[17,13],swing:[57,57],rows:[[sd.key()],[sd.key(64)],[sd.sd(15,60,2,31),cell(19,0x6f,null,null,null,1)],[cell(3,0)]]}),ptr=alloc(song.length);put(ptr,song);
    const h=call('BASS_MusicLoad',[1,ptr,0,0,song.length,0x10304,8000]);assert.equal(h>>>24,0xb3);put(ptr,Buffer.alloc(song.length,0xcc));call('BASS_ChannelPlay',[h,1]);
    let s=a.music().records.get(h),state=player.inspect(s);assert(state.voice.delayedNotes.some(d=>!d.fired));assert(state.voice.voices.filter(v=>v&&!v.ended).length>=2);
    const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part'),registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});
    const saved=registry.save(),ms=a.ms,n=a.records.length;a.tick(400);const continuation=a.records.slice(n).map(r=>r.pcm),digest=registry.digests().audio;
    await registry.restore(saved);a.ms=ms;const m=a.records.length;a.tick(400);assert.deepEqual(a.records.slice(m).map(r=>r.pcm),continuation);assert.equal(registry.digests().audio,digest);
    s=a.music().records.get(h);assert(s.float);assert.equal(a.ctx._voices._map[s.voice].bits,32);assert.equal(player.inspect(s).mixer.interpolation,'nearest');
    call('BASS_Stop');assert.equal(s.frame,0);assert(s.float);call('BASS_Start');call('BASS_ChannelPlay',[h,1]);assert.equal(a.ctx._voices._map[s.voice].bits,32);call('BASS_Free');assert.equal(a.music().records.size,0);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}
  console.log('PASS checked PE/TIDs1..16/8 FLOAT combinations/memory-file destroyed/ALL output/restart/error atomics/pause/C00/snapshot pendingSD+liveNNA/stopfree');
}
function mutants(){
  for(const [name,from,to] of [
    ['bit','~0x10307','~0x10204'],['blanket','~0x10307','~0x1ffff'],['endian','out.pcm[i] / 2, true','out.pcm[i] / 2, false'],
    ['scale','out.pcm[i] / 2','out.pcm[i]'],['quantize','out.pcm[i] / 2','Math.trunc(out.pcm[i]*16384)/32768'],
    ['clip','out.pcm[i] / 2','Math.max(-1,Math.min(1,out.pcm[i]/2))'],['width','out.musicFrames * 8','out.musicFrames * 4'],
    ['default PCM16 scale','out.pcm[i] * 16384','out.pcm[i] * 32768'],
    ['rebuild loses FLOAT','if (e) e.renderer.dispose();','if (s.frame) delete s.float; if (e) e.renderer.dispose();'],
    ['default field','if (flags & 0x100) s.float = true','s.float = !!(flags & 0x100)'],['reset persistence','s.frame = 0; s.ended = false','delete s.float; s.frame = 0; s.ended = false'],
  ]){const change=[from,to];assert.throws(()=>{const api=load('../lib/it-bass-player',change);admission(api);boundary(change);transport(api);},'mutant RED '+name);}
  for(const [name,from,to] of [
    ['voice width','s.float ? 32 : 16','16'],['frame accounting','s.float ? 8 : 4','4'],
    ['consumer width','floats.getFloat32(off, true)','floats.getFloat32(off, false)'],['double scaling','dst[i] = floats.getFloat32(off, true)','dst[i] = floats.getFloat32(off, true) / 32768'],
  ]){const audio=load('../lib/host-audio',[from,to]),host=load('../lib/host-imports',null,{'./host-audio':audio});assert.throws(()=>consumer(host.createHostImports),'consumer mutant RED '+name);}
  console.log('PASS 15 semantic flag/format/scale/endian/precision/clip/width/default/rebuild/reset/transport/consumer mutants RED');
}
function suite(){admission();boundary();transport();consumer();const b=noninter.browser();admission(b.player);transport(b.player);mutants();console.log('PASS FLOAT contract; PCM16 default schema preserved');}
module.exports={flags,bad,moduleBytes,literal,load,admission,boundary,transport,consumer,publicSuite,suite,fakeAudioContext};
if(require.main===module)suite();
