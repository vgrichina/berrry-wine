# AoE1 villager training stopped at qualification, 2026-12-06

No villager training was attempted. The required fixture held-key read
returned `{queue:[], mouseButtons:0, pressed:{}}`, so the assertion that
the numeric key was held failed. The read immediately followed keydown,
without a guest advance. This establishes a qualification gap, not an
emulator input defect. The shell nevertheless continued to the next command
and launched the original: the launch was not conditionally gated on the
assertion's success. That consumed the single authorized restore before
the gap was noticed. The original was then quit normally at S2670 with
zero advances and no gameplay input. No second original was attempted.

The operational cap change itself passed. Canonical
`lib/snapshot/session.js` excludes `--max-batches` in `NON_EXECUTION`;
`runFingerprint` gives identical fingerprints for caps3000 and6000.
The unmodified strict loader compares module SHA and the remaining
fingerprint before restoring state. A harmless fixture saved normally
at cap3000, reported DONE at S42, quit, and restored strictly at cap6000.
It then answered the planned read queries and quit normally. This evidence
supports raising only that operational limit; it does not qualify held input.

The one original used the predecessor wood-delivery recovery recipe with
only `--max-batches=3000` changed to6000. Its source S2670 checkpoint SHA256
is `107c37960077368583ef0208d812f8fdd23e94f9ca2129e7fabe3c1614a3ab07`.
Offline decoding passed full512MiB memory, two instances with4411 globals
each and19 host parts. The strict live load logged the same batch, instance
and part counts. The reviewed unchanged capture shows food300 and wood221.
Module SHA256 remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
matching facts SHA256
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`.
The fingerprint, VFS, guest clock and other arguments were preserved.

Before transport,385 source pins and144 input pins covered runtime,
MIDI,153 compiler inputs and `tools/build-compile-wat.js`. All219 fixture,
217 fixture-restore and244 original actual-load records matched; postflight
source/input drift was empty. Exact Node24.18.1 executable SHA and native
zstd passed. Numeric key edges, balanced mouse edges, read snapshot, normal
fixture save DONE and ordinary Quit were exercised; held-state qualification
explicitly failed. These controls implement Windows guest input for emulator
compatibility, with no guest writes or loader changes.

All three runtimes quit with exit0 and both EOFs. All nine recorded
runtime/controller/supervisor PIDs are absent; owned watcher stopped and
weighted slots released. Minimum sampled /home free space was2,978,680,832
bytes. There were no UNKNOWN replies, resends, stale endpoint contacts,
workers, WARP, full dumps, copies, boxes or maintained code changes.
Box ID/state/expiry/stop receipt are null. No food charge, production progress,
new villager or new original checkpoint is claimed. The existing S2670
checkpoint remains the recovery point. A future separately authorized task
must qualify an actual held-state observation after fixture advancement and
gate the original launch on successful qualification.

Evidence: `scratch/runs/aoe1-house-wood-checkpoint-villager-training-20261206T033220/`.
`qualification-failure.json` records the failure and launch mistake;
`cap-fixture-proof.json` records the successful operational-cap test.
`result.json` is written last after cleanup and publication.
