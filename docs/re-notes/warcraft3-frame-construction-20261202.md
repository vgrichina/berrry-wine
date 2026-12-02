# Warcraft III frame construction, 2 December 2026

T-121de89c; evidence: `scratch/runs/20261202-warcraft3-frame-construction/`.
This task investigates the Windows emulator contracts required by the original
demo. Guest input implements emulated Win32 input; static disassembly is used
only to identify required compatibility behavior.

The predecessor's notes and route commands were read as text only. No old
module, snapshot or capsule was loaded. The fresh full locked named build
reproduced canonical SHA-256
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`
and named SHA-256
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`.
Matching bytes are a result of a new compilation, not execution of a retained
historical module. All 152 source inputs were hashed before and after the
build and matched its actual compiler facts. DirectX source remained admitted
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The named module has complete unique identities for 18,092 functions and
6,110 globals. Compiler facts, the source commit and binary dirty patch are
retained. Excluded DirectX and historical derived modules were never executed.

The admission checked all 12 original game files and the existing common
COMCTL32 before execution. No originals were fetched, copied, changed or
deleted. The ordinary route starts from the original executable, with
cooperative threads, software GL/GPS, seed 12189, 20,000 blocks per batch,
service-clock defaults, and bounds of 9,000 batches / 600 seconds. A native
supervisor and one common weighted slot contain the process. No control
endpoint exists. Actual synchronous file reads are audited, including the
loaded module and media; this audit does not claim coverage of every possible
asynchronous or native-library read.

The scheduled optional pre-transition PNG contained a harness error:
`8400:png=PATH` instead of `8400:png:PATH`. The parser's numeric-message
fallback records a NaN message value, which the emulated message storage can
coerce to WM_NULL. This deviation is retained in the exact command and must
not be described as a clean matched predecessor route. The separate end-PNG
option is correctly formed. No live route rewrite or blind menu retry was
used to conceal the mistake.

## Result and first blocker

**No emulator fix is justified. First playable mission remains blocked.**
The ordinary scope completed its batch bound with native exit 0 and no leaks,
but its final main-thread EIP is zero. EAX=5, ECX=EDX=ESI=0,
ESP=`0x074ff260`, EBP=`0x074ff270`, EDI=`0x0e4700b8` match the prior
null-receiver register pattern. I personally viewed `ordinary-end.png`: the
original main menu remains visible, with disabled buttons and the pointer on
Single Player. This is a failed transition, not gameplay or a successful run.
No current call-site/stack trace establishes that the final null came from the
same original instruction as the predecessor.

The requested trace window was 8500..8800, with block tracing and registration
breakpoints armed at 8500. There are **zero retained API, detailed EIP or
registration records** in that window. The CLI's existing console gate also
suppresses input and null diagnostics outside that window. Therefore neither
the exact first-null batch nor the construction return path was captured.
The failure cannot honestly be assigned the predecessor's batch 8638 or its
three observed registrations. The optional malformed PNG event's delivery is
also unobserved. A from-boot run cannot borrow the timing of a restored startup
snapshot. The log-file null monitor consequently did not see a null marker;
the process closed at its finite bound, without a snapshot or later endpoint
contact. No second menu attempt was made.

Precise unresolved blocker: **W3-FRAME-FIRST-DIVERGENCE-NOT-CAPTURED-20261202**.
The fresh original reaches the failed-menu/null state, but no current trace
connects the first text-frame construction return to an emulated public API or
x86 contract violation. Prior lookup misses and FDF ordering remain text-only
leads. No allocation failure, freed receiver, x86 instruction defect or causal
font-factory failure is established. A useful further trace would need the
construction window observed from this new boot lineage, with failure output
outside any ordinary trace gate; that work was not performed here.

## Small causal reproducer, limited to formatter key aliasing

`format-reproducer.cjs` builds a small synthetic PE importing public
`MSVCRT!_vsnprintf`. It runs x86 CALL/IAT/cdecl sequences on the exact fresh
named module, without additional test exports, game code patches or original
media. Three separate double arguments (0.015, 0.02 and 1) with the original
font-key format `%s-%d-%f` all produce the same result:

```text
Fonts\FRIZQT__.TTF-0-        return 21
```

The expected keys have distinct `0.015000`, `0.020000` and `1.000000` suffixes.
Microsoft documents the default six decimal places for `%f` in its
[format specification](https://learn.microsoft.com/en-us/cpp/c-runtime-library/format-specification-syntax-printf-and-wprintf-functions?view=msvc-170).
The retained original Game.dll disassembly at `0x6f0462f0` builds this cache
key, hashes it and compares strings; its cache-hit branch skips font creation.
The emulator's shared formatter skips unsupported conversion specifiers.
Thus this fixture demonstrates a public API contract defect and a causal
**distinct-size key collision**. It does **not** prove that this collision
causes the original frame-construction failure. The floating-point arguments
at the failing original construction call were not captured in this run.
No speculative formatter implementation was substituted for a causal fix.

The isolated fixture and its exact invocation are retained in
`run-reproducer.cjs`; it acquires one common slot and uses the native
supervisor. Any later execution needs a fresh output identity and fresh
current-module admission rather than overwriting this completed scope. The
existing receipt and JSON retain both actual bytes and expected keys. The completed fixture exited 0 with no
leaks. The helper is an API-only reproducer, not a Warcraft menu retry or a
reproduction of the full construction failure.

## Validation and closure

The full locked named build passed, as did the controller's 13 tests and the
public formatter reproducer. Postflight verifies the actual fresh module,
107 pre-pinned host source reads, all original media unchanged, 224 total
synchronous reads / 182 unique path-and-hash records, and no loaded-source
drift. The auxiliary `test/binaries/tlbs/stdole2.tlb` was observed and hashed
at runtime but was not in the prelaunch media list; it is disclosed rather
than retrospectively claimed as pre-pinned. Recovery includes exact Git,
relevant binary dirty patches and loaded untracked-source patches. The first
postflight inventory exceeded Node's default subprocess output buffer; the
corrected inventory is restricted to relevant host paths, and its failure is
retained separately. No game was rerun for this bookkeeping correction.

Both native scopes closed, with no leaks or surviving audited guest PIDs;
no endpoints, benchmark boxes or public deployments were created. Box ID,
state, expiry, creation/deletion times and stop receipt are all null. Foreign
WIP was preserved. No workers, Wine, Python, `/dev/shm` scratch, guest patches,
silent-success API implementation, historical module execution or rejected
action retry was used.

No mission, unit response, valid gameplay snapshot, A/C/R, complete-END strict
FULL WARP, all-instance presentation ledger or quiet-batch queue was earned.
The failed original is unsuitable for a performance capture; no snapshot was
saved from its null main state, no perf-suite entry was promoted, and no
shared-box game timing or FPS result is reported. The existing preparation
recipe remains untouched. `result.json` is written last.
