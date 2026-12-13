# Native IPC child OpenProcess (5312, 2026-12-13)

This is public Windows 98 emulator process API compatibility for authored guest
children. Discovery uses only this CLI parent's emulator-created objects and its
own current virtual PID. Node OS PIDs never enter the guest lookup table.

The independent authored native parent first queried its CreateProcess handle
as 259 and unsignaled, then received NULL from OpenProcess on the returned PID.
The published 5292 CLI bridge explicitly rejected that operation. Separately,
the old transport PID (0x4004 for the first child) differed from the child's
existing desktop-authority virtual PID (1004). The native launcher now reserves
and claims the existing virtual identity before forking, and returns that same
DWORD. It refuses E4 index exhaustion instead of truncating identities.

The narrow CLI bridge keeps a parent-local retained-object table and an E6
overlay on the existing per-memory process-reference allocator. Requested access
and Boolean inheritance metadata remain in that allocator's snapshot state.
E4 closes remove only the original reference. E6 closes remove one alias. Local
DuplicateHandle allocates independent references, preserves or reduces access,
honors CLOSE_SOURCE, and never kills the child when a reference closes. Completed
objects can be reopened while a process reference retains them. The existing
process-tree snapshot part saves retained completed objects and the alias overlay.
Duplicating the original E4 with SAME_ACCESS preserves its existing full rights;
this does not broaden the supported explicit OpenProcess mask.

Queries and waits use the existing native child's completion object. Initialization
and live state report 259 and remain unsignaled. Completion is published by the
existing native close/handback path, independently of the exit DWORD: completed
0, 37, 259 and 0xfedcba98 are signaled. Parent cleanup, native EOF, termination
requests and transport cleanup retain their existing paths.

Supported explicit access bits remain TERMINATE (1), DUP_HANDLE (0x40),
SET_INFORMATION (0x200), QUERY_INFORMATION (0x400) and SYNCHRONIZE (0x100000).
Unsupported masks return 50; unavailable/zero/wrong full PIDs return 87;
invalid or closed handles return 6; missing query/wait rights return 5. There
is no global PID discovery, real OS OpenProcess analogue, fabricated ACL policy,
or new network service. Native cross-owner handle-table transfer remains explicitly
unsupported (50). Inheritance is handle metadata, with no new automatic child
inheritance. CLI CREATE_SUSPENDED and native E5 primary-thread control/query
semantics are not expanded. E5 is never accepted as a process reference. Browser
primary-thread separation and the 5292/5252/5232 behavior are unchanged.

The independently authored tracked PE generator uses public process APIs, query
results and waits. A redirected child's public GetCurrentProcessId DWORD crosses
an owned anonymous stdout pipe, and its stdin go token holds it live until the
parent releases it. Debug-string tracing records public verdict markers only;
the observer never reads private guest memory or changes process state. A separate
tracing-off run must reach the parent's public success ExitProcess. A separate
unrelated-root control uses a finite native process wait to keep the first child
alive while a fresh root checks that it cannot discover that PID.

Validation passed the eight actual native cases (ordinary and redirected pipe
children, each with four exit DWORDs), the same eight with tracing disabled,
and a normal additional tracing control with identical public marker multisets.
The independent child PID crosses stdout without truncation. Single and multiple
waits, restricted query/synchronize references, duplicates, closing the original,
and retained completed reopening are exercised through the actual native bridge.
The simultaneous unrelated root completed inside the authored 5000 ms wait.
The exact published `processCtl` reversion fails at OpenProcess; PID truncation,
reference reuse, excess access, and closing all aliases are detected by the
public fixture. An earlier excess-access mutant failed at duplication before its
initial validator's expected wait failure; that closed runtime and validator
mismatch are retained. The final controls include original E4 SAME_ACCESS.

Four actual 5292 browser controls cover self, pending, completed 259, and a live
high-DWORD child. Existing native child/memory transport, anonymous pipes, child
state/parent routing, process objects/references, finite waits, retirement,
snapshot process trees, and 5252 query controls pass. Nineteen authored images
pass checked LoadPE entry validation. Node 24 locked full build and the LoadPE
caller gate pass. Exact case lists, logs, receipts, hashes and earlier failures
remain in the evidence directory.
Actual 5232 one-sibling, child-sibling and cancellation controls and the 5252
real TIDs 1..16 matrix also pass. One later tracing-off pipe startup exhausted
the existing 20000-iteration network wait cap before child boot, with no leak.
The authored runner now uses the existing larger iteration allowance, as the
native child launcher already does, while keeping its finite 22-second wall
clock and independent native supervisor bounds. No global watchdog changed.

Evidence, exact source/module pins, the independent baseline RED, exact function
reversion, semantic controls, focused checks and native closure receipts are in
`scratch/runs/native-ipc-openprocess-child-contract-20261213T5312/`. Early quiet
marker and modal MessageBox attempts are retained as unusable qualification;
the latter ended at its finite bound. An incorrectly invoked ISO utility and an
over-specific all-access mutant validator are also retained honestly.

The build includes pinned shared frozen WIP; this is not a clean-published-tree
module claim. No Windows-native CI parity, native named-event namespace expansion,
or gameplay/original-binary run is claimed. No Boat box is used; box ID, state,
expiry and stop receipt are null.
