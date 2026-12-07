'use strict';
// NEW generated fixtures only. --prepare-only writes no large memory; --large
// native execution requires TWO weighted slots and finite supervision.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),vm=require('node:vm');
const assert=require('node:assert/strict');
const C=require('../tools/perf-compressed-endpoint-consumer.cjs'),A=require('../tools/perf-adjacent-endpoint.cjs');
const R=require('../tools/perf-readonly-endpoint.cjs'),S=require('../tools/wasm-replay/wasm-sigs.js'),L=require('../tools/wasm-replay/log-format.js');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const u=n=>{const b=[];do{b.push((n&127)|((n>>>=7)?128:0));}while(n);return b;};
const si=n=>{const b=[];n=BigInt(n);for(;;){const x=Number(n&127n);n>>=7n;const more=!((n===0n&&!(x&64))||(n===-1n&&(x&64)));b.push(x|(more?128:0));if(!more)return b;}};
const str=s=>[...u(s.length),...Buffer.from(s)];
const vec=a=>[...u(a.length),...a.flat()],sec=(id,b)=>[id,...u(b.length),...b];
function fixture(pages,shared,importReturns=false){
  const ic=n=>[0x41,...si(n)],last=pages*65536-1,store=n=>[...ic(last),...ic(n),0x3a,0,0];
  const poke=importReturns?[...ic(123),0x10,0,0x1a]:[0x10,0];
  const functions=[
    ['read',1,[...ic(last),0x2d,0,0]],
    ['change',0,[...ic(77),0x24,0,0x42,...si(123456789012345n),0x24,1,
      0x43,0,0,0xc0,0x3f,0x24,2,0x44,0,0,0,0,0,0,0x02,0x40,0x24,3,...ic(0),0x24,...u(785)]],
    ['store',2,[...ic(last),0x20,0,0x3a,0,0]],
    ['nested',0,[...store(9),...poke,...store(10),...poke,...store(11)]],
    ['trap',0,[...store(44),0]],
    ['grow',0,[...ic(1),0x40,0,0x1a]],
    ['startwrite',0,[...ic(0),...ic(13),0x3a,0,0]],
  ];
  const globals=Array.from({length:786},(_,i)=>[0x7f,1,...ic(i===785?77:0),11]);
  globals[1]=[0x7e,1,0x42,0,11];globals[2]=[0x7d,1,0x43,0,0,0,0,11];globals[3]=[0x7c,1,0x44,0,0,0,0,0,0,0,0,11];
  return new Uint8Array([0,97,115,109,1,0,0,0,
    ...sec(1,vec([[0x60,0,0],[0x60,0,1,0x7f],[0x60,1,0x7f,0],...(importReturns?[[0x60,1,0x7f,1,0x7f]]:[])])),
    ...sec(2,vec([[...str('host'),...str('memory'),2,shared?3:1,...u(pages),...u(pages+1)],[...str('host'),...str('poke'),0,importReturns?3:0]])),
    ...sec(3,vec(functions.map(f=>u(f[1])))),...sec(6,vec(globals)),
    ...sec(7,vec([...functions.map((f,i)=>[...str(f[0]),0,...u(i+1)]),...globals.map((_,i)=>[...str('__wrg'+i),3,...u(i)])])),
    ...sec(8,u(7)),...sec(10,vec(functions.map(f=>{const b=[0,...f[2],11];return [...u(b.length),...b];})))]);
}
function generated(bytes,pages,shared,large,importReturns=false){
  const sigs=S.parse(bytes),gl=sigs.globals.filter(g=>g.mutable),events=[],last=pages*65536-1;
  const e=(...v)=>{if(importReturns&&v[0]===L.T_ICALL)v.push(123);if(importReturns&&v[0]===L.T_IRET)v.push(456);events.push(v);},call=(name,args=[],result=[],inst=0)=>{e(L.T_XCALL,sigs.exports.findIndex(x=>x.name===name),inst,...args);e(L.T_XRET,...result);};
  const mem=value=>e(L.T_MEM,1,last,1,value);
  const snap=chunked=>{const row=[L.T_SNAP,2,gl.length];for(let i=0;i<2;i++)for(const g of gl)row.push(g.index,g.type,...L.valueWords(g.type,g.type===0x7e?0n:g.index===785?77:0));row.push(chunked?L.SNAP_PAGES_FOLLOW:0);events.push(row);};
  snap(false);e(L.T_MARK,1,0);call('read',[],[0]);call('change');call('read',[],[0]);
  mem(large?23:7);call('read',[],[large?23:7]);
  if(importReturns){
    // Two direct synchronous import intervals. Guest stores occur BETWEEN
    // them, so the second CALL must hash afresh even after a reused RETURN.
    e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='nested'),0);
    e(L.T_ICALL,0,0);e(L.T_IRET);e(L.T_ICALL,0,0);e(L.T_IRET);e(L.T_XRET);
    if(large)mem(23); // retain independent full512MiB final SHA control
  }
  if(!large){
    mem(0);call('read',[],[0]);
    mem(7);mem(0);call('read',[],[0]); // writer reverted BEFORE any observation
    snap(true);const page=Array(1024).fill(0);page[1023]=5<<24;e(L.T_PAGES,1,pages*16-1,...page);e(L.T_PAGES,0);call('read',[],[5]);
    e(L.T_INST,2);call('read',[],[5]);call('store',[8]);call('read',[],[8]);
    e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='nested'),0);
    for(const value of [12,14]){e(L.T_ICALL,0,0);mem(value);call('read',[],[value],1);e(L.T_IRET);}
    e(L.T_XRET);call('read',[],[11]);
    if(importReturns){
      e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='nested'),0);
      e(L.T_ICALL,0,0);mem(7);mem(9);e(L.T_IRET); // reverted writer STILL denies
      e(L.T_ICALL,0,0);call('store',[14],[],1);e(L.T_IRET); // nested guest writer
      e(L.T_XRET);call('read',[],[11]);
      e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='nested'),0);
      e(L.T_ICALL,0,0);e(L.T_ITHROW);e(L.T_XTHROW);mem(11);
      e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='nested'),0);
      e(L.T_ICALL,0,0);snap(true);e(L.T_PAGES,0);e(L.T_IRET);
      e(L.T_ICALL,0,0);e(L.T_INST,3);e(L.T_IRET);e(L.T_XRET);
    }
    e(L.T_XCALL,sigs.exports.findIndex(x=>x.name==='trap'),0);e(L.T_XTHROW);call('read',[],[44]);
    call('grow');call('read',[],[44]);call('change');call('read',[],[44]);
  }
  e(L.T_MARK,1,1);
  // Frozen replay retains its initial u32 view after growth. For unshared
  // growth that view is detached; its recorded HASH is consequently empty.
  let h1=0x811c9dc5|0,h2=0;
  const nw=!large&&!shared?0:pages*16384;
  for(let i=0;i<nw;i++){const w=(i===nw-1?(large?23:44)<<24:0)|(i===0&&!large?13:0);h1=Math.imul(h1^w,0x01000193);h2=(h2+Math.imul(w,(i<<1)|1))|0;}
  e(L.T_HASH,h1>>>0,h2>>>0);e(L.T_END);
  // Split on EVENT boundaries only, with a few crossings in every segment.
  // A return not yet decoded is deferred; it never grants digest reuse.
  const chunks=[];for(let i=0;i<events.length;i+=7)chunks.push(events.slice(i,i+7).flat());
  return chunks.map((body,n)=>new Uint32Array([...(n?[L.SEG_MAGIC,n,L.fnvBytes(bytes)]:[L.MAGIC,3,pages,pages+1,sigs.funcImports.length,sigs.exports.length,bytes.length,L.fnvBytes(bytes)]),...body,...(n+1<chunks.length?[L.T_SEG,n+1]:[])]));
}
function controls(C,A,R,S,L,Helper,codes,bytes,segments,large,expected,hash,importReturns=false){
  let checks=0;
  function check(v,m){if(!v)throw Error('adjacent controls: '+m);checks++;}
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const replay=A.replayFactory;
  function run(optional,portable=false,inputBytes=bytes,inputSegments=segments,factory=replay){
    let hashes=0,hashedBytes=0;const states=[],hashAt=[];
    const chain=b=>{if(b[0]===91){const s=Array.from(b,x=>String.fromCharCode(x)).join('');states.push(JSON.parse(s));hashAt.push(hashes);}return hash(b);};
    const readerFactory=memory=>{const key=typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared';
      const reader=portable?null:Helper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(codes[key])});
      return {fullHex(){hashes++;hashedBytes+=memory.buffer.byteLength;return reader?reader.fullHex():hash(new Uint8Array(memory.buffer));}};};
    let observation;
    if(optional)observation=A.execute(WebAssembly,S,L,factory,C.observer,chain,readerFactory,inputBytes,n=>new Uint32Array(inputSegments[n]),[0,1],R.create(WebAssembly),importReturns);
    else {
      const o=C.observer(WebAssembly,S.parse(inputBytes),chain,L.valueWords,[0,1],readerFactory),core=factory(o.webAssembly);
      const result=core.run({wasm:inputBytes,log:new Uint32Array(inputSegments[0]),segment:n=>new Uint32Array(inputSegments[n]),hash:'full',now:()=>0,onMark:o.mark});
      observation={result,proof:o.finish()};
    }
    return {observation,states,hashAt,hashes,hashedBytes};
  }
  const reference=run(false),candidate=run(true);
  check(reference.observation.result.ok&&candidate.observation.result.ok,'actual FULL replay hash');
  check(same(reference.observation.proof,candidate.observation.proof),'ENTIRE full-memory/global/crossing/endpoint proof identical');
  check(same(reference.states,candidate.states),'EVERY crossing state identical');
  check(candidate.observation.plan.exhausted&&candidate.observation.plan.crossings===candidate.states.length,'ordered plan exhausted');
  check(candidate.observation.plan.segments===segments.length,'all actual segments consumed');
  check(candidate.states.every(s=>s[6].rows.every(r=>r.globals.length===786)),'ALL786 globals fresh every record');
  check(candidate.observation.proof.endpoints[0].memorySha256===expected.initial,'independent INITIAL entire memory SHA');
  check(candidate.observation.proof.endpoints[1].memorySha256===expected.final,'independent FINAL entire memory SHA');
  const observed=candidate.observation.memoryReuse;
  check(observed.adjacentFullHashes>0,'actual adjacent before hashes avoided');
  check(reference.hashes-candidate.hashes===observed.avoidedFullHashes,'actual full-hash count agrees');
  check(observed.avoidedFullHashes>observed.adjacentFullHashes,'readonly return proof still composes');
  if(importReturns){
    check(observed.importReturnFullHashes===2,'exactly two direct import returns avoid hashes');
    const imports=candidate.states.map((s,i)=>({s,i})).filter(({s})=>s[1]==='import');
    const fresh=i=>i>0&&candidate.hashAt[i]>candidate.hashAt[i-1];
    check(imports.filter(({s})=>s[4]==='call').every(({i})=>fresh(i)),'EVERY import CALL fresh including guest writes after previous RETURN');
    check(imports.filter(({s})=>s[4]==='return').every(({i},n)=>fresh(i)===(n>=2)),'ONLY direct returns reuse; MEM reverted and nested exports fresh');
    if(large){const old=A.execute(WebAssembly,S,L,replay,C.observer,hash,
      memory=>Helper.create(memory,{quiescent:true,moduleBytes:new Uint8Array(codes[typeof SharedArrayBuffer!=='undefined'&&memory.buffer instanceof SharedArrayBuffer?'shared':'unshared'])}),
      bytes,n=>new Uint32Array(segments[n]),[0,1],R.create(WebAssembly));
    check(same(old.proof,candidate.observation.proof)&&!old.memoryReuse.importReturnFullHashes,'existing adjacent mode unchanged and proof identical');}
  }
  if(!large){
    const portable=run(false,true);check(same(portable.observation.proof,candidate.observation.proof),'PORTABLE reader ENTIRE proof identical');
    const state=(name,phase)=>candidate.states.filter(s=>s[2]===name&&s[4]===phase);
    check(state('change','return')[0][6].rows[0].globals[785].words[0]===0,'global785 fresh reset');
    check(state('change','return')[0][6].rows[0].globals.slice(0,4).every((g,i)=>same(g.words,reference.states.find(s=>s[2]==='change'&&s[4]==='return')[6].rows[0].globals[i].words)),'all four global types fresh');
    const importCalls=candidate.states.filter(s=>s[1]==='import'&&s[4]==='call');
    check(importCalls.length===(importReturns?9:2)&&importCalls[0][6].memorySha256!==importCalls[1][6].memorySha256,'guest writes between nested imports visible');
    const readReturns=state('read','return');
    check(readReturns.some(s=>s[5]===7)&&readReturns.some(s=>s[5]===0),'MEM changed then reverted observed');
    const readCalls=candidate.states.map((s,i)=>({s,i})).filter(({s})=>s[1]==='export'&&s[2]==='read'&&s[4]==='call');
    const fresh=i=>i>0&&candidate.hashAt[i]>candidate.hashAt[i-1];
    check(!fresh(readCalls[1].i),'positive adjacent before really avoids a hash');
    check(fresh(readCalls[4].i),'two MEM writes reverted before next call STILL force fresh full hash');
    check(fresh(readCalls[5].i),'SNAP/PAGES forces fresh full hash');
    check(fresh(readCalls[6].i),'INST/start forces fresh full hash');
    if(!importReturns)check(candidate.states.every((s,i)=>s[1]!=='import'||fresh(i)),'EVERY nested import call AND return memory fresh');
    check(candidate.states.every((s,i)=>s[4]!=='throw'||fresh(i)),'EVERY trap observation memory fresh');
    check(readReturns.some(s=>s[5]===5),'PAGES restore observed');
    check(candidate.states.some(s=>s[6].rows.length===3),'instance start write and new globals observed');
    check(candidate.states.some(s=>s[6].memoryBytes===131072),'growth observed');
    check(candidate.states.some(s=>s[4]==='throw'),'actual trap observed');
    function refuses(label,fn){let failed=false;try{fn();}catch(e){failed=true;}check(failed,label);}
    const clone=()=>segments.map(w=>new Uint32Array(w));
    const changed=new Uint8Array(bytes);changed[changed.length-2]^=1;
    refuses('wrong module/log refused',()=>run(true,false,changed));
    const custom=new Uint8Array([...bytes,0,4,1,120,0,0]);
    refuses('custom-section exact module mismatch',()=>run(true,false,custom));
    const malformed=clone();malformed[0][8]=12345;
    refuses('unknown host work/tag refused',()=>run(true,false,bytes,malformed));
    const trailing=clone();trailing[trailing.length-1]=new Uint32Array([...trailing.at(-1),99]);
    refuses('END/EOF unmatched plan refused',()=>run(true,false,bytes,trailing));
    const short=clone();short[short.length-1]=short.at(-1).slice(0,-1);
    refuses('unexhausted plan refused',()=>run(true,false,bytes,short));
    refuses('caller JSON plan supplies no authority',()=>A.execute(WebAssembly,S,L,{},C.observer,hash,()=>null,bytes,()=>({ready:[],safe:true}),[0,1],null));
    refuses('forged observer gate not an input interface',()=>A.execute(WebAssembly,S,L,replay,C.observer,hash,()=>null,bytes,()=>({plan:{reuseBefore:true}}),[0,1],null));
    const mismatch=WA=>{const core=replay(WA);return {run(opts){
      // Different actual module identity, even with identical signatures.
      new WA.Module(custom);return core.run(opts);
    }};};
    refuses('actual loaded module/custom section identity checked',()=>run(true,false,bytes,segments,mismatch));
    const swallowed=WA=>{const core=replay(WA);return {run(opts){try{new WA.Module(custom);}catch(e){}return core.run(opts);}};};
    refuses('caught uncertainty permanently invalidates plan',()=>run(true,false,bytes,segments,swallowed));
    const unmatched=WA=>{const core=replay(WA);return {run(opts){const saved=WA.Instance;WA.Instance=function(m,i){const x=new saved(m,i);x.exports.read();return x;};return core.run(opts);}};};
    refuses('unmatched actual crossing refused',()=>run(true,false,bytes,segments,unmatched));
    const wrongReturn=WA=>{const core=replay(WA);return {run(opts){const saved=WA.Instance;WA.Instance=function(m,i){const x=new saved(m,i),read=x.exports.read;x.exports.read=()=>{read();return 99;};return x;};return core.run(opts);}};};
    refuses('actual result/log mismatch refused',()=>run(true,false,bytes,segments,wrongReturn));
  }
  return {passed:true,checks,large,memoryBytes:large?536870912:65536,segments:segments.length,crossings:candidate.states.length,
    referenceHashes:reference.hashes,actualHashes:candidate.hashes,referenceHashedBytes:reference.hashedBytes,actualHashedBytes:candidate.hashedBytes,
    ...observed,plan:candidate.observation.plan,proof:candidate.observation.proof,cpu:null,fps:null};
}
function writeTransport(file,segments){
  const rows=[];for(const [index,w] of segments.entries()){const raw=Buffer.from(w.buffer,w.byteOffset,w.byteLength),packed=zlib.gzipSync(raw);fs.writeFileSync(index?file+'.s'+index:file,packed,{flag:'wx'});rows.push({index,bytes:raw.length,gzipBytes:packed.length,sha256:sha(raw),gzipSha256:sha(packed)});}
  fs.writeFileSync(file+'.transport.json',JSON.stringify({version:1,codec:'gzip',chunkBytes:1048576,segments:rows}));
}
async function main({importReturns=false}={}){
  const emit=process.argv.find(a=>a.startsWith('--emit='))?.slice(7);assert(emit,'--emit=NEW_DIRECTORY required');fs.mkdirSync(emit);
  const large=process.argv.includes('--large'),modules=require('../tools/full-memory-sha256-build.cjs').build().modules;
  const codes=Object.fromEntries(Object.entries(modules).map(([k,v])=>[k,Array.from(v.bytes)]));
  const libs=['wasm-sigs.js','log-format.js'].map(n=>fs.readFileSync(require.resolve('../tools/wasm-replay/'+n),'utf8').replace(/^if \(typeof module.*$/m,'')).join('\n');
  const reader=fs.readFileSync(require.resolve('../tools/full-memory-sha256.js'),'utf8'),replay=fs.readFileSync(require.resolve('../tools/wasm-replay/replay-core.js'),'utf8');
  const common=libs+'\n'+reader+'\nvar C={observer:('+C.observer.toString()+')};\nvar hash=('+C.portableSha.toString()+');\nvar R='+R.nativeLibrarySource(C.portableSha.toString())+';\nvar A='+A.nativeSource(replay)+';\n';
  for(const shared of [false,true]){
    const name=shared?'shared':'unshared',dir=path.join(emit,name);fs.mkdirSync(dir);
    const bytes=fixture(large?8192:1,shared,importReturns);assert(WebAssembly.validate(bytes));
    const segments=generated(bytes,large?8192:1,shared,large,importReturns);writeTransport(path.join(dir,'fixture.warp.gz'),segments);fs.writeFileSync(path.join(dir,'fixture.wasm'),bytes);
    const zeros=Buffer.alloc(1048576),tail=Buffer.alloc(1048576);tail[tail.length-1]=23;
    const digest=last=>{const h=crypto.createHash('sha256');for(let i=0;i<512;i++)h.update(i===511&&last?tail:zeros);return h.digest('hex');};
    const final=Buffer.alloc(131072);final[0]=13;final[65535]=44;
    const expected={initial:large?digest(false):sha(Buffer.alloc(65536)),final:large?digest(true):sha(final)};
    const call='('+controls.toString()+')(C,A,R,WasmSigs,WarpLog,FullMemorySha256,'+JSON.stringify(codes)+',new Uint8Array('+JSON.stringify(Array.from(bytes))+'),segments,'+large+','+JSON.stringify(expected)+',hash,'+importReturns+')';
    const body="print('ADJACENT-CONTROLS '+JSON.stringify("+call+"));\n";
    fs.writeFileSync(path.join(dir,'native-controls.js'),common+require('../tools/wasm-replay/gzip-native.cjs').shellReader+'\nvar segments=[],w=__gzipSegment(0);segments.push(w);while(w[w.length-2]===WarpLog.T_SEG){w=__gzipSegment(w[w.length-1]);segments.push(w);}\n'+body+"print('WARP-GZIP-DONE');\n");
    if(!process.argv.includes('--prepare-only')){
      let result;vm.runInNewContext(common+'\nvar segments='+JSON.stringify(segments.map(w=>Array.from(w)))+';\n'+body,{WebAssembly,Uint8Array,Uint32Array,ArrayBuffer,SharedArrayBuffer,DataView,print:s=>{result=JSON.parse(s.slice('ADJACENT-CONTROLS '.length));}},{timeout:180000});
      assert(result?.passed);fs.writeFileSync(path.join(dir,'node-checks.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({name,...result,proof:undefined}));
    }
  }
  const pins=[__filename,require.resolve('../tools/perf-adjacent-endpoint.cjs'),require.resolve('../tools/perf-compressed-endpoint-consumer.cjs'),require.resolve('../tools/perf-readonly-endpoint.cjs'),require.resolve('../tools/wasm-export-memory-effects.cjs'),require.resolve('../tools/wasm-abi-diff.js'),require.resolve('../tools/full-memory-sha256.js'),...['replay-core.js','wasm-sigs.js','log-format.js','gzip-native.cjs'].map(n=>require.resolve('../tools/wasm-replay/'+n))];
  fs.writeFileSync(path.join(emit,'source-identities.json'),JSON.stringify(Object.fromEntries(pins.map(f=>[f,sha(fs.readFileSync(f))])),null,2));
  console.log('PREPARED adjacent compressed controls '+emit);
}
module.exports={main,fixture,generated,controls};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
