# LF2 logical cadence: observation prerequisite failed before original launch

This task stopped before fresh gameplay. Read-only original control flow narrows
the schedule and separates full-update, paused-render and menu paths, but a
completed-update observer was **not qualified**. The isolated control exited 1,
and the proposed marker also has a statically demonstrated bypass. There are
zero fresh combat windows, no logical updates/s and no Chrome profile from this
task. This is a concrete observation blocker, not a game-speed or emulator-defect
finding. The task's stop rule was applied without another fixture or original.

Evidence: `scratch/runs/P1-lf2-logical-cadence-profile-20261223/`.
[Recovery and exact static checks](../perf/recipes/little_fighter_2/logical-cadence-profile-20261223/README.md).
Disassembly and isolated guest counters serve Windows98 emulator compatibility
and performance engineering. They do not capture real-user input or investigate
security. No original executable or live game state was patched.

## Authenticated inputs

Strict initial pull found main at
`d9ea27b0b2f99c87352f77339c609be205cb55e8`. Current published source was
authenticated against all **188 actual compiler reads**, 176 distinct inputs
and 165 fact inputs. The canonical 2,950,067-byte module remains
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`,
retained by reference to the published Diablo compilation, not a new local
build. The scoped committed-source loader excluded all sixteen foreign tracked
modifications, including the owning-observer WIP. No production files changed.

All 517 installed LF2 payloads plus browser metadata matched the retained stock
proof byte-for-byte and by inode/link identity. The executable is 3,829,760 bytes,
SHA-256 `41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The stock 3,445-byte `data/data.txt` is
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
Three shared browser assets and the pinned Node24.18.1/Chrome executable hashes
were authenticated too. Chrome was never launched; there is no fresh mounted
media, before-first-slice, UI-version or six-fighter route receipt.

## Original schedule and separate primary presentation paths

Addresses below are original PE virtual addresses, not Wasm PCs. The retained
listings are linear disassembly, not a complete interprocedural CFG proof.
The first instruction printed at `0x439290` starts mid-instruction and is
discarded; the schedule analysis starts at the valid `0x43929b` boundary.
`static-check.cjs` independently checks the exact stock bytes, PE imports and
the critical relative-branch target without executing the guest.

| Original location | Established control flow |
| --- | --- |
| `43929b..4392b7` | Load `timeGetTime` from IAT `442178`, take the initial accumulator baseline in ESI; load PeekMessageA/GetMessageA imports. |
| `4392ba..4392f4` | Pending messages use GetMessage/TranslateMessage/DispatchMessage and loop. GetMessage returning zero exits at `439335`. These pump iterations are not updates. |
| `4392f6..439306` | With `frameControl` at `445968` nonzero, unsigned `now-ESI <= 33` returns to the pump. This is polling, not a Sleep call. |
| `439308..439315` | If unsigned lag exceeds 100 ms, resample time and replace ESI with `now-100`. This bounds backlog rather than replaying every missed tick. |
| `439318..439333` | Add 33 ms to ESI and call `4394f0`. A nonnegative return loops; a negative return calls `4393e0` recovery before looping. This counts dispatch eligibility, not necessarily combat updates. |
| `4397b3`, `424df7` | Main mode zero calls `424d60`; its state two calls match routine `41d690`. Loading, title, editor/other-mode and menu dispatches have different work. |
| `41d690` onward | Match entry toggles `448078` and `448088`, advances smaller cyclic values, and can perform loading when `44598c` is set. Alternate-entry input handling is not proof of half-rate physics. |
| `420327..4203e2` | Pause state `448038=2` becomes paused plus one-step flag `44803c=1` and enters the full path. State 1 with `448028=0` and `445994=0` follows the fast paused-render path, presents at `4203b8`, cleans up and returns `4203d9`. Other cases enter `4203e2`. |
| `4208b3..4208bb` | Nonzero `445994` diverts to `424086`: menu work, separate primary call `424123`, cleanup and return. It does not traverse the ordinary object-update body. |
| `4208c1..423987` | The ordinary path includes object/state, movement/collision and drawing work. Its later round-counter logic precedes primary call `424062`, cleanup and return `424083`. Full callee/skip coverage remains unproved. |

The scheduler's nominal steady-state budget is **1000/33 = 30.303 dispatches/s**
when enabled and able to keep up. Integer timer eligibility is strictly greater
than 33 ms, so the first eligible integer difference is 34 ms; advancing the
accumulator by 33 ms does not imply a fresh 34 ms delay after every dispatch.
Unsigned 32-bit subtraction preserves short elapsed intervals across timer
wrap; the accumulator add wraps modulo 2^32. Long stalls invoke the 100 ms
backlog clamp. These are source-derived scheduling facts, not a measured real
combat cap, a claim of exact finite-window throughput, or a pacing alteration.

The original primary helper at `439490` has the previously retained nine direct
call sites: `411dd4`, `416f9a`, `41967d`, `41d891`, `4203b8`, `424062`,
`424123`, `424ddb`, `427f25`. Its Blt return `4394bd` is therefore shared
across ordinary, loading, paused and menu work. Neither aggregate presents nor
page rAF can stand in for completed combat updates.

## Round-counter wrap and the rejected terminal marker

At `423987`, EAX loads end-age `448020`. The actual instructions are:

```text
42398c cmp eax,100
42398f jge 4239bf
423991 cmp [448038],esi
423997 jne 4239a1
423999 cmp [44803c],esi
42399f jne 4239bc
4239a1 mov ecx,[448004]
4239a7 inc ecx
4239a8 cmp ecx,59940
4239ae mov [448004],ecx
4239b4 jl 4239bc
4239b6 mov [448004],edi
4239bc cmp eax,100
4239bf jle 42405b
```

The ordinary round counter is conditional: it skips increment on the pause
condition unless single-stepping, and on end-age at least 100. At 59,940 it
stores EDI instead of continuing monotonically. A modulo delta alone is not a
game-step counter across pause, summary, reset or menu boundaries. EDI/ESI
values and full-path invariants require proof before giving these globals
semantic names beyond the observed comparisons.

Crucially, `42398f` is bytes `7d 2e`: target **4239bf**, not 4239bc.
The control's proposed `4239bc` marker is bypassed by the age>=100 path.
`4239bf` is a further source lead, not a qualified replacement. No alternative
address was armed or tested after this failure. A full update terminal also
does not by itself establish successful primary-frame completion or six alive
fighters; those remain separate observations.

## Maintained observation wiring and failed control

The published path inspected was `host.js` `_setLogicalFrame` and
`_readLogicalFrameCount`, `lib/guest-thread-host.js` serialized Worker calls,
`lib/guest-worker.js` command handling, and marker handler/decoder/compiler
logic in `src/09a8-handlers-directx.wat`, `src/07-decoder.wat` and
`src/07e-uop-compiler.wat`. Setting the logical marker reaches the main instance,
owning guest Worker and thread-manager instances; reads use the owning Worker
and sum secondary instances. Marker handler 476 increments the per-instance
count. The marker forces a decode boundary and excludes crossing folds/uops.
Pace zero and present-cap zero avoid marker pacing. The legacy debug
`set_count` path disables normal tiers and was not used.

The isolated control loaded the authenticated module and original PE, then
initialized synthetic fixture registers/data to exercise the original terminal
and pause-gate snippets. This is **not normal game execution** or a live game
state edit. Its proposed assertions covered four chain/uop combinations,
increment/wrap/pause/end-age controls, marker off, tier guard zero, pace zero
and the maintained host read. They did **not pass**: the first assertion found
marker delta **0 instead of 1 after the bounded 12-block attempt**. The child
actually joined **exit1/signalnull**. No `counter-controls.json` success record
exists. Later intended cases did not execute.

The fixture did not record per-block EIP/halt state, so the zero delta does not
identify an emulator bug or distinguish fixture setup, loading and execution
causes. Its proposed age=100 expectation was also invalidated by the independent
branch check. The exact failed source is retained; no success or broad observer
overhead claim is inferred from reading maintained source. Real Worker wiring,
observation perturbation and full-game marker semantics remain unproved.

## Scope closure and limits

The first supervisor invocation used the wrong argument shape and refused
before spawning. The corrected invocation was only the isolated control:
120-second deadline plus 20-second cleanup, actual duration about 0.28 seconds.
It held the heavy lock and all three emulator slots. Receipt reports no forced
termination or leak and sampled disk minimum 6,893,387,776 bytes. Admission
checked available RAM >=2.5GB, disk >=6GB plus output allowance, current sole
worker roster and guardian416292/start186173402 expiry17:21:34.933Z. These are
point checks and two disk samples, not continuous RAM/contention history.

Physical closure independently checks the fixture child510640 and supervisor
510630, both process groups, and the leases. No private browser TMP namespace,
CDP endpoint, interactive client, gameplay capture or guest Quit existed. The
shared guardian was left live. No new native/game scope followed the blocker.

The existing full200 observer-cost admission remains closed: the retained
representative projection is 4,294.199727 seconds against 2,400 seconds. This
task made no ORIGINAL/RECORD retry, window search, cap change, clock switch,
quality/roster reduction, optimization, full release or perf-entry claim.
No bench box was created; box ID/state/expiry/stop receipt are null.
