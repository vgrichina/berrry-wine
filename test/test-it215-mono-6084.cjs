'use strict';
// CC0 synthetic bytes. Literal token writer, independent expected integrators.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const decoder=require('../lib/it-sample-decoder'),renderer=require('../lib/it-renderer'),mixer=require('../lib/it-pcm-mixer');
const raw=require('./test-it-raw16-mono-6056.cjs'),single=require('./test-it-compressed16-mono-6072.cjs'),{cell}=require('./test-it-renderer');
const plain=x=>JSON.parse(JSON.stringify(x)),bad=(f,c)=>assert.throws(f,e=>!c||e.code===c);
function equal(a,b,label='PCM'){assert.equal(a.length,b.length,label+' length');for(let i=0;i<b.length;i++)assert.equal(a[i],b[i],label+' frame '+i);}
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function same(a,b){assert.deepEqual(bytes(a.pcm),bytes(b.pcm));assert.deepEqual(plain(a),plain(b));}
function block(tokens,pad=0){const n=tokens.reduce((s,t)=>s+t[1],0),b=Buffer.alloc(2+Math.ceil(n/8)+pad);b.writeUInt16LE(b.length-2);let bit=0;for(const [value,width]of tokens)for(let k=0;k<width;k++,bit++)if(value&2**k)b[2+(bit>>>3)]|=1<<(bit&7);return b;}
const wrap=(n,b)=>((n+2**(b-1))%(2**b)+2**b)%(2**b)-2**(b-1);
function compressed(pcm,bits=16,mode=215){const chunks=[],size=bits===16?16384:32768;for(let i=0;i<pcm.length;i+=size){let previous=0,difference=0;const tokens=[];for(const value of pcm.slice(i,i+size)){const next=wrap(value-previous,bits);tokens.push([wrap(mode===215?next-difference:next,bits)&(2**bits-1),bits+1]);previous=value;difference=next;}chunks.push(block(tokens));}return Buffer.concat(chunks);}
function literal(pcm=raw.words,bits=16,o={}){const base=raw.literal([{pcm,bits}]),p=276,payload=o.payload??compressed(pcm,bits,o.mode??215),b=Buffer.concat([base.subarray(0,p),payload]);b[214]|=8;b[242]=o.conversion??((o.mode??215)===215?5:1);b.writeUInt16LE(o.created??0x215,40);b.writeUInt16LE(o.compatible??0x215,42);return b;}
// All control forms, including reserved-interval endpoints, supplied explicitly.
const lowers16=[0,0,0,0,0,0,0,56,120,248,504,1016,2040,4088,8184,16376,32760];
const lowers8=[0,0,0,0,0,0,0,60,124];
function change(from,to,bits){const selector=to-(to>from?1:0);return from<=6?[[2**(from-1),from],[selector-1,bits===16?4:3]]:from<=bits?[[ (bits===16?lowers16:lowers8)[from]+selector-1,from]]:[[2**bits+to-1,bits+1]];}
function vectors(bits){const out=[],top=bits+1,lower=bits===16?lowers16:lowers8;
 for(let from=1;from<=top;from++)for(let to=1;to<=top;to++)if(from!==to){out.push({name:`${bits} width ${from}->${to}`,bytes:block([[3,top],...change(top,from,bits),[0,from],...change(from,to,bits),[0,to]],3),single:[3,3,3],double:[3,6,9]});}
 for(let w=2;w<=top;w++){const steps=w<=6?[2**(w-1)-1,-(2**(w-1)-1)]:w<=bits?[lower[w]-1,-lower[w]]:[2**(bits-1)-1,-(2**(bits-1))],tokens=[[5,top],...change(top,w,bits)],s=[5],d=[5];let first=5,second=5;for(const step of steps){tokens.push([step<0?2**Math.min(w,bits)+step:step,w]);first=wrap(first+step,bits);second=wrap(second+first,bits);s.push(first);d.push(second);}out.push({name:`${bits} signed boundary ${w}`,bytes:block(tokens,4),single:s,double:d});}
 if(bits===16)out.push({name:'17 high marker mask',bytes:block([[3,17],[0x1ff00,17],[0,1]]),single:[3,3],double:[3,6]});
 return out;}
function resetVector(bits){const n=bits===16?16384:32768,tokens=[[7,bits+1],...change(bits+1,1,bits),...Array.from({length:n-1},()=>[0,1])];return Buffer.concat([block(tokens,5),block([[2**bits-1,bits+1],[2,bits+1]],4)]);}
function decodeSuite(d=decoder){for(const bits of [8,16]){const dec=(b,n,o={})=>d.decodeIT215(b,n,{bits,...o}),top=bits+1,size=bits===16?16384:32768;
 for(const v of vectors(bits)){equal(dec(v.bytes,v.double.length).pcm,v.double,v.name);equal(d.decodeIT214(v.bytes,v.single.length,{bits}).pcm,v.single,v.name+' single');}
 // Literal deltas (no compressor): single [1,3,2,-126,1,2], double [1,4,6,-120,-119,-117] for 8bit.
 const input=block([[1,top],[2,top],[2**bits-1,top],[2**(bits-1),top],[2**(bits-1)-1,top],[1,top]]),expected=bits===8?[1,4,6,-120,-119,-117]:[1,4,6,-32760,-32759,-32757];equal(dec(input,6).pcm,expected);
 const all=Array.from({length:2**bits},(_,i)=>i-(2**(bits-1)));
 for(const pcm of [[],[0],[1],bits===16?raw.words:[-128,127,-1,1,0,64,-63],all,...[size-1,size,size+1].map(n=>Array.from({length:n},(_,i)=>wrap(i*i*7+i*19+73,bits)))]){const b=compressed(pcm,bits),r=dec(b,pcm.length);equal(r.pcm,pcm);assert(r.pcm instanceof (bits===16?Int16Array:Int8Array));assert.equal(r.endOffset,b.length);assert.equal(r.bytesRead,b.length);assert.equal(r.blocks.length,Math.ceil(pcm.length/size));assert.equal(r.work,pcm.length*(top+bits/8)+16*r.blocks.length);
  assert.equal(dec(b,pcm.length,{maxWork:r.work,maxDecodedBytes:pcm.length*bits/8,maxSampleBytes:pcm.length*bits/8}).work,r.work);
  if(pcm.length){for(const o of [{maxWork:r.work-1},{maxSampleBytes:pcm.length*bits/8-1},{maxDecodedBytes:pcm.length*bits/8-1},{maxFrames:pcm.length-1}])bad(()=>dec(b,pcm.length,o),'LIMIT');bad(()=>dec(b.subarray(0,-1),pcm.length),'TRUNCATED');}
  const g=Buffer.concat([Buffer.alloc(3,0xa7),b,Buffer.alloc(5,0x66)]);equal(dec(g.subarray(3,-5),pcm.length).pcm,pcm);equal(dec(g,pcm.length,{offset:3,endOffset:g.length-5}).pcm,pcm);
 }
 const reset=dec(resetVector(bits),size+2);for(let i=0;i<size;i++)assert.equal(reset.pcm[i],wrap(7*(i+1),bits));equal(reset.pcm.subarray(size),[-1,0]);assert.equal(reset.blocks[1].firstFrame,size);
 for(const [b,n,c]of [[Buffer.alloc(0),1,'TRUNCATED'],[Buffer.from([1]),1,'TRUNCATED'],[Buffer.alloc(2),1,'INVALID'],[Buffer.from([1,0,0,0,0,0]),1,'TRUNCATED'],[block([[2**bits+top,top]]),1,'INVALID'],[block([[2**bits+255,top]]),1,'INVALID'],[block([[2**bits+5,top],[32,6]]),1,'TRUNCATED']])bad(()=>dec(b,n),c);
 const b=compressed([1,4,-3,27,-19],bits);for(let n=0;n<b.length;n++)bad(()=>dec(b.subarray(0,n),5),'TRUNCATED');
 const control=block(Array.from({length:10000},()=>[2**bits+bits,top]));bad(()=>dec(control,1,{maxWork:100}),'LIMIT');bad(()=>dec(control,1),'TRUNCATED');
 const padded=block([[1,top]],65530);assert.equal(dec(padded,1).bytesRead,padded.length);bad(()=>dec(padded.subarray(0,-1),1),'TRUNCATED');
 for(const n of [-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])bad(()=>dec(b,n),'INVALID');bad(()=>dec(b,0xffffffff),'LIMIT');bad(()=>dec(b,1,{bits:24}),'UNSUPPORTED');bad(()=>dec(b,1,{maxInputBytes:b.length-1}),'LIMIT');bad(()=>dec(b,1,{endOffset:b.length+1}),'TRUNCATED');bad(()=>dec(new Uint8Array(new SharedArrayBuffer(b.length)),1),'UNSUPPORTED');
 }}
function tableSuite(d=decoder,m=mixer){for(const bits of [8,16]){const pcm=bits===16?raw.words:[-128,127,-1,1,0,64,-63],load=(b,o)=>d.loadITSampleTable(b,o);
 for(const created of [0,0x213,0x214,0x215,0x216,0x5000])for(const compatible of [0x214,0x215])for(const mode of [214,215]){const b=literal(pcm,bits,{created,compatible,mode}),r=load(b);equal(r.samples[0].pcm,pcm);assert.equal(r.createdVersion,created);assert.equal(r.compatibleVersion,compatible);assert.equal(r.work,276+pcm.length*(bits+1+(bits===16?2:mode===215?1:0))+16);const mix=m.createMixer(r,{sampleRate:8000});mix.reset();}
 const b=literal(pcm,bits),r=load(b),s=r.samples[0],g=Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(5)]);equal(load(g.subarray(7,-5)).samples[0].pcm,pcm);b[s.dataOffset+2]^=127;equal(s.pcm,pcm);s.pcm.fill(0);assert.notDeepEqual(b,literal(pcm,bits));
 const edit=fn=>{const b=literal(pcm,bits);fn(b,196);return load(b);};
 for(const c of [0,2,3,4,6,7,8,9,13,16,255])bad(()=>edit((b,h)=>b[h+46]=c),'UNSUPPORTED');bad(()=>edit((b,h)=>b[h+18]|=4),'TRUNCATED');bad(()=>edit((b,h)=>{b[h+18]&=~8;b[h+46]=4;}),'UNSUPPORTED');for(const v of [0x213,0x216])bad(()=>edit(b=>b.writeUInt16LE(v,42)),'UNSUPPORTED');
 for(const p of [0,192,196,275])bad(()=>edit((b,h)=>b.writeUInt32LE(p,h+72)),'INVALID');bad(()=>edit((b,h)=>b.writeUInt32LE(0xffffffff,h+72)),'TRUNCATED');bad(()=>edit((b,h)=>b.writeUInt32LE(0xffffffff,h+48)),'LIMIT');
 for(const o of [{maxDecodedBytes:pcm.length*bits/8-1},{maxSampleBytes:pcm.length*bits/8-1},{maxTotalFrames:pcm.length-1},{maxWork:r.work-1}])bad(()=>load(literal(pcm,bits),o),'LIMIT');
 const empty=literal([],bits);empty.writeUInt32LE(0xffffffff,268);assert.equal(load(empty).samples[0].pcm.length,0);empty[214]&=~1;empty[242]=255;assert.equal(load(empty).samples[0].pcm.length,0);
 const t=load(literal(pcm,bits)),privateMix=m.createMixer(t,{sampleRate:8000});privateMix.startVoice({id:1,sample:1,note:60,pitchCents:0,volume:1,pan:0});t.samples[0].pcm.fill(0);equal(privateMix.render(pcm.length).pcm,pcm.flatMap(x=>[x/2**(bits-1),0]));privateMix.reset();
 for(const edit of [s=>s.flags&=~8,s=>s.channels=2,s=>s.conversion=4,s=>s.compressed=false]){const r=load(literal(pcm,bits));edit(r.samples[0]);bad(()=>m.createMixer(r,{sampleRate:8000}));}
 }
 // Mixed IT215/IT214 and raw, both sizes, independent private buffers.
 const specs=[{pcm:[-128,127,3],bits:8},{pcm:raw.words,bits:16},{pcm:[7,3,-4],bits:8},{pcm:raw.words,bits:16}],base=raw.literal(specs),start=192+84*specs.length,prefix=Buffer.from(base.subarray(0,start)),chunks=[];let pos=start;
 specs.forEach((s,i)=>{const h=192+4*specs.length+80*i,p=compressed(s.pcm,s.bits,i<2?215:214);prefix[h+18]|=8;prefix[h+46]=i<2?5:1;prefix.writeUInt32LE(pos,h+72);chunks.push(p);pos+=p.length;});const mixed=Buffer.concat([prefix,...chunks]),r=d.loadITSampleTable(mixed);r.samples.forEach((s,i)=>equal(s.pcm,specs[i].pcm));bad(()=>d.loadITSampleTable(mixed,{maxTotalFrames:r.totalFrames-1}),'LIMIT');bad(()=>d.loadITSampleTable(mixed,{maxDecodedBytes:specs.reduce((n,s)=>n+s.pcm.length*s.bits/8,0)-1}),'LIMIT');
 // Every new compressed extent, including later 8-bit data, before allocation.
 let allocations=0;class C8 extends Int8Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}class C16 extends Int16Array{constructor(...a){super(...a);if(typeof a[0]==='number'&&a[0])allocations++;}}
 const c={Uint8Array,Int8Array:C8,Int16Array:C16,DataView,SharedArrayBuffer};vm.runInNewContext(fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),c);
 const malformed=Buffer.from(mixed);malformed.writeUInt32LE(mixed.length-1,192+4*specs.length+80+72);
 for(const [b,o,code]of [[malformed,{},'TRUNCATED'],[mixed,{maxDecodedBytes:1},'LIMIT'],[mixed,{maxWork:1},'LIMIT']]){bad(()=>c.ITSampleDecoder.loadITSampleTable(b,o),code);assert.equal(allocations,0);}
}
function transcode(b,modes=215){const r=decoder.loadITSampleTable(b),start=Math.min(...r.samples.map(s=>s.dataOffset)),prefix=Buffer.from(b.subarray(0,start)),chunks=[];let pos=start;for(const [i,s]of r.samples.entries()){const mode=Array.isArray(modes)?modes[i]:modes,payload=mode===0?Buffer.from(b.subarray(s.dataOffset,s.endOffset)):compressed(Array.from(s.pcm),s.bits,mode);prefix[s.headerOffset+18]=(s.flags&~8)|(mode?8:0);prefix[s.headerOffset+46]=mode===215?5:1;prefix.writeUInt32LE(pos,s.headerOffset+72);chunks.push(payload);pos+=payload.length;}return Buffer.concat([prefix,...chunks]);}
function moduleBytes(o={},bits=16,mode=215){const specs=o.samples||[{pcm:bits===16?single.wave():single.wave().map(x=>x>>8),loop:[100,900,true],sustain:[200,700,true]},{pcm:bits===16?single.wave(777):single.wave(777).map(x=>x>>8),loop:[1,700]}];return transcode(raw.moduleBytes({...o,samples:specs,literal16:true},[bits,bits]),mode);}
function encodingSuite(api=renderer){single.encodingSuite({createRenderer(b,...args){const d=decoder.loadITSampleTable(b);return api.createRenderer(d.samples.some(s=>s.compressed)?transcode(b):b,...args);}});
 const key=cell(null,null,60,1,64),player=require('../lib/it-bass-player');
 for(const bits of [8,16])for(const ramp of [false,true])for(const mode of [215,214,0]){const o={nna:[1,1],pps:[8,0],random:[13,13],swing:[50,50],rows:[[key],[cell(10,0x37,64,1,64)],[cell(19,0)],[cell(24,255)],[cell(null,null,255)],[cell(3,0)]]},b=moduleBytes(o,bits,mode),reference=moduleBytes(o,bits,0),x=api.createRenderer(b,8000,{repeat:1,ramp}),y=api.createRenderer(reference,8000,{repeat:1,ramp});
 for(const n of [0,1,158,1,321,7,93,480,640,1234]){same(x.render(n),y.render(n));assert.deepEqual(plain(x.getState()),plain(y.getState()));}x.reset();y.reset();same(x.render(1701),y.render(1701));x.stop();y.stop();x.reset();y.reset();same(x.render(1701),y.render(1701));x.dispose();y.dispose();
 const one=api.createRenderer(b,8000,{repeat:1,ramp}),parts=api.createRenderer(b,8000,{repeat:1,ramp}),all=one.render(1701),chunks=[],events=[],ended=[];for(const n of [0,1,159,321,0,7,93,480,640]){const r=parts.render(n);chunks.push(...r.pcm);events.push(...r.events);ended.push(...r.ended);}equal(chunks,all.pcm);assert.deepEqual(plain(events),plain(all.events));assert.deepEqual(plain(ended),plain(all.ended));assert.deepEqual(plain(parts.getState()),plain(one.getState()));one.dispose();parts.dispose();
 const p=player.create(b,8000,ramp?0x204:4);player.pull(p,2048);player.pull(p,2048);const live=player.inspect(p).voice.voices.filter(v=>v&&!v.ended);assert(live.some(v=>v.foreground));assert(live.some(v=>!v.foreground));const q={...p,bytes:new Uint8Array(p.bytes)};assert.deepEqual(player.pull(p,997),player.pull(q,997));assert.deepEqual(plain(player.inspect(p)),plain(player.inspect(q)));player.dispose(p);player.dispose(q);
 }
}
function mutants(){const source=fs.readFileSync(require.resolve('../lib/it-sample-decoder'),'utf8'),list=[
 ['mode selection','s.conversion === 5));','false));'],
 ['version selects mode','s.conversion === 5));','compatibleVersion === 0x215));'],
 ['8 single accumulator','second = (second + delta) << 24 >> 24;','second = delta;'],
 ['16 single accumulator','second16 = (second16 + delta16) << 16 >> 16;','second16 = delta16;'],
 ['8 second reset','let second = 0;','let second = written ? pcm[written-1] : 0;'],
 ['16 second reset','let second16 = 0;','let second16 = written16 ? pcm[written16-1] : 0;'],
 ['8 first reset','width = 9, delta = 0;','width = 9, delta = written ? 7 : 0;'],
 ['16 first reset','width16 = 17, delta16 = 0;','width16 = 17, delta16 = written16 ? 7 : 0;'],
 ['8 sign','Math.min(width, 8)','8'],
 ['16 sign','Math.min(width16, 16)','16'],
 ['8 saturated wrap','second = (second + delta) << 24 >> 24;','second = Math.max(-128,Math.min(127,second+delta));'],
 ['16 saturated wrap','second16 = (second16 + delta16) << 16 >> 16;','second16 = Math.max(-32768,Math.min(32767,second16+delta16));'],
 ['8 marker alters accumulator','width = next;','width = next; second = 0;'],
 ['16 marker alters accumulator','width16 = next16;','width16 = next16; second16 = 0;'],
 ['8 cross block','n > size * 8 - bit)','n > (end-payload) * 8 - bit)'],
 ['16 cross block','n > size * 8 - bit16)','n > (end-payload) * 8 - bit16)'],
 ['8 byte work','charge(work, frames);','charge(work, 0);'],
 ['16 byte work','charge(work, bytes);','charge(work, frames);'],
 ['aggregate bytes','decodedBytes += bytes;','decodedBytes += s.length;']
 ];for(const [name,from,to]of list){assert(source.includes(from),name+' anchor');const c={Uint8Array,Int8Array,Int16Array,DataView,SharedArrayBuffer};vm.runInNewContext(source.replace(from,to),c);assert.throws(()=>{decodeSuite(c.ITSampleDecoder);tableSuite(c.ITSampleDecoder);},undefined,name+' RED');console.log('RED expected '+name);}}
async function publicSuite(module){const {fixture}=require('./test-bass-it-music'),player=require('../lib/it-bass-player'),{createSnapshotRegistry}=require('../lib/snapshot/registry'),{registerAudioPart}=require('../lib/snapshot/audio-part');
 for(const bits of [8,16])for(const flags of [4,0x204]){const o={nna:[1,1],random:[13,13],swing:[50,50],pps:[8,0],rows:[[cell(15,1,60,1,64)],[cell(10,0x37,64,1,64)],[cell(19,0)],[cell(24,255)],[cell(16,0x10)],[cell(22,80)],[cell(23,1)],[cell(null,null,255)],[cell(2,0)]]},a=fixture(module),b=moduleBytes(o,bits),rawb=moduleBytes(o,bits,0);try{a.call('BASS_Init',[-1,8000,0,0,0]);const data=a.alloc(b.length+16),path=a.alloc(64);a.put(data,Buffer.concat([Buffer.alloc(7,0xa7),b,Buffer.alloc(9,0x66)]));a.put(path,Buffer.from('C:\\it215-6084.it\0'));a.vfs.files.set('c:\\it215-6084.it',{data:Buffer.concat([Buffer.alloc(7),b,Buffer.alloc(9)]),attrs:32});const h=a.call('BASS_MusicLoad',[1,data,7,0,b.length,flags,8000]),fh=a.call('BASS_MusicLoad',[0,path,7,0,b.length,flags,8000]);assert.equal(h>>>24,0xb3);assert.equal(fh>>>24,0xb3);
 const p=player.create(rawb,8000,flags);let expected;try{expected=Buffer.concat([Buffer.from(player.pull(p,2048)),Buffer.from(player.pull(p,2048))]);}finally{player.dispose(p);}let at=a.records.length;assert.equal(a.call('BASS_ChannelPlay',[h,1]),1);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);const state=plain(player.inspect(a.music().records.get(h)));at=a.records.length;a.call('BASS_ChannelPlay',[fh,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);assert.deepEqual(plain(player.inspect(a.music().records.get(fh))),state);a.call('BASS_MusicFree',[fh]);a.put(data,Buffer.alloc(b.length+16));at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),expected);
 const live=player.inspect(a.music().records.get(h)).voice.voices.filter(v=>v&&!v.ended);assert(live.some(v=>v.foreground));assert(live.some(v=>!v.foreground));const registry=createSnapshotRegistry();registerAudioPart(registry,a.ctx,{session:true});const snap=registry.save(),ms=a.ms,n=a.records.length;a.tick(91);const next=a.records.slice(n).map(r=>r.pcm.toString('hex')),digest=registry.digests().audio;await registry.restore(snap);a.ms=ms;const k=a.records.length;a.tick(91);assert.deepEqual(a.records.slice(k).map(r=>r.pcm.toString('hex')),next);assert.equal(registry.digests().audio,digest);const s=a.music().records.get(h);a.call('BASS_ChannelStop',[h]);assert.equal(s.frame,0);assert.equal(s.voice,0);a.call('BASS_ChannelPlay',[h,1]);assert.equal(a.call('BASS_MusicFree',[h]),1);assert.equal(s.bytes,null);a.call('BASS_Free');assert.equal(Object.keys(a.ctx._voices._map).length,0);
 }finally{a.close();}}
 for(const bits of [8,16])for(const ramp of [false,true]){const pcm=bits===16?raw.words:[-128,127,-1,1,0,64,-63],b=moduleBytes({channelPan:0,samples:[{pcm,loop:null},{pcm:[0],loop:null}],rows:[[cell(null,null,60,1,64)],[cell(3,0)]]},bits),a=fixture(module);try{a.call('BASS_Init',[-1,8000,0,0,0]);const p=a.alloc(b.length);a.put(p,b);const h=a.call('BASS_MusicLoad',[1,p,0,0,b.length,ramp?0x200:0,8000]);assert.equal(h>>>24,0xb3);a.call('BASS_ChannelPlay',[h,1]);const out=Buffer.concat(a.records.map(r=>r.pcm)),expected=pcm.flatMap((v,i)=>[Math.trunc(v*(bits===16?0.5:128)*(ramp?Math.min(1,(i+1)/8):1))||0,0]);equal(Array.from({length:expected.length},(_,i)=>out.readInt16LE(i*2)),expected);assert.equal(out.length,(320+(ramp?8:0))*4);const at=a.records.length;a.call('BASS_ChannelPlay',[h,1]);assert.deepEqual(Buffer.concat(a.records.slice(at).map(r=>r.pcm)),out);a.tick(2000);assert.equal(a.call('BASS_ChannelIsActive',[h]),0);a.call('BASS_MusicFree',[h]);a.call('BASS_Free');}finally{a.close();}}
 console.log('PASS checked PE IT215 signed8/16 public memory/file/privateinput/submittedPCM/liveNNA snapshot/restart/stopfree/literal PCM/C00 drain');}
function main(){decodeSuite();tableSuite();encodingSuite();const b=raw.browser();decodeSuite(b.decoder);tableSuite(b.decoder,b.mixer);encodingSuite(b.renderer);mutants();console.log('PASS IT215 signed8/16 mono literal/reference-ready vectors/limits/UMD/renderer/lifecycle');}
if(require.main===module)main();module.exports={block,compressed,literal,change,vectors,resetVector,decodeSuite,tableSuite,transcode,moduleBytes,encodingSuite,publicSuite};
