# SimCity Coal/Nuclear selection: missing owner notifications

This investigation implements emulated Windows compatibility for original
SimCity, including its guest input and window callbacks. It does not capture
real user input or perform security research. No Wine reference was used.

## Original failing case

The retained [2240 original](simcity-popup-lifetime-powered-attempt-20261231.md#fresh2240-ordinary-original-release-repaired-power-selection-still-open)
opens the Coal/Nuclear menu after the opening-release repair. Its recorded
Coal click at guest `(110,322)` and Nuclear click at `(110,341)` target the
visible entries. Both dismiss the popup and leave Residential:$100 active.
Those coordinates do not establish an operator correction. The 467-file
original custody remains in
`scratch/runs/P1-simcity-current-host-20261231T2255/original-bulk-custody`.
This task reviewed its recorded inputs and named captures; it did not obtain
a new original USER416 argument/return trace.

## Required RMTOOLS protocol

Original `SCW.EXE` SHA-256 is
`02eef7a455028ba15909da11679985a022e6ed6cca57cb97586ce47bff4d47a0`;
`RMTOOLS.DLL` is
`4c75ef5a2effec2d929ef7bfe77505b1a02c401c8bca42494dddd38a48c47cf8`.
Read-only disassembly of RMTOOLS segment 4 establishes the relevant contract:

- The button procedure at `03be` handles `WM_INITMENU` at `054a`, storing
  `wParam` as its active HMENU at state offset `46`.
- Its `WM_MENUSELECT` handler at `0576` stores the selected item at offset
  `4a` only when `HIWORD(lParam)` equals that active HMENU.
- Closing `WM_MENUSELECT`, flags `FFFF` and HMENU zero, reaches `05ea`.
  The handler commits the selected button and sends its parent
  `WM_COMMAND(selected, MAKELONG(child,0410))` at `0644–0654`.
- The popup caller invokes USER416 at `0917` (and conditionally `093a`)
  with flags zero and this button as owner, then destroys the menu at `0943`.

The current `src/09e-win16-api.wat` thunk already preserves original flags,
waits for closure and queues `WM_COMMAND`. A queued command to the button
does not replace its menu-selection protocol. The shared dynamic popup path
omits `WM_INITMENU`, and there is no `WM_MENUSELECT` producer in the relevant
menu or Win16 paths. The old assertion that forced RETURNCMD loses the
original flags is disproved and is not the proposed cause.

## Minimal production reproduction

`test/test-win16-popup-menuselect.js` creates an authored NE using real
USER imports and the production loader/module. It creates a parent and
subclassed child, appends checked Coal and unchecked Nuclear entries, and
calls USER416 normally. The child models the original active-HMENU,
selected-item and closing-notification contract, sending the parent the
same `0410` command notification. The caller destroys its menu immediately
after TrackPopupMenu returns.

The baseline module
`d4a4daade2724ee132d445a72035eafa03a4452a3d394d89bfde3266e0874ac8`
returns TRUE and destroys the menu after the Coal click, but delivers zero
initialization, selection or closing callbacks, leaving the parent's tool
zero. The actual joined test exits 1. This is a focused production failing
case, rather than a replacement game or a source-spliced test module.
The standalone `test-*.js` is discovered in the unit tier.

Evidence, original pins and the failing test receipt are in
`scratch/runs/P2-simcity-power-menu-selection-20261231T2348`.

## Production fix and validation

After ROOT's explicit source-window release, USER416 gains an invocation-owned
guest-stack continuation. It sends `WM_INITMENU` and `WM_INITMENUPOPUP` before
tracking, then selected `WM_MENUSELECT` and the closing `FFFF/0` notification
before returning. Selection carries the narrowed HMENU and item flags including
`MF_HILITE`. The original flags, BOOL/RETURNCMD result and queued normal
`WM_COMMAND` behavior remain intact. `TPM_NONOTIFY` suppresses notifications.
The continuation checks owner generation and retains its arguments and callback
phase across guest callbacks and ordinary tracking yields.

Both shipped module variants pass the three new selection/cancellation cases,
six existing USER416 lifetime/flags cases and eight opening-release cases:
34 focused cases total. Selected callbacks commit parent tool 731/732 with
notification `0410` while the caller remains inside TrackPopupMenu, then the
caller returns TRUE and successfully destroys the menu. Cancellation reports
no selected tool. Stack balance, original flags/command ordering, selectors,
nonvolatile registers and the opening-release barrier remain covered.

The unchanged Node24 `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Its first attempt stopped at the required callback ownership review for the
new dispatch continuation; the reviewed lifetime is recorded in
`tools/callback-ownership-reviews/20270101T001600Z-win16-popup-notifications.json`.
Five existing union-gate source line anchors moved mechanically.

This establishes a production fix for the reproduced RMTOOLS selection
contract. No fresh original-game run has yet been admitted in this task;
actual plant placement, its charge and powered growth remain unproved.
