# Rival Ball: MSVC x86 FH3 implementation — 2026-12-19

Evidence: `scratch/runs/rival-cxx-frame-handler-10056-20261219/`.
Guest C++ metadata and original binary inspection serve Windows 98 emulator
compatibility only. No Wine oracle, resource alias, fabricated catch, throw
swallowing or guest patch was used.

## Result and original-runtime boundary

The implementation passes the required locked full build and **68 authored
FH3 cases on the canonical modules**, 34 in each normal/compat mode, plus all
20 existing throw cases across those modes. Both generator freshness checks,
append-only API check, WAT fragment/boolean/ESP checks, duplicate census and
all other ordinary build gates pass. Node24 and the documented optional-text
skip were used; no build gate or baseline was weakened. Publication receipts
are in the run's final result.

The original installer was **not rerun**. The single post-green admission at
21:23:37 UTC measured1,502,486,528 free bytes against the unchanged1.5GB floor.
The original needs14,270,464 bytes of restoration/output/publication allowance,
including the previously observed12,075,008-byte partial-export restoration.
The remaining2,486,528 bytes cannot cover that run. Publication's smaller
614,400-byte allowance fits. No capacity polling, resource settings change or
foreign cleanup was performed. Installer catch/advance, Finish, installed
first board and guest Quit remain unproved. The next actual original contract
after FH3 is unknown;10036 remains the last original-runtime observation.

The first locked build failed on a pre-existing host callback-review chain;
10068 repaired and published that prerequisite as3acc323a8. The next ordinary
gate exposed this task's duplicate redirect helper: it was replaced with the
existing identical guest-control primitive, without changing the census
baseline. Final review also removed an unnecessary adjustment/read of simple
pointer storage; the added virtual-pointer conversion case was already green
before that source correction, so no reproduced failure is claimed for it.
The own final full build passed in22.8s; `build-2-receipt.json` and
`canonical-suite.json` record the actual commands and modules.

## Original and ABI evidence

Read-only inspection freshly verifies the original installer SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`
and original Games.dll SHA-256
`32aa1f1d4f5d279950a27b45384f83027611dba24cddeafc148c7e45b6ea3954`.
`original-inspection.json` decodes the original FuncInfo, UnwindMap and
HandlerType rows. The primary frame at preferred VA `0x1000adb8` has magic
`0x19930522`, maxState18, unwindMap `0x1000ad28`, and no catches. Outer
FuncInfo `0x1000afc4` has try0..12/catchHigh13, attributes8, catch displacement
-52 and funclet `0x10005896`; `0x1000af0c` has try0..2/catchHigh3,
displacement-24 and funclet `0x100059ca`.

The original disassembly in `original-fh3-thunk.txt` verifies preferred
`0x10007c04` jumps through the throw import and `0x10007c0a` through FH3.
The relocation base in10036 was `0xa86000`. All98 retained export files
(97 VFS files plus registry) still match10036's original hashes, sizes,
inodes and private link counts. This incomplete installed export was never
imported as execution input. The missing `DATA/__GDF_XML` remains a
legitimate throw, as described in10036's note.

`original-outer-funclets.txt` independently shows the two actual catch
funclets load their reference slots at EBP-52 and EBP-24, then return
continuations `0x10005884` and `0x100059b8`. The latter function's prologue
links its registration at EBP-12 and stores ESP at EBP-16. These original
instructions agree with the three-DWORD registration ABI; they do not prove
that the new emulator path has executed them.

Primary Microsoft-authored CRT sources were inspected, rather than deriving
the ABI from a generic SEH frame:

- [ehdata.h](https://github.com/Chuyu-Team/VC-LTL/blob/master/VC/14.16.27023/include/ehdata.h):
  x86 registration is link, handler and state, three DWORDs; frame offset12.
- [i386/trnsctrl.cpp](https://github.com/Chuyu-Team/VC-LTL/blob/master/src/14.21.27702/i386/trnsctrl.cpp):
  EAX carries FuncInfo; funclet EBP is registration+12, continuation ESP is
  saved at registration-4, and EBX becomes the registration on continuation.
- [vcruntime/frame.cpp](https://github.com/Chuyu-Team/VC-LTL/blob/master/src/14.21.27702/vcruntime/frame.cpp):
  type identity/name and qualifier matching, catch parameter construction
  before global/local unwind, and catch-state/guard behavior.
- [vcruntime/ehhelpers.cpp](https://github.com/Chuyu-Team/VC-LTL/blob/master/src/14.21.27702/vcruntime/ehhelpers.cpp):
  PMD adjustment and thrown-object cleanup contracts.

The downloaded source references are retained only in the ignored run.

## Implemented behavior

FH3 is API5055, appended without changing existing IDs. Both production
generators were run. The older `__CxxFrameHandler` remains distinct.
`src/09a-handlers2-runtime.wat` performs actual active try-range search,
HandlerType/CatchableType matching, const/volatile and reference-only checks,
ellipsis matching, PMD adjustment, reference binding, value copying and
guest thiscall copy construction, including virtual-base arguments.

Matched catches use the existing asynchronous `RtlUnwind` to remove inner
registrations, then the real UnwindMap to destroy local objects in order,
updating state before each guest action. Guest catch funclets receive the
subject EBP. Their returned continuation restores saved ESP and retains the
subject registration. Stack-local activations and catch guards support
ordinary `throw;`, a new throw from a catch, and a nested catch in the same
registration without premature/double thrown-object destruction. Copy,
unwind and original-object destructor calls install a termination guard.
`src/09b-dispatch.wat` supplies three explicit continuation markers and lets
FH3 own register/stack restoration for this API alone. No hardware-SEH
first-catch shortcut or resource behavior was modified.

This is the understood absolute x86 C++ contract, not all CRT exception
machinery. `/EHa` foreign exceptions/translators, custom ThrowInfo forward
compatibility handlers, null catch-return continuations, and exceptions
escaping cleanup/copy construction currently fail fast with diagnostic
`0xCAE8C033`; CRT terminate/unexpected hooks are not implemented here.
Exception specifications and modern compatibility attributes are not
qualified. `/EHs` foreign search declines normally. Existing generic SEH
noncontinuable behavior is regression-tested by the prior throw suite.

## Validation and recovery

`test/test-cxx-frame-handler3.js` is discovered in the default unit tier.
It uses authored PE imports, actual x86 FS registrations and MSVC-style
EAX/FuncInfo handler thunks. Seventeen scenarios run with uop0/1: reference,
nonmatch, ellipsis, second handler, const mismatch, reference-only mismatch,
trivial value, copy constructor, virtual-base copy, virtual-base pointer value,
ordinary/virtual PMD,
inner-frame unwind, rethrow, new throw from catch, nested same-frame catch,
and unhandled termination. Assertions check destruction order, real object
binding, EBP, saved ESP, retained registration, state and neighboring words.
The shipped canonical baseline failed on the missing FH3 API.

The final `canonical-suite.cjs` invokes the unmodified public tests directly
against both canonical module paths, using the module environment variable
for the unhandled-termination neighbor. It passes FH3 34, existing throw10,
raw SEH242, unhandled termination and `_malloc_crt`32 in each mode. Additional
normal source-harness neighbors pass: CRT realloc, real intermediate
RtlUnwind handlers, and top-level unhandled filters. The new test is actually
discovered in the unit tier; the global tier validation has no errors.

Earlier independent RAM preparation passed32 FH3 cases per mode before the
pointer case and helper deduplication. Those logs and draft failures remain
in the ignored run. The old RAM runner invokes the source-only extra-WAT
realloc test twice; its outer compat label is not compat-module coverage.
The canonical suite is the final module evidence and uses no read wrapper.

Final canonical SHA-256 values:

- normal: `7b9b1afd70317484cbc1dc600f96dc04b3f1bf7137c631430d7841766e68dd70`
- compat: `afdb7085bacbac16fa2025abf702ad8eec281195e80ea35455f170afd5d596d7`

The exact owned code/new-file patches, source-input hashes and binary hash/size
differences are retained in the run; Git is the source archive. No candidate
module copies or source-tree snapshots were retained. All29 selected protected
proof/map/helper/archive identities, including eight frozen UT proofs, were
freshly verified unchanged. No original runtime or native endpoint was opened
by this task. A future original run must prearm save/export only and must not
load the incomplete installed export. The prepared controller has the old
source-pinning hook removed and is explicitly unrun. No external boxes,
workers, resource settings changes or deployment were created. Box ID, state,
expiry and stop receipt are all null.
