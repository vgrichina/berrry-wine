'use strict';
// Win98 compatibility: public imported NE GDI.28 and native GDI32 RoundRect.
// SDK3.0 RoundRect: HDC + six signed int16s, Pascal, BOOL16 in AX.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#roundrect
const assert=require('node:assert/strict'),fs=require('node:fs');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {bootRenderHarness}=require('./render-helper');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {checkLoadPeEntry}=require('../lib/process-boot');
function image(){
 const {b:base}=modalImage(),b=Buffer.alloc(0x3400);base.copy(b,0,0,0x200);b.writeUInt16LE(0x2000,0xc2);b.writeUInt16LE(0x2000,0xc6);b.writeUInt16LE(0x300,0xc8);b.fill(0,0x200);b[0x130]=3;b.write('GDI',0x131);
 const defs={dc:[1,52,1],dib:[1,489,10],select:[1,45,2],stock:[1,87,1],pen:[1,61,4],brush:[1,66,2],clip:[1,22,5],exclude:[1,21,5],selectClip:[1,44,2],viewport:[1,13,3],window:[1,11,3],rop:[1,4,2],move:[1,20,3],pos:[1,78,1],round:[1,28,7],named:[1,'ROUNDRECT',7],module:[2,47,2],proc:[2,50,3],indirect:[0,0,7],delete:[1,69,1],deleteDC:[1,68,1]};
 const code=[],relocs=[],labels={},returns={};const emit=(...v)=>code.push(...v),word=v=>emit(v&255,v>>>8&255);
 const store=o=>{emit(0xa3);word(o);},mem=o=>{emit(0xff,0x36);word(o);};
 const snap=o=>{for(let r=0;r<8;r++){emit(0x66,0x89,6|r<<3);word(o+r*4);}for(const [op,d]of [[0xd8,32],[0xc0,34],[0xd0,36],[0xc8,38]]){emit(0x8c,op);store(o+d);}};
 emit(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);
 for(const [name,[mod,ordinal,n]]of Object.entries(defs)){
  labels[name]=code.length;emit(0x1e,0x07);
  for(const [r,v]of [[0,0xa55acafe],[1,0x24681357],[2,0x35792468],[3,0x13572468],[5,0x468a3579],[6,0x579b468a],[7,0x68ac579b]]){emit(0x66,0xb8+r);word(v);word(v>>>16);}
  emit(0x68,0x46,2,0x9d,0x9c,0x8f,6,0xa0,2);snap(0x200);
  for(let i=0;i<n;i++)mem(0x100+i*2);
  if(name==='indirect')emit(0xff,0x1e,0xc0,1);
  else{emit(0x9a);relocs.push({at:code.length,mod,ordinal});word(0xffff);word(0);}
  returns[name]=code.length;emit(0x9c,0x8f,6,0xa2,2);snap(0x240);emit(0xc7,6,0x7e,0,0x0d,0x60,0xeb,0xfe);
 }
 assert(code.length<0x2000);b.set(code,0x200);b.writeUInt16LE(relocs.length,0x2200);
 relocs.forEach((r,i)=>{const p=0x2202+i*8;b[p]=3;b[p+1]=typeof r.ordinal==='string'?2:1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(r.mod,p+4);b.writeUInt16LE(typeof r.ordinal==='string'?12:r.ordinal,p+6);});
 b[0x13c]=9;b.write('ROUNDRECT',0x13d);return {b,labels,defs,returns};
}
async function main(wasm=fs.readFileSync(process.env.WINE_TEST_WASM||'build/wine-assembly.wasm')){
 const module=await WebAssembly.compile(wasm),ne=await bootRenderHarness({prebuiltModule:module,fonts:'none'});
 let native;
 try{
 const e=ne.exports,{b,labels,defs,returns}=image();new Uint8Array(ne.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
 const data=e.win16_seg_base_of(3),code=e.win16_seg_base_of(1),cs=e.get_sreg_cs(),ds=e.win16_sreg(3);
 const bytes=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i))),put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v)),w=o=>bytes(data+o,2).readUInt16LE();
 const run=()=>{for(let i=0;i<100&&w(0x7e)!==0x600d;i++){e.clear_yield();try{e.run(50);}catch(error){error.message+=' (Win16 module '+e.win16_last_module()+' ordinal '+e.win16_last_ordinal()+')';throw error;}}assert.equal(w(0x7e),0x600d,'public NE far continuation');};run();const sp=e.get_esp();
 function call(name,args){
  assert.equal(args.length,defs[name][2]);const source=Buffer.alloc(32,0xd3);args.forEach((v,i)=>source.writeUInt16LE(v&65535,i*2));put(data+0x100,source);
  put(sp,Buffer.alloc(64,0xa7));put(sp-96,Buffer.alloc(32,0x5a));put(data+0x7e,Buffer.alloc(2));
  e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+labels[name]);run();
  const pre=bytes(data+0x200,40),post=bytes(data+0x240,40);
  for(const r of [3,4,5,6,7])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),name+' full nonvolatile/SP '+r);
  assert.deepEqual(post.subarray(32),pre.subarray(32),name+' selectors');assert.deepEqual(bytes(sp,64),Buffer.alloc(64,0xa7),name+' upper stack guards');assert.deepEqual(bytes(sp-96,32),Buffer.alloc(32,0x5a),name+' lower stack guards');assert.deepEqual(bytes(data+0x100,32),source,name+' argument source');
  if(['round','named','indirect'].includes(name)){
   const frame=Buffer.alloc(args.length*2+4);frame.writeUInt16LE(returns[name],0);frame.writeUInt16LE(cs,2);args.slice().reverse().forEach((v,i)=>frame.writeUInt16LE(v&65535,4+i*2));frame.writeUInt16LE(w(0x2a2),frame.length-2);assert.deepEqual(bytes(sp-frame.length,frame.length),frame,'complete Pascal frame (PUSHF overwrites first argument after return)');assert.equal(w(0x2a2),w(0x2a0),'flags');for(const r of [1,2])assert.equal(post.readUInt32LE(r*4),pre.readUInt32LE(r*4),'full volatile preserved '+r);assert(post.readUInt32LE()<65536,'BOOL narrowed');}
  return name==='pos'?((post.readUInt32LE(0)&65535)|((post.readUInt32LE(8)&65535)<<16))>>>0:post.readUInt32LE(0)>>>0;
 }
 const dc=call('dc',[0]);assert(dc);const bmi=Buffer.alloc(40);[40,32,-32,0x200001,0,4096].forEach((v,i)=>bmi.writeInt32LE(v,i*4));put(data+0x300,bmi);put(data+0x338,Buffer.alloc(20,0xa5));
 const bm=call('dib',[dc,ds,0x300,0,ds,0x340,0,0,0,0]);assert(bm);assert.deepEqual(bytes(data+0x300,40),bmi);assert.deepEqual(bytes(data+0x338,8),Buffer.alloc(8,0xa5));assert.deepEqual(bytes(data+0x344,8),Buffer.alloc(8,0xa5));
 const bits=e.win16_far_to_guest(w(0x342),w(0x340));assert(bits);const oldBm=call('select',[dc,bm]);assert(oldBm);
 native=await bootRenderHarness({prebuiltModule:module,fonts:'none'});const n=native.exports,pe=makeFixture();new Uint8Array(native.memory.buffer).set(pe,n.get_staging());assert(checkLoadPeEntry(n.load_pe(pe.length)));n.set_api_log(0);
 const alloc=len=>{const p=n.guest_alloc(len);assert(p);return p;},np=(p,b)=>b.forEach((v,i)=>n.guest_write8(p+i,v)),nb=(p,len)=>Buffer.from(Array.from({length:len},(_,i)=>n.guest_read8(p+i))),str=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);np(p,b);return p;};const ns=alloc(256)+128;
 function invoke(entry,args){const c=[],d=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v>>>0);c.push(...b);};for(const v of args.slice().reverse()){c.push(0x68);d(v);}c.push(0xb8);d(entry);c.push(0xff,0xd0,0xc3);const p=alloc(c.length);np(p,Buffer.from(c));n.guest_write32(ns,0);n.set_esp(ns);n.set_eip(p);n.clear_yield();for(let i=0;i<100&&n.get_eip();i++)n.run(64);assert.equal(n.get_eip(),0,'native public return');assert.equal(n.get_esp(),ns+4);return n.get_eax()>>>0;}
 const dll=invoke(n.guest_read32(iat('LoadLibraryA')), [str('gdi32.dll')]),entries={};assert(dll);
 const api=(name,...args)=>{if(!entries[name])entries[name]=invoke(n.guest_read32(iat('GetProcAddress')),[dll,str(name)]);assert(entries[name],name);return invoke(entries[name],args);};
 const ndc=api('CreateCompatibleDC',0),bi=alloc(40),out=alloc(4);np(bi,bmi);const nbm=api('CreateDIBSection',ndc,bi,0,out,0,0),nbits=n.guest_read32(out);assert(ndc&&nbm&&nbits);const nobm=api('SelectObject',ndc,nbm);
 const pen=call('pen',[0,1,0x33,0x57d9]),npen=api('CreatePen',0,1,0x003357d9);assert(pen&&npen);
 const brush=call('brush',[0x6a,0x9521]),nbrush=api('CreateSolidBrush',0x006a9521);assert(brush&&nbrush);
 const oldPen=call('select',[dc,pen]),nop=api('SelectObject',ndc,npen),oldBrush=call('select',[dc,brush]),nobr=api('SelectObject',ndc,nbrush);

 const initial=Buffer.alloc(4096);for(let i=0;i<1024;i++)initial.writeUInt32LE(0x0021456a,i*4);
 const rows=[{name:'selected pen/brush',r:[2,3,28,27,10,8]}, {name:'negative left/top',r:[-7,-3,24,25,11,9]}, {name:'signed corner dimensions',r:[1,2,29,30,-9,-7]}, {name:'zero corner',r:[2,3,25,26,0,0]}, {name:'reversed bounds',r:[27,26,3,2,10,8]}, {name:'empty bounds',r:[4,4,4,4,6,6]}, {name:'large corner',r:[2,3,25,26,32767,32767]}, {name:'NULL brush',r:[2,3,28,27,10,8],stock:5}, {name:'default brush',r:[2,3,28,27,10,8],defaultBrush:true}, {name:'default pen and brush',r:[2,3,28,27,10,8],defaultBrush:true,defaultPen:true}, {name:'NULL pen',r:[2,3,28,27,10,8],nullPen:true}, {name:'clip',r:[-7,-3,30,29,10,8],clip:true}, {name:'viewport/window origins',r:[-8,-7,18,17,9,7],transform:true}, {name:'ROP2 XOR',r:[2,3,28,27,10,8],rop:7}, {name:'ROP2 NOP',r:[2,3,28,27,10,8],rop:11}, {name:'null DC',r:[2,3,28,27,10,8],dc:0}, {name:'invalid small DC',r:[2,3,28,27,10,8],dc:0xfe}];
 let cases=0;
 for(const route of ['round','named','indirect']){
 if(route==='indirect'){ put(data+0x380,Buffer.from('GDI\0'));const hm=call('module',[ds,0x380]);assert(hm);put(data+0x390,Buffer.from('RoundRect\0'));const off=call('proc',[hm,ds,0x390]),sel=w(0x248);assert(off&&sel,'GetProcAddress by name returns far entry');const far=Buffer.alloc(4);far.writeUInt16LE(off,0);far.writeUInt16LE(sel,2);put(data+0x1c0,far);}
 for(const row of rows){
  const save16=[],save32=[];
  if(row.stock!==undefined||row.defaultBrush){save16.push(call('select',[dc,row.defaultBrush?oldBrush:call('stock',[row.stock])]));save32.push(api('SelectObject',ndc,row.defaultBrush?nobr:api('GetStockObject',row.stock)));}
  if(row.nullPen||row.defaultPen){save16.push(call('select',[dc,row.defaultPen?oldPen:call('stock',[8])]));save32.push(api('SelectObject',ndc,row.defaultPen?nop:api('GetStockObject',8)));}
  if(row.clip){call('clip',[dc,5,6,24,25]);api('IntersectClipRect',ndc,5,6,24,25);call('exclude',[dc,11,10,17,19]);api('ExcludeClipRect',ndc,11,10,17,19);}
  if(row.transform){call('viewport',[dc,7,9]);api('SetViewportOrgEx',ndc,7,9,0);call('window',[dc,-2,-1]);api('SetWindowOrgEx',ndc,-2,-1,0);}
  call('rop',[dc,row.rop||13]);api('SetROP2',ndc,row.rop||13);call('move',[dc,17,19]);api('MoveToEx',ndc,17,19,0);
  put(bits,initial);np(nbits,initial);const actual=call(route,[row.dc===undefined?dc:row.dc,...row.r]),expected=api('RoundRect',row.dc===undefined?ndc:row.dc,...row.r);
  assert.equal(actual,expected&65535,row.name+' native BOOL');const pixels=bytes(bits,4096);assert.deepEqual(pixels,nb(nbits,4096),row.name+' full native bitmap');assert.equal(call('pos',[dc]),17|(19<<16),'position unchanged');
  if(row.name==='selected pen/brush'){assert.notDeepEqual(pixels,initial,'actual drawing required');assert.equal(pixels.readUInt32LE((15*32+15)*4)&0xffffff,0x0021956a,'selected brush interior');assert.equal(pixels.readUInt32LE((3*32+15)*4)&0xffffff,0x00d95733,'selected pen perimeter');assert.deepEqual(pixels.subarray((3*32+2)*4,(3*32+2)*4+4),initial.subarray((3*32+2)*4,(3*32+2)*4+4),'rounded corner excludes rectangular corner');}
  if(row.name==='NULL brush')assert.deepEqual(pixels.subarray((15*32+15)*4,(15*32+15)*4+4),initial.subarray((15*32+15)*4,(15*32+15)*4+4),'NULL brush interior retained');
  if(row.transform){call('viewport',[dc,0,0]);api('SetViewportOrgEx',ndc,0,0,0);call('window',[dc,0,0]);api('SetWindowOrgEx',ndc,0,0,0);}
  if(row.clip){call('selectClip',[dc,0]);api('SelectClipRgn',ndc,0);}
  if(row.nullPen||row.defaultPen){call('select',[dc,save16.pop()]);api('SelectObject',ndc,save32.pop());}
  if(row.stock!==undefined||row.defaultBrush){call('select',[dc,save16.pop()]);api('SelectObject',ndc,save32.pop());}
  console.log('PASS '+route+' '+row.name);cases++;
 }
 }
 call('select',[dc,oldPen]);call('select',[dc,oldBrush]);call('select',[dc,oldBm]);for(const h of [pen,brush,bm])assert.equal(call('delete',[h]),1);assert.equal(call('deleteDC',[dc]),1);
 api('SelectObject',ndc,nop);api('SelectObject',ndc,nobr);api('SelectObject',ndc,nobm);for(const h of [npen,nbrush,nbm])assert.equal(api('DeleteObject',h),1);assert.equal(api('DeleteDC',ndc),1);
 console.log('PASS '+cases+' imported NE RoundRect/native pixel comparisons, named imports/GetProcAddress, signed WORDs, Pascal/register/flags/selectors/guards');
 }finally{ne.hostCtx.stopAudio?.();native?.hostCtx.stopAudio?.();}
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});module.exports={image,main};
