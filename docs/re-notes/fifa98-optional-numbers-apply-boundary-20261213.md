# FIFA98 optional Player Numbers flow and current-review boundary (5080)

Task `FIFAApply5080`, evidence run
`fifa98-applied-visual-indicators-first-control-20261213T5080`, changes the
actual exported run-only `options-apply.cjs` used by `visible-ui.cjs` so that
Player Numbers On is optional. The required Apply/reopen and marked-player
control goal remains **incomplete**: the sole original stops before Friendly
activation, without reaching Options. This is emulator guest input/rendering
compatibility engineering; no emulator RED or production fix was established.

The Options helper allows one optional Player Numbers activation. Recognized,
settled no-effect returns a recorded status when Visual Indicators remains On;
it continues to the visible footer checkmark, ordinary Pause Menu, Options
reopen and final Apply. Persistence requires Visual Indicators On, and records
the actual reopened Numbers value. Required unknown values remain pending for
fresh observation or authorized exact-current visual review; stopped scope,
cancellation and the primary deadline still terminate. There is no Numbers
retoggle loop or config, asset, candidate or guest-memory write.

Six finite tests invoke the actual exported UI/Options helper: Off → Unknown →
On, delayed redraw, required settled no-effect, optional Numbers no-effect →
Indicators On → Apply → Reopen with Numbers Off → final Apply, required
persistence failure, and cancellation with balanced release. All pass. The
separate exact-current uncertain visual-review test passes with zero DOWNs.
5068's passed navigation/transition, strict clock-glyph and opposed-direction
release checks are reused with unchanged helper hashes. These are simulations,
not guest persistence or marked-player control evidence.

The sole original serves published `6f1147e0095e19ac3146b71bb8d023d7797553a4`
and canonical module
`40747628c9939f7fa0f0a80185a7f01866726fc9b7392e06e1a530a14fb07ca5`.
Node 24.18.1, 160 source inputs, nine compiler inputs, 231 media files,
manifest, LoadPE caller gate and postflight hashes pass. Normal emulator
defaults, private VFS, Worker 512 MiB, expanded cache, running audio,
deadline clock, default CPU/backend, inherited SwiftShader bootstrap and
`defaultViewport:null` remain. Slot 1 is admitted at 12:32:32.816 UTC with the
fixed 480-second primary deadline and 30-second Stop reserve.

Natural startup reaches Demo Match; Escape opens Main Menu and the first
balanced 650 ms Main activation advances to Match Select. Highlighted Friendly
is visibly correct, but the advisory classifier rejects it. The exported
ordinary-review fallback is entered. Authorized exact-frame reviews confirm
Friendly at page `(430,375)` with current mapping, but subsequent whole-page
hash equality fails while the EA SPORTS tile and debug area change outside the
menu target. Earlier disputed screenshots were overwritten by the existing
single-current-frame retention; the individual review hashes are recorded in
`review-history.json`, with that limitation explicit. The final disputed frame
is retained separately.

That final current frame visibly shows **Connection Terminated** over Match
Select. Human review declines continuation, and the original is stopped.
`friendly-balanced.json` is absent, so no Friendly DOWN is claimed. No second
original, retry after closure, controller assignment, Player Numbers activation,
match direction, pass, shot or kickoff S follows. The dialog's underlying cause
is unknown; neither an emulator fault nor a required Options persistence
failure can be inferred. The run-only optional Numbers change has finite-test
coverage but no original validation.

The original closes at 12:36:28.736 UTC, before its primary deadline. Native,
outer and launcher exit 1 record the review decline, with null signals,
no native termination cause and no leak. Chrome exits 0. Stop acknowledges
memory release, all recorded keys up, empty public input queue, zero mouse
mask/capture and no pointer lock. Server/profile closure and sampled recorded
PID absence pass. Individual runtime/render/audio ACK, separate native EOF and
independent forced-retirement verification remain null; the raw forced field is
an empty object. CI remains unverified. No Boat box was created: box
ID/state/expiry/create/delete/stop receipt are all null. All frozen actions,
including 4840, the entire 4896 batch, exact 5008 removal and exact 5056 rejected
removal, remain untouched.

Selected evidence: `options-checks.json`, `human-review-checks.json`,
`reused-checks.json`, `original/match-select-before.png`,
`original/connection-terminated.png`, `original/raw-final.png`,
`original/failure.json`, `original/stop.json`, `review-history.json`,
`executed-postflight-pins.json`, `closure-audit.json`, `owned-helpers.patch`,
`RECOVERY.txt` and `result.json`.
