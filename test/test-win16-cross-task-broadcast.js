'use strict';
// Emulator compatibility diagnostic: authored NE tasks, relocated public imports.
const fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const root=require('path').resolve(__dirname,'..'),{modalImage}=require('./helpers/ne-modal-destroy-image');
function image(child,mode){
 const {b}=modalImage();b.fill(0,0x200);const c=[],rel=[],refs=[],labels={};
 const emit=(...a)=>c.push(...a),word=x=>emit(x&255,x>>>8&255),push=x=>{emit(0x68);word(x)},mem=x=>{emit(0xff,0x36);word(x)},save=x=>{emit(0xa3);word(x)},set=(o,v)=>{emit(0xc7,6);word(o);word(v)},ptr=x=>{emit(0x1e);push(x)},label=x=>labels[x]=c.length;
 const api=(o,m=1)=>{emit(0x9a);rel.push({at:c.length,o,m});word(65535);word(0)},ref=x=>{refs.push({at:c.length,x});word(0)},jmp=(op,x)=>{if(op!==0xeb)emit(op^1,3);emit(0xe9);refs.push({at:c.length,x,relative:true});word(0)};
 emit(0x89,0x3e,0,0,0xb8);ref('proc');save(0x82);emit(0x8c,0xc8);save(0x84);emit(0xa1,0,0);save(0x8a);set(0x96,0xc0);emit(0x8c,0xd8);save(0x98);ptr(0x80);api(57);save(2);
 const create=(out,cls=0xc0)=>{ptr(cls);push(0);push(0);push(0x8800);push(0);push(0);push(0);push(40);push(30);push(0);push(0);mem(0);push(0);push(0);api(41);save(out)};
 create(4);
 if(!child){
  // Modeless dialog with the same FAR procedure; actual USER219 template.
  push(0);push(0);push(64);api(15,2);save(0x10);emit(0x8e,0xc0);const template=Buffer.alloc(64);template.writeUInt32LE(0x88000080);template.writeUInt16LE(60,9);template.writeUInt16LE(40,11);template.write('Broadcast dialog\0',15);for(let o=0;o<64;o+=2){emit(0x26,0xc7,6);word(o);word(template.readUInt16LE(o));}emit(0x1e,0x07);mem(0);mem(0x10);push(0);push(0);emit(0x0e,0x68);ref('proc');api(219);save(6);
  if(mode==='native')create(0x40,0x180);ptr(0xe0);push(5);api(166,2);save(8);
 }else{
  if(mode==='broadcast')push(65535);else{if(mode==='normal'||mode==='failure')ptr(0xd0);else{push(0);push(0)}if(mode==='dialog')ptr(0x140);else{push(0);push(0)}api(50);save(6);mem(6)}
  push(mode==='failure'?0xc002:0xc001);push(0x1234);push(0xabcd);push(0x5678);api(111);save(0x12);emit(0x89,0x16,0x14,0);
 }
 set(0x7e,0x600d);label('idle');emit(0xeb,0xfe);
 label('proc');emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);emit(0x81,0x7e,12,2,0xc0);jmp(0x75,'ordinary');emit(0x0e,0x1f,0x0f,0x0b);label('ordinary');
 emit(0x81,0x7e,12,3,0xc0);jmp(0x75,'notAck');emit(0xff,6,0x30,0,0x8c,0xd8);save(0x32);emit(0x8c,0xd0);save(0x34);emit(0xb8,0x21,0x43,0xba,0x65,0x87);jmp(0xeb,'ret');label('notAck');emit(0x81,0x7e,12,1,0xc0);jmp(0x75,'other');
 emit(0xff,6,0x20,0,0x8c,0xd8);save(0x22);emit(0x8c,0xd0);save(0x24);emit(0x8b,0xc4);save(0x26);emit(0x8b,0x46,10);save(0x28);emit(0x8b,0x46,6);save(0x2a);emit(0x8b,0x46,8);save(0x2c);
 if(!child&&(mode==='nested'||mode==='worker')){ptr(0x160);push(0);push(0);api(50);emit(0x50);push(0xc003);push(0);push(0);push(0);api(111);save(0x36);emit(0x89,0x16,0x38,0);}
 emit(0xb8,0x78,0x56,0xba,0x34,0x12);jmp(0xeb,'ret');
 label('other');emit(0xb8,1,0,0x33,0xd2);label('ret');emit(0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
 for(const r of refs){const v=r.relative?labels[r.x]-r.at-2:labels[r.x];c[r.at]=v&255;c[r.at+1]=v>>>8&255}assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(rel.length,0x1200);rel.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.m,p+4);b.writeUInt16LE(r.o,p+6)});
 b.write((child?'BCASTCHILD':'BCASTOWNER')+'\0',0x18c0);b.write('BCASTOWNER\0',0x18d0);b.write('CHILD.EXE\0',0x18e0);
 b.writeUInt32LE(0x88000080,0x1900);b.writeUInt16LE(60,0x1909);b.writeUInt16LE(40,0x190b);b.write('Broadcast dialog\0',0x190f);b.write('Broadcast dialog\0',0x1940);b.write('BCASTCHILD\0',0x1960);b.write('STATIC\0',0x1980);
 return b;
}

const mode=process.argv[2];
if(!mode){for(const m of ['normal','dialog','broadcast','failure','host','identity','nested','worker','native']){const r=require('child_process').spawnSync(process.execPath,[__filename,m],{stdio:'inherit',env:process.env,timeout:30000});assert.equal(r.status,0,m);}console.log('PASS Win16 cross-task delivery, dialog, broadcast, failure restoration and receiver identity');}
else (async()=>{
 const mod=new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM||root+'/build/wine-assembly.wasm'));
 const calls=[];let e;const childImage=image(true,mode==='failure'?'failure':mode==='normal'?'normal':mode==='dialog'?'dialog':'broadcast');
 const harness=await require('./render-helper').bootRenderHarness({prebuiltModule:mod,fonts:'none',extraHostOverrides:{process_ctl:()=>-1,win16_stage_module:(name,id)=>{new Uint8Array(harness.memory.buffer).set(childImage,e.win16_dll_staging(id));return childImage.length},create_thread:(...a)=>{calls.push(a);return 2},crash_unimplemented:(...a)=>{throw Error('UNIMPLEMENTED '+a[0])}}});
 const memory=harness.memory,u=new Uint8Array(memory.buffer),imports={host:harness.host};e=harness.exports;harness.hostCtx.vfs.files.set("c:\\child.exe",{data:childImage,attrs:0x20});harness.hostCtx.vfs.files.set("c:\\windows\\child.exe",{data:childImage,attrs:0x20});
 const parent=image(false,mode);u.set(parent,e.get_staging());assert(e.load_ne(parent.length));const pdata=e.win16_seg_base_of(3),get=(x,o)=>x.guest_read8(o)|(x.guest_read8(o+1)<<8);
 for(let i=0;i<50&&get(e,pdata+0x7e)!==0x600d;i++){e.clear_yield();e.run(1000)}assert.equal(get(e,pdata+0x7e),0x600d);assert.equal(calls.length,1);

 if(mode==='worker'){
  const {GuestThreadHost}=require('../lib/guest-thread-host');
  const owner=new GuestThreadHost({localMainExports:()=>e}),remote=new GuestThreadHost({memory,module:mod,hostImports:harness.host,sigs:require('../lib/host-import-sigs.generated.json').sigs,workerUrl:path.resolve(root,'lib/guest-worker.js'),clockIntervalMs:0});
  await remote.start();owner.linkForWin32Tid=tid=>tid===1?owner._localLink:tid===2?remote.link:null;
  try{
   await remote.callExport('init_thread',1,0,0,0,0,0,0,0);await remote.callExport('set_hwnd_base',0x18001);
   const stack=await remote.callExport('guest_stack_alloc',4096);await remote.callExport('guest_write32',stack+4092,calls[0][1]);await remote.callExport('guest_write32',stack+4088,0);await remote.callExport('set_esp',stack+4088);await remote.callExport('set_eip',calls[0][0]);
   let r=await remote.link.slice(1000),deliveries=0;
   while(r.yieldReason===10||r.yield===10){
    const request={targetTid:r.sendTargetTid,hwnd:r.sendHwnd,msg:r.sendMsg,wparam:r.sendWparam,lparam:r.sendLparam,postKind:r.sendPostKind,win16Identity:r.sendWin16Identity};
    assert(request.win16Identity?.some(Boolean),'real Worker slice carries identity');
    const result=await owner.resolveThreadSend(remote.link,request);assert.equal(result>>>0,0x12345678);
    r=await remote.link.slice(1000);assert(!r.trapped);assert(++deliveries<=2);
   }
   assert.equal(deliveries,2);assert.equal(get(e,pdata+0x20),2);
   const cdata=await remote.callExport('win16_seg_base_of',3);
   const ds=await remote.callExport('win16_sreg',3),ss=await remote.callExport('win16_sreg',2);
   assert.equal(get(e,cdata+0x30),2,'real nested sends entered child Worker twice');assert.equal(get(e,cdata+0x32),ds);assert.equal(get(e,cdata+0x34),ss);
   assert.equal(get(e,pdata+0x36),0x4321);assert.equal(get(e,pdata+0x38),0x8765);
   assert.equal(await remote.callExport('get_sync_msg_depth'),0);assert.equal(owner._localSendFrames.length,0);
   const h=Array.from({length:16},(_,i)=>e.wnd_slot_hwnd(i)).find(h=>h&&e.get_window_thread(h)===2),proc=e.wnd_get_proc_export(h);
   const identity=[e.native_window_generation_word(h,0),e.native_window_generation_word(h,1),proc,proc];
   const state=async()=>Promise.all([0,1,2,3,4,5].map(i=>remote.callExport('win16_sreg',i)).concat(['get_esp','get_eip','get_sync_msg_depth'].map(n=>remote.callExport(n))));
   const saved=await state(),token=()=>remote.link.nextThreadSendFrameToken=(remote.link.nextThreadSendFrameToken||0)+1;
   const stale=identity.slice();stale[0]^=1;const refused=await remote.link.dispatchThreadSend({frameToken:token(),hwnd:h,msg:0xc003,wparam:0,lparam:0,win16Identity:stale});assert(refused.done);assert.equal(refused.result,0);assert.deepEqual(await state(),saved);
   const frameToken=token(),fault=await remote.link.dispatchThreadSend({frameToken,hwnd:h,msg:0xc002,wparam:0,lparam:0,win16Identity:identity});assert(fault.trapped);assert.notDeepEqual(await state(),saved);assert((await remote.link.abortThreadSendDispatch(true,frameToken)).aborted);assert.deepEqual(await state(),saved,'Worker failure restores every segment, stack, continuation and depth');
   console.log('PASS actual Worker root/nested identity, stale refusal and failed receiver cleanup', {deliveries,ds,ss});
  }finally{await remote.stop();await owner.stop();}
  return;
 }
 const child=(await WebAssembly.instantiate(mod,imports)).exports;child.init_thread(1,0,0,0,0,0,0,0);child.set_hwnd_base(0x18001);const stack=child.guest_stack_alloc(4096);child.guest_write32(stack+4092,calls[0][1]);child.guest_write32(stack+4088,0);child.set_esp(stack+4088);child.set_eip(calls[0][0]);
 for(let i=0;i<20;i++){child.run(1000);if(child.get_yield_reason()===10)break;}
 assert.equal(child.get_yield_reason(),10,'public foreign send parks, including broadcast/dialog');
 const {ThreadManager}=require('../lib/thread-manager'),tm=Object.create(ThreadManager.prototype);tm.mainInstance={exports:e};tm.threads=new Map([[1,{tid:1,state:'active',instance:{exports:child}}]]);tm._renderSendTargets=new Set();
 const req=x=>({targetTid:x.get_send_target_tid(),hwnd:x.get_send_hwnd(),msg:x.get_send_msg(),wparam:x.get_send_wparam(),lparam:x.get_send_lparam(),postKind:0,win16Identity:x.get_send_win16_identity?[0,1,2,3].map(i=>x.get_send_win16_identity(i)):null});
 const context=x=>({segments:[0,1,2,3,4,5].map(i=>x.win16_sreg(i)),sp:x.get_esp(),ip:x.get_eip(),bp:x.get_ebp(),bx:x.get_ebx(),si:x.get_esi(),di:x.get_edi(),depth:x.get_sync_msg_depth()});
 const before=context(e),count=()=>get(e,pdata+0x20),identity=req(child);
 assert.equal(e.get_window_thread(identity.hwnd),1);assert.notEqual(e.win16_sreg(3),child.win16_sreg(3));assert.notEqual(e.win16_sreg(2),child.win16_sreg(2));
 if(mode==='identity'){
  assert(identity.win16Identity,'transport identity exported');
  for(const field of [0,1,2,3]){const r={...identity,win16Identity:identity.win16Identity.slice()};r.win16Identity[field]^=1;assert.equal(tm._dispatchCooperativeSend(e,r,0,1),0);assert.equal(count(),0);assert.deepEqual(context(e),before);}
  // Correct identity at a wrong receiver must not enter even a live FAR proc.
  const childBefore=context(child);assert.equal(tm._dispatchCooperativeSend(child,identity,0,2),0);assert.equal(count(),0);assert.deepEqual(context(child),childBefore);
 }
 const {GuestThreadHost}=require('../lib/guest-thread-host');
 const host=new GuestThreadHost({localMainExports:()=>e}),other=new GuestThreadHost({localMainExports:()=>child});
 host.linkForWin32Tid=tid=>tid===1?host._localLink:tid===2?other._localLink:null;
 let deliveries=0;
 for(let rounds=0;rounds<16&&child.get_yield_reason()===10;rounds++){
  const request=req(child);let answer;
  if(mode==='host'||mode==='nested'||mode==='native')answer=await host.resolveThreadSend(null,request);
  else answer=tm._dispatchCooperativeSend(e,request,0,1);
  assert.equal(typeof answer,'number');
  if(mode==='failure')assert.equal(answer,0);else assert.equal(answer>>>0,mode==='native'&&(request.win16Identity[2]>>>0)>=0xfffe0000?0:0x12345678,'real receiver DX:AX/native result');
  assert.deepEqual(context(e),before,'receiver context balanced after actual return or abort');
  child.complete_thread_send(answer);child.run(1000);deliveries++;
 }
 assert(deliveries>0&&deliveries<=(mode==='native'?3:2));assert.equal(host._localSendFrames.length,0);assert.equal(tm._renderSendTargets.size,0);
 if(mode==='native')assert.equal(deliveries,3,'native foreign recipient delivered as well as both FAR procedures');
 if(mode==='nested'){const cdata=child.win16_seg_base_of(3);assert.equal(get(e,cdata+0x30),2);assert.equal(get(e,cdata+0x32),child.win16_sreg(3));assert.equal(get(e,cdata+0x34),child.win16_sreg(2));assert.equal(get(e,pdata+0x36),0x4321);assert.equal(get(e,pdata+0x38),0x8765);}
 if(mode==='failure'){const fault=await host._dispatchLocalThreadSend({...identity,frameToken:1});assert(fault.trapped);await host._abortLocalThreadSend(true,1);assert.deepEqual(context(e),before);assert.equal(count(),0);}else {assert.equal(count(),['normal','dialog'].includes(mode)?1:2,'both foreign FAR and DIALOG receive broadcast');assert.equal(get(e,pdata+0x22),before.segments[3]);assert.equal(get(e,pdata+0x24),before.segments[2]);assert.deepEqual([get(e,pdata+0x28),get(e,pdata+0x2a),get(e,pdata+0x2c)],[0x1234,0x5678,0xabcd]);}
 console.log('PASS',mode,{deliveries,count:count(),receiverDS:before.segments[3],receiverSS:before.segments[2],senderDS:child.win16_sreg(3),senderSS:child.win16_sreg(2)});
})().catch(err=>{console.error(err);process.exitCode=1;});
