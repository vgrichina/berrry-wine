# UT348 readiness consumer ambiguity review

Reviewed immutable `4047a4539f851f6919668dd731d9cc91db587621`, its maintained
consumer tests, and the actual `lib/value-probe.js` producer. Evidence:
`scratch/runs/20261203-ut348-readiness-consumer-ambiguity-code-review/`.
This inspects copied emulated guest observations for game compatibility. No
guest/game/emulator/browser, disassembly, fixture search, replay or box was used.

## Finding: diagnostic output discarded recording metadata (fixed)

The published consumer retained tuples and generic failure reasons but omitted
`limit`, `observed`, `suppressed` and final `generation`. An authored control
driving the actual producer retained three tuples, then obtained snapshots with
one and seven suppressed callbacks. Their consumer outputs were byte-identical.
Reset followed by rearm also produced identical diagnostics despite different
final generations (2 versus 3); retained tuples stayed in generation 1.
Thus a saved diagnostic could not recover how much observation was lost or the
reported final generation. This is lost evidence, not a demonstrated promotion
of invalid data to execution proof.

The narrow correction adds `recordingMetadata`: independent copies of those four
reported fields plus `retained`, the supplied array length (null for no array).
Missing metadata stays absent; malformed JSON values are preserved rather than
normalized. Metadata is explicitly untrusted input evidence. Existing validation,
candidate statuses and tuple retention are unchanged. Invalid counters and final
generation mismatches still make candidates UNKNOWN. The producer and CLI runner
were not edited.

## Other reviewed boundaries

- Malformed tuple values, inconsistent first-N counters and reversed sequences
  yield UNKNOWN while preserving available raw tuples. The authored controls
  alter copies of actual producer snapshots, not fabricated producer schemas.
- Maintained controls exercise same/distinct nested frames, repeated selections,
  intervening unmatched returns and multiple compatible endpoints. Alternatives
  remain explicit; a unique compatible pair describes DWORD arithmetic only.
  No additional false-certainty defect was demonstrated in these boundaries.
- Actual suppression, reset and rearm invalidate retained clean pairs. Disarm
  intervals remain unobservable; pointer reuse and copied records do not supply
  invocation identity, selected-object lifetime or coverage. This review does
  not repeat the completed general producer lifecycle review.

Even clean changed/unchanged DWORD pairs leave invocation pairing, the particular
store, actual guest execution, Timer/countdown and gameplay **UNKNOWN**. No
invocation token, absence evidence or guest execution qualification is added.

## Validation

Eight authored input cases run against the immutable published consumer and the
corrected consumer using actual ValueProbe recording. Both metadata collisions
are demonstrated before correction and distinguished afterward. Maintained
consumer tests: 21 groups pass; maintained ordered producer tests: 8 pass.
The initial authored harness had a CommonJS `exports` name collision before any
control executed; renaming its local variable corrected that harness error.
The required `flock /tmp/wine-build.lock bash tools/build.sh` passes (exit 0;
900-second outer timeout). Strict SSH publication receipts are in the evidence.
The global evidence checker reports 103 unrelated errors, 64 missing and 315
invalid historical entries; it is not a global PASS. No runtime or performance
claim follows from these checks.
Box ID/state/expiry/create/delete/stop receipt are all null.
