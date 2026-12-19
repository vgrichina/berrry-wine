'use strict';
// Authored imported USER.451 far calls, guest Win98 keyboard/MDI compatibility.
// SDK3.0: Pascal HWND/far MSG -> BOOL; MSG16 is 18 bytes, SC lParam high word 1.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#translatemdisysaccel
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200);const c=[],refs=[],labels={},relocs=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const save=o=>{emit(0xa3);word(o);},store=(o,v)=>{emit(0xc7,6);word(o);word(v);};
 const mem=o=>{emit(0xff,0x36);word(o);},ptr=o=>{emit(0x1e);push(o);};
 const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 const label=n=>{labels[n]=c.length;},ref=n=>{refs.push({at:c.length,n});word(0);};
 const jne=n=>{emit(0x0f,0x85);const at=c.length;refs.push({at,n,relative:true});word(0);};
 emit(0x89,0x3e,0,0,0xb8);ref('window');save(0x82);emit(0x8c,0xc8);save(0x84);
 emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);ptr(0x80);api(57);save(2);
 function create(cls,parent,id,param){ptr(cls);push(0);push(0);push(parent?0x5000:0x10c0);push(0);
  push(0);push(0);push(160);push(100);parent?mem(parent):push(0);push(id);mem(0);
  param?ptr(param):(push(0),push(0));api(41);}
 create(0xc0,0,0,0);save(4);store(0xe0,0);store(0xe2,0x7000);create(0xd0,4,0x77,0xe0);save(6);
 create(0xc0,6,0x7000,0);save(8);create(0xc0,6,0x7001,0);save(10);create(0xc0,6,0x7002,0);save(12);
 create(0xd0,4,0x78,0xe0);save(14);store(0x7e,0x600d);emit(0xeb,0xfe);
 label('call');
 // Select the middle child with public DefFrameProc before every query.
 mem(4);mem(6);push(0x111);push(0x7001);push(0);push(0);api(445);
 const snapshot=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+r*4);}
  for(const [op,d] of [[0xd8,32],[0xc0,34],[0xd0,36],[0xc8,38]]){emit(0x8c,op);save(o+d);}};
 emit(0x1e,0x07);
 for(const [r,v] of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
 snapshot(0x200);emit(0x66,0xb8);word(0xcafe);word(0xa55a);
 // Left-to-right Pascal: HWND, selector, offset. Public loader relocation.
 mem(0x100);mem(0x104);mem(0x102);api(451);snapshot(0x240);
 // Observe real active child/focus and window lifetime after return.
 api(23);save(0x280);
 mem(10);api(47);save(0x282);store(0x7e,0x600d);emit(0xeb,0xfe);
 label('window');emit(0x55,0x8b,0xec,0x81,0x7e,12,0x12,1);jne('ordinary');
 emit(0xff,6,0x10,1);
 for(const [src,dst] of [[14,0x112],[12,0x114],[10,0x116],[6,0x118],[8,0x11a]]){emit(0x8b,0x46,src);save(dst);}
 emit(0x83,0x3e,0x1c,1,1);jne('notNested');store(0x11c,0);
 mem(6);ptr(0x160);api(451);save(0x11e);
 label('notNested');emit(0x83,0x3e,0x20,1,1);jne('returnCommand');
 emit(0x81,0x7e,10,0x60,0xf0);jne('next');mem(10);api(53);emit(0xe9);ref('returnCommandRelative');
 label('next');mem(6);push(0x224);mem(10);push(0);emit(0x33,0xc0,0x81,0x7e,10,0x50,0xf0);jne('direction');emit(0x40);
 label('direction');emit(0x50);api(111);
 label('returnCommand');label('returnCommandRelative');emit(0xb8,0xef,0xbe,0xba,0xad,0xde,0xc9,0xca,10,0);
 label('ordinary');emit(0xb8,1,0,0x33,0xd2,0xc9,0xca,10,0);
 for(const r of refs){let v=labels[r.n];if(r.relative||r.n==='returnCommandRelative')v-=r.at+2;c[r.at]=v&255;c[r.at+1]=v>>>8&255;}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('MDIAccelTest\0',0x18c0);b.write('MDICLIENT\0',0x18d0);return {b,labels};
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const {exports:e,memory,renderer,hostCtx}=await bootRenderHarness({prebuiltModule:await WebAssembly.compile(wasm),fonts:'none'});
 try{
 const {b,labels}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const data=e.win16_seg_base_of(3),code=e.win16_seg_base_of(1),cs=e.get_sreg_cs(),ds=e.win16_sreg(3),ss=e.get_sreg_ss();
 const get=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i))),w=o=>get(data+o,2).readUInt16LE();
 const put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);};
 const run=()=>{for(let i=0;i<100&&w(0x7e)!==0x600d;i++){e.clear_yield();try{e.run(500);}catch(error){console.error('Win16 trap module='+e.win16_last_module()+' ordinal='+e.win16_last_ordinal());throw error;}}assert.equal(w(0x7e),0x600d,'far continuation');};
 run();const sp=e.get_esp();for(const o of [4,6,8,10,12])assert(w(o),'real HWND '+o);
 let calls=0;
 function check(row,stack=false){
  const off=stack?0x480b:0x141,sel=stack?ss:ds,p=e.win16_far_to_guest(sel,off);
  const msg=Buffer.alloc(18);msg.writeUInt16LE(w(10),0);msg.writeUInt16LE(row.msg??0x100,2);msg.writeUInt16LE(row.key??0x75,4);
  msg.writeUInt32LE(row.lp??0x8123fedc,6);msg.writeUInt32LE(0xfedcba98,10);msg.writeInt16LE(-12345,14);msg.writeInt16LE(23456,16);
  const expected=Buffer.concat([Buffer.alloc(7,0xa5),msg,Buffer.alloc(7,0x5a)]);
  expected.forEach((v,i)=>e.guest_write8(p-7+i,v));
  const nested=Buffer.from(msg);nested.writeUInt16LE(0x101,2);nested.forEach((v,i)=>e.guest_write8(data+0x160+i,v));
  put(0x100,row.client===undefined?w(6):row.client===-1?w(4):row.client===-2?w(14):row.client);put(0x102,row.nullMsg?0:off);put(0x104,row.nullMsg?0:sel);
  put(0x110,0);put(0x11c,row.nested?1:0);put(0x11e,0xface);put(0x120,row.effect?1:0);
  for(const [vk,bit] of [[16,1],[17,2],[18,4]])renderer.pokeKeyDownState(vk,!!((row.mods??2)&bit));
  const args=get(data+0x100,8),stackGuard=Buffer.alloc(64,0xa7);stackGuard.forEach((v,i)=>e.guest_write8(sp+i,v));
  put(0x7e,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+labels.call);run();
  const pre=get(data+0x200,40),post=get(data+0x240,40),name=row.name+(stack?' SS':' DS');
  assert.equal(post.readUInt32LE(),row.cmd||row.consume?1:0,name+' BOOL');
  for(const r of [3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),name+' nonvolatile/SP '+r);
  assert.deepEqual(post.subarray(32),pre.subarray(32),name+' selectors');
  assert.deepEqual(get(sp,64),stackGuard,name+' caller stack guards');
  assert.deepEqual(get(data+0x100,8),args,name+' untouched argument source');
  if(!row.cmd)for(const r of [1,2])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),name+' untouched register '+r);
  assert.equal(w(0x110),row.cmd?1:0,name+' synchronous SC count');
  if(row.cmd)assert.deepEqual([w(0x112),w(0x114),w(0x116),w(0x118),w(0x11a)],[w(10),0x112,row.cmd,0,1],name+' exact callback payload');
  if(row.nested)assert.equal(w(0x11e),1,name+' nested consumed BOOL');
  assert.deepEqual(get(p-7,32),expected,name+' immutable full18-byte MSG/guards');assert.deepEqual(get(data+0x160,18),nested,name+' nested const MSG');
  if(row.active)assert.equal(w(0x280),w(row.active),name+' actual MDI activation');
  else if(!row.close)assert.equal(w(0x280),w(10),name+' no activation side effect');
  if(row.close)assert.equal(w(0x282),0,name+' real child destroyed');calls++;
 }
 const rows=[
 {name:'Ctrl F4',key:0x73,cmd:0xf060},{name:'Ctrl F6',cmd:0xf040},{name:'Ctrl Shift F6',mods:3,cmd:0xf050},
 {name:'Ctrl Tab',key:9,cmd:0xf040},{name:'Ctrl Shift Tab',key:9,mods:3,cmd:0xf050},
 {name:'keyup F4',key:0x73,msg:0x101,consume:true},{name:'keyup Tab',key:9,msg:0x101,consume:true},
 {name:'system Ctrl F6 no Alt',msg:0x104,cmd:0xf040,lp:0x0123fedc},{name:'system Ctrl F4 up',key:0x73,msg:0x105,consume:true,lp:0xc123fedc},
 {name:'no Ctrl',mods:0},{name:'Shift only',mods:1},{name:'Ctrl Alt excluded',mods:6,msg:0x104},
 {name:'wrong key full WORD',key:0x175},{name:'unknown key',key:0x74},{name:'non-key WM_NULL',msg:0},{name:'non-key timer',msg:0x113},
 {name:'character',msg:0x102},{name:'null client',client:0},{name:'invalid client',client:0x7ffe},{name:'frame is not client',client:-1},{name:'empty MDI client',client:-2},{name:'null MSG',nullMsg:true},
 {name:'nested far call',cmd:0xf040,nested:true},
 ];
 for(const row of rows)for(const stack of [false,true])check(row,stack);
 check({name:'forward effect',cmd:0xf040,effect:true,active:8});
 check({name:'reverse effect',mods:3,cmd:0xf050,effect:true,active:12});
 check({name:'Tab effect',key:9,cmd:0xf040,effect:true,active:8},true);
 check({name:'close effect',key:0x73,cmd:0xf060,effect:true,close:true});
 console.log('PASS '+calls+' public NE USER.451 calls: real MDI commands/activation/close, synchronous far reentry, full18-byte DS/SS MSG guards, BOOL/Pascal/register ABI');
 }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={image,main};
