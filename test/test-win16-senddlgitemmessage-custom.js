'use strict';
// Public NE imports only: a registered six-byte custom control in a real
// DialogBoxIndirect template. USER.101 must synchronously enter its far proc.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1800);
 const c=[],refs=[],relocs=[],labels={};
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const api=(ordinal,module=1)=>{emit(0x9a);relocs.push({at:c.length,ordinal,module});word(0xffff);word(0);};
 const ptr=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
 const save=o=>{emit(0xa3);word(o);},store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
 const esword=(o,v)=>emit(0x26,0xc7,0x06,o,0,v&255,v>>>8&255);
 const esbyte=(o,v)=>emit(0x26,0xc6,0x06,o,0,v);
 const jump=n=>{emit(0xe9);refs.push({at:c.length,n,relative:true});word(0);};
 const equal=(off,value,n)=>{emit(0x81,0x7e,off);word(value);emit(0x75,3);jump(n);};
 // WNDCLASS16: actual module instance, six bytes of window extra state.
 emit(0x89,0x3e,0,0,0xb8);refs.push({at:c.length,n:'control'});word(0);save(0x82);
 emit(0x8c,0xc8);save(0x84);store(0x88,6);emit(0xa1,0,0);save(0x8a);
 store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);emit(0x1e);push(0x80);api(57);save(2);
 push(0);push(0);push(96);api(15,2);save(4);
 emit(0x8e,0xc0,0x33,0xff,0xb9,48,0,0x33,0xc0,0xf3,0xab);
 esword(0,0x80);esword(2,0x80c8);esbyte(4,1);esword(9,100);esword(11,60);
 esword(16,8);esword(18,8);esword(20,64);esword(22,20);esword(24,7);esword(28,0x5000);
 [...Buffer.from('PublicStat\0')].forEach((v,i)=>esbyte(30+i,v));
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x30);
 emit(0x1e,0xff,0x36,4,0);push(0);ptr('dialog');api(218);save(6);
 emit(0x8b,0xc4);save(0x32);emit(0x89,0x1e,0x34,0,0x89,0x36,0x36,0,0x89,0x3e,0x38,0);
 store(0x7e,0x600d);emit(0xeb,0xfe);
 const prologue=()=>emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
 const epilogue=()=>emit(0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
 labels.dialog=c.length;prologue();equal(12,0x110,'init');jump('dialogReturn');
 labels.init=c.length;emit(0x8b,0x46,14);save(8);emit(0x50);push(7);api(91);save(10);
 emit(0x8b,0xc4);save(0x20);
 for(const [index,msg,wp,lp,id]of [[0,0x401,0x5678,0xabcd0064,7],[1,0x402,0,0,7],[2,0x403,0x1111,0x22223333,7],[3,0x401,9,10,999]]){
  emit(0xff,0x76,14);push(id);push(msg);push(wp);push(lp>>>16);push(lp&0xffff);api(101);save(0x40+index*4);emit(0x89,0x16);word(0x42+index*4);
 }
 emit(0x8b,0xc4);save(0x22);emit(0xff,0x76,14);push(42);api(88);
 labels.dialogReturn=c.length;emit(0xb8,1,0,0x33,0xd2);epilogue();
 labels.control=c.length;prologue();equal(12,0x401,'set');equal(12,0x402,'get');equal(12,0x403,'nested');
 emit(0xb8,1,0,0x33,0xd2);jump('controlReturn');
 labels.set=c.length;emit(0xff,0x06,0x60,0,0x8b,0x46,10);save(0x62);emit(0x8b,0x46,6);save(0x64);emit(0x8b,0x46,8);save(0x66);
 emit(0xff,0x76,14);push(4);emit(0xff,0x76,6);api(134);
 emit(0xb8,0xef,0xcd,0xba,0xab,0x89);jump('controlReturn');
 labels.get=c.length;emit(0xff,0x76,14);push(4);api(133);emit(0x33,0xd2);jump('controlReturn');
 labels.nested=c.length;emit(0x8b,0xc4);save(0x68);emit(0xff,0x36,8,0);push(7);push(0x402);push(0);push(0);push(0);api(101);save(0x6c);emit(0x8b,0xc4);save(0x6a);
 emit(0xb8,0x57,0x13,0xba,0x68,0x24);
 labels.controlReturn=c.length;epilogue();
 for(const r of refs){assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255;}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.module,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('PublicStat\0',0x1800+0xc0,'ascii');return b;
}
(async()=>{
 const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm');
 console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
 const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
 for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
 assert.equal(get(0x7e),0x600d,'bounded public NE completion');assert(get(2),'RegisterClass succeeded');assert(get(10),'custom child exists');
 assert.equal(get(0x60),1,'USER.101 calls custom control synchronously exactly once');
 assert.deepEqual([get(0x62),get(0x64),get(0x66)],[0x5678,0x64,0xabcd],'opaque WORD/DWORD payload');
 assert.deepEqual([get(0x40),get(0x42)],[0xcdef,0x89ab],'full DX:AX return');
 assert.deepEqual([get(0x44),get(0x46)],[100,0],'actual window extra state from earlier call');
 assert.deepEqual([get(0x48),get(0x4a)],[0x1357,0x2468],'nested sender keeps own return');
 assert.equal(get(0x6c),100,'nested USER.101 callback returns synchronously');assert.equal(get(0x68),get(0x6a),'nested Pascal stack');
 assert.deepEqual([get(0x4c),get(0x4e)],[0,0],'missing ID returns zero without callback');
 assert.equal(get(0x20),get(0x22),'SendDlgItemMessage far Pascal cleanup');assert.equal(get(0x30),get(0x32),'modal return stack');assert.equal(get(6),42,'natural EndDialog result');
 assert.deepEqual([get(0x34),get(0x36),get(0x38)],[0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers');
 console.log('PASS public NE USER.101 custom callback, state, nested LONG, Pascal ABI and missing-ID control');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
