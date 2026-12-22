'use strict';
// Isolated production closure. No full module, UI, x86, or Windows parity claim.
// The only executable seam is a quiet NULL-sentinel miss: paging/filter/lazy
// GPU/shared-heap paths are outside these controlled, resident fixtures.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {compile}=require('../tools/watx');
const {sourceIndex,closure,supply,form}=require('./helpers/wat-closure-fixture');
const root='rsrc_name_match';
const edits=[
 ['    (local $name_ga i32)\n',''],
 ['(local.tee $name_ga (i32.add (call $r_base)\n      (i32.add (call $r_rva) (local.get $name_off))))','(i32.add (call $r_base)\n      (i32.add (call $r_rva) (local.get $name_off)))'],
 ['    ;; Keep the initial translations above observable, but read each guest\n    ;; element through its own mapping; adjacent pages need not share backing.\n',''],
 ['(call $system_filetime_read16 (local.get $name_ga))','(i32.load16_u (local.get $name_wa))'],
 ['(call $gl8 (i32.add (local.get $str_ptr)','(i32.load8_u (i32.add (local.get $str_wa)'],
 ['(call $system_filetime_read16 (i32.add (local.get $name_ga)','(i32.load16_u (i32.add (local.get $name_wa)']
];
function replace(s,a,b,count=1){assert.equal(s.split(a).length,count+1,'anchor '+a);return s.split(a).join(b);}
function original(s){s=s.replaceAll('(call $rsrc_initial_wa ','(call $g2w ');for(const [a,b] of edits)s=replace(s,a,b,a===edits[4][0]?2:1);return s;}
function entry(s,code){let at=s.indexOf(' ',6);while(true){const next=at+s.slice(at).search(/\S/);
 if(!/^\((?:param|result|local)\s/.test(s.slice(next)))break;at=next+form(s,next).length;}
 return s.slice(0,at)+'\n'+code+s.slice(at);}
const events=[['g2w',1,'ga'],['gl8',2,'ga'],['gl16',3,'ga'],['r_base',4],['r_rva',5],['dpw_decode1252',6,'c'],['guest_page_translate',7,'ga']];
function build(transform,probed){
 const index=sourceIndex(),saved=index.funcs.get('$'+root);let c;
 const real=[root,'r_base','r_rva','dpw_decode1252','g2w','g2w_slow','guest_page_translate','shared_heap_address','gl8','gl16','rsrc_initial_wa','system_filetime_read16'];
 const seam='(func $g2w_miss (param $ga i32) (result i32) '+(probed?'(call $event (i32.const 8) (local.get $ga)) ':'')+'(global.get $NULL_SENTINEL))';
 try{if(transform)index.funcs.set('$'+root,transform(saved));
  c=closure({real:real.map(n=>'$'+n),roots:real.map(n=>'$'+n),seams:new Map([['$g2w_miss',seam]]),passthrough:[]});
 }finally{index.funcs.set('$'+root,saved);}
 if(probed)for(const [n,id,arg] of events)c.selected.set('$'+n,entry(c.selected.get('$'+n),`(call $event (i32.const ${id}) ${arg?'(local.get $'+arg+')':'(i32.const 0)'})`));
 const regs=fs.readFileSync(path.join(__dirname,'../src/03-registers.wat'),'utf8');
 let wat=`(memory 128 128 shared) (export "memory" (memory 0))
 (import "fixture" "event" (func $event (param i32 i32)))
 (region.declare-fixed $DIRECT_WINDOW (base 0) (size 0x100000) (align 1))
 (global $GUEST_BASE i32 (i32.const 0x12000)) (global $image_base i32 (i32.const 0x400000))
 (global $GUEST_PAGE_TABLE i32 (i32.const 0x100000))
 (global $DIB_BACKING_BASE i32 (i32.const 0x1c000000))
 (global $DIB_BACKING_BASE_SIZE i32 (i32.const 0x03f00000))
 ${form(regs,regs.indexOf('(defmacro (g2w-fast'))}
 ${[...c.selected.values(),...c.traps.values(),seam].join('\n')}
 (export "match" (func $rsrc_name_match))`;
 wat+='\n'+supply(wat,{regionTop:0x800000,regionFloor:0x590000});
 wat+='\n'+[...wat.matchAll(/\(global (\$\w+)\s/g)].map(m=>`(export "g:${m[1]}" (global ${m[1]}))`).join('\n');
 return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary,probed,real,
  selected:[...c.selected.keys()],traps:[...c.traps.keys()]};
}
const pairs=[['AbC',[97,66,99]],['AbC',[97,66,100]],['Ab',[65]],['AB',[65]],['A',[65,66]],['',[]],['aB',[65,98]],['\u0080',[8364]],['\u00e9',[233]],['\u0000',[]],['\u00ff',[255]]];
function fixtures(){const out=[];
 for(const [text,resource] of pairs)for(const stride of [1,2])for(const reverse of [false,true]){
  const c={text,resource,stride,reverse,str:0x20000020,name:0x30000020,ctx:1,layout:'split',control:false};
  for(let i=0;i<=(text.length+1)*stride;i++)out.push({...c,str:(0x20001000-i)>>>0});
  for(let i=0;i<=2+resource.length*2;i++)out.push({...c,name:(0x30001000-i)>>>0});
  for(let i=0;i<=Math.max((text.length+1)*stride,2+resource.length*2);i++)out.push({...c,str:(0x20001000-i)>>>0,name:(0x30001000-i)>>>0});
  for(const layout of ['contiguous','direct','alias'])for(const ctx of [0,1])out.push({...c,layout,ctx,control:true});
  for(let i=0;i<=2+resource.length*2;i++)out.push({...c,layout:'contiguous',str:(0x20001000-i)>>>0,name:(0x30001000-i)>>>0,control:true});
  out.push({...c,str:(0x100000000-text.length*stride)>>>0,wrap:'str'});
  out.push({...c,name:(0x100000000-(resource.length*2+1))>>>0,wrap:'name'});
 }
 // All byte values test the existing CP1252 decode versus low-byte-only wide path.
 for(let byte=1;byte<256;byte++)for(const stride of [1,2])out.push({text:String.fromCharCode(byte),resource:[stride===1?decode(byte):byte],stride,reverse:false,str:0x412001,name:0x413001,ctx:1,layout:'direct',control:true});
 for(const stride of [1,2])for(const reverse of [false,true]){
  for(const resource of [[],[65]])out.push({text:'',resource,stride,reverse,str:0,name:0x30000020,ctx:1,layout:'null-str',control:true});
  out.push({text:'',resource:[],stride,reverse,str:0x20000020,name:0,ctx:1,layout:'null-name',control:true});
  out.push({text:'Ab',resource:[65,98],stride:2,reverse,str:0x30000282,name:0x30000280,ctx:1,layout:'overlap',control:true});
 }
 for(const reverse of [false,true])out.push({text:'',resource:Array(256).fill(65),stride:1,reverse,str:0x20000020,name:0x30000fff,ctx:1,layout:'split',control:false});
 return out;
}
// A platform decoder provides an independent CP1252 table; folding stays ASCII.
const decoder=new TextDecoder('windows-1252');
function decode(b){return decoder.decode(Uint8Array.of(b)).charCodeAt(0);}
const upper=c=>c>=97&&c<=122?c-32:c;
function run(built,cases,{originalMode=false}={}){
 let event=()=>{};const e=new WebAssembly.Instance(new WebAssembly.Module(built.bytes),{fixture:{event:(...a)=>event(...a)}}).exports;
 const u=new Uint8Array(e.memory.buffer),d=new DataView(u.buffer),gs=Object.entries(e).filter(([n])=>n.startsWith('g:'));
 const initial=gs.map(([n,v])=>[n,v.value]),template=new Uint8Array(u.length);template.fill(0x9d);template.fill(0,0x100000,0x500000);template.fill(0,0x590000);template.fill(0,0xf0,0x200);
 const before=Buffer.alloc(u.length),results=[];
 for(let ix=0;ix<cases.length;ix++){
  const c=cases[ix];event=()=>{};u.set(template);for(const [n,v] of initial)try{e[n].value=v;}catch{}
  u.fill(0,0x500000,0x580000);u.fill(0,0x33000,0x36000);
  const maps=new Map();let str=c.str>>>0,name=c.name>>>0;
  if(c.layout==='direct'){str=0x412001;name=0x413001;}
  if(c.layout==='alias'){str=0x20000180;name=0x30000280;}
  const putPages=(base,slot)=>{for(let k=-1;k<=1;k++){
   const ga=(((base&~4095)>>>0)+k*4096)>>>0;
   if(c.layout==='null-str'&&ga===0||c.layout==='null-name'&&ga===0)continue;
   const order=c.reverse?1-k:k+1;
   const wa=slot+(c.layout==='contiguous'?k+1:order)*0x4000;
   maps.set(ga,wa);
  }};
  if(str)putPages(str,0x510000);if(name)putPages(name,c.layout==='alias'?0x510000:0x550000);
  // Contiguous controls use consecutive backing pages in either pool position.
  if(c.layout==='contiguous'){for(const [base,slot] of [[str,c.reverse?0x514000:0x510000],[name,c.reverse?0x554000:0x550000]])for(let k=-1;k<=1;k++)maps.set((((base&~4095)>>>0)+k*4096)>>>0,slot+(k+1)*4096);}
  for(const [ga,wa] of maps)d.setUint32(0x100000+(ga>>>10),wa|0x800,true);
  const physical=ga=>{ga>>>=0;const direct=(ga-0x3ee000)>>>0;if(direct<0x100000)return direct;
   return maps.has((ga&~4095)>>>0)?maps.get((ga&~4095)>>>0)+(ga&4095):0xf0;};
  const set=(ga,v)=>{assert.notEqual(physical(ga),0xf0,'fixture write must be mapped');u[physical(ga)]=v;};
  if(str){for(let k=0;k<64;k++)set((str+k)>>>0,0);for(let k=0;k<c.text.length;k++){
   set((str+k*c.stride)>>>0,c.text.charCodeAt(k)&255);
   if(c.stride===2)set((str+2*k+1)>>>0,0x7b); // deliberately ignored high byte
  }if(c.stride===2)set((str+c.text.length*2+1)>>>0,0x6a);}
  if(name){set(name,c.resource.length&255);set((name+1)>>>0,c.resource.length>>>8);for(let k=0;k<c.resource.length;k++){
   set((name+2+2*k)>>>0,c.resource[k]&255);set((name+3+2*k)>>>0,c.resource[k]>>>8);
  }}
  // Explicit decoys keep original length bounded and expose split u16 headers.
  if(name&&(name&4095)===4095&&physical(name+1)!==physical(name)+1)u[physical(name)+1]=0;
  const off=0xfffffedc,base=c.ctx?0xf0000011:0x400000;
  const rva=(name-base-off)>>>0;
  e['g:$rsrc_ctx_base'].value=c.ctx?base:0;e['g:$rsrc_ctx_rva'].value=c.ctx?rva:rva^0x55;e['g:$rsrc_rva'].value=c.ctx?rva^0x55:rva;
  e['g:$rsrc_name_char_stride'].value=c.stride;
  before.set(u);const beforeG=gs.map(([n,v])=>[n,v.value]);
  // Independent logical return oracle reads the prepared guest image bytewise.
  const bytes=(ga,n)=>Array.from({length:n},(_,k)=>u[physical((ga+k)>>>0)]);
  const length=bytes(name,2).reduce((a,v,k)=>a+v*256**k,0);
  assert(length<=256,'finite resource length');
  const caller=Array.from({length:length+1},(_,k)=>u[physical((str+k*c.stride)>>>0)]);
  const resource=Array.from({length:length},(_,k)=>bytes((name+2+k*2)>>>0,2).reduce((a,v,j)=>a+v*256**j,0));
  const wanted=+(resource.every((r,k)=>caller[k]!==0&&upper(c.stride===1?decode(caller[k]):caller[k])===upper(r))&&caller[length]===0);
  const expected=[],emit=(id,ga=0)=>{if(built.probed)expected.push([id,ga|0]);};
  const translate=(ga,explicit=false)=>{ga>>>=0;if(explicit)emit(1,ga);
   const direct=(ga-0x3ee000)>>>0;if(direct>=0x100000){emit(7,ga);if(!maps.has((ga&~4095)>>>0))emit(8,ga);}return physical(ga);};
  const read=(ga,width)=>{ga>>>=0;emit(width===1?2:3,ga);const wa=translate(ga);
   if(width===1)return u[wa];if((ga&4095)!==4095)return d.getUint16(wa,true);
   const end=translate((ga+1)>>>0,true);if(end===wa+1)return d.getUint16(wa,true);
   return u[translate(ga,true)]+u[translate((ga+1)>>>0,true)]*256;};
  const sw=translate(str,true);emit(4);emit(5);const nw=translate(name,true);
  const len=originalMode?d.getUint16(nw,true):read(name,2);assert(len<=256,'bounded original decoy');
  let modeled=1;
  for(let j=0;j<len;j++){
   let a=originalMode?u[sw+j*c.stride]:read((str+j*c.stride)>>>0,1);
   if(c.stride===1){emit(6,a);a=decode(a);}if(!a){modeled=0;break;}
   let r=originalMode?d.getUint16(nw+2+j*2,true):read((name+2+j*2)>>>0,2);
   if(upper(a)!==upper(r)){modeled=0;break;}
  }
  if(modeled)modeled=+(originalMode?u[sw+len*c.stride]===0:read((str+len*c.stride)>>>0,1)===0);
  if(!originalMode)assert.equal(modeled,wanted,'independent return and access models agree');
  const trace=[];let publicationEqual=true;
  event=(...a)=>{assert(trace.length<512,'finite observations');trace.push(a);
   publicationEqual&&=gs.every(([n,v],i)=>v.value===beforeG[i][1])&&Buffer.compare(Buffer.from(u.buffer),before)===0;};
  let actual,error;try{actual=e.match(str,off);}catch(err){error=String(err);}
  const memoryEqual=Buffer.compare(Buffer.from(u.buffer),before)===0,globalsEqual=gs.every(([n,v],i)=>v.value===beforeG[i][1]);
  const returnEqual=actual===wanted,orderEqual=JSON.stringify(trace)===JSON.stringify(expected);
  results.push({ix,pass:!error&&memoryEqual&&globalsEqual&&publicationEqual&&returnEqual&&orderEqual,memoryEqual,globalsEqual,publicationEqual,returnEqual,orderEqual,error,
   ...(!orderEqual?{trace,expected}: {})});
 }
 return {total:results.length,pass:results.filter(x=>x.pass).length,semanticFailures:results.filter(x=>!x.returnEqual).length,traps:results.filter(x=>x.error).length,
  orderFailures:results.filter(x=>!x.orderEqual).length,failures:results.filter(x=>!x.pass).slice(0,4),globalCount:gs.length};
}
function mutants(){const out=[];const add=(name,a,b,count=1)=>out.push({name,transform:s=>replace(s,a,b,count)});
 for(const i of [3,4,5]){const [a,b]=edits[i];add('raw-'+i,a,b,i===4?2:1);}
 add('raw-caller-char','(local.set $ch_a (call $gl8 (i32.add (local.get $str_ptr)','(local.set $ch_a (i32.load8_u (i32.add (local.get $str_wa)');
 add('raw-caller-end','(i32.eqz (call $gl8 (i32.add (local.get $str_ptr)','(i32.eqz (i32.load8_u (i32.add (local.get $str_wa)');
 add('initial-caller-translation','(local.set $str_wa (call $rsrc_initial_wa (local.get $str_ptr)))','(local.set $str_wa (i32.const 0))');
 add('initial-name-translation','(call $rsrc_initial_wa (local.tee $name_ga','(block (result i32) (local.tee $name_ga');
 add('wide-full-word','(call $gl8 (i32.add (local.get $str_ptr)','(call $gl16 (i32.add (local.get $str_ptr)',2);
 add('stride','(global.get $rsrc_name_char_stride)))))','(i32.const 1)))))',2);
 add('decode','(call $dpw_decode1252 (local.get $ch_a))','(local.get $ch_a)');
 add('fold-caller','(i32.sub (local.get $ch_a) (i32.const 0x20))','(local.get $ch_a)');
 add('fold-resource','(i32.sub (local.get $ch_r) (i32.const 0x20))','(local.get $ch_r)');
 add('short-circuit','(if (i32.eqz (local.get $ch_a)) (then (return (i32.const 0))))','(if (i32.eqz (local.get $ch_a)) (then (drop (call $system_filetime_read16 (local.get $name_ga))) (return (i32.const 0))))');
 add('terminator','(i32.mul (local.get $len) (global.get $rsrc_name_char_stride))','(i32.mul (i32.const 0) (global.get $rsrc_name_char_stride))');
 add('name-offset','(i32.const 2) (i32.mul (local.get $j)','(i32.const 3) (i32.mul (local.get $j)');
 add('return','(i32.ne (local.get $ch_a) (local.get $ch_r))','(i32.eq (local.get $ch_a) (local.get $ch_r))');
 add('publication','(local.set $j (i32.const 0))','(global.set $rsrc_name_char_stride (i32.const 1))\n    (local.set $j (i32.const 0))');
 add('memory-publication','(local.set $j (i32.const 0))','(i32.store8 (i32.const 0x700000) (i32.const 0x42))\n    (local.set $j (i32.const 0))');
 return out;
}
function main(){const cases=fixtures(),variants=[['fixed',build(null,false)],['fixed-probed',build(null,true)],['original',build(original,false)],['original-probed',build(original,true)]];
 const report={limits:{memory:8388608,maxResourceLength:256,maxObservations:512,miss:'quiet NULL sentinel seam',excluded:'fault filters, remapping, DIB lazy access, shared heap, rendering, x86, Windows parity'},variants:{},mutations:[]};
 const dir=process.env.RESOURCE_NAME_EVIDENCE;if(dir)fs.mkdirSync(dir,{recursive:true});
 function check(label,b,cs,opts){const r=run(b,cs,opts);console.error(label+': '+r.pass+'/'+r.total+' semanticFailures='+r.semanticFailures+' traps='+r.traps+' orderFailures='+r.orderFailures);return r;}
 for(const [label,b] of variants){const old=label.startsWith('original'),r=check(label,b,cases,{originalMode:old});report.variants[label]=r;
  assert(b.selected.includes('$rsrc_name_match')&&b.selected.includes('$gl16')&&b.selected.includes('$gl8'),
   'resource comparison and guest readers must be actual production bodies');
  r.closure={selected:b.selected,traps:b.traps};
  assert.equal(r.traps,0,JSON.stringify(r));assert.equal(r.orderFailures,0,JSON.stringify(r));if(old)assert(r.semanticFailures>0);else assert.equal(r.pass,cases.length,JSON.stringify(r));
  const controls=check(label+' controls',b,cases.filter(c=>c.control),{originalMode:old});assert.equal(controls.pass,controls.total,JSON.stringify(controls));report.variants[label].controls=controls;
  if(dir){fs.writeFileSync(path.join(dir,label+'.wat'),b.wat);fs.writeFileSync(path.join(dir,label+'.wasm'),b.bytes);}
 }
 const subset=cases.filter((c,i)=>i%5===0||c.resource.length===256||c.layout==='overlap'||c.layout.startsWith('null'));
 for(const m of mutants()){const b=build(m.transform,true),r=check('mutant '+m.name,b,subset);assert(r.pass<r.total,'undetected '+m.name);assert.equal(r.traps,0,'trapping mutant '+m.name);report.mutations.push({name:m.name,...r});
  if(dir){fs.writeFileSync(path.join(dir,'mutant-'+m.name+'.wat'),b.wat);fs.writeFileSync(path.join(dir,'mutant-'+m.name+'.wasm'),b.bytes);}}
 report.rawReadSemantics=[];
 for(const m of mutants().filter(m=>['raw-3','raw-5','raw-caller-char','raw-caller-end'].includes(m.name))){
  const b=build(m.transform,false),r=check('unprobed '+m.name,b,cases);assert(r.semanticFailures>0,'raw read must affect return: '+m.name);assert.equal(r.traps,0);
  report.rawReadSemantics.push({name:m.name,...r});if(dir){fs.writeFileSync(path.join(dir,'plain-'+m.name+'.wat'),b.wat);fs.writeFileSync(path.join(dir,'plain-'+m.name+'.wasm'),b.bytes);}}
 if(dir)fs.writeFileSync(path.join(dir,'test-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));return report;
}
if(require.main===module)main();
module.exports={build,run,fixtures,original,mutants,main};
