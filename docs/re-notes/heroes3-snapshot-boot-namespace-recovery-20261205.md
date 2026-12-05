# Heroes III S5346 boot namespace limitation (2026-12-05)

Normal S5346 recovery is unavailable through the current supported CLI
configuration with the installed boot files intact. No emulator code change
is justified by the snapshot contract. Use a fresh boot and the authentic
GM1 through the game's Load Game UI. That recovers the saved game, not S5346's
later in-memory Sea Chest reward. This task did not launch the original game.

This is Windows 98 emulator filesystem/snapshot compatibility engineering;
inspection explains the environment and APIs needed by the original game.
Evidence: `scratch/runs/heroes3-snapshot-boot-namespace-recovery-20261205T232613/`.

## What changed, and when

The system-data mount is longstanding. Commit `32427c31f` (2026-09-09,
20:56:50 -0700) added `stdole2.tlb` and CLI mounting for OLE Automation
dependencies, including InstallShield 11's `isprobe.tlb`. Commit `3faedee0d`
(2026-09-21) marked system data local-only for deployed-browser launches.
Commit `c529d99c1` (2026-11-24, 16:11:23 -0800) made the CLI skip absent
local-only files so fresh clones can boot. Present local files still mount.
These are not new December 5 game or MIDI changes.

This box's `stdole2.tlb` has birth/mtime 2026-12-02T01:54:10.759Z:
15,088 bytes, SHA-256
`db456130e4b131aff27a6a3179464a28c9452f06eb6f2081d2aea38128d31895`.
Those filesystem timestamps alone do not prove historical runtime visibility.

The recorded S5346 capture driver used `heroes3-runtime-entry.cjs`, with
recovered sources and a prepared input manifest. Its `authenticatedHost`
replaces `fs.existsSync` with membership in prepared sources, input pins and
directories. The capture's `prepared.json` omits this TLB. Thus the CLI's
optional mount test sees it as absent in that prepared environment. The
current-production attempt at 23:12 used an ordinary disk-visible loader
instead; it sees the installed file. The change is the launch environment's
file visibility, not evidence that the file was newly installed that evening.
`inspection.json` retains the driver/manifest/helper references and hashes.

After the authored fixture passed, read-only decoding of authentic S5346
confirmed VFS version 2, 77 saved files, and no `stdole2.tlb` in either
`files` or `gone`. The exact snapshot SHA-256 remains
`1cdacc269aad9409c7954a58ce313a8cf68603372c9cd8ae3ab37ce0e401823b`.
The full recorded execution fingerprint, including `--present-distinct`,
matches. An initial offline inspection assertion omitted that flag; the
retained failure log and corrected passing inspection distinguish the two.
No runtime was started by either inspection.

## Why admission must keep refusing

`docs/snapshot.md` specifies restore over the same boot, app, execution flags
and module. The VFS part saves a diff against the boot baseline. Commit
`0801ec11b` (2026-12-03) introduced version 2 eager-file byte identities and
read-only admission. A clean saved eager file requires the same size/hash;
missing files and extra boot paths refuse. Dirty saved bytes and explicit
saved deletions have their defined restore semantics. The session calls
admission before `beforeMemory`, Worker creation and memory/globals restore.
Matching execution flags alone do not establish matching boot files.

An extra path would otherwise change guest lookup and enumeration. Removing
it on restore, filtering mounts from snapshot metadata, overriding it with
an empty file, or reusing the historical prepared-input omission would not
reconstruct the namespace through a supported ordinary launch configuration.
The CLI has additive/override mounts (`--vfs-mount`, `--vfs-include`, streams,
ZIP/ISO/media mounts), but no documented or implemented system-data profile
or exclusion option. The missing-file branch is an installation condition,
not an option to hide a file that is installed. No metadata, media, snapshot
bytes, matching logic or guest state was changed.

The earlier refusal occurred before memory restoration, guest steps, input
or MIDI crossings. It supplies no diagnosis of the older scanner timeout.
Published `89506f2a9` live-MIDI helper and foreign audio/recorder/scanner/VFS
changes remain intact.

## Focused proof

`fixture.cjs` uses authored bytes, production `mountSystemDataFiles`,
`VirtualFS`, snapshot registry, codec and VFS part. Its saves stay in memory;
no WASNAP file or original executable is created. Both an unchanged old
namespace and an unchanged namespace containing the addition round-trip with
identical part digests. The extra TLB, changed same-length saved bytes,
missing saved file and changed saved system-file bytes all reject before an
earlier sentinel restore callback, preserving the target entries and digests.
All six non-hermetic refusal keys still refuse; the maintained
`test/test-snapshot-refusal-allowlist.js` also passes. Loaded fixture sources
are pinned directly; no unrelated active test inventory is used for admission.

These positive controls prove supported same-baseline restore, not a way to
restore S5346 with the current extra installed file. Consequently the
conditional numeric39/mouse prerequisite and the one allowed original
restore were not entered. There was no resend, stale endpoint contact or
second original. No build was required: maintained code and tests were not
edited. All 24 game files, module0408, GM1, S5346 and the old canonical
S5102..5202 recipe's six retained artifacts rehash successfully.

## Concrete fresh-boot recovery recipe

Keep the installed TLB and all 24 registered media files. Use the actual
current source dependency closure, including `lib/midi-service-write-set.js`;
do not apply the historical input-visibility wrapper. The pinned module is
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`.
The authentic 36,620-byte GM1 is
`1d294594804e3335e9be28b6c5993c5eafb0f1883d98a10a5ae57dee6ab92909`.
`fresh-boot-recipe.json` retains exact argument strings and all media pins.

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node --max-old-space-size=512 test/run.js \
  --app=heroes3_demo --screen=800x600 --max-batches=40000 --max-seconds=570 \
  --memory-mb=512 --batch-size=200000 --thread-slices=1 --tick-ms-per-batch=100 \
  --stuck-after=1000000 --quiet-api --quiet-blocks --no-close --no-build \
  --repaint-every=50 --dx-surfaces --present-distinct --control-stdin --frozen \
  --wasm=/home/user/wine-assembly/scratch/runs/heroes3-tls-fix-20261205T0408/candidate-final.wasm \
  '--vfs-mount=/home/user/wine-assembly/scratch/runs/heroes3-progress-20261205T044349/authentic-progress.gm1=c:\games\newgame.gm1'
```

This is a recipe, not an executed or newly qualified route. A future authorized
run must first pass the immutable-nonce consumed/dispatched numeric39 and
balanced mouse fixture. Launch under global weighted flock admission (one
slot at 512 MiB), 180-second admission and 600-second native supervision with
`NATIVE_SUPERVISE_SIGNAL_AUDIT`, and keep /home above 1.5 GB decimal. In the
ordinary controller every command allows at most five TOTAL steps. Inspect
the live intro/menu rather than assuming old batch numbers. At the menu,
Load Game is historically at (648,187), save row (216,134), LOAD (486,555);
confirm the actual dialog and `Dead and Buried` before using those positions.
Load the mounted GM1 normally, personally inspect the map, then act and quit
normally with native0/bothEOF. UNKNOWN closes that scope without retry.

The historical GM1 reload route is documented in
`heroes3-progress-20261205T044349.md`. It predates the later S5346 chest
pickup; this recipe does not promise that later reward survives. No WARP,
CPU measurement, new guest snapshot, media/module copy, external worker or
box was used here. Box ID/state/expiry/create/delete/stop receipt are null.
