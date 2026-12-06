# Heroes III post-chest sailing: disk admission blocker

Run: `scratch/runs/heroes3-post-chest-buoy-sailing-20261206T010127/`.
This task concerns Windows 98 WebAssembly emulator compatibility; planned
guest input controls only the emulated game.

Stopped before fixture or original transport because safe disk headroom was
insufficient. Initial free space was 1,536,651,264 bytes; after small preparation
artifacts it was 1,529,135,104 bytes, leaving 29,135,104 above the required
1,500,000,000-byte floor. A checkpoint comparable to the predecessor requires
20,029,985 bytes and the bounded controller permits 12,000,000 bytes of logs,
already exceeding that headroom before captures, receipts or fixture evidence.
The exact final admission sample is retained in `disk-blocker.json`.

Read the predecessor result, exact recovery recipe and onward route, and
personally inspected its accepted-reward and two buoy captures. S2902 retains
day 6, 24,500 gold and the collected chest. The buoy was already marked
Visited; subsequent sailing orders do not establish another reward.
The prescribed snapshot was read offline, its container verified, and expected
full 512 MiB memory hash plus all 4,410 saved globals across 14 instances and
19 host parts prepared. Runtime source/input pins and recovery diffs were
prepared, but no runtime fixture or restore was attempted or qualified.

No new guest action, reward, morale change, landfall, checkpoint, emulator fix,
build, benchmark, WARP, module/media copy or box. The next attempt needs disk
headroom before using the same single strict S2902 recovery recipe. Historical
closed scopes remain untouched.
