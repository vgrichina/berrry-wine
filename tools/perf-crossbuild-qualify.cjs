#!/usr/bin/env node
'use strict';
// Fixed-work qualification, never a CPU measurement. Canonical capture bytes
// and expected results are immutable. See docs/perf/crossbuild-qualification-20261202.md.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { isDeepStrictEqual: equal } = require('node:util');
const S = require('./wasm-replay/wasm-sigs.js');
const L = require('./wasm-replay/log-format.js');
const F = require('../lib/snapshot/format.js');
const check = (v, m) => { if (!v) throw Error('crossbuild: ' + m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const pin = f => ({ path: fs.realpathSync(f), sha256: sha(fs.readFileSync(f)) });
function verified(a) { check(a && path.isAbsolute(a.path) && pin(a.path).sha256 === a.sha256, 'artifact hash drift'); return a.path; }
const producer = () => [__filename,'perf-service-clock.cjs','perf-suite.js','bench-box.js','wasm-abi-diff.js','native-supervise.cjs','native-proc.cjs','../lib/cli-child-observation.js', ...['wasm-sigs.js','log-format.js','replay-core.js','gexport.js'].map(n => path.join(__dirname,'wasm-replay',n)), '../lib/snapshot/format.js','../lib/snapshot/wasm-state.js','../lib/snapshot/codec.js','../lib/batch-clock.js','../lib/guest-clock.js','wasm-replay/record.js','wasm-replay/gzip-reader.cjs','wasm-replay/gzip-transport.cjs','wasm-replay/output-budget.cjs','wasm-replay/snapshot-gzip-store.cjs','wasm-replay/byte-spans.cjs','../lib/snapshot/phase-storage.js'].map(f => pin(path.resolve(__dirname,f)));
function uint(b, state) {
  let n=0, shift=0, v;
  do { check(state.p < b.length && shift < 35, 'invalid u32'); v=b[state.p++]; n+=(v&127)*2**shift; shift+=7; } while(v&128);
  check(n<=0xffffffff, 'u32 overflow'); return n;
}
function parts(b) {
  check(b.subarray(0,8).equals(Buffer.from('0061736d01000000','hex')), 'invalid wasm header');
  const out=[], state={p:8};
  while(state.p<b.length) { const id=b[state.p++], n=uint(b,state), p=state.p; state.p+=n; check(state.p<=b.length,'truncated wasm section'); out.push({id,body:b.subarray(p,state.p)}); }
  check(out.filter(s=>s.id===10).length===1, 'one code section required'); return out;
}
function bodies(b) {
  const sec=parts(b).find(s=>s.id===10).body, state={p:0}, n=uint(sec,state), out=[];
  for(let i=0;i<n;i++) { const len=uint(sec,state), p=state.p; state.p+=len; check(state.p<=sec.length,'truncated body'); out.push(sec.subarray(p,state.p)); }
  check(state.p===sec.length,'trailing code bytes'); return out;
}
function localEnd(body) { const s={p:0}, n=uint(body,s); for(let i=0;i<n;i++){uint(body,s);s.p++;} check(s.p<body.length,'invalid locals'); return s.p; }
function names(b, kind) {
  const nameSection=parts(b).find(s=>s.id===0 && s.body[0]===4 && s.body.subarray(1,5).toString()==='name');
  if(!nameSection)return null;
  const b0=nameSection.body, s={p:5};
  while(s.p<b0.length){ const id=b0[s.p++], len=uint(b0,s), end=s.p+len; check(end<=b0.length,'invalid names');
    if(id===kind){ const count=uint(b0,s), map=new Map(); for(let i=0;i<count;i++){const index=uint(b0,s), n=uint(b0,s), value=b0.subarray(s.p,s.p+n).toString('utf8');s.p+=n;check(!map.has(index)&&value.length,'duplicate/empty index name');map.set(index,value);} check(s.p===end,'name trailing bytes');return map; } s.p=end;
  } return null;
}
function compatible(source, candidate) {
  check(WebAssembly.validate(source)&&WebAssembly.validate(candidate),'invalid/unsupported wasm');
  const a=parts(source), b=parts(candidate);
  check(equal(a.map(s=>s.id),b.map(s=>s.id)), 'section order/set mismatch');
  for(let i=0;i<a.length;i++) if(a[i].id!==10) check(a[i].body.equals(b[i].body), 'ABI/table/layout/global/custom section mismatch: '+a[i].id);
  const aa=bodies(source), bb=bodies(candidate), changed=[];
  check(aa.length===bb.length, 'function count mismatch');
  let control=true;
  for(let i=0;i<aa.length;i++) {
    if(aa[i].equals(bb[i]))continue;
    changed.push(i);
    const x=localEnd(aa[i]), y=localEnd(bb[i]);
    check(aa[i].subarray(0,x).equals(bb[i].subarray(0,y)), 'local layout mismatch '+i);
    const delta=bb[i].length-aa[i].length;
    if(!(delta>0 && bb[i].subarray(y,y+delta).every(op=>op===1) && aa[i].subarray(x).equals(bb[i].subarray(y+delta))))control=false;
  }
  check(changed.length>0, 'distinct code bodies required');
  const m=S.parse(source);
  if(!control) {
    // Complete declaration identities, never a guessed correspondence of equal
    // types or table slots. Unnamed production builds support only the proven
    // identity transform above. No foreign compiler facts are trusted.
    const fn=names(source,1), gn=names(source,7);
    check(fn && gn, 'general body edits require complete function/global identity names');
    check(fn.size===m.funcImports.length+aa.length && new Set(fn.values()).size===fn.size &&
      Array.from({length:fn.size},(_,i)=>fn.has(i)).every(Boolean), 'incomplete function identities');
    check(gn.size===m.globals.length && new Set(gn.values()).size===gn.size && m.globals.every(g=>gn.has(g.index)), 'incomplete global identities');
    check(m.imports.every(i=>i.kind==='func'||i.kind==='memory'), 'unsupported imported table/global');
    for(const body of [...aa,...bb]) immutableInstanceState(body);
  }
  check(!a.some(s=>s.id===8), 'start functions unsupported');
  check(a.some(s=>s.id===0 && s.body.includes(Buffer.from('wine-region-layout'))), 'region layout identity missing');
  return { kind: control?'entry-nop-control':'named-code-only', changedFunctions:changed.map(i=>i+m.funcImports.length), nonCodeSha256:sha(Buffer.concat(a.filter(s=>s.id!==10).flatMap(s=>[Buffer.from([s.id]),s.body]))) };
}
function immutableInstanceState(body) {
  // Use the maintained instruction walker, not a byte search (immediates may
  // contain opcode bytes). Tables/passive segments/grown memories are absent
  // from snapshot state; no general edit may mutate those hidden resources.
  let misc=false;
  const r={buf:body,pos:localEnd(body),byte(){const b=body[this.pos++];check(b!==0x26&&b!==0x40,'mutable table/memory layout unsupported');if(b===0xfc)misc=true;return b;},
    u32(){const s={p:this.pos},n=uint(body,s);this.pos=s.p;if(misc){misc=false;check(n<8||n===10||n===11||n===16,'passive segment/table mutation unsupported');}return n;},
    skipLeb(){let count=0,v;do{check(this.pos<body.length&&count++<10,'invalid signed LEB');v=body[this.pos++];}while(v&128);},bytes(n){check(this.pos+n<=body.length,'truncated instruction');this.pos+=n;}};
  require('./wasm-abi-diff.js').walkCode(r,body.length,[],0);
  check(r.pos===body.length,'trailing function instructions');
}
// Deliberately only pure getters: wrappers of a global.get, with no imported
// calls, loads, arithmetic or instrumentation. Read the exported saved global
// directly so qualification cannot change the run it observes.
function getterGlobal(bytes, name) {
  const m=S.parse(bytes), bs=bodies(bytes), ex=m.exports.find(e=>e.name===name);
  check(ex && ex.kind==='func' && ex.params.length===0 && equal(ex.results,[0x7f]), 'missing counter '+name);
  let index=ex.index; const seen=new Set();
  for(;;) {
    check(!seen.has(index) && index>=m.funcImports.length,'impure/cyclic counter '+name);seen.add(index);
    const b=bs[index-m.funcImports.length], s={p:0}; check(uint(b,s)===0,'counter locals unsupported');
    const op=b[s.p++], idx=uint(b,s); check(b[s.p++]===11 && s.p===b.length,'impure counter '+name);
    if(op===0x10){index=idx;continue;}
    check(op===0x23 && m.globals.some(g=>g.index===idx&&g.type===0x7f),'counter must read i32 global');
    check(m.exports.some(e=>e.name==='__wrg'+idx && e.kind==='global'&&e.index===idx),'counter global not exported'); return idx;
  }
}
function words(file) { const b=fs.readFileSync(file); check(b.length%4===0,'unaligned WARP'); return new Uint32Array(b.buffer,b.byteOffset,b.length/4); }
// Authenticate stored bytes first, then decode one segment in RAM. The gzip
// reader also checks decoded hashes, sizes, order and WARP segment linkage.
function replayInput(file, segmentPins) {
  const files=[pin(file),...segmentPins];
  for(let i=0;i<files.length;i++) {
    check(files[i].path===fs.realpathSync(i?file+'.s'+i:file),'noncontiguous input segments');
    verified(files[i]);
  }
  const fd=fs.openSync(file,'r'),magic=Buffer.alloc(2);
  try { check(fs.readSync(fd,magic,0,2,0)===2,'short replay input'); } finally { fs.closeSync(fd); }
  // The maintained snapshot-backed store reconstructs the EXACT original
  // gzip members. Authenticate/decode it through the same bounded reader;
  // physical storage bytes are never interpreted as raw WARP instructions.
  const stored=require('./wasm-replay/snapshot-gzip-store.cjs').isStored(file);
  if(!stored&&(magic[0]!==0x1f||magic[1]!==0x8b))return n=>words(verified(files[n]));
  const reader=require('./wasm-replay/gzip-reader.cjs').createGzipReader(file);
  check(reader.segments===files.length,'gzip segment pin count');
  reader.verifyAll();
  return n=>{verified(files[n]);return reader.segment(n);};
}
// Independent bounded grammar walk: END must be at EOF, nested calls balanced,
// no unconsumed segment or trailing events, full hashes only, one initial SNAP.
function audit(logFile, wasm, segmentPins) {
  const m=S.parse(wasm), logs=[pin(logFile),...segmentPins], counts={xcalls:0,icalls:0,mem:0,memBytes:0,insts:0};
  const input=replayInput(logFile,segmentPins);
  let w=input(0), p=8, segment=0, snaps=0, hashes=0, lastTag=null, expectedHash=null, marks=[], stack=[], runCalls=0;
  check(w[0]===L.MAGIC && w[1]>=1 && w[1]<=3 && w[4]===m.funcImports.length && w[5]===m.exports.length && w[6]===wasm.length && w[7]===L.fnvBytes(wasm),'original WARP/module fingerprint mismatch');
  const fnv=w[7], pages=w[2];
  const take=()=>{check(p<w.length,'truncated WARP');return w[p++];};
  const skip=n=>{check(Number.isSafeInteger(n)&&n>=0&&p+n<=w.length,'truncated WARP payload');p+=n;};
  for(;;){ const t=take();
    if(t===L.T_SEG){check(take()===++segment && segment<logs.length && p===w.length,'segment chain mismatch');w=input(segment);p=3;check(w[0]===L.SEG_MAGIC&&w[1]===segment&&w[2]===fnv,'segment header mismatch');continue;}
    if(t===L.T_SNAP){check(++snaps===1 && !marks.length && !counts.xcalls,'SNAP must precede fixed work');const ni=take(),ng=take();counts.insts=ni;for(let i=0;i<ni*ng;i++){take();const ty=take();skip(S.words(ty));}const np=take();if(np!==L.SNAP_PAGES_FOLLOW)skip(np*1025);}
    else if(t===L.T_PAGES)skip(take()*1025);
    else if(t===L.T_MEM){counts.mem++;const nr=take();for(let i=0;i<nr;i++){take();const n=take();counts.memBytes+=n;skip(Math.ceil(n/4));}}
    else if(t===L.T_XCALL||t===L.T_ICALL){const id=take();take();const f=t===L.T_XCALL?m.exports[id]:m.funcImports[id];check(f&&f.params,'invalid crossing');if(t===L.T_XCALL&&f.name==='run')runCalls++;stack.push({tag:t,results:f.results});skip(f.params.reduce((n,ty)=>n+S.words(ty),0));counts[t===L.T_XCALL?'xcalls':'icalls']++;}
    else if([L.T_XRET,L.T_IRET,L.T_XTHROW,L.T_ITHROW].includes(t)){const f=stack.pop();check(f&&(f.tag===L.T_XCALL)===(t===L.T_XRET||t===L.T_XTHROW),'unbalanced crossing');if(t===L.T_XRET||t===L.T_IRET)skip(f.results.reduce((n,ty)=>n+S.words(ty),0));}
    else if(t===L.T_INST){check(take()===counts.insts++,'instance index mismatch');}
    else if(t===L.T_MARK){check(take()===L.MARK_BATCH&&!stack.length,'invalid batch mark');marks.push(take());}
    else if(t===L.T_HASH){check(!stack.length,'hash inside import');hashes++;expectedHash=[take(),take()];}
    else if(t===L.T_GHASH){skip(take()*2);skip(take()*2);skip(take());skip(2);}
    else if(t===L.T_END){check(snaps===1&&hashes===1&&!stack.length&&p===w.length&&segment===logs.length-1,'incomplete/trailing WARP');break;}
    else throw Error('crossbuild: unknown WARP event '+t);
    lastTag=t;
  }
  check(lastTag===L.T_HASH||lastTag===L.T_GHASH,'END must follow final hash');
  check(marks.length>=2&&marks.every((v,i)=>!i||v===marks[i-1]+1),'noncontiguous batch marks');
  return {counts,hash:expectedHash,firstMark:marks[0],lastMark:marks.at(-1),marks:marks.length,pages,runCalls};
}
function memoryDigest(data) {
  const n=data.readUInt32LE(0), bitmap=data.subarray(8,8+Math.ceil(n/8)), h=crypto.createHash('sha256'), zero=Buffer.alloc(4096);
  let p=8+bitmap.length, used=0;
  for(let i=0;i<n;i++){if(bitmap[i>>3]&(1<<(i&7))){h.update(data.subarray(p,p+4096));p+=4096;used++;}else h.update(zero);}
  check(p===data.length&&used===data.readUInt32LE(4),'invalid WASNAP memory');return h.digest('hex');
}
function snapshot(file, source, clockRequired=false) {
  const chunks=F.readSnapshot(file), metas=chunks.filter(c=>c.tag==='META');check(metas.length===1,'one META required');const meta=JSON.parse(metas[0].data);
  check(meta.moduleSha===sha(source)&&meta.gexport===1&&typeof meta.schema==='string'&&meta.schema.length&&Array.isArray(meta.parts),'snapshot source/schema mismatch');
  check(!meta.tree&&!meta.workers,'process trees/parallel workers unsupported');
  const mem=chunks.filter(c=>c.tag==='MEMM'), glob=chunks.filter(c=>c.tag==='GLOB');check(mem.length===1&&glob.length===1,'snapshot memory/global chunks');
  const host=chunks.filter(c=>c.tag==='HOST').map(c=>c.id);check(equal(host.slice().sort(),meta.parts.slice().sort()),'host-part set mismatch');
  let hostClock;
  if(clockRequired) {
    const cs=chunks.filter(c=>c.tag==='HOST'&&c.id==='clock');check(cs.length===1,'original clock part required');
    const z=cs[0].data.indexOf(0);check(z>0&&JSON.parse(cs[0].data.subarray(0,z)).v===1,'unsupported clock part version');
    const encoded=F.decodeHost(cs[0].data.subarray(z+1));
    const c=require('../lib/snapshot/codec.js').decode(encoded.json,encoded.blobs);
    if(c.epoch===null)hostClock=require('./perf-service-clock.cjs').read({source,meta,data:mem[0].data,
      globals:JSON.parse(glob[0].data),clock:c,bodies:bodies(source)});
    else {
    check(c.epoch&&c.readers===null&&c.startup?.active===false&&c.startup.offset===0,'unsupported correctness host clock');
    check(['batch','callsInBatch','lastTick','pausedMs'].every(k=>Number.isSafeInteger(c.tick[k])&&c.tick[k]>=0)&&
      ['batch','ms','step'].every(k=>Number.isSafeInteger(c.epoch[k])&&c.epoch[k]>=0)&&c.epoch.step>0&&
      c.tick.batch===Math.max(0,meta.batch-1),'invalid loop-top clock state');
    const batchClock=require('../lib/batch-clock.js').createBatchClock(c.epoch.step);
    Object.assign(batchClock.state,c.tick);Object.assign(batchClock.epoch,c.epoch);
    const guestClock=require('../lib/guest-clock.js').createGuestClockSource({batchClock});
    hostClock={batch:meta.batch,publishedMilliseconds:guestClock.publish(),tick:c.tick,epoch:c.epoch};
    }
  }
  return {meta, memorySha256:memoryDigest(mem[0].data),globals:JSON.parse(glob[0].data),...(clockRequired?{hostClock}:{})};
}
const memoryEncoding='full-state-chunks-sha256-v1', memoryBlockBytes=65536;
// Every block is compared byte-for-byte on EVERY crossing. An equal block
// retains its SHA256; a changed block is copied into private storage and
// rehashed. Zero groups share an immutable shadow, never guest storage.
// This is the same ordered block-digest encoding as eagerly rehashing every
// byte, under the same SHA256 collision assumption as the original observer.
// It deliberately has a new domain/version: historical flat digests are not
// interchangeable. No guest writes, dirty hints, sampling or skipped bytes.
function fullMemoryObserver() {
  const groupBlocks=16, groupBytes=groupBlocks*memoryBlockBytes;
  const zero=Buffer.alloc(groupBytes),zeroHash=crypto.createHash('sha256').update(zero.subarray(0,memoryBlockBytes)).digest();
  let length, groups, hashes, guestBuffer;
  return memory=>{
    check(memory.byteLength>0&&memory.byteLength%memoryBlockBytes===0,'observer memory layout');
    if(length===undefined){
      length=memory.byteLength;hashes=Buffer.alloc(length/memoryBlockBytes*32);
      for(let i=0;i<hashes.length;i+=32)zeroHash.copy(hashes,i);
      groups=Array.from({length:Math.ceil(length/groupBytes)},(_,i)=>{
        const offset=i*groupBytes,size=Math.min(groupBytes,length-offset);
        return {offset,size,saved:zero.subarray(0,size),private:false,view:null,blocks:null};
      });
    }
    check(memory.byteLength===length,'observer memory layout changed');
    // Keep only zero-copy guest views; rebind on ArrayBuffer replacement,
    // including memory.grow(0). Each group contains original 64 KiB leaves.
    if(guestBuffer!==memory){
      const bytes=Buffer.from(memory);
      for(const g of groups){
        g.view=bytes.subarray(g.offset,g.offset+g.size);
        g.blocks=Array.from({length:g.size/memoryBlockBytes},(_,i)=>g.view.subarray(i*memoryBlockBytes,(i+1)*memoryBlockBytes));
      }
      guestBuffer=memory;
    }
    for(const g of groups){
      // A successful comparison reads EVERY byte of the entire group.
      // A mismatch falls back to every original leaf comparison/copy/SHA.
      if(g.view.equals(g.saved))continue;
      if(!g.private){g.saved=Buffer.from(g.saved);g.private=true;}
      for(let i=0;i<g.blocks.length;i++){
        const block=g.blocks[i],saved=g.saved.subarray(i*memoryBlockBytes,(i+1)*memoryBlockBytes);
        if(!block.equals(saved)){
          block.copy(saved);
          crypto.createHash('sha256').update(saved).digest().copy(hashes,(g.offset/memoryBlockBytes+i)*32);
        }
      }
    }
    return hashes;
  };
}
function observe({wasm,log,segments,snapshotState}) {
  const bytes=fs.readFileSync(wasm), source=fs.readFileSync(snapshotState.sourceWasm), instances=[], memories=[];
  const input=replayInput(log,segments);
  const counters={clock:getterGlobal(bytes,'get_tick_count'),present:getterGlobal(bytes,'get_present_frame_ends')};
  const gl=S.parse(bytes).globals.filter(g=>g.mutable);
  const globalRefs=[];
  const values=()=>globalRefs.map(row=>row.map(g=>{const v=g.value;return typeof v==='bigint'?v.toString():Object.is(v,-0)?'-0':Number.isNaN(v)?'NaN':v;}));
  const deep=snapshotState.boundaryMode==='all-crossings-full-state', trace=crypto.createHash('sha256');let traceEvents=0;
  const memoryState=fullMemoryObserver();
  if(deep)trace.update(memoryEncoding+'\0');
  const crossing=(kind,name,instance,fn,args)=>{
    function record(phase,value){
      traceEvents++;
      trace.update(JSON.stringify([kind,name,instance,phase,value],(_,v)=>typeof v==='bigint'?v.toString():Object.is(v,-0)?'-0':Number.isNaN(v)?'NaN':v));
      if(deep){trace.update(JSON.stringify([memories[0].buffer.byteLength,memoryBlockBytes]));trace.update(memoryState(memories[0].buffer));trace.update(JSON.stringify(values()));}
    }
    record('call',Array.from(args));let result;
    try { result=fn(...args); }
    catch(e){record('throw',[e.name,e.message]);throw e;}
    record('return',result);return result;
  };
  // Read the maintained replayer unchanged. Intercept only instance creation
  // and memory allocation. Wrappers observe guest calls without state writes.
  const context={WasmSigs:S,WarpLog:L,WebAssembly:{Module:WebAssembly.Module,
    Memory:function(o){const m=new WebAssembly.Memory(o);memories.push(m);return m;},
    Instance:function(m,i){
      const index=instances.length, host={};
      for(const [name,value] of Object.entries(i.host))host[name]=typeof value==='function'?function(...args){return crossing('import',name,index,value,args);}:value;
      const x=new WebAssembly.Instance(m,{host}), exports={};instances.push(x.exports);
      globalRefs.push(gl.map(g=>x.exports['__wrg'+g.index]));
      for(const [name,value] of Object.entries(x.exports))exports[name]=typeof value==='function'?function(...args){return crossing('export',name,index,value,args);}:value;
      return {exports};
    }}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'wasm-replay/replay-core.js'),'utf8'),context);
  const marks=[];let initial;
  const result=context.WarpReplay.run({wasm:bytes,log:input(0),segment:input,WasmSigs:S,WarpLog:L,logWasm:source,now:()=>0,hash:'full',onMark:(kind,batch)=>{
    if(!marks.length)initial={memorySha256:sha(Buffer.from(memories[0].buffer)),globals:values()};
    marks.push({batch,clock:instances[0]['__wrg'+counters.clock].value>>>0,present:instances.map(ex=>ex['__wrg'+counters.present].value>>>0)});
  }});
  const savedGlobals=initial.globals.map(row=>snapshotState.globalIndices.map(index=>row[gl.findIndex(g=>g.index===index)]));
  check(initial.memorySha256===snapshotState.memorySha256&&equal(savedGlobals,snapshotState.globals),'WARP SNAP differs from original WASNAP');
  const end={memorySha256:sha(Buffer.from(memories[0].buffer)),globalsSha256:sha(Buffer.from(JSON.stringify(values())))};
  if(snapshotState.end) {
    const saved=values().map(row=>snapshotState.globalIndices.map(index=>row[gl.findIndex(g=>g.index===index)]));
    check(end.memorySha256===snapshotState.end.memorySha256&&equal(saved,snapshotState.end.globals),'WARP endpoint differs from original end WASNAP');
    for(const rows of [initial.globals,values()])check(rows.every(row=>gl.every((g,index)=>snapshotState.globalIndices.includes(g.index)||row[index]===0)),'snapshot wrapper globals must be zero at endpoints');
  }
  const first=marks[0],last=marks.at(-1);check(last.present.length===first.present.length,'window instance set changed');
  return JSON.parse(JSON.stringify({result,boundaryProof:{mode:snapshotState.boundaryMode,...(deep?{memoryEncoding,memoryBlockBytes}:{}),events:traceEvents,sha256:trace.digest('hex'),...(snapshotState.end?{memoryBytes:memories[0].buffer.byteLength,globalsPerInstance:values().map(row=>row.length)}:{})},initial:{memorySha256:initial.memorySha256,globalsSha256:sha(Buffer.from(JSON.stringify(initial.globals)))},end,
    ...(snapshotState.clockBoundaries?{hostLoopTopBoundaries:snapshotState.clockBoundaries.hostLoopTop}:{}),
    boundaries:[first,last],guestMilliseconds:(last.clock-first.clock)>>>0,presentedFrames:last.present.reduce((n,v,i)=>n+((v-first.present[i])>>>0),0)}));
}
function validateObservation(o, expected, work, state) {
  if(state?.boundaryMode==='all-crossings-full-state')check(o.boundaryProof?.memoryEncoding===memoryEncoding&&o.boundaryProof.memoryBlockBytes===memoryBlockBytes,'full state memory encoding mismatch');
  require('./bench-box.js').validateReplay(o.result,expected);
  if(state?.clockBoundaries) {
    const c=state.clockBoundaries;
    check(equal(o.boundaries,c.guestGlobal)&&equal(o.hostLoopTopBoundaries,c.hostLoopTop),'actual clock/presentation endpoints mismatch');
    check(o.guestMilliseconds===((c.guestGlobal[1].clock-c.guestGlobal[0].clock)>>>0)&&
      c.hostLoopTop[1].publishedMilliseconds-c.hostLoopTop[0].publishedMilliseconds===work.guestMilliseconds&&
      o.presentedFrames===work.presentedFrames,'actual guest clock/presentation denominator mismatch');
  } else check(o.guestMilliseconds===work.guestMilliseconds&&o.presentedFrames===work.presentedFrames,'actual guest clock/presentation denominator mismatch');
  check(o.result.totalMs===0&&o.result.windowMs===0&&o.result.pureMs===0,'qualification must not collect CPU/timings');
}
// Standalone correctness captures are deliberately not perf-suite recipes.
// Absolute immutable pins let an explicitly scoped manifest reuse original
// artifacts in place, without copying or rewriting a benchmark capsule.
function loadCorrectnessCapture(artifact) {
  const file=verified(artifact), r=read(file);
  check(r.schemaVersion===1&&r.kind==='standalone-correctness-capture','correctness capture type required');
  check(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(r.app)&&/^[a-f0-9]{40}$/.test(r.commit),'capture identity');
  const w=r.work;
  check(w&&['startBatch','endBatch','replayCalls','guestMilliseconds','presentedFrames'].every(k=>Number.isSafeInteger(w[k]))&&w.startBatch>=0&&w.endBatch>w.startBatch&&w.replayCalls>0&&w.guestMilliseconds>0&&w.presentedFrames>0,'invalid correctness work integers');
  check(Object.keys(w).length===7&&w.guestClock==='virtual'&&w.presentSource==='presentation-events','correctness clock/presentation semantics');
  const artifacts={};
  for(const k of ['input','snapshot','endSnapshot','wasm','replay','evidence','boundaryLog'])artifacts[k]=verified(r[k]);
  if(r.sourcePatch!==null)artifacts.sourcePatch=verified(r.sourcePatch);
  const e=read(artifacts.evidence), directory=fs.realpathSync(r.captureDirectory);
  check(e.schemaVersion===1&&e.kind==='game-capture'&&e.synthetic===false&&e.route==='gameplay'&&e.verification==='reviewed'&&e.snapshotRestored===true&&e.replayVerified===true&&e.hermetic===true,'missing reviewed gameplay/restore/replay evidence');
  check(typeof e.captureCommand==='string'&&e.captureCommand.trim()&&typeof e.reviewedBy==='string'&&e.reviewedBy.trim(),'capture command/reviewer missing');
  check(e.app===r.app&&e.commit===r.commit&&e.sourcePatchSha256===(r.sourcePatch?.sha256||null)&&equal(e.work,w),'capture identity/work mismatch');
  for(const k of ['input','snapshot','wasm','replay'])check(e[k+'Sha256']===r[k].sha256,'capture '+k+' hash mismatch');
  check(Array.isArray(e.logs)&&e.logs.length>0,'capture logs absent');
  for(const a of e.logs) {
    check(typeof a.path==='string'&&!path.isAbsolute(a.path)&&!a.path.includes('\\')&&!a.path.split('/').includes('..'),'unsafe capture log path');
    const f=fs.realpathSync(path.join(directory,a.path));
    check(f.startsWith(directory+path.sep),'capture log escapes directory');verified({path:f,sha256:a.sha256});
  }
  return {directory,recipe:r,recipeSha256:pin(file).sha256,artifacts};
}
function loadInputs(descriptor, purpose='benchmark') {
  check(descriptor.schemaVersion===1,'descriptor version');
  check(purpose==='benchmark'||purpose==='correctness','unknown purpose');
  const correctness=purpose==='correctness';
  check(correctness?descriptor.kind==='crossbuild-correctness-capture-descriptor'&&!descriptor.recipeDirectory:descriptor.kind===undefined||descriptor.kind==='crossbuild-fixed-work-descriptor','wrong-purpose descriptor');
  const perf=require('./perf-suite.js'), l=correctness?loadCorrectnessCapture(descriptor.capture):perf.loadRecipe(descriptor.recipeDirectory);
  check(!l.qualification,'qualification cannot chain');
  const capture=read(l.artifacts.evidence), source=fs.readFileSync(l.artifacts.wasm);
  const originalBase=verified(descriptor.sourceBase), baseBytes=fs.readFileSync(originalBase);
  check(require('../lib/snapshot/wasm-state.js').prepareModuleBytes(baseBytes).equals(source),'source snapshot twin is not derived from exact original base');
  const state=snapshot(l.artifacts.snapshot,baseBytes,correctness);
  state.sourceWasm=l.artifacts.wasm;
  state.globalIndices=S.parse(baseBytes).globals.filter(g=>g.mutable).map(g=>g.index);
  check(state.meta.batch===l.recipe.work.startBatch,'snapshot batch mismatch');
  if(correctness) {
    const end=snapshot(l.artifacts.endSnapshot,baseBytes,true);
    check(end.meta.batch===l.recipe.work.endBatch&&end.meta.schema===state.meta.schema&&equal(end.meta.parts,state.meta.parts)&&equal(end.meta.fingerprint,state.meta.fingerprint),'end snapshot batch/schema/fingerprint mismatch');
    for(const s of [state,end])check(Array.isArray(s.globals)&&s.globals.length>0&&s.globals.every(row=>Array.isArray(row)&&row.length===state.globalIndices.length),'snapshot must retain all mutable globals');
    state.end={memorySha256:end.memorySha256,globals:end.globals};
    check(capture.logs.some(a=>a.sha256===l.recipe.boundaryLog.sha256&&fs.realpathSync(path.join(l.directory,a.path))===l.artifacts.boundaryLog),'boundary log must be an original capture artifact');
    const hostLoopTop=[state,end].map(s=>s.hostClock);
    const counter=(s,name)=>s.globals.map(row=>row[state.globalIndices.indexOf(getterGlobal(source,name))]>>>0);
    const guestGlobal=[state,end].map(s=>({batch:s.meta.batch,clock:counter(s,'get_tick_count')[0],present:counter(s,'get_present_frame_ends')}));
    const logged=fs.readFileSync(l.artifacts.boundaryLog,'utf8').split('\n').filter(line=>line.startsWith('[replay-boundary] ')).map(line=>JSON.parse(line.slice('[replay-boundary] '.length)));
    check(logged.length===2,'exact original host boundary pair required');
    for(let n=0;n<2;n++) {
      const a=logged[n],h=hostLoopTop[n],g=guestGlobal[n];
      check(a.batch===h.batch&&a.guestMilliseconds===h.publishedMilliseconds&&a.presentation?.guestMs===h.publishedMilliseconds&&
        equal(Object.values(a.presentation.rows).map(row=>row.frameEnds),g.present),'original host clock/presentation boundary mismatch');
    }
    check(hostLoopTop[1].publishedMilliseconds-hostLoopTop[0].publishedMilliseconds===l.recipe.work.guestMilliseconds&&
      guestGlobal[1].present.length===guestGlobal[0].present.length&&
      guestGlobal[1].present.reduce((sum,v,n)=>sum+((v-guestGlobal[0].present[n])>>>0),0)===l.recipe.work.presentedFrames,'original host clock/presentation denominator mismatch');
    state.clockBoundaries={hostLoopTop,guestGlobal};
  }
  const sourceManifest=verified(descriptor.sourceManifest);
  check(capture.logs.some(a=>a.sha256===descriptor.sourceManifest.sha256&&fs.realpathSync(path.join(l.directory,a.path))===sourceManifest),'source manifest must be an original capture artifact');
  const host=read(sourceManifest).filter(a=>a.path==='host.js'||a.path==='test/run.js'||a.path.startsWith('lib/'));
  check(host.some(a=>a.path==='host.js')&&host.some(a=>a.path==='test/run.js')&&host.some(a=>a.path==='lib/snapshot/session.js')&&new Set(host.map(a=>a.path)).size===host.length,'complete original host manifest required');
  check(Array.isArray(capture.replaySegments),'explicit segment manifest required');
  const segments=capture.replaySegments.map((a,index)=>{
    check(a.path===(correctness?path.relative(l.directory,l.artifacts.replay):l.recipe.replay.path)+'.s'+(index+1),'noncontiguous segment manifest');
    const file=fs.realpathSync(path.join(l.directory,a.path));
    check(file.startsWith(fs.realpathSync(l.directory)+path.sep),'segment escapes capsule');
    verified({path:file,sha256:a.sha256});return pin(file);
  });
  check(!fs.existsSync(l.artifacts.replay+'.s'+(segments.length+1)),'unmanifested replay segment');
  const parsed=audit(l.artifacts.replay,source,segments), expected=capture.replayWindow;
  check(expected&&equal(parsed.counts,expected.counts)&&equal(parsed.hash,expected.hash)&&parsed.firstMark===expected.firstMark&&parsed.lastMark===expected.lastMark,'original independent WARP audit mismatch');
  if(correctness)check(parsed.firstMark===l.recipe.work.startBatch&&parsed.lastMark===l.recipe.work.endBatch&&parsed.runCalls===l.recipe.work.replayCalls&&expected.runCalls===parsed.runCalls,'correctness scope/call count mismatch');
  const variants={};
  for(const side of ['baseline','candidate']) {
    const v=descriptor[side];
    check(v&&/^[a-f0-9]{40}$/.test(v.commit)&& (v.sourcePatchSha256===null||/^[a-f0-9]{64}$/.test(v.sourcePatchSha256)),'explicit exact source identity required');
    const wasm=verified(v.wasm), bytes=fs.readFileSync(wasm);
    if(v.sourcePatchSha256!==null) check(v.sourcePatch && pin(verified(v.sourcePatch)).sha256===v.sourcePatchSha256,'exact retained source patch required');
    check(equal(read(verified(v.hostManifest)).filter(a=>a.path==='host.js'||a.path==='test/run.js'||a.path.startsWith('lib/')),host),'host source/schema changes unsupported');
    const compatibility=bytes.equals(source)?{kind:'identity',changedFunctions:[]}:compatible(source,bytes);
    check(getterGlobal(bytes,'get_tick_count')===getterGlobal(source,'get_tick_count')&&getterGlobal(bytes,'get_present_frame_ends')===getterGlobal(source,'get_present_frame_ends'),'counter meaning mismatch');
    variants[side]={...v,compatibility};
  }
  check(descriptor.baseline.wasm.sha256===l.recipe.wasm.sha256 && descriptor.baseline.commit===l.recipe.commit && descriptor.baseline.sourcePatchSha256===(l.recipe.sourcePatch?.sha256||null),'baseline must be exact original recorded source identity');
  check(descriptor.baseline.wasm.sha256!==descriptor.candidate.wasm.sha256,'baseline/candidate must have distinct code bodies');
  state.boundaryMode=!correctness&&variants.candidate.compatibility.kind==='entry-nop-control'?'formal-entry-nop':'all-crossings-full-state';
  return {l,capture,state,segments,parsed,expected,variants,host};
}
function observationSeconds(descriptor) {
  const seconds=descriptor.observationSeconds===undefined?300:descriptor.observationSeconds;
  check(Number.isSafeInteger(seconds)&&seconds>0&&seconds<=1800,'observationSeconds must be an integer in 1..1800');
  return seconds;
}
function receiptValid(r,command,seconds=300) {
  check(equal(r.command,command)&&r.exit===0&&r.signal===null&&r.leaked===false&&!r.spawnError&&!r.pollError,'qualification child scope failed');
  check(Number.isFinite(r.deadline)&&r.cleanupDeadline>r.deadline&&r.cleanupDeadline-Date.parse(r.startedAt)/1000<=seconds+30,'finite qualification supervision required');
}
function durableJSON(file,value) {
  const fd=fs.openSync(file,'wx');
  try {fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
  const dir=fs.openSync(path.dirname(file),'r');try {fs.fsyncSync(dir);} finally {fs.closeSync(dir);}
}
// The supervised correctness wrapper joins the actual observer and BOTH pipes
// before publishing closure. Native supervision separately sweeps descendants.
async function observeCorrectness(job,output) {
  const command=[process.execPath,__filename,'observe',job,output];
  const logs=['stdout','stderr'].map(name=>({name,path:output+'.'+name,fd:null,eof:false,bytes:0}));
  try {
    for(const l of logs)l.fd=fs.openSync(l.path,'wx');
    const child=require('node:child_process').spawn(command[0],command.slice(1),{stdio:['ignore','pipe','pipe']});
    for(const l of logs) {
      child[l.name].on('data',b=>{fs.writeSync(l.fd,b);l.bytes+=b.length;});
      child[l.name].on('end',()=>{l.eof=true;});
    }
    const status=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(exit,signal)=>resolve({exit,signal}));});
    for(const l of logs)fs.fsyncSync(l.fd);
    check(status.exit===0&&status.signal===null&&logs.every(l=>l.eof),'correctness observer failed or missing pipe EOF');
    const fd=fs.openSync(output,'r');try {fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
    durableJSON(output+'.closure.json',{command,...status,joined:true,stdoutEOF:true,stderrEOF:true,fsynced:true,logs:logs.map(l=>({artifact:pin(l.path),bytes:l.bytes}))});
  } finally {for(const l of logs)if(l.fd!==null)fs.closeSync(l.fd);}
}
function validateClosure(artifact,engine,job,observation) {
  const c=read(verified(artifact));
  check(equal(c.command,[engine,__filename,'observe',job,observation])&&c.exit===0&&c.signal===null&&c.joined===true&&c.stdoutEOF===true&&c.stderrEOF===true&&c.fsynced===true,'correctness observer closure failed');
  check(Array.isArray(c.logs)&&c.logs.length===2,'correctness observer pipe logs missing');
  for(const [index,l] of c.logs.entries())check(verified(l.artifact)===observation+'.'+['stdout','stderr'][index]&&fs.statSync(l.artifact.path).size===l.bytes,'correctness pipe log drift');
}
async function qualify(descriptorFile, output, purpose='benchmark') {
  check(purpose==='benchmark'||purpose==='correctness','unknown purpose');
  check(!fs.existsSync(output),'output exists; use a fresh qualification directory');
  const d=read(descriptorFile);check(d.schemaVersion===1,'descriptor version');
  const seconds=observationSeconds(d);
  const inputs=loadInputs(d,purpose), dir=path.dirname(path.resolve(output));fs.mkdirSync(dir,{recursive:true});
  const tooling=producer(), runs={};
  for(const side of ['baseline','candidate']) {
    const job=path.join(dir,side+'.job.json'), observation=path.join(dir,side+'.observation.json'), scope=path.join(dir,side+'-scope');
    const payload={wasm:d[side].wasm.path,log:inputs.l.artifacts.replay,segments:inputs.segments,snapshotState:inputs.state};
    fs.writeFileSync(job,JSON.stringify(payload),{flag:'wx'});
    const command=[process.execPath,__filename,purpose==='correctness'?'observe-correctness':'observe',job,observation], now=Date.now()/1000;
    const r=await require('./native-supervise.cjs').supervise(scope,command,{deadline:now+seconds,cleanup_deadline:now+seconds+15,grace:2,stdio:'inherit'});
    receiptValid(r,command,seconds);
    const o=read(observation);validateObservation(o,inputs.expected,inputs.l.recipe.work,inputs.state);
    runs[side]={job:pin(job),observation:pin(observation),receipt:pin(path.join(scope,'receipt.json'))};
    if(purpose==='correctness') {
      runs[side].closure=pin(observation+'.closure.json');
      validateClosure(runs[side].closure,process.execPath,job,observation);
    }
  }
  check(equal(read(runs.baseline.observation.path),read(runs.candidate.observation.path)),'baseline/candidate final memory/globals/output/import/exit semantics differ');
  check(equal(producer(),tooling),'qualification tooling changed during proof');
  const again=loadInputs(d,purpose);check(equal(again,inputs),'input changed during proof');
  const artifact={schemaVersion:1,kind:purpose==='correctness'?'crossbuild-correctness-capture-result':'crossbuild-fixed-work-qualification',status:'complete',timing:false,
    observationSeconds:seconds,
    descriptor:pin(descriptorFile),producer:tooling,engine:pin(process.execPath),nodeVersion:process.version,
    recipeDirectory:inputs.l.directory,recipeSha256:inputs.l.recipeSha256,originalArtifacts:Object.fromEntries(Object.entries(inputs.l.artifacts).map(([k,f])=>[k,pin(f)])),
    sourceBase:d.sourceBase,sourceManifest:d.sourceManifest,hostSources:inputs.host,
    snapshotSchema:{schema:inputs.state.meta.schema,parts:inputs.state.meta.parts,fingerprint:inputs.state.meta.fingerprint},
    expected:inputs.expected,work:inputs.l.recipe.work,variants:inputs.variants,segments:inputs.segments,runs};
  const pending=output+'.pending';
  fs.writeFileSync(pending,JSON.stringify(artifact,null,2)+'\n',{flag:'wx'});
  try { validateProof(pin(pending),purpose); fs.renameSync(pending,output); }
  finally { if(fs.existsSync(pending))fs.unlinkSync(pending); }
  return artifact;
}
// Consumers revalidate every immutable input, structural proof and retained
// supervised observation. They do not execute guest code during queue polling.
function validateQualification(artifact) {
  return validateProof(artifact,'benchmark');
}
function validateCorrectnessCapture(artifact) {
  return validateProof(artifact,'correctness');
}
function validateProof(artifact,purpose) {
  const q=read(verified(artifact));
  check(q.schemaVersion===1&&q.kind===(purpose==='correctness'?'crossbuild-correctness-capture-result':'crossbuild-fixed-work-qualification')&&q.status==='complete'&&q.timing===false,'incomplete qualification or wrong-purpose result');
  check(equal(q.producer,producer()),'qualification producer drift; requalify');verified(q.engine);
  const d=read(verified(q.descriptor)), i=loadInputs(d,purpose);
  const seconds=observationSeconds(d);
  check((q.observationSeconds===undefined?300:q.observationSeconds)===seconds,'qualification supervision allowance drift');
  check(equal(q.variants,i.variants)&&q.recipeSha256===i.l.recipeSha256&&q.recipeDirectory===i.l.directory&&equal(q.expected,i.expected)&&equal(q.work,i.l.recipe.work)&&equal(q.segments,i.segments)&&equal(q.hostSources,i.host),'qualification inputs/proof drift');
  check(equal(q.snapshotSchema,{schema:i.state.meta.schema,parts:i.state.meta.parts,fingerprint:i.state.meta.fingerprint}),'host-part schema drift');
  check(equal(q.originalArtifacts,Object.fromEntries(Object.entries(i.l.artifacts).map(([k,f])=>[k,pin(f)]))),'original artifact drift');
  const observations=[];
  for(const side of ['baseline','candidate']) {
    const r=q.runs[side], job=read(verified(r.job)),o=read(verified(r.observation)),receipt=read(verified(r.receipt));
    check(equal(job,{wasm:d[side].wasm.path,log:i.l.artifacts.replay,segments:i.segments,snapshotState:i.state}),'qualification child job drift');
    receiptValid(receipt,[q.engine.path,__filename,purpose==='correctness'?'observe-correctness':'observe',r.job.path,r.observation.path],seconds);
    if(purpose==='correctness')validateClosure(r.closure,q.engine.path,r.job.path,r.observation.path);
    validateObservation(o,i.expected,i.l.recipe.work,i.state);observations.push(o);
    if(purpose==='correctness')check(o.boundaryProof?.mode==='all-crossings-full-state'&&Number.isSafeInteger(o.boundaryProof.events)&&o.boundaryProof.events>0&&/^[a-f0-9]{64}$/.test(o.boundaryProof.sha256),'full crossing state proof required');
  }
  check(equal(observations[0],observations[1]),'semantic proof mismatch');
  return {q,loaded:i.l};
}
function loadProjection(directory) {
  const f=path.join(directory,'qualified-replay.json'), p=read(f);
  check(p.schemaVersion===1&&p.kind==='qualified-crossbuild-projection'&&['baseline','candidate'].includes(p.side),'invalid projection');
  const {q,loaded}=validateQualification(p.qualification),v=q.variants[p.side];
  check(path.basename(path.resolve(directory))===loaded.recipe.app,'projection app directory mismatch');
  // Virtual recipe identity binds the original recipe, explicit side and proof.
  // Neither recipe.json nor capture.json is rewritten or copied.
  const recipe={...loaded.recipe,commit:v.commit,wasm:{path:v.wasm.path,sha256:v.wasm.sha256},sourcePatch:v.sourcePatchSha256===null?null:v.sourcePatch};
  const artifacts={...loaded.artifacts,wasm:verified(v.wasm)};
  delete artifacts.sourcePatch;if(v.sourcePatchSha256!==null)artifacts.sourcePatch=verified(v.sourcePatch);
  return {...loaded,directory:path.resolve(directory),recipe,recipeSha256:sha(Buffer.concat([fs.readFileSync(f),Buffer.from(q.recipeSha256)])),
    artifacts,captureDirectory:loaded.directory,
    qualification:{artifact:p.qualification,side:p.side,sourceWasm:loaded.artifacts.wasm,sourceWasmSha256:loaded.recipe.wasm.sha256,originalRecipeSha256:loaded.recipeSha256,hostSources:q.hostSources,compatibility:v.compatibility}};
}
module.exports={sha,pin,parts,bodies,compatible,getterGlobal,audit,memoryDigest,snapshot,observe,fullMemoryObserver,loadInputs,loadCorrectnessCapture,qualify,validateQualification,validateCorrectnessCapture,loadProjection,validateObservation,observationSeconds};
if(require.main===module) (async()=>{
  const [operation,input,output]=process.argv.slice(2);
  if(operation==='observe'){const result=observe(read(input));fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});}
  else if(operation==='observe-correctness'){await observeCorrectness(input,output);}
  else if(operation==='qualify'){const q=await qualify(path.resolve(input),path.resolve(output));console.log(JSON.stringify({status:q.status,recipe:q.recipeSha256,variants:q.variants,timing:false}));}
  else if(operation==='correctness'){const q=await qualify(path.resolve(input),path.resolve(output),'correctness');console.log(JSON.stringify({kind:q.kind,status:q.status,work:q.work,timing:false}));}
  else if(operation==='verify-correctness'){validateCorrectnessCapture(pin(input));console.log('standalone correctness capture verified; no benchmark qualification');}
  else if(operation==='check-correctness'){const i=loadInputs(read(input),'correctness');console.log(JSON.stringify({kind:'correctness-capture-preflight',work:i.l.recipe.work,parsed:i.parsed}));}
  else if(operation==='verify'){validateQualification(pin(input));console.log('crossbuild qualification verified');}
  else throw Error('usage: perf-crossbuild-qualify.cjs qualify DESCRIPTOR OUTPUT | verify ARTIFACT | check-correctness DESCRIPTOR | correctness DESCRIPTOR OUTPUT | verify-correctness ARTIFACT');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
