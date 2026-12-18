'use strict';
// Closed integer expression proof. This module supplies no live instance or
// synchronization authority. Complete-effects owns private module/instance binding;
// serialized JSON and caller predicates can never authorize return-scan reuse.
const {decodeWasm}=require('../wasm-abi-diff.js'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const reports=new WeakSet(),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function reader(bytes){let at=0;return{byte(){assert(at<bytes.length,'truncated');return bytes[at++];},leb(signed=false,bits=32){let v=0n,shift=0n,b;for(let i=0;i<Math.ceil(bits/7);i++){b=this.byte();v|=BigInt(b&127)<<shift;shift+=7n;if(!(b&128)){if(signed&&(b&64))v-=1n<<shift;assert.equal(v,signed?BigInt.asIntN(bits,v):BigInt.asUintN(bits,v),'LEB range');return v;}}throw Error('overlong LEB');},u(){return Number(this.leb());},take(n){assert(Number.isSafeInteger(n)&&n>=0&&n<=bytes.length-at);const out=bytes.subarray(at,at+n);at+=n;return out;},get end(){return at===bytes.length;}};}
const constant=(type,value)=>({op:'constant',type,value:String(value)});
function describe(input,name){
 const bytes=Buffer.from(input),m=decodeWasm(bytes),result={moduleSHA256:sha(bytes),exportName:name,authorizesRecorder:false,functions:[],effects:[],globalReads:[],trapGuards:[],pass:false};
 try{
  assert(WebAssembly.validate(bytes));assert.equal(m.importedGlobals.length,0);assert.equal(m.importedMemories.length,1);assert.equal(m.memories.length,0);
  const sections=reader(bytes.subarray(8)),bodies=new Map();while(!sections.end){const id=sections.byte(),r=reader(sections.take(sections.u()));if(id!==10)continue;const count=r.u();for(let i=0;i<count;i++)bodies.set(m.importedFuncCount+i,r.take(r.u()));assert(r.end);}
  const signature=index=>m.types[index<m.importedFuncCount?m.importedFuncTypes[index]:m.funcTypeIndices[index-m.importedFuncCount]],globals=new Map(),reads=new Set(),active=new Set(),functions=new Map();let instructions=0;
  function lift(index,args){
   assert(bodies.has(index)&&!active.has(index)&&active.size<32,'import, recursion or unbounded closure');active.add(index);
   try{
    const sig=signature(index);assert(sig&&[...sig.params,...sig.results].every(type=>type==='i32'||type==='i64'));assert.equal(args.length,sig.params.length);const r=reader(bodies.get(index)),locals=args.slice(),stack=[];
    functions.set(index,{index,bytes:bodies.get(index).length,sha256:sha(bodies.get(index))});
    for(let groups=r.u();groups;groups--){const count=r.u(),type=r.byte();assert((type===0x7f||type===0x7e)&&count<=10000&&locals.length+count<=10000);for(let n=0;n<count;n++)locals.push(constant(type===0x7f?'i32':'i64',0));}
    const pop=()=>{assert(stack.length,'stack underflow');return stack.pop();};let ended=false;
    while(!r.end){assert(++instructions<100000,'finite instruction budget');const op=r.byte();
     if(op===0x0b){assert(r.end);assert.equal(stack.length,sig.results.length);ended=true;break;}
     if(op===0x01)continue;
     if(op===0x1a){pop();continue;}
     if(op===0x04){result.trapGuards.push(pop());assert.equal(r.byte(),0x40);assert.equal(r.byte(),0x00);assert.equal(r.byte(),0x0b);continue;}
     if(op>=0x20&&op<=0x22){const i=r.u();assert(i<locals.length);if(op===0x20)stack.push(locals[i]);else{locals[i]=pop();if(op===0x22)stack.push(locals[i]);}continue;}
     if(op===0x23){const i=r.u(),g=m.globals[i];assert(g&&(g.valType==='i32'||g.valType==='i64'));reads.add(i);stack.push(globals.get(i)||{op:'global',index:i,type:g.valType});continue;}
     if(op===0x24){const i=r.u();assert(m.globals[i]?.mutable);globals.set(i,pop());continue;}
     if(op===0x41||op===0x42){const type=op===0x41?'i32':'i64';stack.push(constant(type,r.leb(true,op===0x41?32:64)));continue;}
     if(op===0x6a||op===0x6b||op===0x7c||op===0x7d){const b=pop(),a=pop();stack.push({op:({106:'add32',107:'sub32',124:'add64',125:'sub64'})[op],a,b});continue;}
     if(op===0xad){stack.push({op:'extend32u',a:pop()});continue;}
     if(op===0x45){stack.push({op:'eqz32',a:pop()});continue;}
     if(op===0x10){const callee=r.u(),cs=signature(callee);assert(cs);const params=Array(cs.params.length);for(let i=params.length-1;i>=0;i--)params[i]=pop();stack.push(...lift(callee,params));continue;}
     if(op===0xfe){assert.equal(r.u(),0x1f,'only i64 atomic ADD');const alignment=r.u(),offset=r.u();assert.equal(alignment,3);const delta=pop(),address=pop();result.effects.push({opcode:'i64.atomic.rmw.add',alignment,offset,address,delta});stack.push({op:'unknownAtomicOldValue'});continue;}
     throw Error('unproved opcode 0x'+op.toString(16));
    }
    assert(ended);return stack;
   }finally{active.delete(index);}
  }
  const ex=m.exports.find(row=>row.kind==='func'&&row.name===name);assert(ex,'actual binary export');assert.equal(signature(ex.index).params.length,0,'diagnostic zero-argument root');result.returns=lift(ex.index,[]);assert(result.effects.length>0&&result.effects.length<=16);result.functions=[...functions.values()];result.globalReads=[...reads].sort((a,b)=>a-b);result.pass=true;
 }catch(error){result.refusal=error.message;}
 const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};freeze(result);reports.add(result);return result;
}
function zeroCondition(report,values){
 assert(reports.has(report)&&report.pass,'live successful diagnostic analysis');assert(values instanceof Map);let work=0;
 function value(e){assert(++work<100000);if(e.op==='constant')return e.type==='i64'?BigInt(e.value):Number(e.value)|0;if(e.op==='global'){assert(values.has(e.index),'complete observed input');const v=values.get(e.index);assert(e.type==='i64'?typeof v==='bigint':typeof v==='number'&&Number.isInteger(v));return e.type==='i64'?BigInt.asIntN(64,v):v|0;}if(e.op==='extend32u')return BigInt(value(e.a)>>>0);if(e.op==='eqz32')return +(value(e.a)===0);const a=value(e.a),b=value(e.b);if(e.op==='add32')return(a+b)|0;if(e.op==='sub32')return(a-b)|0;if(e.op==='add64')return BigInt.asIntN(64,a+b);if(e.op==='sub64')return BigInt.asIntN(64,a-b);throw Error('unknown atomic value cannot authorize identity');}
 const deltas=report.effects.map(effect=>value(effect.delta));return{zeroForSuppliedDiagnosticInputs:deltas.every(v=>v===0n),deltas:deltas.map(String),authorizesRecorder:false,liveInstanceBinding:false};
}
module.exports={describe,zeroCondition};
