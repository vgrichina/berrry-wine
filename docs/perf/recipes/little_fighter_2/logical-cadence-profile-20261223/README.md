# LF2 cadence prerequisite failure: recovery

Outcome: source-derived 33 ms dispatch schedule and a rejected candidate
terminal marker; **no qualified logical observer, fresh original, combat rate
or profile**. Read the [finding](../../../../re-notes/lf2-logical-cadence-profile-20261223.md).
Durable evidence is `scratch/runs/P1-lf2-logical-cadence-profile-20261223/`.
This recipe does not authorize another game or reopen a failed scope.

The stock executable SHA-256 is
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Media recovery follows the existing [stock preparation recipe](../stock-gameplay-20261223/README.md).
Keep all 517 payloads and the full stock index; never overwrite a shared inode.
The canonical module is retained by reference in `compiler-equivalence.json`,
SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Git at `d9ea27b0b2f99c87352f77339c609be205cb55e8` plus the sixteen-file
`foreign-before.binary.patch` records the source view. No source tree or media
copy was archived. `compiler-equivalence.json`, `source-config.json`,
`source-audit.jsonl`, `media.json`, `original-stock-equivalence.json`,
`browser-inventory.json` and `runtime-inputs.json` retain the actual checks.

The static-only check can be reproduced without Wasm, a browser or guest input:

```sh
node docs/perf/recipes/little_fighter_2/logical-cadence-profile-20261223/static-check.cjs \
  test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe
```

It verifies original PE import names and exact critical bytes, especially
`42398f: 7d 2e` targeting `4239bf` and bypassing proposed marker `4239bc`.
It does not prove a full interprocedural update/frame invariant. The retained
`outer-loop.txt` begins at a bad instruction boundary; discard its first line
and use valid boundary `43929b`. Some exploratory filenames (`combat-linear`,
`input-frame-gate`, `state-dispatch`) are search labels, not established function
semantics. Recover the useful listings with published `tools/disasm_fn.js`,
the stock PE and the exact start/count recipes in `recovery.json`.

`authored-sources.patch` records the exact new run-local authentication,
preload, admission and failed-control scripts as additions. It is an archive of
the failure, **not an approved runnable caller**. In particular do not rerun
`prove-counter.cjs` or interpret its later, unexecuted expectations as evidence.
The failed control's native receipt and result agree on actual exit1/signalnull,
no forced termination and no leak. `fixture-failure.json` records the assertion
from the live tool output; no separate stdout file or EIP trace was captured.
`closed-scope.json` records the independent physical checks. No endpoints exist
to reuse, no game Quit was attempted and no original started.

Before any separately authorized successor depends on counts it needs an
original-path proof covering initialization, pause/single-step, menu diversion,
end-age skip, counter reset/wrap, timer wrap and completed primary work, plus
meaningful maintained owning-Worker controls with normal tiers and pacing off.
The stock six-fighter UI route and all declared complete >=20-second normal
windows must then preserve loading, pauses, deaths, quiet tails and slow samples.
Present/rAF counts stay separate. A below-cap result requires a bounded owning
Chrome profile of guest/render/page work with host contention and observation
cost explicit. These are unmet requirements, not results from this attempt.

The full200 ORIGINAL/RECORD capture remains cost-blocked; no window search or
retry was performed. No production instrumentation changed, so no new FULL
build is claimed. No box was created: ID/state/expiry/stop receipt null.
