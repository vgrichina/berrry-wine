'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {compile}=require('../tools/watx.js'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const source=fs.readFileSync(require.resolve('../tools/wasm-replay/replay-core.js'),'utf8');
const eager=source.replace('clearSnapshotMemory();','u32.fill(0);');
assert.notEqual(eager,source,'reference replaces only SNAP clear with the original complete fill');
const PW=L.PAGE/4,pages=2,wordCount=pages*65536/4;
for(const shared of [false,true])for(const version of [1,2,3]){
 const wasm=compile(`(import "host" "memory" (memory 2 2 ${shared?'shared':''}))
  (global $g (mut i32) (i32.const 0)) (export "__wrg0" (global $g))
  (data (i32.const 0) "\\aa") (data (i32.const 118787) "\\bb")
  (func (export "poke") (param $addr i32) (param $v i32) (effects)
   (i32.store (local.get $addr) (local.get $v)))`,new Map(),{mode:'production'}).wasmBinary;
 const sigs=S.parse(wasm),xid=sigs.exports.findIndex(e=>e.name==='poke');
 const first=new Uint32Array(wordCount),last=new Uint32Array(wordCount);
 first[5*PW+1]=123;first[6*PW-1]=456;
 last[31*PW]=0xdeadbeef;last[32*PW-1]=0x7fffffff;
 function snap(values,pg,words){const out=[L.T_SNAP,values.length,1];for(const v of values)out.push(0,0x7f,v);
  if(version===3)out.push(L.SNAP_PAGES_FOLLOW,L.T_PAGES,1);else out.push(1);
  out.push(pg,...words);if(version===3)out.push(L.T_PAGES,0);return out;}
 const log=new Uint32Array([L.MAGIC,version,pages,pages,sigs.funcImports.length,sigs.exports.length,wasm.length,L.fnvBytes(wasm),
  ...snap([9],5,first.subarray(5*PW,6*PW)),L.T_MARK,1,10,
  L.T_XCALL,xid,0,20*L.PAGE+4,77,L.T_XRET,L.T_MARK,1,11,
  ...snap([13,17],31,last.subarray(31*PW,32*PW)),L.T_MARK,1,12,L.T_HASH,...L.hashWords(last,0,last.length),L.T_END]);
 function run(code){let memory,zeroPagesWritten=0;const fills=[],boundaries=[];
  function Words(arg,...rest){const words=new Uint32Array(arg,...rest);if(!memory||arg!==memory.buffer)return words;
   return new Proxy(words,{get(target,key){if(key==='fill')return(value,start=0,end=target.length)=>{
     assert.equal(value,0);for(let b=start;b<end;b+=PW){if(target.subarray(b,b+PW).every(v=>v===0))zeroPagesWritten++;}
     fills.push([start,end]);return target.fill(value,start,end);
    };const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}});
  }
  const context={Uint32Array:Words,WebAssembly:{Module:WebAssembly.Module,Global:WebAssembly.Global,Instance:WebAssembly.Instance,
   Memory:function(opts){memory=new WebAssembly.Memory(opts);return memory;}}};
  vm.runInNewContext(code,context);
  const result=context.WarpReplay.run({wasm,log,WasmSigs:S,WarpLog:L,now:()=>0,hash:'full',onEndpoint(kind,batch,words){
   boundaries.push({kind,batch,bytes:Buffer.from(memory.buffer).toString('hex')});
  },onComplete(words,instances,counts){assert(Buffer.from(memory.buffer).equals(Buffer.from(last.buffer)));assert.deepEqual(Array.from(instances,e=>e.__wrg0.value),[13,17]);}});
  assert(result.ok&&result.hash.ok&&!result.flushed&&result.settings.length===0);
  return{result:JSON.parse(JSON.stringify(result)),boundaries,zeroPagesWritten,fills};
 }
 const actual=run(source),reference=run(eager);
 assert.deepEqual(actual.result,reference.result,'unchanged complete replay/API/count/hash result');
 assert.deepEqual(actual.boundaries,reference.boundaries,'every byte agrees at every original MARK across repeated SNAP and additional instance initialization');
 assert.equal(actual.boundaries[0].bytes,Buffer.from(first.buffer).toString('hex'));
 assert.equal(actual.boundaries[2].bytes,Buffer.from(last.buffer).toString('hex'));
 assert.equal(actual.zeroPagesWritten,0,'production never writes a page whose actual contents already are all zero');
 assert(reference.zeroPagesWritten>0,'original full-fill control detects redundant zero-page writes');
 assert(actual.fills.every(([a,b])=>b-a===PW),'every changed page is cleared in full');
}
const tiers=require('../tools/test-tiers.js');assert(tiers.discoverTests().includes('test/test-wasm-replay-snapshot-zero-pages.js'));assert.equal(tiers.classifyTest('test/test-wasm-replay-snapshot-zero-pages.js'),'unit');
console.log('PASS v1/v2/v3 shared/unshared repeated SNAP, old nonzero pages, data initializers/additional instance, exact complete memory/global/API/hash equality to original eager clear, and no writes to already-zero pages; discovered unit');
