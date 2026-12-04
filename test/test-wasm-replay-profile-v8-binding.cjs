'use strict';
const test=require('node:test'),a=require('node:assert/strict'),P=require('../tools/wasm-replay-profile.cjs');
test('V8 stripped native labels require equal indices and a pinned singleton module',()=>{
 const hash='a'.repeat(64),script='b'.repeat(64),map={moduleSha256:'c'.repeat(64),functions:[{index:0,imported:true,names:['host']},{index:1,imported:false,names:['exported_probe']},{index:2,imported:false,declaredName:'named_probe',names:['named_probe']}]};
 const binding={engine:'v8',tier:'optimized',pid:17,moduleSha256:map.moduleSha256,executableSha256:hash,observedExecutableSha256:hash,creationSite:'/replay.js line 1 > WebAssembly.Module',moduleCount:1,scriptSha256:script,observedScriptSha256:script};
 const record=symbol=>({begin:0x1000n,end:0x1002n,pid:17,symbol,codeIndex:'9',codeSha256:'d'.repeat(64)}),dump=symbol=>({header:{pid:17},records:[record(symbol)]}),maps='1000-2000 r-xp 0 00:00 0';
 const run=(symbol,b=binding,m=maps)=>P.bindV8Ranges(dump(symbol),map,b,m);
 const ranges=run('JS:wasm-function[1]-1-turbofan');a.equal(ranges.length,1);a.equal(ranges[0].functionIndex,1);a.equal(ranges[0].moduleSha256,map.moduleSha256);a.equal(ranges[0].codeSha256,'d'.repeat(64));
 a.equal(run('JS:named_probe-2-turbofan').length,1);a.equal(run('JS:exported_probe-1-turbofan').length,1);
 for(const symbol of ['JS:wasm-function[2]-1-turbofan','JS:wasm-function[0]-0-turbofan','JS:wasm-function[9]-9-turbofan','JS:wasm-function[2]-2-turbofan','JS:foreign-2-turbofan'])a.throws(()=>run(symbol),/index|function|name/);
 for(const symbol of ['Builtin:WasmResume','JS:wasm-function[1]-1-liftoff','JS:ordinary /replay.js:4'])a.equal(run(symbol).length,0);
 for(const change of [{engine:'sm'},{tier:'baseline'},{moduleSha256:'wrong'},{observedExecutableSha256:'wrong'},{pid:99},{moduleCount:2},{moduleCount:undefined},{scriptSha256:'wrong'},{observedScriptSha256:'wrong'},{creationSite:''}])a.throws(()=>run('JS:wasm-function[1]-1-turbofan',{...binding,...change}),/identity|PID|singleton/);
 a.throws(()=>run('JS:wasm-function[1]-1-turbofan',binding,'1000-2000 r--p 0 00:00 0'),/range/);
 a.throws(()=>run('JS:wasm-function[1]-1-turbofan',binding,'2000-3000 r-xp 0 00:00 0'),/range/);
});
