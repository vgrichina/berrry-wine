'use strict';
// Production timer functions; only host/MSG/queue/MM seams are substituted.
// A +5000ms clock step models time spent between normal message retrievals.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sourceFunction}=require('./wat-source-function');
const {compile}=require('../tools/watx');
const source=fs.readFileSync(path.join(__dirname,'../src/09a-handlers.wat'),'utf8');
function fixture(text=source){
 const funcs=['timer_check_due','timer_check_due_filtered','timer_consume_due_tick','shared_post_queue_matches','message_hwnd_matches'].map(n=>sourceFunction(text,n)).join('\n');
 const sigs=[['host_get_ticks',0,1],['lock_wnd_acquire',0,0],['lock_wnd_release',0,0],['gs32',2,0],['gl32',1,1],['msg_store_input_tail',4,0],['post_queue_push_flags_observed',6,1],['mm_timer_thread_owned',0,1],['mm_timer_due_slot',0,1],['mm_timer_consume_slot',1,0]];
 const wat=`(func $wnd_is_child (param i32 i32) (result i32) (unreachable))
 (memory 1 1 shared)(export "memory" (memory 0))
 ${sigs.map(([n,p,r])=>`(import "s" "${n}" (func $${n} ${p?`(param ${Array(p).fill('i32').join(' ')})`:''} ${r?'(result i32)':''}))`).join('\n')}
 (global $TIMER_TABLE i32 (i32.const 4096))(global $TIMER_SHARED i32 (i32.const 8192))
 (global $TIMER_MAX i32 (i32.const 16))(global $TIMER_ENTRY_SIZE i32 (i32.const 20))
 (global $tick_count (mut i32) (i32.const 0))(global $current_thread_id (mut i32) (i32.const 1))
 ${funcs}(export "poll" (func $timer_check_due))(export "thread" (global $current_thread_id))`;
 const c=compile(wat,new Map(),{mode:'production'});assert.ok(c.success,c.error);
 let e,clock=207674859,depth=0;const queue=[];
 const read=p=>new DataView(e.memory.buffer).getUint32(p,true),write=(p,v)=>new DataView(e.memory.buffer).setUint32(p,v,true);
 e=new WebAssembly.Instance(new WebAssembly.Module(c.wasmBinary),{s:{host_get_ticks:()=>clock,
 lock_wnd_acquire:()=>assert.equal(depth++,0),lock_wnd_release:()=>assert.equal(--depth,0),gs32:write,gl32:read,
 msg_store_input_tail:p=>write(p+16,clock),post_queue_push_flags_observed:(...a)=>{assert.equal(depth,0);assert.deepEqual(a.slice(4),[0,1]);queue.push(a.slice(0,4));return 1;},
 mm_timer_thread_owned:()=>1,mm_timer_due_slot:()=>0,mm_timer_consume_slot:()=>assert.fail('unexpected MM timer')}}).exports;
 return {e,queue,read,write,clock:v=>{clock=v>>>0;},advance:v=>{clock=(clock+v)>>>0;},
 row:(i,row,tid=1)=>{row.forEach((v,j)=>write(4096+i*20+j*4,v));write(8208+i*4,tid);},
 last:i=>read(4108+i*20),poll:(c=1)=>{const ok=e.poll(1024,c);assert.equal(depth,0);return ok?[read(1024),read(1032),read(1036)]:null;}};
}
function seed(f){[[0,0x1001,50,207674631,0xc8f4b0],[0x10001,1,200,98827500,0],[0x10001,2,100,111032639,0]].forEach((r,i)=>f.row(i,r));}
function run(){
 for(const consume of [1,2]){
  const f=fixture();seed(f);const seen=[];
  for(let n=0;n<64;n++){
   const before=[0,1,2].map(i=>f.last(i));const p=f.poll(0);
   assert.deepEqual(f.poll(0),p,'repeated readiness selection stable');
   assert.deepEqual([0,1,2].map(i=>f.last(i)),before,'readiness consumes no periods');
   assert.equal(f.queue.length,consume===2?n:0,'readiness does not enqueue');
   assert.deepEqual(f.poll(consume),p);seen.push(p[1]);f.advance(5000);
  }
  for(const id of [0x1001,1,2])assert.ok(seen.filter(x=>x===id).length>=20,'every competing timer progresses');
  assert.equal(f.queue.length,consume===2?64:0);
 }
 // Peer on another thread must remain untouched, even when most overdue.
 const f=fixture();f.clock(1150);f.row(0,[0,2,50,0,9],2);f.row(1,[0x10001,4,100,1000,0]);
 assert.deepEqual(f.poll(),[0x10001,4,0]);assert.equal(f.last(0),0);assert.equal(f.last(1),1100);assert.equal(f.poll(),null);
 f.e.thread.value=2;assert.deepEqual(f.poll(),[0,2,9]);assert.equal(f.last(0),1150);
 // Unsigned wrap, stable ties, missed periods coalesce and phase is retained.
 const w=fixture();w.clock(0x150);for(let i=0;i<2;i++)w.row(i,[0,2+i,100,0xfffffff0,0]);
 assert.equal(w.poll()[1],2);assert.equal(w.last(0),284);assert.equal(w.poll()[1],3);assert.equal(w.last(1),284);assert.equal(w.poll(),null);
 w.clock(383);assert.equal(w.poll(),null);w.clock(384);assert.equal(w.poll()[1],2);
 console.log('PASS USER timer starvation: advancing-clock Miles/window progress, readiness, queue generation, ownership, phase, wrap, coalescing');
}
if(require.main===module)run();module.exports={fixture,seed,run};
