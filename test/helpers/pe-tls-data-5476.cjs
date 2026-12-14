'use strict';
// Authored x86 guest ABI fixture, never a host-simulated callback.
const {MiniPe,IMAGE_BASE}=require('./mini-pe');
module.exports=function fixture({raw=13,zero=7,count=2,pause=false}={}) {
  const p=new MiniPe({imports:{'KERNEL32.dll':['GetCurrentThreadId','Sleep','OutputDebugStringA','ExitProcess',...(pause?['OpenEventA','SetEvent','WaitForSingleObject','CloseHandle']:[])]}});
  const sourceBytes=Buffer.alloc(raw+12,0xd7);sourceBytes.writeUInt32LE(0x13572468,0);
  for(let i=0;i<raw;i++)sourceBytes[i+4]=(i*37+19)&255;
  sourceBytes.writeUInt32LE(0x24681357,raw+8);
  const source=p.data('source',sourceBytes),template=source+4;
  const guards=p.data('indexGuards',Buffer.from('78563412abababab21436587','hex')),index=guards+4;
  const tls=p.data('tls',24),array=p.data('array',(count+2)*4),order=p.data('order',4),stack=p.data('stack',4),block=p.data('block',4);
  const fail=[];
  const check=(v,label)=>{p.cmpEax(v);const f='fail'+fail.length;fail.push([f,label]);p.jnz(f);};
  const note=s=>{p.push(p.data('note'+p.blobs.length,'5476:'+s));p.callImport('OutputDebugStringA');};
  const readByte=(off,value,label)=>{p._b(0x0f,0xb6,0x82);p._d(off);check(value,label);};
  const inspect=(step)=>{
    p.loadEax(index);p._b(0x3d);p._d(80); // unsigned index < emulator's finite slot vector
    const f='fail'+fail.length;fail.push([f,'index-range']);p._b(0x0f,0x83);p._rel(f);
    p._b(0x89,0xc1,0x64,0xa1);p._d(0x2c); // ecx=index; eax=FS:[2c]
    p._b(0x8b,0x14,0x88,0x89,0xd0); // edx=[eax+ecx*4]; eax=edx
    p.testEax();const z='fail'+fail.length;fail.push([z,'null-block']);p.jz(z);
    if(step===0)p.storeEax(block);else {p._b(0x3b,0x05);p._d(block);const b='fail'+fail.length;fail.push([b,'changed-block']);p.jnz(b);}
    for(let i=0;i<raw;i++)readByte(i,step&&i===0?0x91:sourceBytes[i+4],'template-byte-'+i);
    for(let i=0;i<zero;i++)readByte(raw+i,step&&i===0?0x82:0,'zero-byte-'+i);
    for(const [a,v] of [[guards,0x12345678],[guards+8,0x87654321],[source,0x13572468],[source+raw+8,0x24681357]]){p.loadEax(a);check(v,'source-index-guard');}
    // Both template and the following nonzero source bytes remain immutable.
    for(let i=0;i<raw+4;i++){p._b(0x0f,0xb6,0x05);p._d(template+i);check(sourceBytes[i+4],'source-byte-'+i);}
  };
  for(let i=0;i<count;i++){
    p.dataLabel('array',i*4,'cb'+i);p.label('cb'+i);
    for(const [off,v] of [[4,IMAGE_BASE],[8,1],[12,0]]){p._b(0x8b,0x44,0x24,off);check(v,'ABI-'+off);}
    p.loadEax(order);check(i,'order');inspect(i);
    if(i===0){if(raw){p._b(0xc6,0x02,0x91);}if(zero){p._b(0xc6,0x82);p._d(raw);p._b(0x82);}}
    p._b(0x8d,0x44,0x24,16);if(i===0)p.storeEax(stack);else {p._b(0x3b,0x05);p._d(stack);const f='fail'+fail.length;fail.push([f,'callback-stack']);p.jnz(f);}
    p.callImport('GetCurrentThreadId');check(1,'actual-primary');p.incMem(order);note('callback:'+i);
    p.push(1);p.callImport('Sleep');p.movEax(0x76543210);p.ret(12);
  }
  p.dataLabel('array',(count+1)*4,'poison');p.label('poison');note('FAIL:null-poison');p.push(253);p.callImport('ExitProcess');
  p.label('entry');p.loadEax(order);check(count,'entry-order');inspect(count?1:0);
  if(count){p._b(0x89,0xe0,0x3b,0x05);p._d(stack);const f='fail'+fail.length;fail.push([f,'entry-stack']);p.jnz(f);}
  note('entry');
  if(pause){
    const handle=p.data('eventHandle',4);
    for(const [name,api] of [['5452:tls-ready','SetEvent'],['5452:tls-gate','WaitForSingleObject']]){
      p.push(p.data('event'+p.blobs.length,name));p.push(0);p.push(0x1f0003);p.callImport('OpenEventA');p.storeEax(handle);
      if(api==='WaitForSingleObject')p.push(0xffffffff);p.pushEax();p.callImport(api);check(api==='SetEvent'?1:0,'event');p.pushMem(handle);p.callImport('CloseHandle');check(1,'close');
    }
    // This executes after the public gate is released, including after a
    // restore. The saved TLS index/vector/block must retain callback writes.
    inspect(count?1:0);note('gate-data');
  }
  p.push(37);p.callImport('ExitProcess');
  for(const [f,label] of fail){p.label(f);note('FAIL:'+label);p.push(254);p.callImport('ExitProcess');}
  const bytes=p.build('entry'),offset=a=>0x200+a-0x401000;
  for(const [off,v] of [[0,template],[4,template+raw],[8,index],[12,array],[16,zero]])bytes.writeUInt32LE(v,offset(tls)+off);
  bytes.writeUInt32LE(tls-IMAGE_BASE,0x58+96+9*8);bytes.writeUInt32LE(24,0x58+100+9*8);
  return {bytes,offset,tls,array,index,template,source,order,stack,block,raw,zero,count};
};
