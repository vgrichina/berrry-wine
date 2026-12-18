# GIANTS original browser gameplay — 2026-12-18, support8096

The registered `giants_demo` browser path passes the previous CLI-only
Loading Giants boundary with normal clock and Worker settings. No emulator
correction, game modification or clock/cache workaround was needed to reach
the first mission. This is Windows 98 emulator compatibility investigation
through ordinary guest input and host observations; no guest disassembly,
game edits or Wine reference run was used.

Evidence: `scratch/runs/giants-browser-8096-20261218/`. The prior
[8072 CLI result](giants-loading-8072-20261218.md) remains a separate negative:
this browser success does not establish why its main thread closed the archive,
or prove that the observed CLI clock value caused that failure.

## Source, media and browser

Strict pull ran first on main `123d0c2c6489419a0567018143368fe92362fad2`.
Its compiler/host/runtime inputs match the previously tested canonical source
`4152cce28d61613c7016ef59574ac4d2845124d4`. The retained module is
`scratch/runs/deus-ex-cpu-8064-20261218/control.wasm`, SHA-256
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`.
The reused Git-source preload selects canonical tracked JavaScript and excludes
unadopted FPU, 07d/07e, Delphi, host and peer WIP. Runtime read audits and a
binary diff record the exclusions; none is adopted by this task.

All 257 installed files, 127,348,896 bytes, match the 8072 SHA-256 manifest.
The original Bin/Stream layout, INI and app registration are preserved.
Cabinet extraction provenance is described in the shared game notes; this is
not new native-installation proof.

The existing MDK8056 browser workflow is reused with COOP/COEP on both the
document and Worker JavaScript responses. Chrome 151.0.7922.108 runs headful
against a private loopback dev server. `index.html?debug&candidates` selects
`giants_demo` and clicks Launch. Actual settings are cross-origin isolation,
Threads on, Auto slice (100,000-block browser selection), app-default software
quality, default lazy sync, default skip-intro and normal elapsed clock.
The default WebGL selection automatically falls back to the software executor
because this Chrome environment cannot create its OffscreenCanvas WebGL
context. No alternate renderer or game setting is forced.

## Route and observations

The browser reaches Select Player ID within ordinary startup time, then the
main menu, first-story loading, cutscene and Yan the Samurai Smartie objectives.
The original loader Worker returns and its slot is reused by an audio Worker;
the CLI-only API-silent loader loop is not reproduced. A menu observation reads
36,618 ms and the first-world observation reads 157,800 ms on the normal guest
clock. These are route observations, not a causal clock experiment.

The native-sized game image is 800 by 600, fitted into the browser canvas.
At the tested 1000 by 800 viewport, Enter New ID appears near (343,701).
Hold ordinary left input long enough for a rendered frame; a brief click may
finish before this software-rendered game polls it. Enter a player character
with the browser keyboard and press Enter. The game places its own cursor on
Start New Single Player Game; click in place without an absolute mouse move.
Escape skips the mission cutscene. A left click dismisses objectives.

The player, ground, palms, gate, temple, sea and HUD render. W moves forward
and D strafes; left mouse produces the weapon attack animation. Named captures
and matching trusted DOM-input records retain the actual route. No target hit,
damage, mission completion, audio quality or native WebGL success is claimed.
The fresh run's `09-forward-active-active.png` captures the running posture;
`13-pause-for-exit.png` retains the changed temple-relative position after D;
`10-attack-active.png` shows the raised weapon/attack posture following left
input. These are visually reviewed alongside the before/action/after records.

## Scope closure and performance limits

The first scope was interrupted at 13:43:44 UTC by an incoming SIGTERM to its
native supervisor. The sender is unknown. Its detached-frame controller error
is downstream of that termination; exit 143 and no leaked processes are
retained, not counted as normal closure. A later capture helper refused ESRCH
before opening any endpoint. A separate fresh ordinary browser scope repeats
the route; old endpoints are never reused.

That fresh scope completes **normally**: Escape opens Game Options; relative
mouse movement selects Exit Game, then Yes in Exit to Desktop. The game shows
its original exit card and calls `ExitProcess(0)` at 13:49:32 UTC. Its guest
and render Workers retire, memory is released, and `stop.json` reports
`forced:false` with no retirement error. Chrome exits zero with both output
pipes at EOF; the native supervisor exits zero with no leaks. Postflight
checks find all tracked PIDs absent. Its minimum sampled free disk is recorded
in `postflight.json`; the 1.5 GB floor was never crossed.

One auxiliary screenshot connection briefly applied Puppeteer's default
800 by 600 viewport. Its capture and the immediate post-release capture are
not used as attack evidence; the latter shows a transient blank surface during
resize. `restore-viewport.cjs` restores the intended 1000 by 800 viewport,
and the game menu renders again before the normal exit route. No game setting,
clock or cache policy changes. An extra exit-card command was written after
the game had already closed naturally; it remains explicitly unsent in
`fresh/unsent-after-normal-close.json`, with no endpoint contacted.

The final before/after manifests confirm all 257 original disk files unchanged.
This task changes only its own dated findings and recovery documentation;
foreign edits in `giants-demo.md` are preserved. No production code change,
new regression or full-build claim is made. The perf preparation schema passes,
and the maintained measurement loader correctly refuses it.

No gameplay WASNAP, WARP, restore verification or CPU measurement has been
earned. The perf-suite entry remains `game-preparation`, refused for measurement.
The maintained full-state snapshot/WARP capture entry is the CLI; the browser
launcher has no corresponding capture command, and 8072's normal CLI path
remains unready. Adding a browser capture framework or overriding the CLI clock
is outside this task. Browser gameplay alone must not promote the entry to READY.
See the [recovery recipe](../perf/recipes/giants_demo/browser-8096/README.md).
No benchmark box was created; box ID/state/expiry/stop receipt are all null.
