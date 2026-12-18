# Heroes III recorder cost diagnosis, 7860 (2026-12-18)

This is Windows 98 emulator compatibility/performance work. Guest input and
memory observations concern only the emulated game. Evidence is in
`scratch/runs/heroes3-recorder-cause-20261218T7860/`.

The old7744 launcher was SIGTERM-cancelled by sender1646881 UID1000 for an
unknown reason; its final text is empty and its run result is absent. Its
unsealed scope remains unchanged. The separate original-v4 subsequently
reached its original deadline: SIGTERM then SIGKILL, both EOFs, no leaks,
80 tracked PIDs absent and three independent successful lock probes. Its
sampled disk minimum was1539403776B. It produced no END or complete corpus.
The earlier post-entry root32MiB reservation overlap remains a limitation.

Read-only census found88305664 allocated bytes across1031 unique inodes in
old7744. AUTHORACK freezes old plus new at92499968B, including at most4MiB
future altogether; the initial new512KiB source allowance is inside that
amount. Unused old116MiB future is inactive, with no old launches. No old
artifact was removed, rewritten or sealed.

The retained boundary journal has exactly one complete row, START2025.
The actual-cell journal has two rows. The recorder's progress SAB and final
scan report were not retained, so failed-v4 scan counts and CPU attribution
are unknown. Literal stdout additionally schedules a key at2100. The last
DispatchMessageA at2042 therefore cannot establish an exact17-batch route
length or a stalled process. Neither statement supplies the required121
marks or endpoint proof.

Current complete crossing mode performs a full memory synchronization around
both sides of every actual host import, including imports named log and
get_ticks. It also scans before every export, including read-only getters;
a binary-proved read-only return can reuse only its entry shadow. The exact
prepared7712222e module's static analysis and the old7200 report's53866
imports/24108 exports yield a counterfactual134400 full scans, versus31527
reported in that older heavy-policy capture. Those scan domains total
72155450572800 logical bytes. These are **not actual failed-v4 counts,
memory-bus traffic, timings, route equivalence or a measured gain**.

Tiny Node24.18.1 maintained-recorder controls passed:40 export entries,
20 importing export returns and40 import sides produce exactly100 scans;
20 read-only returns reuse their entry shadow. Complete all/heavy presets
produce every identical WARP byte. Legacy heavy uses80 scans but changes
WARP despite the same final hash, so switching presets is not a valid
complete-proof optimization. Retained host aliases at the final two memory
bytes are observed. Three authored fixture setup failures are preserved;
the passing fourth uses the maintained global exporter for all WATX-added
bookkeeping globals. These are source controls, not a game profile.

No causal implementation fix is established. Source identifies scanning as
a plausible major cost but does not distinguish it from compression/span
encoding or native execution in failed-v4. A single diagnostic prefix is
proposed in `diagnostic-proposal.json`: identical native225c6d82/prepared7712,
actual S2025 and original inputs/guest flags,2025..2026 only,120s inner/180s
outer, passive stage sampling, all three locks and a fresh joint admission.
It is unlaunched and never qualifies the full corpus. Its optional diagnostic
save/observation setup still needs concrete source review before execution.

Actual admission blockers are recorded at03:41:34Z:Spel7852 owns the three
runtime slots and pins record.js/complete-effects.cjs/wasm-sigs.js through
actual phase closure. Available RAM3863.08MiB is below4800MiB. Restoring the
unchanged116MiB original allowance would leave joint1477881856B; even
excluding peer future allowances leaves1493000192B, below the strict1.5GB
floor. No diagnostic, full original, native replay, build, box, offload,
media acquisition, pruning or deployment was launched.

Recorder and protected custody/storage files remain unchanged. This is a
bounded source diagnosis with meaningful controls and an explicit resource
blocker, not a repair or corpus/gain adoption. All original2025..2145,
121marks, full512MiB/all7003x8 rawFP/Host/API/PNG/work, source/prepared identity
across actual instances/threads, strict/native V8+SM/verifier and lifecycle
requirements remain outstanding. No final timings were taken on this box.
