'use strict';
// Authored guest-only process family. All PIDs cross public named-event IPC;
// observers neither supply identities nor release readiness/go tokens.
const {MiniPe}=require('./mini-pe');
module.exports=({role='root',family='siblings',code=37,exitThread=false,isolation=false,probePid=0,ancestorExit=false,pipe=false,console=false}={})=>{
 const p=new MiniPe({imports:{'KERNEL32.dll':['CreatePipe','GetStdHandle','WriteFile','ReadFile','GetCurrentProcessId','GetTickCount','GetCurrentThreadId','OpenProcess','GetExitCodeProcess','CreateProcessA','CreateEventA','SetEvent','WaitForSingleObject','DuplicateHandle','CloseHandle','GetLastError','Sleep','ExitThread','OutputDebugStringA','ExitProcess']}});
 const mem=n=>({mem:n}), fail=[];
 const call=(n,args=[])=>{for(const a of [...args].reverse())typeof a==='object'?p.pushMem(a.mem):p.push(a);p.callImport(n);};
 const check=(v,label)=>{p.cmpEax(v);const f='fail'+fail.length;fail.push({f,label});p.jnz(f);};
 const nz=label=>{p.testEax();const f='fail'+fail.length;fail.push({f,label});p.jz(f);};
 const d=(n,v=4)=>p.data(n,v),out=d('out'),ids=Object.fromEntries(['root','a','b'].map(n=>[n,d('pid-'+n)]));
 const note=s=>call('OutputDebugStringA',[d('note'+p.blobs.length,'5380:'+role+':'+s)]);
 const event=name=>{const h=d('event'+p.blobs.length);call('CreateEventA',[0,1,0,d('name'+p.blobs.length,'5380-'+name)]);nz('event:'+name);p.storeEax(h);return mem(h);};
 const wait=(h,v=0,ms=0)=>{call('WaitForSingleObject',[h,ms]);check(v,'wait:'+v);};
 const close=h=>{call('CloseHandle',[h]);check(1,'close');};
 const signal=name=>{const h=event(name);call('SetEvent',[h]);check(1,'signal:'+name);};
 let gateIndex=0;
 const awaitToken=name=>{const h=event(name),loop='gate'+gateIndex++,done=loop+'done',start=d(loop+'start');
  call('GetTickCount');p.storeEax(start);p.label(loop);call('WaitForSingleObject',[h,0]);p.cmpEax(0);p.jz(done);check(258,'gate-poll');
  call('GetTickCount');p._b(0x2b,0x05);p._d(start);p.cmpEax(15000);const f='fail'+fail.length;fail.push({f,label:'gate-timeout:'+name});p._b(0x0f,0x83);p._rel(f);
  call('Sleep',[1]);p.jmp(loop);p.label(done);close(h);};
 const error=v=>{call('GetLastError');check(v,'error:'+v);};
 const query=(h,c)=>{call('GetExitCodeProcess',[h,out]);check(1,'query BOOL');p.loadEax(out);check(c,'query DWORD:'+c);};
 const closed=h=>{call('GetExitCodeProcess',[h,out]);check(0,'closed query');error(6);wait(h,0xffffffff);error(6);call('CloseHandle',[h]);check(0,'closed close');error(6);};
 const distinct=(a,b)=>{p.loadEax(a);p._b(0x3b,0x05);p._d(b);const f='fail'+fail.length;fail.push({f,label:'distinct'});p.jz(f);};
 const open=(id,rights=0x100400,inherit=0)=>{const a=d('handle'+p.blobs.length);call('OpenProcess',[rights,inherit,mem(ids[id])]);nz('open:'+id);p.storeEax(a);return mem(a);};
 const reject=(id,expected=87,rights=0x100400)=>{call('OpenProcess',[rights,0,id]);check(0,'rejected PID/mask');error(expected);};
 const publish=()=>{
  call('GetCurrentProcessId');p.storeEax(ids[role]);
  for(let bit=0;bit<32;bit++){
   const h=event('pid-'+role+'-'+bit),skip='skip'+bit;
   p.loadEax(ids[role]);p._b(0x25);p._d(2**bit);p.testEax();p.jz(skip);
   call('SetEvent',[h]);check(1,'publish PID bit');note('pid-bit:'+bit);p.label(skip);
  }
  signal('pid-'+role+'-ready');note('pid-published');
 };
 const receive=name=>{
  awaitToken('pid-'+name+'-ready');
  for(let bit=0;bit<32;bit++){
   const h=event('pid-'+name+'-'+bit),skip='read-'+name+'-'+bit,ok=skip+'-ok';
   call('WaitForSingleObject',[h,0]);p.cmpEax(258);p.jz(skip);check(0,'PID bit result');
   p.loadEax(ids[name]);p._b(0x0d);p._d(2**bit);p.storeEax(ids[name]);p.jmp(ok);p.label(skip);p.label(ok);close(h);
  }
 };
 const goWrites={};
 const spawn=name=>{
  const si=d('si-'+name,68),pi=d('pi-'+name,16),rd=d('rd-'+name),wr=d('wr-'+name),bytes=d('bytes-'+name);
  if(pipe){const sa=Buffer.alloc(12);sa.writeUInt32LE(12);sa.writeUInt32LE(1,8);call('CreatePipe',[rd,wr,d('sa-'+name,sa),0]);check(1,'pipe-create');p.movEax(0x100);p.storeEax(si+44);p.loadEax(wr);p.storeEax(si+60);p.storeEax(si+64);}
  if(isolation&&pipe){const gr=d('go-read-'+name),gw=d('go-write-'+name),sa=Buffer.alloc(12);sa.writeUInt32LE(12);sa.writeUInt32LE(1,8);call('CreatePipe',[gr,gw,d('go-sa-'+name,sa),0]);check(1,'go-pipe-create');p.loadEax(gr);p.storeEax(si+56);goWrites[name]=mem(gw);}
  p.movEax(68);p.storeEax(si);
  call('CreateProcessA',[0,d('cmd-'+name,'C:\\'+name.toUpperCase()+'.EXE'),0,0,pipe?1:0,0,0,0,si,pi]);check(1,'spawn:'+name);
  if(pipe){close(mem(wr));call('ReadFile',[mem(rd),out,4,bytes,0]);check(1,'pipe-public-PID');p.loadEax(out);p._b(0x3b,0x05);p._d(pi+8);const f='fail'+fail.length;fail.push({f,label:'pipe-full-PID'});p.jnz(f);close(mem(rd));}
  return pi;
 };
 const originals={};
 p.label('entry');if(role==='probe'){reject(probePid);note('done');call('ExitProcess',[0]);for(const{f,label}of fail){p.label(f);note('FAIL:'+label);call('ExitProcess',[254]);}return p.build('entry');}call('GetCurrentThreadId');check(1,'actual main TID1');publish();
 if(pipe&&role==='a'){const stdout=d('stdout'),bytes=d('write-bytes');call('GetStdHandle',[0xfffffff5]);p.storeEax(stdout);call('WriteFile',[mem(stdout),ids.a,4,bytes,0]);check(1,'pipe-publish-PID');}
 if(role==='root'){originals.a=spawn('a');if(family==='siblings')originals.b=spawn('b');}
 if(role==='a'&&family==='lineage')originals.b=spawn('b');
 const roles=family==='parent'?['root','a']:['root','a','b'];
 for(const name of roles)if(name!==role)receive(name);
 // The spawned PID and the child's own public PID must match in full.
 for(const [name,pi]of Object.entries(originals)){
  p.loadEax(pi+8);p._b(0x3b,0x05);p._d(ids[name]);const f='fail'+fail.length;fail.push({f,label:'public PID agreement:'+name});p.jnz(f);
 }
 const refs={};
 for(const name of roles){refs[name]=open(name);query(refs[name],259);wait(refs[name],258);}
 note('family-live');
 const target=family==='parent'?'a':'b';
 // Restrictions, independent local references, and full DWORD lookup.
 const q=open(target,0x400,7);query(q,259);wait(q,0xffffffff);error(5);close(q);
 const s=open(target,0x100000);call('GetExitCodeProcess',[s,out]);check(0,'sync cannot query');error(5);wait(s,258);close(s);
 reject(0);reject(0x76543210);reject(mem(ids[target]),50,0x80000000);
 p.loadEax(ids[target]);p._b(0x35);p._d(0x10000);p.storeEax(out);reject(mem(out));
 const alias=open(target),dup=d('dup');distinct(alias.mem,refs[target].mem);
 call('DuplicateHandle',[0xffffffff,alias,0xffffffff,dup,0,1,2]);check(1,'duplicate');distinct(alias.mem,dup);
 close(alias);closed(alias);query(mem(dup),259);
 const moved=d('moved');call('DuplicateHandle',[0xffffffff,mem(dup),0xffffffff,moved,0,0,3]);check(1,'duplicate close source');closed(mem(dup));query(mem(moved),259);close(mem(moved));closed(mem(moved));query(refs[target],259);
 signal('opened-'+role);
 if(ancestorExit){
  if(role==='root'){
   for(const name of roles)awaitToken('opened-'+name);
   note('natural-exit');call('ExitProcess',[code]);
  }else if(role==='b'){
   wait(refs.root,0,10000);query(refs.root,code);
   const again=open('root');query(again,code);wait(again);close(again);
   close(refs.root);close(refs.a);close(refs.b);note('done');call(exitThread?'ExitThread':'ExitProcess',[code]);
  }else{
   wait(refs.root,0,10000);query(refs.root,code);wait(refs.b,0,10000);query(refs.b,code);
   close(refs.b);close(mem(originals.b));reject(mem(ids.b));
   const again=open('root');query(again,code);wait(again);close(again);close(refs.root);reject(mem(ids.root));
   close(refs.a);note('done');call('ExitProcess',[37]);
  }
 }else if(role==='b'){
  awaitToken('b-go');note('natural-exit');call(exitThread?'ExitThread':'ExitProcess',[code]);
 }else if(role==='a'){
  if(family!=='parent'){
   wait(refs.b,0,10000);query(refs.b,code);close(refs.b);closed(refs.b);
   if(originals.b){close(mem(originals.b));}
   signal('a-completed-b');awaitToken('a-go');
   reject(mem(ids.b));note('final-b-unavailable');
  }else {
   if(isolation&&pipe){const input=d('input'),bytes=d('go-bytes');call('GetStdHandle',[0xfffffff6]);p.storeEax(input);call('ReadFile',[mem(input),out,4,bytes,0]);check(1,'isolation-public-go');p.loadEax(out);check(0x12345678,'isolation-go-token');close(mem(input));}
   awaitToken('a-go');
  }
  query(refs.root,259);wait(refs.root,258);close(refs.root);close(refs.a);
  note('natural-exit');call(exitThread?'ExitThread':'ExitProcess',[family==='parent'?code:37]);
 }else{
  for(const name of roles)awaitToken('opened-'+name);
  if(isolation){note('isolation-window');wait(refs.a,258,5000);if(pipe){const bytes=d('go-written');p.movEax(0x12345678);p.storeEax(out);call('WriteFile',[goWrites.a,out,4,bytes,0]);check(1,'isolation-release');close(goWrites.a);}}
  if(family!=='parent'){
   signal('b-go');wait(refs.b,0,10000);query(refs.b,code);awaitToken('a-completed-b');
   const again=open('b');query(again,code);wait(again);close(again);
   close(refs.b);closed(refs.b);
   if(originals.b){close(mem(originals.b));}
   reject(mem(ids.b));note('final-b-unavailable');
  }
  signal('a-go');wait(refs.a,0,10000);query(refs.a,family==='parent'?code:37);
  const again=open('a');query(again,family==='parent'?code:37);wait(again);close(again);
  close(refs.a);close(mem(originals.a));reject(mem(ids.a));
  query(refs.root,259);close(refs.root);note('done');call('ExitProcess',[0]);
 }
 for(const{f,label}of fail){p.label(f);note('FAIL:'+label);call('ExitProcess',[254]);}
 const image=p.build('entry');if(console)image.writeUInt16LE(3,image.readUInt32LE(60)+92);return image;
};
