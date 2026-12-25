# Civilization II MGE: ordinary movement animation completion and local pacing

The representative candidate is **one selected unit's ordinary tile movement**, measured as its completed animation sweeps and the subsequent committed coordinate change. The original loop at `0x51c606` supplies a useful sweep-completion cut at **`0x51d0c9`** and a normal-loop join at **`0x51d141`**. The unit worker's call/return pair is **`0x53c4dd → 0x53c4e2`**. These resolve the earlier missing movement-specific boundary; they do not establish successful presentation or a simulation tick. Civilization II is turn based, and this result requires no universal simulation FPS.

This is static original-code/input inspection for Windows 98 emulator compatibility, not real-user capture or security research. **No original, emulator, browser, native fixture, WARP, fullcapture or benchmark ran. No measured game rate, FPS, cap, CPU saving or runtime-qualified completion is claimed.** Evidence and executable checks: `scratch/runs/P1-civ2-animation-light-20261225/`. No shared runtime/compiler or maintained test changed. The [busy-cadence note](civ2-mge-busy-cadence-20261224.md), [native-pump repair](civ2-native-input-pump-20261224.md) and [earned Warriors route](civ2-mge-native-entry-onward-20261224.md) retain their original scope and outcomes.

## Original and focused checks

Pinned original: `test/binaries/candidates/civilization-2-mge-win32/installed/civ2.exe`, 1,970,688 bytes, SHA-256 `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`, image base `0x400000`. These are PE virtual addresses, not emulator region bases. Names below describe inferred roles, not original symbols.

From the main checkout, the retained commands are:

```sh
node scratch/runs/P1-civ2-animation-light-20261225/static-check.cjs
node scratch/runs/P1-civ2-animation-light-20261225/contract-check.cjs
```

`static-check.cjs` passes **63 literal byte anchors, 17 CFG cuts, three PE import identities, and 19 published-source checks**. Across fifteen bounded ranges, GNU objdump independently agrees with the repository decoder on every instruction start and encoded byte: **6,156 bytes / 1,609 instructions**. It checks the movement-specific path and its partial publication/position-setter helpers, rather than repeating broad full-map-copy disassembly. It also checks that this loop calls neither the full-map-copy helper nor the separate parameterized wait, and that Civ2 has no configured universal logicalFrame. Source checks use Git `HEAD` objects, record exact commit/hashes and separately hash dirty physical files; physical foreign WIP is not adopted as tested source.

`contract-check.cjs` passes **48 offline controls** for translated integer pacing and a proposed per-invocation record contract. Controls include multiple views without multiplying sweeps; fast-option and final-step wait bypasses; special-unit count change with unchanged delay; signed clock wrap; no eligible view; changed/hidden view; missing or failed API; empty rectangle; refused upload; wrong caller/commit branch/mode/mask and instance/TID/stack/invocation; uncommitted/unchanged unit; modal/combat/loading; and missing composition attribution. This is an executable specification of required evidence, **not an installed collector or proof that a future producer supplies these fields**. It reports zero runtime completions and no rate.

Three initial static-harness errors are preserved: a decoder-line whitespace parser rejected a ten-byte instruction, an end address truncated a setter instruction, and a registry needle assumed an `id` property instead of the actual object key. Corrections preserve exact original identity and independent decoder agreement. Exploratory `find_fn` heuristics suggested mid-instruction `0x51cca5` and `0x40b7f2`; neither is an accepted entry. Exploratory direction listings crossing jump-table data are retained as unchecked leads, not instruction-boundary evidence. The validated prologue is `0x51c606`.

## One ordinary unit path and useful returns

The directional order handler **`0x539099(unit,direction,flags)`** reads source signed words at `0x5dad10 + unit*32` and `0x5dad12 + unit*32` into its locals `[EBP-0xb8]/[EBP-0xcc]`. For nonnegative direction it calculates destination X/Y at `[EBP-0xe8]/[EBP-0xf8]` from the actual direction tables and X wrap helper. The selected-unit directional input dispatch calls it at **`0x40b923`**, returning at `0x40b928`, with selected unit `int16(0x5da71e)`, decoded direction and flags 3; that dispatch first requires a valid unit index, nonzero unit field `+0x1a`, nonnegative direction and `int32(0x62eaa0)==1`. This is a useful input-consumption witness, not proof of movement.

Choose its **local-mode, unobstructed legal movement branch**: `uint8(0x5da722)<3` takes `0x53be81 → 0x53c383`, then `0x53c39b → 0x53c4a3`. The current-player animation mask `[orderEBP + int32(0x62ea98)*4 - 0x7c]` must be nonzero at `0x53c4a8`; otherwise the animation is bypassed at `0x53c4ad`. The qualified branch passes `(unit, sourceX, sourceY, direction, -1, -1)` to `0x51c606` at **`0x53c4dd`**, returns at **`0x53c4e2`**, and joins `0x53c513`. The `-1` arguments bypass this animation's optional sound-start branch; they are not movement success flags. EAX at the animation return has no boolean success contract. A later call **`0x53c569 → 0x555214`**, returning at **`0x53c56e`**, passes the same unit, computed destination X/Y and zero. This supplies a concrete post-animation coordinate-commit witness.

Other animation calls inside the direction handler are deliberately excluded: `0x53974c`, `0x5398d6`, `0x53a295`, and `0x53c148`. In particular the `0x53c148 → 0x53c14d` branch joins `0x53c1f8` and later bypasses the selected commit through `0x53c37e → 0x53c586`; sharing the animation worker does not make it the same ordinary movement outcome. The earlier exploratory `0x49dbbd → 0x49dbc2` lead was also **rejected**: its caller selects a ranked neighboring tile and supplies different source locals, so it was not established as an ordinary directional move. Neither lead is accepted by the executable contract.

The animation computes a wrapped destination X through `0x550572` and direction-table offsets `0x5b2e18/0x5b2e28`. It prepares up to eight map objects `view = 0x5ebad8 + index*1008`. View zero enters the primary route; secondary views require their signed active field at `view+0x2dc` to be nonzero. Initial eligibility requires source **or** destination tile visibility (`0x45eb67`). The first eligible view fixes the shared number of sweeps and local delay. An all-ineligible operation returns through `0x51ccc2 → cleanup → 0x51d17c` without running the animation loop.

The inner view loop rechecks source visibility at `0x51cd6c`, and verifies that the view origins at `view+0x2e8/+0x2ec` match the saved values. A changed or invisible view is disabled at `0x51cdce`. The drawable route renders the unit through `0x51ba00` at `0x51ce5c`, bounds its dirty rectangle, calls the **partial** publication helper at `0x51cfaa`, restores the saved backing rectangle through `0x51c4fd` at `0x51d08b`, then advances its local pixel positions.

| Cut | Meaning and required qualification |
| --- | --- |
| `0x51cfaf` | Per-view partial-copy helper returned. EAX is ignored; does not prove BitBlt success. |
| `0x51d0c9` | All eight view slots for one sweep have been visited; background restoration finished. Count once per owning invocation/sweep, not once per view. At least one eligible, successfully published primary-view rectangle is needed for the proposed visible-animation measure. |
| `0x51d141` | The planned sweep count was exhausted normally. Distinguishes the no-view early route, which bypasses this cut. Does not itself prove a visible view survived every sweep. |
| `0x51d189` then caller `0x53c4e2` | Actual animation RET and matching caller landing. Pair with the same invocation, saved EBP/stack and caller return address; common epilogue alone admits early completion. |
| After `0x53c569 → 0x555214 → 0x53c56e` | Later coordinate commit, not part of the animation-return cut. Stack members go through `0x554e0f → 0x554b8f`; local stores at `0x554cc9/0x554cd9` write unit X/Y. Require the selected unit's actual destination coordinates after this work. |
| `0x53d7b0` | Directional order RET also admits rule/error/early paths. It is not a successful-move predicate. |

Other call sites reach `0x51c606`; the raw entry/return is not exclusive to this ordinary branch. Nested message pumping can reenter game code. Match instance, Win32 TID, invocation depth/sequence, EBP and the actual `0x53c4e2` return address; a sparse address-hit total supplies none of that provenance. Preserve all early, rejected, no-view, failed-copy and other-caller attempts as separate outcomes.

## Actual local pacing algorithm, without a cap claim

The first eligible view starts with a displacement computed by `0x51d850 → 0x51d880`. With signed zoom `z = int16(view+0x2e4)` and positive span `L = int32(view+0x30c)`, the bounded ordinary arithmetic is:

```text
s = trunc(((z + 8)*2 + 4) / 8)
s = max(1, s); if s == 3: s = 4
N0 = trunc(L / s) + 1
q = trunc(256 / N0)                  # 0x51ca24..0x51cae0
if special-unit predicate:
    s = s * 2
    N = trunc(L / s) + 1             # 0x51cb35..0x51cb62
else:
    N = N0
```

The special predicate tests the unit type's byte at `0x5cfde1 + type*20` for `1` and the unit owner's bit in `0x5da72b`. This note does not assign that raw type byte an unproved semantic name. **The special branch changes N after q was computed; it does not recompute q.** Later eligible views derive their displacement from their span divided by this shared N. Record the first eligible view, actual z/L/N/q and option values rather than assuming a screen zoom or unit class. Invalid geometry/division and exception paths are excluded from the representative ordinary case, not treated as successful sweeps.

Immediately before the first sweep, `0x51ccdd` calls the imported **WINMM timeGetTime** (`IAT 0x644a98`) and saves the baseline at `[EBP-0xb8]`. After the complete view sweep:

1. If byte `0x5da70b & 4` is nonzero, `0x51d0d0` bypasses the wait.
2. The last sweep also bypasses the wait (`0x51d0e3`).
3. Otherwise `0x51d0e9` pumps messages, rereads timeGetTime, and, for mode byte `0x5da722 >= 3`, calls `0x460379`. It loops while the signed 32-bit difference `(now - baseline)` is less than q.
4. It sets baseline to the observed now at `0x51d136`, then advances the sweep. This has no accumulated catch-up deadline. Work, message callbacks and service time can already consume the delay, or exceed it.

Thus the local gate covers rendering plus pumping since the preceding baseline, with at most N−1 waited gaps and an option bypass. It is not a Sleep(q) after every draw, a 64ms movement cap, the unrelated 22ms animation path, or a universal tick. q can be zero for sufficiently many steps. The first draw has no preceding local wait; the last draw has no following local wait. Actual work duration and displayed cadence remain unknown until observed on this route. Published timeGetTime uses `host_get_ticks` and the existing clock-spin parking; no clock override or synthetic batch-clock rate is a substitute for that observation.

## API success, upload and visible publication remain separate

The partial route is `0x51cfaa → 0x4024c0(rect) → 0x5604a9 → 0x55c741`. At **`0x55c7ad`** it calls GDI32 BitBlt, SRCCOPY, and returns at **`0x55c7b3`**. That landing is also reachable when null source/destination objects skip the API. Require the paired call and live destination HDC/object plus positive clipped extents, then capture EAX **at the actual API return**; a nonzero stale EAX at the common landing is not success. The subsequent `0x402513 → 0x402580 → ValidateRect` can overwrite EAX. Neither the upper helper's EAX nor `0x51cfaf` is an API-success proxy.

The published BitBlt handler returns its raster `ok` value and calls `gdi_geometry_present` only on raster success. That function drops the `gdi_write_surface_upload` return. The host upload can fail on a missing presentation or failed attachment; an empty clipped upload returns 1 without a pixel publication. An accepted nonempty upload records a surface version/write sequence, sets pendingGuestUpload and marks dirty pixels. **This still precedes later lazy canvas composition.** A visible-publication measure must tie the actual destination surface/HWND generation and nonempty uploaded rectangle to its composition/write sequence. Offscreen source copies, background restoration, hidden/retired views, overwritten/coalesced writes and multiple views need separate accounting. Neither BitBlt success nor upload count proves that every sweep was displayed.

Use separate denominators: successful committed unit moves; qualified completed animation sweeps; successful primary-map rectangle copies; and attributed displayed sweep publications. Coalesced host publications can be fewer than sweeps. Missing composition attribution is UNKNOWN, not one display per BitBlt. The existing `0x45f30e` marker is outside this partial path and remains only its originally documented full-map-copy return diagnostic.

## Minimal future ordinary-input observation recipe

This recipe is **not executed or newly authorized by this LIGHT task**. It needs a fresh separately admitted original and an observer qualified for synchronous records below; do not contact any closed predecessor endpoint.

1. Pin the original hash above and the actual loaded module/source commit. Use registered `civ2_mge`, default browser threads/slice, presentCap0, no clock override, no debug verifier, and marker pace0. Start through ordinary New Game/Load Game. For the earned Rome route, use only the authentic 3900 BC save identified in the [native-entry note](civ2-mge-native-entry-onward-20261224.md); import through its absent-target/full-readback procedure, never mutate resident state. Earlier delivered arrow attempts did not prove movement and must not serve as a successful baseline.
2. Personally review a fresh full map image with a selected movable unit, remaining movement and an unobstructed legal northeast destination. Require local mode `uint8(0x5da722)<3` and the selected current-player animation mask above; record unit id/source X/Y, target X/Y, primary view/HWND generation, zoom, options and mode; close dialogs ordinarily. Keep the primary view centered and avoid recentering during the measured move. Prefer one active view; enumerate all eight regardless. If the scene is unsuitable, ordinary navigation/selection precedes the interval; do not force a guest callback or patch coordinates.
3. Record an idle bracket, then send **one balanced Numpad9 / VK_NUMPAD9 105 down and up**, no repeat or injected character. This exact guest key pair has historical movement coverage in `20261202-civ2mge-live/input.txt` (`3690:keydown:105,3692:keyup:105`); those old batch numbers and clock settings are not part of this browser recipe. Use the already qualified ordinary key delivery helper, retain its acceptance/physical release and actual guest consumption. If no qualifying move occurs, keep the attempt as failed/unqualified; do not infer movement from delivery alone.
4. Synchronously retain `0x51c606` entry arguments and caller return/EBP; baseline `0x51ccdd`; per-sweep index `[EBP-0xbc]`, N `[EBP-0xb4]`, q `[EBP-0x3c4]`, current view `[EBP-0x8c]` and active mask `[EBP-0x308..-0x301]`; per-view visibility/origin guards; actual paired BitBlt call/return and host nonempty upload results; each `0x51d0c9` sweep; entered/bypassed waits and actual guest tick readings; normal join `0x51d141`; actual return `0x53c4e2`; order branch/mask and direction-handler provenance `0x40b923`; and the later committed selected-unit X/Y at `0x53c56e` after `0x555214`. Keep order-handler EBP separate from animation EBP. Validate stack offsets against the pinned bytes/live prologue before use. If the key takes another dispatch or animation caller, retain it as an excluded branch instead of silently merging it into this candidate. Snapshotting locals only at sparse host polls cannot reconstruct the sequence.
5. Bracket input consumption → first draw → each sweep → animation return → committed destination with one host monotonic clock and the actual guest timeGetTime readings. Retain all events and early/error/other-view paths in order. Review the final full map image and verify the same unit's destination. Record composition/write-sequence attribution separately. Report this one movement's latency, N sweeps and actual local wait behavior. For a sustained busy-work assessment, predesignate an ordinary sequence of further legal moves and the whole interval; include all attempts and gaps, and separate active animation time from human/input/turn/modal tails. Do not select only fast intervals or call turn transitions universal frames.

The remaining named bottleneck is **observer provenance at the movement-specific completion boundary**, not an established raster or game-speed defect. The existing single-address logical-frame facility can cheaply count `0x51d0c9` in pace0 on the owning CPU, but cannot by itself pair invocation/return, retain guards/API EAX/guest ticks or attribute host composition. A future short diagnostic can resolve those facts, but its debug cost cannot be called normal throughput; normal observation overhead and actual collection must be qualified before publishing a sustained rate. No shared observer was changed here. The native input-pump repair is already landed and is not re-proposed. Nested-full-scan WARP capture/perf-suite blockers remain unchanged.

No Boat box was created: box ID/state/expiry/stop receipt are all null. ROOT guardian 3167903, expiry 08:35Z, is untouched. This document and a dated existing-game-note link are the only tracked changes; no new physical FULL or affected-original acceptance is claimed for a documentation-only task.
