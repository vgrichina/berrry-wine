# SimCity: retained sound-path investigation, 2026-12-29

The cause of original25951's zero sampled output remains **UNKNOWN**. The
retained evidence narrows the next investigation to the guest TSF device
initialization path, but does not demonstrate an emulator defect. No production
fix was justified. One separately admitted fresh original24491 reached machine
title readiness, but its startup trace overflowed and the caller closed before
reviewed effects. This is a bounded prerequisite outcome, not sound validation.

This is emulator Win16/Win32 sound and guest-input engineering. It does not
capture real-user input. Evidence and the executable offline check are in
`scratch/runs/P1-simcity-sound-path-cause-20261229/`.

## Evidence actually checked

The complete [predecessor](simcity-sound-after-save-reload-20261229.md) inventory
was read and verified: 2,918 files, 44,219,549 bytes, 46 valid gzip logs and the
same two explicitly incomplete gzip files from parent61117's exit143. All425
retained original files, 7,800,238 bytes, match their custody manifest. Its16
intermediate PNGs remain digest-only under its existing retention record; no
capture or source bundle was copied. The original's1,835 browser events and
both full sound RAW records were inspected locally, without contacting any
endpoint.

Four retained images were also personally reviewed in place: the options menu
has Sound Effects checked and Music gray/disabled; road-ready shows funds20000;
road-built shows one tile and funds19990; bulldoze-result removes it and shows
funds19989. No image was copied or recaptured. These establish ordinary visible
actions, not that an effects API or audio device was reached.

Five relevant physical source files match original source head473206af:
`host.js`, `lib/host-audio.js`, `lib/host-imports.js`, `lib/browser-shell.js` and
`src/09e-win16-api.wat`. The four JavaScript files also match the actual original
runtime manifest. Both current WASM files match that manifest (tail b3c911ef…056;
compatibility60a735cd…91d); neither was instantiated or rebuilt. This ties the
source analysis to the observed original without replaying it.

The actual unchanged `sound-observation.cjs` classifier was invoked on both
complete original RAW/action pairs. Both reproduce their exact retained
decisions. Four controls derived from those same inputs refuse wrong
incarnations and missing baselines. These are offline classifier checks, not
guest playback or browser scheduling tests. Unrelated proven helpers and their
prior qualification were reused. An initial local audit wrongly expected16
pruned PNG entries in a custody inventory that already excludes them; its
failure is retained, and the corrected425-entry audit passes.

## What the original files establish

At startup the actual browser console records:

1. A successful `C:\WINDOWS\SYSTEM\MMSYSTEM.DLL` file probe.
2. `FindFirstFile("C:\SOUND\*.WAV") → FAIL` (event64).
3. Seventeen successful named TSF opens, complete reads and closed handles,
   including `PLOPOK.TSF`, `PLOPDOZE.TSF` and `PLOPZONE.TSF`.
4. `CreateFile("C:\SOUND\.TSF", …) → FAIL` (event218;
   filesystem record149), after the effect-loading loop.

Thus the supplied effects were reached and read. Missing WAVs select the
original's alternative format; they do not justify downloading replacement
WAVs. The failed empty-basename request is an actual guest request, not proof
that a missing music asset should be supplied. Only the pinned43 nonmusic
assets remain authorized, with Music=No.

The previous startup resolver failure is not established here: the fresh guest
got as far as WAV enumeration, which the retained original code places after
the four-entry MMSYSTEM initialization gate. Exact successful FARPROC return
values were not sampled in this run.

## Guest gate before any TSF output

Existing retained original disassemblies from
`P1-simcity-sound-path-light-20261226` were read; no game code or TSF payload was
executed or rendered. These are original NE segment:offsets and DGROUP offsets,
not moving WASM addresses:

| Original location | Static behavior |
| --- | --- |
| SCW5:07cd | Clears device-initialized word DGROUP0x0ad0. |
| SCW5:097b–0987 | Calls RMTOOLS130 to load the initialization input; a null handle branches away from device opening. |
| SCW5:098e–0999 | Calls RMTOOLS131 only after a nonnull load; sets0x0ad0 to1 only when that call returns0. |
| RMTOOLS22:026e–02ac | Clears voice count0x130e, calls SOUND1 OpenSound, and records the nonnegative result. |
| SCW5:0bf8 / 0c07–0c0e | Shared effects routine selects the TSF branch when multimedia/WAV mode0x34b0 is zero. |
| SCW5:0d80–0d8b | Calls5:020e, which reads0x0ad0. Zero returns0xfba5 before RMTOOLS132 or sound queuing. |
| SCW5:0e53; RMTOOLS22:02cd | Later RMTOOLS132 playback independently checks its opened-voice count before queuing. |

The failed `.TSF` load and this gate form a concrete **hypothesis**: initialization
may have failed before an effects request can reach SOUND. The original did
not retain these guest words, branch hits or RMTOOLS return values, so this is
not a demonstrated execution chain. Sound Effects checked in the menu alone
does not prove device initialization or passage through either gate.

Current `$win16_sound` returns0xffff for OpenSound and device-unavailable
answers for voice queue operations. This is a known implementation limit, not
a newly demonstrated cause. Implementing queues or changing this return would
not establish that original25951 reached SOUND at all. No such change is
justified by this investigation.

## Why the empty filename is plausible without a missing effect

An additional LIGHT control runs the complete current `lib/storage.js` and
the exact browser `startupIni` block against an inert VirtualFS containing
the pinned781-byte original INI. Without the launch setting, profile lookup
returns `MusicFile=SCWMUSIC`, `Music=No` and `SoundEffects=No`. Applying the
actual SimCity manifest's one `Music=No` setting produces a basename store
record containing that key alone. The documented whole-profile precedence
then selects it instead of the disk profile; the VFS file remains unchanged.
Consequently `MusicFile` is absent from that resolved profile.

This is the existing policy described in
[INI path isolation](ini-path-isolation-contract-20261204.md), not a newly
established sound compatibility defect. Original string resource0x240d is
`MusicFile`. Retained SCW17:0603–0628 reads that key with an empty default into
DGROUP0x135e. SCW16:1071–107c passes that buffer to entry202, SCW5:07be,
whose TSF branch appends `.TSF` before RMTOOLS130. This static chain is
consistent with the observed empty-basename request. The original did not
retain the actual profile return or buffer, so it remains an inference about
that execution.

Restoring the disk name would instead request `SCWMUSIC.TSF`, which is outside
the43 authorized nonmusic assets. That would not by itself establish successful
device initialization or original effects. No music was read, downloaded,
generated or proposed as a workaround. No INI precedence or manifest change
is justified as a sound repair by this control.

## Browser and observer limits remain separate

Both RAW observations have76 rows:12 suspended and64 running, nine baseline
and67 after DOWN. Every peak, RMS and nonzero count is0. Each has exactly two
distinct context-clock values, differing by about0.01161 seconds. The
classifier's `clockAdvanced:false` tests advancement across **positive-output**
samples, of which there are none. It does not say the clock never advanced.

The only observed change is first sampled82.84ms after road's recorded DOWN bound,
and73.67ms after bulldoze's, both before the recorded UP bounds. All64 running
samples then share one clock value over about1.694s and1.696s respectively.
Bulldoze first samples the new time while still reporting suspended, then
reports running on the next row. These scalar state/time reads are not atomic
audio-thread history or proof of the guest's exact input-handler time. They
support neither a completely frozen-clock claim nor successful effect playback.

The existing analyser uses256 samples at44100Hz, a5.805ms window. Actual scalar
sample gaps are18.84–40.89ms for road and19.31–32.72ms for bulldoze. These
observations neither prove continuous silence nor exclude a short missed
effect. They also do not identify why the context advanced so little while
reporting running. Browser policy and scheduling remain unresolved, as does
attribution of any context activity to SimCity effects.

The original caller enabled only filesystem categories and filesystem host
imports. Its zero audio-call console matches therefore do **not** prove zero
SOUND, sndPlaySound or waveOut calls. Current `host.js` already has primeAudio,
wakeAudio and idle suspension; `lib/host-audio.js` already installs pointerdown,
keydown and click unlock listeners. The existing master analyser is connected
by the production mixer. Neither a generic resume patch nor observer graph
mutation follows from the retained data.

## Preparation and separately admitted startup failure

The investigation initially required distinct ROOT disposition, a fresh
current-source binding and the established finite supervision/custody protocol
after Cave's freeze permitted it. ROOT's17:54 disposition authorized ignored caller
preparation; its18:09 disposition authorized only a local guard binding to the
existing1730 context, fixed expiry20:29. The exact null constant was replaced
once, with before/after hashes checked, followed by the unchanged local binding
helper's actual exit0. Neither disposition admits API, box, staging, native,
browser, guest or lease work. At that point no box or original was allocated.

The prospective caller reuses14 byte-identical input, retirement, finish and
transport helpers. It uses the maintained `beforeRun` hook for an8-second,
120,000-word built-in Win16 startup trace, plus guarded tracing around reviewed
ordinary effects. It reads initialization/effects/music words, the bounded
MusicFile basename, existing voice scalars and context clock/state; it creates
no audio object and changes no audio graph or guest data. Its host trace names
also include the existing sound submission imports.

Eight inert-peer controls exercise the actual production numeric logger,
maintained `beforeRun` block and full derived dispatcher: normal collection,
timer stop, overflow, unpaired records, malformed words, scalar-read error,
CDP exception and wrong application. Five strict command-schema controls also
pass. Complete returned RAW and directory fsync precede classification or
refusal. Overflow is incomplete evidence, never proof of absent APIs. These
checks do not qualify a real browser; startup failure before collection remains
an observation limitation and must not earn a completeness claim.

The bound preparation reuses P0's actual normal Node24 locked FULL result and
its12 focused checks without rerunning the compiler. All167 compiler inputs,
196 canonical objects,43 nonmusic assets, both modules and the actual dynamic
controller closure match current source. It contains259 runtime files and34
controllers, with205 dependency edges;102 scripts parse. Context binding alone
does not authorize any future phase. Concrete assignment and distinct cold
stage, static/full-file, native/full-file, physical and one-original grants
were subsequently obtained. An initial local seal named a nonexistent queue helper;
that ENOENT is retained, and the corrected14 actual helper paths pass.
The first inert-peer check JSON was overwritten during local preparation
before version preservation was added; its PASS stdout remains, but its earlier
proof reference is superseded and cannot reauthenticate those lost bytes.
The current bound proof pins the complete fresh eight-case output, and later
versions are retained. No predecessor original evidence was affected.

ROOT assigned fresh bx_v7x574c7, boot010cad6a-c204-4035-94d6-3c6e7fbde9a7,
fixed expiry21:53:57.060Z. Unadmitted metadata was refreshed only for the Cave
and Elasto documentation commits, preserving all nine previous receipts.
The staged source head1e1c557a remained historical when H3's report advanced
HEAD to6a7c4c; all167 compiler inputs,196 canonical files and modules still
matched physical/current Git bytes. No admitted metadata or guard was rebound.
Cold staging verified all293 runtime/controller files. Complete custody of
10 stage files/85,747 bytes preceded classification of seven static cases and
199 HTTP requests. Native normal/refusal fixtures passed; all47 files/33,277
bytes and six gzip logs were retained first. ROOT independently proved all15
recorded Linux IDs absent, exact seven leases free and all293 pins plus six
metadata files unchanged before admitting one original.

The original was submitted once as24491/cmd_krlixlpnnslm, with fixed
latestStart19:24:10.854Z, runtime20:09:10.854Z, cleanup20:19:10.854Z and
whole20:24:10.854Z, within the unchanged1730 guard expiry. The fresh desktop
was personally reviewed. Ordinary launch passed Threads OFF, installed the
trace, launched SimCity and reached machine title readiness. Launch command
25393 then failed: the actual startup trace observed1,305,546 paired numeric
records in3,418.565ms, stored the capped120,000-word prefix and set overflow.
Its complete returned RAW was saved before the unchanged checker refused
`overflow:true`; invoking that exact checker locally on the retained original
RAW reproduces the `true !== false` assertion. The inert overflow control was
valid, but this startup observation did not fit the real workload. It supplies
no completeness or API-absence proof. No tracing-caller repair or retry was
made in this failed scope.

Both scalar snapshots report deviceInitialized0, multimediaMode0 and an empty
MusicFile basename. At the second snapshot Sound Effects is1, Music is0 and
all17 effect handles are nonzero. No host AudioContext existed in either
snapshot. These are concrete startup observations consistent with the guest
initialization hypothesis; they do not prove an effects request, the executed
OpenSound path, browser-policy causation or the original zero-output cause.
The retained prefix's decoder records unknown words and truncation explicitly;
its zero SOUND/MMSYSTEM call count is not evidence of API absence. The observer
restored console, verbose state and tracing, with no audio-graph mutation,
PCM generation or guest-data patch.

After the first failure there was no guest/endpoint contact or relaunch.
ROOT's separate saved-handle status proved original24491 exited1/signal null;
no owned stop was needed. Complete failed-original custody retained all156
files/5,016,974 bytes, eight valid gzip logs,121 JSON objects,1,495 JSONL records
and one selected desktop PNG before cause assertions. Duplicate local PNG and
redundant capture-transfer bodies were pruned only after exact SHA/readback
proof; canonical selected bytes and all unique original RAW remain.
Construction/demolition observations, ordinary Quit and BOTH RAW audits were
**unrun**; actual finish calls are0 and normal whole closure isfalse. The whole
receipt preserves owner exit1, watchdog exit0, actual joins, EOF/gzip/fsync and
allAbsent, without converting failed cleanup into normal acceptance.

The useful additional evidence is bounded original guest call/return tracing
and read-only initialization observations, using existing tracing and
selector-aware facilities. It must distinguish:

- The empty-basename load and device-initialized word, including whether
  RMTOOLS131/OpenSound was actually reached during ordinary startup.
- Initialization words and any RMTOOLS132/SOUND calls for a reviewed,
  visibly successful road/bulldoze action. Scalar snapshots and absence of an
  imported call do not independently prove a hit on internal shared entry42.
- Any actual host sound submission and existing context/voice scheduling state
  if a guest sound request reaches the backend.

The ordinary route is New City, Sound Effects enabled/Music No, reviewed
construction/demolition or another ordinary effect, then ordinary Exit, BOTH
complete RAW16host7alias/input censuses, one actual awaited client.finish and
later normal whole joins. Save/both Loads already passed and need not be
replayed for this question. The maintained caller's exact closure path was
reviewed in six source-pinned helpers (`ordinary-closure-source-review.json`):
`observation-close`, reviewed ordinary UI Exit, `ordinary-quit-observed`,
`retirement-audit`, the remote owner's one awaited `client.finish()`, queued
shutdown with its second BOTH RAW audit, then later normal whole joins. This
was source review only; the future route has not run.

Tracing must have a finite cap, preserve complete
RAW before interpretation, and restore observers without altering the audio
graph, guest state, clock or effect assets. A trace showing no sound request
still would not establish an emulator defect. If real Windows behavior with
this same nonmusic installation is essential to deciding expected behavior,
ask the owner for a real Windows VM run; never invent a reference or use Wine.

The predecessor's Save/both Loads/Quit/BOTH RAW passes, actual awaited finish's
`normalClosureProved:false`, and separately proved later normal joins remain
unchanged. Its ROOT-owned box bx_cjc5ppsx remains archived, normal stop
`stop_9011681844827a25`, completed17:43:54.609Z, forced false, error null,
fixed expiry19:43:29.939Z. It was never contacted. This worker created no box;
ROOT assigned bx_v7x574c7 as described above. Its final independent audit
proved all62 actual history IDs absent, exact seven leases simultaneously
free, all293 pins plus seven metadata files unchanged, and all five actual
workspace paths absent. ROOT archived the box normally: stop
`stop_7b6d2b180bf865b2`, completed2026-12-29T19:31:05.489Z, error null, forced
false, fixed expiry2026-12-29T21:53:57.060Z. This worker created no box
and made no stop request; its own stop receipt is null. No local watcher or
owned subprocess remains. Audible effects, physical listening, performance
and a production defect remain unqualified.
