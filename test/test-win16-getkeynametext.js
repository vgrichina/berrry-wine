'use strict';
// Public imported NE KEYBOARD.133; no test-only WASM exports or API replacements.
// Win16 Pascal LONG, far LPSTR, WORD maximum text length, int/AX return.
// Windows3.1 SDK vol2 pp389-390: cbMaxKey EXCLUDES NUL, bits16..23/24/25.
// https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28916-0492_Programmers_Reference_Volume_2_199204.pdf
// Zero limit/null selector no-write and unknown-scan ? are explicit runtime
// policies, not measured historical Windows errors. No host layout is queried.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
const names=[
 [0x002c0000,'Z'], // Original WinRoids Options: LONG scan, SS:local, WORD 20.
 [0x001e0000,'A'],[0x00020000,'1'],[0x00390000,'Space'],
 [0x000e0000,'Backspace'],[0x00460000,'Scroll Lock'],
 [0x003b0000,'F1'],[0x00440000,'F10'],[0x00570000,'F11'],[0x00580000,'F12'],
 [0x00480000,'Num 8'],[0x01480000,'Up'],[0x004b0000,'Num 4'],[0x014b0000,'Left'],
 [0x00470000,'Num 7'],[0x01470000,'Home'],[0x00530000,'Num .'],[0x01530000,'Delete'],
 [0x001d0000,'Ctrl'],[0x011d0000,'Ctrl'],[0x021d0000,'Ctrl'],[0x031d0000,'Ctrl'],
 [0x002a0000,'Shift'],[0x00360000,'Shift'],[0x02360000,'Shift'],
 [0x00380000,'Alt'],[0x01380000,'Alt'],[0x03380000,'Alt'],
 [0x03480000,'Up'],[0xc32cffff,'Z'],[0x002d0000,'X'],
 // The existing fixed-layout renderer uses '?' for unknown scans. This pins
 // emulator policy, not an undocumented Windows historical error contract.
 [0x00000000,'?'],[0x00ff0000,'?'],
];
function image(ordinal=133){
 const {b}=modalImage();b.fill(0,0x200);b.writeUInt16LE(1,0x9e);b[0x130]=8;b.write('KEYBOARD',0x131);
 const c=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const snapshot=off=>{
  for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(off+r*4);}
  emit(0x9c,0x58,0xa3);word(off+32);
  for(const [op,d] of [[0xd8,34],[0xc0,36],[0xd0,38],[0xc8,40]]){emit(0x8c,op,0xa3);word(off+d);}
 };
 emit(0x1e,0x07,0x31,0xc0,0xf9);
 for(const [r,v] of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],
  [5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
 snapshot(0x100);emit(0x66,0xb8);word(0xcafe);word(0xa55a);
 // Left-to-right Pascal: LONG high/low, far selector/offset, WORD size.
 for(const off of [0x82,0x80,0x86,0x84,0x88]){emit(0xff,0x36);word(off);}
 emit(0x9a);const at=c.length;word(0xffff);word(0);
 snapshot(0x140);emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 b.set(c,0x200);b.writeUInt16LE(1,0x1200);b.set([3,1,at&255,at>>>8,1,0,ordinal&255,ordinal>>>8],0x1202);
 return b;
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const mod=await WebAssembly.compile(wasm),{exports:e,memory}=await bootRenderHarness({prebuiltModule:mod,fonts:'none'});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),sp=e.get_esp(),cs=e.get_sreg_cs(),ds=e.win16_sreg(3),ss=e.get_sreg_ss();
 const get=(base,o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(base+o+i)));
 const put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
 let calls=0;
 function check(lp,name,size,stack=false,nullptr=false){
  const off=stack?0x480a:0x200,sel=nullptr?0:stack?ss:ds;
  const out=stack?e.win16_far_to_guest(ss,0):data;
  for(let i=-8;i<48;i++)e.guest_write8(out+off+i,0xa5);
  put(0x7e,0xbeef);put(0x80,lp);put(0x82,lp>>>16);put(0x84,nullptr?0:off);put(0x86,sel);put(0x88,size);put(0x8a,0xface);put(0xf0,0);
  const args=get(data,0x7e,14);
  e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code);e.clear_yield();
  const label=`GetKeyNameText(${(lp>>>0).toString(16)},${size},${stack?'SS':'DS'},${nullptr?'null':'buffer'})`;
  for(let i=0;i<5&&get(data,0xf0,2).readUInt16LE()!==0x600d;i++)e.run(1000);
  assert.equal(get(data,0xf0,2).readUInt16LE(),0x600d,label+' far continuation');
  const pre=get(data,0x100,42),post=get(data,0x140,42);
  const expected=nullptr||!size?'':name.slice(0,size);
  assert.equal(post.readUInt32LE(),expected.length,label+' AX result');
  for(const r of [1,2,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),label+' register '+r);
  assert.equal(post.readUInt16LE(32)&0xcd5,pre.readUInt16LE(32)&0xcd5,label+' flags');
  assert.deepEqual(post.subarray(34),pre.subarray(34),label+' DS/ES/SS/CS');
  assert.deepEqual(get(data,0x7e,14),args,label+' input/guards');
  const expectedBytes=Buffer.alloc(56,0xa5);if(!nullptr&&size){expectedBytes.write(expected,8,'ascii');expectedBytes[8+expected.length]=0;}
  assert.deepEqual(get(out,off-8,56),expectedBytes,label+' bounded text/NUL/guards');calls++;
 }
 check(0x002c0000,'Z',20,true); // Exact first Options call, before matrix.
 for(const [lp,name] of names)for(const size of [0,1,2,4,name.length,name.length+1,20,0xffff])check(lp,name,size);
 check(0x002c0000,'Z',20,true);check(0x00390000,'Space',20,true);
 check(0x002c0000,'Z',20,false,true);check(0x002c0000,'Z',0,false,true);
 const unknown=image(0x7fff);new Uint8Array(memory.buffer).set(unknown,e.get_staging());assert(e.load_ne(unknown.length));
 assert.throws(()=>e.run(1000),WebAssembly.RuntimeError,'unknown keyboard ordinal stays fail-fast');
 console.log(`PASS ${calls} public NE KEYBOARD.133 calls: literal layout names/flags, original Options SS form, unsigned WORD text limit, truncation/NUL/no-write/null/unknown policy, registers/selectors/flags/Pascal stack`);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={image,main};
