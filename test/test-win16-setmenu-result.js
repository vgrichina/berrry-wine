'use strict';

// Win98 guest USER compatibility, through the complete production module and
// loader-relocated NE ordinals, not real input or a Windows/Wine reference run.
// Microsoft SDK: SetMenu returns BOOL; NULL detaches without destroying the menu.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setmenu
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setmenu
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');

function image({strict=0,strictMenu=false}={}) {
  const b=Buffer.alloc(0x9400),n=0x80;
  modalImage().b.copy(b,0,0,0x200);
  const w=(p,v)=>b.writeUInt16LE(v,p);
  w(n+0x40,0x40);w(n+0x42,0x3000);w(n+0x46,0x3000);
  w(n+0x48,0x600);w(n+0x4a,0x3000);w(n+0x4e,0xf000);
  w(n+0x18,0xe000);
  // Two real RT_MENU entries: ordinal 301 and the counted name NamedMenu.
  w(n+0x24,0xe0);const rt=n+0xe0;
  b.fill(0,rt,0x200);w(rt,4);w(rt+2,0x8004);w(rt+4,2);
  for(let i=0;i<2;i++) {const p=rt+10+12*i;w(p,0x900+i*16);w(p+2,2);w(p+6,i?0x28:0x812d);}
  b[rt+0x28]=9;b.write('NamedMenu',rt+0x29);
  for(let i=0;i<2;i++){const p=0x9000+i*0x100;w(p+4,0x80);w(p+6,740+i);
    for(const [j,ch]of [...'File\0'].entries())w(p+8+j*2,ch.charCodeAt(0));}
  const c=[],relocs=[],refs=[],checks=[],frames=[];
  const emit=(...a)=>c.push(...a),word=v=>emit(v&255,v>>>8&255);
  const save=o=>{emit(0xa3);word(o);},store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const push=v=>{emit(0x68);word(v);},mem=o=>{emit(0xff,0x36);word(o);};
  const arg=v=>typeof v==='object'?mem(v.at):push(v);
  const api=o=>{emit(0x9a);relocs.push({at:c.length,o});word(0xffff);word(0);};
  let output=0x400;
  function call(label,o,args,expected) {
    const out=output;output+=32;
    checks.push({label,out,expected});frames.push(out);
    store(out+14,0x3939);emit(0x8b,0xc4);save(out+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    args.forEach(arg);api(o);save(out);
    emit(0x8b,0xc4);save(out+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(out+r);}
    return out;
  }
  const set=(label,h,m,answer)=>call(label,158,[h,m],answer);
  const get=(label,h,m)=>call(label,157,[h],m);
  const ref=at=>({at});
  emit(0x89,0x3e,0,0); // Save loader-provided HINSTANCE.
  if(strict){set('unallocated narrow handle must trap',strictMenu?0:strict,strictMenu?strict:0,0);store(0x7e,0x600d);emit(0xeb,0xfe);}
  else {
    // WNDCLASS16 at DS:0x80. The callback pointer is an actual CS:offset.
    emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
    mem(0);emit(0x58);save(0x8a);store(0x96,0x180);emit(0x8c,0xd8);save(0x98);
    emit(0x1e);push(0x80);api(57);save(2);
    const create=(out,cls=0x180)=>{
      emit(0x1e);push(cls);push(0);push(0);push(0);push(0);
      for(const v of [0,0,90,60,0,0])push(v);
      mem(0);push(0);push(0);api(41);save(out);
      checks.push({label:'CreateWindow '+out,out,expected:'nonzero'});
    };
    create(4);api(151);save(0x30);
    mem(0x30);push(0);push(731);emit(0x1e);push(0x1c0);api(411);
    checks.push({label:'registered class',out:2,expected:'nonzero'},
      {label:'CreateMenu mapped handle',out:0x30,expected:'mapped'});
    get('initial window has no menu',ref(4),0);
    set('dynamic attach',ref(4),ref(0x30),1);get('exact mapped dynamic identity',ref(4),ref(0x30));
    set('NULL HWND fails',0,ref(0x30),0);
    set('unknown low HWND fails',0x42,ref(0x30),0);
    set('FFFF HWND keeps existing admission failure',0xffff,ref(0x30),0);
    get('invalid target calls preserve attachment',ref(4),ref(0x30));
    set('unknown low HMENU fails',ref(4),77,0);
    get('invalid menu preserves attachment',ref(4),ref(0x30));
    set('detach succeeds',ref(4),0,1);get('detach clears GetMenu',ref(4),0);
    set('reattach succeeds',ref(4),ref(0x30),1);get('reattach keeps identity',ref(4),ref(0x30));
    // Use a different dynamic object for invalid-menu retirement, so the valid
    // attachment and original caller's handle stay independent.
    api(151);save(0x32);mem(0x32);api(152);save(0x34);
    checks.push({label:'DestroyMenu succeeded',out:0x34,expected:1});
    api(151);save(0x38);
    checks.push({label:'released narrow HMENU slot is reused',out:0x38,expected:ref(0x32)});
    mem(0x38);push(0);push(733);emit(0x1e);push(0x1c0);api(411);
    set('reused HMENU maps to new live object',ref(4),ref(0x38),1);
    get('reused HMENU identity',ref(4),ref(0x38));
    set('replace menu does not destroy original',ref(4),ref(0x30),1);
    mem(0x38);api(152);
    // DestroyMenu forgets its narrow mapping. Test a valid mapped HWND after
    // retirement separately; do not broaden strict unallocated-index policy.
    mem(4);api(53);save(0x36);
    for(const [from,to]of [[0x60,0x70],[0x62,0x72],[0x68,0x78],[0x6a,0x7a]]){emit(0xa1);word(from);save(to);}
    checks.push({label:'DestroyWindow succeeded',out:0x36,expected:1});
    set('destroyed narrow HWND fails',ref(4),0,0);get('destroyed HWND has no menu',ref(4),0);
    create(6);set('later lifetime attach',ref(6),ref(0x30),1);
    get('later lifetime mapped identity',ref(6),ref(0x30));
    set('later lifetime detach',ref(6),0,1);mem(6);api(53);
    // Builtin and zero-procedure class routes use the same public APIs.
    for(const [cls,h]of [[0x1a0,8],[0x1e0,10]]) {
      if(h===10){store(0x82,0);store(0x84,0);store(0x96,cls);emit(0x1e);push(0x80);api(57);}
      create(h,cls);set('alternate WNDPROC attach '+h,ref(h),ref(0x30),1);
      get('alternate WNDPROC identity '+h,ref(h),ref(0x30));
      set('alternate WNDPROC detach '+h,ref(h),0,1);mem(h);api(53);
    }
    // Class-resource identities must survive a public GetMenu -> detach ->
    // SetMenu round trip. Item IDs are authored literals, not observed values.
    for(const [i,cls,menuName]of [[0,0x240,301],[1,0x260,0x220]]) {
      store(0x92,menuName);if(i){emit(0x8c,0xd8);save(0x94);}else store(0x94,0);
      store(0x96,cls);emit(0x1e);push(0x80);api(57);
      create(12,cls);const identity=call('class menu exists '+i,157,[ref(12)],'mapped');
      call('class resource item '+i,264,[ref(identity),0],740+i);
      set('class detach '+i,ref(12),0,1);get('class detached '+i,ref(12),0);
      set('class reattach '+i,ref(12),ref(identity),1);
      get('class exact identity '+i,ref(12),ref(identity));
      call('class reattached item '+i,264,[ref(identity),0],740+i);
      set('class final detach '+i,ref(12),0,1);mem(12);api(53);
    }
    mem(0x30);api(152);get('NULL remains empty',0,0);
    store(0x7e,0x600d);emit(0xeb,0xfe);
  }
  const proc=c.length;
  emit(0x55,0x8b,0xec,0x53,0x56,0x57);
  for(const [msg,out]of [[2,0x60],[0x82,0x62]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    emit(0xff,0x76,14);api(157);save(out);
    // Live destruction callbacks also exercise SetMenu with the current menu.
    emit(0xff,0x76,14,0x50);api(158);save(out+8);
    c[jump]=c.length-jump-1;assert(c[jump]<128);
  }
  emit(0xb8,1,0,0x33,0xd2,0x5f,0x5e,0x5b,0x5d,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});
  assert(c.length<0x3000);assert(output<0x3000);
  b.set(c,0x400);w(0x3400,relocs.length);
  relocs.forEach((r,i)=>{const p=0x3402+8*i;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,1);w(p+6,r.o);});
  assert(0x3402+8*relocs.length<0x6000);
  for(const [o,s]of [[0x180,'SetMenuBridge'],[0x1a0,'STATIC'],[0x1c0,'Command'],[0x1e0,'ZeroMenuBridge'],
    [0x220,'NamedMenu'],[0x240,'NumericMenuBridge'],[0x260,'NamedMenuBridge']])b.write(s+'\0',0x6000+o);
  return {b,checks,frames,strict};
}

async function run(module,options={}) {
  const diagnostics=[];
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host){const log=host.log_i32;
      host.log_i32=v=>{diagnostics.push(v>>>0);return log(v);};}}),e=f.exports;
  try {
    const t=image(options);new Uint8Array(f.memory.buffer).set(t.b,e.get_staging());assert(e.load_ne(t.b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    if(options.strict){assert.throws(()=>{for(let i=0;i<100;i++){e.clear_yield();e.run(500);}},WebAssembly.RuntimeError);
      assert.equal(get(0x7e),0,'strict conversion never returns to guest');
      assert.deepEqual(diagnostics.slice(0,2),[0xca16a9f3,options.strict],'actual strict handle-conversion diagnostic');
      assert.equal(diagnostics.length,3);
      const result={strict:options.strict,menu:!!options.strictMenu,diagnostics,pass:true};console.log(JSON.stringify(result));return result;}
    for(let i=0;i<300&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'finite actual NE completion');
    const results=[];
    const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error.message});}};
    for(const c of t.checks)check(c.label,()=>{
      if(c.expected==='nonzero')assert.notEqual(get(c.out),0);
      else if(c.expected==='mapped')assert(get(c.out)>=0x100&&get(c.out)<0x8000);
      else assert.equal(get(c.out),typeof c.expected==='object'?get(c.expected.at):c.expected);
    });
    for(const o of t.frames)check('Pascal ABI/frame '+o,()=>{
      assert.equal(get(o+2),get(o+4));
      assert.deepEqual([6,8,10,12].map(i=>get(o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d]);assert.equal(get(o+14),0x3939);
    });
    check('actual far live DESTROY/NCDestroy menu identity and BOOL',()=>{
      // The first custom window is destroyed while its dynamic menu is attached.
      assert.deepEqual([0x70,0x72].map(get),[get(0x30),get(0x30)]);
      assert.deepEqual([0x78,0x7a].map(get),[1,1]);
    });
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    console.log(JSON.stringify({results,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length}));
    assert(results.every(x=>x.pass),'actual NE SetMenu public contract');return results;
  }finally{f.hostCtx.stopAudio?.();}
}
if(require.main===module) {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  const module=new WebAssembly.Module(bytes);
  (async()=>{await run(module);for(const strict of [0x7fff,0x8000])for(const strictMenu of [false,true])await run(module,{strict,strictMenu});
    if(!process.argv.includes('--public-only'))require('./test-win16-setmenu-result.cjs').run();
  })().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
module.exports={image,run};
