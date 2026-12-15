# Civ2 MGE active WARP investigation — 6296

This task investigates Windows 98 emulator recorder progress using the healthy
3510 gameplay snapshot. The failed 6276 capture remains failed and untouched;
its operator TERM/KILL sender is known, while its primary stall cause is unknown.
Parent COORD-PERF-SUITE-TIER-A-20261214 remains open.

Evidence: `scratch/runs/civ2-active-warp-stall-20261214T6296/`.

The initial strict normal pull failed on foreign `lib/host-imports.js` WIP.
Local HEAD is `dc897c4a45c5d9c74a15a53e956849dbf22f5f57`; origin/main is
`09cf3d1f5e4c91e88f5df41e8f1cba50e1b2ee4b`. The diagnostic uses the exact
retained candidate capture source configuration: canonical origin plus three
serialized JS overrides, including the committed 400d dependency and 6276 heap
bootstrap fix. The later final verifier patch is a distinct source identity.
No foreign source or local build module is substituted.

## Retained evidence and testable hypothesis

The sealed stdout contains key release at3555 and Left keydown at3560, plus
GDI publication20. Thus the original report's last-progress3530 statement is
too early. These buffered records do not establish when the final wait began.
The retained process/task samples do not contain native PCs or JavaScript
stacks. CPU use alone cannot identify their work or prove a deadlock.

Production `tools/wasm-replay/record.js` starts four scan Workers by default,
independently of guest `--no-threads`. Its full scan blocks main in
`Atomics.wait(ctl,1,done,1000)` until all four completion increments arrive.
Each scanner compares a disjoint memory/shadow range. This gives a concrete
alternative to an authority/guest wait: repeated full scans may still be
advancing while main is sampled waiting. A stationary scan generation with
missing completions would instead identify a scanner barrier failure.

The fresh diagnostic qualifies and uses the existing bounded recorder progress
descriptor, a separate reader Worker, and run-only typed wait counters. The
reader never writes production scanner/authority state. Worker construction,
Linux TID, role, wait sites, exit and actual terminate joins are recorded before
guest input. No raw object-graph serialization, API-return override, clock
change or guest-progress forcing is used.

Passive-observer qualification passed against the actual production recorder,
four real scanner Workers and real shared-memory Wasm:100 host mutations,
101 marks, identical WARP bytes, identical all-global ledger, identical reports
excluding timings, and strict FULL replay in both OFF/ON arms. Four actual
scanner exits and reader exit were joined. Two initial fixture invocation
failures (compile result property; omitted maxPages) are retained separately.
This qualifies observability, and is not deadlock proof or gameplay evidence.

One fresh diagnostic was bounded to500 controller seconds and540 outer seconds,
with a new18296 control endpoint, native exclusive directories and the original
3510..3910 window. Ordinary frozen `tools/ctl.js` Right/Left pairs preserve the
original five-batch press/release pattern. The diagnostic stops after its
observation allowance; a partial trace cannot become a measurement entry.

## Observed outcome and remaining prerequisite

**Diagnostic failed; no proven source defect, repair or measurement entry.**
The original3530 last-progress claim is corrected by parsing all12 retained
gzip segments with the exact snapshot run-depth/gexport twin:50 marks
3510..3559,216 real `run` calls and13,747,437 crossings. The last flushed stack
is `run` → `input_pump_idle`, followed by successful `get_window_thread` and
`wnd_lookup_live` returns. It has no END. A first parser attempt
refused a mismatched plain gexport twin; the corrected run-depth twin matches
the WARP header. A flushed prefix cannot identify the original final wait.

The first new diagnostic admission stopped before guest spawn because available
RAM dipped below3500MiB. Its outer scope closed with both EOFs. After resource
headroom recovered, the single actual guest diagnostic used a new exclusive
scope; the pre-guest failure's deadline was not extended or reused.

The actual diagnostic root3585742/start111879494 and guest3585753/start111879499
loaded the healthy3510 snapshot. Frozen controls acknowledged20 steps through
3530. The third Right was queued at3530, followed by a five-step request.
That ordinary ctl child hit its fixed70000ms timeout at00:01:06.049Z. The
bounded driver then sent TERM at00:01:06.053Z and KILL at00:01:08.058Z; these
senders are documented, not unknown external signals. Guest close was SIGKILL
with both stdout/stderr EOF and fsynced gzip drains; outer close was exit1,
both EOF, supervisor leaked=false. No subsequent control request was sent.
Endpoint18296 is permanently spent. The earlier failed scope was never contacted.

During the blocked control step,144 independent500ms observer samples show
scanner generation2172→7434 and progress sequence24562592→24627892. No two
successive samples have the same generation.141 samples identify `scan-wait`
and3 `scan-search`; this is an advancing recorder barrier, not a stationary
missing-completion barrier in this observed scope. Main's wait index is1,
with1000ms native wait timeout, and its typed wait-return counter advances.
The sampled exports include `class_long_get`, `wnd_get_style_export`,
`ctrl_get_wh`, `wnd_window_screen_x`, `wnd_is_minimized` and others. The four
scan Workers process their actual disjoint64KiB chunk ranges:

| Node thread | Linux TID | Actual role / range |
|---|---:|---|
| 0 | 3585753 | main recorder wait |
| 1 / 2 | 3585906 / 3585914 | desktop authority / transport client |
| 3 | 3585958 | recorder scanner, chunks0..2047 |
| 4 | 3585959 | recorder scanner, chunks2048..4095 |
| 5 | 3585960 | recorder scanner, chunks4096..6143 |
| 6 | 3585961 | recorder scanner, chunks6144..8191 |
| 7 | 3585962 | passive diagnostic reader |
| 8 / 9 | 3585996 / 3585998 | named-event authority / transport client |

The production desktop row publisher and window proxies call the same getter
set; several names are outside recorder heavy mode's light-export expression
and therefore perform full512MiB memory/shadow scans before and after each
crossing. This is a concrete source lead for the observed synchronization cost,
not proof that desktop publication was the sole caller or that any scan can
be omitted safely. Probed pure imports also retain full nested synchronization.
No protected guard, coverage range or pure/getter policy was changed.

The new flushed prefix contains20 marks3510..3529,86 run calls and5,998,594
crossings, again ending inside `input_pump_idle`. It ends before3530 because
recorder buffering is independent of the current control/observer position.
The trace distinguishes stalled batch ACKs from continued recorder work; it
does not identify the earlier uninstrumented final wait or prove guest progress
after3530. No second diagnostic or repaired original was launched.

Next prerequisite: a source-level causal account of the specific nested
publisher/getter scan path, with a bounded real-production reproducer and
meaningful RED/GREEN plus negative controls before a generic repair. The current
task provides no authority for another unchanged retry. There is no new WARP
measurement, FULL endpoint proof,8000ms capture or terrain-displacement review.

Limits: the initial ping/eval/PNG were serviced before restore (batch0, blank
diagnostic image), while the first actual queued input reports restored3510.
The observer's128-event ring reports overwritten records; the fixed current
stage and typed scanner counters remain available, but this is not a lossless
crossing trace. The eight distinct main wait-stack slots filled during startup,
so later main attribution uses the production recorder stage and wait counters.
SIGKILL prevented individual diagnostic Worker exit/terminate joins; all9 are
explicitly missing despite instrumentation being installed before spawn.
Process close and PID absence do not replace those joins. Qualification has
actual joins for its four scanners and reader. The standard build was not run
because no tracked code changed; only this note is committed. Sampling floors
are sampled evidence, never a continuous-floor proof. Minimum diagnostic RAM
was2898366464B and disk1885716480B; the first admission headroom failure remains
visible. CPU/FPS are null. Box ID/state/expiry/create/delete/stop receipt are all
null. No spawned agents or Codex workers, Wine, Telegram, public deployment or foreign edits.
The parent task remains open.
