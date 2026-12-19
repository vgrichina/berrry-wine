# Settlers III bitmap startup, 8688

2026-12-19 (task dated 2026-12-18). **UNREADY for gameplay/performance.** One
original captures the actual failing LoadImageA file fallback for
`c:\bluebyte\settlers3demo\gfx\Siedler3_72.f8007e01f.dat`: hmodule NULL,
IMAGE_BITMAP, dimensions 0/0, flags 0x2010, returned NULL/error1814, actual
Worker endpoint8/slot2/TID3. The preceding resource miss is expected from the
captured resource directory; successful file70/71 controls retain the same
error1814. The internal failing file-load branch and installed file72 state
are unknown. No production repair is proved, and the second original remains
unused/repair-only.

The [investigation](../../../../re-notes/settlers3-bitmap-startup-8688-20261218.md)
records actual arguments/returns, source paths, media limits and closure.
Evidence: `scratch/runs/settlers3-bitmap-startup-8688-20261218/`. The parent
DSOUND-fixed module SHA256 is
`5d68788249b1f83fce4cc6ccdeccc3ad165f421ae647b83b6d178c54923af8d9`;
all162 compiler inputs match pulled Git5760eceb0. Foreign WIP is excluded;
all81 original files and package are unchanged. No new build/fix is claimed.

Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-bitmap-startup-8688`:
zero runnable entries, one UNREADY preparation. No tutorial/demo scenario,
owned gameplay, normal Quit, snapshot/replay, restore or CPU measurement is
earned. Native exit0/noLeaks, Chrome0/bothEOF, profile removal and memory
release are recorded after an owned forced stop at the error; full explicit
render/audio ACK is unknown. Box ID/state/expiry/stop receipt are null.
