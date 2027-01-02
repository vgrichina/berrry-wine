# RCT original demo: WineHQ research and remote preparation, 2026-12-29

The authorized remote attempt **failed before starting Chrome or the guest**:
the staged runtime omitted a maintained browser helper. Rename visibility,
ordinary Quit and retirement remain **UNTESTED**. This is a preparation failure,
not evidence of an RCT or emulator regression. No second attempt was made.

WineHQ rename-dialog bug **53751 is fixed**, rather than a verified current
Wine failure. The [19-Dec-2025 closure notification](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/message/SKT6F4WZPSWSIF2LZGOQUEZE6CSH33RZ/)
changes RESOLVED to CLOSED and identifies **11.0-rc3**. The
[official release announcement](https://list.winehq.org/hyperkitty/list/wine-releases%40list.winehq.org/thread/ISFNP3WKGCROLXLFVG4PAL3AJNOPKYPS/)
independently lists that fix. The historical report names Wine **6.1**, RCT1/2,
and an **RCT2 demo** reproducer; that does not identify this RCT1 demo's numeric
build or establish a present emulator defect. Indexed archive summaries still
showing NEW are superseded by the direct closure mail.

Bug **35764** describes palette corruption after Save/Load in the **GOG edition**,
with Wine version **unspecified** in the indexed original report. Its live
status and fixed release remain **UNKNOWN**: direct Bugzilla requests returned
Anubis, and no authoritative closure was established. The original report is
[indexed in WineHQ's bug-mail archive](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2014/11/?count=200&page=3).
Archive bucket dates and indexed display dates disagree; neither is treated as
a fresh retest. No current AppDB rating was authenticated.

The authorized local original is the existing registered `rct` playable demo,
`test/binaries/shareware/rct/English/RCT.exe`, SHA-256
`ebeef3544924254ab78cc02d080f67dff4fe44916fd16d57bbc9df37b7bbb0a7`.
Its shipped `English/README.TXT` explicitly disables Load/Save and ride music,
and describes an approximately 25-minute play limit. Thus **35764's save/load
route cannot be tested with this demo**. No retail substitution, new registration,
external game/music download, installer acceptance or license change occurred.
The demo's reverse-engineering restriction limits this task to ordinary UI and
emulator object diagnostics; no guest disassembly or memory patches are used.

Evidence: `scratch/runs/OWNER1063-rct-winehq-offload-20261229/`.
The [12-Dec first-carousel report](rct-current-browser-first-carousel-placement-20261212.md)
supplies historical ordinary park-entry/construction controls only; its old
module, endpoints, snapshots and process authority are not reused.

## Runtime bundle and admission

ROOT created and owns lifecycle for **bx_qhqhkemz**, named
`wine-bench-winehq-offload-202612290616`, with 8 vCPU, 16 GB, no inherited
environment/login credentials, and fixed expiry **2026-12-29 09:15:06.131 UTC**.
This explicitly authorized gameplay offload is separate from WARP benchmarking.
The worker did not create, clone, fork or access another box. ROOT's lifecycle
receipts are in `scratch/runs/OWNER1063-offload-20261229/`.

The allowlisted runtime artifact bundle at
`/home/user/rct-owner1063-runtime` contains 291 files / **179,295,187 bytes**:
196 canonical static pins, 76 existing RCT media files, the two verified P0
modules, maintained custody dependencies, and the exact Node **v24.18.1**
executable. All 82 registered VFS mappings resolve to those 76 media files;
none is missing. This authenticates the local library, not independently
verified source-package provenance. The installed remote Node v24.22.1 was
not substituted for the required executable.

The P0 retained locked full-build and four focused receipts pass. All **167**
physical compiler inputs match; raw physical/retained compiler-facts bytes match
their bounded metadata without parsing the raw document as a receipt. Modules
are `1e87472e79925b5a65d6f2383a0be557ad28f63de08358d9bcd1e110c178d340`
and compatibility
`68746a5550e1adb2e9c55442719ccb53e2d1fff74a6c152cceb150977d08223b`.
The supplemental DC-color prerequisite fails on both old and new modules and
**remains OPEN**; this is not an all-tests-pass claim. No new build was needed.

Bundle provenance is main `2e38adc9df2292af3b8aead71231b7976ec542ff`, with
current `6834264716ac8a5b135c877808f88e77d6a3064f` differing only in `TODOS.md`;
all current 196 canonical pins were reauthenticated against the staged bytes.
Every staged file was rehashed on the remote box. The inventory verification
did not establish a complete runtime dependency closure, as the failure below
demonstrates. No Git/source checkout,
compiler source, `.env`, credentials, historical endpoint/snapshot state, or
unrelated game media was transferred. Source recovery uses Git plus the
recorded relevant binary diff and owned helper patches; the transfer archive
was removed after verified extraction.

The first oversized API transfer argument failed before writing archive bytes;
64-KiB chunks then transferred successfully. A later metadata-only rebind had
an escaping syntax error before executing; the corrected rebind succeeded.
Neither failure started a guest, browser or native runtime scope.

## Conditional regression controls

The prepared route uses ordinary New Game → Forest Frontiers → objective close,
then an attraction or person information window and its brown name-tag Rename
control. If an attraction is needed, the retained ordinary carousel-selection
and purchase route supplies it. The author must inspect the full visible edit
dialog above the park, cancel/close it, reopen it for a bounded plain-text name,
accept, and inspect the resulting visible name. Preview pixels alone do not
prove a purchase or rename. Unsupported demo controls remain untested.

Run-local controls pass **54** lightweight checks and **nine** syntax checks
on the actual remote pinned Node. They reject invalid keys/text/coordinates
before DOWN, pair each admitted DOWN with UP, bound holds/requests, and reject
wrong box, boot identity, Node hash/version, stale grant, source binding,
resource floors and deadlines. The retirement census covers all 16 host
capabilities, seven renderer aliases, windows, pending/held input and physical
buttons/keys; its observations read emulator objects, not guest memory.

The prepared remote scope uses the maintained native supervisor and bounded
queue, with an actual persistent queue client, fresh remote process identities,
all seven remote leases, disk-backed temporary paths, 2.5-GB available-RAM and
6-GB disk floors, an 8-GiB owned-RSS cap and staged-source stat/hash guards.
No coordinator PID authority is transplanted. Native normal/refusal fixtures
must pass after ROOT's distinct grant before the sole original can start.
Ordinary game Quit, both complete censuses, awaited actual `client.finish()`
and normal queue/browser/native/desktop/whole joins are separate requirements.
Failed or UNKNOWN scope cleanup is never called normal closure or retried.

## Admitted attempt and failure

ROOT's distinct handoff at **06:32:46.586 UTC** bound the remote boot identity,
all 301 staged files, exact Node, READY SHA-256
`bd4e2f3f52a884e26ac119ca6acb228e281ec51604e7dafe161b786a0b79b5fc`,
the original one-attempt limit and runtime/cleanup/whole deadlines of
07:17:46.586 / 07:27:46.586 / 07:32:46.586 UTC. Launch began at 06:35:10 UTC.
All execution stayed on the named remote box under its own seven leases.

Both fresh **native queue fixtures passed their intended assertions**. The
normal fixture awaited actual `client.finish()` and exited zero with normal
queue closure. The deliberate refusal fixture closed its scope, rejected
further sends without endpoint contact, and produced its expected nonzero
queue outcome; it is not represented as a normal game run. Both native
supervisor receipts report no leaks. These fixtures did not exercise Chrome,
the original demo, or the outer owner's failure handler.

The first and only `boot` request at **06:35:21 UTC** failed while requiring
`tools/browser-pinned-media.cjs`, which existed locally but was omitted from
the bundle. The driver recorded `MODULE_NOT_FOUND` before creating its HTTP
server, Chrome process or emulator. Syntax checks and byte authentication
passed despite this missing runtime dependency. No screenshot, original
execution, park entry, rename, input, audio observation, ordinary Quit, full
retirement census or original-run `client.finish()` was earned.

The bounded queue recorded failure, joined its controller after SIGTERM,
drained EOF and finished/fsynced both gzip streams. The actual native wait
returned **exit 1**, no signal, no supervisor termination cause, no poll/disk
failure and `leaked:false`. The whole launcher also actually waited for exit
1 and EOF/gzip/fsync on both pipes. These are **failed joins**, not normal
browser/native/desktop/whole completion.

A second run-helper error, `TypeError: client?.cancel is not a function`,
occurred in the outer owner's error handler: the maintained queue client's
public API exposes `send` and `finish`, not `cancel`. It prevented the planned
disk-workspace deletion receipt. No manual cleanup or runtime hot-edit was
attempted. The failed scope was closed; no endpoint retry or second original
was made. These two concrete preparation defects require a separately
authorized fresh task, dependency-load checks and an outer failure-path
fixture before any future original route. They do not justify production
emulator changes.

All **55 remote evidence files / 140,309 bytes** were copied back and checked
against their remote SHA-256 values before ROOT was asked to archive the box.
The evidence includes both fixture receipts, driver/owner errors, queue and
native reports, exact grant/READY/manifests, whole joins and compressed logs.
The source freeze was released after the failed scope ended. There is no
rename-visibility, gameplay, audio-quality, performance or successful normal
completion claim. The supplemental DC-color baseline remains OPEN.

ROOT accepted the complete audit and released the global source freeze at
**06:41:01.636 UTC**. After evidence retrieval, ROOT requested the box stop at
**06:41:02.001 UTC**, operation **stop_bfbf7d578213311c**, without force.
The read-only API observation at **06:41:37.933 UTC** confirms
**bx_qhqhkemz: archived**, with **stoppedAt 06:41:03.516 UTC**. Its original
finite expiry was **09:15:06.131 UTC**. `box-stop-receipt.json` in this run
records the request's source hash and the independent final metadata check.
ROOT owns lifecycle; this worker created no box. Archiving ended its resource
use without manual workspace deletion. It does not repair the failed original
scope or establish normal runtime closure.

ROOT's subsequent OWNER1070/1071 direction cancels further RCT1 gameplay and
limits successor work to infrastructure preparation. **RCT1 (1999) is not
RCT2 (2002)**: this bundle and failed attempt provide no RCT2 qualification.
RCT2 would require its own authorized original demo, edition/version and fresh
scope. This worker performs no repair or further original attempt.
