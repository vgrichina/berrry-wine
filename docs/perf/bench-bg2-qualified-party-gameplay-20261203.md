# BG2 qualified party benchmark prerequisite, 2026-12-03

**No benchmark ran. The maintained plan failed before allocation:**
`snapshot: zstd-compressed snapshot requires a Node host with zstd support`.
Evidence: `scratch/runs/20261203-bench-bg2-qualified-party-gameplay/`.

The attempted command was `node tools/bench-box.js plan` with the retained
`manifest.json`. The default executable was `/usr/bin/node`, version
20.20.2 / libuv 1.46.0; `node:zlib.zstdDecompressSync` is undefined.
The command exited 1, wrote the exact error to `plan.stderr`, and produced
an empty `maintained-plan.json`. Choosing that default host was an execution
mistake: the capture notes identify a qualified Node 24 host. The owner's
explicit stop-on-any-plan-prerequisite-failure rule prohibits a host-switch
retry in this task. A later authorized attempt needs a Node host with native
zstd support before its first maintained plan. No tool or artifact was edited
to bypass the prerequisite.

The manifest requests absolute throughput, explicit `cpuMetric:user`, five
repeats per V8 and SpiderMonkey, and all-global boundary verification, using:

| Game | Retained recipe directory | Outcome here |
|---|---|---|
| BG2 party movement | `scratch/runs/20261203-bg2-directinput-export-coverage-capture/baldurs_gate2_demo/` | Plan prerequisite failed; not measured |
| Heroes III | `scratch/perf-suite/heroes3_demo/start-boundary-20261202/heroes3_demo/` | Not reached; not measured |
| Pharaoh | `scratch/perf-suite/pharaoh_demo/` | Not reached; not measured |

The [BG2 capture note](../re-notes/bg2-directinput-export-coverage-capture-20261203.md)
and retained `recipe-validation.json` report genuine maintained loader/projection
passes for recipe `3aa24c65f0cb002094add4672ca6b2f7763f579ecfbeac705dce46beba7678d8`,
WARP `244ca5fe7a8615df2a6463e53388ca38a203b215f51e6ddff14f41011a0bb9d6`
(139351700 bytes), 11473 guest ms and 343 presentations. Its retained strict
receipt reports FULL `90eabc53:480b64be` on both sides, no settings, loose
mismatches or flush. Those are predecessor evidence, not a successful fresh
plan or new engine receipts. The failed earlier `51a68b6` capture remains
withheld. No relaxed checks or local replay occurred.

The [prior validated batch](bench-h3-worms-current-20261202.md) supplies H3
and Pharaoh references. The newer
[H3 movement capture](../re-notes/heroes3-post-gate-repair-movement-20261203.md)
explicitly leaves complete runtime-read admission UNKNOWN and did not queue
quiet replay; it was not substituted as a stronger qualified reference.

Preflight free disk was 6449750016 bytes. A 94371840-byte forecast fits the
100000000-byte workspace cap and leaves more than 6 GB free. All payloads
remain referenced in place; no module, snapshot, WARP, media or source tree
was copied. No API allocation or capacity check was reached after the failed
plan. CPU model, cores, engine versions, measured module identities, CPU ms,
pureMs, speed and presentation ceilings are unavailable. MARKs are not frames;
no browser-FPS or optimization claim is made.

Box ID, state, expiry, creation/deletion times and stop receipt are all null.
No remote or timed process, game, browser, worker or download started.
The plan process exited; the task's board watcher is stopped before final
sealing. Only this note is committed, with immediate strict-SSH pull/push;
the ignored result is written last after publication and delivery evidence.
