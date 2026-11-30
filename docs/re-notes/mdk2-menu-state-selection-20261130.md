# Ordinary MDK2 menu state and selector repair

Evidence: `scratch/runs/20261130-mdk2-menu-state-selection/`. The selector
now checks original native menu state before arming and again before DOWN.
The one fresh original failed before input; New Game, difficulty, tutorial,
and aiming/firing remain unproved. No replacement original was launched.

The retained ordinary click at page (400,550) maps to guest (331,296), over
the center logo. Original `level0.lua` does not make this an opening action:
`Select2` requires `onbutton`, and `Select` requires nil `Level.freeze`.
Its five icon hit circles are centered at normalized (0.131,0.581),
(0.276,0.780), (0.725,0.780), (0.868,0.581), (0.920,0.910).
The center-logo coordinate is outside all five. The prior title had legal
text and closed wells, not an established New Game selection. Neither its
unrecorded Lua state nor the cause of the earlier Quit Enter is reconstructed.

Original `ButtonOnTimer` sets `mumbotime=1` and starts OPEN. The button00
OPEN callback highlights the selected button, sets its message, and clears
freeze. Original code at `4022a9..402385` separately advances idle float
`4b657c`, resets it when native input exists, and invokes `playdemo` above
10 seconds. A center click receipt or HECTIC loading does not identify a
New Game/difficulty callback. Numeric keyboard release is unchanged and is
not an open defect here.

The existing helper only called a caller-provided `validate`; its ordinary
driver accepted any nonempty observation text. A frozen title could therefore
arm and send Enter. Same-author regression tests fail against that old helper
and pass after the repair. `assertReady` requires startscreen, nil freeze,
selected zero, applied title scheme with no pending scheme, no pending load,
an active idle interval, and a separately reviewed New Game image. Medium
requires the actual diff menu, applied menu scheme, effective native showmenu
one, and a separately reviewed Medium image. A positive native Enter query
still means delivery only. The independent release, 15-second review,
250-ms DOWN, and 500-ms intent bounds remain.

`readMenuState` is a read-only, serializable observer for the actual main
guest Worker between slices. It reads original Lua tagged values/tables,
idle and level-load globals. Its layout is supported by original table
marker `443460` (nodes +8, count +12, 24-byte key/value pairs).
Tests use bounded original-layout synthetic memory, including unchanged
memory bytes, unknown/frozen/wrong selection/scheme/load cases, state drift
during independent release preparation, and raw/effective property separation.
Tracked tests do not depend on retained run folders.

## Single original and an author observer error

The immutable original ran 16:10:07.934–16:10:42.849 UTC. Served Git was
`103b140470b6ec002db0bbbb81473a195d2c1404`, WASM SHA-256
`9588e3339565e3e8854c7932667e9cb3ed367bda78abfb2c611444c9ac8757ee`.
All 277 existing media pins and the actual Worker module were checked.
No freshness fixture was repeated. The original executable remains SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
scripts.zip remains `cfdae6e7d02b1823a59d0b85aa8eaca2f057dbb27e7b86d9a7199fc069f642d8`.

Passive observations recorded `startscreen`, selected0, freeze1, title scheme;
`mumbotime` appeared at idle2.981 and disappeared at idle3.984. Freeze became
nil at idle4.496. At idle10 the next captured state had idle=-1, requested
level1, pending load1, and scheme/pending game. This establishes the actual
idle-demo transition much more specifically than the earlier HECTIC image.
The saved early root captures are black presentation during construction,
not personally established visible New Game or tutorial frames.

The author mistakenly required raw Lua `gamecontrol.showmenu==0` in this
attempt's readiness loop. It stayed nil, so the controller missed the unlocked
interval and sent no input. This repeats the distinction already documented
in `mdk2-native-selection-boundary-20261104.md`; it is an observer defect,
not evidence that MDK2 failed to open its menu. At the first UNKNOWN diversion
the process scope closed immediately. No later endpoint was contacted.

The final offline correction removes that extra New Game predicate, matching
`Level.Select`, and reads the effective native property for difficulty:
`436203` registers getter `441f80`; `442166` supplies object `5ce040`;
`441fa0` loads its +8 integer, hence `5ce048`. Raw nil is retained separately.
Original executable byte assertions and the actual retained unlocked-state
replay reproduce old gate FAIL / corrected gate PASS. The replay's image
review is explicitly synthetic; it proves no live selection. Final helper
bytes differ from the failed attempt, with exact hashes and recovery patch
retained. There was no live correction, retry, relaunch or deadline extension.

Focused helper/related MDK2 tests and native keyboard lParam checks pass;
`flock /tmp/wine-build.lock bash tools/build.sh` passes. No emulator input,
guest executable, media, configuration or numeric release code was changed.
All original processes and owned temporary/display artifacts were retired;
actual child waits/EOF and OS liveness checks are retained. No box was
created: ID, expiry and stop receipt are null. The requested gameplay outcome
remains incomplete, and this task stops after publishing the tested helper.
