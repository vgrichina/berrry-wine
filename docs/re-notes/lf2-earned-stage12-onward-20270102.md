# LF2: verified Stage 1-2 restore, clears through Stage 1-3, Stage 1-4 loss

The earned Stage 1-2 capsule restores correctly under the current production
runtime. Ordinary play then cleared Stage 1-2 and Stage 1-3 and reached Stage
1-4. Both allies died in Stage 1-4; **Stage 1-5 was not reached**. Ordinary
Escape completed guest Exit 0, natural maintained client finish and native 0.
A healthy Stage 1-3 clear checkpoint is retained for continuation.

Evidence: `scratch/runs/P1-lf2-earned-stage12-onward-20270102T1145/`.
This is one gameplay task, including its initial production restore check;
there was no separate acceptance task or emulator source change. Guest input
and read-only actor/audio observations are Windows 98 emulator compatibility
work, not real input capture. No game, HP, enemy, binary, media or save patch
was made. The predecessor's malformed-caller scope remains failed.

## Exact current closure and restored equivalence

Before each native phase, all 168 compiler inputs matched current Git and
`build/watx-facts.json`. Canonical module SHA-256 is
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`;
compat is `aa89f56e497de76d414d939f3f7042b0c067e108124b9f3f6d19f202a155d520`.
The entire runtime/tools/tests/build source delta from P0's tested
`89bd818eacab5bbcf3ba4b984498d7d5effaabe5` was empty at launch on
`8953d7231e233c8bf7f080676a415aa4ea29ee08`. P0's normal locked FULL,
CI-scope and perf-report tests passed; the actual current closure was checked,
not inferred from a report-only successor's name. All 517 stock installed
manifest files and installer/executable/index pins were rehashed unchanged.
No code commit or new worker FULL is claimed by this documentation change.

The immutable predecessor capsule is
`../P1-lf2-current-stage-wave-20270102T1120/fresh/stage1-2-earned.wasnap`,
16,277,014 bytes, SHA-256
`b96ac9561ea44c89a9fc84ff5597164686fd531239a9dd597f5c24fb3a88839f`,
batch 6263. The production Node 24 reader authenticated its chunks/trailer.
Its saved fingerprint was used exactly:

```
--app=little_fighter_2 --audio-stats=100 --batch-size=100000
--clock=batch --screen=1024x768 --tick-ms-per-batch=200
```

The maintained `tools/snapshot-verify.js` reused that exact seed at 6263,
continued A and C to 6265, and round-tripped R at 6263. All three actual runs
returned 0. Full memory, all 6,311 mutable globals, all host parts and all
non-META chunks in each 26-chunk container agreed, as did 709 import crossings and their
digest. Both end PNGs have MD5 `e1e2deeba1b65a648180baa7f98ca20b`.
The verifier's native receipt is 0/null, no termination or leak; its tracked
PIDs were checked absent before gameplay launch. This establishes actual
runtime equivalence of the inherited capsule, beyond container integrity.

Fresh host-only wiring checks reused the maintained input/queue helpers:
malformed action envelopes publish zero queue writes; canonical balanced
keydown/step/keyup/capture and actual finish/ACK/EOF/fsync pass. The predecessor's
command loop and Escape/finish body were unchanged. Only setup loads the seed
and observes restored state instead of replaying boot/menu input.

The gameplay original restored the same capsule, with the entire actor query
at batch 6263 exactly equal to the saved predecessor observation. The initial
frozen PNG contained only the teal desktop before a new guest present; it is
not claimed as a rendered combat frame. The first post-input reviewed PNG at
6523 shows actual Stage 1-2 combat. There was no header/state rewrite or old
boot/menu route replay.

## Earned route and honest loss

Ordinary arrows and Enter attacks drove Henry/P3 with the existing John CPU.
Both contributed; individual enemy deaths are not all attributed to Henry.
These selected captures were personally reviewed after their actual ACKs:

| Capture / batch | Observed original consequence |
| --- | --- |
| `02-stage1-2-first-exchange.png` / 6523 | Stage 1-2; enemy HUD 2 men / 74 HP. |
| `03-stage1-2-east-wave.png` / 6898 | Stage 1-2, GO →; enemy HUD 0 / 0. Actor list contains only Henry HP 226 and John HP 363. |
| `04-following-stage1-2-go.png` / 7123 | Stage 1-3; new enemies, stage scalar 2. Henry HP 295, John HP 439. |
| `09-stage1-3-end-wave.png` / 8758 | Stage 1-3; enemy HUD 0 / 0, only two ally actor records. Henry HP 156, John HP 349. GO blinks, and is not visible in this particular frame. |
| `10-following-stage1-3-go.png` / 9104 | Stage 1-4; stage scalar 3, active new enemies. Henry HP 192, John HP 454. |
| `11-stage1-4-left-exchange.png` / 9482 | Henry is dead (actor HP -44); John is alive at 230 HP. |
| `12-stage1-4-john-continuation.png` / 9982 | John continues ordinary CPU combat, 244 HP; Henry remains dead. |
| `13-stage1-4-cpu-wave-result.png` / 10782 | Original Summary shows both players **Lose (Dead)**; ally HUD 0 / 0, Stage 1-4. John actor HP -61. |

After Henry's death the same responsive original continued for 1,300 batches
with no additional guest input. John fought further waves, then died. No new
original, load, restart, resurrection, health adjustment or success substitution
followed. The loss is the gameplay result; normal process closure below does
not turn it into a Stage 1-5 completion.

## Healthy later checkpoint

Production `snapshot-save` completed without refusal at batch **8759**, just
after the Stage 1-3 clear and before moving east:

- `stage1-3-cleared.wasnap`: **16,292,177 bytes**.
- SHA-256: `b2eaff011e5863930822028e63fb318504c51e5389f4b40d0ae1fd460a354929`.
- Current canonical module and the identical six-argument saved fingerprint.
- Production reader authenticates the complete container and all 22 HOST
  encodings; actual save status is in `reply-036.json`.

This new capsule was not itself restored in another original. Its container
integrity is proved; its runtime restore remains unverified. The initial
6263 capsule has the stronger A/C/R runtime proof above. `RECOVERY.md` gives
fresh-scope recovery requirements and exact arguments. No closed queue is
reusable. An early post-run generic codec inspection lacked runtime token
revival context and refused an opaque token; the retained caller note records
this inspection error. It was not a failed guest restore or emulator defect.

## Original input/audio and normal finish

Actual stdout records 82 Enter down/up pairs, four Left pairs, four Right
pairs, one Up pair, one Down pair and one Escape pair, with no final held key.
The guest's `check_input` consumed Escape down/up and then logged `[Exit] code=0`.
The completed queue exchange archive retains the exact commands and ACKs.

Original DirectSound PCM observations contain 38 nonzero voice rings at 7123
and 47 at 10782, maximum peak 0.896087646484375, with guest start times advancing
from the inherited observations. The earlier board shorthand of 36 rings was
the predecessor's count, not the new sample's count. There is no AudioContext
in this headless host; audibility/listening quality remains unverified. No
music was fetched, generated or substituted, and no new audio recording is
claimed.

At 12:02:24 UTC ordinary Escape and resuming the frozen loop earned guest
Exit 0. The maintained natural client finish reports `pass: true`,
`completion: process-exit`, actual child 0/null, both pipes EOF, finished gzip
and fsync. Native also reports 0/null, no termination and no leak. All owned
launchers/operators and tracked native/guest PIDs were checked absent; the
actual slot-1 lock was free. No old endpoint was contacted afterward.

SimCity's assigned next start occurred first. LF2 waited for Cave's actual
terminal receipt/PID retirement and free slot, then ran sequentially under
slot 1, maintaining the two-original cap. Finite detached native supervisors
and resource guards enforced 6 GB free disk and 2.5 GB available RAM. Minimum
sampled RAM across LF2 phases was 2,906,050,560 bytes; minimum sampled free disk
was 6,825,365,504 bytes. The coordinator's stricter fleet guard stopped two
other model workers during the verifier's transient RAM dip; LF2's own scopes
completed within their guards. This is compatibility/progress evidence, not
performance measurement. No box was created: box ID/state/expiry/create/stop
receipt are all null.
