# OpenProcess ordinary emulated children (5292, 2026-12-13)

This change implements authored public Windows 98 emulator process API
compatibility. All PIDs and handles described here are guest objects. No real
operating-system process discovery or security behavior is involved.

The independently reproduced 5272 root defect was a live child queried as 259
and unsignaled through its CreateProcess handle, followed by NULL from
OpenProcess on the returned child PID. The old issuer recognized only a
truncated current PID and ignored access and inheritance.

The implementation uses the existing E6 process-reference type, shared process
object exit state, and query/wait access checks. Each successful open allocates
an independent reference with the requested supported rights and normalized
inheritance Boolean. Current-process and directly created child lookup compares
the entire DWORD PID. Each root's discovery table is private. Child PID
allocation is unique within the page and refuses E4/E5 index exhaustion rather
than truncating. The child receives the same process identity returned to its
parent. E5 primary thread identity remains separate from E4/E6 process handles.

A child object remains queryable and waitable through retained references after
completion and after closing the original CreateProcess handle. A completed PID
can be reopened while any process reference retains it. Closing or duplicating
with CLOSE_SOURCE removes exactly one reference. Stop releases the stopping
owner's references; it preserves independently held objects in other owners.
The exit DWORD and signaled state remain separate, including completed 259.

Supported access bits are the existing process machinery's TERMINATE (1),
DUP_HANDLE (0x40), SET_INFORMATION (0x200), QUERY_INFORMATION (0x400), and
SYNCHRONIZE (0x100000). Unsupported masks return ERROR_NOT_SUPPORTED (50).
Unknown/zero/unavailable PIDs return ERROR_INVALID_PARAMETER (87); invalid or
closed process handles return ERROR_INVALID_HANDLE (6), and missing required
query/wait rights return ERROR_ACCESS_DENIED (5). This does not invent generic
rights expansion, NT ACL/token semantics, or global process discovery.
Inheritance is retained as handle metadata and honored by existing duplication;
automatic child-table inheritance is not added here.

The default single-process host also issues independent E6 self references. Its
scalar reference allocator, access and inheritance metadata are a snapshot part.
The CLI preserves these self references. Opening native IPC child PIDs remains
explicitly unsupported; the browser child-object contract does not imply native
IPC ownership transfer or native Windows parity.

Validation evidence belongs in
`scratch/runs/openprocess-child-implementation-after-prerequisites-20261213T5292/`.
The tracked fixtures regenerate compact parent/child PEs, validate each load
with checkLoadPeEntry, and use actual browser Workers, public A/W CreateProcess,
OpenProcess, named-event ready/go and PID agreement handshakes, waits, queries,
DuplicateHandle and CloseHandle. Observers record scalar public markers; they
never signal events or release process handles to satisfy a verdict. Explicit
Stop/cancel controls are scenario actions, separate from observers.

Prerequisites were verified from their published source before physical
qualification: CREATE_SUSPENDED5280 `95f37978039910da46e4fa753ebbdc3b0ed1b35f`
and tree-local named events5284 `9cb3f1de05c6747121a25aff656d8dc1435e79a4`.
The latter's public A/W family contract is documented in its published note;
this task's own ready/go and guest-derived PID-name handshakes pass independently.

Final physical-source qualification passes 44 cases, repeated with the optional
scalar observer off. All 44 public marker multisets match without assuming global
Worker ordering. Coverage includes current/self, immediate pending/live,
initially suspended and completed retained children, A/W, literal DWORDs 0, 37,
259 and 0xfedcba98, full-PID rejection, query-only versus synchronize-only masks,
independent opens/duplicates/closures, invalid closed handles, E4/E5 separation,
parent Stop with a surviving child self reference, and child Stop/startup cancel
with surviving parent references. Inheritance Boolean and cross-owner duplicate
metadata/lifetime are checked directly against the production registry.

All 25 focused checks pass. The PE gate loads 29 regenerated images through
checkLoadPeEntry. The existing 5252 contract passes 72 cases/5360 checks, including
TIDs1..16 in two process identities and preservation of self-query LastError and
its existing NULL-output behavior. A separate actual Worker 5252 matrix checks
TIDs1..16, plus four child exit DWORDs. All 22 actual-browser 5280 cases pass,
and 5232 one-sibling, cancel and child-sibling regressions pass.

Five semantic mutants are killed: truncated PID lookup, fabricated all-access
references, repeated issuance of one reference, absent child lookup, and closing
all aliases when one closes. Exact h.process_ctl reversion to the prerequisite
commit and exact handle_OpenProcess-only WAT reversion reproduce the public root
failure. The first compiler-only reversion selector accidentally selected zero
functions; it was caught before browser use, retained as an unmodified control,
and corrected with a mandatory one-function assertion. It is not reversion
qualification evidence.

The 5252 focused test caught the first candidate routing self references through
the generic child query's LastError policy. The final implementation classifies
query-capable current references through the established self path, without
bypassing query access checks or changing the other query continuations. Earlier
build epilogue/source-pin failures, a snapshot test mock omission, a preview
wrapper error before runtime, and raw-versus-normalized source recovery errors
are retained honestly. Tests and existing checker assertions were not weakened.

The final tested module is SHA-256
187e12d341d7fb6c1009085d929d55fd01017e5840d05f6103dc11bbdcda2a52.
Seven distinct compiler source views, each with 160 inputs, reconstruct exactly
from immutable Git objects, retained diffs and explicit function/text-normalization
recipes. Shared physical frozen WIP is pinned in the evidence and excluded from
this task's commit; this is not a clean-published-tree module claim. Final locked
Node24 build, native PID absence and Worker/memory/Chrome closure receipts are
sealed in result.json, written last. No native Windows CI, arbitrary global PID
discovery, OpenThread, token API, raw-entry RET or NULL-output query expansion is
claimed. No Boat box is used (ID/state/expiry/stop receipt are all null).
