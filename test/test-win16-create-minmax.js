'use strict';
// An authored NE window initializes its text-cell dimensions during
// WM_GETMINMAXINFO, then consumes them during WM_CREATE. No original game
// code, private callback invocation or task-specific address is involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness} = require('./render-helper');

function image(manual = false, nested = false, ex = false) {
  const {b} = modalImage(); b.fill(0,0x200,0x1800);
  const c=[], rel=[], labels={}, refs=[];
  const emit=(...a)=>c.push(...a), word=n=>emit(n&255,n>>>8&255);
  const push=n=>{emit(0x68);word(n);};
  const store=(o,n)=>{emit(0xc7,6);word(o);word(n);};
  const axstore=o=>{emit(0xa3);word(o);};
  const ptr=o=>{emit(0x1e);push(o);};
  const api=(n,m=1)=>{emit(0x9a);rel.push({at:c.length,n,m});word(0xffff);word(0);};
  const label=n=>{labels[n]=c.length;};
  const jump=(op,n)=>{emit(0x0f,op);refs.push({at:c.length,n,relative:true});word(0);};
  store(0x102,0);refs.push({at:c.length-2,n:'proc'});
  emit(0x8c,0x0e,4,1,0x8c,0x1e,0x18,1);store(0x116,0x180);
  ptr(0x100);api(57);axstore(2);
  store(0x300,0xcafe);store(0x304,0xbeef);
  const create=(inner=false)=>{
    if(ex){push(0);push(0x100);}
    ptr(0x180);ptr(0x180);push(0x00cf);push(0);
    for(const n of [10,10,160,100,0,0,0])push(n);
    ptr(inner?0x304:0x300);api(ex?452:41);
  };
  // Keep the initial stack and preserved registers around a real creation.
  emit(0x8b,0xc4);axstore(0x20);
  emit(0xbb,0x57,0x13,0xbe,0x68,0x24,0xbf,0x79,0x35);
  create();axstore(0);
  if(manual) {
    // Control: an explicit public SendMessage after creation reaches the same
    // procedure and metric bridge even when creation omitted the notification.
    emit(0xff,0x36,0,0);push(0x24);push(0);ptr(0x240);api(111);
    emit(0xb8,0x40,1,0x99,0xf7,0x3e,0x44,0);axstore(0x46);
  }
  emit(0x8b,0xc4);axstore(0x22);
  emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  label('proc');emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
  emit(0x83,0x7e,12,0x24);jump(0x85,'notMinmax');
  emit(0xff,6,0x10,0);
  // Read the caller-owned far MINMAXINFO16, including its fifth POINT.
  emit(0xc4,0x7e,6);
  if(nested==='minmax') {
    emit(0x83,0x3e,0x10,0,1);jump(0x85,'noNested');
    // The outer stack buffer must survive a complete nested creation and its
    // own notification. A shared scratch MINMAXINFO cannot pass this check.
    emit(0x26,0xc7,5,0xbe,0xba);
    create(true);axstore(0x4c);
    emit(0x26,0x8b,5);axstore(0x50);
    label('noNested');
  }
  for(const [off,dst] of [[4,0x30],[6,0x32],[12,0x34],[14,0x36],[16,0x38],[18,0x3a]]) {
    emit(0x26,0x8b,0x45,off);axstore(dst);
  }
  // Real USER.GetDC -> GDI.GetTextMetrics into a 31-byte buffer.
  emit(0xff,0x76,14);api(66);axstore(0x40);
  emit(0x50);ptr(0x200);api(93,3);axstore(0x42);
  emit(0xa1,0x0c,2);axstore(0x44);
  emit(0xff,0x76,14,0xff,0x36,0x40,0);api(68);
  label('notMinmax');emit(0x81,0x7e,12,0x81,0);jump(0x85,'notNcCreate');
  if(nested==='create'){emit(0x83,0x3e,0x12,0,0);jump(0x85,'notNcCreate');}
  // Copy the actual packed structure through its far pointer, before USER
  // returns. No host memory writes or fixture-private callback are used.
  const copyStruct=dst=>{
    emit(0x8b,0x46,6,0x0b,0x46,8);jump(0x84,'return');
    emit(0xc4,0x7e,6);
    for(let o=0;o<34;o+=2){emit(0x26,0x8b,0x45,o);axstore(dst+o);}
  };
  copyStruct(0xa4);
  label('notNcCreate');emit(0x83,0x7e,12,1);jump(0x85,'return');
  emit(0xff,6,0x12,0,0xa1,0x10,0);axstore(0x14);
  if(nested==='create'){
    emit(0x83,0x3e,0x12,0,1);jump(0x85,'noNestedCreate');
    create(true);axstore(0x4c);
    label('noNestedCreate');
  }
  copyStruct(0x80);
  // RMTOOLS' relevant contract: lpCreateParams is another far pointer. Read
  // the caller's payload and accumulate both values during nested creation.
  emit(0x26,0xc4,0x3d,0x26,0x8b,5,0x01,0x06,0x60,0);
  // A zero divisor reproduces the relevant lifecycle failure itself.
  if(!manual){emit(0xb8,0x40,1,0x99,0xf7,0x3e,0x44,0);axstore(0x46);}
  label('return');emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
  for(const r of refs){const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255;}
  assert(c.length<0x1000);b.set(c,0x200);b.write('MinmaxFixture\0',0x1980);
  // USER, KERNEL and GDI are imported normally by the NE loader.
  b.writeUInt16LE(3,0x9e);b.writeUInt16LE(12,0x114);b[0x13c]=3;b.write('GDI',0x13d);
  b.writeUInt16LE(rel.length,0x1200);
  rel.forEach(({at,n,m},i)=>{const o=0x1202+i*8;b[o]=3;b[o+1]=1;b.writeUInt16LE(at,o+2);b.writeUInt16LE(m,o+4);b.writeUInt16LE(n,o+6);});
  return b;
}
async function main() {
  const mod=await WebAssembly.compile(fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm'));
  for(const [manual,nested,ex] of [[true,false,false],[false,false,false],[false,'minmax',false],[false,'create',false],[false,'create',true]]) {
  const {exports:e,memory}=await bootRenderHarness({prebuiltModule:mod});
  const b=image(manual,nested,ex);new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const base=e.win16_seg_base(2),get=o=>e.guest_read8(base+o)|e.guest_read8(base+o+1)<<8;
  for(let n=0;n<100&&get(0x7e)!==0x600d;n++){e.clear_yield();e.run(10000);}
  assert.equal(get(0x7e),0x600d,'creation must return without divide-by-zero');
  assert.equal(get(0x10),1+Number(Boolean(nested))+Number(manual&&get(0x14)>0),'creation notifications plus explicit control send');
  assert.equal(get(0x12),1+Number(Boolean(nested)),'one synchronous WM_CREATE per window');
  if(!manual)assert.equal(get(0x14),1+Number(Boolean(nested)),'metrics initialization precedes WM_CREATE');
  if(nested){assert(get(0x4c)>0,'nested creation returns a handle');if(nested==='minmax')assert.equal(get(0x50),0xbabe,'outer MINMAXINFO16 survives nested creation');}
  assert.equal(get(0x60),nested?((0xcafe+0xbeef)&0xffff):0xcafe,'WM_CREATE dereferences the actual caller payload');
  const words=o=>Array.from({length:17},(_,i)=>get(o+2*i));
  assert.deepEqual(words(0x80),words(0xa4),'NCCREATE and CREATE carry the same packed caller structure');
  assert.deepEqual(words(0x80),[0x300,e.get_sreg_ds(),0,0,0,100,160,10,10,0,0xcf,0x180,e.get_sreg_ds(),0x180,e.get_sreg_ds(),ex?0x100:0,0],
    'CREATESTRUCT16 preserves far pointers, WORD fields and LONG style/exstyle');
  if(!manual){
  assert(get(0x30)>0&&get(0x32)>0,'default maximum size POINT16');
  assert(get(0x34)>0&&get(0x36)>0,'default minimum track size POINT16');
  assert(get(0x38)>=get(0x30)&&get(0x3a)>=get(0x32),'default maximum track size POINT16');
  }
  assert.equal(get(0x42),1,'GDI.93 succeeds through the actual Pascal bridge');
  assert(get(0x44)>0,'packed TEXTMETRIC16 cell width is initialized');
  assert.equal(get(0x46),Math.trunc(320/get(0x44)),'consumer divides by the returned metric');
  assert.equal(get(0x22),get(0x20),'creation balances the caller stack');
  for(const [o,v] of [[0x24,0x1357],[0x26,0x2468],[0x28,0x3579]])assert.equal(get(o),v,'preserved register '+o);
  console.log('PASS '+(ex?'CreateWindowEx ': 'CreateWindow ')+(manual?'explicit SendMessage control':nested?'nested '+nested+' creation':'synchronous creation'));
  }
  console.log('PASS real NE USER.CreateWindow/Ex: synchronous MINMAXINFO16 and CREATESTRUCT16, nested caller payloads, GDI metrics, Pascal stack and preserved registers');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
