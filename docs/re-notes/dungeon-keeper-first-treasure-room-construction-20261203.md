# Dungeon Keeper first Treasure Room construction — 2026-12-03

**One ordinary room-building click debited 50 gold and changed the selected
Treasure Room counter from ×0 to ×1.** Personally reviewed captures show
5000 gold before construction and 4950 afterward, retained through batch407.
This establishes a concrete gameplay consequence beyond reaching the first
objective. Tutorial progression remains unknown: the first objective is still
visible. No emulator defect or source change is established.

This is input/rendering compatibility inside our Windows 98 WebAssembly
emulator. Ordinary relative mouse movement and balanced button controls drive
the original demo; passive cursor reads only guide those movements. There are
no guest writes, forced calls, patched saves, synthetic progress or real-user
input capture.

Evidence: `scratch/runs/20261203-dungeon-keeper-first-treasure-room-construction/`.
Context: [demo route](dungeon-keeper-demo.md),
[previous objective capture](dungeon-keeper-current-objective-glyph-capture-20261203.md),
Dashboard strategy task `T-5289186c-5512-4022-ba58-e57ad13604a8`.

## Live selection and consequence

- **290, `arrival290.png`:** same live dungeon/5000 gold and visible first
  objective as the previous original route. All164 maintained route requests
  match the previous run after capture-path normalization.
- **333, `treasure-hover.png`:** small relative movements reach software
  cursor (21,297). The live tooltip explicitly reads **Treasure Room** on the
  first room icon. This identifies the icon from the game screen.
- **373, `selected-floor.png`:** one balanced icon click, then small relative
  movements to (251,322), beside the heart. The selected room panel shows ×0
  and price50; the floor tooltip reads **Claimed area**, with a green placement
  outline. Gold remains5000. This identifies eligible floor from live evidence.
- **391, `first-room-tile.png`:** one balanced construction click at the
  unchanged cursor position changes gold to **4950** and the counter to **×1**.
  The building position is partly obscured by the objective panel; the debit
  and counter change are the strongest visible construction evidence.
- **407, `final-room.png`:** cursor moved aside to (206,253); gold4950 and ×1
  persist. The same objective remains visible. No complete tutorial, further
  room expansion, creature behavior or sustained playability is claimed.

Both selection and construction use Win32 mouse down at the renderer's current
host point, step3, mouse up at that same point, step3. Relative motion uses
at most10 guest counts per axis per action, with passive original software
cursor reads between steps. No absolute cursor jump is used for gameplay.
No font/glyph/source investigation or broad trace was repeated.

## Preserved baseline failure and verified closure

The original **batch288 tutorial assertion still FAILS**, with
`bottomOrange=262`. `baseline-failure.json` and the maintained diagnostic ledger
retain this unchanged assertion. The maintained cleanup route releases Right
and reaches290; this task's construction controls then run in that same live
process. Later captures do **not** make the288 assertion pass. Controller/native
exit1 preserves the baseline failure; actual CLI exit/close0 is separately
recorded. Route readiness and the later construction consequence are separate
observations.

All380 controller commands have successful replies; mouse down/up is balanced.
Explicit quit ACK, stdin finish, child close0 and both output EOFs were actually
observed. Native supervision reports `leaked:false`, no termination or poll
error; all recorded route/supervisor/CLI PIDs are absent. Weighted slot1 was
released. No closed endpoint was contacted and no route was restarted.

Full ordinary `flock /tmp/wine-build.lock bash tools/build.sh`, maintained
`test/test-control-session.js` and `test/test-cli-di-mouse-control.js` passed.
The build lock was released before the original game. The maintained CLI mouse
check ran before gameplay slot admission; that check's scope is separate from
the single original Dungeon Keeper route.

Tested Git was `1c441ea3f99367d518537d6688b864d372d4e8e7`, qualified
Node24.18.1, canonical module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Strict compiler provenance, binary source diffs, actual CLI compile/read audit,
original168 input pins and CLI-mounted27 standard inputs including System.fon
are retained. Postflight verifies no admitted input drift. No module/media
copy was made; recovery uses the recorded Git, source patches, compiler input
facts/provenance, existing original input paths and SHA-256 identities.

Bounds: finite600s slot queue; actions1100s, ACK180s, independent1150s termination,
CLI1200s/2000 batches, native1240s plus30s cleanup; ≤700 commands and step≤2000.
The registered app has `bigMemory:false`, so it takes one weighted slot.
Minimum sampled native free disk was7,027,265,536 bytes, above6GB.
Five selected gameplay captures and small baseline diagnostics are retained.

Only this note is published. There was no speculative repair, threshold change,
browser, WARP/replay, performance measurement, download, Boat box, worker,
deployment or automatic-review rejection. Box ID/state/expiry/create/delete/
stop receipt are all null. Evidence/result metadata is finalized last;
ownership and owned processes are released, then STOP.
