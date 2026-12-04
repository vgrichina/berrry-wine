# LF2 guest key-byte witness, 2026-12-04

**Guest S key byte OBSERVED: 117 → 100 → 117 at `0x44aeef`.**
This is emulated Windows input/message compatibility for original LF2,
not real-user input capture. Evidence stays local in
`scratch/runs/20261204-lf2-guest-key-byte-witness/`.

Fresh admission matched all 287 runtime dependency identities from the
[retrieval witness](lf2-restored-trace-retrieval-witness-20261204.md).
The tested restored-trace WIP and published cap fix `bcafac016` remain
unaltered and unadopted. The original module, generated twin, checkpoint1131,
schema `e3e00e329920801b`, all 19 snapshot parts and 517 media pins matched.
All 812 admitted identities remained unchanged afterward; the existing
compiler-input observer verified 152 inputs without a moving-source report.
`admission.json`, binary runtime diffs and `recovery-recipe.json` distinguish
the retained module from current host sources. No production, original binary,
guest-memory, binding or probe edits occurred.

Before interpreting memory, all 171 aligned instructions in retained
`20261204-lf2-guest-input-polling-path/bounded-path.txt` were checked directly
against the original PE bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Wndproc `0x438770` reaches keydown `0x4388c4/0x4388c8`, writing 100 to
`[0x44ae9c+wParam]`; keyup `0x438a83/0x438a87` writes 117 there.
For VK_S `0x53`, that byte is `0x44aeef`. `original-identities.json`
retains the verification.

The controller is byte-identical to the prior finite controller:
released8/down/step2/up/step2/step2/quit, exactly one balanced S pulse,
target1145, exclusive cap1146. The personally reviewed opening at1139
showed P2 and Com standing with positive HUD life; P3 was prone.
All commands, steps, final capture and quit were acknowledged; exactly 14
guest batches ran from checkpoint1131.

Existing `--watch-byte=0x44aeef --watch-log --watch-js-only`, scheduled
`dump-mem` actions and an exit dump supplied the byte evidence:

| Observation | Batch | Byte | Sample EIP / previous EIP |
|---|---:|---:|---|
| Pre-down memory dump | 1139 | 117 (`0x75`) | unavailable |
| Watch transition after down | 1139 | 117 → 100 | `0x41cb6a` / `0x41cb5c` |
| Memory dump before up injection | 1141 | 100 (`0x64`) | unavailable |
| Watch transition after up | 1141 | 100 → 117 | `0x406d2d` / `0x406d21` |
| Released memory dump | 1143 | 117 | unavailable |
| Exit memory dump | 1145 | 117 | unavailable |

The requested batch1131 dump was not emitted, so immediate restore memory
is not claimed; the initial observed value is the pre-down1139 sample.
The scheduled1145 dump was not executed before quit; the exit dump supplies
the final value. No retry or route extension was made.

The watch is a JS closure sampling once after each batch, with no WAT
watchpoint armed. The actual post-restore transition records confirm it
remained enabled. Selected GetMessageA TRUE/output-MSG records also confirm
restored API tracing enabled: caller `0x4392da` retrieved down at1139 and
up at1141, with matching DispatchMessageA entries. These are corroboration;
the new finding is the game-local byte transition.

Batch sampling can miss transient writes. Absence would remain UNKNOWN;
the recorded EIPs are sampling locations, not writer instructions.
Existing trace-at memory diagnostics use `set_bp`, returning early from a
batch, so they were not used to change this fixed route. Execution of the
specific static stores is not independently attributed. Loaded bindings,
action sampling, attack and damage remain UNKNOWN.

Native process-group/pdeathsig supervision retained active60s, supervisor80s
and cleanup90s bounds. Clean exit0 and both pipes closed in24,593ms;
tracked PID1013932 was absent, `leaked:false`. Weighted slot1 was released;
sampled free disk minimum9,715,216,384 bytes exceeded6GiB. No boot, browser,
download, performance/Boat, workers or second launch occurred.
Box ID/state/expiry/stop receipt are null. Only this ready note is committed
and immediately strict-SSH pulled/pushed. Evidence, publication and ownership
release precede `result.json`, written last; this assignment stops.
