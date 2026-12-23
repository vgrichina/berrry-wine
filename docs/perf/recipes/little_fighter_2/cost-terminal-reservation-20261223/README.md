# LF2 complete terminal cost recovery

Read the [findings](../../../../re-notes/lf2-cost-terminal-reservation-20261223.md)
and [case metadata](recipe.json). Evidence is retained in
`scratch/runs/P2-lf2-cost-terminal-reservation-20261223/`.

The bounded cost sink repair is committed as `eb2a3ca09`. Terminal totals
receive their exact final UTF-8 byte budget before optional prefix rows.
At most64KiB of optional serialized rows are buffered until close; output
remains at most65,536 bytes, with256 distinct phase/name pairs. A census
that itself cannot fit, or exceeds256 names, explicitly refuses completeness.
Counter and nested exception semantics are unchanged. No streaming prefixes
are available before close, and interrupted scopes cannot supply a census.

`build-proof.json`, `build.log`, `focused-adapter.log`,
`focused-terminal.log`, `test-discovery.log` and `publication-code.json`
recover focused regression checks, normal locked physical FULL with
NODE_OPTIONS unset, the explicit three-file code commit and immediate strict
pull/push before the affected original. Git is the source archive; retained
foreign binary diffs identify WIP excluded from the pinned runtime.

`authenticate.cjs`, `runtime-auth-pinned/`, `source-config.json` and the read
audit authenticate published runtime bytes, all188 actual compiler reads,
165 compiler fact inputs and all518 media/config rows. Use exact
Node24.18.1 and canonical module paths from `case.json`; the dirty shared
build is separate. `prepare.cjs` creates the current restoring manifest and
load recipe, preserving historical saving provenance separately.

The actual committed source recipe selects verifier
`scratch/runs/P1-lf2-normal-full200-capture-20261223/verify/exact/S.wasnap`,
SHA-256 `4b1765052de3e330bbe32bf39b0876ebc8fe8171a581759ef6f32e66d84a84c0`.
Do not substitute the warm16306b98 seed. Production stays5175..5375 with
stop5376 and all200 original key edges. Only screenshot destinations change.
Prior full200 A/C/R and actual203 DD eligibility remain by reference.

`common.cjs`, `scope.cjs`, `watch.cjs` and `launch.cjs` derive from the
predecessor's final corrected caller, with fresh task namespaces and current
sole-worker identities. `wrapper-review.json` records that review. The watcher
monitors owner/stage loss while allowing leaf exit and bounded report drain.
Fresh `refusal-delayed`, `complete-corrected` and `both-death-corrected`
controls exercise actual CLI2 with1000ms fsynced pending-report delay,
CLI0/ordinary Quit and simultaneous owner/stage death. Independent closure
checks retain missing expected-death inner waits as UNKNOWN. Production EOF
behavior and the failed predecessor are unchanged.

`cost/` is the single authorized600-second native /595-second driver
diagnostic for5175..5185. Read its actual terminal census, atomic CLI join,
native and watchdog joins and independent closure; END alone is insufficient.
`audit-cost.cjs` checks full25-chunk endpoints, all512MiB including zeros,
all5,175 globals, all21 HOST parts, raw META/future inputs/callback state,
API0 and read-only frameControl1 against the retained genuine case.
`cost/cost-analysis.json` records the resulting admission decision.

Do not execute spent launch namespaces or contact closed endpoints. Preserve
2400 seconds ORIGINAL /2400 RECORD /5000 outer, RAM2.5GB/disk6GB floors,
actual weighted leases, disk-backed TMP and guardian coverage of the entire
bound. No reduced roster, fake API logger, active100 relaxation, changed
clock/quality or retry loop is authorized. Capture-cost admission is distinct
from final CPU/performance measurement, which requires the owner's quiet
multi-game or full A/B workflow. No box was created; all box fields are null.
