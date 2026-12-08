'use strict';
// Offline loop-top publication from the ORIGINAL module and saved memory.
// No guest exports execute, and no clock state is synthesized or rewritten.
const S=require('./wasm-replay/wasm-sigs.js');
const {isDeepStrictEqual:equal}=require('node:util');
const check=(v,m)=>{if(!v)throw Error('service clock: '+m);};
const integer=v=>Number.isSafeInteger(v)&&v>=0;
function flags(args,name){return args.filter(a=>a.startsWith('--'+name+'=')).map(a=>a.slice(name.length+3));}
function declaration(args,decl){
  const modes=flags(args,'clock'),rates=flags(args,'cpu-blocks-per-second');
  check(modes.length<=1&&rates.length<=1,'duplicate clock declaration');
  if(decl?.mode==='service'){
    check(Object.keys(decl).sort().join(',')==='blocksPerSecond,mode'&&integer(decl.blocksPerSecond)&&decl.blocksPerSecond>0,'explicit service rate required');
    check(!modes.length||modes[0]==='service','clock substitution');
    check(!args.some(a=>/^--(?:real-|vlan(?:=|$)|spawn-processes(?:=|$)|threads(?:=|$)|tick-ms-per-batch(?:=|$)|tick-ms-input(?:=|$)|startup-clock(?:=|$)|time-scale(?:=|$)|gameplay-bench(?:=|$))/.test(a)), 'mapped, external or substituted clock');
    check(!rates.length||/^[1-9]\d*$/.test(rates[0]),'invalid service rate');
    check(Number(rates[0]||5000)===decl.blocksPerSecond,'service rate mismatch');
    return decl;
  }
  check(decl===undefined||equal(decl,{mode:'batch'}),'unsupported clock declaration');
  // The CLI has always selected batch time for an explicit tick step, even
  // without --clock=batch. Preserve the earned snapshot's exact fingerprint.
  const steps=flags(args,'tick-ms-per-batch');
  const legacyBatch=!modes.length&&steps.length===1&&/^[1-9]\d*$/.test(steps[0])&&
    Number.isSafeInteger(Number(steps[0]));
  check((modes.length===1&&modes[0]==='batch'||legacyBatch)&&!rates.length&&
    !args.some(a=>/^--real-/.test(a)),'explicit batch clock or legacy tick step required');
  return {mode:'batch'};
}
function read({source,meta,data,globals,clock:c,bodies}){
  check(c.epoch===null&&Array.isArray(c.readers),'service epoch/readers');
  check(c.startup?.active===false&&c.startup.offset===0,'startup clock mapping');
  check(['batch','callsInBatch','lastTick','pausedMs'].every(k=>integer(c.tick?.[k]))&&
    c.tick.batch===Math.max(0,meta.batch-1)&&c.tick.callsInBatch===0&&c.tick.lastTick<=0x7fffffff,'invalid loop-top tick');
  const args=meta.fingerprint;
  check(Array.isArray(args)&&args.every(a=>typeof a==='string'),'execution fingerprint');
  const rate=flags(args,'cpu-blocks-per-second');
  const declared=declaration(args,{mode:'service',blocksPerSecond:Number(rate[0]||5000)});
  const bps=declared.blocksPerSecond,m=S.parse(source),mutable=m.globals.filter(g=>g.mutable);
  check(Array.isArray(meta.instances)&&meta.instances.length>0&&meta.instances[0].kind==='main'&&meta.instances[0].tid===0&&
    meta.instances.every((v,i)=>integer(v.tid)&&(i===0||v.kind==='coop')),'instance order');
  // TIDs may be reused. Readers correspond to every actual META ordinal.
  check(c.readers.length===meta.instances.length&&Array.from(c.readers).every(v=>integer(v)&&v<=0x7fffffff)&&
    globals.length===meta.instances.length&&globals.every(row=>Array.isArray(row)&&row.length===mutable.length),'reader/global/instance count');
  const value=(index,row)=>{const at=mutable.findIndex(g=>g.index===index&&g.type===0x7f);check(at>=0,'mutable i32 service global');return row[at];};
  const u=(b,s)=>{let n=0,shift=0,v;do{check(s.p<b.length&&shift<35,'source LEB');v=b[s.p++];n+=(v&127)*2**shift;shift+=7;}while(v&128);return n;};
  function tokens(index){
    check(index>=m.funcImports.length&&index-m.funcImports.length<bodies.length,'source function');
    const b=bodies[index-m.funcImports.length],s={p:0},locals=u(b,s),out=[];
    for(let i=0;i<locals;i++){u(b,s);check(b[s.p++]===0x7f,'source local type');}
    while(s.p<b.length){const op=b[s.p++];
      if([0x10,0x20,0x21,0x23,0x24].includes(op))out.push([op,u(b,s)]);
      // WATX may retain a discarded zero result after a statement. It has no
      // state effect; accept only this exact pair, never arbitrary constants.
      else if(op===0x41){check(b[s.p++]===0&&b[s.p++]===0x1a,'source discarded zero');}
      else if(op===0x04){check(b[s.p++]===0x40,'source guard');out.push([op]);}
      else if(op===0xfe){check(u(b,s)===0x1f&&u(b,s)===3&&u(b,s)===0,'source ledger atomic add');out.push([op]);}
      else {check([0,0x0b,0x1a,0x6a,0x6b,0xad].includes(op),'unsupported service source opcode '+op.toString(16)+' in '+index);out.push([op]);}
    }
    return out;
  }
  const guards=new Set();
  function resolve(name){
    const e=m.exports.find(e=>e.name===name&&e.kind==='func');check(e,'missing source '+name);
    check(equal(e.params,name==='svc_attach'?[0x7f]:[])&&equal(e.results,[0x7f]),'source service signature');
    let index=e.index;const seen=new Set();
    for(;;){check(!seen.has(index),'cyclic service source');seen.add(index);let t=tokens(index);
      // Maintained public-export facade: fail closed on a stopped instance.
      if(t[0]?.[0]===0x23&&equal(t.slice(1,4),[[4],[0],[11]])){guards.add(t[0][1]);t=t.slice(4);}
      const prefix=e.params.map((_,i)=>[0x20,i]);
      if(t.length===prefix.length+2&&equal(t.slice(0,prefix.length),prefix)&&t.at(-2)[0]===0x10&&equal(t.at(-1),[11])){index=t.at(-2)[1];continue;}
      return t;
    }
  }
  const attach=resolve('svc_attach');
  check(attach.length===6&&equal(attach[0],[0x20,0])&&attach[1][0]===0x24&&attach[2][0]===0x10&&attach[3][0]===0x24&&
    equal(attach[4],[0x23,attach[3][1]])&&equal(attach[5],[11]),'source attach shape');
  const bpsIndex=attach[1][1],lastIndex=attach[3][1],blocksIndex=attach[2][1],flush=resolve('svc_flush');
  check(bpsIndex!==lastIndex,'aliased service globals');
  check(flush.length===13&&equal(flush.slice(0,2),[[0x10,blocksIndex],[0x21,0]])&&flush[2][0]===0x23&&
    equal(flush.slice(3),[[0x20,0],[0x23,lastIndex],[0x6b],[0xad],[0xfe],[0x1a],[0x20,0],[0x24,lastIndex],[0x20,0],[11]]),'source flush shape');
  const ledgerGlobal=m.globals.find(g=>g.index===flush[2][1]);
  check(ledgerGlobal&&!ledgerGlobal.mutable&&ledgerGlobal.type===0x7f,'immutable source ledger address');
  const init=Buffer.from(ledgerGlobal.init,'hex'),s={p:1};
  check(init[0]===0x41,'constant source ledger address');
  const offset=u(init,s)>>>0;
  check(s.p===init.length-1&&init[s.p]===11&&offset>0&&offset%8===0,'aligned source ledger address');
  const pages=data.readUInt32LE(0),bitmap=data.subarray(8,8+Math.ceil(pages/8));
  check(pages>0&&offset+24<=pages*4096,'ledger outside saved memory');
  // Read sparse WASNAP memory without allocating another 512MiB buffer.
  const raw=Buffer.alloc(24);let at=8+bitmap.length,used=0;
  for(let page=0;page<pages;page++)if(bitmap[page>>3]&(1<<(page&7))){
    const lo=Math.max(offset,page*4096),hi=Math.min(offset+24,(page+1)*4096);
    if(lo<hi)data.copy(raw,lo-offset,at+lo-page*4096,at+hi-page*4096);
    at+=4096;used++;
  }
  check(at===data.length&&used===data.readUInt32LE(4),'invalid ledger memory encoding');
  const retired=raw.readBigInt64LE(0),paused=raw.readBigInt64LE(8),active=raw.readInt32LE(16);
  check(retired>=0n&&retired*1000n<=0x7fffffffffffffffn&&paused>=0n&&paused<=BigInt(Number.MAX_SAFE_INTEGER)&&
    Number(paused)===c.tick.pausedMs&&active===0,'invalid or active service ledger');
  const total=retired*1000n/BigInt(bps)+paused,ms=Number(total&0x7fffffffn);
  const blocks=tokens(blocksIndex);
  check(equal(resolve('get_blocks_now'),blocks),'source reader/flush counter mismatch');
  // The maintained blocks_now expression is pure i32 globals/add/sub. No
  // imports, memory reads, or diagnostic getters may substitute another clock.
  check(blocks.at(-1)?.[0]===11,'source blocks expression');
  for(const row of globals){
    const stack=[];
    for(const t of blocks.slice(0,-1)){
      if(t[0]===0x23){const v=value(t[1],row);check(Number.isInteger(v),'source blocks i32');stack.push(v|0);}
      else {check(stack.length>=2&&(t[0]===0x6a||t[0]===0x6b),'impure source blocks expression');const b=stack.pop(),a=stack.pop();stack.push((t[0]===0x6a?a+b:a-b)|0);}
    }
    check(stack.length===1&&(value(lastIndex,row)>>>0)===(stack[0]>>>0),'unflushed reader blocks');
    const rate=value(bpsIndex,row)>>>0;
    check(rate===0||rate===bps&&bps<=0x7fffffff,'instance service rate mismatch');
    for(const index of guards)check(value(index,row)===0,'stopped source facade');
  }
  if(total<0x80000000n)check(c.tick.lastTick<=ms&&c.readers.every(v=>v<=ms),'reader/tick beyond ledger publication');
  return {batch:meta.batch,publishedMilliseconds:ms,tick:c.tick,epoch:null,mode:'service',blocksPerSecond:bps,
    readers:c.readers,ledger:{byteOffset:offset,retiredBlocks:String(retired),pausedMilliseconds:String(paused),activeInstances:active,rawHex:raw.toString('hex')},
    instanceOrder:meta.instances};
}
module.exports={declaration,read};
