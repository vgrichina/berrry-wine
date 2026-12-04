# Queued waveOutUnprepareHeader (2026-12-04)

This Windows 98 emulator WinMM compatibility task repairs one prepared-buffer
lifetime defect. No game binaries, physical audio, Wine reference, or Windows
VM oracle were used.

Microsoft documents `WAVERR_STILLPLAYING` when the supplied data block remains
queued, and requires waiting for driver completion before unpreparing:
[waveOutUnprepareHeader](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutunprepareheader).
The numeric multimedia error is 33. Reset returns pending buffers as DONE:
[waveOutReset](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutreset).
The current documentation lists Windows 2000 as its minimum supported client;
this task does not claim a separately observed Windows 98 reference run.

## Inspection and reproduction

Inspected the existing reset/completion, invalid-lifecycle, host audio,
callback-function, header-pipeline and header-flags fixtures and the complete
prepare/write/unprepare/reset handlers plus host submission/reset cleanup.
`test-waveout-reset-completion.js` already checks two queued headers, reset,
reuse, late completions and eventual unprepare, but does not unprepare while
queued. No equivalent real queued-unprepare lifecycle was found.

`test-wave-header-flags-mapping.cjs` is a broad transport fixture. Its comment
explicitly preserves the old permissive unprepare policy; synthetic vectors
with INQUEUE expect unconditional success and mutation. Those expectations
conflict with this corrected contract. That fixture was inspected, not run or
edited; reconciling its old policy assertions is outside the two owned test/doc
paths. It must not be reported passing against this patch.

New finite fixture: `node test/test-waveout-queued-unprepare-1315.js`. It loads
an authored PE and resolves public WinMM thunks, prepares and writes one
eight-byte mono PCM buffer, and freezes the simulated audio clock. It replaces
completion timers with an inert map; elapsed real time cannot complete audio.

Before patch: unprepare returned 0, flags changed from PREPARED|INQUEUE (18)
to DONE (1), and the full guarded header changed. Cleanup still reset and
closed the stream. Evidence: `before.log`.

The only production edit is an early WHDR_INQUEUE guard inside
`src/09a3-handlers-audio.wat::$handle_waveOutUnprepareHeader`: return 33 and
pop the normal three-argument stdcall frame without writing guest memory or
calling host playback functions. Existing nonqueued behavior remains.
Guest-aware `$gl32` reads the flag field; no cached physical pointer or new
resource is introduced.

## Validation and limitations

Evidence: `scratch/runs/20261204-refill-1315-waveout-queued-unprepare/`.

- `final-focused-retry.log`: PASS, 14 public x86 calls. Return 33; all 64
  guarded header bytes, PCM/guards, format and handle-output guards preserved;
  same decoded chunks, source/buffer, queued submission and timer entries;
  no premature WOM_DONE. Reset changes only dwFlags to 3, posts exactly one
  WOM_DONE for that header, stops the source, releases stream chunks and
  removes timers/submission. Unprepare then succeeds and changes only flags
  to 1; close removes the voice. Each call checks finite execution, EIP,
  stdcall cleanup, unchanged stack frame and callee-saved registers.
- `reset-completion.log`: PASS, existing 21-public-call reset/reuse/late
  completion test, two buffers.
- `invalid-lifecycle.log`: PASS, existing invalid close/reset preservation.
- `after.log`: initial fixed implementation reached correct return/header,
  then failed an authored harness assumption that a stopped source's buffer
  property becomes null. Corrected to check actual retained-resource cleanup:
  voice streamChunks becomes empty, sources/timers/submission are removed.
- `final-focused.log`: compilation aborted because shared inputs changed
  during compilation; no runtime pass is claimed for that attempt. The fresh
  ordinary run in `final-focused-retry.log` passed.
- `build.log`: full locked build compiled but exited 1 on source-read budget
  50.474 versus allowed 50.457. `build-repeat.log`: exited 1 on a foreign
  active Win16 pump callback-census hash change; compilation cancelled.
- `build-final.log`: PASS, `flock /tmp/wine-build.lock bash tools/build.sh`,
  after the owning worker updated its callback review. Source-read budget
  47.935; no budget, census or foreign source edits made by this worker.

Production file already contained foreign mmio, palette and MIDI changes.
Those and the MCI alias worker's disjoint host function remain untouched.
The mixed audio source and its dependent new fixture stay uncommitted as
requested; only this independent investigation note is published. Recover the fix from
`own-production.patch` (seven added lines), not by committing the whole file.
Relevant binary Git diffs and owned new-file patches accompany the evidence.
No copied module/source tree/media was retained. The post-run source closure
identity is recorded, but is not claimed as an independently retained executed
module hash. No broad matrix, browser, physical sound, performance or game
acceptance was run. No Boat box was created (ID/state/expiry/stop receipt null).

## Released repair completion (17:57 task)

The earlier uncommitted status above is historical. This completion adopts
the exact seven added handler lines and the existing dependent fixture without
changing either. The actual handler lives in `src/09a3-handlers-audio.wat`,
not a `09a3-handlers-multimedia.wat` file. No later successor had published
this repair when ownership was taken. Only this handler hunk, the fixture and
this completion note are included in the repair commit; unrelated audio WIP,
host audio range functions and foreign staged entries are preserved.

Evidence: `scratch/runs/20261204-refill-1757-waveout-unprepare-repair/`.

- `build.log`: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
  passed. The compiler-input receipt matched all 152 current inputs at capture.
- `focused.log` and `focused-compat.log`: the unchanged fixture passed against
  the canonical and compatibility build modules, 14 public calls each. Literal
  return 33 and flags 18, the entire guarded header and retained queue/resources
  remain unchanged. Reset yields flags 3 and one completion; completed-header
  unprepare succeeds with flags 1. Guard bytes and callee ABI checks remain.
- `reset-completion.log`: the adjacent existing reset/requeue and stale-timer
  test passed, 21 public calls and two reused buffers.
- `isolated.log`: the same unchanged focused fixture passed, 14 calls, against
  the initial Git HEAD WAT with only this handler replaced in memory. This
  establishes that the hunk needs no other uncommitted WAT change. Host
  JavaScript still came from the mixed checkout; this is not whole-tree isolation.
- `invalid-lifecycle.log`: an additional adjacent check was stopped during
  compilation by the independent disk guard at 5,989,240,832 free bytes.
  Its scope closed without tracked leaks; no runtime pass is claimed and it
  was not retried. Free space recovered above 6 GB before the isolated check.
  The shared-box floor breach is retained rather than described as continuous
  compliance. No foreign files were cleaned up.

The earlier broad header-flags fixture's conflicting policy remains untouched
and is not reported passing. No failed assertion was retried or weakened.
Exact Git diffs, the new-fixture patch, loaded module hashes and process
receipts are retained; there are no source, module or media copies. No Wine,
Windows VM, browser, physical sound, game, performance or Boat run was made.
