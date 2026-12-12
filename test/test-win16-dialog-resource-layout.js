'use strict';
// Authored NE RT_DIALOG, public USER imports, real Pascal far calls.
// A bottom control must fit the owner's client, including through a Win32
// renderer shadow. This needs no historical game or ABOUTTET binary.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {neLifecycleImage}=require('./helpers/ne-lifecycle-image');
const {bootRenderHarness}=require('./render-helper');
const root=path.resolve(__dirname,'..');
function fixture(){
 const b=Buffer.alloc(0x2000),n=0x80,w=(p,v)=>b.writeUInt16LE(v,p);neLifecycleImage().copy(b,0,0,0x200);
 for(const [o,v]of [[12,1],[18,0x100],[24,0xff00],[26,2],[30,1],[0x24,0x100],[0x42,0x1000],[0x44,0x100],[0x46,0x1000],[0x48,0x180],[0x4a,0x400],[0x4e,0],[0x90,0]])w(n+o,v);
 b[n+0xb0]=4;b.write('USER',n+0xb1);b.fill(0,0x200);
 // Resource table: 16-byte alignment, one RT_DIALOG integer ID 1.
 w(n+0x100,4);w(n+0x102,0x8005);w(n+0x104,1);w(n+0x10a,0x1c0);w(n+0x10c,0x20);w(n+0x10e,0x30);w(n+0x110,0x8001);
 const t=[];const u16=x=>t.push(x&255,x>>>8&255),u32=x=>{u16(x);u16(x>>>16);},str=s=>t.push(...Buffer.from(s),0);
 u32(0x80c80080);t.push(1);[0,0,120,80].forEach(u16);t.push(0,0);str('Layout oracle');
 [8,64,104,14,10].forEach(u16);u32(0x50000000);t.push(0x82);str('Independent text');t.push(0);b.set(t,0x1c00);
 const c=[],rel=[];const emit=(...a)=>c.push(...a),word=x=>[x&255,x>>>8&255],push=x=>emit(0x68,...word(x)),save=o=>emit(0xa3,...word(o)),load=o=>emit(0xff,0x36,...word(o));
 const api=(o,m=1)=>{emit(0x9a);rel.push({at:c.length,o,m});emit(255,255,0,0);};
 // HINSTANCE=0(current module), MAKEINTRESOURCE(1), no parent or callback.
 push(0);push(0);push(1);push(0);push(0);push(0);api(89);save(0);
 load(0);push(10);api(91);save(2);
 load(2);push(0x31);push(0);push(0);push(0);api(111);save(4);
 // Obtain both client rectangles through their real Win16 ABI.
 for(const [hwnd,dst]of [[0,0x10],[2,0x20]]){load(hwnd);emit(0x1e);push(dst);api(33);}
 emit(0xc7,0x06,0x7e,0,0x0d,0x60,0xeb,0xfe);b.set(c,0x200);w(0x1200,rel.length);rel.forEach((r,i)=>{let p=0x1202+i*8;b[p]=3;b[p+1]=1;w(p+2,r.at);w(p+4,r.m);w(p+6,r.o);});return b;
}
async function child(tid){
 const bytes=fs.readFileSync(process.env.WINE_TEST_WASM||root+'/build/wine-assembly.wasm');
 const module=new WebAssembly.Module(bytes),owner=await bootRenderHarness({prebuiltModule:module});
 const e=owner.exports,b=fixture();new Uint8Array(owner.memory.buffer).set(b,e.get_staging());
 assert(e.load_ne(b.length)>0);e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),1);
 assert.equal(e.get_current_thread_id(),tid,'real init_thread identity');
 const base=e.win16_seg_base_of(3),get=o=>e.guest_read8(base+o)|(e.guest_read8(base+o+1)<<8);
 let rounds=0;while(rounds++<100&&get(0x7e)!==0x600d)e.run(200);
 assert.equal(get(0x7e),0x600d,'public CreateDialog and GetClientRect return');
 assert(get(0));assert(get(2));assert.equal(get(4),0,'no DS_SETFONT negative control');
 const unpack=v=>[v&65535,v>>>16],hwnd=0x10001,control=0x10002;
 assert.equal(e.ctrl_get_id(control),10);
 const xy=unpack(e.ctrl_get_xy(control)),wh=unpack(e.ctrl_get_wh(control));
 assert.deepEqual(xy,[16,128],'independent classic 8x16 DLU oracle');
 assert.deepEqual(wh,[208,28]);
 const client=[get(0x14),get(0x16)];assert(xy[0]+wh[0]<=client[0]);assert(xy[1]+wh[1]<=client[1],'bottom control fits actual public client rect');
 const shadow=await bootRenderHarness({prebuiltModule:module,memory:owner.memory,extraHostOverrides:{get_window_rect:(...a)=>owner.host.get_window_rect(...a)}});
 shadow.exports.set_host_shadow(1);assert.equal(shadow.exports.is_win16(),0);
 owner.renderer.createDialog(hwnd,0,shadow.instance,owner.memory);
 const win=owner.renderer.windows[hwnd];assert(win);assert.deepEqual([win.w,win.h],unpack(e.ctrl_get_wh(hwnd)),'shadow uses authoritative owner extent');
 owner.renderer._computeClientRect(win);assert.equal(win.clientRect.w,client[0]);assert.equal(win.clientRect.h,client[1]);
 console.log(JSON.stringify({tid,xy,wh,client,owner:unpack(e.ctrl_get_wh(hwnd)),shadowMode:shadow.exports.is_win16()}));
}
(async()=>{const flag=process.argv.indexOf('--tid');if(flag>=0)return child(Number(process.argv[flag+1]));
 for(let tid=1;tid<=16;tid++){const r=spawnSync(process.execPath,[__filename,'--tid',String(tid)],{encoding:'utf8',timeout:15000,maxBuffer:64000});process.stdout.write(r.stdout||'');if(r.status!==0)throw Error('TID '+tid+': '+(r.stderr||r.error||r.status));}
 console.log('PASS self-contained NE resource geometry and Win32 shadow, real TIDs 1..16');
})().catch(e=>{console.error(e);process.exitCode=1;});
