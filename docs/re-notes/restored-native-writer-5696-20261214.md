# Restored native writer runtime admission (5696)

Actual runtime registration binding **passes**. The requested token-gated
command admission property is **not established**: the existing generic
`callExport` protocol does not interpret the proposed identity fields as
credentials. Four independently restored, owned-channel probes returned a
normal export reply and changed the authored public sentinel. This is a
precise protocol limitation, not evidence that restore registered the wrong
physical CPU. No production change was made.

Evidence: `scratch/runs/restored-native-writer-admission-20261214T5696/`.
The new helper and test remain uncommitted WIP because their requested
admission assertion is RED. Do not treat their failing assertion as a passing
regression test or their extra command fields as an existing production API.

## Runtime route

This is Windows 98 emulator guest CPU-worker identity diagnostics. There is
no host input capture, host hook, security target, game binary, Wine/Windows
oracle, browser, remote box, or agent/worker delegation.

Producer 5672's 05:48:25 READY statement supplied the changed no-heap restore
precondition. Only the two named new test files and this note were authored.
The fixture uses MiniPe to create a fresh PE, a private VFS file, and one
resident `ReadFileEx` APC. Its old thread explicitly exits, is waited on and
closed; after twenty guest sleeps a replacement reuses public TID 2. That
replacement checks the APC's error/count/OVERLAPPED arguments and current
TID, checks data, and proves a second alertable wait does not redeliver it.
Normal completion requires the positive command's result and an unchanged
negative-control sentinel. It exits 37; the callback runs once.

The test observes the actual `WorkerLink` returned by the module loader.
It uses the original `_ask` method, the existing Worker object and normal
sequence/reply machinery. It reads `writer_cpu_id`, `writer_cpu_row`,
`writer_session_base`, and `get_current_thread_id` over that channel. Shared
row words are checked against those returned getters and the live link's
endpoint/slot. Region addresses are resolved from the getter and generated
map; no address is copied into the test. The supplied test transport never
opens or contacts an old Worker or endpoint URI.

Two normal runs and four negative runs were executed, serially, each with a
finite native supervisor and a nonblocking, all-or-none pair from the three
emulator locks. No admission-75 wait occurred. RAM and disk floors passed.
Each negative uses a separate fresh restore. Once its assertion is RED,
normal spawn cleanup retires its Worker, the authored main follows its
failure path and exits 254, and that process scope is fully joined before
the next independent case. There is no retry against a failed transport.

## Observed physical identity

| Observation | Original | Fresh continuation |
| --- | --- | --- |
| Host process PID | 1834648 | 1834685 |
| Old real guest Worker | 3 | absent |
| Replacement real guest Worker | 6 | 3 in a different process |
| Public guest TID / RPC slot | 2 / 1 | 2 / 1 |
| CPU registration ID / endpoint | 2 / 2 | 2 / 1 |
| Current CPU row custody word | 2 | 2 |
| Guest completion / APC count | 37 / 1 | 37 / 1 |

Old original Worker 3's actual exit and terminate-Promise join precede the
replacement registration. The batch-5 snapshot has no WRKR chunk. The fresh
continuation instantiates a distinct physical Worker in a different pinned
process domain. Its Node thread ID happens to be 3; that number does not
identify the already closed original-process Worker 3.

The current endpoint token works with a normal `guest_write32` command and
the genuine APC/guest completion checks. The CPU row contains the actual
current link's token, not a restored logical endpoint counter. No TID-to-
endpoint mapping, counter rewind, forced CPU ID, heap guard change, or
shared-heap service skip was used.

## Admission RED and its exact meaning

The negative request is a bounded `guest_write32` of `0xdead5696` to the
fixture's dedicated sentinel, initially `0x5696abcd`. Each request travels
through the current owned link. Four separate requests change one supplied
identity claim:

| Supplied claim | Current | Negative value | Actual result |
| --- | --- | --- | --- |
| `endpointIdentity` | 1 | retained original replacement token 2 | exportResult; sentinel changed |
| `row` | current first row | next row (+32 bytes) | exportResult; sentinel changed |
| `slot` | 1 | 2 | exportResult; sentinel changed |
| `nativeEpoch` | registration count 2 | 3 | exportResult; sentinel changed |

In every case the shared registration header and current row are unchanged.
The sentinel changes before the test's explicit admission assertion stops
the scope. The native process exits 0 after the guest's deliberate exit 254;
the outer test exits 1. Neither native exit 0 nor cleanup success is counted
as admission success.

The endpoint 2 used here belongs to the now-closed original run's replacement
Worker. The original *pre-boundary* retired Worker had endpoint 1, equal
numerically to fresh endpoint 1. Module-local token equality across process
domains cannot establish transport identity or justify refusing the current
owner. No old transport was retained or contacted.

Source inspection explains the results: `handleMessage`'s `callExport` path
checks the export against outstanding thread-send reservations, resolves the
function and calls it. It does not consume `endpointIdentity`, `slot`,
`cpu`, `row`, or `nativeEpoch` as generic command admission credentials.
`nativeEpoch` here is an explicitly test-authored label for the shared
registration count; it is **not** an existing native protocol field.

Consequently these are actual runtime observations of ignored claims, not
successful negative coverage of the broker's `writerRegistered` validation.
They do not prove a retired caller can acquire the current Worker transport,
change registration authority, or impersonate another CPU. The current
owned transport remains the authority in this protocol. Actual malformed
registration receipt, membership, native epoch and process-domain
fail-closed coverage remains unproved by this test.

A passing proof of the stronger requested property needs an agreed existing
identity-bearing command seam, or a separately scoped protocol change that
defines those credentials and updates actual producers/consumers. Merely
checking optional test-only fields would produce a misleading green test.
No causal restore defect or narrow production repair was established, so
the task did not take ownership of guest-worker/endpoint production seams.

## Exact comparison and evidence limits

At batch 50, complete raw MEMM hashes differ:

- Original: `8cc37e209208cf152790afc1a3915f60177a54e5eb250d2c704534a6544108ff`
- Fresh: `bd1ac0ea68be89bf6beeaebdda7d8088db95092da0a5ddc3f7184c661e4af562`

The complete sparse-page expansion finds exactly one unequal byte, at the
runtime-resolved writer session base +0x44: original 2, fresh 1. All other
logical memory bytes, main GLOB and the complete WRKR chunk agree. Nothing
was masked, zeroed, narrowed, or declared bit exact. This new fixture does
not qualify the legacy 5680 snapshot. The separate trace-on MAIL 1-versus-2
post-restore `set_api_log` issue is untouched; no trace reset/control was added.

Each native scope records its base module, fixture and source hashes,
arguments, stdout/stderr EOF and wait result, process start identities, and
actual Worker exit/terminate joins. The snapshot META pins the base module.
The derived snapshot twin is reconstructed with the pinned preparation
implementation for recovery; this initial harness did not record a separate
compile-time hash of the prepared bytes. That limitation is explicit.
Native supervision is sampled process-group/pdeathsig custody, not a complete
fork census. No all-descendant or platform-parity claim follows from it.
All six native scopes have actual stdout/stderr EOF and wait completion;
all 23 observed infrastructure/guest Workers have exit and terminate-Promise
join receipts. The six target and six supervisor receiver start identities
are absent at seal. An initial post-runtime evidence audit incorrectly
concatenated per-observer logs; sorting their retained monotonic timestamps
corrected the public-suffix comparison without another runtime execution.

Only JavaScript syntax checks and the six new runtime scopes were run in
5696. Since the harness is RED, no code commit, fresh full build, expanded
5680/5664 regression matrix, or production causal reversion was performed.
Earlier producer build/test passes are prerequisites, not 5696 test results.
The notes-only commit uses explicit ownership; normal publication may remain
blocked by foreign shared-tree changes. No stash, reset, alternate publication,
or foreign repair is authorized by this result. All remote box fields are null.
