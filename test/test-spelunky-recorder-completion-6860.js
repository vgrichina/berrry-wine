#!/usr/bin/env node
'use strict';
// Actual native scanner Workers, bounded child custody and both pipe EOFs.
// The literal module imports only a shared memory; no game binary is required.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { supervise } = require('../tools/native-supervise.cjs');
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recorder-completion-'));
  try {
    for (const compression of ['none', 'gzip'])
      for (const mode of ['success','early','error','cancel','unstarted','missing-scanner']) {
        const dir = path.join(tmp, compression + '-' + mode); fs.mkdirSync(dir);
        const obs = {}, logs = { stdout: [], stderr: [] }; let closed;
        const now = Date.now() / 1000;
        const receipt = await supervise(path.join(dir, 'native'),
          [process.execPath, '--predictable', path.join(__dirname, 'helpers/spelunky-recorder-completion-6860.cjs'), mode, dir, compression], {
            deadline: now + 15, cleanup_deadline: now + 25, grace: 2, level: 'pdeathsig',
            stdio: ['ignore', 'pipe', 'pipe'],
            onChild(child) {
              closed = new Promise(resolve => child.once('close', (code, signal) => {
                obs.close = { code, signal }; resolve();
              }));
              for (const pipe of ['stdout','stderr']) {
                child[pipe].on('data', data => logs[pipe].push(data));
                child[pipe].once('end', () => { obs[pipe + 'EOF'] = true; });
              }
            }
          });
        await closed;
        const label = compression + '/' + mode + ': ' + Buffer.concat(logs.stderr).toString();
        assert(!receipt.terminationCause && receipt.leaked === false && !obs.close.signal, label);
        assert(obs.stdoutEOF && obs.stderrEOF, label);
        assert.equal(obs.close.code, mode === 'success' ? 0 : 1, label);
        const result = JSON.parse(fs.readFileSync(path.join(dir, 'control.json')));
        assert(result.pass, label);
        assert.equal(result.events.filter(row => row.event === 'exit').length, 4, label);
        assert.equal(result.events.filter(row => row.event === 'terminate-call').length,
          result.events.filter(row => row.event === 'terminate-joined').length, label);
      }
    console.log('recorder completion: 12 real Worker controls, full/guest END replay, all joins and both EOFs PASS');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
