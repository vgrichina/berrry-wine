# MCI waveaudio close/reopen alias lifetime — 2026-12-04

Reproduced and repaired one Windows 98 emulator compatibility defect in
`lib/host-audio.js::_mciStringCommand`. Opening `Score1314` and then closing
`score1314` returned 262 (0x106), retaining device 1 and its alias. The existing
`mci_get_device_id` resolves that same alias case-insensitively. String command
resolution used an exact map key, preventing close from reaching the existing
resource retirement path. The repair adds case-insensitive alias lookup before
the existing numeric device fallback; it changes no map storage or audio helpers.

Inspected the current host alias/device maps, guest `mci_send_string` staging and
stdcall boundary, `handle_mciGetDeviceIDA`, and existing authored valid WAVE
fixtures in `test-mci-compound-element.js`, `test-mci-length-shared-output.js`,
and `test-mci-paused-seek-notify.js`. Existing alias tests close using the stored
spelling; no equivalent waveaudio close/reopen duration test was found.

The public contract is that [close](https://learn.microsoft.com/en-us/windows/win32/multimedia/close)
closes a device/file and its resources, returning zero on success, and accepts
the alias assigned at open. [Opening a device](https://learn.microsoft.com/en-us/windows/win32/multimedia/opening-a-device)
describes aliases as device identifiers; [MCI_OPEN](https://learn.microsoft.com/en-us/windows/win32/multimedia/mci-open)
documents case-insensitive device names. Matching the existing case-insensitive
`mciGetDeviceIDA` namespace is also a local consistency requirement. No Windows
VM or Wine reference run was used.

The new `test/test-mci-close-alias-reopen-1314.js` uses one in-memory VFS filename
and valid PCM8 mono WAVE at 8000 Hz. It opens 1000 frames (literal 125 ms), queries,
closes using different alias casing, and verifies both maps empty and alias lookup
zero. It then replaces the file record's bytes with 2000 frames (literal 250 ms),
reopens the same alias, verifies a distinct device object and ID with the old ID
absent, queries using uppercase spelling, and closes with mixed case. Both
lengths use exact four-character capacities including NUL. No playback, sleeps,
wall-clock oracle, real media, or fixture matrix is involved.

Validation in `scratch/runs/20261204-refill-1314-mci-close-alias-reopen/`:

- `before.log` and `repro.log`: public compiled x86 close fails with 262;
  reproduction explicitly records retained device/alias. Public fallback cleanup
  using the stored spelling succeeds. Each process exits 1 with no tracked leaks.
- `after.log` and `final.log`: PASS, 16 public x86 calls, exactly two length
  queries, device 1 -> 2, both maps empty after each close. Full 64-byte output,
  128-byte command/code allocations, 4096-byte stack, unrelated allocation,
  nonvolatile registers, stdcall ESP, zero guest spans, unchanged input media,
  public closes, DLL unloads, guest frees and VFS cleanup checked.
- `controls.log`: existing get-device-id, status-options (52 assertions), and
  compound-element suites PASS, including original valid WAVE parsing.
- First mandatory locked build fails at callback census because this repair
  changes the host-file hash. An anchored review records the synchronous lookup
  change, with no new callback/timer/promise. Final
  `flock /tmp/wine-build.lock bash tools/build.sh` PASS; `final.log` tests that
  rebuilt module, SHA-256
  `297eb842cf83889dbcb4ae50c8fab7c97d757cd384a1db1748106fdc59bacda8`.
- Global evidence checker output exceeded the finite 64 KiB capture limit
  (`ENOBUFS`, SIGTERM); no checker PASS is claimed. This task's local artifacts
  and finite-scope receipts were inspected directly.

The production file already contains foreign audio WIP. Reversing only this
task's lookup patch reproduces its exact pre-edit SHA-256
`2bea7dcd3faee6a3d445d4224125669b19b7890435fffb150d5e03f5c59c26c8`.
The source repair, dependent regression and anchored review remain uncommitted;
only this independent note is committed. Minimal owned and relevant working-tree
patches are retained in the run folder; no foreign audio changes are staged.

This verifies the stopped, valid-file alias lifetime route only. Playback,
asynchronous fetch completion, notification delivery, wide commands, duplicate
live aliases, close-all and hardware output are outside this task. No game,
browser, benchmark box, download or deployment was used. Box ID/state/expiry/
stop receipt are all null. All finite native scopes use the 6000000000-byte
disk guard; emulator scopes use one global slot and release it on exit.

## Completion attempt 1801, 2026-12-04 — publication still pending

Run `20261204-next-mci-alias-lifetime-1801` checked the latest successor first:
`e4aa8d243` published the waveform range repair, but the alias repair and its
dependent regression were still uncommitted after note `87fba2a11`. The existing
regression stays byte-identical; no new matrix or expected-value changes.

An in-memory projection of current Git HEAD plus only the alias-resolution
subbranch verifies the tracked host review anchor and passes original MIDI/WAV
controls. The public prebuilt canonical alias regression passes all 16 calls,
two literal125/250 queries, distinct device identity, full guards, ABI and cleanup.
Existing get-device-id, status-options, compound-element, MIDI/WAV cleanup and
callback-scheduling controls also pass. This attempt did not run the remaining
canonical/compat range or public compatibility checks, and transfers no earlier
build or runtime pass to those missing checks.

No fresh mandatory locked-build PASS was obtained. The first queued scope was
terminated by the 6 GB guard at5980790784 bytes. The next scope failed on another
owner's active D3D palette fragment (two surplus closing parentheses); that owner
corrected it. Fresh serial `WINE_BUILD_JOBS=1` locked scopes subsequently hit the
disk guard at5990166528 and5986885632 bytes before compilation. The last scope
passed callback census and region gates first. All receipts retain these failures;
no failed assertion was retried or weakened. The readiness watcher was stopped
and joined; its cancellation controller also terminated itself, touching no
foreign process. Shared free space remained unstable despite emulator drain.

`own-publication.patch` retains the exact HEAD-plus-alias source, unchanged
dependent fixture, this note and the required projected callback review. The
private index is evidence only; no shared-index staging, commit, pull or push.
The new review's working-tree identity companion preserves the existing mixed
audio review chain; the old1314 review and host-audio working bytes are unchanged.
Published range code and unrelated MIDI/DS3D/pausedseek WIP remain untouched.
Publication remains pending a fresh full locked build and remaining checks.
No Boat box was created: ID, state, expiry and stop receipt are null.

## Completion attempt 1832, 2026-12-04 — resource wait, unpublished

Run `20261204-refill-1832-mci-alias-lifetime` read the released1801 result and
exact publication/mixed patches first, then the published range1751 repair
`e4aa8d243`. No later alias functional repair was published at HEAD941a3678a.
The exact released alias-only host projection, unchanged original1314 fixture,
and projected callback review pass private-index application, reverse check,
diff check and tracked host-only review-chain verification. JavaScript syntax,
no-Python and test scratch-dependency checks pass. No source or assertion was
changed, no new matrix was authored, and no predecessor runtime/build pass is
transferred to this attempt. Published ranges and foreign audio WIP are preserved.

A bounded300-sample/300-second readiness wait observed free space from
5770895360 to6053007360 bytes, repeatedly below the hard6000000000-byte
floor and never reaching the6300000000-byte transient launch margin. No compiler,
mandatory build, emulator or guest assertion was launched; the prepared pipeline
would acquire the global compiler flock before the guarded body and run
`WINE_BUILD_JOBS=1 bash tools/build.sh`. There was no marginal build retry,
foreign cleanup or retry of any historical rejected action. Fresh full build,
canonical/compatibility alias and range checks, isolated runtime and adjacent
controls remain UNKNOWN/NOT RUN. No commit, pull or push was attempted.

The exact four-path publication patch and relevant mixed audio/review diffs are
retained in the run folder; the private index is evidence only and the shared
index was untouched. The global evidence checker exits1 with201 existing errors;
no global PASS is claimed. Readiness and board watcher are closed, ownership
released, locks/slots/workers zero. No source/module/media copies, Wine, Python,
browser, hardware or game run. Boat ID/state/expiry/stop receipt are all null.

## Complete alias + seek publication, 23:13 UTC

Run `20261204-next-2309-mci-complete-alias-seek` includes the released alias
resolution repair with the complete authorized seek feature. Exact HEAD
`7d8471913` plus only alias lookup, MCI_SEEK and stored-position fallback passes
the unchanged16call/2query125/250ms alias lifetime fixture on canonical and
compat modules after this task's own fresh locked build PASS. The original
seek47call/20query fixture, both clock/WebAudio host controls and original
range/paused/MIDI adjacent controls also pass (13 focused variants total).
Alias creation preserves its spelling; case-insensitive resolution reaches
the existing closure path, which removes all aliases of the retired device.
No alias maps, fixture expectations or callback ownership controls were changed.

The exact publication review pins only those synchronous MCI changes and
preserves pending invocation ownership; foreign audio WIP is excluded from
the private publication index. Full details, hashes, unchanged fixtures,
focused logs, admission75(no runtime started), successful finite native
receipts and source recovery patches are retained in the run. No worker,
Windows/Wine reference, browser/game boot or box was used; box ID/state/expiry/
stop receipt are null. This publication supersedes prior uncommitted status
for the alias repair and its original fixture.
