# SimCity 2000 City Map control diagnosis 5468

**UNKNOWN: usable native map controls and centering were not earned.** The
blank strip has a concrete compatibility explanation: the guest supplies
nine image-only items to a multiline native tab control, while the emulator
implements an eight-item text painter. One centering attempt reaches that
tab's page area and is ignored. A complete, narrow repair of the guest's
map interaction was not qualified; no production code changed.

Evidence: `scratch/runs/simcity2000-city-map-control-cause-20261214T5468/`.
This is Windows 98 guest Win32/GDI/input compatibility engineering. Original
PE resource inspection and limited disassembly examine the guest's public
UI API needs; no real-system interception or private city-grid reads occur.

## Original evidence and one fresh diagnostic

Before launch I personally inspected retained 5456 original05/06/07 images,
their command replies and logs, and the [5456 note](simcity2000-first-residential-growth-5456-20261214.md).
They show blank display controls and an unchanged edge view. Its two inputs
were attempts; neither establishes a display selection or Windows behavior.

The [Maxis manual](https://classicreload.com/sites/default/files/sim-city-2000-manual.pdf)
describes choosing map displays and clicking the overview to center the
City window. Its illustrated layout is a different platform, so it supplies
intent rather than Windows control geometry or button labels.

The fresh original uses the healthy visible Read Me Close/catalog route.
I personally reviewed `00-visible-launch-desktop.png`, then one balanced
Close at (657,41); `01-readme-closed-icon.png` and an uncovered-icon receipt
precede the maintained catalog helper, invoked **once** at (404,406).
`02-menu-ready.png` is splash; reviewed `03-menu-ready.png` precedes one
Load Demo City click (461,281). `04-load-demo-city.png` shows the original
edge view, February 1982, $967,006.

One reviewed Map opener (134,354) yields `05-city-map-open.png`: overview,
Structures/Zones list and blank tabs. One mapped overview attempt
(239,235), with physical down/up separated by 120 ms, yields
`06-map-centering-attempt.png`: June 1982, same main view. No tab-selection
input followed. Stop was issued immediately after reviewing this result;
the last scalar title is August 1982, $967,006. There was **one opener,
one centering attempt, zero construction, zero speed changes and no postfix**.
Earlier 5404 zoning and 4448 road placement are not new acceptance.

## Actual resource, API, paint and message path

Read-only `resources.json` identifies City Map dialog **246**:

| ID | Class | Style | Dialog coordinates | Purpose established here |
|---|---|---|---|---|
| 448 | SysTabControl32 | `0x50000200` | 8,0,144,230 | multiline native tab control |
| 445 | Static | `0x50000007` | 16,56,128,128 | black-frame static within overview area |
| 449 | ListBox | `0x50a10101` | 40,190,80,36 | visible display-key list |
| 457 | Button | resource text retained | 10,240,85,10 | Show City In Window |

There is no owner-draw tab style. No frozen resource helper was changed or
its fixture invoked. The original guest initialization at `0x475046` installs
an image list using `TCM_SETIMAGELIST (0x1303)`, then its loop ending at
`0x4750e4` inserts **nine** `TCM_INSERTITEMA (0x1307)` records. The guarded
public `TCITEMA` snapshots contain mask **2 (TCIF_IMAGE)**, null text and
image indices 0 through 8. `ImageList_LoadImageA` is present in the built-in
trace. These are image items, so adding invented text labels would conceal
the unsupported operation.

The native fallback in `src/09c3-controls.wat` stores at most eight text
records. Its tab procedure does not retain/get an image list or store the
item image field. `$tab_native_paint` sizes each item from text length and
draws text, without an image draw. Consequently the image-only records
produce tiny empty tabs; the ninth insertion is rejected by the capacity
guard. The built-in paint trace identifies HWND **0x10024**, parent
**0x10022**, at **111,23,216,374**. Its diagnostic name `HelpTab` is an
emulator classification, not a guest label. The screenshot and API inputs
therefore agree with the unsupported native tab implementation.

The overview click is delivered through real `DispatchMessageA`:

```
MSG = [0x10024, 0x0201, 1, 0x00d40080, 68503, 239, 235]
MSG = [0x10024, 0x0202, 0, 0x00d40080, 68540, 239, 235]
```

Thus down/up reaches tab-client **(128,212)**. Its native `WM_LBUTTONDOWN`
handler returns immediately for y >= 20. This explains why that delivered
operation does nothing, but does **not** prove which parent/static/tab page
hit-routing behavior Windows requires. The exact centering repair remains
unqualified. Read-only MFC notification mapping for ID448 identifies an
`NM_CLICK` handler through thunk `0x4015b9` to `0x475198`; it queries
`TCM_GETCURFOCUS` and updates display-related UI. Treating every tab click
as a centering operation would therefore be unjustified. Microsoft's
[tab NM_CLICK contract](https://learn.microsoft.com/en-us/windows/win32/controls/nm-click-tab)
also distinguishes this parent notification from a parent mouse message.

`causal-ui-evidence.json` retains the exact inputs, public structures and
selected built-in paint/message lines; `guest-tab-init.txt` and
`guest-map-handlers.txt` retain the bounded original disassembly. There were
284 selected observer records, zero suppressed, cap 2048. The broader API
entry log hit its 12000-entry cap; absence from that capped log is not
evidence. The observer copies existing diagnostics and guarded public
TCITEM/MSG/NMHDR bytes; it does not call guest APIs or modify guest memory.

## Authored diagnostic and repair decision

The run-owned deterministic `tab-operation.cjs` builds its own PE with
public imports, loads it using `checkLoadPeEntry(e.load_pe(n))`, and exercises
the actual published module on guest TIDs **1 through 16**. It uses no
original resources, GetProcAddress fixture, frozen function repair or
tracked scratch dependencies. Every call checks bounded return, exact
stdcall cleanup and stack guards.

On every TID, a valid image list is created, but SETIMAGELIST/GETIMAGELIST
does not round-trip it. Nine image-only insertions return
`[0,1,2,3,4,5,6,7,-1]`; item count is 8. An independent ordinary text tab
inserts successfully and counts 1. This is a retained **diagnostic RED**
against the image-list/ninth-item contract, not a repaired-test pass or an
image-paint/centering oracle. Results and generated PE are retained with
hashes. The fixture closes normally under its own 90+20-second supervision.

Supporting the guest's full image-only multiline tab, image geometry,
notifications and overview page routing is more than a proven one-operation
centering repair. I stopped without changing production or claiming usable
controls. There is no before/after repair, reversion, mutant, full-build or
postfix qualification. The missing image support is established; the
combined native-control/centering acceptance remains **UNKNOWN**.

## Identity, bounds and closure

All 46 original installed payloads, the manifest with 45 members, and common
4448 `stdole2.tlb` match 4448/5404 pins before and after. The source installer
remains absent. No source download/install, terms/config/census/save write,
private city inspection or alternate plot occurred.

Qualified Git source: `8cea9816f4a47f43369cf72c71cc69cb21e029ab`.
Canonical Node 24.18.1 compilation under the build lock, compiler/build
fingerprints and all **160 input hashes** pass. Actual served/browser module:
**2,819,267 bytes**, SHA-256
`5a5cb79c6404df5121ca6c8900633ef1427363dc7ed5fd9b64e13b0dc8b0e853`.
All **296 successful served responses** match pinned source/media/module;
launcher/supervision helpers match before/after. Read-only Git serving
excludes foreign/frozen WIP without rewriting the physical shared tree.
This module identity differs from 5456's earlier module. Later notes
publication is also distinct; no final-source execution or clean-tree claim.

Registration remains 100000 blocks, indexed desktop, default **512 MiB
Worker**, deadline clock, unchanged audio/render/isolation and private fresh
VFS. Every browser connection has `defaultViewport:null`; one launch, no
reconnect. Audio ends suspended; fidelity and performance are untested.

The original native scope lasts **117.756 seconds**, within fixed **720+30**.
Admission passes RAM >=2500 MiB and /home >1.5 GB; a nonblocking slot is
released. Native supervisor, actual tool wait, outer and lock waits return
0, `leaked:false`. Chrome exits 0 with both streams EOF; browser/server/
profile close. Host Stop acknowledges stopped and memory released, no
pinned memory. All **51 recorded process identities**, including compiler
and authored-fixture scopes, are absent. Runtime logs use closed regular-file
descriptors. Root/receiver/Chrome start identities are retained; historical
outer-shell and sampled-only descendant tokens are unknown. Complete
unsampled-tree discovery and independent nested audio/render ACKs are not
claimed. An offline verifier initially expected the screenshot's June title
at the later final sample; correcting it to the retained August title needed
no runtime retry or endpoint contact.

All automatic-review freezes, 5356 presenter/test, physical zzz1a/zzz2 and
foreign WIP remain untouched/unpublished; no frozen ownership is released.
Other parked originals remain parked. No workers/subagents, Telegram,
Python, Wine, Windows oracle, remote Boat box or public deployment. Box
ID/state/expiry/create/delete/stop receipt are all null. Evidence is sealed
with `result.json` last. This bounded task stops here.
