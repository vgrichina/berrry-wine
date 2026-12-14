'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/pe-tls-data-5476.cjs');
const {bootRenderHarness}=require('./render-helper'),{checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
  const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  let memory,notes=[];
  const h=await bootRenderHarness({fonts:'none',prebuiltModule:module,extraHostOverrides:{log:(p,n)=>notes.push(Buffer.from(memory.buffer,p,n).toString())}}),e=h.exports;memory=h.memory;
  const stage=f=>new Uint8Array(h.memory.buffer).set(f.bytes,e.get_staging());
  const f=fixture();stage(f);
  if(process.argv.includes('--baseline-red')){
    assert.throws(()=>checkLoadPeEntry(e.load_pe(f.bytes.length)),/load_pe -11.*TLS callback/);
    assert.equal(e.guest_read32(f.order),0);assert.equal(e.guest_read32(f.index)>>>0,0xabababab);
    console.log('BASELINE checked combined load_pe = -11; no callback/entry, index unpublished');return;
  }
  let checks=0,exit=null;h.hostCtx.onExit=c=>exit=c;
  // Independent scenarios can reuse addresses with different guest code.
  // Translation reset is a harness boundary; replacement below deliberately
  // performs its second load without it and never executes the old image.
  const load=f=>{e.xlat_reset();stage(f);return checkLoadPeEntry(e.load_pe(f.bytes.length));};
  const run=f=>{
    exit=null;assert.equal(e.guest_read32(f.order),0,'map cannot execute callbacks');
    const esp=e.get_esp();const preserved={ebx:0x10203040,ebp:0x20304050,esi:0x30405060,edi:0x40506070};
    for(const [r,v] of Object.entries(preserved))e['set_'+r](v);
    for(let n=0;n<100&&e.get_yield_reason()!==2;n++){if(e.get_yield_reason())e.clear_yield();e.run(10000);}
    assert.equal(exit,37,'guest byte/index/zero/order/ABI checks: '+JSON.stringify(notes));notes=[];assert.equal(e.guest_read32(f.order),f.count);
    assert.equal(e.get_esp(),esp);for(const [r,v] of Object.entries(preserved))assert.equal(e['get_'+r]()>>>0,v);
    checks++;
  };
  const reject=(label,mutate)=>{
    const f=fixture();mutate(f);stage(f);
    assert.throws(()=>checkLoadPeEntry(e.load_pe(f.bytes.length)),process.argv.includes('--fault')?/load_pe (?:-11|0)/:/load_pe -11/,label);
    assert.equal(e.guest_read32(f.order),0,label+' must not execute');
    // Every test whose index remains its ordinary guarded cell must leave it unpublished.
    if(f.bytes.readUInt32LE(f.offset(f.tls)+8)===f.index)assert.equal(e.guest_read32(f.index)>>>0,0xabababab,label+' index untouched');
    checks++;
  };
  if(process.argv.includes('--fault')){
    reject('injected allocation/slot failure',()=>{});
    const vector=e.get_tls_slots();if(vector)for(let i=0;i<80;i++)assert.equal(e.guest_read32(vector+i*4),0,'no partial TLS slot');
    console.log('PASS checked TLS failure without published index/block',checks);return;
  }
  // Fill the prospective heap with a nonzero byte so omitted zero-fill is RED.
  new Uint8Array(h.memory.buffer).fill(0xa5,e.get_guest_base()+0x2000,e.get_guest_base()+0x202000);
  const cases=process.argv.includes('--static-only')?[[13,7,0],[13,0,0],[0,7,0]]:[[13,7,2],[13,0,2],[0,7,2],[1,1,1],[0,0,2],[13,7,0],[13,0,0],[0,7,0]];
  for(const [raw,zero,count] of cases){
    const f=fixture({raw,zero,count});assert(load(f)>0);run(f);
    // The independently poisoned bytes immediately after the requested data
    // must not be zeroed/copied. Choose a request with allocator padding.
    if(checks===1){const b=e.guest_read32(f.block);assert.equal(new Uint8Array(h.memory.buffer)[e.guest_to_wasm(b)+20],0xa5,'TLS trailing allocation guard');}
  }
  if(process.argv.includes('--static-only')){console.log('PASS existing static TLS-only template/zero combinations:',checks);return;}
  // Both conventional equal-VA and null-VA zero-only templates are admitted.
  const onlyZero=fixture({raw:0,zero:9});onlyZero.bytes.writeUInt32LE(0,onlyZero.offset(onlyZero.tls));onlyZero.bytes.writeUInt32LE(0,onlyZero.offset(onlyZero.tls)+4);load(onlyZero);run(onlyZero);
  for(let tid=1;tid<=16;tid++){
    const f=fixture();load(f);
    if(tid!==1){
      const t=(await bootRenderHarness({fonts:'none',memory:h.memory,prebuiltModule:module})).exports;
      t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
      assert.equal(t.get_current_thread_id(),tid);new Uint8Array(h.memory.buffer).set(f.bytes,t.get_staging());
      assert.throws(()=>checkLoadPeEntry(t.load_pe(f.bytes.length)),WebAssembly.RuntimeError);assert.equal(e.guest_read32(f.order),0);checks++;
    }
    run(f);
  }
  // Replacement remaps a different image extent; its vector must be freshly
  // allocated above that image, without links into the retired image/heap.
  const pending=fixture({count:3});load(pending);const oldVector=e.get_tls_slots();
  const replacement=fixture();const size=replacement.bytes.readUInt32LE(0x58+56)+0x10000;
  replacement.bytes.writeUInt32LE(size,0x58+56);replacement.bytes.writeUInt32LE(size-0x1000,0x138+8);
  stage(replacement);checkLoadPeEntry(e.load_pe(replacement.bytes.length));assert(e.get_tls_slots()>=0x400000+size);assert.notEqual(e.get_tls_slots(),oldVector);run(replacement);
  const dir=0x58+96+9*8,field=(f,n,v)=>f.bytes.writeUInt32LE(v,f.offset(f.tls)+n);
  for(const [label,mutate] of [
    ['end before start',f=>field(f,4,f.template-1)],
    ['start below image',f=>{field(f,0,0x3fffff);field(f,4,0x400001);} ],
    ['template beyond image',f=>{field(f,0,0x400000+f.bytes.readUInt32LE(0x58+56)-1);field(f,4,0x400000+f.bytes.readUInt32LE(0x58+56)+2);} ],
    ['null start with end',f=>field(f,0,0)],
    ['raw huge',f=>{field(f,0,1);field(f,4,0xffffffff);} ],
    ['zero arithmetic wraps',f=>field(f,16,0xffffffff)],
    ['sum exceeds heap limit',f=>field(f,16,0x7ffffff0)],
    ['missing index',f=>field(f,8,0)],
    ['index below image',f=>field(f,8,0x3fffff)],
    ['index incomplete',f=>field(f,8,0x400000+f.bytes.readUInt32LE(0x58+56)-3)],
    ['index wraps',f=>field(f,8,0xfffffffe)],
    ['index aliases template',f=>field(f,8,f.template)],
    ['index aliases directory',f=>field(f,8,f.tls)],
    ['index aliases callback array',f=>field(f,8,f.array)],
    ['reserved characteristics',f=>field(f,20,1)],
    ['alignment unsupported',f=>field(f,20,0x400000)],
    ['short directory',f=>f.bytes.writeUInt32LE(23,dir+4)],
  ])reject(label,mutate);
  const headSize=require('../lib/region-map.generated').SIZE.GUEST_BASE;
  for(const n of [0,8])reject('unhydrated sparse TLS field '+n,f=>{f.bytes.writeUInt32LE(headSize+4096,0x58+56);field(f,n,0x400000+headSize+64);if(n===0)field(f,4,0x400000+headSize+77);});
  console.log('PASS combined initial TLS guest data/index/zero/ABI/order/replacement and actual TIDs 1..16:',checks);
})().catch(e=>{console.error(e);process.exitCode=1;});
