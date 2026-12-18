'use strict';
// Whole production module, loader-relocated FAR imports and real RETF 10
// procedures. The guest server is a protocol test peer, not a shell substitute.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
function image(){
 const {b}=modalImage();b.fill(0,0x200,0x1c00);
 const c=[],refs=[],rel=[],labels={};
 const emit=(...x)=>c.push(...x),word=x=>emit(x&255,x>>>8&255),push=x=>{emit(0x68);word(x)},mem=x=>{emit(0xff,0x36);word(x)},save=x=>{emit(0xa3);word(x)},store=(x,v)=>{emit(0xc7,6);word(x);word(v)},ptr=x=>{emit(0x1e);push(x)},label=x=>labels[x]=c.length;
 const api=(o,m=1)=>{emit(0x9a);rel.push({at:c.length,o,m});word(0xffff);word(0)};
 const ref=x=>{refs.push({at:c.length,x});word(0)};
 const j=(op,x)=>{if(op!==0xeb)emit(op^1,3);emit(0xe9);refs.push({at:c.length,x,relative:true});word(0)};
 // Data globals: 0 instance, 2 class, 4..12 windows; 20 active.
 emit(0x89,0x3e,0,0,0xb8);ref('proc');save(0x82);emit(0x8c,0xc8);save(0x84);emit(0xa1,0,0);save(0x8a);
 store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);ptr(0x80);api(57);save(2);
 const create=(style,parent,out,cls=0xc0)=>{ptr(cls);push(0);push(0);push(style>>>16);push(style&65535);push(0);push(0);push(40);push(30);parent?mem(parent):push(0);push(0);mem(0);push(0);push(0);api(41);save(out)};
 create(0x80000000,0,4); // hidden top-level client
 create(0x88000000,0,6); // disabled top-level server
 create(0x80000000,4,8); // owned popup: included
 create(0x40000000,4,10); // child: excluded
 create(0x80000000,0,12); // destroyed before send: excluded
 mem(12);api(53);store(0x20,1);
 ptr(0xd0);api(268);save(0x22); // service atom
 ptr(0xe0);api(268);save(0x24); // topic atom
 emit(0x8b,0xc4);save(0x30);
 push(0xffff);push(0x3e0);mem(4);mem(0x24);mem(0x22);api(111);save(0x32);
 emit(0x8b,0xc4);save(0x34);
 // An unmatched service must produce no additional ACK; the broadcast
 // return value itself says nothing about whether discovery succeeded.
 ptr(0xf0);api(268);save(0x74);
 push(0xffff);push(0x3e0);mem(4);mem(0x24);mem(0x74);api(111);
 emit(0xa1,0x50,0);save(0x76);mem(0x74);api(269);ptr(0xf0);api(270);save(0x78);
 // The client's INITIATE references are still live after reentrant ACK deletes.
 ptr(0xd0);api(270);save(0x36);ptr(0xe0);api(270);save(0x38);
 mem(0x22);api(269);mem(0x24);api(269);
 ptr(0xd0);api(270);save(0x3a);ptr(0xe0);api(270);save(0x3c);
 // A normal posted DDE message must preserve the sender HWND and packed data.
 mem(4);push(0x3e4);mem(6);push(0xabcd);push(0x1234);api(110);save(0x3e);
 ptr(0x100);mem(4);push(0x3e4);push(0x3e4);api(108);
 ptr(0x100);api(114);
 // Invalid target failure is a BOOL, not unconditional success.
 push(0x42);push(0x3e4);mem(6);push(0);push(0);api(110);save(0x5c);
 emit(0x8b,0xc4);save(0x5e);
 push(0xffff);push(0x401);push(0);push(0);push(0);api(111);
 emit(0xa1,0x64,0);save(0x66);
 mem(0x62);push(0x401);push(0);push(0);push(0);api(111);
 // Native top-level recipient: broadcast uses the ordinary Win16-to-native
 // string conversion and a 32-bit scratch stack, then resumes the FAR walk.
 create(0x80000000,0,0x68,0x160);
 emit(0xbb,0x34,0x12,0xbe,0x78,0x56,0xbf,0xbc,0x9a);
 push(0xffff);push(0x0c);push(0);ptr(0x170);api(111);
 mem(0x68);ptr(0x180);push(32);api(36);save(0x6a);
 emit(0x89,0x1e,0x6c,0,0x89,0x36,0x6e,0,0x89,0x3e,0x70,0,0x8b,0xc4);save(0x72);
 store(0x7e,0x600d);emit(0xeb,0xfe);
 label('proc');emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
 emit(0x83,0x3e,0x20,0,0);j(0x74,'creating');
 emit(0x81,0x7e,12,0xe0,3);j(0x75,'notInitiate');
 emit(0x8b,0x46,6,0x3b,6,0x22,0);j(0x75,'zero');
 emit(0x8b,0x46,8,0x3b,6,0x24,0);j(0x75,'zero');
 // Each top-level recipient records a separate bit by its real HWND.
 for(const [h,mask] of [[4,1],[6,2],[8,4],[10,8],[12,16]]){emit(0x8b,0x46,14,0x3b,6);word(h);const next='bit'+h;j(0x75,next);emit(0x83,0x0e,0x40,0,mask);label(next)}
 emit(0x8b,0x46,10);save(0x42);emit(0x8b,0x46,6);save(0x44);emit(0x8b,0x46,8);save(0x46);
 emit(0x8b,0x46,14,0x3b,6,6,0);j(0x75,'zero');
 // Server acquires distinct references for synchronous initiate ACK.
 ptr(0xd0);api(268);save(0x48);ptr(0xe0);api(268);save(0x4a);
 emit(0x8b,0xc4);save(0x4c);
 mem(4);push(0x3e4);mem(6);mem(0x4a);mem(0x48);api(111);
 emit(0x8b,0xc4);save(0x4e);j(0xeb,'zero');
 label('notInitiate');emit(0x81,0x7e,12,0xe4,3);j(0x75,'notAck');
 emit(0xff,6,0x50,0,0x8b,0x46,10);save(0x52);
 emit(0x8b,0x46,6);save(0x54);emit(0x8b,0x46,8);save(0x56);
 // Only synchronous initiation ACK owns atoms. Posted ACK has opaque status.
 emit(0x83,0x3e,0x50,0,1);j(0x75,'zero');
 emit(0xff,0x76,6);api(269);emit(0xff,0x76,8);api(269);
 // Nested broadcast proves the outer snapshot/cursor survives FAR reentry.
 push(0xffff);push(0x400);push(0);push(0);push(0);api(111);j(0xeb,'zero');
 label('notAck');emit(0x81,0x7e,12,1,4);j(0x75,'notMutation');
 emit(0xff,6,0x64,0,0x8b,0x46,14,0x3b,6,6,0);j(0x75,'zero');
 mem(8);api(53);create(0x80000000,0,0x62);j(0xeb,'zero');
 label('notMutation');emit(0x81,0x7e,12,0,4);j(0x75,'zero');emit(0xff,6,0x58,0);
 label('zero');emit(0x33,0xc0,0x33,0xd2);j(0xeb,'ret');
 label('creating');emit(0xb8,1,0,0x33,0xd2);
 label('ret');emit(0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
 for(const r of refs){assert(labels[r.x]!==undefined,r.x);const v=r.relative?labels[r.x]-r.at-2:labels[r.x];c[r.at]=v&255;c[r.at+1]=v>>>8&255}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(rel.length,0x1200);rel.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6)});
 b.write('STATIC\0',0x1960);b.write('Broadcast caption\0',0x1970);
 b.write('LegacyDde\0',0x18c0);b.write('TestService\0',0x18d0);b.write('TestTopic\0',0x18e0);b.write('OtherService\0',0x18f0);
 return b;
}
(async()=>{
 const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm');
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
 const b=image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
 const d=e.win16_seg_base_of(3),get=o=>e.guest_read8(d+o)|(e.guest_read8(d+o+1)<<8);
 for(let i=0;i<200&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(200)}
 console.log(JSON.stringify(Object.fromEntries(Array.from({length:48},(_,i)=>[i*2,get(i*2)]))));
 assert.equal(get(0x7e),0x600d,'real FAR guest completed');assert(get(2));for(const p of [4,6,8,10,12])assert(get(p));
 assert.equal(get(0x40),7,'hidden/disabled/owned top-level delivery; child and destroyed excluded');
 assert.equal(get(0x58),3,'nested broadcast reaches each top-level window exactly once');
 assert.equal(get(0x42),get(4),'INITIATE carries real narrow sender HWND');
 assert.deepEqual([get(0x44),get(0x46)],[get(0x22),get(0x24)],'packed atoms stay intact');
 assert.equal(get(0x30),get(0x34),'broadcast FAR Pascal stack');assert.equal(get(0x4c),get(0x4e),'reentrant ACK FAR stack');assert.equal(get(0x30),get(0x5e),'posted dispatch Pascal stack');
 assert.equal(get(0x76),1,'unmatched service produces no discovery ACK');assert.equal(get(0x78),0,'unmatched client releases its atom');
 assert.equal(get(0x50),2,'synchronous discovery ACK plus queued ACK actually delivered');
 assert.equal(get(0x52),get(6),'queued DDE sender survives native HWND widening/narrowing');assert.deepEqual([get(0x54),get(0x56)],[0x1234,0xabcd]);
 assert.deepEqual([get(0x36),get(0x38)],[get(0x22),get(0x24)],'ACK delete does not consume initiate references');assert.deepEqual([get(0x3a),get(0x3c)],[0,0],'last client deletes release atoms');
 assert.equal(get(0x3e),1);assert.equal(get(0x5c),0,'posting invalid target reports failure');
 assert.equal(get(0x66),2,'recipient destruction skips pending dead identity; new window excluded from outer snapshot');
 assert(get(0x62),'new top-level window created reentrantly');assert.equal(get(0x64),3,'new recipient callable normally after broadcast');
 assert.equal(get(0x6a),17,'native top-level receives translated WM_SETTEXT');
 assert.equal(Buffer.from(Array.from({length:17},(_,i)=>e.guest_read8(d+0x180+i))).toString(),'Broadcast caption');
 assert.deepEqual([get(0x6c),get(0x6e),get(0x70)],[0x1234,0x5678,0x9abc],'nonvolatile registers survive mixed native/FAR broadcast');
 assert.equal(get(0x72),get(0x30),'mixed native/FAR broadcast restores Pascal stack');
 console.log('PASS real Win16 broadcast/discovery/ACK/reentry, DDE sender conversion and atom lifetime');
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
