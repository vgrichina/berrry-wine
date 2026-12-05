# AoE II current mouse selection blocker, 2026-12-05

Evidence: `scratch/runs/aoe2-current-mouse-gather-gameplay-20261205T203759/`.
Tasks T-5c9f3a19 / T-797f7d86. **Ordinary mouse selection remains blocked;
no useful gathering response or emulator repair is qualified.** This is
Windows 98 emulator input/message compatibility work on the original
registered AoE II Trial. Guest keyboard/mouse APIs affect only the emulated
game. No guest code, private player state, cheats, snapshot metadata, module
identity or layout checks were changed.

## The CLI contract was proved before the game scope

A run-local finite authored Win32 PE creates a native STATIC window, polls
and dispatches messages, sleeps, and exits after 1000 iterations. Actual
maintained `test/run.js` saves its batch-10 checkpoint; a fresh CLI normally
restores that checkpoint and records 10–30 while receiving balanced A,
left-button and right-button edges. Every command uses a persistent host
nonce and matching request IDs. Steps are serialized, at most five total
per CLI ACK; a grouped six-step request is rejected before transport.

The saved start and end checkpoints match WARP's exact loop-top endpoints:
all **536870912 memory bytes**, all 4410 saved mutable globals in the sole
instance, and the added run-depth global equal zero. Strict FULL replay in
V8 15.7.57 and SpiderMonkey C158 checks every memory word and all 4411 twin
mutable globals at **both** endpoints. END and closed WARP/global-writer
file descriptors are verified while the CLI is still alive, before quit.
Both fixture CLI scopes exit zero with both pipe EOFs. Timing is disabled
in the replay harness and CPU is null. These are fixture results, not game
gathering evidence. Scripts, commands and checks are retained in the run.

## One fresh original game observation

The six frozen historical inputs and all 96 registered media pins pass SHA-256
checks before execution. Original S2101 restores normally: 512 MiB, one
instance, all 19 host parts. Its admitted retained base module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
with normal snapshot twin
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The shared build at preparation is `15217e72…`, which differs; it is **not**
substituted into S2101. This observation uses the maintained current CLI/host
with the matching retained module, not a current-main native-module result.
Eleven predecessor host-source pins differ; the exact host manifest, base
commit and relevant binary patch record that separate provenance.

The personally viewed 640×480 restored scene has Town Center selected,
wood 200, food 150, gold 100, stone 200 and population 5/5. A new ordinary
selection target is the central villager at canvas **(289,246)**, rather
than the earlier lower-left target. MOVE is dequeued and dispatched at
batch 2102, mapping normally to native **(462,393)**. After the five-step
hover ACK at 2106, LEFT DOWN is scheduled at 2106, five steps retire, then
LEFT UP is scheduled at 2111 and five further steps retire.

At the completed batch-2116 ACK, read-only emulator diagnostics retain the
original DOWN `0x201`/wParam 1 and UP `0x202`/wParam 0 in the renderer FIFO,
both to HWND `0x1000f`, lParam `0x018901ce`. The matching move record has
`pending=true`, `polled=false`, `nativePump=true`, generation `0xf`, and
the same visible current window object. There is no button dequeue or
dispatch in the trace. The personally viewed after frame still has Town
Center selected and says **“Click to select this villager.”** This establishes
hover and failed selection, not a selected villager or resource order.

The concrete compatibility blocker is `lib/renderer-input.js::takeInput`'s
native coordinate-press hover gate: it returns null before splicing the
original button from the host FIFO. Native USER therefore cannot retrieve
that button. `lib/host-window.js::input_pump_idle` forwards only memory and
thread to `nativeInputPumpIdle`; the maintained native callers signal an
unfiltered exhausted Peek or parked GetMessage, not semantic hover completion.
The actual native pump-end counter reports zero empty-Peek parks in this
scope; this is not a new complete timer/queue census.

The protected [public input contract](aoe2-public-input-contract-20261205.md)
and [native hover evidence](aoe2-native-hover-delivery-20261204.md) remain
unchanged. Their deferred-consumer controls preclude treating elapsed time,
timers, cursor samples, MOVE dispatch or an associated callback return as
the missing semantic completion. No association theory or closed negative
control is rerun, and no new public contract justifies changing that policy.
The current ordinary selection failure does not supply such a contract.
With selection blocked, a right-click resource route cannot establish a
useful response; no resource order was sent behind the retained LEFT edges.

## Interruption, recovery and limits

At **20:44:48 UTC**, both enclosing native supervisors receive SIGTERM before
their deadlines; sender siginfo is unavailable. The inner receipt's receiver
is PID 1925988. No disk threshold or deadline fired. This remains an unknown
external sender; `d4343b927`'s tests did not fix runtime supervision. The game
and controller close with exit zero, both pipe EOFs and `leaked:false`, but
there is no ordinary quit ACK. The later file-channel request for a diagnostic
save was never consumed: no snapshot command reached the CLI and no new
game checkpoint exists. The closed scope is not contacted or retried. Exactly
one fresh game scope was used; no second identical investigation is started.

Each admitted 512 MiB scope takes one of the three global weighted flock
slots. Admission is bounded at 180 seconds; the game runtime supervisor
allows 590 seconds plus ten seconds for cleanup, and the independent overall
supervisor allows 770 plus ten. The sampled /home minimum during the game
is 3178070016 bytes, above the 1.5 GB floor. Retired exclusive-budget and
6 GB policies are not used. All own recorded runtime PIDs are checked absent,
slots released, and the finite board watcher stopped at closeout.

`preflight.json` records S2101, retained module/twin, media and frozen hashes;
the predecessor's compilation/recovery notes retain the module's source
anchor. `host-manifest.json`, `relevant.patch`, the final host manifest/patch
and command vectors recover the tested host. `control.cjs` and `launch.cjs`
describe fresh-path recovery with the registered app and original recipe
arguments; existing closed output paths must not be overwritten. No media or
source-tree archive was copied. The new nested perf-suite exclusion names
this selection blocker with CPU null. The historical canonical recipe and
its 10000 ms / 45 presentation training window are untouched.

There is no new useful villager/resource response, quiet game checkpoint,
8–12-second gameplay WARP, full game replay, canonical game entry, final
ops-box CPU or quiet-box measurement. Only documentation is committed; no
production source or tracked test was edited and no fresh build is claimed.
No worker or benchmark box was created: box ID/state/expiry/create/delete/
stop receipt are all null. Evidence `result.json` is written last.
