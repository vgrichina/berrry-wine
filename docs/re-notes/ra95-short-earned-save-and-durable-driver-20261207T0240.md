# Red Alert barracks destruction preserved at S33190

Run `scratch/runs/ra95-short-earned-save-and-durable-driver-20261207T0240/`
completed the requested short durable recovery. This is Windows 98 emulator
compatibility engineering using original game inspection and ordinary guest
input. The barracks destruction repeats previously credited progress; the new
result is its durable checkpoint, not another destruction credit.

The engine saved **S33190** immediately after `click:292:91` and exactly 900
advances from canonical185852 S32290. The prearmed ordinary snapshot request
was `33190+40`; it saved at its first batch, without refusal or slide, before
the final step ACK and before any follow-up control request. The snapshot is
`earned.wasnap`, 11,526,709 bytes, SHA-256
`33b65b1721bf6b4dc0c9dda06c4e95be4eda24f897d76f3f13bcdbbb33cdbfa5`.
Container/chunk hashes validate, all 19 host parts are present, and the file
was fsynced. The personally inspected same-batch `02-earned-saved.png` shows
the barracks gone and the second enemy structure still standing. Mouse mask
is zero, physical keys are released, and the input queue is empty. No second
building prefix, optional new order, extra advance or restore verifier ran.

The task-local controller now starts detached with disk-backed output and no
foreground stdin dependency. It owns the persistent pipe driver, sequences
requests, observes child close and both pipe EOFs, finishes gzip, fsyncs the
log/journal/closure receipt and directory, then exits. Its signal handler
requests ordinary quit after any pending command; no foreign process group
is signaled. Fresh normal and signal fixtures used this controller, each
survived the foreground tool returning, and each completed ordinary quit,
child join, both EOFs and finished/fsynced gzip. Independent polling recorded
the owned controller's separate session/group and final PID absence. These
fixtures establish this task's launcher behavior; they do not establish
survival of SIGKILL or identify the prior signal sender.

Exactly one original launched after the prerequisites passed. It used the
retained original module `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
and twin `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`,
absolute Node24.18.1, original settings, media, batch clock and authenticated
275-source host closure. Git plus retained patches reconstruct every source.
All 57 available input pins passed before and after the run. The same three
missing, unused ancestor snapshots are explicitly listed in
`unavailable-ancestors.json`; no historical recipe or pin was changed.
Before any input, S32290 resaved with exact MEMM, every GLOB, all 19 HOST
chunks and DIGS; META differed only in `savedAt`. The baseline PNG was also
byte-identical to canonical185852.

The original used actual weighted slot **2**, a finite 900-second queue and
2700-second native limit. It performed 900 advances, one inherited click and
two PNGs. Ordinary harness quit returned normally: native and driver exit 0,
both levels of output pipes reached EOF, and gzip finished/fsynced. All seven
tracked OS PIDs across the original and fixtures are absent. Their slot
descriptors are closed; foreign holders were untouched. The authenticated
runtime explicitly joins its two desktop Workers after terminating them
(their retained Worker observations report exit 1). The minimum sampled home
free space was 4,488,491,008 bytes. The reconstructible temporary source
transfer was removed by the runtime entry's cleanup.

Concrete recovery is `recovery.json` and `earned-recovery-recipe.json`: in a
fresh authorized scope, reconstruct the authenticated original host and use
the new S33190 checkpoint with the same module/settings/argv, fresh output
paths and finite admission/runtime bounds. No fresh restore of this new
checkpoint was attempted. Current source is not qualified by this retained
original runtime. `restore-proof.json`, `earned-snapshot-proof.json`,
`fixture-proof.json`, `postflight-pins.json` and `closure-proof.json` retain
the assertions.

The earlier 0220 foreground exit 143 remains **sender UNKNOWN**, with its
missing native/EOF/gzip closure evidence unchanged; it is not an emulator
defect established by this task. No old process scope or endpoint was
reopened. Historical failures, rejected actions and their parts, foreign WIP,
shared recorder and qualifier remain unchanged. No maintained source changed;
the task-local harness fixtures were the focused checks, and no build was
needed for this documentation-only publication. No WARP, profile, benchmark,
Boat box, worker or deployment ran. The per-app perf-suite entry is
`scratch/perf-suite/red_alert_95_demo/short-earned-save-and-durable-driver-20261207T0240.json`;
CPU/FPS and box ID/state/expiry/stop receipt are null. Publication and ownership
release precede `result.json`, written last.
