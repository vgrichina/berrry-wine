'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {publishJSONByRename, readJSON} = require('./atomic-command-publication.js');
const finalName = /^\d+\.json$/;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function check(run, deadline, signal) {
  if (signal?.aborted || fs.existsSync(path.join(run, 'cancel-inbox')))
    throw new Error('command cancelled; inspect acceptance before any further action');
  if (fs.existsSync(path.join(run, 'closed.json')) || fs.existsSync(path.join(run, 'error.json')))
    throw new Error('scope terminal; command will not be replayed');
  if (Date.now() >= deadline) throw new Error('command deadline; inspect scope without retry');
}

async function sendCommand(run, id, command, {signal, timeoutMs = 120000, pollMs = 100} = {}) {
  if (!/^\d+$/.test(id)) throw new Error('numeric command ID required');
  const deadline = Math.min(Date.now() + timeoutMs, readJSON(path.join(run, 'limits.json')).deadline * 1000 - 25000);
  check(run, deadline, signal);
  const name = id + '.json', reply = path.join(run, 'reply-' + name);
  if (fs.existsSync(reply)) throw new Error('command already completed; refusing replay');
  publishJSONByRename(path.join(run, 'inbox', name), command);
  for (;;) {
    if (fs.existsSync(reply)) return readJSON(reply);
    check(run, deadline, signal);
    await sleep(pollMs);
  }
}

function createReceiver(run, {deadline, signal} = {}) {
  const inbox = path.join(run, 'inbox'), journal = path.join(run, 'commands.jsonl');
  const seen = new Set();
  // A restarted receiver must never repeat an accepted command, even when its
  // reply was lost. Such a scope needs inspection, not automatic recovery.
  if (fs.existsSync(journal)) for (const line of fs.readFileSync(journal, 'utf8').trim().split('\n').filter(Boolean)) {
    const row = JSON.parse(line);
    if (!fs.existsSync(path.join(run, 'reply-' + row.name)))
      throw new Error('already accepted without reply: ' + row.name + '; refusing replay');
    seen.add(row.name);
  }
  let failure = null, polling = false;
  return {
    async poll(handle) {
      if (failure) throw failure;
      if (polling) throw new Error('receiver poll already active');
      polling = true;
      try {
        check(run, deadline, signal);
        const names = fs.readdirSync(inbox).filter(n => finalName.test(n)).sort((a,b) => Number(a.slice(0,-5))-Number(b.slice(0,-5)) || a.localeCompare(b));
        for (const name of names) {
          if (seen.has(name)) continue;
          check(run, deadline, signal);
          seen.add(name);
          const cmd = readJSON(path.join(inbox, name));
          fs.appendFileSync(journal, JSON.stringify({name, cmd, at:new Date().toISOString()}) + '\n');
          const value = await handle(cmd, name);
          publishJSONByRename(path.join(run, 'reply-' + name), {at:new Date().toISOString(), value});
        }
      } catch (error) { failure = error; throw error; }
      finally { polling = false; }
    }
  };
}

module.exports = {sendCommand, createReceiver};
