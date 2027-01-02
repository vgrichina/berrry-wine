# Frogger: real Glide logo mode, bounded8784 — 2026-12-19

**Superseded 2027-01-01: the overlay and the 3dfx image were removed**, at the
owner's request, so the emulator carries nothing under 3dfx's licence.
`grGlideShamelessPlug` and `grEnable(GR_SHAMELESS_PLUG)` still resolve and
succeed, and draw nothing. The rest of this note describes the removed version.

Evidence: `scratch/runs/frogger-glide-logo-8784-20261219/`.
The legacy API now implements an observable, optional vendor-logo overlay.
Both public names resolve through the ordinary API registration and obey the
stdcall ABI. `grEnable(GR_SHAMELESS_PLUG)` / `grDisable` share the mode.
This is documented implementation support, **not proved 1997 Windows parity**.
Frogger gameplay and performance remain **UNREADY**: the repaired genuine
original clears initialization, then traps before gameplay. Synthetic pixels
are not game progress.

All guest API, input and any binary inspection in this task serve Windows 98
emulator compatibility. No real-system target, Wine oracle, game patch,
DLL replacement, forced load, validation bypass or configuration seed is used.
The frozen GetProc4696/resource5216/Moto8552 paths and peer WIP are untouched.

## Primary contract and chosen profile

The [released Glide2 setter](https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/h3/glide/src/diglide.c/#L353)
sets the root environment's FxBool; swap tests it as nonzero. The
[Glide 3 reference manual](https://www.bitsavers.org/components/3dfx/Glide_Reference_Manual_3.0_199806.pdf)
documents enabling a blended power-shield per displayed frame, but does not
fix its image, bounds or alpha. The retained Glide 2.4 manual does not document
the legacy entry. The later released implementations differ: SST1 embeds an
180×90 RGB565 image and alpha 90; CVG uses alpha 64 and a different horizontal
margin; H3 obtains image dimensions/data from `3dfxspl2.dll`'s plugin.
The H3 source alone cannot establish that plugin's output or 1997 behavior.

An initial real-Windows-VM/profile request was sent to the owner. The
coordinator's 01:09:57 UTC decision selects the released SST1 profile because
published main already identifies Voodoo Graphics / Glide 2.43 Wine Assembly.
No advertised model or default is changed. The decision is retained in
`scratch/runs/coordinator-glide-profile-choice-20261219T0110Z/profile-choice.json`.
A real Windows VM with the intended DLL/hardware and off/on/lifetime captures
is still needed before claiming historical native pixel/default parity.

The independently written overlay follows
[SST1 gbanner.c](https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/gbanner.c/),
[gpci.c](https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/gpci.c/)
and [gglide.c](https://sources.debian.org/src/glide/2002.04.10ds1-12/glide2x/sst1/glide/src/gglide.c/):

| Contract | Implementation |
|---|---|
| Boolean | Any nonzero value enables; zero disables |
| Default | Disabled at initial library initialization; no guest environment override exposed |
| Lifetime | Root-wide, outside GrState; persists across window close/open; shutdown/init resets |
| Image | Original 180×90 bottom-up RGB565 numeric data |
| Placement | `(width-180, height-91)` on backbuffer before swap |
| Chroma / blending | Black key 0; alpha 90; RGB SRC_ALPHA/ONE_MINUS_SRC_ALPHA; alpha ZERO/ZERO |
| Bounds | SST1 clip maximum width−1 / height−1, exclusive |
| Masks / depth | Caller RGB/alpha masks retained; no depth writes |
| Preservation | Caller GrState bytes, target, clip and pipeline remain unchanged |

SDK headers define `GR_SHAMELESS_PLUG` as **3**. Glide 3 uses the same emulator
SST1 profile; no H3 plugin parity is asserted. RGB blending uses the existing
RGBA8 executor precision, rounded division by 255. Native RGB565 quantization,
dithering, board-specific alpha and exact historical environment defaults are
not established by these tests.

Only numeric image data is derived from 3dfx; its raw 32,400 bytes hash to
`a947d1d2e56b0719ad2122ad551f05459dec8debc5f2f0d0e06003c2cca0d886`.
The translated initializer retains original and required distribution notices,
a dated change notice and the separate custom **3DFX GLIDE Source Code General
Public License** in `third_party/3dfx-logo/`. It is not relicensed MIT. The
license limits its derivative requirements to the identifiable derived portion.
No third-party renderer implementation was copied. Primary downloads, hashes
and the independently decoded asset identity are retained in `primary-contract.json`.

## Implementation and rejecting checks

API IDs 5043/5044 append `grGlideShamelessPlug` and
`_grGlideShamelessPlug@4`; both generators update the normal dispatch/hash tables.
No resolver fork is added. Both names point at the same real handler; wrong
`@8` decoration remains NULL. The flag is synchronized under the existing
Glide lock. The disabled swap path returns before any new allocation, draw
closure, kick, readback or upload. Enabled drawing uses the ordinary shared GPS
READBACK/UPLOAD records for a 180×90 band, preserving keyed destination bytes
and caller masks. Image/scratch storage is allocated lazily (97,200 bytes),
retained across windows and freed at library shutdown. No fixed region layout
or map change is needed. A first static-region attempt was rejected by the
compiler's existing TEXT_DX_SCRATCH/THREAD_RPC bounds and removed before testing.

`test/test-glide-logo.js` is discovered in the unit tier. Against the retained
baseline, real x86 LoadLibrary/GetProcAddress yields NULL for the new names and
the test fails at its public-resolution assertion. The final module passes
**79 public x86 calls** with both direct software execution and the production
render endpoint's software route. Whole stack/code guards and nonvolatile
registers verify ABI behavior. Full-frame expectations derive from the primary
asset and documented alpha/bounds/key rules, rather than a golden made by this
renderer. Checks cover noncanonical true values, default disabled/no pixel work,
mode changes across swaps, every frame pixel, state bytes/guards, adverse clip,
depth and front-target settings, caller masks including underlying alpha,
close/reopen at 640×480/lower origin/triple buffering, shutdown reset/free,
single buffering and repeated blend, and shared legacy/Glide3 control.
The named `software-logo-enabled.png` is an actual synthetic frame, visually
reviewed; it is not native evidence or Frogger output.

Existing Glide2 ABI, Glide3 ABI, Glide3 loader, GPS software, host, WebGL
fallback, render-Worker lifecycle and shared render-Worker tests pass.
`test-glide-render-worker.js` fails identically on canonical baseline and
candidate: its fake endpoint expects only `{api,backend}`, while the existing
host also supplies `reusePresentation:true`. That inherited test mismatch is
recorded, not changed or counted as a pass. Physical Chrome Worker/WebGL logo
pixels remain untested. Optional native headless GL dependencies are absent.
The production endpoint's real software executor/frame path is tested with
synchronous scheduling; it is not presented as a physical browser Worker run.

The full `flock /tmp/wine-build.lock bash tools/build.sh` passes under Node
24.22.1 and the canonical Git+OWNED source view. Baseline and final module,
map and compiler facts are retained together inside the build lock. The audit
checks every compiler input against pinned Git `33441396b` or an explicit owned
source, the module identity against compiler facts, and the unchanged map.
Published production inputs have not changed between that base and the
pre-publication main HEAD. Foreign uncommitted source is excluded and preserved.
No CPU/performance gain is inferred from tests or wall time.

## Original route, resources and handoff

The complete original six-member WinZip installation from 8696/8728/8752 is
reused read-only, with no reacquisition or INI seed. Recovery remains the parent
recipe and the original 3,808,256-byte self-extractor at
`scratch/runs/frogger-original-demo-8696-20261218/FROGGER.EXE`, SHA-256
`e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b`.
Both ordinary browser runs use explicit `/opt/google/chrome/chrome`,
normal balanced input, genuine default extraction, post-exit Shell launch,
default Glide/640×480 and the application’s ordinary profile-writing route.
A fresh child INI hash was not captured before the repaired run trapped; no
fresh hash or profile-persistence comparison is claimed. No stale parent endpoint is
contacted. The bounded queue enforces 1.95 GB disk / 2.5 GiB available RAM,
1.75 GB runtime guard, and ascending nonblocking whole-set acquisition of all
three existing emulator locks below 2.2 GB. No foreign cleanup, peer abort,
threshold waiver, clock/quality change or queue extension is permitted.

The single admission window starts at 01:21:42 UTC, deadline 01:31:42 UTC.
The command runner terminates its first queue process after 300 seconds
(exit 143), with no original admitted. A separate monitor covers only the
remaining original absolute deadline; no extension occurs. Headroom recovers
before expiry. Baseline is admitted at 01:28:28 with 2,024,804,352 free bytes;
repair at 01:29:20 with 2,020,352,000 bytes. Both take all three locks and exceed
the available-RAM threshold. Exactly **two originals** run; no third is allowed.
Both genuinely install all six members, whose actual installed hashes match
the parent closure, exit the installer, use the normal Shell launch and click
the unchanged default demo button. Neither uses a stale parent endpoint.

The baseline reproduces 46 nonzero required lookups plus NULL for the logo
entry, followed by the ordinary renderer error / LastError 1114. Ordinary error
OK reaches ExitProcess(0)/Ready; that is not gameplay Quit. The repaired
original resolves **all 47** required names, including the logo entry at
122,703,224, then resolves `MRGlideSetupRenderer` to `0x005fb760`. The canvas
reaches 640×480. That is genuine initialization progress; it is not a level.
Both browser arms serve identical append-only owned API-name metadata JSON;
all old IDs/entries are unchanged. The baseline WASM's actual public lookup
still returns NULL. All other served inputs match pinned Git, the bounded
observer and each arm's locked module/map. This shared metadata does not force
a resolution or alter the frozen resolver. Full served-input identities and
stdcall returns are audited in `runtime-audit.json`.

The repaired child reports `guest trapped in worker: unreachable` with
`EIP=prev_eip=0x005f8006`, ESP `0x074ffd94`, before a level or owned input.
The unchanged, hash-verified MRGLD16R DLL maps that reported location to PE VA
`0x10003006`, bytes `d9 9c 24 b8 00 00 00`: `fstp dword [esp+0xb8]`.
This is the precise retained next failure location, **not proof that FSTP is
missing or itself caused the trap**. Canonical code already implements FSTP;
FPU state, exact trapping WASM stack and the underlying cause were not captured.
A focused owning-CPU diagnosis is needed before choosing an x87/memory repair.
No speculative opcode/API fix, guest patch or third original is attempted.
The failed scope is closed and no endpoint is contacted afterward.

Chrome could not create the default OffscreenCanvas WebGL context and took the
ordinary software fallback; the task did not force a renderer or quality mode.
Physical WebGL enabled-logo output remains unproved. Baseline native exit 0,
repair native exit 1 (the guest trap), both no leaks, no runtime guard; minimum
free disk is recorded in each receipt above 1.96 GB. Both Chrome processes
close normally with exit 0, ACK and drained pipes; temporary profiles are
removed and all 50 recorded runtime PIDs are absent. The failed repair is not
relabeled a pass or normal guest Quit.

The perf-suite entry validates as one `game-preparation`, **UNREADY**, and
refuses measurement. No level/hops/consequence/normal-Quit window, snapshot,
WARP, native-instructions result or CPU result is earned. No benchmark box is
created: ID/state/expiry/stop receipt are all null. `result.json` is written
last after own-path publication, Telegram, ownership release and owned process
cleanup. The source change is tested support work; complete Frogger gameplay
is still blocked at the reported renderer initialization execution trap.
