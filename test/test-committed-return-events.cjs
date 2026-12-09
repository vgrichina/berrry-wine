'use strict';
// Authored x86 only, against the entire production module. Run under one
// weighted emulator-slot lock; 512 MB shared memory, sequential instances.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const bytes = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
const mod = new WebAssembly.Module(bytes);
const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const START = 0x474850, WAIT = 0x4748f7, CALLER = START - 5, HELPER = 0x480000;
const STACK = 0x510000, IAT = 0x520000;
const pe = new MiniPe({imports:{'WINMM.dll':['timeGetTime']}});
pe.label('entry'); pe.ret(); const fixture = pe.build('entry');
let incarnation = 0, checks = 0;
const rows = [];
function make({uop=0, fusion=0, block=0, chain=1}={}) {
  // Sequential fixtures share the allocation, not old compiler/program data.
  // Event records remain in each instance's globals across this memory reset.
  mem.fill(0);
  const host={memory};
  for(const i of WebAssembly.Module.imports(mod)) if(i.kind==='function') host[i.name]=()=>0;
  host.get_ticks=()=>1234;
  const e=new WebAssembly.Instance(mod,{host}).exports;
  mem.set(fixture,e.get_staging()); assert.notEqual(e.load_pe(fixture.length),-1);
  e.set_uop(uop); e.set_stack_fusion(fusion); e.set_block_exec(block); e.set_block_chain(chain);
  if(block) e.set_block_exec_min_uops(1);
  const g=x=>e.guest_to_wasm(x)>>>0;
  const put=(x,n)=>dv.setUint32(g(x),n>>>0,true);
  const write=(x,b)=>{mem.set(b,g(x)); e.invalidate_code_range(x,b.length);};
  const arm=(on=1,t0=START,t1=WAIT,id=++incarnation)=>{e.configure_committed_returns(id,t0,t1,on);return id;};
  const status=()=>Array.from({length:7},(_,i)=>e.committed_return_status(i)>>>0);
  const events=()=>Array.from({length:status()[0]},(_,i)=>Array.from({length:20},(_,j)=>e.committed_return_field(i,j)>>>0));
  const seed=(pc=CALLER)=>{
    mem.fill(0,g(STACK-256),g(STACK+256));
    e.set_eip(pc); e.set_esp(STACK); e.set_eax(0x10);e.set_ecx(0x20);e.set_edx(0x30);
    e.set_ebx(0x40); e.set_ebp(0x50);e.set_esi(0x88123400);e.set_edi(2);
    put(STACK,0);put(STACK+20,3);put(STACK+24,50);
  };
  const state=()=>({regs:['eip','esp','eax','ecx','edx','ebx','ebp','esi','edi'].map(n=>e['get_'+n]()>>>0),
    flags:e.uop_flags(),stack:sha(mem.subarray(g(STACK-256),g(STACK+256))),
    halt:e.get_last_run_halt(),blocks:e.get_last_run_blocks(),guard:e.get_dbg_tier_guard()});
  return {e,g,put,write,arm,status,events,seed,state};
}
const call=(pc,to)=>[0xe8,...le(to-pc-5)];
function install(c,kind='ret') {
  c.write(CALLER,call(CALLER,HELPER));
  c.write(START,[0x40,0xe9,...le(WAIT-START-6)]); // target INC EAX has NOT run at commit
  c.write(WAIT,[0xeb,0xfe]);
  c.write(HELPER,kind==='imm'?[0xc2,8,0]:kind==='folded'?[0x50,0x53,0x5b,0x58,0xc3]:[0xc3]);
}
// Existing budgets stop immediately after each commit; no observer-induced stop.
for(const kind of ['ret','imm','folded']) for(const chain of [0,1]) {
  const config={fusion:kind==='folded'?1:0,chain};
  const arms=[];
  for(const on of [0,1]) {
    const c=make(config);install(c,kind); c.seed(); const id=c.arm(on);
    c.e.run(2); // CALL then RET, ordinary budget exhausted at START
    const ev=c.events();
    assert.equal(c.e.get_eip(),START);assert.equal(c.e.get_eax(),0x10,'target instruction not executed');
    assert.equal(c.status()[0],on);assert.equal(c.status()[3],0);
    if(on) {
      const x=ev[0],post=STACK+(kind==='imm'?8:0);
      assert.deepEqual(x.slice(0,4),[1,1,id,1]);
      assert.equal(x[4],kind==='ret'?1:kind==='imm'?2:3);
      assert.equal(x[5],HELPER);assert.equal(x[6],START);assert.equal(x[7],STACK-4);
      assert.deepEqual(x.slice(8,16),[post,0x10,0x20,0x30,0x40,0x50,0x88123400,2]);
      assert.equal(x[18],0);assert.equal(x[19],0);
      assert.deepEqual(x.slice(16,18),kind==='imm'?[0,0]:[3,50]);
    }
    arms.push(c.state()); c.e.run(1); assert.equal(c.e.get_eax(),0x11);
    assert.equal(c.events().length,on,'resuming target must not duplicate transfer');
  }
  assert.deepEqual(arms[0],arms[1]);checks++;rows.push({kind,chain,architectureEqual:true});
}
// Natural source-to-target order and nested invocation/stack identities.
{
  const c=make();
  c.write(CALLER,call(CALLER,HELPER)); c.write(START,[0xeb,0xfe]);
  c.write(HELPER,call(HELPER,WAIT-5));c.write(HELPER+5,[0xc3]);
  c.write(WAIT-5,call(WAIT-5,HELPER+0x100));c.write(WAIT,[0xc3]);c.write(HELPER+0x100,[0xc3]);
  c.seed();c.arm();c.e.run(6);
  const ev=c.events();assert.deepEqual(ev.map(x=>x[6]),[WAIT,START]);
  assert.deepEqual(ev.map(x=>x[0]),[1,2]);assert.equal(ev[0][7],STACK-12);assert.equal(ev[1][7],STACK-4);
  assert.equal(ev[0][8],STACK-8);assert.equal(ev[1][8],STACK);assert.equal(c.status()[3],0);checks++;
}
// Both real import commits: indirect CALL inline and direct CALL thunk desk.
for(const indirect of [true,false]) {
  const arms=[];
  for(const on of [0,1]) {
    const c=make(); const thunk=dv.getUint32(c.g(pe.iat.get('timeGetTime')),true);assert(thunk);
    const pc=indirect?START-6:START-5;
    c.put(IAT,thunk);c.write(pc,indirect?[0xff,0x15,...le(IAT)]:call(pc,thunk));
    c.write(START,[0x43,0xeb,0xfe]);c.seed(pc);const id=c.arm(on);c.e.run(indirect?1:2);
    assert.equal(c.e.get_eip(),START);assert.equal(c.e.get_ebx(),0x40);
    if(on){const x=c.events()[0];assert(x);assert.equal(x[4],indirect?4:5);assert.equal(x[5],thunk);assert.equal(x[6],START);assert.equal(x[7],STACK-4);assert.equal(x[8],STACK);assert.equal(x[9],c.e.get_eax()>>>0);assert.equal(x[2],id);assert.deepEqual(x.slice(16,18),[3,50]);}
    else assert.equal(c.status()[0],0);
    assert.equal(c.status()[3],0);arms.push(c.state());
  }
  assert.deepEqual(...arms);checks++;rows.push({import:indirect?'inline':'desk',architectureEqual:true});
}
// Overflow remains explicit after records were read: first eight preserved,
// no overwrite, sequence counts all selected returns, no implicit drain.
{
  const c=make();install(c);c.write(START,[0xe9,...le(CALLER-START-5)]);c.seed();c.arm();
  c.e.run(29);const ev=c.events();assert.equal(ev.length,8);assert.equal(c.status()[1],10);assert.equal(c.status()[2],2);assert.equal(c.status()[3],4);
  assert.deepEqual(ev.map(x=>x[0]),[1,2,3,4,5,6,7,8]);assert.deepEqual(c.events(),ev);
  const epoch=c.status()[4];c.arm(0);assert.equal(c.status()[4],epoch+1);assert.equal(c.status()[0],0);c.e.run(30);assert.equal(c.status()[1],0);assert.equal(c.status()[2],0);checks++;
}
// Nonselected natural returns and a plain JMP to a selected address produce no event.
{
  const c=make();install(c);c.seed();c.arm(1,WAIT,WAIT+1);c.e.run(3);assert.equal(c.status()[0],0);
  c.write(CALLER,[0xe9,...le(START-CALLER-5)]);c.seed();c.arm();c.e.run(1);assert.equal(c.status()[0],0);checks++;
}
// Two live instances sharing one memory do not share event records. Replacement
// requires the host's distinct nonzero incarnation token; epoch is local.
{
  const a=make();install(a);a.seed();const idA=a.arm();a.e.run(2);const saved=a.events();
  const b=make();install(b);b.seed();assert.equal(b.status()[0],0);const idB=b.arm();b.e.run(2);
  assert.notEqual(idA,idB);assert.equal(b.events()[0][2],idB);assert.deepEqual(a.events(),saved);
  b.e.configure_committed_returns(0,START,WAIT,1);assert.equal(b.status()[3],8);
  b.arm();b.e.init_thread(0,b.e.get_image_base(),b.e.get_code_start(),b.e.get_code_end(),b.e.get_thunk_base(),b.e.get_thunk_end(),b.e.get_num_thunks(),0);
  assert.equal(b.status()[3],8,'reused thread invalidates previous epoch');
  b.arm();mem.set(fixture,b.e.get_staging());checkLoadPeEntry(b.e.load_pe(fixture.length));assert.equal(b.status()[3],8,'PE replacement invalidates previous epoch');checks++;
}
// Resident direct stack is the only supported N/D path: sparse stack fields
// invalidate rather than invoking a translation/fault/callback.
{
  const c=make();const sparse=0x90000000;assert(c.e.test_virtual_map_commit(sparse,4096));
  c.write(HELPER,[0xc3]);c.put(sparse,START);c.e.set_esp(sparse);c.e.set_eip(HELPER);c.arm();c.e.run(1);
  assert.equal(c.status()[0],1);assert.equal(c.status()[3],2);
  assert.deepEqual(c.events()[0].slice(16,18),[0,0]);checks++;
}
// Hot authored x86 loop: selected tier/chaining/compiled stream comparison.
// Uop v1 is deliberately unsupported; coverage MUST be invalidated in-place.
for(const tier of ['threaded','block','uop']) {
  const outputs=[];
  for(const on of [0,1]) {
    const c=make({uop:tier==='uop'?1:0,block:tier==='block'?1:0});
    const loop=0x490000,callee=0x491000,ret=loop+5;
    c.write(loop,[...call(loop,callee),0x49,0x75,0xf8,0xeb,0xfe]);
    c.write(callee,[0x40,0x43,0x45,0x46,0x47,0xc3]);
    c.seed(loop);c.e.set_ecx(1200);c.arm(on,ret,WAIT);
    const base=c.e.get_thread_alloc();
    const history=[];
    for(let i=0;i<80;i++) {
      if(i===30){
        if(tier==='block')assert(c.e.get_block_exec_runs()>0,'warm block tier before fresh records');
        if(tier==='uop')assert(c.e.uop_stats(4)>0,'warm uop tier before fresh coverage');
        c.arm(on,ret,WAIT);
      }
      c.e.run(50);history.push({state:c.state(),chain:String(c.e.get_chain_hits()),chainSlow:String(c.e.get_chain_slow()),patch:c.e.get_chain_patches(),block:c.e.get_block_exec_runs(),uop:Array.from({length:12},(_,k)=>c.e.uop_stats(k))});
    }
    const stream=sha(mem.subarray(base,c.e.get_thread_alloc()));
    if(on){
      if(tier==='uop')assert(c.status()[3]&1,'compiled execution must invalidate unsupported coverage');
      else {
        assert.equal(c.status()[3]&~4,0);assert.equal(c.events().length,8);
        for(const x of c.events()){
          const calls=x[9]-0x10;assert(calls>100,'records must be from the warmed run');
          assert.equal(x[5],callee);assert.equal(x[6],ret);assert.equal(x[8],STACK);
          assert.equal(x[10],1201-calls);assert.equal(x[12],0x40+calls);
          assert.equal(x[13],0x50+calls);assert.equal(x[14],0x88123400+calls);assert.equal(x[15],2+calls);
        }
      }
    }
    else {assert.equal(c.status()[0],0);assert.equal(c.status()[3],0);}
    if(tier==='block')assert(c.e.get_block_exec_runs()>0,'must actually select block executor');
    if(tier==='uop')assert(c.e.uop_stats(4)>0,'must actually execute compiled programs');
    outputs.push({history,stream,uopCode:sha(mem.subarray(c.e.uop_layout(0),c.e.uop_layout(0)+c.e.uop_layout(1)))});
  }
  assert.deepEqual(outputs[0],outputs[1],tier+' observer must preserve architecture, selected tiers, chains and compiled stream');checks++;rows.push({tier,slices:80,architectureTierChainAndStreamEqual:true});
}
// Branch chains actually fire independently of CALL/RET and uop trace choices.
{
  const outputs=[];
  for(const on of [0,1]){
    const c=make();c.write(CALLER,[0x40,0xeb,0]);c.write(CALLER+3,[0x43,0xeb,0xfa]);
    c.seed();c.arm(on);c.e.run(100);assert(c.e.get_chain_hits()>0n);
    assert.equal(c.status()[0],0);outputs.push({state:c.state(),hits:c.e.get_chain_hits(),slow:c.e.get_chain_slow()});
  }
  assert.deepEqual(...outputs);checks++;
}
console.log(JSON.stringify({pass:true,checks,rows,moduleSha256:sha(bytes),authoredPESha256:sha(fixture),uopCoverage:'unsupported, invalidates',executedStepMs:null}));
