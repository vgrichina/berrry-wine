# Diablo / Caesar III native CLI fixture startup, 2026-12-21

Status: **CLI/source-reader repair tested for publication; current results below.** Evidence:
`scratch/runs/P2-diablo-caesar-native-cli-fixture-20261221/`.

This is Windows 98 emulator guest-input/lifecycle compatibility work for
Diablo Shareware and Caesar III. No original game runs here, and no real
user input is captured. The earlier failed original Diablo endpoint and
both earlier authored-control scopes remain closed failures.

The first startup cause is in the authored PE, not the emulator. The fixture
imports kernel32, user32 and gdi32, but `makePe` historically declares an
import directory of 40 bytes. Its third live descriptor starts at RVA
0x1828 and ends at 0x183c, beyond the declared directory ending at 0x1828.
`pe_import_preflight` correctly rejects that live descriptor; this explains
the retained `load_pe -5` before the observation window. The loader permits
a terminator immediately beyond a plausible directory size, so the decisive
fault is the third **live** descriptor, not just the missing terminator.

The fixture now declares 80 bytes for its three descriptors and terminator.
The change is local to `test/test-perf-production-cli-quit.cjs`; the shared
fixture helper, PE loader, WAT and production observer are untouched.
The same file exposes its fixture builder without starting a guest when
required, so a discoverable unit test inspects the exact bytes used by the
native controls. It parses section-backed RVAs, descriptors, DLL/name
strings, lookup/IAT slots and actual call operands, including the native
ExitProcess variant. It fails on the original bytes and passes the repaired
fixture; restoring the 40-byte size fails its negative control.

The earlier desktop failure also exposed a launcher path risk: its inherited
evidence TMPDIR produced an overlong Unix socket path. The retained probes
reported 110/119-byte paths, but their generic socket operations returned no
error, so those probes alone do not prove the ECONNECTION cause. The fixture now owns
a short private disk-backed `/tmp` root on POSIX and passes it as TMPDIR to
the CLI and independent record child. The unit test covers a long inherited
TMPDIR, and an isolated launcher mutation reproduces the overlong path.
No desktop production code is changed. Explicit `--wasm=PATH` and
`--commit=SHA` options on the authored test let validation select the
canonical published module and its source base without replacing shared
build output. The exact caller under test remains an explicit unpublished
candidate, represented by its actual blob identity rather than an old Git
identity. Other emulator/runtime/compiler files retain published authority.

The original native assertion body is byte-identical. All eight cases,
full512 memory, endpoint/crossing/input equality, original and independent
record closures, normalExit semantics, child status, negative guards,
observation window and timeout/batch bounds are unchanged. The prior
17-case caller regression remains read-only and passes. The new `.js` test
is discovered in the unit tier; syntax and own diff checks pass.

Initial strict pull is blocked by the held modifications to
`src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat`. No stage, commit,
push, ref/index bypass, stash or reset occurs. Local main is
`03e4ad3b43da8e9f7476da71b10b86ed13097193`, fetched origin is
`c54390e0d0d15c5f6aa3d2646962dda95d567306`. Native controls, if admitted,
use published compiler/runtime sources and an explicitly pinned exact
unpublished caller under test, with honest source scope. A shared dirty
full build cannot establish current-main game acceptance.

Heavy admission was 03:34:35Z, after Dune's actual 03:33:17Z release and the
coordinator's 03:33:56Z cleanup handoff. Fresh resource checks passed; all
three locks remained held through the finite validation scope. The ordinary
Node 24 full locked build passed at 03:35:10Z, with all 15 announced frozen
file hashes unchanged. This is shared-tree build coverage only.

A separate canonical compile through the exact fetched source manifest
passed at 03:35:21Z. Its module is
`53ea1ffbeb334162c4b9f62775b790534afdbd9a6e39acec06893cd47b8e3b4d`;
the shared dirty build module is never used for native guest controls.
The immutable runtime reader permits only the explicitly pinned existing
caller candidate, plus the separately declared source-reader infrastructure
candidate; the registry and other emulator/runtime/compiler files are
published Git bytes. pngjs is the exact published-lock artifact. Audit
verification checks all 26,906 runtime and 190 compiler records.

The fresh native RED restored only the original authored PE's 40-byte size.
It reproduced `load_pe -5` before the window and exited 1 without a signal
or reported leak. That process is closed. With the repaired PE, the actual
production test passed all eight unchanged cases at 03:39:38Z: positive,
guest, post-window, missing, input, signal, held and bound. Positive cases
exercise the actual original and independent record. Their full512
endpoints, crossings and input coverage match; scheduled Quit retains null
guest exit code, false normalExit, batch 3 acknowledgment, null signal and
released input. Real guest ExitProcess retains code 0 and true normalExit.
The existing absent-engine sentinel is reached as expected; this is not
native replay performance or a perf-suite entry.

Final strict pull again exits 2 on held 07d/07e. No stage, commit or push
occurs. The earlier failed original/game and authored scopes remain failures;
no fresh original-game acceptance is claimed. The exact test/caller/runner
and protected held-file preservation checks pass.

All eight finite native receipts report `leaked:false`. Independent cleanup
finds all 1,149 distinct tracked/receiver PIDs absent, removed private /tmp
roots and all four build/emulator locks free. Selected exact closures,
observations and record data are retained with recovery recipes; the RED's
historical passive-copy label collision is explicitly documented there.
The absolute task deadline includes queue time and is
2026-12-21T04:50:33.450Z. No benchmark box is created: box ID/state/expiry/stop
receipt are null. The maintained evidence checker and final source/patch
manifest are retained with `result.json` written last.

## 2026-12-22 publication follow-up

Synchronization is repaired; source-only checks were repeated at current main
`8327172ed` with the existing owned candidates on Node 24.18.1. The authored PE
import/call-slot/ExitProcess/undersized-directory checks and short socket-root
check pass, as do the 17 actual caller-body cases and both source-reader suites.
Evidence: `scratch/runs/P0-host-ready-20261222/`.

Free disk is 8,570,105,856 bytes, below the unchanged 8 GiB guard. No native
scope, canonical compile or full locked build was admitted. Earlier eight-case
native results remain historical; they are not current-main native coverage.
The existing assertion body and fixture candidate remain unchanged. No stage,
commit or push occurs; this group remains uncommitted pending the required
native checks and full build. No box is created and no old endpoint is reused.


## 2026-12-22 actual publication gate

Evidence: `scratch/runs/P0-host-tests-publish-20261222/`. The latest owner floor
is 8,000,000,000 bytes, superseding the earlier task's 8 GiB guard. Node 24.18.1
passes the normal full locked shared-tree build under all three emulator locks
and finite supervised disk monitoring. Five actual caller/fixture/CUE/source-reader
suites pass, including source-owned data/mixed/audio remount and Worker controls.
A separate canonical compile uses published `8327172ed` compiler/WAT sources
with exact owned host/test candidates declared separately. Held WIP supplies
no native acceptance. Root's subsequent corpus publication is `626edec72`.

The actual native control stops in its first `positive` case:
`test/test-perf-production-cli-quit.cjs:59` rejects `spawnSync ... ETIMEDOUT`
from the unchanged 60,000 ms subprocess bound. Original/record scalar closures
contain batch-3 acknowledgments, released inputs and null signals; the record
child reports code 0 and joined streams. These partial observations do not
override the failed assertion or prove all eight cases. No timing cause or
emulator defect is inferred. The scope closes with exit 1, null signal,
`leaked:false`, and no disk trigger. It is not retried.

The remaining CLI cases, MDK2 residency/active-reader destroy/helper-startup
failure suites and maintained renderer checks are **NOT RUN in this task**.
Historical passes remain historical. No host files are staged, committed or
pushed after this actual failed publication gate. Existing code/tests and
held14 hashes stay unchanged; only the four owned follow-up notes change.
No stale endpoint, original game, performance claim, public deployment or box
is involved. Ownership is released; all box fields remain null.

## 2026-12-22 first-positive timeout repair

Evidence: `scratch/runs/P0-diablo-caesar-cli-timeout-20261222/`. The preceding
`P0-host-tests-publish-20261222` first-positive ETIMEDOUT remains a failed
scope. Its endpoints were never reused. This follow-up uses fresh authored
PE/input/lifecycle fixtures inside the Windows 98 emulator, with no original
game run or real-system input monitoring.

A fresh diagnostic retained stdout, stderr, per-process phase transitions and
Git-read costs before private-root cleanup. Both runs completed batch-3 Quit;
the independent record exited 0 with joined streams. The original reached the
expected absent-native-engine sentinel at about 51 seconds. Repeated source
attestation spawned 2,605 Git commands costing 14,215 ms in the original and
1,748 costing 19,465 ms in the record: 33.68 seconds spent synchronously
forking Git. Thus the original+record deadline was consumed by the immutable
source reader's per-read subprocess overhead, rather than a guest waiting for
Quit. The earlier failure's discarded output cannot supply a historical
phase timestamp; its failed assertion is not relabeled as passing.

The reader now accepts a fresh disk buffer only when its byte count, SHA-256
and Git blob OID all match the declared immutable entry. Dirty, absent or
mismatched paths still use the Git object and all existing hash checks.
No source-byte cache, source-authority relaxation, WAT/compiler change or
observation change is introduced. A regression requires repeated matching
CJS/sync/callback/promise reads to issue zero Git blob subprocesses; dirty and
missing paths must fall back, while wrong object/hash identities still fail.
Restoring the per-read Git behavior in memory fails that regression. Existing
registry, lock/SRI, helper, Worker and mutation controls pass.

The maintained native test now preserves stdout, stderr, spawn status and
selected partial closures before cleanup, on failure or with
`--evidence-dir=PATH`. Its unit regression proves those files survive removal
of the private fixture root. All eight maintained native cases pass at the
unchanged 60,000 ms bound: positive, guest, post-window, missing, input, signal,
held and bound. Positive took 17,714 ms, guest 22,165 ms and post-window
25,882 ms. Full512 endpoints, crossing/input equality, original/record/child
closures, guest exit semantics and every negative assertion remain intact.
The 17 actual caller-body cases and fixture/source-reader suites pass too.

Native acceptance uses published main `81d97353c` runtime/compiler authority
plus exact owned CLI/source-reader candidates. The prior canonical module
`e7a40f19847154d498d3b90bb15c37b0453c61db1bb173af18b67561d9a90400`
is reused only after all 188 audited published compiler-input reads match
current main by Git OID. Shared dirty WAT supplies no native acceptance.
The CLI candidate excludes the pending CUE caller hunk; that exact hunk is
retained and restored after CLI publication for the independent root-owned
Dune integration. No Dune library, renderer, held14 or CopyRecord work is
adopted. The ordinary full locked build and strict publication receipts are
recorded in this run's final result. No original-game/performance acceptance,
public deployment or benchmark box is claimed; all box fields are null.
