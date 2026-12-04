# LF2 stable-host GetMessage witness, 2026-12-04

**Retrieval remains UNKNOWN after exactly one short original-game restore.**
This is keyboard/message API compatibility inside the Windows emulator for
original LF2, not real-user input capture. Evidence:
`scratch/runs/20261204-lf2-stable-host-getmessage-witness/`.

Fresh host assessment preceded launch. Against the successful
`20261204-lf2-single-pulse-dispatch-trace` admission, only
`lib/filesystem.js` and `lib/host-import-sigs.generated.json` differed among
287 current runtime dependencies. The former adds existing-file/missing-parent
CreateDirectory refusal, nonempty RemoveDirectory refusal, a stateless contents
helper and two stateless error queries. The latter adds only those two import
signatures; every prior signature is unchanged. The retained module imports
neither new query. VFS restoration assigns its saved directories/files directly;
these edits add no mutable snapshot holder, part or schema change. Input routing,
API logging and LPMSG decoding match the successful host identities. Directory
owners had RELEASE; the concurrent EOF worker declared production read-only.
`host-changes-since-success.patch` and `host-compatibility.json` retain this
assessment, including its scope. It establishes compatibility for this bounded
restore, not general equivalence of old and new filesystem semantics.

Fresh immutable hashes were established, assessed without refresh, then checked
again by the exact prior controller before launch. The consumed-source preload
verified 152 compiler inputs and reported no change; 811 admitted source,
module/checkpoint and media/pin identities also remained unchanged afterward.
Current filesystem SHA-256:
`0a090c674f9a03462df851bd615b034222a82874e952b0f12cd95fc98244df30`;
current import-signature SHA-256:
`fb67c2e6276d3ceab0d82cb1ac348daa4a63008de5af883b9ebb6db04f73cd90`.
Current-source identities and patches are distinct from the retained module's
acquisition commit/patches; current WAT/build output was not substituted.

The exact retained base module SHA-256 is
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
its generated twin is
`1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`.
Checkpoint SHA-256 is
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`.
Checkpoint1131, schema `e3e00e329920801b`, all 19 parts, execution fingerprint,
517 media pins, original EXE/installer and reduced index passed static admission;
production restore then succeeded with its ordinary checks. Trace imports
`log`/`log_api_exit` and required existing exports were verified. One assessment
script initially had a CommonJS `exports` identifier syntax collision; it was
corrected before assessment execution or guest launch. No admission pins changed.

The controller is byte-identical to the previous proposed retrieval controller:
released8, one S down/step2/up/step2/step2/quit plan, PNG/living-fighter gate,
per-command deadlines, terminal/pipe checks and no resend. The reviewed 800x600
opening at batch1139 showed standing P2 and Com with positive HUD life; P3 was
prone. Only `--trace-api=GetMessageA`, batches1138..1145, was enabled alongside
the existing host input trace. No additional probe was introduced.

Exactly one down and one up were queued and acknowledged. Existing host tracing
records down dequeue at batch1139 with message0x100, wParam0x53,
lParam0x1f0001, and up at1141 with message0x101, wParam0x53,
lParam0xc01f0001. Both routed to focus hwnd0x10001. Key ACKs alone prove queuing;
these dequeue/focus records establish only the host boundary. There are **zero
GetMessageA entry/exit records and zero dispatch-input records** in this run.
No original caller return0x4392da, positive EAX and output MSG
`{hwnd:0x10001,message:0x100,wParam:0x53,lParam:0x1f0001}` witness was collected.
Even that witness would prove only guest retrieval/removal. Loaded binding,
wndproc completion, action sampling, attack and damage remain UNKNOWN.

The hard maximum ended execution at batch1145 during final-two, before its ACK.
The last step ACK was1143 after key release; the pending step reached the cap
(the runner reports 14 samples/1145 batches). Thus the planned final PNG and
quit were never issued or acknowledged. This is recorded as incomplete controller
completion, not a fully ACKed quit route. At the actual child-terminal receipt,
the controller retired all queued commands and never contacted the stale endpoint.
No repeat, larger window or alternative route followed.

The native supervisor used a process group with pdeathsig, active60s,
supervisor80s and cleanup90s bounds. Controller close was17,376ms; actual child
and wrapper exited0, both output pipes closed, tracked child PID904803 was
absent afterward, and supervisor `leaked:false`. Weighted emulator slot1 was
released; sampled free disk minimum10,236,932,096 bytes exceeded6GiB. The owned
board watcher was terminated and joined (143). No browser, benchmark, Boat box,
worker, Wine reference, media copy, source/test edit or build was used. Box
ID/state/expiry/create/stop receipt are null.

Only this independent note is committed, with immediate strict-SSH pull/push.
Foreign WIP and the canonical LF2 app note remain untouched under the assigned
own-note-only scope. Recovery references, exact diffs, logs and selected PNGs
remain local; evidence validation/publication receipts precede `result.json`,
written last. Ownership is released and this single assignment stops.
