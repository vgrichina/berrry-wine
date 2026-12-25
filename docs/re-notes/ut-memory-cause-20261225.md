# UT348 Turbine RAM stop: retained evidence and attribution limit

The immediate cause is proved: the local resource guard stopped the original
at `2026-12-25T20:10:01.161Z` because host `MemAvailable` was
**2,496,913,408 bytes**, **3,086,592 bytes below** its unchanged 2,500,000,000-byte
floor. The concrete live-process/allocation cause of the host low point is
**not recoverable from the retained telemetry**. No avoidable emulator
allocation defect, leak, guest allocator exhaustion or safe code remedy is
established. No production code was changed.

This is a LIGHT offline review of the failed, permanently closed
`P1-P2-ut-planned-input-combat-20261225/prepared-v4/original/` scope. It uses
retained actual telemetry and its selected source commit
`c76e71d54007c3bea2d6cc15cdeceff9f4ae2eeb`; it starts no game, Chrome, HTTP,
native run, Wasm load, build or benchmark. See the
[original report](ut-planned-input-combat-20261225.md). New evidence is in
`scratch/runs/P1-P2-ut-memory-cause-20261225/`: `analysis.json`, 146 extracted
`browser-memory-observations.json` records, selected historical
`source-snippets.json`, and `input-hashes.json` for 88 consumed artifacts.
`analyze.cjs` reproduces the arithmetic and source/schema assertions without
importing emulator code or loading media/modules.

| Actual observation | Bytes | Interpretation |
| --- | ---: | --- |
| Admission host available, 19:43:44.708Z | 3,725,750,272 | Whole host, before supervised launch |
| Trigger host available, 20:10:01.161Z | 2,496,913,408 | Whole-host available drop of 1,228,836,864 since admission |
| Guard minimum across 6,270 checks | 2,496,737,280 | Minimum time not retained; repeated meminfo reads are not atomic |
| Maximum summed descendant RSS | 2,829,479,936 | Timestamp and constituent rows not retained |
| Summed descendant RSS reported at trigger | 2,060,587,008 | 768,892,928 below that maximum; not unique physical usage |
| Output allocation at trigger | 79,056,896 | Below 268,435,456 cap; this is filesystem allocation |
| Available disk at trigger | 10,733,113,344 | Above 6,000,000,000 floor |
| Host available after cleanup, 20:10:31.293Z | 4,375,605,248 | Recovery of 1,878,691,840; not an allocation attribution |

`native-owner.cjs:31` explains the missing observation precisely. Every check
reads process `stat` RSS and sums only the native owner's current descendants,
including itself. It retains `maxRSS` as a scalar. Its `observed` map stores a
row **only when a PID is first encountered** (`if(!observed.has(row.pid))`),
and writes the cumulative identity map when a new PID appears. Consequently,
the 330 rows in `observed-processes.json`, last written at 20:09:56.595Z, are
neither simultaneous nor a list of the processes alive at that time. Summing
them would count historical short-lived helpers and stale RSS measurements.
That file cannot explain the peak or trigger. The stated 3,758,096,384-byte
`rssLimit` is not compared by this check; its resource condition compares
output bytes, host available RAM and disk. RSS did not trigger this stop.

Expected guest memory is distinguishable from measured residency. The selected
`lib/apps.js:6248` UT entry has no `bigMemory` opt-in. `host.js:3588–3592`
selects 8,192 pages and creates `WebAssembly.Memory` with equal initial and
maximum sizes and `shared:true`. Every positive memory size in the 146
retained before/after state observations is **536,870,912 bytes (512 MiB)**;
zero appears when an alias is absent. Guest heap, sparse backing, decoded code
and emulator tables share that linear memory. This is its logical capacity,
not evidence that every page is physically resident or that guest allocations
fill it. Sparse/heap/DIB pressure counters were not collected.

The `wasm`, `mainWasm`, `_keyboardInputWasm` and `nativeInstance` fields are
views/references, not independent allocation receipts. The selected source
passes `this.memory` in `lib/guest-thread-host.js:235–241`; the receiver uses
`memory = msg.memory` in `lib/guest-worker.js:1079`. The render manager sends
`options.memory` in `lib/render-worker.js:1228`. Three 512 MiB alias fields
therefore do not substantiate 1.5 GiB of independent guest memory. Worker
attachment events likewise do not count distinct linear-memory allocations.
No retained allocation-identity census proves the absence of other buffers.

Chrome and harness overhead are real but unquantified at the peak. Actual
Chrome root PID **145292**, parent **144966**, start token **205387949**, is
identified through the native window census as `/opt/google/chrome/chrome`
using the owned profile. Its ledger RSS **27,131,904 bytes** is a first-sighting
measurement, not its later usage or the Chrome tree total. The same applies
to native-owner **144848** (154,087,424), queue client **144928** (77,348,864)
and supervisor/queue PID **144922** (75,685,888). Chrome private heaps, Wasm
compiled code, renderer/GPU/SwiftShader allocations, audio, assets and shared
libraries have no retained per-process/allocator decomposition. Shared pages
can appear in several RSS values; aggregate RSS must not be equated to unique
physical memory or subtracted from the 512 MiB capacity to compute overhead.

Coordinator/worker overhead falls outside that descendant RSS sum. Admission
records worker models **107155, 116175, 131239, 136986**; it does not measure
their memory or prove this membership persisted until the stop. Outer run
**142981**, host **142989**, watchdog **142990**, the task model and launcher,
coordinator, global guardians and other host services are also outside the
native-owner subtree. Host `MemAvailable` reflects all of them plus kernel
and reclaimable-cache state. There is no retained full-host meminfo breakdown
or contemporaneous PSS/private-memory census to apportion the drop. Neither
the recovery sample nor independently confirmed cleanup at 20:13:52.946Z
isolates bytes freed by UT from concurrent host changes.

The next productive action is to prepare a bounded, streaming **run-local
memory collector** for a separately authorized fresh original, preserving the
closed scope and current floors. Before that original launches, qualify that
the collector retains a timestamped baseline, threshold-crossing sample and
maximum-sample rows: full host meminfo; PID/start-token/parent/command identity;
per-PID `smaps_rollup` PSS, private/shared and anonymous fields for Chrome,
harness, coordinator and worker processes; and per browser target/Worker heap
and buffer attribution, shared-memory identities and guest allocator pressure.
PSS apportions shared pages; inspect shared mapping identities before claiming
unique physical bytes. Browser allocation attribution is needed after locating
the growing process. Collect this during the next admitted route without a
separate perf campaign. A code fix or tuning decision before those observations
would be speculative. This task does not authorize or launch that original.

Validation: offline extraction/assertions and JS syntax pass; report numbers
match retained receipts. No runtime, focused emulator test, FULL build or CPU
measurement was needed for this documentation-only result. No boxes were
created: box ID/state/expiry/stop receipt are all null. All earlier runtime,
Quit/census/finish and gameplay acceptance limitations remain unchanged.
