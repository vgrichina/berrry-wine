# Moto Racer original installer: GetMenuString repair, next font blocker (8448)

2026-12-18, MOTO-8448. Emulator compatibility engineering, with two fresh
original scopes and no subworkers. Evidence:
`scratch/runs/moto-racer-installed-race-8448-20261218/`.

The original installer now gets past the missing Win16 `USER.161 GetMenuString`
call. Its tested postfix reaches another concrete unimplemented API:
**GDI.330 EnumFontFamilies**, native key `0003014a`, block EIP `00730147`,
return address `00730163`. Installation, installed shortcut, solo racing,
owned driving, lap progress and normal Quit remain **UNREADY**.
No third original was launched and no font-enumeration repair is claimed.

## Fresh baseline and repair

Main was pulled first. The pinned source view is Git
`31d29374b62b85637bae640b5db59a67432a777b`, including call32 scratch repair
`4f826fdab`. Baseline module SHA-256 is
`c532f3efc70bd29489c92ed07cae14ca7b520cd99f5f8532ceb9ab89136aa2f5`.
The ordinary original SETUP route was visually observed at 100% preparation,
then its worker logged `unreachable`, EIP `006a009e`, previous block `006a0090`.
The retained named screenshot is after that trap; there is no separately
retained 100% frame. This is a new failed scope, independent of 8424's external
SIGTERM. Its missing old guest-retirement/Chrome-EOF receipts remain missing.

Offline inspection used the generated installer retained by 8376, SHA-256
`55407ce54e6a3ecbe0099ca5031db0762eb2782e479defad2577b7b18320478b`.
Its segment54 block009e calls USER.161 at00ae, returning00b3. The ordinal is
absent from the baseline Win16 USER dispatcher. This is static caller
correspondence, not a fresh scope1 module dump or instruction-time API capture.
`static-recovery.json` records the donor and slice/disassembly recovery recipe.

The authored public NE regression independently proves the exact missing API:
baseline traps with `ca16a9f1`, key `000200a1` (USER.161). The candidate passes
all ten public ordinal cases. The original candidate then progresses beyond
that block, creates `FWinClassNm`, four `VBarWindowName` windows and
`DlgcacWinName`, and reaches the different font-enumeration trap below.

`src/09e-win16-api.wat` adds the missing Win16 adapter to the existing
`handle_GetMenuStringA` behavior. It reads all arguments before opening the
call32 bridge, widens HMENU, translates the independent far output pointer,
sign-extends Win16 `int cchMax`, and performs the twelve-byte Pascal return.
Lookup, truncation, NUL termination and guest writeback use the existing menu
implementation. The helper is appended and the dispatch case keeps existing
line anchors; frozen reviews are untouched. System-menu modeling is unchanged.

The tracked unit test `test/test-win16-getmenustring.js` creates real menus
and labels through loader-relocated USER ordinals, allocates a separate output
selector through KERNEL.GlobalAlloc, and checks command/position lookup,
truncation, one-byte capacity, zero/NULL/negative capacity, missing items and
empty labels. It checks exact bytes and adjacent canaries, AX, Pascal SP,
DS/SS/ES and BX/SI/DI/BP. It reads no retained scratch artifact.

## Original postfix and next blocker

Candidate module SHA-256 is
`9f333b33ccf99624491653442ee0c9750b6784658f474bd1f340c36e4162e3bf`.
It is also recorded in `candidate.sha256` and `coherence.json`. Both scopes independently fetch and verify the actual HTTP
module and region-map hashes before Chrome launches. The matching map SHA is
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
A final locked canonical build reproduces the served candidate and map exactly.

Scope2 adds only a quiet run-local sink for existing native `log_i32`
diagnostics, after the actual scope1 failure. It enables no tracing, changes
no import result and records only three values in this original:
`ca16a9f1`, `0003014a`, `00730163`. At those synchronous emissions, the owning
CPU exports module3, ordinal330 and EIP00730147. The committed original-system
export-name map identifies GDI.330 as ENUMFONTFAMILIES. The worker's subsequent
trap log names the same block. `next-blocker.json` retains the raw sequence.
The worker log calls it thread1 while the native current-thread-id diagnostic
says2; both raw identities are preserved without claiming they are equal.

The old generated installer's segment63 block0147 contains the far call at
015e returning0163, consistent with the fresh native return address. No new
post-failure endpoint read, diagnostic rerun or guessed success was used for
this second scope. There is no real Windows reference or Wine run.

## Validation, original media and closure

The final public regression is baseline FAIL / fixed PASS. Related NE context,
public SetMenu and shared-output menu controls pass (the last covers 80 queries
and 138 calls, with allocation cleanup). The test is discovered in the unit
tier. Both candidate and final `flock /tmp/wine-build.lock bash tools/build.sh`
pass; the final build is byte-identical to the original postfix module/map.
Fixture iterations remain in the evidence: an uninitialized final canary,
an overly strict missing-item output assertion, added checks exceeding the
initial code segment bound, and an incorrect ES-store opcode were corrected.
Those failures are not attributed to the emulator or counted as passing tests.

`coherence.json` verifies all162 WAT inputs against pinned Git plus only the
owned adapter, and all360 served JS asset records against Git (plus the named
scope2 diagnostic prepend). Foreign host96-line/FPU/uop/allocator and other
shared-tree WIP were excluded and never adopted. Git plus the owned binary
patch and new-test patch recover the source; no source-tree snapshot exists.

The retained MOTORACE.rar SHA-256 is
`1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
Run-local `stage.cjs`, derived from 8424, recovers all sixteen original members;
all match 8424's lengths/hashes and are reverified after both scopes.
`SETUP.PKG` is unchanged. Disposable staging is recoverable from that retained
RAR and the verified member manifest. No direct payload launch, installation,
shortcut or registry seed, space/read-count constant or guest patch was used.
Protected donors, frozen actions and recovery maps remain untouched.

Both original scopes used visible `/opt/google/chrome/chrome`, normal Auto
threading, default clocks/quality and512MB guests under weighted locks.
Admission requires2.5GB available RAM; the running disk floor is1.55GB.
Both close with native exit0/no leaks, all tracked and supervisor PIDs absent,
Chrome exit0/both EOFs, profile removal, guest retirement and memory release.
`forced=true` records cleanup, not normal guest Quit. See `closure-proof.json`.
No external box was created: box ID/state/expiry/stopReceipt are all null.

The perf-suite entry is honest preparation: zero runnable recipes, no gameplay
snapshot/WARP, no timing claim. Follow-up must implement GDI.330's real callback
contract and test it before a newly authorized original installer scope.
