# Elasto Shareware published browser pacing preflight, 2026-12-22

**Closed before Chrome: insufficient browser-stage storage.** The existing
published browser components pass a fresh immutable HTTP preflight. This
task produces no new riding cadence, input, audio or normal-Quit observation.
Current browser pacing remains open. The owner's full Tier A goal remains
active.

Evidence: `scratch/runs/P1-elasto-published-browser-pacing-20261222/`.
This is the separately authorized published-caller task, not a retry of the
[earlier browser preflight or separate exit-143 capture](elasto-headroom-play-20261222.md).
Those scopes remain closed; no old endpoint is contacted. The prior earned
title/name `box`/Play/Warm Up route supplies knowledge only. All contemplated
input concerns the original Windows 98 game inside the emulator, never
real-user input capture. No PE inspection or guest patch is needed here.

## Published source and original media

The immutable preflight pin is published main
`b9c6cbd590ccdfb23ee802b317fb594bc981f37b`, authenticated by fresh fetch and
matching `HEAD`/`origin/main` on `main`. Claw's explicit 09:35:02Z heavy
release precedes preparation and admission. No worker is spawned.

One initial strict pull overlaps Claw's documentation publication and returns
128: the concurrently created Claw note appears untracked to the merge.
Its complete error is retained in `pull-concurrent-publication.json`.
No reset, file removal or foreign-file conflict resolution follows. Once
Claw's own commit finishes, a file-only fetch verifies the matching published
identity above. No browser/runtime scope exists during this Git race.

`source-config.json` records 7,989 authenticated Git entries, including the
frontend inventory. The maintained `tools/h3-scoped-git-source.cjs` reader
supplies Node source; pngjs 7.0.0 comes from the existing npm archive checked
against the published package-lock SHA-512 integrity. The prior 369-file
runtime manifest and 21 canonical host parts match this pin.

The retained canonical module is read-only at
`scratch/runs/P1-elasto-headroom-play-20261222/current.wasm`: 2,947,300 bytes,
SHA-256 `27d39c6d25f77b3528c3616e0b19acda1e727a022cc4bd70bceee1b2c068fb88`.
All 165 recorded WAT include inputs, 181 selected compiler/source paths,
and the original compiler's 188 actual reads covering 176 unique inputs are
checked against current pinned Git. `module-check.json` and
`source-verification.json` retain the checks. No new compile, module copy or
shared dirty build fallback occurs. Recovery is a canonical scoped compile
from the recorded Git pin using the maintained compiler; the previous run's
compiler audit and module provenance remain referenced rather than copied.

All twelve original Shareware 1.11a payloads match their pinned lengths and
SHA-256 values, including `Elma.exe`
`6781a4e1af27760086ae3e5b1e8e689824694483c715b51b3e5335c905d44737`.
The existing browser manifest's members and lengths are checked, then its
actual bytes are explicitly pinned. Original-media recovery remains
`node tools/fetch-candidate-corpus.js --id=elasto-mania-sw`.
No original media is fetched, copied or modified.

## Existing public APIs and exact HTTP checks

The run-local adapter invokes the already published
`tools/browser-pinned-media.cjs` exports `createPinnedReader` and
`createPinnedHandler` directly. It implements no replacement server logic,
recorder or framework. `tools/browser-static-pins.cjs` is never loaded or
adopted. No maintained code is changed.

`browser-inventory.json` explicitly pins 535 Git frontend assets. It derives
the parser script list from `index.html`, 28 unique required font paths from
its CSS plus `lib/font-substitutions.js` and `fonts/substitutions.json`, and
includes a declared published lib JS/JSON superset for dynamic Worker/import
dependencies and published icons. There is no source-compilation fallback.
The module and thirteen disk entries (twelve payloads plus browser manifest)
have separate explicit pins. Git remains the source archive; only inventories
and hashes are retained, with no frontend/source-tree copy.

All **556 real loopback HTTP requests pass**: frontend, required fonts,
original media/manifest, module, `binaries/` alias, WAB1 mixed successful and
unknown members, unknown direct paths and encoded traversal/backslash cases.
Every successful response has its expected length/SHA-256 and COOP
`same-origin`, COEP `require-corp`, and `Cache-Control: no-store` headers.
The optional unpublished `build-info.js` and Western-inapplicable
`fonts/fetched/fetched.json` correctly return 404. There is no physical-file
fallback. Per-request records are in `http-audit.jsonl`.

The published `test/test-browser-pinned-media.cjs` also passes its fifteen
requests, including changed/deleted/same-length media, manifest/module drift,
symlink escape and malformed pin checks. It changes temporary fixtures only.
This tests the maintained reauthentication behavior, not original gameplay.

The exact profiler source supports `--origin`, `--headful`,
`--software-browser`, `--threads`, ordered pre-sample guest scripts, physical
browser keys during sampling, sample/report evaluation and raw present logs.
The caller can schedule ordinary Escape/Enter to Quit during the sample;
there is no separate post-sample key-script option. Its
`closeProfileBrowser` invokes pagehide retirement and then browser closure.
That cleanup is not evidence of original guest Quit. Actual menu progression,
guest exit code, Worker/memory retirement and native/controller/EOF closure
would each require observation in an admitted run. They are untested here.
Chrome's maintained launch includes mute-audio; generated original audio
would need a maintained tap/analyser and independent nonzero proof, not a
physical speaker claim. No analyser or recording starts in this task.

## Browser-specific admission and closure

The one browser admission holds the heavy lease and all three emulator locks
nonblockingly, after the explicit Claw release. The no-snapshot reservation
is **433,111,008 bytes**, calculated before admission:

| Browser-stage allowance | Bytes |
| --- | ---: |
| Fresh Chrome disk-backed profile, caches and guest persistence estimate | 268,435,456 |
| Original encoded mixed recording | 33,554,432 |
| Simultaneous recorder finalization/mux transient | 33,554,432 |
| Independent stereo 44,100-Hz, 16-bit PCM, 30 seconds | 5,292,000 |
| Selected complete named screenshots | 16,777,216 |
| Bounded driver/native logs | 16,777,216 |
| Request/source audits and inventories | 8,388,608 |
| Browser disk-backed temporary files | 33,554,432 |
| Remaining estimate margin | 16,777,216 |

These are planning allowances, not measured allocations or enforced Chrome
cache caps. The browser scope is bounded to 600 seconds with 30 seconds for
cleanup; the sound proof is bounded to 30 seconds. No snapshot, WARP, full200
recording, source/media copy or new module allocation contributes to this
disk estimate. No capsule-stage reservation is reused. No task scratch uses
`/dev/shm`.

`browser-admission.json` records at 09:40:31Z:

| Admission | Observed / required |
| --- | --- |
| Disk | **8,313,344,000 / 8,433,111,008 bytes — FAIL**, short 119,767,008 |
| Available RAM / browser reservation | 4,698,279,936 / 3,489,660,928 bytes — PASS |

RAM reservation separately covers the 512-MiB guest shared memory, Chrome
processes, Worker/JIT caches, renderer, audio/recorder, driver/pinned reader
and headroom. It exceeds the 2.5-GiB launch floor; the three-worker 3-GiB
light-preparation cutoff is retained. The planned admitted browser scope
requires finite native supervision, an independent watchdog and the unchanged
8,000,000,000-byte live disk floor polled every 250 ms. None is claimed as a
browser runtime observation because admission fails first. No reserve
reduction, manual disk recovery, deadline extension or admission retry follows.

The preceding HTTP-only scope does have actual maintained native supervision:
exit 0, null signal, no tracked leak, 48 disk samples, sampled minimum
8,323,805,184 bytes and no floor trigger. Its loopback server closes normally,
and all 35 tracked PIDs are absent. This proves HTTP preflight closure, not
browser/game/controller exit, original Quit, pipe EOF or memory retirement.
All four heavy/emulator locks probe free immediately after admission closes.
The board releases the heavy turn at 09:40:43Z. Only documentation and evidence
closeout follow.

## Measurement limits and publication

The [historical Shareware pacing report](elasto-shareware-performance-20261220.md)
documents an uncapped original renderer and time-based physics. Emulator
`presentCap: 60` is not a native cap. Its historical rates do not become
current measurements here. The board corrects the task's initial slot-1
wording before any browser launch: use the actual canonical numeric
DirectDraw slot from `dx_present`/`dx_trace(kind=5)` once, excluding slotless
wrapper duplicates; do not assume the slot. Historical Shareware used slot 3.
No current slot, presents/s, completed physics steps/s, native pacer/cap,
visual-timer wall bracket, browser backend or busy-riding window is observed.
All remain UNKNOWN for this run. No page-rAF/video/headless-batch rate, noisy
ops CPU median, quiet CPU, A/B or hardware-FPS claim substitutes for them.

The source/HTTP and custody checks are retained. Two closeout assertions were
corrected in read-only verification: the runtime manifest also includes
locked npm members, and physical held-file custody must use physical reads
rather than the Git source projection. Their first error logs remain. The
final check confirms all fourteen foreign held files and twelve original
payloads, including link counts, are unchanged. It makes no source defect
claim. A later shared pull advances main to
`e3130485cf06e0f9688049ee504153762af29417` at 09:41:17Z, after the failed
admission and heavy release. Fourteen canonical WAT inputs change. The retained
module is consequently not authenticated for that newer tree; a future
separately authorized run would need its matching compile and preflight.
`publication-source-comparison.json` retains the Git/ref chronology and
changed paths. No newer published source is relabeled as this preflight pin.

Only this owned note is committed and immediately strictly pulled/pushed.
Ignored evidence contains its new-file patch, exact Git/diff, invocation
adapters, inventories, HTTP checks and reservation/closure receipts;
`result.json` is written last. No actual code commit or new FULL-build claim
is made. There is no new Shareware perf entry, full512 snapshot, maintained
full200/WARP completion, END or independent fixed-work replay. Those owner
requirements remain open. No benchmark box or deployment is created:
box ID/state/expiry/stop receipt are all null. Ownership is released and this
single assignment stops.
