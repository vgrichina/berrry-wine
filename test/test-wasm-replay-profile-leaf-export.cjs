'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const P = require('../tools/wasm-replay-profile.cjs');
test('native postprocessor exports sampled leaves without expanding recorded callchains', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'warp-leaf-export-')),oldPath=process.env.PATH;
  try {
    process.env.PATH=dir;
    fs.writeFileSync(path.join(dir,'perf'),`#!${process.execPath}
const fs=require('fs'),a=process.argv.slice(2);
if(a[0]==='inject')fs.writeFileSync(a[a.indexOf('-o')+1],'injected fixture');
else if(!a.includes('--hide-call-graph'))process.exitCode=81;
else process.stdout.write('js 17/17 10.001: 100 cpu-clock:u: aabb [unknown] ([unknown])\\n');
`,{mode:0o700});
    const result=await P.postProcess({output:dir,enginePid:17,map:{functions:[]}});
    assert.equal(result.samples,1);assert.equal(result.period,100);
    assert.equal(result.rows[0].category,'unattributed');
    const receipt=JSON.parse(fs.readFileSync(path.join(dir,'script.json')));
    assert.equal(receipt.ok,true);assert.equal(receipt.maxBytes,32*1024*1024);
    assert.equal(receipt.signal,null);assert.equal(receipt.error,null);
    assert.equal(receipt.timedOut,false);assert.equal(receipt.outputLimit,false);
    assert.deepEqual(receipt.args,['script','--hide-call-graph','-i',path.join(dir,'perf.jitted.data'),'-F','comm,pid,tid,time,period,event,ip,sym,dso']);
    assert.equal(fs.readFileSync(path.join(dir,'samples.txt'),'utf8'),'js 17/17 10.001: 100 cpu-clock:u: aabb [unknown] ([unknown])\n');
  } finally {process.env.PATH=oldPath;fs.rmSync(dir,{recursive:true,force:true});}
});

test('native postprocessor resolves relative output before changing perf working directory', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'warp-leaf-relative-')),oldPath=process.env.PATH;
  try {
    process.env.PATH=dir;
    fs.writeFileSync(path.join(dir,'perf'),`#!${process.execPath}
const fs=require('fs'),a=process.argv.slice(2);
// Both commands must read the actual input relative to their own cwd.
fs.readFileSync(a[a.indexOf('-i')+1]);
if(a[0]==='inject')fs.writeFileSync(a[a.indexOf('-o')+1],'injected native input');
else if(!a.includes('--hide-call-graph'))process.exitCode=81;
else process.stdout.write('js 17/17 10.001: 100 cpu-clock:u: aabb [unknown] ([unknown])\\n');
`,{mode:0o700});
    const output=path.join(dir,'nested','capture');fs.mkdirSync(output,{recursive:true});
    fs.writeFileSync(path.join(output,'perf.data'),'original raw callchains');
    const relative=path.relative(process.cwd(),output);
    const result=await P.postProcess({output:relative,enginePid:17,map:{functions:[]}});
    assert.equal(result.samples,1);assert.equal(result.period,100);
    assert.equal(fs.readFileSync(path.join(output,'perf.data'),'utf8'),'original raw callchains');
    for(const prefix of ['inject','script']) {
      const receipt=JSON.parse(fs.readFileSync(path.join(output,prefix+'.json')));
      assert.equal(receipt.ok,true);assert.equal(receipt.maxBytes,32*1024*1024);
      assert.equal(receipt.timedOut,false);assert.equal(receipt.outputLimit,false);
    }
    assert.equal(fs.existsSync(path.join(output,'samples.txt')),true);
  } finally {process.env.PATH=oldPath;fs.rmSync(dir,{recursive:true,force:true});}
});
