# Settlers III zero-transfer investigation, 8312 — incomplete

2026-12-18. This task did not establish the consuming transfer or the provenance of the zero target. No seventh emulator repair was made. Gameplay, owned action and normal game Quit remain unverified. Evidence: `scratch/runs/settlers3-zero-transfer-8312-20261218/`.

This is Windows 98 emulator compatibility engineering on the original demo. Main was pulled first. The diagnostic used canonical Git JavaScript at `94b7cdf3bb225306adb78fd649fd475a56850c41`, including the matching generated RegionMap, without the predecessor's old-source or working-tree map override. The retained module SHA-256 `0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84` is the predecessor's published six-repair module; its publication integration proved it byte-identical to current main's build. Changes between that publication and the diagnostic base are documentation/source provenance only. No foreign CPU, host, GDI, fold or Win16 broadcast WIP was adopted.

## What the fresh diagnostic observed

One new original process scope ran from 19:01:00 to 19:07:54 UTC. All 81 source files, totalling 57,854,015 bytes, matched their retained hashes before and after execution. It used the original SETUP route, accepted the DirectX notice, Welcome and default destination, and launched the real FileConverter and s3Demo children. FileConverter and setup exit zero do not establish game Quit.

Chrome was explicitly `/opt/google/chrome/chrome`; the page used Threads, Auto slicing, normal clocks and default quality. Two emulator locks and a finite detached `tools/native-supervise.cjs` supervisor bounded the run. Available memory passed the 2.5 GB admission check; the unchanged 1,550,000,000-byte disk guard sampled a minimum of 1,622,781,952 bytes and did not fire.

The run-local owning-CPU observer armed the existing terminal-transfer diagnostic and existing block-entry tracing. It retained only the last 256 copied records containing registers, 64 live code bytes and 64 stack bytes. This was read-only guest observation, without guest execution patches, fabricated stack words or exception suppression. The initial address window was 0x7b1000–0x7b9000. It was narrowed to 0x7b6800–0x7b6c00 at 19:03:10. At 19:04:42 tracing was disabled, with rearming deferred until an existing exception diagnostic. This last change could not undo earlier execution.

The diagnostic did **not** reproduce scope15's zero-entry fault. Before narrowing, the main CPU had produced 8,186,544 observed block entries. Later bounded reads showed TID1 cycling through the earlier 0x7b1a3a–0x7b1b0f loop with ECX wrapped below zero and increasing ESI/EDI. The 19:07 flags sample has ECX `0xfff23643`, EFLAGS `0x206`, trace tier guard zero, and no terminal-transfer record. TID2 was parked in a wait on handle 0xe0000. The main thread alternated execution and waiting on 0xe0004. The retained 1 KB live code span and 512-byte data span describe this earlier loop, not the later zero transfer.

Tracing forces interpreter block boundaries and excludes the uop tier while enabled. Scheduling and observer effects are therefore possible explanations for this different path; none is proved. This is not an A/B proof of a tier, flags, thread or loader defect. No new architectural exception diagnostic, CA002E20 capture, exact consuming-transfer record or native cause-specific FAIL/PASS pair was obtained. No code change is justified by these observations.

## Remaining causal limit and scope boundary

The [predecessor's scope15 evidence](settlers3-live-fault-8248-20261218.md) remains the strongest observation of the requested fault: EIP0, owning TID1, previous2 0x7b6b40 (live RET), ESP 0x5f59010. Previous2 still does not identify the exact consumer or prove where the consumed zero originated. Neither a normal PE entry return nor a ThreadProc return is established. The retired scope15 endpoint was never contacted.

The one permitted diagnostic scope has been used. The second scope was reserved for a tested post-fix continuation; without a causal baseline and repair it was left unused. The requested diagnosis/repair/gameplay objective is incomplete, rather than a newly established guest or Windows-reference blocker. No Windows VM reference need has been established and no Wine reference was used.

A future separately authorized diagnostic should begin with block tracing **off**, observing the existing architectural-exception import on the actual owner before arming a narrow trace near the later transfer. Preserve that observer's tier/scheduling limitation. Do not replay this early broad-trace recipe and count its earlier loop as the original zero fault. No return-address fabrication, guest patch, clock adjustment, trap bypass or protection removal is warranted.

## Closure, recovery and corpus status

The harness requested an ordinary host stop after the bounded reads. Its native exit is zero with `leaked:false`; this is harness closure, not guest Quit. All four recorded hosts released memory. The game host reports forced Worker retirement, while the three completed setup/converter hosts report unforced retirement. Chrome exited zero with stdout/stderr EOF, the profile was removed, and an independent `/proc` check found no live owned process among 27 tracked PIDs. The pair of emulator locks was released.

Recovery uses the existing original package and `scratch/runs/settlers3-live-8248-20261218/source-assets.json` plus `imm.wasm`; do not copy media or contact old endpoints. The new evidence directory retains `prepare.cjs`, its canonical base/module/map identities, the exact run-local observer, supervisor and browser recipe, commands, bounded reads, source-use manifests and closure receipts. `verify.cjs` independently checks media, served module, canonical source selection and process closure. There is no source-tree archive, snapshot, WARP or full-memory dump.

[Performance preparation](../perf/recipes/settlers3_demo/zero-transfer-8312/README.md) remains UNREADY, with zero runnable entries. No emulator code or tracked test changed, so no new full build or regression PASS is claimed. No benchmark box was created: box ID, state, expiry and stop receipt are all null.
