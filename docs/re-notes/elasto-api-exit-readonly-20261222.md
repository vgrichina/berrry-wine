# Elasto recorder empty API-exit qualification, 2026-12-22

This qualifies only the maintained empty default `log_api_exit` callback for
the original observer's existing readonly-return machinery. It is Windows 98
guest API and recorder compatibility engineering, never real-user input
capture. No guest patch, math change or new callback registration is involved.
The separate Math provenance proposal remains closed.

Evidence: `scratch/runs/P2-elasto-api-exit-readonly-20261222/`.

## Definition and actual CLI path

`lib/host-imports.js` now privately owns each empty callback at its literal
definition, before assigning it to the host object. The body is still
literally empty: no reads, writes or callbacks. Each construction creates its
own function with the original inferred name and zero arity. The only new
export is a membership predicate restricted to the `log_api_exit` import.
Names, source text and object properties never establish eligibility.

`test/run.js` retains this exact default unless ESP delta, API tracing,
critical tracing or Morrowind-name observation replaces it. The producer
review records that constructor and lifetime assessment. No replacement,
wrapper, bound function, Proxy or forwarding callback acquires membership.
The predicate does not invoke Proxy traps. A restored host constructs fresh
membership; no guest value or authority is serialized.

`tools/perf-original-observer.cjs` uses its existing coercion-wrapper ownership
map to recover the exact callback, alongside the existing empty-MIDI and
keyboard predicates. Its tool identity now includes the defining host file.
Consumer custody, reentry epoch, buffer identity and length checks, exception
handling and fresh all-instance global reads are unchanged. Memory readers,
coverage, hashes, proof grammar, domain and replay core are unchanged.

## Functional scope

The discovered unit test is `test/test-perf-api-exit-readonly.js`. It constructs
the real renderer and host, checks per-construction membership and identity,
and refuses replacements, forwarding wrappers, bindings and Proxies.

Its authored Wasm fixture uses the real original observer, WARP recorder,
snapshot host-part serializers and two actual instances sharing all 512 MiB,
including zeros. Every actual module global is included. Complete endpoint,
crossing and input-coverage proofs and all six actual fixture host-part byte
sequences are compared with the same execution with only the new predicate
disabled. The six fixture parts are not the CLI's canonical host profile.

Two exact callback invocations reduce scans from 12 to 10. Wrappers, Proxies,
bindings, writers and replacements retain 12; a writer that reenters another
instance and reverts its write retains 14. Throw and memory-growth controls
retain six observations in each arm. The growth control uses the consumer's
full-byte reader interface and includes the grown page; the production block
reader's existing fixed-size refusal remains unchanged. Named scalar indices
are resolved from actual exports rather than assuming WATX runtime globals
are absent.

The CLI fixture instruments the real host factory and native instantiation,
returning the factory result unchanged. Its positive path must hand native
instantiation the exact maintained callback. The API-trace path must hand it
a different, ineligible replacement. A tiny authored PE, recovered by the
retained generator, exercises guest APIs and exits; no original game runs.
The positive snapshot check derives all actual globals, instance rows and
canonical host parts from the current module and registry and requires the
full 512-MiB domain.

Final-source full512 qualification passes all 13 checks. The actual CLI
positive constructs and wires one exact callback; its snapshot includes
one instance, all 5,182 actual globals and all 21 canonical host parts.
The actual API-trace replacement is independently confirmed ineligible.
The corrected normal full build passes every gate and the build budget.
All 15 focused suites pass, covering the earlier keyboard qualification,
observer cost/metadata/scanning, readonly and compressed consumers, empty
MIDI, recorder absorption, native observer state and snapshot keyboard and
refusal contracts. Final full512, CLI positive/negative, regressions and full
build scopes exit 0 with null signal, no leaked processes and no resource
guard trigger.

## Resource and failure history

Every native or build stage independently requires actual free disk of at
least 8,134,217,728 bytes and MemAvailable of at least 2.5 GiB while holding
the heavy lease and all three emulator slots. A 250-ms live disk guard keeps
the 8-GB floor; scope RSS is limited to 3,584 MiB with a 512-MiB available-RAM
floor. Native supervision has finite runtime and cleanup deadlines. Full
builds additionally take `/tmp/wine-build.lock` and run the normal, complete
`bash tools/build.sh` without preloads or skipped gates.

Two initial small authored tests exited 1 without leaked processes or guard
triggers. One wrongly assumed the first global was the fixture counter; the
other wrongly used the fixed-size block reader for size growth. These scopes
remain closed; their logs are retained. The corrected fixture passed before
full512 qualification. No production global or memory-size rule changed.

The first normal build passed callback review but rejected an unnecessary
snapshot classification as stale: the existing holder census inventories
Map/Set/WeakMap, not definition-owned WeakSets. The added classification was
removed, leaving `tools/snapshot-coverage.json` byte-identical to HEAD. No
snapshot coverage gate or serialization change is needed for this holder.

The first publication pull advanced main from `9113ba7b8` to `dd4e43124`
with a separate Doom/VLAN change. A conservative freshness assertion stopped
before staging or committing. All four tested code/review files and the
fourteen foreign WIP files remained byte-identical. A second complete normal
build and fresh positive/trace-negative CLI fixtures passed on that current
base. Actual Wasm bytes and every compiler input match the retained tested
module; the current CLI snapshot again has all 5,182 globals and 21 parts.
The earlier 15-suite and full512 receipts retain their original base identity.

## Limits

The retained capped `observer-cost.jsonl` in the earlier P1 run contains calls;
it proves neither current CPU cost nor terminal progress. Scan-count savings
and authored fixtures establish no original-game capture, replay, game-entry,
CPU, FPS or release result. P1 ordinary Elasto work remains resource-blocked.
No old endpoint is contacted, no public deployment occurs and no benchmark
box is created (box ID, state, expiry and stop receipt are all null).

Foreign WIP, including the fourteen held files, stays untouched. Shared-tree
builds are identified as such, with exact Git identity and the relevant
uncommitted binary diff retained rather than a source-tree snapshot.
