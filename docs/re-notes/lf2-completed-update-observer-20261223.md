# LF2 completed-update observer: mechanics proved, provenance still open

The repaired isolated controls pass, but **no completed ordinary-update observer
is qualified**. No fresh original, six-fighter combat window,
busy rate or top-cost profile was admitted. This is a bounded remaining blocker,
not an emulator failure or a release/performance qualification.

Run: `scratch/runs/P1-lf2-completed-update-observer-20261223/`.
[Recovery and byte checks](../perf/recipes/little_fighter_2/completed-update-observer-20261223/README.md).
Base: `f985e886482b970348f6b3a242d0282d1a5f6780`.
Disassembly and synthetic guest execution here are solely emulator compatibility
and performance engineering. No original executable bytes or live gameplay
state were modified; no real-user input was captured.

## What the original bytes establish

The scheduler's unsigned elapsed-time test at `439303` admits dispatch only
after more than 33 ms; `43931e` advances its accumulator by 33 ms. The backlog
clamp and modulo-2^32 clock arithmetic are dispatch eligibility, not proof of
completed updates or an observed combat cap. The shared primary helper
`439490` has nine known direct callers, including load, paused, menu and
match-body paths. Neither its entries nor its return `4394bd` is a unique
ordinary-update marker.

The match routine starts at `41d690`. Its loading branch at `41d70c` can do
initialization and rejoin at `41f734`. At `420327`, pause value 2 becomes
pause=1/single-step=1 and enters the body at `4203e2`. Ordinary pause=1,
menu=0/screen=0 takes the short render path beginning `420368`, presents at
`4203b8`, and returns at `4203d9`. Other gate outcomes pass through `4203dc`,
which clears pause. At `4208bb`, a nonzero screen value diverts to `424086`,
with a separate primary call at `424123`. These are independently verified
branch snippets, not an execution of the entire routine.

The late round-counter sequence is:

```text
423987  eax = [448020]                 end age
42398c  signed compare eax,100
42398f  jge 4239bf                     bypasses 4239bc
423991  compare [448038],esi           pause
423997  jne 4239a1
423999  compare [44803c],esi           single step
42399f  jne 4239bc
4239a1  ecx = [448004]; ++ecx
4239a8  signed compare ecx,59940
4239ae  [448004] = ecx
4239b4  jl 4239bc
4239b6  [448004] = edi                 zero in fixture
4239bc  signed compare eax,100
4239bf  jle 42405b
4239c5  signed compare eax,350         summary-tail boundary
```

`4239bc` remains rejected as a universal marker: age 100 takes the original
`7d 2e` branch directly to `4239bf`. Moving the marker to `4239bf` counts
both the ordinary and summary-tail cases. `4239a1` identifies entry to the
round-counter advance, before the primary call at `424062`. That is a more
specific **candidate**, not established provenance for all completed updates.
This finding does not prove that `4239a1` is wrong; it states exactly what has
and has not been demonstrated.

The unresolved load path is concrete: `4210a1` checks `[44598c]==2`, clears
that flag and branches to `4210c4`, skipping the call to `41b910` at
`4210bf`. The controls reach both sides but do not execute that callee or
the intervening full body. Whether this and the initial load/rejoin path may
reach a candidate without completing the intended ordinary work remains
unproved. There is also no executed proof of completion through presentation
and return. A successor needs the interprocedural update contract, including
these paths, rather than choosing an address from a positive delta.

## Repaired controls and their limits

The finite development interval was `18:07:54.841Z` through `18:17:10.529Z`,
within the original 600-second deadline `18:17:54.841Z`. Six isolated native
scopes closed. The original earlier `prove-counter.cjs` was preserved and
not rerun. Its first age-0 delta0/exit1 still has unknown cause because it
captured no EIP/halt trace. A current passing age-0 control cannot explain
that historical failure.

This attempt preserved two authored fixture failures and corrected them:

* `focused-matrix`: queried nonexistent `get_present_cap`, receiving null;
  the preceding original-snippet counter trace already had the right delta.
* `focused-matrix-fixed`: expected a stop at `4203e2` after `4203dc`, but
  both instructions lie in the same decoded execution block. Its bounded
  16-step trace was retained. The corrected test observes `4203dc` before
  the pause-clear block; it does not pretend an unobserved boundary occurred.

The final `focused-traced` run passes **90 original-snippet controls**, with
EIP, ESP, yield flag/reason, halt, last/total block counts, counter, timer and
flags journaled and fsynced after every bounded `run(1)`, before assertions.
It loads the stock PE into a 512 MiB shared-memory synthetic fixture, uses
maintained imports and an allocated stack, and explicitly initializes ESI=1,
EDI=0 and the necessary data fields. Snippets stop before callees/returns;
this is not game initialization or gameplay.

Eighty controls cover all four chain/uop settings: age -1/0/99/100/101/350,
pause/single-step gates, screen diversion, the round counter's 59939→0 wrap,
signed overflow boundary 7fffffff→80000000, and marker-off execution. Eight
additional controls distinguish `4239bc`/`4239bf`; two cover the load branch.
The summary controls stop at `4239c5`, before drawing; they do not prove a
complete summary exclusion path. The short snippets prove the configured
tier flags, not that every snippet becomes hot enough to install a uop tier.

The fixture uses the actual maintained `GuestThreadHost` Worker and
`WineAssembly._setLogicalFrame/_readLogicalFrameCount`. The owning Worker
counter advances while the page instance's counter stays zero, and the host
read returns the owning count. Marker pacing is zero, present cap zero,
sleep-yield zero, tier guard zero, and chain/uop flags remain as configured.
No shared instrumentation, pacing, rendering, audio or tier code changed.
The separately run maintained `test/test-present-logical-frame.js` passes
50 assertions, including installed uop execution and marker-off behavior.
Its final run has a test-only journal wrapper recording every run's
EIP/yield/halt/block counts before the maintained test's assertions. The
earlier two executions of that maintained suite retained assertion output
without this per-run journal; the final repeat does not retroactively supply
their missing traces. All authored original-snippet stepping was journaled.
The
maintained suite deliberately tests paced configurations too; those are not
settings used by the original-snippet controls or a game.

The maintained marker counts entry **before** its original instruction,
using a per-instance i32 increment; it is not inherently a completion hook.
Its 2^32 wrap and the host's unsigned per-instance sum are source-established,
not exercised by 2^32 live iterations. The original round timer's signed
59940 threshold/reset is distinct from this observer counter and from the
scheduler clock wrap. The source also splits/recycles decoded blocks and
guards folded/uop paths around a marker. Thus pacing-off does not imply
zero observational overhead; no overhead measurement is claimed.

## Source, media and physical closure

The canonical module is the retained 2,950,067-byte module SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 188 actual compiler reads (176 distinct paths), 165 WAT facts inputs and
compiler inventory were checked against this task's published Git source.
The successful earlier compile receipt and exact Node binary were verified;
this task did not perform a fresh compilation or use the dirty physical
`build/wine-assembly.wasm`. The scoped Git-source loader preserved foreign
WIP and records actual source reads.

The stock executable SHA-256 is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All 517 stock payload files plus metadata matched the earlier stock proof,
including inode/link identities. These are the correct registered **v1.9**
bytes: [the corpus note](little-fighter-2.md) pins this exact executable and
`lib/apps.js` registers the `lf2_v19.exe` installer. The task's stock-2.0
requirement was a coordinator authoring error, corrected at 18:24 UTC; it
was not an owner requirement or a corpus fault. The installed readme and
2002 PE timestamp agree with the intended v1.9 target. No v2.0 substitution
or media recovery is needed. No fresh UI version evidence was obtained.
The ROOT task-file clarification at `18:18:49.029Z` permitted read-only path
discovery in the same one original before full marker qualification. It was
read during closeout and recorded on the board. The erroneous version
requirement still prevented a run in this scope. No original scope was
consumed; the subsequent version correction removes that false blocker.

Each native scope revalidated actual sole roster row 694306/694296,
guardian 613295/start 187145338 and its finite expiry, RAM≥2.5GB/disk≥6GB,
then held the heavy lock and all three emulator leases. Each had an independent
finite resource watchdog and disk-backed owned TMP. All actual CLI/native/
watch joins, both pipe EOFs, gzip finish/fsync and whole-stream decode are
retained, including the failed controls. Each created owning Worker was
stopped with an actual exit event and awaited join; Node terminate's Worker
exit code 1 is recorded, not described as an original game exit. PID/PGID
absence, TMP descriptor closure/removal and four free locks were checked
separately after joins. Sampled process discovery is not proof of an
unsampled short-lived process's join.

No Chrome, browser client/controller or original game was started, so no
normal game Quit, audio/input consequences, present/rAF rate, combat rate or
owning Chrome profile exists. No CPU/A-B measurement, quiet box, capture
retry or window search occurred. No production code changed and no new FULL
build is claimed. Box ID/state/expiry/stop receipt are all null. The existing
root guardian is left running. The result remains **observer provenance
blocked; no original run**, with the controls available for the next bounded
read-only original-path discovery task. Correct v1.9 media is already present;
game-step rates remain unqualified until marker provenance is established.
