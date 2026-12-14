'use strict';
// Independently authored public TCITEM fixtures. Expected bytes/units originate
// here, never from the production conversion or tab-storage helpers.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {MiniPe}=require('./helpers/mini-pe');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
const ascii='Fourteen chars cannot hold this entire caller supplied tab label';
const acp=Buffer.from([0x43,0x61,0x66,0xe9,0x20,...Buffer.from('long caller supplied caption')]);
const acpWide='Café long caller supplied caption';
const unicode='Wide caller 日本語 Ω Ж \ud83d\ude80 and isolated \ud834 code unit';
async function main(){
 const p=new MiniPe({imports:{'USER32.dll':['CreateWindowExA','SendMessageA','DestroyWindow','GetDC'],'GDI32.dll':['GetStockObject','SelectObject','GetTextExtentPoint32W','GetPixel'],'COMCTL32.dll':['ImageList_Create','ImageList_Destroy'],'KERNEL32.dll':['GetCurrentThreadId']}});
 p.data('tab','SysTabControl32');p.data('title','Authored full caller text');p.data('item',36);p.data('in',131080);p.data('out',131080);p.data('rect',24);p.data('size',16);p.data('hit',16);
 p.label('entry');p.ret();const pe=p.build('entry');
 const opts={fonts:'bitmap',width:1000,height:480,...(process.env.TAB_TEXT_WASM?{prebuiltModule:new WebAssembly.Module(fs.readFileSync(process.env.TAB_TEXT_WASM))}:{})};
 const first=await bootRenderHarness(opts),e=first.exports,contexts=[first];
 new Uint8Array(first.memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
 const stack=(e.guest_alloc(16384)>>>0)+12288,rows=[];
 for(let tid=2;tid<=16;tid++){const h=await bootRenderHarness({...opts,prebuiltModule:first.module,memory:first.memory});h.exports.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());h.exports.set_api_log(0);contexts.push(h);}
 const failures=[];
 for(let tid=1;tid<=16;tid++){
  let t=contexts[tid-1].exports;const wr=(a,v)=>t.guest_write32(a,v>>>0),rd=a=>t.guest_read32(a)>>>0;
  const put=(a,b)=>{for(let i=0;i<b.length;i++)t.guest_write8(a+i,b[i]);},get=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>t.guest_read8(a+i)));
  function api(n,...args){wr(stack,0);wr(stack-128,0xdeadbeef);wr(stack+4+args.length*4,0xcafef00d);args.forEach((v,i)=>wr(stack+4+i*4,v));t.set_esp(stack);t.set_eip(rd(p.iat.get(n)));t.clear_yield();for(let i=0;i<256&&t.get_eip()&&!t.get_yield_reason();i++)t.run(4096);assert.equal(t.get_eip(),0,n);assert.equal(t.get_yield_reason(),0,n);assert.equal(t.get_esp(),stack+4+args.length*4,n);assert.equal(rd(stack-128),0xdeadbeef);assert.equal(rd(stack+4+args.length*4),0xcafef00d);return t.get_eax()>>>0;}
  assert.equal(api('GetCurrentThreadId'),tid);
  const h=api('CreateWindowExA',0,p.addr('tab'),p.addr('title'),0x50000000,0,0,1000,374,0,448,0x400000,0);assert(h);
  const send=(m,w=0,l=0)=>api('SendMessageA',h,m,w,l);
  const item=(mask,text=0,cch=0,image=0x12345678,param=0x87654321)=>{const a=p.addr('item');[0x13579bdf,mask,0xaaaaaaaa,0xbbbbbbbb,text,cch,image,param,0x2468ace0].forEach((v,i)=>wr(a+i*4,v));return a+4;};
  const guards=a=>{assert.equal(rd(a-4),0x13579bdf);assert.equal(rd(a+28),0x2468ace0);assert.equal(rd(a+4),0xaaaaaaaa);assert.equal(rd(a+8),0xbbbbbbbb);};
  function query(index,wide,expected,cap=expected.length/(wide?2:1)+1,mask=1){
   const b=p.addr('out')+4,unit=wide?2:1;put(b-4,Buffer.alloc(131080,0xa5));const a=item(mask,b,cap);
   assert.equal(send(wide?0x133c:0x1305,index,a),1);guards(a);assert.equal(rd(a+12),b);assert.equal(rd(a+16),cap);assert.equal(rd(a+20),0x12345678);assert.equal(rd(a+24),0x87654321);
   const n=Math.min(expected.length,Math.max(0,cap-1)*unit),want=cap>0?Buffer.concat([expected.subarray(0,n),Buffer.alloc(unit)]):Buffer.alloc(0);
   assert.deepEqual(get(b,want.length),want,`tid ${tid} ${wide?'W':'A'} caller text cap ${cap}`);assert.deepEqual(get(b-4,4),Buffer.alloc(4,0xa5));assert.deepEqual(get(b+want.length,8),Buffer.alloc(8,0xa5));
  }
  // SAME authored long A and W probes run against the pre-edit module. Each
  // failure is retained, allowing baseline evidence to identify both paths.
  for(const wide of [false,true]){
   const input=Buffer.from(ascii,wide?'utf16le':'ascii');put(p.addr('in'),Buffer.concat([input,Buffer.alloc(wide?2:1)]));const a=item(1,p.addr('in'),0);
   assert.equal(send(wide?0x133e:0x1307,wide?1:0,a),wide?1:0);guards(a);
   try{query(wide?1:0,wide,input);}catch(err){if(!process.env.TAB_TEXT_RED)throw err;failures.push({tid,wide,error:err.message});}
  }
  if(process.env.TAB_TEXT_RED){assert.equal(send(0x1309),1);assert.equal(api('DestroyWindow',h),1);continue;}
  const bytes=Buffer.from(ascii),wideBytes=Buffer.from(ascii,'utf16le');
  // The control owns its copy; overwriting and aliasing caller storage cannot
  // change retained text, and SET ignores cchTextMax (including zero).
  put(p.addr('in'),Buffer.alloc(512,0x58));query(0,false,bytes);query(1,true,wideBytes);
  for(const cap of [0,1,2,14,15,19]){query(0,false,bytes,cap);query(1,true,wideBytes,cap);}
  for(const [wide,input,wantA,wantW] of [[false,acp,acp,Buffer.from(acpWide,'utf16le')],[true,Buffer.from(unicode,'utf16le'),null,Buffer.from(unicode,'utf16le')]]){
   put(p.addr('in'),Buffer.concat([input,Buffer.alloc(wide?2:1)]));assert.equal(send(wide?0x133d:0x1306,0,item(9,p.addr('in'),1,-1,0x81234567)),1);
   put(p.addr('in'),Buffer.alloc(input.length+2,0));query(0,true,wantW);if(wantA)query(0,false,wantA);
   const a=item(8,0xffffffff,0x7fffffff);assert.equal(send(0x1305,0,a),1);assert.equal(rd(a+24),0x81234567);assert.equal(rd(a+12),0xffffffff);guards(a);
  }
  // Independently authored CP950 mapping (B2 D3 = U+7D30) exercises actual
  // multibyte decoding/encoding rather than the legacy CP1252 identity subset.
  t.set_ansi_code_page(950);const big5=Buffer.from([0xb2,0xd3,...Buffer.from(' long caption beyond fourteen')]),bigW=Buffer.from('細 long caption beyond fourteen','utf16le');
  put(p.addr('in'),Buffer.concat([big5,Buffer.alloc(1)]));assert.equal(send(0x1307,2,item(1,p.addr('in'))),2);query(2,true,bigW);query(2,false,big5);
  query(2,false,Buffer.alloc(0),2); // pair cannot fit alongside NUL
  put(p.addr('in'),Buffer.concat([bigW,Buffer.alloc(2)]));assert.equal(send(0x133d,2,item(1,p.addr('in'))),1);query(2,false,big5);assert.equal(send(0x1308,2),1);t.set_ansi_code_page(1252);
  // Mask-zero and image/param updates must not inspect poison text or change it.
  assert.equal(send(0x133d,0,item(0,0xffffffff)),1);assert.equal(send(0x1306,0,item(2,0xffffffff,0,-1)),1);query(0,true,Buffer.from(unicode,'utf16le'));
  const maskedBuffer=p.addr('out')+4;put(maskedBuffer,Buffer.alloc(200,0x6b));const maskedItem=item(10,maskedBuffer,80);assert.equal(send(0x133c,0,maskedItem),1);assert.deepEqual(get(maskedBuffer,200),Buffer.alloc(200,0x6b),'unrequested text buffer untouched');guards(maskedItem);assert.equal(rd(maskedItem+12),maskedBuffer);assert.equal(rd(maskedItem+16),80);
  const zeroMask=item(0,maskedBuffer,80),zeroBefore=get(zeroMask-4,36);assert.equal(send(0x1305,0,zeroMask),1);assert.deepEqual(get(zeroMask-4,36),zeroBefore);assert.deepEqual(get(maskedBuffer,200),Buffer.alloc(200,0x6b));
  // Unsupported provider sentinel fails atomically, retaining both fields.
  assert.equal(send(0x133d,0,item(9,0xffffffff,0,0,77)),0);query(0,true,Buffer.from(unicode,'utf16le'));const pa=item(8);send(0x1305,0,pa);assert.equal(rd(pa+24),0x81234567);
  assert.equal(send(0x1307,0,item(9,0xffffffff,0,0,99))|0,-1);assert.equal(send(0x1304),2);
  // Caller buffer alias: GET then SET using the very same output buffer.
  query(1,true,wideBytes);assert.equal(send(0x133d,0,item(1,p.addr('out')+4,0)),1);put(p.addr('out')+4,Buffer.alloc(wideBytes.length+2,0));query(0,true,wideBytes);
  // A second instance bound to the SAME native TID reads shared state.
  // Cross-thread SendMessage needs the real scheduler, absent in this harness.
  const replica=await bootRenderHarness({...opts,prebuiltModule:first.module,memory:first.memory});replica.exports.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());replica.exports.set_api_log(0);
  const author=t;t=replica.exports;assert.equal(api('GetCurrentThreadId'),tid);query(0,true,wideBytes);t=author;
  // Allocation failure is injected ONLY into this control's text allocation,
  // in a separately compiled test variant; no allocator/arena rewrite.
  if(t.tab_test_fail_alloc){t.tab_test_fail_alloc(1);assert.equal(send(0x1306,0,item(11,p.addr('out')+4,0,5,55)),0);assert.equal(send(0x1307,0,item(1,p.addr('out')+4))|0,-1);t.tab_test_fail_alloc(0);query(0,true,wideBytes);const a=item(10);send(0x1305,0,a);assert.equal(rd(a+20)|0,-1);assert.equal(rd(a+24),0x81234567);assert.equal(send(0x1304),2);
   for(let k=2;k<8;k++)assert.equal(send(0x1307,k,item(0)),k);const beforeReserve=t.heap_stat(0)-t.heap_stat(1);t.tab_test_fail_alloc(2);assert.equal(send(0x133e,0,item(11,p.addr('out')+4,0,7,88))|0,-1);t.tab_test_fail_alloc(0);assert.equal(send(0x1304),8);assert.equal(send(0x130b),0);assert.equal(t.heap_stat(0)-t.heap_stat(1),beforeReserve,'failed record growth frees staged text');query(0,true,wideBytes);for(let k=7;k>=2;k--)assert.equal(send(0x1308,k),1);
  }
  // A much larger legitimate caller caption crosses byte/WORD-sized lengths.
  if(tid===1){const long='x'.repeat(33000),b=Buffer.from(long,'utf16le');put(p.addr('in'),Buffer.concat([b,Buffer.alloc(2)]));assert.equal(send(0x133d,0,item(1,p.addr('in'))),1);query(0,true,b);}
  // Independently measured public font geometry, followed by pixels beyond
  // the old 14-character extent. The font has known bitmap glyphs for M.
  const visual='M'.repeat(32),vb=Buffer.from(visual,'utf16le');put(p.addr('in'),Buffer.concat([vb,Buffer.alloc(2)]));assert.equal(send(0x133d,0,item(1,p.addr('in'))),1);
  const dc=api('GetDC',h),font=api('GetStockObject',17);assert(font);api('SelectObject',dc,font);assert.equal(api('GetTextExtentPoint32W',dc,p.addr('in'),32,p.addr('size')),1);const width=rd(p.addr('size'));
  assert.equal(send(0x130a,0,p.addr('rect')),1);const r=[0,4,8,12].map(k=>rd(p.addr('rect')+k));assert.equal(r[2]-r[0],width+16,'full caption measured in selected font');assert(width>100);send(0xf);
  let black=0;for(let x=r[0]+8+Math.ceil(width*.6);x<r[0]+8+width;x++)for(let y=r[1]+3;y<r[3]-2;y++)if(api('GetPixel',dc,x,y)===0)black++;assert(black>10,'paint contains known glyph pixels beyond character 14');
  wr(p.addr('hit'),r[0]+8+Math.ceil(width*.8));wr(p.addr('hit')+4,r[1]+5);assert.equal(send(0x130d,0,p.addr('hit')),0);assert.equal(rd(p.addr('hit')+8),4,'full caption hit label');
  // Empty and one-character captions guard the zero/nonzero layout boundary.
  for(const caption of ['', 'M']){put(p.addr('in'),Buffer.from(caption+'\0','utf16le'));assert.equal(send(0x133d,0,item(1,p.addr('in'))),1);assert.equal(api('GetTextExtentPoint32W',dc,p.addr('in'),caption.length,p.addr('size')),1);assert.equal(send(0x130a,0,p.addr('rect')),1);assert.equal(rd(p.addr('rect')+8)-rd(p.addr('rect')),rd(p.addr('size'))+16);}
  const images=api('ImageList_Create',26,24,0x20,0,2);assert(images);send(0x1303,0,images);
  for(const caption of ['', 'M']){put(p.addr('in'),Buffer.from(caption+'\0','utf16le'));assert.equal(send(0x133d,0,item(3,p.addr('in'),0,0)),1);assert.equal(api('GetTextExtentPoint32W',dc,p.addr('in'),caption.length,p.addr('size')),1);assert.equal(send(0x130a,0,p.addr('rect')),1);assert.equal(rd(p.addr('rect')+8)-rd(p.addr('rect')),26+16+(caption?rd(p.addr('size'))+4:0),'real image dimensions and conditional text gap');}
  assert.equal(send(0x1303,0,0),images);assert.equal(api('ImageList_Destroy',images),1);assert.equal(send(0x133d,0,item(3,p.addr('in'),0,-1)),1);
  put(p.addr('in'),Buffer.concat([vb,Buffer.alloc(2)]));assert.equal(send(0x133d,0,item(1,p.addr('in'))),1);
  const alternate=api('GetStockObject',13);send(0x30,alternate,1);assert.equal(send(0x31),alternate);api('SelectObject',dc,alternate);assert.equal(api('GetTextExtentPoint32W',dc,p.addr('in'),32,p.addr('size')),1);assert.equal(send(0x130a,0,p.addr('rect')),1);assert.equal(rd(p.addr('rect')+8)-rd(p.addr('rect')),rd(p.addr('size'))+16,'WM_SETFONT measurement');send(0x30,0,1);assert.equal(send(0x31),0);
  send(0x100,0x27);assert.equal(send(0x130b),1);send(0x100,0x25);assert.equal(send(0x130b),0);
  assert.equal(send(0x130c,1),0);assert.equal(send(0x133e,0,item(0,0xffffffff)),0);assert.equal(send(0x130b),2);assert.equal(send(0x1308,0),1);assert.equal(send(0x130b),1);query(1,true,wideBytes);
  const live=()=>t.heap_stat(0)-t.heap_stat(1),beforeCycles=live();
  for(let n=0;n<40;n++){assert.equal(send(0x133d,0,item(1,p.addr('in'))),1);assert.equal(send(0x1307,2,item(1,p.addr('in'))),2);assert.equal(send(0x1308,2),1);}
  assert.equal(live(),beforeCycles,'replace/delete release owned text');assert.equal(send(0x1309),1);assert.equal(live(),beforeCycles-2n,'delete all releases both texts');assert.equal(send(0x1304),0);
  const beforeReinsert=live();assert.equal(send(0x133e,0,item(1,p.addr('in'))),0);assert.equal(live(),beforeReinsert+1n);assert.equal(api('DestroyWindow',h),1);assert(live()<=beforeReinsert-2n,'destroy releases owned state');
  const destroyCycle=()=>{const c=api('CreateWindowExA',0,p.addr('tab'),p.addr('title'),0x50000000,0,0,640,374,0,448,0x400000,0);assert(c);assert.equal(api('SendMessageA',c,0x133e,0,item(1,p.addr('in'))),0);assert.equal(api('DestroyWindow',c),1);};for(let k=0;k<4;k++)destroyCycle();const warmed=live();for(let k=0;k<12;k++)destroyCycle();assert.equal(live(),warmed,'repeated destroy has no owned text leak');rows.push({tid,width,black});
 }
 if(process.env.TAB_TEXT_RED){assert.equal(failures.length,32,'both public paths must reproduce RED on all TIDs');console.log(JSON.stringify({mode:'RED',failures}));}
 else console.log(JSON.stringify({mode:'PASS',actualTids:rows.map(r=>r.tid),rows}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={main,ascii};

// Authored scheduled guest for the CLI's actual snapshot save/restore. Both
// caller encodings are inserted before Sleep; every continuation reads owned
// text and LPARAM through public messages and compares literal fixture units.
function snapshotPE(){
 const p=new MiniPe({imports:{'USER32.dll':['CreateWindowExA','SendMessageA'],'KERNEL32.dll':['Sleep','ExitProcess']}});
 p.data('tab','SysTabControl32');p.data('title','Authored owned tab snapshot');p.data('hwnd',4);p.data('out',512);
 const samples=[{s:ascii,wide:false},{s:unicode,wide:true}];
 for(let j=0;j<samples.length;j++){const v=samples[j],b=Buffer.from(v.s,v.wide?'utf16le':'ascii');p.data('text'+j,Buffer.concat([b,Buffer.alloc(v.wide?2:1)]));const item=Buffer.alloc(28);item.writeUInt32LE(9);item.writeUInt32LE(p.addr('text'+j),12);item.writeUInt32LE(0x81234000+j,24);p.data('in'+j,item);}
 const out=Buffer.alloc(28);out.writeUInt32LE(9);out.writeUInt32LE(p.addr('out'),12);out.writeUInt32LE(200,16);p.data('query',out);
 const call=(name,args)=>{for(const a of [...args].reverse()){if(a==='@hwnd'){p.loadEax('hwnd');p.pushEax();}else p.push(a);}p.callImport(name);};
 const expect=v=>{p.cmpEax(v);p.jnz('fail');},send=(m,w,l)=>call('SendMessageA',['@hwnd',m,w,l]);
 p.label('entry');call('CreateWindowExA',[0,p.addr('tab'),p.addr('title'),0x50000000,0,0,640,374,0,448,0x400000,0]);p.storeEax('hwnd');p.testEax();p.jz('fail');
 for(let j=0;j<samples.length;j++){send(samples[j].wide?0x133e:0x1307,j,p.addr('in'+j));expect(j);}
 // Destroy the leading caller bytes after insertion: only the owned copy works.
 for(let j=0;j<samples.length;j++){p.movEax(0x58585858);p.storeEax('text'+j);}
 p.label('loop');call('Sleep',[1]);
 for(let j=0;j<samples.length;j++){const v=samples[j],b=Buffer.concat([Buffer.from(v.s,v.wide?'utf16le':'ascii'),Buffer.alloc(v.wide?2:1)]);send(v.wide?0x133c:0x1305,j,p.addr('query'));expect(1);p.loadEax(p.addr('query')+24);expect(0x81234000+j);
  for(let k=0;k+4<=b.length;k+=4){p.loadEax(p.addr('out')+k);expect(b.readUInt32LE(k));}
  // Tail is checked one byte at a time without reading buffer guard bytes.
  for(let k=b.length-b.length%4;k<b.length;k++){p._b(0x0f,0xb6,0x05);p._d(p.addr('out')+k);expect(b[k]);}
 }
 p.jmp('loop');p.label('fail');call('ExitProcess',[82]);p.ret();return p.build('entry');
}
module.exports.snapshotPE=snapshotPE;
