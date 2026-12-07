'use strict';
// Optional PRIVATE synchronous replay integration. Plans are never accepted as
// JSON. Each plan row is derived in this shell from the exact copied segment
// handed to the unchanged replay core. Direct MEM/SNAP/PAGES writes are barriers.
function execute(WA, S, L, Replay, observe, hash, readerFactory, moduleInput, source, batches, readonly, importReturns = false) {
  let invalid=false;
  function require(v, why) { if (!v) { invalid=true;throw Error('adjacent replay: ' + why); } }
  require(moduleInput instanceof Uint8Array &&
    !(typeof SharedArrayBuffer !== 'undefined' && moduleInput.buffer instanceof SharedArrayBuffer), 'private module bytes');
  const bytes = new Uint8Array(moduleInput), sigs = S.parse(bytes), moduleSha = hash(bytes);
  require(sigs.imports.filter(i=>i.kind==='memory').length===1&&
    sigs.imports.filter(i=>i.kind==='memory').every(i=>i.module==='host'&&i.name==='memory')&&
    !sigs.sections.some(s=>s.id===5), 'one imported memory only');
  const gl = sigs.globals.filter(g => g.mutable), stack = [], ready = [], deferred = [];
  let serial = 0, previous = null, decoded = 0, supplied = 0, ended = false, pages = false, snapped = false;
  let instances = 0, fingerprint, memoryBytes, planned = 0, matched = 0;
  let readyAt=0, deferredAt=0;
  const width = t => { require([0x7f,0x7e,0x7d,0x7c].includes(t), 'value type'); return S.words(t); };
  const words = (types, values) => types.flatMap((t, i) => L.valueWords(t, values[i]).map(v => v >>> 0));
  const equal = (a,b) => a.length === b.length && a.every((v,i) => v === b[i]);
  function compare(row, actual) {
    require(row.kind === actual.kind && row.name === actual.name && row.instance === actual.instance &&
      row.phase === actual.phase && row.depth === actual.depth, 'crossing sequence/depth mismatch');
    if (row.phase !== 'throw') {
      const values = row.phase === 'call' ? actual.value : row.types.length > 1 ? actual.value : row.types.length ? [actual.value] : [];
      require(Array.isArray(values) && values.length === row.types.length &&
        values.every(v => typeof v === 'number' || typeof v === 'bigint') && equal(row.words, words(row.types,values)), 'crossing value mismatch');
    }
    matched++;
  }
  function append(row) {
    planned++;
    if (deferredAt<deferred.length) compare(row, deferred[deferredAt++]); else ready.push(row);
    previous = row;
  }
  function segment(n) {
    require(!invalid && !ended && n === supplied++ && n === decoded++, 'segment consumption order');
    require(readyAt===ready.length,'segment before planned crossings');
    ready.length=0;readyAt=0;
    if(deferredAt===deferred.length){deferred.length=0;deferredAt=0;}
    const input = source(n);
    require(input instanceof Uint32Array &&
      !(typeof SharedArrayBuffer !== 'undefined' && input.buffer instanceof SharedArrayBuffer), 'private decoded words');
    // Neither the supplier nor the caller keeps an alias to consumed words.
    const w = new Uint32Array(input); let p = n ? 3 : 8;
    const take = () => { require(p < w.length, 'truncated event'); return w[p++]; };
    const skip = count => { require(Number.isSafeInteger(count) && count >= 0 && p + count <= w.length, 'truncated payload'); const a=w.subarray(p,p+count);p+=count;return a; };
    function pageRows(count) { const seen=new Set();for(let i=0;i<count;i++){const pg=take();require(pg<memoryBytes/4096&&!seen.has(pg),'page range/duplicate');seen.add(pg);skip(1024);} }
    if (!n) {
      require(w[0]===L.MAGIC&&w[1]===3&&w[4]===sigs.funcImports.length&&w[5]===sigs.exports.length&&
        w[6]===bytes.length&&w[7]===L.fnvBytes(bytes), 'module/log identity');
      require(w[2]>0&&w[2]<=w[3]&&w[3]<=65536,'memory limits');
      fingerprint=w[7];memoryBytes=w[2]*65536;
    } else require(w[0]===L.SEG_MAGIC&&w[1]===n&&w[2]===fingerprint,'segment identity');
    for (;;) {
      const tag=take();
      if(tag===L.T_SEG){require(take()===n+1&&p===w.length,'segment link/EOF');break;}
      require(!pages||tag===L.T_PAGES,'unfinished pages');
      if(tag===L.T_SNAP){
        require(!stack.length||importReturns&&stack.at(-1)?.kind==='import','SNAP inside guest');serial++;snapped=true;const count=take(),ng=take();
        require(count>0&&ng===gl.length,'SNAP globals');instances=Math.max(instances,count);
        for(let i=0;i<count;i++)for(const g of gl){require(take()===g.index&&take()===g.type,'SNAP global identity');skip(width(g.type));}
        const np=take();pages=np===L.SNAP_PAGES_FOLLOW;if(!pages)pageRows(np);
      }else if(tag===L.T_PAGES){require(pages,'unexpected PAGES');serial++;const np=take();pageRows(np);if(!np)pages=false;
      }else if(tag===L.T_MEM){require(snapped,'MEM before SNAP');serial++;const count=take();for(let i=0;i<count;i++){const at=take(),len=take();require(len>0&&at+len<=memoryBytes,'MEM range');skip(Math.ceil(len/4));}
      }else if(tag===L.T_INST){require(snapped&&(!stack.length||importReturns&&stack.at(-1)?.kind==='import')&&take()===instances++,'INST sequence');serial++;
      }else if(tag===L.T_XCALL||tag===L.T_ICALL){
        const id=take(),instance=take(),kind=tag===L.T_XCALL?'export':'import',f=tag===L.T_XCALL?sigs.exports[id]:sigs.funcImports[id];
        require(snapped&&instance<instances&&f?.kind==='func','call identity');
        require(kind==='export' ? !stack.length||stack.at(-1).kind==='import' : stack.length&&stack.at(-1).kind==='export','call nesting');
        const depth=stack.length,types=f.params,a=Array.from(skip(types.reduce((n,t)=>n+width(t),0)));
        const reuseBefore=kind==='export'&&depth===0&&previous?.kind==='export'&&previous.phase==='return'&&previous.depth===0&&previous.serial===serial;
        const row={kind,name:f.name,instance,phase:'call',depth,types,words:a,serial,reuseBefore};
        append(row);stack.push({kind,f,instance,row});
      }else if([L.T_XRET,L.T_IRET,L.T_XTHROW,L.T_ITHROW].includes(tag)){
        const call=stack.pop(),kind=tag===L.T_XRET||tag===L.T_XTHROW?'export':'import',phase=tag===L.T_XRET||tag===L.T_IRET?'return':'throw';
        require(call&&call.kind===kind,'unmatched return');
        const types=call.f.results,a=phase==='return'?Array.from(skip(types.reduce((n,t)=>n+width(t),0))):[];
        if(phase==='throw')serial++;
        // Only a direct CALL -> normal RETURN is writer-free. Every memory
        // event advances serial; any nested crossing replaces previous. Even
        // reverted MEM writes and readonly nested exports deny this interval.
        const reuseReturn=importReturns&&kind==='import'&&phase==='return'&&
          previous===call.row&&call.row.serial===serial;
        append({kind,name:call.f.name,instance:call.instance,phase,depth:stack.length,types,words:a,serial,reuseBefore:false,reuseReturn});
      }else if(tag===L.T_MARK){require(snapped&&!stack.length&&take()===1,'mark nesting');take();
      }else if(tag===L.T_HASH){require(!stack.length,'hash nesting');skip(2);
      }else if(tag===L.T_GHASH){ // FULL replay skips this payload; it executes no getters.
        require(!stack.length,'guest hash nesting');skip(take()*2);const ng=take();for(let i=0;i<ng;i++){take();width(take());}skip(take());skip(2);
      }else if(tag===L.T_END){require(snapped&&!pages&&!stack.length&&p===w.length,'END/EOF');ended=true;break;
      }else require(false,'unknown event '+tag);
    }
    return w;
  }
  let liveDepth=0;
  const gate={
    module(input){require(!invalid&&hash(input)===moduleSha&&input.length===bytes.length,'actual module identity');},
    cross(kind,name,instance,phase,value){
      require(!invalid,'invalidated plan');
      const depth=phase==='call'?liveDepth++:--liveDepth;
      require(depth>=0,'unmatched actual crossing');
      const actual={kind,name,instance,phase,value,depth};
      // A completed observation may be retained privately while its return row
      // awaits the next segment. It grants NO reuse: a later call can have a
      // ready row only after append() has matched every earlier deferred row.
      if(readyAt===ready.length){deferred.push(actual);return {reuseBefore:false,topReturn:kind==='export'&&phase==='return'&&depth===0};}
      const row=ready[readyAt++];compare(row,actual);
      return {reuseBefore:row.reuseBefore,reuseReturn:row.reuseReturn===true,topReturn:kind==='export'&&phase==='return'&&depth===0};
    },
    finish(){require(!invalid&&ended&&!stack.length&&!liveDepth&&readyAt===ready.length&&deferredAt===deferred.length&&matched===planned,'unexhausted plan');}
  };
  // Only this entry point receives the gate. Memory, instances, imports and
  // observer remain private; the replay uses FULL, no setters/flush/getters,
  // no external host callbacks, workers, timers or published memory aliases.
  const o=observe(WA,sigs,hash,L.valueWords,batches,readerFactory,readonly,gate);
  // replay-core resolves WebAssembly lexically; instantiate its exact source
  // inside the native integration's scope (see replayFactory below).
  const replay=Replay(o.webAssembly);
  try {
    const result=replay.run({wasm:bytes,log:segment(0),segment,hash:'full',now:()=>0,onMark:o.mark});
    gate.finish();return {result,proof:o.finish(),memoryReuse:o.statistics(),plan:{moduleSha256:moduleSha,segments:decoded,crossings:matched,exhausted:true}};
  } catch(e) { invalid=true;throw e; }
}
function nativeSource(replaySource) {
  // The frozen replay source is embedded verbatim, not instrumented/replaced.
  return `({execute:(${execute.toString()}),replayFactory:function(WebAssembly){${replaySource}\n;return WarpReplay;}})`;
}
module.exports={execute,nativeSource};
