# Browser tree process references (5360, 2026-12-13)

This is Windows 98 emulator compatibility for authored guest programs. Every
PID and process handle here names a guest object within an emulator-created
browser process tree. There is no real OS process discovery, security workflow,
original game run or Windows/Wine reference execution.

The actual pre-edit public PE baseline exchanged a root's full DWORD PID using
named-event readiness/bit tokens. Its child then emitted `a:FAIL:open:root`
after public OpenProcess returned NULL. Both programs entered real main Workers;
there was no trap or fatal error, and Stop/Worker/memory/Chrome/native closure
succeeded. This was an independent actual browser RED, before production edits.

`host.js` now gives each independently constructed root a private process-object
directory. Tracked CreateProcess publishes its pending object in that directory
before asynchronous initialization, and passes the same directory on that object
to the child constructor. Children can therefore discover their parent, siblings,
and ancestors/descendants. The directory is separate from the event namespace,
renderer and page-wide monotonic PID allocator. Unrelated roots share no directory.

Each successful OpenProcess still allocates a caller-local typed E6 reference,
with the requested supported mask and normalized inheritance Boolean. E4 creation
handles and E5 primary-thread handles retain their existing separate meanings.
Supported explicit rights remain 1, 0x40, 0x200, 0x400 and 0x100000; unsupported
bits return 50. Missing/full-DWORD-mismatched PIDs return 87. Query and wait
rights, duplicate rights reduction/CLOSE_SOURCE, invalid-handle errors and normal
ExitThread/ExitProcess behavior use the existing machinery. This adds neither
automatic inheritance nor a cross-owner DuplicateHandle transfer implementation,
native CLI discovery, OpenThread, tokens/ACLs/NT semantics or a TerminateProcess
implementation change.

A live process remains discoverable even with no open reference. Completion
and the exit DWORD are separate: live 259 is unsignaled; completed 0, 37, 259
and 0xfedcba98 are signaled. Retained handles preserve query/wait state after
the target's ordinary Worker and memory retirement. Stop closes only its owner's
references. Completion plus the final process-reference close removes the exact
object from its directory immediately; an old object's cleanup cannot remove a
replacement. Initialization's existing fresh-incarnation path uses a fresh
directory and preserves old retained object identities. PID allocation remains
monotonic; no truncated matching or PID recycling is introduced.

The fixtures are authored MiniPe programs loaded through checked LoadPE entries.
They exchange full PIDs using public named events, assert GetCurrentThreadId 1
in each guest, compare CreateProcess PIDs with the child's published identity,
and use only public query/duplicate/close and WaitForSingleObject operations.
The observer records public markers and owning Worker identities; it never
supplies PIDs, signals guest tokens, closes guest references or changes guest
process state. Natural-exit cases require every host to report completion before
success. A same-page unrelated root probes while two family members are live,
so the isolation control uses at most three 512 MiB guests. Separate ancestor
exit cases keep descendants running and querying/waiting after the root exits.

The existing snapshot process-tree schema was reviewed: it belongs to the CLI
fork/restore path, which this browser directory change does not extend. Existing
default-reference and native retained-object snapshot coverage remains in the
focused regressions. Browser tree persistence is not newly claimed.

Evidence is in
`scratch/runs/browser-tree-process-references-20261213T5360/`.
The retained qualification module is SHA-256
`786854dd0259909854a0081eaeaa36cd497234a7a3cff757b6c5756b4f003d81`.
Compiler input facts, relevant binary diffs, served hashes, PE identities and
qualified/final source pins distinguish physical shared-tree inputs from the
published own-path change. Preserved frozen WAT WIP is part of that module;
this is not a clean-published-source module claim. The foreign uncommitted
IcyRender5356 guard is preserved, not published by this task. A separate owned,
uncommitted callback review allows the physical full build to review that guard
without changing or committing it; it remains a WIP companion to the foreign
guard so physical shared builds continue to pass. The own host review is
independently anchored and published with this change.

Earlier failures are retained: a generator-only failure-marker loop exhausted
Node's heap before any authored guest ran (that initial module-staging attempt
was also unadmitted and is excluded from accepted resource-qualified evidence;
the final 80-entry staging gate was rerun under an admitted lock); the first isolation fixture held the root for
the child's entire finite go wait; an ancestor validator initially required the
old root completion marker despite successful descendant outcomes; the first
focused list named a nonexistent obsolete test; and the first full build
required callback hash reviews. Each runtime scope closed before a fresh
ordinary fixture run. No stale endpoint was reused or bound extended.

No original-game behavior, native Windows parity, performance result or browser
snapshot feature is claimed. No remote box was created: box ID/state/expiry/
create/delete/stop receipt are all null.

Validation completed: 40 browser cases (20 observer on and the same 20 off)
passed with exact PE bytes, public marker multisets and completion DWORD states
matching. The matrix covers parent/child, siblings, three-generation lineage,
ancestor-first exits and unrelated-root isolation. Eighty checked LoadPE images
and 23 focused process/reference/query/lifetime/snapshot/readiness tests passed.
Fourteen regression wrappers passed for 5292, 5312, 5324, 5232, 5252, 5280 and
5336. The frozen multiple-wait fixture was never invoked.

Restoring the original changed host function set reproduced the independent
`a:FAIL:open:root` RED. Restoring only `_openProcess` also failed, earlier at
`root:FAIL:open:a`, because the obsolete direct-child table is no longer populated.
Wrong-object, truncated-PID, rights, alias allocation, close-all, unrelated-root
and final-retirement mutants were rejected by their intended assertions.

Node 24 locked full builds and the LoadPE caller gate passed. A later combined
shared module, SHA-256
`d73c05c5f3dc9164b39a0dc3d59e59fc6a008965593287d59281eaf8e13fc626`,
includes the independently owned SurfacePalette5368 change. Four additional
browser integration cases passed against that module: parent, sibling completed
259, ancestor high DWORD and unrelated-root isolation. Both module recovery
recipes verify all 160 compiler inputs from immutable Git plus retained diffs.
One matrix admission returned WAIT 75 without starting a runtime; the seven
unstarted cases subsequently passed under fresh admissions. All owned runtime
scopes are closed; earlier failed fixture scopes remain explicitly unqualified.
