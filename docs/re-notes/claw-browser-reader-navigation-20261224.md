# Captain Claw: fixture navigation repaired; original busy admission failed

**Navigation and the actual owning-Worker sparse-reader matrix passed. The one original run failed an authored validator before its designated busy interval. Sustained busy speed, a proven cap, normal Quit, unforced retirement and separate `client.finish()` remain open.** No emulator implementation or failed caller was committed.

Evidence: `scratch/runs/P1-claw-browser-reader-navigation-20261224/`. Start with `RECOVERY.md`, `result.json`, `postmortem.json`, `navigation-comparison.json`, `reader-matrix-5/reader-controls.json`, `browser-error.json` and `original-terminal-closure.json`. This independently registered assignment began at 18:06:49.356 UTC on 2026-12-24, with absolute deadline 19:06:49.356. No worker was spawned. This is Windows 98 emulator compatibility/timing engineering: reads of guest state and ordinary game input, without real-user capture or security research. Foreign MDK2/graphics/held changes were untouched.

## Actual caller diagnosis

The [previous fixture](claw-sparse-observer-busy-20261224.md) and its Chrome scopes remain closed and immutable. ROOT's host-only HTTP preflight established exact index bytes and headers, but did not qualify that fixture's browser navigation.

The new run-local caller records server connections, socket data, HTTP requests **before** the pinned read, read entry/exit and response receipts. It also records CDP Page, Network, Inspector, Runtime and target events with actual browser PID, target, session, frame, loader and request identities. All CDP commands keep their original fixed deadlines; no stale request is replayed.

Four distinct, supervised diagnostic namespaces establish the caller difference:

| Scope | DBUS session environment | Host warm request | Browser result |
| --- | --- | --- | --- |
| `navigation-trace` | retained | no | UNKNOWN `Page.navigate` at 15,000 ms; two TCP connections, zero HTTP requests |
| `navigation-dbus` | removed | yes | PASS; 185 total HTTP requests, including host preflight |
| `navigation-retained-warm` | retained | yes | UNKNOWN at the same deadline; three connections, only the host request |
| `navigation-dbus-cold` | removed | no | PASS; 184 HTTP requests |

Removing `DBUS_SESSION_BUS_ADDRESS`, as the previously working ordinary `browser.cjs` already did, repairs this authored fixture caller. The warm pair isolates that environment difference; the cold pass excludes warming as a requirement. The deeper Chrome/DBUS cause is unproved. GPU stderr alone is not causal evidence. Device metrics and the scoped published-source preload did not need to be removed. Failed diagnostic browsers were joined with both streams drained, then their disk workspaces removed; later tests used new namespaces.

## Actual sparse-reader qualification

The maintained pure `self.memUtils.g2w/g2wSpan` path is used with the actual lexical Worker instance, memory, current buffer, tid, slot, endpoint and image base. The reader splits at guest page boundaries, retranslates each part and checks mappings again after copying. It never uses affine `RegionMap.g2w` for reads or invokes WAT translation-miss exports.

Final `reader-matrix-5` runs in the canonical browser dedicated Worker, tid 1 / slot 0. A real 8 MiB guest allocation produces legitimate high-heap pointer `2122252292`, beyond the direct window: sparse backing `134217732`; old affine offset `2118131716` fails the positive regression. The matrix covers allocator remap/unmap, DIB storage, noncontiguous two-page edges, NULL/range/overflow, wrong actual memory/buffer/CPU/instance/tid/slot/endpoint/base, initializing, base constructor, manager constructor, unbound state, active populated optional chains and retirement. Bound manager/state/services gates prevent following an unfinished chain. The populated surface chain resolves COM marker `0xcaca0010`, API 1012 (`IDirectDrawSurface_Flip`).

Every final read case compares all 512 MiB of linear memory in 512 SHA chunks, including the PTE region, and 23 explicit, defined register/settings getters before and after the read. All are unchanged. This module exports zero `WebAssembly.Global` objects: the generic `globalsUnchanged` field is vacuous and **does not compare unexported globals**. The first fixture's whole-memory comparison failed while the authored clock publisher was live; its failure is retained, not relabeled. Later fixture-only runs hold that publisher during read comparisons. The original game's clock is never held. A second diagnostic admission failed before Chrome because its caller reused a lease namespace; the corrected matrix uses a distinct scope.

Marker controls in the actual production Node owning Worker pass exact marker 257 / lower alias 0 / disabled 0 / rearm 257, shadow 0, pace 0 and debug 0. Pure reader tests, fixed 60-second input cancellation/release controls, actual lease contention/release/single-child controls, native source-mismatch/cancel/deadline controls, locked pngjs import/roundtrip, short disk-backed socket, combined-output accounting and maintained finish-protocol tests also pass. No debugger or costly verifier is enabled.

These qualify the sparse reader, **not the original busy-admission validator**. The canonical matrix reports `chain=0, uop=1`; it exercises the reader and observer but does not call the game-specific `validate()` admission function. Its separate synthetic validation test uses `chain=1`. Missing that discrepancy caused the original failure below.

## One original and exact terminal cause

The normal headful original starts at **18:22:43.047**, under detached reaper 2320689 and custody 2320698. Its unchanged maximum is 1,800 seconds, deadline 18:52:43.047, cleanup 18:53:03.047. The launch command exits 0 immediately; regular-file output and actual parent joins carry runtime custody. Before admission, the same detached entry passes a harmless 315-second liveness fixture, a known-sender SA_SIGINFO test and a finite deadline cancellation test. This is bounded evidence, not proof of every possible external tool lifetime or the reason for the earlier LF2 termination.

Published runtime source/media/module OIDs are checked before dispatch. The pinned published base is `64e42216cb670164cfa9148b7f340440e12269b4`; later ROOT documentation updates do not alter the checked runtime inputs. The tested module is 2,950,067 bytes, SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`; EXE SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. The retained canonical compiler's 188 reads / 176 distinct inputs and 165 WAT facts match the published inputs. No dirty physical module is adopted and no fresh build is claimed.

Selected personally reviewed screenshots show the title, La Roca loading, the initial corridor, then Claw crossing swords with a purple Officer beside crates/barrels and a ladder. Ordinary movement and attack reach the predesignated scene. The observer resolves the real active application/manager/CPlay receiver, gates `[1,1]`, manager gate 0, bound services, optional drawing chain and Flip thunk. Published disassembly/source ties `0x46976b` to normal CPlay/CRacing post-update/draw completion and the surface submission path; it does not prove successful display or universal actor completion.

Immediately before the one fixed busy action, `observer.cjs:44` executes **`assert(row.chain&&row.uop)`**. The actual Worker has **chain 0 / uop 1**. The assertion fails before busy input begins, at 18:26:06. The synthetic control's chain 1 assumption was an authored error. The failed candidate is preserved unchanged; no setting, guard or timeout was changed to bypass it.

Custody cancels after the driver queue closes. Linux SA_SIGINFO records actual initiating sender **2320698** to native owner 2320786, followed by lease owner 2320750. ROOT's guardian did not initiate this termination. The native process exits 1; Chrome receives SIGTERM. This is forced failure cleanup, not guest Quit or natural retirement. No second original or stale endpoint contact follows.

All 389 passive samples are retained. The 108 active-play samples include loading, quiet review and ordinary movement tails: 3,116 completions over 53.576 Worker seconds, approximately 58.16 callbacks/s. This exploratory aggregate is **not the designated sustained busy interval, a 30-fps acceptance result or universal FPS**. Independent explicit presentation count rises by 3,841 over the corresponding page interval. Original mixed audio runs and advances, with nonzero analyser levels; fidelity is not established by that observation. Last input state is neutral with no pending events. The observed optional limiter is disabled (`enabled=0, duration=0, timestamp=0`); display-vsync is 1. No universal cap is inferred from those fields, GAME/rAF or 18/33-ms constants. No endpoint profile is taken because the busy interval never starts; this failure does not establish slow execution.

## Closure and remaining gates

Actual native/custody/reaper joins complete at 18:26:06.530. Chrome has both stdout/stderr EOFs; controller gzip streams fully decode. Native and custody report no leaks. Offline verification at 18:26:33 finds every tracked PID absent, all four heavy/emulator leases free and the disk workspace removed. Heavy custody is explicitly handed to LF2/ROOT at 18:26:34, rather than held through the reserved maximum. The resource guard records no trigger: maximum output 31,354,880 bytes, maximum tree RSS 2,772,561,920 bytes, sampled minimum free disk 7,319,105,536 bytes.

The next separately authorized task must correct and actually qualify the admission validator against the canonical default configuration before spending another original. This assignment cannot repair its missed busy/Quit gates after its only original is terminal. Sustained busy work, scoped comparison against 30/the proven cap, full audio/input qualification, normal Quit, unforced retirement and separate maintained `client.finish()` remain open. The passing host finish fixture is not original finish evidence.

Only this truthful documentation is published. There are no maintained source changes, optimization, capture series, WARP replay, final CPU measurements on the busy ops box, Wine reference, external/generated audio, public deployment or Boat box. External box ID, state, expiry and stop receipt are all null. ROOT guardian 2285714/start 196159337, expiry 21:05:54.253, remains ROOT-owned and untouched.
