'use strict';
// Diagnostic-only regression. Default is source-only; --runtime=MODE --out=DIR
// runs an authored finite PE through the current CLI under native supervision.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

if (process.env.CLI5808_OBSERVE) {
  const wt = require('node:worker_threads'), Module = require('node:module');
  const file = path.join(process.env.CLI5808_OBSERVE, `clock-${process.pid}-${wt.threadId}.jsonl`);
  const emit = row => fs.appendFileSync(file, JSON.stringify({pid: process.pid, thread: wt.threadId, ...row})+'\n');
  const seen = new Set();
  for (const ext of ['.js', '.json', '.node']) {
    const compile = Module._extensions[ext];
    Module._extensions[ext] = function(module, filename) {
      if (!seen.has(filename)) {
        seen.add(filename); const bytes = fs.readFileSync(filename);
        emit({type: 'source', file: filename, bytes: bytes.length, sha256: sha(bytes)});
      }
      return compile.apply(this, arguments);
    };
  }
  let actualClock, real = false;
  const clock = require('../lib/batch-clock');
  for (const name of ['createBatchClock', 'createServiceClock']) {
    const create = clock[name];
    clock[name] = function(...args) {
      actualClock = create.apply(this, args);
      emit({type: 'selected', factory: name, rate: actualClock.service?.blocksPerSecond ?? null,
        epoch: actualClock.epoch ?? null});
      return actualClock;
    };
  }
  const guest = require('../lib/guest-clock'), create = guest.createGuestClockSource;
  guest.createGuestClockSource = function(options) {
    const result = create.apply(this, arguments); real = result.realTicks;
    emit({type: 'guest-source', real}); return result;
  };
  const trace = require('./input-consumption-trace'), make = trace.createInputConsumptionTrace;
  trace.createInputConsumptionTrace = function(options) {
    const snapshot = options.snapshot;
    return make({...options, snapshot() {
      const value = snapshot(); // exactly the production read, with no second clock read
      const service = actualClock.service;
      const totals = service ? new BigInt64Array(service.buffer, service.byteOffset, 2) : null;
      emit({type: 'snapshot', value, actual: real ? 'real' : service ? 'service' : 'batch',
        rate: service?.blocksPerSecond ?? null,
        blocks: totals ? Atomics.load(totals, 0).toString() : null,
        pausedMs: totals ? Atomics.load(totals, 1).toString() : actualClock.state.pausedMs,
        epoch: actualClock.epoch ?? null});
      return value;
    }});
  };
} else {
  const source = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const slice = (a,b) => {
    const start = source.indexOf(a), end = source.indexOf(b,start);
    assert(start >= 0 && end > start, a); return source.slice(start,end);
  };
  function semanticChecks(text = source) {
    const start = text.indexOf('  const clockMode = getArg(');
    const end = text.indexOf('  // Every OTHER import table',start);
    assert(start >= 0 && end > start);
    const parsers = slice('const getArg = (name, def) => {', 'const getArgs = name => {');
    const selection = text.slice(start,end);
    const cases = [
      [[],null,null,'service'], [['--clock=service'],null,null,'service'],
      [['--clock=batch'],null,null,'batch'], [['--tick-ms-per-batch=7'],null,null,'batch'],
      [[],{cliTickMsPerBatch:3},null,'batch'],
      [[],null,{factor:0.1,maxMs:10000,endOn:'none'},'batch'],
      [['--clock=service'],{cliTickMsPerBatch:3},null,'service'],
      [['--real-ticks'],null,null,'real'], [['--real-ticks','--clock=batch'],null,null,'real'],
    ];
    for (const [args,app,startup,expected] of cases) {
      const logs = [], clocks = require('../lib/batch-clock');
      let probes=0, publishes=0;
      const c = {args,APP_ENTRY:app,STARTUP_CLOCK_CFG:startup,TICK_MS_PER_BATCH:7,tickCallStepMs:1,
        REAL_TICKS:args.includes('--real-ticks'),WORKER_THREADS:false,gameplayBench:null,
        ...clocks,...require('../lib/startup-clock'),
        createGuestClockSource: options => {
          const g = require('../lib/guest-clock').createGuestClockSource({...options,now:()=>1234});
          const ticks=g.ticks, publish=g.publish;
          g.ticks=()=>{probes++;return ticks();}; g.publish=()=>{publishes++;return publish();}; return g;
        },createInputConsumptionTrace:require('./input-consumption-trace').createInputConsumptionTrace,
        TRACE_INPUT_DISPATCH:true,TIME_SCALE:1,CLOCK_ORIGIN:1000,DX_LOCK_PAUSE:{},VBLANK:{},
        ctx:{sharedAudio:{}},h:{},logs,console:{log(){}},
        hasFlag:name=>args.includes('--'+name),Date:{now:()=>1234}};
      vm.createContext(c);
      vm.runInContext(parsers+selection+'\nglobalThis.api={batchClock,guestClock,inputConsumptionTrace,clockMode};',c);
      const {batchClock:b,guestClock:g,inputConsumptionTrace:t}=c.api;
      assert.equal(g.realTicks ? 'real' : b.service ? 'service' : 'batch',expected);
      b.state.batch=9;
      if(b.service) { Atomics.store(new BigInt64Array(b.service.buffer,b.service.byteOffset,2),0,12345n); }
      const before=JSON.stringify(b.state), p=probes;
      t.schedule({batch:2}); const evt=t.enqueue({msg:256,wParam:65,lParam:1},{batch:2});
      t.dequeue(evt,'pending');t.route(0,0);t.dispatch('DispatchMessageA',0,256,65,1);
      assert.equal(probes,p);assert.equal(JSON.stringify(b.state),before);
      assert.equal(logs.length,5);
      for(const row of logs) assert.match(row,new RegExp(' clock='+expected+' '));
      if(expected==='service') assert(logs.every(row=>row.includes('guestMs=2469 ')));
      const reads=publishes;
      const quiet=require('./input-consumption-trace').createInputConsumptionTrace({enabled:false,logs,snapshot:()=>{throw Error('disabled read');}});
      assert.equal(quiet.observeTicks(g.ticks),g.ticks);
      quiet.schedule({});quiet.dequeue(evt,'pending');quiet.dispatch('DispatchMessageW',0,256,65,1);
      assert.equal(publishes,reads);
    }
  }

  async function runtime(mode, out) {
    const {spawn}=require('node:child_process'), {MiniPe}=require('./helpers/mini-pe');
    fs.mkdirSync(out,{recursive:true}); const workers=path.join(out,'workers');fs.mkdirSync(workers);
    const pe=new MiniPe({imports:{'kernel32.dll':['GetTickCount','QueryPerformanceCounter','Sleep','ExitProcess'],
      'winmm.dll':['timeGetTime'],'user32.dll':['PeekMessageA','DispatchMessageA']}});
    pe.data('remaining',Buffer.from([16,0,0,0]));pe.data('tick',4);pe.data('time',4);pe.data('qpc',8);pe.data('msg',32);
    pe.label('entry');pe.label('loop');
    pe.callImport('GetTickCount');pe.storeEax('tick');pe.callImport('timeGetTime');pe.storeEax('time');
    pe.pushData('qpc');pe.callImport('QueryPerformanceCounter');
    pe.push(1);pe.push(0);pe.push(0);pe.push(0);pe.pushData('msg');pe.callImport('PeekMessageA');
    pe.testEax();pe.jz('sleep');pe.pushData('msg');pe.callImport('DispatchMessageA');
    pe.label('sleep');pe.push(1);pe.callImport('Sleep');pe.loadEax('remaining');pe._b(0x48);pe.storeEax('remaining');
    pe.testEax();pe.jnz('loop');pe.push(0);pe.callImport('ExitProcess');
    const bytes=pe.build('entry'),exe=path.join(out,'clock.exe');fs.writeFileSync(exe,bytes);
    const options={auto:[],service:['--clock=service'],batch:['--clock=batch'],tick:['--tick-ms-per-batch=7'],
      startup:['--startup-clock=0.1:10000:none'],real:['--real-ticks']}[mode];assert(options,mode);
    const wasm=path.resolve(process.env.CLI5808_WASM||'build/wine-assembly.wasm');
    const args=['test/run.js','--exe='+exe,'--wasm='+wasm,'--no-build','--no-renderer','--no-audio',
      '--quiet-api','--quiet-blocks','--trace-input-dispatch','--batch-size=100','--max-batches=200',
      '--dump=0x'+pe.addr('remaining').toString(16)+':56',
      '--max-seconds=10','--stuck-after=0','--entropy-seed=5808','--input=2:0x100:65:1,4:0x101:65:3221225473',...options];
    const pins=Object.fromEntries(['test/run.js','test/input-consumption-trace.js','lib/batch-clock.js','lib/guest-clock.js',
      'lib/startup-clock.js','lib/process-boot.js',path.relative(root,__filename),'test/helpers/mini-pe.js',
      'test/helpers/cli-worker-observer.cjs'].map(f=>[f,sha(fs.readFileSync(path.join(root,f)))]));
    fs.writeFileSync(path.join(out,'identity.json'),JSON.stringify({args,node:process.version,module:sha(fs.readFileSync(wasm)),fixture:sha(bytes),pins},null,2));
    const mem=Number(fs.readFileSync('/proc/meminfo','utf8').match(/^MemAvailable:\s+(\d+)/m)[1]);
    const disk=fs.statfsSync('/home');assert(mem>=2500*1024&&disk.bavail*disk.bsize>1560000000,'resource floor');
    let terminal,stdout='',stderr='';const attempts=[];
    for(const slot of [1,2,3]) {
      const now=Date.now()/1000;
      const child=spawn('flock',['-n','-E','75',`/tmp/wine-emu-slot-${slot}.lock`,process.execPath,
        'tools/native-supervise.cjs',path.join(out,'native'),String(now+25),String(now+32),'--grace=2',
        '--disk-path=/home','--disk-min-free=1560000000','--',process.execPath,...args],{cwd:root,
        env:{...process.env,WINE_RUN_EXTRA_ARGS:'',CLI5808_OBSERVE:workers,CLI_WORKER_RECEIPTS:workers,
          NODE_OPTIONS:'--require='+path.join(root,'test/helpers/cli-worker-observer.cjs')+' --require='+__filename},stdio:['ignore','pipe','pipe']});
      let start=null;try{start=fs.readFileSync('/proc/'+child.pid+'/stat','utf8').split(') ')[1].split(' ')[19];}catch{}
      child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
      terminal=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({pid:child.pid,start,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded}));});
      attempts.push({slot,...terminal});if(terminal.code!==75)break;
    }
    fs.writeFileSync(path.join(out,'stdout.log'),stdout);fs.writeFileSync(path.join(out,'stderr.log'),stderr);
    fs.writeFileSync(path.join(out,'terminal.json'),JSON.stringify({terminal,attempts},null,2));
    if(terminal.code===75){process.exitCode=75;return;}
    assert(terminal.stdoutEOF&&terminal.stderrEOF);assert.equal(terminal.code,0,stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(out,'native/receipt.json'))).leaked,false);
    assert.match(stdout,/PE loaded\. Entry: 0x[0-9a-f]{8}/);assert.match(stdout,/\[Exit\] code=0/);
    assert.doesNotMatch(stdout+stderr,/CRASH|\[max-seconds\]/);
    const rows=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
    for(const row of rows.filter(r=>r.type==='source'))assert.equal(sha(fs.readFileSync(row.file)),row.sha256,'source stable '+row.file);
    const joined=rows.filter(r=>r.type==='parent-exit').flatMap(r=>r.rows);assert(joined.length);
    for(const w of joined){assert.notEqual(w.exit,null);assert(w.joins.length,w.label);}
    const snapshots=rows.filter(r=>r.type==='snapshot');assert(snapshots.length>=2);
    const actual=[...new Set(snapshots.map(r=>r.actual))];assert.equal(actual.length,1);
    if(actual[0]==='service')for(const s of snapshots){
      assert.equal(s.rate,5000);assert.equal(s.value.guestMs,Number((BigInt(s.blocks)*1000n/BigInt(s.rate)+BigInt(s.pausedMs))&0x7fffffffn));
    }
    const summary={mode,actual:actual[0],reported:[...new Set(snapshots.map(r=>r.value.clock))],
      snapshots,workers:joined,fixture:sha(bytes),module:sha(fs.readFileSync(wasm))};
    fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
    assert.deepEqual(summary.reported,actual,'public trace clock agrees with selected runtime object');
    for(const prefix of ['input-schedule','input-dequeue','dispatch-input'])assert.match(stdout,new RegExp('\\['+prefix+'\\].* clock='+actual[0]+' '));
    console.log('PASS current CLI '+mode+' actual='+actual[0]+' fixture='+sha(bytes));
  }
  const mode=process.argv.find(a=>a.startsWith('--runtime='))?.split('=')[1];
  if(mode) runtime(mode,path.resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||'')).catch(e=>{console.error(e.stack);process.exitCode=1;});
  else {
    semanticChecks();
    const original="clock: guestClock.realTicks ? 'real' : 'batch',";
    const fixed="clock: guestClock.realTicks ? 'real' : batchClock.service ? 'service' : 'batch',";
    assert(source.includes(fixed),'production reporter hunk');
    for(const mutant of [original,"clock: 'service',","clock: guestClock.realTicks ? 'real' : 'service',",
      "clock: batchClock.service ? 'batch' : 'real',"])
      assert.throws(()=>semanticChecks(source.replace(fixed,mutant)),/clock=/,'semantic mode mutant rejected');
    console.log('PASS production selection/reporting, default/explicit/registered/tick/startup/real, unchanged clock state, disabled fast path and four semantic mutants');
  }
}
