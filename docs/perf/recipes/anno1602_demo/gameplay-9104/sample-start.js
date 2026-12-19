(() => {
  const s = window.WinePerf.snapshot();
  const a = window.__anno9104 = { start: performance.now(), raf: 0, rows: [], running: true,
    previous: { at: performance.now(), presents: s.presentsTotal, raf: 0 } };
  const frame = () => { if (a.running) { a.raf++; requestAnimationFrame(frame); } };
  requestAnimationFrame(frame);
  a.timer = setInterval(() => {
    const at = performance.now(), snapshot = window.WinePerf.snapshot(), prev = a.previous;
    const seconds = (at - prev.at) / 1000;
    a.rows.push({ elapsedMs: at - a.start, intervalMs: at - prev.at,
      presentsPerSecond: (snapshot.presentsTotal - prev.presents) / seconds,
      pageRafPerSecond: (a.raf - prev.raf) / seconds, applicationFps: null, snapshot });
    a.previous = { at, presents: snapshot.presentsTotal, raf: a.raf };
  }, 1000);
  return 'Anno counters armed; application FPS has no validated logical counter';
})()
