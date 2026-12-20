# Caesar III: First Fire, rebuilt occupied city and Quit, 2026-12-20

A fresh ordinary first tutorial reaches First Fire, purchases the requested
prefecture, rebuilds occupied housing after fire losses, measures an actual
city-only window, generates nonzero audio and quits normally. The small city
produces **18.644 canonical presentations/s**. This is below 30, and no native
render cap is established. The prefecture later collapses; staffed protection,
a sustained busy city and release readiness remain unproved. No emulator
failure requiring a code fix was demonstrated.

Evidence: `scratch/runs/P1-caesar3-first-fire-city-20261220/`.
This is Windows 98 emulator compatibility work: ordinary guest input and
read-only state inspection, without host input capture or security research.
The earlier [public regression](caesar3-public-regression-20261220.md) and
[performance preparation](caesar3-performance-20261220.md) remain separate.
Their closed endpoints are not reused. The earlier modal-crossing sample
stays excluded, and the failed standard WARP recorder is not repeated.

## Published source and bounds

The strict locked initial pull yielded published main
`c74d991a4e02b0ec9f95f7277a1fae53f8888243`. The maintained Git source reader
serves published runtime inputs, excluding the 14 foreign P0 modified files.
All 163 actual compiler-input hashes match the previously compiled published
module, SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`
(2,938,135 bytes). The exact module and recovery metadata are retained, with
no source-tree archive. All 114 original mounted media files match the prior
public route's size/SHA-256 pins before and after play. No media is copied.

Default guest Workers run in headful Chrome on a private X display, through
the ordinary app picker/Launch. Only `DBUS_SESSION_BUS_ADDRESS` is omitted
from the inherited child environment; Chrome startup remains 15,000 ms.
All three emulator-slot locks are acquired in order before runtime deadlines
begin. Admission is 16:10:39 UTC; the native scope closes at 16:18:05.
Native runtime/cleanup bounds remain 650/680 seconds; the unchanged interactive
control bound is 480 seconds, starting at 16:10:50. Minimum sampled free disk
is 12,230,922,240 bytes, above the 8 GiB guard.

There is no extra guest patch, snapshot load, teleport, CPU setting change,
deployment, worker or benchmark box. Box ID/state/expiry/stop receipt are null.
The established expected-byte name-entry profile remains active.

## Native tutorial and construction

Reviewed captures and saved commands show title → Start new game → name C →
Assignment 1, Aventine → To the city. Individual housing purchases reduce the
treasury from 2000 to 1970; three tents become occupied, reaching population 15.
Some new locations yield only a preview or a rejected red site; these are not
additional construction credit.

`19-natural-city.png` shows the actual **First fire** tutorial at population
10. Its text requests a Prefecture, now available. The native arrow at guest
(534,511) closes it; Security (680,422) exposes **Prefecture — 20Dn**, captured
in `21-security.png`. The first purchase attempt at (385,520) is rejected:
**Must build on cleared land**. Native Clear land clears the site. Selecting
the same priced row and purchasing again reduces treasury **1968 → 1948**.
`30-office-cleared-site.png` shows the paid red repeat preview;
`33-replacement-house.png` independently shows the persistent built office
once the housing tool replaces that preview.

The fire spreads through the original housing, reducing population to zero.
The new office is not established as staffed or patrolling. **First collapse**
then appears (`39-house-cleared.png`) and is acknowledged through its native
arrow. The office is later visibly ruined; its survival is not claimed.
These are game simulation/construction outcomes, without an emulator diagnosis.

Native clearing and housing construction establish two replacement tents.
Population returns to 5, then **10**. `51-occupied-city-before.png` and
`52-occupied-city.png` bracket the actual measured scene: inhabited tents,
old ruins and an ordinary city view. The Quit-dialog capture also shows a
walker on the road. No assignment completion, population-150 result, sustained
protection or broad campaign progress is claimed.

## City-only cadence and generated audio

The sole accepted sample is `measurement-52-occupied-city.json`:
**187** DirectDraw slot-1 presentations in **10.029970 s**, or
**18.644124 presentations/s**. Its 187 slotless duplicate notifications are
excluded. Presentation-gap p10/median are **50.195/53.585 ms**; complete
one-second bins are **18,19,19,18,19,18,19,18,19,19**.
All 374 raw callbacks and all ten per-second readings report city screen ID 1.
The reviewed start/end images show population 10 and no modal or menu.
Tutorial, construction-menu, collapse, Quit and promotional windows lie
outside this sample. No earlier modal-crossing sample is incorporated.

Settings remain 90/70 throughout. The previously documented 22/38 ms update
admissions do not establish a native presentation cap. This headful shared-ops
measurement describes this small occupied city, not a busy-city qualification,
quiet-host CPU measurement, fixed-work replay or optimization comparison.

`audio-53-city-audio.json` records a running 22050 Hz AudioContext and an
active unsigned 8-bit mono original voice using an AudioWorklet. The output
analyser has **peak 0.164452**, **RMS 0.061241**, with worklet progress
7,330,048. This proves generated nonzero graph output, without physical speaker
listening or uninterrupted audiovisual synchronization claims.

## Normal Quit, retained discrepancies and validation

Immediately after the sample/audio check, Escape opens the real **Leave the
Roman Empire?** dialog. Yes and three ordinary promotional-page clicks produce
`[ExitProcess] code: 0` and `--- Program exited ---`. At `58-native-exit`,
the guest process has exited 0, running is false, stopped true, memory null
and Worker absent. The finish command verifies those fields before closing.
Maintained guest cleanup reports already stopped, released, runtime retired
and no forced retirement.

Native and wrapper exits are **0**, signal null, leaked false. The private
Xvfb process receives SIGTERM during post-exit native cleanup; all 37 tracked
PIDs are subsequently absent and the Chrome profile is deleted. The outer
tool session separately returns **143**, sender unknown; that discrepancy is
preserved in `outer-tool-exit.json`, not substituted for the guest/native
receipts. No closed endpoint is contacted afterward.

The Git-serving fixture retains an optional generated `build-info.js` 500
because that path is absent from Git, without a dirty-file fallback. Two
`unexpected message sliceDone` diagnostics follow guest exit. Neither prevents
the observed normal retirement; no general lifecycle repair is inferred.

The existing immutable source-reader test passes under the published preload.
At published `889a5c32f`, all 7691 pinned source entries and all 118 served
source responses match; the 119th response is the retained module. All media
and the exact 14-file foreign binary diff remain unchanged. Final post-pull
and publication verification is retained in the run. Only this note is
committed; no emulator source changed, so no shared-tree code build is required.
Current measurement perf-suite entry, fixed-work CPU and busy-city release
requirements remain open as documented in TODOS.
