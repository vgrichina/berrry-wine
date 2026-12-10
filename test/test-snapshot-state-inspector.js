'use strict';
const a = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const F = require('../lib/snapshot/format.js'), W = require('../lib/snapshot/wasm-state.js');
const C = require('../lib/snapshot/codec.js'), I = require('../tools/snapshot-state-inspector.cjs').createInspector();
// Tiny real wasm module with mutable i32, i64, f32, f64 globals, all exported.
const str = s => [s.length, ...Buffer.from(s)];
const sec = (id, body) => [id, body.length, ...body];
const source = Buffer.from([0,97,115,109,1,0,0,0,
  ...sec(6,[4,127,1,65,0,11,126,1,66,0,11,125,1,67,0,0,0,0,11,124,1,68,0,0,0,0,0,0,0,0,11]),
  ...sec(7,[4,...[0,1,2,3].flatMap(i=>[...str(W.PREFIX+i),3,i])])]);
const natives = [0,1].map(() => new WebAssembly.Instance(new WebAssembly.Module(source)).exports);
const layout = W.mutableGlobals(source), mem = new WebAssembly.Memory({initial:1});
natives[0][W.PREFIX+0].value = -27;
natives[0][W.PREFIX+1].value = -9223372036854775808n;
natives[1][W.PREFIX+2].value = -0;
natives[1][W.PREFIX+3].value = NaN;
const token = {file:'/retained/guest.dat'}, typed = Uint8Array.of(7,8,9);
const state = {map:new Map([[token,typed]]), queue:[token], token, typed, path:'/retained/input.json'};
state.self = state;
const encoded = C.encode(state, {replace:v => v===token ? {file:v.file} : undefined});
const host = {tag:'HOST',id:'file-state',data:Buffer.concat([Buffer.from('{"v":2}\0'), F.encodeHost(encoded.json,encoded.blobs)]),compress:true};
const meta = {format:1,batch:7,moduleSha:F.sha(source).toString('hex'),gexport:1,
  instances:[{kind:'main',tid:0},{kind:'coop',tid:0}],parts:[host.id],schema:C.digest([[host.id,2]])};
const j = x => Buffer.from(JSON.stringify(x));
const chunks = () => [{tag:'META',data:j(meta)}, {tag:'MEMM',data:W.saveMemory(mem).data,compress:true},
  {tag:'GLOB',data:j(W.saveGlobals(natives,layout)),compress:true},host,{tag:'DIGS',data:j({[host.id]:C.digestEncoded(encoded)})}];
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'snapshot-state-inspector-')), file=path.join(dir,'small.wasnap');
let checks=0;
function write(cs){F.writeSnapshot(file,cs);}
function reject(cs,re){write(cs);a.throws(()=>I.inspect(file,source),re);checks++;}
try {
  for(const nonzero of [false,true]) {
    new Uint8Array(mem.buffer).fill(0);
    if(nonzero){new Uint8Array(mem.buffer)[4097]=199;new Uint8Array(mem.buffer)[65535]=42;}
    write(chunks());const v=I.inspect(file,source);
    a.equal(v.memory.sha256,F.sha(Buffer.from(mem.buffer)).toString('hex'));
    a.equal(v.memory.nonzeroPages,nonzero?2:0);a.equal(v.memory.zeroPages,nonzero?14:16);
    a.equal(v.memory.pageBytes,4096);a.equal(v.memory.bytes,65536);
    a.deepEqual(v.globals,W.saveGlobals(natives,layout));a.deepEqual(v.meta.instances,meta.instances);
    const decoded=v.host(host.id,{revive:t=>t});a.equal(decoded.self,decoded);
    a.deepEqual([...decoded.map.values()][0],typed);a.equal(decoded.typed,[...decoded.map.values()][0]);
    a.equal(decoded.path,state.path);a.deepEqual(decoded.token,token);
    a.throws(()=>v.host('absent'),/missing HOST/);checks++;
  }
  for(const tag of ['META','MEMM','GLOB','DIGS']) {
    reject(chunks().filter(c=>c.tag!==tag),new RegExp('missing '+tag));
    reject([...chunks(),chunks().find(c=>c.tag===tag)],/duplicate/);
  }
  reject(chunks().filter(c=>c!==host),/HOST part set/);
  reject([...chunks(),host],/duplicate/);
  reject(chunks().map(c=>c===host?{...c,id:'unknown'}:c),/HOST part set/);
  reject([...chunks(),{tag:'MEM ',data:Buffer.alloc(0)}],/unsupported chunk/);
  reject(chunks().map(c=>c===host?{...c,data:Buffer.from('no header')}:c),/HOST version header/);
  reject(chunks().map(c=>c===host?{...c,data:Buffer.concat([Buffer.from('{"v":"2"}\0'),F.encodeHost(null,[])])}:c),/HOST version/);
  reject(chunks().map(c=>c===host?{...c,data:c.data.subarray(0,c.data.length-1)}:c),/truncated HOST/);
  reject(chunks().map(c=>c.tag==='GLOB'?{...c,data:j([[1]])}:c),/matrix/);
  reject(chunks().map(c=>c.tag==='GLOB'?{...c,data:j([[null,'0',0,0],[0,'0',0,0]])}:c),/global value/);
  reject(chunks().map(c=>c.tag==='DIGS'?{...c,data:j({})}:c),/digest set/);
  const badMem=Buffer.from(W.saveMemory(mem).data);badMem.writeUInt32LE(3,4);
  reject(chunks().map(c=>c.tag==='MEMM'?{...c,data:badMem}:c),/memory payload length/);
  const bitmap=Buffer.from(W.saveMemory(mem).data);bitmap[8]^=1;
  reject(chunks().map(c=>c.tag==='MEMM'?{...c,data:bitmap}:c),/memory (page bounds|bitmap count)/);
  write(chunks());let bytes=fs.readFileSync(file);bytes[bytes.length-1]^=1;fs.writeFileSync(file,bytes);
  a.throws(()=>I.inspect(file,source),/digest mismatch/);checks++;
  write(chunks().map(c=>({...c,compress:false})));bytes=fs.readFileSync(file);bytes[80]^=1;fs.writeFileSync(file,bytes);
  a.throws(()=>I.inspect(file,source),/digest mismatch/);checks++;
  write(chunks());fs.appendFileSync(file,'suffix');a.throws(()=>I.inspect(file,source),/trailing bytes/);checks++;
  console.log('PASS snapshot-state-inspector '+checks+' small real-serializer cases (zero/nonzero memory, all-instance globals, HOST codec, corruption/refusals)');
} finally {fs.rmSync(dir,{recursive:true});}
