# Authored menu radio selection — 2026-12-04

## Validated completion — 23:00 task

`20261204-refill-20261204T230059-menu-radio-finish` retained the exact
four-function repair and both original fixtures. After the WaveOut author
repaired the callback prerequisite, this task's own fresh globally locked
serial mandatory build passed. Both original radio fixtures and the original
position and wide item-info adjacent tests then passed once under the same
build lock, finite native supervision, emulator slot locks and hard decimal
6 GB disk guard. The original fixture hashes and all assertions are unchanged.
The five called menu dependencies match committed HEAD. The prepared commit
includes only the owned radio/item-info source hunks, both fixtures and these
notes; foreign GetSystemMenu/DrawMenuBar hunks and index entries are preserved.

Fresh logs, compiler-input identities, module hashes, exact patches and process
receipts are in `scratch/runs/20261204-refill-20261204T230059-menu-radio-finish/`.
These are direct public-handler WAT tests; the limitations below still apply.
No historical PASS was transferred, no oracle weakened, and no source/module/
media copies, workers or boxes were created. Box ID/state/expiry/stop receipt
are null. Earlier incomplete attempts below are historical.

Reproduced and repaired in the shared working tree. A three-item menu created
with CreatePopupMenu/AppendMenuA returned FALSE from CheckMenuRadioItem and
retained two checked items. The handler searched resource blobs only. In
addition, Set/GetMenuItemInfoA discarded/omitted MFT_RADIOCHECK in their type
masks. No equivalent CheckMenuRadioItem test was found in the existing tests.

The [public contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-checkmenuradioitem)
sets both MFT_RADIOCHECK and MFS_CHECKED on the selected item, clearing both
on other group members. MF_BYCOMMAND interprets the range and selection as
command IDs. This uses the documented contract, without a Wine reference or
a real Windows 98 comparison.

`test/test-menu-radio-selection-1244.js` authors commands 701/709/717 with
labels Low/Medium/High. Initial state includes two checked/radio items,
a default item and a disabled item, plus distinct application data. It selects
709 and then 717. GetMenuItemInfoA and GetMenuState verify exactly one checked
item and one radio item after each selection, with IDs, labels, data and
unrelated state preserved. GetMenuState's undocumented radio-type bit is
excluded; MENUITEMINFO supplies the independent type assertion.

Each public handler call checks stdcall ESP advancement, distinct nonvolatile
register sentinels and all 128 stack bytes. Each item query checks the entire
44-byte MENUITEMINFO, both 16-byte guards, and the complete 40-byte string
allocation, including termination and untouched capacity. Set input remains
unchanged. A finally block destroys the menu and frees all seven caller
allocations, including on the reproduced failure.

The minimal repair routes canonical dynamic menus to a local group update,
changes only checked/radio bits, and invokes the existing paint-view refresh.
The public item-info type masks now retain/report radio type. The old resource
path and unrelated source edits remain untouched. Exact function ownership:
handle_CheckMenuRadioItem, new dynamic_menu_check_radio,
dynamic_menu_item_info_set and dynamic_menu_item_info_get.

Validation:

- Existing `test-menu-check-position.js` and `test-menu-item-info-wide.js`
  passed before the new probe and again after the repair.
- Original authored-menu probe failed: return 0, states 4104/3/8 unchanged;
  cleanup completed. Its baseline public type queries returned zero.
- Final probe passed, including stronger stack/register sentinels, setup
  assertions and both command selections. Nine guarded public item queries
  and 28 public handler calls ran. Its exact compiled-module SHA-256 and
  compiler-input identities are retained without copying the module.
- `flock /tmp/wine-build.lock bash tools/build.sh` passed under a finite
  timeout and the decimal 6000000000-byte free-space guard.

These are direct public-handler WAT bridges in the existing render harness,
not an x86 thunk/dispatch test. No browser boot, game, screenshot, visual
bullet-pixel assertion, shared/sparse-memory matrix, nested menu selection,
position-mode assertion or invalid-input matrix was run. The new helper's
position support and the pre-existing resource-radio behavior are not qualified
by this test. Original baseline module identity and HEAD were not captured;
their logs prove the observed failure, not a fully reproducible binary capsule.

The original investigation published only this note, leaving the minimal
source repair and its dependent test uncommitted alongside foreign WIP.
Its evidence and reverse-checked owned patches are in
`scratch/runs/20261204-refill-1244-menu-radio-selection/`; `result.json` is
written last. No module/media/source copies, workers or benchmark boxes were
created. Box ID/state/expiry/create/stop receipt are all null.

## Completion attempt — 18:03 task

`20261204-next-menu-radio-repair-1803` inspected the later 1252 successor
first and adopted this exact four-function repair plus both existing fixtures,
without changing either fixture or adding a matrix. The own-source patch
applies to committed main independently of foreign GetSystemMenu/DrawMenuBar
hunks; the working-tree source remained byte-identical throughout this task.

Fresh validation did not complete. Three serialized mandatory-build scopes
were stopped by the 6000000000-byte disk guard (sampled minima 5978210304,
5991124992 and 5989916672). The first also printed a fragment error in active
foreign D3D9 palette WIP, subsequently corrected by its owner. An earlier
supervisor invocation rejected invalid deadline arguments before launching
anything. A separate in-memory HEAD-plus-only-radio-patch compilation was
stopped at 5996466176 bytes before any guest assertions. These are UNKNOWN
validation results, not menu assertion failures or fresh passing checks.

Both fixture syntax checks passed. The original position and wide item-info
tests were inspected but were not executed in this attempt. Earlier passing
results above remain historical. No oracle was weakened, no required test
was replaced, and no commit/pull/push was performed without fresh validation.
Exact source/new-fixture/note patches and process receipts are retained in
`scratch/runs/20261204-next-menu-radio-repair-1803/`; the repair and fixtures
remain uncommitted. No source/module/media copies, workers or boxes were
created. Box ID/state/expiry/stop receipt are null.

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
