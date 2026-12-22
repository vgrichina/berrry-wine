'use strict';
// Read-only qualification consumer. No recorder/transport/legacy qualifier
// changes, decoded files, CPU measurement or mutation of original fingerprints.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const crypto = require('node:crypto'), { isDeepStrictEqual: equal } = require('node:util');
const perf = require('./perf-suite.js'), Q = require('./perf-crossbuild-qualify.cjs');
const S = require('./wasm-replay/wasm-sigs.js'), L = require('./wasm-replay/log-format.js');
const { createGzipReader } = require('./wasm-replay/gzip-reader.cjs');
const { runNative, shellReader } = require('./wasm-replay/gzip-native.cjs');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const check = (v, m) => { if (!v) throw Error('compressed endpoints: ' + m); };
const read = f => f.endsWith('.gz')?require('./perf-proof-storage.cjs').read(f):JSON.parse(fs.readFileSync(f, 'utf8'));

// Portable bounded-space SHA-256, serialized into native shells. No guest
// function, memory write, dirty hint or selected-memory sample is involved.
function portableSha(bytes) {
  const k = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const w = new Uint32Array(64), n = bytes.length, padded = Math.ceil((n + 9) / 64) * 64;
  const ro = (v,n) => (v >>> n) | (v << (32-n));
  function byte(i) {
    if (i < n) return bytes[i]; if (i === n) return 128;
    if (i >= padded-8) return Math.floor(n*8 / 2**((padded-1-i)*8)) & 255;
    return 0;
  }
  for (let p=0;p<padded;p+=64) {
    for(let i=0;i<16;i++)w[i]=(byte(p+i*4)<<24)|(byte(p+i*4+1)<<16)|(byte(p+i*4+2)<<8)|byte(p+i*4+3);
    for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=w[i-16]+(ro(a,7)^ro(a,18)^(a>>>3))+w[i-7]+(ro(b,17)^ro(b,19)^(b>>>10));}
    let [a,b,c,d,e,f,g,z]=h;
    for(let i=0;i<64;i++){const t=(z+(ro(e,6)^ro(e,11)^ro(e,25))+((e&f)^(~e&g))+k[i]+w[i])|0;
      const t2=((ro(a,2)^ro(a,13)^ro(a,22))+((a&b)^(a&c)^(b&c)))|0;
      z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+t2)|0;}
    [a,b,c,d,e,f,g,z].forEach((v,i)=>{h[i]=(h[i]+v)|0;});
  }
  return h.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
}

// Shared by original authored execution, Node replay and BOTH native shells.
// An ordered SHA chain covers complete memory/all instances/all mutable globals
// before AND after every import/export. Reverted changes remain observable.
function observer(WA, sigs, hash, valueWords, batches, memoryReaderFactory, readonlyCalls, adjacent) {
  const memories=[], readers=[], instances=[], globalRefs=[], gl=sigs.globals.filter(g=>g.mutable);
  if (!gl.length || gl.some(g=>![0x7f,0x7e,0x7d,0x7c].includes(g.type)) ||
      sigs.imports.some(i=>!['func','memory'].includes(i.kind)) ||
      gl.some(g=>!sigs.exports.some(e=>e.kind==='global'&&e.index===g.index&&e.name==='__wrg'+g.index)))
    throw Error('unsupported/unexported mutable global or import type');
  let encoding='compressed-full-crossings-sha256-v1',chain=encoding, events=0, epoch=0, avoidedFullHashes=0;
  const endpoints=[];let marks=0, prior=null, adjacentFullHashes=0, importReturnFullHashes=0;
  const digestText = text => { // JSON here is ASCII: names are escaped below.
    const b=new Uint8Array(text.length);for(let i=0;i<text.length;i++)b[i]=text.charCodeAt(i);return hash(b);
  };
  const json = x => JSON.stringify(x, (_,v)=>typeof v==='bigint'?{i64:v.toString()}:typeof v==='number'&&!Number.isFinite(v)?String(v):Object.is(v,-0)?'-0':v)
    .replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  const widths=gl.map(g=>g.type===0x7e||g.type===0x7c?2:1),rowWords=1+widths.reduce((a,b)=>a+b,0);
  let packed=null,packedRows=-1,vector=null,vectorRows=-1;
  function globalsDigest(){
    if(readers[0].globalVectorFactory){
      if(vectorRows!==globalRefs.length){vector=readers[0].globalVectorFactory(gl,globalRefs,valueWords);vectorRows=globalRefs.length;}
      return readers[0].globalsHash(vector());
    }
    if(packedRows!==globalRefs.length){packedRows=globalRefs.length;packed=new Uint8Array((3+gl.length*3+rowWords*packedRows)*4);}
    const d=new DataView(packed.buffer);let at=0;
    const put=v=>{d.setUint32(at,v>>>0,true);at+=4;};
    put(0x31474c41);put(globalRefs.length);put(gl.length); // ALG1 + exact ordered descriptor vector.
    gl.forEach((g,i)=>{put(g.index);put(g.type);put(widths[i]);});
    globalRefs.forEach((row,instance)=>{put(instance);gl.forEach((g,i)=>{
      const words=valueWords(g.type,row[i].value);if(words.length!==widths[i])throw Error('global word width');
      words.forEach(put);
    });});
    if(at!==packed.length)throw Error('global vector length');return readers[0].globalsHash(packed);
  }
  function state(memoryDigest,crossing=false) {
    if(memories.length!==1)throw Error('one shared linear memory required');
    const blocks=crossing&&readers[0]?.crossHex;
    const digest=memoryDigest===undefined?(blocks?readers[0].crossHex():readers[0]?readers[0].fullHex():hash(new Uint8Array(memories[0].buffer))):memoryDigest;
    return {memoryBytes:memories[0].buffer.byteLength,...(blocks?{memoryBlocksSha256:digest}:{memorySha256:digest}),
      ...(blocks&&readers[0].globalsHash?{allInstanceGlobalsSha256:globalsDigest()}:
      {rows:globalRefs.map((row,instance)=>({instance,globals:gl.map((g,i)=>({index:g.index,type:g.type,
        words:valueWords(g.type,row[i].value)}))}))})};
  }
  function record(kind,name,inst,phase,value,memoryDigest) {
    const observed=state(memoryDigest,true);
    // State contains only finite integer word encodings and fixed ASCII keys.
    // Keep the exact existing JSON bytes without applying the general scalar
    // replacer to every field of every instance/global on every crossing.
    chain=digestText(json([chain,kind,name,inst,phase,value]).slice(0,-1)+','+JSON.stringify(observed)+']');events++;return observed;
  }
  function wrap(kind,name,index,fn,module) {return function(...args) {
    // The optional native replay owns private memory, all instances and its
    // synchronous host callbacks; no worker receives that memory. Static
    // effects alone would NOT supply this exclusive parked-writer custody.
    const eligible=kind==='export'?readonlyCalls?.eligible(module,name,args):
      readonlyCalls?.eligibleImport?.(fn,name,args);
    const crossing=adjacent?.cross(kind,name,index,'call',args);
    const old=prior;prior=null;
    const saved=crossing?.reuseBefore&&old&&old.epoch===epoch&&old.buffer===memories[0].buffer&&old.bytes===memories[0].buffer.byteLength;
    if(saved){avoidedFullHashes++;adjacentFullHashes++;}
    const turn=++epoch,before=record(kind,name,index,'call',args,saved?old.digest:undefined);
    const buffer=memories[0].buffer;let result;
    try {result=fn(...args);} catch(e){prior=null;adjacent?.cross(kind,name,index,'throw',[e.name,e.message]);record(kind,name,index,'throw',[e.name,e.message]);throw e;}
    // The readonly-return proof spans only this call (or the original's exact
    // live empty-service capability). The separate adjacent
    // gate above can supply its before digest ONLY in the private grammar-
    // bound replay. Traps use the full reader; globals ALWAYS read afresh.
    const returned=adjacent?.cross(kind,name,index,'return',result);
    const importReuse=kind==='import'&&returned?.reuseReturn===true;
    const reuse=(eligible||importReuse)&&turn===epoch&&buffer===memories[0].buffer&&before.memoryBytes===buffer.byteLength;
    if(reuse){avoidedFullHashes++;if(importReuse)importReturnFullHashes++;}
    const after=record(kind,name,index,'return',result,reuse?(before.memoryBlocksSha256??before.memorySha256):undefined);
    if(returned?.topReturn)prior={digest:after.memoryBlocksSha256??after.memorySha256,buffer:memories[0].buffer,bytes:after.memoryBytes,epoch};
    return result;
  };}
  const webAssembly={Module:readonlyCalls||adjacent?function(bytes){epoch++;prior=null;adjacent?.module(bytes);return readonlyCalls?readonlyCalls.compile(bytes):new WA.Module(bytes);}:WA.Module,
    Memory:function(d){epoch++;const m=new WA.Memory(d);memories.push(m);
      // The replay owns this memory and instantiates only synchronous Wasm.
      // No worker is launched and no memory is published to another agent.
      // A call/return observer runs while that sole writer is on this stack.
      const reader=memoryReaderFactory ? memoryReaderFactory(m) : null;
      if(reader?.crossHex){if(reader.crossEncoding!=='full-state-blocks-sha256-v1')throw Error('unsupported full memory block encoding');
        encoding=reader.globalsHash?'compressed-full-block-packed-crossings-sha256-v1':'compressed-full-block-crossings-sha256-v1';chain=encoding;}
      readers.push(reader);return m;},
    Instance:function(m,i){epoch++;prior=null;const index=instances.length,host={};
      for(const [name,v] of Object.entries(i.host))host[name]=typeof v==='function'?wrap('import',name,index,v):v;
      const ex=new WA.Instance(m,{host}).exports, out={};instances.push(ex);globalRefs.push(gl.map(g=>ex['__wrg'+g.index]));
      for(const [name,v] of Object.entries(ex))out[name]=typeof v==='function'?wrap('export',name,index,v,m):v;
      return {exports:out};
    }};
  return {webAssembly,state:()=>state(),statistics:()=>({avoidedFullHashes,...(adjacent?{adjacentFullHashes,...(importReturnFullHashes?{importReturnFullHashes}: {})}: {})}),mark(kind,batch){if(kind!==1)throw Error('non-batch mark');marks++;
      if(!batches||batches.includes(batch)){const live=state();endpoints.push({batch,...live});return live;}},
    finish(){return {endpoints,marks,crossings:{encoding,events,sha256:chain}};}};
}

// Independent grammar/coverage walk. A fresh reader bounds each allocation;
// only one decoded segment plus the current payload digest is retained.
function audit(log, wasm, cap) {
  const reader=createGzipReader(log,{maxSegmentBytes:cap}), m=S.parse(wasm), gl=m.globals.filter(g=>g.mutable);
  const prefix=path.basename(log)+'.s';
  for(const name of fs.readdirSync(path.dirname(log)))if(name.startsWith(prefix)){
    const n=Number(name.slice(prefix.length));
    check(Number.isSafeInteger(n)&&n>0&&n<reader.segments&&name===prefix+n,'extra/noncanonical segment');
  }
  let w=reader.segment(0), p=8, segment=0, snap=false, pages=false, finalHash=null, last=null;
  const counts={xcalls:0,icalls:0,mem:0,memBytes:0,insts:0}, stack=[], marks=[];
  let runs=0; const coverage=crypto.createHash('sha256');coverage.update('compressed-input-coverage-v1\0');
  const take=()=>{check(p<w.length,'truncated event');return w[p++];};
  const skip=n=>{check(Number.isSafeInteger(n)&&n>=0&&p+n<=w.length,'truncated payload');const a=w.subarray(p,p+n);p+=n;return a;};
  const width=t=>{check([0x7f,0x7e,0x7d,0x7c].includes(t),'unsupported global/value type');return S.words(t);};
  check(w[0]===L.MAGIC&&w[1]===3&&w[4]===m.funcImports.length&&w[5]===m.exports.length&&w[6]===wasm.length&&w[7]===L.fnvBytes(wasm),'module fingerprint');
  const memoryBytes=w[2]*65536;
  function pageRows(n){const seen=new Set();for(let j=0;j<n;j++){const at=take();check(at<memoryBytes/4096&&!seen.has(at),'SNAP page bounds/duplicate');seen.add(at);skip(1024);}}
  for(;;) {
    const t=take();
    if(t===L.T_SEG){check(take()===++segment&&segment<reader.segments&&p===w.length,'segment chain');w=reader.segment(segment);p=3;continue;}
    check(!pages||t===L.T_PAGES,'incomplete SNAP pages');
    check(!finalHash||[L.T_GHASH,L.T_END].includes(t),'work after final hash');
    if(t===L.T_SNAP){check(!snap&&!marks.length&&!stack.length,'unique initial SNAP');snap=true;counts.insts=take();check(counts.insts>0&&take()===gl.length,'SNAP instance/global count');
      for(let i=0;i<counts.insts;i++)for(const g of gl){check(take()===g.index&&take()===g.type,'SNAP global identity');skip(width(g.type));}
      const n=take();pages=n===L.SNAP_PAGES_FOLLOW;if(!pages)pageRows(n);
    } else if(t===L.T_PAGES){check(pages,'unexpected PAGES');const n=take();pageRows(n);if(!n)pages=false;
    } else if(t===L.T_MEM){check(snap,'MEM before SNAP');counts.mem++;const n=take();for(let i=0;i<n;i++){
      const off=take(),len=take();check(len>0&&off+len<=memoryBytes,'MEM range');counts.memBytes+=len;
      const a=skip(Math.ceil(len/4));coverage.update(JSON.stringify(['mem',off,len]));coverage.update(Buffer.from(a.buffer,a.byteOffset,len));}
    } else if(t===L.T_XCALL||t===L.T_ICALL){const id=take(),inst=take(),f=t===L.T_XCALL?m.exports[id]:m.funcImports[id];
      check(snap&&inst<counts.insts&&f?.kind==='func','crossing identity');const a=skip(f.params.reduce((n,t)=>n+width(t),0));
      stack.push({t,f});counts[t===L.T_XCALL?'xcalls':'icalls']++;if(t===L.T_XCALL&&f.name==='run')runs++;
      if(t===L.T_ICALL)coverage.update(JSON.stringify(['import',id,inst,Array.from(a,v=>v|0)]));
    } else if(t===L.T_XRET||t===L.T_IRET){const call=stack.pop();check(call&&call.t===(t===L.T_XRET?L.T_XCALL:L.T_ICALL),'balanced crossings');
      const a=skip(call.f.results.reduce((n,t)=>n+width(t),0));if(t===L.T_IRET)coverage.update(JSON.stringify(['return',Array.from(a,v=>v|0)]));
    } else if(t===L.T_INST){check(snap&&!stack.length&&take()===counts.insts++,'instance creation');
    } else if(t===L.T_MARK){check(snap&&!stack.length&&take()===1,'batch boundary');marks.push(take());
    } else if(t===L.T_HASH){check(!stack.length,'hash inside crossing');finalHash=[take(),take()];
    } else if(t===L.T_GHASH){check(finalHash&&last===L.T_HASH,'GHASH ordering');skip(take()*2);const n=take(),seen=new Set();
      for(let j=0;j<n;j++){const idx=take(),ty=take();check(!seen.has(idx)&&gl.some(g=>g.index===idx&&g.type===ty),'GHASH globals');seen.add(idx);}
      const nf=take();for(let j=0;j<nf;j++){const f=m.exports[take()];check(f?.kind==='func'&&!f.params.length&&equal(f.results,[0x7f]),'GHASH getter');}skip(2);
    } else if(t===L.T_END){check(snap&&!pages&&!stack.length&&finalHash&&[L.T_HASH,L.T_GHASH].includes(last)&&p===w.length&&segment===reader.segments-1,'complete END/EOF');break;
    } else throw Error('compressed endpoints: unsupported event '+t);
    last=t;
  }
  check(marks.length>=2&&marks.every((v,i)=>!i||v===marks[i-1]+1),'contiguous marks');
  return {counts,hash:finalHash,firstMark:marks[0],lastMark:marks.at(-1),marks:marks.length,runCalls:runs,memoryBytes,
    inputCoverage:{encoding:'compressed-input-coverage-v1',sha256:coverage.digest('hex')}};
}

// Artifact references are relative to the unchanged recipe directory and MUST
// be pinned in original capture.logs. This is an explicit new consumer input
// interface, not a way to rewrite/upgrade historical captures with assertions.
function loadRequest(request) {
  check(request?.schemaVersion===1&&['compressed-endpoint-request','compressed-directdraw-endpoint-request','compressed-d3dim-endpoint-request','compressed-opengl-endpoint-request'].includes(request.kind),'request type');
  const displayKey=request.kind==='compressed-opengl-endpoint-request'?'opengl':request.kind==='compressed-d3dim-endpoint-request'?'d3dim':request.kind==='compressed-directdraw-endpoint-request'?'directDraw':null;
  const loaded=perf.loadRecipe(request.recipeDirectory), {recipe:r,artifacts:a}=loaded;
  check(r.replayTransport&&!loaded.qualification,'original compressed recipe required');
  const e=read(a.evidence), base=loaded.directory;
  const pinned=artifact=>{
    check(e.logs.filter(x=>equal(x,artifact)).length===1,'unique original evidence pin required');
    // loadRecipe already verified every log's containment and SHA; repeat it
    // here rather than depend on its private verifyArtifact implementation.
    check(artifact&&typeof artifact.path==='string'&&!path.isAbsolute(artifact.path)&&!artifact.path.includes('\\')&&
      !artifact.path.split('/').includes('..'),'unsafe original artifact path');
    const root=fs.realpathSync(base),file=fs.realpathSync(path.join(root,artifact.path));
    check(file.startsWith(root+path.sep)&&fs.statSync(file).isFile()&&sha(fs.readFileSync(file))===artifact.sha256,'original artifact drift');return file;
  };
  const files=Object.fromEntries(['sourceBase','endSnapshot','sourceManifest','hostSchema','originalObservation','boundaryLog'].map(k=>[k,pinned(request[k])]));
  const source=fs.readFileSync(files.sourceBase), wasm=fs.readFileSync(a.wasm);
  check(require('../lib/snapshot/wasm-state.js').prepareModuleBytes(source).equals(wasm),'exact original snapshot twin required');
  const start=Q.snapshot(a.snapshot,source,true), end=Q.snapshot(files.endSnapshot,source,true);
  const host=read(files.hostSchema), codec=require('../lib/snapshot/codec.js');
  check(host.schemaVersion===1&&Array.isArray(host.parts)&&host.parts.length>0&&new Set(host.parts.map(p=>p.id)).size===host.parts.length&&
    host.parts.every(p=>typeof p.id==='string'&&Number.isSafeInteger(p.version)&&p.version>0),'canonical host-part descriptors');
  const ids=host.parts.map(p=>p.id), schema=codec.digest(host.parts.map(p=>[p.id,p.version]));
  const F=require('../lib/snapshot/format.js');
  // Display measurements require independent current registration authority.
  // The legacy non-display request retains its explicitly narrower serialized
  // schema contract; it cannot grant current display measurement admission.
  const manifest=read(files.sourceManifest);
  if(displayKey)require('../lib/snapshot/cli-schema.js').validate(host,start.meta,manifest);
  for(const [s,f] of [[start,a.snapshot],[end,files.endSnapshot]]){
    check(s.meta.schema===schema&&equal(s.meta.parts,ids),'canonical host schema/parts mismatch');
    const chunks=F.readSnapshot(f).filter(c=>c.tag==='HOST');
    if(displayKey){
      const mem=F.readSnapshot(f).filter(c=>c.tag==='MEMM');
      require('../lib/snapshot/cli-schema.js').validate(host,s.meta,manifest);
      check(mem.length===1&&mem[0].data.readUInt32LE(0)*4096===536870912&&equal(chunks.map(c=>c.id),ids),
        displayKey+' full512/all host chunks required');
    }
    for(const part of host.parts){const c=chunks.filter(c=>c.id===part.id);check(c.length===1,'host part uniqueness');const z=c[0].data.indexOf(0);
      check(z>0&&JSON.parse(c[0].data.subarray(0,z)).v===part.version,'host part version');F.decodeHost(c[0].data.subarray(z+1));}
  }
  check(start.meta.batch===r.work.startBatch&&end.meta.batch===r.work.endBatch&&equal(start.meta.fingerprint,end.meta.fingerprint)&&
    equal(start.meta.instances,end.meta.instances),'original endpoint batch/fingerprint/instances');
  const original=read(files.originalObservation), gl=S.parse(wasm).globals.filter(g=>g.mutable), baseGl=S.parse(source).globals.filter(g=>g.mutable);
  check(original.schemaVersion===1&&original.kind==='original-full-state-observation'&&original.inputSha256===r.input.sha256,'original observation/input identity');
  const endpoints=original.endpoints;
  check(endpoints?.length===2,'both original endpoints required');
  for(const [n,s] of [start,end].entries()){
    const b=endpoints[n];check(b.batch===s.meta.batch&&b.memorySha256===s.memorySha256&&b.rows?.length===s.globals.length&&
      b.rows.length===s.meta.instances.length&&b.memoryBytes>0,'original full memory/instance endpoint');
    for(const [i,row] of b.rows.entries()){
      check(row.instance===i&&row.globals?.length===gl.length&&s.globals[i].length===baseGl.length,'every original mutable global required');
      for(const [j,g] of gl.entries()){
        const v=row.globals[j], idx=baseGl.findIndex(x=>x.index===g.index);
        check(v.index===g.index&&v.type===g.type&&equal(v.words,L.valueWords(g.type,idx<0?0:s.globals[i][idx])),'original global words mismatch');
      }
    }
  }
  const paths=manifest.map(p=>p.path);
  check(new Set(paths).size===paths.length&&['host.js','test/run.js','lib/snapshot/session.js'].every(p=>paths.includes(p))&&
    manifest.every(p=>typeof p.path==='string'&&/^[a-f0-9]{64}$/.test(p.sha256)),'original host source manifest');
  const boundaries=fs.readFileSync(files.boundaryLog,'utf8').split('\n').filter(l=>l.startsWith('[replay-boundary] ')).map(l=>JSON.parse(l.slice(18)));
  check(boundaries.length===2,'original boundary pair');
  const clock=Q.getterGlobal(wasm,'get_tick_count'), present=Q.getterGlobal(wasm,'get_present_frame_ends');
  let presentations=0;
  for(const [n,b] of boundaries.entries()){
    check(b.batch===endpoints[n].batch&&b.guestMilliseconds===[start,end][n].hostClock.publishedMilliseconds&&
      b.presentation?.guestMs===b.guestMilliseconds&&b.presentation.logical===null,'original host clock boundary');
    const rows={};for(const [i,instance] of start.meta.instances.entries()){
      check(instance.kind===(i?'coop':'main')&&Number.isSafeInteger(instance.tid)&&instance.tid>=0&&(i||instance.tid===0),'instance denominator identity');
      const id=i?(displayKey?'I'+i+':':'')+'T'+instance.tid:'main';check(!Object.hasOwn(rows,id),'duplicate thread denominator');
      rows[id]={frameEnds:endpoints[n].rows[i].globals.find(g=>g.index===present).words[0]>>>0};
    }
    check(equal(rows,b.presentation.rows),'all-instance presentation boundary');
  }
  for(let i=0;i<endpoints[0].rows.length;i++){
    const first=endpoints[0].rows[i].globals.find(g=>g.index===present).words[0]>>>0;
    const last=endpoints[1].rows[i].globals.find(g=>g.index===present).words[0]>>>0;
    check(last>=first,'presentation counter reversal');presentations+=last-first;
  }
  if(displayKey){
    const D=require(displayKey==='opengl'?'./perf-original-opengl-adapter.cjs':displayKey==='d3dim'?'./perf-original-d3dim-adapter.cjs':'./perf-original-directdraw-adapter.cjs'),d=original.producer?.[displayKey];
    check(d&&equal(d.identity.input,original.producer.input)&&equal(d.identity.sources,original.producer.sources)&&
      d.identity.sourceSha256===request.sourceBase.sha256&&d.identity.wasmSha256===r.wasm.sha256&&
      d.identity.startBatch===r.work.startBatch&&d.identity.endBatch===r.work.endBatch,displayKey+' original identity');
    check(equal(Object.keys(d.toolSha256).sort(),D.toolFiles.slice().sort())&&
      Object.entries(d.toolSha256).every(([f,h])=>sha(fs.readFileSync(f))===h),displayKey+' observer tool drift');
    const report=D.validateChain(d,boundaries,[a.snapshot,files.endSnapshot]);
    check(report.presentations>0&&report.presentations===r.work.presentedFrames,'actual '+displayKey+' presentation denominator');
  }else check(presentations===r.work.presentedFrames,'original presentation denominator');
  check(boundaries[1].guestMilliseconds-boundaries[0].guestMilliseconds===r.work.guestMilliseconds,'original duration');
  const parsed=audit(a.replay,wasm,r.replayTransport.maxSegmentBytes), expected=e.replayWindow;
  for(const k of ['counts','hash','firstMark','lastMark','runCalls'])check(equal(parsed[k],expected?.[k]),'original audit '+k+' mismatch');
  check(parsed.firstMark===r.work.startBatch&&parsed.lastMark===r.work.endBatch&&parsed.runCalls===r.work.replayCalls&&
    endpoints.every(b=>b.memoryBytes===parsed.memoryBytes),'fixed work/full memory size mismatch');
  check(equal(parsed.inputCoverage,original.inputCoverage),'original input coverage mismatch');
  const c=original.crossings;check(['compressed-full-crossings-sha256-v1','compressed-full-block-crossings-sha256-v1','compressed-full-block-packed-crossings-sha256-v1'].includes(c?.encoding)&&c.events===2*(parsed.counts.xcalls+parsed.counts.icalls)&&/^[a-f0-9]{64}$/.test(c.sha256),'complete original crossings proof');
  return {loaded,files,original,parsed,clock,present,
    hostSchemaProvenance:{kind:displayKey?'current-cli-registration-v1':'legacy-serialized-host-schema-v1',
      sourceManifestSha256:request.sourceManifest.sha256,sourceBaseSha256:request.sourceBase.sha256,schema},
    identities:{recipeSha256:loaded.recipeSha256,
    ...Object.fromEntries(Object.entries(files).map(([k,f])=>[k,sha(fs.readFileSync(f))]))}};
}

function validateObservation(o, inputs) {
  require('./bench-box.js').validateReplay(o.result,inputs.loaded ? read(inputs.loaded.artifacts.evidence).replayWindow : inputs.expected);
  check(equal(o.proof.endpoints.filter(b=>b.batch===inputs.parsed.firstMark||b.batch===inputs.parsed.lastMark),inputs.original.endpoints),'FULL memory/every-instance/global endpoints mismatch');
  check(equal(o.proof.crossings,inputs.original.crossings),'full crossing state changed (including reverted state)');
  check(o.proof.marks===inputs.parsed.marks&&o.proof.endpoints.length===2,'every mark and both endpoints observed');
}
function observeNode(inputs) {
  const {loaded}=inputs, bytes=fs.readFileSync(loaded.artifacts.wasm), reader=createGzipReader(loaded.artifacts.replay,{maxSegmentBytes:loaded.recipe.replayTransport.maxSegmentBytes});
  const block=/^compressed-full-block(?:-packed)?-crossings-sha256-v1$/.test(inputs.original.crossings.encoding);
  const o=observer(WebAssembly,S.parse(bytes),sha,L.valueWords,inputs.original.endpoints.map(b=>b.batch),
    block?memory=>{const r=require('./perf-full-state-blocks.cjs').createNode(memory);if(inputs.original.crossings.encoding==='compressed-full-block-crossings-sha256-v1')delete r.globalsHash;return r;}:undefined), context={WebAssembly:o.webAssembly,WasmSigs:S,WarpLog:L};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'wasm-replay/replay-core.js'),'utf8'),context);
  const result=context.WarpReplay.run({wasm:bytes,log:reader.segment(0),segment:n=>reader.segment(n),hash:'full',now:()=>0,onMark:o.mark});
  const observation=JSON.parse(JSON.stringify({result,proof:o.finish()}));validateObservation(observation,inputs);return observation;
}
// Optional v1 reader supplies hashing only; it cannot grant qualification.
// Both byte strings and the published loader are pinned before serialization.
const MEMORY_READER_SOURCE_SHA256='e1a3febbbb23d895cb8bc3661fb2b3923269c068959086dfc1b0eea3f0e8c695';
function pinnedMemoryReader(options) {
  check(['full-memory-sha256-v1','full-memory-sha256-exact-cache-v1','full-memory-sha256-readonly-export-v1','full-memory-sha256-adjacent-export-v1','full-memory-sha256-synchronous-import-v1','full-memory-sha256-block-crossings-v1'].includes(options?.kind),'memory reader version');
  const sourceFile=require.resolve('./full-memory-sha256.js');
  check(sha(fs.readFileSync(sourceFile))===MEMORY_READER_SOURCE_SHA256,'memory reader source identity');
  const helper=require(sourceFile),modules={},files=[sourceFile];
  for(const kind of ['shared','unshared']){
    const file=fs.realpathSync(options[kind]),b=fs.readFileSync(file);
    check(sha(b)===helper.moduleSha256[kind],'memory reader '+kind+' module identity');
    modules[kind]=Array.from(b);files.push(file);
  }
  const cacheFile=options.kind==='full-memory-sha256-exact-cache-v1' ? require.resolve('./perf-memory-sha-exact-cache.js') : null;
  if(cacheFile)files.push(cacheFile);
  const blockFile=options.kind==='full-memory-sha256-block-crossings-v1'?require.resolve('./perf-full-state-blocks.cjs'):null;
  if(blockFile)files.push(blockFile);
  const importReturns=options.kind==='full-memory-sha256-synchronous-import-v1'||!!blockFile;
  const adjacentFile=options.kind==='full-memory-sha256-adjacent-export-v1'||importReturns ? require.resolve('./perf-adjacent-endpoint.cjs') : null;
  if(adjacentFile)files.push(adjacentFile);
  const readonlyFile=blockFile||['full-memory-sha256-readonly-export-v1','full-memory-sha256-adjacent-export-v1','full-memory-sha256-synchronous-import-v1'].includes(options.kind) ? require.resolve('./perf-readonly-endpoint.cjs') : null;
  const proofFiles=readonlyFile ? [readonlyFile,require.resolve('./wasm-export-memory-effects.cjs'),require.resolve('./wasm-abi-diff.js')] : [];
  files.push(...proofFiles);
  return {sourceFile,cacheFile,readonlyFile,adjacentFile,blockFile,importReturns,modules,files,identity:{kind:options.kind,sourceSha256:MEMORY_READER_SOURCE_SHA256,
    ...(blockFile?{crossingEncoding:'compressed-full-block-packed-crossings-sha256-v1',blockSourceSha256:sha(fs.readFileSync(blockFile)),
      blockBytes:65536,blockCoverage:'every byte; isolated private-shadow SIMD comparison; changed blocks fully copied and SHA-256 hashed; flat full-memory SHA endpoints unchanged'}:{}),
    ...(importReturns?{importReturnReuse:'only exact consumed direct matching normal import CALL-to-RETURN; no intervening writer or nested crossing; private synchronous custody'}:{}),
    ...(adjacentFile?{adjacentSourceSha256:sha(fs.readFileSync(adjacentFile)),adjacentReuse:'fresh exact consumed grammar; matched/exhausted ordered crossing plan; private synchronous FULL replay only'}:{}),
    ...(readonlyFile?{readonlySources:Object.fromEntries(proofFiles.map(f=>[f,sha(fs.readFileSync(f))])),
      reuse:adjacentFile?'exact readonly return plus independently validated adjacent boundary; ALL globals fresh; private synchronous writer custody':
        'only one exact proven uninterrupted export return; fresh before memory and ALL globals; private synchronous writer custody'}:{}),
    ...(cacheFile?{cacheSourceSha256:sha(fs.readFileSync(cacheFile)),cacheCoverage:'exact full-byte comparison; no dirty hints; private copy'}:{}),
    moduleSha256:{...helper.moduleSha256},consumerSha256:sha(fs.readFileSync(__filename)),
    coverage:'full-memory-only; every byte; portable ASCII crossing chain',writers:'synchronous private replay; no workers'}};
}
function nativeSource(inputs,engine,memoryReader) {
  check(['d8','sm'].includes(engine),'native engine');
  const libs=['wasm-sigs.js','log-format.js','replay-core.js'].map(n=>fs.readFileSync(path.join(__dirname,'wasm-replay',n),'utf8').replace(/^if \(typeof module.*$/m,'')).join('\n');
  const reader=engine==='d8'?'new Uint8Array(readbuffer(p))':"os.file.readFile(p,'binary')";
  const acceleration=memoryReader ? pinnedMemoryReader(memoryReader) : null;
  const helper=acceleration ? '(function(WebAssembly){'+fs.readFileSync(acceleration.sourceFile,'utf8')+';return FullMemorySha256;})(WebAssembly)' : null;
  const cache=acceleration?.cacheFile ? '(function(WebAssembly){'+fs.readFileSync(acceleration.cacheFile,'utf8')+';return PerfMemoryShaExactCache;})(WebAssembly)' : null;
  const readonly=acceleration?.readonlyFile ? require(acceleration.readonlyFile).nativeLibrarySource(portableSha.toString()) : null;
  const blocks=acceleration?.blockFile?require(acceleration.blockFile).nativeSource(inputs.original.endpoints[0].memoryBytes):null;
  check(!!blocks===/^compressed-full-block(?:-packed)?-crossings-sha256-v1$/.test(inputs.original.crossings.encoding),'original/native crossing encoding policy differs');
  const packed=inputs.original.crossings.encoding==='compressed-full-block-packed-crossings-sha256-v1';
  const globalBytes=inputs.original.endpoints[0].rows.reduce((n,r)=>n+1+r.globals.reduce((a,g)=>a+g.words.length,0),0)*4+(3+inputs.original.endpoints[0].rows[0].globals.length*3)*4;
  // Use the actual root grammar to size the same private SHA workspace used
  // for globals. This hashes metadata only; the guest is never a destination.
  const rootBytes=blocks?require(acceleration.blockFile).root(b=>b.byteLength,
    new Uint8Array(inputs.original.endpoints[0].memoryBytes/65536*32),inputs.original.endpoints[0].memoryBytes):0;
  const metadataPages=Math.ceil(Math.max(globalBytes,rootBytes)/65536);
  if(acceleration?.adjacentFile){
    const replaySource=fs.readFileSync(path.join(__dirname,'wasm-replay/replay-core.js'),'utf8');
    const policy=require(acceleration.adjacentFile).nativeSource(replaySource);
    return libs+'\n'+shellReader+'\nvar fullMemoryHelper='+helper+';\nvar fullMemoryModules='+JSON.stringify(acceleration.modules)+';\nvar readonlyLibrary='+readonly+';\nvar adjacentLibrary='+policy+';\n'+(blocks?'var fullStateBlocks='+blocks+';\n':'')+`;\nvar bytes=(function(p){return ${reader};})(${JSON.stringify(inputs.loaded.artifacts.wasm)});
var observation=adjacentLibrary.execute(WebAssembly,WasmSigs,WarpLog,adjacentLibrary.replayFactory,(${observer.toString()}),(${portableSha.toString()}),function(memory){
  var kind=typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared';
  var reader=fullMemoryHelper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(fullMemoryModules[kind])});
  ${packed?"var privateMemory=new WebAssembly.Memory({initial:"+metadataPages+",maximum:"+metadataPages+"});var privateBytes=new Uint8Array(privateMemory.buffer);var privateSha=fullMemoryHelper.create(privateMemory,{quiescent:true,moduleBytes:new Uint8Array(fullMemoryModules.unshared)});var metadataHash=function(b){if(b.length>privateBytes.length)throw Error('global/block vector capacity');privateBytes.set(b);return privateSha.hex(0,b.length);};" : ''}
  ${blocks?"reader=fullStateBlocks.create(memory,reader,"+(packed?"metadataHash":"("+portableSha.toString()+")")+");" : ''}
  ${packed?"reader.globalsHash=metadataHash;" : "delete reader.globalsHash;"}
  return reader;
},bytes,__gzipSegment,${JSON.stringify(inputs.original.endpoints.map(b=>b.batch))},readonlyLibrary.create(WebAssembly),${acceleration.importReturns});
print('ENDPOINT-OBSERVATION '+JSON.stringify(observation));
print('WARP-GZIP-DONE');\n`;
  }
  return libs+'\n'+shellReader+'\n'+(helper ? 'var fullMemoryHelper='+helper+';\nvar fullMemoryModules='+JSON.stringify(acceleration.modules)+';\n' : '')+(cache?'var exactMemoryCache='+cache+';\n':'')+(readonly?'var readonlyLibrary='+readonly+';\nvar readonlyCalls=readonlyLibrary.create(WebAssembly);\n':'')+`\nvar bytes=(function(p){return ${reader};})(${JSON.stringify(inputs.loaded.artifacts.wasm)});
var o=(${observer.toString()})(WebAssembly,WasmSigs.parse(bytes),${portableSha.toString()},WarpLog.valueWords,${JSON.stringify(inputs.original.endpoints.map(b=>b.batch))}${acceleration ? ",function(memory){var kind=typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared';var reader=fullMemoryHelper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(fullMemoryModules[kind])});return "+(cache?"exactMemoryCache.create(memory,reader,{quiescent:true})":"reader")+";}" : ""}${readonly?',readonlyCalls':''});
WebAssembly=o.webAssembly;
var r=WarpReplay.run({wasm:bytes,log:__gzipSegment(0),segment:__gzipSegment,hash:'full',now:function(){return 0;},onMark:o.mark});
print('ENDPOINT-OBSERVATION '+JSON.stringify({result:r,proof:o.finish()${readonly?',memoryReuse:o.statistics()':''}}));
print('WARP-GZIP-DONE');\n`;
}
function acceptNative(retained,inputs) {
  try {
    const c=retained.closure;
    check(!retained.error&&c?.code===0&&c.signal===null&&c.stdoutEOF===true&&c.stderrEOF===true&&c.done===true&&
      c.segments===inputs.loaded.transport.manifest.segments.length&&c.requested===c.segments,'native closure: '+retained.error);
    const lines=retained.stdout.trim().split('\n');
    check(lines.length===1&&lines[0].startsWith('ENDPOINT-OBSERVATION '),'unique native observation');
    const o=JSON.parse(lines[0].slice('ENDPOINT-OBSERVATION '.length));validateObservation(o,inputs);return o;
  } catch(error) {error.retained=retained;throw error;}
}
async function qualify({request,engine,executable,scriptDirectory}) {
  const inputs=loadRequest(request);
  check(['d8','sm'].includes(engine),'both native engines require separate explicit qualification');
  executable=fs.realpathSync(executable);
  const fd=fs.openSync(executable,'r'),magic=Buffer.alloc(4);try{fs.readSync(fd,magic,0,4,0);}finally{fs.closeSync(fd);}
  check(magic.toString('hex')==='7f454c46'||['cffaedfe','feedfacf'].includes(magic.toString('hex')),'actual native engine binary required');
  const pins=[__filename,executable,require.resolve('./perf-suite.js'),require.resolve('./perf-crossbuild-qualify.cjs'),require.resolve('./bench-box.js'),
    ...['format.js','codec.js','wasm-state.js'].map(n=>path.join(__dirname,'../lib/snapshot',n)),
    ...['replay-core.js','wasm-sigs.js','log-format.js','gzip-reader.cjs','gzip-native.cjs'].map(n=>path.join(__dirname,'wasm-replay',n))];
  const hashes=pins.map(f=>sha(fs.readFileSync(f)));
  const file=path.join(scriptDirectory,'compressed-endpoints-'+engine+'.js');
  fs.writeFileSync(file,nativeSource(inputs,engine),{flag:'wx'});
  const retained=await runNative({log:inputs.loaded.artifacts.replay,maxSegmentBytes:inputs.loaded.recipe.replayTransport.maxSegmentBytes,
    executable,args:[file],timeoutMs:120000});
  const o=acceptNative(retained,inputs);
  check(equal(loadRequest(request).identities,inputs.identities)&&pins.every((f,i)=>sha(fs.readFileSync(f))===hashes[i]),'input/tool drift during qualification');
  return {kind:'compressed-endpoint-qualification',engine,identities:inputs.identities,toolSha256:Object.fromEntries(pins.map((f,i)=>[f,hashes[i]])),parsed:inputs.parsed,observation:o,retained,
    qualifications:{authenticatedChain:true,fullMemoryEndpoints:true,allInstanceGlobalEndpoints:true,allCrossingStates:true,
      originalDurationAndPresentations:true,inputCoverage:true,canonicalHostParts:true},
    cpu:null,fps:null,remaining:['Suite projection must explicitly consume this interface without rewriting producer evidence.',
      'Transport-host-and-native-shell CPU is incompatible with engine-only; quiet repeated samples and comparison admission remain required.']};
}
module.exports={pinnedMemoryReader,portableSha,observer,audit,loadRequest,validateObservation,observeNode,nativeSource,acceptNative,qualify};
