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
function createNode(memory){
  const observe=require('./perf-crossbuild-qualify.cjs').fullMemoryObserver(),length=memory.buffer.byteLength;
  return {fullHex:()=>sha(new Uint8Array(memory.buffer)),crossHex:()=>{
    check(memory.buffer.byteLength===length,'memory size changed');return root(sha,observe(memory.buffer),length);
  },crossEncoding:ENCODING};
}
// Deterministic binary assembly of a tiny capability-limited helper. Memory 0
// is the imported guest; EVERY store/copy destination is private memory 1.
// No guest module transformation, dirty hint, guest write or host callback.
function scanner(length,shared){
  check(Number.isSafeInteger(length)&&length>0&&length%65536===0&&length<=1073741824,'memory layout');
  const u=n=>{const a=[];do{let b=n&127;n=Math.floor(n/128);a.push(b|(n?128:0));}while(n);return a;};
  const s=n=>{const a=[];for(;;){const b=n&127;n>>=7;const done=n===0&&!(b&64)||n===-1&&!!(b&64);a.push(b|(done?0:128));if(done)return a;}};
  const str=x=>[...u(x.length),...Buffer.from(x)],section=(id,b)=>[id,...u(b.length),...b];
  const pages=length/65536,privatePages=pages+Math.ceil(pages*4/65536),body=[];
  const emit=(...a)=>body.push(...a),get=i=>emit(0x20,i),set=i=>emit(0x21,i),constant=n=>emit(0x41,...s(n));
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
  return Buffer.from([0,97,115,109,1,0,0,0,
    ...section(1,[1,0x60,0,1,0x7f]),
    ...section(2,[1,...str('input'),...str('memory'),2,shared?3:1,0,...u(65536)]),
    ...section(3,[1,0]),...section(5,[1,1,...u(privatePages),...u(privatePages)]),
    ...section(7,[2,...str('scan'),0,0,...str('private'),2,1]),
    ...section(10,[1,...u(body.length),...body])]);
}
// Serialized unchanged into d8/SM. Keep this function free of Node APIs.
function createNative(memory,full,hash,code,root){
  const length=memory.buffer.byteLength;
  function check(v,m){if(!v)throw Error('full state blocks: '+m);}
  check(length>0&&length%65536===0,'memory layout');
  const ex=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(code)),{input:{memory}}).exports;
  const list=new Uint32Array(ex.private.buffer,length,length/65536),digests=new Uint8Array(length/65536*32);
  function put(hex,at){check(typeof hex==='string'&&/^[a-f0-9]{64}$/.test(hex),'complete block SHA');
    for(let i=0;i<32;i++)digests[at+i]=parseInt(hex.slice(i*2,i*2+2),16);}
  const zero=hash(new Uint8Array(65536));for(let i=0;i<digests.length;i+=32)put(zero,i);
  let calls=0,changedBlocks=0;
  function crossHex(){check(memory.buffer.byteLength===length,'memory size changed');const n=ex.scan();
    check(Number.isInteger(n)&&n>=0&&n<=list.length,'scanner count');let prior=-1;
    for(let i=0;i<n;i++){const bank=list[i];check(bank%65536===0&&bank>prior&&bank<length,'scanner bank');prior=bank;
      put(full.hex(bank,65536),bank/65536*32);}
    calls++;changedBlocks+=n;return root(hash,digests,length);
  }
  return {fullHex:()=>{check(memory.buffer.byteLength===length,'memory size changed');return full.fullHex();},
    crossHex,crossEncoding:'full-state-blocks-sha256-v1',statistics:()=>({calls,changedBlocks})};
}
function nativeSource(length){
  const modules=Object.fromEntries([false,true].map(shared=>{const b=scanner(length,shared);return [shared?'shared':'unshared',Array.from(b)];}));
  return `(function(){var codes=${JSON.stringify(modules)};var create=${createNative.toString()},root=${root.toString()};return {create:function(memory,full,hash){var kind=typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared';return create(memory,full,hash,codes[kind],root);}};})()`;
}
module.exports={ENCODING,BLOCK,root,scanner,createNode,createNative,nativeSource};
