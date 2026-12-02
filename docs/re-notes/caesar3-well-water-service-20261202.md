# Caesar III Well water-service route, 2026-12-02

**The Well was built, but water service at adjacent housing remains unproven.**
The one native-supervised original route stopped on its disk guard before the
visible Water overlay item could be selected. This is a bounded resource stop,
not evidence of an emulator defect. Evidence:
`scratch/runs/20261202-caesar3-well-water-service/`.

The single admission at 18:42:42.101 UTC measured 1,510,395,904 bytes free
against 1,506,708,576 required: owner floor 1,500,000,000, measured workspace
6,528,576 and retained-evidence reserve 180,000. Workspace included current
facts/metadata replacements rounded to allocation blocks, 1 MB slack and a
1,985,536-byte bound for one temporary 800x600 PNG. Existing modules were
excluded only after maintained compiler/source provenance passed, because the
compiler skips byte-identical writes. No module, facts or media was copied.

Elasto's and LF2's previously reserved finite scopes preceded this task's
exclusive `wine-build.lock` scope. LF2 released the lock before its later board
notification. The fresh full build passed under the held lock, followed by
maintained `verifyBuildProvenance` for 152 compiler inputs. The tested module
was SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Build/runtime tool pins, the module, and all 114 original media size/SHA-256
checks remained unchanged. Git identity, relevant binary working diff and
untracked runtime-source patches identify the shared dirty checkout.

The maintained controller lifecycle test passed. The game used the proven
original-boot command, `WA_SKIP_EXE_COMPAT_PATCHES=1`, default **The new
governor**, cooperative execution, 800x600, batch size 50000 and 200 guest
milliseconds per batch. No snapshot was loaded or qualified. All input was
ordinary emulated guest mouse/key input for Windows 98 game compatibility;
no real-user input was captured.

Separate left-button slices followed the prior title/new-game/briefing/city
route and placed housing at (400,480) and (420,470). **Escape opened the
original Quit dialog, “Leave the Roman Empire?”; it did not cancel construction.**
The remaining first packet's water clicks did not select a Well while that
modal was open. The next packet clicked the visible **No** button (435,337),
then water (630,350), Well (440,442), and moved to (360,475). The personally
inspected current preview showed a green Well structure. A separate click
built it: treasury 1980 became 1975. Population 10 and nearby tents do not prove
a water-caused housing response.

Clicking **Overlays** (660,38) opened the original menu with **Normal** and
**Water** visible. The final acknowledgment is its PNG at batch 5630. The
construction/service transition and an operating Well or housing-needs panel
were not demonstrated. No failed right-click sequence was repeated, and no
raw messages, guest memory/save edits or speculative emulator changes were used.

The native game scope ran 90.025 seconds, below its 240-second deadline. At
18:44:43.147 UTC its integrated 100 ms disk sampler observed **1,499,914,240
bytes**, below both the 1,500,180,000-byte guard and the owner's hard floor
(85,760 bytes below the latter). The guard immediately terminated the scope.
The fresh build's sampled minimum had been 1,509,937,152. These are scoped
samples; the admission reserve did not prevent the later shared-space drop.
No assertion that the hard floor was continuously maintained is made.

The supervisor recorded SIGTERM and `leaked:false`; the CLI's separate close
event recorded exit 0 and both output EOFs. This was guard shutdown, not an
explicit quit acknowledgment or a successful game scope. All four tracked
game PIDs were absent, releasing the task's slot-1 lock; the controller closed
and the build lock released. The planned fourth packet was refused locally
because the scope had already closed: it was never written or sent. No stale
endpoint was contacted, and no resource retry, disk polling or second game
followed. The board watcher was joined.

Three small PNGs were personally reviewed: the Quit dialog, green Well preview,
and a clearly separated contact sheet of the final treasury/date, Normal/Water
menu entries and placed Well with nearby housing. `capture-crops.json` records
the source rectangles and destinations. Temporary full captures were removed;
retained PNG compression is lossless. Exact request/reply batches, native
receipts, closure checks and current identities remain in the run, with
`result.json` published last and retained evidence capped at 180 KB.

The existing genuine perf-suite entry is preserved. No performance or promotion
claim, new snapshot/WARP, browser, download, Boat box, benchmark timing, helper
worker, deployment or rejected action occurred. Box ID/state/expiry/create/
delete/stop receipt are all null. Only this note is committed.
