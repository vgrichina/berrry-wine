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

The production fix is published as `c7d51d7e4768c8955d927ec5dac4cbf979d0fd29`.
The shipped tail module is
`da57c0bd2523ae18454f657d8da108b890125f584af06ffa81f10704301f7070`;
the compatibility module is
`05e4f1fbb6be46190cb023c1e1b861ceb333fce28102819fa822c500b496d7b2`.
The intermediate direct-compile candidate is distinct from this shipped pair.

## Separately granted original-game validation

ROOT admitted one fresh local registered `simcity_win3x` CLI run after
publication. It loaded the shipped tail module and the original SCW/RMTOOLS,
with 43 nonmusic assets and Music=No. Ordinary Start New City created an Easy
city with $20,000; no imported save, snapshot, guest-memory patch or direct API
selection was used. Selected captures and the durable completed command
exchanges are retained in the same run directory.

- `04-power-menu.png` shows the ordinary Coal/Nuclear popup. Clicking
  `(110,322)` changes the status to Coal power plant:$3000 in
  `05-coal-selected.png`, batch530.
- The first map click `(190,235)` activates the map without charging;
  `06-coal-built.png` records that intermediate state despite its intended
  filename. A second ordinary click at the same coordinates builds the visible
  Coal plant and reduces funds from $20,000 to $17,000 in
  `07-coal-map-charge.png`, batch690.
- Reopening the popup and clicking `(110,341)` changes the status to Nuclear
  reactor:$5000 in `09-nuclear-selected.png`, batch820. Clicking `(280,235)`
  builds the visible reactor alongside the Coal plant and reduces funds from
  $17,000 to $12,000 in `10-nuclear-placement.png`, batch900.

These observations resolve the concrete original-game selection and placement
charge blocker. Power connections, powered growth, Save/reload, sound and
performance were not established by this run; the earlier2240 failed outcome
remains historical evidence.

The exit attempt failed separately. Ordinary File Exit reached the game's
"Are you sure you want to exit?" dialog, personally reviewed in
`11-exit-save-prompt.png` (an exit confirmation, despite the filename).
Unfreezing consumed the remaining 200,000-batch allowance before the Yes click
was acknowledged. The CLI exited code0/null at that bound; this is not a normal
guest Exit. The maintained queue reports `control scope closed`, the local
operator's error handler then reports its nonexistent `client.cancel` method,
and the native supervisor and operator both actually join1. No finish or normal
Quit is claimed. The scope was closed without retry or further endpoint access;
both log streams reached EOF, finished gzip and fsynced, the native receipt
reports no leaks, and the task temporary directory was removed. No box was
created or assigned.
