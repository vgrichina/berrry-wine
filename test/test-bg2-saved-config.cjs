'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {construct, verify} = require('../tools/bg2-saved-config.cjs');
const session = require('../lib/snapshot/session');
const moduleBytes = Buffer.from('synthetic module identity');
const args = construct({autosaveDirectory:'/fixtures/autosave', wasm:'/fixtures/original.wasm', snapshot:'/fixtures/original.wasnap'});
const mounts = ['baldur.bmp','baldur.gam','baldur.sav','portrt0.bmp','portrt1.bmp','worldmap.wmp']
  .map(f => '--vfs-mount=/fixtures/autosave/' + f + '=c:\\save\\000000000-auto-save\\' + f);
const metadata = {moduleSha:crypto.createHash('sha256').update(moduleBytes).digest('hex'),
  fingerprint:['--app=baldurs_gate2_demo','--batch-size=100000','--clock=batch','--screen=800x600','--tick-ms-per-batch=10', ...mounts]};
const check = (a = args, b = moduleBytes) => verify({args:a,metadata,moduleBytes:b,session});
assert.deepEqual(check().fingerprint, metadata.fingerprint);
assert.equal(args.filter(a=>a.startsWith('--vfs-mount=')).length,6);
assert.deepEqual(check([...args,'--control=2345','--max-seconds=5']).fingerprint,metadata.fingerprint);
assert.throws(()=>check([...args,'--vfs-mount=/fixtures/quicksave/baldur.gam=c:\\save\\quick\\baldur.gam']),/FINGERPRINT_MISMATCH/);
assert.throws(()=>check(args.filter(a=>!a.includes('portrt1.bmp'))),/FINGERPRINT_MISMATCH/);
assert.throws(()=>check(args.map(a=>a==='--tick-ms-per-batch=10'?'--tick-ms-per-batch=11':a)),/FINGERPRINT_MISMATCH/);
assert.throws(()=>check(args,Buffer.from('other build')),/MODULE_MISMATCH/);
assert.throws(()=>construct({autosaveDirectory:'relative',wasm:'/x',snapshot:'/y'}),/ABSOLUTE_PATH/);
console.log('BG2 saved configuration: 8 checks PASS');
