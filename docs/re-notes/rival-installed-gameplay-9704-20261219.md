# Rival original continuation — 9704, 2026-12-19

Evidence: `scratch/runs/rival-installed-gameplay-9704-20261219/`.
Published SList repair and original recovery route:
[InitializeSListHead](rival-slist-initialize-9640-20261219.md) and
[CRT exports / original 9624](rival-crt-pointer-exports-9600-20261219.md).

**The original installer was not launched. No next API blocker was observed.**
InitializeSListHead remains unproved on this original package; its published
authored regression and native export tests do not establish original progress.
Installation, first board, normal game controls and guest Quit remain untested.

9696 explicitly handed off all canonical ownership after publishing
`928b1f5e9b63b3132f4fcb70eae04b5215c400bd`. Under the build lock,
all 163 compiler inputs match that Git revision and all four build artifacts
match its retained passing full-build receipt. Normal module SHA-256 is
`27b91cf081f4d6ab30f536595cb9f403e032123cc7109b7f3490e392fe91ee81`;
compatibility module SHA-256 is
`0500e4f253bce48eff6b080047c94005c619b756c8763bfcb9d6d3d188a4a74b`.
The existing SList authored public regression passes on both current modules,
including nine import/native-export calls and a real DLL initializer. These
small checks use Git-pinned source reads and nonblocking build/emulator flocks;
they do not execute the original publisher installer or prove its completion.

The task first requested explicit canonical build/Git/emulator handoff from
9696, which was publishing clipboard compatibility work. Before any launch,
the existing 60-file VFS and registry were inventoried by path, size, SHA-256,
mtime and link count. All 61 paths have private inodes. The final inventory
is identical: these remain the earlier 9560 baseline generation, not a
completed installation or a new successful export. The retained publisher,
41-member manifest, README and licence remain at their original paths.

The initial approximately 23.6 MB disk headroom appeared sufficient. After
9696's publication, the actual free-space assessment left approximately
13.1 MB above the mandatory 1,500,000,000-byte floor. The publisher members
alone require up to 13,636,416 additional bytes; with 1 MiB bounded outputs,
the complete original runtime requires 14,684,992 bytes. It cannot fit.
The exact sample and projected peak are in `runtime-peak-assessment.json`.
Git's index/objects peak is assessed separately for this documentation change.
There was no installer launch, partial-output gamble, resource queue, cleanup,
filesystem adjustment or guard retry.

The retained unexecuted `original.cjs` / `drive.cjs` recipes arm maintained
save-VFS and registry export before launching the genuine publisher installer,
reuse the existing export paths, pin runtime source reads to published Git,
and use ordinary default wizard clicks. They retain the 20-million-batch /
600-second CLI bounds, native 610/630-second deadlines and nonblocking build
and emulator-slot-1 flocks. Any future attempt needs fresh canonical ownership,
complete runtime headroom and an updated baseline-generation inventory first.
These recipes are not execution evidence.

All inspection serves Win98 emulator compatibility. No guest patch, synthetic
message, bypass, download, duplicate asset, module copy, Wine reference,
worker, deployment or new custody tool was used. No external box was created;
box ID, state, expiry and stop receipt are null. Result metadata is written last.

## Fresh original continuation and RegGetValueA repair — 9768, 2026-12-19

Evidence: `scratch/runs/rival-install-after-headroom-9768-20261219/`.
The earlier **9704 scope remains UNRUN**. Independent metadata-only storage
recovery made this separately authorized original run possible; no historical
endpoint was contacted or failed scope retried.

Published `e8f08bd219f55e66c60d5ea0d65fd98bdf609eeb` and all 163 compiler
inputs were verified before launch, with the original published normal module
`27b91cf0...` and compatibility module `0500e4f2...`. Foreign WIP was excluded
using Git-pinned source reads. The earlier 60-file VFS plus registry generation
was inventoried before launch; all writable paths had private inodes.

The unchanged publisher installer followed ordinary default Welcome, licence,
components, install location and Start Menu/Install clicks. It passed
InitializeSListHead and reached the genuine unsupported **RegGetValueA** at
EIP `0xb19fc5`, in the initializer for module `0xa95000`. That failed process
closed with exit 1 and both output EOFs. The controller stopped without further
endpoint contact. Its prearmed save-VFS/registry exports did not complete;
the earlier generation remained byte- and mtime-identical.

Append-only API 5054 implements seven-argument stdcall RegGetValueA by composing
the existing registry open/query/close and guest environment expansion helpers.
It performs real subkey/value lookup, type filtering, size reporting, buffer
checks, expansion unless RRF_NOEXPAND is requested, and RRF_ZEROONFAILURE using
the original caller capacity. Temporary guest allocations and opened handles
are released. Existing registry/environment behavior is otherwise unchanged;
the regression covers REG_SZ, REG_EXPAND_SZ, DWORD and binary values, without
claiming broader registry-type coverage. The existing native export census also
requires the name in the KERNEL32 image, alongside existing registry exports:
ordinal 666 is appended and the established image generator updates only its
generated loader section. No unknown export fallback is added.

The authored `test/test-reg-get-value-a.js` reproduces the exact missing API
against the published baseline. Both final built modules pass public guest
import/native GetProcAddress calls, real ADVAPI32/KERNEL32 DLL initializer
queries, data/type/size/flag/error assertions, expansion, byte canaries,
nonvolatile registers and seven-argument stack cleanup. Registry shared-output,
InitializeSListHead and KERNEL32 import/export neighbors also pass on both
modules. The new test is discovered in the unit tier. The complete locked
build passes with only the documented optional combined-text output disabled.
Earlier build setup failures and the corrected test expectation (Win98 has
`windir`, not a default `SystemRoot`) remain in the run logs.

A separate fresh original process with this repair again used only default
wizard clicks and prearmed exports. It passed RegGetValueA and reached the
next genuine blocker: **audiow32.dll ordinal 102**, EIP `0xb2f676`, return
address `0xac8171`, still inside the module `0xa95000` initializer. The
publisher's manifest contains `audiow32.dll` (81,920 bytes); no ordinal alias,
audio bypass or speculative implementation was added. This second scope also
closed with exit 1, both output EOFs and no tracked leak or disk-guard trigger.

**Installation remains incomplete.** Neither run produced a completed final
VFS/registry export: the retained 61-path manifest is still the earlier 9560
generation. First board, player controls and guest Quit were not reached.
The new advance is past SList and the tested RegGetValueA repair to the exact
audio ordinal blocker. Both run receipts retain the 20-million-batch/600-second
and native 610/630-second bounds, canonical build/read and emulator-slot-1
flocks, source identities and sampled free-space minima above 1.5 GB.

Git plus the owned patch is the source archive; no source tree, game asset or
module copies were made. The four protected UT proof paths and their recovery
map/private-copy helper remain untouched. No workers, downloads, Wine oracle,
guest patch, new custody/qualification tool, resource cleanup/settings change,
external box or deployment was used. Box ID/state/expiry/stop receipt are null.
Final publication, exact build hashes and verification are in the run receipts;
result.json is written last after Telegram delivery and ownership release.

## Bundled audio ordinal loading — 9784, 2026-12-19

Evidence: `scratch/runs/rival-audio-dll-ordinal-9784-20261219/`.
The genuine publisher member `audiow32.dll` is 81,920 bytes, SHA-256
`958296d0c080e8cba8e8e712d345282328b09fc717e889f2a97a8dc942f1c071`.
Read-only inspection streamed the member into memory, without an asset copy.
Its PE32 preferred base is `0x10000000`, entry RVA `0xb6a1`, export directory
RVA `0xc580`/size `0x534`, ordinal base **100**, 50 functions and 50 names.
There are no forwarders. Ordinal **102** is **AGetAudioNumDevs**, native
RVA **0x11c0**, rather than an emulator API to invent or alias.

The actual 9768 trace failed before calling that original implementation.
`loadLibraryDependencies` only requests registered native DLLs or unknown
named vendor imports. The unregistered, ordinal-only audio dependency was
skipped before normal VFS lookup; its import retained the fail-fast ordinal
thunk. The minimal repair registers `audiow32.dll` in the existing app-local
native list, like Storm and Miles. It adds no download/default asset path,
proprietary handler, missing-library fiction, guest patch or audio bypass.
Existing DLL search, PE export resolution and lifecycle code execute unchanged.

The authored `test/test-audiow32-native-loading.js` fails against the published
registry and passes with this registration on both built modules. A public
authored importer uses only ordinals 100/102/149. Normal VFS lookup supplies
the authored dependency, its initializer runs before the importer calls its
export, and IAT/native GetProcAddress/name identities agree. The regression
executes x86 exports, checks stdcall cleanup and nonvolatile registers, rejects
out-of-range ordinals and export holes, and verifies dependency detach and
retired-handle behavior. Four neighboring registry/dependency/builtin/DSETUP
structural checks also pass; their duplicate second invocations are not
additional compatibility-module x86 coverage. Unit discovery and the required
locked full build pass. All 163 WAT inputs match published predecessor
`6cb645a447d12410d875b1e5dc82e81a2b56ba68`; normal `9b73fe5e...` and
compatibility `419661f9...` modules are unchanged by this JS policy repair.

A separately authorized fresh original installer used ordinary default wizard
clicks and prearmed save-VFS/registry exports. It loaded the bundled audio PE,
patched `rival ball.exe` imports to `audiow32.dll` row 7, and completed audio
DllMain at `0xae46a1`. The entry RVA establishes mapped base `0xad9000` and
ordinal-102 target **`0xada1c0`** (address arithmetic from the actual load and
original EAT, not a retained runtime IAT dump). The trace subsequently reaches
real `waveOutGetDevCapsA`, return `0xae3234` inside that original DLL, and reads
additional board files. The audio ordinal blocker is passed.

The next precise blocker is a **decoder trap** at game EIP **`0xba5efc`**,
module `0xaf0000`, RVA `0xb5efc`. The unchanged publisher executable has bytes
`66 0f 6f c8` there: **MOVDQA xmm1,xmm0**, followed by PSRLDQ. Matching current
compiler facts identify the trap stack as `$decode_block`/`$decode_run`.
This is not another observed unimplemented API; no SSE/FPU code was changed.
The failed process closed with exit 1, both output EOFs, no tracked leak,
no output cap and no disk-guard trigger. Its controller stopped on the first
failed request and never contacted the retired endpoint again.

**Installation and gameplay remain incomplete.** The final 60-file VFS plus
registry inventory is byte- and mtime-identical to the earlier 9560 generation;
prearming did not prove a final export. No first-board, player-control or Quit
claim is made. Full-build minimum free space was 1,522,249,728 bytes; the
original supervisor sampled 1,512,783,872 bytes minimum, both above the floor.
The original retained 20-million-batch/600-second and native 610/630 bounds.
Foreign WIP (26 paths) and all four protected UT proof paths/maps/helper remain
untouched. No workers, deployment, external boxes, module copies, downloads,
Wine oracle, cleanup, settings change or new custody framework were used.
Box ID/state/expiry/stop receipt are all null. Final own-path Git publication
and resource checks are retained in the run; result.json is written last.

## 9800 — causal SSE2 decode repair, 2026-12-19

Evidence: `scratch/runs/rival-movdqa-decode-9800-20261219/`.
The authored raw instruction `66 0f 6f c8` at `0xba5efc` **already passes**:
it copies all 128 bits from xmm0 to xmm1 and preserves the source and flags.
The actual next bytes, `66 0f 73 d9 04` (**PSRLDQ xmm1,4**), reproduce the
published-source decoder trap. Decoding the complete block fails before any
instruction runs, so the recorded EIP names its MOVDQA entry rather than the
unsupported instruction at `0xba5f00`. This corrects the earlier diagnosis;
MOVDQA did not need another implementation or a prefix-mode change.

The minimal repair adds the missing `66 0f 73 /3 ib` register descriptor and
one SSE2 handler suboperation in `src/06c-mmx.wat`. It reuses the existing
register-only, immediate and in-place operand decoding. A byte swizzle shifts
the entire 128-bit register right, clears vacated bytes, and clears all bits
for unsigned counts above 15, as specified by
[Intel's PSRLDQ reference](https://intel.github.io/SDM/instruction/PSRLDQ.html).
No memory form is admitted and no alignment behavior changes. MOVDQA, other
SSE/MMX operations, decoder prefixes, x87 modes and guest bytes are unchanged.

`test/test-sse2-movdqa-decode.js` is discovered in the unit tier. The published
Git source reproduces RED on the actual MOVDQA/PSRLDQ block after the isolated
MOVDQA control passes. GREEN runs 4,493 cases on each production module:
every byte count and XMM register, cold/cached changed inputs, both MOVDQA
register directions/self aliases, existing aligned absolute/displacement/SIB
memory moves, prefix reset, following MOVD, conditional control flow, flags,
GPRs, all XMM sources, MMX and x87 control/status/tags. Invalid prefix and
PSRLDQ-memory forms continue to reject. No Rival binary is required by the test.

Normal and compatibility modules also pass 64 SSE2, 293 x86 and 160 MMX-entry
cases each. The MOVHLPS neighbor has 6,144 passing positive cases per module
but exits 1 on two preexisting negative expectations: `66 0f12/13` memory
forms are already supported. Recompiling the published predecessor in memory,
including its normal layout stamp, reproduces those exact two failures and
its original module SHA-256. That test and its expectations were not changed.

The required locked full build passes with published Git plus owned source
only; all 163 inputs, 26 foreign WIP files and the four protected UT proof
paths/maps/helper are checked. The code publication precedes any original
continuation. At this checkpoint the original continuation has not run;
installation/gameplay and final VFS/registry exports remain unproved. A later
9800 continuation entry records whether complete-output headroom admits it.

### 9800 original continuation after publication

Code commit **`14cf7d62c12ca116191c6d10947b835d4f434ca9`** was committed,
strict-pulled and pushed before this original run. Subsequently available
space was 1,543,806,976 bytes against the floor plus the complete 18,775,955-byte
publisher/output/Git reserve. No resource queue, cleanup or settings change
was used by this worker. The existing publisher, member manifest, README and
licence stayed in place; no module or game assets were copied or downloaded.

The fresh ordinary installer completed the five normal wizard navigation
steps and reached original game initialization. It passed the repaired
MOVDQA/PSRLDQ block and stopped at another decoder failure: reported block
entry **`0xba5dc7`**, game base `0xaf0000`, RVA **`0xb5dc7`**. Matching current
compiler facts identify `$decode_block`/`$decode_run` again. The original
member remains 1,552,384 bytes, SHA-256
`3b0aec63fb8190bbabacb6f3c9bbafcb62593cf8fcaef57be5828ae0cc502f10`.

A separate authored harness, without retrying the original process, executes
the unchanged first 82 bytes of that block successfully. Adding the next
four bytes **`66 0f 66 cd`** reproduces the trap. The next unsupported
instruction is therefore **PCMPGTD xmm1,xmm5 at `0xba5e19` (RVA `0xb5e19`)**,
rather than the MOVSD at the reported entry. This instruction was identified,
not implemented in this task. Disassembly and the two prefix-run results
are retained in the run folder.

The failed original scope closed with exit 1, both output EOFs, no tracked
leak, no log cap and no disk trigger; its minimum sampled free disk was
1,542,762,496 bytes. The controller stopped on its first failed request and
never retried or contacted the retired endpoint. The original retained
20-million-batch/600-second and native 610/630 bounds. Installation, first
board, player controls and guest Quit remain incomplete/unproved. All 61
prior VFS/registry paths remain byte- and mtime-identical; prearming saves
did not prove a final export. Foreign WIP and protected UT proof paths/maps/
helper remain unchanged. No external box was created: box ID/state/expiry/
stop receipt are all null. Final own-note publication and result.json close
this task; no further repair or runtime retry is included.

## 9824 — PCMPGTD register repair, 2026-12-19

Evidence: `scratch/runs/rival-pcmpgtd-9824-20261219/`.
The 9800 continuation identified the actual unsupported instruction after
its unchanged 82-byte prefix: **`66 0f 66 cd`, PCMPGTD xmm1,xmm5 at
`0xba5e19` (RVA `0xb5e19`)**. A public authored x86 regression reproduces
that exact register instruction/address trapping with published Git source.
This is functional correctness work for the Win98 game emulator; neither
guest patches nor a Wine oracle are involved.

The minimal `src/06c-mmx.wat` repair adds SSE2 suboperation 79 and a mandatory
66-prefix, register-only descriptor. Its `i32x4.gt_s` compares all four signed
32-bit destination/source lanes, returning `ffffffff` for greater-than and
zero for less-than or equality. Both operands are read before the destination
write, including self aliases; the handler leaves flags and other state alone.
The behavior follows Intel SDM Vol. 2, **PCMPGTB/PCMPGTW/PCMPGTD**, including
its signed comparison and no-flags rules ([Intel manual](https://cdrdv2-public.intel.com/671200/325462-sdm-vol-1-2abcd-3abcd.pdf)).
Only the actual register form is admitted: aligned and unaligned m128 forms
continue to fail fast. This task does not claim their architectural alignment,
bounds or fault handling. Unprefixed MMX PCMPGTD remains its existing handler.

`test/test-sse2-pcmpgtd.js` is discovered in the unit tier and needs no Rival
binary or retained run. Its 1,099 positive cases cover the actual instruction,
every register pair and self alias, signed MIN/MAX, equality, asymmetric lanes,
cold/cached changed operands, prefix reset, the unprefixed MMX neighbor,
PCMPEQD and published PSRLDQ. Each case checks every XMM register, MMX values,
GPRs, stack/return length, EFLAGS (including a pending lazy CMP producer),
conditional control flow and x87 control/status/tags. Eight unsupported
prefix/memory cases must still reject. Canonical build, normal/compatibility
validation, publication and any original continuation are recorded below.

The required locked full build passes using all 163 published Git inputs plus
owned 06c source; unrelated Sam/FPU, Spelunky/uop, Delphi and host WIP is
excluded by the existing pinned-reader workflow. Both shipped normal and
compatibility modules pass all 1,099 new cases and eight rejection checks,
plus 64 SSE2, 293 x86, 4,493 MOVDQA/PSRLDQ and 160 MMX-entry cases each.
Recompiling the published predecessor in memory reproduces its exact module
SHA-256; the binary diff changes only `$sse2_form` and `$sse2_exec` (no module
copies retained). All 26 preexisting foreign WIP paths, all eight protected
UT proof paths with their links/metadata, both ROOT1635/9808 maps and private
helpers, and the 61-path Rival VFS/registry baseline remain unchanged.
Minimum free disk during the full build was 1,535,352,832 bytes. At this code
publication checkpoint the fresh original continuation is still UNRUN;
installation/gameplay and final exports remain unproved. No external box was
created: box ID/state/expiry/stop receipt are all null.

### 9824 original continuation after publication

Code commit **`3cdbb1c2f1c352d02ee04ad9261d578c3bd14897`** was strict-pulled
and pushed before the fresh ordinary original run. Complete publisher member
bytes plus bounded logs and sequential Git reserve fit above the 1.5 GB floor;
`original-capacity.json` records that decision. The existing publisher,
61-path VFS/registry baseline, manifest, README and licence stayed in place;
no module or assets were copied/downloaded. VFS and registry saves were armed
before launch. The normal five wizard navigation steps completed.

The original initializer again failed while decoding the block at `0xba5dc7`.
A separate authored harness executes the unchanged first **86 bytes**,
including the repaired PCMPGTD, successfully. Appending the following four
bytes produces the trap: **`66 0f 62 c9`, PUNPCKLDQ xmm1,xmm1 at `0xba5e1d`
(RVA `0xb5e1d`)**. This is the next actual unsupported instruction; no repair
for it is included. Because the complete original block fails during decode,
this is not a claim that the original executed that block or reached gameplay.
The original game member SHA remains
`3b0aec63fb8190bbabacb6f3c9bbafcb62593cf8fcaef57be5828ae0cc502f10`.

The native scope closed with exit 1, both output EOFs, no tracked leak, log cap
or disk trigger. Its minimum sampled free space was **1,533,419,520 bytes**;
20-million-batch/600-second and native 610/630 bounds stayed in force. The
controller stopped at its first failed fetch as the process closed, without
retry; the retired endpoint was never contacted afterward. All 61 retained
VFS/registry paths remain byte- and mtime-identical. Prearming did not prove a
final export. Installation, first board, player controls and guest Quit remain
incomplete/unproved. All eight UT proof paths/links, ROOT1635/9808 maps/private
helpers and preexisting foreign WIP are unchanged. No workers, deployment,
external boxes, cleanup, settings change or new custody framework were used.
Box ID/state/expiry/stop receipt are all null. Final own-note publication,
Telegram receipt, ownership release and result.json close this single task.

## 9840 — PUNPCKLDQ register repair, 2026-12-19

Evidence: `scratch/runs/rival-punpckldq-9840-20261219/`.
The 9824 original continuation and separate 86-byte PASS/90-byte trap proof
identify **`66 0f 62 c9`, PUNPCKLDQ xmm1,xmm1 at `0xba5e1d`
(RVA `0xb5e1d`)**. The authored public x86 regression first reproduces that
exact instruction/address trapping with published predecessor source. This
is Win98 emulator instruction correctness work; no guest patch or Wine
oracle is involved.

The minimal `src/06c-mmx.wat` change adds SSE2 suboperation 80 and a mandatory
66-prefix register-only descriptor. Its byte shuffle produces the four dword
lanes `[old_dst[0], src[0], old_dst[1], src[1]]`, discarding both old high
halves. The existing handler captures both operands before the sole destination
write, including self aliases; other registers and flags remain intact.
This follows Intel SDM Vol. 2, **PUNPCKLBW/PUNPCKLWD/PUNPCKLDQ/PUNPCKLQDQ**
([Intel primary reference](https://www.intel.com/content/dam/develop/external/us/en/documents/319433-024-697869.pdf#page=955)).
Only register operands are admitted. Aligned, unaligned and boundary memory
forms continue to fail fast; this task makes no new memory alignment/bounds
claim. The unprefixed MMX operation retains its existing two-dword semantics.

`test/test-sse2-punpckldq.js` is discovered in the unit tier and uses authored
public instructions plus the existing loader fixture, without Rival or scratch
dependencies. Its 1,100 positive cases cover the actual instruction, all 64
register pairs and self aliases, asymmetric low/high lanes, extreme bit patterns,
cold/cached changed operands, prefix reset, all MMX register pairs, and the
PCMPGTD/PCMPEQD/PSRLDQ neighbors. Every case checks all XMM and MMX values,
GPRs, EFLAGS (also a pending lazy CMP producer), x87 control/status/tags, stack,
return length and conditional flow. Eight unsupported prefix/memory forms
must still reject. Required canonical build, publication and any original
continuation are recorded below after the explicit peer handoff.

After the explicit 9832 published handoff (`ddb249a67`), the required locked
full build passes with all 163 current published Git inputs plus owned 06c
source. The existing pinned reader excludes unrelated Sam/FPU, Spelunky/uop,
Delphi and host WIP. Both shipped normal and compatibility modules pass the
1,100 new positive cases and eight rejection checks, plus 1,099 PCMPGTD,
64 SSE2, 293 x86, 4,493 MOVDQA/PSRLDQ and 160 MMX-entry cases each (12 focused
invocations total). Unit-tier discovery passes. All 26 preexisting foreign
WIP paths, all eight protected UT proof paths and their link/metadata state,
the four ROOT1635/9808 maps/private helpers, and the 61-path Rival VFS/registry
baseline remain unchanged. Minimum free disk during the full build was
1,552,490,496 bytes. At this code-publication checkpoint the fresh original
continuation is UNRUN; final exports, installation and gameplay remain
unproved. No external box was created: box ID/state/expiry/stop receipt are
all null.
Recompiling the published predecessor in memory reproduces its exact module
SHA-256. The binary body diff changes only `$sse2_form` and `$sse2_exec`,
adding 46 bytes; no module copies are retained.

### 9840 original continuation after publication

Code commit **`c864419b7ae7531075ce92a5ffd471c55c3c8d57`** was strict-pulled
and pushed before the fresh ordinary original run. The full publisher member
bytes, bounded logs and sequential Git reserve fit above the 1.5 GB floor;
`original-capacity.json` records that decision. The existing publisher,
61-path VFS/registry baseline, manifest, README and licence stayed in place;
no module or assets were copied/downloaded. VFS and registry saves were armed
before launch. All five normal wizard navigation steps completed.

This original no longer reports the former block decoder trap. It instead
stops with **`DllMain exceeded 64 resumes (last halt=1)`**, followed by
**`DllMain did not return cleanly, EIP=0xafbe50 yield=0 halt=1`** and
**`DLL initializer did not return: module=0xaf0000`**. The returned outcome
has `completed=false`, `exited=false`, `fault=null`, and the reported EIP is
RVA **`0xbe50`** of that module. The existing `lib/dll-loader.js` synchronous
initializer driver stops after its resume counter exceeds 64 and rejects the
incomplete callback. This is the concrete next blocker; why the initializer
has not returned is **unknown**. No initializer budget, broad mode, callback
policy or guest bytes were changed, and the failed original was not retried.
A separate authored harness executes both the unchanged 86-byte and repaired
90-byte prefix successfully, including `66 0f 62 c9`, without resuming the
original or writing any module copy. The original member SHA remains
`3b0aec63fb8190bbabacb6f3c9bbafcb62593cf8fcaef57be5828ae0cc502f10`.

The native scope closed with exit 1, both output EOFs, no tracked leak, log cap
or disk trigger. Its minimum sampled free space was **1,550,823,424 bytes**;
20-million-batch/600-second and native 610/630 bounds stayed in force. The
controller stopped at its first failed fetch as the process closed, without
retry; the retired endpoint was never contacted afterward. All 61 retained
VFS/registry paths remain byte- and mtime-identical. Prearming did not prove a
final export. Installation, first board, player controls and guest Quit remain
incomplete/unproved. All eight UT proof paths/links, ROOT1635/9808 maps/private
helpers and preexisting foreign WIP are unchanged. No workers, deployment,
external boxes, cleanup, settings change or new custody framework were used.
Box ID/state/expiry/stop receipt are all null. Final own-note publication,
Telegram receipt, ownership release and result.json close this single task.

## 9856 — executable image entered as DllMain, 2026-12-19

Evidence: `scratch/runs/rival-dll-init-cause-9856-20261219/`.
This investigation concerns Win98 guest loader/API compatibility only.
The retained 9840 original maps `rival ball.exe`, invokes `0xba6cb2`, creates
a "Rival Ball" window and reads the game resources before the initializer
reaches its existing 64-resume rejection at `0xafbe50`. The unchanged publisher
member SHA-256 remains
`3b0aec63fb8190bbabacb6f3c9bbafcb62593cf8fcaef57be5828ae0cc502f10`.
In-memory inspection finds PE Characteristics `0x0102` (IMAGE_FILE_DLL clear)
and AddressOfEntryPoint RVA `0xb6cb2`: relocation to `0xaf0000` produces
exactly the reported initializer address. RVA `0xbe50` belongs to the
pixel-blending inner loop, with column advancement at `0xbf0c` and row
advancement at `0xbf1c`; it is not itself a blocking Win32 API call.

Before this repair, native `load_dll` treated every nonzero PE entry as DllMain,
regardless of IMAGE_FILE_DLL. LoadLibrary executable-image mappings must
leave imports unresolved and never invoke the process entry as a DLL callback
([Microsoft LoadLibraryExA reference](https://learn.microsoft.com/en-us/windows/win32/api/libloaderapi/nf-libloaderapi-loadlibraryexa)).
The existing 64-resume limit is a downstream rejection, not the primary cause.
No bound, guest byte, broad runtime mode or clock setting is changed.
Fresh unchanged-native diagnostic19856 closed exit1, both output pipes EOF,
no cap, no disk trigger. Its maintained trace identifies the exact requested
EXE path and entry and records 65 runs, all halt1/yield0. Every one of the nine
start registers equals the preceding run's end register across all 64 resumes.
The retired-block ledger grows from 3,982,505 to 131,982,517, the recorded
service run-end clock from 88,563,079 to 114,163,081 ms. Execution progresses
through process startup/resources into rendering; the terminal blender slices
include RVA be50/bef2/bf06/bf09. The loop advances pixels/rows and has no API
call at those addresses. This is neither a reset continuation nor an observed
Sleep/clock wait. The exact blocking operation is the installer's
LoadLibraryExA call (flags8, LOAD_WITH_ALTERED_SEARCH_PATH, return 0x401fd1),
whose synchronous loader wrongly waits for the EXE process entry to return.
The failed scope was closed; the controller stopped on failed fetch without
retry or later endpoint contact.

The repair classifies IMAGE_FILE_DLL in native mapping and skips executable
entry/import/static-TLS setup while retaining mapping, relocations, resources
and exports. The JS dependency walk and cross-module IAT patcher likewise
leave executable-image static imports unresolved. No scheduler state, callback
ownership, runtime bound or guest bytes are changed. A maintained default-off
CLI trace copies at most128 map/slice observations, including before/after
registers and already-recorded clock/retired-block metadata.

The new authored PE test fails on the published predecessor because an EXE
entry is exposed as DllMain (RED). It passes on both normal/compat modules:
EXE named .dll maps with unresolved imports and no attach; true DLL named .exe
still initializes; a finite DLL preserves its continuation across slices;
a progressing nonreturning DLL remains incomplete after65 runs under the
unchanged64-resume bound; malformed mapping still rejects. Six initializer,
load-context, order, import-graph, startup-rollback and terminal-lifecycle
neighbors also pass on both modules (14 focused invocations total). The new
.js test is discovered in the unit tier. Required locked full build PASS;
first attempt stopped precompile on this task's review-file ordering, corrected
by using the documented dated filename. Published inputs/foreign WIP and held
proof paths are checked separately; no unrelated WIP enters the build.
Code published as77266e72d with strict pull/push main, explicit eight own paths.
The compiled normal-module diff changes only $load_dll, 1175 to1201 bytes;
module SHA-256 b938bed6981130c596eeb1f64f31871d50761cc424a36e8d792d79cff36d2ff1
(compat213acfa07e13fff0ab9d473e8cb8715921884efce19ef82a5bb31d02483863b4).
Full build minimum free1,525,305,344 bytes. Foreign source, including Sam FPU,
Spelunky/uop and host WIP, was excluded by the existing pinned-Git source-reader
method; all163 source-input hashes match the published base plus this own08b.

Fresh original19857 used that published module and the unchanged original
installer, same wizard clicks, original61-path writable baseline and prearmed
saveVFS/registry destinations, 20-million-batch/600-second bounds,
native610/630 watchdog and emu1/build locks. It passed Installing and mapped
Rival Ball.exe at0xa95000 with entry0. There are no EXE initializer slices,
no64-resume rejection and no DLL-initializer failure. The true oleaut32/Games
DLL callbacks returned EAX1; unneeded EXE static dependencies were not loaded.
Guest execution resumed inside Games.dll (base0xa86000) and reached the next
precise blocker: unimplemented _CxxThrowException at EIP0xa8dc04, return
0xa8bccd, TID1; EBX0xa95000 contains the mapped EXE handle. This establishes
actual LoadLibrary/installer advance past the former false initializer, not
successful installation, first board, player input or guest Quit.

The Thread1 fatal left the CLI alive. The polling controller did not itself
recognize that guest-thread failure; it was stopped as soon as the retained
log identified it, then the native supervisor received SIGTERM. No endpoint
was contacted after that observation. Both pipes reached EOF, no log cap or
disk trigger; native/host exit0 is the signal-driven cleanup/export result,
not guest success. The prearmed ordinary shutdown exported97 VFS files,
41,365,430 bytes, and82 registry entries/17,924 bytes to the existing
publisher destinations. Relative to the61-path baseline,37 paths were added,
the installer temp file windows/temp/nsq2.tmp and registry changed, and the
other59 old paths retain their bytes. Export mtimes refreshed. This is a
retained failed-install state, not an installed-game closure. No extra asset
copies or downloads were made. Recover files by rerunning the retained
publisher with the recorded command; exact output hashes are in final-generation.json.

After closure, all26 preexisting foreign WIP files and all eight UT proof
paths plus four held maps/private helpers retain their initial hashes and
protected inode/link/size/mtime records. All owned processes/endpoints/locks
are closed. No Wine oracle, guest patch, limit increase, settings change,
workers, deployment, external boxes or new custody framework were used.
Box ID/state/expiry/stop receipt are all null. Final own-note publication,
Telegram receipt, ownership release and result.json close this single task.
