'use strict';

// tl;dr: count host<->wasm crossings in BOTH directions.
//
//   wasm --import--> JS        counted by wrapImports(host)
//   JS   --export--> wasm      counted by wrapInstance(instance)
//
// An export call made while an import is running is attributed to that import
// ("find_window>wnd_lookup_slot"); one made by the batch loop or a renderer is
// attributed to "<js>". Wrap imports OUTERMOST (after every other import
// wrapper) and exports INNERMOST (the native instance, before any facade), so
// a facade's own reads of the native exports are counted as the crossings
// they are. The window (`from`..`to` batches, inclusive of `from`) bounds the
// per-batch and per-present rates; whole-run totals are kept as well.
//
// Used by test/run.js --crossing-census[=FILE]. Costs one Map update per
// crossing, so it is a counting tool, not a timing one; --crossing-census-time
// adds per-import inclusive wall time (top-level imports only).

function createCrossingCensus({ from = 0, to = Infinity, time = false } = {}) {
  const imports = new Map();      // name -> count (window)
  const exportsBy = new Map();    // "caller>name" -> count (window)
  const importMs = new Map();     // name -> inclusive ms (window, top-level)
  const totals = { imports: 0, exports: 0, nestedExports: 0 };
  const all = { imports: 0, exports: 0 };
  const stack = [];
  let batch = -1, batches = 0, presents = 0, inWindow = from <= 0;
  const bump = (map, key, n = 1) => map.set(key, (map.get(key) || 0) + n);

  const wrapImports = host => {
    for (const name of Object.keys(host)) {
      const fn = host[name];
      if (typeof fn !== 'function' || fn.__crossingCensus) continue;
      const wrapped = (...args) => {
        all.imports++;
        if (inWindow) { totals.imports++; bump(imports, name); }
        stack.push(name);
        const t0 = time && inWindow && stack.length === 1 ? performance.now() : 0;
        try { return fn(...args); } finally {
          stack.pop();
          if (t0) bump(importMs, name, performance.now() - t0);
        }
      };
      wrapped.__crossingCensus = true;
      host[name] = wrapped;
    }
    return host;
  };

  const wrapInstance = instance => {
    const native = instance.exports, exports = {};
    for (const [name, value] of Object.entries(native)) {
      exports[name] = typeof value !== 'function' ? value : (...args) => {
        all.exports++;
        if (inWindow) {
          totals.exports++;
          const caller = stack.length ? stack[stack.length - 1] : '<js>';
          if (stack.length) totals.nestedExports++;
          bump(exportsBy, `${caller}>${name}`);
        }
        return value(...args);
      };
    }
    return { exports };
  };

  const onBatch = n => {
    batch = n;
    inWindow = n >= from && n < to;
    if (inWindow) batches++;
  };
  const onPresent = () => { if (inWindow) presents++; };

  const report = () => {
    const sorted = map => [...map.entries()].sort((a, b) => b[1] - a[1]);
    const exportNames = new Map();
    for (const [key, n] of exportsBy) bump(exportNames, key.slice(key.indexOf('>') + 1), n);
    const per = n => ({ total: n,
      perBatch: batches ? +(n / batches).toFixed(1) : null,
      perPresent: presents ? +(n / presents).toFixed(1) : null });
    return {
      window: { from, to: Number.isFinite(to) ? to : null, lastBatch: batch, batches, presents },
      imports: per(totals.imports), exports: per(totals.exports),
      nestedExports: per(totals.nestedExports),
      crossings: per(totals.imports + totals.exports),
      wholeRun: { ...all },
      topImports: sorted(imports).slice(0, 40),
      topExports: sorted(exportNames).slice(0, 40),
      topExportCallers: sorted(exportsBy).slice(0, 60),
      ...(time ? { importMs: sorted(importMs).slice(0, 40).map(([k, v]) => [k, +v.toFixed(1)]) } : {}),
    };
  };

  return { wrapImports, wrapInstance, onBatch, onPresent, report };
}

module.exports = { createCrossingCensus };
