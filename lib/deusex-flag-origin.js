'use strict';

// Fixed original XFlag producer/AddFlag trace, through the existing log_eip
// hook. Main owning CPU only. No run(), guest writes, breakpoint or clock edits.
(() => {
function create(e, binding, owner) {
  const fail = message => { throw Error('Deus Ex flag origin: ' + message); };
  if (!binding || Object.keys(binding).sort().join(',') !== 'endpointIdentity,nonce,runtimeBase' ||
      !/^[a-f0-9]{48}$/.test(binding.nonce || '') || owner.slot !== 0 ||
      binding.endpointIdentity !== owner.endpointIdentity || e.get_current_thread_id() !== 1 ||
      !Number.isInteger(binding.runtimeBase) || binding.runtimeBase <= 0 || binding.runtimeBase > 0xfff00000)
    fail('owning main binding required');
  if (e.get_dbg_tier_guard()) fail('existing diagnostic guard; no takeover');
  const base = binding.runtimeBase, dv = () => new DataView(e.memory.buffer);
  function read(address) {
    if (!Number.isSafeInteger(address) || address <= 0 || address + 4 > 0x100000000) fail('word range');
    const first = e.guest_to_wasm(address) >>> 0, last = e.guest_to_wasm(address + 3) >>> 0;
    if (first < 256 || last !== first + 3 || last >= e.memory.buffer.byteLength) fail('unmapped word');
    return e.guest_read32(address) >>> 0;
  }
  const table = e.get_dll_table() >>> 0, life = e.get_dll_lifecycle_table() >>> 0;
  const stride = e.get_dll_lifecycle_stride() >>> 0, count = e.get_dll_count() >>> 0;
  if (count > 256 || stride < 8) fail('module table bounds');
  const matches = [];
  for (let i = 0; i < count; i++) {
    if (dv().getUint32(table + 32*i, true) === base) matches.push(i);
  }
  if (matches.length !== 1) fail('ambiguous module');
  const index = matches[0], row = table + 32*index, state = life + stride*index;
  const generation = dv().getUint32(state + 4, true);
  if (!generation) fail('module generation required');
  function identity() {
    if (owner.retired() || owner.current() !== e || e.get_current_thread_id() !== 1 ||
        dv().getUint32(row, true) !== base || dv().getUint32(row + 4, true) !== 0xba000 ||
        dv().getUint32(state, true) !== 2 || dv().getUint32(state + 4, true) !== generation)
      fail('owner/module changed');
  }
  identity();
  const pe = read(base + 0x3c);
  if (pe > 4096 || read(base + pe) !== 0x4550 || read(base + pe + 52) !== 0x10000000)
    fail('preferred image identity');
  // Relocation-free original instructions, authenticated against pinned media
  // by the caller. These signatures alone are not a whole-file hash proof.
  for (const [offset, bytes] of [[0x237da,'8a4510894e2c'],[0x23b00,'558bec6aff'],[0x23b6c,'8b45088b08894e348930897e30']]) {
    for (let i = 0; i < bytes.length/2; i++)
      if ((read(base + offset + i) & 255) !== parseInt(bytes.slice(2*i,2*i+2),16)) fail('original site signature');
  }
  const records = [], startedAt = Date.now(), deadline = startedAt + 60000;
  let closed = false, reason = null, failed = false, pendingStop = false;
  function close(why) {
    if (!closed) {
      closed = true; reason = why;
      pendingStop = true;
    }
  }
  function settle() {
    // Queued command boundaries only: never a timer or in-flight callback.
    if (pendingStop && owner.current() === e && !owner.retired() && owner.canSettle()) {
      e.set_trace_eip_range(0,0,0); pendingStop = false;
    }
  }
  function snapshot() {
    return {version:1,nonce:binding.nonce,endpointIdentity:owner.endpointIdentity,slot:0,
      module:{base,index,generation,size:0xba000},startedAt,deadline,closed,reason,failed,pendingStop,
      scope:'synchronous owning block-entry scalar copies; other CPU writes and allocation ABA unobserved',
      pairedCallReturn:false,writerHistory:false,records:JSON.parse(JSON.stringify(records))};
  }
  function capture(pc) {
    if (closed) return;
    if (Date.now() >= deadline) { close('deadline'); return; }
    const offset = (pc >>> 0) - base;
    if (![0x237da,0x23b00,0x23b6c].includes(offset)) return;
    const record = {sequence:records.length+1,originalEip:0x10000000+offset,words:[]};
    records.push(record);
    try {
      identity();
      const registers = record.registers = Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi'].map(n=>[n,e['get_'+n]()>>>0]));
      if (registers.eip !== (pc >>> 0)) fail('hook EIP mismatch');
      const word = (label,address) => {const value=read(address);record.words.push({label,address,value});return value;};
      let flag, object;
      if (offset === 0x23b00) {
        object=registers.ecx; flag=word('argument',registers.esp+4);
        record.returnVA=word('return',registers.esp);
      } else {
        flag=registers.esi;
        if (offset===0x237da) { object=word('constructor.base',registers.ebp+8);record.returnVA=word('constructor.return',registers.ebp+4);record.producedHash=registers.ecx; }
        else {object=registers.edi;record.link=word('insertion.link',registers.ebp+8);record.linkHead=word('insertion.head',record.link);}
      }
      if (!flag || (!object && offset!==0x237da)) fail('null natural flag/base');
      record.flag=flag;record.base=object;
      for (const [label,offset] of [['name',0x28],['hash',0x2c],['owner',0x30],['next',0x34]]) record[label]=word('flag.'+label,flag+offset);
      record.objectIndex=word('flag.objectIndex',flag+4);record.vtable=word('flag.vtable',flag);
      if (record.link !== undefined) record.bucket = record.link>=object+0x28 && record.link<object+0x128 && (record.link-object-0x28)%4===0 ? (record.link-object-0x28)/4 : null;
      identity();
      if(records.length===16)close('record-cap');
    } catch(error) {
      record.error={name:String(error?.name||'Error'),message:String(error?.message||error),stack:String(error?.stack||''),ownProperties:{}};
      for(const [key,d] of Object.entries(Object.getOwnPropertyDescriptors(Object(error)))) {
        try {record.error.ownProperties[key]='value' in d ? JSON.parse(JSON.stringify(d.value??null)) : {unavailable:'accessor; not invoked'};}
        catch(rawError) {record.error.ownProperties[key]={unavailable:'not JSON serializable',error:String(rawError)};}
      }
      failed=true;close('capture-error');
    }
  }
  e.set_trace_eip_range(1,base+0x23730,base+0x23b89);
  return Object.freeze({capture,snapshot,close,settle,expire(){if(Date.now()>=deadline)close('deadline');settle();},
    invalidate(why){closed=true;reason=why;failed=true;}});
}
const api={create};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else self.DeusExFlagOrigin=api;
})();
