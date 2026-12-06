# Alpha Centauri post-combat Mine continuation, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-post-combat-mine-completion-20261206T044720/`.
Windows emulator compatibility/input engineering for the guest game. No guest
writes, emulator changes, workers, WARP, dumps, media copies or benchmark boxes.

The automatic Mind Worms versus Spartan Scout Rover combat finished through
150 neutral advances. Waiting Scout Patrol returned (selected0), and Formers9
retained Mine order6 while work advanced **10 →12**. Completion, final countdown
and completed terrain are **unverified**. No full-turn count is inferred.
Explore was preserved; no research confirmation appeared.

ONE strict S7119 restore used `restoreArgs` verbatim from the predecessor
checkpoint recipe, snapshot SHA580968c6d1b176c6090659bb7827d6c1e461101be5977bf36ad05ba59e2ad1ce,
historical module613b8a3e, all512media, full512MiB memory, three actual instances
with4411saved mutable globals each, and19host parts. No second restore.

Early useful normal **S7270** saved DONE, immediately after the S7269 read
(selected0, order6, work12, spent3): `game/selector-route.wasnap`, SHA256
`9cc8b87555f3a2091ff944fae51f68c7cf4988f1ddca1606811d4ad745407801`.
Offline all23chunks, lengths/hashes/trailer,19parts,3instances and execution
fingerprint passed. `checkpoint-resume-recipe.json` changes only snapshot-load
in restoreArgs. This checkpoint was never restored again.

The first map click338,333 recentered the map. A freshly viewed Formers532,293
click did not open an order dialog; no cancellation or reissue was performed.
Fresh Menu63,538 and Action40,430 views settled after neutral advances and
showed Skip Turn247,430. Before that selection, the supervisor received an
incoming **SIGTERM at04:50:46.169 UTC**, sender **UNKNOWN** (Node has no siginfo).
The process scope closed, with guest/controller0 and bothEOF, but **no ordinary
original Quit**. Four subsequent local calls were rejected by the close guard
before transport; zero post-close endpoint requests, no UNKNOWN/resend/retry.
The attempted Skip Turn was never sent. Its pre-guard choices ledger entry is
an intent, not an actual fifth UI choice. Last observed batch7390.

Actual totals: **271 advances,4 UI choices,1 save,73 matched requests**; at
most5TOTAL steps per command. Bounds were15minutes/1800advances/18choices.
No Space shortcut, EndTurn/Yes loops or repeated ranking traces.

Before transport: syntax compilation and an awaited harmless fixture executed
the verbatim query, numeric13/32/9/39 down/up with held/released assertions
after advances, balanced numeric mouse coordinates with advances, read-only
snapshot, normal save DONE, and ordinary Quit. False fixture gate admits zero
originals. Input consumption/dispatch assertions remain **postflight-only**;
that historical prospective assertion gap is preserved explicitly.

426 pretransport pins cover runtime/input/MIDI/compiler closure,153compiler
inputs, all7build files, watx-facts and build-compile-wat. All171fixture and
173original loaded records matched, with no drift. Every runtime Node child,
including the in-process native supervisor, used absolute Node24.18.1 with
own executable SHA f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a
and zstd guard. Two weighted slots and loop-top readiness preceded requests;
admission stayed separate from the unchanged55000ms reply timer. Historical
full host byte identity and predecessor initial signal sender remain unknown.

Fixture closed ordinarily. All six owned runtime/controller/launcher PIDs
are absent, weighted slot holders closed, and watcher stopped. Sampled runtime
/home minimum1765756928bytes exceeded1.5GB. Box ID/state/expiry/stop receipt
are null. No maintained emulator defect was established, so no code fix/build.
This unique note is the sole tracked change; result.json is written last after
publication and ownership release.
