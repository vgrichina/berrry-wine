'use strict';
// CC0 synthetic IT inputs. Explicit L/R PCM and literal tokens are the oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const decoder=require('../lib/it-sample-decoder'),mixer=require('../lib/it-pcm-mixer'),renderer=require('../lib/it-renderer');
const raw=require('./test-it-raw-stereo-6096.cjs'),mono=require('./test-it215-mono-6084.cjs'),raw16=require('./test-it-raw16-mono-6056.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x)),bad=(f,c)=>assert.throws(f,e=>!c||e.code===c),bytes=p=>Buffer.from(p.buffer,p.byteOffset,p.byteLength);
function equal(p,a){assert.equal(p.length,a.length);for(let i=0;i<a.length;i++)assert.equal(p[i],a[i],'scalar '+i);}
function transcode(b,mode=214){
  const table=decoder.loadITSampleTable(b),start=Math.min(...table.samples.map(s=>s.dataOffset)),prefix=Buffer.from(b.subarray(0,start)),chunks=[];let pos=start;
  for(const s of table.samples){assert.equal(s.channels,2);prefix[s.headerOffset+18]|=8;prefix[s.headerOffset+46]=mode===215?5:1;prefix.writeUInt32LE(pos,s.headerOffset+72);
    for(const plane of s.pcmChannels){const chunk=mono.compressed(Array.from(plane),s.bits,mode);chunks.push(chunk);pos+=chunk.length;}}
  return Buffer.concat([prefix,...chunks]);
}
function moduleBytes(o={},bits=8,mode=214){return transcode(raw.moduleBytes(o,bits),mode);}
function literal(left=raw.L8,right=raw.R8,bits=8,mode=214,o={}){
  const offset=o.offset??277,payload=o.payload??Buffer.concat([mono.compressed(left,bits,mode),mono.compressed(right,bits,mode)]),base=raw.literal([{left,right,bits}],{offset});
  const b=Buffer.concat([base.subarray(0,offset),payload]);b[214]|=8;b[242]=mode===215?5:1;b.writeUInt16LE(o.created??0x214,40);b.writeUInt16LE(o.compatible??0x214,42);return b;
}
function check(d,b,left,right,bits,mode){
  const r=d.loadITSampleTable(b),s=r.samples[0],offset=s.dataOffset;
  assert.equal(s.pcm,undefined);assert.equal(s.channels,2);assert.equal(s.frames,left.length);assert.equal(s.bytesRead,b.length-offset);assert.equal(s.endOffset,b.length);
  assert.equal(r.totalFrames,left.length);equal(s.pcmChannels[0],left);equal(s.pcmChannels[1],right);
  assert.notEqual(s.pcmChannels[0].buffer,s.pcmChannels[1].buffer);assert.notEqual(s.pcmChannels[0].buffer,b.buffer);
  for(const p of s.pcmChannels)assert(p instanceof (bits===16?Int16Array:Int8Array));
  const size=bits===16?0x4000:0x8000,blocks=Math.ceil(left.length/size);
  assert.equal(s.blocks.length,blocks*2);let end=offset;
  s.blocks.forEach((v,i)=>{assert.equal(v.channel,Math.floor(i/blocks));assert.equal(v.firstFrame,(i%blocks)*size);assert.equal(v.frames,Math.min(size,left.length-v.firstFrame));assert.equal(v.headerOffset,end);assert.equal(v.payloadOffset,end+2);assert.equal(v.endOffset,end+2+b.readUInt16LE(end));end=v.endOffset;});assert.equal(end,b.length);
  const work=276+left.length*bits/8*2+s.blocks.reduce((n,v)=>n+16+v.bitsRead,0);assert.equal(r.work,work);
  assert.equal(d.loadITSampleTable(b,{maxWork:work,maxDecodedBytes:left.length*bits/8*2}).work,work);
  if(left.length)for(const o of [{maxWork:work-1},{maxDecodedBytes:left.length*bits/8*2-1},{maxSampleBytes:left.length*bits/8*2-1},{maxFrames:left.length-1},{maxTotalFrames:left.length-1}])bad(()=>d.loadITSampleTable(b,o),'LIMIT');
  return r;
}
function decodeSuite(d=decoder,source=fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8')){
  for(const bits of [8,16])for(const mode of [214,215]){
    const left=bits===8?raw.L8:raw.L16,right=bits===8?raw.R8:raw.R16,size=bits===16?0x4000:0x8000;
    for(const created of [0,0x214,0x215,0x5000])for(const compatible of [0x214,0x215])check(d,literal(left,right,bits,mode,{created,compatible}),left,right,bits,mode);
    for(const n of [0,1,size-1,size,size+1,2**bits]){
      const a=Array.from({length:n},(_,i)=>monoWrap(i-2**(bits-1),bits)),z=Array.from({length:n},(_,i)=>monoWrap(2**(bits-1)-1-i,bits)),b=literal(a,z,bits,mode,{offset:4095});check(d,b,a,z,bits,mode);
      const sliced=Buffer.concat([Buffer.alloc(7,0xa7),b,Buffer.alloc(9,0x66)]).subarray(7,-9);assert.deepEqual(plain(d.loadITSampleTable(sliced)),plain(d.loadITSampleTable(b)));
    }
    // Distinct nonzero accumulators surround every possible width transition.
    const vectors=mono.vectors(bits),key=mode===215?'double':'single';
    for(const v of vectors){const z=vectors.findLast(w=>w[key].length===v[key].length&&w.name!==v.name)||v,payload=Buffer.concat([v.bytes,z.bytes]);check(d,literal(v[key],z[key],bits,mode,{payload}),v[key],z[key],bits,mode);}
    // Literal tokens, with distinct L/R integrators and ignored final bits/bytes.
    const l=mono.block([[1,bits+1],[2,bits+1],[2**bits-1,bits+1]],5),r=mono.block([[7,bits+1],[2**bits-3,bits+1],[4,bits+1]],11);
    const lp=mode===215?[1,4,6]:[1,3,2],rp=mode===215?[7,11,19]:[7,4,8];
    l.fill(0xa7,l.length-5);r.fill(0x66,r.length-11);const b=literal(lp,rp,bits,mode,{payload:Buffer.concat([l,r])});check(d,b,lp,rp,bits,mode);
    const resetLeft=mode===215?[...Array.from({length:size},(_,i)=>monoWrap(7*(i+1),bits)),-1,0]:[...Array(size).fill(7),-1,1],resetRight=resetLeft.map((v,i)=>monoWrap(v*3+i,bits));
    check(d,literal(resetLeft,resetRight,bits,mode,{payload:Buffer.concat([mono.resetVector(bits),mono.compressed(resetRight,bits,mode)])}),resetLeft,resetRight,bits,mode);
    // Unused bits in the last payload byte do not become tokens or carry.
    const unused=mono.block([[1,bits+1]]),last=unused.length-1;unused[last]|=0xfe;
    check(d,literal([1],[7],bits,mode,{payload:Buffer.concat([unused,mono.compressed([7],bits,mode)])}),[1],[7],bits,mode);
    for(let n=0;n<r.length;n++)bad(()=>d.loadITSampleTable(b.subarray(0,277+l.length+n)),'TRUNCATED');
    const invalid=mono.block([[2**bits+bits+1,bits+1]]);bad(()=>d.loadITSampleTable(literal([1],[1],bits,mode,{payload:Buffer.concat([mono.compressed([1],bits,mode),invalid])})),'INVALID');
    const short=Buffer.from([1,0,0]);bad(()=>d.loadITSampleTable(literal([1],[1],bits,mode,{payload:Buffer.concat([short,mono.compressed([1],bits,mode)])})),'TRUNCATED');
    const long=Buffer.from(b);long.writeUInt16LE(65535,277);bad(()=>d.loadITSampleTable(long),'TRUNCATED');
    for(const cvt of [0,2,3,4,6,7,8,9,13,16,255]){const x=literal(left,right,bits,mode);x[242]=cvt;bad(()=>d.loadITSampleTable(x),'UNSUPPORTED');}
    for(const n of [0xffffffff,0x80000000]){const x=literal(left,right,bits,mode);x.writeUInt32LE(n,244);bad(()=>d.loadITSampleTable(x),'LIMIT');}
    const table=check(d,literal(left,right,bits,mode),left,right,bits,mode),s=table.samples[0],m=mixer.createMixer(table,{sampleRate:8000});m.startVoice({id:1,sample:1,note:60,pitchCents:0,volume:1,pan:128});s.pcmChannels.forEach(p=>p.fill(0));equal(m.render(left.length).pcm,left.flatMap((v,i)=>[v/2**bits,right[i]/2**bits]));m.stop();
    const input=literal(left,right,bits,mode),privateTable=d.loadITSampleTable(input);input.fill(0);equal(privateTable.samples[0].pcmChannels[0],left);equal(privateTable.samples[0].pcmChannels[1],right);
    const alias=moduleBytes({literal16:true,samples:[{left,right},{left,right}]},bits,mode),parsed=d.loadITSampleTable(alias),first=parsed.samples[0],pointer=parsed.samples[1].headerOffset+72;alias.writeUInt32LE(first.dataOffset,pointer);const aliases=d.loadITSampleTable(alias);equal(aliases.samples[1].pcmChannels[1],right);aliases.samples[0].pcmChannels.forEach(p=>p.fill(0));equal(aliases.samples[1].pcmChannels[0],left);equal(aliases.samples[1].pcmChannels[1],right);
    alias.writeUInt32LE(first.blocks.find(v=>v.channel===1).headerOffset,pointer);bad(()=>d.loadITSampleTable(alias),'TRUNCATED');
    const shared=new Uint8Array(new SharedArrayBuffer(b.length));shared.set(b);bad(()=>d.loadITSampleTable(shared),'UNSUPPORTED');
    for(const change of [s=>s.pcmChannels[1]=s.pcmChannels[0],s=>s.pcm=s.pcmChannels[0],s=>s.pcmChannels.pop(),s=>s.compressed=false,s=>s.conversion=0]){const t=d.loadITSampleTable(literal(left,right,bits,mode));change(t.samples[0]);bad(()=>mixer.createMixer(t));}
  }
  // A later right extent must fail before any nonempty PCM allocation.
  let allocations=0;class C8 extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}class C16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
  const c={Uint8Array,Int8Array:C8,Int16Array:C16,DataView,SharedArrayBuffer};vm.runInNewContext(source,c);
  bad(()=>c.ITSampleDecoder.loadITSampleTable(moduleBytes().subarray(0,-1)),'TRUNCATED');assert.equal(allocations,0);
}
function monoWrap(n,bits){return ((n+2**(bits-1))%(2**bits)+2**bits)%(2**bits)-2**(bits-1);}
function same(a,b){assert.deepEqual(bytes(a.pcm),bytes(b.pcm));assert.deepEqual(plain(a),plain(b));}
function encodingSuite(api=renderer){
  const key=(n=60)=>cell(null,null,n,1,64),player=require('../lib/it-bass-player');
  const songs=[{},...[0,1,2,3].map(n=>({nna:[n,1],fadeouts:[[1,128]],rows:[[key()],[key(64)],[cell(null,null,255)],[key(67)],[cell(2,0)]],envelopes:[[1,'volume',[[0,64],[3,40]]],[1,'pan',[[0,-16],[4,16]]],[1,'pitch',[[0,0],[4,4]]]]})),
    {pps:[8,0],random:[13,13],swing:[50,50],nna:[1,1],rows:[[key()],[cell(10,0x37,64,1,64)],[cell(19,0)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[key(62)],[cell(2,0)]]},
    {vibrato:[[1,64,64,3]],rows:[[cell(15,1,60,1,64)],[cell(15,0,67,1,64)],[cell(19,0x91)],[cell(null,null,255)],[key()],[cell(2,0)]]}];
  for(const bits of [8,16])for(const mode of [214,215])for(const ramp of [false,true])for(const o of songs){
    const b=moduleBytes(o,bits,mode),reference=raw.moduleBytes(o,bits),x=api.createRenderer(b,8000,{repeat:1,ramp}),y=api.createRenderer(reference,8000,{repeat:1,ramp});
    for(const n of [0,1,158,1,321,7,93,480,640,1234]){same(x.render(n),y.render(n));assert.deepEqual(plain(x.getState()),plain(y.getState()));}
    x.reset();y.reset();same(x.render(1701),y.render(1701));x.stop();y.stop();x.reset();y.reset();same(x.render(1701),y.render(1701));x.dispose();y.dispose();
    const one=api.createRenderer(b,8000,{repeat:1,ramp}),parts=api.createRenderer(b,8000,{repeat:1,ramp}),all=one.render(1701),pcm=[],events=[],ended=[];for(const n of [0,1,159,321,0,7,93,480,640]){const r=parts.render(n);pcm.push(...r.pcm);events.push(...r.events);ended.push(...r.ended);}equal(pcm,all.pcm);assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ended),plain(all.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));one.dispose();parts.dispose();
  }
  for(const bits of [8,16])for(const mode of [214,215])for(const ramp of [false,true]){
    const b=moduleBytes({nna:[1,1],rows:[[key()],[key(64)],[cell(2,0)]]},bits,mode),p=player.create(b,8000,ramp?0x204:4);player.pull(p,2048);player.pull(p,2048);const live=player.inspect(p).voice.voices.filter(v=>v&&!v.ended);assert(live.some(v=>v.foreground));assert(live.some(v=>!v.foreground));const q={...p,bytes:new Uint8Array(p.bytes)};assert.deepEqual(player.pull(p,997),player.pull(q,997));assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
  }
}
function mutants(){
  const source=fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),list=[
    ['admission','(s.channels !== 1 && s.channels !== 2)','(s.channels !== 1)'],
    ['wrong plane','s.pcmChannels = [left.pcm, right.pcm];','s.pcmChannels = [right.pcm, left.pcm];'],
    ['plane alias','s.pcmChannels = [left.pcm, right.pcm];','s.pcmChannels = [left.pcm, left.pcm];'],
    ['consumed offset','left.endOffset, end, cap','s.dataOffset + s.length * s.bits / 8, end, cap'],
    ['padding','pos = payloadEnd;','pos = payload + Math.ceil(bit / 8);'],
    ['16 padding','pos16 = payloadEnd;','pos16 = payload + Math.ceil(bit16 / 8);'],
    ['8 block carry','width = 9, delta = 0;','width = 9, delta = written ? 7 : 0;'],
    ['16 block carry','width16 = 17, delta16 = 0;','width16 = 17, delta16 = written16 ? 7 : 0;'],
    ['mode','left.endOffset, end, cap, work, s.conversion === 5)','left.endOffset, end, cap, work, false)'],
    ['cap','decodedBytes += bytes;','decodedBytes += bytes / s.channels;'],
    ['8 sign','Math.min(width, 8)','8'],
    ['16 sign','Math.min(width16, 16)','16'],
    ['work','charge(work, s.length * 2);','charge(work, 0);'],
    ['right preflight','compressedExtent(v, s.length, right, end, blockFrames);','range(right, 0, end);']
  ];
  for(const [name,from,to]of list){assert(source.includes(from),name+' anchor');const c={Uint8Array,Int8Array,Int16Array,DataView,SharedArrayBuffer};vm.runInNewContext(source.replace(from,to),c);assert.throws(()=>decodeSuite(c.ITSampleDecoder,source.replace(from,to)),undefined,name+' must be RED');console.log('RED expected '+name);}
}
async function publicSuite(module){
  const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
  for(const bits of [8,16])for(const mode of [214,215])for(const ramp of [false,true]){
    const a=fixture(module),o={literal16:true,c5:[8000,8000],channelPan:32,samples:[{left:bits===8?raw.L8:raw.L16,right:bits===8?raw.R8:raw.R16,loop:null},{left:[0],right:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]},b=moduleBytes(o,bits,mode),flags=ramp?0x200:0;
    try{
      a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]));a.put(path,Buffer.from('C:\\compressed6104.it\0'));a.vfs.files.set('c:\\compressed6104.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});
      for(const mem of [1,0]){
        const h=a.call('BASS_MusicLoad',[mem,mem?data:path,7,0,b.length,flags,8000]);assert.equal(h>>>24,0xb3);let n=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);const pcm=Buffer.concat(a.records.slice(n).map(r=>r.pcm));assert.equal(pcm.length,(320+(ramp?8:0))*4);
        const expected=o.samples[0].left.flatMap((v,i)=>[Math.trunc(v*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0,Math.trunc(o.samples[0].right[i]*(bits===8?64:.25)*(ramp?(i+1)/8:1))||0]);equal(Array.from({length:14},(_,i)=>pcm.readInt16LE(i*2)),expected);
        const state=a.music().records.get(h);n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),pcm);a.tick(1000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_ChannelStop',[h]);assert.equal(state.frame,0);a.call('BASS_MusicFree',[h]);assert.equal(state.bytes,null);
      }
      const opts={nna:[1,1],rows:[[cell(null,null,60,1,64)],[cell(null,null,64,1,64)],[cell(2,0)]]},long=moduleBytes(opts,bits,mode),p=a.alloc(long.length);a.put(p,long);const h=a.call('BASS_MusicLoad',[1,p,0,0,long.length,flags|4,8000]);assert.equal(h>>>24,0xb3);a.put(p,Buffer.alloc(long.length));let n=a.records.length;a.call('BASS_ChannelPlay',[h,1]);const control=player.create(raw.moduleBytes(opts,bits),8000,flags|4);const expected=Buffer.concat([Buffer.from(player.pull(control,2048)),Buffer.from(player.pull(control,2048))]);player.dispose(control);assert.deepEqual(Buffer.concat(a.records.slice(n).map(r=>r.pcm)),expected);
      const live=player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended);assert(live.some(v=>v.foreground));assert(live.some(v=>!v.foreground));
      const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms;n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=ms;n=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(n).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);
      a.call('BASS_ChannelStop',[h]);a.call('BASS_MusicFree',[h]);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
    }finally{a.close();}
  }
  console.log('PASS checked PE compressed stereo signed8/16 IT214/215 memory/file literal submittedPCM/C00/privateinput/restart/liveNNA snapshot/stopfree ramp OFF/ON');
}
function main(){decodeSuite();encodingSuite();const b=raw16.browser();decodeSuite(b.decoder);encodingSuite(b.renderer);mutants();console.log('PASS compressed stereo8/16 IT214/215 literals/all values/widths/planes/blocks/padding/caps/privatecopies/renderer/UMD');}
if(require.main===module)main();module.exports={literal,moduleBytes,transcode,check,decodeSuite,encodingSuite,publicSuite,mutants};
