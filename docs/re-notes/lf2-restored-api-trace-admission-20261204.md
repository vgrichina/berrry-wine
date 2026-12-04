# Restored API trace admission, 2026-12-04

**Reproduced and repaired in the shared tree; code publication remains blocked
by foreign runner WIP.** The tiny authored guest proves that a checkpoint saved
with `api_log_on=0` suppresses an explicitly requested `GetMessageA` trace on
both startup and control-load restores. This is emulated Windows guest input
diagnostics for game compatibility, not real-user input capture. No original
LF2 execution, disassembly, browser, download, performance run or Boat was used.

Evidence: `scratch/runs/20261204-lf2-restored-api-trace-admission/`.
The earlier [retained-run diagnosis](lf2-cap-and-retrieval-boundary-20261204.md)
was the starting point. Existing `test-cli-trace-api-paused.js` covers toggling
without restore and depends on SkiFree; `test-snapshot-control.js` checks
snapshot equivalence without requiring an API exit. Neither proves this contract.

`test/test-cli-snapshot-api-trace.js` authors an 8704-byte PE containing only a
GetMessageA loop. It identifies the logging global by comparing exported mutable
globals across `set_api_log(0/1)`, restores the selected state, saves normally,
and checks the actual GLOB value. No global index is guessed. Each fresh frozen
restore receives two marked messages through the ordinary control queue and
runs two batches after each. The second call is wholly attributable after the
saved pending call has returned. Guest MSG bytes are checked independently.

| Restore/request | Saved flag | Before | With repair |
|---|---:|---|---|
| startup / selected trace | 0 | flag 0; no API exit | flag 1; actual exit |
| control-load / selected trace | 0 | flag 0; no API exit | flag 1; actual exit |
| startup / paused selected trace | 1 | flag 1 | flag 0; no API exit |
| control-load / quiet | 1 | flag 1 | flag 0; no API exit |

All four cases receive MSG `[0,0x8123,0x1357,0x2468]` before and after the
repair. The positive record requires the authored call return address
`0x00402011`, `GetMessageA`, its actual `=> TRUE` exit and the separate copied
out-MSG line. No counts or dispatch-trace flag is supplied. The initial harness
expected numeric/short-hex formatting; that assertion was corrected to the
existing BOOL/padded-hex format. `verified/checks.json` records the final passing
run; `fixed/` preserves that earlier harness assertion failure honestly.

The isolated production change reapplies `apiLogRequired(traceApiOn)` after
each restore, through the main owner and existing all-thread setter. Startup
counter behavior is preserved. No snapshot format, input, cap or ACK semantics
change. Focused guest regression, 12 API observer groups, two snapshot transport
configuration tests, test-tier check and the full locked build pass.

Publication boundary: the runner already had 75 added/19 removed foreign lines,
including untracked progress/right-button dependencies. Explicit whole-path
commit would adopt them. The two-block runner fix and dependent new regression
therefore remain tested, uncommitted WIP; isolated patches, reverse-reconstruction
verification, exact Git base and relevant foreign diffs are retained. Only this
ready note is committed and immediately strict-SSH pulled/pushed. LF2 retrieval,
binding and action remain UNKNOWN; this proves only authored trace admission.

All guest processes exited and native supervisors report no tracked leaks.
One emulator slot was held per sequential suite; sampled disk remained above
6 GiB. No box was created: ID/state/expiry/stop receipt are null. Ownership is
released and `result.json` is written last.
