# LF2 original stock profile on current published main

Evidence: `scratch/runs/P1-lf2-original-stock-20261220/`.
This task tests the existing registered app and preparation path. Guest input
and read-only observations are Windows 98 emulator compatibility engineering.
Stock local compatibility grants no redistribution or deployment rights.

## Identity and isolated loading

The installed game is 3,829,760 bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The authentic installer index is 3,445 bytes, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
Both are verified before use. The historical `f3432a45…` hash identifies
Node 24.18.1, not a different game executable.

The index contains 24 type-0 character definitions (including Template),
all stock object dependencies and 11 background entries. Every referenced
path is present in the existing installed manifest under Windows
case-insensitive lookup: `louisEX.dat` maps to the installed lowercase name.
The initial host case-sensitive existence check failed on that spelling;
this was a preparation-check error, not a missing guest file or runtime failure.

The first scope uses the ordinary existing `little_fighter_2` registration,
manifest and file loader. Its attempted isolated single-URL substitution was
bypassed by the maintained eager `__bundle` loader. A direct VFS check proves
the mounted index was still the reduced 536-byte file. This is a run-local
overlay error, not a stock emulator failure, and the scope is excluded. It
was stopped through its owned native supervisor (SIGKILL/137 after SIGTERM;
no tracked leaks), with the profile removed afterward. No stale endpoint is
contacted. A separately authorized fresh CLI scope instead uses the maintained
`--vfs-mount` facility and checks the stock bytes before the first guest batch.
During these initial scopes no installed asset is rewritten. The old 536-byte
index inode, size, hash and link count are recorded in `identity.json`.
The server closing removes the run-only substitution.

Published source is read through the maintained Git reader. The retained
`03de806d…` module's 163 compiler inputs match the pinned published source.
Foreign tracked WIP is excluded; the reader's focused regression passes.
All 518 installed media entries are verified before execution. No new app,
asset import, allocator change, HRESULT masking, guest patch or renderer
optimization is part of this initial scope. No remote box or worker is used.

## Current outcome

The fresh CLI scope verifies the exact stock VFS hash before its first guest
batch, loads the mode and character-selection screens, then runs ordinary
John versus two CPU fighters, Firen and Rudolf, in the stock ice-and-volcano
arena. These characters/background extend beyond the reduced profile.
The API trace records 260 CreateSurface results, all HRESULT zero. Movement
and attack inputs, pursuit, knockdowns, health loss and dropped objects are
visible. No player-inflicted damage total or victory is established.

Ordinary ESC produces actual guest ExitProcess code 0, child code 0/signal
null, and both stdout/stderr EOFs. The driver incorrectly expects a final
step ACK after process exit, so driver/native/wrapper code 1 is retained;
there are no tracked leaks. This is a harness failure alongside a demonstrated
normal guest exit, not a fully passing native scope. The CLI DirectSound
audio-out capture contains zero PCM bytes; this CLI scope provides no audio proof.

A separately authorized fresh browser scope uses the existing production
file-bundle writer's resolver to select the original index, while preserving
the same manifest and all other original paths. This corrects the run-local
substitution error without a transport change. The fresh browser verifies the actual VFS index as 3,445 bytes with the exact
stock hash, loads stock selection and runs John against CPU Davis and Freeze
in Tai Hom Village. Movement, attacks and CPU combat are visible. Actual
WebAudio at 44,100 Hz is nonzero: peak 0.003209722228348255 and RMS
0.0011346162750639538. Ordinary Escape produces guest process exit 0,
stopped=true, memoryReleased=true and worker=false. Browser/native/wrapper
all exit 0. All 25 tracked native PIDs are absent and its profile is deleted.
The earlier excluded browser and CLI harness failures remain preserved.
No player-damage total, victory, crowded-scene sustained cadence, CPU or
physical-display gain, fixed-work performance or complete Tier A release is claimed.

## Local restoration and unpublished preparation changes

After the accepted stock browser scope, the owned installed index was restored
to authentic stock bytes by private COPYFILE_EXCL staging and atomic rename.
The previous inode had link count 1; its exact 536 bytes are retained privately
as reduced-data-before.txt. The replacement also has link count 1.
fixture-replacement.json records both identities; recovery.md specifies private
staging and rename to recover, never writing an existing inode. The executable
and all other 517 media entries remain unchanged. No different assets were imported.

Local changes to the existing candidate preparation remove REDUCED_DATA,
require the authentic stock hash, preserve original bytes using private atomic
copies, and check full-stock VFS loading, surface capacity and ordinary guest
ESC exit. The new test/test-little-fighter-2-preparation.js passes original-byte
preservation and hardlink replacement checks and is discovered in the unit tier.
Syntax, no-Python, scratch-dependency and source-reader focused checks pass.
The modified candidate acceptance script itself was not rerun after editing.

The full locked build was not started: an initial build handoff was missed after
a test-discovery assertion error, and the fresh bounded ALL3-lock queue timed
out unadmitted behind the preserved MDK/rootClaw/Cave queue. There is no build
pass. Both preparation source/test changes remain uncommitted WIP, as required;
only this evidence note is published. No emulator API/capacity defect was found.

final-audit.json verifies 7,691 published source entries, the 518-entry media
manifest with only the authorized index replacement, unchanged foreign tracked
WIP, accepted stock/audio/exit evidence and all native process identities absent.
Evidence lives only in the ignored run directory. Remote box ID, state, expiry
and stop receipt are all null. Stock compatibility grants no redistribution rights.
