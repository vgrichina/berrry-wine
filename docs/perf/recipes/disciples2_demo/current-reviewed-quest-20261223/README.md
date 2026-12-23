# Disciples II reviewed quest route — December 23, 2026

The fresh current-browser route reviewed The Search for Timmoria setup, actual
map movement20→16→0, battle victory withXP+25, persistent post-battle78/150HP,
questQuit/Yes to live menu, then separate mainQUIT through both original promos
and ExitProcess0/unforced host retirement. A separate persistent XP total was
not exposed. No snapshot/save was earned; CPU/FPS are null and this remains
**unready for performance measurement**.

See [findings, provenance and closure](../../../../re-notes/disciples2-current-reviewed-quest-20261223.md).
Evidence: `scratch/runs/P1-disciples2-current-reviewed-quest-20261223/`.
The successful namespace is `reviewed-original/`. Earlier `original/` failed on
an inline PNG control-line overflow; its failed joins and unknown Chrome receipt
remain unchanged. It has no victory/Quit credit and must never be contacted.

`route-inputs.json` preserves all actual ordinary commands and image review
references. It is recovery knowledge, not an automatic coordinate schedule.
Each new returned current image must be personally reviewed before dependent
input. Coordinates refer to the recorded1000×800 browser and current visible
controls. An acknowledged click or plotted route does not establish movement.
The transcript retains transition waits, ineffective clicks and exact observations.

Recovery uses the visible debug/candidates picker, search Disciples, choose the
DisciplesII row, review Program selection, and visible Launch. Follow current
quest/race/lord/story controls. On the map, select leader withTab, plot then
confirm open ground, plot the human encounter and positively identify Continue
move by its visible tooltip. Review each battle target and enemy phase. After
victory, inspect leader inventory for persistentHP. MapEscape opens Options;
hover Quit game, click, review and hover Yes before confirming. Main-menuQUIT
is a separate action; review each promo beforeEscape. Verify host-only normal
retirement before a separate queue finish. Never query dead guest Workers.

`capture-file.cjs` is the tested run-local complete-native-image writer. Call
`captureNative({evaluate,directory,name})` from the browser helper; `evaluate`
is its existing bounded read-only page evaluator. It writes the full native
`#screen` PNG with fsync and returns small metadata. Return that metadata through
the queue, never the base64 PNG. The original1MiB reply/evaluation/startup/runtime
bounds remain unchanged. Authored >1MiB-image and failure-closure proofs are in
the evidence; this is a caller remedy, not an emulator production fix.

Restore media by reference using the findings' exact128-payload/127-row pins;
stream hashes and avoid media copies/downloads. Reconstructed inventory is not
an original extraction receipt. The module was reused by reference only after
all188compiler reads/165WATfacts matched current published source; do not adopt
the dirty physical build or foreign WIP. Runtime recovery also needs a fresh
ROOT admission, current guardian/roster, free disk/RAM and actual weighted leases.
The retained native owner/browser/client helpers document the supervised
3600+20 contract and cleanup, but closed worker endpoints are never reusable.

No CLI substitute, guest state/settings write, timer bypass or unsupported
browser snapshot export was used. This directory is not a runnable perf-suite
entry and makes no busy-scene speed or release qualification claim.
