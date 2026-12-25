'use strict';
// Full-state crossing encoding only. Endpoint SHA-256 remains the flat SHA
// of EVERY byte. The block root is a different, explicitly versioned value.
const crypto=require('node:crypto');
const ENCODING='full-state-blocks-sha256-v1',BLOCK=65536;
const check=(v,m)=>{if(!v)throw Error('full state blocks: '+m);};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function root(hash,digests,length){
  const domain='full-state-blocks-sha256-v1\0',b=new Uint8Array(domain.length+12+digests.length);
  for(let i=0;i<domain.length;i++)b[i]=domain.charCodeAt(i);
  const d=new DataView(b.buffer);d.setUint32(domain.length,length,true);d.setUint32(domain.length+4,65536,true);
  d.setUint32(domain.length+8,digests.length/32,true);b.set(digests,domain.length+12);return hash(b);
}
// The CLI binds the actual memory before the private observer factory runs.
// JSON describes a request; only this WeakMap can authorize its live reader.
const bindings=new WeakMap(),readers=new WeakMap();
const BACKENDS=Object.freeze(['auto','simd','node-bank','node-whole-shadow','node-parallel-full']);
function validateBackend(backend){check(BACKENDS.includes(backend),'unknown Node reader backend');return backend;}
function select(memory,backend){
  validateBackend(backend);
  if(backend==='node-whole-shadow'||backend==='node-parallel-full'){
    if(backend==='node-parallel-full')check(memory.buffer instanceof SharedArrayBuffer&&memory.buffer.byteLength>=BLOCK*2,'actual shared memory with two partitions required');
    check(Number.isSafeInteger(memory.buffer.byteLength)&&memory.buffer.byteLength>0&&memory.buffer.byteLength%BLOCK===0&&memory.buffer.byteLength<=1073741824,'memory layout');
    return {code:null,mode:backend};
  }
  const code=scanner(memory.buffer.byteLength,memory.buffer instanceof SharedArrayBuffer,true);
  const simd=backend!=='node-bank'&&WebAssembly.validate(code);
  check(backend!=='simd'||simd,'SIMD reader unavailable');
  return {code,mode:simd?'simd':'node-bank'};
}
function bindNode(memory,backend='auto'){
  check(memory instanceof WebAssembly.Memory,'actual memory required');
  check(!bindings.has(memory),'memory reader already bound');
  const selected=select(memory,backend),length=memory.buffer.byteLength;
  const metadata=Object.freeze({schemaVersion:1,requested:backend,mode:selected.mode,memoryBytes:length,
    memoryShared:memory.buffer instanceof SharedArrayBuffer,bankBytes:BLOCK,
    privateShadowBytes:['node-whole-shadow','node-parallel-full'].includes(selected.mode)?length:0,
    ...(selected.mode==='node-parallel-full'?{actualThreads:2,helperSources:require('./perf-full-scan-pool.cjs').sources()}:{}),
    sourceSha256:sha(require('node:fs').readFileSync(__filename))});
  const state={...selected,metadata,active:true,count:0};bindings.set(memory,state);
  return Object.freeze({metadata,
    authenticate(){check(state.active,'memory reader retired');check(memory.buffer.byteLength===length,'memory size changed');check(state.count===1,'one actual bound reader required');
      if(state.pool){const p=state.pool.lifecycle();check(!p.retired&&!p.error&&p.threads.length===2&&p.threads.every(r=>!r.joined&&r.threadId>0),'parallel reader failed/retired');}
      return metadata;},
    statistics(){return Object.freeze({created:state.count,active:state.active});},
    lifecycle(){return state.pool?.lifecycle()||{threads:[]};},
    close(){state.active=false;return state.pool?.close()||Promise.resolve({threads:[]});}});
}
function readerIdentity(reader){const identity=readers.get(reader);check(identity,'actual Node reader required');return identity;}
function createNode(memory,options={}){
  const {flatCrossings=false}=options,binding=bindings.get(memory);
  check(!binding||binding.active,'memory reader retired');
  check(!binding||binding.count===0,'bound memory reader already created');
  if(binding&&Object.hasOwn(options,'backend'))check(options.backend===binding.metadata.requested,'bound reader backend drift');
  const selected=binding||select(memory,options.backend??'auto');
  const length=memory.buffer.byteLength,zero=Buffer.alloc(BLOCK),banks=new Array(length/BLOCK).fill(zero),digests=Buffer.alloc(banks.length*32);
  const zeroHash=Buffer.from(sha(zero),'hex');for(let i=0;i<banks.length;i++)zeroHash.copy(digests,i*32);
  const code=selected.code;
  let pool=null;
  if(selected.mode==='node-parallel-full'){
    check(binding,'parallel reader requires private memory binding');
    pool=require('./perf-full-scan-pool.cjs').create(memory);binding.pool=pool;
    check(JSON.stringify(pool.sources)===JSON.stringify(binding.metadata.helperSources),'parallel helper source drift');pool.start();
  }
  // Older Node versions lack multi-memory. Preserve their exact bank scanner.
  const ex=selected.mode==='simd'?new WebAssembly.Instance(new WebAssembly.Module(code),{input:{memory}}).exports:null;
  const list=ex?new Uint32Array(ex.private.buffer,length,banks.length):null;
  // Private mutable comparison state never aliases the immutable coverage
  // banks. Its initial zeros are real allocated bytes, not a dirty hint.
  const shadow=selected.mode==='node-whole-shadow'?Buffer.alloc(length):null;
  let current=root(sha,digests,length),primed=false,buffer=null,views=null,wholeView=null,revision=0,flatRevision=-1,flatDigest=null;
  let scans=0,flatHashes=0,wholeComparisons=0,wholeMatches=0,groupComparisons=0,bankComparisons=0,bankCopies=0;
  const size=()=>{check(!binding||binding.active,'memory reader retired');
    if(pool&&memory.buffer.byteLength!==length){binding.active=false;pool.close().catch(()=>{});}
    check(memory.buffer.byteLength===length,'memory size changed');};
  function scan(){size();scans++;const live=memory.buffer;
    if(live!==buffer){views=Array.from({length:banks.length},(_,i)=>Buffer.from(live,i*BLOCK,BLOCK));wholeView=shadow?Buffer.from(live):null;buffer=live;}
    // Equality is authoritative only after Buffer.equals examined the complete
    // equal-length memory. A mismatch falls through to the exact bank path.
    if(shadow){wholeComparisons++;if(shadow.equals(Buffer.from(live))){wholeMatches++;return;}}
    if(pool){const dirty=pool.scan();
      for(const i of dirty){banks[i]=Buffer.from(views[i]);Buffer.from(sha(banks[i]),'hex').copy(digests,i*32);pool.refresh(i,banks[i]);bankCopies++;}
      if(dirty.length){revision++;current=root(sha,digests,length);}return;}
    if(!ex){let changed=false;
      for(let i=0;i<banks.length;i++){const b=views[i];
        // A whole-memory mismatch need not cross JS/native once per clean
        // bank. Compare complete groups against the existing exact shadow;
        // only an unequal group needs the individual immutable-bank checks.
        // The last group includes its entire suffix, even when shorter than 16.
        if(shadow&&i%16===0){const end=Math.min(i+16,banks.length);groupComparisons++;
          if(wholeView.compare(shadow,i*BLOCK,end*BLOCK,i*BLOCK,end*BLOCK)===0){i=end-1;continue;}}
        if(!b.equals(banks[i])){
        banks[i]=Buffer.from(b);Buffer.from(sha(banks[i]),'hex').copy(digests,i*32);
        // Copy from the SAME immutable bytes that were just hashed. Never
        // refresh from a second potentially different live-memory read.
        if(shadow)banks[i].copy(shadow,i*BLOCK);bankCopies++;changed=true;}bankComparisons++;}
      if(changed){revision++;current=root(sha,digests,length);}return;}
    const count=ex.scan();
    for(let n=0;n<count;n++){const i=list[n]/BLOCK,b=views[i];
      banks[i]=Buffer.from(b);Buffer.from(sha(banks[i]),'hex').copy(digests,i*32);}
    if(count){revision++;current=root(sha,digests,length);}
  }
  function fullHex(){size();if(!flatCrossings){flatHashes++;return sha(new Uint8Array(memory.buffer));}
    // Coverage and this crossing are the same synchronous parked boundary.
    // Consume only its one-use scan. Otherwise scan EVERY byte, including
    // unknown raw-alias writes; revisions come from exact bank comparison.
    if(!primed)scan();primed=false;
    if(flatRevision!==revision){const h=crypto.createHash('sha256');
      for(const bank of banks)h.update(bank);flatDigest=h.digest('hex');flatRevision=revision;flatHashes++;}
    return flatDigest;
  }
  const reader={fullHex,...(!flatCrossings?{crossHex:()=>{
    size();if(!primed)scan();primed=false;return current;
  }}:{}),
    // Narrow original-observer handshake. A scan examines EVERY bank and
    // copies changed banks immutably. Only the immediately following observed
    // call may consume it. After its synchronous observed return, that same
    // private bank state supplies input coverage; no second guest scan needed.
    coverageScan(){scan();primed=true;return banks.slice();},
    coverageAfter(){size();check(!primed,'observed call did not consume full scan');return banks.slice();},
    statistics:()=>({scans,scannedBytes:scans*length,flatHashes,flatHashedBytes:flatHashes*length,
      wholeComparisons,wholeMatches,groupComparisons,bankComparisons,bankCopies,shadowBytes:shadow?length:0}),
    crossEncoding:ENCODING,globalsHash:sha,globalVectorFactory:(gl,rows,words)=>globalVector(WebAssembly,gl,rows,words)};
  readers.set(reader,binding?.metadata||Object.freeze({schemaVersion:1,requested:options.backend??'auto',mode:selected.mode,memoryBytes:length,bankBytes:BLOCK}));
  if(binding)binding.count++;
  return reader;
}
// Every integer global is freshly read by global.get into private memory;
// floating globals use the existing JS word encoder, preserving its exact NaN
// conversion semantics. No guest memory or global is ever a write destination.
function globalVector(WA,gl,rows,words){
  const u=n=>{const a=[];do{const b=n&127;n=Math.floor(n/128);a.push(b|(n?128:0));}while(n);return a;};
  const s=n=>{const a=[];for(;;){const b=n&127;n>>=7;const done=n===0&&!(b&64)||n===-1&&!!(b&64);a.push(b|(done?0:128));if(done)return a;}};
  const str=x=>[...u(x.length),...Array.from(x,c=>c.charCodeAt(0))],section=(id,b)=>[id,...u(b.length),...b];
  const widths=gl.map(g=>g.type===126||g.type===124?2:1),size=(3+gl.length*3+rows.length*(1+widths.reduce((a,b)=>a+b,0)))*4;
  const pages=Math.ceil(size/65536),memory=new WA.Memory({initial:pages,maximum:pages}),data=new DataView(memory.buffer),bytes=new Uint8Array(memory.buffer,0,size);
  let at=0;const put=v=>{data.setUint32(at,v>>>0,true);at+=4;};put(0x31474c41);put(rows.length);put(gl.length);
  gl.forEach((g,i)=>{put(g.index);put(g.type);put(widths[i]);});
  const imports=[...str('state'),...str('memory'),2,1,...u(pages),...u(pages)],body=[0],host={memory},floats=[];let count=1,index=0;
  rows.forEach((row,instance)=>{put(instance);gl.forEach((g,i)=>{
    if(g.type===127||g.type===126){const name='g'+index;host[name]=row[i];imports.push(...str('state'),...str(name),3,g.type,1);
      body.push(0x41,...s(at),0x23,...u(index),g.type===127?0x36:0x37,g.type===127?2:3,0);count++;index++;
    }else floats.push({global:row[i],type:g.type,at,width:widths[i]});
    at+=widths[i]*4;
  });});body.push(0x0b);if(at!==size)throw Error('global vector layout');
  const code=new Uint8Array([0,97,115,109,1,0,0,0,...section(1,[1,0x60,0,0]),...section(2,[...u(count),...imports]),
    ...section(3,[1,0]),...section(7,[1,...str('read'),0,0]),...section(10,[1,...u(body.length),...body])]);
  const read=new WA.Instance(new WA.Module(code),{state:host}).exports.read;
  return ()=>{read();for(const f of floats){const w=words(f.type,f.global.value);if(w.length!==f.width)throw Error('global vector float width');
    for(let i=0;i<w.length;i++)data.setUint32(f.at+i*4,w[i]>>>0,true);}return bytes;};
}
// Deterministic binary assembly of a tiny capability-limited helper. Memory 0
// is the imported guest; EVERY store/copy destination is private memory 1.
// No guest module transformation, dirty hint, guest write or host callback.
function scanner(length,shared,fused=false){
  check(Number.isSafeInteger(length)&&length>0&&length%65536===0&&length<=1073741824,'memory layout');
  const u=n=>{const a=[];do{let b=n&127;n=Math.floor(n/128);a.push(b|(n?128:0));}while(n);return a;};
  const s=n=>{const a=[];for(;;){const b=n&127;n>>=7;const done=n===0&&!(b&64)||n===-1&&!!(b&64);a.push(b|(done?0:128));if(done)return a;}};
  const str=x=>[...u(x.length),...Buffer.from(x)],section=(id,b)=>[id,...u(b.length),...b];
  const pages=length/65536,privatePages=pages+Math.ceil(pages*(fused?8:4)/65536),body=[];
  const emit=(...a)=>body.push(...a),get=i=>emit(0x20,i),set=i=>emit(0x21,i),constant=n=>emit(0x41,...s(n));
  if(!fused){
  // Locals: count, position, end, bank (i32), aggregate difference (v128).
  emit(2,4,0x7f,1,0x7b);constant(0);set(0);constant(0);set(3);
  emit(0x02,0x40,0x03,0x40);get(3);constant(length);emit(0x4f,0x0d,1);
  get(3);set(1);get(3);constant(65536);emit(0x6a);set(2);
  emit(0xfd,0x0c,...new Array(16).fill(0));set(4);emit(0x03,0x40);
  get(4);get(1);emit(0xfd,0x00,4,0); // v128.load memory 0
  get(1);emit(0xfd,0x00,0x44,1,0); // v128.load memory 1 (multi-memory memarg)
  emit(0xfd,0x51,0xfd,0x50);set(4);get(1);constant(16);emit(0x6a,0x22,1);get(2);emit(0x49,0x0d,0,0x0b);
  get(4);emit(0xfd,0x53,0x04,0x40);get(3);get(3);constant(65536);emit(0xfc,0x0a,1,0);
  constant(length);get(0);constant(2);emit(0x74,0x6a);get(3);emit(0x36,0x42,1,0);
  get(0);constant(1);emit(0x6a);set(0);emit(0x0b);
  get(3);constant(65536);emit(0x6a);set(3);emit(0x0c,0,0x0b,0x0b);get(0);emit(0x0b);
  }else{
  // Four independent SIMD accumulators, eight vectors per iteration. A bank
  // never copied to private memory has a PROVEN zero shadow. That path still
  // loads and reduces EVERY guest byte, but needs no second zero-memory load.
  // Once copied, a bank always takes the ordinary exact comparison path.
  emit(2,4,0x7f,4,0x7b);constant(0);set(0);constant(0);set(3);
  emit(0x02,0x40,0x03,0x40);get(3);constant(length);emit(0x4f,0x0d,1);
  get(3);set(1);get(3);constant(65536);emit(0x6a);set(2);
  for(let n=4;n<8;n++){emit(0xfd,0x0c,...new Array(16).fill(0));set(n);}
  const flag=()=>{constant(length+pages*4);get(3);constant(16);emit(0x76,0x6a);};
  flag();emit(0x2d,0x40,1,0,0x04,0x40);
  for(const compare of [true,false]){
    emit(0x03,0x40);
    for(let n=0;n<8;n++){
      get(4+n%4);get(1);emit(0xfd,0x00,4,...u(n*16));
      if(compare){get(1);emit(0xfd,0x00,0x44,1,...u(n*16),0xfd,0x51);}
      emit(0xfd,0x50);set(4+n%4);
    }
    get(1);constant(128);emit(0x6a,0x22,1);get(2);emit(0x49,0x0d,0,0x0b);
    if(compare)emit(0x05);
  }
  emit(0x0b);get(4);get(5);emit(0xfd,0x50);get(6);emit(0xfd,0x50);get(7);emit(0xfd,0x50,0xfd,0x53,0x04,0x40);
  get(3);get(3);constant(65536);emit(0xfc,0x0a,1,0);
  flag();constant(1);emit(0x3a,0x40,1,0);
  constant(length);get(0);constant(2);emit(0x74,0x6a);get(3);emit(0x36,0x42,1,0);
  get(0);constant(1);emit(0x6a);set(0);emit(0x0b);
  get(3);constant(65536);emit(0x6a);set(3);emit(0x0c,0,0x0b,0x0b);get(0);emit(0x0b);
  }
  return Buffer.from([0,97,115,109,1,0,0,0,
    ...section(1,[1,0x60,0,1,0x7f]),
    ...section(2,[1,...str('input'),...str('memory'),2,shared?3:1,0,...u(65536)]),
    ...section(3,[1,0]),...section(5,[1,1,...u(privatePages),...u(privatePages)]),
    ...section(7,[2,...str('scan'),0,0,...str('private'),2,1]),
    ...section(10,[1,...u(body.length),...body])]);
}
// Serialized unchanged into d8/SM. Keep this function free of Node APIs.
function createNative(memory,full,hash,code,root,globalVector){
  const length=memory.buffer.byteLength;
  function check(v,m){if(!v)throw Error('full state blocks: '+m);}
  check(length>0&&length%65536===0,'memory layout');
  const ex=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(code)),{input:{memory}}).exports;
  const list=new Uint32Array(ex.private.buffer,length,length/65536),digests=new Uint8Array(length/65536*32);
  function put(hex,at){check(typeof hex==='string'&&/^[a-f0-9]{64}$/.test(hex),'complete block SHA');
    for(let i=0;i<32;i++)digests[at+i]=parseInt(hex.slice(i*2,i*2+2),16);}
  const zero=hash(new Uint8Array(65536));for(let i=0;i<digests.length;i+=32)put(zero,i);
  let calls=0,changedBlocks=0,current=root(hash,digests,length);
  function crossHex(){check(memory.buffer.byteLength===length,'memory size changed');const n=ex.scan();
    check(Number.isInteger(n)&&n>=0&&n<=list.length,'scanner count');let prior=-1;
    for(let i=0;i<n;i++){const bank=list[i];check(bank%65536===0&&bank>prior&&bank<length,'scanner bank');prior=bank;
      put(full.hex(bank,65536),bank/65536*32);}
    // The exact scan still examines EVERY byte on EVERY crossing. An
    // unchanged digest table has the same root; match the Node observer's
    // cache without relying on writer hints or reusing a prior scan.
    if(n)current=root(hash,digests,length);
    calls++;changedBlocks+=n;return current;
  }
  return {fullHex:()=>{check(memory.buffer.byteLength===length,'memory size changed');return full.fullHex();},
    crossHex,crossEncoding:'full-state-blocks-sha256-v1',globalsHash:hash,
    globalVectorFactory:(gl,rows,words)=>globalVector(WebAssembly,gl,rows,words),statistics:()=>({calls,changedBlocks})};
}
function nativeSource(length){
  const modules=Object.fromEntries([false,true].map(shared=>{const b=scanner(length,shared,true);return [shared?'shared':'unshared',Array.from(b)];}));
  return `(function(){var codes=${JSON.stringify(modules)};var create=${createNative.toString()},root=${root.toString()},globalVector=${globalVector.toString()};return {create:function(memory,full,hash){var kind=typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared';return create(memory,full,hash,codes[kind],root,globalVector);}};})()`;
}
module.exports={ENCODING,BLOCK,BACKENDS,validateBackend,bindNode,readerIdentity,root,scanner,globalVector,createNode,createNative,nativeSource};
