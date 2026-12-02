# UT348 live command handoff: finite observation remains unknown

Evidence: `scratch/runs/20261202-ut348-live-command-handoff/`, 2026-12-02.
**No live command handoff was captured.** ECX, the UTF-16 command at
`[ESP+4]`, and full UInput `+ea8` action remain UNKNOWN. This is a diagnostic
coverage limitation, not evidence that ExecInputCommands was never entered.
No Fire script, alias expansion, button change, readiness, match transition,
weapon firing, or emulator defect is established. Return 1 after the original
void command dispatch still proves none of those consequences.

Guest input and original-module inspection here determine behavior needed by
the Windows 98 emulator to run the original game; no real-user input is captured.
Read with [accepted input](ut348-ready-input-20261202.md) and
[static command boundary](ut348-fire-command-static-20261202.md).

## Original and current-build identity

All 600 installed original files match the retained original-media manifest's
sizes and SHA-256 values before and after the scope. `media-before.json` and
`media-after.json` retain the comparisons. The original archive reference is
`59e65276c67af7859935d79001b93934928b3e1c3a8cc300807cdfa95208f708`;
its availability was not made a new prerequisite for the installed matching
files. No acquisition, recovery, media/configuration edit, or Wine run occurred.

One ordinary full `tools/build.sh` passes under `/tmp/wine-build.lock`.
The lock remains held through native/CLI/descendant closure and postflight;
there is no coordinated source read-ownership agreement. The retained pair is:

| Artifact | Bytes | SHA-256 |
|---|---:|---|
| module.wasm | 2,624,624 | `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f` |
| watx-facts.json | 3,497,900 | `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25` |

Maintained strict module/facts provenance passes for all 152 inputs at admission
and postflight; the normal runner region-map check remains enabled. Historical
snapshots belong to the predecessor's different `c7d901a1…` base module and
were not restored. This is one fresh registered original startup, not a
weakened snapshot/provenance check.

`loaded-engine.json` and `relocation-check.json` revalidate the actual Engine:
preferred base `10300000`, loaded base `10d16000`, delta `00a16000`.
Original body RVA `83a40` therefore resolves to runtime `10d99a40`.
The first 32 loaded body bytes match the installed original after applying
its PE HIGHLOW relocations. These are guest-module addresses, not fixed WASM
region bases; the diagnostic obtains the target from maintained `va`/`mods`
resolution before arming it. Engine.dll itself matches original SHA-256
`cd4b71ae361da2232dadcfa3b4967d2ada8fe8a1e40f6da0f7962f4e8745cf80`.

## Exactly what the one scope observed

`launch.json` and `commands.ndjson` retain the literal argv and control commands.
The route uses registered `ut348_demo`, `DM-MorpheusDEMO -window`, cooperative
threads, 100000-block batches, 20 ms guest ticks and seed 42. A maintained
weighted wrapper holds one common emulator slot. CLI guard is 180 seconds;
the native supervisor guard is 210 seconds. No benchmark or timing conclusion
is drawn from diagnostic/build logs.

At frozen boundary 671, `ready.png` was personally inspected: textured original
Morpheus world and the Tournament DeathMatch / 30 frags / Press Fire to start
prompt. The controller queues one ordinary renderer mouse down at (320,240),
processed at batch 671, then its matching up at batch 681. The queue replies
and host check_input records contain the balanced 0x201/0x202 tuples. They do
not independently prove guest command processing.

The existing debugger `set_bp` arms the resolved body on the main instance and
three cooperative instances. After each of ten held-edge and twelve
release-edge single-batch steps, a read-only control eval samples cooperative
instances whose EIP equals the target. For a match, its code would read ECX,
`[ESP+4]`, up to 256 UTF-16 code units stopping at NUL, and `ECX+ea8`;
the observation cap is four entries. **All 22 samples are empty; zero
ThreadManager BP notices appear. No command memory or action was recorded.**

The observer has a concrete coverage error: it filters
`ctx.threadManager.threads` and omits the main instance from its entry reads.
The predecessor's positive engine-event records are `[EIP]`, not `[EIP Tn]`;
they do not justify assuming a cooperative input consumer. Arming a main
breakpoint is not proof that this sampling code can capture that main entry.
There is also no positive breakpoint-hit control in this scope. Consequently
these are zero **diagnostic samples**, not a proven zero ExecInputCommands
execution count. The live binding/alias/action boundary remains unobserved.
No second route, tracing retry, runner change, or broader input experiment was
performed to conceal or repair this incomplete result.

The diagnostic is disarmed, two ordinary batches finish, and `final.png` at
695 is personally inspected: the same ready prompt and camera remain. This
does not identify a script/player state or prove input failure.

## Closure and limits

Explicit quit is acknowledged, stdin is ended, actual CLI exit and close are
both 0, and stdout/stderr both reach EOF. The runtime controller, weighted
wrapper and native scope exit 0; `leaked:false`, with all four tracked native
PIDs absent afterward. The build lock is released only after postflight.

The outer locked wrapper exits 1 because its broad source inventory detects
another owner's edit to `tools/fetch-fixture.js` during the route. That tool
is not loaded by this registered startup/controller; the changed source and
exact end diff are retained. The module/facts and remaining inventoried paths
are unchanged. This distinction does not turn the incomplete diagnostic into
a successful handoff observation or an immutable gameplay qualification.

Evidence retains Git identities, relevant binary source diffs, new-source and
owned-note patches, media/module pins, readbacks and publication receipts.
New evidence is below 150 MB; sampled free disk stays above 6 GB.
No shared source/test/TODOS/media/configuration file was edited. No focus,
DirectInput, delivery, hittest, forced guest call/write, console, cheat, script
patch, gameplay qualification, WARP, performance run, worker, remote box or
public deployment occurred. No rejected action was retried; predecessor
rejected cleanup remains untouched. Box ID/state/expiry/create/delete/stop
receipt are all null. Evidence is sealed with result.json last, ownership is
released, and this finite task stops with the uncertainty above.
