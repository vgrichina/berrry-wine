'use strict';
// Public NE USER calls, independent of game media and retained run artifacts.
// Microsoft Windows 3.0 SDK vols 1/2: WM_MDICREATE, CREATESTRUCT,
// MDICREATESTRUCT; callbacks execute real Pascal RETF 10.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(route,mode='success'){
 const {b}=modalImage();b.fill(0,0x200);const c=[],refs=[],labels={},relocs=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);},mem=o=>{emit(0xff,0x36);word(o);},store=(o,v)=>{emit(0xc7,6);word(o);word(v);},ptr=o=>{emit(0x1e);push(o);};
 const label=n=>{assert.equal(labels[n],undefined);labels[n]=c.length;};
 const ref=n=>{refs.push({at:c.length,n});word(0);};
 const jump=(op,n)=>{if(op!==0xeb)emit(op^1,3);emit(0xe9);refs.push({at:c.length,n,relative:true});word(0);};
 const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
 emit(0x89,0x3e,0,0,0xb8);ref('window');save(0x82);emit(0x8c,0xc8);save(0x84);emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);ptr(0x80);api(57);save(2);
 const create=(cls,parent,id,param)=>{ptr(cls);push(0);push(0);push(parent?0x5000:0x10c0);push(0);push(0);push(0);push(240);push(160);parent?mem(parent):push(0);push(id);mem(0);param?ptr(param):(push(0),push(0));api(41);};
 create(0xc0,0,0,0);save(4);api(415);save(0xe0);store(0xe2,0x7000);create(0xd0,4,0x77,0xe0);save(6);
 store(0xfe,0xa55a);store(0x100,mode==='unknown'?0x160:0xc0);emit(0x8c,0xd8);save(0x102);store(0x104,0x150);save(0x106);emit(0xa1,0,0);save(0x108);
 for(const [o,v]of [[0x10a,mode==='default'?0x8000:13],[0x10c,17],[0x10e,mode==='default'?0x8000:120],[0x110,80],[0x112,0],[0x114,0x0020],[0x116,0x5678],[0x118,0x1234],[0x11a,0x5aa5]])store(o,v);
 // Enable child-only callback recording after the frame/client exist.
 store(0x30,1);
 if(route!=='SendMessage'){mem(6);push(0xfffc);api(135);save(0x20);emit(0x89,0x16,0x22,0);}
 if(route==='subclass'){
  mem(6);push(0xfffc);emit(0x0e);push(0);refs.push({at:c.length-2,n:'subclass'});api(136);
 }
 emit(0x66,0xbb,0x5a,0x5a,0x34,0x12,0x66,0xbe,0x6b,0x6b,0x45,0x23,0x66,0xbf,0x7c,0x7c,0x56,0x34);
 emit(0x8b,0xc4);save(0x24);emit(0x8b,0xc5);save(0x3a);emit(0x8c,0xc0);save(0x3c);emit(0x8c,0xd8);save(0x3e);
 if(route==='CallWindowProc'){mem(0x22);mem(0x20);}mem(6);push(0x220);push(0);ptr(0x100);api(route==='CallWindowProc'?122:111);
 save(8);emit(0x89,0x16,10,0,0x8b,0xc4);save(0x26);
 emit(0x66,0x89,0x1e,0x60,0,0x66,0x89,0x36,0x64,0,0x66,0x89,0x3e,0x68,0,0x8b,0xc5);save(0x6c);emit(0x8c,0xc0);save(0x6e);emit(0x8c,0xd8);save(0x70);
 mem(8);api(47);save(0x28);mem(8);api(46);save(0x2a);
 mem(6);push(0x229);push(0);push(0);push(0);api(111);save(0x72);
 mem(0xe0);api(263);save(0x7a);
 if(mode==='reactivate'){
  mem(6);push(0x220);push(0);ptr(0x100);api(111);save(0x90);
  mem(6);push(0x229);push(0);push(0);push(0);api(111);save(0x92);
  mem(6);push(0x221);mem(0x90);push(0);push(0);api(111);
  mem(6);push(0x229);push(0);push(0);push(0);api(111);save(0x94);
  mem(0x90);api(47);save(0x96);mem(0xe0);api(263);save(0x98);
 }
 // Public class identity, then normal destruction, with callback evidence.
 mem(8);ptr(0x500);push(32);api(58);save(0x74);
 if(mode==='mdiDestroy'){
  if(route==='CallWindowProc'){mem(0x22);mem(0x20);}mem(6);push(0x221);mem(8);push(0);push(0);api(route==='CallWindowProc'?122:111);save(0x76);mem(8);api(47);save(0x78);
 }else if(['success','default','nested','reactivate'].includes(mode)) {mem(8);api(53);save(0x76);mem(8);api(47);save(0x78);}
 mem(0xe0);api(263);save(0x5e);mem(6);push(0x229);push(0);push(0);push(0);api(111);save(0x5a);mem(0x5c);api(47);save(0x58);
 store(0x7e,0x600d);emit(0xeb,0xfe);
 label('subclass');emit(0x55,0x8b,0xec);mem(0x22);mem(0x20);emit(0xff,0x76,14,0xff,0x76,12,0xff,0x76,10,0xff,0x76,8,0xff,0x76,6);api(122);emit(0xc9,0xca,10,0);
 label('window');emit(0x55,0x8b,0xec,0x66,0x53,0x66,0x56,0x66,0x57,0x06);
 emit(0x83,0x3e,0x30,0,0);jump(0x74,'answer');
 // A nested ordinary child has its own lifecycle; record only the MDI root.
 emit(0x83,0x3e,0x32,0,0);jump(0x75,'haveRoot');emit(0x8b,0x46,14);save(0x32);label('haveRoot');
 emit(0x8b,0x46,14,0x3b,6,0x32,0);jump(0x75,'answer');
 // Record each callback's hwnd/msg/wp/lp plus full CREATESTRUCT snapshots.
 emit(0x8b,0x3e,0x40,0,0x6b,0xff,12,0x81,0xc7,0,3,0xff,6,0x40,0);
 [14,12,10,6,8].forEach((o,i)=>emit(0x8b,0x46,o,0x89,0x45,i*2));
 emit(0x81,0x7e,12,0x81,0);jump(0x75,'notNC');
 emit(0x8b,0x76,6,0x8e,0x46,8);
 for(let i=0;i<17;i++){emit(0x26,0x8b,0x44,i*2);save(0x200+i*2);}
 if(mode==='destroyNC'){emit(0xff,0x76,14);api(53);}
 if(mode==='failNC'){emit(0x33,0xc0,0x33,0xd2);jump(0xeb,'return');}
 label('notNC');emit(0x83,0x7e,12,1);jump(0x75,'answer');
 emit(0x8b,0x76,6,0x8e,0x46,8);
 for(let i=0;i<17;i++){emit(0x26,0x8b,0x44,i*2);save(0x240+i*2);}
 emit(0x26,0xc4,0x34);
 for(let i=0;i<13;i++){emit(0x26,0x8b,0x44,i*2);save(0x280+i*2);}
 if(mode==='nested'){create(0xc0,0x32,0x222,0);save(0x5c);}
 // Nested synchronous SendMessage may yield/reenter without losing the CS.
 emit(0xff,0x76,14);push(0x400);push(0x3344);push(0x1122);push(0x7788);api(111);save(0x50);emit(0x89,0x16,0x52,0);
 emit(0x8b,0x76,6,0x8e,0x46,8,0x26,0x8b,4);save(0x54);emit(0x26,0x8b,0x44,2);save(0x56);
 if(mode==='destroy'){emit(0xff,0x76,14);api(53);}
 if(mode==='failCreate'){emit(0xb8,0xff,0xff,0xba,0xff,0xff);jump(0xeb,'return');}
 label('answer');emit(0x81,0x7e,12,0,4);jump(0x75,'normal');emit(0xb8,0x10,0x32,0xba,0x54,0x76);jump(0xeb,'return');
 label('normal');emit(0x8b,0x46,12,0x3d,0x81,0);jump(0x75,'zero');emit(0xb8,1,0,0x33,0xd2);jump(0xeb,'return');
 label('zero');emit(0x33,0xc0,0x33,0xd2);
 label('return');emit(0x07,0x66,0x5f,0x66,0x5e,0x66,0x5b,0xc9,0xca,10,0);
 refs.forEach(r=>{assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255;});
 assert(c.length<0x1000);assert(relocs.length<192);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('MDICreateTest\0',0x18c0);b.write('MDICLIENT\0',0x18d0);b.write('Authored child\0',0x1950);b.write('AbsentClass\0',0x1960);return b;
}
async function main(){
 const module=new WebAssembly.Module(process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm());
 let failures=0;
 for(const route of ['SendMessage','CallWindowProc','subclass'])for(const mode of ['success','default','nested','mdiDestroy','reactivate','unknown','failNC','failCreate','destroy','destroyNC']){
  const {exports:e,memory,hostCtx}=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
  try{
   const b=image(route,mode);new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));const base=e.win16_seg_base_of(3),w=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8),words=(o,n)=>Array.from({length:n},(_,i)=>w(o+i*2));
   for(let i=0;i<200&&w(0x7e)!==0x600d;i++){e.clear_yield();e.run(100);}
   assert.equal(w(0x7e),0x600d,'authored route completed');assert(w(4)&&w(6),'real frame and MDICLIENT exist');assert.equal(w(0x24),w(0x26),'Pascal cleanup');assert.equal(w(0xfe),0xa55a);assert.equal(w(0x11a),0x5aa5);
   assert.deepEqual(words(0x60,6),[0x5a5a,0x1234,0x6b6b,0x2345,0x7c7c,0x3456],'full preserved EBX/ESI/EDI');assert.deepEqual(words(0x6c,3),words(0x3a,3),'BP ES DS');
   const records=Array.from({length:w(0x40)},(_,i)=>words(0x300+i*12,5)),msgs=records.map(r=>r[1]);
   const good=['success','default','nested','mdiDestroy','reactivate'].includes(mode);
   if(good){assert(w(8),'real child handle');assert.equal(w(10),0);assert.equal(w(0x28),1);assert.equal(w(0x2a),w(6));assert.equal(w(0x72),w(8),'active child');assert.equal(w(0x74),13,'actual registered child class');assert.equal(w(0x76),mode==='mdiDestroy'?0:1);assert.equal(w(0x78),0,'destroy retires child');assert.equal(w(0x7a),1,'Window menu publishes accepted child');assert.equal(w(0x5e),0,'Window menu removes destroyed child');assert.equal(w(0x5a),0,'destruction clears active child');assert.equal(w(0x58),0,'nested children retire with root');
    assert.equal(Array.from({length:13},(_,i)=>String.fromCharCode(e.guest_read8(base+0x500+i))).join(''),'MDICreateTest','actual class text');if(mode==='nested')assert(w(0x5c),'nested ordinary CreateWindow completed');if(mode==='reactivate'){assert(w(0x90)&&w(0x90)!==w(8),'second distinct child');assert.equal(w(0x92),w(0x90),'second child activated');assert.equal(w(0x94),w(8),'destroy activates surviving child');assert.equal(w(0x96),0,'second child retired');assert.equal(w(0x98),1,'survivor menu retained');assert(records.filter(r=>r[1]===0x222&&r[2]===1).length>=2,'survivor activation callbacks');assert(records.some(r=>r[1]===0x222&&r[2]===0),'survivor deactivation callback');}}
   else{assert.equal(w(8),0,'creation failure returns NULL');assert.equal(w(0x28),0);assert.equal(w(0x72),0,'failure never activates');assert.equal(w(0x7a),0,'failure never publishes menu item');assert.equal(w(0x5e),0,'failure leaves menu empty');}
   if(mode==='unknown')assert.deepEqual(msgs,[],'unknown class never acquires a window');
   else{
    assert.equal(msgs[0],0x81,'NCCREATE first');
    const cs=words(0x200,17);assert.deepEqual(cs.slice(0,3),[0x100,w(0x102),w(0)],'far MDI and WORD instance');assert.equal(cs[3],0x7000,'CCS16 child command id');assert.equal(cs[4],w(6),'narrow parent');assert.deepEqual(cs.slice(5,9),[80,mode==='default'?0x8000:120,17,mode==='default'?0x8000:13]);assert.deepEqual(cs.slice(9,15),[0,0x46ef,0x150,w(0x102),0xc0,w(0x102)]);assert.deepEqual(cs.slice(15),[0x40,0]);
    if(mode==='failNC'||mode==='destroyNC'){assert(!msgs.includes(1),'rejected NCCREATE suppresses CREATE');if(mode==='failNC')assert(!msgs.includes(2),'no DESTROY before accepted NCCREATE');assert(msgs.includes(0x82),'NCDESTROY unwinds rejected creation');}
    else{assert.equal(msgs[1],1,'CREATE follows NCCREATE synchronously');assert.deepEqual(words(0x240,17),cs,'same retained structure');assert.deepEqual(words(0x280,13),words(0x100,13),'callback dereferences original full MDI structure');assert.deepEqual(words(0x50,4),[0x3210,0x7654,0x100,w(0x102)],'nested callback LONG and retained far payload');assert(msgs.includes(2)&&msgs.includes(0x82),'normal/failure destruction callbacks');}
    if(good){assert(msgs.includes(5),'synchronous initial size');assert(msgs.includes(0x222),'synchronous child activation');assert.equal(records.find(r=>r[1]===0x222)[2],1);}
   }
   assert.deepEqual(words(0x116,2),[0x5678,0x1234],'opaque lParam unchanged');console.log('PASS '+route+' '+mode+' '+JSON.stringify({child:w(8),msgs}));
  }catch(error){failures++;console.error('FAIL '+route+' '+mode+': '+error.stack);}finally{hostCtx.stopAudio?.();}
 }
 assert.equal(failures,0,'public Win16 MDI cases');
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});module.exports={image};
