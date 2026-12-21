'use strict';
// Public NE USER.447 DefMDIChildProc calls; Win98 guest compatibility only.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#defmdichildproc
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
 label('normal');emit(0x83,0x3e,0x30,0,0);jump(0x75,'childDefault');
 emit(0xff,0x76,14,0xff,0x76,12,0xff,0x76,10,0xff,0x76,8,0xff,0x76,6);api(107);jump(0xeb,'return');
 label('childDefault');
 // Forward the untouched Pascal HWND/WORD/WORD/LONG to the real ordinal.
 emit(0xff,0x76,14,0xff,0x76,12,0xff,0x76,10,0xff,0x76,8,0xff,0x76,6);api(447);
 label('return');emit(0x07,0x66,0x5f,0x66,0x5e,0x66,0x5b,0xc9,0xca,10,0);
 refs.forEach(r=>{assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255;});
 assert(c.length<0x1000);assert(relocs.length<192);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
 b.write('MDICreateTest\0',0x18c0);b.write('MDICLIENT\0',0x18d0);b.write('Authored child\0',0x1950);b.write('AbsentClass\0',0x1960);return b;
}

// A second independent NE fixture provides retained real frame/client/children.
// Calls still enter the production ordinal; no added Wasm exports or WAT seams.
function directImage(named=false){
 const {b,labels}=require('./test-win16-mdi-sysaccel').image();let c=[],relocs=[];
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o);},save=o=>{emit(0xa3);word(o);};
 const api=n=>{emit(0x9a);relocs.push({at:0xc00+c.length,ordinal:n});word(0xffff);word(0);};
 const snap=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+r*4);}for(const [op,d]of [[0xd8,32],[0xc0,34],[0xd0,36],[0xc8,38]]){emit(0x8c,op);save(o+d);}};
 emit(0x1e,0x07);for(const[r,v]of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
 // Establish known flags, then capture them without flag-changing instructions.
 push(0x246);emit(0x9d,0x9c,0x8f,6);word(0x2a0);snap(0x200);
 mem(0x100);mem(0x102);mem(0x104);mem(0x108);mem(0x106);api(447);
 emit(0x9c,0x8f,6);word(0x2a2);snap(0x240);
 mem(6);push(0x229);push(0);push(0);push(0);api(111);save(0x280);api(23);save(0x282);mem(10);api(47);save(0x284);
 emit(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);assert(c.length<0x400);b.set(c,0xe00);
 let n=b.readUInt16LE(0x1200);for(const r of relocs){const p=0x1202+n++*8;b[p]=3;b[p+1]=named&&r.ordinal===447?2:1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(named&&r.ordinal===447?21:r.ordinal,p+6);}b.writeUInt16LE(n,0x1200);b[0x145]=15;b.write('DEFMDICHILDPROC',0x146);
 // Replace only this authored fixture's WNDPROC with an observer callback.
 // It handles the messages itself, allowing direct USER.447's effects to be
 // distinguished from a callback which happens to forward the same request.
 c=[];const refs=[],ls={},label=n=>{ls[n]=c.length;},jump=n=>{emit(0xe9);refs.push({at:c.length,n});word(0);};
 const jne=n=>{emit(0x74,3);jump(n);};
 const cbapi=n=>{emit(0x9a);const at=0x900+c.length;word(0xffff);word(0);const p=0x1202+nRel++*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(n,p+6);};let nRel=n;
 emit(0x55,0x8b,0xec,0x66,0x53,0x66,0x56,0x66,0x57,0x06,0x83,0x3e,0x30,1,1);jne('ordinary');
 emit(0x8b,0x3e,0x10,1,0x6b,0xff,12,0x81,0xc7,0,6,0xff,6,0x10,1);
 [14,12,10,6,8].forEach((o,i)=>emit(0x8b,0x46,o,0x89,0x45,i*2));
 emit(0x83,0x3e,0x32,1,1);jne('afterNested');emit(0xc7,6,0x32,1,0,0,0xff,0x76,14);push(0x11);push(0);push(0);push(0);cbapi(447);save(0x134);
 label('afterNested');emit(0x83,0x3e,0x36,1,1);jne('afterDestroy');emit(0xc7,6,0x36,1,0,0);mem(10);cbapi(53);
 label('afterDestroy');emit(0x81,0x7e,12,0x20,1);jne('checkNextMenu');jump('menuResult');label('checkNextMenu');emit(0x81,0x7e,12,0x13,2);jne('ordinary');label('menuResult');emit(0xa1,0x38,1,0x8b,0x16,0x3a,1);jump('return');
 label('ordinary');emit(0x83,0x7e,12,0x13);jne('ordinaryResult');emit(0x83,0x3e,0x3c,1,1);jne('ordinaryResult');emit(0xa1,0x3e,1,0x8b,0x16,0x40,1);jump('return');label('ordinaryResult');emit(0xb8,1,0,0x33,0xd2);label('return');emit(0x07,0x66,0x5f,0x66,0x5e,0x66,0x5b,0xc9,0xca,10,0);
 for(const r of refs){const v=ls[r.n]-r.at-2;c[r.at]=v&255;c[r.at+1]=v>>>8&255;}assert(c.length<0x300);b.set(c,0xb00);b.writeUInt16LE(nRel,0x1200);
 b[0x200+labels.window]=0xe9;b.writeInt16LE(0x900-labels.window-3,0x201+labels.window);return {b,call:0xc00};
}
async function directTests(module,named=false,destroy=false){
 const {exports:e,memory,hostCtx}=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
 try{
 const {b,call}=directImage(named);new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));const base=e.win16_seg_base_of(3),code=e.win16_seg_base_of(1),cs=e.get_sreg_cs(),ds=e.win16_sreg(3);
 const get=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i))),w=o=>get(base+o,2).readUInt16LE(),put=(o,v)=>{e.guest_write8(base+o,v&255);e.guest_write8(base+o+1,v>>>8&255);};
 const run=()=>{for(let i=0;i<200&&w(0x7e)!==0x600d;i++){e.clear_yield();e.run(100);}assert.equal(w(0x7e),0x600d,'direct far call completed');};run();const sp=e.get_esp();
 for(const o of [4,6,8,10,12])assert(w(o),'real direct fixture HWND '+o);put(0x130,1);
 let calls=0;const check=row=>{
  const h=row.h===undefined?w(10):row.h<0?w(-row.h):row.h;
  [h,row.msg,row.wp||0,(row.lp||0)&65535,(row.lp||0)>>>16].forEach((v,i)=>put(0x100+i*2,v));put(0x110,0);put(0x132,row.nested?1:0);put(0x134,0xface);put(0x136,row.destroy?1:0);put(0x138,(row.result||0)&65535);put(0x13a,(row.result||0)>>>16);put(0x13c,row.query===undefined?0:1);put(0x13e,(row.query||0)&65535);put(0x140,(row.query||0)>>>16);
  const args=get(base+0x100,10),guard=Buffer.alloc(64,0xa7);guard.forEach((v,i)=>e.guest_write8(sp+i,v));put(0x7e,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+call);run();
  const pre=get(base+0x200,40),post=get(base+0x240,40);assert.equal((post.readUInt32LE(0)&65535)|((post.readUInt32LE(8)&65535)<<16),(row.result||0)|0,row.name+' LONG');
  for(const r of [3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),row.name+' register/SP '+r);assert.deepEqual(post.subarray(32),pre.subarray(32),row.name+' selectors');assert.deepEqual(get(sp,64),guard,row.name+' stack guards');assert.deepEqual(get(base+0x100,10),args,row.name+' argument source');
  const records=Array.from({length:w(0x110)},(_,i)=>Array.from({length:5},(_,j)=>w(0x600+i*12+j*2)));
  if(row.query!==undefined)assert(records.some(r=>r[0]===w(10)&&r[1]===0x13),row.name+' synchronous QUERYOPEN');
  if(row.active)assert.equal(w(0x280),w(row.active),row.name+' active child');if(row.nested)assert.equal(w(0x134),1,row.name+' nested default returned');
  if(row.activation){assert(records.some(r=>r[1]===0x222&&r[2]===0),row.name+' synchronous deactivate');assert(records.some(r=>r[1]===0x222&&r[2]===1),row.name+' synchronous activate');}
  if(row.msg===0x120||row.msg===0x213)assert.deepEqual(records.find(r=>r[1]===row.msg),[w(4),row.msg,row.wp||0,(row.lp||0)&65535,(row.lp||0)>>>16],row.name+' original menu payload');
  if(row.close){assert.equal(w(0x284),0,'close destroyed child');assert(records.some(r=>r[0]===w(10)&&r[1]===2),'synchronous DESTROY');assert(records.some(r=>r[0]===w(10)&&r[1]===0x82),'synchronous NCDESTROY');}
  if(row.destroy){assert.equal(w(0x284),0,'activation reentry retires destination');assert(!records.some(r=>r[0]===w(10)&&r[1]===0x222&&r[2]===1),'no activation callback to retired destination');assert.notEqual(w(0x280),w(10),'retired destination not active');}
  if(row.noCallback){assert.deepEqual(records,[],row.name+' no callback');assert.equal(w(0x2a2),w(0x2a0),row.name+' flags');for(const r of [1])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),row.name+' CX');}
  console.log('PASS direct '+row.name+' '+JSON.stringify({result:row.result||0,records}));calls++;
 };
 if(destroy){check({name:'initial survivor activation',h:-12,msg:0x22,active:12});check({name:'destination destruction during activation',msg:0x22,destroy:true});console.log('PASS activation failure reentry cleanup');return;}
 check({name:'unallocated narrow HWND',h:0x7ffe,msg:0x10,noCallback:true});
 check({name:'unregistered small close',h:0xfe,msg:0x10,noCallback:true});check({name:'null HWND',h:0,msg:0x81,noCallback:true});
 check({name:'nonchild frame default',h:-4,msg:0,noCallback:true});check({name:'native MDICLIENT mapping',h:-6,msg:0,noCallback:true});
 check({name:'NCCREATE inherited result',msg:0x81,result:1,noCallback:true});check({name:'query end session',msg:0x11,result:1,noCallback:true});check({name:'query open',msg:0x13,result:1,noCallback:true});check({name:'opaque default LONG',msg:0x4567,wp:0xfedc,lp:0x89abcdef,noCallback:true});
 check({name:'initial child activation',h:-12,msg:0x22,active:12});
 check({name:'CREATE registers and activates',h:-8,msg:1,active:8,activation:true});
 check({name:'child activation',msg:0x22,active:10,activation:true,nested:true});check({name:'next child masked command',msg:0x112,wp:0xf047,active:12,activation:true});check({name:'previous child',h:-12,msg:0x112,wp:0xf050,active:10,activation:true});
 check({name:'focus activates child',h:-8,msg:7,active:8,activation:true});
 check({name:'frame menu LONG reentry',msg:0x120,wp:0x41,lp:0xabcd1234,result:0x76543210,nested:true});
 for(const result of [0,0x10000,0x80000000,0xffffffff])check({name:'frame menu LONG '+result.toString(16),msg:0x120,wp:0xbeef,lp:0x89abcdef,result});
 check({name:'next menu frame LONG',msg:0x213,wp:0x25,lp:0x56781234,result:0x76543210});
 const text=Buffer.from('Real MDI title\0');text.forEach((v,i)=>e.guest_write8(base+0x160+i,v));check({name:'far SETTEXT',msg:0xc,lp:(ds<<16)|0x160,result:1,noCallback:true});check({name:'GETTEXTLENGTH',msg:0xe,result:text.length-1,noCallback:true});
 const buf=Buffer.alloc(48,0xa5);buf.forEach((v,i)=>e.guest_write8(base+0x180+i,v));check({name:'far GETTEXT',msg:0xd,wp:32,lp:(ds<<16)|0x187,result:text.length-1,noCallback:true});assert.deepEqual(get(base+0x187,text.length),text);assert.deepEqual(get(base+0x180,7),Buffer.alloc(7,0xa5));assert.deepEqual(get(base+0x187+32,9),Buffer.alloc(9,0xa5));
 const native=Array.from({length:1024},(_,i)=>e.wnd_slot_hwnd(i)).find(h=>h&&e.ctrl_get_id(h)===0x7001),client=e.wnd_get_parent(native);
 for(const [sel,off]of [[ds,0x481],[e.get_sreg_ss(),0x480b]]){
  const p=e.win16_far_to_guest(sel,off),guard=Buffer.alloc(36,0xa5);guard.forEach((v,i)=>e.guest_write8(p-8+i,v));
  check({name:'MINMAXINFO16 '+sel.toString(16),msg:0x24,lp:(sel<<16)|off,noCallback:true});
  const actual=get(p,20);assert.deepEqual(get(p-8,8),Buffer.alloc(8,0xa5));assert.deepEqual(get(p+20,8),Buffer.alloc(8,0xa5));assert.equal(actual.readUInt32LE(0),0xa5a5a5a5,'reserved POINT preserved');
  const wh=e.ctrl_get_wh(native),l=e.get_client_rect_l(native),t=e.get_client_rect_t(native),r=(wh&65535)-e.get_client_rect_r(native),bot=(wh>>>16)-e.get_client_rect_b(native);
  assert.deepEqual([actual.readUInt16LE(4),actual.readUInt16LE(6),actual.readInt16LE(8),actual.readInt16LE(10)],[e.get_client_rect_r(client)-e.get_client_rect_l(client)+l+r,e.get_client_rect_b(client)-e.get_client_rect_t(client)+t+bot,(-l)|0,(-t)|0],'maximized bounds surround MDI client');
  assert(actual.readUInt16LE(12)>0&&actual.readUInt16LE(14)>0&&actual.readUInt16LE(16)>0&&actual.readUInt16LE(18)>0,'track dimensions initialized');
 }
 check({name:'SC_MAXIMIZE shared geometry',msg:0x112,wp:0xf030});assert.equal(e.wnd_is_maximized(native),1,'native max state');assert.equal(e.get_client_rect_r(native)-e.get_client_rect_l(native),e.get_client_rect_r(client)-e.get_client_rect_l(client),'max client width');
 check({name:'SC_RESTORE default',msg:0x112,wp:0xf120});assert.equal(e.wnd_is_maximized(native),0,'restored max state');
 check({name:'SC_MINIMIZE default',msg:0x112,wp:0xf020});assert.equal(e.wnd_is_minimized(native),1,'iconic state');
 check({name:'QUERYOPEN veto',msg:0x112,wp:0xf030,query:0});assert.equal(e.wnd_is_minimized(native),1,'veto keeps iconic');assert.equal(e.wnd_is_maximized(native),0,'veto prevents maximize');
 check({name:'QUERYOPEN high WORD accepts',msg:0x112,wp:0xf030,query:0x10000});assert.equal(e.wnd_is_minimized(native),0);assert.equal(e.wnd_is_maximized(native),1);assert.equal(e.get_client_rect_r(native)-e.get_client_rect_l(native),e.get_client_rect_r(client)-e.get_client_rect_l(client),'restored maximize uses MDI geometry');
 check({name:'default close',msg:0x10,close:true});check({name:'retired HWND',msg:0x22,noCallback:true});assert.equal(w(0x284),0);console.log('PASS '+calls+' direct USER447 '+(named?'by-name':'ordinal')+' contracts');
 }finally{hostCtx.stopAudio?.();}
}

async function main(wasm){
 const module=new WebAssembly.Module(wasm||(process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm()));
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
 await directTests(module);
 await directTests(module,true);
 await directTests(module,false,true);
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});module.exports={image,main};
