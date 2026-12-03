# Original Civ II browser Enter route: browser startup blocker

Run `20261203-civ2-win16-browser-enter-turn-progress`, 2026-12-03 UTC.
**The sole browser attempt failed before opening a page. No game launched,
no Enter edge was sent, and no turn or character/release observation exists.**
This is a task harness configuration failure, not a demonstrated emulator bug
or evidence that Chrome/Puppeteer are missing. No production source changed.

This task concerns emulated guest input compatibility, never real-user input
capture. It attempted the maintained `tools/web-input-probe.js` with the genuine
`civ2_win16` application launch and ordinary visible controls. The intended
route was the original English/heralds-off/TUTORIAL.SAV/Chieftain/Abe Lincoln,
Build New City/Washington/advice/Barracks/city-exit route, followed by ordinary
browser Enter press/release at the earned end-turn prompt. None of those
screens was reached in this execution.

## Exact positive blocker

Node 24.18.1 successfully loads the existing Puppeteer 25.7.0. Existing
`/usr/bin/google-chrome` reports Chrome 151.0.7922.108 stable. The attempted
Chrome process, PID 3095067, aborts in `ProcessSingleton::Create` with:

```text
FATAL:chrome/browser/process_singleton_posix.cc:313] Socket path too long:
/home/user/wine-assembly/scratch/runs/20261203-civ2-win16-browser-enter-turn-progress/tmp/org.chromium.Chromium.vuy4c1/SingletonSocket.
```

The task supplied that long task-owned directory as `TMPDIR`; Chrome derives
its Unix singleton socket there. This was an avoidable task configuration
mistake. The installed browser and dependency load checks passed; the actual
browser launch prerequisite failed. The maintained probe returned exit 1.
No page, browser input recorder readout, actual module fetch, guest selector
resolution, capture, or game consequence was obtained. No stale endpoint was
contacted, no queued command was submitted, and no second launch was attempted.
A future separately authorized route should use a short disk-backed task-owned
temporary directory. This task did not make or test that correction.

The failure precedes all screenshot steps. There are no before/after captures
to inspect and no actual year/date, production, turn, P+39 byte, callback
`11:17ef`, release-store or WM_CHAR claim. Broad Win16/PeekMessage/EIP tracing
was disabled from startup. No bounded guest recorder was armed. Missing output
is not used as a zero-counter absence proof.

The earlier CLI output-cap failure remains an incomplete transaction. The
[later source contract](win16-return-character-translation-contract-20261203.md)
remains controlling: production browser Enter produces a character while raw
CLI keydown13 supplies a physical edge. USER113's no-op alone demonstrates no
bug. This execution supplies no additional guest behavior evidence and
justifies no translator change.

## Build and retained inputs

Preflight HEAD was `a76a5599c24ebda948c57acf21fc07ce7d2b3754`, with shared dirty
sources explicitly preserved by `source-before.json` and `source.diff.gz`.
The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passes and
releases its lock before browser startup. Focused maintained checks pass:
browser reentrant key ownership, 52 selector-value checks, control-session
framing/deadlines/cleanup including 18 elapsed precedence cases, and browser
HTTP whole-file/range behavior. The browser-key check is existing untracked
shared WIP; its exact patch and hash are retained in the run without modifying
or committing it. These checks do not qualify gameplay.

The rebuilt canonical `build/wine-assembly.wasm` is 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
It is referenced in place, not copied. It was **not loaded by the failed
browser**. Original CIV2.EXE is 1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
The existing browser media manifest, its selected files, executable and optional
codec were pinned in place and match postflight. Pinned source and canonical
module also match postflight. No download, dependency installation, source hunt,
media/module copy, guest modification, forced call, synthetic WM_CHAR,
alternate key, translator fallback, Wine reference, timing/FPS, WARP, remote
box, deployment or worker occurred. No automatic review rejection occurred.

## Closure and evidence limits

One nonblocking weighted slot (1) was held by `flock` around the maintained
probe. Independent `tools/native-supervise.cjs` supervision supplied an absolute
540-second runtime bound, 565-second cleanup bound, five-second TERM grace and
250-ms 6,000,000,000-byte disk guard; the route closed after about three seconds
with exit 1, signal null, `leaked=false`, without deadline escalation.
All nine tracked child PIDs and the supervising launcher PID are absent; the
postflight slot probe succeeds. Chrome aborts rather than closing gracefully;
there is no game quit ACK. The owned in-process static server ends with the
probe process; no server or endpoint is retained.

The sampled route disk minimum is 6,710,874,112 bytes. New evidence is far
below 100 MB. The default profile's remaining SingletonLock symlink was
recorded before unlinking, then its empty task-owned temporary directories
were removed. An initial empty-directory-only cleanup correctly stopped on
that symlink; it did not alter regular evidence. No regular temporary artifact
was removed. No box exists: ID, state, expiry, creation/deletion and stop
receipt are all null.

Exact launch arguments, browser fatal output, full build/focused logs, source
and media pins, dependency patches, native receipt and postflight closure are
retained in the named ignored run. The sole owned note is committed/published;
artifact validation and publication evidence precede `result.json`, written
last. The route outcome remains **harness-error**, with character/release and
turn advancement UNKNOWN.
