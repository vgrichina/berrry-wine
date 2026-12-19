'use strict';
// Imported USER334: DWORD GetQueueStatus(UINT), Pascal WORD argument, DX:AX.
// Microsoft queue status contract: current classes high, unobserved classes low.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getqueuestatus
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200);const c=[],labels={},relocs=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
 const mem=o=>{emit(0xff,0x36);word(o);},api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 const snap=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+r*4);}for(const [op,d]of [[0xd8,32],[0xc0,34],[0xd0,36],[0xc8,38]]){emit(0x8c,op,0xa3);word(o+d);}emit(0x9c,0x8f,0x06);word(o+40);};
 const done=()=>emit(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);
 labels.query=c.length;emit(0x1e,0x07);
 for(const [r,v]of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
 mem(0x10a);emit(0x9d);snap(0x200);mem(0x100);api(334);snap(0x240);done();
 labels.post=c.length;push(0);mem(0x102);mem(0x104);mem(0x108);mem(0x106);api(110);emit(0xa3,0x10,1);done();
 labels.peek=c.length;emit(0x1e);push(0x140);push(0);push(0);push(0);push(1);api(109);emit(0xa3,0x10,1);done();
 b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 return {b,labels};
}
async function main(bytes=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const {exports:e,memory,hostCtx}=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(bytes),fonts:'none'});
 try{
 const {b,labels}=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
 const data=e.win16_seg_base_of(3),code=e.win16_seg_base_of(1),sp=e.get_esp(),cs=e.get_sreg_cs(),ds=e.get_sreg_ds();
 const get=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i))),put=(o,v)=>{e.guest_write8(data+o,v&255);e.guest_write8(data+o+1,v>>>8&255);},w=o=>get(data+o,2).readUInt16LE();
 let calls=0;
 function invoke(label){put(0x7e,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+labels[label]);
  for(let i=0;i<20&&w(0x7e)!==0x600d;i++){e.clear_yield();try{e.run(500);}catch(error){console.error('Win16 trap module='+e.win16_last_module()+' ordinal='+e.win16_last_ordinal());throw error;}}
  assert.equal(w(0x7e),0x600d,'finite public far return');assert.equal(e.get_esp(),sp,'Pascal stack');}
 function status(mask,expected,name){const flags=calls%2?0x0246:0x0ed7;put(0x100,mask);put(0x10a,flags);const guard=Buffer.alloc(64,0xa7);guard.forEach((v,i)=>e.guest_write8(sp+i,v));
  const immutable=get(data+0x100,0x80);invoke('query');const pre=get(data+0x200,42),post=get(data+0x240,42);
  assert.equal((post.readUInt16LE()|post.readUInt16LE(8)<<16)>>>0,expected>>>0,name+' DX:AX');
  assert.equal(pre.readUInt16LE(40)&0x0cd5,flags&0x0cd5,name+' flag seed including DF');
  for(const r of [1,3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),name+' register '+r);
  assert.deepEqual(post.subarray(32,40),pre.subarray(32,40),name+' segment registers');assert.equal(post.readUInt16LE(40),pre.readUInt16LE(40),name+' CPU flags');assert.deepEqual(get(sp,64),guard,name+' stack guard');
  assert.deepEqual(get(data+0x100,0x80),immutable,name+' argument/MSG guard');calls++;}
 function post(msg,wp,lp){put(0x102,msg);put(0x104,wp);put(0x106,lp);put(0x108,lp>>>16);invoke('post');assert(w(0x110),'public PostMessage accepted');}
 const qs=8;
 status(0x7f,0,'empty QS_ALLINPUT');status(0,0,'empty zero mask');
 post(0x512,0xfedc,0x89abcdef);
 status(0,0,'zero mask leaves observations');status(1,0,'unrequested posted class');
 status(0x7f,qs*0x10001,'new and current posted');status(0x7f,qs<<16,'repeated acknowledges low word only');
 post(0x513,0xabcd,0x76543210);status(0x20,0,'paint mask preserves posted newness');
 status(qs,qs*0x10001,'new second post');status(qs,qs<<16,'still queued');
 invoke('peek');assert.equal(w(0x110),1);assert.deepEqual([w(0x142),w(0x144),get(data+0x146,4).readUInt32LE()],[0x512,0xfedc,0x89abcdef],'status never removes/reorders message');
 status(0x7f,qs<<16,'Peek acknowledges surviving posted work');invoke('peek');assert.equal(w(0x110),1);
 assert.deepEqual([w(0x142),w(0x144),get(data+0x146,4).readUInt32LE()],[0x513,0xabcd,0x76543210],'second message payload retained');
 status(0x7f,0,'queue drained');status(0xffff,0,'full WORD mask empty');
 post(0x514,0x1234,0xfedcba98);status(0x8000,0,'high WORD bit not truncated into class');status(8,0x80008,'mask did not acknowledge unrelated posted class');
 console.log('PASS '+calls+' imported USER334 calls: queue/current/new/masks, FIFO/payload preservation, DX:AX/Pascal/register/segment/flags/guard ABI');
 }finally{hostCtx.stopAudio?.();}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});module.exports={image,main};
