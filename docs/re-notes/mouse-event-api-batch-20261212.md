# mouse_event guest API audit and DirectInput wheel repair

The whole-API audit is **not green**. One demonstrated root cause was repaired:
`queueMouseInput` injected movement and button changes into DirectInput, but
its wheel branch only queued a USER message. Calling the existing synchronous
wheel helper there publishes the signed amount to both the immediate `lZ`
accumulator and buffered device FIFO, after this call's motion/button records.
The WAT handler, five-argument stdcall ABI, void return, unsupported flag
validation, clipping, warp and acquisition implementations are unchanged.

This is Windows 98 guest compatibility engineering for original games. No
host OS pointer actions, game runs, guest binary inspection, Wine, performance
measurement or external targets were used.

## Contract and scope

Microsoft documents [mouse_event](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mouse_event)
as synthesizing motion/button input, with signed relative movement, normalized
absolute endpoints and signed wheel data. The
[DirectInput mouse structure](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416630(v=vs.85))
uses `lZ` for the wheel. The repair follows the emulator's existing shared
mouse-input path; these documents and the tests are not a measured Windows 98
VM reference or proof of historical cross-API injection parity.

The retained audit calls real public PE imports and COM vtable methods in the
canonical module. It checks relative signed extremes, default-display absolute
endpoints and selected interior points, same/changed points, clipping and NULL
release, all left/right/middle transitions, wheel/data/opaque metadata, queue
order, acquisition, native warp interaction, real guest TIDs 1–16, actual shared
memory and a physically executing Worker, stdcall/register/argument/storage
canaries, reuse after retirement and deterministic import reentry. Interior
pixel rounding and combined flag ordering describe the supported emulator
policy, not an independently measured Windows oracle. Unsupported X buttons,
newer flags, acceleration, multiple monitors, desktop ACLs and LastError are
not extended. Arbitrary concurrent races are not qualified.

## Causality

The baseline and candidate core Wasm are byte-identical:
`96523c8d7644aa4f84a130f36cfabd2176e64aaa967c9b546696cbdf7dd67d9b`.
Only the wheel branch of the production JavaScript producer changes.

The committed focused regression is `test/test-mouse-event-directinput.js`.
It checks public factory/COM operations, positive/negative/zero/non-notch wheel
amounts, ignored fields without flags, motion/button/wheel order, immediate
versus buffered consumption, successful and redundant acquisition, clipping,
warp exclusion, all 16 real TIDs, physical Worker same-turn calls, publication,
reentry and retirement/reuse. The frozen candidate passes 21,999 assertions.
Restoring just the original producer hunk causes 424 failures; reversing the
wheel sign causes 424; moving wheel publication before button transitions
causes 48. Controls use the same test and core module. No assertion was relaxed.

## Whole-audit failures retained

The broader frozen audit remains in the ignored run as `whole-audit.js`, run
through `audit.cjs` with its original repository-relative module resolution.
It is not substituted by the narrower committed regression. It reports:

| Observation | Original failures | Candidate failures |
| --- | ---: | ---: |
| DirectInput injected wheel state/FIFO, including reentry/Worker | 116 | 0 |
| USER queued wheel high-word data | 128 | 128 |
| Public extraInfo observation | 224 | 224 |
| Changed guest display-mode coordinate/queued-point mismatch | 4 | 4 |
| Total | 472 | 356 |

USER Get/Peek still derive wParam from the packed host result, losing wheel
high-word data. Their existing wrappers reset message extra information to
zero, although the producer retains the supplied field. Changed guest display
modes can disagree with the canvas dimensions used by injected motion; the
640×400 observer clamp also differs from the queued 640×480 endpoint. These
are separate findings, left unchanged under the one-root-cause repair limit
and the prohibition on companion API expansion. Full Win98 mouse_event
compatibility is not claimed.

## Validation and evidence

Run: `scratch/runs/mouse-event-api-batch-fix-20261212T3864/`.
The full Node 24 locked build passes after an exact, feature-owned callback
lifetime review for the synchronous wheel helper call. The initial census
failure and development fixtures are retained. The immutable census and all
behavioral failure assertions remain intact.

All 16 full neighbor batches pass, totaling 422,712 assertions, including the
full SetWindowLong 36,480, SetCursorPos 24,810 and ClipCursor 2,617 checks.
The 20 distinct passing supplemental scopes cover native warp, production
input directly and through RPC, immediate physical input, actual Worker DLL
I/O, PCM611 audio, DI granularity/acquisition/custom format, Turok cooperative
lifecycle, host/Worker retirement, pointer/keyboard/capture retirement,
current and older Clip physical Worker publication, snapshot warp and the
existing mouse_event bridge. The LoadPe caller gate also passes.

Four supplemental attempts stopped before runtime when the preparation helper
expected the build's full stamped bytes from compile-src. The corrected helper
requires every noncustom section of the reconstructed source core to match the
canonical candidate exactly before adding diagnostic exports; only the build's
wine-region-layout metadata is absent. All four fresh pinned reruns pass.
The current shared build and another worker's WAT candidate were never used in
place of the retained module. Their source drift is recorded separately.

The independent relative-outside-viewport, four-case pointer-lock replacement
and physical-RPC stale-fixture preflight failures are retained and paired
against the original producer. No renderer workaround, fixture pin update or
assertion weakening was used. Historical Clip coverage is explicitly a
five-file historical overlay on pinned current sources, not a pure old checkout.
Publication, bounded exact-commit CI observation and process closure are in the
run's final result.json, written after evidence hashing. No Boat box was created.

Main advanced to the separately published Requiem mip-level guard fix during
validation. The 16 neighbor and 20 supplemental results above remain pinned to
96523c8d; they are not qualification of that combined newer core. Before this
wheel commit, the full locked build and unchanged public focused regression
plus all three causal controls and the frozen whole audit are also run on
the newer published core.
Both module identities and this mixed-module neighbor limit are retained in
the final evidence.
