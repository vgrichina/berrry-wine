# Dungeon Keeper original short-edge observation — 2026-12-03

**Stopped at the prelaunch disk reserve check; no game started.** Camera
direction, cursor movement and visible touching-floor eligibility remain UNKNOWN.
This was rendering and ordinary emulated Windows input compatibility work.

Initial preflight at 07:15:09Z found 6,088,871,936 bytes free and passed the
6,050,000,000-byte requirement: the owner's 6 GB floor plus a modest 50 MB
reserve (5 MB evidence cap and 45 MB margin). At 07:16:25Z the immediate
prelaunch check failed that same requirement after taking free weight-one
emulator slot1. The check did not persist its exact free-byte value. The
independent 100 ms game-scope supervisor sampled a minimum of 6,045,650,944
bytes; its enclosing scope sampled 6,043,553,792 bytes. These samples are
distinct from the unrecorded check value. Neither 6.02 GB supervisor guard
triggered. There was no retry, waiting for space, cleanup of foreign data,
build admission or game launch after this first missing resource.

Preflight verified all retained artifact pins in the route-preparation and
previous visible-floor results, their reference pins with current CLI drift
explicitly disclosed, all166 installed original files, installer and manifest,
and the registered640×480/batch200000/tick100/repaint1 configuration. The
canonical module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Its retained successful ordinary build receipt records exit0, no signal and
no leaks; the matching build log and preflight/module pins were verified.
Current source was **not rebuilt**. Foreign command-progress `test/run.js` and
new CLI helpers, host, keyboard fixtures, and recorder/scanner WIP stayed
read-only; exact Git, relevant binary diff, source pins and untracked runtime
source patches are retained. The module was compiled for export inspection,
never instantiated as a guest. No ABI need for a rebuild was established.

Original PE image base0x400000, data-section membership and retained absolute
operand bytes for0x761378/0x76137c were verified against authentic KEEPER95.EXE.
**No actual guest reads occurred.** Maintained control-session framing/ACK
deadline checks and CLI input source-only checks passed; these are synthetic
runtime-control checks, not a game observation.

The fresh owned controller was prepared to reproduce all164 boot requests,
379 through407 and446 through462, using predecessor commands1–4 and unchanged
gameplay thresholds. The known assertion288 failure (`bottomOrange262`,
required >3000) remains a retained failure, not a current measurement or PASS.
No command was sent. No current462 capture, gold4900/two connected placements,
upper red outline or heart-side Dungeon Heart blocker was observed. No465
left-edge confirmation or466 inward return/capture occurred. Landmark motion
right remains a hypothesis. Eligibility still requires visible contact with
claimed floor and a green outline; darkness, red outline, Dungeon Heart or
landmark movement alone does not establish it. No further route was designed.

Both finite native scopes returned exit1/no signal/`leaked:false`. The inner
runtime/cleanup bounds were500/515 seconds; outer530/545 seconds. Slot1's
holder closed0 and released its lock; recorded owned PIDs were checked absent
and the lock was probed free. There are zero command/ACK pairs; pairing is
vacuously balanced, not gameplay completion. Quit ACK, stdin finish, both CLI
EOFs and CLI close are not applicable because the CLI never spawned. Native
closure is independently recorded and does not stand in for those receipts.

Evidence: `scratch/runs/20261203-dungeon-keeper-original-short-edge-observation/`.
Only this note is published. No production edits, full build, original
controller/watcher execution, sealed-endpoint contact, extra guest input,
media/module/repo/snapshot copy, WARP, timing, Boat, download, guest write,
forced call, patch, workers, public deployment or rejected-action retry.
No box: ID/state/expiry/create/delete/stop receipt are all null. Evidence is
bounded below5 MB, artifacts are hashed and metadata written last. Final
sealing also observed shared free disk below6 GB after all owned native
scopes closed; that failed check did not retain its exact byte reading. No
resource polling, cleanup or space-recovery action followed. Ownership and
resources are released, then STOP.
