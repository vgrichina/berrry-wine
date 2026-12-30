# P1 Heroes III: direct-owner state reader — 30 December 2026

The fresh read operation uses `window.__ownedHeroes` directly, captures that binding once and requires its `running` field to be a boolean. The [closed startup attempt](heroes3-current-regression-ready-20261229.md) used an extra `.wine` dereference in its visibility read, causing a TypeError. This repairs that operator expression; a fresh original run is still needed to diagnose the stalled startup.

The new local source is `scratch/runs/P1-heroes3-owner-read-fix-20261230/read-visibility.cjs`; `visibility-read.json` is its generated read action. Neither carries a run grant, endpoint or old runtime authority. Its recovery recipe is this browser expression:

```js
(function readVisibility() {
  const host = window.__ownedHeroes;
  if (!host || typeof host !== 'object') throw new Error('Heroes III host binding missing');
  const running = host.running;
  if (typeof running !== 'boolean') throw new Error('Heroes III host binding must be the direct WineAssembly owner');
  return {
    visibility: document.visibilityState,
    hidden: document.hidden,
    focus: document.hasFocus(),
    hiddenPaused: host._hiddenPaused,
    running,
    pausedStep: typeof host._pausedStep,
  };
})()
```

Validation used the current production `WineAssembly` constructor from `host.js` at `21d7746e9bd55f708500415a76617a8dd2fc02c8`, with inert scheduler primitives and no initialized guest WASM memory or instance. The retained old expression fails on that actual host class. Seven focused checks pass for the old failure, visible/running state, hidden/paused state, cold defaults, missing owner refusal, wrapper-only owner refusal, and one read of the owner binding. Host property descriptors and scheduler calls remain unchanged during valid reads; unknown cold flags are not converted to false.

Run: `P1-heroes3-owner-read-fix-20261230`. `proof.json` and `local-validation.json` retain source hashes and results. The Node test's measured peak RSS was 803.6 MiB.

No production emulator source changed. This does not establish a hidden-tab pause, successful startup, movement/reward, sound, normal Quit or actual finish. The earlier failed scope and archived box remain closed. Any runtime validation needs a fresh caller binding and current source/resource admission; SimCity and Cave retain their earlier runtime turns.
