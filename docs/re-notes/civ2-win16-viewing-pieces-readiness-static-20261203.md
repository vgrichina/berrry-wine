# Original Civ II Win16: Viewing Pieces and end-turn readiness

**Next supported ordinary action: open View and select Move Pieces, if that
entry is available.** The original resource advertises `v` for the same mode
switch. Do this once, then inspect the resulting status/prompt. It is a request
to resume unit selection, **not a guaranteed transition to an end-turn prompt**.
The original automatically returns to Viewing Pieces when no eligible unit is
found. Viewing Pieces and end-turn readiness are separate state dimensions;
the former alone neither proves readiness nor establishes an emulator defect.

Run: `20261203-civ2-win16-viewing-pieces-readiness-static`, 2026-12-03 UTC.
This is CPU-light, read-only compatibility engineering on the original Windows
guest binary/resources, solely to learn what Wine Assembly must support.
No game, browser, WASM, build, replay, timing, Boat, download, worker, guest write,
forced call or patch was used. Existing Return/P+35/P+39/USER113 findings remain
in the [character contract](win16-return-character-translation-contract-20261203.md);
they do not diagnose this earlier UI-readiness boundary.

## Existing observation and exact history

I personally inspected the original run's `14-before-enter.png`,
`15-earned-prompt.png`, `16-prompt-check.png`, and `17-final-prompt-bound.png`
in place. All four show Washington on the American Map, 10,000 People,
4000 B.C., 50 Gold, and **Viewing Pieces (Grassland)**. None shows
`End of Turn (Press ENTER)` or an active unit's name/movement allowance.
Map pixels change between samples; these are sparse observations, not proof
of continuous absence or an internal stuck state. The filename
`earned-prompt` does not establish that its intended prompt appeared.

The exact launch argv/environment and all sixteen requests/completions are
retained in this run's `prior-command-history.json`, read from the earlier
run's originals. The successful launch uses `tools/web-input-probe.js`,
`--app=civ2_win16`, `--viewport=1000x800`, and short disk-backed
`TMPDIR=/tmp/c2t-UPLmnv`. Requests 0–10 traverse language/heralds, Escape
intro skip, Load Game/TUTORIAL.SAV, difficulty confirmation, tutorial advice,
Orders/Build New City, Washington and production selection. Request 11 is:

```text
canvasclick:0.33,0.783
canvasclick:0.73,0.97
shot:.../13-barracks.png
canvasclick:0.935,0.86
shot:.../14-before-enter.png
```

Requests 12, 13 and 14 contain only waits of 1500, 1700 and 5000 respectively
and captures 15, 16 and 17. Request 15 is normal quit. No mode-switch action,
unit order or Enter follows city exit. These are historical controller waits,
not performance measurements. The earlier pre-page browser startup failure
was not revisited; the [short-temp note](civ2-win16-shorttmp-browser-turn-20261203.md)
documents the successful route and its cleanup.

## Original-backed mode and action map

Original media remains at
`test/binaries/candidates/civilization-2-win16/cd/CIV2/`.
`CIV2.EXE` is 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
Six inspected originals match the earlier run's pins: EXE, MENU.TXT,
LABELS.TXT, GAME.TXT, TUTORIAL.TXT and TUTORIAL.SAV. All addresses below are
**original NE segment:offsets**, never assumed loaded selectors or WASM bases.
Retained disassembly annotates NE relocation targets; unrelocated FAR operand
placeholders are not actual call addresses.

| State/action | Original evidence and interpretation |
| --- | --- |
| Viewing Pieces | LABELS.TXT line 27, label index 10. `17:1078–109e` selects index 10 when word `92:0004=0`, then calls the label lookup `55:0203`. |
| Moving Units | LABELS.TXT line 26, index 9. The same selection uses index 9 for nonzero mode. `17:1133–1160` draws active-unit details only for mode **1**, a nonnegative `78:8b7c`, and nonzero `78:90dc`. Do not generalize every possible nonzero mode to a valid active unit. |
| View → Move Pieces | MENU.TXT lines 27–30, `&Move Pieces|v`. Command-table word `0x301` at `19:15ea` maps to `19:0f7b`, a relocated call to `33:36c7`. The values are static bindings, not a proposal to inject WM_COMMAND. |
| View → View Pieces | Same resource, `&View Pieces|v`; table word `0x302` maps to `19:0f83`, calling `33:34fc(0)`. `33:3520` writes mode 0, `33:3542` clears `78:90dd`, then refresh calls follow. |
| Advertised `v` toggle | Five-entry character table `11:1ae8` maps comparison value `0x56` (V) to `11:1a39`. If mode is 1 it calls `33:34fc(0)`; otherwise `33:36c7`. This supports the resource's shared toggle. It does not claim delivery in the closed browser route. |
| Menu mode state | `19:2551–259a` passes mode==0 for item `0x302`, mode==1 for `0x301` to the same menu-state helper. Live enabled/checked appearance was not captured; inspect the visible menu before selecting. |
| Ordinary unit orders | MENU.TXT lines 59–64 supplies Fortify `f`, Sleep `s`, Activate Unit `a`, Wait `w`, Skip Turn `SPACE` (Disband is Shift+D). These are unit actions, not global end-turn accelerators. TUTORIAL.TXT lines 51–59 explicitly distinguishes arrow movement and Orders commands. |
| Wait versus Skip | Unit-key table `11:17a7`, **18 entries**, maps W to `11:1696` → `20:0024`; that routine sets unit-record `+4 & 0x4000`. Space maps to `11:1660` → `20:0000`, which calls `39:0e20` with current unit and direction -1/flag 0. No claim of identical effects: MENU.TXT names Wait and Skip Turn separately. |

The executable has no RT_MENU or RT_ACCELERATOR resources (types present:
1/2/3/5/12/14). The text file's shortcut labels and the original program's
dispatch tables support these commands; they are not evidence of a Windows
accelerator-table Return command. No alternative end-turn key is prescribed.

## Why Move Pieces can return to Viewing Pieces

`33:36c7` is a unit-selection/resume routine, not an unconditional mode setter.
When changing mode, `33:3702` sets mode 1 and `33:3711` clears `78:90dd`.
It tests the current unit with `37:23f0`; failure calls `33:355e`, which asks
`37:2559` for a replacement and stores the result in `78:8b7c`.
`33:36b7–36c1` calls View Pieces when this result is negative. The subsequent
validation in `33:3731–3768` also falls back to View Pieces for a negative,
out-of-range or ineligible selection.

The eligibility predicate `37:23f0` requires an index within `78:8b94`,
coordinates within the map dimensions in segment 80, matching owner selection,
order byte not 2 or 3, and nonzero `37:02ba(unit)`. That last helper returns
`max(0,37:00ab(unit)-unit[+8])` for the 0x1a-byte records at `77:10b0`.
This supports a remaining-movement test; numeric order values 2/3 and every
modifier inside `37:00ab` are not fully named here. Replacement selection
also skips record `+5 & 0x40` during its first candidate pass
(`37:2614–2635`). This is a bounded predicate map, not a complete unit AI or
all-orders specification.

Therefore an empty eligible queue can legitimately produce mode 0. The four
screenshots cannot distinguish that from deliberately viewing the map while
units remain, or from some other pending UI/wait condition. They do not prove
the tutorial contains zero remaining units or that founding consumed its last
eligible Settler.

## End-turn readiness is a separate predicate

The outer original loop `33:3f3e` initializes `78:8b7c=-1`, calls the resume
routine and sets `78:90dc=1`. At `33:40ab–40be`, a negative selection sets
`78:8b6c & 1`. An active nonnegative selection instead clears that bit at
`33:4143`, then takes the unit wait path. At `33:411b–4155`, the loop sets
`78:90dd=1`, clears `78:8b6c & 2`, and chooses active-unit wait `33:3c15`
or no-unit wait `33:3ea5`. The latter continues only while `90dd`, `90dc`,
`90da` are nonzero, mode is **0**, and the compared `8b94` value is unchanged.
Changing mode or clearing the wait byte allows reevaluation.

The [existing prompt analysis](civ2-win16-end-turn-static-20261202.md) supplies
the independently checked draw contract at `17:041b`: `88:0215=0`,
`78:90dd!=0`, `88:0214!=0`, `78:8b6c & 1`, and positive signed rectangle
height `88:020e-88:020a`. The label indices 27/28 are End of Turn/Press ENTER;
the latter also depends on the draw routine's local suppression value.
**Mode 0 is compatible with displaying this prompt.** Switching to Move Pieces
may merely wake/reselect and return to Viewing Pieces; observing Moving Units
is not a necessary end state for a zero-unit queue.

None of these words/bytes was observed in the short-temp browser run.
Prompt absence cannot identify which predicate failed. Existing Return
release-path findings are downstream of readiness and were not extended here.
No completed year, Barracks production or emulator correction is claimed.

## Next bounded ordinary UI route and exact unknown

For a future authorized ordinary route that has reached the same city-exit
screen, use the existing successful short-temp launch/route, inspect the map,
then open **View** and capture its actual menu state. Select **Move Pieces**
once if available. Prefer the visible menu to guessing a click coordinate or
blindly toggling; `v` is the documented equivalent, not a second fallback trial.

1. If the end-turn instruction appears, stop at that readiness landmark.
   An Enter/turn experiment is separate downstream work.
2. If an active unit name and Moves value appear, inspect its Orders menu.
   To finish that unit's turn without moving it, choose visible **Skip Turn**
   once if enabled, then capture the consequence. Wait merely postpones a
   unit and is not the selected route. Stop on the prompt or on the next
   active unit; the remaining unit queue then becomes the missing observation.
3. If Viewing Pieces persists with no prompt, retain at most two post-action
   captures over a five-second observation bound, then stop. No repeated toggle,
   alternate key or speculative emulator patch follows.

This continuation is bounded to one mode selection and at most one unit order;
it was **not executed**. The first missing visible observation is the View
menu's actual state and the consequence of its Move Pieces selection. If it
falls back without a prompt, the exact unresolved internal boundary is
selection/loop reevaluation → prompt draw predicates: current mode, selected
index/eligibility, `8b6c` bits, `90dc/90dd/90da`, and the segment-88 visibility
and rectangle predicates. Those require a separately authorized observation,
not inference from these images. A real Windows reference, if needed, must
come from the owner; Wine was not used.

## Validation and recovery

`node scratch/runs/20261203-civ2-win16-viewing-pieces-readiness-static/check.cjs`
passes eleven exact instruction-byte checks, five dispatch bindings, label
indices, six original hashes against prior pins and sixteen original command/
completion records with no Enter request. `read-pins.json` also pins the four
reviewed images, prior console/result/launch and static helper sources in place.
`final-spans.asm.txt`, `static-checks.json`, the earlier exploratory excerpts
and command history retain the decisive evidence without copying media.
The first JS check assumed an unexported resource helper; a local resource-table
reader corrected that TypeError and the check passed. No guest was launched.

Git plus `relevant.diff` preserves any helper/original tracked differences;
`own-note.patch` recovers this note and publication records identify its commit.
Only this note is committed. Documentation-only work requires no full build.
The repository-wide evidence checker reports unrelated existing errors; its
raw output is retained, and this run's own artifact containment/hashes are
checked separately. Evidence remains below 20 MB, actual free /home above
6,000,000,000 bytes. References are originals in place, not artifact copies.
`result.json` is written last after publication and cleanup. No task runtime,
slot or temporary directory was created; the board watcher is closed. No box
was created: ID, state, expiry, creation/deletion and stop receipt are null.
No automatic-review rejection occurred. Ownership is released and work stops.
