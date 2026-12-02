# Warcraft III current execution, 2 December 2026

Task T-121de89c; evidence `scratch/runs/20261202-warcraft3-live/`.
Current first-mission gameplay is **blocked before the menu**. No mission/HUD,
unit selection or movement was observed. No snapshot, A/C/R proof, WARP capsule,
presentation denominator, performance measurement or quiet benchmark job exists
for this run. Historical missing evidence remains LOST, not a game regression.

All 12 registered original paths were present (110,032,890 bytes). No download
or media change was needed. The registered command line is `-opengl -window`.
The software-GL execution used the maintained `wc3g` route in
`tools/uop-game-ab.js`, cooperative threads, 20,000 blocks per batch, frozen
CLI stepping, fixed entropy, and supported `test/run.js`. The requested first
step was 2,000 batches; both executions actually trapped at batch 5, before
the first scheduled input at batch 2,000. Guest keyboard/mouse handling exists
to implement Windows game input inside the emulator; no input authority or
guard was modified.

The first current module trapped on missing `_clearfp` at original
`War3Demo.exe` VA `0x00410d80`, IAT `0x0044423c`, return `0x00410d86`.
One emulator defect was fixed: append `_clearfp` to the API registry and
implement its x86 CRT exception-status conversion and FCLEX behavior. This
returns the prior six abstract exception flags and clears exceptions/busy,
preserving control word, condition codes, TOP, tags and physical stack data.
The contract comes from [Microsoft's documentation](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/clear87-clearfp?view=msvc-170).
Static inspection of the retained original Microsoft CRT in
`test/binaries/candidates/pharaoh-demo/DIRECTX/MSVCRT.DLL` independently
confirmed the six-bit mapping. That DLL was never executed or mounted into
Warcraft III. No Wine reference execution was used.

The focused test first failed on absent registration, then passed 24,576 real
PE/IAT/x86 calls covering all exception combinations, conditions/busy, repeated
clearing, ABI, stack canary, physical payload and sibling-thread isolation.
The controller's existing 13 focused tests also passed. Locked full builds
passed before and after the API implementation.

An additional existing `test/test-crt-fpreset.js` check failed on its saved
1.5-significand assertion. A separate bounded run compiled the parent versions
of all four changed source files through the same test and reproduced the
identical failure (`16772139994246153694` versus `13835058055282163712`). It is
independent of this change and remains unfixed. The first parent-loader attempt
hit its default `execFileSync` buffer limit before compiling; that failure is
also retained, separately from the completed parent comparison.

Fresh original execution with the candidate module passed `_clearfp` and
then trapped on **missing `_control87`**, at the next original EXE instruction
`0x00410d86`, IAT `0x00444274`, return `0x00410d96`. Arguments were
`new=0x0009001f`, `mask=0x000fffff`; EAX was zero from `_clearfp`.
Blocker ID: **W3-CONTROL87-STARTUP-20261202**. This is a new current observation,
not an inference from old notes. The task's one-defect limit prevents a second
API implementation. WebGL review was not reached: the guest traps before
creating the game display, independently of the intended renderer. No browser
or private-context scaffolding was introduced.

Both ordinary game scopes exited 1 with `leaked:false`; their endpoints
18520 and 18522 are permanently closed. The controller clients' socket-hangup
results reflect these crashes, not successful menu steps. The released,
uncommitted microtask-closure change in
`tools/warcraft3-current-controller.cjs` and its test was inspected against
the preparation task's 07:04 release and preserved byte-for-byte. It was not
adopted, edited or committed here, and is not blamed for either game failure.

The canonical historical game note, preparation note and existing perf-suite
recipe remain byte-identical. `scratch/perf-suite/warcraft3_demo/perf-blocker.json`
adds current preparation evidence without upgrading measurement eligibility.
Recovery uses exact Git revisions, source patches, retained tested modules,
route input, media references/hashes and native receipts in the evidence run.
No benchmark box, CPU/FPS result, worker, public deployment or `/dev/shm` scratch
was used. Box ID/state/expiry/create/delete/stop receipt are all null.
