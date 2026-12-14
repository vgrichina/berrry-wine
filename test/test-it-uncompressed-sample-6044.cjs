'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const decoder = require('../lib/it-sample-decoder');
const {moduleBytes: base} = require('./test-it-pan-commands-5984.cjs');
const {cell, browser} = require('./test-it-renderer');
const renderer = require('../lib/it-renderer');
const plain = x => JSON.parse(JSON.stringify(x));
const wave = (n=1027) => Array.from({length:n}, (_,i) => ((i*73+(i>>>3)*19+(i*i>>>5))&255)-128);
// CC0 authored raw module, not a compressed payload with a flipped flag.
// This literal table writer is independent of the renderer's fixture encoder.
function literal(specs=[{pcm:[-128,127,0,1,-1]}], {offset, tail=0}={}) {
  const tableEnd=192+4*specs.length, data=offset??tableEnd+80*specs.length;
  const chunks=specs.map(s=>Buffer.from(s.pcm||[]));
  const b=Buffer.alloc(data+chunks.reduce((n,x)=>n+x.length,0)+tail,0xa7);
  b.fill(0,0,data); b.write('IMPM');b.writeUInt16LE(specs.length,36);b.writeUInt16LE(0x214,42);
  let at=data;
  specs.forEach((s,i)=>{const h=tableEnd+i*80;b.writeUInt32LE(h,192+i*4);b.write('IMPS',h);
    b[h+17]=64;b[h+18]=s.flags??1;b[h+19]=64;b[h+46]=s.conversion??1;b[h+47]=160;
    b.writeUInt32LE(s.pcm?.length||0,h+48);b.writeUInt32LE(8000,h+60);b.writeUInt32LE(at,h+72);
    for(const [loop,start,end,ping] of [[s.loop,52,56,64],[s.sustain,64,68,128]])if(loop){b[h+18]|=(start===52?16:32)|(loop[2]?ping:0);b.writeUInt32LE(loop[0],h+start);b.writeUInt32LE(loop[1],h+end);}
    b.set(chunks[i],at);at+=chunks[i].length;
  });return b;
}
// Keep all real pattern/instrument structures, but author fresh sample-data
// bytes and pointers for BOTH encodings from the same explicit PCM sequence.
function moduleBytes(o={}, compressed=[false,false]) {
  const samples=o.samples||[{pcm:wave(),loop:[100,900,true],sustain:[200,700,true]},{pcm:wave(777),loop:[1,700]}];
  const options={speed:1,rows:[[cell(null,null,60,1,64)]],...o,samples};
  const b=base(options),h=require('../lib/it-instrument-decoder').loadITInstrumentTable(b);
  const d=decoder.loadITSampleTable(b),start=Math.min(...d.samples.map(s=>s.dataOffset));
  const prefix=Buffer.from(b.subarray(0,start)),chunks=[];let at=start;
  d.samples.forEach((s,i)=>{const pcm=samples[i]?.pcm||Array.from({length:64},(_,i)=>i<16?64:i<32?-64:0);
    const bytes=compressed[i]?Buffer.from(b.subarray(s.dataOffset,s.endOffset)):Buffer.from(pcm);
    prefix[s.headerOffset+18]=(s.flags&~8)|(compressed[i]?8:0);prefix.writeUInt32LE(at,s.headerOffset+72);
    chunks.push(bytes);at+=bytes.length;
  });return Buffer.concat([prefix,...chunks]);
}
function fromSource(source) {const c={Uint8Array,Int8Array,DataView,SharedArrayBuffer};vm.runInNewContext(source,c);return c.ITSampleDecoder;}
function literalSuite(d=decoder, large=true) {
  const load=(b,o)=>d.loadITSampleTable(b,o),bad=(f,code)=>assert.throws(f,e=>e.code===code);
  for(const pcm of [[],[0],[-128],[127],[1,-1,0],[-128,127,0,-1,1],Array.from({length:256},(_,i)=>i<128?i:i-256),wave(4097)]) {
    for(const at of [undefined,4095]) {
      const b=literal([{pcm}],{offset:at,tail:3}),before=Buffer.from(b),r=load(b),s=r.samples[0];
      assert(s.pcm instanceof Int8Array);assert.deepEqual(Array.from(s.pcm),pcm);assert.equal(s.frames,pcm.length);
      assert.equal(s.compressed,false);assert.equal(s.bytesRead,pcm.length);assert.equal(s.endOffset,s.dataOffset+pcm.length);assert.deepEqual(plain(s.blocks),[]);
      assert.equal(r.work,196+80+pcm.length);assert.equal(r.totalFrames,pcm.length);assert.deepEqual(b,before);
      assert.notEqual(s.pcm.buffer,b.buffer);const first=s.pcm[0];b[s.dataOffset]^=255;assert.equal(s.pcm[0],first);
      if(pcm.length)s.pcm[0]^=127;assert.equal(b[s.dataOffset],before[s.dataOffset]^255);
      const guarded=Buffer.concat([Buffer.alloc(13,0x55),before,Buffer.alloc(9,0x66)]),slice=guarded.subarray(13,13+before.length);
      assert.deepEqual(Array.from(load(slice).samples[0].pcm),pcm);assert(guarded.subarray(0,13).every(x=>x===0x55));assert(guarded.subarray(-9).every(x=>x===0x66));
      const exact=literal([{pcm}]);assert.deepEqual(Array.from(load(exact).samples[0].pcm),pcm);
      if(pcm.length)bad(()=>load(exact.subarray(0,exact.length-1)),'TRUNCATED');
      bad(()=>load(before,{maxWork:r.work-1}),'LIMIT');assert.equal(load(before,{maxWork:r.work}).work,r.work);
      if(pcm.length){bad(()=>load(before,{maxFrames:pcm.length-1}),'LIMIT');bad(()=>load(before,{maxTotalFrames:pcm.length-1}),'LIMIT');}
      bad(()=>load(before,{maxInputBytes:before.length-1}),'LIMIT');
    }
  }
  const edit=(fn,o)=>{const b=literal();fn(b,new DataView(b.buffer),196);return load(b,o);};
  for(const cvt of [0,2,3,4,5,8,9,16,255])bad(()=>edit((b,v,h)=>b[h+46]=cvt),'UNSUPPORTED');
  for(const flags of [15,13])bad(()=>edit((b,v,h)=>b[h+18]=flags),'UNSUPPORTED');
  for(const ptr of [0,192,196,275])bad(()=>edit((b,v,h)=>v.setUint32(h+72,ptr,true)),'INVALID');
  for(const ptr of [281,282,0xffffffff])bad(()=>edit((b,v,h)=>v.setUint32(h+72,ptr,true)),'TRUNCATED');
  bad(()=>edit((b,v,h)=>v.setUint32(h+48,0xffffffff,true)),'LIMIT');
  // No integer overflow wraps a byte extent into the input. Lowered cap is
  // checked first; all inputs use a private buffer and safe integer arithmetic.
  bad(()=>edit((b,v,h)=>{v.setUint32(h+48,10,true);v.setUint32(h+72,0xfffffffc,true);}),'TRUNCATED');
  for(const loop of [[0,0],[3,2],[0,6]])for(const kind of ['loop','sustain'])bad(()=>load(literal([{pcm:wave(5),[kind]:loop}])),'INVALID');
  const loops=load(literal([{pcm:wave(5),loop:[1,5,true],sustain:[2,4,true]}])).samples[0];
  assert.deepEqual(plain(loops.loop),{enabled:true,pingPong:true,start:1,end:5});assert.deepEqual(plain(loops.sustainLoop),{enabled:true,pingPong:true,start:2,end:4});
  const disabled=literal();disabled[196+18]|=192;disabled.writeUInt32LE(0xffffffff,196+52);
  assert.equal(load(disabled).samples[0].loop.start,0xffffffff);assert.equal(load(disabled).samples[0].loop.pingPong,true);
  // Absent flags and valid empty headers never dereference the pointer.
  for(const flags of [0,8,2|4|8|64|128]){const b=literal([{pcm:[],flags,conversion:255}]);b.writeUInt32LE(0xffffffff,196+72);assert.equal(load(b).samples[0].pcm.length,0);}
  for(const ptr of [0,276,0xffffffff]){const b=literal([{pcm:[]}]);b.writeUInt32LE(ptr,196+72);assert.equal(load(b).samples[0].endOffset,ptr);}
  bad(()=>edit((b,v,h)=>b[h+18]=0),'INVALID');
  bad(()=>edit((b,v)=>v.setUint32(192,0,true)),'INVALID');
  assert.equal(edit((b,v)=>v.setUint16(42,0x215,true)).totalFrames,5);
  const shared=new Uint8Array(new SharedArrayBuffer(literal().length));shared.set(literal());bad(()=>load(shared),'UNSUPPORTED');
  assert.deepEqual(Array.from(load(new Uint8Array(shared)).samples[0].pcm),[-128,127,0,1,-1]);
  // Exact extent may end immediately BEFORE a header/message, never inside it.
  for(const end of [0,1]){const b=literal([{pcm:wave(5)}],{tail:80});const hdr=b.readUInt32LE(192),at=b.readUInt32LE(hdr+72);
    b.writeUInt16LE(1,46);b.writeUInt16LE(80,54);b.writeUInt32LE(at+5-end,56);
    if(end)bad(()=>load(b),'INVALID');else assert.equal(load(b).samples[0].bytesRead,5);}
  // Interior raw aliases are length delimited; outputs are independent copies.
  const alias=literal([{pcm:[-128,127,0,1,-1]},{pcm:[0,0,0]}]);const a=alias.readUInt32LE(192),b=alias.readUInt32LE(196),at=alias.readUInt32LE(a+72);
  alias.writeUInt32LE(at+2,b+72);let r=load(alias);assert.deepEqual(Array.from(r.samples[1].pcm),[0,1,-1]);r.samples[0].pcm[2]=99;assert.equal(r.samples[1].pcm[0],0);
  alias.writeUInt32LE(at,b+72);assert.deepEqual(Array.from(load(alias).samples[1].pcm),[-128,127,0]);
  // A later malformed extent must fail before ANY nonempty PCM allocation.
  const invalid=literal([{pcm:[1,2,3]},{pcm:[4,5,6]}]);invalid.writeUInt32LE(invalid.length-1,invalid.readUInt32LE(196)+72);
  let allocations=0;class Counted extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0]>0)allocations++;}}
  const c={Uint8Array,Int8Array:Counted,DataView,SharedArrayBuffer};vm.runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
  bad(()=>c.ITSampleDecoder.loadITSampleTable(invalid),'TRUNCATED');assert.equal(allocations,0);
  for(const opts of [{maxFrames:2},{maxTotalFrames:2},{maxWork:280}]) {
    bad(()=>c.ITSampleDecoder.loadITSampleTable(literal(),opts),'LIMIT');assert.equal(allocations,0);
  }
  if(large){const n=d.LIMITS.maxFrames,huge=literal(Array.from({length:5},()=>({pcm:[]})),{offset:612,tail:n});
    for(let i=0;i<5;i++){const h=huge.readUInt32LE(192+4*i);huge.writeUInt32LE(n,h+48);huge.writeUInt32LE(612,h+72);}
    bad(()=>load(huge),'LIMIT');huge.writeUInt16LE(4,36); // pointer layout now has a gap, still valid structures
    assert.equal(load(huge).totalFrames,4*n);bad(()=>load(huge,{maxTotalFrames:4*n-1}),'LIMIT');
  }
}
function encodingSuite(api=renderer) {
  const key=(n=60,i=1)=>cell(null,null,n,i,64);
  const songs=[
    {samples:[{pcm:[-128,127,0,1,-1],loop:null},{pcm:[1,0,-1],loop:null}],rows:[[key()],[key(72,2)]]},
    ...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key()],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
    {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],rows:[[key()],[key(64)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[key(62)],[cell(2,0)]]},
    {vibrato:[[1,64,64,3]],samples:[{pcm:wave(4097),loop:[100,3000,true],sustain:[500,2000,true]},{pcm:wave(777),loop:[2,700]}],rows:[[cell(15,1,60,1,64)],[cell(15,2)],[cell(15,0,67,1,64)],[cell(null,null,255)],[key()],[cell(2,0)]]}
  ];
  for(const o of songs)for(const ramp of [false,true]) {
    const raw=moduleBytes(o),compressed=moduleBytes(o,[true,true]);
    const rd=decoder.loadITSampleTable(raw),cd=decoder.loadITSampleTable(compressed);
    rd.samples.forEach((s,i)=>assert.deepEqual(s.pcm,cd.samples[i].pcm));
    for(const encoding of [[false,false],[false,true],[true,false]]) {
      const bytes=moduleBytes(o,encoding),x=api.createRenderer(bytes,8000,{repeat:1,ramp}),y=api.createRenderer(compressed,8000,{repeat:1,ramp});
      assert.deepEqual(plain(x.getState()),plain(y.getState()));
      for(const n of [0,1,158,1,321,7,93,480,640,1234]){assert.deepEqual(plain(x.render(n)),plain(y.render(n)));assert.deepEqual(plain(x.getState()),plain(y.getState()));}
      const one=api.createRenderer(bytes,8000,{repeat:1,ramp}),parts=api.createRenderer(bytes,8000,{repeat:1,ramp}),all=one.render(1701),pcm=[],events=[],ends=[];
      for(const n of [0,1,159,321,0,7,93,480,640]){const q=parts.render(n);pcm.push(...q.pcm);events.push(...q.events);ends.push(...q.ended);}
      assert.deepEqual(pcm,Array.from(all.pcm));assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ends),plain(all.ended));assert.deepEqual(plain(one.getState()),plain(parts.getState()));
      x.reset();const replay=x.render(1701);x.stop();assert.equal(x.getState().voice,null);x.reset();assert.deepEqual(plain(x.render(1701).pcm),plain(replay.pcm));
      const player=require('../lib/it-bass-player'),p=player.create(bytes,8000,4);player.pull(p,961);const q={...p,bytes:new Uint8Array(p.bytes)},expected=player.pull(p,700);
      assert.deepEqual(player.pull(q,700),expected);assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
      x.dispose();y.dispose();one.dispose();parts.dispose();
    }
  }
  // Exact first stereo PCM is independently literal, including negative sign.
  const r=api.createRenderer(moduleBytes({channelPan:0,samples:[{pcm:[-128,127,0,1,-1],loop:null}],rows:[[key()]]}),8000);
  assert.deepEqual(Array.from(r.render(5).pcm),[-1,0,127/128,0,0,0,1/128,0,-1/128,0]);r.dispose();
  // A raw extent containing a compressed stream may alias that stream. Its
  // interpretation follows each header, and the compressed metadata stays exact.
  const mixed=moduleBytes({},[true,false]),table=decoder.loadITSampleTable(mixed),s=table.samples[0],h=table.samples[1].headerOffset;
  mixed.writeUInt32LE(s.dataOffset,h+72);mixed.writeUInt32LE(s.bytesRead,h+48);mixed[h+18]=1;
  const m=decoder.loadITSampleTable(mixed);assert.deepEqual(m.samples[0].pcm,table.samples[0].pcm);assert.deepEqual(m.samples[0].blocks,table.samples[0].blocks);
  assert.deepEqual(Array.from(m.samples[1].pcm),Array.from(mixed.subarray(s.dataOffset,s.endOffset),n=>n<128?n:n-256));
}
async function publicSuite(module) {
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player');
  const {createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,0],rows:[[cell(15,1,60,1,64)],[cell(24,255,64,1,64)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[cell(2,0)]]};
  for(const flags of [4,0x204]){const a=fixture(module),raw=moduleBytes(o),compressed=moduleBytes(o,[true,true]);try {
    a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(raw.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7,0xa7),raw,Buffer.alloc(9,0x66)]));a.put(path,Buffer.from('C:\\raw6044.it\0'));
    a.vfs.files.set('c:\\raw6044.it',{data:Buffer.concat([Buffer.alloc(7),raw,Buffer.alloc(9)]),attrs:32});
    const h=a.call('BASS_MusicLoad',[1,data,7,0,raw.length,flags,8000]),fh=a.call('BASS_MusicLoad',[0,path,7,0,raw.length,flags,8000]);assert.equal(h>>>24,0xb3);assert.equal(fh>>>24,0xb3);
    function control(bytes){const p=player.create(bytes,8000,flags);try{return Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}}
    const expected=control(compressed);assert.deepEqual(control(raw),expected);let at=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
    const state=plain(player.inspect(a.music().records.get(h)));at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);assert.deepEqual(plain(player.inspect(a.music().records.get(fh))),state);a.call('BASS_MusicFree',[fh]);
    a.put(data,Buffer.alloc(raw.length+16)); // input is privately retained by BASS
    at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
    const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms,n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;
    await registry.restore(snap);a.ms=ms;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);
    const s=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(s.frame,0);assert.equal(s.voice,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);
    assert.equal(a.call('BASS_Free'),1);assert.equal(Object.keys(a.ctx._voices._map).length,0);
  }finally{a.close();}}
  console.log('PASS checked-PE public BASS raw memory/file submitted PCM, private input, restart, snapshot, stop/free (ramp OFF/ON)');
}
function main() {
  literalSuite();literalSuite(fromSource(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8')),false);encodingSuite();
  const source=fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8');
  const mutations=[
    ['admission','(s.channels !== 1 && (s.channels !== 2 || s.compressed))','(!s.compressed || s.channels !== 1 && (s.channels !== 2 || s.compressed))'],
    ['wrong sign','s.pcm.set(new Int8Array(v.buffer, v.byteOffset + s.dataOffset, s.length));','s.pcm.set(new Int8Array(v.buffer, v.byteOffset + s.dataOffset, s.length)); s.pcm.forEach((n,i)=>s.pcm[i]=n^128);'],
    ['offset','v.byteOffset + s.dataOffset, s.length','v.byteOffset + s.dataOffset + 1, s.length'],
    ['length','s.frames = s.length;','s.frames = s.length - 1;'],
    ['header prefix','v.byteOffset + s.dataOffset, s.length','v.byteOffset + s.dataOffset + 2, s.length'],
    ['buffer offset','v.byteOffset + s.dataOffset, s.length','s.dataOffset, s.length'],
    ['alias','s.pcm.set(new Int8Array(v.buffer, v.byteOffset + s.dataOffset, s.length));','s.pcm = new Int8Array(v.buffer, v.byteOffset + s.dataOffset, s.length);'],
    ['budget','charge(work, s.length);','/* missing raw copy work */'],
    ['extent','range(s.dataOffset, s.length, v.byteLength);','/* missing raw prevalidation */'],
    ['next pointer','range(s.dataOffset, s.length, v.byteLength);','range(s.dataOffset, s.length, boundaries.find(n => n > s.dataOffset));']
  ];
  for(const [name,from,to]of mutations){assert(source.includes(from),name);assert.throws(()=>literalSuite(fromSource(source.replace(from,to)),false),undefined,name+' must be RED');console.log('RED expected: '+name);}
  // Real renderer input, decoded PCM and all current lifecycles must depend on
  // the raw admission/copy implementation, not just an isolated helper.
  const mutant=browser({'it-sample-decoder':[mutations[0][1],mutations[0][2]]});assert.throws(()=>encodingSuite(mutant.renderer));
  console.log('PASS raw signed8 mono literal/extent/caps/private-copy/aliases/UMD; raw=IT214 exact renderer lifecycle/PCM, 10 mutants RED');
}
if(require.main===module)main();
module.exports={literal,moduleBytes,literalSuite,encodingSuite,publicSuite,wave};
