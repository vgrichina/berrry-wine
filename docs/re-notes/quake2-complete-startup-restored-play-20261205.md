# Quake II: full startup allocation fence passes; sole admission expires

Evidence: `scratch/runs/quake2-complete-startup-restored-play-20261205T191707/`.
This is Windows98 WebAssembly emulator compatibility engineering. Game state
inspection and ordinary input apply only to the emulated game.

**Actual gameplay remains unmet.** The one fresh weighted admission waited
180.003s, then returned `SLOT_ADMISSION_TIMEOUT`, exit75, without admitting an
emulator command. Other processes held all three global slots. There was no
actual private runtime handshake, CLI nonce reply, guest allocation, restore,
input, current scene inspection, consequence, checkpoint or WARP. No retry or
stale endpoint contact followed. This is an admission refusal, not an observed
Quake II or snapshot failure. CPU is null; incomplete/absent capture is excluded.

Preparation now covers the omission in the previous190016 run. An AST audit
of all recovered original JavaScript follows458 static edges, adds22 sources
from original Git base `ab55c712f16488bd5c85878008ab862be8680e86`, and verifies
their required targets and hashes. The added unconditional
`test/cli-wave-callback-owner.js` has the previously established4462-byte
identity, SHA256 `ee1a07cb813ba85205f5093f2c496ed86b1ab2218f0ca463fbef9a1a2def31fe`.
The recorder, guest-state, scanner Worker and inspection closures are included.
One further Git source supplies CLI native-window inspection:272 sources plus
two authenticated helpers in total. Original249 bytes remain unchanged.
All104 original/module/checkpoint/startup pins match before and after;34
startup VFS font/system mounts match the original checkpoint exactly.

The maintained entry/privateLoader/startupHandoff transfer fixture passes.
New maintained `entryStartupSource` also supports the later allocation fence:
the full original CLI constructs the callback owner, mounts startup VFS data,
starts real ProcessDesktop Workers and hashes the actual COM source identities,
then returns immediately before `new WebAssembly.Memory`. Its finally closes
and joins the desktop. It keeps the original module bodies and lexical scope;
no original function is extracted or replaced. The resulting original
executable path, module bytes, loading state, region layout and snapshot
fingerprint pass the existing identity checks. The corrected fresh fixture
imports101 modules, exits0, has both EOFs and no remaining parent PID. This
qualifies that allocation boundary; actual later CLI readiness and restoration
remain unqualified. An expected nonce/eval then ping protocol is recorded but
was not sent to a game that never started.

Preparation-only failures were closed and retained: missing temp parent,
missing private `require.resolve`, then a too-long Unix socket path producing
ECONNECTION. Fresh corrected fixtures use pinned source resolution and a short
owned disk-backed `/tmp/q2-191707-*` root; no closed endpoint was recontacted.
The original graph's dormant perf-hud JS/JSON alternatives retain the strict
identity refusal if invoked. The extra browser-only dynamic sites are outside
this cooperative software-rendered CLI. These were not silently resolved by
changing original sources or identity checks.

The maintained fence change is published as `cb88c71b7`:33 focused tests and
`flock /tmp/wine-build.lock bash tools/build.sh` pass, followed immediately by
strict pull/push. The actual launch uses an explicit clean environment and the
unchanged original recipe/media/module/checkpoint/arguments, with frozen
controls and optional future WARP17000..17500. That optional recorder never ran.
No shared recorder files or foreign WIP changed.

Cleanup verifies both launcher EOFs, stage EOF, exit75, `leaked:false`, all
recorded owned PIDs absent, private socket roots absent from disk and the Unix
registry, and no held owned locks. The persistent outer driver exited0 after
writing its closure receipt. Native supervision sampled a minimum4,233,719,808
free bytes on /home, above the1.56GB guard. No workers or boxes were created;
box ID/state/expiry/stop receipt are null. Original0532 UNKNOWN_REFUSED,
rejected054201 every part, and all previously closed scopes remain untouched.

Next blocker: obtain two global slots within a separately authorized admission,
then prove actual CLI nonce readiness, normal restore and personally observed
onward play. This task stops after the sole refused admission.
