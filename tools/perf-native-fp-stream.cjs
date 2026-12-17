'use strict';

// Portable counterpart of the original live FP byte stream. The caller pins
// the binary census and canonical facts before installation. No guest writes,
// selected-memory masks, NaN canonicalization or trap-message rewriting.
function observe(WA, parse, facts, createHash) {
  const Native=WA.Instance, modules=new WeakMap(), seen=new WeakMap(), instances=[];
  const check=(v,m)=>{if(!v)throw Error('native FP stream: '+m);};
  let hash=createHash(),active=false,started=false,completed=false,inside=false,events=0,nans=0;
  function metadata(module,bytes){modules.set(module,parse(bytes).globals.filter(g=>g.mutable&&(g.type===0x7d||g.type===0x7c)));return module;}
  function state(label){
    if(inside||!active)return;
    inside=true;events++;hash.update(label);
    try{for(const r of instances){let offset=0;
      for(const g of r.layout){const value=g.ref.value;if(Number.isNaN(value)){nans++;throw Error('strict FP proof rejects NaN; raw payload unknown');}
        if(g.type===0x7d){r.view.setFloat32(offset,value,true);offset+=4;}else{r.view.setFloat64(offset,value,true);offset+=8;}}
      hash.update(r.bytes);
      if(r.memory){const raw=new Uint8Array(r.memory.buffer);
        for(const [base,size]of r.raw){const offset=base.value>>>0;check(offset+size<=raw.length,'raw FP bounds');hash.update(raw.subarray(offset,offset+size));}
        r.control.forEach((g,i)=>r.controlView.setUint32(i*4,g.value>>>0,true));hash.update(r.controlBytes);
      }
    }}finally{inside=false;}
  }
  function crossing(kind,name,fn){return function(...args){state(JSON.stringify([kind,name,'call']));try{const result=fn(...args);state(JSON.stringify([kind,name,'return']));return result;}catch(e){state(JSON.stringify([kind,name,'throw']));throw e;}};}
  function imports(o){if(!o?.host)return o;return{...o,host:Object.fromEntries(Object.entries(o.host).map(([k,v])=>[k,typeof v==='function'?crossing('import',k,v):v]))};}
  function wrap(instance,module){
    if(seen.has(instance))return seen.get(instance);
    if(!instance.exports.__snap_run_depth)return instance;
    const defs=modules.get(module);check(defs,'actual module census missing');
    const layout=defs.map(g=>{const ref=instance.exports['__wrg'+g.index];check(ref instanceof WA.Global,'FP global '+g.index);return{type:g.type,ref};});
    function ref(name){const matches=facts.globals.filter(g=>g.name===name);check(matches.length===1,'canonical fact '+name);const value=instance.exports['__wrg'+matches[0].index];check(value instanceof WA.Global,'raw fact export '+name);return value;}
    check(instance.exports.memory instanceof WA.Memory,'actual memory export');
    const raw=[['$fpu_base',128],['$mmx_base',64],['$fpu_image_base',32]].map(([n,size])=>[ref(n),size]);
    const control=['$fpu_top','$fpu_cw','$fpu_sw','$fpu_tag','$fpu_ext'].map(ref);
    const bytes=new Uint8Array(layout.reduce((n,g)=>n+(g.type===0x7d?4:8),0)),controlBytes=new Uint8Array(control.length*4);
    instances.push({exports:instance.exports,memory:instance.exports.memory,layout,raw,control,bytes,view:new DataView(bytes.buffer),controlBytes,controlView:new DataView(controlBytes.buffer)});
    const exports=Object.fromEntries(Object.entries(instance.exports).map(([k,v])=>[k,typeof v==='function'?crossing('export',k,v):v]));
    // Qualifier getter calls must cross the same observed export boundary.
    instances[instances.length-1].exports=exports;
    const proxy=new Proxy(instance,{get(t,k){return k==='exports'?exports:Reflect.get(t,k,t);}});seen.set(instance,proxy);return proxy;
  }
  const webAssembly=Object.create(WA);
  webAssembly.Module=new Proxy(WA.Module,{construct(t,args){return metadata(Reflect.construct(t,args),args[0]);}});
  webAssembly.compile=async function(bytes,...rest){return metadata(await WA.compile(bytes,...rest),bytes);};
  webAssembly.Instance=new Proxy(Native,{construct(t,args){return wrap(Reflect.construct(t,[args[0],imports(args[1])]),args[0]);}});
  webAssembly.instantiate=async function(input,o){
    if(input instanceof WA.Module)return wrap(await WA.instantiate(input,imports(o)),input);
    const result=await WA.instantiate(input,imports(o));metadata(result.module,input);return{module:result.module,instance:wrap(result.instance,result.module)};
  };
  return {webAssembly,instances,
    start(){check(!active&&!started,'duplicate start');hash=createHash();events=0;nans=0;started=true;active=true;},
    finish(){check(active&&started&&!completed,'inactive/duplicate finish');active=false;completed=true;return{events,nans,instances:instances.length,fpPerInstance:instances.map(r=>r.layout.length),sha256:hash.hex(),raw80:true,policy:'Raw FPU128/MMX64/image32 plus TOP/CW/SW/tag/ext per actual instance at every crossing; non-NaN IEEE bits at actual native import/export call/return/throw; any NaN fails closed'};}
  };
}
module.exports={observe};
