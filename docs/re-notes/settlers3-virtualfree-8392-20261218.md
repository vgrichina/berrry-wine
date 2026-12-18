# Settlers III VirtualFree validation, 8392

2026-12-18. **Repaired:** VirtualFree now rejects unsupported free operations before inspecting leases or changing memory. The unchanged original demo passes the previous PECRYPT32 deallocation-error boundary, then encounters another loader failure: exceptions at `0x7b321e` followed by recursive guest-handler exceptions at `0x7b2e56` and a premature worker exit. Gameplay, owned action and normal Quit remain unverified. Evidence: `scratch/runs/settlers3-virtualfree-8392-20261218/`.

This is Windows 98 emulator compatibility engineering. The [8368 relative-JMP repair](settlers3-loader-api-8368-20261218.md) remains published and passes the original loader; it was not reworked. Guest disassembly and input establish emulator behavior only. No guest patch, stack fabrication, error suppression, installed-state/configuration seed, Wine reference or downloaded game media was used.

## Generic operation contract

[Microsoft VirtualFree](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualfree) specifies MEM_DECOMMIT (`0x4000`) or MEM_RELEASE (`0x8000`), with zero returned on failure and GetLastError for details. [C6331](https://learn.microsoft.com/en-us/cpp/code-quality/c6331?view=msvc-170) explicitly rejects both operations together; [C6332](https://learn.microsoft.com/en-us/cpp/code-quality/c6332?view=msvc-170) rejects zero. Modern placeholder modifiers are outside this emulator's Win98 support.

`src/09a0-handlers-base.wat` previously initialized success and tested individual flag bits without validating the operation. Unknown flags reported success; mixed flags could decommit and release before returning. The new guard accepts exactly either supported operation. All other values return FALSE, set ERROR_INVALID_PARAMETER (87), and perform the ordinary 16-byte stdcall cleanup before any lease/map/backing work. Error 87 follows invalid-parameter classification and existing emulator conventions; no real-Windows error-code measurement is claimed. Valid mapped-view/lease failures retain their existing error 487. Allocator/shared-heap helpers and foreign source/review WIP were untouched.

## Generated regression and controls

`test/test-virtual-free-operation-validation.js` generates a PE32 with actual KERNEL32 imports and executes public x86 calls. Fourteen invalid flags, each with zero and nonzero sizes, cover 0, 2, unsupported bits, both operations, and unsupported modifiers mixed with operations. Every rejection must preserve all backing bytes, translation, VirtualQuery, page table, allocation/reservation/hole/view metadata and the Win16 arena root. It also checks ABI/register/stack guards, valid decommit, zero-filled recommit, release and preservation of neighboring allocations and successful-call LastError.

Baseline records 117 failed assertions across 28 invalid calls. Fixed records 2,419 assertions with zero failures. The new file is discovered in the normal unit tier and has no retained-run dependency. Ten existing controls pass: mapped views, decommit zero/unmapping, NE stack leases, retired-thread stack ownership, sparse split commit/rollback, cross-instance mappings, forced guest retirement and terminal host stop. The existing reserve-reclaim test fails at compilation on both baseline and fixed because its test helper references the removed `$esp` global; it was left unchanged.

Locked canonical builds pass for baseline and candidate using Node 24.18.1. The first Node 20 baseline build exceeded compiler RSS (449.7 MB versus 407 MB allowed); its log is retained, no budget was raised. Browser/module source is coherently pinned to Git `b8ebc76aae3eacf5580e401e5631d57a09763e3f`, plus only the owned handler change in the module. All 162 compiler input hashes are verified. Fixed module SHA-256: `6d3534d87557183ddfb466462ebf4c91b05ecc90e99811c408303af786ed1b0c`. Matching RegionMap SHA-256: `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`. The actual HTTP module and map were independently fetched and hash-checked before launch; all served modules match. A final current-main integration build is recorded separately without changing the admitted original's pins.

## Original postfix and next concrete blocker

One original scope, of at most two authorized, followed SETUP → DirectX notice OK → Welcome → default destination → original FileConverter → original s3Demo in `/opt/google/chrome/chrome`, with normal Threads/Auto/clocks/quality. All 81 source files (57,854,015 bytes) match the predecessor source-assets manifest.

Actual owning CPU endpoint 5, slot 0 reports call 29 **VirtualFree(0x8420000,0xd600,2) → 0**, return address `0x7b37b8`, ESP advancing by 16. Live caller bytes `0b c0 74 5b` encode OR EAX,EAX / JE `0x7b3817`; the zero result permits the original continuation. Calls 32, 35, 38, 41, 44, 47 and 50 repeat the invalid operation on subsequent allocations, all returning zero. The earlier PECRYPT32 deallocation dialog does not occur in this captured run.

After call 50, a validated owning-CPU exception capture records EIP `0x7b321e`, ESP `0x74ff878`, preceding recorded blocks `0x7b321e` and `0x7b3cf3`. Its 96-byte code span is zero. Subsequent captures enter the original guest handler `0x7b2e56`, also with zero code bytes, and descend the stack repeatedly. The worker reports a premature exit at last block `0x7b2e56`, ESP `0x5c21e00`. These observations identify the next loader boundary; the producer of the zero bytes, precise exception code and exact terminal transfer are not proved. Installer/converter ExitProcess0 and later teardown ExitProcess0 are not game Quit. No fresh scope was spent on an unproved semantic workaround.

## Closure and recovery

The scope ran 20:06:59–20:08:50 UTC: native exit 0/no leaks, Chrome exit 0 with both EOFs, temporary profile removed, all four hosts retired and released memory without forced retirement. Independent checks find no live owned processes. Two emulator locks and the 1,550,000,000-byte disk guard remained active; admission exceeded 2.5 GB available RAM. Native cleanup success does not make the game run successful.

Recover from the existing package `test/binaries/candidates/settlers3-demo/package`, Git and the retained owned patches, run-local preparation scripts and exact modules/maps/facts. No source-tree archive, media copy, installed-state export, WASNAP or WARP was created. Cold donors and maps were untouched.

[Performance preparation](../perf/recipes/settlers3_demo/virtualfree-8392/README.md) remains UNREADY: zero runnable entries, one preparation; no gameplay snapshot/restore proof or benchmark claim. No external box was created: box ID/state/expiry/stop receipt are all null. This bounded worker publishes its repair/evidence, releases ownership and stops.
