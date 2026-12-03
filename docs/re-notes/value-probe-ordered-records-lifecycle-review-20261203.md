# Ordered ValueProbe lifecycle and loss review

Reviewed publication `a3e53e153fda93db2a8c11bada35aa24d0ad0550` for emulator
compatibility diagnostics. No implementation defect was demonstrated in the
reviewed synchronous main-instance recording path. Seven small authored control
groups and all eight maintained ordered-record groups pass under Node v20.20.2.
Only this note is published; no production/maintained-test changes or full build
are needed. Evidence: `scratch/runs/20261203-value-probe-ordered-records-lifecycle-review/`.

## Findings and usage consequences

1. **The bounded prefix survives lifecycle changes.** In
   `lib/value-probe.js:197–269`, neither reset, disarm nor rearm clears records
   or the observation counter. Reset clears current histograms and advances
   generation; rearm replaces probes and advances generation; disarm parks
   slots and leaves generation unchanged. An empty arm also advances generation.
   A schedule including reset before initial arm, reset while disarmed, empty
   arm and slot reuse retained exactly five records with generations
   `[2,3,5,7,7]`, observed seven callbacks and suppressed two. Original specs,
   sites and generations remain attached to retained records. Generation is an
   observer configuration identity, not a call-pair or selected-object token.

2. **Read failures are observations, not suppressed tuples.** In
   `lib/value-probe.js:234–269`, unreadable expressions produce explicit values
   while the callback still consumes a sequence/budget entry. Suppression counts
   callbacks omitted after the cap, not unreadable expressions. The authored
   three-hit control has two failed reads followed by a successful read, limit
   one: observed three, suppressed two, one retained unreadable value, histogram
   `{"?,b":2,"13,b":1}`. Reset then removes that histogram without changing
   observed/suppressed. There is **no cumulative read-failure counter**, including
   for suppressed callbacks; discarded histogram generations cannot be recovered
   from the recording. Save reports before reset/rearm if that detail matters.
   This is a demonstrated information limit, not a violation of the documented
   recording contract. A reset current histogram and a process-lifetime counter
   must not be interpreted as covering the same interval.

3. **Rejected rearm disables the previous probes.** `arm()` calls `disarm()`
   before validating. Slot overflow and a malformed later expression both leave
   the probe mask zero. Parsing failure can leave partial slot configuration and
   an advanced generation while the previous probe array remains; it is not an
   atomic replacement. Authored controls verify recovery by a valid arm without
   replenishing the cap, and identical slot-write behavior in the parent
   implementation. This is inherited behavior, not a newly demonstrated ordered
   recording regression. Treat an arm exception as a stopped observation window;
   recover with a valid arm. The public `onTag()` itself has no armed-state guard:
   manually injecting a tag while disarmed is outside the synchronous producer
   contract and would not demonstrate an actual guest callback defect.

4. **Copies and disabled work match the intended contract.** Retained values
   use the same expression result as the histogram, without another evaluation.
   Mutating returned record metadata, nested values and report histograms leaves
   subsequent snapshots independent. Replacing the authored memory buffer yields
   old/new scalar values `[23,29]`; exporting reports and writing a file performs
   zero further evaluations, register reads or translations. Disabled and capped
   modes match the parent implementation's 36 register reads, 14 evaluator calls
   (including recursive calls) and seven byte translations for the same authored
   schedule; the disabled report exactly matches the parent. These are operation
   counts, not timing measurements. The tuple/metadata cap does not bound the
   existing histogram's distinct-value growth or the number of reports a caller
   elects to retain. Returned copies are mutable copies, not frozen objects.

5. **CLI and shared slots preserve the single observer budget.**
   `test/run.js:48–54` validates the cap before bootstrap, including duplicate
   options combined with `WINE_RUN_EXTRA_ARGS`. Strict decimal 1..256 is accepted;
   leading zeroes, signs, exponent/fraction syntax and suffixes are rejected.
   `test/run.js:1707–1712,5503–5509,11723–11730,13503–13504` installs only the
   main hook, creates one observer at batch zero with `firstSlot=countAddrs.length`,
   arms an initial spec at its configured batch and prints an ordinary-exit
   snapshot. Executed production arm statements retain the same observer through
   batches zero to four and first arm at batch three after two ordinary slots.
   Direct production controls use only slots 14/15, reject a third probe and
   reject any probe after 16 reserved slots. Accepted exact metadata boundaries
   include a 4096-character spec and 32 expressions; excess is rejected.

## Coverage and identities

The maintained suite already exercises repeated/interleaved records, nonfinite
f64 and unreadable JSON, cap persistence, report/write compatibility, metadata
rejection, strict early parsing and actual CLI hook/summary closures. The authored
controls add failure-window behavior, empty arms, suppressed failure accounting,
copy export work, parent-operation comparisons, accepted metadata endpoints and
delayed CLI arm identity. These address coverage gaps; missing prior tests alone
were not counted as defects. The controls use immutable production JavaScript
loaded from Git and extracted production CLI statements with authored exports;
they do not execute the entire CLI, WAT producer or a game. No selector review or
UT consumer implementation was duplicated.

Before/after SHA-256 pins match publication and disk for all three targets:

| File | Git blob | SHA-256 |
| --- | --- | --- |
| `lib/value-probe.js` | `089666732da91dce98dccd60c9c79d2244944a3f` | `0195e59a0ccadc4088d90674799923e2d681f76c218b07aa7aa6c2b3490a9cd4` |
| `test/test-value-probe-ordered.cjs` | `241325ccdc04e1b0203b6914e1af14b37731d135` | `17533ba67ddbf482e418db244a629b30229f0f9b38a1e08999f118185a1af559` |
| `test/run.js` | `1fd0bebbd263f0547352bcf10b32dda50247fa39` | `879d9651382288213e6804df5da4733fb6cddf912c0f36fcca53214d345edae7` |

Recovery: run `node scratch/runs/20261203-value-probe-ordered-records-lifecycle-review/controls.cjs`
in this checkout with the retained authored input and available publication/parent
Git objects; run `node test/test-value-probe-ordered.cjs` for maintained checks.
`controls-results.json` retains explicit expected/observed results and source
pins; `controls.log`, `maintained-ordered.log` and `copied-report.json` retain
the small outputs. Relevant source diff against publication is empty; the owned
new-note patch and publication receipt are retained separately. `result.json`
is written after collection/publication as the final evidence artifact.

Ordering is synchronous main callback order, not instruction/store completion,
invocation pairing, cross-worker completeness, absence proof or object lifetime.
Abnormal exits may omit the summary. No original Dungeon Keeper or UT observation,
gameplay, rendering or performance claim follows from these authored controls.
No emulator, browser, game, snapshot, replay, benchmark box, download or fixture
search was run. Box ID/state/expiry/stop receipt are all null. Shared snapshot
gate repairs and other owners' files were preserved; no build lock was acquired.
