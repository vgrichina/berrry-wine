'use strict';
// Passive connection/owner preparation is separate from the physical UP clock.
// Only ordinary CDP UP and passive identity/state reads; never a guest write.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {binding, CORE_FIELDS, keyEvent} = require('./blood2-current-browser.cjs');

async function run(out, file) {
  const cfg = JSON.parse(fs.readFileSync(file));
  assert(/^[a-z0-9-]+$/.test(cfg.name));
  assert(cfg.keys.length === 1 && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape','Enter'].includes(cfg.keys[0]));
  const save = (suffix, value) => fs.writeFileSync(path.join(out, cfg.name + suffix), JSON.stringify(value, null, 2), {flag:'wx'});
  let ws, session, id = 0, armed = false, done = false, timer, fallback, armedAt;
  const pending = new Map();
  const token = () => {
    const s = fs.readFileSync('/proc/' + cfg.pid + '/stat', 'utf8');
    assert.equal(s.slice(s.lastIndexOf(')') + 2).split(' ')[19], cfg.startToken);
  };
  const send = (method, params = {}, sid = session) => new Promise((resolve, reject) => {
    const n = ++id, t = setTimeout(() => { pending.delete(n); reject(Error('UNKNOWN release ' + method)); }, 3000);
    pending.set(n, {resolve, reject, t});
    ws.send(JSON.stringify({id:n, method, params, ...(sid ? {sessionId:sid} : {})}));
  });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', {expression, returnByValue:true});
    assert(!r.exceptionDetails, 'release identity evaluation'); return r.result.value;
  };
  const identity = async () => {
    token(); const p = await evaluate(binding.PAGE_READ);
    assert.equal(p.apps.length, 1); const a = p.apps[0];
    assert(a.running && !a.stopped); assert.equal(a.name, cfg.owner.name);
    for (const k of [...CORE_FIELDS,'renderEndpoint','renderEndpointObject','renderWorkerObject','renderApi','renderBridgeObject','renderGeneration']) {
      assert(cfg.owner[k] !== null && cfg.owner[k] !== undefined, k);
      assert.equal(a[k], cfg.owner[k], k);
    }
  };
  const close = () => { clearTimeout(timer); ws?.close(); process.stdin.destroy(); };
  const up = async reason => {
    if (done) return; done = true; clearTimeout(timer);
    try {
      await identity(); const fired = Date.now();
      const receipts = [];
      for (const key of cfg.keys) receipts.push(await send('Input.dispatchKeyEvent', keyEvent(key, 'keyUp')));
      const physical = await evaluate('runningApps[0].wine.renderer.peekKeyDownState(' + keyEvent(cfg.keys[0], 'keyUp').windowsVirtualKeyCode + ')');
      save('-up.json', {armedAt, fallback, fired, ack:Date.now(), reason, receipts, physical, physicalUpObserved:physical === 0, independent:true});
      assert.equal(physical, 0, 'physical UP observed');
      await send('Target.detachFromTarget', {sessionId:session}, null);
    } catch (e) { process.exitCode = 1; save('-release-error.json', {error:String(e), armed, reason}); }
    finally { close(); }
  };
  try {
    token(); ws = new WebSocket(cfg.url);
    await new Promise((r,j) => { const t = setTimeout(() => j(Error('UNKNOWN release connect')), 3000); ws.onopen = () => {clearTimeout(t); r();}; ws.onerror = e => {clearTimeout(t); j(e);}; });
    ws.onmessage = e => { const v = JSON.parse(e.data), p = pending.get(v.id); if (p) { pending.delete(v.id); clearTimeout(p.t); v.error ? p.reject(Error(JSON.stringify(v.error))) : p.resolve(v.result); } };
    session = (await send('Target.attachToTarget', {targetId:cfg.targetId, flatten:true}, null)).sessionId;
    await identity();
    const preparedAt = Date.now();
    // A passive child cannot survive abandoned review indefinitely.
    timer = setTimeout(() => { done = true; process.exitCode = 1; close(); }, 45000);
    process.stdout.write(JSON.stringify({prepared:true, preparedAt, pid:process.pid}) + '\n');
    let input = '';
    process.stdin.on('data', b => { input += b; let i;
      while ((i = input.indexOf('\n')) >= 0) {
        const m = JSON.parse(input.slice(0,i)); input = input.slice(i+1);
        if (done) continue;
        if (m.arm) {
          assert(!armed, 'single release arm'); token(); clearTimeout(timer);
          armed = true; armedAt = Date.now(); fallback = armedAt + 5000;
          timer = setTimeout(() => up('fallback'), 5000);
          process.stdout.write(JSON.stringify({armed:true, at:armedAt, fallback, pid:process.pid}) + '\n');
        } else if (m.finish && !armed) { done = true; close(); }
        else if (m.at !== undefined) {
          assert(armed && Number.isFinite(m.at) && m.at >= armedAt && m.at <= fallback);
          clearTimeout(timer); timer = setTimeout(() => up('scheduled'), Math.max(0,m.at-Date.now()));
        }
      }
    });
    process.stdin.on('end', () => { if (armed) up('controller-loss'); else { done = true; close(); } });
  } catch (e) { close(); throw e; }
}
module.exports = {run};
if (require.main === module) run(...process.argv.slice(2)).catch(e => { console.error(e); process.exitCode = 1; });
