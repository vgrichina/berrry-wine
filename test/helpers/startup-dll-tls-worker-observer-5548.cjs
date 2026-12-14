'use strict';
// Passive actual guest Worker exit and terminate-Promise receipts. No timers,
// process liveness keeper, shutdown action or emulated completion.
if(process.env.DLL_TLS_WORKER_RECEIPTS){
  const fs=require('node:fs'),path=require('node:path'),wt=require('node:worker_threads'),Original=wt.Worker;
  const emit=e=>fs.appendFileSync(path.join(process.env.DLL_TLS_WORKER_RECEIPTS,`${process.pid}-${wt.threadId}.jsonl`),JSON.stringify({pid:process.pid,observer:wt.threadId,...e})+'\n');
  wt.Worker=class extends Original {
    constructor(source,options){super(source,options);this.observedId=this.threadId;this.observedGuest=/guest-worker\.js$/.test(String(source));if(this.observedGuest){emit({type:'created',id:this.observedId,source:String(source)});this.once('exit',code=>emit({type:'exit',id:this.observedId,code}));}}
    terminate(){const promise=super.terminate();if(this.observedGuest)promise.then(code=>emit({type:'joined',id:this.observedId,code}));return promise;}
  };
}
