#!/usr/bin/env node
'use strict';
// Authored process-owned public-API experiments. No Windows answers embedded.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {MiniPe}=require('../test/helpers/mini-pe');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const LIMITS={runtimeMs:55000,ownerOuterSeconds:75,recordBytes:128,maxRecords:4096,
  readyWaitMs:1500,getWaitMs:200,joinWaitMs:2000,workerEventWaitMs:3000,timerWindowMs:600,timerRepeats:4,drainCalls:80};
const IMPORTS={
  'KERNEL32.dll':['GetModuleHandleA','GetModuleFileNameA','GetProcAddress','LoadLibraryA','FreeLibrary','GetVersionExA','GetTickCount','GetCurrentThreadId','GetLastError','SetLastError','GetCommandLineA','lstrlenA','lstrcmpA','CreateDirectoryA','CreateFileA','WriteFile','FlushFileBuffers','CloseHandle','Sleep','CreateThread','CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread','ExitThread','ExitProcess'],
  'USER32.dll':['RegisterClassA','CreateWindowExA','DefWindowProcA','DestroyWindow','PeekMessageA','GetMessageA','PostMessageA','PostQuitMessage','SetTimer','KillTimer'],
};
// Three retained storage variants are not Windows storage models. Prefix lengths
// vary queue pressure only; every native result remains unanswered.
const scenarios=[
  ['postquit','NULL',0],['postquit','B',0],['postquit','thread-only',0],
  ['post-null','NULL',0],['post-null','thread-only',0],['post-null','B',3],
  ['post-B','B',0],['post-B','A',0],['post-B','thread-only',0],['post-B','NULL',0],
  ['post-C','B',0],['post-C','A',0],
  ['post-null','B',66],
  ['post-null','NULL',0,'containing'],['post-B','B',0,'containing'],
];
const QUEUE_CASES=scenarios.flatMap(([producer,filter,prefix,range='excluded'],i)=>
  ['get','peek-keep','peek-remove'].map((mode,j)=>({id:1+i*3+j,producer,filter,prefix,range,mode})));
const TIMER_CASES=[0,1,9,10,55,65535,0x7ffffffe,0x7fffffff,0x80000000,0xffffffff].map((interval,i)=>({id:101+i,interval,windowMs:600,maxDeliveries:4}));
const SOURCES=['getmessagea','peekmessagea','postquitmessage','postmessagea','settimer','killtimer'].map(s=>'https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-'+s);
const CONFLICT_MAP=['ring','wrapped','overflow'].flatMap(storage=>['get','peek-keep','peek-remove'].map(mode=>({retainedStorage:storage,retainedMode:mode,nativeCaseID:QUEUE_CASES.find(c=>c.producer==='post-null'&&c.filter==='B'&&c.prefix===(storage==='overflow'?66:3)&&c.mode===mode).id,reason:storage==='wrapped'?'same public API sequence as ring: native internal ring position is not controllable':'same authored NULL quit, HWND B filter, excluded0x400 range and prefix count'})));
const TIMER_CONFLICT_MAP=['set','wrapper'].flatMap(route=>[0,1,9,0x80000000,0xffffffff,-1,-2147483648,0x100000000,0x100000001].map(input=>({retainedRoute:route,input,uint:input>>>0,nativeCaseID:TIMER_CASES.find(c=>c.interval===(input>>>0)).id,reason:'public SetTimer UINT bit pattern; extraction route and JS integer aliases do not change the public argument'})));
const SCHEMA={version:1,...LIMITS,byteOrder:'little endian DWORD',
  common:['kind','sequence','tick(GetTickCount)','caseID','emittingThreadID'],
  kinds:{
    1:{name:'header',fields:{5:'schema=1',6:'recordBytes',7:'maxRecords',8:'runtimeMs',9:'selftest (1=no native experiments)'}},
    2:{name:'API result',fields:{5:'operation ID',6:'raw return DWORD (void APIs use 0xcccccccc)',7:'GetLastError after sentinel reset (meaningful on documented failure only)',8:'call start tick',9:'call end tick',10:'arg0',11:'arg1',12:'arg2',13:'arg3'}},
    3:{name:'retrieval',fields:{5:'operation (1 Get,2 Peek keep,3 Peek remove,4 later Peek)',6:'raw return DWORD',7:'last error sentinel/reset',8:'call start tick',9:'call end tick',10:'filter HWND',11:'min',12:'max',13:'raw MSG[0] hwnd',14:'MSG[1] message',15:'MSG[2] wParam',16:'MSG[3] lParam',17:'MSG[4] time',18:'MSG[5] pt.x',19:'MSG[6] pt.y'}},
    4:{name:'window role',fields:{5:'role (1=A other top-level,2=B parent,3=C child)',6:'HWND',7:'parent HWND',8:'creator thread ID'}},
    5:{name:'numeric metadata',fields:{5:'key',6:'API result / availability (0 UNAVAILABLE)',7:'value0',8:'value1',9:'value2',10:'value3',11:'value4',12:'value5'}},
    6:{name:'text metadata',fields:{5:'key',6:'byte count <=96',7:'offset',8:'up to96 bounded ANSI bytes'}},
    7:{name:'fallback report (after join, or separate main buffer on abort; ticks describe actual ordering)',fields:{5:'source thread ID (main)',6:'target thread ID',7:'target HWND (0 thread post)',8:'returned-event wait result',9:'fallback attempted',10:'post start tick',11:'post end tick',12:'post result',13:'post last error',14:'message (0x400 excluded,0x10 containing)',15:'wParam=0xfab05524',16:'lParam=0x5524',17:'join result (FFFFFFFF=not reached)',18:'GetExitCodeThread return (FFFFFFFF=not reached)',19:'thread exit code (FFFFFFFF=not reached)',20:'ready-event wait result',21:'CreateThread handle',22:'SetEvent(start) result',23:'SetEvent(continue) result'}},
    8:{name:'timer observation end',fields:{5:'interval UINT',6:'SetTimer return',7:'timer ID passed to SetTimer/KillTimer',8:'registration start tick',9:'registration end tick',10:'sample end tick',11:'observed matching delivery count (0=NOTOBSERVED)',12:'end reason (1 repeat cap,2 window elapsed,3 deadline,4 SetTimer failed)',13:'KillTimer return',14:'KillTimer last error'}},
    9:{name:'completion',fields:{5:'status (0 complete protocol, not semantic pass)',6:'reason (0 complete,1 deadline,2 selftest,3 infrastructure,4 IO)',7:'records before completion',8:'main thread ID',9:'active worker (0 normal join,1 abort ExitProcess closes process)',10:'selftest'}},
  },
  operations:{1:'CreateThread',2:'worker ready wait',3:'start event signal',4:'worker start wait',5:'PostMessage prefix',6:'PostQuitMessage (void)',7:'PostMessage WM_QUIT (discouraged characterization)',8:'PostMessage tail',9:'returned event signal',10:'worker continuation wait',11:'DestroyWindow',12:'SetTimer',13:'KillTimer',14:'timer post-kill Peek',15:'event/handle close',16:'continue event signal',17:'ready event signal'},
  metadataKeys:{1:'GetVersionExA major/minor/build/platform',2:'OS CSD ANSI chunks',3:'USER32.dll module path ANSI chunks',4:'USER32 VS_FIXEDFILEINFO signature/fileVersionMS/fileVersionLS/productVersionMS/productVersionLS',5:'GetTickCount context: initial,last,minimum positive delta,sample count,positive changes',6:'optional function availability (1 PostThreadMessageA,2 version size,3 version info,4 version query)',7:'selftest sentinel, not a native result'},
  unavailable:'kind5 key6 value1=0 means UNAVAILABLE. Missing PostThreadMessageA skips queue cases with NULL/thread-only filter. Optional USER version failure emits key4 availability0.',
  meaning:'No expected native queue/timer values. Nonzero Peek is an API result, never semantic PASS. MSG is A5-filled before each call; failure/empty buffer contents are raw, not a valid message. GetLastError is initialized to 0x55245524; read only on documented error. PostQuitMessage has no return.',
  sources:SOURCES,queueCases:QUEUE_CASES,timerCases:TIMER_CASES,retainedNineQuitConflicts:CONFLICT_MAP,retainedEighteenTimerConflicts:TIMER_CONFLICT_MAP};

function makeProbe(){
  const p=new MiniPe({imports:IMPORTS});let serial=0;
  const data=(n,v=4)=>p.data(n,v),str=s=>data('s'+serial++,s),a=n=>typeof n==='number'?n:p.addr(n);
  for(const n of ['file','written','seq','ioFailed','status','reason','start','selftest','mainTID','caseID','instance','thread','tid','ready','startEvent','returned','continueEvent','active','workerStatus','A','B','C','filter','min','max','mode','producer','prefix','postThread','versionDLL','vsizeFn','vinfoFn','vqueryFn','vsize','vptr','vlen','ret','err','before','after','op','arg0','arg1','arg2','arg3','readyResult','getWait','fallback','fallbackBefore','fallbackAfter','fallbackRet','fallbackErr','fallbackHWND','join','exitOK','exitCode','registerStart','registerEnd','timerReturn','timerID','interval','count','endReason','sampleEnd','killRet','killErr','tickFirst','tickLast','tickMin','tickChanges','loopCount','drainCount','drainFilter','drainMin','drainMax'])data(n);
  for(const [n,size]of [['record',128],['finalRecord',128],['finalFallback',128],['logBuffer',4094*128],['msg',28],['wc',40],['path',260],['userPath',260],['versionData',16384]])data(n,size);
  for(const n of ['finalCount','finalBytes','finalStatus','finalTID','finalizing','signalStart','signalContinue','fallbackMessage'])data(n);
  const os=Buffer.alloc(148);os.writeUInt32LE(148);data('os',os);
  const cls=str('AuthoredQueueTimer5524'),title=str('Owned queue/timer reference 5524 (automatic, <60 seconds)');
  const userName=str('USER32.dll'),versionName=str('VERSION.dll');p.dataLabel('wc',4,'wndproc');
  const mov=(n,v)=>{p.movEax(v);p.storeEax(n);},copy=(to,from)=>{p.loadEax(from);p.storeEax(to);};
  const api=(n,args=[])=>{for(const v of [...args].reverse())typeof v==='string'?p.pushMem(v):p.push(v);p.callImport(n);};
  const indirect=(fn,args)=>{for(const v of [...args].reverse())typeof v==='string'?p.pushMem(v):p.push(v);p._b(0xff,0x15);p._d(a(fn));};
  const br=(op,label)=>{p._b(0x0f,op);p._rel(label);};
  const r=i=>a('record')+4*i,field=(i,v)=>typeof v==='string'?copy(r(i),v):mov(r(i),v);
  const begin=kind=>{p.call('clearRecord');field(0,kind);},emit=()=>p.call('writeRecord');
  const startCall=()=>{api('GetTickCount');p.storeEax('before');api('SetLastError',[0x55245524]);};
  const endCall=()=>{p.storeEax('ret');api('GetLastError');p.storeEax('err');api('GetTickCount');p.storeEax('after');};
  const logAPI=(op,args=[])=>{begin(2);field(5,op);field(6,'ret');field(7,'err');field(8,'before');field(9,'after');args.forEach((v,i)=>field(10+i,v));emit();};
  const checked=(op,n,args=[])=>{startCall();api(n,args);endCall();logAPI(op,args.slice(0,4));};
  const requireNZ=()=>{p.testEax();p.jz('infrastructure');};
  const meta=(key,values,available=1)=>{begin(5);field(5,key);field(6,available);values.forEach((v,i)=>field(7+i,v));emit();};
  const text=(key,ptr,n)=>{for(let off=0;off<n;off+=96){const bytes=Math.min(96,n-off);begin(6);field(5,key);field(6,bytes);field(7,off);p._b(0xbe);p._d(ptr+off);p._b(0xbf);p._d(r(8));p.movEcx(bytes);p._b(0xf3,0xa4);emit();}};
  const deadline=()=>{api('GetTickCount');p._b(0x2b,0x05);p._d(a('start'));p.cmpEax(55000);br(0x83,'deadline');};

  p.label('entry');p._b(0xfc);api('GetTickCount');p.storeEax('start');api('GetCurrentThreadId');p.storeEax('mainTID');
  api('GetCommandLineA');p.storeEax('ret');api('lstrlenA',['ret']);p.cmpEax(9);br(0x82,'normal');p._b(0x03,0x05);p._d(a('ret'));p._b(0x83,0xe8,9);p.push(str('/selftest'));p.pushEax();p.callImport('lstrcmpA');p.testEax();p.jnz('normal');mov('selftest',1);
  p.label('normal');api('GetModuleFileNameA',[0,a('path'),260]);p.testEax();p.jz('noFile');p.cmpEax(220);br(0x87,'noFile');
  p._b(0xbe);p._d(a('path'));p._b(0x01,0xc6);p.movEcx(220);
  p.label('pathBack');p._b(0x4e,0x80,0x3e,92);p.jz('pathFound');p._b(0x81,0xfe);p._d(a('path'));br(0x86,'noFile');p.decEcx();p.jnz('pathBack');p.jmp('noFile');
  p.label('pathFound');p._b(0x46,0x89,0xf7,0xbe);p._d(str('Q5524OUT'));p.movEcx(9);p._b(0xf3,0xa4);api('CreateDirectoryA',[a('path'),0]);p.testEax();p.jz('noFile');
  api('lstrlenA',[a('path')]);p._b(0x05);p._d(a('path'));p._b(0x89,0xc7,0xbe);p._d(str('\\Q5524.LOG'));p.movEcx(11);p._b(0xf3,0xa4);
  api('CreateFileA',[a('path'),0x40000000,0,0,1,0x80,0]);p.storeEax('file');p.cmpEax(0xffffffff);p.jz('noFile');
  begin(1);field(5,1);field(6,128);field(7,4096);field(8,55000);field(9,'selftest');emit();p.loadEax('selftest');p.testEax();p.jz('native');
  meta(7,[0x55241234]);mov('reason',2);p.jmp('finish');
  p.label('native');api('GetVersionExA',[a('os')]);p.storeEax('ret');meta(1,[a('os')+4,a('os')+8,a('os')+12,a('os')+16].map(x=>{const n='osValue'+x;data(n);copy(n,x);return n;}),'ret');text(2,a('os')+20,128);
  api('GetModuleHandleA',[userName]);p.storeEax('ret');api('GetModuleFileNameA',['ret',a('userPath'),260]);p.testEax();p.jz('versionUnavailable');p.cmpEax(259);br(0x87,'versionUnavailable');text(3,a('userPath'),260);
  api('GetModuleHandleA',[userName]);p.push(str('PostThreadMessageA'));p.pushEax();p.callImport('GetProcAddress');p.storeEax('postThread');meta(6,[1,'postThread']);
  api('LoadLibraryA',[versionName]);p.storeEax('versionDLL');p.testEax();p.jz('versionUnavailable');
  for(const [n,fn,id]of [['vsizeFn','GetFileVersionInfoSizeA',2],['vinfoFn','GetFileVersionInfoA',3],['vqueryFn','VerQueryValueA',4]]){api('GetProcAddress',['versionDLL',str(fn)]);p.storeEax(n);meta(6,[id,n]);p.loadEax(n);p.testEax();p.jz('versionUnavailable');}
  indirect('vsizeFn',[a('userPath'),a('ret')]);p.storeEax('vsize');p.testEax();p.jz('versionUnavailable');p.cmpEax(16384);br(0x87,'versionUnavailable');indirect('vinfoFn',[a('userPath'),0,'vsize',a('versionData')]);p.testEax();p.jz('versionUnavailable');indirect('vqueryFn',[a('versionData'),str('\\'),a('vptr'),a('vlen')]);p.testEax();p.jz('versionUnavailable');p.loadEax('vlen');p.cmpEax(52);br(0x82,'versionUnavailable');p.loadEax('vptr');p.cmpEax(a('versionData'));br(0x82,'versionUnavailable');p.cmpEax(a('versionData')+16384-52);br(0x87,'versionUnavailable');
  begin(5);field(5,4);field(6,1);p.loadEax('vptr');p._b(0x89,0xc6);for(const [i,off]of [[7,0],[8,8],[9,12],[10,16],[11,20]]){p._b(0x8b,0x46,off);p.storeEax(r(i));}emit();p.jmp('versionDone');
  p.label('versionUnavailable');meta(4,[],0);
  p.label('versionDone');p.loadEax('versionDLL');p.testEax();p.jz('tickContext');api('FreeLibrary',['versionDLL']);
  p.label('tickContext');api('GetTickCount');p.storeEax('tickFirst');p.storeEax('tickLast');mov('tickMin',0xffffffff);mov('loopCount',128);
  p.label('tickLoop');api('Sleep',[1]);api('GetTickCount');p._b(0x89,0xc2,0x2b,0x05);p._d(a('tickLast'));p.testEax();p.jz('tickSame');p.incMem('tickChanges');p._b(0x3b,0x05);p._d(a('tickMin'));br(0x83,'tickSame');p.storeEax('tickMin');p.label('tickSame');p._b(0x89,0xd0);p.storeEax('tickLast');p._b(0xff,0x0d);p._d(a('loopCount'));p.jnz('tickLoop');meta(5,['tickFirst','tickLast','tickMin',128,'tickChanges']);
  api('GetModuleHandleA',[0]);p.storeEax('instance');copy(a('wc')+16,'instance');mov(a('wc')+36,cls);api('RegisterClassA',[a('wc')]);requireNZ();
  for(const c of QUEUE_CASES){
    const next='caseNext'+c.id;deadline();mov('caseID',c.id);mov('workerStatus',0);mov('fallback',0);mov('fallbackRet',0);mov('fallbackErr',0);mov('fallbackBefore',0);mov('fallbackAfter',0);mov('fallbackHWND',0);mov('fallbackMessage',c.range==='excluded'?0x400:0x10);for(const n of ['getWait','readyResult','join','exitOK','exitCode','signalStart','signalContinue'])mov(n,0xffffffff);mov('A',0);mov('B',0);mov('C',0);
    mov('producer',['postquit','post-null','post-B','post-C'].indexOf(c.producer));mov('mode',['get','peek-keep','peek-remove'].indexOf(c.mode));mov('prefix',c.prefix);mov('min',c.range==='excluded'?0x400:0x10);mov('max',c.range==='excluded'?0x400:0x20);
    // filter selector resolved only after the worker creates its own windows.
    mov('filter',{'NULL':0,'thread-only':0xffffffff,A:1,B:2}[c.filter]);
    if(['NULL','thread-only'].includes(c.filter)){p.loadEax('postThread');p.testEax();p.jnz('available'+c.id);meta(6,[1,0,c.id],0);p.jmp(next);p.label('available'+c.id);}
    for(const n of ['ready','startEvent','returned','continueEvent']){api('CreateEventA',[0,1,0,0]);p.storeEax(n);requireNZ();}
    // During the worker lifetime main uses ONLY dedicated synchronization fields.
    // All generic API/record/MSG scratch and the file writer belong to worker.
    p.push(a('tid'));p.push(0);p.push(0);p.pushLabel('queueWorker');p.push(0);p.push(0);p.callImport('CreateThread');p.storeEax('thread');requireNZ();mov('active',1);
    api('WaitForSingleObject',['ready',1500]);p.storeEax('readyResult');p.testEax();p.jnz('infrastructure');p.loadEax('workerStatus');p.testEax();p.jnz('infrastructure');
    api('SetEvent',['startEvent']);p.storeEax('signalStart');requireNZ();api('WaitForSingleObject',['returned',200]);p.storeEax('getWait');p.testEax();p.jz('returned'+c.id);p.cmpEax(258);p.jnz('infrastructure');
    mov('fallback',1);copy('fallbackHWND','filter');p.loadEax('filter');p.cmpEax(0xffffffff);p.jz('threadFallback'+c.id);p.testEax();p.jz('threadFallback'+c.id);
    api('GetTickCount');p.storeEax('fallbackBefore');api('SetLastError',[0x55245524]);api('PostMessageA',['filter',c.range==='excluded'?0x400:0x10,0xfab05524,0x5524]);p.jmp('postedFallback'+c.id);
    p.label('threadFallback'+c.id);mov('fallbackHWND',0);api('GetTickCount');p.storeEax('fallbackBefore');api('SetLastError',[0x55245524]);indirect('postThread',['tid',c.range==='excluded'?0x400:0x10,0xfab05524,0x5524]);
    p.label('postedFallback'+c.id);p.storeEax('fallbackRet');api('GetLastError');p.storeEax('fallbackErr');api('GetTickCount');p.storeEax('fallbackAfter');
    p.label('returned'+c.id);api('SetEvent',['continueEvent']);p.storeEax('signalContinue');requireNZ();api('WaitForSingleObject',['thread',2000]);p.storeEax('join');p.testEax();p.jnz('infrastructure');api('GetExitCodeThread',['thread',a('exitCode')]);p.storeEax('exitOK');
    begin(7);field(5,'mainTID');field(6,'tid');field(7,'fallbackHWND');field(8,'getWait');field(9,'fallback');field(10,'fallbackBefore');field(11,'fallbackAfter');field(12,'fallbackRet');field(13,'fallbackErr');field(14,'fallbackMessage');field(15,0xfab05524);field(16,0x5524);field(17,'join');field(18,'exitOK');field(19,'exitCode');field(20,'readyResult');field(21,'thread');field(22,'signalStart');field(23,'signalContinue');emit();mov('active',0);
    for(const n of ['thread','ready','startEvent','returned','continueEvent']){checked(15,'CloseHandle',[n]);p.loadEax('ret');requireNZ();mov(n,0);}
    p.loadEax('workerStatus');p.testEax();p.jnz('infrastructure');p.label(next);
  }
  mov('caseID',100);p.call('createWindows');p.loadEax('workerStatus');p.testEax();p.jnz('infrastructure');
  for(const c of TIMER_CASES){
    deadline();mov('caseID',c.id);mov('interval',c.interval);mov('timerID',c.id);mov('count',0);mov('endReason',2);copy('filter','B');mov('min',0x113);mov('max',0x113);
    startCall();copy('registerStart','before');api('SetTimer',['B','timerID','interval',0]);endCall();copy('registerEnd','after');copy('timerReturn','ret');logAPI(12,['B','timerID','interval',0]);p.loadEax('ret');p.testEax();p.jz('timerFail'+c.id);
    p.label('timerLoop'+c.id);api('GetTickCount');p._b(0x2b,0x05);p._d(a('start'));p.cmpEax(55000);br(0x83,'timerDeadline'+c.id);api('GetTickCount');p._b(0x2b,0x05);p._d(a('registerEnd'));p.cmpEax(600);br(0x83,'timerEnd'+c.id);p.call('initMsg');startCall();api('PeekMessageA',[a('msg'),'B',0x113,0x113,1]);endCall();p.loadEax('ret');p.testEax();p.jz('timerIdle'+c.id);mov('op',3);p.call('logRetrieval');p.loadEax(a('msg')+4);p.cmpEax(0x113);p.jnz('timerIdle'+c.id);p.loadEax(a('msg')+8);p._b(0x3b,0x05);p._d(a('timerID'));p.jnz('timerIdle'+c.id);p.incMem('count');p.loadEax('count');p.cmpEax(4);br(0x83,'timerCap'+c.id);
    p.label('timerIdle'+c.id);api('Sleep',[1]);p.jmp('timerLoop'+c.id);p.label('timerCap'+c.id);mov('endReason',1);p.jmp('timerEnd'+c.id);p.label('timerDeadline'+c.id);mov('endReason',3);p.jmp('timerEnd'+c.id);p.label('timerFail'+c.id);mov('endReason',4);
    p.label('timerEnd'+c.id);api('GetTickCount');p.storeEax('sampleEnd');checked(13,'KillTimer',['B','timerID']);copy('killRet','ret');copy('killErr','err');
    begin(8);for(const [i,n]of [[5,'interval'],[6,'timerReturn'],[7,'timerID'],[8,'registerStart'],[9,'registerEnd'],[10,'sampleEnd'],[11,'count'],[12,'endReason'],[13,'killRet'],[14,'killErr']])field(i,n);emit();
    // Bounded post-cancel observation. A queued timer is not silently discarded.
    mov('drainFilter',0);copy('drainFilter','B');mov('drainMin',0x113);mov('drainMax',0x113);p.call('drain');p.loadEax('endReason');p.cmpEax(3);p.jz('timerBudgetEnd');
  }
  p.call('destroyWindows');p.loadEax('workerStatus');p.testEax();p.jnz('infrastructure');p.jmp('finish');
  p.label('timerBudgetEnd');p.call('destroyWindows');p.jmp('deadline');
  p.label('deadline');mov('reason',1);mov('status',124);p.jmp('finish');
  p.label('infrastructure');mov('reason',3);mov('status',35);
  // Only main writes the file. On an abnormal unjoined worker, snapshot the
  // published record count once. Worker appends publish seq AFTER a full copy;
  // its later writes cannot touch the captured prefix or separate finalRecord.
  p.label('finish');p.movEax(1);p._b(0x87,0x05);p._d(a('finalizing'));p.testEax();p.jz('finishOwner');api('ExitThread',[35]);p.jmp('finish');
  p.label('finishOwner');copy('finalCount','seq');copy('finalStatus','status');api('GetCurrentThreadId');p.storeEax('finalTID');p.loadEax('ioFailed');p.testEax();p.jz('finalStatusOK');mov('finalStatus',91);p.label('finalStatusOK');
  const ff=(i,v)=>typeof v==='string'?copy(a('finalRecord')+4*i,v):mov(a('finalRecord')+4*i,v);
  ff(0,9);ff(1,'finalCount');api('GetTickCount');p.storeEax(a('finalRecord')+8);ff(3,'caseID');ff(4,'finalTID');ff(5,'finalStatus');ff(6,'reason');ff(7,'finalCount');ff(8,'mainTID');ff(9,'active');ff(10,'selftest');
  const ef=(i,v)=>typeof v==='string'?copy(a('finalFallback')+4*i,v):mov(a('finalFallback')+4*i,v);
  ef(0,7);ef(1,'finalCount');copy(a('finalFallback')+8,a('finalRecord')+8);ef(3,'caseID');ef(4,'finalTID');
  for(const [i,n]of [[5,'mainTID'],[6,'tid'],[7,'fallbackHWND'],[8,'getWait'],[9,'fallback'],[10,'fallbackBefore'],[11,'fallbackAfter'],[12,'fallbackRet'],[13,'fallbackErr'],[14,'fallbackMessage'],[17,'join'],[18,'exitOK'],[19,'exitCode'],[20,'readyResult'],[21,'thread'],[22,'signalStart'],[23,'signalContinue']])ef(i,n);ef(15,0xfab05524);ef(16,0x5524);
  p.loadEax('finalCount');p._b(0xc1,0xe0,7);p.storeEax('finalBytes');api('WriteFile',['file',a('logBuffer'),'finalBytes',a('written'),0]);p.testEax();p.jz('finalIOFailure');p.loadEax('written');p._b(0x3b,0x05);p._d(a('finalBytes'));p.jnz('finalIOFailure');
  p.loadEax('active');p.testEax();p.jz('writeCompletion');api('WriteFile',['file',a('finalFallback'),128,a('written'),0]);p.testEax();p.jz('finalIOFailure');p.loadEax('written');p.cmpEax(128);p.jnz('finalIOFailure');p.incMem(a('finalRecord')+4);p.incMem(a('finalRecord')+28);
  p.label('writeCompletion');api('WriteFile',['file',a('finalRecord'),128,a('written'),0]);p.testEax();p.jz('finalIOFailure');p.loadEax('written');p.cmpEax(128);p.jnz('finalIOFailure');p.jmp('finalFlush');
  p.label('finalIOFailure');mov('finalStatus',90);p.label('finalFlush');api('FlushFileBuffers',['file']);p.testEax();p.jnz('flushOK');mov('finalStatus',90);p.label('flushOK');api('CloseHandle',['file']);p.testEax();p.jnz('closeOK');mov('finalStatus',90);p.label('closeOK');p.label('exit');api('ExitProcess',['finalStatus']);p.jmp('exit');
  p.label('noFile');api('ExitProcess',[90]);p.jmp('noFile');

  p.label('queueWorker');p._b(0x55,0x89,0xe5,0x53,0x56,0x57,0xfc);p.call('createWindows');
  p.loadEax('filter');p.cmpEax(1);p.jnz('notFilterA');copy('filter','A');p.label('notFilterA');p.loadEax('filter');p.cmpEax(2);p.jnz('resolvedFilter');copy('filter','B');p.label('resolvedFilter');
  checked(17,'SetEvent',['ready']);checked(4,'WaitForSingleObject',['startEvent',3000]);p.loadEax('ret');p.testEax();p.jnz('workerFailure');p.loadEax('workerStatus');p.testEax();p.jnz('workerFailure');
  mov('loopCount',0);p.label('prefixLoop');p.loadEax('loopCount');p._b(0x3b,0x05);p._d(a('prefix'));br(0x83,'produceQuit');checked(5,'PostMessageA',['A',0x500,'loopCount',0x5524]);p.incMem('loopCount');p.jmp('prefixLoop');
  p.label('produceQuit');p.loadEax('producer');p.testEax();p.jnz('postQuitInstead');startCall();api('PostQuitMessage',[0xface5524]);mov('ret',0xcccccccc);api('GetLastError');p.storeEax('err');api('GetTickCount');p.storeEax('after');logAPI(6,[0xface5524]);p.jmp('quitProduced');
  p.label('postQuitInstead');p.cmpEax(1);p.jnz('postWindowQuit');mov('arg0',0);p.jmp('postQuitCall');p.label('postWindowQuit');p.cmpEax(2);p.jnz('postChildQuit');copy('arg0','B');p.jmp('postQuitCall');p.label('postChildQuit');copy('arg0','C');p.label('postQuitCall');checked(7,'PostMessageA',['arg0',0x12,0xface5524,0x5524]);
  p.label('quitProduced');checked(8,'PostMessageA',['A',0x501,0x55aa5524,0x5524]);p.call('initMsg');startCall();p.loadEax('mode');p.testEax();p.jnz('workerPeek');api('GetMessageA',[a('msg'),'filter','min','max']);p.jmp('workerRetrieved');
  p.label('workerPeek');p.cmpEax(1);p.jnz('workerPeekRemove');api('PeekMessageA',[a('msg'),'filter','min','max',0]);p.jmp('workerRetrieved');p.label('workerPeekRemove');api('PeekMessageA',[a('msg'),'filter','min','max',1]);
  p.label('workerRetrieved');endCall();copy('op','mode');p.incMem('op');p.call('logRetrieval');
  checked(9,'SetEvent',['returned']);checked(10,'WaitForSingleObject',['continueEvent',3000]);p.loadEax('ret');p.testEax();p.jnz('workerFailure');
  // Only process-owned HWNDs and current owned thread messages; no NULL-HWND
  // global pump. Two explicit ranges retain raw later queue order per scope.
  for(const filter of ['A','B','C',0xffffffff])for(const [min,max]of [[0x10,0x12],[0x400,0x501]]){typeof filter==='string'?copy('drainFilter',filter):mov('drainFilter',filter);mov('drainMin',min);mov('drainMax',max);p.call('drain');}
  p.jmp('workerCleanup');p.label('workerFailure');mov('workerStatus',35);mov('status',35);mov('reason',3);p.jmp('finish');
  p.label('workerCleanup');p.call('destroyWindows');p.loadEax('workerStatus');p._b(0x5f,0x5e,0x5b,0x5d);p.ret(4);

  p.label('createWindows');p._b(0x60);
  for(const [n,style,parent,role]of [['A',0,0,1],['B',0,0,2],['C',0x40000000,'B',3]]){
    api('CreateWindowExA',[0,cls,title,style,0,0,160,80,parent,0,'instance',0]);p.storeEax(n);p.testEax();p.jz('windowFailure');begin(4);field(5,role);field(6,n);field(7,parent);api('GetCurrentThreadId');p.storeEax(r(8));emit();
  }
  p._b(0x61);p.ret();p.label('windowFailure');mov('workerStatus',35);p._b(0x61);p.ret();
  p.label('destroyWindows');p._b(0x60);for(const n of ['C','B','A']){p.loadEax(n);p.testEax();p.jz('destroyed'+n);checked(11,'DestroyWindow',[n]);p.loadEax('ret');p.testEax();p.jnz('destroySuccess'+n);mov('workerStatus',35);p.label('destroySuccess'+n);mov(n,0);p.label('destroyed'+n);}p._b(0x61);p.ret();
  p.label('wndproc');p.jmpImport('DefWindowProcA'); // exact native stdcall16 tail-forward
  p.label('initMsg');p._b(0x60,0xbf);p._d(a('msg'));p.movEax(0xa5a5a5a5);p.movEcx(7);p._b(0xf3,0xab,0x61);p.ret();
  p.label('drain');p._b(0x60);mov('drainCount',0);p.label('drainLoop');p.call('initMsg');startCall();api('PeekMessageA',[a('msg'),'drainFilter','drainMin','drainMax',1]);endCall();mov('op',4);p.call('logRetrieval');p.loadEax('ret');p.testEax();p.jz('drainDone');p.incMem('drainCount');p.loadEax('drainCount');p.cmpEax(80);br(0x82,'drainLoop');mov('workerStatus',36);p.label('drainDone');p._b(0x61);p.ret();
  p.label('logRetrieval');p._b(0x60);begin(3);field(5,'op');field(6,'ret');field(7,'err');field(8,'before');field(9,'after');p.loadEax('op');p.cmpEax(4);p.jz('drainFilters');field(10,'filter');field(11,'min');field(12,'max');p.jmp('msgFields');p.label('drainFilters');field(10,'drainFilter');field(11,'drainMin');field(12,'drainMax');p.label('msgFields');for(let i=0;i<7;i++)copy(r(13+i),a('msg')+i*4);emit();p._b(0x61);p.ret();
  p.label('clearRecord');p._b(0x60,0xbf);p._d(a('record'));p.movEax(0);p.movEcx(32);p._b(0xf3,0xab,0x61);p.ret();
  p.label('writeRecord');p._b(0x60);p.loadEax('ioFailed');p.testEax();p.jnz('writeDone');p.loadEax('seq');p.cmpEax(4094);br(0x83,'recordLimit');copy(r(1),'seq');api('GetTickCount');p.storeEax(r(2));field(3,'caseID');api('GetCurrentThreadId');p.storeEax(r(4));p.loadEax('seq');p._b(0xc1,0xe0,7,0x05);p._d(a('logBuffer'));p._b(0x89,0xc7,0xbe);p._d(a('record'));p.movEcx(32);p._b(0xf3,0xa5);p.incMem('seq');p.jmp('writeDone');p.label('recordLimit');mov('ioFailed',1);p.label('writeDone');p._b(0x61);p.ret();
  return {image:p.build('entry'),pe:p};
}

function decode(bytes){
  if(bytes.length%128)throw Error('partial record');if(bytes.length>4096*128)throw Error('record bound');
  const rows=[];for(let off=0;off<bytes.length;off+=128){const r=Array.from({length:32},(_,i)=>bytes.readUInt32LE(off+i*4));if(r[1]!==rows.length)throw Error('sequence');if(!SCHEMA.kinds[r[0]])throw Error('unknown kind');rows.push(r);}
  if(rows[0]?.[0]!==1||rows[0][5]!==1||rows[0][6]!==128||rows[0][7]!==4096||rows[0][8]!==55000)throw Error('header');
  if(rows.at(-1)?.[0]!==9)throw Error('missing completion');return rows;
}
const README=`QueueWindows5524: authored process-owned Windows queue/timer reference\r
No native answers are embedded. This packet does not change emulator semantics.\r
Copy this entire packet into a fresh short local directory on the owner's REAL\r
Windows98 VM. Run Q5524.EXE once. No compiler, Node, installer, supplied OS DLL,\r
game, network, registry/settings, clipboard, hooks or input automation is needed.\r
Windows supplies KERNEL32/USER32; VERSION is optional metadata only.\r
No manual input is needed. All experiment windows are hidden and clearly titled.\r
Program budget: 55s checked between bounded steps, <=60s intended total; owner\r
outer limit 75s. If still running at 75s, close/stop this owned program using the\r
VM normally and report failure; never treat an incomplete log as an answer.\r
It exclusively creates Q5524OUT beside the EXE, then CREATE_NEW Q5524.LOG.\r
Existing directory/file causes exit90, no overwrite. Use a fresh copy for reruns.\r
Return Q5524OUT\\Q5524.LOG unchanged plus exit status/elapsed time if available.\r
Maximum log: 4096 records x128 bytes=524288 bytes. SCHEMA.JSON explains DWORDs.\r
Completion status0 means completed protocol, NOT Windows compatibility PASS.\r
FlushFileBuffers and CloseHandle precede ExitProcess; IO failure exits90.\r
\r
Each queue case creates one owned thread and hidden A/B/C windows; C is B's\r
child, A is an unrelated top-level window on that same owned thread. Main is\r
the fallback sender. No broadcast, foreign window/thread, or global pump exists.\r
PostQuitMessage is distinct from PostMessage(NULL/B/C,WM_QUIT). Microsoft says\r
not to use PostMessage for WM_QUIT: those deliberately retained ambiguous\r
cases are characterization, not approved app usage or documented predictions.\r
Every API call/MSG is raw; zero Get result alone is not proof of quit delivery.\r
Get is on the owned worker: main waits returned event200ms, then posts an own\r
matching message (0x400 excluded range,0x10 containing) with wParam FAB05524,\r
lParam5524. NULL/-1 filters use optional PostThreadMessageA; missing API skips\r
those NULL/thread-only queue cases with UNAVAILABLE (including Peek, since\r
infrastructure fallback must also be safe). Others use own-HWND PostMessage.\r
Main then signals continuation and waits thread<=2000ms. Worker waits start/\r
continuation<=3000ms, destroys own windows and returns stdcall4. Main logs\r
fallback source/target/ticks/return/error/wait/join/exit. A fallback is not a\r
WM_QUIT success. Races are visible: fallback can remain in later queue output.\r
Workers append only into a bounded memory log; main normally writes the file.\r
4094 data records reserve two slots for emergency fallback and completion.\r
On infrastructure failure, flushed completion status35 and ExitProcess end the\r
owned process (active=1 explicitly means worker not naturally joined). A\r
separate main-only emergency buffer preserves the fallback report even if\r
the worker is stuck. Only fully copied/published records enter the prefix. No\r
TerminateThread, delayed orphan, external endpoint, or unattended live scope.\r
An expired worker synchronization wait aborts the entire process through the\r
same flush/close/ExitProcess path; it never releases its HWNDs or thread ID\r
while a late main fallback could still post. Such failure is not an answer;\r
an atomic exchange on authored process-owned storage admits one finalizer. A\r
losing owned thread returns through ExitThread; the winner closes the process.\r
Prefix sizes3/66 reproduce the exact conflicting5512 public post sequences.\r
Ring/wrapped collapse to the same API sequence; native ring position is not\r
publicly controllable. CASES.JSON maps all nine conflicts to six native cases.\r
No native ring/overflow implementation is alleged. Later snapshots use only own\r
HWNDs or thread-only messages, max80 calls per scope, quit then authored range;\r
they preserve order within each scope, not an asserted global FIFO merge. The\r
0x10..0x12 range includes both quit and a containing-range fallback left queued.\r
Raw MSG HWNDs map via role records; seven DWORDs include incidental MSG points,\r
not sampled user input. Do not interact with probe windows.\r
\r
Timers use the main thread's documented owned B HWND, NULL TIMERPROC and a\r
distinct explicit ID. Inputs0/1/9/10/55/65535/7FFFFFFE/7FFFFFFF/80000000/FFFFFFFF\r
are UINT bit patterns. -1/2^32 aliases in5512 add no different public argument.\r
At most4 matching deliveries or600ms each; sample actual return/MSG/ticks and\r
KillTimer(original HWND,original ID), then bounded later WM_TIMER retrieval.\r
Zero deliveries is NOTOBSERVED, not proof of clamping or infinite wait. Public\r
APIs do not expose Windows' stored timer interval. Tick128xSleep(1) context\r
records minimum positive observed delta; this is scheduling/VM jitter context,\r
NOT a forced resolution or precise hardware timer measurement. No timeBeginPeriod\r
or system-setting changes. OS/build/CSD and actual USER32 file version are\r
logged; modern Windows answers are specific to their reported version.\r
Unmeasured: exact stored interval, long high-input expiration, every adjacent\r
11/54/56 boundary, replacement/capacity/thread timer/TIMERPROC, A/W parity,\r
Win16, OS internal storage layout, original-game behavior.\r
\r
Reproduce byte-identical packet on development machine with Node24:\r
node tools/gen-queue-timer-reference.cjs NEW_NONEXISTENT_DIRECTORY\r
The included tools/gen-queue-timer-reference.cjs and test/helpers/mini-pe.js\r
are sufficient; no external compiler. SHA256SUMS covers EXE/source/schema/\r
inventory/README/request; SHA256SUMS.sha256 seals the manifest itself.\r
For protocol validation only, Q5524.EXE /selftest skips all native experiments.\r
Never submit selftest/emulator output as a native Windows reference.\r
Primary Microsoft interfaces/case intent are linked in SCHEMA.JSON. Modern docs\r
do not establish Windows98 outcomes. Root reviews sealed packet before any\r
owner request. This worker sends no Telegram.\r
`;
function generate(directory){
  fs.mkdirSync(directory); // exclusive NEW directory, no recursive reuse
  const files=[['Q5524.EXE',makeProbe().image],['SCHEMA.JSON',JSON.stringify(SCHEMA,null,2)+'\n'],['CASES.JSON',JSON.stringify({queue:QUEUE_CASES,timers:TIMER_CASES,retainedConflicts:{timer:TIMER_CONFLICT_MAP,quit:CONFLICT_MAP},nativeAnswers:'UNANSWERED'},null,2)+'\n'],['README.txt',README],['owner-request.txt','After root review: please run Q5524.EXE once in a fresh directory on your real Windows98 VM (no input needed, <=60s internal,75s outer). Return Q5524OUT\\Q5524.LOG unchanged and any failure/elapsed/exit information. Modern Windows output must retain its OS version. No native results are claimed yet.\r\n'],['tools/gen-queue-timer-reference.cjs',fs.readFileSync(__filename)],['test/helpers/mini-pe.js',fs.readFileSync(path.join(__dirname,'../test/helpers/mini-pe.js'))]];
  const manifest=[];for(const [name,value]of files){const bytes=Buffer.isBuffer(value)?value:Buffer.from(value);fs.mkdirSync(path.dirname(path.join(directory,name)),{recursive:true});fs.writeFileSync(path.join(directory,name),bytes,{flag:'wx'});manifest.push({file:name,bytes:bytes.length,sha256:sha(bytes)});}
  const sums=Buffer.from(manifest.map(r=>r.sha256+'  '+r.file).join('\n')+'\n');fs.writeFileSync(path.join(directory,'SHA256SUMS'),sums,{flag:'wx'});fs.writeFileSync(path.join(directory,'SHA256SUMS.sha256'),sha(sums)+'  SHA256SUMS\n',{flag:'wx'});return manifest;
}
if(require.main===module){if(process.argv.length!==3)throw Error('usage: node tools/gen-queue-timer-reference.cjs NEW_NONEXISTENT_DIRECTORY');console.log(JSON.stringify(generate(path.resolve(process.argv[2])),null,2));}
module.exports={makeProbe,generate,decode,SCHEMA,QUEUE_CASES,TIMER_CASES,CONFLICT_MAP,TIMER_CONFLICT_MAP,IMPORTS};
