# Snapshot restore publication hook review — 2026-12-03

Bounded static review: **no concrete reachable regression found** in the newly
released dirty-file publication hunks. No fix is proposed. This does not certify
whole-session transactional restore, concurrent overlay replacement, or arbitrary
pending checkpoints across restore. The author's change remains uncommitted WIP;
this review changes only this note.

This is Windows 98 emulator filesystem compatibility engineering. No guest
binary, Windows reference, emulator, browser, Wasm, replay, test or build ran.
Evidence: `scratch/runs/20261203-snapshot-restore-publication-failure-hook-code-review/`.

## Exact reviewed change

Pinned Git HEAD: `51e661fe8adec985b4dfcd95b263279f9e89db90`, branch `main`.
The current three files exactly match the author's final hashes in
`20261203-snapshot-overlay-restore-publication-repair/result.json`:

| File | SHA-256 |
|---|---|
| `lib/snapshot/vfs-part.js` | `5d9340d3c9a08c4702e5fcc1318e1f1b96d1864a76afaf20d696cb6de93c6dfd` |
| `lib/vfs-overlay.js` | `725d96fc6bad16196495607fc1f8f2df9d15554fbd03c08333691dcd5125b4b1` |
| `test/test-snapshot-vfs-overlay-publication.js` | `570076c475f2f8d40c0cbe41fe2f3a03a66b18fa543093912b17c638dbaa975f` |

Reversing the retained `own-vfs.patch` and `own-overlay.patch` in memory recovers
the respective `before.json` hashes exactly: `cbb5635d...d366` and
`a7001748...5f70`. Thus the actual reviewed delta is the author's success-tail
hook, hook installation and detach restoration, with the already-existing
foreign handle/rename and flush-retry WIP preserved. This comparison performed
no source writes, patch application to the checkout or source copies.
`pins.json` records complete hashes, upstream evidence identities and comparisons;
`reviewed-current.diff` and `reviewed-new-test.patch` preserve the relevant Git
delta and new test. No production or tracked test was staged or edited.

## Restore-failure ordering

The direct chain is `run-wiring.js:21` registering the current `ctx.vfs`,
`session.js:339` admitting all host chunks, and `registry.js:121` admitting again
before awaiting each ordered part restore. VFS admission checks normalized saved
paths at `vfs-part.js:181`. The new call at **`vfs-part.js:293`** receives only
`fresh.keys()`, allocated from saved entries containing `data` at line 249.

Entry/container restoration precedes `restoreContinuations` at line 285. A
continuation rejection skips the entire fulfillment callback, including the
mark. Missing mapping support or a mapping restore throw at lines 286–288 also
precedes the mark. The actual mapping implementation at
`filesystem.js:2667–2694` is synchronous; its restore returns no pending promise.
There is no missed asynchronous mapping rejection to prove here. With no saved
mappings, the old early return becomes fall-through to the hook, as required.
The hook itself only iterates saved normalized keys and updates a Map through
the current overlay's filter; it does not fetch bytes or call the store.

This is successful **VFS-part** restoration, not successful whole-session
restoration. A later registry part, tree restoration (`session.js:356`) or final
digest check (`session.js:358–366`) can still fail after the mark. Registry
admission explicitly disclaims transactional validation of arbitrary payloads
(`registry.js:107–109`); earlier VFS mutations already precede possible
continuation failures. The new hook does not itself persist anything. A claim
that a rejected complete load overwrites durable state needs a reachable later
checkpoint/teardown caller, a valid triggering state and a before/after comparison.
That chain was not established within this review. The author's note explicitly
limits its proof to a VFS-only registry. General wording about never loading
half a snapshot in `docs/snapshot.md` does not establish a new regression in
these hunks or justify a transactional redesign here.

## Hook ownership, detach and queue

**`vfs-overlay.js:83–86`** saves the previous hook and installs the current
overlay closure. The VFS part looks up the property at invocation time, so it
does not retain an obsolete overlay at registration. **Lines 396–404** await
`flush()` before restoring the saved property or deleting it when absent, then
clear `originals`; the existing wrapper teardown uses the same lifecycle.
For a single attachment with no intervening replacement, this restores a prior
function and removes a newly introduced hook. A repeated detach has an empty
originals map. The modified undefined handling does not change ordinary wrapped
methods: `wrap` at lines 114–120 requires and saves a function.

There is no identity guard against someone replacing the hook while detach is
pending, and overlay attachments do not chain hook calls. These observations
alone do not prove a supported replacement regression. Overlapping attachments
already have unconditional wrapper restoration in the pinned before source.
The inspected browser caller installs an overlay at `browser-shell.js:1946`,
and the failed-launch detach at line 2839 operates on the orphan's overlay;
the browser has no snapshot entry point (`docs/snapshot.md`, Gaps). Neither
that path nor the reviewed maintained test establishes snapshot restore during
overlapping teardown/replacement. No universal replacement-safety claim is made.
The active CLI worker's files were left alone; no broader caller audit is claimed.

For queued paths, `files.has(norm)` excludes absence; `mark` at lines 75–77
applies `tracked` at lines 69–72, including the current writable drive set and
restored `readOnlyDrives` (`vfs-part.js:282`). `dirty.set(norm, FILE)` coalesces
duplicate saved paths. Ordinary subsequent mutations can supersede that kind.
The unchanged `flush` captures paths and copied record bytes synchronously
(`vfs-overlay.js:246–270,278–308`), orders publication on `flushChain`, retains
failed obligations and retries against current VFS state (lines 309–331).
The hook neither bypasses nor acknowledges that queue. Pending publication
across restore, durable whiteouts/directories and provider identity remain the
author's explicitly unsupported broader promises; none is attributed as a new
defect in this file-only marker.

## Test assessment and limits

The corresponding test was read, not executed. Lines 26–42 create a fresh VFS
and overlay per boot and register only VFS. Lines 125–144 cover store rejection,
a queued empty checkpoint and recovery using the marked restored path. Lines
147–152 cover admission refusal before mutation/marking, not a continuation or
mapping failure. Lines 155–168 cover drive/missing-path filtering and single
detach; lines 48–52 join fixture detaches and check hook removal. It does not
test an existing hook's restoration, overlapping attachment/detach or a later
session failure. Those are coverage limits, not demonstrated bugs. The existing
clean-baseline and one-byte success proof was neither repeated nor reclassified
as new evidence. No speculative defect or duplicated fix is reported.

Initial disk availability was 6,093,107,200 bytes; the pin guard was
6,091,436,032, both above the 6 GB floor plus a 2 MB evidence reserve.
Evidence is bounded below 2 MB. Only this ready note is eligible for commit;
publication and final source readbacks are recorded in the run evidence.
All synchronous children are awaited and the board watcher is joined before
RELEASE and final `result.json`. No workers, cleanup, downloads or Boat boxes
were used; box ID/state/expiry/stop receipt are null.
