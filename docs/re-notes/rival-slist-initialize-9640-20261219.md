# Rival Ball InitializeSListHead — 2026-12-19

Evidence: `scratch/runs/rival-slist-initialize-9640-20261219/`.
Previous original route and publisher/VFS recovery recipe:
[CRT pointer exports](rival-crt-pointer-exports-9600-20261219.md).
All guest memory operations implement Windows API semantics for emulator
compatibility. No Wine reference, guest patch, download or module copy is used.

## Contract and narrow repair

Microsoft's [API documentation](https://learn.microsoft.com/en-us/windows/win32/api/interlockedapi/nf-interlockedapi-initializeslisthead)
specifies one SLIST_HEADER pointer and no return value. The
[SDK declaration](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/interlockedapi.h)
is VOID WINAPI: x86 stdcall removes the return address and one argument.
The [SDK x86 header](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/winnt.h)
unions an eight-byte ULONGLONG with a four-byte SLIST_ENTRY Next and two WORD
metadata fields. Current headers name the final WORD CpuId; historical
headers call it Sequence. Both words and Next are cleared. x86 allocation
alignment is eight bytes; the 16-byte header belongs to 64-bit targets.
Microsoft's [initialization description](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ndis/nf-ndis-ndisinitializeslisthead)
confirms zero-initialization and a NULL first-entry pointer.

Append-only API id 5050 exposes exactly InitializeSListHead, one stdcall
argument. Both existing generators ran. Its runtime handler uses existing
`gs32` guest-memory stores at offsets zero and four and advances ESP by eight.
It preserves the other guest registers, including EAX, since no return value
is specified. There is no fabricated handle, allocation, unknown-export alias
or silently successful fallback. The prior runtime fragment remains an
unchanged suffix. Initialization occurs before shared access; it does not
introduce a competing list operation requiring an atomic read/modify/write.

The runtime has scalar InterlockedIncrement/Decrement/Exchange/ExchangeAdd/
CompareExchange implementations using `interlocked_rmw32`, but no SList
push/pop/flush/depth implementation or API-table row. Thus list-operation
interoperability is not claimed or expanded by this repair.

## Causal regression

`test/test-initialize-slist-head.js` authors a PE importing KERNEL32 and executes
its resolved IAT through real guest x86 calls. It checks nine calls on image
and allocated memory, both valid modulo-16 alignments, nonzero pointer and
metadata reset, repeated and already-empty initialization, every neighboring
byte in a 32-byte region, ESP before and after return, stack guards and all
seven other integer registers. A real relocated DLL initializer calls the
same resolved import using hinst-relative data and IAT addresses. No test
reads scratch evidence.

Pinned published `b739b5fc5831f1644da4677e218fcc7b70dc762d` fails on the
exact missing export for both the ordinary caller and DLL initializer.
The same pinned Git source plus only owned implementation/table outputs passes
all nine calls and DLL initialization. These are source builds, not claims
about a later canonical module. A missing-metadata-store mutation must also
fail the exact-byte assertion. Canonical build, final normal/compatibility
checks, original continuation and publication are recorded below when proved.

## Source-only handoff — 9640

The missing-metadata-store mutation fails the exact-byte assertion. Normal
raw source module SHA-256 is
`3a4b731c39f8f74b97d9d35ed2e5ee3975154108be02049b719fabcc277c5d16`;
compatibility source module SHA-256 is
`cece21f84dbfe1be4b1230ae1417b2273f88ef6731d07318a9415dbd55f30e57`.
Both pass all nine resolved calls and real DLL initialization. The ordinary
and initializer RED runs share exact raw baseline SHA-256
`b97b76e5e33800283b50cd866f76ba97537f6931fcef9a41d87c82c8b801ef47`.
The standalone regression is discovered in the unit tier. Source recovery is
that pinned Git commit plus the retained owned patch, including both new files.
No source tree or module copies are retained.

This change remains **uncommitted WIP**. The required complete locked build,
final built normal/compatibility tests, original Rival continuation and
commit/pull/push were **not performed**. Peer 9632 retained canonical build,
Git and original-run ownership; its module is not this task's candidate.
Actual free disk fell from 1,519,407,104 bytes at initial inspection to about
1,514,782,720 bytes while source checks ran. The conservative complete reserve
is 18,774,371 additional bytes: all 13,636,416 publisher member bytes, the
3,040,803-byte Git index peak and 2 MiB bounded logs/objects margin. That
complete operation no longer fits above the 1,500,000,000-byte floor.
No heavy admission, cleanup, guard retry, resource queue or filesystem change
was attempted. All task writes remained small and above the floor.

The retained publisher installer/41-member manifest/README/licence and earlier
60-file VFS plus registry remain in place. No original run was launched and
no final VFS/registry generation is claimed. The previous observed original
blocker remains InitializeSListHead at EIP `0xb4c425`, module `0xa95000`, entry
`0xb4bcb2`; the authored repair has not yet been proved on the original.
`original.cjs` and `drive.cjs` are unexecuted recovery recipes adapted from
9624, with save-VFS and registry export prearmed before launch, native
610/630-second supervision, 20-million-batch/600-second bounds and flocks.
A future execution must first obtain a fresh canonical handoff, rebase the
pinned source view on actual published main and satisfy its complete reserve.
No worker, external box or deployment was created. Box ID/state/expiry/stop
receipt are all null. Ownership is released with result metadata written last.

## Completed implementation — 9648, 2026-12-19

Evidence: `scratch/runs/rival-slist-finish-9648-20261219/`. Adopted the released
9640 patch byte-for-byte, then tested against published peer commit
`497e968c8d` plus only owned changes. The first required locked build found
an actual omission: the explicit native KERNEL32 image did not export
InitializeSListHead. Added its manifest entry at new ordinal 665 and ran the
existing KERNEL32 image generator. Only its generated loader section changes;
existing ordinals and all other loader code remain unchanged.

The regression now also resolves InitializeSListHead using guest
GetModuleHandleA/GetProcAddress and executes three of its nine calls through
that native export pointer. Omitting the generated export makes that lookup
assertion fail. The prior missing-import and missing-metadata-store causal
checks remain recorded; the metadata mutation was also rerun during adoption.
No additional SList operations or unknown-export fallbacks were introduced.

The complete `flock /tmp/wine-build.lock bash tools/build.sh` passes with
`WINE_SKIP_COMBINED_WAT=1`, which skips only optional combined text. All gates
run. Final built normal module SHA-256:
`dfc03e7c8e5b14c8b5fbb60c3d18cb07c5774034fa2e9e81ea1708b99b2e1e8f`;
compatibility module:
`872fab319121a5957808dcf5d01c5090c6e47c0e1dd44d5e5a3f4e797aa8edec`.
Both pass the nine-call SList/DLL initializer regression, 32-call CRT allocator
suite, 24-call pointer adapter suite, and KERNEL32 import/export identity suite
(named/ordinal imports, stripped import tables, executable stdcall calls and
thunk capacity). The new test is discovered in the unit tier.

Build and Git peaks are assessed sequentially, separately from optional
original execution. The successful build's minimum observed free disk was
1,508,327,424 bytes, above the 1,500,000,000-byte floor. No module copies,
resource cleanup, filesystem settings, workers, external boxes or deployment
were needed. Source recovery is published Git plus the run's owned patch and
binary/source identity receipts; foreign WIP is excluded from tested source
and preserved in the shared tree.

The original Rival installer remains **UNRUN for this repair**. Its unchanged
publisher members alone can export 13,636,416 bytes, plus bounded runtime
outputs; the remaining headroom does not fit the complete original runtime
peak. The final post-publication assessment and commit/pull/push receipt are
in the finish run. The prior 60-file VFS and registry stay untouched. There is
no claim of original progress beyond InitializeSListHead, completed
installation, final VFS/registry export or gameplay. The historical EIP
`0xb4c425` blocker has only an authored causal API repair proved here.
