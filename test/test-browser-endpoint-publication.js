'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {Lifecycle, launchChrome, StartupCancelled} = require('../tools/browser-startup-lifecycle.cjs');

// A real owned child publishes its endpoint in separate filesystem writes.
// This models startup publication without a browser, network or guest program.
const fixture = `#!${process.execPath}
const fs=require('node:fs'),path=require('node:path');
const dir=process.argv.find(a=>a.startsWith('--user-data-dir=')).slice(16);
const file=path.join(dir,'DevToolsActivePort'),mode=process.env.ENDPOINT_FIXTURE_MODE;
fs.writeFileSync(file,mode==='partial'?'12345\\n':'');
if(mode==='partial'||mode==='empty')setTimeout(()=>fs.writeFileSync(file,'12345\\n/devtools/browser/owned-fixture'),80);
if(mode==='exit')setTimeout(()=>process.exit(7),40);
setInterval(()=>{},1000);
`;
async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-endpoint-test-'));
  const executablePath = path.join(root, 'chrome-fixture.cjs');
  fs.writeFileSync(executablePath, fixture, {mode:0o700});
  try {
    for (const mode of ['partial','empty','cancel','deadline','exit']) {
      const directory = path.join(root, mode); fs.mkdirSync(directory);
      let owned, cancelTimer;
      const events = [], deadline = Date.now() + (mode==='deadline'?250:3000);
      const lifecycle = new Lifecycle({cancelFile:path.join(directory,'cancel'),deadline,floor:null,record:e=>events.push(e)});
      const started = Date.now(); let caught;
      try {
        if(mode==='cancel')cancelTimer=setTimeout(()=>fs.writeFileSync(lifecycle.cancelFile,'fixture cancel'),150);
        const result = await launchChrome(lifecycle,{directory,executablePath,
          env:{...process.env,ENDPOINT_FIXTURE_MODE:mode},adopt:v=>{owned=v;}});
        assert(['partial','empty'].includes(mode),'incomplete endpoint must never connect');
        assert.equal(result,owned); assert.equal(result.url,'ws://127.0.0.1:12345/devtools/browser/owned-fixture');
        assert(Date.now()-started>=80,'must await complete publication');
      } catch(error) { caught=error; }
      finally {
        clearTimeout(cancelTimer); assert(owned,'spawn must be owned before readiness');
        const joined=await owned.stop(1000);
        assert(joined.actualWait&&joined.stdoutEOF&&joined.stderrEOF,'real child close and both EOFs');
      }
      if(['partial','empty'].includes(mode))assert.ifError(caught);
      else {
        assert(caught,'incomplete publication must fail closed');
        if(mode==='cancel'||mode==='deadline')assert(caught instanceof StartupCancelled,caught.stack);
        else assert.match(caught.message,/startup failed/);
        assert.equal(owned.url,undefined);
      }
      assert(Date.now()-started<3500,'original deadline stays bounded');
      assert(events.some(e=>e.phase==='chrome:endpoint-sleep'));
      console.log('PASS endpoint publication '+mode);
    }
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
