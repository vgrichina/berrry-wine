# SimCity: ordinary Load map producer, 2027-01-02

Run: `scratch/runs/P1-simcity-load-map-producer-20270102T0010/`.

This investigation implements and diagnoses the emulated Windows APIs needed
by the original SimCity binary. Compatibility disassembly and read-only guest
observations serve that purpose. No Wine reference, guest-state patch, save
edit, visibility override or hidden-window input is used.

## Retained boundary and targeted observation

The sealed predecessor is `P1-simcity-postload-hidden-owner-20270101T2330`,
published as `07efeb773`. Its original process 35668 was canceled with exit
143/SIGTERM. It did not establish ordinary Quit, the two retirement censuses
or actual finish. Root retained its 243 unique files, verified 600 pins and
61 recorded PIDs, and released all seven locks. Its closed endpoints are not
used by this task.

The complete retained ordinary-Load trace has 2,783 words, 244 decoded records
and 156 read-only boundaries. The full raw JSON is 2,059,002 bytes, SHA-256
`bac7c533f61f6be225ba45543f418e83ca00375ddcfd49a14b15a0f23f64969e`.
It establishes a successful 27,248-byte earned POWER.CTY read, loader globals
`1024=1` and `fe8=1`, title-window destruction, and subsequent update clearing
`1024`. It establishes the hidden toolbar ancestor and guest explicit child
focus, which remain disqualifying for input. These observations are retained
context, not a new successful map observation.

The old collector omitted USER 39/40 (BeginPaint/EndPaint), USER 124/125
(UpdateWindow/InvalidateRect), and all GDI entries. Its absence of selected
CreateWindow/ShowWindow calls does not prove that the map producer never ran.

Relevant original compatibility disassembly gives the following route:

- SCW segment 20, `06ee..071e`: invalidate/update `185e` if live, set `1024`
  and `fe8`, return success.
- SCW segment 43, `073c..0864`: successful ordinary Load checks title `1842`.
  The live-title branch destroys it through RMTOOLS ordinal 25 and jumps to
  `0837`, skipping the alternate branch's explicit invalidation/update of
  `185e`, toolbar `1836`, map `1838`, and `184a`. It then posts the private
  message in `38fa` to main `1848`.
- SCW segment 8, `19f6..1cfc`: the ordinary update cycle clears `1024`, pumps
  work, performs simulation updates and posts the private update message when
  its flags require it. This is not proof of a paint or a visible map.
- SCW segment 4, `0498..0542`: the periodic map producer requires live,
  noniconic `1838` and the applicable active-map condition, acquires its DC,
  calls the drawing routines and releases the DC.
- SCW segment 26, `18b8..192a`: the map WM_PAINT path calls BeginPaint, handles
  its palette, calls the map drawing routine and ends paint.

The new produced collector selects USER paint/update/message calls and all
GDI, and reads actual map handles `1838/183a`, active map `1850`, update flags,
and each live window's procedure, paint and nonclient flags. It uses existing
read-only exports. Bounds remain eight seconds, 120,000 words and 256 boundary
samples. Unknown/partial records, missing getters and failed restoration are
rejected. It changes no maintained emulator source and grants no input.

Seven actual produced-collector controls pass: selected paint/GDI records and
map fields, absent paint getter, absent procedure getter, out-of-bounds
DGROUP, unreadable DGROUP, retired window and partial frame. The positive
control verifies byte-identical guest memory before/after, exact selection,
complete records and restored observer state. The ordinary-Load caller's ten
controls, cutoff eleven, fresh-policy fifteen, launch-policy five, complete
authentication, current-source and context controls also pass with actual
normal child joins and drained/fsynced stdout/stderr. Existing unchanged
fixtures and their retained receipts are explicitly reused.

## Current source and fresh scope

Preparation binds published `438cae8b1226600e814eedc621eb2a418baf8918` and the
byte-current P01905 functional source/module proof (169 compiler files,
196 canonical files, 2,602 extended runtime/source entries, nine prior focused
checks). January 2 daily `P0-daily-20270102T0001` supplies the normal Node 24
locked FULL 53 result. It ran zero new focused checks and explicitly reused
those nine; this report does not relabel them as newly run.

The modules are `85a7f90ed9a6860cf00eaf607431248415f05674bee1f16aebdb29e9b22e36bd`
and compatibility `6f41da30ece851fab7ff1bee40ca5b8955cf16e8b2d4102e98cca85e8ef823bd`.
POWER.CTY is the unchanged ordinary earned save, SHA-256
`debcb5d1fdd0c67e2b478b898ba1075b54244f2c90ad5aae953607b1f2e90a3e`.

Root supplies separate fresh metadata and phase grants for actor
3782104/start 267443333 on its existing host `bx_n6z9m3hv`, boot
`0ebb57f9-8ebf-48b8-8481-8a32d4810915`, namespace `/home/user/sc-map-0010`.
The host expires at `2027-01-02T01:40:47.990Z`. This author creates no box and
performs no host lifecycle action or toolchain recopy. File-only stage 49355
completes normally after reusing 348 matching cache entries and sending nine
changed files. Fresh metadata/postflight and original evidence are recorded
separately in the run.

## Fresh original result: bounded shortfall

The sole original is process **51530**, command `cmd_g2caqjgvqvfe`. All four
exact entry grants, the actual-grant complete caller controls and the
independent watcher were established before allocation. The initial same-handle
whole poll and Root's fresh file-only RPC proof passed before the one Boot.
The author separately awaited Boot, retrieved and inspected its full image,
then ordinarily launched SimCity.

The first title click used screenshot coordinates instead of guest coordinates
and missed the button. A fresh full capture and review established the correct
canvas origin `(10,152)`; the ordinary corrected click opened Load a City.
The author typed `c:\power.cty` into the selected filename edit, captured and
reviewed the filled dialog, then clicked its ordinary Load button at guest
`(395,253)`. That actual gesture armed and collected the new producer trace.
The selected full images are `02-title`, `city-02` (Load dialog), `city-22`
(filled filename), and `city-03` (gray post-Load client).

The fresh full raw trace is 2,671,424 bytes, SHA-256
`2bf0cbe5ffbacfac86aae78a60b5aab6206a70886e37730ae44da94e6ccd6d94`.
It contains **3,220 selected words, 282 decoded records and 142 complete
read-only producer boundaries**. The caller took it after approximately
1,140.005 ms; eight seconds is its maximum, not the measured duration.
There is no overflow, error or partial frame, and observer restoration passes.

Every one of the 142 boundary samples has:

| DGROUP global | Actual value | Meaning in the retained code |
| --- | ---: | --- |
| `1838` | 0 | Main map window |
| `183a` | 0 | Associated map child/control |
| `1850` | 0 | Active map window |
| `1028` | 0 | Gate used by main-window layout |

The successful loader still sets `1024/fe8`, title `1842` becomes zero and the
update cycle clears `1024`. This time the collector also proves actual
paint/GDI execution in that observation:

- USER 125/124 at SCW 20 `070a/0713` targets status handle **329**.
- USER 39/40 at SCW 29 `0983/0a26` paints main handle **266**, not map `1838`.
- Nine GDI entries include title-teardown object cleanup and main paint's
  GetStockObject, CreateSolidBrush with `00c0c0c0`, and DeleteObject.
- Static SCW 29 `09ce..0a26` places GetClientRect, that brush creation and
  USER 81 FillRect between the observed main BeginPaint/EndPaint. USER 81 was
  not selected, so the fill itself is a static path inference, not a separately
  traced FillRect entry. The full image shows the corresponding gray client.
- There are no selected USER 41/42 entries. This remains a statement about
  the bounded selected synchronous main-instance trace, not universal API
  absence. The decisive new evidence is the actual zero map prerequisites.

The producer is therefore blocked before it has a map window to draw in the
sampled route. The evidence does not establish why initialization is missing,
nor prove an emulator correction. For the next investigation, the retained
SCW 43 constructor at `19b0..1b60` is a concrete boundary: it tests `1838`,
calls CreateWindow at `1ae2`, stores the returned handle in `1838` at `1ae7`,
then ShowWindow/UpdateWindow at `1b57/1b60`. The current trace does not reach
those selected calls. SCW 45 `1348..1418` enables the city menus and sets
`1028=1`; SCW 29 layout tests that gate at `0b97`. Follow the caller deciding
to enter those initialization paths, rather than assuming a lost paint.

The one ordinary post-Load readiness check exhausted the unchanged six-sample
budget and refused review/input because ancestor **65549** remains hidden.
No input followed that refusal. The author explicitly canceled 51530 and
separately awaited its actual terminal **143/SIGTERM**. That is cancellation,
not normal Exit. No second original or stale endpoint contact followed.

Visible commercial development, onward Save/reload, budget confirmation,
normal Exit, the two full retirement/finish census pairs and actual finish
are **not achieved**. No production source was edited, and no new FULL build
is claimed for this diagnostic-only caller change. The prior rejected cleanup
composite was not retried; `/tmp/simcity-hidden2330-doc-read.txt` is untouched.

## Retention and physical closure

`closed-files-author-verification-map.json` verifies all **255 unique
nonmanifest files / 12,701,491 bytes**, including all six PNGs, the full
producer trace and structured logs. It checks the complete archive against
both before/after inventories, exact SHA-256 readback, 45 actual Root RAW
command receipts and four gzip members through EOF. The selected gray image
is `complete-custody-original/files/evidence/city-03.png` (120,871 bytes,
SHA-256 `98dc73c779213495b64f08c5d8bd643ccd8e6429c21f33d48cb34a89e949f070`).
The receipt, rather than a second media bundle, defines the recovery paths.

The retained joins report the failure honestly: whole child 51542 exits
1/null, browser 51619 receives SIGTERM with actual wait and both pipes at
EOF, the queue does not acknowledge ordinary Quit, and the desktop processes
are absent. The native supervisor records exit 1, signal null and no leak.
These are cancellation/failure joins, not normal runtime acceptance. The
author's stop request was accepted; Root sent no duplicate stop. The kernel
signal sender remains unknown.

Root's final file-only physical proof is independently checked by
`verify-map-final-physical.cjs` and
`final-physical-author-verification.json`: **612 source/evidence pins**, all
**67 recorded current remote PIDs absent**, all **59 literal identities
classified**, all seven locks simultaneously free, workspace and owned X1
artifacts absent, and the namespace removed. Its verified contents remain at
`/home/user/root-cache-simcity-map-0010`. Platform API ancestor 6236 is
identified and retained. Source and runtime ownership are released. Root
watcher and observer identities are absent; detached normal join status is
unknown and is not inferred.

The existing Root-owned host **bx_n6z9m3hv**, boot
`0ebb57f9-8ebf-48b8-8481-8a32d4810915`, is retained **idle**, with recorded
expiry **2027-01-02T01:40:47.990Z**. This author created no box and performed
no host lifecycle operation: created box ID **null**, box stop receipt
**null**. No guest or stale endpoint was contacted after scope closure.

## Recovery and validation

`map-owned-source-diff-recovery.json` records exact Git HEAD, frozen source
binding, module hashes, retained P01905 artifact paths and targeted diffs of
the task's changed caller/helpers against the immutable 2330 predecessor.
Tracked emulator source is recovered from Git; no source-tree snapshot,
toolchain recopy or extra game-media copy was made. Existing fixtures and
the earned save retain their original source-binding paths and hashes.

The new produced observer passed seven positive/negative controls before
the sole fresh original. The unchanged Load caller passed ten controls;
current binding, authentication, cutoff and fresh-policy checks have actual
normal child waits, EOF and fsync receipts. The final evidence/report check
also runs under Node 24.18.1. The existing Jan 2 locked FULL53 publication
`438cae8b1` and nine byte-exact retained P01905 focused checks remain the
source/module proof; neither is represented as a new build here. Only this
report is committed. `result.json` is written last after publication, with
task success false and the diagnostic/retention result stated separately.
