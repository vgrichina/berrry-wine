'use strict';
// Authored PE, public tab/TCITEM/image-list APIs. No original media or private controls.
// Contracts: https://learn.microsoft.com/en-us/windows/win32/controls/tab-controls
// https://learn.microsoft.com/en-us/windows/win32/api/commctrl/ns-commctrl-tcitema
const fs=require('node:fs'),assert=require('node:assert/strict');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
async function main(){
 const p=new MiniPe({imports:{'USER32.dll':['CreateWindowExA','SendMessageA','DestroyWindow','GetDC','RegisterClassA','DefWindowProcA'],'GDI32.dll':['CreateBitmap','DeleteObject','GetPixel'],'COMCTL32.dll':['ImageList_Create','ImageList_Add','ImageList_Destroy','ImageList_GetImageCount'],'KERNEL32.dll':['GetCurrentThreadId']}});
 p.data('tab','SysTabControl32');p.data('title','authored images');p.data('item',36);p.data('rect',24);p.data('hit',20);p.data('text','Image');p.data('bits',32*24*4);p.data('wc',40);p.data('class','AuthoredTabImageParent');p.data('notes',4);p.data('last',4);p.data('veto',4);p.dataLabel('wc',4,'proc');
 p.label('entry');p.ret();p.label('proc');p.cmpArg(8,0x4e);p.jnz('default');p._b(0x8b,0x44,0x24,0x10,0x8b,0x40,0x08);p.storeEax('last');p.incMem('notes');p.cmpEax(-552);p.jnz('allow');p.loadEax('veto');p.ret(16);p.label('allow');p.movEax(0);p.ret(16);p.label('default');p.jmpImport('DefWindowProcA');
 const pe=p.build('entry');const opts={fonts:'bitmap',width:640,height:480,...(process.env.TAB_IMAGE_WASM?{prebuiltModule:new WebAssembly.Module(fs.readFileSync(process.env.TAB_IMAGE_WASM))}:{})};
 const first=await bootRenderHarness(opts),e=first.exports,contexts=[first];
 new Uint8Array(first.memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const stack=(e.guest_alloc(16384)>>>0)+12288,rows=[];
 for(let tid=2;tid<=16;tid++){const h=await bootRenderHarness({...opts,prebuiltModule:first.module,memory:first.memory});h.exports.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());h.exports.set_api_log(0);contexts.push(h);}
 for(let tid=1;tid<=16;tid++){
  const t=contexts[tid-1].exports,wr=(a,v)=>t.guest_write32(a,v>>>0),rd=a=>t.guest_read32(a)>>>0;
  function api(n,...args){wr(stack,0);wr(stack-128,0xdeadbeef);wr(stack+4+args.length*4,0xcafef00d);args.forEach((v,i)=>wr(stack+4+i*4,v));t.set_esp(stack);t.set_eip(rd(p.iat.get(n)));t.clear_yield();for(let i=0;i<64&&t.get_eip()&&!t.get_yield_reason();i++)t.run(2048);assert.equal(t.get_eip(),0,n);assert.equal(t.get_yield_reason(),0,n);assert.equal(t.get_esp(),stack+4+args.length*4,n);assert.equal(rd(stack-128),0xdeadbeef);assert.equal(rd(stack+4+args.length*4),0xcafef00d);return t.get_eax()>>>0;}
  assert.equal(api('GetCurrentThreadId'),tid);
  wr(p.addr('wc')+16,0x400000);wr(p.addr('wc')+36,p.addr('class'));assert(api('RegisterClassA',p.addr('wc')));
  const parent=api('CreateWindowExA',0,p.addr('class'),p.addr('title'),0x10000000,0,0,640,480,0,0,0x400000,0);assert(parent);wr(p.addr('notes'),0);wr(p.addr('veto'),0);
  const create=(style=0x50000200,w=216)=>api('CreateWindowExA',0,p.addr('tab'),p.addr('title'),style,0,0,w,374,parent,448,0x400000,0),h=create();assert(h);
  const send=(m,w=0,l=0)=>api('SendMessageA',h,m,w,l);
  const item=(mask,image,text=0,param=0)=>{const a=p.addr('item');[0x13579bdf,mask,0xaaaaaaaa,0xbbbbbbbb,text,16,image,param,0x2468ace0].forEach((v,i)=>wr(a+i*4,v));return a+4;};
  const list=api('ImageList_Create',26,24,0x20,0,2);assert(list);const other=api('ImageList_Create',11,9,0x20,0,2);assert(other);
  const prior=send(0x1303,0,list),roundTrip=send(0x1302),insert=[];
  for(let i=0;i<9;i++)insert.push(send(0x1307,i,item(2,i))|0);
  const count=send(0x1304);rows.push({tid,prior,roundTrip,list,insert,count});
  if(process.env.TAB_IMAGE_RED){assert.equal(roundTrip,0);assert.deepEqual(insert,[0,1,2,3,4,5,6,7,-1]);assert.equal(count,8);assert(api('DestroyWindow',h));assert(api('ImageList_Destroy',list));assert(api('ImageList_Destroy',other));assert(api('DestroyWindow',parent));continue;}
  assert.equal(prior,0);assert.equal(roundTrip,list);assert.deepEqual(insert,[0,1,2,3,4,5,6,7,8]);assert.equal(count,9);
  assert.equal(send(0x1303,0,other),list);assert.equal(send(0x1303,0,0),other);assert.equal(send(0x1302),0);assert.equal(send(0x1303,0,list),0);
  for(let i=9;i<37;i++)assert.equal(send(0x1307,i,item(10,i%9,0,0x80000000+i)),i);
  assert.equal(send(0x1304),37);
  for(let i=0;i<37;i++){const a=item(10,0x12345678,0xffffffff,0x11223344);assert.equal(send(i&1?0x133c:0x1305,i,a),1);assert.equal(rd(a+20),i%9);assert.equal(rd(a+24),i<9?0:0x80000000+i);assert.equal(rd(a-4),0x13579bdf);assert.equal(rd(a+28),0x2468ace0);assert.equal(rd(a+12),0xffffffff);}
  // Retain the selected item's identity when insertion/deletion shifts it.
  assert.equal(send(0x130c,8),0);assert.equal(send(0x133e,2,item(2,7)),2);assert.equal(send(0x130b),9);
  assert.equal(send(0x1308,1),1);assert.equal(send(0x130b),8);assert.equal(send(0x1308,8),1);assert.equal(send(0x130b)|0,-1);
  assert.equal(send(0x1309),1);assert.equal(send(0x1304),0);assert.equal(send(0x130b)|0,-1);assert.equal(send(0x1302),list);
  // Every image is independently generated; opaque solid pixels use known COLORREFs.
  const colors=[0x0000f1,0x00e200,0xd30000,0x00c4d5,0xb6a700,0xc800b9,0x3867a9,0x987642,0x73ac31];
  for(let i=0;i<9;i++){const c=colors[i],raw=((c&255)<<16)|(c&0xff00)|((c>>>16)&255);for(let n=0;n<26*24;n++)wr(p.addr('bits')+n*4,raw);const bmp=api('CreateBitmap',26,24,1,32,p.addr('bits'));assert(bmp);assert.equal(api('ImageList_Add',list,bmp,0),i);assert.equal(api('DeleteObject',bmp),1);assert.equal(send(0x1307,i,item(2,i)),i);}
  assert.equal(send(0x1306,8,item(3,3,p.addr('text'))),1);
  assert.equal(send(0x133d,7,item(2,-1)),1); // no image, without reading poison text
  const dc=api('GetDC',h);assert(dc);send(0xf);
  const rects=[];
  for(let i=0;i<9;i++){const r=p.addr('rect');assert.equal(send(0x130a,i,r+4),1);const q=[4,8,12,16].map(k=>rd(r+k)|0);rects.push(q);assert(q[2]>q[0]&&q[3]>q[1]);const x=q[0]+9,y=q[1]+Math.floor((q[3]-q[1])/2);if(i!==7){const iy=q[1]+Math.floor((q[3]-q[1]-24)/2);for(const dx of [0,13,25])for(const dy of [0,12,23])assert.equal(api('GetPixel',dc,q[0]+8+dx,iy+dy),colors[i===8?3:i],`tid ${tid} item ${i} real image extent ${dx},${dy}`);}const a=p.addr('hit');wr(a+4,x);wr(a+8,y);wr(a+12,0xdeadbeef);assert.equal(send(0x130d,0,a+4),i);if(i!==7)assert.equal(rd(a+12),2,'image hit flag');}
  assert(rects.some(r=>r[1]>=32),'multiline layout wraps');
  assert.equal(rd(p.addr('notes')),0,'programmatic selection and mutations send no selection notifications');
  // Public native down/up over the computed item rectangle sends changing,
  // changed and NM_CLICK, with selection visible to the parent.
  const r=p.addr('rect');assert.equal(send(0x130a,8,r),1);let x=(rd(r)+rd(r+8))>>>1,y=(rd(r+4)+rd(r+12))>>>1;
  send(0x201,1,(y<<16)|x);send(0x202,0,(y<<16)|x);assert.equal(send(0x130b),8);assert.equal(rd(p.addr('notes')),3);assert.equal(rd(p.addr('last'))|0,-2);
  wr(p.addr('veto'),1);assert.equal(send(0x130a,2,r),1);x=(rd(r)+rd(r+8))>>>1;y=(rd(r+4)+rd(r+12))>>>1;
  send(0x201,1,(y<<16)|x);send(0x202,0,(y<<16)|x);assert.equal(send(0x130b),8,'parent veto honored');assert.equal(rd(p.addr('notes')),5);wr(p.addr('veto'),0);
  assert.equal(send(0x130c,8),8);assert.equal(send(0x130b),8);
  assert.equal(api('DestroyWindow',h),1);assert.equal(api('ImageList_GetImageCount',list),9,'caller owns image list after control destruction');
  assert.equal(api('ImageList_Destroy',list),1);assert.equal(api('ImageList_Destroy',other),1);
  // Independent ordinary text control remains supported, with default no-image index.
  const text=create(0x50000000,216);assert(text);assert.equal(api('SendMessageA',text,0x1307,0,item(1,99,p.addr('text'))),0);const a=item(2,123);assert.equal(api('SendMessageA',text,0x1305,0,a),1);assert.equal(rd(a+20)|0,-1);assert.equal(api('DestroyWindow',text),1);assert.equal(api('DestroyWindow',parent),1);
 }
 console.log(JSON.stringify({mode:process.env.TAB_IMAGE_RED?'RED':'PASS',actualTids:rows.map(r=>r.tid),rows}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={main};

// A separately scheduled authored PE for CLI save/restore verification. It keeps
// real bitmap-backed image-list items live across a quiet Sleep boundary and
// checks public item/image/selection/pixel contracts on every continuation.
// TABIMAGE.dll intentionally selects the emulator builtins by API name in the
// CLI, bypassing its optional on-disk COMCTL32 loader. This authored adapter is
// not offered as a runnable Windows reference executable.
function snapshotPE(){
 const p=new MiniPe({imports:{'USER32.dll':['CreateWindowExA','SendMessageA','GetDC'],'GDI32.dll':['CreateBitmap','DeleteObject','GetPixel'],'TABIMAGE.dll':['ImageList_Create','ImageList_Add'],'KERNEL32.dll':['Sleep','ExitProcess']}});
 p.data('tab','SysTabControl32');p.data('title','Authored snapshot tabs');p.data('hwnd',4);p.data('list',4);p.data('bmp',4);p.data('dc',4);p.data('rect',16);p.data('out',28);
 const color=0x59ad32,raw=0x32ad59,bits=Buffer.alloc(26*17*24*4);for(let i=0;i<bits.length;i+=4)bits.writeUInt32LE(raw,i);p.data('bits',bits);
 for(let i=0;i<17;i++){const b=Buffer.alloc(28);b.writeUInt32LE(2);b.writeInt32LE(i,20);p.data('item'+i,b);}
 const call=(name,args)=>{for(const a of [...args].reverse()){if(typeof a==='string'&&a.startsWith('@')){p.loadEax(a.slice(1));p.pushEax();}else p.push(a);}p.callImport(name);};
 const expect=v=>{p.cmpEax(v);p.jnz('fail');};
 const send=(m,w=0,l=0)=>call('SendMessageA',['@hwnd',m,w,l]);
 p.label('entry');call('ImageList_Create',[26,24,0x20,0,2]);p.storeEax('list');p.testEax();p.jz('fail');
 call('CreateBitmap',[26*17,24,1,32,p.addr('bits')]);p.storeEax('bmp');p.testEax();p.jz('fail');call('ImageList_Add',['@list','@bmp',0]);expect(0);call('DeleteObject',['@bmp']);expect(1);
 call('CreateWindowExA',[0,p.addr('tab'),p.addr('title'),0x50000200,0,0,216,374,0,448,0x400000,0]);p.storeEax('hwnd');p.testEax();p.jz('fail');send(0x1303,0,'@list');expect(0);
 for(let i=0;i<17;i++){send(0x1307,i,p.addr('item'+i));expect(i);}
 call('GetDC',['@hwnd']);p.storeEax('dc');p.label('loop');call('Sleep',[1]);send(0x1302);p._b(0x3b,0x05);p._d(p.addr('list'));p.jnz('fail');send(0x1304);expect(17);
 send(0x1306,8,p.addr('item8'));expect(1);send(0x130c,16);send(0x130b);expect(16);
 send(0x130a,16,p.addr('rect'));expect(1);send(0xf);
 // stdcall GetPixel(dc, rect.left+9, rect.top+16).
 p.loadEax(p.addr('rect')+4);p._b(0x83,0xc0,16);p.pushEax();p.loadEax('rect');p._b(0x83,0xc0,9);p.pushEax();p.loadEax('dc');p.pushEax();p.callImport('GetPixel');expect(color);p.jmp('loop');
 p.label('fail');call('ExitProcess',[81]);p.ret();return p.build('entry');
}
module.exports.snapshotPE=snapshotPE;
