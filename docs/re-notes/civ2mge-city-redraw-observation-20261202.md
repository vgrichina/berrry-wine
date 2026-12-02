# Civilization II MGE city redraw observation, 2026-12-02

The original city redraw callback has positive current-runtime evidence. Both `0x4d0145` and `0x4cfc39` have two entry samples with valid city guards, and the normal drawing path and return landings also have two samples. The personally inspected final composite still shows the map instead of city information. The associated BitBlt and publication remain **UNKNOWN**; no paint fix or unsupported emulator API is established.

This is one fresh registered `civ2_mge` route for Windows 98 emulator compatibility, using the original game and ordinary retained setup/founding input. Original movement, founding and turn progress remain accepted from the earlier notes; this is not their requalification. Evidence is `scratch/runs/20261202-civ2mge-city-redraw-observation/`. No shared source, tests, TODOS, configuration or media were edited. No download, snapshot, WARP, replay, browser, benchmark box, worker, guest write, forced callback/repaint, substitute input or guest console command was used.

## Build and original identities

The relevant source owners' RELEASE records were read before execution. The worker held `/tmp/wine-build.lock` through the ordinary full build, the actual route and child closure, source/media postflight and watcher join. Hashes were not treated as a read lease. The full build passed; strict `verifyBuildProvenance()` passed before and after the route with 152 compile inputs. The build source commit is `9aef398c89fdeae39a5e45234e2b81669a16fed9`, plus retained binary Git differences and new-source patches. This shared tree is not represented as a clean commit.

- Tested module SHA-256: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Original `installed/civ2.exe`: 1,970,688 bytes; SHA-256 `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
- Runtime: `/usr/bin/node`, v20.20.2; cooperative guest threads; batch clock, tick 20, batch size 100000; supported EXE compatibility patches disabled for this original observation.

`provenance.json`, `current-facts.json`, `pins-before.json`, compressed Git patches and `media-before.json` retain recovery identities. All 664 existing game/support paths were hashed; retained historical expectations were compared where available. All 6,091 source/support pins and media hashes matched after closure. Originals remain at their recorded paths; no media or source-tree archive was copied. Recover the module from `current.wasm` and paired facts, and recover source from the recorded Git commit and patches.

At actual batch 1, the loader reported EXE original and loaded bases both `0x400000`. Nine selected 16-byte instruction ranges were read through the current guest mapping and matched the original PE: callback entry, inner entry, reject/pass/normal branches, before/after region drawing, and return landings. These are original **PE VAs**, not WASM addresses. `loaded-check-command.json` and `reply-1.json` retain the resolution and exact bytes. Later bounded getter-prefix reads also matched, but those are not full-function execution traces.

## One opening, positive callback evidence

The input list is the retained clean-record route through batch 3862, stopping before its historical Escape. It uses balanced ordinary mouse/key events and the original founding-dialog accepts. Selected personally viewed captures:

- `before-city.png`, batch 3700: Roman settler/map before founding.
- `city-opening.png`, batch 3800: Found New City dialog, “Rome Founded: 3980 B.C.”
- `city-final.png`, batch 3930: map with Rome; expected city-information content absent from the composite.

The probes were armed while frozen at batch 3700. At batch 3800 the city index was still `-1`, flags were `0/1/0`, and the two city callback entry counters had zero samples. That earlier zero is not proof of no execution. At batch 3930 the following positive samples were retained:

| Original PE VA | Meaning | Samples |
| --- | --- | ---: |
| `0x4d0145` | installed redraw wrapper entry | 2 |
| `0x4cfc39` | city draw entry | 2 |
| `0x4cfc9e` | passed initial city guards | 2 |
| `0x4cfccb` | normal mode branch | 2 |
| `0x4cfd13` | landing before region-draw call | 2 |
| `0x4cfd1d` | landing after region-draw call | 2 |
| `0x4d0155` | landing after inner callback call | 2 |

Both entry histograms have `ecx=0x61e2f8`, city index `2`, signed city-count word `3`, city-record dword `3` at `0x5d3fb4 + 88*2`, byte `0x5b2d84=1`, and flags `+0x15a0/+0x15a4/+0x15a8=0/0/0`. Wrapper entries carry return address `0x55b4e5`; inner entries carry `0x4d0155`. The source object pointer at city object `+0x40` is `0x016a2974`. Entry samples include source HDC variants `0x3107f9` and `0x310dd6`. The installed callback field remains `0x4d0145` in the final frozen state.

These are main-instance value-probe histograms, not ordered call records or cross-thread coverage. Equal sample counts do not supply invocation identities. The reject branch has zero samples, which is not independently used as absence proof; positive pass-branch and normal-path samples establish the observed boundary. Reaching region drawing and return landings does not by itself prove correct city pixels.

## Post-opening surface and window state

The bounded frozen reads at batch 3930 identify the current source HDC `0x310dd6`, selected bitmap `0x41027f`, type BITMAP, extent **660×458**, 8 bpp, stride 660. The original source wrapper also contains logical dimensions 658×458. Current compiler facts resolve emulator table bases; maintained `GdiDcState` and bitmap layouts supply field offsets. No historical WASM base was reused.

Four 8×8 storage-row patches, 256 palette indices total, were read at `(10,10)`, `(100,100)`, `(320,240)` and `(500,350)`. Three patches contain varying indices. This establishes nonuniform stored bitmap data **after** the opening. It is not a decoded city image, an observation at callback entry/return, or proof that this callback produced those particular bytes. No whole surface or frame series was dumped.

The original wrapper at city object `+0x48` currently points through `+8` to record `0x00e2e37c`; its fields contain HWND `0x10077` and destination HDC `0x3107f8`. That is post-opening object state and a static getter interpretation, not an observed BitBlt argument tuple.

| HWND | Actual class/current wndproc | Current visibility and surface |
| --- | --- | --- |
| `0x10077` | `MSWindowClass`, `0x58141f` | live, generation 119, visible child of `0x10006`; style `0x56400000`, rectangle `(-10,-9,660,460)`; no own back canvas/canonical presentation |
| `0x10006` | `MSWindowClass`, `0x58af67` | live, visible root; style `0x12cf0000`; 640×480 canonical back canvas, uploaded |
| `0x10078` | `MSWindowClass`, `0x58141f` | live, hidden root; style `0x86400000`; 646×405 canonical back canvas, uploaded=false |

For `0x10077`, both its own and its parent's renderer visibility are true and both styles include WS_VISIBLE. Actual registered class names were read from owner memory alongside renderer names. The current procedures are not inferred from the static registration address `0x57b9a8`. The neighboring hidden `0x10078` is not assumed to be the city destination. Renderer z ranks are retained but are not proof of native occlusion order. Canonical surface fields were read without calling flush or repaint. Earlier generic `back:false` fields used the wrong property spelling; the final surface read explicitly checks `_backCanvas`, correcting that diagnostic limitation.

## Remaining copy boundary and harness caveats

**The associated original `0x55c7ad` BitBlt rectangle, return, synchronous DC mappings and paired source/destination pixels were not captured.** The installed value-probe facility aggregates values into unordered histograms and has no synchronous per-hit pixel record. API tracing could have recorded arguments/returns if armed at the time, but it was not armed for this interval; frozen reads cannot reconstruct past calls. We do not claim BitBlt tracing is globally unavailable. No additional route, forced redraw or source instrumentation was used to fill the gap. Copy, clipping and inclusion of the city pixels in an ordinary composite remain UNKNOWN. The next investigation would need that associated copy observation, without assuming generation failure or choosing a paint fix.

One local file-wait helper exited 1 after its 65-second **aggregate** deadline for eight advances plus capture. Its failure is retained in `request-helper-failure.json`. The separate controller already had a 60-second **per-command** ACK deadline; none expired. All commands subsequently acknowledged without being resent. This helper failure did not restart or replace the route. No failed game endpoint was reopened.

The CLI was bounded to 350 seconds and 10000 batches, with auto-quit at 340 seconds. The inner native deadline was 380 seconds. The inherited outer native wrapper used 405 seconds and cleanup 415 seconds, exceeding the requested 380-second outer configuration; this is a harness compliance limitation, preserved rather than relabeled. Actual inner and outer closure occurred within 278 seconds. No timeout rerun was made.

## Closure and publication

Actual quit ACK `{quitting:true}`, stdin END, CLI exit 0 and both stdout/stderr EOFs are recorded. Controller, slot and both native wrappers exited 0; both native receipts report no leaks and no forced termination. The board watcher was signaled and joined, recorded owned PIDs are absent, and the owned build/slot flock processes closed. Postflight ran while the build lock remained held. Lock probes and PID checks are retained in `check.json`.

Run-dependent verification is `node scratch/runs/20261202-civ2mge-city-redraw-observation/check.cjs`; it passes the positive callback, state, original-byte, closure and postflight assertions while preserving the UNKNOWN copy boundary and harness caveats. Global evidence validation reports foreign historical errors separately; the task's final metadata/artifacts are checked for schema, containment, completeness and hashes. Evidence stays below 60 MB; the native disk monitor's minimum free space is 8,150,671,360 bytes, above 6 GB.

Only this note is published. No browser/playability promotion or FPS claim is made. Box ID/state/expiry/create/delete time/stop receipt are all null. `result.json` is written last after publication, artifact verification and recovery records, followed by board RELEASE and single-task stop.
