# Serious Sam launch contract, CPU7836 (2026-12-18, unadopted)

Windows 98 emulator CPU-performance tooling for the exact Serious Sam A/B.
Evidence: `scratch/runs/serious-sam-launch-contract-cpu-20261218T7836/`.
The released scope-topology optimization remains **UNADOPTED**. No focused
runtime, full corpus, game, build, benchmark box or CPU-gain claim was earned.

Before edits, authentication matched CPU7828's sealed result, all 48 evidence
files, compressed and raw code patch, helper pins, protected dependencies and
the released maintained source hashes `76dc9c3094d3...` / `edfa2a795280...`.
Strict origin/main pull passed while preserving peer WIP. Neither maintained
source file was changed during this task.

The replacement launch contract is an explicit job object with the actual
Node v24.18.1 executable, working directory, argv, environment, preload,
focused entrypoint and child entrypoints. Every declared entrypoint, preload
and dependency must exist and match its length/SHA before runtime slots may
be taken. Launch consumes that same validated object; it does not derive
versioned script names by replacing strings. The intended invocation first
runs `controls.cjs --validate-only` with the recorded Node24 executable, then
takes all three ordinary emulator locks and invokes `launch.cjs`. The launcher
revalidates the object and requires a fresh explicit handoff and resource gate.

Source controls passed exact preload resolution using the same executable,
argv and environment with an explicit resolution-only mode. Node syntax checks
passed for the actual declared scripts. Nine negatives covered a wrong/missing
entrypoint, missing pinned dependency, old wrong preload, hash mismatch,
inherited NODE_OPTIONS, wrong actual preload resolution, peers wrongly charged
to own TOTAL, true own-cap overflow and independent peer-floor refusal.
The actual write adapter and controls call the same requirement constructor.
The final arithmetic positive used real current inode/peer counts and an
explicit statfs fixture; its separately recorded actual entry headroom refused.
Earlier source-control/job receipts remain retained alongside the final job.

The prepared focused suite includes the maintained allocation boundary,
growth/floor/cap/short-write/vector/close/quarantine controls, real output and
dictionary quota refusal paths, cold CLI and Node recovery with those quotas,
and the published `682c88593` default recipe/payload/manifest byte comparison.
These are prepared and syntax-checked, **not runtime passes**.

A separate source-only literal receipt-packing control passed: 487 original
metadata/journal receipts, totaling 2,994,836 bytes, became a 209,510-byte gzip
and a 139,085-byte path/offset/length/SHA map. A separate cold Node process
compared every recovered byte and every original receipt SHA, preserving all
unknown proof and closure fields. The pack, map and parent directory were
fsynced; both cold streams closed. The actual writer checked the source cap,
sixfold next-write allocation envelope and disk floor before every 4 KiB write;
cap and floor negatives refused before physical I/O. All originals stay retained.
This establishes a packing mechanism, not a complete new producer or fit claim.

The coordinator conditionally authorized one focused attempt after H3's active
original and the queued Spel phase close, with fresh author acknowledgements
and all three locks/RAM/joint headroom. Those queue conditions had not occurred
at closure. The recorded current RAM and prepared job's joint floor both refused
entry; no runtime slots were taken. The extra coordinator temporary reservation
was not credited as released. No failed archived launcher was rerun.

The owner permits honest unadopted closure when real resources prevent further
progress. This task closes source-only within 512 KiB, releasing its unused
focused reservation. There is no new complete producer plan within 60 MiB, no
378-object/43-base run from start, no current full focused/legacy proof, no
Node24 locked build and no code adoption. The old 128,413,696-byte plan was not
reused. Full qualification remains unfinished.

Terminal auditing checks all 843 originals, every retained CPU7784/7796 entry
and physical metadata, all CPU7804/7812/7828 sealed evidence including failures
and closures, and all four protected outer dependencies. Source recovery is
the authenticated CPU7828 Git base and code patch; new helper patches and pins
are retained in this run. Only this dated disposition is committed.
Box ID, state, expiry and stop receipt are null.
