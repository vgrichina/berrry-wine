# Waveform string play FROM/TO — 2026-12-04

Implemented and tested in the shared working tree; production source, dependent
test and callback-review companion remain **uncommitted** because
`lib/host-audio.js` contains foreign WIP. Only this note is ready for publication.
Run: `scratch/runs/20261204-refill-1400-mci-wave-play-from-to/`.

This is Windows 98 emulator compatibility for guest MCI calls. The prior 1355
investigation was a source-inspection lead, not runtime evidence. Inspected
authored-WAV length, paused-seek, stopped-seek/play, alias-reopen and MIDI tests;
none provided the selected public waveform string FROM/TO endpoint case.

## Contract and reproduction

Microsoft's [play command](https://learn.microsoft.com/en-us/windows/win32/multimedia/play)
documents waveform FROM and TO positions: omitted FROM uses current position;
omitted TO uses the content end. Set milliseconds before specifying positions.
[Command strings](https://learn.microsoft.com/en-us/windows/win32/multimedia/command-strings)
permit option ordering independently. The [string error contract](https://learn.microsoft.com/en-us/windows/win32/multimedia/mcisendstring-errors)
defines invalid/missing integers as errors. No Wine or Windows reference run.

`test/test-mci-wave-play-from-to-1400.js` loads an authored PE process, resolves
`mciSendStringA` through public LoadLibrary/GetProcAddress, and mounts an authored
PCM8 mono WAV: 4000 frames at 8000 Hz, exactly 500 ms. Before the fix,
`play endpoint1400 from 125 to 250` returned success, but public position was 0,
expected 125 (`repro.log`, exit 1, cleanup passed). The generic waveform string
play arm discarded operands by forwarding zero flags and a null parameter block.

An earlier fixture attempt (`before.log`) incorrectly supplied a return buffer
to commands with no result and expected its first byte unchanged; the WAT bridge
initializes that byte to NUL. The corrected probe passes null/zero for no-result
commands. That earlier failure also preceded the fixture's open tracking, so map
cleanup assertions failed; stopAudio retired remaining state and its process
exited with no tracked descendants. It is not defect evidence.

## Exact repair scope

Owned only `_waveSchedule`, the existing `_waveStartSource` start-duration
argument, and the waveform play arm inserted before generic `_mciStringCommand`
play. Parse integer positions from option tokens after the device alias, refresh
current position when FROM is omitted, and pass start/end to waveform scheduling.
The play clock caps position/completion at TO while status length remains the
file length. Source duration also ends at TO. Bounded plays stop on the guest
clock at the endpoint without the old 100 ms fallback grace. Resume preserves
the paused endpoint; a new play resets it. Explicit empty EOF ranges do not
rewind. Existing non-notifying string play behavior and host ABI are preserved.

No notification ABI expansion, command-structure FROM/TO implementation, new
time formats, async/late-fetch endpoint support, real audio output, browser,
gameplay or performance claim. Invalid integer/range guards are implemented but
not a separately qualified parser matrix. Plain operand-free late-fetch play
keeps its existing command path.

`own-host.patch` is the minimal own patch, against the prior mixed working file
SHA-256 `1d52f823fd9aeff5fd538c52c22d6c6b625cd5a082ca383d3ebffba1a8990ee5`.
`foreign-host-before.patch` records that prior file relative to
`d2b50335b812cea54f8612d97a0902ff87e56662`. `retain-patch.cjs` reconstructs it
in memory and verifies reversing the three owned edits recovers every prior
byte. Final host hash is in `patch-verification.json`. The separate host-file
callback review chains that baseline to the final hash; existing callbacks,
identity guards and retirement remain in place. Both test/review new-file
patches and the relevant shared source diff are retained without module copies.

## Validation and limitations

Final focused run: 53 public calls, 39 status queries. Checked start125,
position249, exact stopped250, stable250 after +1000 ms, omitted FROM starting250
and ending375, pause at312 across +1000 ms then resume to375, omitted TO starting400
and ending500, and empty500..500. Every status also checks file length500.
Entire command/output allocations, 4096-byte call stack and 128-byte code
allocation are guarded; stdcall cleanup, EBX/EBP/ESI/EDI, spans and unchanged WAV
bytes are checked. Public close, maps, file, DLL references and guest allocations
are cleaned in finally. Module identity is printed by successful public tests.

Focused controls passed: authored public stop/seek/play (47 calls, 20 queries),
authored public alias reopen (16 calls, 2 queries), and existing host MIDI/WAV
decode/pause/resume/cleanup controls. The earlier controls batch additionally
passed sequencer notification tests; its public fixture reads calc.exe for
loader context, which exceeded the requested no-original-media scope. No calc
application instructions ran; this fixture was excluded from the final batch.
The older paused-seek fixture was inspected, not run.

Locked `flock /tmp/wine-build.lock bash tools/build.sh` passed; final validation
receipts, hashes and publication state are recorded in result.json. Emulator
scopes used one available weighted slot, separately from the build lock, with
finite native supervisors and a sampled 6,000,000,000-byte disk floor.

During evidence generation GNU patch refused a /dev/fd input and overwrote the
pre-existing untracked `-.rej` file. Its prior bytes were not captured and could
not safely be restored. Recorded on the board; no tracked foreign source was
overwritten. The invalid intermediate own patch was replaced by the verified
in-memory patch generator. No source/module/media snapshots were retained.
No worker or Boat box was created; box ID/state/expiry/stop receipt are null.

## Completion, 2026-12-04 (released1400 successor)

Run `20261204-refill-1751-mci-wave-range-complete` revalidated the existing range
repair; no range behavior or earlier position assertion was changed. The fixture
keeps its original headless guest-clock route. `--web-audio` additionally supplies
a hardware-free context whose clock follows the fixture clock and records actual
AudioBufferSource.start arguments. Literal offset/duration pairs are
125/125, 250/125, 312/63 and 400/100 ms; literal start/count pairs in the 8000 Hz
WAV are 1000/1000, 2000/1000, 2496/504 and 3200/800 frames. All sources retain
the full 4000-frame decoded buffer, and empty EOF creates no source. `--compat`
selects the compatibility artifact. Each of four routes passed 53 public calls
and 39 queries, including the original guards, ABI and resource cleanup.

An in-memory projection of Git HEAD plus only the three range spans also passed
both focused routes and original MIDI/WAV controls. It explicitly excludes the
released1335 stopped-seek fallback, paused-seek arm, alias lookup and foreign
MIDI/DS3D/lifecycle work. The necessary callback review for publication anchors
that projected host hash to the tracked HEAD host hash. The shared working file
and its existing mixed-tree callback review stay byte-identical; that review
therefore remains a local diff after publication, reflecting foreign pending
changes rather than the published isolated host. Other untracked review-chain
prerequisites remain outside this task. This proves host-hunk isolation, not a
fresh full clean-checkout build of all other pending work.

Mandatory locked build passed, followed by canonical/compat focused checks and
unchanged stop/seek/play, alias-reopen, MIDI/WAV and callback-scheduling controls.
An extra untracked shared-length fixture passed its linear125 output then failed
with ESHAREDHEAP_LINEAR_ACCESS on shared output; cleanup passed. Its guest-string
bridge is outside these host range spans; the failure was retained without retry
or oracle changes. No all-audio or shared-output pass is claimed.

The initial build scope was terminated by the disk guard while waiting for the
build lock (sample5992648704 below6000000000); it is not a build pass. After free
space recovered, a fresh locked build passed. The first new Web Audio fixture
attempt froze currentTime and consequently returned125 instead of249; cleanup
passed. Correcting only the fake clock preserved all expected range and sample
values. An initial isolation helper encountered an unrelated tracked host-imports
review-chain prerequisite; host-only review validation then verified the exact
tracked host anchor. These failures and the successful scopes are retained.
No historical rejected cleanup action was attempted. No worker, game media,
source/module copy or Boat box was created; box ID/state/expiry/stop receipt null.
