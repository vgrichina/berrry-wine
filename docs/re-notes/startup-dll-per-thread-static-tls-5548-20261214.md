# Startup DLL per-thread static TLS data — 5548

This change implements the authored Windows 98 guest DLL TLS data/thread memory ABI. It concerns emulator compatibility, with no real-system interception, original game, browser, Wine or Windows reference run.

## Observed gap and scope

The identical independently authored `TLS5548.EXE` + startup-imported `RED.dll` passes its primary-thread TLS reads and mutation on the pre-change module, then fails `missing-DLL-block-1` in its public `CreateThread` child. The DLL export reads its own relocated `AddressOfIndex` and `FS:[0x2c]`; this is a normal patched PE import, not a substituted host export. Baseline/fixed input SHA-256 equality is retained in the run.

[Microsoft PE/COFF TLS directory documentation](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#the-tls-directory) specifies template start/end, index address and zero-fill size. Microsoft's historical [KB 118816](https://ftp.zx.net.nz/pub/Patches/ftp.microsoft.com/MISC/KB/en-us/118/816.HTM) distinguishes implicit DLL loading from `LoadLibrary` on Windows 95/98: successful dynamic loading does not establish valid implicit TLS. These are specification/scope references, not measured Windows parity.

Qualification covers initial-process-load DLLs, before guest threads start, with data-only TLS and the existing zero Characteristics convention. Nonempty DLL TLS callback arrays, nonzero Characteristics and sparse DLL images are explicitly rejected by startup recipe sealing. This does not implement dynamic DLL TLS for existing threads, DLL TLS callback execution, cross-DLL callback ordering/process detach, arbitrary TLS hot-unload or sparse-tail support. A dynamically loaded static-TLS DLL has no qualified startup recipe; a later fresh-thread clone fails rather than claiming support.

## Implementation

`DLL_STATIC_TLS_TABLE` retains its existing slot/data ownership fields. Its two reserved fields hold the initial relocated directory and then the sealed immutable recipe pointer plus actual module generation. Each recipe contains generation, assigned slot, raw length, zero length and copied template bytes. Startup import loading seals all recipes before any DLL initializer can mutate its primary copy.

The existing `thread_clone_exe_tls` initialization export now also clones every loaded startup DLL. It validates generation, LIVE state, EXE-root ownership and the recipe's slot against the existing table, temporarily pins the existing lifecycle record, allocates private writable blocks outside the loader lock, revalidates generation and publishes only the new instance's vector entries. Partial failure rolls back only that instance's EXE/DLL allocations. Empty indexed data obtains a real distinct block; failed initial allocation does not publish `AddressOfIndex` prematurely.

A per-instance guest-heap linked list records owned allocations. The existing normal thread completion path frees these after normal notifications, including EXE TLS detach callbacks; the no-EXE-TLS cooperative path now enters that same completion path when it owns DLL blocks. Module slots, primary blocks, immutable recipes and sibling allocations survive child retirement. Module recipe release follows the existing generation/token retirement fence. No allocator, retired arena, guest Worker protocol or process-global TID registry was added.

EXE replacement while sealed startup DLLs remain rooted returns checked `load_pe` failure `-11` before heap, process epoch or image mutation. Replacement is unsupported in this combination; retaining an old module recipe across a new image would be incorrect. Existing main-EXE-only replacement behavior is unchanged.

Recipes, vectors and allocation nodes are guest memory, and the ownership head is an ordinary mutable WASM global. Existing snapshot memory/globals and ThreadManager/DLL operation parts restore them; there is no new refusal, namespace, function serialization or restore-time cloning/notification replay.

## Authored verification

Tracked fixtures and tests:

- `test/helpers/startup-dll-tls-5548.cjs`: independent EXE and one/two real PE DLL generators, normal imports, DLL index-relative export, public thread creation/wait/exit/return and later creation. Primary TID 1 and initial child TIDs 2..16 are asserted; single-child rounds assert actual public TID 2 reuse.
- `test/test-startup-dll-tls-5548.cjs`: five original/fresh-instance snapshot pairs at pre-thread, live fifteen-thread and normal-retired boundaries. Covers EXE without TLS + one DLL, EXE TLS + two DLLs, and unchanged EXE-only behavior. Verifies exact recipe/table/vector/node bytes and ownership before resume, then identical public export results, completed ownership and execution suffix. Checks byte-for-byte templates, zero-fill, source/index/allocation guards, distinct module/primary/sibling blocks, mutations and dynamic `TlsAlloc` separation. EXE attach callbacks call ordinary DLL exports before ThreadProc; detach callbacks still see private modified data.
- Controls reject stale row/module/recipe generations, mismatched slot owner, stale sealing, unsafe image replacement and actual 80-slot exhaustion; zero-only, raw-only and empty indexed data pass. Unsupported callback/Characteristics combinations fail explicitly.
- `test/test-startup-dll-tls-native-5548.cjs` and passive Worker observer: both one-DLL/no-EXE-TLS and two-DLL/EXE-TLS cases pass with serial and parallel real Workers. Final run observes 64 constructor-labelled guest Worker exits and resolved terminate/join promises, actual parent EOF and closed native process scopes.

Exact source reversion and seven causal mutants are killed: missing clone, aliased primary block, wrong slot, omitted zero-fill, early free, stale generation acceptance and removed replacement fence. Each mutant compiles from pinned inputs without editing the shared source tree and fails a guest/ownership assertion, not compilation or linking.

Existing 5516 main-EXE thread TLS, 5452 process attach, 5476 data, 5504 cooperative callback snapshot, shared TLS Workers, PE imports/relocations/section/header bounds, snapshot codec/refusal, DLL lifecycle/import graph, native primary LoadPE/state, native 5516/5452/5476, native primary and native primary snapshots pass. `test/test-tls-lifetime.js` cannot run: missing ignored `test/binaries/dlls/shfolder.dll`; that coverage is unqualified, not a regression finding. No game binary was fetched.

Final Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`, `tools/check-load-pe-callers.js` and own-path whitespace checks pass. The canonical module matches the pinned tested module; the shared tree includes unrelated work, so this is not a clean-module or CI claim.

Evidence: `scratch/runs/startup-dll-per-thread-static-tls-20261214T5548/` (ignored). It retains initial fixture/setup failures, admission misses and the earlier no-EXE-TLS retirement failure, plus final passing reruns, causal controls, exact Git/binary recovery diffs, compiler input facts, resource samples and native closure receipts. Publication and final artifact inventory are recorded in `result.json`, written last. No remote box was created.
