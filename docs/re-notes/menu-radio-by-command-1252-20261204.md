# Narrow authored menu radio group — 2026-12-04

## Validated completion — 23:00 task

The fresh locked mandatory build and both unchanged radio fixtures passed in
`20261204-refill-20261204T230059-menu-radio-finish`, followed by the original
position and wide item-info adjacent tests. The literal display order
709/717/701, range 701..709 selecting 701, complete unchanged outside-717
record, guards, ABI and cleanup assertions remain byte-identical. The exact
four-function repair and both fixtures are prepared for publication together;
foreign menu hunks and index entries are preserved. Fresh logs, compiler-input
identities, module hashes, exact patches and finite process receipts are in
that run directory. Earlier validation above/below is historical; the direct
handler route and existing coverage limitations remain unchanged. No workers,
module/media/source copies or boxes were created; box ID/state/expiry/stop
receipt are null.

The pending repair passes this previously uncovered MF_BYCOMMAND consequence;
no additional production change was needed. Ownership and all radio references
in the existing tests were inspected first. The preceding worker released
`handle_CheckMenuRadioItem`, `dynamic_menu_check_radio`, and the item-info
helpers before this task. Production remained read-only throughout.

The [documented contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-checkmenuradioitem)
interprets MF_BYCOMMAND arguments as identifiers. The selected group member
gets MFT_RADIOCHECK/MFS_CHECKED; other group members lose those flags.
This is a contract test, without a native Windows 98 comparison.

`test/test-menu-radio-by-command-1252.js` adapts the existing pending
`test/test-menu-radio-selection-1244.js` fixture's public setup/query, guards,
ABI checks and cleanup. It adds one narrower-range case, not another mode or
memory matrix. Display order is 709, 717, 701; range 701–709 selects 701.
Outside item 717 deliberately sits between the two group members in display
order. The older test uses the full 701–717 range and cannot establish this
outside-item consequence.

Public observations after the one call:

| Command | Type | State | Consequence |
| --- | --- | --- | --- |
| 709 | 0 | 0x1000 | Checked/radio cleared, default retained |
| 717 | 0x200 | 8 | Outside range: complete queried record unchanged |
| 701 | 0x200 | 11 | Selected: checked/radio set, disabled bits retained |

IDs, labels and application data are unchanged. Two checked/radio items must
remain overall, since the outside item remains checked. All six item queries
check the complete 44-byte MENUITEMINFO and its two 16-byte guards, plus all
40 string-buffer bytes including terminator and unused capacity. Set inputs
are unchanged. All 21 public handler calls check stdcall stack advancement,
four nonvolatile registers and all 128 stack bytes. Finally destroys the menu
and frees all seven caller allocations.

The focused case and original pending fixture passed after the required
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The first focused run
also passed before that build. Exact logs, compiler-input identities, module
hashes (without module copies), Git source diffs and the new-file patch are in
`scratch/runs/20261204-refill-1252-menu-radio-by-command/`, with `result.json`
written last.

These are direct public-handler WAT bridges, not x86 import/thunk execution.
No rendered bullet pixels, browser/game run, nested menus, position mode,
invalid-selection behavior, shared/sparse-memory matrix, LastError or native
Windows equivalence is established. The initial focused run did not capture
its module identity; the final runs do. The original investigation left the
source/test dependencies on the earlier radio repair uncommitted and published
only this findings note. Foreign WIP was preserved. No source function was claimed
or edited, and no workers, Wine references, media/module copies or boxes were
used. Box ID/state/expiry/create/stop receipt are all null.

## Completion attempt — 18:03 task

The successor-first review in `20261204-next-menu-radio-repair-1803` confirmed
that this fixture is still the latest narrow-range case and depends on the
released 1244 repair. Its bytes remain unchanged: display order 709/717/701,
literal range 701..709 selects 701, and the complete outside-717 queried
record must remain unchanged. The original selection/type/state/data, guards,
ABI and cleanup assertions in both fixtures are preserved.

The combined implementation/fixtures commit could not be made: fresh locked
builds and a separate isolated compilation were stopped by the hard 6 GB
disk guard before guest assertions. See the 1244 note's completion attempt
for exact minima and the separately corrected foreign build error. No new
runtime PASS is claimed, and neither focused fixture nor the original
position/wide adjacent tests ran during this attempt. Both fixture syntax
checks passed. The exact combined repair, unchanged fixture patches and note
diffs remain uncommitted with evidence in the same run directory. Foreign
menu/render/index edits were preserved; no workers or boxes were created.

## Completion attempt — 18:25 task

`20261204-refill-1825-menu-radio-finish` inspected the released 1803
attempt and the latest 1252 successor first. The exact four-function source
repair and both original fixtures remain unchanged. Literal display order
709/717/701, numeric range 701..709, selected 701, the complete unchanged
outside-717 record, selection/type/state/data, guards, ABI and cleanup
assertions are preserved. No additional test matrix was added.

Fresh validation is incomplete. The serialized mandatory build, with
WINE_BUILD_JOBS=1 and the global build lock acquired before the disk guard,
was stopped at 5990879232 free bytes before compilation. A separate fresh
in-memory focused harness compilation also stopped at 5998977024 bytes
before guest assertions. Both receipts report SIGTERM and leaked:false;
all tracked process IDs are absent. Neither is a menu assertion failure.
The five-minute readiness watch never reached 6300000000 bytes (minimum
5820497920, maximum 6085517312); shared disk-floor breaches also occurred while
this worker held no compiler, build lock or emulator slot. No further
marginal run or unchanged failed assertion was retried.

Both fixture syntax checks pass. The original position and wide item-info
adjacent tests were inspected but not run here; no fresh runtime PASS or
historical validation transfer is claimed. Five called menu dependencies
are already committed and byte-identical to the worktree. The menu fixtures
do not use HEAP_SHARED or NodeIPC, so substituting SharedHeapAuthority would
not reduce their route's storage overhead; their original host route and
all fixture bytes were retained. Active D3D9 palette ownership was coordinated
on the board; that owner confirmed stable source/gates and disk-only final
build interruptions. Its source and all foreign menu/render/index edits
remain untouched.

No commit, pull or push was performed without the required passing checks.
The exact combined own patch, fixture patches, dependency review and finite
process receipts are retained in
`scratch/runs/20261204-refill-1825-menu-radio-finish/`. No source/module/media
copies, Wine runs, Python, workers or boxes were used. Box ID/state/expiry/
stop receipt are null. The temporary private projection index was removed.


## Completion attempt — 18:36 task

`20261204-refill-1836-menu-radio-finish` read the released 1825 result and
its corrected final combined patch first, including the 18:30 EOF correction.
No later functional successor was found. The exact four-function source and
both fixtures remain byte-identical to that release. Literal IDs 709/717/701,
range 701..709, selected 701, the complete unchanged outside-717 record, and
all original selection/type/state/data, guards, ABI and cleanup checks remain.
The original position and wide item-info adjacent tests are still required.

Both fixture syntax checks, no-Python and tracked-test scratch-dependency
checks passed. Five called menu dependencies match committed HEAD. The
original direct guest_alloc harness has no HEAP_SHARED or NodeIPC calls;
SharedHeapAuthority substitution provides no applicable heap-copy reduction,
so no fixture plumbing or oracle was changed. The active D3D9 palette owner
confirmed stable source/gates and a disk-only mandatory-build interruption.
Foreign menu/render changes and the ordinary index were preserved.

Fresh build and runtime validation remain UNKNOWN and NOT RUN. The finite
180-second readiness watch sampled 180 times, minimum 5773729792 and
maximum 6048399360 free bytes, never reaching 6300000000 transient
headroom. Shared disk fell below the hard 6000000000 floor while this worker
held no compiler, build lock or emulator slot. No marginal compiler launch,
unchanged failed assertion retry, historical PASS transfer or cleanup retry
was attempted. The prepared pipeline requires the global build flock before
the hard disk guard and slots, with WINE_BUILD_JOBS=1, and runs the mandatory
build followed by both unchanged fixtures and the two original adjacent tests.
It was not launched. No commit/pull/push was performed without passing checks.

The exact combined own-hunk patch, both new-fixture patches and relevant Git
diff are retained in `scratch/runs/20261204-refill-1836-menu-radio-finish/`.
No source/module/media copies, Wine, Python, workers or boxes were used.
Box ID/state/expiry/stop receipt are null. Watchers are closed, no build locks
or emulator slots are held, and the temporary private index was removed.
