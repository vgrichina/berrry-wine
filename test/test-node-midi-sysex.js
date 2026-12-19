#!/usr/bin/env node
'use strict';
// Authored public WinMM/x86 fixtures on the actual Node PCM receiver.
// No AudioContext, AudioNode mocks, game media, or guest inspection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const TinySynth = require('../lib/vendor/webaudio-tinysynth');
const { createNodeMidiReceiver } = require('../lib/tinysynth-offline');
const GM = [0xf0, 0x7e, 0x7f, 9, 1, 0xf7];
const COARSE = [0xf0, 0x7f, 0x7f, 4, 4, 0, 0x45, 0xf7];
const FINE = [0xf0, 0x7f, 0x7f, 4, 3, 0, 0x60, 0xf7];
const RHYTHM = [0xf0, 0x41, 0x10, 0x42, 0x12, 0x40, 0x11, 0x15, 1, 0x19, 0xf7];
const extraWat = `
 (func (export "sx_regs") (result i32) (global.get $reg_base))
 (func (export "sx_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
 (func (export "sx_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))`;


function checkPcmContinuity() {
 const single = times => {
  const r=createNodeMidiReceiver(null,{now:0,sampleRate:16000}); r.send([0x90,62,100],0);
  return Buffer.concat(times.flatMap(t=>r.pump(t)).map(p=>p.bytes));
 };
 assert(single([.1,.5]).equals(single([.5])),'sustained D4 is invariant under pump partition');
 const events = [
  [0, [0x90,62,100]], [0, [0x99,42,90]],
  [.137, [0xb0,1,55]], [.211, [0xe0,0,72]],
  [.319, [0x80,62,0]], [.411, [0xc0,10]], [.411, [0x90,66,100]],
  [.537, [0xb0,64,127]], [.613, [0x80,66,0]], [.731, [0xb0,64,0]],
 ];
 const collect = (split, restore) => {
  let r = createNodeMidiReceiver(null,{now:0,sampleRate:16000}), packets=[];
  const pump = time => { packets.push(...r.pump(time).map(p=>p.bytes));
   if(restore) r=createNodeMidiReceiver(JSON.parse(JSON.stringify(r.state))); };
  let at=0;
  for(const [time,bytes] of events) {
   if(split) for(let t=at+.019;t<time;t+=.019) pump(t);
   pump(time); r.send(bytes,time); at=time;
  }
  if(split) for(let t=at+.019;t<3;t+=.019) pump(t);
  pump(3); return {pcm:Buffer.concat(packets),state:r.state};
 };
 const whole=collect(false,false), split=collect(true,false), restored=collect(true,true);
 assert.equal(whole.pcm.length,3*16000*4);
 assert(whole.pcm.some(v=>v),'actual instruments/drum rendered');
 assert(split.pcm.equals(whole.pcm),'PCM independent of pump partition including FM, noise, bend, release and ambience');
 assert.deepEqual(split.state,whole.state,'all DSP state independent of pump partition');
 assert.deepEqual(restored,split,'JSON snapshot at every pump retains oscillator/envelope/comb history exactly');
}

async function run() {
 checkPcmContinuity();
 const timers = [], originalInterval = global.setInterval;
 global.setInterval = (...a) => { const t = originalInterval(...a); timers.push(t); t.unref(); return t; };
 let ctx;
 let nowMs = 0; const tapped = [];
 const receivers = new WeakMap();
 const factory = (state, options) => {
  const receiver = createNodeMidiReceiver(state, options); receivers.set(receiver.state, receiver); return receiver;
 };
 try {
  const baseline = process.env.NODE_MIDI_SYSEX_BASELINE;
  let audioFactory = require('../lib/host-audio').createAudioHost;
  if (baseline) {
   const filename = path.resolve(__dirname, '../lib/host-audio.js'), m = new Module(filename, module);
   m.filename = filename; m.paths = Module._nodeModulePaths(path.dirname(filename));
   m._compile(require('node:child_process').execFileSync('git', ['show', baseline+':lib/host-audio.js'], {encoding:'utf8'}), filename);
   audioFactory = m.exports.createAudioHost;
  }
  let audio;
  const h = await bootRenderHarness({extraWat, fonts:'none', width:8, height:8,
   beforeInstantiate(c, host) {
    ctx = c; c.createMidiReceiver = factory; c.sharedAudio = { audioClockMs: () => nowMs };
    c.audioTap = () => ({ active:true, pcm: p => tapped.push(p) });
    audio = audioFactory(c, {getHost:()=>host, profileNow:()=>0, profileEvent:()=>{}});
    Object.assign(host, audio.imports);
    assert.equal(c._voices._ensureCtx(44100), null);
   }});
  const e = h.exports, mem = new Uint8Array(h.memory.buffer), dv = new DataView(h.memory.buffer);
  const fixture = makeFixture(); mem.set(fixture, e.get_staging()); assert(e.load_pe(fixture.length)); e.set_api_log(0);
  const wa = p => e.guest_to_wasm(p) >>> 0, alloc = n => e.guest_alloc(n) >>> 0;
  const stack = alloc(1024)+512, resume = alloc(16), regs = e.sx_regs() >>> 0, out = alloc(128), callback = alloc(128);
  const u32 = n => [n&255,n>>>8&255,n>>>16&255,n>>>24];
  mem.set([0xeb,0xfe],wa(resume));
  const code = [0xff,0x05,...u32(out)];
  for (let i=0;i<5;i++) code.push(0x8b,0x44,0x24,4+i*4,0xa3,...u32(out+4+i*4));
  code.push(0xb9,...u32(0xdeadbeef),0xc2,20,0); mem.set(code,wa(callback));
  const str = s => { const p=alloc(s.length+1); mem.set(Buffer.from(s+'\0'),wa(p)); return p; };
  dv.setUint32(regs+16,stack,true); const dll = e.sx_module(str('WINMM.DLL'));
  const entries = new Map(), table = require('../src/api_table.json');
  for (const name of ['midiOutOpen','midiOutClose','midiOutPrepareHeader','midiOutUnprepareHeader','midiOutLongMsg','midiOutReset','midiOutShortMsg']) {
   dv.setUint32(regs+16,stack,true); entries.set(name,e.sx_resolve(dll,str(name))>>>0);
  }
  dv.setUint32(regs+16,stack,true); const kernel=e.sx_module(str('KERNEL32.DLL'));
  dv.setUint32(regs+16,stack,true); entries.set('VirtualAlloc',e.sx_resolve(kernel,str('VirtualAlloc'))>>>0);
  let calls=0;
  function call(name,args) {
   const n = table.find(r=>r.name===name).nargs; assert.equal(args.length,n);
   e.guest_write32(stack,resume); args.forEach((v,i)=>e.guest_write32(stack+4+i*4,v));
   e.set_esp(stack); e.set_eip(entries.get(name)); e.clear_yield();
   for(let i=0;i<32&&(e.get_eip()>>>0)!==resume;i++) e.run(1);
   assert.equal(e.get_eip()>>>0,resume,name+' x86 return');
   assert.equal(e.get_esp()>>>0,stack+4+n*4,name+' stdcall'); calls++; return e.get_eax()>>>0;
  }
  function pump(message,handle,hdr=0) {
   const before=e.guest_read32(out)>>>0;
   e.set_eip(resume); e.set_esp(stack); e.clear_yield(); audio.pumpWaveOutCompletions();
   for(let i=0;i<64&&((e.guest_read32(out)>>>0)===before||(e.get_eip()>>>0)!==resume);i++) e.run(1);
   assert.equal(e.guest_read32(out)>>>0,before+1,'exactly one callback');
   assert.deepEqual([4,8,12,16,20].map(n=>e.guest_read32(out+n)>>>0),[handle,message,0x98765,hdr,0]);
   assert.equal(e.get_eip()>>>0,resume,'callback continuation'); assert.equal(e.get_esp()>>>0,stack,'callback ret20');
   assert.equal(ctx._midiOut.callbacks.length,0);
  }
  const ph=alloc(4);
  assert.equal(call('midiOutOpen',[ph,0,callback,0x98765,0x30000]),0); const handle=e.guest_read32(ph)>>>0;
  pump(0x3c7,handle);
  const hdr=alloc(64), payload=alloc(8192);
  function set(bytes,p=payload,header=hdr) {
   for(let i=0;i<64;i++) e.guest_write8(header+i,0);
   e.guest_write32(header,p); e.guest_write32(header+4,bytes.length);
   e.guest_write32(header+8,1); e.guest_write32(header+12,0xabcdef01); e.guest_write32(header+28,0x76543210);
   bytes.forEach((v,i)=>e.guest_write8(p+i,v));
  }
  function prepare(bytes,p=payload,header=hdr) {set(bytes,p,header);assert.equal(call('midiOutPrepareHeader',[handle,header,64]),0);}
  function send(bytes) {
   prepare(bytes); assert.equal(call('midiOutLongMsg',[handle,hdr,64]),0);
   assert.equal(e.guest_read32(hdr+16),3); assert.equal(e.guest_read32(hdr+28),0x76543210);
   assert.equal(e.guest_read32(hdr+12)>>>0,0xabcdef01); assert.equal(ctx._midiOut.pending.size,0);
   pump(0x3c9,handle,hdr); assert.equal(call('midiOutUnprepareHeader',[handle,hdr,64]),0);
  }
  // The baseline fails here through actual public PE/stdcall/x86 execution.
  send(COARSE);
  const dev=ctx._midiOut.devices.get(handle), synth=receivers.get(dev.nodeMidi).synth;
  assert.equal(dev.tinySynth,null); assert(!ctx._voices._ac);
  assert(synth instanceof TinySynth); assert.equal(synth.masterTuningC,5);
  // The actual public note messages render differently under actual receiver
  // tuning. The fresh receiver reference also excludes pre-existing ambience.
  const pcm = () => {
   tapped.length = 0;
   call('midiOutShortMsg',[handle,0x006e4590]);
   nowMs += 125; audio.imports.midi_stream_service(nowMs);
   const bytes = Buffer.concat(tapped.map(p=>p.bytes));
   assert(bytes.some(v=>v),'real PCM');
   call('midiOutShortMsg',[handle,0x000078b0]);
   return bytes;
  };
  const tuned=pcm();
  const reference=createNodeMidiReceiver(null,{now:0}); reference.send(COARSE,0); reference.send([0x90,69,110],0);
  assert.deepEqual(tuned,Buffer.concat(reference.pump(.125).map(p=>p.bytes)), 'public WinMM PCM coupled to actual tuned receiver');
  send([0xff]); const untuned=pcm();
  assert.notDeepEqual(tuned,untuned,'SysEx consumed by this receiver changes its actual PCM');
  send(COARSE); pcm(); assert.equal(synth.masterTuningC,5,'reset receiver accepts tuning again; ambience tails persist');
  const second=alloc(4);
  assert.equal(call('midiOutOpen',[second,0,0,0,0]),0);
  const other=e.guest_read32(second)>>>0;
  assert.equal(call('midiOutShortMsg',[other,0x006e4590]),0);
  const otherDev=ctx._midiOut.devices.get(other), otherReceiver=receivers.get(otherDev.nodeMidi);
  assert.notEqual(otherDev.nodeMidi,dev.nodeMidi);
  assert.equal(otherReceiver.synth.masterTuningC,0);
  assert.equal(synth.masterTuningC,5);
  const freshUntuned=createNodeMidiReceiver(null,{now:nowMs/1000});
  freshUntuned.send([0x90,69,110],nowMs/1000);
  assert.deepEqual(Buffer.concat(otherReceiver.pump(nowMs/1000+.125).map(p=>p.bytes)),
    Buffer.concat(freshUntuned.pump(nowMs/1000+.125).map(p=>p.bytes)),
    'other handle retains its independent untuned PCM');
  set(COARSE.slice(0,4));
  assert.equal(call('midiOutPrepareHeader',[other,hdr,64]),0);
  assert.equal(call('midiOutLongMsg',[other,hdr,64]),0);
  e.guest_write8(payload,0); assert.deepEqual([...otherDev.sysex],COARSE.slice(0,4));
  assert.equal(call('midiOutClose',[other]),0); assert.equal(otherDev.sysex,null);
  const consumed=[], receiver=synth.send; let currentHeader=hdr;
  synth.send=(message,time)=>{
   if(message[0]===0xf0 || message[0]>=0xf8) {
    assert.equal(e.guest_read32(currentHeader+16),18,'receiver owns INQUEUE, never early DONE');
    assert.equal(ctx._midiOut.pending.size,1);
    assert.equal(audio.imports.midi_header(handle,wa(currentHeader),currentHeader,wa(payload),64,1),65,'cannot release receiver-owned bytes');
    consumed.push([...message]);
   }
   return receiver(message,time);
  };
  send(FINE); assert.equal(synth.masterTuningF,0.5);
  send(RHYTHM); assert.equal(synth.rhythm[0],1);
  send(GM); // Real receiver delivery; bundled TinySynth does not implement GM reset.
  assert.deepEqual(consumed,[FINE,RHYTHM,GM],'exact production consumed messages');
  assert.equal(synth.masterTuningC,5,'do not invent vendor GM behavior');
  send(COARSE.slice(0,4)); assert.deepEqual([...dev.sysex],COARSE.slice(0,4));
  e.guest_write8(payload,0); send([4,0,0x43,0xf7]); assert.equal(synth.masterTuningC,3); assert.equal(dev.sysex,null);
  send([...FINE,0xf8,...COARSE]); assert.equal(synth.masterTuningC,5); assert.equal(synth.masterTuningF,0.5);
  send([0xff]); assert.equal(synth.masterTuningC,0); assert.equal(synth.rhythm[0],0);
  // Both the header fields and payload cross independently backed pages.
  for(const p of [0x30000000,0x28000000,0x30001000,0x31000000,0x28010000,0x31001000])
   assert.equal(call('VirtualAlloc',[p,4096,0x3000,4]),p);
  assert.notEqual(wa(0x30001000),wa(0x30000000)+4096);
  assert.notEqual(wa(0x31001000),wa(0x31000000)+4096);
  currentHeader=0x30000ffd;
  prepare(COARSE,0x31000ffc,currentHeader);
  assert.equal(call('midiOutLongMsg',[handle,currentHeader,64]),0);
  assert.equal(synth.masterTuningC,5); assert.equal(e.guest_read32(currentHeader+16),3);
  pump(0x3c9,handle,currentHeader);
  assert.equal(call('midiOutUnprepareHeader',[handle,currentHeader,64]),0); currentHeader=hdr;
  // Unavailable/throwing receiver never changes flags, queues or callbacks.
  prepare(COARSE); const saved=synth.send; synth.send=()=>{throw Error('test receiver failure');};
  assert.equal(call('midiOutLongMsg',[handle,hdr,64]),1); synth.send=saved;
  assert.equal(e.guest_read32(hdr+16),2); assert.equal(ctx._midiOut.pending.size,0); assert.equal(ctx._midiOut.callbacks.length,0);
  assert.equal(call('midiOutLongMsg',[handle,hdr,64]),0); pump(0x3c9,handle,hdr);
  assert.equal(call('midiOutUnprepareHeader',[handle,hdr,64]),0);
  set(COARSE); assert.equal(call('midiOutLongMsg',[handle,hdr,64]),64);
  assert.equal(call('midiOutLongMsg',[0xdead,hdr,64]),5);
  for(const size of [0,1,63]) assert.equal(call('midiOutLongMsg',[handle,hdr,size]),11);
  assert.equal(call('midiOutLongMsg',[handle,0,64]),11);
  prepare(COARSE);
  for(const [offset,value] of [[4,0],[4,0xffffffff],[0,0],[0,0xdead0000]]) {
   const old=e.guest_read32(hdr+offset); e.guest_write32(hdr+offset,value);
   assert.equal(call('midiOutLongMsg',[handle,hdr,64]),11); assert.equal(e.guest_read32(hdr+16),2);
   assert.equal(ctx._midiOut.callbacks.length,0); e.guest_write32(hdr+offset,old);
  }
  e.guest_write32(hdr+16,18); assert.equal(call('midiOutLongMsg',[handle,hdr,64]),65); e.guest_write32(hdr+16,2);
  mem.set([0xf0,1,0x90,0xf7],wa(payload)); e.guest_write32(hdr+4,4);
  assert.equal(call('midiOutLongMsg',[handle,hdr,64]),11); assert.equal(e.guest_read32(hdr+16),2);
  assert.equal(call('midiOutUnprepareHeader',[handle,hdr,64]),0);
  send(COARSE.slice(0,4)); assert.equal(call('midiOutReset',[handle]),0); assert.equal(dev.sysex,null);
  prepare([4,0,0x45,0xf7]); assert.equal(call('midiOutLongMsg',[handle,hdr,64]),11);
  assert.equal(call('midiOutUnprepareHeader',[handle,hdr,64]),0);
  // Queue a completed buffer then retire the process invocation before pump.
  prepare(COARSE); assert.equal(call('midiOutLongMsg',[handle,hdr,64]),0);
  const count=e.guest_read32(out); ctx.exports={};
  assert.throws(()=>audio.pumpWaveOutCompletions(),/owner changed/); assert.equal(e.guest_read32(out),count);
  ctx.exports=e; pump(0x3c9,handle,hdr);
  assert.equal(call('midiOutClose',[handle]),0); pump(0x3c8,handle);
  assert.equal(call('midiOutLongMsg',[handle,hdr,64]),5); assert.equal(ctx._midiOut.headers.size,0);
  const rawMemory=new ArrayBuffer(65536), rawView=new DataView(rawMemory), notifications=[];
  let rawNow = 0;
  const rawCtx={getMemory:()=>rawMemory,createMidiReceiver:factory,sharedAudio:{audioClockMs:()=>rawNow},exports:{post_message_q:(...a)=>{notifications.push(a);return 1;}}};
  const rawAudio=audioFactory(rawCtx,{getHost:()=>({}),profileNow:()=>0,profileEvent:()=>{}});
  assert.equal(rawCtx._voices._ensureCtx(44100),null);
  const raw=rawAudio.imports, rh=raw.midi_out_open(0,77,0x98765,0x10000);
  rawView.setUint32(1024,2048,true);rawView.setUint32(1028,COARSE.length,true);
  new Uint8Array(rawMemory,2048,COARSE.length).set(COARSE);
  assert.equal(raw.midi_header(rh,1024,0xfedcba98,2048,64,0),0);
  assert.equal(raw.midi_header(rh,1024,0xfedcba98,2048,64,3),0);
  assert.equal(rawCtx._midiOut.devices.get(rh).nodeMidi.midi.masterTuningC,5);
  assert.equal(rawView.getUint32(1040,true),3);
  assert.deepEqual(notifications,[[77,0x3c7,rh,0],[77,0x3c9,rh,0xfedcba98]]);
  // Existing audio codec saves every backend scalar/array/voice and partial
  // transport byte. Restore into a fresh host, then compare state and PCM.
  assert.equal(raw.midi_out_short_msg(rh,0x006e4590),0);
  const firstReceiver=receivers.get(rawCtx._midiOut.devices.get(rh).nodeMidi);
  firstReceiver.pump(.125); rawNow=125;
  rawView.setUint32(1028,4,true); new Uint8Array(rawMemory,2048,4).set(COARSE.slice(0,4));
  assert.equal(raw.midi_header(rh,1024,0xfedcba98,2048,64,3),0);
  assert.deepEqual([...rawCtx._midiOut.devices.get(rh).sysex],COARSE.slice(0,4));
  const {createSnapshotRegistry}=require('../lib/snapshot/registry');
  const {registerAudioPart}=require('../lib/snapshot/audio-part');
  const registry=createSnapshotRegistry();registerAudioPart(registry,rawCtx,{session:true});
  const chunks=await registry.save(); const digest=await registry.digests();
  const restoredCtx={getMemory:()=>rawMemory,createMidiReceiver:factory,sharedAudio:{audioClockMs:()=>rawNow},exports:rawCtx.exports};
  const restoredAudio=audioFactory(restoredCtx,{getHost:()=>({}),profileNow:()=>0,profileEvent:()=>{}});
  const restoredRegistry=createSnapshotRegistry();registerAudioPart(restoredRegistry,restoredCtx,{session:true});
  await restoredRegistry.restore(chunks);assert.deepEqual(await restoredRegistry.digests(),digest);
  const state=restoredCtx._midiOut.devices.get(rh).nodeMidi;
  assert.deepEqual(state,rawCtx._midiOut.devices.get(rh).nodeMidi);
  // Host rebuilding (not only a standalone decoder) reconnects the receiver.
  const heard=[]; restoredCtx.audioTap=()=>({active:true,pcm:p=>heard.push(p)});
  rawNow=250; restoredAudio.imports.midi_stream_service(rawNow);
  assert.deepEqual(heard.map(p=>p.bytes),firstReceiver.pump(.25).map(p=>p.bytes),
    'restored host live voice/tuning yields exact continuation PCM');
  rawView.setUint32(1028,4,true);new Uint8Array(rawMemory,2048,4).set([4,0,0x43,0xf7]);
  assert.equal(restoredAudio.imports.midi_header(rh,1024,0xfedcba98,2048,64,3),0);
  assert.equal(state.midi.masterTuningC,3,'restored owned fragment consumed by actual receiver');
  assert.equal(restoredCtx._midiOut.devices.get(rh).sysex,null);
  rawCtx.stopAudio?.();restoredCtx.stopAudio?.();
  console.log('PASS Node PCM TinySynth SysEx, public x86/stdcall, real state/PCM, exact codec restore, synchronous DONE/ABI, handle isolation, split blocks, reset/close/errors; '+calls+' calls');
 } finally {ctx?.stopAudio?.(); timers.forEach(clearInterval);global.setInterval=originalInterval;}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
