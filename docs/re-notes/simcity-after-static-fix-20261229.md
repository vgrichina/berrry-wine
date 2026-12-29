# SimCity after the canonical static dependency fix, 2026-12-29

Owner1054, Windows 3.0 SCW v1.0: **specific new caller prerequisite failure
before guest launch**. One fresh current-main native/browser attempt reached
the debug desktop, then the maintained launcher refused SimCity because its
local-candidate picker option was absent. The failed scope is permanently
closed, with no retry. Evidence:
`scratch/runs/P1-simcity-after-static-fix-20261229/`.

The caller opened `?debug` and omitted the existing `?candidates` opt-in.
Current `index.html` includes local candidates only when that parameter is
present on a local hostname and `?prod` is absent. `simcity_win3x` is registered
in APPS and LOCAL_CANDIDATE_APPS, but belongs to neither the public desktop nor
the debug-only list. Thus the maintained launch helper correctly reports:

> browser-launch-ui: simcity_win3x: app has no available choice

This is an owned caller integration defect, not an emulator or game regression.
The offline diagnosis executes the actual canonical `initAppSelector` with
four controlled URL/hostname cases: debug alone omits SimCity; local
`debug&candidates` includes it; prod and remote-host cases omit it. No raw live option/disabled DOM census was retained. Option absence is derived
from the actual URL and exact served canonical selector/catalog, while the
actual helper receipt proves registration passed and its choice predicate
failed. No fabricated live DOM census is claimed. No browser, queue, native
or guest endpoint is contacted in diagnosis. No production fix
is needed. The failed caller is not edited, reconnected or retried.

The predecessor `simcity-current-main-gameplay-20261229.md` remains separately
failed and permanently closed. Its missing canonical replay dependencies are
passed here: all four return authenticated HTTP200, and the fresh frontend
boots without that prior exception. `build-info.js` returns the expected dev404.
No game-media or WASM module HTTP request occurs in this attempt; the prepared
module hashes therefore describe runtime authority, not actual guest execution.

Guest input and read-only geometry inspection serve emulator compatibility.
All 43 original nonmusic assets pass `tools/fetch-simcity-win3x.js --verify`
before preparation and after closure. SCWMUSIC.TSF is excluded; Music=No.
No music is retrieved, read or generated. No guest, save or clock patch,
snapshot, manufactured gameplay, performance measurement or FPS claim occurs.

The same live worker waited in ROOT's queue after READY. That wait was not
classified as a task failure. During the wait, Cave's required pull/push
imported newer main sources; five actual compiler inputs changed. The earlier
bd92/3add readiness packet was suspended and preserved as historical. ROOT
built the newly merged main with the normal Node24 locked FULL, ran four
affected focused tests, and published its P0 release. This caller then checked
all 167 fresh inputs, compiler facts and modules, regenerated all 196 canonical
Git pins and used the maintained authenticated reader. It did not repeat the
P0 build or its tests.

Final runtime source is published
`25f5cbe8eebe1f13ddfd7c9bdaafe71d7df5f92f`. Prepared tail module is 3,001,149
bytes, SHA256
`cce0305e5b769bb1870100aa3e37e2f6ee75b495d1ef1f523fcd1d7443032d57`;
compatibility is 3,004,229 bytes, SHA256
`45b0fb9150075b15d98cf42a63298a08cd2f4f2556544b782c98de748b66803f`.
Facts SHA256 is
`126ccd0551c693c50fe85cb2f3c22f30f3ae87c63ff4f8b616d6853e46151115`.
The P0 author receipts and publication are recorded in current-build-binding.
Old Dec27 modules, guardians, deadlines and endpoints provide no authority;
only compatible pure observation helper code is reused.

Preparation passes 12 caller syntax checks, seven RAM/fleet boundaries, three
retirement refusals, three actual-client finish controls, 13 actual handler
responses including expected dev/music 404, six strict native-closure cases,
nine fresh-handoff cases, two actual raw-census-before-failure cases, and actual
pre-guest state/capture. A host-only TTY transport check passes with pinned
Node24. Initial host-only font-path and copy-API fixture mistakes and strict
stale-module refusals are retained; they are not game observations. These
controls do not establish actual client.finish or guest retirement.

The intended caller used maintained native supervision, file queue, browser
lifecycle, visible picker, current canvas mapping, same-lifetime WND geometry
and private desktop readiness helpers. Input requires personal review of the
latest capture. Complete raw host/alias/input censuses precede assertions;
actual client.finish is awaited and strict native/Chrome/whole joins are
required. Boot capture handles absence of a guest. Those paths were prepared;
the guest-dependent ones did not execute.

ROOT's distinct 02:10:40 native/browser handoff bound this worker, current
commit and both new modules, with latestStart02:13:40, runtime02:43:40,
cleanup02:53:40 and whole02:58:40, all before the actual guard expiries.
Pinned Node24 `prepare.cjs` passed, then `whole.cjs` ran through actual realTTY
49760. All seven existing leases were held before native/browser allocation.
Admission retained 3GB RAM, disk6GB plus256MiB reserve, current registered
workers, live guards/watchdog and a full30+10+5-minute window. Runtime retained
2.5GB RAM, max-two workers below3GB, 6GB disk, 256MiB allocated output and
3584MiB native-tree RSS bounds, plus an independent finite watchdog.

Actual native lifetime was 02:11:10.436–02:11:33.274 UTC. Boot and the personally
reviewed `desktop-ready.png` show the fresh debug desktop with no guest.
Maintained Threads OFF was selected and verified, but no actual guest mode
is asserted. Only Boot, review and launch-intent commands were submitted. The
picker refusal occurs before any app selection or Launch gesture. No New,
construction, advancing simulation, Save City/reload, ordinary Quit, complete
guest census, actual client.finish or audio assessment executed.

The actual tool session completed exit1. Whole child exit1/signal null and
watchdog exit0/signal null have actual parent joins; both whole pipes have
EOF, completed gzip and fsync. Explicit tool EOF was not supplied and remains
unknown. Queue/controller failed, with both pipe EOF/gzip/fsync receipts;
actual client join is exit1/signal null. Native exit1/signal null/leaked=false
includes post-exit SIGTERM cleanup. Chrome's actual wait is exit0/signal null
with both EOFs, but it was stopped on the failed path: **normal Chrome close
is false**. No desktop-joins receipt exists, so normal desktop join is unknown.
Normal whole closure is false.

The endpoint-free closure audit proves 35 recorded PIDs absent, all seven
leases simultaneously reacquired and released, frozen pins unchanged and the
43 originals reverified. Minimum sampled available RAM is3,391,029,248 bytes,
minimum free disk7,474,364,416 bytes, maximum tree RSS1,912,430,592 bytes and
maximum allocated output9,195,520 bytes. No resource guard triggered. The
private task workspace was removed only after actual nonleaking native/client
joins; no unique download existed. ROOT was notified of failure, diagnosis and
source/runtime release before report publication.

This assignment ends with the specific caller prerequisite failure. Fresh
ordinary construction/simulation/save/reload/Quit and whole P1 acceptance
remain open. No test box was created: id/state/expiry/stop receipt are null.
