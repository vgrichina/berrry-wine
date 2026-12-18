# PresentPacing6464: SwapBuffers and Flip cap census, 2026-12-15

The common present cap has no demonstrated SwapBuffers/Flip mismatch. The
new actual-guest-API regression passes 48 controlled arms (11,520 completed
frame ends). No production pacing, clock, renderer, application default,
cancellation or guest-yield behavior is changed.

Evidence is `scratch/runs/present-pacing-20261215T6464/`. This is emulator
compatibility engineering; the literal x86 callers and original game input
run inside the emulated Windows guest. No real-system interception or Wine
reference run is involved.

## What the settings mean

At source `54f45fe5227e1012ca1fb8777282322906dbd491`, `test/run.js`
defaults to **present cap 0 (off)**, smooth pacing, `present-at=logical`,
Flip vsync on and Flip capability bits zero. `present-at=logical` selects a
policy; it does not invent an app's logical-step marker. None of these three
registered games has `presentCap` or `perf.logicalFrame` configured.
Browser source also defaults to cap 0 unless `?present-cap=N` or an app
override supplies one. No browser timing measurement is inferred from that
source default.

`SwapBuffers` (OpenGL handler operation 55) and `wglSwapLayerBuffers` call
`$present_frame_end`. Both CPU/GPU Flip completion branches call
`$flip_frame_end`, which calls that same function. The cap therefore uses the
same `$present_pace` implementation. A vsync Flip first passes `$flip_gate`,
then queues a pending display flip. A wait can park on yield 13 before the
API completes; a thunk re-entry is another API **entry**, not another
completed frame end. EndScene is a scene boundary and does not itself call
this Flip frame-end path.

At cap 0, neither API requests a present-cap sleep. Flip vsync remains a
separate display wait. At cap >=60, a vsync Flip deliberately skips the cap
sleep to avoid double pacing. An advertised `DDCAPS2_FLIPNOVSYNC` with the
guest's `DDFLIP_NOVSYNC` request disables that display wait; an unadvertised
request does not. Logical ownership is per instance/thread; once an owning
step paces, its presents do not each add another cap sleep. The existing
logical regression also checks expiry of that ownership.

CLI main and thread instances inherit `set_present_cap`,
`set_present_pace_mode` and `set_logical_frame` through the shared
`lib/worker-imports.js` table. Browser main, guest-main Worker and subsequently
spawned thread instances apply/record those same settings (`host.js` and
`lib/browser-shell.js`). `test-worker-wasm-globals.js` passes all 90 setter
checks. This is a caller/configuration proof, not a physical browser-vsync
or real Worker timing measurement.

## Controlled actual API proof

Reproduce after a normal build:

```sh
node test/test-present-swap-flip-parity.js build/wine-assembly.wasm
```

`PRESENT_PARITY_OUTPUT=FILE` retains all ordered call timestamps, cap sleeps,
vblank deadlines, thread IDs and counters. The test is discovered in the
default **unit** tier. It uses the real production module, public guest COM
thunks, guest-created primary/back chain and GL context, actual stdcall
cleanup/returns and the same repeated surface/DC. Each arm executes 80
steps, three presents per step and identical 2 ms guest work per present.
Only the arm's explicit cap/vsync/logical settings differ. Every arm starts
at virtual ms 1000; no clock adjustment occurs inside an arm. Every actual
vblank deadline must equal the module's virtual refresh-grid boundary.
It also checks an independent rational grid:
`ceil((floor(at*60/1000)+1)*1000/60)`. Common deadline-cap arm completion
`i` must be exactly `1000+ceil(i*1000/cap)`. An independent audit of the raw
results passed all 2,401 actual parks and 1,440 deadline completions; these
checks are also assertions in the committed regression.

Matrix: deadline/smooth x cap 0/30/60 x logical marker disabled/enabled x
SwapBuffers / Flip-vsync-off / default-vsync-Flip / advertised-NOVSYNC-Flip.
Each completed API increments frame ends exactly once. SwapBuffers,
vsync-off Flip and honored NOVSYNC Flip have **byte-exact ordered timestamps
and sleep events** for every common-cap arm. The actual owner is tid 1.

Deadline mode, logical disabled, 240 completed ends per row:

| Cap | Swap / vsync-off or honored-NOVSYNC Flip | Default vsync Flip |
|---|---|---|
| 0 | 0 cap sleeps, 0 parks | 0 cap sleeps, 239 vblank parks |
| 30 | 239 cap sleeps, 7489 ms slept | 239 cap sleeps, 7474 ms slept, 1 vblank park |
| 60 | 239 cap sleeps, 3506 ms slept | 0 cap sleeps, 239 vblank parks |

These sleep/park counter differences are intentional and retained. With
logical ownership enabled the common non-vsync paths sleep 79 times for 80
steps (2160 ms at 30, 843 ms at 60 in deadline mode), rather than once for
each of 240 presents. Default vsync Flip still waits for each display flip;
three flips per step already consume more than the step's 30/60 Hz cap
period, so its owning step adds no cap sleeps. Raw smooth-mode results are
retained separately; no counters are normalized or masked.

## Source, validation and limits

The control module was built with Node 24.18.1 and
`flock /tmp/wine-build.lock bash tools/build.sh`, from the freshly pulled
Git source above through the established scoped Git reader. All 55 build
gates passed. Module SHA-256:
`ecde2c0c6c37e44ebe21d73ad73f9264d1b3be0b589a0eab2cc268b4cc651e9d`.
This names the run-local `control.wasm`, not the shared build artifact.
Foreign sampler, texture, recorder and private-policy WIP is excluded.

The new parity regression and the existing present-pace, logical-frame,
frame-ends, DirectDraw present-force, browser-worker-DX-present and repeated
GL window-present regressions all passed against the pinned source/module.
The separate Worker inheritance caller check passed. The initial compilation
and focused-regression scopes closed with exit 0, both output streams at EOF and no leaked
owned processes. No runtime source change means no old-code RED/GREEN fix
claim, PMU gain, V8/SM codegen claim, quiet benchmark or headless FPS claim.
No benchmark box was created (box/state/expiry/stop receipt: null).
The 12 present/clock/caller source files in `present-source-final.json`
are byte-identical between this control and subsequently published main
`7ce0c73cdb1d3253f1462eb83e6ad4ec551bced7`. This is a source comparison,
not a relabeling of the control module as that later build.

The original discrepancy note's `623 GL / 540 EndScene / 704 Flip` are three
different counters. Its raw laptop scripts and artifacts are unavailable
locally; this task does not claim their routes, caps, clock settings or
completed-Flip denominator were recovered. In particular, the 704 must not
silently be treated as either 540 completed Flip calls or 704 displayed
frames. A current census can demonstrate which mechanisms occur on its own
recorded route, but cannot retrospectively assign every old entry to them.
The driver's immediate-mode versus VB/API work and default Flip display
pacing remain separate explanations from the present cap. The old numerical
gap is not proved to be solely emulator overhead or solely driver behavior.
Git inspection of the original `2af9abb2623a9f11aaf8762405f29fa903d418ab`
runner independently confirms that its **default** cap was also 0 and its
default Flip vsync was on. This does not establish an unavailable run's
explicit command-line arguments (`original-source-defaults.json`).

## Retained negative scopes

The first UT admission controller unnecessarily requested two slots for a
regular 512 MiB game. It was terminated during admission, before any guest
started; its exit 143 and both EOFs are retained. The corrected controller
acquires one available slot atomically, enforces RAM/disk admission and uses
finite supervised subprocesses. No compiler overlaps a guest.

The first Deus Ex GL route moved at 1500..1570, before the requested
1600..1990 walking window. Its earned late snapshot was retained, but its
first C restore failed **before** the census: all-part digest check reported
`gps ... presenter.layer.canvas: "surface" != null`; rollback also failed.
That native scope exited 1 with both EOFs and no leaked process. The queue's
separate outer exit 143 is retained without claiming normal queue closure.
No failed/stale runtime endpoint was contacted.

Fresh Deus Ex scopes use a strict pre-render snapshot at batch 1, restore
all 21 parts, then execute the complete balanced menu and walking schedule.
This explicitly repeats more boot work. It does not repair or waive the
late GPU-presenter snapshot failure. The original late snapshot, error and
raw negative outputs remain available for that independent compatibility
bug. No counter mask, shared-heap exemption, gamma adjustment or snapshot
digest weakening is applied.

The first pre-render GL/16-bit run restored successfully but reached the
original guest's "Ran out of virtual memory" dialog before the window; its
window had zero ends and is rejected as a game census. After inspecting the
PNG and counters, only that owned process group was terminated (identity
checked, exit 143/both EOF/no leak). Its V attempt was interrupted. Subsequent
Deus Ex inputs explicitly select the registered browser's 32-bit WinDrv
settings in the private app clone, as used by the retained local 6308
Training route. No shared app default is edited. This is a declared mode
change, not evidence that the earlier failure is repaired.

The subsequent 32-bit software GL C scope (`dx-gl-repeat5-c`) also reached
that dialog. Its guest subprocess exited 0, but the positive-window guard
correctly failed the enclosing scope (exit 1, both EOFs, no leak). It had
1,872 earlier completed presents and **zero** in 1600..1990; only 1,950
main blocks occurred in that dead window. This is not a successful GL game
census or evidence that 32-bit mode fixed the failure. No V is launched
against that failed scope. The original discrepancy note used null
executors; the fresh `dx-gl-null6` arm selects those explicitly and retains
VM rejection diagnostics. A null result cannot prove rendered-image
correctness or hardware frame rate.

The first D3D/32-bit C subrun reached Training and completed normally, with
575 EndScene entries, 764 Flip entries, 575 completed ends and 189 Flip
parks. Its V was interrupted by an external SIGTERM before the window
(supervisor receiver 741265, 07:52:49; disk/deadline guards did not trigger).
The scope closed 143/both EOF/no leak; it is **not** an accepted C/V pair.
Future subruns use separate finite native scopes and unique files, retaining
the original interruption and cancellation handling. Sender attribution is
unknown; peer denials and the native receipt do not identify a sender.

## Actual game frame-end census

Each accepted C/V compares all ordered observations, all 52 D3D GPS getters,
all printed GL/D3D GPS counters, final API totals, primary-instance block
counts and PNG bytes exactly. The completed run windows are end-exclusive.
The table retains different renderer/backend results rather than treating
them as equal work or equal elapsed guest time.

| Case / executor | Actual API entries in window | Completed ends | Flip parks | Primary-instance blocks | Published guest ms |
|---|---|---:|---:|---:|---:|
| UT GL / software | 1085 SwapBuffers | 1085 | 0 | 476633107 | 32281 |
| UT D3D / software | 1052 EndScene, 1052 Flip | 1052 | 0 | 477624620 | 32367 |
| Deus Ex GL / null | 671 SwapBuffers | 671 | 0 | 311203194 | 9750 |
| Deus Ex D3D / software | 575 EndScene, 764 Flip | 575 | 189 | 233334432 | 12858 |
| Half-Life GL / software | 10 wglSwapBuffers | 10 | 0 | 24000000 | 96000 |
| Half-Life D3D / software | 12 EndScene, 12 Blt, 6 Unlock | 12 | 0 | 24000264 | 96000 |

All six C/V censuses pass the strict comparisons. Every row has cap 0, zero
cap sleeps, zero step sleeps and no configured logical marker. All ends are
attributed to SwapBuffers/wglSwapBuffers, Flip, or (Half-Life D3D) Blt;
EndScene is never substituted for the completed-present counter. In the
Deus Ex D3D window exactly 189 Flip handler exits do not complete a frame,
matching exactly 189 vblank parks. All other listed end APIs complete once
per entry. EndScene and Half-Life's six Unlocks complete zero presents.

The current Deus Ex GL clock window is 9750 ms, while its D3D window is
12858 ms despite the same batch endpoints and configured 25 ms/batch:
vblank parks also advance the guest clock. This directly disproves equal
guest-time denominators for **these recorded runs**. It does not recover the
unavailable original 623/540/704 run's arguments or attribute each of its
extra Flip entries. The old and current numerical differences remain
explicit; no old frame count is replaced by a current one.
The ordered D3D trace attributes the entire extra **3108 ms**: for each of
the 189 non-completing Flip exits, its next Flip entry retains the same frame
counter. Subtracting any intervening nominal 25 ms batch increments from
that retry's published-clock delta yields park advances of 8, 9, 16 or
17 ms, summing exactly to 3108 (`deus-d3d-park-clock.json`). This is a
measured retry/clock census, not an assumed EndScene denominator.

Half-Life D3D required a census correction: the initial observer followed
EndScene/Flip/Swap only, but its 12 actual frame ends occurred in **primary
Blt**, not EndScene. The raw first C is retained as incomplete attribution
(12 unattributed ends, native exit 0). Fresh C/V scopes additionally observe
Blt/BltFast/Unlock. Old-observer RED/new-observer GREEN preserves the same
module, snapshot, route and every boundary counter exactly: the new census
attributes all 12 ends to 12 Blts, while 12 EndScenes and six Unlocks end
zero frames. This is a run-local observation fix, not a production pacing
change. The first observer's missing calls are not retrospectively invented.

Two image limits remain explicit. Deus Ex software GL reaches the OOM
dialog, whereas its declared null-executor C/V has positive frame ends;
the null PNG is black and supplies no rendered-image proof. Half-Life D3D
software C/V also captures black pixels despite positive Blt and draw
counters. Its exact PNGs prove repeatability, not healthy rendering. UT's
two renderer captures, Deus Ex D3D Training and Half-Life GL's corridor were
visually inspected. No production renderer fix or six-renderer visual
acceptance is claimed by this pacing report.

Exact C/V PNG MD5s (raw selected image, without normalization):

| Case | MD5 |
|---|---|
| UT GL | `80740e65ff6f0e9171bf0019fa7be946` |
| UT D3D | `96a3130239f06189e151e06fedc4e113` |
| Deus Ex GL null | `f9ff6774db3acadce38df9d363e59388` (black, null executor) |
| Deus Ex D3D | `69daa81909cba8dd1d6a80934ccee9e1` |
| Half-Life GL canvas | `d3f43f4ca68e809ac0d275e411a38477` |
| Half-Life GL DIB | `ddb3e0c3c7a4d0781bae3c22ae24d4d6` |
| Half-Life D3D canvas/DIB | `f9ff6774db3acadce38df9d363e59388` (black) |

## Reproducible game routes

Game cases use the pinned module, Node 24, CLI screen
640x480, `--no-build --no-close --branch-clock --entropy-seed=42
--stuck-after=0`. There is no explicit present cap or logical marker: observed
cap 0, vsync 1, smooth, logical marker null. C and V are identical reruns of
the **same renderer, same snapshot and same input**; there is no production
variant to benchmark. Cross-renderer images, gamma, API counts and block
counts are not asserted equal.
The pending owner clarification supplies no counter exemption here: the
original strict gates apply, including upload and pacing counters. No
changed-counter normalization or mask is used.
Executors are software except the explicitly declared Deus Ex GL null
census. Half-Life's registered EngineMode selects a 1024x768 guest mode;
the CLI desktop/composited capture is 640x480. GL's final DIB and composited
canvas are distinct retained images; no crop or gamma conversion is applied.
Game scopes use the default cooperative guest scheduler, without `--threads`
or `--d3d-worker`. Their CLI retirement awaits its host infrastructure and
the native receipts require actual process close, both EOFs and no owned
survivors; no unperformed real guest-Worker timing measurement is claimed.

The private app clone selects `OpenGLDrv.OpenGLRenderDevice` or
`D3DDrv.D3DRenderDevice` in the actual game's Engine.Engine INI entry. For
Deus Ex it additionally copies the registered `browserIniSet`'s
WinDrv.WindowsClient section into the private CLI `iniSet`, explicitly
selecting its 32-bit mode. Half-Life selects startupRegistry EngineType 2
for GL or 3 for D3D and passes `--args=-gl` or `--args=-D3D`. These
run-local overrides do not edit the app registry or renderer defaults.

UT uses `--batch-size=200000 --clock=service
--cpu-blocks-per-second=15000000 --args='DM-MorpheusDEMO -window'`, a
snapshot requested at `580+100`, and window `[600,1200)` with final batch
1202. Input is `450:mousedown:320:240,451:mouseup:320:240`.

Deus Ex uses `--batch-size=200000 --clock=batch --tick-ms-per-batch=25`,
strict pre-render snapshot `1+100`, and window `[1600,1990)` with final
batch 1992. Its input schedule is Escape down/up at 800/805; Down at
1000/1005, 1010/1015 and 1020/1025; Enter at 1030/1050; W at 1500/1570
and 1600/1990. The walking window is the latter held-W interval.

Half-Life uses `--batch-size=1000 --clock=batch
--tick-ms-per-batch=16`, snapshot requested at `139980+100`, and window
`[140000,146000)` with final batch 146002. Input clicks New Game at
(110,192) at batches 6000, 12000 and 24000, then Easy at (70,152) at
30000, 36000, 42000 and 48000; every mouse-up is 30 batches later.
An input `146000:png:FILE` records the composited canvas in addition to
the CLI's final `--png` DIB image. Both are retained and compared.

For each snapshot, the B invocation uses `--snapshot-save=POINT:FILE
--snapshot-save-exit`; C and V use `--snapshot-load=FILE`. The manifests
retain the actual save batch and strict restore digest checks. API entries
are observed at the runner's existing API-count site, exits at its existing
handler-exit callback, and boundaries before the start/end batches. Every
boundary retains completed ends, cap/step sleeps,
Flip stats, GL presents and main-thread blocks. All printed GL/D3D GPS
lines and final API-call totals are compared exactly as well.
The first UT GL pair collected only the first 32 (inactive) D3D GPS getters;
its printed GL counters are complete. Subsequent pairs collect all 52 D3D
getters, and the fresh UT GL repeat retains that full-width observation too.

Game-event `guestMs` is the non-advancing published guest-clock base, not
an independently sampled intrabatch timestamp. Precise ordered sleep and
refresh-grid proof comes from the controlled regression above. Game block
counts are guest work, not retired native instructions. Actual vblank
waits can advance guest time beyond batch-count times configured batch ms;
equal batch windows alone do not prove equal clock denominators.

All registered media paths were rehashed before use against the prepared
pins (UT 601, Deus Ex 111, Half-Life 67). `media-rehash.json` stores every
path, size and SHA-256. No laptop raw capture was imported or claimed.
Executable SHA-256 pins are UT
`99926741f08b1687278d11467c5731518721339daf31fe2afe9fe9c210e125b0`,
Deus Ex
`2ed115d9dc93582273830d9ae38f92ab4379842459e24eaec11390f312d5af5f`,
and Half-Life
`e459ef7d19bc0690d2e2d6dca9af1d773b49f8172096e49a694f897119bc4dc1`.
`route-snapshot-pins.json` records every exact input/snapshot SHA-256 and
the C/V spec files retain every command argument and private configuration.
The ignored `scratch/perf-suite/present-pacing-6464/` recipes validate as
three game preparations and zero qualified performance measurements.
They explicitly require fresh WARP/strict-state/instruction qualification
before use for a future optimization; they do not supply a CPU gain.
