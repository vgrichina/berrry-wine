# Captain Claw demo: GAME callback and update semantics (2026-12-24)

Static Windows 98 emulator compatibility/timing investigation; no game, emulator,
browser, endpoint, snapshot, benchmark or instrumentation was run. No implementation
changed. This extends the [game notes](captain-claw-demo.md),
[post-Quit evidence boundary](claw-post-quit-guard-onward-20261223.md) and retained
`P1-claw-counter-callsite-20261224/result.json`; it does not qualify release or speed.

**Finding:** GAME brackets an application callback that can do no state update,
update a menu, or dispatch play. The constructed play path contains variable actor
substeps and a subsequent drawing path. GAME entries therefore cannot alone count
actor updates or displayed frames. A retained run's disabled verifier configuration
is explained below; actual guest return rates remain unmeasured.

## Pin, method and reproduction

Original `test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe`:
1,227,776 bytes, SHA-256
`16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`.
All addresses below are this PE's guest virtual addresses, not emulator heap bases.
Evidence: `scratch/runs/P1-claw-callback-update-semantics-20261224/`.
Its `inspect.cjs` uses existing `lib/pe.js`, `tools/disasm.js` and `tools/xrefs.js`,
checks that pin on every invocation, and only reads the PE. For example:

```sh
node scratch/runs/P1-claw-callback-update-semantics-20261224/inspect.cjs rtti 4fbb84:15 4fbe8c:8 4fc2d4:12
node scratch/runs/P1-claw-callback-update-semantics-20261224/inspect.cjs d 4acbc0:12 427fa0:35 4696d0:215
node scratch/runs/P1-claw-callback-update-semantics-20261224/inspect.cjs t 503148:12 5032b0:18
```

This is bounded, selected disassembly, not a complete executable control-flow proof.
Raw xrefs are byte-pattern candidates, not an instruction census. Linear listings
sometimes extend beyond a function or start at a guessed interior offset; those
incidental decodes are not evidence. In particular the unrelated `496fa0` block in
`clock-state-dispatch.txt` is excluded. Claims below use constructor assignments,
RTTI, explicit branches/calls and aligned table entries. Dynamic replacement,
callbacks/reentrancy and actual active objects were not observed.

## Receiver construction and dispatch

| Edge | Pinned static evidence |
|---|---|
| Startup creates application A | `495f9e` allocates `0x254`; `495fc0` calls `4227f0`; `495fd6` publishes A at `528308`. |
| A's vtable | Base constructor `4ac4f0` writes `4fbbcc` (RTTI `CGameApp`); `4227f8` overwrites it with `4fbb84` (`CClawApp`). Both tables have slot `+18=4ac860`, `+20=4acbc0`. |
| Loop receiver | Successful startup calls A's `+18` at `49602f`. `4ac860` saves entry ECX; `4ac8e7` reloads that same saved receiver before the indirect `+20` call at `4ac8ed`. `4ac8f0` is its return site. |
| A creates manager M | A's `+38=422940` allocates `0x134`, calls `424930`. `4ac6b0` invokes that factory; `4ac6b7` stores M in `A+8`. |
| M's vtable | `424930` calls `4abd80` (base `CGameMgr`, `4fbeac`); `4249a9` writes `4fbe8c` (`CClawMgr`). Derived `+10=427fa0`; base `+10=4abe30`. |
| A callback gates | `4acbc0..4acbdc` returns if `A+240==0` or `A+244==0`; otherwise tail-jumps to M's `+10` at `4acbd9`. |
| M callback gates | `427fa0` calls `4abe30`, copies timer globals into `524538/52453c` and accumulates delta in `524540`; `M+b0!=0` then returns at `427fd4`. Otherwise `427fdd` calls current state `[M+2c]`'s `+14` once. |

Thus the constructed chain is `A:+20 → 4acbc0 → M:+10 → 427fa0 → S:+14`.
This resolves a statically constructed candidate chain, not the receiver identity
in any historical runtime sample. Marker entry also does not prove normal return.

`A+244` is set during initialization (`4ac57d`), cleared in shutdown (`4acc3d`),
and affected by state transitions: missing new state clears it at `428789`;
successful state initialization/entry sets it at `4287cc`. `4ac400` writes `A+240`
through its receiver's `+8`; `42cfbd` calls that setter. The complete event-to-gate
mapping is not closed here. `M+b0` is initially zero, set at `42c4e0` during
`42c490`'s transition work, and cleared at `42c648` after `428080`. These fields
must not be labeled a universal pause flag from this evidence.

## State selection: menu, play, in-game menu and loading

`428080` retires the old current state, optionally retaining it through `42b2b0`
when its third argument is nonzero; otherwise it deletes it and clears retained
states through `42b320`. With `M+a0==0`, the jump table at `428824` selects:

| Type | RTTI state | Vtable | Slot +14 |
|---|---|---|---|
| 2 | CAttract | `4fc344` | `408e90` |
| 3 | CPlay | `4fc2d4` | `4696d0` |
| 4 | CRacing | `4fc264` | `4696d0` |
| 5 | CMenuState | `4fc1e4` | `459ab0` |
| 8 | CCreditsState | `4fc174` | `434ac0` |
| 9 | CHelpState | `4fc11c` | `447f50` |
| 10 | CBootyState | `4fc0c4` | `40b150` |
| 11 | CInGameMenuState | `4fc044` | `44e500` |
| 12 | CGameOverMenuState | `4fbfec` | `4456c0` |
| 13 | CDialogState | `4fbf94` | `4373b0` |
| 14 | CSplashState | `4fbf3c` | `4840f0` |
| 15 | CPreviewState | `4fbee4` | `472620` |

Types 6/7 take the table's default path. `M+a0!=0` instead constructs a base
state with vtable `4fb494`; the table above is not exhaustive of all runtime
states. The base state's `+14=4b0ec0` simply returns 1. Tables, RTTI and assignment sites are retained in `state-factory.txt`,
`state-tables.txt`, `rtti.txt`, `other-state-rtti.txt` and `pause-state.txt`.

Menu `459ab0` has countdown/transition branches (`S+250`, `S+290`), input/UI
work, object-manager `+24(1)` at `459c70`, drawing calls and `4ad400` at
`459ca6`. Attract `408e90` has its own countdown/transition path. Neither can
be counted as a play-state invocation merely because GAME brackets it.

The play input helper `46b300` can post command `8080` at `46b38d`.
The command decoder (`4262a0`, byte table `427d84`, target table `427ca0`)
maps `8080` to `4263de`, which calls `428080(11,1,1,0)`: retain the old
state and install CInGameMenuState. Its `44e500..44e775` callback has UI logic
callbacks, drawing and `4ad400`; it has no direct call to `4696d0` or the
play actor-loop helpers. This establishes a distinct in-game menu path,
not complete suspension of every gameplay side effect: its indirect/transitive
callbacks and exact resume edge remain unclosed. No specific physical pause key
or active paused-state timing was established.

Loading is also distinguishable from ordinary play updates. Command `807f`
maps to `426311 → 429180`. If current type is not 3, it selects state 3 via
`428080`; if already type 3, it calls the state's `+28`, then directly calls
`469950` to load a level, then conditionally calls `+24`. The loader contains
resource/world loading and progress calls (`46ca90`); the message-handler route
can therefore do synchronous load work before a subsequent outer GAME call.
Nested callbacks during loading and all other loading entry points are unknown.

## Timers and actual play substeps

`4abe30` calls IAT `530c1c` = `WINMM.timeGetTime`, stores current time at
`52a890` and unsigned elapsed milliseconds at `52a894`. Manager `427fa0`
copies these to `524538` (time), `52453c` (delta), `524540` (accumulated delta).
The timer/countdown at `52a89c` is decremented/reset, with reset value 33
written at `424c35`; this routine does **not** condition state dispatch on
that countdown. A 33-ms constant alone does not establish a 30-Hz simulation.

There is an optional limiter: `M+1c>0`, prior limiter timestamp `52a898>0`
and elapsed less than `M+28` cause `4abe9e → 4abf30(remaining)`, which busy
polls timeGetTime until `now>deadline`. `M+1c` is initialized to zero;
enable/configuration reachability remains unknown. The manager delta is sampled
before this wait. The two-second counter at `4abeaa..4abecd` is bookkeeping,
not proof that the limiter is enabled or a particular FPS is intended.

For `d = unsigned[52453c]`, play callback `4696d0` selects:

| Manager delta d (ms) | Selected actor/pair passes |
|---|---|
| 0..18 | One, through `469780` |
| 19..99 | `ceil(d/18)`, through `469810` (2..6 passes) |
| 100..4294967295 | One, through `469780` |

`469810` computes quotient by high multiply `38e38e39` then shift 2,
remainder `d-18*q`, and adds a pass if remainder is nonzero. Each substep is
18 ms except a positive final remainder. Examples: 19→18+1, 36→18+18,
37→18+18+1, 99→18+18+18+18+18+9. `46988d → 42a3b0` supplies each
synthetic time/delta/accumulated time; the same setter restores the saved
globals at `4698fa` and also writes actor clocks `52c630/52c62c`.
No unbounded backlog replay is established here; the ≥100-ms branch explicitly
takes one pass. Debt or clamping inside individual actor routines is unexamined.

Each pass calls `46b300`, optionally `4c5ef0`, object-manager `+24`, then
`+40`. Normal single pass passes 1 to `+24` (`4697a4`); catch-up passes 0
(`4698d1`). This distinction matters: concrete `+24=4bceb0` samples its own
timeGetTime/actor delta when argument is 1, and reuses synthetic `52c62c`
when 0 (`4bcf2f..4bcf5a`). Normal actor delta need not equal manager d.

The concrete object-manager edge is constructed: `425212 → 4c2890`, stored
at `M+30`; its vtable `503148`, slot `+18=4c2940`, is invoked at `42527b`.
That initializer builds `[services+8]` with vtable `5032b0`, whose `+24` is
`4bceb0` and `+40` is `4bd290`. Base state initialization `485e30` stores
`S+4=M`, `S+c=[M+30]`. No RTTI name is assumed for these two service tables.

`4bceb0` iterates the actor list, obtains logic through `actor+6c`, and
calls `4bd760` with actor delta. A positive logic countdown `+20` still
exceeding delta skips the logic callback; reaching zero allows consideration
that pass. A nonzero logic `+24` is decremented and also skips; otherwise
`4bcf8d` invokes `[logic+10](actor)`. Deferred removal/reordering follows.
Thus even an actor pass need not execute every actor's logic. Actual logic
targets/actor population were not observed. `4bd290` performs nested actor-pair
flag/mask/rectangle tests and indirect interaction callbacks; this is separate
from drawing, and does not prove every pair produces a collision consequence.

## Drawing boundary and remaining observation

Both play branches rejoin at `4696f1`. Afterwards `469724 → 4bf8a0`
traverses world planes via `4c4ce0` and interleaves actor `+2c` calls;
fallback paths exist. Then come service `+34` (`46973c`), `46ad60`, and
`469754 → 4ad400`. The latter calls its underlying surface-interface `+2c`
with flags 1, with a restore/retry branch on `887601c2`. This is consistent
with DirectDraw Flip, but the exact interface-creation edge is not closed
here. These are drawing/submission call sites after the substep loop, not a
proof of one visible presentation per callback. Optional `4c5f20` also occurs
on interior catch-up passes and after drawing; its full semantics are unknown.

During this task ROOT supplied the separate retained source analysis
`P1-claw-verifier-configuration-20261224`. Independently re-reading the successful
post-Quit run's passive samples confirms 727 configured samples, all with
`value.metric.logicalConfig.verifier=0`, and a URL with `perf` but no
`perf-verify`. Its source manifest pins the same `host.js` and
`lib/browser-shell.js` bytes inspected here. `browser-shell.js:3560` derives
`perfVerify` from that explicit query; `host.js:1475` clears `metric.verifier`
unless `perfVerify` and an enabled HUD are both present, and `1486` only arms
a nonzero verifier. Thus the counter was disabled in that retained run, rather
than measuring zero returns at `4ac8f0`. This causal configuration explanation
does not establish the unarmed address's hit count or explain every other
historical profile. No verifier was enabled or runtime contacted here.

Smallest useful **future, separately authorized normal-play observation**:
one short visibly identified La Roca interval with existing read-only facilities,
recording A/vptr at `4ac8ed`, both A gates, M/vptr/`+b0`, S/vptr at `427fdd`,
manager d, selected `469780/469810` pass counts and actor delta, alongside
independent actual presentations and the existing GAME counter over the same interval.
Record verifier configuration; leave the costly debug verifier unarmed for normal
speed observations. Branch/pass counts require a separately admitted diagnostic
facility and must not silently add instrumentation to the normal speed run.
One ordinary in-game-menu transition would distinguish active state replacement
from gate suppression. This task authorizes none of that execution or new hooks.

Still unresolved: actual historical receiver/state identity; limiter enablement;
all pause/resume and loading reentrancy edges; concrete actor callback targets;
surface-interface creation/presentation completion; any zero samples outside
the specifically checked disabled configuration. No measured guest return rate,
universal simulation FPS, full-speed conclusion, release promotion or performance
qualification follows.
