# Cave Story: earned save loaded, First Cave reached, driver disk stop

The current-module original imported the genuine earned save, passed ordinary
Load confirmation in Start Point, and reached First Cave with three HP and
advancing audio. The Ops disk guard then stopped its local driver. Polar Star,
enemy damage, ordinary Quit, final retirement censuses, actual client finish
and normal whole completion remain unproved. P1 stays open.

This is Windows 98 emulator compatibility and ordinary emulated-input work.
No save or guest-state patch, protected script decoding, Wine reference run or
route-guard relaxation was used.

## Tested material and observed progress

- App: `cave_story_en`; tested source `dc1835b71`.
- Tail module: `80c8ef8a08d1bdffdf73a614c4d7778d4d8be790ed654cee52401a74efb06a17`.
  The existing P0 release and its 167 compiler inputs remained current; the
  intervening Ops polling fix passed normal locked Node 24 FULL.
- Imported Profile: 1,540 bytes,
  `9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c`.
  `ordinary-profile-binding.json` and `ordinary-load-verified.json` retain its
  import/readback and ordinary Load proof. This was an imported earned
  checkpoint (`freshNew:false`), not a newly created save.
- The retained ordinary-load screenshot shows Start Point. Reply 017 then
  records First Cave stage 12, HP 3, weapon 0, position
  `525.92578125 / 208`, dry support, zero velocity and no pending input.
  Audio was running; earlier bound observations show its time advancing.
- The selected First Cave entry screenshot visibly shows the player, three
  HP and an empty weapon indicator. It is an entry capture, not evidence of
  the later Gunsmith or combat goals.

The last complete observation predates the driver stop. Later inspection of
that retained file does not establish a fresh live observation. Command 018
was prepared locally; its completion is not inferred from that intent.

## Exact interruption and cleanup

The original started once at `2026-12-30T19:32:30.017Z`, saved handle 15377,
within its fixed admission window. At `19:39:21.478Z`, disk guard PID 4096506
measured **5,976,559,616 bytes free**, below the unchanged 6,000,000,000-byte
floor, and sent SIGTERM to launcher 4180008. Linux signal audit identifies
that sender; the model exited by SIGTERM and its final text is empty. The
fsynced event gzip remains explicitly incomplete.

This identifies the guard action, not the writer responsible for the transient
disk-space dip. No emulator defect or guest crash is established by it.

ROOT used a separate cleanup authority after both local actors were absent.
It verified the assigned boot, manifest and recorded remote owner identity,
sent SIGTERM only to that owner, and retained its failed transport joins.
Native supervision reports exit 1, incoming supervisor SIGTERM and
`leaked:false`; this is forced cleanup, not ordinary game completion.

Before archiving, ROOT returned 114 files / 10,828,926 bytes, including two
selected named screenshots, plus the exact cancellation note. Every returned
file passed SHA/readback verification; all eight gzip logs validated. Other
PNG names, sizes and hashes are retained without a frame bundle. Independent
postflight proved 28 recorded PIDs absent, all seven locks simultaneously free,
771 pins unchanged and the temporary workspace absent.

Owned box `bx_y8yuagp3` was archived nonforced by
`stop_76a144dde5449c81`, completed `19:58:58.321Z`, with snapshot verification
at `19:58:58.258Z`. Its fixed expiry was `21:21:23.817Z`; no delete or runtime
extension was required.

## Evidence and recovery

Author/run: `scratch/runs/P1-cave-prepared-host-load-20261230T1920/`.
ROOT closeout: `scratch/runs/P1-cave-prepared-host-root-20261230T1920/`.
The latter contains `ROOT-original-files/receipt.json`, returned files,
`original-return-validation.json`, `original-physical-proof.json`, signal and
disk-guard attribution, cancellation receipt and final archive metadata.
The launcher result and empty final remain in the corresponding
`scratch/usage-watch/` output directory.

Recover the caller from the retained derivation and qualified predecessor
described in [the preparation report](cave-load-after-ops-20261230.md), against
the recorded Git source and exact local asset/save hashes. The prepared host
was a fresh box with a distinct boot, forked from ROOT's archived clean host;
its predecessor namespace, grants and endpoints were not reused. Keep the
existing Chrome-only 20-second query bound and corrected postflight metadata.

Before another original, address the Ops disk headroom or identify its
avoidable write burst. Use a fresh worker, run, namespace and authority;
preserve the six-GB guard and unchanged movement restrictions. Do not retry
this original or contact its old renderer endpoint.

## P2 metadata investigation: snapshot staging burst

Run `scratch/runs/P2-cave-disk-burst-20261230T2010/` observed a substantial
platform writer without opening transcripts, databases or snapshot payloads.
The exact historical 19:39 writer remains unproved: the guard retained its
signal event, not contemporaneous writer identities or allocation deltas.

Three finite sample series (13 at five-second intervals, 91 at one-second
intervals, then 61 privileged metadata samples at one-second intervals) caught
the following mechanism. Unprivileged process I/O omitted root-owned writers;
the last series included them, reading only process identity/I/O counters,
descriptor paths/access flags and file allocation/mtime metadata.

- At `20:13:12.842Z`, `ascii-capture` PID 36746, start token `248763123`,
  wrote `engine/chunk-*` files beneath
  `/var/lib/ascii-snapshot-staging/inc-snapshot-primary-e235bdbb/`.
  Its `write_bytes` rose from 81,342,464 to at least 1,195,057,152 before exit.
- `tar` PID 36842, start token `248763130`, used that same staging directory
  and held the changing coordinator rollout open for reading. That file was
  approximately 3.85 GB; this establishes a source path without reading it.
- Free space fell from 6,488,164,352 bytes at `20:13:08.717Z` to
  6,040,551,424 at `20:13:21.144Z`, then recovered to 6,482,247,680 by
  `20:13:57.288Z`. Open chunk sizes, allocation and writer counters changed
  through the dip. The earlier unprivileged series also caught a recovered
  348,696,576-byte dip, but could not attribute its root-owned writer.
- The 10.6-GB `thread_history_1.sqlite` file's size, allocated bytes and mtime
  remained unchanged throughout the privileged series. Its size does not
  explain this observed dip. This does not exclude it from historical captures.

This is direct evidence of a current snapshot-staging burst and a plausible
mechanism for the earlier guard crossing, not proof that this exact process
caused the 19:39 cancellation. Repository writer review covered watchdog
rollout gzip/state/pruning, analytics cache publication and launcher streaming
gzip. None established a repository defect responsible for the observed
platform chunk writes. The capture executable is installed at
`/opt/ascii-agent/ascii-capture`; its implementation is outside this checkout.
No executable fix was invented, no build/game was launched, and no guard,
snapshot exclusion, service, database or stored asset was changed.

Before another original, the concrete prerequisite is platform-owner access to
the capture implementation and its 19:39 process/allocation metadata, followed
by a reviewed bound on local snapshot spool allocation/backpressure that fits
above the unchanged six-GB floor while preserving snapshot recovery. The
observed approximately 448-MB transient is a lower bound, not a safe budget.
Do not treat idle free space or this completed investigation as admission for
another original. No box was created by P2.

The investigation worker itself was interrupted at `20:15:22.074Z` by the
unchanged disk guard at 5,988,200,448 free bytes. The launcher signal audit
identifies guard PID 4096506; its event gzip is fsynced but incomplete and its
final message is empty. ROOT retained the metadata and completed this report
after verifying both worker and launcher absent. The sampling ended before
that second crossing, so it does not identify that crossing's exact writer.
No failed worker or runtime was restarted.

## Installed capture options and headroom constraint

ROOT inspected only the installed executable's `--help` interface in
`scratch/runs/P2-cave-capture-options-root-20261230T2035/`; the command exited zero
without capture inputs, credentials or a capture launch. The help documents
a **2 GB staging budget**, explaining that a chunk holds a staging permit
until its upload completes. It describes `--max-upload-width` as the upload
thread ceiling (default 64), `--chunk-size-bytes` as the target frame/chunk
size, and `--max-chunks` as a presign chunk-index bound. None is documented
as an independently configurable local spool-byte ceiling. Changing upload
width is therefore not a demonstrated remedy for local staging pressure.

This sharpens the platform-owner request: idle free space near 6.5 GB leaves
only about 0.5 GB above the unchanged six-GB guard, while the tool documents
a materially larger staging allowance. Covering that documented allowance
alone calls for roughly 8 GB free before other local writes and an operating
margin. This is a planning requirement, not proof of the implementation's
maximum disk usage or approval to launch at that threshold. A supported
lower spool bound or sustained additional headroom is still needed. No
platform configuration, snapshot behavior, service, database, asset or guard
was changed, and no new game or worker was launched.
