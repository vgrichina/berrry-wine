# AoE II native queue ownership and reentrant hover boundary, 2026-12-04

Evidence: `scratch/runs/20261204-aoe2-native-hover-delivery/`.
**No delivery repair or gathering qualification is claimed.** This task adds
an actual native priority experiment and an executable counterexample to the
existing empty-pump acknowledgement. These are Windows 98 emulator API
compatibility investigations only: no host input capture, guest patch or Wine
oracle is involved. Production and original control sources remain unchanged.

## Queue ownership is the first ordering boundary

Microsoft documents input before WM_PAINT/WM_TIMER in an unfiltered
[PeekMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea),
and [WM_TIMER](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-timer)
generation only when higher-priority messages are unavailable. This is a
queue-retrieval contract; it does not promise an application's subsequent
private cursor-state update. These references describe the public API, not an
independent Windows 98 execution oracle.

The maintained `$handle_PeekMessageA_fetch` already calls `host_check_input`
and routes its admitted event before consulting timers. Its native cached
event and per-thread scanned queue preserve filtered/PM_NOREMOVE ownership.
`$timer_check_due_filtered` checks the installing thread before generating a
timer. In contrast, `renderer.takeInput` retains a coordinate DOWN in the
host FIFO when the preceding move has `nativePump=true, polled=false`.
Neither native input priority nor a change in timer scan order can select an
event the host has not admitted.

`queue-boundary.cjs` uses real native USER APIs and authored x86, with the
maintained host imports/renderer. Its independent ordinary DOWN is retrieved
before a due SetTimer timer. The otherwise ordinary DOWN following a move is
retained by the renderer while the native query returns WM_TIMER. No bypass
flag, replacement notification, fake idle, timer suppression or guest-specific
predicate is used. A PM_NOREMOVE query also generates a retained timer: a
subsequent real KillTimer does not retract that MSG. Retrieving the retained
timer still leaves DOWN held; the following genuinely empty query acknowledges
it. This separates native timer generation, retained MSG ownership and host
button admission rather than treating all three as a timer-count condition.

## A newly tested false completion boundary

The separate reentrant case executes an actual WM_MOUSEMOVE WNDPROC. That
procedure makes **two unfiltered PeekMessage(PM_REMOVE) calls before returning**.
Its hover floor is 30 guest ms; 100 guest ms have elapsed before callback entry.
There is no timer in this independent case and no cursor sample or consumer.

Single-step execution observes the first empty native query setting the
originating move's `polled=true` while the authored callback depth remains
one and the instruction after that Peek has not executed. The exact original
DOWN remains in the host FIFO at that instant. The second nested Peek then
retrieves that exact DOWN, still inside the move's WNDPROC. The callback later
returns to the original caller. `queue-boundary.json` retains the assertions
and actual host poll results.

Thus the current native-empty signal is not even an outer consumer-return
boundary: a reentrant empty query can acknowledge arrival before the move's
WNDPROC returns. The existing nested controls use *filtered* queries and
correctly refuse those; this new unfiltered case exercises a different path.
The elapsed floor does not turn a nested empty query into semantic completion.

Adding invocation depth would address that false acknowledgement, but would
not admit AoE II's DOWN while every outer query returns a timer. Adding a
callback-return event alone also fails the preserved positive/deferred
counterexample. Queue ownership, invocation return and application semantic
commit are three different events; the present interface identifies only the
first two imperfectly and does not provide the last one.

## Fresh original observation

Before any guest execution, `offline.cjs` verifies the original S at batch
2101 with the SHA-checking container reader: 512 MiB, 19 host parts, VFS v2,
module `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
and matching generated layout stamp `fdcc71c454050a29`. All 249 entries in
the retained host manifest match. The frozen production recipe, WARP and
snapshots retain their existing hashes. No module/layout/VFS override occurs.
This task uses the maintained module that matches that exact checkpoint;
it does not claim a new full build.

A distinct bounded ownership-trace scope restores all 19 parts normally,
delivers ordinary move at 2105, DOWN at 2110 and UP at 2130, and saves 2141.
Movement dispatches at 2106. All 29 observed unfiltered removing peeks return
TRUE: 25 WM_TIMER, one move, two NCHITTEST and one SETCURSOR. There are no
guest button dispatches. The saved renderer still owns exact `0x201/0x202`
edges to `0x1000f` with lParam 27984144, pending=true, polled=false and native
generation 15. The live saved window object is unchanged.

The sparse memory reader inspects **emulator-owned** queue/timer regions from
the generated layout. At this saved loop top all 16 canonical native shared
rings have count zero and no overflow; the USER table has one timer, ID 1,
interval 50 ms, HWND `0x1000f`, owner thread 1, callback NULL, lastTick 214055.
The buttons remain host-owned. This is not a continuous-queue census, and
the analysis does not infer a private per-instance queue's count from stale
slots. The trace's built-in check_input logging records nonzero deliveries;
absence of a log line is not used as proof of a particular import return.

Personally reviewed `ownership.png` again shows “Click to select this
villager.” with Town Center selected, food 150, wood 200 and population 5/5.
The new snapshot is a blocked-input diagnostic, not a gathering save.

## Controls, failures and remaining dependency

The byte-preserved original consumer contract passes: 161 equal public calls,
15 equal actual returns, authoritative commits 5 versus 0. Native hover and
callback-readiness units also pass unchanged (14 and three check records).
The new authored experiment is deliberately run-local; no changed assertion
or altered authored consumer is substituted for those controls.

The first new diagnostic scope exits 1 because its harness expected WM_TIMER
immediately after the independent DOWN, but real native mouse activation
first generated WM_NCPAINT (`0x85`). It is closed permanently. The separate
`boundary2` scope corrects only the bounded activation-message drain, retains
the WM_TIMER/host-hold/nested-empty assertions, and passes. This was a fixture
expectation failure, not a game result. The initial offline decoder also
misread the HOST version prefix as binary; it was corrected to read the
maintained JSON prefix before any guest ran. The analysis's first queue walk
used the wrong bank width; the corrected walk follows `$thread_msg_queue_addr`
(eight queues in each bank, 16 total). These failed checks are not passing
evidence.

The newly tested blocker is that **native queue exhaustion is neither a
necessary nor a sufficient acknowledgement of application hover completion**:
AoE II visibly hovers while it is absent; the reentrant authored case admits
DOWN while no cursor consumer has run. Native input already outranks timers
once admitted. Moving the priority check or inventing an exhaustion event at
timer generation would change the host's release policy without supplying
the missing consumer contract and would violate the preserved deferred
control. No public event inspected here justifies that selective release.
This is a bounded negative result, not a proof against every future contract.

No production fix is committed. A repair still needs a defensible public
association between the originating move and the relevant consumer boundary,
or an explicitly revised host input policy with its affected controls reviewed.
This task does not revise that policy. Ordinary selection, right-click resource
gathering, real stock increase, a gathering save and representative strict
10-second gathering WARP remain unqualified. The separate nested perf entry
is preparation-only and measurement is refused. No CPU numbers or benchmark
box exist; box ID/state/expiry/stop receipt are all null.

All six native scopes close with leaked=false: five exit zero and the first
fixture scope exits one. Admission is bounded separately (900 seconds), each
scope uses one weighted flock slot and a 120-second runtime bound, and the
unchanged native disk guard is 6 GB. No build lock is held during admission
or execution. Resource and publication receipts are retained; `result.json`
is written last after ownership release.
