# Heroes III: scoped source custody, purchased boat and actual day income

The sole restored original game buys a boat at the Shipyard, saves the purchase,
ends Day 1 through the real confirmation dialog, receives **1,000 gold**, saves
a new BEST, continues 40 advances and normally QUITs. Orrin keeps **12 Pikemen
and 6 Archers**, and Highcastle remains player owned. This is ordinary Windows
98 emulator compatibility engineering through guest inspection and balanced
input. No guest writes, forced calls, timing clamp, right-button input, blind
guard attacks, Wine reference run or second original game is used.

Evidence: `scratch/runs/heroes3-scoped-source-custody-and-earned-gameplay-20261207T1300/`.
The historical 1280 and 1288 failed scopes stay closed; exact 1260 BEST is unchanged.

## Source identity and resident custody

Task-entry Git main is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`. The old
run-local preload eagerly packed **6,152 Git blobs**, inherited that packed
buffer through Worker environment data, and copied every blob into another
Map in each process. Keepers, watchdogs, launchers and native supervisors also
inherited this machinery. The coordinator's prior pressure evidence confirms
cumulative OOM counters and high helper RSS; it does **not** identify the cause
or sender of any particular historical SIGKILL.

The authored `tools/h3-scoped-git-source.cjs` installs a metadata-only inventory
and reads each requested Git object lazily. Every actual read checks its exact
byte length and unchanged expected SHA-256. There is no resident source-blob
cache, mutable source fallback or source-tree copy. Normal compiled CJS caching
remains. Separate runtime, compiler and helper scopes restrict source access;
the actual helper closure explicitly includes `test/control-session.js` and
`lib/cli-child-observation.js`. Only metadata crosses Worker boundaries, and
the Worker wrapper preserves custody with explicit empty `execArgv` and `env`.
Run-local preload code verifies the authored loader's own exact hash first.

The sequential audit requests and checks **one blob at a time**, matching all
6,152 prior expected source hashes. A fresh scoped Git-only compilation matches
all **153 compiler inputs** and produces the required **2,645,132-byte** module,
SHA-256 `46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
The actual snapshot twin matches
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
The launch precondition checks intervening HEAD runtime/compiler paths before
loading. Foreign WIP is excluded from that runtime. The required locked build
also passes against the shared working tree; its larger working-tree module
is not substituted into the original game.

Authored tests execute actual sync, callback, promise and CJS reads against
changed/deleted working files; verify missing/unpublished/hash/object refusal;
exercise Worker inheritance with empty options; and test helper/compiler
isolation. Node 24 multiple-preload coverage catches its null preload-parent
filename. The actual compiler, native helper and original runtime subsequently
exercise the same loader. `actual-source-audit.json` checks every observed
read against the unchanged inventory and the restricted helper closure.

Live game-window samples of the seven custody helpers span **70,660,096 to
76,054,528 bytes RSS**. The before/after scope-local OOM-kill counter stays **5**,
and the hierarchical `user.slice` counter stays **59**. These are observational
RSS/cgroup records, with no timed performance claim or historical kill attribution.

## Exact restoration and earned route

The recovery input is 1260
`town/original/best-highcastle-income-and-nearby-chest-gold.wasnap`, **S5887**,
SHA-256 `3b01ab17a2cd8946a4d5863253486a08e27b7c02ef1239026096d57f6d1a4ceb`.
Before STEP, the reused explicitly imported `node:crypto` observer proves
**all 512 MiB including zeros, every value of all 15 × 4,415 globals, and all
19 host-part digests**. Its SHA-256 remains
`76678b18713d602af7236dc2e32de6309b4c84dd3cd0fe6c7a1d0a520e93f460`;
the retained 1260 authored observer fixture proof is reused. All 24 game-media
pins match before and after the game.

Live initial state is Orrin **(19,18), 1,319 movement, 19,000 gold, 20 wood**,
with the intact army and owned Highcastle. Consumed hover at **(408,376)**,
camera **(10,10)** and reviewed PNG02 ground the Shipyard at **(22,21)**.
Balanced left input recalculates the offered path: destination flags **3**,
object type **87**, movement cost **1,164**. The offered destination-to-origin
route is:

`22,21 ← 21,22 ← 20,22 ← 19,22 ← 18,22 ← 17,22 ← 16,21 ← 16,20 ← 17,19 ← 18,18`.

The intermediate route cells have ordinary ground object type zero. Balanced
M follows the route. At S6337 Orrin reaches **(22,21), 155 movement** and the
reviewed actual Build A New Ship modal visibly costs **1,000 gold + 10 wood**.
Balanced Enter purchases it; after the pending keyup drains, live resources
are **18,000 gold and 10 wood** at S6361. The very next request queues the first
quiet save, completed at **S6362**, then the game continues 40 advances. PNG04
shows the new boat, unchanged army and Day 1.

The grounded End Turn button at **(726,374)** opens the actual unused-movement
warning, reviewed in PNG05. Balanced Enter confirms. An intermediate query
observes AI side 3; that AI's resources are not treated as player income.
At S6712 control returns to player 0, Orrin has **1,560 movement** and player
gold is **19,000**, exactly **+1,000**, with wood still 10 and Highcastle still
owned. Together with 1260's retained Town Hall construction/income proof, this
establishes actual daily collection, rather than only the building's displayed
income. The next request queues BEST at **S6713**, followed by another 40
advances. PNG06 visibly reads **Month 1, Week 1, Day 2**, retains the boat,
19,000 gold and the 12/6 army. The stale five-node AI path remaining in the
path-manager observation is retained verbatim; it is not presented as an Orrin
order or normalized away.

| Checkpoint | Batch | Bytes | SHA-256 |
|---|---:|---:|---|
| `original/first-earned-shipyard-purchase.wasnap` | 6362 | 23,837,649 | `1348dac5494de7fde2981b3e3bdaa64cbd4725950a24abe22dac468019ad76ac` |
| `original/best-shipyard-boat-and-town-hall-day-income.wasnap` | 6713 | 24,148,067 | `b26af254a80b44c510e9ad90b49d97dacc156714df3ed45684f169c7b191cec2` |

An offline sparse-container check verifies both saves' framing/digests, all
19 saved host parts, all rows of 4,415 globals (**16 and 21 instances**), and
selected canonical guest literals: owner, position, army, resources, owned
Highcastle and already consumed chest. It uses compiler-derived regions and
the published packed-PTE present bit, without a local full-memory hash. These
checks and live continuation do not claim a second restore of either new save;
no additional original is opened. Reuse requires exact module/runtime compatibility.

## Finite custody, retained failures and publication

Admission uses two weighted slots **1 and 2**, finite **900 seconds**, H3 priority
and no preemption. The sole original lasts about 3 minutes 15 seconds, uses
**866/1,200 advances, 5/18 choices and 6/8 PNGs**, and normally QUITs native
exit **0** with balanced input. All **12 acknowledged original input edges**
are observed dequeued and dispatched in order; two extra hit tests are kept
separate. Repeated tuple equality is not claimed as an enqueue identity.
The authored native input fixture also normally QUITs exit 0.

The keeper has its own process group/session, a detached custody root tees and
joins it, and its independent finite watchdog must acknowledge readiness before
admission. Exit, BOTH EOF, PID/start-token/state and durable-native-receipt gates
are installed before any guest request and remain checked while idle. Authored
host fixtures prove exit/EOF and receipt refusal; actual watchdog fixtures prove
readiness, joined completion and finite expiry before original use.

Two preparation failures remain explicit. The first native fixture closes
before its initial reply because the new loader mishandles Node 24's null
preload parent; the one-line fix, additional focused test and second locked
build precede the successful fresh fixture and sole original. A separate keeper
startup then fails before queue/admission/emulation because retained watchdog
gzip paths already exist. Its root reaches both EOF, but the keeper's own
custody is incomplete: two empty board gzip files and absent watchdog receipt
stay failed. The exact owned orphan tail is terminated by verified process
group identity, without touching another worker. A fresh-path precondition
prevents that collision on the successful scope. No failed endpoint is reused.

The successful original, native fixture, supervisor chain, custody root,
independent watchdog and board watcher are joined; BOTH EOF/gzip CRC/fsync and
native `leaked:false` checks pass. Both owned slot FDs close. The runtime audit
finds **55 recorded task PIDs nonrunning**, including the retained failed
preparations. Minimum native sampled free /home stays above **4.86 GB**.
The original old BEST and every prior failed/rejected action **and part** remain
untouched. No workers are spawned and no foreign code is adopted.

The owned loader, focused tests and this unique note are published with explicit
paths after focused checks and `flock /tmp/wine-build.lock bash tools/build.sh`.
Exact Git identity, owned new-file/input patches, loader pin and recovery checks
are retained. The unique per-app record is
`scratch/perf-suite/heroes3_demo/scoped-source-custody-and-earned-gameplay-20261207T1300.json`.

Release gates remain **OPEN**: strict restore of the new saves, A/C/R equivalence,
input-bearing strict FULL WARP, browser/Worker input and audio, renderer parity,
quiet repeated CPU measurement, and package/distribution qualification.
**CPU/FPS are null; measurement readiness and release promotion are refused.**
No heavy capture, WARP, timed benchmark or temporary box is created: box
ID/state/expiry/create/delete/stop receipt are all null. Evidence ends with
`result.json`, ownership release, and this single-task worker stopping.
