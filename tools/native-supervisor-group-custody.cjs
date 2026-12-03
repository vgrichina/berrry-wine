'use strict';
const fs = require('node:fs');
const c = require('./native-supervisor-common.cjs');

function identity(pid) {
  try {
    const text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = text.slice(text.lastIndexOf(')') + 2).split(' ');
    return { pid, state: fields[0], pgid: Number(fields[2]), session: Number(fields[3]), startToken: fields[19] };
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return null; throw e; }
}

// Authority is local observation, never a caller-provided list of members.
// A detached Linux child leads both its group and its session. While a
// previously observed member remains in that session/group, the kernel cannot
// reuse the group ID. Once all witnesses disappear, custody cannot be regained
// from an arbitrary process that later happens to have the same numeric PGID.
function custody(info) {
  const members = new Map();
  let established = false, retired = false;
  const valid = row => row && row.state !== 'Z' && row.state !== 'X' &&
    row.pgid === info.pid && row.session === info.pid;
  function refresh() {
    if (retired) return false;
    const leader = identity(info.pid);
    if (leader && leader.startToken !== info.startToken) { retired = true; return false; }
    const leaderOwned = valid(leader) && leader.startToken === info.startToken;
    const anchors = [...members].filter(([pid, token]) => {
      const row = identity(pid); return valid(row) && row.startToken === token;
    });
    if (!leaderOwned && (!established || !anchors.length)) { retired = true; return false; }
    if (leaderOwned) anchors.push([leader.pid, leader.startToken]);
    const observed = [];
    for (const name of fs.readdirSync('/proc')) {
      if (!/^[1-9][0-9]*$/.test(name)) continue;
      const row = identity(Number(name));
      if (valid(row)) observed.push([row.pid, row.startToken]);
    }
    // Keep an old witness through the scan. A replacement group encountered
    // during the scan must never mint its own authority by replacing the map.
    if (!anchors.some(([pid, token]) => {
      const row = identity(pid); return valid(row) && row.startToken === token;
    })) { retired = true; return false; }
    for (const [pid, token] of observed) members.set(pid, token);
    established = true;
    return true;
  }
  return {
    refresh,
    signal(signal) {
      if (!refresh()) return false;
      // Recheck a retained witness immediately before the group operation.
      if (![...members].some(([pid, token]) => {
        const row = identity(pid); return valid(row) && row.startToken === token;
      })) { retired = true; return false; }
      try { process.kill(-info.pid, signal); return true; }
      catch (e) { if (e.code !== 'ESRCH') throw e; retired = true; return false; }
    }
  };
}

function create(info) {
  if (!info || typeof info !== 'object') return { refresh: () => false, signal: () => false };
  if (process.platform !== 'linux') return { refresh: () => false, signal: signal => c.killOwned(info, signal) };
  if (!Number.isSafeInteger(info.pid) || info.pid <= 1 || typeof info.startToken !== 'string' || !/^[0-9]+$/.test(info.startToken))
    return { refresh: () => false, signal: () => false };
  const owner = custody({ pid: info.pid, startToken: info.startToken });
  owner.refresh();
  return owner;
}
module.exports = { create };
