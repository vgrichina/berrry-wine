# Spelunky genuine capture integration — CPU7960, 2026-12-18

Evidence: `scratch/runs/spelunky-genuine-integration-cpu-20261218T7960/`.
Emulator capture engineering toward Delphi/GML folds inside uop programs and
return chaining. Memory, raw globals and guest API/work observations concern
emulator compatibility. No game, native engine, quiet box or deployment ran.
The inherited four DFOLD files remain byte-identical to CPU7932's pins.

## Maintained integration and concrete fix

`tools/fold-capture.cjs` maintains the actual capture hook previously prepared
in ignored run scripts. It installs exact publication before recorder creation,
retains full-memory and raw-global observations, literal Host snapshots, API
and fixed-work counters, and restores the original hooks. Its native endpoint
reader is `tools/fold-capture-endpoints.cjs`. The fresh run's capture/native
adapters reference these maintained modules; its finalizer reads logical work
through the publication helper. The missing local exact-publication launcher
shim from CPU7932's source preparation is supplied in the NEW namespace.
No original guest command, route, memory/global value or report field changed.

A real readback control found the source-prepared integration's concrete bug:
`identity()` returned logical/payload metadata alongside the physical pin, but
`phase-storage.verified` compares the complete object against exactly
`{path, bytes, sha256}`. It therefore rejected valid compressed endpoints as
input drift. Physical identity now has exactly those three fields. A separate
`observation()` retains the full logical identity and recovery metadata.
The native reader exposes both; no information is discarded to obtain a pass.

All 38 inherited CPU7932 artifact identities and seven recipe source
transformations authenticate. The old CLI was SIGTERM-interrupted with empty
final and absent result; it was not resumed or sealed. The CPU7916 published
exact-publication codec is unchanged. For its fault cases where the source
report threw or was null, source equality remains unasserted; the independent
full-report/error-graph evidence is the available proof.

## Actual checks and limits

Nine discoverable Node24 unit controls pass, including all five literal names,
compression before any destination open, refusal, corruption, unchanged legacy
reads, complete report bytes and unknown fields, first-error descriptor graphs,
failed source reports, actual recorder/two scanner joins, and cold WARP replay
with exact counts/hash. A real finite endpoint refusal retains its first
AssertionError graph and complete report through real recorder close and scanner
joins. These are authored controls, not gameplay or gain.

The authentic retained START control compares the old native endpoint reader
against the maintained reader: expected full512 hash/counts, every raw global,
module/full-memory SHA, thread work and policies are identical. Its compressed
work passes the unchanged phase-report reader byte for byte. Its first failing
strict-pin control remains retained; a fresh second control passes.

The authored full512 capture-v3 control passes through the actual maintained
capture hook, recorder, two joined scanner Workers, all five compressed logical
reports, unchanged legacy reader, native endpoint reader and the finalizer's
literal Host comparison loop. Every source report JSON byte equals the
independent supplied literal. Every raw global is retained; the memory SHA
covers all 536870912 bytes. Cold gzip transport authentication passes.
The prior registration callback is authored; the registry, Host serializer,
recorder, Workers, capture, storage and readers are real. This fixture has no
genuine PNG or independent gameplay capsule and does not pass the complete
genuine finalizer. No finalizer seal is fabricated. Its native-supervise scope
exits 0/null in 3.22s with both EOFs, awaited child, no leaks, all tracked PIDs
absent and all three emulator slots released. The peak and disk samples are
retained in the scope and control proofs; these are filesystem observations,
not quiet performance numbers or process-RSS acceptance.

Earlier authored controls remain failed: the first used an unsupported anonymous
inline-export global; the second omitted the required storage dictionary.
Both scopes closed with actual receipts/EOF and no leaks. The fresh third uses
a named global and the existing retained dictionary. The first small-recorder
unit fixture omitted maxPages and failed cold replay's memory maximum; corrected
separate scopes pass. No earlier failed endpoint was contacted again.

The final focused-v5 scope passes all nine controls. The intermediate focused-v4
scope exhausted the unchanged source1MiB budget while simultaneously retaining
five large random endpoint fixtures; guarded stderr also failed, so its native
exit1/empty output remains an opaque failure rather than a passing test. A fresh
fixture uses smaller authored random payloads with the same production limits.
The locked Node24 full build passes; receipts, both EOFs and no-leak checks are
retained. The maintained module stays f9b0d18fd8f8bd3536da4b71f71f723995013d65021f60da9806885a7c1ac18a.

## Next concrete fold proof step and current refusal

`new-phase-layout.json` prepares a separate NEW namespace, never reopens the
old52MiB aggregate, and reserves every class: exact START/END capsules, three
full raw-global observations, three Host endpoints, complete WARP transport,
all five reports/receipts, independent streams, PNG, module/source/closure/API
and fixed-work metadata, pending/rounding and final publication. No missing
MARK/report measurement is estimated from START. Each complete encoded report
still requires measurement and fresh admission before opening a destination.
The new WARP aggregate ceiling must be wired into the NEW active guard before
any future runtime; this prospective plan grants no execution.

The plan totals50917376 additional bytes. At its actual census, prospective
joint free was1456373760B against the unchanged >1500000000B floor: a
43626241B shortfall. The unchanged original2.1GB entry also fails. No genuine
runtime queue, original, native replay or box was requested. Current peer
reservations remain charged; retained old evidence stays in physical df.

After sufficient real headroom and fresh queue/binding/source authentication,
the next step is a NEW same-command gameplay-snapshot29400..29405 capture and
complete finalizer/native endpoint readback, followed by the remaining chained
phases for Classic300/301 and authentic HD26000. Actual V8 and SpiderMonkey
native tier/disassembly, exact A/B, quiet repeated instructions/null/spread,
whole-feature gain and HD no-regression remain outstanding. Tiny controls earn
no fold adoption or gain. Box ID/state/expiry/stop receipt are all null.
