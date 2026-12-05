# TA settled checkpoint and complete gameplay window, December 5

Run `scratch/runs/ta-settled-checkpoint-gameplay-window-20261205T191621/`
continues [the observed Commander order](ta-prepared-battlefield-useful-action-20261205.md).
This is Windows 98 WebAssembly emulator compatibility engineering; ordinary
input changes only the emulated guest. Original 118 sources, four pinned inputs,
27 system mounts, module, media, saves, execution arguments and original recipes
are unchanged. No maintained code changed and no workers were spawned.

Normal restore of S26979 passes. A same-batch resave has byte-identical MEMM,
GLOB, all 19 HOST chunks and DIGS; only META `savedAt` differs. All 512 MiB,
13,884 nonzero pages and four instances are covered. The PNG is byte-identical
to the previously observed settled Commander image. The first session quits
normally. The second session also restores S26979 and reproduces that image.

Preflight exercises the authenticated original CLI, inspection, snapshot and
recorder imports before the game. A harmless generated guest acknowledges a
nonce, balanced key/mouse edges, small steps, PNG, snapshot, END and quit.
Its recorder report and orderly both-EOF close are retained. The task-local
scanner wrapper authenticates `scan-worker.js` and covers both worker_threads
spellings; the previous TA adapter intercepted only `node:worker_threads`.
The shared recorder files remain untouched, coordinated with the RA95 worker.
Thirty-five focused adapter checks pass with `--experimental-vm-modules`.
The initial invocation without that required flag fails and is retained.

In the second game session, the selected Commander starts near (539,332).
An ordinary left ground click at (560,260), queued down at S26980 and up at
S26981, orders a northward reposition along the eastern base edge. Personally
viewed captures show intermediate motion near (550,330) at S27037 and
(550,300) at S27087, then arrival near (550,250) with Commander / Standby at
S27187. The same position and Standby remain at S27287. No combat damage or
mission completion is claimed.

The complete WARP covers S26980..27605: actual guest clock 431680..441680 ms,
exactly 10,000 ms. Commands use at most five batches, each with a finite ACK
bound, and periodic actual clock observations. Documented `--replay-sync=heavy`
avoids the previous all-export scanning overhead. END and closed writer FD
are proved before quit; the report follows orderly exit0 and both EOF.
Strict FULL replay passes in V8 and SpiderMonkey without loose comparisons,
settings or flushes: all memory and all 4,411 mutable globals in each of four
instances match at BOTH endpoints. Timing callbacks return zero; CPU is null.

Canonical qualification remains blocked by a harness configuration error:
recording was armed at S26980, one batch after the actual normal restore at
S26979. The canonical candidate honestly names S26979 and `loadRecipe` rejects
it with `work must start at the actual restored snapshot batch`. The separately
saved S26980 window-start checkpoint matches the recording boundary but has
not undergone a normal runtime restore. Both authorized game sessions are
used, so no third restore is attempted and the capsule is excluded from
canonical measurement. `qualification.json` preserves the precise rejection.
The linked preparation entry is
`scratch/perf-suite/total_annihilation_demo/settled-checkpoint-gameplay-window-20261205T191621.json`.

Each game scope retains the 180s admission, 600s native runtime and 780s overall
bounds and two global weighted slots. Both games and both strict engines exit0;
all recorded owned PIDs are absent, all four recorder scanner callbacks report
exit0, private desktop/socket roots and watchdogs are gone, and owned slots are
released. Disk minimum is above 1.5 GB. Historical 1730 UNKNOWN, environment
UNKNOWN, transfer UNQUALIFIED, previous SIGTERM sender UNKNOWN and all rejected
or closed scopes remain unchanged. The previous incomplete WARP stays excluded.
No boxes were created: ID, state, expiry and stop receipt are null. No final
CPU measurements, Wine references or public deployment. This assignment stops
with the canonical checkpoint/window identity blocker.
