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
