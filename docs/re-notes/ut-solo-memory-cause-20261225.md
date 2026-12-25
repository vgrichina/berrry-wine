# UT348 sole-worker Turbine: physical floor and attribution limits

Guardian **225436/start205659715** stopped the original at
**2026-12-25T23:08:17.478Z**, sampling host `MemAvailable` of
**2,499,440,640 bytes**, **559,360 bytes below** the unchanged
2,500,000,000-byte floor. It sent SIGTERM to registered launcher
**445863/start206461494**, whose sole task model was
**445873/start206461503**. The first caller fleet failures occurred afterward
and sampled **zero models**. This was a real physical-headroom floor crossing
during the sole-worker route; those errors do not establish worker overload.

The retained evidence identifies substantial Chrome private-memory growth,
startup harness residency, and browser backing storage. It does **not**
establish a specific avoidable allocation or retention defect, nor account for
the final host low point by allocation owner. No production code, guard, floor
or harness behavior was changed. No unchanged runtime retry was made.

This LIGHT offline analysis owns
`scratch/runs/P1-P2-ut-solo-memory-cause-20261225/`. `analyze.cjs` reads an
explicit allowlist of retained telemetry from the actual failed
`P1-ut-after-training-combat-20261225/prepared-v1/`, the guardian's signal log
and ROOT's `coordinator-ut-after-training-floor-closure-20261225/result.json`.
It excludes synthetic **448581** receipts entirely. `analysis.json` retains
the arithmetic, exclusive process groups, browser series, loader events and
limits; `input-hashes.json` authenticates consumed evidence. No game/browser,
Wasm/native fixture, source inventory, media read, build or endpoint was used.
This is Windows 98 emulator compatibility and memory diagnostics.

The earlier [memory cause report](ut-memory-cause-20261225.md) concerned a
different 20:10 original without contemporaneous PSS. The
[collector report](ut-memory-collector-20261225.md) described the subsequent
diagnostic preparation. This report analyzes its actual later observations;
earlier missing evidence and outcomes are not retroactively replaced.

## The floor event and sampling boundary

The direct initiating record is in
`coordinator-fleet-memory-picker-future-20261225T2028/events.jsonl`; it matches
ROOT's independently retained initiating scalar and signal. The actual
`fleet-first-failure-458985.v8` began at **23:08:17.557Z**, sampling
2,634,395,648 bytes available and zero models. The corresponding 458959
receipt began at **23:08:17.752Z**, sampling 3,375,661,056 bytes and zero models.
Both say `owner fleet limit`. Their `beforeCancellation:true` flags describe
the caller's own persistence order, not a time before the external guardian's
SIGTERM. Last healthy receipts from 465295 and 465345 at 23:08:08–09 each
contain precisely the sole model identity above. Later available-memory
recovery does not undo the initiating crossing or identify the freed objects.

The native collector has **113 actual samples**, with full meminfo and
identity-checked process rollups, sampled approximately every ten seconds.
Its minimum is **2,675,523,584 bytes** at sample112, 23:08:03.364Z. Its final
sample begins **23:08:13.364Z**, ends **23:08:13.505Z**, and reports
**2,751,201,280 bytes** available. The guardian acts **3,973 ms after that
sample ends**, at a value 251,760,640 bytes lower. No native sample crosses
the floor; `firstGuardTrigger` is null and `floorCrossings` is zero. These
summaries do not contain a trigger-time process census. Individual process
reads are non-atomic, so even one sample is an interval.

The browser log contains **46 actual browser observations**. Its summary's
`samples:0` counts native samples in that recorder, not browser observations;
it must not be read as an empty browser log. The last browser observation
finishes at **23:08:09.208Z**, before the guardian crossing.

## Physical measurements, with aliases separated

All values below are bytes. Process sums deduplicate PID/start-token identity.
The native, worker and Chrome role totals overlap; they are not added together.
PSS apportions shared resident pages, while RSS and shared clean/dirty sums
can count the same page in several mappings/processes.

| Actual sample | Host available | Covered process PSS | Covered private clean + dirty | Chrome PSS |
| --- | ---: | ---: | ---: | ---: |
| 1, 22:49:41.678Z, before Chrome adoption | 3,989,622,784 | 1,300,547,584 | 1,247,932,416 | no adopted Chrome rows |
| 11, 22:51:11.875Z, startup | 3,006,398,464 | 2,501,658,624 | 2,173,100,032 | 920,015,872 |
| 21, 22:52:52.047Z | 3,630,866,432 | 1,873,694,720 | 1,535,315,968 | 1,040,450,560 |
| 108, 23:07:23.357Z, before arena loaded | 3,170,861,056 | 2,170,980,352 | 1,995,165,696 | 1,151,191,040 |
| 112, 23:08:03.364Z, lowest sampled availability | 2,675,523,584 | 2,225,455,104 | 2,082,066,432 | 1,168,675,840 |
| 113, 23:08:13.364Z, final sample | 2,751,201,280 | 2,189,715,456 | 2,045,898,752 | 1,163,250,688 |

The startup sample11 is the sampled PSS **and** RSS peak: PSS
2,501,658,624 versus RSS **3,981,627,392**. Its summed shared clean/dirty RSS
is **1,808,527,360**. These are different views of overlapping residency, not
independent gigabytes to add. The later floor cannot be explained simply as
the covered process set reaching its maximum: its sampled PSS peak is earlier.

The final sample's 30 covered processes partition as follows:

| Exclusive group | Count | PSS | Private clean + dirty |
| --- | ---: | ---: | ---: |
| Chrome-labelled processes | 12 | 1,163,250,688 | 1,047,126,016 |
| Native subtree excluding Chrome-labelled processes | 7 | 458,694,656 | 443,482,112 |
| Task model445873 | 1 | 195,184,640 | 195,149,824 |
| Remaining covered launch/worker/guardian/watchdog processes | 10 | 372,585,472 | 360,140,800 |

Chrome root is independently adopted as **466036/start206504584**, parent
465345. Dominant Chrome process **466154/start206504788**, parent466044,
grows from PSS **411,128,832** / private **370,692,096** at sample11 to
PSS **793,437,184** / private **768,765,952** at sample113. Its own sampled
PSS maximum is **812,917,760** at sample110. Thus substantial later Chrome
growth is physical private residency, not merely duplicate RSS accounting.
The collector stores executable basenames, not arguments; it does not prove
this PID's Chrome process type or bind a particular CDP target to it.

Conversely native owner **458985/start206497179** is already large at the
baseline: PSS **766,256,128**, private **758,906,880**. Its PSS peaks at
784,227,328 in sample12, then falls to **239,302,656** at sample113. This is
measured startup overhead, with no retained Node heap/buffer ownership graph.
It is not proof of a permanent leak, an avoidable inventory allocation, or a
justification for a release operation at a guessed lifecycle boundary.

Across baseline→last sample, whole-host available memory falls
**1,238,421,504**, `AnonPages` rises **972,574,720**, `Shmem` rises **8,306,688**,
`Cached` falls **1,541,615,616**, `SReclaimable` falls **122,441,728**, and
`PageTables` rises **22,695,936**. Covered PSS rises **889,167,872**, including
private growth **797,966,336**. These overlapping counters describe host and
process changes; they are not an additive allocation ledger. A private-page
classification change also does not distinguish new allocation from changed
sharing of existing pages. `MemAvailable`
is an estimate involving reclaimable memory, not just free pages or PSS.

The late sample108→113 interval is particularly limiting: available memory
falls **419,659,776**, but covered PSS rises only **18,735,104** and private
residency rises **50,733,056**; covered RSS actually falls **87,683,072**.
Host `AnonPages` rises **148,561,920**, `Cached` falls **839,528,448**, and
`MemFree` rises **732,753,920**. All samples mark the coordinator role missing
and aggregate coverage incomplete. Unobserved host processes, reclaimability
changes and between-sample transients cannot be apportioned to UT, its
renderer, the harness or the coordinator from these records. Subtracting
covered PSS from a host counter would not repair that missing attribution.

## Browser buffers and actual load phase

The page target is `4409D979D072DD25FB03D95B9977995B`. Its exposed memory
observations consistently identify **memoryObject2 / bufferObject3**, shared,
logical size **536,870,912 bytes**. `host.memory` and all six positive
`wasm`/`mainWasm`/`_keyboardInputWasm` native/export aliases share those same
identities within this execution context. They are one logical 512 MiB
memory, not seven independent physical allocations. A mapped-size observation
cannot diagnose a leak or tell which pages became resident. Worker buffer
identities and live guest allocation pressure are unavailable; exposed page
pressure reports `unavailable-no-direct-instance` with null cursor values.

Page `backingStorageSize` rises from **6,820,106** at 22:50:12 to
**141,333,392** at 22:51:16. It is **151,619,041** just before Turbine selection
at23:05:50, rises to **193,757,289** at23:06:34, peaks at **220,791,920**
at23:07:21, then falls to **171,395,161** at23:07:47 and **164,013,469**
at23:08:09. Final page JS heap used is **16,263,160**, total **21,233,664**.
This distinguishes ordinary heap, retained backing storage and shared logical
Wasm capacity. It neither names the retained buffers nor establishes duplicate
asset copies; a declining backing series near the stop is not proof of an
unbounded retained-buffer leak. Cross-target heaps/backing storage are not
summed into a physical-memory claim.

Actual loader events place guest-main instantiation at22:51:00.676, startup
DLL loading immediately afterward, secondary worker1 exit at22:51:24.918,
and secondary worker2/3 starts at22:51:25. The target log separately records
the render Worker attaching at22:51:25.040. These attachment/instantiation
counts are not independent memory-allocation counts. Duplicate forwarded
console messages also do not count as repeated loads.

Retained asset-cache object previews identify a Turbine map request at
**23:06:02.591**, followed by named texture/sound/music package requests
through **23:06:02.882**. They report HTTP200/no-store; their previews overflow
and do not retain response byte counts, buffer identities or retention edges.
Only metadata was read here, never those assets. The original author's
append-only reviews correct premature selection/preview descriptions at
23:06:32.753 and record the actual Turbine pre-match view, “Press Fire to
start,” at **23:08:06.269**. Thus load phase and buffer changes are temporally
grounded, but selecting a map, fetching a package and an allocation remaining
reachable are distinct observations. No player combat outcome follows from them.

## Supported outcome and missing evidence

The supported attribution is a host physical-headroom failure during the sole
UT route, with considerable measured Chrome/private growth, a separately
large transient native-owner baseline, and retained page backing storage.
The decisive instantaneous allocation owner is **unknown**. A specific fix
would require an identity-bound crossing-time process observation and an
allocation/retainer census for the growing owner: CDP target→OS PID mapping,
per-buffer identity/size/ownership/lifetime, Node buffer/heap attribution where
relevant, and guest live allocation/render residency where exposed. A complete
host role census is also missing. This names missing evidence; it does not
authorize another run, a broad qualification campaign or guard changes.

ROOT independently confirmed 156 recorded identities absent, all seven leases
free/released and source/foreign WIP unchanged. Its subsequent
`coordinator-ut-after-training-workspace-cleanup-20261225/result.json` records
removal of the exact old workspace after closure. Absence and cleanup do not
replace missing normal joins. The original remains **failed and closed**;
combat, ordinary Quit, full retirement census, awaited finish and normal whole
joins remain unproved. No stale endpoint was contacted.

Offline assertions validate all113 native identity-deduplicated RSS/PSS sums,
summary minima/peaks, the46 browser records, shared alias identity, the direct
signal/closure match and post-signal zero-model failures. JS syntax passes.
This documentation-only result needs no emulator test, FULL build or runtime.
Recovery is Git plus the owned report patch and ignored analyzer/evidence;
no source snapshot or media/module copy was made. No box was created: box
ID, state, expiry and stop receipt are all **null**. Ownership is released
after the report's own-path commit and immediate strict pull/push.
