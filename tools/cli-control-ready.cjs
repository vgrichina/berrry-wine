'use strict';
const net = require('node:net');
const { spawn } = require('node:child_process');
const { StringDecoder } = require('node:string_decoder');
const { performance } = require('node:perf_hooks');
const proc = require('./native-proc.cjs');

// One fresh ephemeral reservation, one child, one owning stdout marker. The
// reservation is released immediately before spawn; the kernel socket check
// closes that handoff race without ever probing an unowned HTTP endpoint.
async function startCli({ args, command = process.execPath, spawnOptions = {},
  startupMs = 30000, commandMs = 6000, maxLineBytes = 65536,
  maxResponseBytes = 1048576, signal, onStdout = () => {}, onStderr = () => {} }) {
  for (const [k,v] of Object.entries({startupMs,commandMs,maxLineBytes,maxResponseBytes}))
    if (!Number.isSafeInteger(v) || v <= 0 || v > 2147483647) throw TypeError(k + ' out of range');
  if (typeof args !== 'function') throw TypeError('args(port) required');
  if (spawnOptions.detached || spawnOptions.stdio || spawnOptions.shell) throw Error('helper owns child group and stdio');
  if (signal?.aborted) throw Error('CLI cancelled before reservation');
  const reservation = net.createServer();
  await new Promise((resolve,reject) => {
    reservation.once('error',reject); reservation.listen(0,'127.0.0.1',resolve);
  });
  const port = reservation.address().port;
  let argv;
  try { argv = args(port); if (!Array.isArray(argv) || argv.some(x=>typeof x!=='string')) throw TypeError('literal argv required'); }
  finally { await new Promise((resolve,reject)=>reservation.close(e=>e?reject(e):resolve())); }
  if (signal?.aborted) throw Error('CLI cancelled before spawn');
  const child = spawn(command,argv,{...spawnOptions,stdio:['ignore','pipe','pipe']});
  let first = null, identity, socket = null, seen = false, admitted = false, quitting = false, closed = false, busy = false;
  let resolveReady, rejectReady, timer;
  const ready = new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  ready.catch(()=>{});
  const fail = error => { first ??= error; rejectReady(first); return first; };
  const deadline = performance.now()+startupMs;
  function verify() {
    if (!identity || proc.token(child.pid)!==identity.startToken || proc.parentPid(child.pid)!==process.pid || proc.pgid(child.pid)!==identity.pgid)
      throw Error('CLI process identity changed');
    const current = proc.listener(child.pid,port);
    if (!current.owned || socket && current.inode!==socket.inode) throw Error('CLI listener not owned by exact child');
    return current;
  }
  child.once('spawn',()=>{
    try { identity={pid:child.pid,startToken:proc.token(child.pid),pgid:proc.pgid(child.pid),port}; }
    catch(e){fail(e);}
  });
  const decoder = new StringDecoder('utf8'); let line = '', bytes = 0;
  function stdout(chunk) {
    try {
      const text = decoder.write(chunk);
      for (const c of text) {
        if (c!=='\n') { bytes+=Buffer.byteLength(c); if(bytes>maxLineBytes)throw Error('CLI stdout line limit'); line+=c; continue; }
        const complete=line.replace(/\r$/,'');line='';bytes=0;
        if (!complete.startsWith('[control] listening')) continue;
        if (seen) throw Error('duplicate CLI READY');
        seen=true;
        if (complete!==`[control] listening on http://127.0.0.1:${port}/ctl`) throw Error('wrong CLI READY endpoint');
        if (performance.now()>=deadline) throw Error('CLI startup deadline');
        socket=verify(); if(first)throw first;
        admitted=true; clearTimeout(timer); resolveReady({...identity,socket,readyAt:Date.now()});
      }
    } catch(e){fail(e);}
    try { onStdout(chunk); } catch(e){fail(e);}
  }
  child.stdout.on('data',stdout);
  child.stderr.on('data',chunk=>{try{onStderr(chunk);}catch(e){fail(e);}});
  for (const stream of [child.stdout,child.stderr]) {
    stream.once('error',fail);
    stream.once('end',()=>{if(!quitting)fail(Error('CLI EOF before quit'));});
  }
  child.once('error',fail);
  child.once('exit',()=>{if(!quitting)fail(Error('CLI exit before quit'));});
  const joined = new Promise(resolve=>child.once('close',(code,signal)=>{
    closed=true;clearTimeout(timer);signalSource?.removeEventListener('abort',cancel);
    resolve({pid:child.pid,code,signal,stdoutEOF:child.stdout.readableEnded,stderrEOF:child.stderr.readableEnded});
  }));
  const signalSource=signal;
  const cancel=()=>fail(Error('CLI cancelled'));
  signal?.addEventListener('abort',cancel,{once:true}); if(signal?.aborted)cancel();
  timer=setTimeout(()=>fail(Error('CLI startup deadline')),startupMs);
  async function request(body, { negative = false } = {}) {
    await ready; // Every command, including an immediate caller, shares this gate.
    if(first)throw first;
    if(closed||quitting)throw fail(Error('CLI scope closed'));
    if(busy)throw fail(Error('CLI command already pending'));
    busy=true;
    try {
      verify(); if(first)throw first;
      const response=await fetch(`http://127.0.0.1:${port}/ctl`,{method:'POST',body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(commandMs)]):AbortSignal.timeout(commandMs)});
      const chunks=[];let size=0;
      for await(const b of response.body){size+=b.length;if(size>maxResponseBytes)throw Error('CLI response limit');chunks.push(b);}
      if(!response.ok)throw Error('CLI HTTP '+response.status);
      const reply=JSON.parse(Buffer.concat(chunks).toString());
      if(first)throw first;
      if(!reply.ok&&!negative)throw Error(reply.error||'CLI command failed');
      if(body.action==='quit'&&reply.ok)quitting=true;
      return negative?reply:reply.value;
    }catch(e){throw fail(e);}finally{busy=false;}
  }
  // Cleanup belongs to the native supervisor/caller. Never signal an endpoint
  // discovered through a port, and never retry a failed command.
  return {child,port,ready,request,joined,failure:()=>first,identity:()=>identity};
}
module.exports={startCli};
