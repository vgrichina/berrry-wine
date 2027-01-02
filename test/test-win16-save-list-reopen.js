'use strict';
// Small authored NE: public KERNEL save/read imports and USER100/99 dialog APIs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {image}=require(root+'/test/test-win16-dlgdirlistcombobox.js');
const {bootRenderHarness}=require(root+'/test/render-helper.js');
function fixture(){
 const b=image(100),c=[],rels=[],emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);},ptr=o=>{emit(0x1e);push(o);},mem=o=>{emit(0xff,0x36);word(o);},store=o=>{emit(0xa3);word(o);};
 const api=n=>{emit(0x9a);rels.push([0x800+c.length,n]);word(0xffff);word(0);};
 // Actual same-scope create/write/close, then existence/read/close at entry 900.
 ptr(0x900);ptr(0xa00);push(0x1040);api(74);store(0x8c0);
 mem(0x8c0);ptr(0xb00);push(16);api(86);store(0x8c2);
 mem(0x8c0);api(81);store(0x8c4);
 emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 while(c.length<0x100)emit(0x90);
 ptr(0x940);ptr(0xa00);push(0x4040);api(74);store(0x8c6);
 ptr(0x940);ptr(0xa00);push(0x2840);api(74);store(0x8c8);
 mem(0x8c8);ptr(0xb20);push(16);api(82);store(0x8ca);
 mem(0x8c8);api(81);store(0x8cc);
 emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 while(c.length<0x200)emit(0x90);
 // DOS current-directory service must observe the same directory as USER.
 emit(0xb8);word(0x3b00);emit(0xba);word(0x980);emit(0xcd,0x21);store(0x8ce);
 emit(0x9c,0x58);store(0x8d0);
 emit(0xc7,6);word(0xf0);word(0x600d);emit(0xeb,0xfe);
 b.set(c,0xa00);let n=b.readUInt16LE(0x1200);for(const [at,ord]of rels){const p=0x1202+n++*8;b.set([3,1,at&255,at>>>8,2,0,ord&255,ord>>>8],p);}b.writeUInt16LE(n,0x1200);return b;
}
(async()=>{
const wasm=fs.readFileSync(process.env.WINE_TEST_WASM||root+'/build/wine-assembly.wasm'),events=[];
const h=await bootRenderHarness({prebuiltModule:new WebAssembly.Module(wasm),fonts:'none',beforeInstantiate(ctx){const v=ctx.vfs;for(const name of ['createFileResult','writeFile','readFile','closeHandle','setCurrentDirectory','findFirstFile']){const f=v[name];v[name]=function(...args){const before=this.cwd,r=f.apply(this,args);events.push({name,args:args.map(a=>typeof a==='string'||typeof a==='number'?a:'bytes'),cwd:before,after:this.cwd,result:typeof r==='number'||typeof r==='boolean'?r:r&&typeof r==='object'?{handle:r.handle,error:r.error}:null});return r;};}}});
const {exports:e,memory,hostCtx:{vfs:v}}=h,b=fixture();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
const code=e.win16_seg_base_of(1),data=e.win16_seg_base_of(3),cs=e.win16_sreg(1),ds=e.win16_sreg(3),sp=e.get_esp();
const bytes=(o,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(data+o+i))),get=o=>bytes(o,2).readUInt16LE(),put=(o,n)=>{e.guest_write8(data+o,n&255);e.guest_write8(data+o+1,n>>>8&255);},write=(o,s)=>{for(let i=0;i<=s.length;i++)e.guest_write8(data+o+i,i<s.length?s.charCodeAt(i):0);},read=p=>{let s='';for(let i=0;i<260;i++){const c=e.guest_read8(p+i);if(!c)return s;s+=String.fromCharCode(c);}throw Error('unterminated');};
const until=off=>{for(let i=0;i<12&&get(off)!==0x600d;i++)e.run(2000);assert.equal(get(off),0x600d);};until(0xf2);
const resume=off=>{put(0xf0,0);e.win16_set_sreg(1,cs);e.win16_set_sreg(3,ds);e.set_esp(sp);e.set_eip(code+off);e.clear_yield();until(0xf0);assert.equal(e.get_esp(),sp,'Pascal stack restored');};
const roots=[];for(let s=e.wnd_next_child_slot(0,0);s>=0;s=e.wnd_next_child_slot(0,s+1))roots.push(e.wnd_slot_hwnd(s));
const parent=roots.find(p=>e.wnd_next_child_slot(p,0)>=0),children=[];for(let s=e.wnd_next_child_slot(parent,0);s>=0;s=e.wnd_next_child_slot(parent,s+1))children.push(e.wnd_slot_hwnd(s));
const list=children.find(p=>e.ctrl_get_id(p)===202),label=children.find(p=>e.ctrl_get_id(p)===201),out=e.guest_alloc(300),msg=(hw,m,w=0,l=0)=>e.send_message(hw,m,w,l);
const initialHandles=[...v.handles].filter(([,h])=>!h.closed).map(([k])=>k);
v.createDirectory('C:\\CITY');v.setCurrentDirectory('C:\\');write(0x900,'C:\\CITY\\RIVER.CTY');write(0x940,'RIVER.CTY');write(0xb00,'AUTHORED-CITY-01');resume(0x800);
assert.notEqual(get(0x8c0),0xffff);assert.equal(get(0x8c2),16);assert.equal(get(0x8c4),0);assert.equal(Buffer.from(v.files.get('c:\\city\\river.cty').data).toString(),'AUTHORED-CITY-01');
write(0x600,'C:\\CITY\\*.CTY');put(0x80,get(0x20));put(0x82,0x600);put(0x84,ds);put(0x86,202);put(0x88,201);put(0x8a,0x4010);resume(0x400);
const rows=Array.from({length:msg(list,0x18b)},(_,i)=>{msg(list,0x189,i,out);return read(out);});assert(rows.includes('RIVER.CTY'));
// Typed ordinary filename, independently of selection.
resume(0x900);assert.equal(get(0x8c6),1,'typed listed file exists');assert.equal(get(0x8ca),16,'typed reopen reads saved bytes');assert.equal(bytes(0xb20,16).toString(),'AUTHORED-CITY-01');
msg(list,0x186,rows.indexOf('RIVER.CTY'));put(0x82,0x940);put(0x86,202);resume(0x600);assert.equal(read(data+0x940),'RIVER.CTY');resume(0x900);
msg(label,0xd,300,out);const report={moduleSHA256:require('node:crypto').createHash('sha256').update(wasm).digest('hex'),rows,cwd:v.cwd,label:read(out),pathSpec:read(data+0x600),exists:get(0x8c6),open:get(0x8c8),read:get(0x8ca),bytes:bytes(0xb20,16).toString(),events};if(process.env.WINE_TEST_EVIDENCE)fs.writeFileSync(process.env.WINE_TEST_EVIDENCE,JSON.stringify(report,null,2)+'\n');
assert.equal(get(0x8c6),1,'listed file must exist through public bare-name OpenFile');assert.notEqual(get(0x8c8),0xffff,'listed file must reopen');assert.equal(get(0x8ca),16);assert.equal(report.bytes,'AUTHORED-CITY-01');assert.equal(report.pathSpec,'*.CTY');assert.match(report.cwd,/^c:\\city\\?$/i);assert.match(report.label,/^c:\\city\\?$/i);
// Invalid directory is atomic; valid empty listings still change the cwd.
function directory(spec,{id=202,sid=201,ok=1}={}){write(0x600,spec);put(0x82,0x600);put(0x84,ds);put(0x86,id);put(0x88,sid);put(0x8a,0x4010);resume(0x400);assert.equal(get(0x140),ok);}
const cwd=v.cwd,selection=msg(list,0x188),count=msg(list,0x18b);directory('C:\\MISSING\\*.CTY',{ok:0});assert.equal(v.cwd,cwd);assert.equal(read(data+0x600),'C:\\MISSING\\*.CTY');assert.equal(msg(list,0x188),selection);assert.equal(msg(list,0x18b),count);
v.createDirectory('C:\\EMPTY');directory('C:\\EMPTY\\*.CTY');assert.equal(msg(list,0x18b),1,'drive row remains in empty directory');assert.equal(read(data+0x600),'*.CTY');assert.equal(v.getCurrentDirectory(),'c:\\empty');
directory('C:\\CITY\\*.CTY',{id:0,sid:0});assert.equal(v.getCurrentDirectory(),'c:\\city');assert.equal(msg(list,0x18b),1,'zero list ID preserves contents');
write(0x980,'..');resume(0xa00);assert.equal(get(0x8ce),0);assert.equal(get(0x8d0)&1,0);assert.equal(v.getCurrentDirectory(),'c:\\');
directory('CITY\\*.CTY');resume(0x900);assert.equal(get(0x8ca),16);assert.equal(bytes(0xb20,16).toString(),'AUTHORED-CITY-01');assert.equal(v.findHandles.size,0,'all dialog search handles closed');assert.deepEqual([...v.handles].filter(([,h])=>!h.closed).map(([k])=>k),initialHandles,'all save/open handles closed');
console.log('PASS authored Win16 save -> typed/list-selected reopen -> exact bytes; DOS cwd, relative/empty/invalid directory, zero IDs and closed handles');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
