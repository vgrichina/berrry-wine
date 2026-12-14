# Focused named semaphore / mutex fixture repair 5780

This repairs stale same-number assumptions in the two existing focused Windows
98 emulator synchronization fixtures. Production is unchanged. The semaphore
fixture uses the process-local host table; OpenMutexW uses ThreadManager. No
host hooks, input capture, security work, original games or Windows reference
runs are involved.

Before editing, both complete fixtures failed at their original assertions:

| Fixture | Actual | Expected |
| --- | ---: | ---: |
| `test/test-named-semaphore.js:138`, duplicate Create | 917505 | 917504 |
| `test/test-open-mutex-w.js:135`, duplicate Create | 234881024 | 917504 |

ThreadManager SHA-256 remained
`ead4ea6f86f9e0b4a3720f15ba832b689e23ae07c87a92e187f18267e19e5a86`.
Independent public-operation probes explain these values: the manager returns
creator 917504, raw existing Create 2382364672, untagged alias 234881024, and
Open alias 234881025. The local host returns creator 917504, raw existing Create
2148401153, untagged alias 917505, and Open alias 917506. Numbers are observations,
not asserted allocation constants. Only internal existing-Create results lose
bit 31; the existing WAT `sync_created_handle` bridge already does that for
public fixture results. Open results are kept individually.

The semaphore block now proves original count consumption, shared count and
previous-count output through different references, preserved maximum despite
invalid replacement arguments, overflow/nonpositive-release rejection, individual
close, invalidity through public handle information, double-close failure,
retained-reference usability, final name removal and fresh generations. The
mutex block proves shared original owner and recursive depth, retains all
existing owner/non-owner/release/abandonment assertions, and adds individual
reference lifetime and fresh-generation checks. Both distinguish UTF-16 names
that differ only in a non-ANSI code unit. Existing case/type namespace coverage
remains; mutex case/type checks also cover the Unicode name.

The original WAT/stdcall wrappers, API loaders, and all bytes outside the owned
bounded fixture regions are unchanged. In-memory exact replacement of each
owned region with its original bytes reconstructs its entire original file and
reproduces the same initial identity assertion on unchanged production. The
broad manager fixture and frozen multiple-wait code were not edited.

`node test/test-named-focused-alias-5780.cjs` evaluates the actual complete
fixtures against independent in-memory owners. Fourteen controls fail concrete
state/output assertions: disconnected aliases, early name deletion, closed
aliases still valid, retained-reference leaks (both owners), semaphore count and
maximum reset, mutex owner and recursion reset, and Unicode misdecoding (both
fixtures). Pristine owners pass before and after the controls. The harness
reuses identical compiled WAT modules; it never replaces the global require
cache or writes production files. The mutex decoding control alters only its
isolated existing host-override decoder. No new abandoned-owner or asynchronous
Windows-parity policy is introduced.

Both standalone focused tests, the full broad manager suite, the 5772 causal
harness, named-event manager/API/caller-independent tests, named mutex/semaphore
manager tests, handle-information, duplicate-handle, load-PE caller checks, and
Node 24.18.1 PATH locked full build passed. The caller-independent negative
actor's expected process exit is not retroactively qualified as a Worker join:
any unobserved exit/terminate-Promise joins are explicitly retained in closure
receipts. The prior 5772 gap remains historical and was not retried.

Evidence: `scratch/runs/named-focused-fixture-20261214T5780/`. It includes baseline
logs, input and module SHA-256s, gzip module bytes, exact reversion proofs,
semantic controls, native primary/cleanup deadline receipts, actual outer
close/both EOF records, Worker observations and publication receipts. Recover
sources from the recorded Git revision plus the relevant foreign and owned
patches; modules decompress from their SHA-named `.wasm.gz` files. No tracked
test reads this evidence directory.

Authoring failures are retained: the initial observer preload lacked its output
directory and failed before supervisor execution; an attempted Node symlink was
missing before launch; the first control harness supplied both prebuiltModule
and extraWat, rejected by the renderer helper; the disconnected semaphore
control initially expected a later assertion but actually failed the earlier
overflow assertion. Only these harness expectations were corrected. No runtime
deadline was extended and no failed endpoint was contacted again.

Five Win98 oracle files remain unchanged. No CI, performance, clean-module,
Windows-parity, deployment or remote-box claim is made. Remote box ID, state,
expiry, stop receipt and watchdog are all null. Native supervision samples
tracked descendants; it does not prove a complete fork census.
