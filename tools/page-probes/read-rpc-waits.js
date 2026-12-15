// Page probe (Threads, `?rpc-census`): what each guest Worker has spent
// blocked on the page so far, per import. Returns one JSON string:
//   { t, perf, links: [{ tag, slices, guestMs, gapMs, rpcSync, rpcAsync,
//     rpcLocal, rpcWaitMs, byName: { import: [calls, ms] } }], served, calls }
// `tag` is "main" for the guest main thread's Worker, "T<tid>" for
// CreateThread Workers. byName comes from the Worker side (lib/guest-rpc.js
// stats.byName), so its ms is what each call cost the guest thread, page
// busy time included; selector imports are split ("get_window_info/4").
// The counters are cumulative: pass this as BOTH --sample-eval and
// --report-eval to tools/profile-web-frames.js and difference the two with
// tools/rpc-waits-report.js for per-second rates over the sample.
(() => {
  const apps = typeof runningApps !== 'undefined' ? runningApps : [];
  const wine = apps[0] && apps[0].wine;
  const out = { t: performance.now(), perf: null };
  try {
    const p = window.WinePerf && window.WinePerf.snapshot ? window.WinePerf.snapshot() : null;
    out.perf = p ? { presents: p.presents, guestPresents: p.guestPresents, fps: p.fps } : null;
  } catch (e) {}
  if (!wine) return JSON.stringify(out);
  const gw = wine.guestWorker;
  const pick = (s, tag) => s ? { tag, slices: s.slices, guestMs: s.guestMs, gapMs: s.gapMs,
    rpcSync: s.rpcSync, rpcAsync: s.rpcAsync, rpcLocal: s.rpcLocal, rpcWaitMs: s.rpcWaitMs,
    byName: s.rpcByName || null } : null;
  out.links = [];
  if (gw && gw.sliceStats) out.links.push(pick(gw.sliceStats, 'main'));
  const tm = wine.threadManager || (wine.hostCtx && wine.hostCtx.threadManager);
  try {
    if (tm && tm.threads) for (const t of (tm.threads.values ? tm.threads.values() : tm.threads)) {
      if (t.link && t.link.sliceStats && t.link !== gw) out.links.push(pick(t.link.sliceStats, 'T' + t.tid));
    }
  } catch (e) { out.tmErr = String(e); }
  try {
    const b = gw && gw.broker;
    if (b && b.stats) {
      const st = b.stats();
      out.served = st.served;
      out.calls = (st.calls || []).map(c => [c.slot, c.name, c.count]);
    }
  } catch (e) { out.brokerErr = String(e); }
  return JSON.stringify(out);
})()
