'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const {MiniPe}=require(root+'/test/helpers/mini-pe');
const PNG=require(root+'/node_modules/pngjs').PNG;
function template(){
 const image=new PNG({width:640,height:480});
 for(let y=0;y<480;y++)for(let x=0;x<640;x++){const i=(y*640+x)*4;image.data.set([30+(x%11),45+(y%7),55,255],i);}
 const glyphs={N:['10001','11001','10101','10011','10001'],E:['11111','10000','11110','10000','11111'],W:['10001','10001','10101','11011','10001'],G:['01111','10000','10111','10001','01111'],A:['01110','10001','11111','10001','10001'],M:['10001','11011','10101','10001','10001'],T:['11111','00100','00100','00100','00100'],U:['10001','10001','10001','10001','01110'],O:['01110','10001','10001','10001','01110'],R:['11110','10001','11110','10010','10001'],I:['11111','00100','00100','00100','11111'],L:['10000','10000','10000','10000','11111'],Q:['01110','10001','10101','10010','01101'],D:['11110','10001','10001','10001','11110'],P:['11110','10001','11110','10000','10000'],S:['01111','10000','01110','00001','11110'],B:['11110','10001','11110','10001','11110'],H:['10001','10001','11111','10001','10001']};
 const text=(s,y,scale=3)=>{let x=Math.floor((640-(s.length*6-1)*scale)/2);for(const c of s){const g=glyphs[c];if(g)for(let j=0;j<5;j++)for(let k=0;k<5;k++)if(g[j][k]==='1')for(let a=0;a<scale;a++)for(let b=0;b<scale;b++)image.data.set([255,235,150,255],((y+j*scale+b)*640+x+k*scale+a)*4);x+=6*scale;}};
 text('POPULOUS',20,7);text('THE BEGINNING',80,3);text('NEW GAME',135);text('TUTORIAL',165);text('LOAD GAME',195);text('QUIT',315);return image;
}
function fixture(){
 const image=template(),p=new MiniPe({imports:{KERNEL32:['Sleep','CreateThread','ExitProcess'],USER32:['ChangeDisplaySettingsA','RegisterClassA','CreateWindowExA','GetDC','PeekMessageA','DispatchMessageA','DefWindowProcA'],GDI32:['SetDIBitsToDevice','PatBlt'],DINPUT:['DirectInputCreateA']}});
 const words=v=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32LE(x>>>0,i*4));return b;};
 const data={};const add=(n,b=4)=>data[n]=p.data(n,b);
 add('wc',40);add('class','AuthoredMenuFrame6048');add('title','Authored post init GDI and ordinary DI');for(const n of ['hwnd','dc','msg','di','mouse','tid','phase','selected','downs','ups','consumed','count'])add(n,n==='msg'?32:4);
 const object=add('object',words([0x12345678,1,0,0,0,0,0,0,17,29,0,0,0,0,0,0,640,480]));
 add('dimensions',Buffer.from([128,2,224,1]));add('records',160);add('lastRecords',160);add('lastCount');add('trace',24);
 const dm=Buffer.alloc(156);dm.writeUInt16LE(156,36);dm.writeUInt32LE(0x1c0000,40);dm.writeUInt32LE(32,104);dm.writeUInt32LE(640,108);dm.writeUInt32LE(480,112);add('dm',dm);
 const bmi=Buffer.alloc(40);bmi.writeUInt32LE(40);bmi.writeInt32LE(640,4);bmi.writeInt32LE(-480,8);bmi.writeUInt16LE(1,12);bmi.writeUInt16LE(24,14);add('bmi',bmi);
 const pixels=Buffer.alloc(640*480*3);for(let i=0;i<640*480;i++){pixels[i*3]=image.data[i*4+2];pixels[i*3+1]=image.data[i*4+1];pixels[i*3+2]=image.data[i*4];}add('pixels',pixels);
 add('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
 const objs=Buffer.alloc(112);for(let i=0;i<7;i++){objs.writeUInt32LE(i<3?i*4:i+9,i*16+4);objs.writeUInt32LE(i<3?3:12,i*16+8);}add('objs',objs);add('format',words([24,16,2,16,7,data.objs]));add('property',words([20,16,0,0,64]));
 p.dataLabel('wc',4,'proc');const wc=p.blobs.find(b=>b.at===data.wc-0x401000).bytes;wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(data.class,36);
 const m=n=>({m:data[n]??n}),call=(n,args=[])=>{for(const a of [...args].reverse())a?.m?p.pushMem(a.m):a?.label?p.pushLabel(a.label):p.push(a);p.callImport(n);};
 const set=(a,v)=>{p.movEax(v);p.storeEax(a);};
 const com=(slot,args)=>{for(const a of [...args].reverse())a?.m?p.pushMem(a.m):p.push(a);p.pushMem('mouse');p.loadEax('mouse');p.movEcxFromEaxPtr();p.callEcxDisp8(slot*4);p.testEax();p.jnz('failed');};
 p.label('entry');call('ChangeDisplaySettingsA',[data.dm,0]);call('RegisterClassA',[data.wc]);call('CreateWindowExA',[0,data.class,data.title,0x90000000,0,0,640,480,0,0,0x400000,0]);p.storeEax('hwnd');call('GetDC',[m('hwnd')]);p.storeEax('dc');
 // Real main-thread initialization, no diagnostic break/watch or host writes.
 set(object+32,100);set(object+36,100);set(data.trace,100);set(data.trace+4,100);call('Sleep',[40]);
 for(const [a,dest] of [[data.dimensions,object+32],[data.dimensions+2,object+36]]){p._b(0x0f,0xbf,0x05);p._d(a);p._b(0x99,0x2b,0xc2,0xd1,0xf8);p.storeEax(dest);p.storeEax(data.trace+(dest===object+32?8:12));}
 set(data.phase,1);call('CreateThread',[0,0,{label:'worker'},object,0,data.tid]);call('Sleep',[400]);
 call('SetDIBitsToDevice',[m('dc'),0,0,640,480,0,0,0,480,data.pixels,data.bmi,0]);set(data.phase,2);
 p.label('pump');p.loadEax('selected');p.testEax();p.jz('messages');call('PatBlt',[m('dc'),0,0,640,480,0x42]);p.label('messages');call('PeekMessageA',[data.msg,0,0,0,1]);p.testEax();p.jz('sleep');call('DispatchMessageA',[data.msg]);p.label('sleep');call('Sleep',[5]);p.jmp('pump');
 p.label('worker');call('DirectInputCreateA',[0x400000,0x700,data.di,0]);p.testEax();p.jnz('failed');p.push(0);p.push(data.mouse);p.push(data.guid);p.pushMem('di');p.loadEax('di');p.movEcxFromEaxPtr();p.callEcxDisp8(12);p.testEax();p.jnz('failed');
 com(11,[data.format]);com(13,[0,10]);com(6,[1,data.property]);com(7,[]);
 p.label('poll');set(data.count,10);com(10,[16,data.records,data.count,0]);p.loadEax('count');p.testEax();p.jz('again');p.storeEax('lastCount');p._b(0x01,0x05);p._d(data.consumed);p._b(0x8b,0xc8,0xbe);p._d(data.records);p._b(0xbf);p._d(data.lastRecords);p._b(0xc1,0xe1,4,0xf3,0xa4);p.loadEax('count');p._b(0x8b,0xc8,0xbe);p._d(data.records);
 p.label('record');p._b(0x8b,0x06);p.cmpEax(0);p.jz('x');p.cmpEax(4);p.jz('y');p.cmpEax(12);p.jnz('next');p._b(0x8b,0x46,4);p.testEax();p.jz('up');p.incMem('downs');p.loadEax(object+32);p.cmpEax(320);p.jnz('next');p.loadEax(object+36);p.cmpEax(143);p.jnz('next');set(data.selected,1);p.jmp('next');p.label('up');p.incMem('ups');p.jmp('next');
 p.label('x');p._b(0x8b,0x46,4,0x01,0x05);p._d(object+32);p.jmp('next');p.label('y');p._b(0x8b,0x46,4,0x01,0x05);p._d(object+36);
 p.label('next');p._b(0x83,0xc6,16);p.decEcx();p.jnz('record');p.label('again');call('Sleep',[1]);p.jmp('poll');
 p.label('proc');p.jmpImport('DefWindowProcA');p.label('failed');call('ExitProcess',[254]);
 return {bytes:p.build('entry'),data,object,vtable:0x12345678,mouseStartLabel:'worker',image};
}

const assert = require('node:assert/strict');
const {Win98Renderer} = require('../lib/renderer');
const {createCanvas} = require('../lib/raster-canvas');
const {install} = require('../tools/populous-menu-frame-controller.cjs');
async function controls() {
 const results=[];
 for (const kind of ['default','off','positive','premature','loading','rolling','shifted','stale-frame','stale-instance','foreign-hook','foreign-retirement','cap0','cap64','unsafe']) {
  const renderer=new Win98Renderer(createCanvas(640,480)), image=template(), tasks=[], calls=[], owner={};
  let state={valid:true,live:true,postInit:true,debugClear:true,instance:owner,bounds:[0,0,640,480],
   x:320,y:240,buttons:0,queueEmpty:true,keysEmpty:true,ringHead:0,ringTail:0,
   motionConsumed:false,downConsumed:false,upConsumed:false,guestPressed:0};
  const paint=p=>{const c=renderer.canvas.getContext('2d'),d=c.createImageData(640,480);d.data.set(p.data);c.putImageData(d,0,0);};
  paint(image);
  let reads=0;
  // Unit controls model receipts only. The separate checked-PE CLI gate must
  // establish actual guest parsing and selected-frame behavior before an original.
  renderer.handleRelativeMouseMove=(dx,dy)=>calls.push(['move',dx,dy]);
  renderer.handleMouseDown=()=>calls.push(['down']);
  renderer.handleMouseUp=()=>calls.push(['up']);
  const before=renderer.observePresentationPublication;
  const options={renderer,template:image,readState:()=>{reads++;return {...state};},safeBoundary:()=>kind!=='unsafe',defer:f=>tasks.push(f)};
  if(kind!=='default')options.enabled=kind!=='off';
  if(kind==='cap0')options.maxCandidates=0;
  const control=install(options);
  const publish=async seq=>{const display={source:renderer.canvas,output:renderer.canvas};
   renderer._immutablePublicationSequence=seq;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,seq);while(tasks.length)tasks.shift()();};
  if(kind==='premature')state.postInit=false;
  if(['loading','rolling','cap64'].includes(kind))renderer.canvas.getContext('2d').fillRect(0,0,640,480);
  if(kind==='shifted'){
   const p={data:new Uint8ClampedArray(image.data.length)};
   for(let y=0;y<480;y++)p.data.set(image.data.subarray(y*640*4,(y*640+639)*4),(y*640+1)*4);paint(p);
  }
  if(kind==='stale-frame'){
   const display={source:renderer.canvas,output:renderer.canvas};
   renderer._immutablePublicationSequence=1;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,1);renderer._immutablePublicationSequence=2;tasks.shift()();
  } else if(kind==='foreign-hook'){
   const display={source:renderer.canvas,output:renderer.canvas};
   renderer._immutablePublicationSequence=1;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,1);renderer.observePresentationPublication=()=>{};tasks.shift()();
  } else await publish(1);
  if(kind==='positive'||kind==='stale-instance'){
   state={...state,y:143,ringHead:1,ringTail:1,motionConsumed:true};
   if(kind==='stale-instance')state.instance={};
   await publish(2);
  }
  if(kind==='positive'){
   state={...state,buttons:1,ringHead:2,ringTail:2,downConsumed:true,guestPressed:1};
   await publish(3);
   state={...state,buttons:0,ringHead:3,ringTail:3,upConsumed:true,guestPressed:0};
   await publish(4);
   assert.deepEqual(calls,[['move',0,-97],['down'],['up']]);
   assert.equal(control.snapshot().phase,'done');
   await publish(5);assert.equal(calls.length,3);
  } else {
   assert.equal(calls.filter(x=>x[0]==='down').length,0);
   if(!['stale-instance','foreign-retirement'].includes(kind))assert.equal(calls.length,0);
  }
  if(kind==='cap64'){for(let i=2;i<=70;i++)await publish(i);assert.equal(control.snapshot().candidates,64);assert.equal(control.snapshot().reason,'candidate-cap');}
  const foreign=()=>{};
  if(kind==='foreign-retirement')renderer.observePresentationPublication=foreign;
  const result=control.close();assert(result.candidates<=64&&result.matched<=8);
  if(kind==='foreign-retirement')assert.equal(renderer.observePresentationPublication,foreign);
  else if(kind!=='foreign-hook')assert.equal(renderer.observePresentationPublication,before);
  if(['default','off'].includes(kind))assert.equal(reads,0);
  results.push({kind,...result,calls});
 }
 console.log(JSON.stringify({pass:true,unitOnly:true,results}));
}
module.exports={template,fixture,controls};
if(require.main===module)controls().catch(e=>{console.error(e);process.exitCode=1;});

