#!/usr/bin/env node
'use strict';
// Explicit finite deadline for the full512 Caesar ACTIVE window. Changes only
// the requested native deadline; duration/count admission and qualification
// remain with perf-suite and perf-compressed-measurement.
const path=require('node:path'),perf=require('./perf-suite.js');
const gzip=require('./wasm-replay/gzip-native.cjs');
const longer=require('./wasm-replay/gzip-native-caesar.cjs');
gzip.runNative=options=>longer.runNative({...options,...(options.timeoutMs===900000?{timeoutMs:6600000}:{})});
module.exports=perf;
if(require.main===module){
  const preload='--require='+path.resolve(__filename);
  process.env.NODE_OPTIONS=[process.env.NODE_OPTIONS||'',preload].filter(Boolean).join(' ');
  perf.main().catch(error=>{console.error('caesar perf-suite: '+error.message);process.exitCode=1;});
}
