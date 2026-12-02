'use strict';
const assert=require('node:assert/strict');
const {compileSrcWasm}=require('./compile-src');
const {createHostImports}=require('../lib/host-imports');
// Microsoft FLOAT.H constants, not raw x87 encodings. Win98/x86 has no DN
// flush control or SSE word. Test through loader/IAT and executed x86 CALL.
// https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/control87-controlfp-control87-2
const api=require('../src/api_table.json').find(x=>x.name==='_control87');
assert(api&&api.nargs===2&&api.convention==='cdecl','_control87 registration');
const extra=`
(func (export "test_seed") (param $cw i32) (param $sw i32)
 (global.set $fpu_cw (local.get $cw)) (global.set $fpu_sw (local.get $sw))
 (global.set $fpu_top (i32.const 3)) (global.set $fpu_tag (i32.const 255))
 (global.set $fpu_raw_tag (i32.const 255)))
(func (export "test_phys") (param $i i32) (param $v f64)
 (call $fpu_set_phys (local.get $i) (local.get $v)))
(func (export "test_cw") (result i32) (global.get $fpu_cw))
(func (export "test_raw") (result i32) (global.get $fpu_raw_tag))
(func (export "test_bank") (result i32) (global.get $fpu_base))
`;
function makePe() {
 const b=Buffer.alloc(0x600),pe=0x80,opt=pe+24,section=opt+0xe0;
 const u16=(p,v)=>b.writeUInt16LE(v,p),u32=(p,v)=>b.writeUInt32LE(v,p);
 u16(0,0x5a4d);u32(0x3c,pe);u32(pe,0x4550);u16(pe+4,0x14c);u16(pe+6,1);
 u16(pe+20,0xe0);u16(pe+22,0x10f);u16(opt,0x10b);u32(opt+4,0x400);
 u32(opt+16,0x1000);u32(opt+20,0x1000);u32(opt+28,0x400000);
 u32(opt+32,0x1000);u32(opt+36,0x200);u32(opt+56,0x2000);u32(opt+60,0x200);u32(opt+92,16);
 u32(opt+104,0x1100);u32(opt+108,40);b.write('.text\0\0\0',section,'ascii');
 u32(section+8,0x400);u32(section+12,0x1000);u32(section+16,0x400);
 u32(section+20,0x200);u32(section+36,0xe0000060);
 const invoke=[0xff,0x74,0x24,0x08,0xff,0x74,0x24,0x08,0xff,0x15,0x40,0x11,0x40,0]; // push mask; push new; CALL [IAT]
 b.set([...invoke,0x8d,0x64,0x24,0x08,0xc3],0x200); // LEA esp,[esp+8]; RET
 // FLDCW [input]; CALL [IAT]; FNSTCW [output]; RET
 b.set([0xd9,0x2d,0x00,0x13,0x40,0,...invoke,0xd9,0x3d,0x04,0x13,0x40,0,0x8d,0x64,0x24,0x08,0xc3],0x220);
 // FLD qword [input]; FISTP dword [output]; RET
 b.set([0xdd,0x05,0x10,0x13,0x40,0,0xdb,0x1d,0x18,0x13,0x40,0,0xc3],0x240);
 u32(0x300,0x1130);u32(0x30c,0x1180);u32(0x310,0x1140);
 u32(0x330,0x1190);u32(0x340,0x1190);
 b.write('MSVCRT.dll\0',0x380,'ascii');b.write('_control87\0',0x392,'ascii');return b;
}

// Independent literal tables cover every valid PC/RC/IC and exception value.
const exceptions=[[1,16],[2,0x80000],[4,8],[8,4],[16,2],[32,1]];
const precision=[[0,0x20000],[0x200,0x10000],[0x300,0]];
const rounding=[[0,0],[0x400,0x100],[0x800,0x200],[0xc00,0x300]];
function abstract(cw){return exceptions.reduce((a,[raw,crt])=>a|((cw&raw)?crt:0),0)
 | (precision.find(([raw])=>raw===(cw&0x300))?.[1]||0)
 | rounding.find(([raw])=>raw===(cw&0xc00))[1] | ((cw&0x1000)?0x40000:0);}
function expected(cw,value,mask){
 const merged=(abstract(cw)&~mask)|(value&mask);let out=cw;
 for(const [raw,crt] of exceptions)if(mask&crt)out=(out&~raw)|((merged&crt)?raw:0);
 if(mask&0x300)out=(out&~0xc00)|rounding.find(([,crt])=>crt===(merged&0x300))[0];
 if(mask&0x30000)out=(out&~0x300)|(precision.find(([,crt])=>crt===(merged&0x30000))?.[0]??0x300);
 if(mask&0x40000)out=(out&~0x1000)|((merged&0x40000)?0x1000:0);
 return out;
}
async function main(){
 const binary=compileSrcWasm((file,s)=>file==='13-exports.wat'?s+extra:s);
 const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={exports:null,getMemory:()=>memory.buffer},{host}=createHostImports(ctx);
 Object.assign(host,{memory,log:()=>{},log_i32:()=>{},exit:()=>{},crash_unimplemented:()=>{throw Error('unexpected unimplemented API');}});
 const module_=await WebAssembly.compile(binary),e=(await WebAssembly.instantiate(module_,{host})).exports;ctx.exports=e;
 const sibling=(await WebAssembly.instantiate(module_,{host})).exports;sibling.init_thread(1,0x400000,0,0,0,0,0);
 const mem=new Uint8Array(memory.buffer),pe=makePe();mem.set(pe,e.get_staging());assert.equal(e.load_pe(pe.length)>>>0,0x401000);
 const thunk=e.guest_read32(0x401140)>>>0;assert(thunk>=(e.get_thunk_base()>>>0)&&thunk<(e.get_thunk_base()>>>0)+0x40000,'public IAT resolved');
 for(let i=0;i<8;i++){e.test_phys(i,i%2?-1.5:19.25);sibling.test_phys(i,100+i);}
 const bank=x=>Buffer.from(mem.slice(x.test_bank(),x.test_bank()+128));
 const env=x=>[x.get_fpu_sw(),x.get_fpu_top(),x.get_fpu_tags(),x.test_raw()];
 sibling.test_seed(0x147f,0xc5ff);const siblingEnv=env(sibling),siblingBank=bank(sibling),payload=bank(e);
 const stack=0x700000,regs=['ecx','edx','ebx','ebp','esi','edi'];let calls=0;
 function call(cw,value,mask,hardware=false){
  const sw=calls%2?0xc5ff:0x4500;e.test_seed(cw,sw);const prior=env(e),lazy=[e.get_flag_op(),e.get_flag_a(),e.get_flag_b(),e.get_flag_res(),e.get_flag_sign_shift()];
  regs.forEach((r,i)=>e['set_'+r](0x12345000+i*0x101));const gprs=regs.map(r=>e['get_'+r]());
  e.guest_write32(stack,0);e.guest_write32(stack+4,value);e.guest_write32(stack+8,mask);e.guest_write32(stack+12,0xdeadbeef);
  e.guest_write32(0x401300,cw);if(hardware)e.test_seed(0x37f,sw);
  e.set_esp(stack);e.set_eip(hardware?0x401020:0x401000);e.run(10000);
  const want=expected(cw,value,mask);
  assert.equal(e.get_eip(),0,'x86 return');assert.equal(e.get_esp(),stack+4,'cdecl ESP leaves arguments');
  assert.equal(e.test_cw(),want,'hardware CW '+JSON.stringify({cw,value,mask,calls,eax:e.get_eax()}));assert.equal(e.get_eax(),abstract(want),'returns updated abstract CW');
  if(hardware)assert.equal(e.guest_read32(0x401304)&0xffff,want,'executed FNSTCW');
  assert.deepEqual(env(e),prior,'SW/TOP/tags preserved');assert.deepEqual(bank(e),payload,'physical payload preserved');
  assert.deepEqual(regs.map(r=>e['get_'+r]()),gprs,'other GPRs preserved');
  assert.deepEqual([e.get_flag_op(),e.get_flag_a(),e.get_flag_b(),e.get_flag_res(),e.get_flag_sign_shift()],lazy,'lazy flags preserved');
  assert.equal(e.guest_read32(stack+4)>>>0,value>>>0);assert.equal(e.guest_read32(stack+8)>>>0,mask>>>0);assert.equal(e.guest_read32(stack+12)>>>0,0xdeadbeef);
  assert.equal(sibling.test_cw(),0x147f,'sibling CW');assert.deepEqual(env(sibling),siblingEnv);assert.deepEqual(bank(sibling),siblingBank);calls++;
 }
 const masks=[0,0xfffff,0x8001f,...exceptions.map(([,crt])=>crt),0x300,0x30000,0x40000,0x100,0x200,0x10000,0x20000,0xfff0fce0];
 for(let em=0;em<64;em++)for(const [pc] of precision)for(const [rc] of rounding)for(const ic of [0,0x1000]){
  const cw=0xa040|em|pc|rc|ic;
  for(const mask of masks)for(const value of [0,0x9001f])call(cw,value,mask);
 }
 // Original War3Demo startup arguments: CRT default 027F -> 027F,
 // abstract 9001F (all exceptions masked, nearest, 53-bit precision).
 call(0x027f,0x9001f,0xfffff,true);assert.equal(e.get_eax(),0x9001f);assert.equal(e.test_cw(),0x027f);
 // Query must not normalize reserved raw bits or precision encoding.
 call(0xffff,0xffffffff,0);call(0x017f,0,0);
 // A real x87 FLDCW -> API -> FNSTCW round trip for all control domains.
 for(const [pc] of precision)for(const [rc] of rounding)call(0x37f,0x8001f|abstract(pc|rc|0x1000),0xfffff,true);
 // Rounding is consumed by actual executed x87 FISTP, not merely a CW getter.
 for(const [mode,positive,negative] of [[0,2,-2],[0x100,1,-2],[0x200,2,-1],[0x300,1,-1]]){
  call(0x37f,mode,0x300,true);
  for(const [value,want] of [[1.5,positive],[-1.5,negative]]){
   e.guest_write32(0x401310,0); // double low half
   e.guest_write32(0x401314,value>0?0x3ff80000:0xbff80000);
   e.guest_write32(stack,0);e.set_esp(stack);e.set_eip(0x401040);e.run(10000);
   assert.equal(e.guest_read32(0x401318)|0,want,'FISTP obeys _control87 RC');
  }
  // Restore fixture physical data after the intentional x87 push/pop.
  for(let i=0;i<8;i++)e.test_phys(i,i%2?-1.5:19.25);
 }
 console.log('PASS _control87: '+calls+' public PE/IAT/x86 calls; all abstract EM/PC/RC/IC mappings, partial masks, query, preservation, cdecl return, sibling state, FLDCW/FNSTCW/FISTP and Warcraft arguments');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
