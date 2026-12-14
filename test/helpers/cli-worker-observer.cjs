'use strict';
// Passive constructor labels and actual joins. No liveness keeper or shutdown.
const wt = require('node:worker_threads');
if (process.env.CLI_WORKER_RECEIPTS) {
  const fs = require('node:fs'), path = require('node:path');
  const Original = wt.Worker, rows = [];
  const start = fs.readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[19];
  const file = path.join(process.env.CLI_WORKER_RECEIPTS, `${process.pid}-${wt.threadId}.jsonl`);
  const emit = row => fs.appendFileSync(file, JSON.stringify({ pid: process.pid, start, observer: wt.threadId, at: process.hrtime.bigint().toString(), ...row })+'\n');
  emit({ type: 'observer-start' });
  wt.Worker = class ObservedWorker extends Original {
    constructor(source, options) {
      super(source, options);
      const file = String(source), role = options?.workerData?.role;
      const label = /guest-worker\.js$/.test(file) ? 'guest-worker'
        : /named-event-authority\.js$/.test(file) ? `named-event-${role}`
        : /process-desktop\.js$/.test(file) ? `process-${role}` : `other:${file}`;
      const row = { id: this.threadId, label, source: file, role, exit: null, joins: [] };
      rows.push(row); this.observed = row; emit({ type: 'worker-created', ...row });
      this.once('exit', code => { row.exit = code; emit({ type: 'worker-exit', id: row.id, label, code }); });
    }
    terminate() {
      const row = this.observed;
      emit({ type: 'terminate-called', id: row.id, label: row.label });
      const result = super.terminate();
      result.then(code => { row.joins.push(code); emit({ type: 'terminate-joined', id: row.id, label: row.label, code }); },
        error => emit({ type: 'terminate-error', id: row.id, error: String(error) }));
      return result;
    }
  };
  const Module = require('node:module'), load = Module._load;
  const patched = new WeakSet();
  Module._load = function(...args) {
    const exports = load.apply(this, args), proto = exports?.GuestThreadHost?.prototype;
    if (proto && !patched.has(proto)) {
      patched.add(proto); const stop = proto.stop;
      let failed = false;
      proto.stop = function(...args) {
        emit({ type: 'stop-called' });
        return stop.apply(this, args).then(value => {
          emit({ type: 'stop-settled' });
          if (process.env.CLI_STOP_FAILURE && !failed) { failed = true; throw Error('5544:authored-stop-failure'); }
          return value;
        }, error => { emit({ type: 'stop-error', error: String(error) }); throw error; });
      };
    }
    return exports;
  };
  process.once('exit', code => emit({ type: 'parent-exit', code, rows }));
}
