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
// Ordinary Quit only: fixed original cleanup sites, not a configurable tracer.
// Source media authentication remains the caller's responsibility. The two
// module rows/generations and relocation-free site bytes are checked here.
function createCleanup(e, binding, owner) {
  const fail = s => { throw Error('Deus Ex flag cleanup: '+s); };
  if (!binding || Object.keys(binding).sort().join(',') !== 'coreBase,endpointIdentity,nonce,runtimeBase' ||
      !/^[a-f0-9]{48}$/.test(binding.nonce || '') || owner.slot !== 0 ||
      owner.endpointIdentity !== binding.endpointIdentity || e.get_current_thread_id() !== 1 ||
      [binding.coreBase,binding.runtimeBase].some(x=>!Number.isInteger(x)||x<=0||x>0xffd00000) ||
      e.get_dbg_tier_guard()) fail('unreserved owning main binding required');
  const read = address => {
    if (!Number.isSafeInteger(address)||address<=0||address+4>0x100000000) fail('word range');
    const first=e.guest_to_wasm(address)>>>0,last=e.guest_to_wasm(address+3)>>>0;
    if(first<256||last!==first+3||last>=e.memory.buffer.byteLength)fail('unmapped word');
    return e.guest_read32(address)>>>0;
  };
  const view=()=>new DataView(e.memory.buffer),table=e.get_dll_table()>>>0,life=e.get_dll_lifecycle_table()>>>0;
  const stride=e.get_dll_lifecycle_stride()>>>0,count=e.get_dll_count()>>>0;
  if(count>256||stride<8)fail('module table bounds');
  const modules = [[binding.runtimeBase,0xba000,0x10000000],[binding.coreBase,0x1b8000,0x10100000]].map(([base,size,preferred])=>{
    const found=[];for(let i=0;i<count;i++)if(view().getUint32(table+32*i,true)===base)found.push(i);
    if(found.length!==1)fail('ambiguous module');
    const index=found[0],generation=view().getUint32(life+stride*index+4,true);
    const pe=read(base+0x3c);
    if(!generation||pe>4096||read(base+pe)!==0x4550||read(base+pe+52)!==preferred)fail('original module identity');
    return {base,size,preferred,index,generation};
  });
  const [ext,core]=modules;
  if(ext.base<core.base+core.size&&core.base<ext.base+ext.size)fail('overlapping modules');
  const identity=()=>{
    if(owner.retired()||owner.current()!==e||e.get_current_thread_id()!==1)fail('owner changed');
    for(const m of modules)if(view().getUint32(table+32*m.index,true)!==m.base||
        view().getUint32(table+32*m.index+4,true)!==m.size||
        view().getUint32(life+stride*m.index,true)!==2||
        view().getUint32(life+stride*m.index+4,true)!==m.generation)fail('module generation changed');
  };
  identity();
  // Full original straight-line call/store blocks; no relocated immediates.
  const signatures=[
    [ext,0x2386e,'8bf18965f0c745fc00000000'],[ext,0x23880,'8b4e3085c9740656'],
    [ext,0x239ee,'8bf18965f0c745fc00000000'],[ext,0x23a00,'33ff83ff407d45'],
    [ext,0x2388d,'8b4df45f5e64890d00000000'],[ext,0x23a4c,'8b4df45f5e64890d00000000'],
    [ext,0x23a60,'558bec6aff'],[ext,0x23a9c,'3bc7740e8b55088b4e34890a897e34897e30'],
    [core,0x52500,'558bec6aff'],[core,0x52538,'8b46488b1603c78bce50ff9294000000'],
    [core,0x52548,'8b765489750cebe4'],[core,0x68dd0,'538b5c2408568b715c57'],
    [core,0x68e1d,'33c05f89038943088943045e5bc20400'],
    [core,0x67dc0,'578b793485ff7e17538b5938568b7424108bce'],
    [core,0x67dd8,'03f34f75f45e5b5fc20400'],
    [core,0x7590,'6aff'], // FString destructor entry 10107590
    [core,0x75c2,'8b7e04c7442418010000003bfb'],
    [core,0x75af,'33db6a02895c241c895e04895e08'],
    [core,0x760d,'8b4c2410891e895e08895e045f5e5b'],
    [core,0x657b0,'c20400'],[core,0x69170,'c20400'],
    [core,0x68500,'538b59605633f685db'],[core,0x69f10,'83ec088b415c56'],
  ];
  for(const [m,offset,bytes] of signatures)for(let i=0;i<bytes.length/2;i++)
    if((read(m.base+offset+i)&255)!==parseInt(bytes.slice(2*i,2*i+2),16))fail('original cleanup signature');
  const records=[],lifetimes=[],startedAt=Date.now(),deadline=startedAt+60000;
  let closed=false,reason=null,failed=false,pendingStop=false,active=null,property=null,string=null;
  const close=why=>{if(!closed){closed=true;reason=why;pendingStop=true;}};
  const settle=()=>{if(pendingStop&&owner.current()===e&&!owner.retired()&&owner.canSettle()){
    e.set_trace_eip_range(0,0,0);pendingStop=false;
  }};
  const objectIdentity=address=>({address,index:read(address+4),vtable:read(address),class:read(address+0x24),name:read(address+0x20)});
  const sameObject=o=>{const now=objectIdentity(o.address);if(Object.keys(o).some(k=>now[k]!==o[k]))fail('object identity changed; ABA unexcluded');};
  const fields=o=>({hash:read(o+0x2c),owner:read(o+0x30),next:read(o+0x34),name:read(o+0x28)});
  const activeFields=()=>active.kind==='flag'?fields(active.object.address):null;
  const tuple=(address,source)=>({source,words:[0,4,8].map(offset=>({address:address+offset,value:read(address+offset)}))});
  const sites=new Set([0x23850,0x23880,0x2388d,0x239d0,0x23a00,0x23a4c,0x23a60,0x23a9c].map(x=>ext.base+x).concat(
    [0x52500,0x52538,0x52548,0x68dd0,0x68e1d,0x67dc0,0x67dd8,0x7590,0x75c2,0x760d,0x657b0,0x68500,0x69170,0x69f10].map(x=>core.base+x)));
  function capture(pc) {
    if(closed)return;
    if(Date.now()>=deadline){close('deadline');return;}
    if(!sites.has(pc>>>0))return;
    let r;
    try {
      identity();
      const regs=Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi'].map(n=>[n,e['get_'+n]()>>>0]));
      if(regs.eip!==(pc>>>0))fail('hook EIP mismatch');
      const x=pc-ext.base,c=pc-core.base;
      const emit=(kind,extra={})=>{
        r={sequence:records.length+1,kind,eip:pc,registers:regs,lifetime:active?.id??null,...extra};records.push(r);
        if(records.length===256)close('record-cap');return r;
      };
      if(x===0x23850||x===0x239d0){
        if(active)fail('nested cleanup; no pairing inference');
        if(lifetimes.length===32){close('lifetime-cap');return;}
        const object=objectIdentity(regs.ecx),kind=x===0x23850?'flag':'base';
        if(read(object.vtable+0x24)!==pc)fail('natural virtual Destroy target mismatch');
        active={id:lifetimes.length+1,kind,object,entryESP:regs.esp,returnVA:read(regs.esp)};
        lifetimes.push(active);emit('destroy-entry',{object,destroyKind:kind,returnVA:active.returnVA,fields:activeFields()});
      } else if(x===0x23880||x===0x23a00){
        if(!active)return;
        sameObject(active.object);
        if(regs.esi!==active.object.address||((x===0x23880)!==(active.kind==='flag')))fail('Destroy return identity');
        emit('uobject-destroy-return',{fields:activeFields(),openProperty:!!property});
        if(property)fail('property call return unavailable');
        active.coreReturned=true;string=null;
      } else if(x===0x2388d||x===0x23a4c){
        if(!active)return;
        sameObject(active.object);
        if(!active.coreReturned||regs.esi!==active.object.address||
            ((x===0x2388d)!==(active.kind==='flag')))fail('Destroy completion identity');
        emit('destroy-return-block',{fields:activeFields()});active=null;
      } else if(c===0x52500){
        if(!active||read(regs.esp+4)!==active.object.address)return;
        sameObject(active.object);
        if(read(regs.esp+8)!==active.object.class)fail('ExitProperties class mismatch');
        if(read(regs.esp)!==core.base+0x4fd22)fail('ExitProperties original UObject::Destroy caller mismatch');
        active.exitESP=regs.esp;emit('exit-properties-entry',{object:active.object,class:read(regs.esp+8),returnVA:read(regs.esp)});
      } else if(c===0x52538){
        if(!active||regs.edi!==active.object.address||active.exitESP!==regs.ebp+4)return;
        sameObject(active.object);
        if(property)fail('nested/unreturned property');
        const descriptor=objectIdentity(regs.esi),offset=read(regs.esi+0x48),destination=regs.edi+offset;
        if(destination>0xffffffff)fail('property destination wrap');
        property={descriptor,offset,destination,callESP:regs.esp,target:read(descriptor.vtable+0x94),entered:false,store:null};
        emit('property-call-block',{...property,arrayDim:read(regs.esi+0x34),elementSize:read(regs.esi+0x38),fields:activeFields()});
      } else if(c===0x52548){
        if(!active||!property||regs.edi!==active.object.address||active.exitESP!==regs.ebp+4)return;
        sameObject(active.object);sameObject(property.descriptor);
        if(regs.esp!==property.callESP||regs.esi!==property.descriptor.address)fail('property return stack/object mismatch');
        emit('property-return',{destination:property.destination,target:property.target,entered:property.entered,
          store:property.store,after:tuple(property.destination,'property-return'),fields:activeFields()});
        property=null;string=null;
      } else if(active&&property){
        sameObject(active.object);sameObject(property.descriptor);
        if(pc===property.target){
          if(regs.ecx!==property.descriptor.address||regs.esp!==property.callESP-8||
              read(regs.esp)!==core.base+0x52548||read(regs.esp+4)!==property.destination)fail('DestroyValue call stack mismatch');
          property.entered=true;emit('destroy-value-entry',{target:pc,destination:property.destination});
        } else if(c===0x68e1d&&property.entered&&property.target===core.base+0x68dd0){
          if(regs.ebx!==property.destination)fail('array store destination mismatch');
          property.store={block:pc,addresses:[regs.ebx,regs.ebx+8,regs.ebx+4],value:0,
            evidence:'pre-store straight-line original block; completion requires matched property return; no last-writer proof'};
          emit('array-zero-block',{store:property.store,before:tuple(regs.ebx,'pre-array-zero')});
        } else if(c===0x7590&&property.entered&&property.target===core.base+0x67dc0){
          if(read(regs.esp)!==core.base+0x67dd8)fail('FString caller mismatch');
          const dim=read(property.descriptor.address+0x34),size=read(property.descriptor.address+0x38),delta=regs.ecx-property.destination;
          if(!size||dim>4096||delta<0||delta%size||delta/size>=dim)fail('FString element destination mismatch');
          string={destination:regs.ecx,esp:regs.esp,initial:false,final:false};
          emit('fstring-entry',{...string,before:tuple(regs.ecx,'pre-string-destructor')});
        } else if(c===0x75c2&&string){
          if(regs.esi!==string.destination||regs.ebx!==0)fail('FString initial zero identity');
          string.initial=true;emit('fstring-initial-zero-completed',{destination:string.destination,
            addresses:[string.destination+4,string.destination+8],after:tuple(string.destination,'post-initial-zero')});
        } else if(c===0x760d&&string){
          if(regs.esi!==string.destination||regs.ebx!==0)fail('FString final zero identity');
          string.final=true;emit('fstring-final-zero-block',{destination:string.destination,before:tuple(string.destination,'pre-final-zero')});
        } else if(c===0x67dd8&&string){
          if(regs.esp!==string.esp+4)fail('FString return stack mismatch');
          emit('fstring-return',{...string,after:tuple(string.destination,'post-string-destructor')});string=null;
        }
      } else if(x===0x23a60){
        const flag=read(regs.esp+4);if(!flag)return;
        emit('remove-entry',{object:objectIdentity(flag),base:regs.ecx,returnVA:read(regs.esp),fields:fields(flag)});
      } else if(x===0x23a9c){
        emit('find-flag-return-unpaired',{object:objectIdentity(regs.esi),eax:regs.eax,fields:fields(regs.esi)});
        // A stuck guest can repeat forever: one natural failed lookup closes
        // this one-use diagnostic, without changing guest execution.
        if(!regs.eax)close('natural-find-failure');
      }
      identity();
    } catch(error) {
      if(!r){r={sequence:records.length+1,kind:'capture-error',eip:pc};records.push(r);}
      r.error={name:String(error?.name||'Error'),message:String(error?.message||error),stack:String(error?.stack||''),ownProperties:{}};
      for(const [key,d] of Object.entries(Object.getOwnPropertyDescriptors(Object(error)))){
        try{r.error.ownProperties[key]='value' in d?JSON.parse(JSON.stringify(d.value??null)):{unavailable:'accessor; not invoked'};}
        catch(rawError){r.error.ownProperties[key]={unavailable:'not JSON serializable',error:String(rawError)};}
      }
      failed=true;close('capture-error');
    }
  }
  e.set_trace_eip_range(1,Math.min(core.base+0x7590,ext.base+0x23850),Math.max(core.base+0x69f10,ext.base+0x23a9c));
  return Object.freeze({capture,close,settle,expire(){if(Date.now()>=deadline)close('deadline');settle();},
    invalidate(why){closed=true;reason=why;failed=true;},snapshot(){return {
      version:1,mode:'cleanup',nonce:binding.nonce,endpointIdentity:owner.endpointIdentity,slot:0,modules:modules.map(m=>({...m})),
      startedAt,deadline,closed,reason,failed,pendingStop,pairedCallReturn:false,writerHistory:false,
      scope:'owning CPU synchronous fixed block entries; stack/object checks are not immutable call tokens; other CPU writes, allocation ABA and intervening writers unobserved',
      lifetimes:JSON.parse(JSON.stringify(lifetimes)),records:JSON.parse(JSON.stringify(records))};}});
}
const api={create,createCleanup};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else self.DeusExFlagOrigin=api;
})();
