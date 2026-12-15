'use strict';
// Diagnostic prerequisite only. This copies completed handler outputs, not
// parked-wait completion or guest coordinate stores. Never authorizes a game.
const install = require('../../tools/jig-owning-api-observer');
const apis = require('../../src/api_table.json');
const names = ['DirectInputCreateA', 'IDirectInput_CreateDevice',
  'IDirectInputDevice_SetDataFormat', 'IDirectInputDevice_SetCooperativeLevel',
  'IDirectInputDevice_SetProperty', 'IDirectInputDevice_SetEventNotification',
  'IDirectInputDevice_Acquire', 'IDirectInputDevice_GetDeviceData',
  'WaitForSingleObject'];

function create({enabled = false, host, getExports, getBuffer}) {
  if (!enabled) return {bindBaseline() {}, arm() {}, close() { return this.snapshot(); },
    snapshot: () => ({enabled:false, records:[], originalEligible:false})};
  let closed = false, suppressed = 0, bytes = 0, retired = null;
  const rows = [];
  function u32(address) {
    if (!Number.isInteger(address) || address < 1 || address > 0xfffffffc)
      throw Error('bounded guest DWORD required');
    const e = getExports(), buffer = getBuffer(), view = new Uint8Array(buffer);
    let value = 0;
    for (let i=0; i<4; i++) {
      const p = e.guest_to_wasm(address+i) >>> 0;
      if (p < 256 || p >= view.length) throw Error('unmapped guest DWORD');
      value |= view[p] << (8*i);
    }
    return value >>> 0;
  }
  const observer = install({host, apis, names, context:'5896 owning instance',
    getExports, getBuffer, g2w: address => getExports().guest_to_wasm(address),
    onExit(record) {
      if (closed) return;
      if (rows.length >= 256 || bytes >= 64000-2048) { suppressed++; return; }
      const e = getExports();
      const row = {sequence:record.sequence, name:record.name,
        tid:e.get_current_thread_id()>>>0, returnPC:record.returnAddress,
        entryESP:record.entry.esp, eax:record.exit.eax, esp:record.exit.esp,
        ebp:e.get_ebp()>>>0, yieldReason:record.exit.yieldReason,
        completedHandler:record.completed, args:record.args.slice(),
        count:null, records:null, device:null};
      try {
        if (record.completed && record.exit.eax === 0) {
          if (record.name === 'DirectInputCreateA') row.device=u32(record.args[2]);
          if (record.name === 'IDirectInput_CreateDevice') row.device=u32(record.args[2]);
        }
        if (record.completed && record.name === 'IDirectInputDevice_GetDeviceData' &&
            record.exit.eax <= 1) {
          row.count=u32(record.args[3]);
          if (record.args[1] !== 16 || row.count > 10 || !record.args[2])
            row.unavailable='not a bounded 10x16-byte output read';
          else row.records=Array.from({length:row.count}, (_,i) =>
            Array.from({length:4}, (_,j) => u32(record.args[2]+16*i+4*j)));
        }
      } catch (error) { row.unavailable=error.message; }
      const size=Buffer.byteLength(JSON.stringify(row));
      if (bytes+size > 65536) { suppressed++; return; }
      bytes+=size; rows.push(row);
    }});
  function snapshot() {
    const base=observer.snapshot();
    return {enabled:true, closed, records:JSON.parse(JSON.stringify(rows)), bytes,
      suppressed, pairing:{errors:base.errors, dropped:base.dropped,
        ambiguous:base.ambiguous, pendingDepth:base.pendingDepth},
      originalEligible:false,
      missing:['final parked WaitForSingleObject return',
        'same-event post-gate coordinate commit and matching setter disposition'],
      scope:'completed handler, before caller rewrite; not VM-return or store coverage'};
  }
  return {bindBaseline:observer.bindBaseline, arm:observer.arm, snapshot,
    close() { if (retired) return JSON.parse(JSON.stringify(retired));
      closed=true; const base=observer.close();
      retired={...snapshot(), restored:base.restored};
      return JSON.parse(JSON.stringify(retired)); }};
}

// Public authored PE: same relative mouse format/buffer setup, one successful
// and one parked 5ms semaphore wait. No original code or media is included.
function fixture() {
  const {MiniPe}=require('./mini-pe');
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateSemaphoreA','CreateEventA',
    'WaitForSingleObject','CloseHandle','ExitProcess'], 'DINPUT.dll':['DirectInputCreateA']}});
  const words = a => { const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,4*i));return b; };
  const state=p.data('state',40), root=state, mouse=state+4, event=state+8,
    sem=state+12, first=state+16, second=state+20, count=state+24;
  const output=p.data('output',160), guid=p.data('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
  const objects=p.data('objects',words(Array.from({length:7},(_,i)=>
    [0,i<3?i*4:i+9,i<3?0xffff03:0xffff0c,0]).flat()));
  const format=p.data('format',words([24,16,2,16,7,objects]));
  const property=p.data('property',words([20,16,0,0,32]));
  const mem=at=>({at});
  const push=a=>a?.at?p.pushMem(a.at):p.push(a);
  const call=(name,args)=>{[...args].reverse().forEach(push);p.callImport(name);};
  const com=(slot,args,object=mouse)=>{[...args].reverse().forEach(push);p.pushMem(object);
    p.loadEax(object);p._b(0x8b,0x10,0xff,0x52,slot*4);};
  p.label('entry');call('DirectInputCreateA',[0,0x500,root,0]);
  com(3,[guid,mouse,0],root);
  com(11,[format]);com(13,[0,10]);call('CreateEventA',[0,0,0,0]);p.storeEax(event);
  com(12,[mem(event)]);com(6,[1,property]);com(7,[]);
  p.call('ready');
  p.movEax(10);p.storeEax(count);com(10,[16,output,count,0]);
  call('CreateSemaphoreA',[0,1,1,0]);p.storeEax(sem);
  call('WaitForSingleObject',[mem(sem),5]);p.storeEax(first);
  call('WaitForSingleObject',[mem(sem),5]);p.storeEax(second);
  call('CloseHandle',[mem(sem)]);call('CloseHandle',[mem(event)]);com(2,[]);com(2,[],root);
  call('ExitProcess',[37]);
  p.label('ready');p.movEax(1);p.storeEax(state+28);p.ret();
  return {bytes:p.build('entry'),state,root,mouse,event,sem,first,second,count,output,ready:state+28};
}
module.exports={create,fixture};
