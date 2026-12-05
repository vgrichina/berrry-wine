# Heroes III exact checkpoint/capture boundary (2026-12-05)

Windows 98 emulator compatibility and ordinary guest-input engineering. Evidence:
`scratch/runs/heroes3-exact-checkpoint-capture-boundary-20261205T202148/`.
The original266 source pins, Node20, module0408, save044349, prepared24 media
pins, finite D: negative lookups and16MiB sidecar declaration remain unchanged.
The proven S3863 normal restore and historical SeaChest1500 evidence remain
unchanged, as do all earlier UNKNOWNs and rejected actions.

## Boundary cause and controller fix

The frozen step ACK is delivered after the next loop top has already passed
its snapshot and recorder hooks. A control save queued at that ACK cannot
save the boundary retroactively. In the previous task, a save requested after
WARP started at5100 actually saved5101. That recording remains unaligned.

`tools/heroes3-checkpoint-capture.cjs` finishes a bounded quiet control save,
reads its actual returned batch, and verifies that batch against the validated
WASNAP container. Only then does it construct a new recording scope with a
normal startup restore and WARP FROM equal to that actual saved batch. It
rejects a caller-supplied batch that disagrees with the checkpoint bytes. It
never rewrites a snapshot, edits recorder metadata or relaxes strict replay.
The helper also verifies both endpoint dimensions, END and closed writer FD
before quit. Every guest step in this task uses a separate ACK and fresh
persistent nonce; ordinary west-arrow edges are balanced.

## Regression fixture

The maintained regression generates a harmless PE with eleven sleeping guest
threads plus main and executes the actual CLI. Its save request at frozen
ACK2 lands at actual3. A fresh ordinary restore records3..6: twelve native
instances, both memory/globals endpoints, END and closed writer before quit.
The stale ACK2 capture plan is refused. Strict FULL V8 and SpiderMonkey both
match all memory and all4411 globals in every instance at both endpoints.
The locked build passes.

An initial fixture V8 verifier was interrupted by this worker while checking
admission; its failed receipt is retained as `fixture/strict-interrupted.json`.
A subsequent launch refused an existing output filename before starting an
engine. Fresh separately named verification processes then both passed;
`fixture/strict2-results.json` is the successful proof. Neither failure is
relabelled as a pass.

## Original game route

Two fresh game scopes are authorized and used. The first normally restores the
prior actual5101 checkpoint as a save source only and saves a new quiet
checkpoint at5102. The second normally restores that exact new checkpoint;
its initial PNG equals the first scope's final PNG byte for byte. Offline
`alignment.json` compares the original checkpoint bytes with the actual WARP
SNAP: the full512MiB memory and all4410 saved globals in all twelve instances
match. The added recorder run-depth global is zero in every instance, giving
4411 recorder globals per instance. The checkpoint is never edited.

Final replay, scene review, canonical qualification and closure results are
recorded in this run's `result.json`, written last. No CPU number or quiet
benchmark box is requested or claimed; box ID/state/expiry/stop receipt are
null. The old5101 checkpoint/5100 replay remains explicitly excluded.

The original capture completed5102..5202 with **10000 guest milliseconds,
13 actual presentation events and299 run calls**. The red-flag boat moves west
along the shore; the coast and nearby landmarks scroll east by one tile.
It finishes stopped with its sail down, Day6 and gold23000. No new chest or
reward is claimed. Both game runtimes, native supervisors and overall
watchdogs exit0; both runtime pipes reach EOF. END and the closed writer FD
were proved before ordinary quit.

Fresh V8 15.7.57 and SpiderMonkey C158 strictly verify the complete recording:
FULL memory and all4411 globals in each of twelve instances at BOTH5102 and
5202, without settings, loose mismatches or flush. The finite globals sidecar
remains below16MiB. Canonical `loadRecipe` and `projectCapture` pass. The isolated
suite is `scratch/perf-suite/heroes3-exact-checkpoint-capture-boundary-20261205/`,
with the per-game entry at
`scratch/perf-suite/heroes3_demo/exact-checkpoint-capture-boundary-20261205.json`.
The existing historical root recipe is unchanged. CPU is null; this task runs
no benchmark box and makes no performance comparison.
