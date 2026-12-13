# Warcraft III atomic command inbox and river progression, 13 December 2026 (5052)

The command sender now closes a complete unique temporary file in the same
inbox directory, then renames it to its immutable numeric `.json` name.
The live receiver admits only numeric final names. The shared utility's
existing hard-link callers retain their behavior; the new rename API reserves
each final name so competing cooperating publishers cannot overwrite it.

`tools/warcraft-command-inbox.cjs` exports the sender and receiver used by the
actual run. IDs, numeric ordering, replies and finite deadlines are retained.
Accepted commands are journaled before dispatch. A restart skips completed
commands and refuses an accepted command without a reply, preventing blind
replay. Cancellation never implies that an accepted action was undone.
Malformed published JSON records the exact failed read and terminates the
receiver; it is not retried. Ordinary quit can close the scope before its
final reply is delivered.

`test/test-warcraft-command-inbox.js` runs the actual exported sender and
receiver in separate subprocesses on a real filesystem. Its old-publication
control substitutes the original direct-final-path write at the publisher
dependency. An intentionally split write reproduces a partial JSON read,
zero accepted actions and no reply, followed by a valid completed file.
The rename case polls during split temporary writes, ignores them, then
accepts exactly once after publication. Ordering, duplicate rejection,
restart refusal, cancellation, deadlines, invalid completed JSON, sticky
failure and quit replies also pass. Existing atomic-publication/operator
tests, LoadPE caller gate and the Node24 locked full build pass.

Evidence: `scratch/runs/warcraft3-atomic-inbox-river-progress-20261213T5052/`.
Helper publication: `fcb8a7869931990f142d6e93c057b2d827395db5`.
Runtime progress and closure are recorded in this run's final evidence.

## The one original: river progress verified, save/export and banners unfinished

Launch Git `fcb8a7869` uses the published canonical module
`3208228630ffff675aa7d2183912255fef231b5d61b793a9b9eee8fa0e2b8de9`.
All160source inputs/compiler fingerprints,393served code responses,12original
media pins and the registry match. Initial admission rejected a shared build
containing another worker's unpublished WAT. The retained published5044 module
was verified against launch HEAD instead; a stale facts filename in the second
prepare attempt was corrected before launch. Neither attempt started a guest.

The exact5024 three-file camp export is copied unchanged, host-reread hashed,
and imported with in-page hashes into a fresh private VFS. Ordinary Load Saved
Game lists `camp5024`, Chapter One: Chasing Visions, and restores Thrall Level2,
550/550HP330/330mana and the three grunts. Saved group1 recalls all four.
The1,949,008byte input save retains SHA-256
`1a978f9ae190d11758ba609e5022c284d29cc7df2ee0f746668bb4e991736611`;
profile files remain309and102bytes with their retained5024 hashes.

Ordinary group orders follow the current revealed road and cross the river by
the waterfalls. Balanced150ms F1 presses with100ms gaps recenter the camera.
The murlocs engage, briefly reducing Thrall to531HP, then die to automatic
group combat. All four survive and Thrall recovers to550HP330mana. The message
log advances to treasure pickup. Thrall right-clicks the visible chest; its
disappearance, the first inventory slot, Potion of Mana tooltip (restores150)
and narrator confirm pickup. The potion is retained, no spell is cast.

Early ordinary `river5052` Save command067 is accepted once at12:04:23.643UTC,
about528.5seconds before the primary deadline. It stays visibly Saving through
319samples and the finite guard. A2,067,238byte entry is metadata only:
**no completed new export or restore is claimed**. The sender's120second
deadline fails separately and is retained in `sender-timeout.json`; the
already accepted receiver sequence continues under its original finite guard,
without replay or new commands. All67commands are valid and accepted once,
66replies exist, and only the failing Save lacks a reply. There are no malformed
read records or remaining publication temporaries. No stale endpoint is used.

No movement upriver beyond the known waterfall, later banners, later encounter,
Prophet or mission completion follows. No emulator cause or fix is established.
The new visible Saving failure does not resolve historical5004's UNKNOWN cause.
The5024 input remains intact and restore-verified; there is no4940fallback,
camp rerun, stall-only original or second original.

Primary11:53:12.172–12:13:12.172UTC plus40seconds cleanup stays unchanged.
The helper stops at12:12:47UTC; native1/nullsignal/no termination cause records
the Save guard. Ordinary Stop acknowledges runtime/render retirement, render
finish, null memory/instance and closed audio, with no forced retirement or pin.
All28sampled runtime PIDs and all34recorded owned PIDs are absent; browser
profile is removed, server closes, and the finite board watcher consumes Stop.
Minimum sampled free home is7,273,517,056bytes. Process discovery is sampled;
live audio quality and CI are unverified.

Normal defaults/privateVFS/Worker512MiB/expandedcache/SwiftShader/audio/clock/
CPU/backend/defaultViewport:null remain. Diagnostics are off. No asset config
patch, host snapshot, WARP, performance run, Boat box, hidden map, private unit
array, save decoding/editing or guest state write occurs. Box ID/state/expiry/
create/delete/stop receipt are all null. All frozen actions, including4840,
entire4896, exact5008temporary removal and the later5056rejected removal, remain
untouched. Full task progression is unfinished despite the published inbox fix.
