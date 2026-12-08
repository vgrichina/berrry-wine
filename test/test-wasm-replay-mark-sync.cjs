'use strict';
// Full-sync marks describe the current loop boundary, including host input
// written since the prior export. Endpoint callbacks remain outside that mark.
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),vm=require('vm'),a=require('assert/strict');
const {compile}=require('../tools/watx.js'),{gexport}=require('../tools/wasm-replay/gexport.js'),R=require('../tools/wasm-replay/record.js'),C=require('../tools/perf-compressed-endpoint-consumer.cjs'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'warp-mark-sync-')),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
try{const wasm=gexport(Buffer.from(compile(`
(import "host" "memory" (memory 2 2 shared))
(global $n (mut i32) (i32.const 0))
(func (export "run") (effects) (drop (i32.load8_u (i32.const 0))) (global.set $n (i32.add (global.get $n) (i32.const 1))))
`,new Map(),{mode:'production'}).wasmBinary)).bytes;
const memory=new WebAssembly.Memory({initial:2,maximum:2,shared:true}),bytes=new Uint8Array(memory.buffer),rec=R.create({file:d+'/window.warp',wasmBytes:wasm,memory,maxPages:2,from:1,to:3,sync:'all',scanThreads:0}),inst=rec.instantiate(new WebAssembly.Module(wasm),{host:{memory}}),expected=[];
rec.mark(1,1);expected.push(sha(bytes));inst.exports.run();bytes[65535]=23;rec.mark(1,2);expected.push(sha(bytes));inst.exports.run();bytes[131071]=47;rec.mark(1,3,()=>{bytes[65536]=99;});expected.push(sha(Uint8Array.from(bytes,(v,i)=>i===65536?0:v)));rec.finish();a.ifError(rec.report().error);
const o=C.observer(WebAssembly,S.parse(wasm),sha,L.valueWords,[1,2,3]),ctx={WebAssembly:o.webAssembly,Uint8Array,Uint32Array,ArrayBuffer,SharedArrayBuffer,DataView};vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../tools/wasm-replay/replay-core.js'),'utf8'),ctx);const b=fs.readFileSync(d+'/window.warp'),words=new Uint32Array(b.buffer,b.byteOffset,b.length/4);const result=ctx.WarpReplay.run({WasmSigs:S,WarpLog:L,wasm,log:words,hash:'full',now:()=>0,onMark:o.mark});a.equal(result.ok,true);a.deepEqual(o.finish().endpoints.map(e=>e.memorySha256),expected);a.equal(result.hash.ok,true);console.log('PASS all three full-sync marks include pending host writes; post-mark callback write retained by final drain');
}finally{fs.rmSync(d,{recursive:true,force:true});}
