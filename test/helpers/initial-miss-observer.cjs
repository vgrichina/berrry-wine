'use strict';
// Metadata only: declared reservation/map records and one target PTE. No guest
// pointer is translated or followed. One endpoint's ordering is synchronous;
// other agents can still mutate shared metadata, so this is not a global cut.
function makeInitialMissObserver({memory, exports: getExports, regions: R, emit = () => {}, context = () => ({})}) {
  const rows = []; let packet = null;
  function read(v) {
    v >>>= 0;
    if (!packet) {
      if ((v >>> 16) === 0x5148 && (v & 65535) <= 13) packet = [v & 65535];
      return;
    }
    packet.push(v);
    if (packet.length !== 6) return;
    const [stage,address,span,kind,protect,result] = packet; packet = null;
    if (rows.length >= 128) throw Error('diagnostic exceeded native cap');
    const e = getExports(), d = new DataView(memory.buffer), u = p => d.getUint32(p,true);
    const target = stage === 11 && address === 0 ? result : address;
    const row = {sequence:rows.length+1,stage,address,span,kind,protect,result,target,
      lookupPte:stage===1?e.miss_observe_lookup_pte()>>>0:null,
      pid:e.get_process_id()>>>0,tid:e.get_current_thread_id()>>>0,eip:e.get_eip()>>>0,
      accessKind:null,width:null,consistency:'synchronous local hook; shared metadata unsynchronized',
      pte:u(R.GUEST_PAGE_TABLE.base+(target>>>12)*4),reserve:[],map:[],...context()};
    const s=R.VIRTUAL_MAP_STATE.base;
    for (const [table,count,stride,bank] of [['VIRTUAL_RESERVE_TABLE',u(s+16),8,row.reserve],['VIRTUAL_MAP_TABLE',u(s),16,row.map]]) {
      if(count>R[table].size/stride)throw Error('metadata count out of bounds');
      for(let i=0;i<count;i++) {
        const p=R[table].base+i*stride,raw=u(p),base=stride===8?(raw&0xfffff000)>>>0:raw,size=u(p+4);
        if(target>=base&&target<base+size) bank.push({index:i,base,size,...(stride===8?{allocationProtect:raw&0xfff}:{protect:u(p+12)})});
        if(bank.length>8)throw Error('metadata overlap cap');
      }
    }
    rows.push(row);emit(row);
  }
  return {read,snapshot:()=>JSON.parse(JSON.stringify({rows,incomplete:packet,limit:128}))};
}
module.exports={makeInitialMissObserver};
