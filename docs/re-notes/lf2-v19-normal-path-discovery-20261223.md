# LF2 v1.9 path discovery: caller lease refusal before game startup

No original game or Chrome ran. The single native scope failed before browser
startup because this worker's added outer supervisor did not pass the held
flock descriptors into the native owner. The owner's actual-descriptor check
correctly refused `/tmp/wine-heavy-runtime.lock`. This is an authored caller
defect, not a media blocker, resource stop or identified emulator defect.
The failed scope is permanently closed and was not retried.

Evidence: `scratch/runs/P1-lf2-v19-normal-path-discovery-20261223/`.
[Recovery](../perf/recipes/little_fighter_2/v19-normal-path-discovery-20261223/README.md).
Published source at preparation: `6a85fbb4d106625354fd0ff48e011cb100480480`.
This task concerns ordinary guest input and read-only inspection for Windows 98
emulator compatibility. No real-user input, executable, roster, asset or live
guest state was captured or patched.

## Authenticated preparation

The initial strict pull was already up to date. All 188 recorded compiler
reads (176 distinct paths), 165 WAT facts inputs and the compiler inventory
match current published source. The retained canonical module is 2,950,067
bytes, SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
The dirty physical build and foreign source changes were excluded. No new
compile or FULL build is claimed.

All 517 installed payloads plus metadata match the prior stock proof,
including inode/link identities. The installed v1.9 executable SHA-256 is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
This is the correct registered target. No v2.0 download or substitution is
needed. Three shared system payloads were authenticated separately.

The nine relevant observer/Worker/interpreter/test sources are unchanged
from the predecessor's published view. Its 90 original-snippet controls and
50 maintained assertions were reused by source equivalence; the matrix was
not repeated. They establish mechanics, not full ordinary-update provenance.
The `41b910` load-skip semantics and interprocedural completion remain open.
`4239a1` still denotes a conditional round advance; `4239bc` remains rejected,
and `4239bf` includes summary. No counts were obtained or called steps/s.

The proposed caller used maintained owning-Worker observation, pace-zero
logical marking and bounded EIP tracing, with tracing disabled for three
predeclared complete combat windows. A host-only exact-expression check
covered null-safe startup and no Wasm getters after Quit. These additions
never reached a browser and are not browser-qualified.

## Actual failed scope and closure

Guardian `613295`/start `187145338`, expiry `20:03:34.296Z`, the actual sole
roster row `718018`/launcher `718008`, guardian self-test, watchdog and disk/RAM
floors passed before launch. The outer launcher held the heavy and three
emulator leases. Its added `native-supervise.cjs` call used `stdio:'inherit'`,
which maps standard descriptors only; the native owner did not inherit those
lock descriptors. The owner asserted before source preload, workspace
creation, queue, client, controller or Chrome startup.

Actual TTY **7773** and outer native scope joined **1**, signal null, with
`leaked:false`. The scope ran `18:32:39.430Z`–`18:32:42.294Z`. The independent
finite watchdog actually joined 0, observed four descendant identities absent,
sent no signals and recorded no resource trigger. Its sampled minima were
3,738,210,304 available RAM bytes and 6,416,011,264 free disk bytes. The native
supervisor independently recorded the same disk minimum without a trigger.

Two later offline audit invocations failed during JavaScript parsing because
the authored CommonJS audit redeclared `module`, then `exports`. Both variants
and errors are retained. The corrected audit passes; neither invocation
started a guest, browser or native game scope.

Physical closure rechecks the launcher, native owner, watchdog, all recorded
PIDs and process groups, all four free leases and absence of owned TMP handles.
No task browser workspace was created. TTY output is combined: separate outer
stdout/stderr EOF and gzip receipts are unavailable. Queue/controller/Chrome
streams and joins do not exist because those processes were never started;
no fabricated EOF, gzip or game Quit claim is made.

No six-fighter combat, audio/input consequence, pause/single-step/load trace,
summary, normal Quit, runtime/render/memory retirement, simulation or present
rate, CPU profile, capture retry, perf entry or release qualification resulted.
All full-release and perf-entry gates remain open. No benchmark box was
created: box ID, state, expiry and stop receipt are null.

The concrete next prerequisite is fixing the outer caller's descriptor
inheritance while preserving the native owner's lease check, then proving that
topology before a separately authorized fresh scope. This note grants no
retry and does not change the earlier controls or closed game scopes.
