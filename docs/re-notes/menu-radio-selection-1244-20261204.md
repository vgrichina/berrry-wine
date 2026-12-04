# Authored menu radio selection — 2026-12-04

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

Source contains foreign WIP. Per the task restriction, the minimal source
repair and its dependent test remain uncommitted. Only this independent note
is published. Evidence and reverse-checked owned patches are in
`scratch/runs/20261204-refill-1244-menu-radio-selection/`; `result.json` is
written last. No module/media/source copies, workers or benchmark boxes were
created. Box ID/state/expiry/create/stop receipt are all null.
