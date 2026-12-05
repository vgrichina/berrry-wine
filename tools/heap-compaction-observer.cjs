'use strict';
// Opt-in compiler overlay for production allocator compatibility investigations.
// Host-only bookkeeping: no added mutable WAT state, memory writes or decisions.
const assert = require('node:assert/strict');
const IMPORT = 'compaction_observer';
function section(source, name, edit) {
 const start = source.indexOf('(func $' + name + ' ');
 assert(start >= 0, name);
 const next = source.indexOf('\n  (func ', start + 1);
 const end = next < 0 ? source.length : next;
 return source.slice(0,start) + edit(source.slice(start,end)) + source.slice(end);
}
function once(s, from, to) { assert.equal(s.split(from).length,2,from); return s.replace(from,to); }
function event(op, ...args) {
 assert(args.length <= 6);
 return '(call $hco_event (i32.const '+op+') '+[...args,...Array(6-args.length).fill('(i32.const 0)')].join(' ')+')';
}
const l = n => '(local.get $'+n+')', work = '(global.get $heap_compact_work)';
function transform(file, source) {
 if (file === '01-header.wat') return source+'\n(import "host" "'+IMPORT+'" (func $hco_event (param i32 i32 i32 i32 i32 i32 i32)))\n';
 if (file !== '09a0b-handlers-base-late.wat') return source;
 source = section(source,'heap_validate_exact_block_work', s => {
  s = once(s,'    (if (i32.or', '    '+event(3,l('guest_ptr'),l('limited'),work)+'\n    (if (i32.or');
  // Every explicit zero return is labelled independently; invalid loop exits
  // keep their original predicates and target, with an observation before it.
  let returns=0;
  s=s.replaceAll('(return (i32.const 0))',()=>event(10+(returns++),l('guest_ptr'),l('cur'),l('raw'),l('next'),l('rec'),work)+' (return (i32.const 0))');
  assert.equal(returns,4);
  let branches=0;
  s=s.replace(/\(br_if \$invalid ([^\n]+)\)/g,(_,cond)=>'(if '+cond+' (then '+event(20+(branches++),l('guest_ptr'),l('cur'),l('raw'),l('next'),l('rec'),work)+' (br $invalid)))');
  assert.equal(branches,8);
  return once(s,'(return (local.get $size))',event(4,l('guest_ptr'),l('size'),work)+' (return (local.get $size))');
 });
 source = section(source,'heap_compact_bins_valid',s=>{
  s=once(s,'        (local.set $count', '        '+event(5,l('i'),l('cur'),l('tail'),l('count'),l('size'),work)+'\n        (local.set $count');
  let n=0;s=s.replaceAll('(return (i32.const 0))',()=>event(30+(n++),l('i'),l('cur'),l('tail'),l('last'),l('count'),work)+' (return (i32.const 0))');assert.equal(n,4);return s;
 });
 source = section(source,'heap_compact_free_list_bounded',s=>{
  s=once(s,'    (global.set $heap_compact_work', '    '+event(1,l('budget'),'(global.get $eip)')+'\n    (global.set $heap_compact_work');
  s=once(s,'    (call $heap_bins_flush)', '    '+event(6,work)+'\n    (call $heap_bins_flush)');
  s=once(s,'      (local.set $count', '      '+event(7,l('cur'),l('count'),work)+'\n      (local.set $count');
  let n=0;s=s.replaceAll('(return (i32.const -1))',()=>event(40+(n++),l('cur'),l('count'),l('size'),work)+' '+event(2,'(i32.const -1)',work)+' (return (i32.const -1))');assert.equal(n,4);
  return once(s,'\n    (local.get $largest))', '    '+event(2,l('largest'),work)+'\n    (local.get $largest))');
 });
 return source;
}
const REASONS = {10:'invalid-payload-alignment',11:'no-arena',12:'header-visit-budget-exhausted',13:'unmapped-header',20:'past-allocated-end',21:'past-target',22:'malformed-header-tag',23:'undersized-header',24:'extent-overflow',25:'past-allocated-end-extent',26:'past-reserved-end',27:'interior-target',30:'bin-node-cap',31:'bin-exact-boundary-or-size',32:'bin-raw-size-or-tag',33:'bin-tail-mismatch',40:'bin-validation-refused',41:'ordinary-node-cap',42:'ordinary-exact-boundary-refused',43:'ordinary-free-tag'};
class CompactionObserver {
 constructor({maxRecords=256,emit=()=>{}}={}) { this.maxRecords=maxRecords;this.emit=emit;this.records=[];this.instances=[];this.failed=null;this.Native=WebAssembly.Instance; }
 instantiate(module,imports) {
  const state={id:this.instances.length,active:null};
  const host={...imports.host,[IMPORT]:(...a)=>{try{this.event(state,...a);}catch(e){this.failed=e.message;throw e;}}};
  const instance=new this.Native(module,{...imports,host});this.instances.push(state);return instance;
 }
 event(s,op,...v) {
  v=v.map(x=>x>>>0);
  if(op===1){assert(!s.active,'nested compaction');s.active={instance:s.id,budget:v[0],eip:v[1],binNodes:0,ordinaryNodes:0,validatedBlocks:0,failures:[],flushed:false};return;}
  const a=s.active;if(!a)return;
  if(op===3){a.validator={guest:v[0],limited:v[1],workBefore:v[2]};return;}
  if(op===4){a.validatedBlocks++;a.lastValidated={guest:v[0],bytes:v[1],workAfter:v[2]};return;}
  if(op===5){a.binNodes++;a.bin={index:v[0],header:v[1],tail:v[2],precedingNodes:v[3],expectedBytes:v[4],workBefore:v[5]};return;}
  if(op===6){a.flushed=true;a.workBeforeFlush=v[0];return;}
  if(op===7){a.ordinaryNodes++;a.ordinary={header:v[0],precedingNodes:v[1],workBefore:v[2]};return;}
  if(op===2){
   a.result=v[0]|0;a.workRemaining=v[1];a.headerVisits=a.budget?a.budget-v[1]:null;
   assert(this.records.length<this.maxRecords,'compaction record budget exhausted');
   this.records.push(a);s.active=null;this.emit(a);return;
  }
  assert(REASONS[op], 'unknown observer event');
  assert(a.failures.length<4,'bounded refusal chain');
  a.failures.push({branch:op,reason:REASONS[op],values:v});
 }
 report(){return{complete:!this.failed&&!this.instances.some(s=>s.active),error:this.failed,instances:this.instances.length,records:this.records.length};}
}
module.exports={transform,CompactionObserver,REASONS};
