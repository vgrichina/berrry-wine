# BG2 startup named-wait contract diagnosis, 2026-12-02

**Supported cause: the CLI used an unsupported caller-clock runtime.** The
finished startup ran `/usr/bin/node` **v20.20.2**; the pinned named-event
caller-clock contract accepts only Linux **Node 24.18.1 / libuv 1.52.1**.
Consequently cooperative T5's metadata producer returns
`{version: 1, error: 'ECLOCKSCOPE'}`. At `lib/thread-manager.js:2111`,
`entry.error` is the first true disjunct: the entry exists and its version is
1. `clock` is also absent as a consequence of that explicit error return;
its absence is not evidence of missing guest-clock initialization.

This is a static deduction from the retained launch identity and byte-matched
source, supported by authored controls, **not an observed runtime entry dump**.
The original log omitted the entry and error code. It establishes guest T5
failure before menu, irrespective of orderly CLI exit 0. No gameplay or
performance improvement is claimed.

Evidence: `scratch/runs/20261202-bg2-named-wait-contract-diagnosis/`.
Original scope: `scratch/runs/20261202-bg2-current-party-recruitment/`, permanently
closed. Dashboard parent: `T-c2cdfca7-6fdf-4927-aa08-823742849143` (fresh gameplay
or precise blocker); no promotion or perf-suite gate is satisfied here.

## Source and launch chain

- Original `provenance.json` records runtime Git
  `98d9611bc3fe49c10845f97bf4020349476e26dc`, Node `v20.20.2`, executable SHA-256
  `6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`, and null
  `NODE_OPTIONS`. `command.json` names `/usr/bin/node`; `controller.cjs:5`
  launches the CLI through the same process cohort. Module SHA-256 is
  `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Original `stdout.log:50–52` records T5 EIP `0x434e62`, the generic error and
  stack `waitSingle:2112` ← `wh.wait_single:5950`. Its retained stack begins
  with DWORDs `0x434e74, 0xe0002, 100`, consistent with return/handle/timeout;
  this is not a new binary disassembly or independent call-argument capture.
- All five relevant current files match their original `pins-before.json`
  SHA-256 exactly: `test/run.js`, `lib/thread-manager.js`, `lib/guest-rpc.js`,
  `lib/named-event-authority.js`, `src/09a0-handlers-base.wat`.
  `source-pins.json` preserves the full hashes and comparison. Recovery is Git
  plus the original retained source patches; this run retains its own relevant
  Git diff and note patch, without source-tree or media copies.

## Producer, wrapper and lifetime

`src/09a0-handlers-base.wat:5571` calls the two-argument host wait import.
Cooperative instances are bound to `workerInstance` before initialization/run
(`lib/thread-manager.js:3696–3698`; `test/run.js:6112`). Thus
`test/run.js:5943` captures a fresh entry, replacing any supplied third argument.
`lib/thread-manager.js:522` delegates to `lib/guest-rpc.js:196–203`:
sample `process.hrtime.bigint()`, then ask `callerClockDomain()` for scope.
`lib/named-event-authority.js:21–29` rejects v20.20.2 **before reading procfs**;
the producer catches that rejection and returns version 1 plus `ECLOCKSCOPE`.
The exact libuv version is unnecessary to establish this Node-version failure.

The wrapper routes issued named handles to the manager with guest Win32 ID
`tid+1` (`test/run.js:5944–5950`), using `EWAITPROTOCOL` only for a falsy entry.
This capture returns a truthy error object, so it is preserved. The manager's
undefined-entry recapture (`lib/thread-manager.js:2082`) does not run. The
main wrapper also captures by default (`test/run.js:5317`); this is not a
missing cooperative third-argument transport bug. Real-Worker RPC instead
captures and versions a sequence/digest (`lib/guest-rpc.js:1214–1231`) and
validates it at `1541–1549`; that transport is not on the recorded cooperative
stack.

Named event creation/opening is enabled lazily by CLI adapters
(`test/run.js:5291–5305`). Nonempty names become authority proxies through
`lib/thread-manager.js:1562–1564,1595–1597,569–614`: a type-4 slot, issued-handle
set, generation and provider reference list. Close cancels waits on the closing
reference and removes the proxy after its last reference (`1678–1691`);
the issued-handle set remains so stale handles cannot fall through as unknown
success. Allocation avoids immediate slot-handle reuse (`861–875`).
The exact event name, creator call, reference count and prior closes are
**UNKNOWN**: quiet logs contain no such history. They are unnecessary for this
failure: reaching line 2112 proves an issued handle with a live proxy, finite
nonzero timeout, no existing wait for this guest ID, and no successful earlier
guest-clock alternative. A missing proxy/final-close or infinite named wait
returns `WAIT_FAILED` at `2088`; zero-time polls acquire at `2089`.

## Guard distinctions and controls

The guard is `!entry || entry.version !== 1 || entry.error || !entry.clock`.
The same message covers several contracts, not an event-object kind check:

| Input | This guard / next behavior |
| --- | --- |
| Absent/null entry | `EWAITPROTOCOL` (undefined may first recapture) |
| Unsupported version | `EWAITPROTOCOL` |
| Version 1 with `error: 'ECLOCKSCOPE'` | This case; throws `ECLOCKSCOPE` |
| Version 1, no error, missing clock | `EWAITPROTOCOL`; distinct from this case |
| Truthy malformed clock | Passes this guard; validation fails later |
| Valid qualified entry | Validate clock then atomically register wait |

`entry.clock` is a **host monotonic caller-entry timestamp/domain**, not the
batch guest clock. The separate snapshot guest-clock path at
`lib/thread-manager.js:2101–2109` can park local waits without that timestamp;
`lib/snapshot/run-wiring.js:130` enables it. Selecting `--clock=batch` alone
does not establish that alternative. Replacing the timestamp with guest ticks,
resampling later, or bypassing the guard would change the deadline contract.

`controls.cjs` executes extracted production function/wrapper bodies with tiny
scripted process/procfs/provider objects. **17 controls pass**: retained Node
rejection before procfs, cooperative overwrite/preservation of explicit error,
qualified-cohort positive registration, wrong Node/libuv/platform/procfs,
the distinct guard branches, undefined recapture, closed handle, infinite wait,
zero poll and malformed-clock later validation. No real clock, authority,
Workers, WebAssembly memory/instance, guest or network operation is involved.
The positive control proves source contract behavior, not runtime clock
qualification or game success.

The minimal configuration correction for this established mismatch is to run
the CLI under the already qualified Linux Node 24.18.1/libuv 1.52.1 cohort with
the documented procfs/namespace conditions, rather than `/usr/bin/node`
v20.20.2. No production change is made or qualified here. Supporting v20.20.2
would require its own clock qualification; loosening the version check is not
an established repair. If a future separately authorized diagnosis needs direct
confirmation, **one bounded pre-guard record of `entry.version`, `entry.error`
and `!!entry.clock` for T5's wait** distinguishes the branches without another
large trace. No runtime is requested or attempted in this task.

This task edits only this note and ignored evidence. No build, game/PE/WASM/
browser/native-guest run, snapshot, replay, timing, media change, download,
worker, rejection retry or deployment. Evidence stays below 10 MB and free disk
above 6 GB. No box was created: ID/state/expiry/create/delete/stop receipt null.
