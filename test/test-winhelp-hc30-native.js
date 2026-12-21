#!/usr/bin/env node
'use strict';
// Authored HC30 data through real VFS, public guest WinHelpA/W and actual WAT.
// Candidate compilation stays in RAM; no proprietary fixture or offline parser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {compileSrcWasm} = require('./compile-src');
const {buildPe, X86, checkRestored} = require('./test-edit-winhelp-callback-native');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {VirtualFS} = require('../lib/filesystem');
const {createHostImports} = require('../lib/host-imports');
const B=0x400000, D=B+0x5000, SNAP=D+0x100, CANARY=0x51ac0ffe;
function document({flags=10, padding=2400, bad=null, minor=15, phrase=null, topics=1, contentsIndex=0}={}) {
  const before31=minor<16;
  const literalLz=b=>Buffer.concat(Array.from({length:Math.ceil(b.length/8)},(_,i)=>Buffer.concat([Buffer.from([0]),b.subarray(i*8,i*8+8)])));
  const text=Buffer.from('Authored HC30 '+ 'x'.repeat(padding)+'\0');
  // HC30 compressed long followed by paragraph's four fixed bytes, flags,
  // font command and terminal character command, each paired with a string.
  let ld1=Buffer.from([0x00,0x80, 0,0x80,0,0, 0,0, 0x80,0,0, 0xff]);
  const raw=Buffer.concat([Buffer.from([0]),text]);
  ld1.writeUInt16LE(0x8000+raw.length*2);
  if(!before31){const length=Buffer.alloc(2);length.writeUInt16LE(raw.length*2|1);ld1=Buffer.concat([ld1.subarray(0,2),length,ld1.subarray(2)]);}
  const encoded=phrase?Buffer.from([0,1,0,0]):raw;
  const sizes=Array.from({length:topics},()=>[before31?33:49,21+ld1.length+encoded.length]).flat();
  if(before31)sizes.push(33);
  const compressed=!before31&&(flags===4||flags===8), physical=before31||flags===8?2048:4096;
  const logical=compressed?Math.floor((physical-12)*8/9):physical-12;
  const pos=o=>Math.floor(o/logical)*(before31?physical:16384)+12+o%logical;
  let cursorOffset=0;
  const offsets=sizes.map(size=>{const offset=cursorOffset;cursorOffset+=size;return offset;}), positions=offsets.map(pos);
  const links=Buffer.alloc(sizes.reduce((a,b)=>a+b));
  for(let i=0;i<sizes.length;i++) {
    const o=offsets[i],display=i%2===1; links.writeUInt32LE(sizes[i],o);
    links.writeUInt32LE(display?raw.length:0,o+4);
    links.writeUInt32LE(before31?(i?positions[i]-positions[i-1]:0):(i?positions[i-1]:0xffffffff),o+8);
    links.writeUInt32LE(before31?(i+1===sizes.length?sizes[i]:positions[i+1]-positions[i]):(i+1===sizes.length?0xffffffff:positions[i+1]),o+12);
    links.writeUInt32LE(display?21+ld1.length:sizes[i],o+16);links[o+20]=display?(before31?1:0x20):2;
    if(display){ld1.copy(links,o+21);encoded.copy(links,o+21+ld1.length);}
  }
  if(bad==='back')links.writeUInt32LE(32,33+8);
  if(bad==='format')links[33+21+8]=0xfe;
  if(bad==='type')links[33+20]=0x7f;
  if(bad==='forward')links.writeUInt32LE(1,33+12);
  if(bad==='early-end')links.writeUInt32LE(0,33+12);
  if(bad==='sentinel-next')links.writeUInt32LE(1,offsets.at(-1)+12);
  const parts=[];for(let i=0;i<links.length;i+=logical){const payload=links.subarray(i,i+logical);parts.push(Buffer.alloc(12),compressed?literalLz(payload):payload);}
  const topic=Buffer.concat(parts), system=Buffer.alloc(before31?13:26);
  system.writeUInt16LE(0x36c);system.writeUInt16LE(minor,2);system.writeUInt16LE(1,4);system.writeUInt16LE(flags,10);
  if(!before31){system.writeUInt16LE(1,12);system.writeUInt16LE(2,14);system.writeUInt16LE(3,18);system.writeUInt16LE(4,20);}
  const titles=Buffer.alloc(before31?38:38+2048);titles.writeUInt16LE(0x293b);titles.writeUInt16LE(2,2);titles.writeUInt16LE(2048,4);titles.write('Lz',6);
  titles.fill(0xff,22,30);
  if(!before31){titles.writeUInt16LE(0,22);titles.writeUInt16LE(0,24);titles.writeUInt16LE(1,30);titles.writeUInt16LE(1,32);titles.writeUInt32LE(1,34);titles.writeUInt16LE(1,40);titles.fill(0xff,42,46);titles.writeUInt16LE(2048-13,38);}
  if(bad==='tree')titles.writeUInt32LE(1,34);
  if(bad==='tree-page')titles.writeUInt16LE(0,4);
  if(bad==='tree-root')titles.writeUInt16LE(0,26);
  const map=Buffer.alloc((17+topics)*4);map.writeUInt32LE(positions[contentsIndex*2]);
  for(let i=0;i<topics;i++)map.writeUInt32LE(bad==='identity'?13:positions[i*2],64+i*4);
  map.writeUInt32LE(before31?positions.at(-1):0,64+topics*4);
  if(bad==='sentinel-map')map.writeUInt32LE(positions.at(-1)-1,64+topics*4);
  if(bad==='reserved')map.writeUInt32LE(12,4);
  if(bad==='contents'||bad==='identity')map.writeUInt32LE(13);
  const font=Buffer.alloc(51);font.writeUInt16LE(1);font.writeUInt16LE(1,2);font.writeUInt16LE(8,4);font.writeUInt16LE(40,6);font.write('Arial',8);font[41]=24;font[42]=2;font.fill(255,48,51);
  const files=new Map([['|FONT',font],['|SYSTEM',system],['|TOPIC',topic],['|TTLBTREE',titles],['|TOMAP',map]]);
  if(phrase){const image=text.subarray(0,text.length-1),header=Buffer.alloc(phrase==='hc30'?4:phrase==='mvb'?40:8);if(phrase==='mvb'){header.writeUInt16LE(0x800);header.writeUInt16LE(1,2);header.writeUInt16LE(0x100,4);header.writeUInt32LE(image.length,6);}else{header.writeUInt16LE(1);header.writeUInt16LE(0x100,2);if(phrase!=='hc30')header.writeUInt32LE(image.length,4);}const offsets=Buffer.alloc(4);offsets.writeUInt16LE(4);offsets.writeUInt16LE(4+image.length,2);files.set('|Phrases',Buffer.concat([header,offsets,phrase==='hc30'?image:literalLz(image)]));}
  const names=[...files.keys()].sort(), directory=Buffer.alloc(38+1024);
  directory.writeUInt16LE(0x293b);directory.writeUInt16LE(0x402,2);directory.writeUInt16LE(1024,4);directory.write('z4',6);
  directory.writeUInt16LE(0xffff,26);directory.writeUInt16LE(0xffff,28);directory.writeUInt16LE(1,30);directory.writeUInt16LE(1,32);directory.writeUInt32LE(names.length,34);
  directory.writeUInt16LE(names.length,40);directory.writeUInt16LE(0xffff,42);directory.writeUInt16LE(0xffff,44);
  let length=16+9+directory.length, cursor=46;const stored=[];
  for(const name of names){const bytes=files.get(name), header=Buffer.alloc(9);header.writeUInt32LE(bytes.length+9);header.writeUInt32LE(bytes.length,4);stored.push(header,bytes);cursor+=directory.write(name+'\0',cursor);directory.writeUInt32LE(length,cursor);cursor+=4;length+=header.length+bytes.length;}
  directory.writeUInt16LE(directory.length-cursor,38);
  const header=Buffer.alloc(25);header.writeUInt32LE(0x35f3f);header.writeUInt32LE(16,4);header.writeUInt32LE(0xffffffff,8);header.writeUInt32LE(length,12);header.writeUInt32LE(directory.length+9,16);header.writeUInt32LE(directory.length,20);header[24]=4;
  return {bytes:Buffer.concat([header,directory,...stored]),raw,positions,ld1};
}
async function fixture(wasm, help, wide=false, commands=null, {files=[]}={}) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(), name='c:\\hc30.hlp';
  vfs.files.set(name,{data:new Uint8Array(help),attrs:32,name});
  for(const [path,bytes] of files)vfs.files.set(path,{data:new Uint8Array(bytes),attrs:32,name:path});
  const ctx={exports:null,vfs,getMemory:()=>memory.buffer};const host=createHostImports(ctx).host;
  const windows=[];
  for(const name of ['create_window','destroy_window','move_window']){
    const original=host[name];
    host[name]=(...args)=>{windows.push({name,args:[...args]});return original(...args);};
  }
  Object.assign(host,{memory,log(){},log_i32(){},exit(){},exit_thread(){},wait_multiple(){return 0;}});
  const {instance}=await WebAssembly.instantiate(wasm,{host});const e=ctx.exports=instance.exports;
  const api=wide?'WinHelpW':'WinHelpA';
  const calls=commands||[[3,0,0x5151],[1,0x7fffffff,0x5151],[0x7777,0,0x5151],[2,0,0x6161],[2,0,0x5151]];
  const d32=v=>[v&255,v>>>8&255,v>>>16&255,v>>>24];
  const pe=buildPe({imageBase:B,entryRva:0x2000,codeRva:0x2000,
    imports:[['user32.dll',[api,'SendMessageA']]],extra:[[0x1800,Buffer.from(name+'\0',wide?'utf16le':'latin1')]],code(iat){
      const a=new X86();
      calls.forEach(([command,data,owner,path],i)=>{
        if(i)a.label('wait'+i).emit(0x81,0x3d,d32(D+12),d32(i)).branch([0x0f,0x85],'wait'+i);
        a.push(CANARY).seed(0x11000000+i*0x01000000).snapshot(SNAP+i*64);
        // A click uses the actual published HWND and a caller-selected point.
        // Both WinHelp and navigation cross guest stdcall handlers.
        if(['click','scroll','close','escape'].includes(command)){
          if(command==='click')a.emit(0xff,0x35,d32(D+20));else a.push(0);
          a.push(command==='scroll'?data:command==='escape'?27:0)
            .push(command==='scroll'?0x115:command==='close'?0x10:command==='escape'?0x100:0x201)
            .emit(0xff,0x35,d32(D+16)).api(iat,'SendMessageA');
        }
        else a.push(data).push(command).push(path===undefined?(i?0:B+0x1800):path).push(owner).api(iat,api);
        a.snapshot(SNAP+i*64+32).store(0,D).emit(0x58).store(0,D+4).set(D+8,i+1);
      });
      return a.emit(0xeb,0xfe).finish();
    }}).img;
  const mem=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),get=a=>dv.getUint32(e.guest_to_wasm(a),true);
  mem.set(pe,e.get_staging());checkLoadPeEntry(e.load_pe(pe.length));
  for(let i=0;i<16&&!get(D+8)&&!e.get_yield_reason();i++)e.run(1000);
  assert.equal(get(D+8),1,'public API returns');assert.equal(get(D+4),CANARY,'stack canary');
  checkRestored(get,SNAP,0x11000000,get(D));
  let stage=0;
  const next=()=>{
    stage++;dv.setUint32(e.guest_to_wasm(D+12),stage,true);
    for(let i=0;i<16&&get(D+8)!==stage+1&&!e.get_yield_reason();i++)e.run(1000);
    assert.equal(get(D+8),stage+1);assert.equal(get(D+4),CANARY);
    checkRestored(get,SNAP+stage*64,0x11000000+stage*0x01000000,get(D));
    return get(D);
  };
  return {e,mem,dv,get,result:get(D),vfs,next,windows};
}

// Independently authored HC30 wire expectations: HELPDECO helpfile.txt,
// |Phrases, TOPICLINK and WALKING TOPICS. Physical blocks are 2048 bytes;
// links are relative physical positions and phrase offsets include the table.
// A two-byte phrase code is ((first-1)*256+second): index=code>>1, odd adds SP.
// This differs from the old phrase-neighbor case: two DIFFERENT topic bodies,
// a high phrase index, and a type-2 header straddling a physical block header.
function phraseDocument(bad=null,literal=false,third=false,{contentsIndex=0,keywords=false,hotspot=null,hashes=false}={}) {
  const base=document({padding:0}).bytes, files=new Map();
  const directory=base.readUInt32LE(4)+9;let cursor=directory+46;
  for(let i=0;i<base.readUInt16LE(directory+40);i++){
    const end=base.indexOf(0,cursor),name=base.toString('latin1',cursor,end);
    const off=base.readUInt32LE(end+1),len=base.readUInt32LE(off+4);
    files.set(name,Buffer.from(base.subarray(off+9,off+9+len)));cursor=end+5;
  }
  const phrases=Array.from({length:130},(_,i)=>i===0?'Alpha':i===129?'Omega':`unused${i}`);
  const raw=[Buffer.from('\0Alpha '+'x'.repeat(1958)+'\0'),Buffer.from('\0Omega '+'y'.repeat(2400)+'\xe9\0','latin1')];
  const encoded=[Buffer.concat([Buffer.from([0,1,1]),Buffer.from('x'.repeat(1958)+'\0')]),
    Buffer.concat([Buffer.from([0,2,3]),Buffer.from('y'.repeat(2400)+'\xe9\0','latin1')])];
  if(literal){
    raw[1]=Buffer.from('\0\x01\x02Literal Omega '+'y'.repeat(2400)+'\xe9\0','latin1');
    encoded[1]=Buffer.from(raw[1]); // Equal stored/expanded length stays literal, even with phrases.
  }
  if(third){
    raw.push(Buffer.from('\0Third valid topic '+'z'.repeat(2400)+'\0'));
    encoded.push(Buffer.from(raw[2]));
  }
  if(hotspot){raw[0]=Buffer.from('\0\0Cross-document target\0\0');encoded[0]=Buffer.from(raw[0]);}
  const formats=raw.map(bytes=>{
    const f=Buffer.from([0,0x80,0,0x80,0,0,0,0,0x80,0,0,0xff]);
    f.writeUInt16LE(0x8000+bytes.length*2);return f;
  });
  if(hotspot)formats[0]=Buffer.concat([formats[0].subarray(0,8),Buffer.from([0x80,0,0]),hotspot,Buffer.from([0x89,0xff])]);
  const records=[];
  for(let i=0;i<raw.length;i++){
    const h=Buffer.alloc(33);h.writeUInt32LE(33);h.writeUInt32LE(33,16);h[20]=2;records.push(h);
    const r=Buffer.alloc(21+formats[i].length+encoded[i].length);
    r.writeUInt32LE(r.length);r.writeUInt32LE(raw[i].length,4);r.writeUInt32LE(21+formats[i].length,16);r[20]=1;
    formats[i].copy(r,21);encoded[i].copy(r,21+formats[i].length);records.push(r);
  }
  const end=Buffer.alloc(33);end.writeUInt32LE(33);end.writeUInt32LE(33,16);end[20]=2;records.push(end);
  let at=0;const positions=records.map(r=>{const p=Math.floor(at/2036)*2048+12+at%2036;at+=r.length;return p;});
  if(!hotspot)assert.equal(positions[2],2040,'authored second header crosses the block boundary');
  records.forEach((r,i)=>{r.writeUInt32LE(i?positions[i]-positions[i-1]:0,8);
    r.writeUInt32LE(i+1<records.length?positions[i+1]-positions[i]:33,12);});
  const ph=Buffer.alloc(4+(phrases.length+1)*2);ph.writeUInt16LE(phrases.length);ph.writeUInt16LE(0x100,2);
  let offset=(phrases.length+1)*2;
  phrases.forEach((s,i)=>{ph.writeUInt16LE(offset,4+i*2);offset+=s.length;});ph.writeUInt16LE(offset,4+phrases.length*2);
  const map=Buffer.alloc((17+raw.length)*4);map.writeUInt32LE(positions[contentsIndex*2]);
  positions.filter((_,i)=>i%2===0).forEach((p,i)=>map.writeUInt32LE(p,64+i*4));
  const contexts=Buffer.alloc(2+raw.length*8);contexts.writeUInt16LE(raw.length);
  raw.forEach((_,i)=>{contexts.writeUInt32LE((i+1)*100,2+i*8);contexts.writeUInt32LE(positions[i*2],6+i*8);});
  if(bad==='offset-base')ph.writeUInt16LE(0,4);
  if(bad==='offset-end')ph.writeUInt16LE(offset+1,4+phrases.length*2);
  if(bad==='phrase-index'){records[3][34]=15;records[3][35]=255;}
  if(bad==='truncated-code')records[3][records[3].length-1]=1;
  if(bad==='expanded-length')records[3].writeUInt32LE(raw[1].length-1,4);
  if(bad==='header-identity')map.writeUInt32LE(positions[2]+1,68);
  if(bad==='backlink')records[2].writeUInt32LE(1,8);
  if(bad==='forward')records[1].writeUInt32LE(1,12);
  if(bad==='format')records[3][29]=0xfe;
  const flat=Buffer.concat(records),blocks=[];
  for(let i=0;i<flat.length;i+=2036)blocks.push(Buffer.alloc(12),flat.subarray(i,i+2036));
  files.set('|TOPIC',Buffer.concat(blocks));files.set('|TOMAP',map);files.set('|CTXOMAP',contexts);
  files.set('|Phrases',Buffer.concat([ph,Buffer.from(phrases.join(''))]));
  if(hashes){
    const tree=Buffer.alloc(38+512);tree.writeUInt16LE(0x293b);tree.writeUInt16LE(2,2);
    tree.writeUInt16LE(512,4);tree.write('L4',6);tree.writeUInt16LE(0xffff,28);
    tree.writeUInt16LE(1,30);tree.writeUInt16LE(1,32);tree.writeUInt32LE(raw.length,34);
    tree.writeUInt16LE(raw.length,40);tree.fill(0xff,42,46);
    raw.forEach((_,i)=>{tree.writeUInt32LE((i+1)*100,46+i*8);tree.writeUInt32LE(positions[i*2],50+i*8);});
    tree.writeUInt16LE(512-8-raw.length*8,38);files.set('|CONTEXT',tree);
  }
  if(keywords){
    // Ordinary single-leaf z24 keyword tree: sorted strings, posting count,
    // byte offset into KWDATA. Both targets resolve before lazy decoding.
    const tree=Buffer.alloc(38+512),data=Buffer.alloc(8);
    tree.writeUInt16LE(0x293b);tree.writeUInt16LE(2,2);tree.writeUInt16LE(512,4);tree.write('z24',6);
    tree.writeUInt16LE(0xffff,28);tree.writeUInt16LE(1,30);tree.writeUInt16LE(1,32);tree.writeUInt32LE(2,34);
    tree.writeUInt16LE(2,40);tree.writeUInt16LE(0xffff,42);tree.writeUInt16LE(0xffff,44);
    let p=46;['Broken','Valid'].forEach((key,i)=>{p+=tree.write(key+'\0',p);tree.writeUInt16LE(1,p);
      tree.writeUInt32LE(i*4,p+2);p+=6;data.writeUInt32LE(positions[(i+1)*2],i*4);});
    tree.writeUInt16LE(tree.length-p,38);files.set('|KWBTREE',tree);files.set('|KWDATA',data);
  }
  const names=[...files.keys()].sort(),dir=Buffer.from(base.subarray(directory,directory+38+1024));
  dir.fill(0,46);dir.writeUInt16LE(names.length,40);dir.writeUInt32LE(names.length,34);
  let fileAt=25+dir.length,entry=46;const parts=[];
  for(const name of names){const bytes=files.get(name),h=Buffer.alloc(9);h.writeUInt32LE(bytes.length+9);h.writeUInt32LE(bytes.length,4);
    entry+=dir.write(name+'\0',entry);dir.writeUInt32LE(fileAt,entry);entry+=4;parts.push(h,bytes);fileAt+=h.length+bytes.length;}
  dir.writeUInt16LE(dir.length-entry,38);const header=Buffer.from(base.subarray(0,25));header.writeUInt32LE(fileAt,12);
  return {bytes:Buffer.concat([header,dir,...parts]),raw,formats,positions,phrases};
}

const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
async function original(wasm,help){
  // Explicit optional RAM input, with identity derived independently from all
  // 18 records (2470 expanded bytes, SHA 9af18e32...), not the offline parser.
  assert.equal(help.length,6474);
  assert.equal(sha256(help),'40b4423f204367fa8617e68108a1a86e200fec8af9434fe49c12d9030825c6f1');
  const expected=[['Instructions',12,1261,'5fb435bba1a8f980e2e0ec2730b8fb935ebdc7013646dfde6d2a8db913735b3b',
    242,'3ec4e2f6228290ae032d5d8e212f165ced1b1257244e3d178bc1890fe6df7647'],
    ['Revisions',1467,1188,'4caa3ac789f53221476fd8dd22743a1189016589f4cf7fd98b16729d8ca2946e',
      155,'4c1277e216a4a8348d16d26984633a6d8f8ee571ec945981117cd69b37b4727e']];
  for(const wide of [false,true]){
    const f=await fixture(wasm,help,wide,[[3,0,0x5151],['click'],['click'],
      [1,0x7fffffff,0x5151],[2,0,0x6161],[2,0,0x5151]]);
    assert.equal(f.result,1,'original public '+(wide?'W':'A'));assert.equal(f.e.get_help_topic_count(),2);
    assert.equal(f.e.get_help_phrase_count(),46);assert(f.e.get_help_window());
    assert.equal(f.e.test_help_resolve_direct_topic(16),12);
    assert.equal(f.e.test_help_resolve_direct_topic(17),1467);
    assert.equal(f.e.test_help_resolve_direct_topic(18),-1,'terminal header is not a topic');
    const view=i=>{
      const [title,ref,length,hash]=expected[i],p=f.e.get_help_view_topic_ptr();
      assert.equal(f.e.get_help_session_topic_ref(),ref);assert.equal(f.e.get_help_view_topic_index(),i);
      assert.equal(f.e.get_help_view_topic_len(),length);assert.equal(sha256(f.mem.subarray(p,p+length)),hash);
      const rec=f.e.get_help_topic_record(i),titlePtr=f.e.get_help_file_ptr()+f.dv.getUint32(rec+8,true);
      assert.equal(Buffer.from(f.mem.subarray(titlePtr,titlePtr+f.dv.getUint32(rec+12,true))).toString('latin1'),title);
      assert.equal(Buffer.from(f.mem.subarray(f.e.get_help_view_title_ptr(),
        f.e.get_help_view_title_ptr()+f.e.get_help_view_title_len())).toString('latin1'),'WinRisk','document window title');
      assert(f.e.get_help_view_run_count()>0);assert(f.e.get_help_view_font_count()>0);
    };
    view(0);
    for(let i=0;i<2;i++){
      const raw=f.e.get_staging()+0x20000,tokens=raw+0x10000,payload=tokens+0x20000;
      const count=f.e.test_help_decode_topic_formatted(i,raw,0x10000,tokens,8192,payload,0x10000);
      assert(count>0);assert.equal(sha256(f.mem.subarray(raw,raw+expected[i][2])),expected[i][3]);
      assert.equal(f.dv.getUint32(tokens+(count-1)*16,true),13,'typed END_TOPIC');
      assert.equal(f.e.get_help_formatted_payload_size(),expected[i][4],'all original LinkData1 bytes retained');
      assert.equal(sha256(f.mem.subarray(payload,payload+expected[i][4])),expected[i][5]);
    }
    f.vfs.files.get('c:\\hc30.hlp').data.fill(0xcc);
    // The original last Instructions record contains E1 / topic number 17.
    // Scroll the real view, then obtain a point from its retained link run;
    // this tests navigation without inventing a title or a screen coordinate.
    f.e.test_help_window_message(0x115,7,0); // SB_BOTTOM, production wndproc
    let point=null;
    for(let i=0;i<f.e.get_help_view_run_count();i++){
      const p=f.e.get_help_view_run_ptr()+i*40;
      if(!(f.dv.getUint32(p+36,true)&0x0fffffff))continue;
      const x=f.dv.getInt32(p+4,true)+1,y=f.dv.getInt32(p+8,true)-f.e.get_help_scroll_y()+1;
      if(y>=0&&y<f.e.get_help_client_height()-24){point=[x,y];break;}
    }
    assert(point,'original Revision History link is visible');
    const click=(x,y)=>{
      f.dv.setUint32(f.e.guest_to_wasm(D+16),f.e.get_help_window(),true);
      f.dv.setUint32(f.e.guest_to_wasm(D+20),(y<<16)|x,true);return f.next();
    };
    assert.equal(click(...point),0);view(1);assert.equal(f.e.get_help_view_back_count(),1);
    assert.equal(click(110,f.e.get_help_client_height()-10),0);view(0);
    assert.equal(f.e.get_help_view_back_count(),0);
    const p=f.e.get_help_view_topic_ptr(),font=f.e.get_help_view_font_handle(0);
    for(let i=0;i<2;i++){assert.equal(f.next(),0);view(0);
      assert.equal(f.e.get_help_view_topic_ptr(),p);assert.equal(f.e.get_help_view_font_handle(0),font);}
    assert.equal(f.next(),1);assert.equal(f.e.get_help_window(),0);assert.equal(f.e.get_help_file_ptr(),0);
    assert.equal(f.e.get_help_view_font_count(),0);
    console.log('PASS original WinRisk public '+(wide?'W':'A')+' exact 1261/1188 bytes, typed format, original link/Back, owned source, ABI and Quit');
  }
}
async function main(){
  const tailCalls=!process.argv.includes('--compat');
  const wasm=process.argv.includes('--canonical')?fs.readFileSync(tailCalls?'build/wine-assembly.wasm':'build/wine-assembly.compat.wasm'):compileSrcWasm(undefined,{tailCalls});
  for(const wide of [false,true])for(const flags of [0,4,8,10]){
    const doc=document({flags}),f=await fixture(wasm,doc.bytes,wide);
    assert.equal(f.result,1,`HC30 flags ${flags} wide ${wide}; error ${f.e.get_help_last_error()} fail ${f.e.get_help_topic_fail_code()}`);
    assert.equal(f.e.get_help_topic_count(),1);assert(f.e.get_help_window(), `view error ${f.e.get_help_last_error()} format ${f.e.get_help_dispatch_status()}`);
    const n=f.e.get_help_view_topic_len(),p=f.e.get_help_view_topic_ptr();
    assert.equal(n,doc.raw.length);assert.deepEqual(Buffer.from(f.mem.subarray(p,p+n)),doc.raw);
    assert.equal(f.e.test_help_resolve_direct_topic(16),12);assert.equal(f.e.test_help_resolve_direct_topic(17),-1);
    const rawOut=f.e.get_staging()+0x20000,tokens=rawOut+0x10000,payload=tokens+0x10000;
    assert.equal(f.e.test_help_decode_topic_formatted(0,rawOut,0x10000,tokens,16,payload,0x10000),4);
    assert.deepEqual(Array.from({length:4},(_,i)=>f.dv.getUint32(tokens+i*16,true)),[4,5,1,13]);
    assert.equal(f.e.get_help_formatted_payload_size(),doc.ld1.length);
    assert.deepEqual(Buffer.from(f.mem.subarray(payload,payload+doc.ld1.length)),doc.ld1,'exact retained LinkData1');
    assert.deepEqual(Buffer.from(f.mem.subarray(rawOut,rawOut+n)),doc.raw);
    assert.equal(f.dv.getUint32(tokens+2*16+4,true),1,'TEXT boundary');
    assert.equal(f.dv.getUint32(tokens+2*16+8,true),n-2,'TEXT length');
    assert(f.e.get_help_view_run_count()>0);assert.equal(f.e.get_help_view_font_count(),1);
    const hwnd=f.e.get_help_window(),font=f.e.get_help_view_font_handle(0);
    for(let i=0;i<3;i++){
      assert.equal(f.next(),0,'unresolved/unsupported/foreign Quit fails');
      assert.equal(f.e.get_help_window(),hwnd);assert.equal(f.e.get_help_view_topic_ptr(),p);
      assert.equal(f.e.get_help_view_font_handle(0),font);
      assert.deepEqual(Buffer.from(f.mem.subarray(p,p+n)),doc.raw,'retained text survives failed commands');
    }
    assert.equal(f.next(),1,'owner Quit');assert.equal(f.e.get_help_file_ptr(),0);
    assert.equal(f.e.get_help_window(),0);assert.equal(f.e.get_help_view_font_count(),0);
    assert.equal(f.e.get_help_view_topic_len(),0);
  }
  const multiple=document({topics:2,contentsIndex:1}),multi=await fixture(wasm,multiple.bytes);
  assert.equal(multi.result,1);assert.equal(multi.e.get_help_topic_count(),2);
  assert.equal(multi.e.get_help_session_topic_ref(),multiple.positions[2],'TOMAP INDEX selects second topic');
  assert.equal(multi.e.test_help_resolve_direct_topic(17),multiple.positions[2]);
  for(const options of [{minor:21,flags:0},{minor:21,flags:4},{minor:21,flags:8},{minor:33,flags:4},{phrase:'hc30'},{minor:21,flags:4,phrase:'hc31'},{minor:27,flags:4,phrase:'mvb'}]){
    const doc=document(options),f=await fixture(wasm,doc.bytes);
    assert.equal(f.result,1,JSON.stringify(options)+' error '+f.e.get_help_last_error());assert(f.e.get_help_window(),JSON.stringify(options)+' view error '+f.e.get_help_last_error());
    const p=f.e.get_help_view_topic_ptr();assert.deepEqual(Buffer.from(f.mem.subarray(p,p+f.e.get_help_view_topic_len())),doc.raw);
  }
  for(const wide of [false,true])for(const literal of [false,true]){
    const doc=phraseDocument(null,literal),owner=0x5151;
    const f=await fixture(wasm,doc.bytes,wide,[[3,0,owner],[1,200,owner],['click'],
      [1,0x7fffffff,owner],[2,0,0x6161],[2,0,owner]]);
    assert.equal(f.result,1,'genuine HC30 phrase/multitopic public open');
    assert.equal(f.e.get_help_topic_count(),2);assert.equal(f.e.get_help_phrase_count(),130);
    for(const i of [0,129])assert.deepEqual(Buffer.from(f.mem.subarray(f.e.get_help_phrase_ptr(i),
      f.e.get_help_phrase_ptr(i)+f.e.get_help_phrase_len(i))),Buffer.from(doc.phrases[i]));
    const view=i=>{
      assert.equal(f.e.get_help_session_topic_ref(),doc.positions[i*2]);
      assert.equal(f.e.get_help_view_topic_index(),i);assert(f.e.get_help_view_run_count()>0);
      const p=f.e.get_help_view_topic_ptr(),n=f.e.get_help_view_topic_len();
      assert.equal(n,doc.raw[i].length);assert.deepEqual(Buffer.from(f.mem.subarray(p,p+n)),doc.raw[i]);
    };
    view(0);
    for(let i=0;i<2;i++){
      const out=f.e.get_staging()+0x20000,tokens=out+0x10000,payload=tokens+0x10000;
      assert.equal(f.e.test_help_decode_topic_formatted(i,out,0x10000,tokens,16,payload,0x10000),4);
      assert.deepEqual(Buffer.from(f.mem.subarray(out,out+doc.raw[i].length)),doc.raw[i]);
      assert.deepEqual(Array.from({length:4},(_,j)=>f.dv.getUint32(tokens+j*16,true)),[4,5,1,13]);
      assert.equal(f.dv.getUint32(tokens+40,true),doc.raw[i].length-2);
      assert.deepEqual(Buffer.from(f.mem.subarray(payload,payload+doc.formats[i].length)),doc.formats[i]);
    }
    // The native document owns its bytes after VFS loading. Neither source
    // mutation nor later gather/format scratch use may corrupt navigation.
    f.vfs.files.get('c:\\hc30.hlp').data.fill(0xcc);
    assert.equal(f.next(),1,'public context navigation');view(1);
    assert.equal(f.e.get_help_view_back_count(),1);
    f.dv.setUint32(f.e.guest_to_wasm(D+16),f.e.get_help_window(),true);
    f.dv.setUint32(f.e.guest_to_wasm(D+20),((f.e.get_help_client_height()-10)<<16)|110,true);
    assert.equal(f.next(),0,'public SendMessage Back click');view(0);
    assert.equal(f.e.get_help_view_back_count(),0);
    const p=f.e.get_help_view_topic_ptr(),font=f.e.get_help_view_font_handle(0);
    for(let i=0;i<2;i++){
      assert.equal(f.next(),0,'failed context/foreign Quit');view(0);
      assert.equal(f.e.get_help_view_topic_ptr(),p);assert.equal(f.e.get_help_view_font_handle(0),font);
    }
    assert.equal(f.next(),1);assert.equal(f.e.get_help_file_ptr(),0);assert.equal(f.e.get_help_window(),0);
    assert.equal(f.e.get_help_view_topic_len(),0);assert.equal(f.e.get_help_view_font_count(),0);
  }
  for(const bad of ['offset-base','offset-end','phrase-index','truncated-code','expanded-length','header-identity','backlink','forward','format']){
    const doc=phraseDocument(bad),f=await fixture(wasm,doc.bytes,false,[[3,0,0x5151],[2,0,0x5151]]);
    // Phrase decoding is lazy; the bounded decoder rejects a damaged second
    // topic, and typed view replacement retains the validated first view.
    // LinkData1 structure itself is validated for every record at load time.
    if(['phrase-index','truncated-code','expanded-length'].includes(bad)){
      assert.equal(f.result,1,bad);const p=f.e.get_help_view_topic_ptr(),hwnd=f.e.get_help_window();
      const raw=f.e.get_staging()+0x20000,tokens=raw+0x10000,payload=tokens+0x10000;
      assert.equal(f.e.test_help_decode_topic_formatted(1,raw,0x10000,tokens,16,payload,0x10000),-1,bad);
      assert.equal(f.e.test_help_replace_typed_view(1),0,bad);
      assert.equal(f.e.get_help_view_topic_ptr(),p,bad);
      assert.equal(f.e.get_help_window(),hwnd,bad);assert.equal(f.e.get_help_session_topic_ref(),12,bad);
      assert.deepEqual(Buffer.from(f.mem.subarray(p,p+f.e.get_help_view_topic_len())),doc.raw[0],bad);
      assert.equal(f.next(),1,bad);assert.equal(f.e.get_help_file_ptr(),0,bad);
    }else{
      assert.equal(f.result,0,'genuine phrase malformed '+bad);assert.equal(f.e.get_help_window(),0,bad);
      assert.equal(f.e.get_help_topic_count(),0,bad);assert.equal(f.e.get_help_phrase_count(),0,bad);
    }
  }
  for(const bad of ['back','format','type','tree','tree-page','tree-root','identity','contents','forward','early-end','sentinel-next','sentinel-map','reserved']){
    const f=await fixture(wasm,document({bad}).bytes);assert.equal(f.result,0,bad);assert.equal(f.e.get_help_window(),0,bad);assert.equal(f.e.get_help_topic_count(),0,bad);
  }
  if(process.env.HC30_ORIGINAL_BASE64)await original(wasm,Buffer.from(process.env.HC30_ORIGINAL_BASE64,'base64'));
  console.log('PASS native HC30: 8 public A/W geometry/format/ABI cases, genuine phrase/literal/multitopic/crossblock A/W navigation and owned bytes, 7 HC31/MVB/phrase neighbors, 22 malformed controls');
}
module.exports={document,fixture,phraseDocument};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
