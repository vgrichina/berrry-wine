# Browser child merge: reentrant close review (2026-12-04)

Sufficient maintained coverage for the requested handle-lifetime boundary in
`1afcf9bbdfe3a392f331ee949407d534b5e570ea`; no demonstrated source defect.
Zero production controls, test executions, builds, or guest/browser runs in this
review. Evidence: `scratch/runs/20261204-vfs-child-merge-reentrant-close-review/`.

The assertions were inspected before considering execution:

- `test/test-vfs-browser-child-merge-lifetime.cjs:113-124`: a real SIZE observer
  closes the acquired merge handle, opens an independent peer, then throws
  `false`. The exact exception survives, the acquired owner's refs remain zero,
  and the peer remains open. Test teardown additionally checks every owner has
  zero refs and locks after its own remaining handles close.
- Lines 91-112: real independent-open and duplicate observers lock and throw
  `null`; cleanup closes the merge handle, preserves the peer with refs=1 and
  one lock, and retains lock exclusion until the peer closes.
- Lines 176-187: successful observer duplication counts one completed write;
  only the original closes, while its alias retains refs=1 and its shared lock.
- Lines 125-141: an actual lock conflict counts zero writes, preserves the peer,
  and still performs deletion; a delegated actual two-byte write of the literal
  three-byte child payload `[7,8,9]` leaves `[7,8]` and counts zero. The partial
  write is explicitly a wrapper control, not a spontaneous native short write.
- Lines 55-89 preserve exact falsy observer errors and the first exception over
  a secondary close exception. The success/empty-write case at lines 188-213
  separately checks complete/zero-byte write counts.

Production reasoning: `lib/filesystem.js:1450-1478` saves the numeric handle
returned by `createFile`, uses that same handle for `writeFile` and both cleanup
paths, then counts only `result.ok && result.bytesWritten === length`. The
write result describes the completed acquired-handle operation; it does not
inspect a reentrant peer's cursor or bytes. `writeFile:880-938` acquires its
record before mutation, updates bytes/cursor before notifying, and returns the
requested count after an ordinary returning observer. A throwing observer
instead enters merge cleanup and propagates before counting.

`closeHandle:1137-1152` retains a closed tombstone and returns before decrementing
refs on a repeated close. `_allocateFileHandle:634-644` skips every existing
record, including tombstones, even across allocator wrap. Thus supported
close/open and duplicate/close-source operations cannot replace the original
numeric handle with a peer. Closing it again cannot retire that peer. The
successful close/open/return combination is inferred from these straight-line
production paths and the cited complementary assertions; it is not claimed as
a dedicated maintained scenario. Arbitrary external replacement/deletion of
`vfs.handles` Map entries or monkey-patching allocation is outside this supported
API boundary; no claim is made for that capability.

Actual callers were read: tracked child exit at `host.js:2643`, and fenced
ordinary shell-child exit at `lib/browser-shell.js:4219`, both call this method.
The latter freezes eligible paths before merging. Existing foreign caller WIP
was read only. This review establishes no end-to-end child scheduling, guest,
browser transport, rollback, or complete VFS lifetime guarantee.

Prior context found with `rg`: `docs/vfs-handle-lifetime-audit.md` documents
independent duplicate identity and retained tombstones; the earlier repair's
`scratch/runs/20261204-vfs-browser-child-merge-lifetime/findings.txt` distinguishes
the actual observer leak/lock-conflict miscount from its controlled partial
write and records caller limits. Those earlier runtime/build results were not
rerun or represented as fresh validation here.

Only this note is published. Source/test pins and exact relevant foreign diffs
are retained in the run folder; no foreign changes were adopted. No runtime
processes or boxes were created (box ID/state/expiry/stop receipt: null).
