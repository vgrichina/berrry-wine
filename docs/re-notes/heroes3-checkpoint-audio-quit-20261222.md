# Heroes III checkpoint audio/Quit: output-path compatibility blocker (2026-12-22)

**Stopped before load.** The retained batch-2704 checkpoint passes complete-byte,
module, current published source, media and canonical schema checks. Its execution
fingerprint includes the previous run's absolute `--audio-out` destination.
Relocating that destination into this task's evidence directory fails the maintained
fingerprint comparison. Keeping the old destination would truncate retained
evidence. Neither launch was attempted. Original mixed sound and normal Quit remain
unproved; the full P1 fixed-work entry and Tier A remain open.

Evidence: `scratch/runs/P1-heroes3-checkpoint-audio-quit-20261222/`.
The [previous ordinary run](heroes3-current-battle-20261222.md) remains terminal:
its live 8 GB guard fired before normal Quit. Its signal-driven guest close code 0
is not promoted to normal Quit, and its zero-byte WinMM PCM sink does not establish
game silence. No old endpoint was contacted.

## Verified current inputs

Published main is `7904304a7cbb53115b7f87bf94b32284e899c303`. All **7,729**
configured compiler/runtime/font/source entries have the same Git objects, byte
lengths and SHA-256 values as source `09d4273660a06c9e87cfe30cf6cdf210414ab8cd`.
This is actual inventory/blob equality, not an assumption that intervening commits
only changed documentation. The maintained published scoped reader supplies exact
Git bytes for foreign dirty source; no private emulator overlay or shared dirty
WAT module is used. No compiler or runtime code changed in this task.

The retained `current.wasm` is 2,947,228 bytes, SHA-256
`e7a40f19847154d498d3b90bb15c37b0453c61db1bb173af18b67561d9a90400`.
`ordinary-v2/current-battle-start.wasnap` is 21,489,065 bytes, SHA-256
`2ab888884fa45bed8b4b1d7d41352dcc3a0543c03ecab664b517faca0eb1cc59`.
Both remain at their original paths in the prior run, without copies or edits.
The maintained container reader verifies the complete compressed chunks/trailer;
`tools/perf-crossbuild-qualify.cjs.snapshot` checks the module, full memory
encoding/digest, globals and saved clock. The current registration-only registry
and `perf-earned-snapshot.cjs.validateHostSchema` agree on all **21** canonical
host parts and schema `6663464428a3beb1`. The saved state describes all **512 MiB**,
**14** instances and **5,171** globals per instance. These are offline checks,
not restoring-process preSTEP equality.

The maintained runtime manifest has **369** identical file pins. Node
**v24.18.1** has the same binary SHA-256 as the original runtime. All **24**
original media files and the registered app manifest match. The locked pngjs
archive is authenticated by the published package lock through the existing
reader. Neither its helper-candidate nor registry-candidate path is active.

## Exact refusal and causal control

The saved fingerprint requires:

```text
--audio-out=/home/user/wine-assembly/scratch/runs/P1-heroes3-current-battle-20261222/ordinary-v2/original-audio.wav
```

The proposed restoring process would instead own:

```text
--audio-out=/home/user/wine-assembly/scratch/runs/P1-heroes3-checkpoint-audio-quit-20261222/original-audio.wav
```

`lib/snapshot/session.js.runFingerprint` retains this option: its
`NON_EXECUTION` list does not exclude `audio-out`. The proposed arguments differ
from the saved fingerprint in exactly this one path; the unchanged-sink causal
control compares equal. `session.js.readLoad` therefore must reject the new path
with `snapshot: run-config fingerprint differs`. This is a pre-load compatibility
finding, not a claimed observed restoring-process exception.

`test/run.js` opens `AUDIO_OUT` using `fs.openSync(AUDIO_OUT, 'w')` during boot,
before restore. Reusing the saved path would overwrite the previous scope's
44-byte WAV evidence. The task requires preserving that evidence and stopping on
incompatibility. No source/fingerprint/META rewrite, file redirection, old-path
overwrite or refusal bypass was attempted. The retained sink's complete bytes and
hash are checked again at closure. This finding does not diagnose an audio tap or
game defect, and no compatibility repair is claimed.

## Bounded-stage disposition

The intended supported path was frozen controller `record on`/`record off` with
the existing passive guest PCM tap, original 800×600 output and unchanged game
sound, followed by visible Quit-to-Desktop and its confirmation. The saved batch
clock requires fixed-interval recording; present-timed recording requires a
different service clock and was not substituted. The passive tap already joins
playing DirectSound loops; raw `--audio-out` is a separate WinMM writer.

This distinct stage would write no full snapshots or WARP files. Source inspection
of `lib/cli-recorder.js` establishes that fixed-interval frames stream to ffmpeg,
without the present-mode PNG spool. Finalization temporarily holds encoded video,
the 44,100 Hz stereo s16 mixed WAV and the muxed result together. The WAV alone
costs 176,400 bytes per output second plus its header; the raw WinMM sink retains
its original 33,554,432-byte cap. A future admission must budget those simultaneous
outputs, bounded logs and overhead independently. The earlier boot/two-snapshot
256 MiB envelope is neither reused nor waived here. Compatibility failed first,
so no complete peak-storage admission or check-and-spawn branch was reached.
The owner 8,000,000,000-byte live floor remains required for any actual run.

There were **zero guest spawns, zero load attempts and zero endpoint contacts**.
No emulator locks, native game scopes, recordings, new snapshots, WARP files,
workers, benchmark boxes or deployment were created. Box ID/state/expiry/stop
receipt are all null. No normal process/guestExit0/EOF/fsync/cleanup proof for a
game process is claimed. Sound, visible normal Quit, full capture/preSTEP/record/
END/exact replay, participating DD and the fixed-work entry remain unrun here;
there is no physical FPS, speaker, quiet CPU or release claim.
