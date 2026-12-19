'use strict';

// Verbatim production GetMessage fetch + route, flagged shared producer/consumer,
// registry/ancestry, hotkey translation, keyboard frame and return confirmation.
// Seams: compact memory placements, registry/registration publication, identity
// guest addresses, synchronous locks, deterministic host FIFO/clock/allocator,
// capture/console targeting and callback entry. Explicit re-entry replaces the
// scheduler. No application module, x86 callback execution or Windows oracle.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {imports: sourceImports, compileFixture} = require('./message-source-fixture.cjs');
const root = path.resolve(__dirname, '..');
const MSG=1024, REGS=512, WINDOWS=12288, OWNERS=13000, Q=16384, STRIDE=1040, FLAGS=40000;
const A=0x10001, B=0x10002, CHILD=0x10003, POPUP=0x10004, FOREIGN=0x10005;
const {queueContract,withQueueContract,queueGlobals}=require('./test-user-timer-getmessage-filter.js');
const groups = withQueueContract({
  'src/09a5-handlers-window.wat': ['handle_GetMessageA','handle_GetMessageA_pump','handle_GetMessageA_fetch','input_route_to_owner',
    'keyboard_hook_begin','keyboard_hook_from_queue','input_confirm_return'],
  'src/09a-handlers.wat': ['shared_post_queue_read','shared_post_queue_peek','shared_post_queue_peek_tid',
    'shared_post_queue_peek_tid_raw','shared_input_queue_peek','shared_post_queue_peek_tid_select','shared_post_queue_peek_tid_token','shared_post_queue_enqueue',
    'shared_post_queue_enqueue_flags','shared_post_queue_enqueue_observed','thread_msg_queue_addr','thread_msg_input_flags_addr',
    'shared_post_queue_matches','message_hwnd_matches','menu_post_target_disabled'],
  'src/09c0-window-table.wat': ['wnd_table_get','wnd_table_find','wnd_get_thread','wnd_get_style',
    'wnd_get_parent','wnd_record_addr','wnd_thread_addr','wnd_is_child'],
  'src/10-helpers.wat': ['post_queue_push_flags','post_queue_push_flags_observed','user_queue_retain_input','msg_store_input_tail'],
  'src/09a-handlers4-late.wat': ['keyboard_hook_installed','hook_global_cell','hook_global_head'],
  'src/09a7d-handlers-shell-file.wat': ['hotkey_match','hotkey_current_modifiers','hotkey_store_message'],
});
function closure(overrides={}) {
  const sources=Object.fromEntries(Object.keys(groups).concat('src/09a-handlers3-sync.wat')
    .map(file=>[file,overrides[file]??fs.readFileSync(path.join(root,file),'utf8')]));
  const functions=Object.entries(groups).flatMap(([file,names])=>names.map(n=>sourceFunction(sources[file],n))).join('\n');
  const defined=new Set(Object.values(groups).flat());
  const imports=sourceImports(functions,defined,overrides);
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const values={...queueContract.values,USER_GLOBAL_HOOKS:90400,reg_base:REGS,current_thread_id:1,main_hwnd:A,focus_hwnd:A,
    // This hardware-only closure has no USER timer registrations.
    TIMER_MAX:0,TIMER_TABLE:4096,TIMER_SHARED:8192,TIMER_ENTRY_SIZE:20,
    WND_RECORDS:WINDOWS,WND_THREAD_TABLE:OWNERS,MAX_WINDOWS:8,wnd_find_hint0:-1,wnd_find_hint1:-1,
    THREAD_MSG_QUEUES:Q,THREAD_MSG_QUEUES_HIGH:Q+8*STRIDE,THREAD_MSG_QUEUE_STRIDE:STRIDE,
    THREAD_MSG_QUEUE_MAX:64,THREAD_MSG_INPUT_FLAGS:FLAGS,USER_QUEUE_FLAG_INPUT:1,USER_QUEUE_FLAG_MENU:2,
    last_msg_pos_x:23,last_msg_pos_y:45,font_enum_ret_thunk:0xcaca0011};
  const layout=sources['src/09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const exports={get:['func','handle_GetMessageA_fetch'],publicGet:['func','handle_GetMessageA'],enqueue:['func','shared_post_queue_enqueue'],
    confirm:['func','input_confirm_return'],status:['func','user_queue_status'],
    statusRow:['func','user_queue_status_row'],newness:['func','user_queue_newness'],
    enqueueMetadata:['func','shared_post_queue_enqueue_metadata']};
  const wat=`(memory 2 2 shared) (export "memory" (memory 0))\n${imports}\n${layout}\n${queueContract.regions}\n`+
    queueGlobals(globals,values)+
    '\n'+functions+'\n'+Object.entries(exports).map(([n,[kind,target]])=>`(export "${n}" (${kind} $${target}))`).join('\n');
  return {wat,bytes:compileFixture(wat)};
}
function fixture(module) {
  let e,depth=0,heap=100000,current={},failAlloc=false,consoleTarget=0;
  const fifo=[],calls=[],acks=[];
  const read=p=>new DataView(e.memory.buffer).getUint32(p,true);
  const write=(p,v)=>new DataView(e.memory.buffer).setUint32(p,v,true);
  // No paint/tracking/socket registrations; observation runs production bodies.
  const disabled=new Set(['paint_flag_any','nc_flags_scan','vsock_pump','tme_poll','input_retarget_stale_capture',
    'paint_drain_native_control_paints','paint_select_next_dirty','mm_timer_thread_owned',
    'present_pump','mciavi_tick_all','mm_timer_due_slot','timer_check_due','timer_check_due_filtered','host_input_pump_idle']);
  const impl={paint_scratch_take:()=>90500,
    host_process_ctl:op=>{assert.equal(op,11);assert.equal(depth,0);return 0;},
    getmessage_hook_take:()=>{assert.equal(depth,0);return 0;},
    // These authored keyboard public checks never request mouse activation.
    message_mouse_activate32:p=>{assert.ok([0x100,0x101].includes(read(p+4)));return 0;},
    host_check_input_wparam:()=>current.wp??((current.packed??0)>>>16),
    host_check_input_extra_info:()=>current.extra??0,gs32:write,gl32:read,g2w:p=>p,
    memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer).copyWithin(d,s,s+n),
    heap_alloc:n=>{if(failAlloc)return 0;const p=heap;heap+=(n+7)&~7;assert.ok(heap<131072);return p;},heap_free:()=>{},
    lock_wnd_acquire:()=>{assert.equal(depth,0);depth++;},lock_wnd_release:()=>{assert.equal(depth,1);depth--;},
    host_get_ticks:()=>{assert.equal(depth,0);return 1150;},host_foreground_window:()=>A,
    wnd_mouse_msg_origin_x:()=>0,wnd_mouse_msg_origin_y:()=>0,
    host_check_input:()=>{current=fifo.shift()??{};return current.packed??0;},
    host_check_input_token:()=>current.token??0,host_check_input_hwnd:()=>current.hwnd??A,
    host_check_input_lparam:()=>current.lp??0,host_input_validate:t=>!current.cancelled,
    console_input_target:h=>consoleTarget||h,host_get_key_down_state:()=>0,
    input_sync_note:()=>{},input_sync_keyboard_note:()=>{},hook_dispatch_enter:()=>0x777777,
    host_input_consumed:(...args)=>{acks.push(args);return 1;}};
  const seam=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>[name,(...args)=>{
    calls.push([name,...args]);if(impl[name])return impl[name](...args);
    assert.ok(disabled.has(name),'unexpected seam '+name);return 0;
  }]));
  e=new WebAssembly.Instance(module,{seam}).exports;
  const publish=(slot,h,parent=0,style=0,tid=1)=>{
    [h,0,parent,0,style,0].forEach((v,i)=>write(WINDOWS+slot*24+i*4,v));write(OWNERS+slot*4,tid);};
  publish(0,A);publish(1,B);publish(2,CHILD,A,0x40000000);publish(3,POPUP,A,0x80000000);publish(4,FOREIGN,0,0,2);
  return {e,read,write,calls,acks,publish,fifo,
    input:(hwnd=A,msg=0x100,wp=65,token=0,lp=0x12340001,extra=0)=>fifo.push({hwnd,packed:(wp<<16)|msg,wp,token,lp,extra}),
    cached:(hwnd,msg,wp,token=0,lp=0x12340001,extra=0)=>{e.pending_input_packed.value=(wp<<16)|msg;
      e.pending_input_wparam.value=wp;e.pending_input_extra_info.value=extra;
      e.pending_input_hwnd.value=hwnd;e.pending_input_lparam.value=lp;e.pending_input_token.value=token;},
    hotkey:(hwnd=0)=>{[0,hwnd,9,0,65].forEach((v,i)=>write(50000+i*4,v));e.hotkey_head.value=50000;},
    console:h=>{consoleTarget=h;},failAlloc:v=>{failAlloc=v;},
    count:(tid=1)=>read(Q+(tid-1)*STRIDE),
    post:(h,m=0x400,wp=7)=>assert.equal(e.enqueue(h,m,wp,0x8888),1),
    message:()=>Array.from({length:7},(_,i)=>read(MSG+i*4)),
    get:(hwnd=0,min=0,max=0,publicCall=false)=>{
      write(REGS,0xdead);write(REGS+16,4096);write(4096,0x9999);
      new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);
      e.yield_flag.value=0;e.yield_reason.value=0;e.steps.value=123;e.eip.value=0x1111;
      (publicCall?e.publicGet:e.get)(MSG,hwnd,min,max,0,0);assert.equal(depth,0);
      if(e.eip.value!==0x777777)assert.equal(read(REGS+16),e.yield_flag.value?4096:4116,'stdcall frame');
      assert.equal(read(e.eip.value===0x777777?read(REGS+16)+20:4096),0x9999,'return address preserved in caller or hook continuation');
      // Execute the actual production confirmation helper at the wrapper seam.
      if(!publicCall)e.confirm(e.input_return_token.value,MSG,4096,20,1,1);
      return read(REGS);
    },
  };
}
function run(artifacts, extracted=closure()) {
  const module=new WebAssembly.Module(extracted.bytes),cases=[];
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});}catch(error){cases.push({name,pass:false,error:error.stack});}};
  const fresh=()=>fixture(module);
  const delivered=(f,h,m,wp=65,lp=0x12340001)=>{
    assert.equal(f.e.yield_flag.value,0);assert.equal(f.read(REGS),1);
    assert.deepEqual(f.message().slice(0,4),[h,m,wp,lp]);};
  const blocked=f=>{
    assert.equal(f.e.yield_flag.value,1);assert.equal(f.e.yield_reason.value,7);assert.equal(f.read(REGS),0xdead);
    assert.deepEqual(f.message(),Array(7).fill(0xa5a5a5a5));
    assert.equal(f.e.user_queue_input_flags.value,0);assert.equal(f.e.input_return_token.value,0);
  };
  const noAdmission=f=>{assert.equal(f.calls.filter(c=>['input_sync_note','input_sync_keyboard_note','hook_dispatch_enter'].includes(c[0])).length,0);assert.equal(f.acks.length,0);};
  for(const token of [0,19])for(const cache of [false,true])for(const msg of [0x100,0x101,0x200,0x201]) {
    for(const [label,h,min,max,yes,target] of [
      ['all',0,0,0,true,A],['exact',A,msg,msg,true,A],['lower',A,msg,msg+2,true,A],
      ['upper',A,msg-2,msg,true,A],['below',0,msg+1,msg+2,false,A],['above',0,0,msg-1,false,A],
      ['other HWND',B,0,0,false,A],['thread only',-1,0,0,false,A],
      ['child',A,0,0,true,CHILD],['child exact',CHILD,0,0,true,CHILD],
      ['child excludes parent',CHILD,0,0,false,A],['owned popup excluded',A,0,0,false,POPUP],
      ['popup exact',POPUP,0,0,true,POPUP]])check(`${token}/${cache}/${msg}: ${label}`,()=>{
        const f=fresh();(cache?f.cached:f.input)(target,msg,65,token);
        f.get(h,min,max);
        if(yes){delivered(f,target,msg);assert.equal(f.e.pending_input_packed.value,0);assert.equal(f.acks.length,token?1:0);}
        else {blocked(f);noAdmission(f);assert.equal(f.count(),1);assert.equal(f.e.pending_input_packed.value,0);
          f.get();delivered(f,target,msg);assert.equal(f.count(),0);assert.equal(f.acks.length,token?1:0);}
      });
  }
  for(const token of [0,19]) {
    check(`later host event progresses beyond excluded cache ${token}`,()=>{
      const f=fresh();f.cached(A,0x102,66,token);f.input(B,0x201,1,token?20:0);
      f.get(B,0x200,0x209);blocked(f);noAdmission(f);assert.equal(f.fifo.length,1);
      f.get(B,0x200,0x209);delivered(f,B,0x201,1);assert.equal(f.count(),1);
      f.get();delivered(f,A,0x102,66);assert.equal(f.count(),0);
    });
    check(`rejected event lends no token/flag to ordinary post ${token}`,()=>{
      const f=fresh();f.input(A,0x100,65,token);f.post(B);f.get(B,0x400,0x400);delivered(f,B,0x400,7,0x8888);
      noAdmission(f);assert.equal(f.e.user_queue_input_flags.value,0);assert.equal(f.e.input_return_token.value,0);assert.equal(f.count(),1);
    });
    check(`full ring allocation failure retains event ${token}`,()=>{
      const f=fresh();for(let i=0;i<64;i++)f.post(B);f.failAlloc(true);f.input(A,0x100,65,token);
      f.get(A,0x200,0x209);blocked(f);noAdmission(f);assert.equal(f.e.pending_input_packed.value,(65<<16)|0x100);assert.equal(f.count(),64);
      f.get(A,0x200,0x209);blocked(f);assert.equal(f.calls.filter(c=>c[0]==='host_check_input').length,1);
      f.get(A,0x100,0x100);delivered(f,A,0x100);assert.equal(f.e.pending_input_packed.value,0);assert.equal(f.count(),64);
    });
    check(`full ring successful overflow preserves skipped event ${token}`,()=>{
      const f=fresh();for(let i=0;i<64;i++)f.post(B);f.input(A,0x100,65,token);
      f.get(A,0x200,0x209);blocked(f);noAdmission(f);assert.equal(f.e.pending_input_packed.value,0);assert.ok(f.read(Q+12));
      f.get(A,0x100,0x100);delivered(f,A,0x100);assert.equal(f.count(),64);assert.equal(f.acks.length,token?1:0);
    });
    check(`route to foreign owner remains independent of caller filters ${token}`,()=>{
      const f=fresh();f.input(FOREIGN,0x100,65,token);f.get(A,0x100,0x100);blocked(f);noAdmission(f);assert.equal(f.count(2),1);
      f.e.current_thread_id.value=2;f.get(FOREIGN);delivered(f,FOREIGN,0x100);assert.equal(f.acks.length,token?1:0);
    });
  }
  for(const target of [0,B])for(const [label,selector,min,max,yes] of [
    ['translated admitted',target||-1,0x312,0x312,true],['raw range excluded',0,0x100,0x100,false],
    ['raw target excluded',A,0,0,false],['NULL admits translation',0,0,0,true]])check(`hotkey ${target} ${label}`,()=>{
      const f=fresh();f.hotkey(target);f.input(A);f.get(selector,min,max);
      if(yes)delivered(f,target,0x312,9,65<<16);
      else {blocked(f);noAdmission(f);assert.equal(f.count(),1);f.e.hotkey_head.value=0;
        f.get(target||-1,0x312,0x312);delivered(f,target,0x312,9,65<<16);}
    });
  check('console delivery target is filtered after retargeting',()=>{
    const f=fresh();f.console(B);f.input(A);f.get(A);blocked(f);noAdmission(f);f.get(B);delivered(f,B,0x100);
  });
  check('zero HWND hardware resolves main rather than thread-only',()=>{
    const f=fresh();f.input(0,0x200);f.get(-1);blocked(f);noAdmission(f);f.get(A);delivered(f,A,0x200);
  });
  check('cancelled token is discarded before admission',()=>{
    const f=fresh();f.input(A,0x100,65,19);f.fifo[0].cancelled=true;f.get();blocked(f);noAdmission(f);assert.equal(f.count(),0);
  });
  for(const parked of [false,true])check(`keyboard continuation only after admission, parked ${parked}`,()=>{
    const f=fresh();f.e.keyboard_hook_proc.value=0x5555;f.input(A,0x100,65,19);
    if(parked){f.get(B);blocked(f);noAdmission(f);}
    f.get(A);assert.equal(f.e.eip.value,0x777777);assert.equal(f.read(REGS+16),4080);
    assert.deepEqual(Array.from({length:9},(_,i)=>f.read(4080+i*4)),
      [0xcaca0011,0,65,0x12340001,0x314b484b,0x9999,0,MSG,1]);
    assert.equal(f.acks.length,0,'callback redirect cannot ACK');assert.equal(f.e.steps.value,0);
  });
  for(const cache of [false,true])for(const prefix of [0,64])
    check(`retained hardware metadata/cache=${cache}/prefix=${prefix}`,()=>{
      const f=fresh();for(let i=0;i<prefix;i++)f.post(B,0x400,i);
      (cache?f.cached:f.input)(A,0x100,65,19,0x12340001,0xdeadbeef);
      f.get(B,0x500,0x500);blocked(f);noAdmission(f);
      assert.equal(f.count(),Math.min(prefix+1,64));
      const slot=prefix?f.read(f.read(Q+12))+4:Q+16;
      const flag=prefix?f.read(slot+16):f.read(FLAGS);
      const extra=prefix?f.read(slot+20):f.read(FLAGS+4096);
      assert.equal(flag,1|(19<<2),'actual retained hardware source/token plane');
      assert.equal(extra,0xdeadbeef,'actual retained full-width extra information');
      assert.equal(f.e.status(1),0x10000,'observed transfer remains KEY occupancy without new KEY');
      f.get(A,0x100,0x100);delivered(f,A,0x100);
      assert.equal(f.e.retrieved_extra_info.value>>>0,0xdeadbeef);
      assert.equal(f.e.user_queue_raw_flags.value,1|(19<<2));
      assert.deepEqual(f.acks,[[19,1,MSG,1,1]]);
      for(let i=0;i<prefix;i++){f.get();delivered(f,B,0x400,i,0x8888);
        assert.equal(f.e.retrieved_extra_info.value,0,'ordinary post cannot borrow hardware extra information');}
      assert.equal(f.count(),0);
    });
  check('foreign hardware publishes new owner category and preserves metadata',()=>{
    const f=fresh();f.input(FOREIGN,0x101,65,20,0xc1230001,0x87654321);
    f.get(A);blocked(f);assert.equal(f.e.status(1),0,'caller cannot see foreign KEY');
    f.e.current_thread_id.value=2;
    assert.equal(f.e.status(1),0x10001,'foreign routed input is new to owner');
    assert.equal(f.e.status(1),0x10000,'status observes without removing');
    assert.equal(f.count(2),1);f.get(FOREIGN,0,0,true);delivered(f,FOREIGN,0x101,65,0xc1230001);
    assert.equal(f.e.msg_extra_info.value>>>0,0x87654321);
    assert.equal(f.e.user_queue_raw_flags.value,1|(20<<2));assert.equal(f.count(2),0);
  });
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),extracted.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),extracted.bytes);fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length};
  console.log(JSON.stringify({summary,failures:cases.filter(c=>!c.pass)},null,2));
  assert.equal(summary.failed,0,'GetMessage hardware production closure');return summary;
}
if(require.main===module)run(process.argv[2]);
module.exports={closure,fixture,run};
