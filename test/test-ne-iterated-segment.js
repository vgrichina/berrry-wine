'use strict';
// Authored NE images exercise the production task and DLL loaders.
const assert=require('node:assert/strict'),fs=require('node:fs');
function record(repeat,bytes){const b=Buffer.alloc(4+bytes.length);b.writeUInt16LE(repeat);b.writeUInt16LE(bytes.length,2);b.set(bytes,4);return b;}
function image(encoded,allocation=0x1000,reloc=false){
 const b=Buffer.alloc(0x1000),n=0x80,w=(o,v)=>b.writeUInt16LE(v,o);
 b.write('MZ');b.writeUInt32LE(n,60);b.write('NE',n);
 w(n+4,0x80);w(n+6,2);w(n+14,2);w(n+0x16,1);w(n+0x18,0x800);w(n+0x1a,2);
 w(n+0x1c,2);w(n+0x22,0x40);w(n+0x32,4);
 w(n+0x40,0x20);w(n+0x42,2);w(n+0x46,0x100);b.set([0xeb,0xfe],0x200);
 w(n+0x48,0x30);w(n+0x4a,encoded.length);w(n+0x4c,9|(reloc?0x100:0));w(n+0x4e,allocation);
 b.set(encoded,0x300);
 if(reloc){const p=0x300+encoded.length;w(p,1);b[p+2]=3;w(p+4,0x310);w(p+6,1);w(p+8,0x12);}
 return b;
}
(async()=>{
 const mod=await WebAssembly.compile(fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm'));
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),imports={};
 for(const i of WebAssembly.Module.imports(mod)){const g=imports[i.module]||={};g[i.name]=i.kind==='memory'?memory:()=>0;}
 const {exports:e}=await WebAssembly.instantiate(mod,imports),view=new Uint8Array(memory.buffer);
 const read=(index,offset,n)=>Array.from({length:n},(_,i)=>e.guest_read8(e.win16_seg_base(index)+offset+i));
 const literal=Buffer.alloc(20,0x71);literal.writeUInt16LE(0xffff,16);
 const encoded=Buffer.concat([record(256,Buffer.from([0])),record(128,Buffer.from([0x12,0x34,0x56,0x78])),record(1,literal),record(0,Buffer.from([0xee])),record(3,Buffer.from([0xab]))]);
 const b=image(encoded,0x1000,true);view.set(b,e.get_staging());assert(e.load_ne(b.length)>0);
 assert.deepEqual(read(2,0x100,8),[0x12,0x34,0x56,0x78,0x12,0x34,0x56,0x78],'iterated records expand');
 assert.deepEqual(read(2,0x30c,12),[0x71,0x71,0x71,0x71,0x12,0,15,0,0xab,0xab,0xab,0],'fixup uses expanded offsets; zero-repeat and BSS');
 const id=1;view.set(b,e.win16_dll_staging(id));assert.equal(e.load_ne_dll_sized(id,b.length),1);
 // The first task has two segments, one thunk segment and its PSP; DLL
 // placement is found through its public export lookup-independent table.
 let dll=0;for(let i=4;i<20;i++)if(e.win16_seg_base(i)&&read(i,0x100,4).join(',')==='18,52,86,120')dll=i;
 assert(dll,'DLL expands its own data');assert.deepEqual(read(dll,0x314,4),[0xab,0xab,0xab,0]);
 assert.deepEqual(read(dll,0x310,4),[0x12,0,((dll-1)<<3)|7,0],'DLL fixup selector uses its own segment run');
 const full=image(record(32768,Buffer.from([0x5a,0xa5])),0);view.set(full,e.get_staging());assert(e.load_ne(full.length)>0);
 assert.deepEqual(read(2,65532,4),[0x5a,0xa5,0x5a,0xa5],'full 64KB expansion');
 const small=image(record(200,Buffer.from([1,2])),0x100);view.set(small,e.get_staging());assert(e.load_ne(small.length)>0);
 assert.deepEqual(read(2,396,4),[1,2,1,2],'minimum allocation grows to expanded data');
 for(const [name,bytes,alloc]of [
  ['short header',Buffer.from([1,0,2]),0x1000],
  ['short literal',Buffer.from([1,0,2,0,0x55]),0x1000],
  ['allocation overflow',record(40000,Buffer.from([1,2])),0],
 ]){const bad=image(bytes,alloc);view.set(bad,e.get_staging());assert(e.load_ne(bad.length)<0,name);view.set(bad,e.win16_dll_staging(1));assert.equal(e.load_ne_dll_sized(1,bad.length),0,'DLL '+name);}
 console.log('PASS production NE task/DLL iterated expansion, expanded relocations, 64KB, BSS and malformed bounds');
})().catch(err=>{console.error(err);process.exitCode=1;});
