# Current-main Captain Claw gameplay snapshot and replay — 6396

Run: `scratch/runs/claw-perf-suite-20261215T6396/`. Reusable entry: `scratch/perf-suite/captain_claw_demo/current-main-6396-20261215/suite/captain_claw_demo/`. [Tracked recipe and recovery](recipes/captain_claw_demo/current-main-6396/README.md).

This is fresh CLI compatibility/performance work on the Win98 emulator and original Captain Claw demo. No earlier browser UNKNOWN scope was reopened. The three registered installer-produced runtime files were present and their exact maintained hashes match before/after; no installed fixture was modified, synthesized or patched.

## Source, checkpoint and gameplay

The first operation was a strict normal pull under `/tmp/wine-git-sync.lock`. The full Node 24 build subsequently used canonical main **25cfaec9f3eaae84e0cd3d4405f70aca94dd66b7**, including published FTOL fix 8961279c7, with empty source overlays. Physical foreign WIP was excluded using scoped Git reads. Build admission held all three emulator slots and `/tmp/wine-build.lock`, then released before gameplay.

Base module SHA-256: `1a6b2267e85d9585f228bd209a8961f289b729b7e26b5b84071bab034f8af45a`. Maintained snapshot preparation yields recorded module `38457480003a1b0fb41f678474080c15974dec710e50c0ceb0b2876962dbd7e0`. These are capture-time source identities, not labels updated to a later HEAD.

A fresh original boot, Single Player click at batch 500 and ordinary scheduled controls earned actual S1500. `tools/snapshot-verify.js` at 1500 with k=60 passed original continuation, restored continuation and round-trip verification, including all memory/globals, native host backing bytes and validated physical shared-heap identity mappings. Selected native screenshots were personally inspected: La Roca gameplay, scrolling, score 0→10,100 and health 100→90. The input holds/releases Right, Jump, Sword and Fire. No onscreen timer is asserted; actual saved branch-clock readers establish duration.

## Accepted complete window

| Item | Result |
| --- | --- |
| Actual snapshot / window | 1500 / 1500:1548 |
| Calls / guest duration / presentations | 384 / 10,329 ms / 73 |
| Actual `get_branch_clock` | 1 in both native instances |
| Native warm, cold default and independent cold null | Complete END; primary exit 0; stdout/stderr EOF |
| Node strict self-replay | All three pass complete chain, crossings, arguments, returns, FULL and GHASH |
| V8 and SpiderMonkey | All six arm/engine combinations pass complete END, FULL and GHASH |
| Every mutable global / instance | 5,150 × 2, raw words match each native producer at start and complete END |
| Full memory | Every 536,870,912 bytes match each native producer at start and complete END |
| Cold default/null native endpoints | Same full memory and globals at start, final MARK and END |
| Native host endpoint | All 21 parts; five full backing blobs totaling 16,814,208 bytes |

Both cold arms load the earned S with `--snapshot-retranslate --branch-clock`, resetting translation before the recorder's SNAP. The null arm repeats the identical default policy. All segments and footer are consumed. Lossless authenticated gzip recovery supplies the raw standard perf-suite entry; standard raw replay CLI checks pass on both engines (V8 15.7.57; SpiderMonkey JavaScript-C158.0). The unmodified `loadRecipe`, `projectCapture`, `loadSuite` and CLI validator accept the final single-app entry; validated inputs are not a measured corpus gate. Original full native observations remain available, including complete host backing bytes rather than only blob lengths.

The only raw host inequality between cold default/null is physical shared-heap process/session/incarnation identity. The maintained `compareSnapshotStates` validates both complete actor/holder graphs through the production importer, retains the complete mapping, and compares logical state. Every backing byte is independently exact. There are no private-state masks, relaxed exports, altered producer bytes/work counts or weakened guards.

## Historical cold failure and all raw inequalities

A focused negative control applies the historical helper operation—`xlat_reset` after restoring the warm WARP SNAP—and reproduces batch-1500 `get_eip`: actual **0x63e2ec**, recorded **0x63e305**. The recent strict trace includes the secondary MIDI thread's `wait_single`. The native cold producer records that actual cold crossing sequence; its unchanged strict replay passes. The repair is the recording/recovery workflow, not an emulator source change or a loose-return exception.

Warm and cold intentionally retain different translation starts. Complete raw memory ranges and every differing global's raw words/source name are recorded in the run's `raw-suite48-differences.json`; full native host JSON/backing comparisons are in `host-suite48-differences.json`. At start, 31,549 memory bytes and 18 instance-global values differ; at complete END, 1,029,066 memory bytes and 223 instance-global values differ. Differences are inventoried, never normalized to claim warm/cold whole-state equality. Translation arenas, decoder indexes, caches, compiler scratch/counters and the secondary thread's EIP/debug history account for the differences. The host run-loop's stuck detector records that same secondary EIP; physical heap identities are mapped only with the full census. All host backing bytes also match warm/cold. This is not an app gate or optimization qualification.

Final MARK is an intermediate position: record.finish emits a trailing service-clock MEM before HASH/GHASH/END. Each replay's final MARK differs from the native complete endpoint by one byte in `$SERVICE_CLOCK`; all mutable globals already match. Complete END resolves that byte exactly. The first own observer incorrectly asserted native memory equality at MARK and stopped; its failed scope and checker are retained. The corrected observer retains the intermediate inequality and continues through all original END/FULL/return guards.

## Exclusions, lifecycle and limits

The initial warm capture received an unexplained external incoming SIGTERM about 26 seconds after launch, well before its 720-second deadline. It closed native 1 / primary SIGKILL / both EOF, without END or a Worker-join acceptance claim. Its sender remains unknown. It is excluded; no stale endpoint was contacted. A fresh ordinary capture used new processes/output paths and signal-send auditing and closed normally.

An earlier complete 1500:1560 recording passed all replay/native checks but measured **12,902 guest milliseconds**, exceeding the standard 8–12-second recipe policy. The unmodified validator rejected it. It remains diagnostic evidence. The final 48-batch window was freshly recorded in all three native arms, not trimmed or relabelled. An unpublished metadata-generator omission of the four required artifact identities was corrected by deriving each SHA-256 from the actual pinned bytes; the failed validation is retained and the final unchanged validator passes. An early offline host-comparison helper tried to revive reference tokens unnecessarily; that decoder error is retained, and the final comparator compares complete serialized parts/backing directly and decodes only shared-heap state with the maintained validator.

Every accepted WARP producer retires eight actual Workers: four scan Workers exit naturally, and four process-desktop/named-event Workers have actual exit events plus awaited terminate joins. Original snapshot-verifier processes have their own exit/join evidence. Fixed primary/control/native deadlines, both EOFs, tracked PID absence and resource receipts are retained. Emulator admission uses an atomic free pair; no compiler overlap, foreign kills or stale endpoint reuse occurred. Disk and RAM admission floors were enforced.

No final CPU timing, PMU baseline, optimization win, app gate, browser qualification or whole-corpus audit was performed. Shared-ops CPU receipts are diagnostic only. Boat box ID, state, expiry, creation time, watchdog and stop receipt are **null**. Final evidence is sealed in the run's `result.json`, written last after publication and closure checks.
