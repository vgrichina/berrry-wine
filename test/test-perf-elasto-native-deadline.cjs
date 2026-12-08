'use strict';
const a=require('node:assert/strict'),cp=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const child=cp.spawnSync(process.execPath,['-e',`
const a=require('node:assert/strict'),g=require('./tools/wasm-replay/gzip-native.cjs'),seen=[];
g.runNative=x=>{seen.push(x);return Promise.resolve(x);};
require('./tools/perf-elasto-active-suite.cjs');
const options={timeoutMs:900000,log:'unopened',args:['unchanged'],executable:'native'};
g.runNative(options);a.equal(seen[0].timeoutMs,2700000);a.equal(options.timeoutMs,900000);a.equal(seen[0].log,options.log);a.strictEqual(seen[0].args,options.args);
for(const timeoutMs of [1,300,899999,900001,2700000]){g.runNative({...options,timeoutMs});a.equal(seen.at(-1).timeoutMs,timeoutMs);}
console.log('9 explicit Elasto deadline wiring checks PASS');
`],{cwd:root,encoding:'utf8'});a.equal(child.status,0,child.stderr);process.stdout.write(child.stdout);
(async()=>{const {runNative}=require('../tools/wasm-replay/gzip-native.cjs');for(const timeoutMs of [0,-1,NaN,Infinity,1.5,2700001])await a.rejects(runNative({timeoutMs}),/invalid deadline/);for(const timeoutMs of [900001,2700000])await a.rejects(runNative({timeoutMs,log:'/nonexistent/elasto-deadline-input'}),e=>!e.message.includes('invalid deadline'));console.log('8 transport finite deadline admission checks PASS');})().catch(e=>{console.error(e);process.exitCode=1;});
