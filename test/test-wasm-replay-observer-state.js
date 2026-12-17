'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),a=require('assert/strict');
const S=require('../tools/wasm-replay/wasm-sigs.js'),O=require('../tools/wasm-replay/observe-state.cjs');
const {compile}=require('../tools/watx.js'),state=require('../lib/snapshot/wasm-state.js');
(async()=>{
 // The old fixture's literal name points to global 2, not global 0: WATX
 // supplied two runtime globals first. Reproduce the old ordinary TypeError.
 const old=compile('(global $g (mut i32) (i32.const 0)) (export "__wrg0" (global $g)) (func (export "run") (effects) (global.set $g (i32.const 7)))',new Map(),{mode:'production'}).wasmBinary;
 const meta=S.parse(old),ex=new WebAssembly.Instance(new WebAssembly.Module(old)).exports;
 a.equal(meta.exports.find(e=>e.name==='__wrg0').index,2);
 a.throws(()=>meta.globals.map(g=>ex['__wrg'+g.index].value),TypeError);
 a.throws(()=>O.globalExports(old),/global 0 has no export/);
 // The existing snapshot transform exports mutable state only. An all-global
 // observer must refuse an unexported immutable as well, never silently filter
 // it out or substitute its initializer for an actual instance observation.
 const constantSource='(global $constant i32 (i32.const 123)) (func (export "run") (effects))';
 const hiddenConstant=require('../tools/wasm-replay/gexport.js').gexport(state.addRunDepth(compile(constantSource,new Map(),{mode:'production'}).wasmBinary)).bytes;
 a.throws(()=>O.globalExports(hiddenConstant),/global 2 has no export/);
 const visibleConstant=state.prepareModuleBytes(compile(constantSource+' (export "constant" (global $constant))',new Map(),{mode:'production'}).wasmBinary);
 const constantRows=O.readRows([new WebAssembly.Instance(new WebAssembly.Module(visibleConstant)).exports],O.globalExports(visibleConstant));
 a.equal(constantRows[0].globals[2].words[0],123);
 const base=compile('(global $g (mut i32) (i32.const 0)) (func (export "run") (effects) (global.set $g (i32.const 7)))',new Map(),{mode:'production'}).wasmBinary;
 const bytes=state.prepareModuleBytes(base),m=S.parse(bytes),globals=O.globalExports(bytes);
 a.deepEqual(m.globals.slice(0,-1),S.parse(base).globals,'no original global renumbering/state changes');
 a.equal(m.globals.length,S.parse(base).globals.length+1);
 a.equal(m.exports.find(e=>e.name===state.RUN_DEPTH).index,m.globals.length-1);
 const native=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
 const initial=O.readRows([native],globals);native.run();const final=O.readRows([native],globals);
 a.equal(initial[0].globals.length,m.globals.length);a.equal(final[0].globals[2].words[0],7);
 a.throws(()=>O.readRows([{}],globals),/lacks/);
 const alias=globals.find(g=>g.aliases.length>1);a(alias);a.throws(()=>O.readRows([{...native,[alias.aliases[1]]:new WebAssembly.Global({value:'i32',mutable:true},1)}],globals),/aliases differ/);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'observer-state-'));
 try{for(const mode of ['normal','cancel','missing-scanner','observer-start','observer-mark','observer-end']){
  const dir=path.join(tmp,mode);fs.mkdirSync(dir);const logs={stdout:[],stderr:[]},eof={};let closed;
  const now=Date.now()/1000,r=await require('../tools/native-supervise.cjs').supervise(dir+'/native',[process.execPath,path.join(__dirname,'helpers/wasm-replay-observer-state.cjs'),mode,dir],{deadline:now+20,cleanup_deadline:now+30,grace:2,level:'pdeathsig',stdio:['ignore','pipe','pipe'],onChild(c){closed=new Promise(resolve=>c.once('close',(code,signal)=>{eof.close={code,signal};resolve();}));for(const p of ['stdout','stderr']){c[p].on('data',b=>logs[p].push(b));c[p].once('end',()=>eof[p]=true);}}});await closed;
  a.equal(eof.close.code,0,mode+': '+Buffer.concat(logs.stderr));a.equal(eof.close.signal,null);a(eof.stdout&&eof.stderr);a.equal(r.leaked,false);a.equal(r.terminationCause,null);a(JSON.parse(fs.readFileSync(dir+'/proof.json')).pass);
 }}finally{fs.rmSync(tmp,{recursive:true,force:true});}
 console.log('observer state: old RED lookup, actual twin identities/all globals, six real four-Worker lifecycle paths PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
