'use strict';
// CPU identity lives in saved memory; physical custody stays with the actual
// transport. These broker controls complement the real Chromium restore test.
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const RPC = require('../lib/guest-rpc');
function fixture() {
  const memory = {buffer: new SharedArrayBuffer(512 * 1024 ** 2)};
  const broker = RPC.createMainBroker(memory, {}, {}, {logicalWriterRegistry:true});
  const words = RPC.writerSessionView(memory), row = RPC.WRITER.ROW;
  words.set([7,7,0,5,1,0,0,0], row);
  return {broker,words,row};
}
{
  const {broker,words,row} = fixture(), transport = new EventEmitter();
  broker.watchWriter(transport,1,103);
  const message = {t:'writerRegistered',cpu:7,row,slot:1,identity:7,endpointIdentity:103,transport:null};
  transport.emit('message',message);
  assert.equal(words[row+3],6);
  assert.deepEqual(broker.writerBindings(),[{slot:1,row,cpu:7,identity:7,endpointIdentity:103,retired:false}]);
  // A later restore rebinds the logical CPU without writing a physical
  // endpoint into its memory row. The former actual transport is gone.
  transport.emit('exit',0);
  assert.equal(words[row],0);
  words.set([7,7,0,2,1,0,0,0],row);
  const replacement = new EventEmitter(); broker.watchWriter(replacement,1,104);
  const before = Array.from(words);
  replacement.emit('message',{...message,endpointIdentity:104});
  assert.deepEqual(Array.from(words),before,'adoption preserves every registry word');
  assert.equal(broker.writerBindings()[0].endpointIdentity,104);
  // A detached transport cannot enroll or mutate the restored CPU.
  transport.emit('message',message);
  assert.deepEqual(Array.from(words),before);
}
for (const field of ['endpointIdentity','identity','slot','cpu','row']) {
  const {broker,words,row} = fixture(), transport = new EventEmitter();
  broker.watchWriter(transport,1,103);
  const message = {t:'writerRegistered',cpu:7,row,slot:1,identity:7,endpointIdentity:103,transport:null};
  message[field]++;
  transport.emit('message',message);
  assert.equal(words[row+3],5,'invalid binding cannot acquire custody: '+field);
  assert.equal(broker.writerBindings()[0].retired,true);
}
console.log('PASS logical browser CPU binding, exact registry memory, new physical transport, stale and malformed ownership');
