# Civilization II MGE busy cadence and contributing cost — 2026-12-24

The fresh original produced a correctly scoped map-copy count and three contributing-endpoint profiles. **No universal GAME FPS or engine cap was established; the 30fps gate remains OPEN.** The original then hit the exact RAM floor before normal Quit. Normal guest Quit/ExitProcess0, unforced retirement and separate client.finish therefore remain **NOT PASSED** for this run. Physical process/lock/workspace closure passed. No emulator optimization, guest patch, maintained observer or app-config change was made.

Evidence: `scratch/runs/P1-civ2-mge-busy-cadence-20261224/`. This is Win98 emulator compatibility/performance inspection of the original program, including read-only disassembly and normal emulated input; it is not security research or guest-state patching.

## Engine boundary and clock

Original `installed/civ2.exe`: 1,970,688 bytes, SHA-256 `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`, image base `0x400000`. `engine-imports.json`, `engine-excerpts-*.txt` and `redraw-install-sites.txt` retain the byte-pinned analysis. These are descriptive inferred roles, not original source symbols.

- `0x402120 -> 0x55b6fe -> 0x55b6a6` pumps messages. Pump iterations are not simulation updates.
- `0x453077` is a parameterized elapsed-time wait, approximately argument × 50 / 3 milliseconds, pumping messages while waiting. The original also has a local 22ms animation wait around `0x4d83a7`, a local 64ms movement/animation wait in `0x52c5d3`, and a parameterized/option-bypassed delay around `0x51d0e9`. These are different local animation paths; none establishes a universal map/unit/order cap. Their numerical reciprocals are not game FPS.
- `0x45eb67` is a visibility predicate, not a redraw boundary.
- Map objects start at `0x5ebad8`, stride 1008, with up to eight views. Setup installs callback `0x408b7e`; recentering at `0x408bd2` calls `0x45f4d8`. That function prepares/draws a full map and conditionally calls `0x45f2d7` to copy it.
- In `0x45f2d7`, `0x45f309` calls `0x4024a0`; **`0x45f30e` is the return landing after that helper**. The helper goes through `0x4024c0`, `0x5604a9`, `0x55c741`, then BitBlt at `0x55c7ad`. The copy helper has no universal scheduling cap.
- Partial tile path `0x45f271 -> 0x4024c0(rect)` bypasses this marker. Unit animations, city UI, orders and simulation turns need not pass it. Multiple map views can pass it. A helper returning also does not establish successful BitBlt, a visible full publication, or a displayed frame. Uploads and final display composition are separate boundaries.

Consequently the measured unit is **entries to the full-map-copy-helper return path on the owning main CPU instance**. It is not a simulation tick, successful full publication, or universal update. A successful universal full-publication observer was not installed or claimed. No universal update metric/cap was proven by this bounded inspection; absence of a common cap across all possible engine paths is also not proven.

`lib/apps.js` has no `civ2_mge` logicalFrame config. The published `timeGetTime` and GetTickCount handlers read host ticks; the browser Worker reads the host-published shared tick slot. CLI aggregate service clocks are explicitly excluded in web Workers. This original used the ordinary browser URL `?debug&candidates`, slice 100000, presentCap 0, threaded Workers, with no clock/pace override. No historical 20ms batch-clock number is promoted to current/default behavior.

## Qualification and one original

Strict pull first was current at published base `e1710d18725da0dac6715ba1f04f4a0164e73b30`. The Git-backed source loader excluded dirty physical runtime and the 17 held foreign files. Compiler inputs remained equivalent to the retained actual compiler-read receipt: 188 reads, 176 distinct inputs, 165 WAT facts inputs. Module: 2,950,067 bytes, SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`. This is reuse by exact source/module equivalence, not a fresh compile or physical FULL build. The full canonical facts sidecar is now absent.

Before the original, host-only actual native-entry positive, wrong-source, cancel and deadline controls passed in distinct control receipt directories. Real bounded heavy/all-three-slot queue controls passed. Final browser-entry imports, locked PNG pixel roundtrip, finish archive off/on, short disk socket and module-interface checks passed. All 158 original media files plus the 12-track graph were authenticated; no media copies, generated music, external music, snapshot, WARP or Boat box were used.

The existing logical-frame observer was used with address `0x45f30e`, **pace 0**. Its 50 existing module tests and run-local separate-instance/address-alias/off negatives passed before original. Original arming compared 96 live guest bytes at `0x45f2d7` with the authenticated PE; it did not alter guest bytes. Only main Worker endpoint 1/slot 0 was armed. Its mirror and other Worker stayed at marker/count zero. The actual original exercised the observer and reached count 55 by the post-profile tail. `observer-original-byte-proof.json`, `existing-observer-controls.json`, `cadence.jsonl` and `profile-start.json` retain the ownership evidence.

One fresh original was admitted under the bounded heavy lock plus all three emulator slots. The only imported save was predecessor `P1-civ2-mge-native-entry-onward-20261224/earned-rome-warriors-3900.sav`: 70,451 bytes, SHA-256 `e27f22573d11e1bd0b190397ff29d6a17886a5b41ab422030c6d6b5bda206cfa`. Public memory-overlay import into `c:\ca_b3900.sav` required absent target, no overwrite and full readback hash. Normal Load Game confirmed Caesar/Romans 3900 BC. Complete current images show Rome, the newly earned Warrior supported/present and active, then ordinary skip orders advancing to 3850 and 3800 BC. Arrow attempts did not visibly move units and are not represented as successful moves.

## Fixed unprofiled interval

`interval-plan.json` predesignated one `busy-start` to `busy-end` interval, minimum 30 seconds, before original. It retained review, quiet, edge, unsuccessful-input and unexplored-map tails; no search for a passing window occurred. Activity included map recentering, active unit skip orders, turn advance and 24 further sustained ordinary recenter gestures with independently balanced press/release calls. Repeated recentering eventually reached black unexplored map; that tail is retained and limits the terrain-render workload claim. The separate profiled sequence returned to Rome via the world map.

| Observation | Result |
| --- | --- |
| Owning Worker full-map-copy return entries | 27, count 0 → 27 |
| Monotonic interval bracket | 162.936899277–162.982883813 seconds |
| Diagnostic return-path rate | 0.165661567–0.165708321 returns/second |
| Original master audio clock | 118.456599 → 281.425850 seconds |
| Audio endpoint RMS | 0.062691522 at start; 0.175914830 at end |
| GAME FPS / universal cap / 30fps gate | UNKNOWN / UNKNOWN / OPEN |

The rate includes human/model review tails and deliberately spaced input. It measures the supplied work's path entries, not saturation throughput or a maximum engine rate. It cannot establish that the engine is intrinsically slow or capped at that rate. Physical speaker audition and all-track audition remain UNKNOWN. Twenty-three selected screenshot bracket pairs independently have advancing, nonzero master-analyser samples.

## Actual contributing endpoints and top cost

CDP identities, module identity, slots, exported Win32 TIDs, EIPs and monotonic profile start/stop brackets were retained, rather than selecting a filename. Three simultaneous 1ms statistical profiles cover approximately 133 seconds of the same kind of natural work, including a sustained 24-gesture world-map recenter sequence and skip orders advancing 3850 → 3800 BC. Quiet and review tails remain included. Profile time includes scheduling/wait/observer overhead; it is neither final CPU time nor unprofiled cadence.

| Profile / actual endpoint | Observed role | Leading samples |
| --- | --- | --- |
| Page target `260BEA98038DBBEBF0FD78B2937603C7`, session `D98655B1DFAF6C16BC10814C6DA4A5F6` | Main host/RPC and `Win98Renderer`; no render Worker manager was created | `input_pump_idle` 65.24% inclusive / 17.27% self; nested `nativeInputPumpIdle` 47.64% inclusive / 20.51% self; export facade 10.01% self; exact-module `get_window_thread` 5.24% self |
| Worker target `2DF9AEDC6E44FC3BB42215D88DD2408E`, session `62A85777194BF3965A297565B8F18D6A`, endpoint 1, slot 0, exported Win32 TID 1 | Original main CPU, image `0x400000`; owns redraw marker | Idle 51.97%; `$uop_fast` index 1659 10.05% self; unnamed index 4635 3.94% self / 20.77% inclusive; RPC flush/wait costs also present |
| Worker target `E2A42511F655A03EEEF900E3C6520311`, session `8D115B9709676430D4E976CC5EAD233C`, endpoint 2, slot 1, exported Win32 TID 2 | Auxiliary shared-process CPU parked at synthetic guest thunk `0x07506278`; manager internal row tid=1, startAddr/lastEip same. Precise API role not proven | Idle 60.86%; `waitStepEpoch` 38.82% inclusive, primarily blocking wait; not 38.82% CPU work |

The observed main and auxiliary Workers share the canonical WASM implementation; the auxiliary EIP is in the declared guest thunk region, not evidence that it is executing Civ2's main simulation. OS worker-thread numeric TIDs were not separately collected. Module filename alone was not used to assign roles.

The **strongest contributing cost is the page's empty native input-pump RPC path**, not a proven raster bottleneck. Inclusive ancestors (`worker.onmessage → _onMessage → serveCalls → invoke → input_pump_idle`) identify its origin. `nativeInputPumpIdle` iterates renderer windows, checking memory/process/window/thread ownership and repeatedly crossing the export facade before finding pending native pointer completion. The final state had 42 renderer windows. The percentages above overlap and must not be added as independent costs; Atomics waits and idle samples are not CPU totals.

Concrete next remedy: preserve native pointer-arrival/PM_NOREMOVE acknowledgement semantics while adding a no-pending-native-pointer fast path before enumerating windows or crossing WASM exports; otherwise index only windows with pending arrivals and retain memory, HWND generation, owner TID, visibility, process lifetime and child/filter checks. Validate that change separately with pointer-arrival/message-filter/lifetime negatives and one ordinary original. No such change was made here.

WASM naming uses the exact observed binary export section for `get_window_thread` and a retained exact-module-bound partial facts map for `$uop_fast`. Other hot internal indices remain unresolved. No current physical facts table or different-module facts were used to invent names. `profile-name-authority.json` states this provenance limit.

## Genuine blocker and closure

At `2026-12-24T16:34:29.480Z`, the existing 250ms resource guard observed **2,472,398,848 bytes available RAM < 2,500,000,000** and self-signalled the owned native supervisor. The last requested measurement had completed; the subsequent Quit commands were not executed. The failed scope was closed, not retried or contacted. This is a resource-floor cancellation, not a normal guest exit or a performance-gate pass.

Disk minimum was 7,532,068,864 bytes against the exact 6,000,000,000 floor; maximum owned RSS 3,031,740,416 against 3,758,096,384 (3584 MiB), maximum allocated output 24,924,160 against 268,435,456 (256 MiB). No budget/floor raising or manual recovery occurred. Queue/lock wait counted within the 1800-second original allowance and same 45-minute assignment deadline. Supervisor finished `16:34:30.188Z`, under a second after the guard trigger.

`closed-scope.json` verifies 45 owned PIDs absent, six owned groups empty, owned descriptors closed, all four locks free at inspection, and disk-backed `/tmp/cq24-*` workspace removed. Controller stdout/stderr both reached EOF, finished gzip and fsync; whole decompressions match 535,872 and zero bytes, respectively. Actual native/client/Chrome joins are retained. The inherited tool PTY has **UNKNOWN independent EOF evidence**; it is not promoted from tool completion. Root guardian PID 2111588/start 195436204 was untouched. Boat ID/state/expiry/stop receipt are all null.

All 158 media files were rehashed unchanged; 183 served source/media responses, five disc ranges, 367 Git-backed source reads and 32 selected full PNGs passed offline postflight checks. The 17 held foreign files and their binary diff remained exact; MDK2-owned files were not edited. There are no maintained code edits, so no focused-code/FULL build or affected-original acceptance is claimed. This document-only publication does not close the missing normal-exit/finish gates.

The existing complete nested-full-scan WARP/capture entry blocker remains unchanged: [corpus](../perf/civ2-nested-scan-corpus-7428-20261217.md), [recipe](../perf/recipes/civ2_mge/README.md). No unchanged capture/oldseed chase was attempted. Recovery, artifact hashes and final partial result are retained in the run namespace.
