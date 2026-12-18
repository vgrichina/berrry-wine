# Settlers III zero-transfer investigation, 8496

2026-12-18. **UNREADY** for gameplay, owned action, normal Quit, gameplay WASNAP/WARP and restore proof. No performance measurement. External box ID/state/expiry/stop receipt are null.

The [investigation](../../../../re-notes/settlers3-zero-transfer-8496-20261218.md) reproduces the original's `0x7da5e6` mapped-zero failure and captures two C++ pointer-exception payloads. Its bounded instruction observer exhausts 250,000 steps in an earlier loader loop. FIRST transfer, pointer provenance, throwing caller, HRESULT, API cause and complete zero lifetime remain unknown. No emulator repair or new baselineFAIL/fixedPASS pair; no reserved postfix run.

Locked canonical build and all 16 focused regressions pass against Git `775904215822594b180fe66e08c2887f560af4ce`, with foreign WIP excluded. Authored observer controls pass in the main process and a real Worker. One original follows SETUP/default destination/FileConverter/s3Demo, normal Auto/clocks/quality, all three emulator locks, admission >=2.0 GB/RAM 2.5 GB and existing native 1.75 GB disk guard. Native1/no leaks, Chrome0/both EOFs, profile removed and owned PIDs absent. Per-host retirement/memory-release receipt is unavailable; closure is not normal Quit. Earlier flock-only failure launched no guest.

Recovery: `scratch/runs/settlers3-zero-transfer-8496-20261218/` retains exact module/map/facts, Git source manifests, run-local observer, hashes, HTTP checks and closure receipts. Original 81 files and retained ZIP are unchanged. No source-tree/media copy, donor/recovery-map edit or external box. Validate preparation with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-zero-transfer-8496`: zero runnable entries, one UNREADY preparation.
