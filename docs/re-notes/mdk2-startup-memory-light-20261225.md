# MDK2 startup memory: one transient transport copy, fleet cause unresolved

One avoidable copy is proved in the **current published pinned-media reader**:
it copies each freshly read disk/module buffer again after verification. A
bounded actual-function Node control removes only that second copy and passes
25 checks. This is a startup HTTP-controller allocation, not an established
explanation of the four-model fleet failing to fit 8 GB. The retained evidence
cannot identify the PID or live allocations responsible for the historical
3,054,424,064-byte combined RSS maximum. No fleet-sized saving is claimed.

Evidence is [the owned run](../../scratch/runs/P1-P2-mdk2-startup-memory-light-20261225/),
particularly `source-facts.json`, `retained-analysis.json`,
`actual-function-controls.json`, `inspect.cjs` and `source-facts.cjs`.
This is Windows98 emulator compatibility and memory engineering. Retained
inputs were read-only. No guest, Chrome, native fixture, production compile,
full-sized Wasm instance, WARP, capture, CPU benchmark or external box ran.
No guest-memory, rendering, audio, quality, clock or tier setting changed.

The [earned tutorial report](mdk2-tutorial-earned-restore-20261225.md) and
[integrated launch preparation](mdk2-launch-integration-light-20261225.md)
retain their outcomes. Their failed endpoints were never contacted. This
investigation does not requalify either run or accept a snapshot/restore.

The source comparison uses Git objects at
`8f875050e13c4653f9876cca47455107c0f18b41`, then equal to `origin/main`,
against the earned original's authenticated
`0d3fe80392fca73ec74d9ae0ef09716a0056ca28`. Twenty-four relevant files were
checked. Of these, only published `lib/guest-worker.js` differs: its added
Disciples completion-snapshot command does not change MDK2 startup allocation.
The reader, host, filesystem, renderer, audio and snapshot paths discussed
below are byte-equal to their historical Git versions. Historical Node source
pins and browser HTTP pins were distinguished. The initial comparison's
missing HTTP pins for two Node helpers are resolved by the actual runtime
configuration/Git checks in `source-facts.json`; they are not source drift.
Physical `lib/host-imports.js` differs from published Git and was hashed only,
never executed, edited or adopted. The dirty physical production module is
not authority for this investigation; no current gameplay equivalence follows
from this JavaScript review.

The historical resource guard took 4,020 samples and retained
`maxRSS=3054424064`, `minPhysical=2778787840`, with no guard trigger. Its
`native-owner.cjs:29` sums current scope RSS, updates a single maximum, and
stores each PID only when `!observed.has(row.pid)`. Consequently
`observed-processes.json` contains **first-sighting RSS**, despite its later
file timestamp. It is not a per-PID peak series or one simultaneous process
snapshot. Sorting its 35 rows cannot identify the largest process at peak.
There is no maximum timestamp, contemporaneous cmdline/role mapping, PSS,
private/shared resident accounting, or buffer identity/size/lifetime inventory.

The actual supported process roles that can be recovered are:

| PID | Supported role and receipt | Attribution limit |
| --- | --- | --- |
| 3061608/start199729243 | Resource/native owner, `detached-child.json` plus `capture-owner.cjs` command | Its 288,890,880-byte first-sighting RSS is the largest stored row, not the peak-producing allocation owner |
| 3061665/start199729737 | Bounded queue, `native/receipt.json` and `queue/ready.json` | Queue and browser controller are separate processes |
| 3061676/start199729754 | Actual `browser.cjs` controller and pinned HTTP server, queue spawn event and `queue-config.json` | Owns the proved transient reader copy; no later RSS maximum recorded |
| 3061757/start199730236 | Chrome browser root, `chrome-identity.json` and parent row | Descendant renderer/GPU/utility roles cannot be assigned from parent/RSS alone |

The 985 retained passive samples establish two guest Worker targets and a
`d3d-render-worker.js` target by CDP session, but do not map those targets to
OS PIDs or record allocation sizes. `rasterTiles:null` is not proof of helper
absence. The earlier solo attempt's `memory-after-boot.txt` and
`memory-attract-loading.txt` show another real Chrome PID2867838 at
646,772/774,412 KiB RSS. Those are different-process observations with only
`COMMAND=chrome`, not this run's dominant renderer identification or allocation
attribution. Existing ops/coordinator/tmux consumers are likewise not MDK2
buffer copies. None of these RSS rows is summed into a saving estimate.

Current ownership and lifetimes narrow the possible explanations:

| Storage | Current source and lifetime | What may be counted |
| --- | --- | --- |
| Guest Wasm | [Host allocation](../../host.js#L3592) creates one shared Memory per initialized WineAssembly; MDK2 has no `bigMemory` override. [Worker startup](../../lib/guest-thread-host.js#L241), [render initialization](../../lib/d3d-render-worker.js#L276) and [raster helper](../../lib/d3d-raster-tiles-worker.js#L35) import the passed Memory | Separate instances own globals/thread state; they are not separate 512 MiB linear-memory copies. Declared size does not establish touched/committed/resident pages. A genuinely separate WineAssembly initialization would allocate independently, but the retained two guest Workers do not prove one |
| Compiled module and views | Workers receive the existing Module. [Bundle parsing](../../host.js#L968) returns subarray views. VFS aliases and [snapshot boot baseline](../../lib/snapshot/vfs-part.js#L175) retain data references | Count backing allocations once, not every view/reference. Engine code/global/stack residency is unmeasured |
| Loaded media and retry cache | Eager mounts retain bytes in VFS. [Individual-fetch retry retention](../../host.js#L910) really copies bytes; [launch completion](../../lib/browser-shell.js#L4304) clears that map at the first-window boundary. Bundled members use response views. `_exeBytes` retains the executable | A retry copy is temporary launch state, not evidence of permanent tutorial duplication. No captured live map inventory establishes a missed clear |
| Software textures | [Executor mips](../../lib/gpu-stream-software.js#L210) own JS pixels; [native upload](../../lib/d3d9-software-backend.js#L412) copies into the existing Wasm render arena. Native storage has its [64 MiB Device budget](../../lib/d3d9-software-backend.js#L129) | These are real duplicate pixel representations, partly inside already-counted Wasm. Current published [pin/backing-aware reclamation](../../lib/d3d9-software-backend.js#L384) already exists; the old Dec20 unpublished-status note cannot override current code. Actual live texture keys/bytes/pins were not retained here. Executor close destroys native storage and clears JS resources; returning arena blocks for reuse does not itself prove OS-page decommit or an RSS saving |
| Presentation transport | [Frame delivery](../../lib/gpu-stream-render-worker.js#L153) transfers pixels/ImageBitmap ownership; [host composition](../../lib/gpu-stream-host.js#L194) closes received bitmaps and retains presentation canvases | Canvas/ImageData/native attachments are real separate representations; transfer itself does not establish another cloned payload. Live canvas/backing counts are missing |
| Audio | [PCM decoding](../../lib/host-audio.js#L1175) creates independent float AudioBuffers for the selected playback path; scheduled sources/cache/ring state have distinct lifetimes | A view of guest PCM is not another full guest heap. Voice metadata lacks buffer lengths/backing identities, so neither savings nor unnecessary live audio duplication is established |
| Snapshot state | The historical launch explicitly armed snapshots, enabling [GPS journaling](../../lib/gpu-stream-render-worker.js#L139) during rendering. VFS baseline is references. [Full memory serialization](../../lib/snapshot/browser-owner.js#L331) is reached by capture, not ordinary construction/boot | The failed save never reached capture. No saved/restored memory, Blob, rollback checkpoint or snapshot download copy explains this historical peak. Armed journal state is not an unarmed-startup census and is not the proposed target |
| Controller/server | Pinned reader retains cached Git-source bytes; disk media are re-read. WAB1 holds member buffers until [aggregate construction](../../tools/browser-pinned-media.cjs#L84), then HTTP owns the result. Telemetry streams use backpressure/gzip; completed queue traffic is archived | Independent Node processes and transport buffers exist, but there is no retained live-heap breakdown. Disk-media copies are request/transmit lifetimes, not a resident media cache |

The concrete redundant path is
[fresh `fs.readFileSync`](../../tools/browser-pinned-media.cjs#L49) →
length/SHA validation → [unconditional `Buffer.from`](../../tools/browser-pinned-media.cjs#L53)
→ direct HTTP response or WAB1 member. The newly read disk buffer A and output
copy B contain identical bytes. A need not be preserved by this helper: there
is no disk-buffer cache or other owner, and each next request reads afresh.
Cached Git bytes have a different contract and must remain isolated from
caller mutation.

The retained HTTP log authenticates this path for ordinary startup media,
including `data/base.zip` (22,435,655 bytes). The 35 inventory rows total
55,570,140 bytes; observed media payloads total 53,935,939 bytes across requests.
Those totals describe metadata/traffic, **not concurrent duplicated RSS or
available savings**. In the baseline A becomes collectible after the read
returns; B lives through transmission or bundle construction. GC timing and
HTTP/Chrome/network retention are not captured. Removing this copy does not
remove the separate WAB1 aggregate or browser/VFS backing.

`inspect.cjs` loads the exact published reader module in memory and compares
it with the single in-memory control substitution:

```js
return row.kind === 'git' ? Buffer.from(bytes) : bytes;
```

Its maximum authored payload is 65,536 bytes; it reads no game/media content,
instantiates no Wasm, starts no browser and performs no HTTP request. The 25
checks cover actual fresh-buffer identity before/after, equal bytes,
independent later reads after caller mutation, module handling, cached Git
isolation, unauthorized paths, changed length/SHA, deletion, identical WAB1
framing/payloads, and the actual host parser's shared-view identity. The
reviewable substitution is retained only in the run. No maintained code was
changed or committed, no FULL build ran, and this control is not game or
fleet-memory acceptance.

The remaining blocker is precise: **the historical peak-producing PID/process
role and its live private allocations were not retained**. Neither source
inspection nor a small semantic control can recover them. Before selecting a
fleet-scale fix, an independently authorized ordinary-startup observation would
need contemporaneous PID/start-token/role plus private/shared/PSS accounting and
allocation ownership: actual committed Wasm backing, independent memories,
JS ArrayBuffer identities/lengths and retaining owners, texture/native/cache
inventories, audio buffers, presentation backings and Node/controller heaps at
the relevant boundary. It must distinguish armed-only state and avoid charging
one shared backing repeatedly. No such run is authorized or attempted here.
Until that evidence exists, even the required saving for four concurrent models
cannot be inferred from this sole-model aggregate. The task ends with a proved
small transport-copy opportunity and an explicit unresolved fleet cause.

Only this report is tracked. Evidence, exact owned-file patch and source/pin
checks remain in the owned run; `result.json` is written last. Ownership is
released after report publication and this single-task worker stops. ROOT
guardian3370277/start201240116, expiry11:12:42.043Z, was untouched. External box
ID, state, expiry and stop receipt are all null.
