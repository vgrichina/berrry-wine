# Chrome shared-memory backing for Cave Story preparation

This is emulator browser compatibility and resource engineering. The candidate
changes only `tools/browser-startup-lifecycle.cjs` and its existing focused test.
Evidence is in `scratch/runs/P2-cave-chrome-shared-memory-20261227/`.
All three distinct ROOT-authorized browser scopes failed with UNKNOWN navigation
completion, including the later explicit-fallback baseline. Both original fallback
comparisons remain unallocated; neither
browser runtime qualification nor normal browser closure is established. The
candidate remains uncommitted and must not be treated as a qualified source fix. No game or emulator
runtime has been allocated by this task.

The predecessor remains `FAILED_BOOT_DISK_FLOOR`. Its first failing observation
was 5,988,364,288 B free against the unchanged 6,000,000,000 B floor; managed
output was 28,217,344 B, RSS 1,473,093,632 B and available RAM 4,159,688,704 B.
Boot completion and guest allocation remain UNKNOWN/UNESTABLISHED. No ordinary
New or gameplay credit is established. Its consumed 78 callers, older failures,
19 historical signals, 157 absent recorded PIDs and seven closed leases remain
immutable. This task reads retained evidence only; no old endpoint is contacted.

The retained raw observation `watchdog-census-2650981-124-0.json` actually records
Chrome PID 2652194 with `--disable-dev-shm-usage` in both argv reads. The retained
workspace receipt routes TMPDIR/TMP/TEMP into its disk-backed `/tmp` workspace.
The old observation does not contain Chrome fd or mapping backing. Consequently
neither a specific shared-memory allocation nor the historical disk delta can be
attributed to that flag. Later recovered free disk is not a new runtime grant.

Current read-only statfs/device observations show `/tmp` and `/home` share a
filesystem, while `/dev/shm` is tmpfs with approximately 4 GB available. Chromium
[documents the flag as a temporary-directory workaround for small VM shared-memory mounts](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/base/base_switches.h#154).
Its [POSIX shared-memory implementation](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/base/memory/platform_shared_memory_region_posix.cc)
also has a memfd path in current upstream code. Installed Chrome behavior must
therefore be observed; flag omission alone does not prove a particular backing.

The candidate retains Chromium's default choice on Linux only if `/dev/shm` is
tmpfs, permits read/write/search access and reports at least 2 GiB available.
This deliberately conservative startup threshold is a capability check, not a
reservation or a guarantee about future allocations. Small, unavailable,
inaccessible or non-tmpfs mounts retain the prior temporary-file fallback.
An explicit caller fallback flag is preserved once. The selected mode/reason is
recorded before spawning. The check creates no probe file or scratch in tmpfs,
never relaunches a failed browser and makes no guest-state changes.

All disk, RAM, RSS, output, census, transport, publication and closure guards
remain unchanged. No queue/admission floor is increased or reduced. The test's
old `/dev/shm` scratch directory is moved to the ordinary OS temporary directory.

The same author ran all seven existing/extended focused tests successfully,
including cancellation, adoption, draining, actual spawn-error EOF, capability
refusals and the production launch path with an allocation-free spawn double.
`test-browser-startup-lifecycle.js` remains discovered in the unit tier.
Normal Node v24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passed with
compiler peak 284.7 MB; the 27.7 s wall-time warning is retained. Canonical build
modules remained byte-identical to their pre-build bytes (`9f116567…` tail-call,
`16c0e2de…` compatibility), and the complete pre-existing foreign binary diff
remained exact. These are current working-tree build artifacts, not the earlier
Cave scope's c184/aede pinned runtime modules. No compiler qualification was
repeated and no compiler/source snapshots were made.

The run-local `backing-qualification/fixture.cjs` uses maintained lifecycle,
private-display, transients, census, allocated-output and native-supervision
helpers. Its plan calls for two distinct sequential empty-browser scopes:
capability-selected default, then explicit fallback only after normal first
closure. A private COOP/COEP HTTP page touches 64 MiB shared WebAssembly memory,
shares it with one Worker and draws a 1024-square canvas. It records actual argv,
fd targets, inode/device/type/allocated blocks and relevant mapping lines.
Independent parent resource sampling continues through native join. All seven
actual leases and unchanged 6 GB disk/2.5 GB RAM/3.5 GiB RSS/256 MiB output guards
are retained, with 3 GB and floor-plus-cap admission. Fresh watchdog censuses
retain 750 ms observation, 1000 ms boundary, ten observations, 10 ms retry and
250 ms resource sampling. Normal Browser.close ACK, process waits and EOF are
required. Any failure closes that scope permanently and prevents mode two.
The fixture is not a Cave boot qualification or a disk-delta benchmark.

No box was created: box ID, state, expiry and stop receipt are null.

ROOT granted distinct browser-only authority at 04:57:31 UTC through
`backing-qualification/root-authority.json`. It permitted two sequential fresh
scopes, with the second requiring normal first closure, all recorded PIDs absent,
seven leases released and fresh guards. The author adapted the unallocated
fixture to those exact requirements and verified both source hashes, current
18-guardian natural-transition chain, exact actor/launcher and two fresh resource
samples before its first allocation. All seven actual leases were held.

The first default-backed scope allocated Chrome and a private display, profile,
localhost server and CDP connection. Browser.getVersion, target attachment and
Page.enable completed. The single Page.navigate request did not complete within
the unchanged 15,000 ms transport deadline and became UNKNOWN. The scope was
permanently closed, with no endpoint retry or additional ordinary request.
The planned 64 MiB shared-memory workload and its page Worker did not run.
Chrome's retained stderr contains GPU-process initialization failures; those
messages do not prove the navigation failure's cause. The fallback comparison
was aborted without allocation under ROOT's any-failure clause.

Before navigation, actual owned Chrome argv omitted the fallback flag. Eight
distinct deleted Chromium shared-memory fd inodes were actually observed on
/dev/shm tmpfs, with device different from /home: 1,703,936 B logical and
1,716,224 B allocated, counting each inode once. Relevant live mapping lines
corroborate that backing. This proves only initial backing under the candidate;
it does not establish a successful bounded shared allocation, a disk reduction,
the previous Cave failure's cause or safe Cave startup.

After failure the close request was deliberately refused to avoid contacting a
closed endpoint. Cleanup sent one SIGTERM; Chrome joined code 0/signal null with
both EOF streams, while Browser.close remained UNKNOWN and normal closure false.
The fixture worker and native scope joined code 1, leaked false; actual tool
session 78977 joined code 1. No normal runtime success is claimed.

`failed-fixture-closure.json` establishes all 24 recorded PIDs absent, all seven
leases simultaneously reacquired and released, eight durable raw gzip/hash
roundtrips and seven accepted COMPLETE_CURRENT censuses. No census or resource
guard failed. Independent parent sampling recorded minimum disk 6,353,457,152 B,
minimum available RAM 3,892,248,576 B, maximum RSS 1,453,531,136 B and maximum
owned output 8,400,896 B. The localhost server closed, owner cleanup removed
its private workspace, and whole stdout/stderr reached EOF with verified gzip
and fsync. No unrelated or manual cleanup occurred. Source/test/FULL pins,
foreign binary diff and the predecessor's result remained exact. Source freeze
was released only after this closure audit. The original authority was spent.

ROOT at 05:04:16 UTC directed preparation of a distinct maintained-path fixture
under `maintained-backing-qualification/`, without allocating Chrome. It follows
the existing Cave driver: server first, a newly created about:blank target,
attachment to that returned target ID, Page.enable, Runtime.enable and the same
1280×900 device metrics before navigation. It leaves the source candidate,
original failed fixture, GPU flags, 15 s limits and all guards unchanged.

Eleven allocation-free controls exercise the actual initializer and sequential
scope bodies, covering exact command/session ownership, malformed IDs, foreign
session load events, command failures, fixed timeout, bounded event-recording
failure and prevention of later dispatch/scope allocation. One early-recorder
test-model error was retained and corrected before the final eleven-pass result.
The script records bounded target/frame/server events and waits for normal first
closure, recorded PID absence and lease release before a fresh comparison.
`ready.json` pins the new script and controls. ROOT subsequently granted a new
browser authority for this fixture; the earlier grant remained spent. The source seven focused tests and
normal FULL proof are reused without another build or compiler qualification.

A preallocation bookkeeping error at 05:11 UTC is retained in
`preallocation-correction.json`. An authority-exists check refused a proposed
fixture edit before any code changed, but the shell continued, reran the same
11 offline controls and overwrote the log's timing bytes. A board line claiming
12 controls and a code change was false and was explicitly corrected. Fixture,
control, source and FULL hashes remained exact. Allocation was withheld because
the controls-log hash differed from ROOT's receipt; neither receipt reconstruction
nor an authority rewrite was attempted by the worker.

ROOT reconciled only the current eleven-pass controls-log hash at 05:14:53 UTC,
preserving original authority bytes and all code pins, scopes and fixed deadlines.
The author verified the amended authority and dispatched the maintained fixture
once. Server-first initialization, new target creation/attachment, Page.enable,
Runtime.enable and viewport setup completed. Events show the owned target began
navigating/loading, but no HTTP request or load completion was recorded. The
single Page.navigate became UNKNOWN at its unchanged 15 s deadline. Neither
the 64 MiB workload nor the fallback comparison was allocated. This is a second
failed, closed scope, not a successful retry or evidence of any failure cause.

Actual tool session 94573 joined code 1. The native worker joined code 1 with
both EOF streams; cleanup SIGTERM led to Chrome code 0/both EOF, but the close
request remained UNKNOWN and normal closure false.

`maintained-failed-fixture-closure.json` establishes all 24 recorded PIDs absent,
all seven leases simultaneously reacquired and released, ten durable lossless raw
gzip/hash roundtrips and nine COMPLETE_CURRENT censuses. No census or resource
guard triggered. Parent samples recorded minimum disk 6,287,581,184 B, minimum
available RAM 3,946,217,472 B, maximum RSS 1,564,594,176 B and maximum owned
output 9,596,928 B. The localhost server closed, owner cleanup removed the private
workspace and whole streams reached actual EOF with verified gzip/fsync. Source,
test, FULL and predecessor pins and the foreign diff remained exact. Source freeze
was released after closure. No further allocation is authorized or attempted.

The second live pre-navigation observation again shows eight unique deleted
Chromium tmpfs inodes, 1,703,936 logical bytes and 1,716,224 allocated bytes, on a
device different from /home. Together the observations support that this installed
Chrome can initially use tmpfs when the flag is omitted. They do not prove the
bounded shared workload, fallback comparison, disk savings, safe Cave boot or
the historical disk-pressure cause. Focused/FULL source checks pass, but browser
runtime qualification is a proved blocker. All prior failures and 19 historical
signals are retained. No box was created and all box fields remain null.

At 05:18:57 UTC ROOT prohibited publication of the candidate as a working fix
and directed one distinct explicit-fallback baseline preparation under
`maintained-temp-baseline/`. This keeps the candidate unchanged but passes the
published old fallback flag explicitly. It changes only the controlled backing
variable in a fresh scope; both earlier fallback states remain unallocated.
The maintained initializer, host workload, 15 s limits and all guards are reused.
Three affected allocation-free controls pass against the actual argument body
and loop: fallback forwarding once/default rejection, awaited one-scope closure,
and failure propagation without a later allocation. The initial result-format
assertion expected TAP while Node emitted its spec reporter; the assertion was
corrected without repeating tests or overwriting the log. New script, controls
and log hashes are frozen in ready.json pending distinct ROOT baseline authority.
No baseline Chrome was allocated at that preparation stage.

ROOT granted one fresh explicit-fallback baseline at 05:26:23 UTC. The author
verified frozen pins and dispatched it once (actual tool session 20145). The early
owned Chrome identity contains the exact fallback argv token; the later observed
process title also contains that bounded token. Live fd/device/type observations
show eight unique deleted Chromium temporary files on device 64769, the /home
disk filesystem: 1,703,936 logical bytes and 1,716,224 allocated bytes. The two
default scopes instead observed initial Chromium files of those sizes on tmpfs.
These are limited initial-backing observations, not a whole-run disk comparison.

The baseline completed the same maintained initialization and began navigation,
but no HTTP request or load completion was recorded. Its one Page.navigate again
became UNKNOWN after 15 s. The shared workload did not run. The worker/native
scope and whole tool joined code 1; Chrome joined code 0/both EOF after one cleanup
SIGTERM, while closeRequest remained UNKNOWN and normal closure false.

The first postclosure audit used exact-token Array.includes on Chrome's later
cmdline, which Chrome had rewritten into one process-title string. That audit
assertion failed and is retained in baseline-audit-argv-shape-failure.json. The
audit was corrected to require the independent early exact argv token and the
later bounded process-title match, without changing raw evidence or replaying
any scope. The audit passed and source freeze was released. A board shorthand
that said 24 PIDs was explicitly corrected to the actual 26 recorded PIDs.

`baseline-fixture-closure.json` establishes all 26 recorded PIDs absent, all
seven leases reacquired simultaneously and released, 10 lossless raw gzip/hash
roundtrips and 9 COMPLETE_CURRENT censuses. No resource/census guard triggered.
Minimum disk was 6,313,009,152 B, minimum available RAM 3,891,945,472 B,
maximum RSS 1,586,429,952 B and maximum owned output 10,809,344 B. Server,
profile/workspace and private display closed; actual joins/whole EOF/gzip/fsync
and unchanged source/FULL/foreign/predecessor pins are retained.

Both maintained backing variants therefore failed this fixture. A candidate-only
regression, general fixture cause and the historical Cave disk cause remain
unproved. No working source fix, safe Cave startup, disk savings or gameplay is
qualified. Per ROOT, the candidate remains unpublished and recoverable in evidence; exact recovery patch,
all three closed failed scopes and both original unallocated comparisons remain
retained. No further runtime allocation is planned.

ROOT's final disposition at 05:28:23 UTC forbids further browser fixtures and
directs report-only publication. After preserving and byte-comparing the exact
7,242-byte candidate/test binary patch (SHA-256
`9b2324a9b2d92d9b02ceb5fa5756515d803cf966494099902813bb0dc61e50c5`)
against the actual owned diff, the author restored only the two owned code/test
files to current HEAD `ee577af2d0057e3dbc05e6700e9cdde012066bd8`.
Production helper SHA-256 is now
`7046cc54a4cfc19b0df84c941e6eeb4c79508b039edaec22170461ba7d9b451a`;
test SHA-256 is
`4e7286e38827ffcbb3c54ed619db401f036fb304bae52488764d4daf9f8797e5`.
Their working diffs are zero; all 18 foreign tracked diffs remain byte-exact.

The candidate is recoverable from that Git base plus
`candidate-owned.binary.patch`; its source hash is a00015fe… and test hash
b626eb60…. Recovery grants no runtime authority. Existing seven focused tests
and normal Node 24 locked FULL qualified those candidate bytes for source checks
only; no redundant build or test run followed restoration. This document alone
is committed and strictly pulled/pushed. The task closes as a proved browser
qualification blocker, with all three failed scopes closed (24, 24 and 26 recorded
PIDs respectively), unchanged guards and no production backing change.
