# Rival CRT pointer exports — 2026-12-19

Completion evidence: `scratch/runs/rival-crt-exports-finish-9624-20261219/`.
Initial source-only handoff: `scratch/runs/rival-crt-pointer-exports-9600-20261219/`.
Predecessor and original publisher/manifest/README/licence/VFS recovery recipe:
[CRT allocation 9584](rival-crt-allocation-9584-20261219.md).
Guest API and file inspection serves Windows 98 emulator compatibility.

## Functional export and ABI repair

Append-only rows 5048/5049 expose `_encode_pointer` and `_decode_pointer`,
each with one argument and cdecl convention. Both existing generators ran;
their code is unchanged. Two CRT adapters in `09a-handlers2-runtime.wat`
delegate to the existing `handle_EncodePointer` / `handle_DecodePointer`
unchanged. They adjust only ESP by subtracting four after the stdcall
handler returns, leaving the argument for the CRT caller. No encoding
mechanism was changed or analyzed, and unknown exports remain fail-fast.

Microsoft's [cdecl ABI](https://learn.microsoft.com/en-us/cpp/cpp/cdecl?view=msvc-140)
specifies caller argument cleanup; its
[stdcall ABI](https://learn.microsoft.com/en-us/cpp/cpp/stdcall?view=vs-2019)
specifies callee cleanup. The current
[internal CRT catalog](https://learn.microsoft.com/en-us/cpp/c-runtime-library/internal-crt-globals-and-functions?view=msvc-170)
explains that internal exported CRT functions can vary by version; it does
not independently document these historical MSVCR80 names. The requested
historical export mapping is tested as an opaque interoperability contract.

## Evidence and limits

`test/test-crt-pointer-exports.js` authors PE imports from MSVCR80 and
KERNEL32 and executes real x86 IAT calls through the production loader.
The recorded published module `94478f19...` fails at `_encode_pointer`
both for the ordinary caller and for a real DLL initializer. This module
identity is the measured baseline, not a claim about a later canonical build.

A source compile from Git `69e4eb8c1973b1c46e23914498807aed363c1cb2`
with only this task's four source files overlaid passes 24 resolved calls
and real DLL initialization. It covers NULL, -1, an ordinary sentinel and
an allocated pointer; CRT round trips; both cross-API directions; existing
Win32 neighbors; EBX/EBP/ESI/EDI; stack guards; and ESP both before and after
caller cleanup. The raw in-memory module SHA-256 is
`39c8698265d3de73be54f048f1ff521a9460b1a3bdba28ed13b6dcae4dcfe306`.
The test is named for unit-tier discovery and does not read scratch evidence.

During the initial 9600 source work actual free disk fell to 1,499,095,040 bytes, below the
required 1,500,000,000-byte floor. Peer 9592 independently reported the same
floor breach. Work stopped without cleanup, guard retry, resource queue,
canonical build, original Rival execution, staging, commit or publication.
At that handoff, the locked full build, compatibility-module run, existing
pointer regression and original continuation were incomplete and the changes
remained WIP. Task 9624 completed them as recorded below; the initial stop is
retained as historical evidence.

Peer 9592's build/Git/emulator ownership and all foreign WIP were preserved.
No worker, external box, module copy, download, guest patch, Wine oracle or
deployment was used. Box ID/state/expiry/stop receipt are all null.

## Completion 9624 — 2026-12-19

Adopted only the six released paths. Peer 9616 retained exclusive canonical
build/Git/original ownership until its strict publication of
`251c6b8144e2a12e749356681c3beed829cad1cd` and explicit board handoff.
The final build uses that current published base plus only these four source
changes, with all foreign WIP excluded through Git-pinned reads and preserved
in place. No peer WIP was adopted. The existing runtime fragment is a
byte-identical suffix after the two added adapters; neither existing pointer
handler was edited. Both generators ran, both rows are append-only, and the
new standalone regression is discovered in the unit tier.

The regression now also checks the actual caller argument remains intact.
Both built modules pass all 24 public PE calls and a real DLL initializer,
including results, caller argument preservation, ESP before and after cdecl
cleanup, stack guards and nonvolatile registers. Existing pointer API tests
pass on both modules. The existing CRT `_malloc_crt` public PE/DLL initializer,
realloc and heap-handle neighbor tests pass. Seven focused suites pass in all.

The required complete `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Documented `WINE_SKIP_COMBINED_WAT=1` suppresses only the optional text output;
all build gates and both compiles run unchanged. All 163 compiler inputs match
the pinned Git/owned-source view. Final normal module SHA-256:
`73911deb43e8e0bcf79b71bca6e6eaac34d57b177bce16f3a689d3cfc750f4cd`;
compatibility:
`4b5e75cdabde2f010dacec554f5313afb4738a16c20f13b1f928ab1d490ae131`.
The exact current published baseline is recompiled in memory and matches peer
9616's recorded `8c1fc1f0...` module. It fails on the ordinary public
`_encode_pointer` import, establishing causal RED against the tested candidate.
The earlier real-initializer RED remains retained at 9600. Binary difference
counts/hashes and source patches are retained without copying a module.

A fresh unchanged original Rival installer runs in place with ordinary default
Welcome, licence, component, directory and Start Menu choices. It reaches
Installing, calls both repaired CRT exports, and **Games.dll's initializer at
`0xa8d670` returns EAX=1**. The next genuine blocker is **InitializeSListHead**
at EIP `0xb4c425`, during a later initializer (module `0xa95000`, entry
`0xb4bcb2`). The later DLL's name was not independently established. No further
API repair or guest change was attempted. Installation and gameplay remain
incomplete; this is a demonstrated advance past the original CRT blocker.

Save-VFS and registry export were armed before launch, reusing the 9584/9560
paths in place. The fatal initializer exception still prevents a proved final
export: all earlier 60 VFS files and the registry remain byte- and mtime-identical
to the previous baseline generation. They are not final installation state.
The scope closes with native exit 1, both output EOFs, no tracked leak, no disk
guard trigger, and tracked child, receiver and original watcher PIDs absent.
The controller stops without contacting the closed endpoint. Bounds are
20,000,000 batches/600 seconds and native 610/630 seconds; the 512 MiB CLI
takes one emulator-slot flock and holds the canonical build read lock.

The complete build/original-output/Git peak reserve is checked above the
1,500,000,000-byte floor. Sampled build and original minima are respectively
1,524,068,352 and 1,523,740,672 bytes. Tiny logs, sequential atomic build
outputs and existing export paths avoid source/module/media copies. No cleanup,
resource queue, filesystem settings, download, worker, guest patch, Wine oracle,
external box or deployment was used. Box ID/state/expiry/stop receipt are null.
Publication uses explicit owned paths and strict normal pull/push on main;
its exact commit and receipt are in `publication.json`. Run metadata is written
last after final verification, Telegram delivery and ownership release.
