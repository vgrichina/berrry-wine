# Heroes III startup log writer, offline repair (2026-12-05)

Run: `scratch/runs/heroes3-startup-writes-20261205T1142/`.
Windows 98 emulator compatibility investigation; no game, guest input,
emulator slot, worker, benchmark, snapshot or box was started.

The 1129 startup stopped after ACK batch 600 with 100 pending. Its retained
stdout is 2,746 bytes. The 1140 preparation peaked at 372,736 allocated bytes;
its duplicate ACK filter saves 639 bytes on that stdout. The historical global
129,581,056-byte free-space recovery remains **UNATTRIBUTED**. Neither log
savings nor global filesystem metadata establishes an owned large allocation.

## Concrete writer and defect

The 1140 `controller.cjs` pipes child stdout through `stdout-log.cjs` to a
`fs.createWriteStream`, and stderr to another stream. Its `cap.cjs` checks
current file sizes in a wrapper around `stream.write`. Buffered bytes already
accepted by a stream are absent from that total, and `stream.end(chunk)` is
not wrapped. `check.cjs` evaluates the actual old cap with mocked filesystem
and stream objects: two 7MB writes followed by a 7MB final chunk are accepted
against its 13MB cap. This uses byte-length objects, not large disk payloads.
It proves the cap defect, not that the historical startup hit it.

The run-local `startup-writes.cjs` replaces those streams with immediate byte
appends: 512KiB combined stdout/stderr and a separate 256KiB command/ACK journal.
It checks before opening/appending, counts short writes, latches errors, syncs
commands before sending and ACKs before advancing the acknowledged batch, and
never decodes/re-encodes stdout. Successful replies remain in the raw log;
this intentionally gives up the 639-byte dedupe saving. On failure it stops
command admission, closes stdin and signals the owned child once. Pipes drain
before descriptors close and a bounded 4KiB terminal receipt is synced.
Normal writes check the live whole-batch reservation plus the 6GB floor.
Terminal closure uses the reserved allowance while still enforcing the 6GB
floor; an unavailable closure write is explicitly reported as `terminalError`.
Finite process-tree termination remains the existing native supervisor's job.

`prepare-controller.cjs` reconstructs an owned controller from exact 1140
anchors, replacing the log writers, command/ACK appends and terminal/error
closure. The generated `controller.cjs` was syntax-checked only. It is an
offline integration artifact: before any future eligible launch, the owner
must refresh that scope's cap, manifests and recovery pins. This task does not
authorize launching it or reuse the earlier failed process endpoints.

## Other paths traced

- `test/control-session.js` accumulates child output and partial lines in JS
  strings; this is memory retention, not a demonstrated disk writer.
- `test/run.js` delegates guest writes to `VirtualFS.writeFile` in
  `lib/filesystem.js`, which grows in-memory byte arrays/provider state.
- `test/run.js` gates final VFS export on `SAVE_VFS`, overlay flush on
  `vfsOverlay`, and registry/save export on their respective output options.
  The retained controller args contain none of those export/overlay options.
- The CreateProcess disk transport can create `wa-child-*` under the OS temp
  directory and call `saveVfsToHost`. No retained 1129 startup evidence proves
  that branch executed. Its size/ownership remains unknown; the run-local log
  repair does not bound that conditional external staging path.
- The slot/native wrappers inherit stdio and write their own small receipts;
  they do not prove another full stdout copy. Preparation helpers write small
  manifests and diffs; 1140 already measured that preparation separately.

## Focused validation and limits

`node scratch/runs/heroes3-startup-writes-20261205T1142/check.cjs` passes ten
focused mock checks: actual old-cap bypass, recorded startup replay with chunk
widths 1/7/4096, UTF8/partial lines and errors, exact aggregate boundary,
`end(chunk)` overflow, sticky failure and closure reserve, short write/EIO,
pre-open disk failure, pipe-error closure, command failure before send, ACK
fsync failure with unchanged batch, durable successful ACK, and source-drift
fail-fast. It extracts the actual repaired `send` function for command tests.
Mock terminal failure is recorded after closure, without contacting any game.

Only this note is published. Executable repair, generated controller, source
hashes/diffs and mock evidence stay in the ignored run. No tracked code changed,
so a locked production build was not required. No runtime or large-allocation
fix is claimed; another launch's disk eligibility remains unproven. Qualified
044349 save, repaired 0408 module, ALL OPEN inputs, SQLite and rejected actions
were left untouched. All box fields are null.
