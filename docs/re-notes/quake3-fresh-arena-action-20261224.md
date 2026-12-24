# Quake III fresh browser assignment: prelaunch disk refusal

Run: `scratch/runs/P3-quake3-fresh-arena-action-20261224/`.

The first worker resource check found **5,948,096,512 bytes** free on
`/home`, **51,903,488 bytes below** the required 6,000,000,000-byte floor.
Available RAM was 4,892,467,200 bytes. The sample occurred between the
06:46:42Z ownership entry and 06:47:11Z on 2026-12-24; the command did not
print its exact timestamp, which remains unknown. This was the first
resource refusal and permanently ended this assignment's runtime attempt.
There was no resource polling, unchanged retry, manual disk recovery or
floor change.

No browser, native supervisor, queue, runtime caller, HTTP endpoint or
original executable was launched. No runtime leases or temporary directory
were allocated. **Single Player entry, arena rendering, movement, relative
look, firing, enemy hit/frag/pickup consequences, progressing mixed audio,
pointer-lock release, balanced guest input, normal guest Quit and full client
finish are all UNKNOWN / NOT OBSERVED.** No performance claim follows.
Planned guest input and read-only original-state inspection served Windows 98
emulator compatibility, never real-user capture; neither occurred.

## Current published source and unchanged media

Initial pull succeeded, already up to date at published main
`d2d49986cd32e49bfded004bb882b825db1cab9d`. All **307 unique local pins**
were read and SHA-256 checked against the parent's 2026-12-24 current-byte
census: 303 manifest members, executable, manifest and two maintained
overlays. All hashes and recorded sizes match. `pak0.pk3` remains
46,853,694 bytes. The parent's four source-identity files also match current
published Git bytes. Detailed hashes are in `media-current.json`; the
parent's census was at `77f2d4246d16539d389a9a5752f2e84e95ac4de6`.
Historical per-file SHA equality before that census remains UNKNOWN.

The canonical module remains by reference at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Its bytes were checked but neither served nor executed. Current-HEAD
equivalence of the actual 188 compiler reads / 176 distinct paths / 165 WAT
facts and host imports was **not checked**: the disk refusal preceded runtime
preparation. This report does not qualify it as a current runtime. Foreign
WIP and the dirty physical module were not used or changed; exact foreign
diff and modified-file hashes are retained. No source tree copy, reader
bypass, media download/reconstruction/substitution, settings/save write,
native-installer claim or public deployment occurred.

## Closure and recovery

ROOT registered ACTIVE at 06:46:22.599Z, worker 1527102/start 192082185,
launcher 1527092/start 192082177, whole deadline 08:01:22.599Z. Guardian
1526580/start 192081463 was inspected read-only and left untouched; its
registered actual ROOT tool session is 64992 and expiry 09:46:15.516Z.
No workers or agents were spawned. No box was created: box ID, state, expiry
and stop receipt are all null.

The task-owned evidence helper passed Node 24.18.1 syntax checking with
`NODE_OPTIONS` unset, then validated all media and recorded closure. No
maintained code changed, so no build or runtime regression test is claimed.
Recovery uses Git, the owned documentation patch, `foreign-before.binary.patch`,
current media hashes, the referenced canonical module and `RECOVERY.md`.
The evidence helper only records a closed attempt; it cannot start a game.
All artifacts precede the final `result.json`.
