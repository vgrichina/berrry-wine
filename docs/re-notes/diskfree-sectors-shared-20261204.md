# GetDiskFreeSpaceA/W DWORD shared-output coverage: prerequisite unavailable

Run: `20261204-refill-1235-diskfree-sectors-shared`.

This task concerns Windows 98 emulator game/API compatibility through an
authored guest fixture. No real capacity oracle, Wine reference, game media,
browser route or real-user input capture was used.

The equivalence inspection found:

- `test/test-disk-free-space-shared-output.js` exercises A with four separate
  actual HEAP_SHARED allocations and linear controls, allocation guards,
  stdcall/nonvolatile checks and cleanup. It does not exercise W.
- `test/test-diskfreeex-shared-output.js` exercises ExA/ExW with three guarded
  64-bit outputs, full stack guards and an unrelated shared allocation. Its
  authored seven-block read-only CD avoids host capacity queries.
- `test/test-vfs-volume-capacity.cjs`, `test/test-iso-mount.js` and
  `test/test-file-information-boundaries.js` cover geometry, path validation
  and sparse boundaries; they do not supply the requested W public-x86
  four-allocated-DWORD fixture with complete ABI and inactive-buffer guards.

The existing A and Ex shared-output tests were scheduled first, sequentially
under one available global emulator-slot lock, using an existing retained
module rather than copying it. The finite native supervisor stopped that
scope on its first disk sample: 6,364,372,992 bytes available on `/home`, below
the required 6,442,450,944-byte floor. Both original-test outcomes are UNKNOWN:
there was no test output or completed test result. The terminal receipt
records SIGTERM and `leaked: false` for tracked process identities. The scope
was not retried. Later free-space recovery does not establish floor compliance.

Per the task's unavailable-prerequisite stop condition, no new fixture was
authored, no runtime defect was established, and no production ownership was
claimed or source changed. The mandatory locked build was not attempted;
there is no build or code-validation claim. Only this independent limitation
note is published. Foreign work remains untouched.

The prospective narrow fixture would use one seven-block authored virtual CD:
one sector per cluster, 2048 bytes per sector, zero free clusters and seven
total clusters, independently justified by that virtual-volume contract.
No opaque capacity value would become a literal oracle. This is a coverage
plan, not executed evidence or a claim that W works.

Evidence retains the finite scope receipt, empty original-test log, exact Git
identity, relevant source/test diffs and hashes, the retained module reference
and hash, and this note's reverse-checked new-file patch. No module was copied,
no box was created, and no deployment occurred. Box ID/state/expiry/create/stop
receipt fields are null in the final run metadata.
