# Fallout original gameplay, 2026-12-02

Assignment T-797f7d86; evidence: `scratch/runs/20261202-fallout-clean-gameplay/`.
This is Windows emulator compatibility work on the original nonpublic Win95
Interactive Demo. Guest keyboard/mouse input tests the emulated Windows APIs;
no guest patch, cheat, forced scene, API bypass or Wine reference was used.
The preview media remains local and excluded from public distribution.

## Fresh build and original media

Both registered files, `Falldemo.exe` (991744 bytes) and `Falldemo.dat`
(22073505 bytes), were present before execution. `media-preflight.json` records
all registered paths, sizes, realpaths and SHA-256 values; no fetch occurred.
The original archive is absent locally, so its historical SHA-1 is not claimed
as a newly verified archive. Supporting DLL inventory and the resolver's
`binaries/` aliases are pinned separately. Actual reads fail closed on drift.

The named module was compiled afresh from current main plus preserved foreign
WIP at compile anchor `657867a01ac0bf6188fdc414056f339bb121bb0c`.
`admission.json`, `compiler-before.json`, `compiler-reads.jsonl`,
`compiler-after.json` and `compiled.watx-facts.json` bind all 152 compiler inputs
before, during and after compilation, with compiler fingerprint and module
identity. The compiler reader closed once the module was retained. The named
base SHA-256 is
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
The prepared snapshot twin SHA-256 is
`803a97010cc5c1a6d9de09547fd44ee1f348c60fd99d0737b8d87525a8bd1f7a`.
The DirectX input matches the admitted current source; the retired GetCaps
patch and historical modules/snapshots/WARPs were never executed.

Actual host/media/module reads are recorded per native process and compared
with their admitted revisions. Recorder `tools/wasm-replay/record.js` is pinned
to `c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`.
The capsule packager was prepared but never executed because full strict
replay failed; it made no actual suite-loader require and admitted no recipe.
No maintained emulator, recorder or suite source was edited.

## Personally inspected ordinary gameplay

The fresh cooperative original used 512 MiB, 100000-block batches, 10 ms guest
ticks and the registered manifest. Ordinary N at 1500, T at 1710 and Enter at
2120 reached the outdoor map at 3130. `04-map.png` shows Max Stone at the
starting hex. A balanced left click at (320,240) moved him left:
`06-walk-left.png` has blue-suit centroid 318.126 versus 414.384 before input,
with 333 versus 367 blue sprite pixels in the same open-ground region.

Ordinary I at 3346 opened `07-inventory.png`: Max Stone, 37/37 hit points,
carried weapons and ammunition, character view and empty equipment slots are
visible. This is a demonstrated input consequence beyond a changing screenshot.
It does not establish equipment changes, combat, mission completion, audio,
browser, mobile, or worker-backend acceptance.

The controlled original closed normally with physical input up, no leaked
processes, and its control endpoint 18588 permanently retired. A task helper
first requested endpoint 4130 instead of 4131; the assertion and early snapshot
are retained. The still-healthy frozen guest then saved a uniquely named
complete endpoint and quit normally. This was a helper arithmetic error.

## Strict qualification status

The first A/C continuations agree on full memory, 473135 crossings, crossing
digest, all 19 host parts and end pixels. S/A/R non-META comparison correctly
failed because the live original had no future input queue while the restored
CLI had five future scripted inputs. Only `HOST/run-loop` differed; this is
preserved in `control-script-start-differences.json`, without normalization or
claiming a pass. Fresh from-boot scripted evidence uses the identical complete
input schedule for the original and restored runs.

A second task-helper attempt combined endpoint verification with a save at the
same boundary; verification exited before the pending save. Its native exit 3
and assertion are retained in `same-boundary-helper-failure.json`. The separate
corrected original saved both boundaries without simultaneous verification.

That original, A, C and R use the identical full ordinary input schedule.
`verify3/verdict.json` passes full memory, 473135 crossings and digest, all 19
host parts and byte-identical end pixels; the full memory hash is
`46d26d6d:c710089c`. S=A=R matches every non-META chunk;
the uninterrupted original endpoint also matches the restored endpoint. All
4322 production mutable globals and all 4323 snapshot-twin globals for the one
actual instance match at both endpoints. No mismatch was normalized.

Both tiny strict FULL windows cover batches 3131–3133, 20 guest milliseconds
and 15 actual presentation events, with complete END, full memory, every
crossing and every mutable global. The complete recording covers 3131–4131,
10,000 guest milliseconds and 1273 presentation events. These are partial
DirectDraw update events, not logical frames; MARKs are batch boundaries.
The full WARP has an actual END, a closed call stack, 1000 run calls, 1001
MARKs, 67769 export calls and 473151 import calls, and its recorded full-memory
hash matches the snapshot checks. Its SHA-256 is
`2e8ed65d5cf3ca0c3a005e739048014305eb6c18ca6ea44c3086cc0a4290de34`.

Full strict replay **fails**, without loose settings or flush, at event 5905,
word 3609085, after batch 3144: `get_eip` returns `0x49c1c2` instead of recorded
`0x49bf52`. The native proof scope closed exit 1 without leaked processes; it
was not retried. `record-proof/scope.log` retains the exact failure and recent
crossings. Therefore full replay end memory and globals are unproved, despite
the complete recording and passing tiny calibrations. No capsule is admitted;
the existing preparation recipe remains unchanged and excluded, and no quiet
queue was created.

The recent crossings include `fs_read_file_result` into 138412080 for 4096
bytes; that destination is absent from the seed-derived bounded import ranges.
This is a concrete coverage concern, not a proven emulator defect. The tiny
seed did not establish sufficient coverage for the later file-reading path.
No recorder or emulator change was attempted. `remaining-blocker.json` pins
the finite reproducer: the retained fresh snapshot twin, complete WARP, strict
replay helper, original command, source diffs and actual runtime reads.
Reproduction needs one slot, a 330-second native scope and the same disk guard;
there is no live endpoint.

No CPU timing or benchmark box is authorized for this single recording.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.
Preparations remain excluded. Gameplay passed; strict capsule qualification failed.
