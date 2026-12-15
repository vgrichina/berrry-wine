'use strict';
// Public authored x86 calls into the normal emulator. All IT bytes are authored
// here/in the IT wire fixture helpers; no original game or retained run input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {createHostImports} = require('../lib/host-imports');
const {VirtualFS} = require('../lib/filesystem');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {systemOperation} = require('../lib/shared-heap');
const {moduleBytes, cell} = require('./test-it-renderer');
const player = require('../lib/it-bass-player');
const {createSnapshotRegistry} = require('../lib/snapshot/registry');
const {registerAudioPart} = require('../lib/snapshot/audio-part');
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const names = ['BASS_Init','BASS_MusicLoad','BASS_MusicFree','BASS_ChannelPlay','BASS_ChannelPause',
  'BASS_ChannelStop','BASS_ChannelIsActive','BASS_Pause','BASS_Start','BASS_Stop','BASS_Free','BASS_ErrorGetCode'];
const pe = new MiniPe({imports:{'BASS.dll':names,'KERNEL32.dll':['SetLastError','GetLastError',
  'GetCurrentThreadId','VirtualAlloc','VirtualFree','HeapCreate','HeapAlloc','HeapFree','HeapDestroy']}});
pe.label('entry');pe.ret();const image=pe.build('entry');
function fixture(module, audioContext = null) {
  const memory = new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  let ms=0; const sharedAudio={audioClockMs:()=>ms};
  const vfs=new VirtualFS(), contexts=[], allocations=[], records=[];
  function instance(tid) {
    const ctx={_audioCtx:audioContext,getMemory:()=>memory.buffer,vfs,sharedAudio,threadId:tid===1?0:tid,sharedHeapOperation:systemOperation};
    const imports=createHostImports(ctx); imports.host.memory=memory;
    const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;contexts.push(ctx);return {ctx,e,imports};
  }
  const first=instance(1),{e,ctx}=first;
  new Uint8Array(memory.buffer).set(image,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'public LoadPE entry check');e.set_api_log(0);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const put=(p,b,t=e)=>{for(let i=0;i<b.length;i++)t.guest_write8(p+i,b[i]);};
  const pc=alloc(256),stack=alloc(512)+256;
  function call(name,args=[],t=e) {
    const b=[];for(const a of [...args].reverse())b.push(0x68,...word(a));
    b.push(0xff,0x15,...word(pe.iat.get(name)),0xc3); put(pc,Buffer.from(b),t);t.invalidate_code_range(pc,256);
    t.guest_write32(stack,0); t.clear_yield();t.set_esp(stack);t.set_eip(pc);
    for(let i=0;i<32&&t.get_eip();i++)t.run(128);
    assert.equal(t.get_eip(),0,'bounded x86 return '+name);assert.equal(t.get_yield_reason(),0);
    assert.equal(t.get_esp()>>>0,stack+4,'stdcall '+name);
    return t.get_eax()>>>0;
  }
  const original=ctx._voices.writeStream;
  ctx._voices.writeStream=function(id,ptr,len,privatePCM){
    records.push({id,pcm:Buffer.from(privatePCM || new Uint8Array(memory.buffer,ptr,len))});
    return original.call(this,id,ptr,len,privatePCM);
  };
  const music=()=>ctx._bassMusicSnapshot.capture();
  return {e,ctx,first,vfs,memory,call,put,alloc,records,music,
    tick(dt=100){ms+=dt;if(audioContext && audioContext.state==='running') audioContext.advance(dt/1000);first.imports.host.wave_out_pump_completions?.();
      // HostImports exposes the same completion pump on ctx.
      ctx.pumpAudioCompletions?.();
      for(const h of music().records.keys())call('BASS_ChannelIsActive',[h]);},
    get ms(){return ms;},set ms(n){ms=n;},
    thread(tid){if(tid===1)return e;const t=instance(tid).e;
      t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);return t;},
    close(){for(const c of contexts)c.stopAudio?.();for(const p of allocations.reverse())e.guest_free(p);vfs.closeAllDiskHandles();},
  };
}
function wire() {
  return moduleBytes({speed:1,c5:[8000,8000],channelPan:0,
    samples:[{pcm:[64,32,-32,-64],pan:128,volume:64},{pcm:[-64,-32,32,64],volume:64}],
    envelopes:[[1,'volume',[[0,64],[1,32],[2,0]],1]],
    rows:[[cell(null,null,60,1)],[],[],[cell(null,null,60,2)]]});
}
async function suite(module) {
  const a=fixture(module);let b;
  try {
    const {call,put,alloc,e,ctx}=a, raw=wire(),data=alloc(raw.length+8),path=alloc(64);
    put(data,Buffer.concat([Buffer.alloc(7,0xa7),raw]));put(path,Buffer.from('C:\\authored.it\0'));
    a.vfs.files.set('c:\\authored.it',{data:Buffer.from(raw),attrs:32});
    assert.equal(call('BASS_MusicLoad',[1,data,7,0,raw.length,0,8000]),0);
    assert.equal(call('BASS_ErrorGetCode'),8);
    assert.equal(call('BASS_Init',[-1,8000,0,0,0]),1);
    call('SetLastError',[0x76543210]);
    const load=(t=e,p=data)=>call('BASS_MusicLoad',[1,p,7,0,raw.length,0,8000],t);
    const h=load();assert.equal(h>>>24,0xb3,'real owned HMUSIC after parsing');
    assert.equal(call('GetLastError'),0x76543210);assert.equal(a.music().records.size,1);
    assert.equal(a.music().records.get(h).frame,0,'load does not render');assert.equal(a.records.length,0);
    assert.equal(call('BASS_ChannelIsActive',[h]),0);
    assert.equal(call('BASS_ChannelPlay',[h,0]),1);
    const s=a.music().records.get(h),v=()=>ctx._voices._map[s.voice];
    assert.equal(s.frame,4096);assert.equal(a.records.length,2);
    assert.ok(a.records.every(r=>r.pcm.length<=player.CHUNK*4));
    const pcm=Buffer.concat(a.records.map(r=>r.pcm));
    // C5=output rate, hard left, volume 64, mixVolume48: signed8 *128.
    assert.deepEqual(Array.from({length:16},(_,i)=>pcm.readInt16LE(i*2)),
      [8192,0,4096,0,-4096,0,-8192,0,8192,0,4096,0,-4096,0,-8192,0]);
    assert.deepEqual([pcm.readInt16LE(160*4),pcm.readInt16LE(320*4)],[4096,0], 'literal envelope ticks');
    a.ms=17;const p=v().bytesWritten-ctx._voices.getPos(s.voice);assert(p>0&&p<16384);
    const frontier=s.frame;
    assert.equal(call('BASS_ChannelPlay',[h,0]),1);assert(s.frame>=frontier);
    assert.equal(call('BASS_ChannelPause',[h]),1);const pausedPos=ctx._voices.getPos(s.voice),pausedFrame=s.frame;
    a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[h]),3);assert.equal(ctx._voices.getPos(s.voice),pausedPos);assert.equal(s.frame,pausedFrame);
    assert.equal(call('BASS_ChannelPlay',[h,0]),1);a.tick(50);assert(ctx._voices.getPos(s.voice)>pausedPos);assert(s.frame>pausedFrame);
    assert(v().bytesWritten-ctx._voices.getPos(s.voice)<=16384,'bounded queue');
    assert.equal(call('BASS_Pause'),1);const globalFrame=s.frame;a.tick(1000);assert.equal(s.frame,globalFrame);
    assert.equal(call('BASS_Start'),1);a.tick(20);assert(s.frame>globalFrame);
    const n=a.records.length;assert.equal(call('BASS_ChannelPlay',[h,1]),1);assert.equal(s.frame,4096);
    assert(Buffer.concat(a.records.slice(n).map(r=>r.pcm)).equals(pcm),'restart restores seed/transport/PCM');
    const h2=call('BASS_MusicLoad',[0,path,0,0,0,0,8000]);assert.notEqual(h2,h);assert.equal(h2>>>24,0xb3);
    // File ranges use the same VFS authority as whole-file loads.
    a.vfs.files.set('c:\\authored.it',{data:Buffer.concat([Buffer.alloc(7),raw,Buffer.alloc(3)]),attrs:32});
    const ranged=call('BASS_MusicLoad',[0,path,7,0,raw.length,4,8000]);assert.equal(ranged>>>24,0xb3);
    assert.equal(call('BASS_ChannelPlay',[ranged,1]),1);assert.equal(call('BASS_MusicFree',[ranged]),1);
    a.vfs.files.set('c:\\authored.it',{data:Buffer.from(raw),attrs:32});
    assert.equal(call('BASS_ChannelPlay',[h2,1]),1);const s2=a.music().records.get(h2);assert.notEqual(s.voice,s2.voice);
    assert.equal(call('BASS_ChannelStop',[h]),1);assert.equal(s.frame,0);assert.equal(s.voice,0);assert.equal(call('BASS_ChannelIsActive',[h]),0);
    assert.equal(call('BASS_ChannelIsActive',[h2]),1);
    assert.equal(call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);
    for(const name of ['BASS_MusicFree','BASS_ChannelStop','BASS_ChannelPlay','BASS_ChannelIsActive']) {
      assert.equal(call(name,name==='BASS_ChannelPlay'?[h,1]:[h]),0);assert.equal(call('BASS_ErrorGetCode'),5,'stale '+name);
    }
    // Real TIDs share process handles but retain their sixteen error cells.
    for(let tid=1;tid<=16;tid++) {
      const t=a.thread(tid);assert.equal(call('GetCurrentThreadId',[],t),tid);
      call('SetLastError',[0x60000000+tid],t);
      const x=load(t);assert.equal(x>>>24,0xb3);assert.equal(call('BASS_ChannelPlay',[x,1],t),1);
      assert.equal(call('BASS_ChannelPause',[x],e),1);assert.equal(call('BASS_MusicFree',[x],t),1);
      assert.equal(call('GetLastError',[],t),0x60000000+tid);
      assert.equal(call('BASS_MusicFree',[x],t),0);assert.equal(call('BASS_ErrorGetCode',[],t),5);
    }
    // HEAP_SHARED requires canonical guest_read authority, including a cut
    // between adjacent allocator blocks; no raw g2w view can read this input.
    const heap=call('HeapCreate',[0x04000000,4096,0]);assert(heap);
    const q1=call('HeapAlloc',[heap,8,8192]),q2=call('HeapAlloc',[heap,8,8192]);assert.equal(q2,q1+8192);
    const shared=q1+8192-128;put(shared,Buffer.concat([Buffer.alloc(7),raw]));
    const sh=load(e,shared);assert.equal(sh>>>24,0xb3);assert.equal(call('BASS_ChannelPlay',[sh,1]),1);assert.equal(call('BASS_MusicFree',[sh]),1);
    call('HeapFree',[heap,0,q2]);call('HeapFree',[heap,0,q1]);call('HeapDestroy',[heap]);
    // Real adjacent sparse guest blocks with an intervening physical allocation.
    const va=p=>call('VirtualAlloc',[p,65536,0x3000,4]);
    assert.equal(va(0x30000000),0x30000000);assert.equal(va(0x31000000),0x31000000);assert.equal(va(0x30010000),0x30010000);
    assert.notEqual(e.guest_to_wasm(0x30010000),e.guest_to_wasm(0x30000000)+65536);
    const cut=0x30010000-128;put(cut,Buffer.concat([Buffer.alloc(7),raw]));
    const ch=load(e,cut);assert.equal(ch>>>24,0xb3);assert.equal(call('BASS_ChannelPlay',[ch,1]),1);call('BASS_MusicFree',[ch]);
    // A filename itself crossing the same non-affine boundary uses VFS only.
    put(0x30010000-4,Buffer.from('C:\\authored.it\0'));
    const fh=call('BASS_MusicLoad',[0,0x30010000-4,0,0,0,0,8000]);assert.equal(fh>>>24,0xb3);call('BASS_MusicFree',[fh]);
    for(const p of [0x30000000,0x31000000,0x30010000])call('VirtualFree',[p,0,0x8000]);
    // Independent emulated process, same numeric first handle, isolated bytes.
    b=fixture(module);b.call('BASS_Init',[-1,8000,0,0,0]);const bp=b.alloc(raw.length);b.put(bp,raw);
    const bh=b.call('BASS_MusicLoad',[1,bp,0,0,raw.length,0,8000]);assert.equal(bh,h);
    b.call('BASS_ChannelPlay',[bh,1]);b.ctx.stopAudio();assert.equal(b.music().records.size,0);
    assert.equal(call('BASS_ChannelIsActive',[h2]),1);b.close();b=null;
    // Reset really restores the random-pan generator, including after pulls.
    const random=require('./test-it-random-pan').moduleBytes({speed:1,amounts:[64,13],
      rows:Array.from({length:8},()=>[cell(null,null,60,1)]),
      samples:[{pcm:[64,64,64,64],volume:64},{pcm:[32,32,32,32],volume:64}]});
    const rp=alloc(random.length);put(rp,random);const rh=call('BASS_MusicLoad',[1,rp,0,0,random.length,4,8000]);
    const ri=a.records.length;assert.equal(call('BASS_ChannelPlay',[rh,1]),1);
    const seedPCM=Buffer.concat(a.records.slice(ri).map(r=>r.pcm)),seedState=player.inspect(a.music().records.get(rh));
    assert(seedState.voice.rng.draws>0);a.tick(200);const rj=a.records.length;
    assert.equal(call('BASS_ChannelPlay',[rh,1]),1);
    assert(Buffer.concat(a.records.slice(rj).map(r=>r.pcm)).equals(seedPCM));
    assert.deepEqual(player.inspect(a.music().records.get(rh)),seedState);call('BASS_MusicFree',[rh]);
    // Explicit load failures own no record or voice.
    const live=a.music().records.size,voices=Object.keys(ctx._voices._map).length;
    for(const [bytes,flags,length] of [[Buffer.from('NOT IT'),0,6],[raw,0,raw.length-1],[raw,0x400,raw.length],[raw,0x604,raw.length]]) {
      put(data,bytes);assert.equal(call('BASS_MusicLoad',[1,data,0,0,length,flags,8000]),0);
      assert.equal(call('BASS_ErrorGetCode'),flags?20:41);assert.equal(a.music().records.size,live);assert.equal(Object.keys(ctx._voices._map).length,voices);
    }
    // Unsupported at a later tick must close the entire partial stream.
    const badRows=Array.from({length:41},()=>[]);badRows[0]=[cell(null,null,60,1)];badRows[40]=[cell(null,null,60,2)];
    const bad=moduleBytes({speed:1,rows:badRows});
    const second=require('../lib/it-instrument-decoder').loadITInstrumentTable(bad).sampleOffsets[1];
    bad[second+76]=1;bad[second+77]=1;bad[second+79]=4; // invalid automatic vibrato waveform remains unsupported
    put(data,bad);const badh=call('BASS_MusicLoad',[1,data,0,0,bad.length,0,8000]);
    assert.equal(badh>>>24,0xb3);assert.equal(call('BASS_ChannelPlay',[badh,1]),1);
    for(let i=0;i<8;i++)a.tick(100);
    assert.equal(call('BASS_ChannelIsActive',[badh]),0);assert.equal(call('BASS_ErrorGetCode'),41);
    assert.equal(a.music().records.get(badh).voice,0);call('BASS_MusicFree',[badh]);
    // Drain means stopped only after queued real PCM has been consumed.
    put(data,raw);const endh=call('BASS_MusicLoad',[1,data,0,0,raw.length,0,8000]);
    assert.equal(call('BASS_ChannelPlay',[endh,1]),1);for(let i=0;i<10;i++)a.tick(100);
    const endstate=a.music().records.get(endh);assert.equal(endstate.ended,true);
    assert.equal(call('BASS_ChannelPlay',[endh,0]),1,'play false leaves the terminal queue alone');
    assert(endstate.frame>4096);a.tick(1000);assert.equal(call('BASS_ChannelIsActive',[endh]),0);
    call('BASS_MusicFree',[endh]);
    // Starting while output is paused stays frozen. A channel pause survives
    // a later global BASS_Start; it requires its own ChannelPlay to resume.
    call('BASS_Pause');const ph=call('BASS_MusicLoad',[1,data,0,0,raw.length,4,8000]);
    call('BASS_ChannelPlay',[ph,1]);const ps=a.music().records.get(ph),pf=ps.frame;
    a.tick(1000);assert.equal(ps.frame,pf);call('BASS_ChannelPause',[ph]);call('BASS_Start');
    a.tick(1000);assert.equal(ps.frame,pf);assert.equal(call('BASS_ChannelIsActive',[ph]),3);
    call('BASS_ChannelPlay',[ph,0]);a.tick(100);assert(ps.frame>pf);call('BASS_MusicFree',[ph]);
    // Keep an active looping owner for snapshot/stop instead of an ended song.
    call('BASS_MusicFree',[h2]);put(data,raw);
    const snaph=call('BASS_MusicLoad',[1,data,0,0,raw.length,4,8000]);call('BASS_ChannelPlay',[snaph,1]);
    // Snapshot audio saves its queue and private renderer input/frontier.
    const registry=createSnapshotRegistry();registerAudioPart(registry,ctx,{session:true});
    const snap=registry.save(),savedMs=a.ms;
    const before=a.records.length;a.tick(91);const expected=a.records.slice(before).map(r=>r.pcm.toString('hex'));
    const digest=registry.digests().audio;
    await registry.restore(snap);a.ms=savedMs;const again=a.records.length;a.tick(91);
    assert.deepEqual(a.records.slice(again).map(r=>r.pcm.toString('hex')),expected,'snapshot next PCM');
    assert.equal(registry.digests().audio,digest,'snapshot continuation state');
    assert.equal(call('BASS_Stop'),1);for(const r of a.music().records.values()){assert.equal(r.voice,0);assert.equal(r.frame,0);}
    assert.equal(call('BASS_Free'),1);assert.equal(a.music().records.size,0);assert.equal(Object.keys(ctx._voices._map).length,0);
    assert.equal(call('GetLastError'),0x60000001);
    console.log('PASS public x86 IT music parsing/PCM/lifecycle/owned handles/TIDs1..16/shared/nonaffine/VFS/instance isolation/snapshot/failclosed');
  } finally {b?.close();a.close();}
}
// Minimal AudioContext records actual decoded buffers and scheduled sources.
// This tests the real host graph path in addition to headless PCM submissions.
function fakeAudioContext() {
  const sources=[],buffers=[],listeners=new Set();
  const node=()=>({connect(){},disconnect(){}}),param=()=>({value:1});
  return {currentTime:0,state:'running',sampleRate:8000,destination:node(),sources,buffers,
    createGain(){return {...node(),gain:param()};},createStereoPanner(){return {...node(),pan:param()};},
    createBuffer(ch,n,rate){const data=Array.from({length:ch},()=>new Float32Array(n));const b={numberOfChannels:ch,length:n,sampleRate:rate,duration:n/rate,getChannelData:i=>data[i]};buffers.push(b);return b;},
    createBufferSource(){const s={...node(),playbackRate:param(),start(at,offset=0){this.at=at;this.offset=offset;},stop(){this.stopped=true;}};sources.push(s);return s;},
    addEventListener(_,fn){listeners.add(fn);},removeEventListener(_,fn){listeners.delete(fn);},
    advance(seconds){this.currentTime+=seconds;for(const s of sources)if(!s.done&&s.at!==undefined&&s.at+s.buffer.duration-s.offset<=this.currentTime){s.done=true;s.onended?.();}},
    close(){this.state='closed';return Promise.resolve();},
  };
}
async function audioSuite(module, flags = 4) {
  const ac=fakeAudioContext(),a=fixture(module,ac);
  try {
    const {call}=a,raw=wire(),ptr=a.alloc(raw.length);a.put(ptr,raw);call('BASS_Init',[-1,8000,0,0,0]);
    const h=call('BASS_MusicLoad',[1,ptr,0,0,raw.length,flags,8000]);assert.equal(call('BASS_ChannelPlay',[h,1]),1);
    assert.equal(ac.buffers.length,2);assert.equal(ac.sources.length,2);
    assert.deepEqual(Array.from(ac.buffers[0].getChannelData(0).slice(0,8)),flags & 0x200 ? [.03125,.03125,-.046875,-.125,.15625,.09375,-.109375,-.25] : [.25,.125,-.125,-.25,.25,.125,-.125,-.25]);
    assert(ac.buffers[0].getChannelData(1).every(v=>v===0));
    a.tick(100);assert(ac.sources.length>2);const s=a.music().records.get(h),v=a.ctx._voices._map[s.voice];
    assert(v.streamChunks.reduce((n,c)=>n+c.byteLength,0)<=player.AHEAD*4+player.CHUNK*4);
    call('BASS_ChannelPause',[h]);const frame=s.frame,position=a.ctx._voices.getPos(s.voice);a.tick(1000);
    assert.equal(s.frame,frame);assert.equal(a.ctx._voices.getPos(s.voice),position);
    call('BASS_ChannelPlay',[h,0]);a.tick(100);assert(s.frame>frame);
    ac.state='suspended';const suspended=s.frame;for(let i=0;i<100;i++)a.tick(50);assert.equal(s.frame,suspended);
    ac.state='running';a.tick(50);assert(s.frame>suspended);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});
    const save=registry.save(),savedMs=a.ms,before=a.records.length;a.tick(100);
    const expected=a.records.slice(before).map(r=>r.pcm.toString('hex'));
    await registry.restore(save);a.ms=savedMs;const after=a.records.length;a.tick(100);
    assert.deepEqual(a.records.slice(after).map(r=>r.pcm.toString('hex')),expected,'live graph snapshot next PCM');
    const old=[...ac.sources];call('BASS_MusicFree',[h]);const count=a.records.length;
    for(const src of old)src.onended?.();a.tick(1000);assert.equal(a.records.length,count,'stale source callbacks submit no PCM');
    assert.equal(Object.keys(a.ctx._voices._map).length,0);
    // Instance stop also clears live music inputs and graph sources exactly once.
    const h2=call('BASS_MusicLoad',[1,ptr,0,0,raw.length,flags,8000]);call('BASS_ChannelPlay',[h2,1]);
    const owned=a.music().records.get(h2),voice=owned.voice,close=a.ctx._voices.close;let closes=0;
    a.ctx._voices.close=function(id){if(id===voice)closes++;return close.call(this,id);};
    a.ctx.stopAudio();a.ctx.stopAudio();assert.equal(closes,1,'instance stop closes owned voice exactly once');
    assert.equal(owned.bytes,null);assert.equal(a.music().records.size,0);assert.equal(Object.keys(a.ctx._voices._map).length,0);
    console.log('PASS BASS music real stream decode/schedule/drain/suspended bound/live graph snapshot/stale callbacks/instance stop');
  }finally{a.close();}
}
async function main(){const m=new WebAssembly.Module(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'));await suite(m);await audioSuite(m);}
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={fixture,wire,suite,audioSuite};
