# LF2 custody / genuine normal full200 recovery

Read the [findings](../../../../re-notes/lf2-custody-normal-full200-20261223.md)
and [case metadata](recipe.json). This is a precise capture-cost blocker,
not an accepted perf-suite entry. Evidence is retained in
`scratch/runs/P1-P2-lf2-custody-normal-full200-20261223/`.

`authenticate.cjs`, `runtime-auth-pinned/`, `source-config.json` and the read
audit recover the published runtime view, all518 media/config rows and
canonical compiler-source equivalence. Git plus the retained foreign binary
diff is the source archive. Do not copy source trees, media or frame series.
Use the exact Node24.18.1 and module paths pinned in `case.json`.

`earned-load-recipe.json` selects the actual committed verifier S5175:
`scratch/runs/P1-lf2-normal-full200-capture-20261223/verify/exact/S.wasnap`,
SHA-256 `4b1765052de3e330bbe32bf39b0876ebc8fe8171a581759ef6f32e66d84a84c0`.
The warm snapshot's16306b98 hash is different. `saving-restoring-provenance.json`
preserves that distinction and historical saving versus current restoring
manifests. `production-input.txt` preserves all200 key edges and stop5376;
the production window remains5175..5375.

Run-local `common.cjs`, `scope.cjs`, `watch.cjs` and `launch.cjs` implement the
four leases → native owner → parent-bound bounded driver → actual CLI route,
plus independent finite cleanup. The direct-child wrapper is:

```js
{
  command: '/usr/bin/setpriv',
  args: ['--pdeathsig', 'KILL', '--', '/bin/sh', '-c',
    '[ "$PPID" = "$1" ] || exit 125; shift; exec "$@"',
    'lf2-owned-parent', String(expectedParentPID), nodePath, ...targetArgs]
}
```

The wrapper alone is not whole-tree proof. See `custody-proof.json`, the
corrected custody controls, actual descendant identities, and per-scope native,
watchdog, pipe and physical-closure receipts. Missing expected-death inner
waits remain UNKNOWN. The corrected watcher must distinguish owner/stage loss
from an ordinary leaf exit, including a failed policy/argument exit whose
driver has not yet atomically published its report. Global CLI EOF behavior
is unchanged. Failed preliminary fixtures remain failed.

`cost/` is the only actual cost capture. It reached START/END5175..5185 and
the unchanged active100 refusal. `observer-cost.jsonl` has515 rows/57,142 bytes;
the last row says `complete:false`, `reason:"byte-limit"`, `trackedNames:99`.
No complete census or timing admission is available. The first watcher's
exit/publication race also killed the joining owners; its pending CLI report
is not promoted to a successful/atomic receipt. `diagnostic-state-audit.json`
records independent full-state endpoint matching and both specific failures.
`cost/cost-analysis.json` deliberately contains no extrapolated phase times.

Do not execute the spent launch namespaces or contact their old endpoints.
A future separately authorized task must first remedy the bounded cost sink's
terminal reservation with meaningful tests, preserving64KiB/256-name limits,
complete aggregate semantics and optional-prefix suppression. Any production
change requires the author's focused checks, exact locked physical FULL with
NODE_OPTIONS unset, explicit own-path commit, immediate strict pull/push and
affected run. The current task makes no such production edit or retry.

Preserve2400 seconds each /5000 outer, RAM2.5GB/disk6GB, real weighted slots,
disk-backed TMP, guardian coverage of the entire bound, independent finite
cleanup and actual waits/EOF/gzip/fsync/PID+TMP closure. Eligibility, process
fixtures and partial timing cannot grant live ORIGINAL capability or perf
acceptance. Final CPU/optimization figures require the owner's quiet multi-game
or A/B benchmark workflow. Box ID/state/expiry/stopReceipt are null.
