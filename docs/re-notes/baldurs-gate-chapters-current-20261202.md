# Baldur’s Gate Chapters I–II current execution, 2026-12-02

Current gameplay is blocked by **BGCHAPTERS-CHVIDPAL-1122-20261202**. Two
finite current processes reproduce the original guest’s assertion,
`An Assertion failed in D:\Dev\chitin\ChVidPal.cpp at line number 1122`,
before character creation. No responsive gameplay, snapshot A/C/R, complete
WARP or qualified performance entry was obtained. No CPU or FPS is claimed.

Evidence is `scratch/runs/20261202-bgchapters-live/`. The first run uses the
maintained Chapters cinematic skips, menu clicks, character-generation gate,
creation sequence, Accept and Prologue dismissal from
`test/test-baldurs-gate-demos.js`, with additional named diagnostic PNGs.
It uses the registered app, the original files, full-tree VFS inclusion,
200,000 initial blocks, the maintained scheduled 2,000,000-block change,
`--time-scale=10`, and finite 300-second/1,600-batch limits. Both existing
byte-verified transition compatibility patches apply; no new guest patch was
introduced. The app has no `bigMemory` flag and each run held one any-free
shared emulator slot under native process supervision.

The first process creates the original 640×480 window titled
`Baldur's Gate - Tales of the Sword Coast`. The first dark-pixel gate matches
at batch 200; Single Player and New Game clicks run at 205 and 250. The
character-generation gate times out at 600. Its shifted batch-605 capture
(`character-creation.png`) was personally viewed: it contains the assertion
dialog, **not character creation**. The nominal Prologue capture is a teal
desktop, also personally viewed. The later Escape reaches an abnormal CRT
termination and the process ends after 914 batches; `gameplay.png` is absent.
Native exit 0 does not make this a successful acceptance.

A separate fresh 90-second/310-batch diagnostic reproduces the same assertion
with the same original executable, retained module, startup input and menu
clicks. Its API trace records MessageBoxA call 490435, return site `0x0079d3fe`.
The diagnostic’s final image is teal, not a gameplay claim. Both native scopes
finish with exit 0, no signal and `leaked:false`; their tracked processes are
gone. The earlier failed scope was closed before starting this new process.

Read-only disassembly was used solely to identify the emulator compatibility
blocker. In this exact executable, the assertion site at `0x007cc275` pushes
1122 (`0x462`). Immediately before it, `0x007cc263` loads the palette object
from the local at `[ebp-0x98]`, and `0x007cc269` compares its first pointer with
zero; a nonzero pointer bypasses the assertion. This identifies the guest’s
internal null palette-table check. The trace has **not** established a faulty
Win32 palette API return, an interpreter defect, or a supported narrow fix.
No speculative emulator change was made. This is not a demonstrated GDI
presentation-counter gap; the GDI worker’s owned files were left untouched.

All 55 registered media files remain present, total 653,010,356 bytes, and
match every prior observed SHA-256. The original executable retains pin
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
No download or media modification occurred. The canonical preparation recipe,
preparation text, acceptance-input file and earlier preparation note are
byte-exact. The canonical directory now additionally contains
`perf-blocker.json`; its recipe remains `game-preparation`, accepted only with
`allowPreparations` and refused as a measurement. It was not queued for quiet
measurement. Missing historical linked gameplay evidence remains **LOST**;
these current failures do not establish a regression from an available prior run.

The locked full `tools/build.sh` passes, as does
`test/test-baldurs-gate-compat-patches.js`. A task-local checker passes 133
media, historical-byte, native-closure, exact-twin, assertion and preparation
checks. The maintained test’s old `compileWatSnapshot` helper initially failed
before guest execution on current WATX macros (`unknown func: $store_char`).
That setup error is retained; the current runs instead use the successful
full WATX build and unchanged acceptance route. No shared source/test edit was
needed or committed.

The retained 2,622,881-byte base module SHA-256 is
`4f19a71d3996c8c91c465bec07b66437de933d57bbfa5fb634e70e113608eb66`.
The prepared snapshot twin is
`24a9ca86c4c0d50c70768663bfda5cb640320436978788c73e26879102b8970b`;
the unshared twin, exact region-map mirror, input and source patches are
pinned in `identities.json`. The twins were prepared, not used to save a
snapshot. Snapshot/WARP hashes, segment list, counts, full replay hash and
actual gameplay/presentation denominators are unavailable and explicitly null
or empty. Recovery uses the retained command vectors, module, Git revision
plus relevant binary diff/new-runtime patches, and existing hashed media;
there are no media copies or source-tree archives.

No benchmark box was created: box ID, state, expiry, creation/deletion times
and stop receipt are all null. No Wine, Python, workers or public deployment
were used. This task ends with the exact current blocker/preparation entry;
current character creation, Prologue, responsive movement and the qualified
8–12 guest-second capsule remain incomplete.
