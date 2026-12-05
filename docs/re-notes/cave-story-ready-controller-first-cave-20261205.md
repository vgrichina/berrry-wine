# Cave Story readiness-first bounded attempt, 2026-12-05

Tasks T-c2cdfca7 / T-797f7d86. Evidence:
`scratch/runs/cavestory-ready-controller-first-cave-20261205T185054/`.
**First Cave and the complete fixed-work entry remain incomplete. CPU_NULL.**

Recovered the preceding result/recovery plan and the original S2700 evidence.
The retained module `15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
and region mirror were required successfully before admission. Recovery uses
Git plus `source.patch`, `runtime-new.patch`, source/media pins and immutable
references to existing unique module, compiler facts and checkpoint files.
No source tree, game media or module copies were made. Historical 98 files,
436 media pins and original recipe remain byte-exact.

This is emulated Windows guest-input compatibility work. Normal arrow/Z
controls operate the original game. No arbitrary guest patches, Wine reference
run, worker, benchmark box or deployment was used. No maintained code changed.

Previously observed extra runtime dependencies were explicitly hashed in the
new 6,876-entry manifest before launch. The predecessor's 610 observations and
50 unlisted reads remain an incomplete audit. This run observed 1,218
synchronous repository readFileSync reads with no pinned mismatch. Six
observations refer to three retained module/mirror/facts artifacts already
hashed separately by preflight/recovery, outside the read gate's pin map.
Neither inventory covers asynchronous reads or external paths; neither is
complete dependency qualification.

## Readiness and bounded execution

A harmless maintained `lib/control-server` transport fixture announced its
listener before this run's controller submitted ping/quit. Both replies
passed; the fixture exited 0. An earlier emulator-fixture slot wait was
cancelled before launch; it created no guest process and held no slot.

Two fresh Cave Story processes subsequently acquired one weighted global slot
each, with 180-second admission, 600-second native caps and a sampled 1.5 GB
free-disk guard. Both restored 4,343 pages, two instances and 19 host parts at
S2700 and emitted their actual listener-ready signal. No prior closed endpoint
was contacted. An overall finite watcher was retained; it exited when the
first scope closed and did not terminate either game. Both games ended well
inside the task's 780-second bound.

The first process's readiness-gated ping confirmed frozen batch2700. I viewed
its new starting-room PNG. Balanced Left/Z presses and releases advanced to
2750; four ordinary key edges were acknowledged and logged as consumed.
The movement PNG captured renderer canvas rather than the final DirectDraw
presentation, so it cannot establish the player's resulting location.
The shutdown DirectDraw capture shows the character at the lower-left water
in Start Point, with health3. No door interaction or First Cave transition
was established.

I then submitted `input-state` without the required `--trace-input-dispatch`
launch flag. That diagnostic failed. I closed the first scope with SIGTERM
and made no further endpoint contact. This was my controller error, not a
guest-input compatibility failure. Native exit3 reflects the unreached
requested snapshot save.

The second and final process enabled that flag. It restored and listened,
then its supervisor received SIGTERM before any controller command was sent.
Its receipt does not identify the sender; no attribution is inferred.
Native exit3 again reports the unreached save. This is an interrupted scope,
not evidence that input failed or startup-before-listen was a guest failure.
No third session was attempted.

## Evidence and closure

Neither requested4000..4500 recording began. Each WARP is32bytes with zero
calls and no original boundaries. Both remain EXCLUDED_INCOMPLETE: actual
duration/presentations, strict full-memory/all-global/two-instance endpoint
checks and V8/SpiderMonkey replay are unavailable. No checkpoint was saved;
there is no canonical measurement entry and no CPU claim. The supplemental
preparation entry is `scratch/perf-suite/cave_story/ready-controller-first-cave-20261205.json`.
The original recipe is untouched.

Both native receipts report no leaks. Recorded supervisor/game/watch PIDs
are absent, output files are closed, weighted slots are released, and no own
listener, scanner Worker, watcher or timer remains. Sampled disk minima were
above4.9GB. No benchmark box was created: box ID/state/expiry/create/delete/
stop receipt are all null. `cleanup.json`, controller transcripts, readiness
logs, recovery references and publication receipt are retained. The final
`result.json` is written last. This bounded task stops with its goal unmet.
