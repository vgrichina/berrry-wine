# LF2: earned Stage 1-1 clear and Stage 1-2, 2027-01-02

Original Little Fighter 2 v1.9 cleared all Stage 1-1 enemies, displayed **GO →**,
and advanced through ordinary movement to **Stage 1-2**. Ordinary Escape then
exited the guest with code 0 and completed the maintained CLI client normally.
Stage 1-5 was not reached. Evidence is retained in
`scratch/runs/P1-lf2-current-stage-wave-20270102T1120/`.

## Original route and combat

The successful fresh original started at 11:22:43 UTC on
`0a84b88a3aeef973039f0401bf00a27a22aef15b`. Its emulator runtime is unchanged
from P0 release `8bfc61a9f`; canonical module SHA-256 is
`472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`.
The original executable, installer and full stock index match the
[maintained media pins](little-fighter-2.md#provenance-and-license-boundary).
All 517 installed manifest files were present and hashed. The actual mounted
stock index was checked before stepping. No old snapshot was loaded.

Ordinary sequential menu input selected Stage, P3 Henry, Team 1, one John CPU
on Team 1, Stage 1 and Easy, then Fight. Direction keys, Enter attacks, Shift
jumps and ordinary Ctrl/direction/Enter combinations drove the fight. Longer
15-batch attack/release intervals made the guest reliably sample the input.
The retained queue exchange archive contains every actual input and ACK.
Original guest input and read-only actor observations implement Windows 98
game compatibility; they do not capture real-system input.

The following named captures were personally reviewed after their actual
capture acknowledgements. Paths are relative to the run's `fresh/` directory.

| Capture / batch | Original HUD and read-only actor observations |
| --- | --- |
| `04-stage1-1-combat-before.png` / 5101 | Stage 1-1; Henry and John HP 500 each; two bandits and one hunter, HP 37 each. |
| `05-bow-combat-after.png` / 5235 | Two opening bandits gone; remaining hunter HP 37; allies HP 427/477. |
| `08-left-facing-exchange.png` / 5737 | GO →; later enemy group farther east; allies HP 240/389. |
| `09-next-enemy-group.png` / 6037 | Despite its anticipatory filename, this shows **enemy Man: 0, HP: 0**, GO →, Stage 1-1. Only Henry and John remain in the active character records, HP 230/434. |
| `10-following-go-east.png` / 6262 | **Stage 1-2**; four new enemies, total HP 132; Henry/John HP 333/367. Stock stage scalar changed from 0 to 1. |
| `11-stage1-2-earned-before-escape.png` / 6263 | Stage 1-2 persists with ordinary combat active; earned production snapshot completed here. |

This establishes a complete first stage enemy clear and onward progression,
not merely arrival at a combat screen. CPU and human actions both contribute;
these observations do not attribute every individual hit to Henry. Actor reads
used the documented stock character records and stage scalar without writes.
No player, health, enemy, binary, media, unlock or guest-save edits occurred.

## Audio, snapshot and normal finish

Original DirectSound PCM rings are nonzero before and after combat; the final
sample contains 36 voice records, 8/16-bit mono formats and advancing guest
start times, with maximum ring peak 0.896087646484375. This headless CLI has no
AudioContext, so audible output and listening quality are unverified. No music
was fetched or generated, and no output audio recording was substituted.

The normal production `snapshot-save` command saved
`fresh/stage1-2-earned.wasnap` at batch 6263 with no refusal. The file is
16,277,014 bytes, SHA-256
`b96ac9561ea44c89a9fc84ff5597164686fd531239a9dd597f5c24fb3a88839f`.
Node 24's maintained snapshot reader verified chunk and trailer hashes and
decoded every host part. Its metadata binds the current module, actual batch
and CLI fingerprint. This is container integrity verification; no additional
original restore scope or deterministic continuation verification was run.
The run's `RECOVERY.md` gives the exact production load recipe and this limit.

At 11:29:46 UTC ordinary Escape down/up reached the guest, followed by resuming
the frozen loop. The guest logged `[Exit] code=0`. Maintained queue/client
finish returned `pass: true`, `completion: process-exit`, exit 0/null; stdout
and stderr reached EOF, finished gzip and were fsynced. The native supervisor
also reports exit 0/null, no termination and no leak. Owner, operator, driver
and guest PIDs are absent; the actual slot-1 lock was checked free. No host quit
or forced cancellation produced this successful exit.

Both admission and the running resource guard enforced 6 GB free disk and
2.5 GB available RAM, with an actual emulator-slot lock and finite runtime and
cleanup deadlines. Minimum sampled available RAM was 2,921,164,800 bytes;
minimum sampled disk was above 6.87 GB. This run measures compatibility and
progress, not wall FPS or performance. No remote box was created; box ID,
state, expiry and stop receipt are null.

## Earlier failed caller, preserved separately

The first original started at 11:13:04 UTC on P0 and reached stock Stage 1-1,
but the run-local caller sent invalid `{action:"keydown",code:39}`. The CLI
explicitly refused it; the caller cancelled its supervisor at 11:18:00.765.
Its receipt records `terminated: supervisor SIGTERM`; whole tool join was
143. It did not earn ordinary Escape or normal completion, even though its
child receipt contains exit 0/null. Its original inputs, failure and receipt
remain intact, and no stale endpoint was contacted again.

Host-only checks then exercised the actual parser and maintained input/queue
composition: malformed envelopes publish no queue command; canonical
`{cmd:"keydown:39"}` / keyup, step, capture and finish pass. ROOT's explicit
11:20:32 board authorization admitted the separate fresh original described
above, with new queue/session/clock and unchanged bounds. It uses
`tools/control-input-command.cjs` over `createQueueClient`. No maintained
runtime or test code changed in this task; this publication changes only these
LF2 notes. The failed first scope remains failed.
