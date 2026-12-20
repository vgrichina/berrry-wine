# Bounded replay units (5556)

`tools/wasm-replay-unit.cjs` runs one finite, independently acknowledged replay
unit. This is authored emulator replay/process-lifecycle tooling, with no
production emulator change or performance optimization. The retained 5552
command `cmd_agt2nsfkgfm9` timed out at 30.005 seconds with SIGTERM/143; its
engine-parent custody remains UNKNOWN and its partial rows remain unaccepted.
Nothing here reruns or repairs that scope.

Invoke `node tools/wasm-replay-unit.cjs run CONFIG.json`. Configuration is strict
JSON schema version 1 with these required fields and no additional fields:

| Field | Meaning |
| --- | --- |
| `schema`, `unitID` | `1`, unique 1–80 character alphanumeric/underscore/hyphen ID |
| `engine` | `{kind,path,sha256,args,versionArgs,version}`; kind `node`, `d8`, or `sm`; actual ELF executable, absolute path, SHA-256, literal argv arrays, exact trimmed version stdout |
| `module`, `warp`, `wasnap` | Each `{path,sha256}`, absolute file path and SHA-256 |
| `fixed` | `{counts,runCalls,firstMark,lastMark,hash}`; counts has exactly `xcalls,icalls,mem,memBytes,insts`; hash is the two recorded FULL memory hash words |
| `warmup`, `repeats` | Explicit 0–1 warmup runs and 1–3 measured runs |
| `runtimeMs` | 1100–20000, including input checks, version probe, startup, all warmup/measured work and cleanup |
| `apiEnvelopeMs` | At least runtime + 3000, at most 30000; the caller must explicitly supply the corresponding Boat `timeoutMs` |
| `deadlineMs` | Finite absolute epoch milliseconds, within that API envelope; fresh for each RPC |
| `receipt` | Absolute destination; an existing destination rejects without overwriting |

The runtime budget starts at function entry. Engine startup has no separate
unbounded allowance. One second of the runtime is reserved for cleanup and two
seconds before the absolute deadline remain outside execution. Both monotonic
elapsed time and the absolute deadline are checked. Inputs have a 256 MiB
per-file limit and are streamed through SHA-256 before and after execution.
Engine stdout plus stderr are capped at 64 KiB per invocation, and the final
receipt at 256 KiB. No retry or continuation is performed.

This first version accepts a single WARP file, restores its embedded SNAP and
uses the unchanged replay core with FULL hash and exact export/import results.
It passes no loose, cross-build, guest-hash, setting or fingerprint override.
Segmented streams have no segment loader and fail closed. The WASNAP is an
independently SHA-pinned, checksummed module-only companion, **not an execution
input or proof of CLI/session restore or equivalence to the embedded SNAP**.
The companion reader accepts only uncompressed version-1 META/MEMM/GLOB chunks,
unique empty IDs, exact lengths, all chunk SHA-256s and the exact trailer digest.
Compressed or host-session snapshots fail closed; existing snapshot readers and
fingerprint/checksum guards are unchanged.

Every version probe and engine invocation gets its own Linux user/PID namespace:
`setpriv --pdeathsig KILL` followed by `unshare --user --map-root-user --pid
--fork --kill-child=SIGKILL`. Namespace init is a short Node guard that checks
the enclosing driver's host PID/start token before spawning and every 10 ms.
It exits on driver loss or deadline. Kernel namespace teardown kills all members,
including grandchildren missed by polling or escaping a process group. There
is no weaker fallback, detached engine, global signal, ptrace/seccomp layer or
persistent remote parent. Driver cancellation signals only its own direct
namespace launcher. Launcher exit, both actual pipe EOFs, launcher PID/start-token
absence and a zero exit are required. Namespace teardown supplies complete
membership closure rather than a sampled descendant inventory. Abrupt driver
death cannot emit a complete receipt.

`/usr/bin/time` performs the wait4 CPU accounting around the actual engine.
Only a single exact `REPLAY-CPU USER SYS 0` stderr record is accepted; unexpected
stderr fails closed. Counters are labeled whole-engine-process user/system CPU
with 10 ms reporting resolution. They include startup, parsing, compilation,
restore, warmup, measured work, full checks and waited descendants. Version-probe
CPU is excluded. They are **not isolated measured-window CPU**. The receipt
records warmup/measurement counts and how many replay parses/compiles occurred;
replay `pureMs`/`windowMs` remain wall diagnostics and never become CPU values.
Zero counters are retained at this coarse resolution without a performance claim.

Complete receipts publish via an exclusively created, fsynced sibling and atomic
no-overwrite hard link, only after closure and all work/state checks. Failure
prints a bounded diagnostic and publishes no CPU receipt. CPU-protocol rejection
now includes its raw stderr and already-verified closure; it still accepts no
partial row. A SIGKILL can leave a small temporary generated script directory;
callers should provide a task-owned TMPDIR and remove it after closure.

`node tools/wasm-replay-unit.cjs aggregate RECEIPT...` validates complete receipts,
all rows, exact work/state and zero-exit/EOF/namespace closure. It rejects duplicate
unit IDs and mixed engine identity/argv/version, module, WARP, WASNAP, fixed work,
warmup or repeats. Aggregation only sums like receipts; it makes no median,
optimization or gain decision. Receipt JSON is a local evidence protocol, not a
signature or defense against deliberate artifact tampering.

The tracked subprocess test creates a tiny authored module and WARP, runs real
native Node processes and verifies success, invalid pins/schema/version, wrong
fixed work/state, malformed/short output, nonzero exit, ambiguous CPU records,
expired/excess budgets, a runtime deadline, cancellation, abrupt parent death and
grandchild cleanup. Recorded PID/start identities close and an unrelated sibling
survives. Aggregate rejection cases cover partial/mixed/duplicate/cancelled rows,
wrong work, missing EOF, nonzero exit and invalid CPU. Tests read no retained runs.

The separate smoke queue was saved before creation: three new authored 64 KiB
WASM/WARP/module-only-WASNAP cases (1000/2000/3000 loop iterations), one warmup
and one measured replay each, V8 plus SpiderMonkey, six planned RPCs. These are
replay-protocol fixtures, not emulator/game performance samples. Full pagination
found zero running benchmark boxes. Own box `bx_m4uhp348`, named
`wine-bench-replayunit-202612140309`, had TTL 1800 and initial expiry
2026-12-14T03:39:03.755Z. jsvu installed V8 16.1.152 and SpiderMonkey
JavaScript-C163.0; CPU was AMD EPYC, four cores. Only the permitted WASM, WARP,
WASNAP and replay helpers were uploaded.

The first V8 unit exited API status 1 in 0.311 seconds, `timedOut:false`, rejecting
`CPU counter protocol`. **No remote unit receipt was accepted.** Original raw
counter stderr was not retained by that version, so the precise parser input is
unknown; later diagnostics improve that without rerunning the failed unit.
SpiderMonkey and the remaining five units were not run. No retry, stale RPC
continuation, timeout extension or remote performance claim followed. A preflight
readiness mistake (the ready box reports `idle`, not `running`) was corrected
before any engine unit; it was not a runtime timeout or engine retry.

Remote output and metadata were retrieved and SHA-verified before stop. The
read-only closure scan found no surviving own unit guards or installed engine
executables. Stop was verified ARCHIVED at 2026-12-14T03:11:54.281Z, receipt
`stop_df04df8653e441a7`, completed, forced=false. No deletion was attempted. The
independent finite local watchdog verified archived state and exited. This is a
normal stopped end state and says nothing about the old 5552 custody.

Local validation and publication outcomes are recorded in
`scratch/runs/bounded-warp-replay-units-20261214T5556/result.json` (written last),
with exact source/queue/helper/module/corpus pins, subprocess identities,
transport/API responses, the smoke blocker, box lifecycle and all build attempts.
The first Node24 full build failed compiler peak RSS 415.9 MiB against a 407 MiB
limit. An attempted 192 MiB old-heap cap caused a host-import-signature gate OOM;
both failures are retained. Final Node24 full build passed with task-local
`NODE_OPTIONS=--max-old-space-size=512 --max-semi-space-size=4` (compiler peak
RSS 339.5 MiB), without changing any source gate or budget. Caller checks,
215 replay-boundary checks, five strict replay tests, twelve setting checks and
the final real-subprocess unit suite passed. No clean-module, Windows
parity, browser/game, CI, median, profile or performance-gain claim is made.

5572 diagnostic follow-up: caught rejections now retain separate stdout/stderr
observations for both version and execution commands, including row/schema
failures and actual timer failure diagnostics. Output exceeding the existing
64 KiB acceptance limit still rejects and kills the launcher; received chunks
are retained through closure. This changes neither CPU parsing nor acceptance.
The fresh remote rejection is documented in
[the 5572 note](replay-engine-cpu-protocol-5572-20261214.md); it does not identify
the unknown original 5556 stderr or grant an accepted 5556 receipt.
