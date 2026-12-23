# Captain Claw: owning-Worker profiler repaired; game diagnosis remains open

Run: `scratch/runs/P1-claw-owning-profiler-repair-20261223/`.
Maintained caller changes are published in `8f1edf48a` and `cf052af94`.
Actual Chrome controls prove discovery, runtime identity selection, start,
nonempty expected-Worker samples and stop. The one authorized Claw original
exposed an additional same-script sibling case, subsequently repaired and
proved with a real control. **No Claw CPU profile or accepted active window
exists.** The original reaches a lower guard, naturally quits and retires its
guest runtime. An authored controller/queue finish-order error leaves queue
completion **UNKNOWN**, despite actual physical closure. This is a bounded
blocker, not slowdown diagnosis or release/performance acceptance.

Guest input and read-only original observations serve Windows98 emulator
compatibility. No original EXE, media, health, actor, save, guest state, clock,
render/audio/quality edit is used. No Wine reference, extra original, benchmark
box, shared-host CPU comparison or capture-cost retry is used.

## Concrete repair and actual controls

The predecessor's `ctl-37` blanket `Target.getTargets` URL predicate rejected
before `Profiler.start`. It did not retain the returned descriptors. Neither
an absent guest Worker nor a specific historical rejected URL is established.
Its native/client failure, controller SIGKILL, unknown Chrome wait/EOF,
interrupted 23.901680s window and zero/low GAME bins remain failures; this work
does not repair their receipts or attribute their cost.

`tools/owning-worker-profiler.cjs` now retains the entire inventory before
assertions and scopes `Target.setAutoAttach` to the exact owning page session.
It retains every attached descriptor before filtering. The attached event's
parent session establishes ownership; supplied `parentId` must also agree.
An identical script on another page is excluded. It checks the exact Worker
script URL and evaluates read-only identity **inside each matching inspector
session** before selecting exactly one verified owner. Same-script thread
siblings may have different endpoints/slots; URL uniqueness is insufficient.
Duplicate positive identities fail closed. Every profiler command uses only
the selected session. The raw stopped profile is persisted before sample
validation. Partial failures are terminal for that profiler object.

The real `tiny-cleanenv` control retained three initially empty Worker URLs,
including live expected and unrelated Workers. The old blanket predicate fails
on this actual inventory. Page-scoped attachment supplies descriptors with
usable URLs and runtime identity; 1,297 CPU samples include 731 expected-loop
samples. This proves an actual empty-URL case in the fixture, **not** the cause
of the predecessor's unretained target list. Removing inherited
`DBUS_SESSION_BUS_ADDRESS` matches the actual Claw browser caller.

`tiny-helper` then exercises the maintained helper, not a mocked target list:
1,320 samples, 701 `expectedWorkerHotLoop` samples. A different-script child on
the same page and an identical-script child on another page are excluded.
This control did not cover a same-script sibling on the owning page.

The Claw original subsequently exposed two same-page `guest-worker.js?v=dev`
children. Published `8f1edf48a` asserted one URL candidate before evaluating
identity. The omission was identified from retained attachment events and
source before any `Profiler.start` request or assertion was executed. The
pinned running caller was not edited. After its physical closure,
`cf052af94` moves uniqueness after candidate identity evaluation.

The final real `tiny-sibling` control adds a same-script, nonmatching sibling
beside the owner, retains both runtime proofs, and selects exactly one owner.
It also excludes the other-page identical script and same-page different
script. Its raw profile contains **1,288 samples, including 706 expected-loop
samples**. Actual Chrome/native/watch joins are zero, both Chrome output EOFs
are retained, no resource guard fires, and private TMP is removed.

`test/test-owning-worker-profiler.js` covers empty-URL inventory retention,
parent/session exclusion, same-script endpoint selection, duplicate verified
owners, wrong identity, nonempty samples, persistence before validation and
terminal failure. It passes and is discovered in the `unit` tier. Both code
commits have a passing exact physical full build:

```sh
env -u NODE_OPTIONS flock /tmp/wine-build.lock bash tools/build.sh
```

Actual build tool sessions 9751 and 20730 exit zero. Explicit own-path commits
are followed immediately by strict pull/push; publication receipts and patches
are retained. The final same-script repair has actual tiny-Worker coverage,
but no affected-game profile validation within the sole-original allowance.

## One fresh Claw original

The browser uses published source `8f1edf48a12cab66027f04ee9182709b5ffa471c`
and the authenticated canonical 2,950,067-byte module, SHA256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 188 compiler reads / 176 distinct inputs and 165 facts inputs authenticate;
seven media inputs authenticate. Original EXE SHA256 is
`16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`.
The dirty physical WASM and foreign source changes are excluded. Postrun audit
verifies 417 served responses, both bundles, source read pins, module/media,
unchanged held binary diff and all 55 accepted exchanges. Unrelated candidate
selector requests receive retained denials rather than unpinned resources.

Normal headful Workers, 512MiB, slice100000, presentCap0 and original clocks,
render, audio and quality remain. No earned snapshot is available for this
scope; ordinary menus start La Roca. Capture04 shows score0/HP100. Capture05
shows crates and an Officer, score600/HP100. Capture06 shows ladder movement.
Capture07, despite its misleading `07-upper-platform.png` filename, shows
sword contact with a guard on the **lower** platform, score1600/HP90, and the
still-folded flag above. No upper checkpoint or onward route is credited.

Between capture04 and the retained sibling blocker, all 129 audio observations
are running at 44,100Hz, advance on all 128 adjacent pairs and have nonzero
peak/RMS. Ordinary input consequences and audio clock advancement are proved;
audio fidelity, isolated kill attribution and uniform enemy density are not.

Both predeclared continuous 25s active windows remain **unstarted**. The caller
never arms its live-low-bin profile because the concrete identity-selection
gap is known first. All 446 passive observations, 444 logical points and 443
intervals remain, including boot, route, quiet/zero/transition and Quit tails.
No active-window GAME aggregate, owning top cost or sampling-overhead claim is
made. GAME0x4ac8e7/verifier0 is freshly checked against original bytes
`8b4c24108b11ff5220` (virtual call0x4ac8ed, return0x4ac8f0), but also executes
in menus. Presents, page rAF and those menu counts cannot establish active
match performance. No profile exists to attribute a slow bin.

## Natural guest Quit versus failed queue finish

Ordinary Escape / End Game confirmation / main-menu Quit confirmation and six
promotional Space presses yield actual `[ExitProcess] code: 1`. Getters stop
and drain before final closure. Fsynced `original/guest-quit.json` precedes any
client finish and retains response055: guest exited, runningfalse/stoppedtrue,
runtimeRetiredtrue/memoryReleasedtrue; main/starting Worker and thread manager
absent; retained link stopped and retirementComplete; legacy render endpoint
absent; no forced retirement, pinned state or runtime/render error; physical
keys false and pending input zero. A separate render manager was never created;
no unpublished `renderRetired` scalar is inferred.

I then incorrectly sent controller `{"action":"quit"}` directly instead of
the separate maintained queue client's `{"finish":true}`. Controller exit is
actually zero, but the queue sees stderr EOF before its own normal-quit
exchange, reports completion UNKNOWN and exits one. Client/native/outer exit
one; Chrome actual wait is zero with both EOFs. Both controller streams have
EOF, whole gzip completion and fsync. There are 55 accepted exchanges; the
extra direct quit is not retroactively accepted. Natural guest Quit does not
make this a successful normal queue/host finish. No finish or endpoint request
is attempted after scope failure. Recovery instructions specify the correct
ordering but do not claim it was executed here.

All tracked processes/process groups are absent, all four leases free, the
sampler/watch joined and private TMP removed. `closed-scope.json` passes
**physical closure**, explicitly with queuePassfalse/UNKNOWN. The overall run
does not pass the normal release gate.

## Custody, preserved failures and remaining gates

Guardian766284/start187911261, its sole registered model769175 row and
expiry22:11:13.560Z are actually checked; retired613295 assumptions are not
used. Maintained native supervision owns actual TTY18853, with heavy plus three
weighted emulation leases and explicit forwarding of all four actual held
FLOCK FDs using the authenticated LF2 helper. Independent finite watchdog,
2400s + 20s cleanup, 6GB disk / 2.5GB RAM floors and 256MiB output cap remain.
The original's independent observer minima are disk6,176,538,624B and
RAM3,631,259,648B; no resource stop fires. No manual disk recovery is used.

Earlier fixture failures remain: `tiny` ran before navigation/Worker readiness
and is an invalid positive control; `tiny-ready-ready` is an authored nonexistent
launcher path; `tiny-ready` times out at about:blank; `tiny-navigate` has an
UNKNOWN bounded Page.navigate result. Their actual child/watch/TMP closure
receipts remain. They do not prove expected-Worker CPU samples. No failed
scope's endpoints are reused. The task creates no box: id/state/expiry/stop
receipt are all null.

The board's later ROOT amendment permits a second original, but it is not a
direct owner message and conflicts with the user's explicit ONE/no-extra
original bound. No second original is launched. The final bounded blocker is
same-author game validation of the corrected same-script selection, a live
slow-bin profile in a completed 25s+ encounter, earned upperflag/onward play
and successful separate queue finish. Busy consistency, complete release,
top-cost, CPU/performance and optimization gates stay **OPEN**.

Recipe: [owning-profiler-repair-20261223](../perf/recipes/captain_claw_demo/owning-profiler-repair-20261223/README.md).
Evidence, raw profiles, target inventories, joins, original captures and full
logs remain under the run directory; `result.json` is written last.
