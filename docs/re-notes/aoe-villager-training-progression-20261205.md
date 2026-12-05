# AoE villager training inspection interrupted, 2026-12-05

Evidence: `scratch/runs/aoe-villager-training-progression-20261205T223928/`.
The sole original restored normal S6988 with the exact retained module and
fingerprint. Town Center selection and the enabled **Create Villager (C)
(Food: 50)** tooltip were personally inspected. Training was never ordered;
no debit, production progress, new unit, population change or gathering result
is established. No emulator defect or fix was established.

## Exact route and observations

Module SHA-256:
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Snapshot remains the predecessor's
`aoe-hunter-food-delivery-cause-20261205T221623/ordinary/progress.wasnap`,
SHA-256 `386c08d109907d998b2641430a2c0c861e78da4c97599c4ea81b312fd3978fd1`.
The wood-delivery run's `ordinary/argv.json` is recovered unchanged:
app aoe1, screen640x480, batch200000, batch clock, tick50, same snapshot and
module, no probe/fingerprint override. Normal load reports6988,15726 pages,
two instances,19 parts. Full memory/global equality was not tested.

After restore, ordinary tick-ms200 and input budget20000 match the prior
continuation. Balanced consumed left input at320,180 selects **Hatti Town
Center600/600** at6993 (02). Balanced F11 toggles the clock display; hover
130,405 shows **Create Villager (C) (Food:50)** at6998 (03). The visible HUD
retains wood41/food256. Selecting475,235 identifies **Hatti Granary350/350**
at7003 (04), not a House or capacity display. No population/capacity UI
reading was obtained before interruption.

Read-only float searches are preserved verbatim in `ordinary/commands.jsonl`.
Exact food256/wood41 signatures returned no matches. A broader search found
one candidate at this process's WASM offset163075936: floats265.470642,40,
and +44=4. Its identity and capacity fields were not independently validated,
so these are **unattributed observations**, not a confirmed population or
correction to the visible HUD. Never reuse that process-specific offset.
No guest-memory writes, cheats, instrumentation flags or game-state edits
were used. Guest input implements emulated Windows APIs only.

## Precise blocker and closed scope

Native receipt: supervisor2184140 received **SIGTERM at
2026-12-05T22:41:58.651Z**, about92 seconds after launch. Sender UNKNOWN;
Node callbacks do not supply siginfo. Its600-second runtime deadline was
22:50:26Z. Disk trigger is null; minimum sampled free1,534,828,544 bytes
exceeds1.5GB. Thus neither configured deadline nor disk guard explains the
incoming signal. Preserve this distinction when investigating the sender;
no inference about game compatibility follows from this termination.

The child exits0, both output EOFs, native0/leaked:false. The final request
was fully acknowledged at7003. A later attempted local send was rejected by
its retired-scope guard **before request publication/transport**; no stale
quit, resend or second original occurred. Ordinary game quit was not reached.
All owned game/controller PIDs are absent and slot1 was reacquired/released.
The board watcher is stopped. A future separately authorized task should
first address the unexplained incoming supervisor signal, then validate
population/capacity before ordering training and follow completion/new-unit
selection. This assignment has stopped under its one-original restriction.

Fresh balanced-consumption fixture passed first: arrows37/39 and both mouse
buttons, persistent nonce, immutable atomic requests, max5 TOTAL guest batches
per request, ordinary quit, native0/bothEOF. All137 retained input pins pass
postflight. Source identity, Git binary diff and untracked source patch are
retained; no source tree or media copy. No WARP, new snapshot/save, worker,
Wine reference, benchmark box or CPU/canonical qualification. Box ID/state/
expiry/stop receipt are null. Documentation only; no build required.
