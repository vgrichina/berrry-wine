# Native IPC tree process references (5380, 2026-12-13)

This is Windows 98 emulator compatibility engineering. The native programs are
authored guest PEs in emulator-created Node children, connected by their existing
private inherited IPC links. Guest virtual PIDs and opaque process objects never
identify real operating-system processes, external programs or other roots.

Before production edits, an actual child learned its parent's full public PID
through public named events and failed `OpenProcess`: `5380:a:FAIL:open:root`.
The supervised scope completed normally with guest failure, both child streams
closed and no tracked descendant left. The first repaired run used the same PE
bytes and succeeded. The baseline module was captured later, so its hash is not
claimed as an independently pinned pre-edit module. Exact function reversion
against the qualified module separately restores the causal failure.

`lib/native-process-tree.cjs` adds one in-memory authority to each existing fork
tree. Descendants relay requests through their ancestors; updates and replies
travel back over those same links. No global, page, filesystem or service
directory was added. Full DWORD lookup keys select opaque object incarnations.
Each local E6 reference holds its own lease, supported rights and inheritance
metadata. The existing E4 creation reference holds a separate lease. Independent
opens, same-caller duplicates and closes therefore preserve other references.
The existing supported mask remains `0x100641`; unsupported bits return 50,
missing identities return 87, and query/wait permissions remain separate.

Native lookup and release acknowledgments can require IPC. The existing finite
yield14/same-stdcall-frame retry is used, with a five-second transport bound;
there is no synchronous host spin or watchdog extension. Close-source duplicate
retries retain their already allocated result rather than allocating twice.
Nested synchronous callbacks refuse transport-dependent work. The handle-flags
guard remains first in CloseHandle, and the flags owner's local metadata is
preserved. Cross-owner DuplicateHandle transfer is still refused.

Completion is distinct from exit code 259. Ordinary leaf completion keeps the
existing native EOF/state-merge barrier; a normally exiting ancestor publishes
guest completion and continues serving its descendants until they drain.
Completed objects remain discoverable while a reference exists. Last release
removes the directory/object row. Retired identity tombstones fence late birth
frames, sticky completion fences late state, and an old final release cannot
erase a replacement PID incarnation. Save/restore extends the existing
process-tree part with identities, leases, authority state and pending retries.
The original idle scalar remains at its existing snapshot row position.

Actual GUI idle state still comes from the child's queue word, using the
unchanged `lib/native-inputidle.cjs`. Console metadata comes from the PE
subsystem. Lookup, fork readiness and WinExec readiness do not synthesize idle.
The browser tree directory in `host.js` is unchanged by this task.

Evidence is in ignored
`scratch/runs/native-ipc-tree-process-references-20261213T5380/`. The public
matrix covers parent, sibling and lineage lookup with completed DWORDs 0, 37,
259 and `0xfedcba98`, ancestor-first exit, GUI/console, disk/memory VFS children
and redirected pipes. Eighteen tracing-on/off pairs have identical PE hashes
and public exit outcomes. A nineteenth observed case holds a live child on a
public stdin pipe while an unrelated root rejects its known virtual PID.
Observers record public PID tokens and outcomes; they never release guest
tokens, force state or complete a process. Main TID 1 and checked LoadPE entries
are asserted by the fixtures. Installed-bridge and authority controls exercise
high PID values, PID replacement, retained duplicates and late IPC independently
of the naturally low PIDs allocated by these short native families.

The existing native E4 allocation ceiling is retained; this does not add native
E5 thread references, automatic inheritance, remote termination, suspended
creation, arbitrary rights or Windows token/ACL behavior. No Windows oracle,
original game, performance, deployment or CI result is claimed.

Earlier failed scopes are retained: the initial asynchronous final-close race
required acknowledged release; one early constructor initialization error was
fixed; an ancestor fixture forced ExitThread without guest threads; its next
wrapper incorrectly expected zero for the deliberate ancestor exit; two later
wrapper syntax preparations never entered an emulator; and the first isolation
polling gate expired under the child's virtual clock. Fresh corrected scopes
are separate. Resource admission refusals are WAIT, never runtime results.

The principal qualified module is
`86316d0ff92997a349b6dd33a6a0a268a1a56aa9fa3bad3ce4823f66db72a784`.
The later full build is a separate shared-tree module; manifests record exact
Git, relevant working diffs, source hashes and final pins. Other owners' handle
flags and frozen WIP were present during qualification. There is no claim of a
clean published-module identity. The final result and artifact seal record
completed regressions, negative controls, publication and closure receipts.

Follow-up (2026-12-13, test-fix): the root's random UUID made part
`process-tree` differ between two seeded boots, so
test-snapshot-translation-flags failed 0/7 arms from this commit on. Object
ids need only be unique within their tree: a root id is now derived from
`--entropy-seed` and its guest PID when a seed is given (random otherwise,
as lib/com-ids.js), and a child object id is `childId()`, the parent's id
plus its saved serial, so a load continues the same sequence.
