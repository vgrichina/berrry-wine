# LF2 restored-trace retrieval witness, 2026-12-04

**Guest GetMessageA retrieval/removal OBSERVED in one original LF2 restore.**
This is emulated Windows keyboard/message compatibility for the original game,
not real-user input capture. Evidence remains local in
`scratch/runs/20261204-lf2-restored-trace-retrieval-witness/`.

Fresh compatibility assessment passed before launch. All 287 runtime dependency
pins equal the prior stable-host admission except `test/run.js`. Reversing
exactly the tested two-block restored-trace WIP and published cap settlement
`bcafac016` reconstructs the prior runner hash. Both changes are present; the
trace WIP is preserved, unaltered and unadopted. The cap commit is in HEAD and
origin/main. `compatibility.json`, `admission.json`, the runtime binary diffs,
and the acquisition recovery recipe distinguish current host sources from
original module sources. No source/probe edits or module substitution occurred.

Exact SHA-256 pins:

| Input | SHA-256 |
|---|---|
| Original base module | `fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287` |
| Generated snapshot twin | `1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c` |
| Checkpoint1131 | `d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09` |
| Current runner | `aab22839458f206338ad93dd030536e62f7c5ff523b3022a3910700fcf102221` |
| Current host.js | `84309d9cfdb88c563a2924f200a7be813ad323887c4a273941989aa654c3b7c9` |
| Original lf2.exe | `41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251` |
| Original installer | `1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819` |
| Reduced data index | `50ac07f9d1615771d5fc3e4eaec2b4938ae2e30ac4ce852420ef36074ff43bbc` |

Schema `e3e00e329920801b`, all 19 parts, execution fingerprint and 517 media
pins passed admission and ordinary production restore validation. All 812
admitted identities remained unchanged afterward; the existing consumed-source
observer verified 152 compiler inputs with no moving dependency report.

The controller is byte-identical to the prior finite controller: released8,
one S down/step2/up/step2/step2/quit, with its existing PNG/liveness gate and
per-command ACK deadlines. The personally reviewed 800x600 opening at1139
showed P2 and Com standing with positive HUD life; P3 was prone. Only the
admission cap changes to exclusive1146, retaining target1145. All step ACKs
arrived at1139,1141,1143,1145; final PNG and quit were acknowledged. Exactly
14 guest batches ran from checkpoint1131, with no extra guest batch.

Existing diagnostics verify restored tracing is enabled despite saved
`api_log_on=0`: under `--trace-api=GetMessageA`, inclusive1138..1145, the actual
selected API entry is followed by `=> TRUE` and copied output MSG. At batch1139,
API #2810 returns to original caller `0x004392da`, with output
`{hwnd=0x00010001,msg=0x00000100,wP=0x00000053,lP=0x001f0001}`.
Host dequeue/focus records agree. The single release is retrieved at1141 by
the same caller, API #3473, TRUE, with message0x101 and lParam0xc01f0001.
`stdout.log` and `observations.json` retain these exact records.

This proves only guest retrieval/removal. Existing DispatchMessageA entry
records do not prove wndproc completion. Loaded binding, action sampling,
attack and damage remain UNKNOWN. Earlier empty traces remain inconclusive;
this run does not reinterpret their absence as guest failure.

Native process-group/pdeathsig supervision retained active60s, supervisor80s
and cleanup90s bounds. Controller and child closed in19,133ms, exit0, both
output pipes closed, tracked PID984580 absent, `leaked:false`. Weighted slot1
was released; sampled free disk minimum9,990,246,400 bytes exceeded6GiB. No
retry, longer window, boot, browser, download, perf/Boat or worker occurred.
Box ID/state/expiry/stop receipt are null. Only this ready note is committed
and immediately strict-SSH pulled/pushed. Ownership release and publication
receipts precede `result.json`, written last; the single assignment stops.
