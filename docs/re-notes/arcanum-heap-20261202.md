# Arcanum loading backing exhaustion, 2026-12-02

Task `ARCANUM-HEAP-20261202`, under `T-c2cdfca7`. Evidence is in
`scratch/runs/20261202-arcanum-heap/`; earlier evidence is preserved separately.
This is Windows 98 emulator compatibility engineering using the original demo
and ordinary guest input. No Wine reference, media replacement or fetch.

The earlier 15,000-batch census contains 296 disjoint sparse mappings totaling
301,977,600 bytes in the 301,989,888-byte primary backing pool. Sorting every
backing interval finds no overlaps and no interior gaps: the only free extent
is the 12,288-byte tail. There are 287 one-MiB mappings. This is actual backing
capacity exhaustion, rather than a failure to find space fragmented between
backing mappings. Free blocks inside retained heap arenas are a separate issue;
the mapping total does not imply every byte is live guest payload.

`host.js` already implements an app-specific larger fixed memory with a
2 GiB / 1 GiB / 512 MiB browser fallback ladder. The CLI honors the same
`bigMemory` registry flag by default and lets an explicit `--memory-mb` override
it. The existing sparse allocator uses the extension above the declared
512 MiB region map, reuses released extents and splits commits when needed.
No speculative allocator alteration is needed to evaluate that mechanism.

The fresh default-memory run independently reaches the same failure at batch
15,000. Its read-only arena census reports 287 sparse heap arenas reserving
300,535,808 bytes, but only 2,436,384 live charged bytes; 279 arenas have zero
live charged bytes. All heap arenas together charge 15,288,832 live bytes.
Thus a fully live 288 MiB guest demand is **not** established. The existing
`heap_arena_release_free` intentionally releases retired single-block arenas
and retains carved arenas, because other instances may still own private
free-list links. `heap_sparse_rewind` proves ownership only for the current
arena. Enlarging memory is evaluated as a workaround for retained backing,
not as a reclamation fix or a claim that the original inherently needs 2 GiB.

The only runtime configuration change is `bigMemory: true` for
`arcanum_demo`, using the established extension mechanism. The foreign Caesar
III registry hunk is preserved byte for byte; the shared registry file and its
new anchored review metadata remain explicitly uncommitted WIP so no foreign
change is included in this worker's commits.

`test/test-arcanum-memory-profile.cjs` retains the measured mapping sizes as
small constants, without reading ignored evidence. It commits that demand on
both memory profiles, checks the next one-MiB request is refused on 512 MiB
and succeeds in the extension on 2 GiB, and checks both ends of all preceding
mappings remain intact. This is a functional regression, not a performance
measurement.

The changed original used the registry default, with no `--memory-mb` override,
and the same canonical module SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
`--snapshot-control` prepares its state-export twin, SHA-256
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`;
both exact module files and the preparation method are retained.
It reached batch 29,703 without an allocation refusal, rather than exiting at
15,666. At 19,702 its 933 disjoint mappings hold 916,000,768 bytes, including
614,023,168 extension bytes. Of 865 sparse heap arenas, 835 are empty and
retain 875,560,960 bytes; sparse live charge is 23,013,432 bytes. None of those
empty arenas has the single-block shape eligible for safe release. The arena
table has 923 records, below its 1,024 limit. The final mapping count is still
933. This resolves the measured primary-backing capacity refusal in this run;
it does not repair carved-arena retention.

Only the 2 GiB CLI profile was exercised on the changed original. The retained
916,000,768-byte mapping demand exceeds the 1 GiB fallback's theoretical
288 MiB primary plus 512 MiB extension capacity. The browser fallback ladder
therefore remains a practical limitation, not an assurance that smaller hosts
can finish this loading phase. Browser gameplay was not tested here.

**Remaining runtime failure:** every reviewed capture at batches 16,100,
16,400, 16,702, 19,703 and 29,703 is entirely black. Ordinary Escape down/up
at 16,400/16,402 does not reveal a menu. The main window remains live, exclusive
fullscreen, 800×600 guest presentation into a 640×480 host capture; there is no
native dialog. Read-only samples see EXE `0x50f2c8` comparing an art filename
containing `art\\interface\\hoverover.art`, and loaded Miles DLL `0x9726b4`
(original DLL VA `0x211136b4`). Registers change after one batch, so these
samples do not prove an interpreter hang or identify the black-screen cause.
The final renderer surface-write sequence is 38; D3DIM GPS reports 260 draws
and zero presents. These are diagnostic counters, not a frame-rate result.
The ordinary control quit closes the native supervisor with exit 0 and no
leaked processes; this is a failed startup qualification, not gameplay success.
That process scope is closed permanently.

Snapshot support was armed on the changed original and coordinated through
the board with `snapshot-runtime`. No gameplay scene was reached, so no
gameplay snapshot, restore qualification, WARP capture, presented-frame
denominator or either-engine CPU number is claimed. The existing suite recipe
is untouched. The next investigation should collect an API/guest-call census
around the black startup phase and distinguish continued asset initialization
from an audio/timer or presentation wait; no second allocator change was made.

The measured-memory regression and five other focused allocator tests pass.
The extension-churn test initially fails only at its twelfth guest range,
`0x80000000`, which `guest_read/write` correctly reject as kernel space. Its
fixture now alternates two legal released ranges, retaining all twelve churn
cycles and data-preservation assertions. That corrected test passes under the
required fleet lock with a finite 120-second timeout. All seven focused memory
tests now pass; the original failed fixture log remains retained. The locked
full build passes and produces the same module hash as the tested original.

Only the owned memory regression, fixture correction and this note are included
in the worker's commit. The Arcanum registry hunk and its anchored review
metadata are named WIP, preserved separately in the evidence; the registry's
foreign Caesar III hunk is not staged or committed. The strict pull/push
publication command and its actual outcome are retained in the run's
`publication.json`. No foreign conflict is resolved by this worker.

No external box was created: ID, state, expiry and stop receipt are null.
