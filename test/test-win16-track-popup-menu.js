'use strict';
// Public Win16 USER416 compatibility: authored NE instructions and real IAT.
// Popup tracking retains its 16-byte Pascal frame until selection/dismissal.
// Normal WM_COMMAND is retrieved after return; RETURNCMD suppresses it.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#trackpopupmenu
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-trackpopupmenu
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const root=__dirname+'/..';
const {bootRenderHarness}=require(root+'/test/render-helper');
const {modalImage}=require(root+'/test/helpers/ne-modal-destroy-image');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function image({flags=0,invalid=false,peekMessage=0x111}={}){
 const b=Buffer.from(modalImage().b),c=[],relocs=[],refs=[],labels={};b.fill(0,0x200);
 const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
 const push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o+0x200);};
 const save=o=>{emit(0xa3);word(o+0x200);};
 const store=(o,v)=>{emit(0xc7,6);word(o+0x200);word(v);};
 const sreg=(op,o)=>{emit(0x8c,op);word(o+0x200);};
 const api=o=>{emit(0x9a);relocs.push({at:c.length,o});word(0xffff);word(0);};
 const far=n=>{emit(0x0e,0x68);refs.push({at:c.length,n});word(0);};
 // Real native owner, then an ordinary far WNDPROC subclass.
 emit(0x1e);push(0x100);emit(0x1e);push(0x120);push(0x1000);push(0);
 for(const v of [10,10,160,100,0,0])push(v);
 emit(0x1e);push(0);push(0);api(41);save(2);
 mem(2);push(0xfffc);far('wndproc');api(136);
 api(151);save(0);mem(0);push(0);push(731);emit(0x1e);push(0x140);api(411);
 emit(0x8b,0xc4);save(0x20);sreg(0x1e,0x24);sreg(0x06,0x28);sreg(0x0e,0x34);sreg(0x16,0x38);
 emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
 if(invalid)push(0);else mem(0);
 push(flags);push(40);push(40);push(0);mem(2);push(0);push(0);api(416);save(4);
 emit(0x8b,0xc4);save(0x22);
 sreg(0x1e,0x26);sreg(0x06,0x2a);sreg(0x0e,0x36);sreg(0x16,0x3a);
 for(const[op,o]of[[0x2e,0x2c],[0x1e,0x2e],[0x36,0x30],[0x3e,0x32]]){emit(0x89,op);word(0x200+o);}
 store(0x7c,0x1234);mem(0);api(152);save(6);
 // Retrieve the selected command through public PeekMessage, then dispatch.
 // The callback records whether TrackPopupMenu had already returned.
 emit(0x1e);push(0x300);mem(2);push(peekMessage);push(peekMessage);push(1);api(109);save(0xe);
 emit(0x85,0xc0,0x74,9,0x1e);push(0x300);api(114);
 store(0x7e,0x600d);emit(0xeb,0xfe);
 labels.wndproc=c.length;
 emit(0x55,0x8b,0xec,0x81,0x7e,12,0x11,1,0x75,16);
 emit(0xff,6,8,2,0x8b,0x46,10,0xa3,10,2,0xa1,0x7c,2,0xa3,12,2);
 emit(0x33,0xc0,0x33,0xd2,0xc9,0xca,10,0);
 for(const r of refs){c[r.at]=labels[r.n]&255;c[r.at+1]=labels[r.n]>>>8;}
 assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
 relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.o,p+6);});
 for(const[o,s]of[[0x100,'STATIC'],[0x120,'Popup lifetime'],[0x140,'Coal power plant']])b.write(s+'\0',0x1800+o);
 return{b,relocs};
}
async function main(){
 const modulePath=process.env.WINE_TEST_WASM||root+'/build/wine-assembly.wasm';
 const bytes=fs.readFileSync(modulePath),module=new WebAssembly.Module(bytes),results=[];
 for(const scenario of [{name:'normal choice',flags:0,key:13,expected:1,command:731},
 {name:'normal dismissal',flags:0,key:27,expected:1,command:0},
 {name:'return-command choice',flags:0x100,key:13,expected:731,command:0},
 {name:'return-command dismissal',flags:0x100,key:27,expected:0,command:0},
 {name:'no-notify choice',flags:0x80,key:13,expected:1,command:0},
 {name:'invalid menu',flags:0,invalid:true,expected:0,command:0}]){
 const fixture=image(scenario);
 const h=await bootRenderHarness({fonts:'none',prebuiltModule:module});
 try{
  const e=h.exports;new Uint8Array(h.memory.buffer).set(fixture.b,e.get_staging());
  assert(e.load_ne(fixture.b.length));const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3);
  const get=o=>e.guest_read8(data+0x200+o)|(e.guest_read8(data+0x200+o+1)<<8);
  const read=p=>e.guest_read8(p)|(e.guest_read8(p+1)<<8);
  for(const r of fixture.relocs){const off=read(code+r.at);assert.equal(read(code+r.at+2),e.win16_thunk_sel());assert.equal(e.win16_thunk_module(off),2);assert.equal(e.win16_thunk_ordinal(off),r.o);}
  let rounds=0;for(;rounds<40&&!get(0x7e);rounds++){e.clear_yield();e.run(500);if(e.menu_track_parked())break;}
  const before={marker:get(0x7e),menu:get(0),owner:get(2),returned:get(4),destroyed:get(6),commands:get(8),command:get(10),spBefore:get(0x20),spAfter:get(0x22),openTop:e.menu_open_top(),openOwner:e.menu_open_hwnd(),parked:e.menu_track_parked(),yieldReason:e.get_yield_reason(),rounds};
  const result={at:new Date().toISOString(),scenario:scenario.name,modulePath,moduleSha256:hash(bytes),fixtureSha256:hash(fixture.b),publicImports:fixture.relocs.map(r=>r.o),before};
  console.log(JSON.stringify(result));
  assert(before.owner&&before.menu,'public owner/menu created');
  if(!scenario.invalid){
   assert.equal(before.marker,0,'TrackPopupMenu must retain caller until ordinary user choice or dismissal');
   assert.equal(before.commands,0);assert.equal(before.parked,1);assert.equal(before.yieldReason,8);
   const pendingSP=e.get_esp();
   for(let i=0;i<3;i++){e.clear_yield();e.run(500);assert.equal(get(0x7e),0);assert.equal(e.get_esp(),pendingSP);}
   assert.equal(e.menu_handle_key_open(40),1);assert.equal(e.menu_handle_key_open(scenario.key),1);
  }
  for(let n=0;n<40&&!get(0x7e);n++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d);assert.equal(get(8),scenario.command?1:0,'selected WM_COMMAND count');
  if(scenario.command){assert.equal(get(10),scenario.command);assert.equal(get(12),0x1234,'command after TrackPopupMenu returned');}
  assert.equal(get(4),scenario.expected);assert.equal(get(6),1);assert.equal(get(0x20),get(0x22),'exact Pascal stack');
  for(const[a,b]of[[0x24,0x26],[0x28,0x2a],[0x34,0x36],[0x38,0x3a]])assert.equal(get(a),get(b),'selector preserved');
  assert.deepEqual([0x2c,0x2e,0x30,0x32].map(get),[0x4d4d,0x5a5a,0x6b6b,0x7c7c],'nonvolatile registers');
  assert.equal(e.menu_track_parked(),0);assert.equal(e.menu_open_top(),-1);
  results.push({...result,returned:get(4),commands:get(8),command:get(10)});
 }finally{h.hostCtx.stopAudio?.();}
 }
 console.log(JSON.stringify({result:'PASS',cases:results.length,results}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={image};
