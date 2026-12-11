'use strict';
// Public x86 SetWindowPos on actual created ordinary windows. Independent
// expected orders follow explicit NOACTIVATE positioning calls, never creation
// activation assumptions. Desktop mode uses real workers and socket transport;
// the two guest contexts are in one OS process (not a race proof).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {guest} = require('./test-gettopwindow-public');
const {ProcessDesktop} = require('../lib/process-desktop');
const u32 = n => [n,n>>>8,n>>>16,n>>>24].map(x=>x&255);
async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes),cases=[];let calls=0;
  function check(name,fn){try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(e){cases.push({name,pass:false,error:e.stack});console.error('FAIL '+name+' '+e.stack);}}
  for(const mode of ['local','renderer','desktop']) {
    let root,peer,a,b;
    try {
      if(mode==='desktop'){root=new ProcessDesktop({endpoint:null,observeDirectory:null});peer=new ProcessDesktop({endpoint:root.endpoint,observeDirectory:null});}
      a=await guest(module,root,null,0x10001);
      if(mode!=='local')b=await guest(module,peer,mode==='renderer'?a.renderer:null,0x20001);
      const test=(label,fn)=>check(mode+': '+label,fn);
      const a1=a.create(),a2=a.create(),a3=a.create();
      const b1=b?.create(),b2=b?.create();
      const all=[a1,a2,a3,...(b?[b1,b2]:[])];
      const geometry=()=>all.map(h=>{
        const g=a.live.has(h)?a:b,w=g.renderer.windows[h];
        return [h,w.x,w.y,w.w,w.h,w.visible,w.enabled,g.api('GetForegroundWindow')];
      });
      function order(expected) {
        for(const g of [a,b].filter(Boolean)) {
          assert.equal(g.api('GetTopWindow',0),expected[0]);
          assert.equal(g.api('GetTopWindow',g.api('GetDesktopWindow')),expected[0]);
          for(let i=0;i<expected.length;i++) {
            const h=expected[i];
            assert.equal(g.api('GetWindow',h,0),expected[0],'FIRST');
            assert.equal(g.api('GetWindow',h,1),expected.at(-1),'LAST');
            assert.equal(g.api('GetWindow',h,2),expected[i+1]||0,'NEXT');
            assert.equal(g.api('GetWindow',h,3),expected[i-1]||0,'PREV');
          }
          const local=expected.filter(h=>g.live.has(h));
          const ranks=[...local].sort((x,y)=>g.e.wnd_z_get(y)-g.e.wnd_z_get(x));
          assert.deepEqual(ranks,local,'WAT rank projection');
          const rendered=Object.values(g.renderer.windows).filter(w=>!w.isChild)
            .sort((x,y)=>y.zOrder-x.zOrder).map(w=>w.hwnd);
          assert.deepEqual(rendered,root?local:expected,'renderer projection');
        }
        if(root) {
          const rows=root.snapshot().rows.filter(r=>!r.parent).sort((x,y)=>y.order-x.order||y.z-x.z);
          console.log('OBS '+JSON.stringify(rows.map(r=>({hwnd:r.hwnd,z:r.z,order:r.order,session:r.session}))));
          assert.deepEqual(rows.map(r=>r.hwnd),expected,'authority order');
        }
      }
      // Establish the entire order through explicit TOP calls, including a
      // foreign pair interleaved with local windows. No creation oracle.
      const bottomToTop=b?[a1,b1,a2,b2,a3]:all;
      let expected=[...bottomToTop].reverse();
      for(const h of bottomToTop)(a.live.has(h)?a:b).position(h);
      test('explicit TOP establishes order',()=>order(expected));
      const unchanged=geometry();
      a.position(a2,1);expected=expected.filter(h=>h!==a2).concat(a2);
      test('BOTTOM changes public, renderer and registry order',()=>order(expected));
      a.position(a1,0);expected=[a1,...expected.filter(h=>h!==a1)];
      test('TOP changes public, renderer and registry order',()=>order(expected));
      a.position(a1,1);expected=expected.filter(h=>h!==a1).concat(a1);
      test('BOTTOM moves a former top below all global siblings',()=>order(expected));
      a.position(a1,a3);expected=expected.filter(h=>h!==a1);expected.splice(expected.indexOf(a3)+1,0,a1);
      test('explicit local sibling preserves intervening global siblings',()=>order(expected));
      if(b) {
        a.position(a3,b1);expected=expected.filter(h=>h!==a3);expected.splice(expected.indexOf(b1)+1,0,a3);
        test('explicit foreign sibling insertion',()=>order(expected));
        b.position(b2,1);expected=expected.filter(h=>h!==b2).concat(b2);
        test('peer BOTTOM preserves other context order',()=>order(expected));
      }
      const beforeRanks=all.map(h=>(a.live.has(h)?a:b).e.wnd_z_get(h));
      const beforeRows=root?.snapshot().rows;
      a.position(a1,0,0x17);
      test('NOZORDER is an order and rank no-op',()=>{
        order(expected);assert.deepEqual(all.map(h=>(a.live.has(h)?a:b).e.wnd_z_get(h)),beforeRanks);
        if(root)assert.deepEqual(root.snapshot().rows,beforeRows);
      });
      a.position(a1,a1);
      test('self insertion leaves order unchanged',()=>order(expected));
      test('pure reorder preserves geometry visibility enabled and foreground',()=>assert.deepEqual(geometry(),unchanged));
      // Real guest WM_WINDOWPOSCHANGING mutates insertion/flags; the public
      // transaction must commit those returned values rather than its inputs.
      const control=a.alloc(8);a.wr(control,a2);a.wr(control+4,0x13);
      const code=[0x81,0x7c,0x24,8,...u32(0x46),0x75,22,
        0x8b,0x44,0x24,16,0x8b,0x15,...u32(control),0x89,0x50,4,
        0x8b,0x15,...u32(control+4),0x89,0x50,24,
        0xb8,...u32(a.entries.DefWindowProcA),0xff,0xe0];
      const proc=a.input(Buffer.from(code)),klass=a.str('TopLevelPositionChanging'),wc=a.alloc(40);
      a.raw(wc,40).fill(0);a.wr(wc+4,proc);a.wr(wc+16,0x400000);a.wr(wc+36,klass);
      assert(a.api('RegisterClassA',wc));
      const h=a.api('CreateWindowExA',0,klass,0,0x90000000,11,13,137,89,0,0,0x400000,0);assert(h);a.live.add(h);
      a.position(h,0);expected.splice(expected.indexOf(a2)+1,0,h);
      test('callback-mutated insertion is committed',()=>order(expected));
      a.wr(control+4,0x17);a.position(h,1);
      test('callback adds NOZORDER',()=>order(expected));
      a.wr(control,a3);a.wr(control+4,0x13);a.position(h,0,0x17);
      expected=expected.filter(x=>x!==h);expected.splice(expected.indexOf(a3)+1,0,h);
      test('callback removes NOZORDER and changes sibling',()=>order(expected));
      a.destroy(h);expected=expected.filter(x=>x!==h);
      test('destroy removes positioned lifetime',()=>order(expected));
      // The changing callback destroys its own target through a public
      // DestroyWindow thunk. SetWindowPos must cancel before host zcommit.
      const dyingProc=a.input(Buffer.from([0x83,0x7c,0x24,8,0x46,0x75,16,
        0xff,0x74,0x24,4,0xb8,...u32(a.entries.DestroyWindow),0xff,0xd0,
        0x31,0xc0,0xc2,16,0,0xb8,...u32(a.entries.DefWindowProcA),0xff,0xe0]));
      const dyingClass=a.str('TopLevelPositionRetirement');a.wr(wc+4,dyingProc);a.wr(wc+36,dyingClass);
      assert(a.api('RegisterClassA',wc));
      const dying=a.api('CreateWindowExA',0,dyingClass,0,0x90000000,11,13,137,89,0,0,0x400000,0);assert(dying);a.live.add(dying);
      test('changing callback retires target before zcommit',()=>{
        assert.equal(a.api('SetWindowPos',dying,0,0,0,0,0,0x13),0);
        assert.equal(a.api('IsWindow',dying),0);assert(!a.renderer.windows[dying]);
        if(root)assert(!root.lookup(dying));order(expected);
      });
      a.live.delete(dying);
    } finally {
      if(b){b.cleanup();calls+=b.calls();}
      if(a){a.cleanup();calls+=a.calls();}
      await peer?.close();await root?.close();
    }
  }
  const result={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length};
  console.log(JSON.stringify(result,null,2));assert.equal(result.failed,0,'public top-level window positioning');
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={run};
