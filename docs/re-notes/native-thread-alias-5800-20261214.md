# Native thread alias 5800 — public RED, repair scope blocked

Historical 5800 evidence below remains unchanged. The released helper and test
were adopted and completed by [NativeAliasContext5812](native-alias-context-5812-20261214.md)
under explicit worker-context and typed-close source authorization.

This task implements Windows 98 emulator guest thread APIs. It does not involve
real host input, security work, original games, or a Windows reference run.
No production source was changed.

Microsoft's [DuplicateHandle documentation](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-duplicatehandle)
defines the source as an open valid object handle, permits one process to be
both source and target, lists threads among duplicable objects, and says that
the duplicate names the same object. DUPLICATE_SAME_ACCESS ignores the requested
access argument. A GetCurrentThread pseudo-handle can produce a real reference.
The documentation is an API contract reference, not measured Windows 98 parity.

The new independent MiniPe fixture uses actual native guest TID 2. That thread
obtains A with public DuplicateHandle(GetCurrentThread()), attempts public
DuplicateHandle(A) to obtain B, publishes through a public manual-reset event,
waits for the main thread's release event, and exits with DWORD 12. The main
checks distinct references, active code 259, a zero-time wait, independent close,
closed-source output preservation, normal completion and another real copy C.
Stack sentinels and ESP check DuplicateHandle's public stdcall frame. Six
semantic negative variants are authored. They are **unqualified WIP**: the
positive remains RED, so their discriminating power has not been validated.
The default new test deliberately expects the eventual correct behavior and
fails on current production. Neither new test file was committed.

Evidence is in `scratch/runs/native-thread-alias-20261214T5800/`:

- `baseline-final-serial/` and `baseline-final-parallel/` both complete normally
  with guest FAIL / exit 254. A is 0xe1001 and is a valid TID-2 reference; B stays
  zero. Actual native CPU Worker creation, exit and terminate-promise joins are
  observed; each outer subprocess has actual close and both pipe EOFs.
- `diagnostic-maincopy/` moves only the A-to-B public call to the main caller.
  The manager receives A and returns distinct B=0xe1002, then later C=0xe1003.
  Both copies query the same completed DWORD 12. This is a different diagnostic
  PE, not a same-PE implementation-reversion proof.
- `diagnostic-maincopy-assertions/` repeats that independent diagnostic with
  public assertion identifiers. Its **only** guest failure is assertion 18:
  the second CloseHandle(A) returns success instead of failure. All its other
  guest assertions pass. The earlier diagnostic's expected-GREEN harness
  assertion failed after normal native cleanup; that failure is retained.

The duplication failure is before the requested handler/ThreadManager repair
scope. `test/run.js:makeWorkerImports` creates a context using
`processSharedCtx(ctx)`. `lib/worker-imports.js:PROCESS_SHARED_KEYS` copies
`closeSyncHandle` but omits `duplicateSyncHandle`. The secondary filesystem
closure therefore uses createHostImports' local synchronization fallback,
which does not know ThreadManager's real thread references. Its A-to-B call
never reaches duplicateKernelReference. In contrast, the main caller's
`ctx.duplicateSyncHandle` invokes that existing manager method successfully.
The handler's real-source filesystem dispatch and the manager's alias lookup
are already capable of this real-thread copy when correctly connected.

The independent double-close failure is also outside that narrow scope:
`closeSyncHandle` removes A; on the next close it returns false, and
`lib/filesystem.js:fs_close_handle` falls through to VirtualFileSystem.closeHandle,
which currently returns true for unknown non-file handles. Changing the
manager's alias lookup alone cannot make that fallback reject a closed alias.

A scope question requested permission for the one shared-context duplication
key; no answer had been received when evidence was sealed. The second
filesystem issue also needs explicit scope consideration. No callback rewiring,
private handle insertion, scheduler modification, synthetic TID allocation,
production workaround or foreign-file repair was attempted. The five existing
Win98 oracle families were not edited.

No candidate exists, so there is no claimed native positive, six-control
qualification, exact-own-hunk reversion, post-physical-retirement proof, TID
replacement proof, focused regression completion, CI result, performance
measurement, or Windows execution parity. The passive retirement observation
was false during the diagnostic's in-process queries; process teardown joins
are separate evidence and do not establish that stronger assertion.

The final evidence result records the physical build outcome and all runtime
closures. Production remains unchanged; the three new files remain in the
shared tree as uncommitted WIP. No commit/pull/push was attempted because the
new correctness test is RED. No remote box was created (box ID, state, expiry,
stop receipt and remote watchdog are all null).
