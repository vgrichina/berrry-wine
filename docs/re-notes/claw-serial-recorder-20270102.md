# Claw: serial full-memory recording and original consequence

Code commit: `cd11115709d27b52f36bfc6b9bce4fc1f8b702ce`. Evidence:
`scratch/runs/P2-claw-serial-recorder-20270102T1305/`.

The ordinary CLI now exposes the recorder's existing `--replay-scan-threads=0..4`
option. Zero selects serial full-memory chunk comparison; omission preserves
four scanner Workers. The complete memory shadow, heavy synchronization preset
and replay checks stay unchanged. No range or additional pure policy was used.
The earlier four-worker task refused allocation, so it supplies no measured
comparison or memory/performance improvement claim.

## Validation and original game

The focused regression validates actual CLI refusal before guest allocation,
shared-memory host alias writes, nested/reentrant calls and all mutable globals.
Serial 0, one Worker, four Workers and default recordings are byte-identical and
pass full memory/global replay. Normal pinned Node24 locked FULL also passes;
build/native exit0, no termination or leak. Tail 472a, compatibility aa89 and all
168 compiler inputs remain unchanged.

A fresh original restores the immutable earned 2525 checkpoint
`../P1-claw-earned-onward-busy-replay-20270102T1245/busy-model-earned.wasnap`,
SHA256 `374e56274efda111d40be47454ccda76f0446f47c70a7f720b39714b37ecc539`.
Its supported500,000-block/s clock model is retained. The seed has container
checks and actual ordinary load/continuation; independent A/C/R restore
qualification remains unverified. No game, capsule, HP or inventory patch.
Guest input/read-only state implements Windows98 emulator compatibility,
not real input capture.

Reviewed original images show Claw at the flag/blue guard, then scrolling
combat with the guard and lower rat. Health falls 90 to 40; score 22,800 and ammo 18
are unchanged. No new flag, kill, room clear or onward victory is claimed.
The first 30-batch input completes within its fixed 240 s ACK deadline after a
host observer reports 50 s pending. Later balanced inputs use six-batch segments;
no request is resent and no deadline extended. Final keys are up/pending0.

## Authentic capture and strict replay

| Property | Actual result |
|---|---|
| Window | 2525..2645 |
| Original guest clock | 19681751..19691469ms; difference 9,718 ms |
| Presentation-event denominator | main.frameEnds1840..1903; difference 63 |
| Logical/physical frames | unmeasured |
| Recorder | explicit serial0, zero scanner Workers, one gzip segment, complete END |
| Strict maintained Node24 replay | PASS, no loose/cross-build policy |
| Both endpoints | all 536,870,912 memory bytes and 6,312 mutable globals in EACH of 2 instances match the independent original journal |
| END hash | 1179704863 /1142300434 |
| Exact calls | 158,624 exports, 100,858 imports, 960 run calls |

The snapshot-prepared replay module is SHA256
`27922c0fd94635f428ca6d863af2f1234a52286e485296ed811dcf791c4e15a3`.
The original 63 presentation events are not logical frames or physical FPS.
CPU/FPS, quiet-host measurement, formal perf-suite qualification and audible
audio remain open. No benchmark box was created.

## Ordinary closure and preparation limits

Personally reviewed Escape/End Game/Yes/main-menu Quit/Yes and all six distinct
promotional pages end through ordinary Space. Guest ExitProcess(1) is followed
by CLI/native 0, exactly one awaited maintained finish, normal EOF/gzip/fsync,
no supervisor termination/leak and every tracked PID absent. Strict replay
likewise closes native 0 with all tracked PIDs absent. Minimum observed RAM is
3,075,289,088 B and disk 6,461,984,768 B; the unchanged 2.5 GB / 6 GB ongoing floors hold.

Two host-only preparation checks were corrected without a failed guest scope:
missing request/response directories before first RAW publication, and a
precheck that expected an optional absent report.error field to equal null.
The original report/journal and closed endpoints were never edited or retried.
Recovery, exact callers, full receipts and raw journals are retained in the run;
no source-tree or game-media copy.
