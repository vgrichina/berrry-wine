# Official Myth Windows demo: current-source startup blocker, 2026-12-02

T-5289186c / T-797f7d86 closes as **blocked preparation**, with a reproducible
DirectDraw failure before visible menus or gameplay. This run does not renew the
historical gameplay claim in [myth-tfl.md](myth-tfl.md). No unit selection,
movement, ordinary consequence, replay, or CPU performance result was obtained.

Evidence: `scratch/runs/20261202-myth-demo-gameplay/`. Its `result.json` is written
last. The separately named, excluded perf preparation is
`scratch/perf-suite/myth_tfl_demo/gameplay-20261202/myth_tfl_demo/recipe.json`.
The maintained loader accepts it only with `allowPreparations:true`; default
measurement admission rejects it. No snapshot or WARP was recorded or queued.

## Original demo and recovery

A bounded retained-file search preceded fetching and found no usable original
Windows demo; the existing registered `myth_tfl` tree contains retail CD media.
That tree was neither launched nor changed. Hash verification confirms all 13
preexisting files remain identical. `retained-demo-search.json` is a later audit
of that search scope, excluding the new task-owned demo files.

Downloaded [MYTHDEMO.EXE](https://archive.org/download/MYTHDEMO/MYTHDEMO.EXE):
32,647,564 bytes, SHA-256
`d6b85468bed2714685e827311047083339f4123f03baa804ebe039a5e52b2771`.
Ran its MindVision VISE installer normally inside the emulator, accepted its
ordinary destination and program-folder screens, and personally inspected the
success and completion screens. No archive extraction substituted for install.
The install exported only `C:\Program Files\Myth_TFL Demo`; its original ten
files and the installer now occupy the separate, ignored, **local-only** tree
`test/binaries/candidates/myth-the-fallen-lords-demo/`. Nothing was published
from that tree and no distribution permission is inferred.

| Original installed file | Bytes | SHA-256 |
| --- | ---: | --- |
| `myth_tfl.exe` | 713,216 | `3474a6c270ef202a3eccd8c21669cb4c7d2ba716ce6111843de1a550a49a41b9` |
| `tags/tags.gor` | 51,594,033 | See `demo-media.json` |

`demo-media.json` contains exact sizes and hashes for all eleven files. Recover
by downloading the hash-checked installer, repeating its ordinary VISE install,
and exporting the same destination; verify the retained manifest. Installer
arguments and control requests are in `install3-args.json` and
`install3-commands.jsonl`. No preferences/config files, guest code, cheats,
imported saves, or retail payloads were introduced. Registration in
`lib/apps.js` was unnecessary for this direct-executable investigation and was
not changed; this demo must not inherit the retail app's identity.

## Actual executed source

Compiler base commit: `b4502dadcab3bac2cbd23830ce7ab16612d1f520`, with the shared
working-tree inputs pinned before, at actual compiler reads, and after compile.
All 167 reads / 162 unique inputs match (`before.json`, `compiler-reads.jsonl`,
`after.json`, `compiler-admission.json`). The compile command was:

```sh
flock /tmp/wine-build.lock node \
  --require ./scratch/runs/20261202-myth-demo-gameplay/compiler-audit.cjs \
  tools/build-compile-wat.js --names \
  --out=scratch/runs/20261202-myth-demo-gameplay/current.wasm
```

The actually compiled game module, `current.named.wasm`, is 3,134,457 bytes,
SHA-256 `74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`.
Installer and both game scopes logged that exact byte hash at
`WebAssembly.compile`. Their actual host JavaScript reads match their separate
prelaunch pins, with zero violations. `source.diff` and each phase's
`*-source.diff` retain relevant binary diffs; the Git commit plus these pins
identify this execution, rather than a later moving HEAD. No historical module
or snapshot was executed. `runtime-summary.json` links the actual-read records.

## Confirmed local failure

All input and binary inspection here concern compatibility of the guest game
inside the emulator; no real user's input is captured. Both launches used the
original installed executable with ordinary mouse/keyboard events. The first
larger-block launch remained black through batch 2211, including a held click
spanning 400 batches and Escape. It exited normally on host control quit.
A separate fresh, bounded default-1000-block diagnostic reached batch 17400,
including another 400-batch held click, and also exited normally.

The diagnostic used `--tick-ms-per-batch=200` and a narrow DirectDraw/file API
trace (`diagnostic2-args.json`, `diagnostic2-commands.jsonl`). These batch and
clock settings are not measured work or actual gameplay duration. Guest state
remained at state 1, focused window `MYTH`, with no modal dialog reported.
Read-only inspection of the renderer selector used by guest routine
`0x46bb40` found its low 16-bit value zero, selecting the original software
path; DirectDraw set 640×480×16. No preference UI was visible to select again.

The trace establishes:

1. `DirectDrawCreate`, cooperative level, display mode, GetCaps and both
   surface creations return success. No GetCaps change was attempted.
2. API #1337 locks offscreen surface `0x08222010` using a non-NULL RECT and
   receives success. Tag reads then populate guest pixel storage.
3. API #1346 calls `Unlock(surface, NULL)` and receives `0x80070057`.
   Guest wrapper `0x46d360` tests that HRESULT and calls its error-reporting
   routine at `0x474ba0` on failure. Subsequent original draw attempts repeat
   the same successful Lock / failed Unlock sequence, four pairs total.
4. A final read-only inspection finds four linked kind-0 rectangle locks,
   each `(0,0,640,480)`, on that surface. Its 614,400-byte pixel allocation
   contains 502,304 nonzero bytes; the primary allocation contains zero.
   Actual `get_present_frame_ends()` is zero. The personally inspected
   `diagnostic-17400.png` is black.

The local cause of the failed call is precise: `$dx_surface_unlock_pair` in
`src/09a8-handlers-directx.wat` matches NULL only against a non-rectangle lock.
For this public rectangle lock it returns E_INVALIDARG and preserves the lock.
`$handle_IDirectDrawSurface_Unlock` then returns before CPU-write bookkeeping.
`diagnostic2-reply-lockrecords.json` retains the records; region bases were
resolved from this compile's `current.watx-facts.json`, not copied constants.
Guest virtual addresses above refer to the unchanged demo executable.

**Causal limit:** this proves the HRESULT/held-lock failure, not that changing
it alone makes the whole screen render. The narrow trace records no subsequent
primary Blt/Flip after startup. Do not report the failed unlock as a proven
complete explanation for every missing frame, or the game as playable.

## Required reference and perf exclusion

The next dependency is a real Windows run of this original demo establishing
legacy Surface1 rectangle-Lock / `Unlock(NULL)` behavior, including HRESULT and
startup rendering. Microsoft's [legacy Unlock documentation](https://learn.microsoft.com/en-us/previous-versions/ms785098(v=vs.85))
describes the returned pixel-pointer argument; the newer
[Surface7 RECT contract](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-unlock)
does not establish legacy NULL compatibility. No Wine reference was used.
No speculative generic repair was made. A supported repair needs an original
focused regression and the full locked build, followed by fresh ordinary demo
startup and personally inspected selection/movement/consequence.

S/A/C/R, all-memory/crossings/hostparts/endpixels/nonMETA comparisons, **all
mutable globals on every actual instance at both endpoints**, tiny strictFULL
calibration, and the complete bounded approximately-ten-guest-second WARP END
with actual guest milliseconds, presentations and MARKs are all **not run**.
The prerequisite visible gameplay never existed; producer release does not
make this preparation eligible. No immutable producer/raw-global admission or
quiet queue is claimed. `preparation-admission.json` records actual loader
before/read/after hashes and its default rejection.

## Scope closure and verification

A missing host-pin preflight, a driver inventory ENOBUFS preflight, and a
capacity admission refusal are retained honestly; none yielded gameplay.
The successful install's guest exit was zero but its controller exited one
when a pending control command lost the already-exited guest. Both subsequent
game controllers and native scopes exit zero with no leaks. No stale endpoint
was contacted after a scope closed.

The first diagnostic admission saw less than 1.8 GB free and launched no guest.
A separately bounded ordinary diagnostic reserved less than 28 MiB, capped its
log at 16 MiB, and used a 1.6 GB independent guard, above the owner's 1.5 GB
floor. Its reservation, queue/slot and minimum-free records are retained.
All native receipt PIDs and slot helpers were independently absent at closure.
No benchmark box, CPU timing, public deployment, automatic-review rejection,
retired GetCaps action, worker spawn, or emulator repair occurred.

`verify-preparation.cjs` is an original, run-local evidence check: it verifies
compiler before/actual/after pins, actual host/module hashes, all demo and
retail media hashes, all four trace pairs and held records, pixel counts,
zero presentation count, screenshot dimensions, closed process scopes and disk
floor. It passes. The maintained perf loader's preparation-only acceptance and
measurement refusal also pass. This publication changes this document only;
no source change requiring a code build was made. Remote box ID, state, expiry,
create/delete times and stop receipt are all null.
