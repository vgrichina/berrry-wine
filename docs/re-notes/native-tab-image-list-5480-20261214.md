# Native tab image lists (5480, 2026-12-14)

This repairs the guest Windows common-control implementation used by SimCity's
City Map. It does not intercept real-system input. Map-page centering remains
UNKNOWN and outside this change.

The [5468 diagnosis](simcity2000-city-map-control-cause-5468-20261214.md)
retained nine image-only TCITEMs with image indices 0..8 and a multiline native
tab. Before editing, the independent authored PE reproduced lost SET/GETIMAGELIST
state and ninth-insert failure on actual initialized guest TIDs 1..16.

Public native tabs now retain the caller's image-list handle, return the previous
handle when replacing it, and keep independently masked image indices and lParams
in heap-owned growable records. Insert/delete preserve the selected item's identity;
deleting the selected item leaves no selection. Control destruction frees its
records, without destroying the caller's image list. Guest pointers in shared
memory preserve the state across WASM instances and snapshots. DLL/WinHelp mirrors
keep their separate existing representation.

A shared layout supplies paint, item rectangles, hit testing and native click
selection. Image-only and text-plus-image items use actual image-list dimensions.
Multiline wrapping/right justification and the selected row are handled without
an app-specific nine-item limit or invented game labels. Native selection retains
the existing parent veto/selection notifications; balanced native control clicks
send NM_CLICK. Page mouse messages are not forwarded globally. These are this
renderer's metrics, not a measured Windows 98 geometry oracle. The existing short
ASCII text subset remains bounded to 14 characters; unsupported orientations,
button/owner-draw/fixed-width styles are not newly qualified.

Contracts: Microsoft's [tab controls](https://learn.microsoft.com/en-us/windows/win32/controls/tab-controls),
[TCITEMA](https://learn.microsoft.com/en-us/windows/win32/api/commctrl/ns-commctrl-tcitema),
[TCM_SETIMAGELIST](https://learn.microsoft.com/en-us/windows/win32/controls/tcm-setimagelist),
[TCM_DELETEITEM](https://learn.microsoft.com/en-us/windows/win32/controls/tcm-deleteitem),
[NM_CLICK](https://learn.microsoft.com/en-us/windows/win32/controls/nm-click-tab),
and [tab styles](https://learn.microsoft.com/en-us/windows/win32/controls/tab-control-styles).
These contracts do not establish historical pixel parity or map-camera semantics.

Evidence: `scratch/runs/native-tab-image-list-20261214T5480/` (ignored).
Tracked `test/test-tab-image-list.cjs` uses checked PE loading, public messages,
actual TIDs 1..16, stack/buffer guards, 37-item growth, A/W masked queries,
insert/delete/selection consistency, parent notifications/veto and caller-owned
image-list lifetime. Independently generated known-color 26x24 bitmaps are checked
at nine points across every image's full extent. An independently scheduled authored
fixture checks live image state and pixels across snapshot save/restore. Its CLI
adapter imports image-list builtins under TABIMAGE.dll to avoid loading optional
on-disk COMCTL32; it is not a native Windows reference executable.

Final verification and the single original-browser result are recorded below after
publication. No full-city, CI, performance, clean physical-worktree module, Windows
parity or centering claim is made.

Authored qualification: final all-16-TID regression PASS; exact source reversion,
lost-handle retention, eight-item cap, wrong inserted index, missing paint and
forced 16x16 paint mutants all fail their behavioral assertions. Six focused
image-list/native-control/Win32/snapshot groups PASS. The ordinary text-tab
keyboard browser fixture passes 23 states and visible reference pairs (before
the final consolidation/hit-rectangle cleanup; arrow selection is unchanged).
Node 24 full locked build and `tools/check-load-pe-callers.js` PASS. Earlier
build/harness failures and nonblocking slot-admission misses remain in evidence;
no failed run is relabeled as passing. A transient caller failure in another
worker's new loader fixture was corrected by its owner, without foreign edits.

Final-module snapshot save/restore PASS: memory/guest hashes, crossings, crossing
digest and host-part digests match at batch 80, with 17 bitmap-backed items live.

## Publication boundary and final limits

Local own-path commit `5c4510ac9` contains the tested repair, regression and
these two notes. Its immediately following strict-SSH normal pull failed with
exit 2: incoming `origin/main` would overwrite foreign/frozen
`lib/host-imports.js` changes. No foreign edits, stash/reset, alternate merge,
push or retry followed. Publication is BLOCKED. The required canonical published
repair therefore does not exist for an original run: **zero SimCity browser
runs were started**, and the nine original icons/changed native key list remain
unqualified. Map-page centering remains UNKNOWN. The final boundary/deviation
addition to this note stays uncommitted WIP because publication is blocked.

The text-tab browser fixture's functional 23-state pass has a constraint deviation:
its existing `browser-transients` helper internally used `/dev/shm` despite this
task's prohibition, then removed the directory. This was discovered from its
closure receipt after the scope ended; it is not presented as fully compliant
qualification. No repeat or helper change followed. The final authored PE,
known-color pixels, six causal variants, final snapshot pair, focused checks,
full locked build and caller scan remain separately recorded.

No remote Boat box was created (ID, state, expiry and stop receipt are null).
All task-owned runtime scopes are closed; process checks, hashes, local/published
identity distinction, recovery recipes and `result.json` are in the ignored run.
