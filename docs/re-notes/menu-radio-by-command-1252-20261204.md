# Narrow authored menu radio group — 2026-12-04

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
its module identity; the final runs do. Source/test dependencies on the earlier
uncommitted radio repair remain uncommitted; only this independent findings
note is published. Foreign WIP was preserved. No source function was claimed
or edited, and no workers, Wine references, media/module copies or boxes were
used. Box ID/state/expiry/create/stop receipt are all null.
