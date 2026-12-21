'use strict';

// Microsoft WM_NULL specifies WindowProc delivery. The Windows 3 SDK's
// DispatchMessage contract forwards to the specified window and returns LONG;
// it does not document a separate WM_NULL exception. The .js companion proves
// this through the full NE/far path, independently of this extraction fixture.
// Compile only extracted production functions. No x86 callback executes: frame
// entry is real; RETF 10 below is explicitly modeled using api_return(10).
// Guest loads/stores use identity-address imports. Handle storage, DGROUP
// discovery, native wnd_send_message, scratch allocation, locks/slot reset,
// cs_pop, and unexercised DRAWITEM/cross-thread paths are explicit seams.
// The handle guard uses the real metafile lookup and an empty metadata table;
// heap allocation/translation and the host crash boundary fail if reached.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const R = 256, HANDLES = 4096, SEGS = 8192, WINDOWS = 12288, THREADS = 13312, DIALOGS = 14336;
const SP = 0x18120, TOP = 0x20000, MSGBASE = 0x10000, MSOFF = 0x234;
const MSG = MSGBASE + MSOFF, H16 = 0x101, HWND = 0x10002;
const MSGSEL = 0x17, PROCSEL = 0x27, RETSEL = 0x37, PROCBASE = 0x30000, RETBASE = 0x40000;
const PROC = (PROCSEL << 16) | 0x1234, RETIP = 0x5678, NATIVE = 0xffff0001;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const groups = {
  '09e-win16-api.wat': ['win16_DispatchMessage', 'win16_arg16', 'win16_api_key',
    'win16_h32', 'win16_take_return', 'win16_enter_wndproc', 'win16_push16',
    'win16_is_far_proc', 'win16_api_return', 'win16_call32_begin', 'win16_call32_end',
    'win16_call32_waited', 'win16_msg_lparam16', 'win16_msg_wparam32',
    'win16_msg_wparam_is_handle', 'win16_metafile_h32', 'win16_metafile_stream'],
  '10e-gdi-metafile.wat': ['gdi_dc_meta_entry'],
  '10-helpers.wat': ['crash_unimplemented'],
  '08c-ne-loader.wat': ['win16_far_to_guest', 'win16_sel_to_index', 'win16_index_to_sel', 'win16_seg_base'],
  '05c-seg16-ops.wat': ['win16_set_sreg', 'win16_seg_is_big'],
  '09c0-window-table.wat': ['wnd_record_addr', 'wnd_thread_addr', 'wnd_table_set',
    'wnd_table_get', 'wnd_get_thread', 'wnd_table_find', 'dialog_state_addr', 'dialog_proc_get', 'dialog_proc_set'],
};
function closure() {
  const functions = Object.entries(groups).flatMap(([file, names]) => {
    const source = fs.readFileSync(path.join(root, 'src', file), 'utf8');
    return names.map(n => [n, sourceFunction(source, n)]);
  });
  const table = fs.readFileSync(path.join(root, 'src/09c0-window-table.wat'), 'utf8');
  const layout = table.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const header = fs.readFileSync(path.join(root, 'src/01-header.wat'), 'utf8');
  const marker = header.match(/\(global \$WNDPROC_DIALOG\s+i32 \(i32.const [^)]+\)\)/)[0];
  const dc = fs.readFileSync(path.join(root, 'src/10f-gdi-dc.wat'), 'utf8');
  const constants = ['WIN16_HANDLE_MAX', 'GDI_DC_SAVE_COUNT'].map(n =>
    [n, header.match(new RegExp(`\\(global \\$${n}\\s+i32 \\(i32.const [^)]+\\)\\)`))[0]])
    .concat(['GDI_DC_HANDLE_FIRST', 'GDI_DC_HANDLE_LIMIT'].map(n =>
      [n, dc.match(new RegExp(`\\(global \\$${n}\\s+i32 \\(i32.const [^)]+\\)\\)`))[0]]));
  const signatures = {
    gl16: '(param i32) (result i32)', gl32: '(param i32) (result i32)',
    gs16: '(param i32 i32)', gs32: '(param i32 i32)',
    win16_handle_table: '(result i32)', win16_handle_next_get: '(result i32)',
    win16_proc_data_sel: '(param i32) (result i32)',
    win16_bridge_scratch_top: '(param i32) (result i32)',
    wnd_send_message: '(param i32 i32 i32 i32) (result i32)',
    wat_wndproc_dispatch: '(param i32 i32 i32 i32) (result i32)',
    host_get_ticks: '(result i32)', host_log_i32: '(param i32)', cs_pop: '',
    host_crash_unimplemented: '(param i32 i32 i32 i32)',
    heap_alloc: '(param i32) (result i32)', g2w: '(param i32) (result i32)',
    lock_wnd_acquire: '', lock_wnd_release: '', wnd_slot_reset: '(param i32)', wnd_z_init_slot: '(param i32)',
    win16_thread_send_park: '', win16_scratch_segment: '(result i32)',
    win16_h16: '(param i32) (result i32)', win16_rect_narrow: '(param i32 i32)', esp_arch: '(result i32)',
  };
  const globals = {reg_base: R, WIN16_HANDLE_BASE: 256, WIN16_SEG_TABLE: SEGS,
    WIN16_SEG_MAX: 64, WIN16_SEL_MAX: 128, WIN16_SEG_BIG: 1, WIN16_THUNK_SEL: 0xf7,
    WND_RECORDS: WINDOWS, WND_THREAD_TABLE: THREADS, DIALOG_STATE_TABLE: DIALOGS,
    GDI_DC_SAVE_TABLE: 0x4000,
    MAX_WINDOWS: 8, current_thread_id: 1, win16_last_module: 2, win16_last_ordinal: 114, win16_trace: 0};
  const mutable = {seg_base_cs: RETBASE, eip: RETBASE + 0x100, steps: 99, yield_reason: 0,
    win16_in_call32: 0, win16_esp_save: 0, win16_eip_save: 0, win16_msg_slot: 0,
    wnd_find_hint0: -1, wnd_find_hint1: -1};
  for (const n of ['sreg_es', 'sreg_cs', 'sreg_ss', 'sreg_ds', 'sreg_fs16', 'sreg_gs',
    'seg_base_es', 'seg_base_ss', 'seg_base_ds', 'fs_base', 'gs_base', 'cs_big',
    'dbg_prev_eip', 'dbg_prev2_eip', 'send_target_tid', 'send_hwnd', 'send_msg',
    'send_wparam', 'send_lparam', 'send_post_kind']) mutable[n] = 0;
  const wat = `(memory 5 5 shared) (export "memory" (memory 0))
    ${Object.entries(signatures).map(([n, s]) => `(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    ${layout} ${marker} ${constants.map(([,s]) => s).join('\n')}
    ${Object.entries(globals).map(([n,v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    ${Object.entries(mutable).map(([n,v]) => `(global $${n} (mut i32) (i32.const ${v})) (export "${n}" (global $${n}))`).join('\n')}
    ${functions.map(([,s]) => s).join('\n')}
    (export "dispatch" (func $win16_DispatchMessage)) (export "set" (func $wnd_table_set))
    (export "get" (func $wnd_table_get)) (export "dialogSet" (func $dialog_proc_set))
    (export "h32" (func $win16_h32)) (export "far" (func $win16_far_to_guest))
    (export "return" (func $win16_api_return))`;
  const compiled = compile(wat, new Map(), {mode: 'production'});
  assert.ok(compiled.success, compiled.error || compiled.message);
  return {wat, bytes: compiled.wasmBinary, signatures,
    hashes: Object.fromEntries([...functions, ...constants, ['layout', layout], ['marker', marker]].map(([n,s]) => [n,hash(s)]))};
}
function fixture(module, signatures, options = {}) {
  let e, view, locked = false;
  const trace = [], reads = [];
  const read = p => view.getUint32(p, true), write = (p,v) => view.setUint32(p,v,true);
  const word = (p,v) => view.setUint16(p,v,true), read16 = p => view.getUint16(p,true);
  const fail = n => () => assert.fail(`unexpected seam ${n}`);
  const seam = Object.fromEntries(Object.keys(signatures).map(n => [n, fail(n)]));
  Object.assign(seam, {
    gl16: p => {reads.push(['word',p]); return read16(p);},
    gl32: p => {reads.push(['dword',p]); return read(p);}, gs16: word, gs32: write,
    win16_handle_table: () => HANDLES, win16_handle_next_get: () => 2,
    win16_proc_data_sel: proc => {trace.push(['data',proc>>>0]); return options.dataSel || 0;},
    win16_bridge_scratch_top: n => {assert.equal(n,4); trace.push(['scratch',n]); return TOP;},
    wnd_send_message: (...args) => {
      assert.equal(e.win16_in_call32.value,1); assert.equal(read(R+16),TOP-20);
      assert.equal(read(TOP-20),0); trace.push(['native',...args.map(v=>v>>>0)]);
      return options.nativeResult || 0;
    },
    host_get_ticks: () => {trace.push(['ticks']); return 0x89abcdef;},
    cs_pop: () => {trace.push(['cs_pop']);},
    lock_wnd_acquire: () => {assert.equal(locked,false); locked=true;},
    lock_wnd_release: () => {assert.equal(locked,true); locked=false;},
    wnd_slot_reset: () => {}, wnd_z_init_slot: () => {},
  });
  e = new WebAssembly.Instance(module,{seam}).exports; view = new DataView(e.memory.buffer);
  [[MSGSEL,MSGBASE],[PROCSEL,PROCBASE],[RETSEL,RETBASE],[0x2f,0x31000]].forEach(([s,b]) => {
    write(SEGS+(s>>>3)*16,b); write(SEGS+(s>>>3)*16+4,0xffff);
  });
  write(HANDLES+4,HWND); write(HANDLES+8,0x10003);
  function call(hwnd = H16, msg = 0, wp = 0xfedc, lp = 0x89abcdef) {
    trace.length=0; reads.length=0;
    for(let i=0;i<32;i+=4) write(R+i,0xa5178000+i);
    write(R+16,SP); word(SP,RETIP); word(SP+2,RETSEL); word(SP+4,MSOFF); word(SP+6,MSGSEL);
    word(MSG,hwnd); word(MSG+2,msg); word(MSG+4,wp); write(MSG+6,lp);
    write(MSG+10,0x11223344); write(MSG+14,0x55667788);
    write(SP-10,0xaaaaaaaa); write(SP+8,0xbbbbbbbb);
    const before = Buffer.from(e.memory.buffer,MSG,18).toString('hex');
    e.dispatch();
    assert.equal(Buffer.from(e.memory.buffer,MSG,18).toString('hex'),before,'MSG remains opaque/unchanged');
    for(const i of [4,12,20,24,28]) assert.equal(read(R+i),0xa5178000+i,'register canary');
    assert.equal(read(SP-10),0xaaaaaaaa); assert.equal(read(SP+8),0xbbbbbbbb);
    assert.equal(locked,false);
    return {ax:read(R),dx:read(R+8),esp:read(R+16),eip:e.eip.value>>>0,cs:e.sreg_cs.value,
      steps:e.steps.value,trace:trace.slice(),reads:reads.slice(),
      frame:Array.from({length:7},(_,i)=>read16(SP-6+2*i))};
  }
  return {e,read,write,word,read16,call,trace,reads};
}
function run(artifacts) {
  const c=closure(), module=new WebAssembly.Module(c.bytes), cases=[], observations=[];
  const fresh=o=>fixture(module,c.signatures,o);
  const check=(name,fn)=>{try {fn(); cases.push({name,pass:true});}
    catch(error) {cases.push({name,pass:false,error:error.stack});}};
  function farCase(name, {hwnd=H16,msg=0,wp=0xfedc,lp=0x89abcdef,proc=PROC,dialog=false,dataSel=0}={}) {
    const f=fresh({dataSel}); f.e.set(HWND,dialog?0xffff0004:proc);
    if(dialog) f.e.dialogSet(HWND,proc);
    assert.equal(f.e.h32(H16),HWND); assert.equal(f.e.get(HWND)>>>0,dialog?0xffff0004:proc);
    assert.equal(f.e.far(MSGSEL,MSOFF),MSG);
    const r=f.call(hwnd,msg,wp,lp), base=proc>>>16===PROCSEL?PROCBASE:0x31000;
    observations.push({name,...r});
    check(name+' entry / Pascal frame / opaque payload',()=>{
      assert.equal(r.eip,base+(proc&0xffff)); assert.equal(r.cs,proc>>>16);
      assert.equal(r.steps,0); assert.equal(r.esp,SP-6);
      assert.deepEqual(r.frame,[RETIP,RETSEL,lp&0xffff,lp>>>16,wp,msg,hwnd]);
      assert.equal(r.dx,0xa5178008); assert.equal(r.ax,dataSel?0xa5170000+dataSel:0xa5178000);
      assert.deepEqual(r.trace,[['data',proc]]);
      assert.deepEqual(r.reads.slice(0,6),[['word',SP+6],['word',SP+4],['word',MSG],
        ['word',MSG+2],['word',MSG+4],['dword',MSG+6]]);
    });
    check(name+' modeled callback RETF 10 with DX:AX ABI sentinel',()=>{
      assert.equal(r.esp,SP-6,'callback was entered');
      // NO x86 instructions execute. Inject callback return registers, then use
      // real far return helper with ten Pascal argument bytes to model RETF 10.
      f.write(R,0x3210); f.write(R+8,0x8765); f.e.return(10);
      assert.equal(f.read(R),0x3210); assert.equal(f.read(R+8),0x8765);
      assert.equal(f.read(R+16),SP+8); assert.equal(f.e.eip.value,RETBASE+RETIP);
      assert.equal(f.e.sreg_cs.value,RETSEL); assert.deepEqual(f.trace.at(-1),['cs_pop']);
    });
  }
  for(const [wp,lp] of [[0,0],[0xfedc,0x89abcdef],[0xffff,0xffffffff],[0x101,PROC]])
    farCase(`registered WM_NULL ${wp}/${lp}`,{wp,lp});
  farCase('WM_NULL DGROUP preload seam',{dataSel:0x47});
  farCase('nonzero ordinary message regression',{msg:0x401});
  farCase('modeless WM_NULL resolves retained DLGPROC',{dialog:true});
  farCase('modeless WM_COMMAND unchanged',{dialog:true,msg:0x111,wp:7,lp:0});
  for(const hwnd of [0,H16]) for(const msg of [0,0x401,0x113]) check(`no proc hwnd=${hwnd} msg=${msg}`,()=>{
    const f=fresh(); const r=f.call(hwnd,msg,0xffff,0);
    assert.deepEqual([r.ax,r.dx,r.esp,r.eip,r.cs,r.steps],[0,0,SP+8,RETBASE+RETIP,RETSEL,99]);
    assert.deepEqual(r.trace,[['cs_pop']]);
  });
  check('NULL HWND WM_NULL far-looking opaque payload does not become TIMERPROC',()=>{
    const f=fresh(); f.e.set(HWND,PROC); const r=f.call(0,0,0xfedc,PROC);
    assert.deepEqual([r.ax,r.dx,r.esp,r.eip],[0,0,SP+8,RETBASE+RETIP]);
    assert.deepEqual(r.trace,[['cs_pop']]);
  });
  check('modeless marker with no DLGPROC returns zero',()=>{
    const f=fresh(); f.e.set(HWND,0xffff0004); const r=f.call();
    assert.deepEqual([r.ax,r.dx,r.esp,r.eip],[0,0,SP+8,RETBASE+RETIP]);
  });
  for(const result of [0,0x80000000,0x76543210,0xffffffff]) for(const msg of [0,0x401])
    check(`native boundary msg=${msg} result=${result}`,()=>{
      const f=fresh({nativeResult:result}); f.e.set(HWND,NATIVE); const r=f.call(H16,msg);
      assert.deepEqual([r.ax,r.dx,r.esp,r.eip],[result&0xffff,result>>>16,SP+8,RETBASE+RETIP]);
      assert.equal(f.e.win16_in_call32.value,0);
      assert.deepEqual(r.trace,[['scratch',4],['native',HWND,msg,0xfedc,0x89abcdef],['cs_pop']]);
    });
  for(const hwnd of [0,H16]) for(const dialog of [false,true]) check(`TIMERPROC hwnd=${hwnd} dialog=${dialog}`,()=>{
    const f=fresh(); f.e.set(HWND,dialog?0xffff0004:PROC); if(dialog) f.e.dialogSet(HWND,PROC);
    const timer=(0x2f<<16); const r=f.call(hwnd,0x113,42,timer);
    assert.deepEqual([r.eip,r.cs,r.esp,r.steps],[0x31000,0x2f,SP-6,0]);
    assert.deepEqual(r.frame,[RETIP,RETSEL,0xcdef,0x89ab,42,0x113,hwnd]);
    assert.deepEqual(r.trace,[['ticks'],['data',timer]]);
  });
  // Zero is the documented no-TIMERPROC case. A nonzero offset with a NULL
  // selector is malformed as a far callback; retain the existing selector
  // guard as an implementation regression, not a Windows behavior oracle.
  for(const lp of [0,0x1234]) check(`WM_TIMER no callback selector lp=${lp}`,()=>{
    const f=fresh(); f.e.set(HWND,PROC); const r=f.call(H16,0x113,42,lp);
    assert.deepEqual(r.frame,[RETIP,RETSEL,lp,0,42,0x113,H16]);
    assert.equal(r.eip,PROCBASE+0x1234); assert.deepEqual(r.trace,[['data',PROC]]);
  });
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,
    productionHashes:c.hashes,signatures:c.signatures,observations,cases};
  if(artifacts) {fs.mkdirSync(artifacts,{recursive:true}); fs.writeFileSync(path.join(artifacts,'closure.wat'),c.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),c.bytes);
    fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(summary,null,2)+'\n');}
  console.log(JSON.stringify({passed:summary.passed,failed:summary.failed,failures:cases.filter(c=>!c.pass)},null,2));
  assert.equal(summary.failed,0,'Win16 dispatch tiny production closure');
}
if(require.main===module) run(process.argv[2]);
module.exports={closure,fixture,run};
