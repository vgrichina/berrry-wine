'use strict';
// Microsoft Windows 3.0 Programmer's Reference pp4-102/103, table4.6:
// far Pascal USER.195: HWND, LPSTR (in/out), int, int, WORD -> int/AX.
// Real imported NE calls and native controls; no replacement API/extra exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {modalImage} = require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness} = require('./render-helper');

function image(ordinal = 195) {
  const {b:base} = modalImage(), b=Buffer.alloc(0x2000); base.copy(b);
  b.fill(0, 0x200); b.writeUInt16LE(1, 0x9e);
  // A third, separate stack segment makes accidental DS-relative reads fail.
  b.writeUInt16LE(3,0x9a); b.writeUInt16LE(3,0x9c);
  for(const [o,v] of [[0xd0,0x1c0],[0xd2,0x400],[0xd4,1],[0xd6,0x1000]])b.writeUInt16LE(v,o);
  const c = [], relocs = [], emit = (...v) => c.push(...v);
  const word = v => emit(v & 255, v >>> 8 & 255);
  const push = v => {emit(0x68); word(v);};
  const mempush = o => {emit(0xff, 0x36); word(o);};
  const store = o => {emit(0xa3); word(o);};
  const api = n => {emit(0x9a); relocs.push({at:c.length, n}); word(0xffff); word(0);};
  const ptr = o => {emit(0x1e); push(o);};
  const create = (klass, style, parent, id, result) => {
    ptr(klass); ptr(0x320); push(style >>> 16); push(style);
    for (const v of [5, 5, 180, 120]) push(v);
    if (parent) mempush(parent); else push(0);
    push(id); push(0); push(0); push(0); api(41); store(result);
  };
  create(0x300, 0x80000000, 0, 0, 0x20);
  create(0x310, 0x50000303, 0x20, 100, 0x22);
  create(0x300, 0x50000000, 0x20, 201, 0x24);
  create(0x330, 0x50000003, 0x20, 202, 0x26);
  create(0x330, 0x5000000b, 0x20, 203, 0x28);
  emit(0xc7,6); word(0xf2); word(0x600d); emit(0xeb,0xfe);
  while (c.length < 0x400) emit(0x90);
  const snapshot = off => {
    for (let r=0;r<8;r++) {emit(0x66,0x89,6|r<<3); word(off+r*4);}
    emit(0x9c,0x58,0xa3); word(off+32);
    for (const [op,d] of [[0xd8,34],[0xc0,36],[0xd0,38],[0xc8,40]]) {
      emit(0x8c,op,0xa3); word(off+d);
    }
  };
  for (const [entry,n] of [[0x400,ordinal],[0x500,100],[0x600,99]]) {
    while(c.length<entry)emit(0x90);
    assert.equal(c.length,entry);
    emit(0x1e,0x07,0x31,0xc0,0xf9);
    for (const [r,v] of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],
      [3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]) {
      emit(0x66,0xb8+r); word(v); word(v>>>16);
    }
    snapshot(0x100); emit(0x66,0xb8); word(0xcafe); word(0xa55a);
    // HWND, selector then offset, control ID; list APIs add label/attributes.
    for (const o of n===99 ? [0x80,0x84,0x82,0x86] : [0x80,0x84,0x82,0x86,0x88,0x8a]) mempush(o);
    api(n); snapshot(0x140);
    emit(0xc7,6); word(0xf0); word(0x600d); emit(0xeb,0xfe);
  }
  b.set(c,0x200); b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach(({at,n},i) => b.set([3,1,at&255,at>>>8,1,0,n&255,n>>>8],0x1202+i*8));
  b.write('STATIC\0',0x1b00); b.write('COMBOBOX\0',0x1b10); b.write('seed\0',0x1b20);b.write('LISTBOX\0',0x1b30);
  return b;
}

async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm')) {
  const h = await bootRenderHarness({prebuiltModule:await WebAssembly.compile(wasm),fonts:'none'});
  const {exports:e,memory,hostCtx:{vfs:v}} = h;
  const b=image(); new Uint8Array(memory.buffer).set(b,e.get_staging()); assert(e.load_ne(b.length));
  const code=e.win16_seg_base_of(1), data=e.win16_seg_base_of(3), sp=e.get_esp();
  const cs=e.get_sreg_cs(), ds=e.win16_sreg(3), ss=e.get_sreg_ss();
  assert.notEqual(ss,ds,'independent stack/data selectors');
  const get=(base,o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(base+o+i)));
  const put=(o,n)=>{e.guest_write8(data+o,n&255);e.guest_write8(data+o+1,n>>>8&255);};
  const read=g=>{let s='';for(let i=0;i<300;i++){const n=e.guest_read8(g+i);if(!n)return s;s+=String.fromCharCode(n);}throw Error('unterminated');};
  const write=(g,s)=>{for(let i=0;i<=s.length;i++)e.guest_write8(g+i,i<s.length?s.charCodeAt(i):0);};
  const text=s=>{const g=e.guest_alloc(s.length+1);write(g,s);return g;};
  const resume=off=>{e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+off);e.clear_yield();};
  const until=off=>{for(let i=0;i<5&&get(data,off,2).readUInt16LE()!==0x600d;i++)e.run(2000);assert.equal(get(data,off,2).readUInt16LE(),0x600d,'far continuation');};
  until(0xf2);
  const roots=[];for(let slot=e.wnd_next_child_slot(0,0);slot>=0;slot=e.wnd_next_child_slot(0,slot+1))roots.push(e.wnd_slot_hwnd(slot));
  const parent=roots.find(p=>e.wnd_next_child_slot(p,0)>=0); assert(parent);
  const children=[];for(let slot=e.wnd_next_child_slot(parent,0);slot>=0;slot=e.wnd_next_child_slot(parent,slot+1))children.push(e.wnd_slot_hwnd(slot));
  const combo=children.find(c=>e.ctrl_get_id(c)===100), label=children.find(c=>e.ctrl_get_id(c)===201); assert(combo&&label);
  const msg=(c,m,w=0,l=0)=>e.send_message(c,m,w,l), out=e.guest_alloc(300);
  const rows=()=>Array.from({length:msg(combo,0x146)},(_,i)=>{msg(combo,0x148,i,out);return read(out);});
  const labelText=()=>{msg(label,0xd,300,out);return read(out);};
  for(const p of ['c:\\dir195','c:\\dir195\\subdir','d:\\other'])v.dirs.add(p);
  for(const [name,attrs] of [['zulu.txt',0x20],['alpha.txt',0x80],['readonly.txt',1],['hidden.txt',2],['system.txt',4],['other.bin',0x80]])
    v.files.set('c:\\dir195\\'+name,{data:new Uint8Array([65]),attrs});
  v.driveTypes=new Map([['z',3],['a',2]]);
  let calls=0;
  function call(spec,flags=0,{stack=false,id=100,staticID=201,ok=true,changed=spec,nullptr=false,selector,entry=0x400}={}) {
    const base=stack?e.win16_far_to_guest(ss,0):data,off=0x600;
    for(let i=-8;i<280;i++)e.guest_write8(base+off+i,0xa5);
    write(base+off,spec);const before=get(base,off-8,288);
    put(0x7e,0xbeef);put(0x80,get(data,0x20,2).readUInt16LE());put(0x82,off);
    put(0x84,selector===undefined?(nullptr?0:stack?ss:ds):selector);put(0x86,id);put(0x88,staticID);put(0x8a,flags);put(0x8c,0xface);put(0xf0,0);
    const args=get(data,0x7e,16),guardAt=sp-64,guard=Buffer.alloc(32,0x69);
    for(let i=0;i<guard.length;i++)e.guest_write8(guardAt+i,guard[i]);
    resume(entry);until(0xf0);
    const pre=get(data,0x100,42),post=get(data,0x140,42);
    assert.equal(post.readUInt32LE(),ok?1:0,'AX result '+spec);
    for(const r of [1,2,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),'register '+r);
    assert.deepEqual(post.subarray(34),pre.subarray(34),'DS/ES/SS/CS');
    assert.equal(post.readUInt16LE(32)&0xcd5,pre.readUInt16LE(32)&0xcd5,'flags');
    assert.deepEqual(get(data,0x7e,16),args,'args and guards');
    assert.deepEqual(get(guardAt,0,32),guard,'stack lower guard');
    const expected=Buffer.from(before);if(!nullptr&&ok){expected.write(changed,8,'latin1');expected[8+changed.length]=0;}
    assert.deepEqual(get(base,off-8,288),expected,'path output and guards');
    assert.equal(v.findHandles.size,0,'directory scans closed');calls++;
  }
  msg(combo,0x143,0,text('stale'));msg(combo,0x14e,0);
  call('c:\\dir195\\*.txt',0,{stack:true,changed:'*.txt'});
  assert.deepEqual(rows(),['alpha.txt','zulu.txt']);assert.equal(v.getCurrentDirectory(),'c:\\dir195');
  assert.equal(labelText().toLowerCase(),'c:\\dir195');
  assert.equal(msg(combo,0x147),-1,'reset combo selection');
  assert.equal(msg(e.combobox_get_lb_hwnd(combo),0x188),-1,'reset list selection');
  assert.equal(msg(combo,0x14e,1),1);assert.equal(msg(combo,0x147),1);
  msg(combo,0xd,300,out);assert.equal(read(out),'zulu.txt','populated row can be selected');
  for(const [flags,expected] of [[0,['alpha.txt','zulu.txt']],[1,['alpha.txt','readonly.txt','zulu.txt']],
    [0x8001,['readonly.txt']],[0x8002,['hidden.txt']],[0x8004,['system.txt']],[0x8020,['zulu.txt']]]) {
    call('*.txt',flags);assert.deepEqual(rows(),expected);
  }
  call('*.*',0x8010);assert.deepEqual(rows(),['[..]','[subdir]']);
  call('missing.*',0xc000);assert.deepEqual(rows(),['[-a-]','[-c-]','[-d-]','[-z-]']);
  call('missing.*');assert.deepEqual(rows(),[],'valid empty listing succeeds');
  call('A????.TXT');assert.deepEqual(rows(),['alpha.txt'],'question-mark and case-insensitive filter');
  call('?'.repeat(259));assert.deepEqual(rows(),[],'259-byte wildcard accepted');
  call('',0,{changed:'*.*'});assert(rows().includes('alpha.txt')); // Current directory.
  call('c:\\dir195',0,{changed:'*.*'});assert(rows().includes('other.bin'));
  call('c:\\dir195\\',0,{changed:'*.*'});assert(rows().includes('alpha.txt'));
  call('subdir\\*.*',0,{changed:'*.*'});assert.equal(v.getCurrentDirectory(),'c:\\dir195\\subdir');
  call('..\\*.txt',0,{changed:'*.txt'});assert.equal(v.getCurrentDirectory(),'c:\\dir195');
  const retained=rows(),caption=labelText();
  call('d:\\other\\*.*',0,{id:0,staticID:0,changed:'*.*'});
  assert.deepEqual(rows(),retained);assert.equal(labelText(),caption);assert.equal(v.getCurrentDirectory(),'d:\\other');
  call('c:\\dir195\\*.txt',0,{id:0,changed:'*.txt'});assert.equal(labelText().toLowerCase(),'c:\\dir195');
  for(const [spec,flags] of [['c:\\no-such-dir\\*.txt',0],['c:\\dir195\\plain.txt',0],['*.txt',0x100],['*.txt',8]]) {
    const prior=rows(),cwd=v.getCurrentDirectory(),labelBefore=labelText();call(spec,flags,{ok:false});
    assert.deepEqual(rows(),prior);assert.equal(v.getCurrentDirectory(),cwd);assert.equal(labelText(),labelBefore);
  }
  call('*.txt',0,{nullptr:true,ok:false});
  call('*.txt',0,{selector:0xffff,ok:false});
  for(const options of [{id:999},{staticID:999},{id:201}])call('*.txt',0,{...options,ok:false});
  call('?'.repeat(260),0,{ok:false});
  // USER.100 shares directory/path mutation while retaining its drive policy
  // and Pascal ABI (Windows 3.0 SDK DlgDirList).
  const list=children.find(c=>e.ctrl_get_id(c)===202);assert(list);
  call('c:\\dir195\\*.*',0xc000,{id:202,staticID:0,entry:0x500,changed:'*.*'});
  const legacyRows=Array.from({length:msg(list,0x18b)},(_,i)=>{msg(list,0x189,i,out);return read(out);});
  // The legacy adapter uses Win16 GetDriveType, not CB_DIR's logical mask.
  assert.deepEqual(legacyRows,['[-a-]','[-c-]','[-z-]']);
  // USER.99, SDK 4-103: actual native selection, far caller output, Pascal
  // cleanup and all unaffected registers/selectors/flags. No selection must
  // preserve a typed filename, which the SimCity Save dialog relies on.
  let selects=0;
  function select(index,expected,result,{stack=false,id=202,offset=0x600,selector}={}) {
    const base=stack?e.win16_far_to_guest(ss,0):data;
    for(let i=-8;i<280;i++)e.guest_write8(base+offset+i,0xa5);
    write(base+offset,'typed.cty');const before=get(base,offset-8,288);
    put(0x80,get(data,0x20,2).readUInt16LE());put(0x82,offset);
    put(0x84,selector===undefined?(stack?ss:ds):selector);put(0x86,id);put(0xf0,0);
    const args=get(data,0x7e,16),guardAt=sp-64,guard=Buffer.alloc(32,0x69);
    for(let i=0;i<guard.length;i++)e.guest_write8(guardAt+i,guard[i]);
    msg(list,0x186,index);resume(0x600);until(0xf0);
    const pre=get(data,0x100,42),post=get(data,0x140,42);
    assert.equal(post.readUInt32LE(),result,'selection result');
    for(const r of [1,2,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),'select register '+r);
    assert.deepEqual(post.subarray(34),pre.subarray(34),'select selectors');
    assert.equal(post.readUInt16LE(32)&0xcd5,pre.readUInt16LE(32)&0xcd5,'select flags');
    assert.deepEqual(get(data,0x7e,16),args,'select args');
    assert.deepEqual(get(guardAt,0,32),guard,'select stack guard');
    const after=Buffer.from(before);if(expected!==null){after.write(expected,8,'latin1');after[8+expected.length]=0;}
    assert.deepEqual(get(base,offset-8,288),after,'selected string and guards');selects++;
  }
  msg(list,0x184);
  for(const s of ['RIVER.CTY','[town]','[..]','[-c-]',''])msg(list,0x180,0,text(s));
  const at=s=>Array.from({length:msg(list,0x18b)},(_,i)=>{msg(list,0x189,i,out);return read(out);}).indexOf(s);
  select(-1,null,0);
  select(at('RIVER.CTY'),'RIVER.CTY',0);
  select(at('[town]'),'town\\',1,{stack:true});
  select(at('[..]'),'..\\',1);
  select(at('[-c-]'),'c:',1);
  select(at(''),'',0);
  select(at('RIVER.CTY'),null,0,{id:999});
  select(at('RIVER.CTY'),null,0,{id:100}); // a combo is not a listbox
  select(at('RIVER.CTY'),null,0,{selector:0});
  select(at('RIVER.CTY'),null,0,{selector:0xfff7});
  select(at('RIVER.CTY'),null,0,{selector:cs}); // code segment is not output
  // Exact end-of-selector result fits; a one-byte-short span is untouched.
  const limit=e.win16_seg_limit(ds>>>3);
  select(at('[-c-]'),'c:',1,{offset:limit-3});
  select(at('[-c-]'),null,0,{offset:limit-2});
  const listProc=e.wnd_get_proc_export(list);e.wnd_table_set(list,0x000f0123);
  assert.throws(()=>select(0,null,0),WebAssembly.RuntimeError,'selected guest subclass requires a continuation');
  e.wnd_table_set(list,listProc);
  assert.throws(()=>select(0,null,0,{id:203}),WebAssembly.RuntimeError,'multiple selection is unsupported');
  assert.throws(()=>call('*.txt',0x2000),WebAssembly.RuntimeError,'posted mode stays fail-fast');
  // Unsupported guest procedures must trap, never receive fake posted calls.
  const proc=e.wnd_get_proc_export(combo);e.wnd_table_set(combo,0x000f0123);
  assert.throws(()=>call('*.txt'),WebAssembly.RuntimeError,'guest subclass is unsupported');
  e.wnd_table_set(combo,proc);
  console.log(`PASS ${calls} imported directory calls plus ${selects} USER.99 selections: files/directories/drives/no selection, far output bounds, registers/selectors/flags/stack guards`);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
