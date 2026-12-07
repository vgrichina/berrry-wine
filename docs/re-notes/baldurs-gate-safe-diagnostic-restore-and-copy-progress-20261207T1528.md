# Chapters I–II diagnostic-output isolation gate

Run: `baldurs-gate-safe-diagnostic-restore-and-copy-progress-20261207T1528`.
Parents: [1352 active loading copy](baldurs-gate-loading-area-event-and-map-gameplay-20261207T1352.md), commit `ce6ba9e7c`, and [1516 copy-completion contract](baldurs-gate-area-copy-completion-contract-20261207T1516.md), commit `c6863427b60a`.

**The requested safe restore and copy continuation remain unperformed.** No supported diagnostic-output isolation was found in the earning runtime. Native authored controls establish the precise existing behavior; they do not prove a new relocation implementation preserves the entire retained game state. No generic relocation feature or production change is published. This is an unresolved admission constraint, not a proof that every possible future diagnostic extension is impossible.

This work is Windows 98 emulator compatibility engineering. No original guest instruction is executed, patched or called in this task. No game, controller endpoint, emulator admission or weighted slot is used.

## The constraint

The earning source is `51dc50d8595dfd650d06b99d23c4c35ed4347f12`, original module SHA-256 `e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151`, with historical snapshot twin identity `6a4d274fffb71116b6ceb68cf081aea1937b788b5c034ea7a5ae3a1a766d8174`. This task neither compiles nor instantiates either game module. The retained DEBUG snapshot is batch 3497, SHA-256 `91a1989f9c731fa46ce6d4f1944bc645ce2bb33e3be52ca4cf80c0339e400553`; FIRST311 is SHA-256 `a7c29ff4721ea9bbc58588e718a9541d1e3134d1d78454d9036a6e5fb1f0a773`.

The exact command includes `--value-probe-out=<1352 run>/game/probes.json`. The historical `lib/snapshot/session.js` retains that complete argument in the run fingerprint. It checks module identity and that fingerprint before host admission or memory restore. Unknown options also remain fingerprinted. `test/run.js` passes the argument directly to `ValueProbe.write`; historical `lib/value-probe.js` calls `require('fs').writeFileSync(file, JSON.stringify(this.report()))`. There is no separate writer injection or artifact destination option on that path. Current tree inspection also found no supported isolation option; mutable tree code was not substituted for historical code.

The historical `preload.cjs` and descriptor-sealing helper additionally name the old `source-observations.jsonl` and `fd-observations.jsonl` audit destinations. Reusing the historical preload verbatim would append to sealed diagnostics even before the exit probe report. It was read but never executed. The native fixture installs the unchanged published scoped loader with an explicitly task-owned audit destination, without importing that preload or descriptor helper. Its protected source reads match the earning metadata. This fixture wiring is not represented as a qualified game runtime.

Renaming the probe argument does not solve the fingerprint gate. Keeping it unchanged without isolation would overwrite the old probe report. A newly authored diagnostic sink in current runtime source would not automatically exist in the Git-pinned historical runtime; changing the runtime or interposing its filesystem requires its own identity and noninterference proof. This task supplies no such implementation or proof. No filesystem interception, path overlay, temporary replacement, guest-file redirection, fingerprint exemption or ignored unknown argument was introduced. The earlier failed restore is preserved, not retried.

## Native controls and their limits

The authored controls run under Node 24.18.1, the actual historical session and ValueProbe components, and finite 60-second `tools/native-supervise.cjs` custody. They use an instantiated authored Wasm module with an empty `run`, its mutable global, a separate 64 KiB memory and one host part containing JSON and a blob. This is not a game fixture and is not the FULL512/all-4415/all-19 acceptance proof.

- An authored save restores with the complete original fingerprint. Its memory sentinel, host JSON and blob restore correctly.
- Renaming only `--value-probe-out` rejects before memory or host restoration. Adding a proposed but unsupported relocation flag also rejects, as does a separate unknown-setting control. No unknown argument is silently accepted as diagnostic.
- The real historical `ValueProbe.write` overwrites a task-owned stand-in at its literal argument. A second identical report write is byte-idempotent. No second destination is created. The fixture never passes an original sealed path to the writer.
- Hashes of the initialized authored memory, all exported mutable globals and its host JSON/blob agree before and after the two report writes. This demonstrates baseline report-write purity for that authored state; it does not demonstrate relocation safety or timing equivalence for BG.

All controls pass. Ten actual protected source reads match the earning source manifest. Every file in the original 1352 artifact-seal list is size/hash checked before and after the controls, including old probe output, loader audits, both snapshots and the retained original module. No source archive, game media duplicate, memory dump, capture, WARP or new save is produced. Media55, compiler, FD/empty-Worker and full restore observer checks were not rerun or claimed: no game admission reached those gates.

## Disposition

Precise blocker: **BG-HISTORICAL-DIAGNOSTIC-OUTPUT-ISOLATION-UNPROVED**. A diagnostic-only extension still needs native positive/negative controls proving exact fingerprint, guest/state identity and inability to write any sealed original path, including audit destinations. Only after that may DEBUG3497 be restored and compared after all serializers and before STEP against every page of FULL512 including zeros, all 4415 mutable globals in every instance and complete canonical JSON/every blob of all 19 host parts, followed by exactly +40 and the authorized bounded ordinary continuation. None of those BG gates closes here.

The last observed game remains an active copy at 3,320,832 of 25,281,544 bytes at batch 3600. Final tail, copy return, cache publication, loading-state exit, area producer/wake and responsive map remain unobserved. No hang, new generic defect, speculative area fix or completion is claimed.

Native custody exits zero with no tracked leaks, a stopped disk monitor and joined output. The sampled native free-space minimum is 1,535,868,928 bytes; writes have an explicit 1.5 GB admission guard. Logs are gzip-verified and fsynced on closure. No game exists to QUIT or drain; no slots need releasing. No temporary box was created: box ID/state/expiry/create/delete/stop receipt are null. CPU and FPS are null. Foreign WIP, rejected actions and parts, LF20320 blit work and Disciples1380 closeout are untouched. This documentation-only publication makes no locked-build or production-fix claim.

Evidence, controls, original-seal readbacks, custody, source-read audit, publication and recovery records live under `scratch/runs/baldurs-gate-safe-diagnostic-restore-and-copy-progress-20261207T1528/`. Per-app entry: `scratch/perf-suite/baldurs_gate_chapters_1_2_demo/safe-diagnostic-restore-and-copy-progress-20261207T1528.json`. `result.json` is written last.
