(() => {
  const a = window.__anno9104;
  a.running = false; clearInterval(a.timer);
  const stats = key => {
    const v = a.rows.map(r => r[key]).sort((x, y) => x - y);
    if (!v.length) return null;
    const n = v.length, median = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { samples: n, median, p10: v[Math.floor((n - 1) * 0.1)] };
  };
  return JSON.stringify({ startPerformanceMs: a.start, endPerformanceMs: performance.now(),
    counterWindowMs: a.rows.length ? a.rows[a.rows.length - 1].elapsedMs : 0,
    rows: a.rows, presents: stats('presentsPerSecond'),
    pageRaf: stats('pageRafPerSecond'), applicationFps: null,
    applicationFpsReason: 'No validated application logical-frame counter',
    browser: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency,
    devicePixelRatio, final: window.WinePerf.snapshot() });
})()
