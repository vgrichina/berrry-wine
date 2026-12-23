# LF2: direct controller-death custody prototype, 2026-12-23

A run-local prototype reproduced a direct child's survival after its bounded
controller was killed. Explicit Linux parent-death binding stopped that child
without changing the CLI's supported stdin-EOF behavior. **This is an authored
process fixture, not an LF2 original, a production fix or whole-tree proof.**

Evidence: `scratch/runs/P2-lf2-direct-controller-death-proof-20261223/`.
No emulator, game, additional worker, benchmark box or deployment ran in this
test. Existing production files were unchanged.

## Why EOF is not the fix

`test/run.js` deliberately ignores control-stdin EOF: an HTTP channel or the
existing schedule may still drive the run. Closing stdin must not globally
cancel that supported mode. `tools/bounded-control-driver.cjs` handles ordinary
cancellation, but a killed controller cannot run its signal/finally handlers.
The sampled descendant and nontransitive parent-death limits of
`tools/native-supervise.cjs` remain relevant.

The earlier LF2 full200 cost attempt lost its owner/stage and left a CLI
orphan. Its initiating signal remains **UNKNOWN**; this test does not identify
that sender or convert the failed capture into accepted evidence. See
[the full200 findings](lf2-normal-full200-capture-20261223.md).

## Actual fixture results

Each producer used the real bounded driver with an authored Node leaf. That
leaf acknowledged ping and deliberately stayed alive after stdin EOF. An
independent finite native supervisor remained responsible for test cleanup.

| Case | Observed result |
| --- | --- |
| Existing direct spawn; producer killed | Leaf survived, reparented; independently retired afterward |
| Explicit parent binding; producer killed | Leaf disappeared without controller cleanup code |
| Bound leaf; stdin EOF while producer alive | Leaf stayed alive; after producer death it disappeared |
| Incorrect expected parent | Exit125 before target execution; target marker absent |

The producer actually joined with SIGKILL in the first three cases. Its death
prevents obtaining a child wait receipt: those leaf waits are explicitly null.
Independent checks found all six leaf/producer PIDs absent. The outer native
scope and actual tool child joined0, `leaked:false`; the final result was
written after native join. This is functional evidence, not a timing result.

## Prototype and remaining work

The existing driver accepts a command/argument wrapper. The prototype bound
the direct Node child with `setpriv --pdeathsig KILL`, then checked its actual
parent before executing the target. Its fixed shell fragment was:

```sh
[ "$PPID" = "$1" ] || exit 125; shift; exec "$@"
```

The producer supplied its own numeric PID as the first positional argument
and passed the executable/arguments separately. The identity check refuses
execution if the expected producer is already gone before binding. No target
arguments are evaluated as shell code. `proof.cjs` retains the exact wrapper,
PID/start/UID checks, fixture and finite independent cleanup.

Before use for LF2, the same author must integrate and test the actual supported
locks → native owner → bounded driver → CLI hierarchy, including simultaneous
owner/stage loss and any real CLI descendants. Preserve ordinary completion,
EOF compatibility, honest missing joins and current resource/deadline limits.
Then measure the genuine normal full200 capture route under the existing
policy. No new LF2 cost sample, ORIGINAL/RECORD, perf entry or release pass was
obtained here; binding one direct child does not prove custody of grandchildren.
