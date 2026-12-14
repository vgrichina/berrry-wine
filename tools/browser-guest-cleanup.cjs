'use strict';

// owned is a caller-created JSHandle to {hosts: [], requested: new WeakSet()}.
// Adopt hosts before init(), including partial startup failures. Never discover
// runtimes globally here. The caller must keep this document alive until return.
async function cleanupBrowserGuests({page, owned, deadline, budgetMs = 12000}) {
  if (!Number.isFinite(deadline) || !Number.isFinite(budgetMs) || budgetMs <= 0)
    throw new TypeError('absolute cleanup deadline and positive finite budget required');
  const end = Math.min(deadline, Date.now() + budgetMs);
  let observed = [];
  const unknown = reason => ({ok: false, status: 'unknown', reason, hosts: observed});
  if (Date.now() >= end) return unknown('cleanup deadline');
  if (!page || page.isClosed()) return unknown('page unavailable');
  if (!owned) return unknown('ownership unavailable');
  let timer;
  try {
    return await Promise.race([
      (async () => {
        // Retain the Stop dispatch receipt before waiting on retirement. A
        // later lost page/transport cannot turn physical closure into an ACK,
        // or erase a request already observed on this live document.
        observed = await page.evaluate((scope, end) => {
        const rows = [], pending = [];
        const text = error => String(error?.message || error);
        const fail = (row, error) => { row.error = [row.error, text(error)].filter(Boolean).join('; '); };
        const hosts = [...new Set(scope.hosts)];
        for (const host of hosts) {
          const row = {stopRequested: false, alreadyStopped: host._stopped === true,
            stopped: null, memoryReleased: null, whenStopped: 'unavailable',
            runtimeRetired: null, forcedRetirement: null, stopRequestedAt: null,
            releaseObservedAt: null, pinned: null, error: null};
          rows.push(row);
          if (Date.now() >= end) { row.error = 'cleanup deadline'; continue; }
          const joins = [];
          try {
            if (!row.alreadyStopped && !scope.requested.has(host)) {
              scope.requested.add(host); row.stopRequested = true;
              row.stopRequestedAt = Date.now();
              // normal Stop, never pagehide/releaseNow/forced ACK
              const stopped = host.stop();
              if (stopped?.then) joins.push(Promise.resolve(stopped));
            }
          } catch (error) { fail(row, error); }
          // A Stop can throw after initiating retirement. Join what it did
          // start, while retaining that exception as a cleanup failure.
          try {
            if (typeof host.whenStopped === 'function') {
              row.whenStopped = 'pending';
              joins.push(Promise.resolve(host.whenStopped()).then(() => {
                row.whenStopped = 'joined';
              }));
            }
            if (host._guestRuntimeStopPromise) joins.push(
              Promise.resolve(host._guestRuntimeStopPromise).then(result => {
                row.runtimeRetired = result?.ok === true;
                if (!row.runtimeRetired) throw Error(text(result?.error || 'runtime retirement unknown'));
              }));
            // Attach rejection handlers before processing another host.
          } catch (error) { fail(row, error); }
          // Handle every join separately: one rejection must not short-circuit
          // another owner's actual termination promise.
          pending.push(Promise.all(joins.map(join => join.catch(error => { fail(row, error); }))));
        }
        scope.cleanup = {hosts, rows, pending};
        return rows;
        }, owned, end);
        if (Date.now() >= end || page.isClosed()) return unknown('cleanup deadline/page unavailable');
        return page.evaluate(async (scope, end) => {
        const {hosts, rows, pending} = scope.cleanup;
        const text = error => String(error?.message || error);
        let timer;
        try {
          await Promise.race([Promise.all(pending), new Promise(resolve => {
            timer = setTimeout(resolve, Math.max(0, end - Date.now()));
          })]);
          while (Date.now() < end && hosts.some(host =>
            host._stopped && !host.memoryPinned && (host.memory !== null || host.instance !== null)))
            await new Promise(resolve => setTimeout(resolve, Math.min(20, end - Date.now())));
        } finally { clearTimeout(timer); }
        hosts.forEach((host, i) => {
          const row = rows[i];
          row.stopped = host._stopped === true;
          row.memoryReleased = host.memory === null && host.instance === null;
          row.releaseObservedAt = row.memoryReleased ? Date.now() : null;
          row.forcedRetirement = !!host._guestRuntimeForced;
          row.pinned = host.memoryPinned ? text(host.memoryPinned.message || host.memoryPinned.owner) : null;
          if (!row.stopped || !row.memoryReleased || row.whenStopped === 'pending')
            row.error ||= Date.now() >= end ? 'cleanup deadline' : 'Stop/memory release unacknowledged';
        });
        const ok = rows.every(row => !row.error && !row.pinned && row.stopped && row.memoryReleased);
        return {ok, status: !hosts.length ? 'noGuest' : ok ? 'released' : 'failed', hosts: rows};
        }, owned, end);
      })(),
      new Promise(resolve => { timer = setTimeout(() => resolve(unknown('cleanup deadline')), Math.max(0, end - Date.now())); }),
    ]);
  } catch (error) { return unknown(String(error?.message || error)); }
  finally { clearTimeout(timer); }
}

module.exports = {cleanupBrowserGuests};
