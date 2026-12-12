# Pharaoh browser road: owning-Worker prerequisite qualified, original interrupted

Run: `scratch/runs/pharaoh-browser-road-ordered-consumer-fix-20261212T4532/`.
This continues the missing observation identified in Pharaoh notes 4420/4436.
The road failure's cause remains **unknown**. No emulator defect, causal fix,
production RED/GREEN, persistent original road, or treasury debit was established.

All guest input and read-only observations here concern Win98 emulator API/x86
compatibility. There is no real-system target or host-user input capture.

## Authored public guest prerequisite

`authored.cjs` generates a small PE with public RegisterClassA/CreateWindowExA,
PeekMessageA(PM_NOREMOVE), GetMessageA, TranslateMessage, DispatchMessageA,
GetCursorPos, Sleep and GetCurrentThreadId imports. Its own WndProc maintains
button state and coordinates; its empty-queue frame computes prior/current
edges, checks an authored guard, arms on PRESS, counts HOLD, and commits only
after RELEASE. `loadExe` uses the normal checked ProcessBoot load path. Each
actual TID 1..16 gets a separate Worker/memory and reports its TID from guest
GetCurrentThreadId. TID selection is initialization before running the guest.

The final read-only adapter qualification is `authored-v5/`. Normal
`WineAssembly.run()` publishes the input queue; no manual slices, queue
publication, callback forcing, timer adjustment or host-written held state are
used. Trusted DOM DOWN/UP, held for 120 ms, produced the ordered sequence on
**all 16 TIDs**: own WndProc DOWN `(200,200)` → held frame/derived PRESS →
armed HOLD → WndProc UP → derived RELEASE → commit. Each retained trace has
64–84 records, no overflow, one commit, unarmed/held-zero final guest state,
physical buttons zero and queue zero. Normal stop released memory on every TID;
the browser/server closed and the native receipt reports exit 0, `leaked:false`.
Per-TID JSON retains the ordered records, cursor results and exact CSS point.

The run-local adapter attaches the existing `lib/value-probe.js` synchronously
to `built.imports.host.log_eip` **before the executed Worker's instantiate**.
Its closure uses that Worker's `instance.exports` and memory, with read-only
`GuestWorkerMemUtils.g2w` and the exported image base. The endpoint identity,
Worker URL/slot and executing TID agree with the host's actual Worker link.
The main-instance lookalike instead remains at EIP 0/TID 8; it is not the source
of these records. The observer has a 256-record cap. A separate cap-8 control
retained exactly 8 records and explicitly counted suppression while the guest
still committed and closed all-up normally. That earlier overflow control
used the prior translator on known mapped fixture addresses; the final v5
full ordering uses the read-only translator.

This is **diagnostic qualification**, not optimizer or timing equivalence.
ValueProbe arms the existing debug machinery, which inhibits optimized tier
execution/chaining. No reusable production tracing code was changed. Early
local fixture failures were an adapter lexical collision, fractional DOM
rounding and a probe placed inside rather than at a block entry. Their logs
are retained as harness corrections, not production RED. Likewise 4436's
manually driven release-queued harness remains incomplete, not production RED.

## One original scope and its limits

The admitted original used published
`c2a678c99d0c3229d2c1c208056420fc0d58709b`, tested/delivered module SHA-256
`6e02e52c74e77e78d5799706bc082295aa194167448a7e39d237da472490d0b0`
(2,799,199 bytes). `published-input-identity.json` verifies 2,185 tracked code
inputs against that commit, zero compiler diff, and all 637 original pins.
The source manifest records 2,186 runtime paths, including their local identity.
The original EXE remains SHA-256
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`;
the 304-member browser manifest remains SHA-256
`8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`.
There was no recovery/download, installer acceptance, old module/save/snapshot,
clock adjustment, alternate DLL, game patch, capacity or renderer/audio/thread
override. The default UI retained threads, uop tier, RLE fold and WebGL.

Two earlier admission attempts ended before server/browser/original launch:
one missing supervisor-PID environment variable, then a compiler identity gate
while the separate UserName worker owned WIP. They are not original retries.
After that worker published, the single admitted original ran from
22:43:16.661 to 22:45:45.268 UTC. The visible route was title → Click to Start →
Play Demo → Predynastic → name entry `NubtRoadTest`. The last reviewed capture
is `diagnostic/07-fresh-name.png`; its input snapshot has no physical keys or
buttons down and queue zero. It does **not** show Nubt, Roads selected or a road.

At 22:45:45.074 UTC the actual native supervisor received SIGTERM before its
20-minute deadline and propagated cancellation. Sender is unknown. The scope
closed with `signal:SIGTERM`, one launch and `leaked:false`; the browser records
SIGKILL and both pipe EOFs. The driver reports browser/server closed and owned
temporary profile removed. Its stop attempt hit a detached Frame, so normal
Stop/memory ACK and renderer/audio retirement are **unknown**, not accepted.
There are no collector errors or terminal PE/Worker/page failure in the retained
event collector; ordinary 404s were not treated as terminal. Closed-endpoint
guards subsequently refused access locally, without contacting the endpoint.
No retry or change to supervision/watchdogs was made.

The original road observer was **never armed** and no ground click occurred.
There is no original live letterbox→guest-lParam/viewport qualification,
construction-frame record, first rejected guard, arm/tile or release/commit
observation. The original guest-VA probe plan remains an unexecuted plan, not
coverage. Consequently missed-frame ordering versus invalid guard/path/tile
remains unresolved for 4420. Neither a preview nor queued input is called a road.
No postfix original, second road, deeper city action or speculative core edit
was made. Further original execution was prohibited by this scope's cancellation.

## Validation and recovery

Node v24.18.1 locked full build passed for the published compiler input.
`tools/check-load-pe-callers.js` and focused Worker startup, launch progress,
letterbox input, local RPC input and clock-domain tests passed. The proven
controller adapter controls passed pending/loading/generic-404 versus actual
PE/Worker/page failure and cancel/deadline cases. An actual-driver preflight
qualified Worker readiness, the unchanged 20-second timeout, trusted balanced
capture/release and closed-primary refusal with zero endpoint contacts.
These controls do not establish original road behavior.

The run retains its authored generator, adapter builder, per-TID ordered JSON,
source/module/media identities, native receipts and selected screenshots.
Git at the tested commit plus the recorded empty compiler diff recovers source;
the unique tested module and authored PE are retained. Earlier fixture scripts
and failure logs distinguish harness corrections. No remote benchmark box was
created: box ID/state/expiry/create/delete/stop receipt are all null.
