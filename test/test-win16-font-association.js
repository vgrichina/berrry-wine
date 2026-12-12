'use strict';
// Public NE resource/API contract. No added exports, source replacement, or game.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {neLifecycleImage}=require('./helpers/ne-lifecycle-image');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {MiniPe}=require('./helpers/mini-pe');

function image(){
 const b=Buffer.alloc(0x3000),n=0x80,w=(p,v)=>b.writeUInt16LE(v&65535,p);
 neLifecycleImage().copy(b,0,0,0x200);
 for(const [o,v]of [[12,1],[18,0x100],[24,0xff00],[26,2],[30,2],[0x24,0x100],
  [0x42,0x1000],[0x44,0x100],[0x46,0x1000],[0x48,0x200],[0x4a,0x800],[0x4e,0],
  [0x90,0],[0x92,5]])w(n+o,v);
 b[n+0xb0]=4;b.write('USER',n+0xb1);b[n+0xb5]=3;b.write('GDI',n+0xb6);
 b.fill(0,0x200); b.fill(0xa5,0x2100,0x2800);
 for(let k=0;k<4;k++)w(0x2140+k*0x100,0);
 // Four integer RT_DIALOG entries: default, requested font, independent sibling,
 // and the stock UI face explicitly requested by an 8pt template.
 w(n+0x100,4);w(n+0x102,0x8005);w(n+0x104,4);
 for(let k=0;k<4;k++){
  const p=n+0x10a+k*12;w(p,0x280+k*0x20);w(p+2,0x20);w(p+4,0x30);w(p+6,0x8001+k);
  const t=[],u16=x=>t.push(x&255,x>>>8&255),u32=x=>{u16(x);u16(x>>>16);},str=s=>t.push(...Buffer.from(s),0);
  u32(0x80c80080|(k?0x40:0));t.push(2);[0,0,120,80].forEach(u16);t.push(0,0);str('API font contract');
  if(k){u16(k===3?8:20);str(k===3?'MS Sans Serif':'Courier New');}
  for(const [id,cls]of [[10,0x82],[11,0x81]]){
   [8,id===10?8:32,64,14,id].forEach(u16);u32(0x50000000);t.push(cls);str('Independent control');t.push(0);
  }
  b.set(t,0x2800+k*0x200);
 }
 const c=[],labels={},refs=[],rel=[];
 const emit=(...a)=>c.push(...a),word=x=>emit(x&255,x>>>8&255),push=x=>{emit(0x68);word(x);};
 const label=n=>{assert.equal(labels[n],undefined);labels[n]=c.length;};
 const ref=(n,relative=false)=>{refs.push({at:c.length,n,relative});word(0);};
 const near=n=>{emit(0xe8);ref(n,true);};
 const jump=n=>{emit(0xe9);ref(n,true);};
 const api=(o,m=1)=>{emit(0x9a);rel.push({at:c.length,o,m});word(65535);word(0);};
 const save=o=>{emit(0xa3);word(o);},load=o=>{emit(0xff,0x36);word(o);};
 const put=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
 const rs=o=>{emit(0x89,0x84);word(o);}; // [SI+offset] = AX
 const rp=o=>{emit(0xff,0xb4);word(o);};
 const outptr=o=>{emit(0x1e,0x8b,0xc6,0x05);word(o);emit(0x50);};
 const msg=(h,m,wp=0)=>{rp(h);push(m);if(typeof wp==='string')load(Number(wp));else push(wp);push(0);push(0);api(111);};
 const object=(h,dst,result)=>{rp(h);push(50);outptr(dst);api(82,2);rs(result);};
 // Deliberately allocate a stock font before any HWND, so raw low words cannot
 // accidentally name a font even in an incorrectly truncated implementation.
 push(13);api(87,2);save(0x10);load(0x10);push(50);emit(0x1e);push(0x800);api(82,2);save(0x12);
 emit(0xbb,0x5a,0x5a,0xbd,0x6d,0x6d,0xbf,0x7c,0x7c);
 emit(0x8b,0xc4);save(0x20);emit(0x8c,0xd8);save(0x24);emit(0x8c,0xc0);save(0x26);
 for(let k=0;k<4;k++){
  emit(0xbe);word(0x100+k*0x100);emit(0x89,0x36,0,0);
  push(0);push(0);push(1+k);if(k)load(0x100);else push(0);
  emit(0x0e,0x68);ref('dialog');api(89);rs(0x30);
  emit(0x8b,0xc4);rs(0x32);
 }
 // Manual valid stock association: round trip must use the SAME narrow HFONT.
 emit(0xbe,0,2);msg(2,0x30,'16');msg(2,0x31);rs(0x34);object(0x34,0x1000,0x36);
 // SendDlgItemMessage must cross exactly the same HFONT boundary.
 rp(0);push(10);push(0x30);load(0x10);push(0);push(0);api(101);
 rp(0);push(10);push(0x31);push(0);push(0);push(0);api(101);rs(0x54);
 // Restoring template font affects only the first control.
 rp(2);push(0x30);rp(8);push(0);push(0);api(111);
 msg(2,0x31);rs(0x38);msg(4,0x31);rs(0x3a);
 // A different, supported font detects wrong-but-valid handle association.
 push(10);api(87,2);save(0x14);msg(2,0x30,'20');msg(2,0x31);rs(0x3c);
 object(0x3c,0x1040,0x3e);rp(2);push(0x30);rp(8);push(0);push(0);api(111);
 // Guest far procedures own their DX:AX results. Never narrow those again.
 rp(4);push(0xfffc);emit(0x0e,0x68);ref('opaque');api(136);rs(0x56);emit(0x89,0x94,0x58,0);
 msg(4,0x31);rs(0x4e);emit(0x89,0x94,0x50,0);
 rp(4);push(0xfffc);rp(0x58);rp(0x56);api(136);
 // Destroy one dialog, then query its old font BEFORE an allocation can reuse it.
 rp(0);api(53);save(0x40);object(8,0x1080,0x52);
 emit(0xbe,0,3);object(8,0x10c0,0x44);msg(2,0x31);rs(0x46);
 emit(0xbe,0,1);near('query'); // untouched no-font owner
 for(const r of [0x300,0x400,0x100]){load(r);api(53);}
 load(0x10);push(50);emit(0x1e);push(0x1100);api(82,2);save(0x48);
 emit(0x8b,0xc4);save(0x22);emit(0x89,0x1e,0x28,0,0x89,0x2e,0x2a,0,0x89,0x3e,0x2c,0);
 emit(0x89,0x36,0x54,0);
 emit(0x8c,0xd8);save(0x2e);emit(0x8c,0xc0);save(0x50);
 put(0x7e,0x600d);emit(0xeb,0xfe);
 label('dialog');emit(0x55,0x8b,0xec,0x53,0x56,0x57,0x06);
 emit(0x8b,0x36,0,0,0x83,0x7e,12,0x30,0x74,3);jump('notSetFont');
 emit(0xff,0x84,0x40,0,0x8b,0x46,10);rs(0x42);
 object(0x42,0x1200,0x44);emit(0x8b,0x84,0,0x12);rs(0x48);
 // A nested no-font dialog during WM_SETFONT must not replace pending init.
 push(0);push(0);push(1);emit(0xff,0x76,14);push(0);push(0);api(89);rs(0x4c);
 emit(0x50);api(53);jump('callbackReturn');
 label('notSetFont');emit(0x81,0x7e,12,0x10,1,0x74,3);jump('callbackReturn');
 emit(0x8b,0x36,0,0,0x8b,0x46,14);rs(0);emit(0x8b,0x46,12);rs(0x2a);
 emit(0x8c,0xd8);rs(0x2c);emit(0x8c,0xc8);rs(0x2e);
 near('query');
 label('callbackReturn');emit(0xb8,1,0,0x33,0xd2,0x07,0x5f,0x5e,0x5b,0xc9,0xca,10,0);
 label('opaque');emit(0xb8,0xcd,0xab,0xba,0x34,0x12,0xca,10,0);
 label('query');
 for(const [id,dst]of [[10,2],[11,4]]){rp(0);push(id);api(91);rs(dst);}
 for(const [h,dst]of [[0,6],[2,8],[4,10]]){msg(h,0x31);rs(dst);emit(0x89,0x94);word(dst+0x10);}
 object(8,0x60,12);
 rp(2);api(66);rs(14);rp(14);rp(8);api(45,2);rs(0x1c);
 rp(14);outptr(0xa0);api(93,2);rs(0x1e);
 rp(14);emit(0x1e);push(0x780);push(52);api(91,2);rs(0xd0);emit(0x89,0x94);word(0xd2);
 rp(14);rp(0x1c);api(45,2);rp(2);rp(14);api(68);
 rp(2);outptr(0xe0);api(33);emit(0xc3);
 for(const r of refs){assert.notEqual(labels[r.n],undefined);const v=r.relative?labels[r.n]-r.at-2:labels[r.n];c[r.at]=v&255;c[r.at+1]=v>>>8&255;}
 assert(c.length<0x1000);assert(0x1202+rel.length*8<0x2000);b.set(c,0x200);w(0x1200,rel.length);
 rel.forEach((r,i)=>{const p=0x1202+8*i;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,r.m);w(p+6,r.o);});
 b.write('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',0x2780);
 return b;
}
async function win32(){
 const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
 const {exports:e,memory}=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(bytes)});
 const p=new MiniPe({imports:{'USER32.dll':['CreateDialogIndirectParamA','GetDlgItem','SendMessageA','DestroyWindow'],'GDI32.dll':['GetObjectA']}});
 function template(font){
  const a=[],w=x=>a.push(x&255,x>>>8&255),d=x=>{w(x);w(x>>>16);},str=s=>{for(const ch of s)w(ch.charCodeAt(0));w(0);};
  d(0x80c80080|(font?0x40:0));d(0);w(1);[0,0,120,80].forEach(w);w(0);w(0);str('Win32 control');
  if(font){w(20);str('Courier New');}while(a.length%4)a.push(0);
  d(0x50000000);d(0);[8,8,64,14,10].forEach(w);w(65535);w(0x82);str('Control');w(0);return Buffer.from(a);
 }
 p.data('plain',template(false));p.data('font',template(true));p.data('out',256);
 const write=o=>p.storeEax(p.addr('out')+o);
 p.label('entry');
 for(const [name,index]of [['plain',0],['font',1]]){
  const out=p.addr('out')+index*128;
  [0,0,0,p.addr(name),0].forEach(v=>p.push(v));p.callImport('CreateDialogIndirectParamA');write(index*128);
  p.push(10);p.pushMem(out);p.callImport('GetDlgItem');write(index*128+4);
  p.push(0);p.push(0);p.push(0x31);p.pushMem(out+4);p.callImport('SendMessageA');write(index*128+8);
  p.push(out+16);p.push(60);p.pushMem(out+8);p.callImport('GetObjectA');write(index*128+12);
  p.pushMem(out);p.callImport('DestroyWindow');
 }
 p.movEax(0x600d);p.ret();
 const pe=p.build('entry');new Uint8Array(memory.buffer).set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));
 assert.equal(e.is_win16(),0);const stack=e.guest_alloc(4096)+2048;e.guest_write32(stack,0);e.set_esp(stack);e.clear_yield();
 for(let i=0;i<100&&e.get_eip();i++)e.run(500);
 assert.equal(e.get_eip(),0);assert.equal(e.get_eax(),0x600d);assert.equal(e.get_esp(),stack+4);
 const r=o=>e.guest_read32(p.addr('out')+o)>>>0;
 assert.equal(r(8),0,'Win32 no-font remains NULL');assert.equal(r(12),0);
 assert(r(136)>65535,'Win32 keeps canonical full HFONT');assert.equal(r(140),60);
 assert.equal(r(144)|0,-27);const face=String.fromCharCode(...Array.from({length:32},(_,i)=>e.guest_read8(p.addr('out')+172+i))).split('\0')[0];
 assert.equal(face,'Courier New');console.log('PASS Win32 requested/no-font controls, canonical usable HFONT');
}
async function child(tid){
 const file=process.env.WINE_TEST_WASM;
 const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
 const module=new WebAssembly.Module(bytes), observations=[];let e;
 const h=await bootRenderHarness({prebuiltModule:module,beforeInstantiate:(_ctx,host)=>{
  for(const name of ['dialog_loaded','get_text_metrics']){const original=host[name];host[name]=(...a)=>{
   observations.push({api:name,mode:e.is_win16(),tid:e.get_current_thread_id()});return original(...a);
  };}
 }}); e=h.exports;
 const b=image();new Uint8Array(h.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length)>0);
 // init_thread selects a register bank; it does not migrate the NE loader's
 // initial registers into that bank. Preserve the actual loaded context.
 const registers=Object.fromEntries(['eax','ebx','ecx','edx','esp','ebp','esi','edi'].map(n=>[n,e['get_'+n]() ]));
 e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),1);
 for(const [name,value]of Object.entries(registers))e['set_'+name](value);
 assert.equal(e.get_esp(),registers.esp);
 assert.equal(e.get_current_thread_id(),tid);assert.equal(e.is_win16(),1);
 for(const p of [registers.esp-2048,registers.esp])for(let i=0;i<16;i++)e.guest_write8(p+i,0x5c);
 const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8);
 let rounds=0;while(rounds++<200&&get(0x7e)!==0x600d){e.clear_yield();e.run(300);}
 assert.equal(get(0x7e),0x600d,'bounded genuine NE API completion');
 const failures=[];const eq=(a,b,m)=>{try{assert.deepEqual(a,b,m);}catch(x){failures.push(x.message);}};
 const face=o=>String.fromCharCode(...Array.from({length:32},(_,i)=>e.guest_read8(base+o+18+i))).split('\0')[0];
 const records=[];
 for(let k=0;k<4;k++){
  const r=0x100+k*0x100, at=o=>get(r+o),bx=Math.floor((Math.floor(at(0xd0)/26)+1)/2),by=at(0xa0);
  records.push({k,hwnd:at(0),font:[at(6),at(8),at(10)],object:at(12),height:(at(0x60)<<16)>>16,face:face(r+0x60),metrics:[bx,by],control:[at(0xe4),at(0xe6)]});
  eq(at(0x2a),0x110,'actual WM_INITDIALOG callback');
  eq(at(0x40),k?1:0,'DS_SETFONT notification before init only when requested');
  if(k){eq(at(0x42),at(8),'notification and query name SAME usable font');eq(at(0x44),50,'notification font usable during WM_SETFONT');eq((at(0x48)<<16)>>16,k===3?-11:-27,'notification font requested height');}eq(at(0x2c),get(0x24),'callback DS');
  eq(at(0x30),at(0),'CreateDialog returns callback HWND');eq(at(0x32),get(0x20),'Pascal cleanup');
  eq([at(0x16),at(0x18),at(0x1a)],[0,0,0],'WM_GETFONT has no high-word residue');
  if(!k){eq([at(6),at(8),at(10)],[0,0,0],'DS_SETFONT absent');eq([at(0xe4),at(0xe6)],[128,28],'default 8x16 units');}
  else {
   eq(at(12),50,'returned HFONT usable by public GetObject');eq((at(0x60)<<16)>>16,k===3?-11:-27,'requested signed LOGFONT height');
   eq(face(r+0x60),k===3?'MS Sans Serif':'Courier New','requested LOGFONT face');
   eq(at(6),at(8),'dialog/control same association');eq(at(10),at(8),'both native controls get font');
   eq(at(8)>=0x100,true,'canonical HFONT narrowed through table');eq(at(0x1e),1,'usable font metrics');
   eq(by>0&&bx>0,true,'nonzero font metrics/extent');
   eq([at(0xe4),at(0xe6)],[Math.floor(64*bx/4),Math.floor((14*by+4)/8)],'control dimensions use requested font metrics');
  }
  for(const [lo,hi]of [[0x5c,0x60],[0x92,0xa0],[0xbf,0xd0],[0xd4,0xe0],[0xe8,0x100]])
   eq(Array.from({length:hi-lo},(_,i)=>e.guest_read8(base+r+lo+i)),Array(hi-lo).fill(0xa5),'API output canaries');
 }
 eq(get(0x12),50,'supported stock font GetObject control');
 eq(get(0x234),get(0x10),'WM_SETFONT/GETFONT exact valid stock handle roundtrip');eq(get(0x236),50,'stock association usable');
 eq(get(0x254),get(0x10),'SendDlgItemMessage exact stock-font roundtrip');
 eq([get(0x24e),get(0x250)],[0xabcd,0x1234],'guest far WM_GETFONT result retained as DX:AX');
 eq([get(0x238),get(0x23a)],[get(0x208),get(0x208)],'restore preserves both control associations');
 eq(get(0x23c),get(0x14),'wrong-but-valid font distinguishes association');eq(get(0x23e),50,'alternate stock font usable');
 eq(get(0x10)!==get(0x14),true,'independent supported fonts');eq(get(0x208)!==get(0x308),true,'sibling owns distinct font');
 eq(get(0x252),0,'destroying dialog retires its created font');eq(get(0x344),50,'sibling font survives');eq(get(0x346),get(0x308),'sibling association survives');
 eq(get(0x48),50,'borrowed stock font survives dialog destruction');
 for(const p of [registers.esp-2048,registers.esp])eq(Array.from({length:16},(_,i)=>e.guest_read8(p+i)),Array(16).fill(0x5c),'caller stack canaries');
 eq(get(0x54),0x100,'caller SI');
 eq(get(0x20),get(0x22),'caller SP');eq([get(0x28),get(0x2a),get(0x2c)],[0x5a5a,0x6d6d,0x7c7c],'caller nonvolatile registers');
 eq([get(0x2e),get(0x50)],[get(0x24),get(0x26)],'caller DS/ES');
 eq(observations.length>=4,true,'dialog API executed in active task');eq(observations.every(x=>x.mode===1&&x.tid===tid),true,'metrics genuine Win16 identity');
 // Separate instance sharing memory is deliberately Win32. It cannot be the
 // source of the guest observations above.
 const shadow=await bootRenderHarness({prebuiltModule:module,memory:h.memory});shadow.exports.set_host_shadow(1);eq(shadow.exports.is_win16(),0,'renderer shadow identity differs');
 console.log(JSON.stringify({tid,module:crypto.createHash('sha256').update(bytes).digest('hex'),records,activeMetrics:observations,failures}));
 assert.equal(failures.length,0,failures.join('\n'));
}
(async()=>{
 const emit=process.argv.indexOf('--emit-ne');if(emit>=0){fs.writeFileSync(process.argv[emit+1],image());return;}
 if(process.argv.includes('--win32'))return win32();
 const i=process.argv.indexOf('--tid');if(i>=0)return child(Number(process.argv[i+1]));
 // Compile once for the matrix. Each child releases its 512MB memory on exit.
 let temporary;
 try {
  const env={...process.env};
  if(!env.WINE_TEST_WASM){
   temporary=fs.mkdtempSync(path.join(os.tmpdir(),'wine-font-association-'));
   env.WINE_TEST_WASM=path.join(temporary,'module.wasm');
   fs.writeFileSync(env.WINE_TEST_WASM,require('./compile-src').compileSrcWasm());
  }
  for(let tid=1;tid<=16;tid++){
   const r=spawnSync(process.execPath,[__filename,'--tid',String(tid)],{env,encoding:'utf8',timeout:20000,maxBuffer:128000});
   process.stdout.write(r.stdout||'');if(r.status!==0)throw Error('TID '+tid+': '+(r.stderr||r.error||r.status));
  }
  const w=spawnSync(process.execPath,[__filename,'--win32'],{env,encoding:'utf8',timeout:20000,maxBuffer:64000});
  process.stdout.write(w.stdout||'');assert.equal(w.status,0,w.stderr||String(w.error));
  console.log('PASS usable Win16 dialog font contract, actual callbacks, metrics, identity, lifetime; TIDs 1..16');
 }finally{if(temporary)fs.rmSync(temporary,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
