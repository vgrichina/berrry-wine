# Main EXE per-thread TLS: bounded blocker (5496)

No production change was made. New-thread main EXE static TLS and thread notifications remain unsupported. The authored public `CreateThread` regression is retained; the requested whole lifecycle repair stops at an unproven broader callback/snapshot prerequisite.

This is Windows guest emulator compatibility work on authored PE data and guest thread callback lifetime. It involves no real-system interception, original game, browser session, Wine or Windows reference run. Historical Windows 98 behavior is unmeasured.

## Contract and scope

The current Microsoft [PE/COFF TLS directory and callback contract](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#the-tls-directory) calls for per-thread template copies, zero fill, a published TLS index and ordered callbacks with module, reason and reserved-zero arguments. [CreateThread](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createthread) specifies suspended admission, implicit ExitThread on a normal DWORD return, signaling at termination and serialized initialization/teardown. [DllMain notifications](https://learn.microsoft.com/en-us/windows/win32/dlls/dllmain) describe notifications in the owning new/exiting thread. These current contracts guide an emulator implementation; they are not a measured Win98 oracle.

The local predecessor is [5476](pe-tls-data-before-callback-5476-20261214.md), commit `294dfd9ac72e8f4334f10f662644a48771c7e781`, following [5452](pe-tls-process-attach-5452-20261214.md). It was publication-blocked by foreign `lib/host-imports.js` WIP. This task does not claim a clean published base. Its pinned physical module is `a64ae42627dd6c9ccbc0771cc644c861bb97c04419838f63e10b8f8c426b6041`; the Node 24 locked full build reproduced that exact module. Evidence is `scratch/runs/main-exe-per-thread-tls-20261214T5496/`, with 160 compiler-input hashes and Git plus binary dirty patch.

## Authored public RED

`test/helpers/pe-tls-threads-5496.cjs` emits a complete PE32 using public imports. Primary TID 1 checks its initial 13-byte template and 7-byte zero tail, changes its private TLS byte, creates fifteen suspended threads, checks public returned TIDs 2..16, and resumes them. Each child reads the published index through its actual `FS:[0x2c]` vector. Both static-only and callback-bearing images report `5496:FAIL:missing-child-block` to the primary through guest memory, then use normal `ExitThread` completion. The primary reports the exact child assertion after a public single-object join. The process exits 254. Both native scopes close with both output EOFs and no reported leaks.

Reproduce the known RED with Node 24 and an externally acquired emulator slot:

```sh
node test/test-pe-tls-threads-5496.cjs --baseline-red
```

Without `--baseline-red`, the fixture asserts the desired support and fails on this module. The fixture retains desired checks for child template/zero bytes, private writes, actual TIDs, callback arguments and Sleep, initializer-before-entry, detach-before-signaled-completion, distinct block identities, and high DWORD return/ExitThread codes. Those later checks are **not qualified**: execution stops at missing child blocks. Repeated incarnation/alias reuse, later creation and new-thread snapshot round trips were not implemented or qualified. No causal production reversion or block/order/zero/completion mutant is claimed because no production repair exists.

The initial attempt used `ExitProcess` from a child to report failure. The Worker path did not publish that as the intended process failure, and the parent instead observed a DWORD mismatch. That initial run is retained under `baseline-red/` and is disqualified as a precise TLS RED. `baseline-red-checked/` uses explicit child `ExitThread` and is the qualified reproduction. Two earlier nonblocking slot probes launched no runtime.

## Proven continuation prerequisite

`lib/thread-manager.js` allocates an empty vector for each child, but neither cooperative nor native setup clones the main EXE static block. `_workerPeMeta` carries the next index, not a hermetic EXE TLS template/callback descriptor. The main loader's validated directory and emitted initial process-attach continuation do not establish later thread lifecycle metadata.

Simply adding main EXE callbacks to the existing thread notification path is not a qualified solution. `beginDllThreadNotification` in `lib/dll-loader.js` closes over its cursor, active generator, saved guest frame, gate and pins. The cooperative record holds only callable `cancel` and `advance` methods in `_dllAttachOperation`. The existing thread snapshot graph includes this object; its skip rule excludes functions only at the manager root. Cooperative `snapshotSettle` does not advance or reconstruct a notification operation, and quiescence does not reject it.

The retained read-only `probe-callback-snapshot.cjs` runs the existing interpreted `test-browser-dll-gate-admission.js` sleeping-callback fixture. Its host methods execute in a Node VM; no browser is launched. The actual ordinary cooperative scheduler parks a guest callback after Sleep(80), before thread entry, at public TID 2 with handle `0xe1000`. At that boundary, current production `registerSnapshot`/quiescence returns null, but the exact production threads-part save fails:

```text
snapshot codec: function at $.threads<921600>._dllAttachOperation.cancel
```

The diagnostic preserves EIP/ESP/EAX/yield and lets the existing fixture finish normally. This is a concrete failure to encode the existing supported hermetic callback state, not a new refusal. It does not prove that every possible alternative TLS implementation is impossible. It establishes that reusing this continuation requires a proven restorable representation, including saved parent state, nested/yield behavior, gate ownership and completion ordering. A separate raw bootstrap would also need to prove those lifetime and serialization requirements. That broader prerequisite was not rewritten or assumed here. Publishing only cloning while claiming the requested callback/snapshot lifecycle would be misleading, so this bounded task stops with the RED intact.

The first diagnostic polled `get_sleep_yielded` after the scheduler had consumed it and found no observation. It is disqualified; the finite successful scope observes the scheduler's retained `sleepCount`. The first diagnostic was a direct in-process Node test (no child or Worker transport); the successful diagnostic uses `native-supervise.cjs` with fixed bounds. No failed endpoint was contacted again.

## Validation and limits

The evidence/result records focused 5452/5476 loader/native, native primary and legacy snapshot regressions separately from the unsupported new-thread feature. The Node 24 locked full build and checked-load caller gate pass. No production function, allocator, retirement path, callback handler, snapshot refusal, frozen review or foreign WIP was edited. No new metadata was installed, no callback was simulated by a host function, and no partial TLS support is claimed.

Publication and exact test counts are recorded in the sealed result. The known foreign publication boundary must be preserved; no stash, reset, alternate publication or foreign conflict resolution is authorized. All frozen work, including waitMultiple/resources/GetProcAddress/ExtTextOut/retired arenas/presenter and their physical review companions, remains untouched.

No remote box was created: box ID/state/expiry/create/delete/stop receipt are all null. Runtime evidence includes finite supervisor receipts and actual waits; process discovery is sampled and does not provide complete per-Worker PID/start-token custody. No Windows parity, browser lineage, CI or performance claim is made.
