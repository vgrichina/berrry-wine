# MDK2 retained-bound capture input, 2026-12-02

Task `T-797f7d86`; evidence `scratch/runs/20261202-mdk2-retained-bound-sync/`.
This is original Windows 98 game compatibility/performance engineering in
Wine Assembly. The change concerns host input capture; no guest, startup,
controller, renderer or interpreter behavior is changed.

The predecessor's `5fdb7c1e1` two-batch FULL replay passed, but its original
50-batch recording failed at event 474181, word 44364387, after batch 5558:
`d3d_software_retained_bound(30967156)` returned `0x25450` instead of `0x2ba32`.
Those process scopes remain permanently closed. This investigation uses
separate finite ordinary snapshot/replay scopes and references the immutable
original files in place.

## First missing input and ordering

The historical host dependency hashes, original media, base module, snapshot
twin, S5556, input and retained five-segment WARP match their predecessor pins.
The twin regenerates byte for byte from the retained base. These checks prove
artifact equivalence, not compiler-source admission; the provenance limitation
below prevents gameplay or benchmark qualification from this historical run.
No current WAT build is executed in the historical game run.

A fresh three-batch host observer found the first uncovered `Device.copy`
in batch 5558, after export sequence 59303. This packs 156 vertices at stride
64 into a new 9,984-byte allocation. The retained original log gives:

| Export sequence | Operation | Observed value |
|---|---|---|
| 59301 | `guest_alloc(9984)` | guest pointer 15545036 |
| 59302 | `guest_to_wasm(15545036)` | byte offset 11424460 |
| 59303 | `guest_to_wasm(15555019)` | byte offset 11434443 |
| between calls | `Device.copy` writes the packed vertices | SHA256 `b0b6ef61e138bfbf2afb85e00cc84e415264bbe6679400080cf828d2e1875ce7` |
| 59311 | `d3d_software_create_deferred(31991620,0)` | context 30967156 |

Both observed mapping endpoints establish an exact contiguous allocation.
Its chunk is absent from the calibrated 49-chunk seed. No MEM record overlaps
this vertex allocation between the mapping and constructor. An independent
strict replay observer reads different bytes at the constructor boundary:
SHA256 `b7a97989f1ba3f95f37802294575f6a79ec01e483d42ac38ea4995744b08913b`,
with the first differing byte at offset zero. The first 32 replay bytes are
zero. The original constructor descriptor and export arguments match.

`Device.prepareBatch` calls `copy(packed, ...)`, writes the descriptor, and
calls the deferred constructor. The constructor copies each source vertex
into its owned setup buffer before returning (`src/09ah-d3d-software.wat`,
the deferred `$snapshot` loop). Later `prepare_step` calls consume that copy.
The first observed context difference appears at sequence 59350: original
primitive counts at context offsets 36/48 are 24; replay has zero. The same
strict retained-bound result failure follows. This establishes a missing
host vertex input before preparation; changing the retained-bound consumer
would conceal the capture error.

## Recorder correction

`--replay-export-scan-allocations` extends bounded export coverage from
runtime host allocations. The CLI supplies the allocator/map names, and the
recorder validates their signatures and observes allocation sizes and both
mapping endpoints. Only an observed contiguous in-memory mapping adds chunks.
It makes no extra exports and retains the seed for snapshot-resident buffers.
Coverage grows conservatively through frees/reuse. A new chunk is not absorbed
with the mapping export's old range; its next pre-export scan captures pending
host bytes. Every argument, result, call count, END and full-memory hash check
remains in force.

The focused synthetic models two calibrated allocations followed by a third
allocation in a new chunk, copied and consumed inside a host import. Static
two-batch capture passes; static three-batch capture fails at consumption;
allocation-aware capture passes FULL with the same counts and end memory as
full scans. A missing second mapping endpoint still fails. A pending host
write made before the second mapping remains captured. Invalid contracts
refuse before recording. Nine focused checks pass, alongside the existing
seven bounded-export, eight writer and seventeen segment checks.

## Verification status

The coordinator's board gate at 12:00:51 UTC identifies unresolved compiler
provenance for the historical base `c343bec4…`. Its associated
`actual-start-identity.json` names DirectX source SHA256 `e5fa6a0d…`, the
task-excluded GetCaps work. Matching module/twin bytes and a runtime source
manifest do not establish which compiler inputs produced that module.
No recovery, further historical execution or GetCaps work is attempted.

The corrected calibration/full-window queue was stopped before runtime
admission: no corrected recording or replay was launched. The earlier finite
three-batch original observer and two exact strict-failure observers completed
before the gate, exited zero with no leaks, and remain diagnostic evidence
only. Their rendered Kurt/health-100 image is not accepted current gameplay
qualification. The recorder correction is independently supported by its
synthetic full replay and strict negative controls.

Outcome: **preparation only for MDK2**. The requested original 50-batch,
10,000-guest-ms window has no accepted corrected FULL replay. Canonical
preparation files remain unchanged, no immutable measurement recipe or quiet
queue entry is created, and no CPU/performance claim is made. A separately
admitted original snapshot and the entire requested window must pass before
qualification. No benchmark box is created: box ID, state, expiry,
create/delete times and stop receipt are null.

Scratch harness limitations are retained: an initial read-only grammar parser
lost a PAGES position increment and was corrected before the ordering audit;
nonblocking slot attempts that acquired no lock launched no runtime scope.
An initial queue-stop selector compared an absolute script path with a
relative argument and found no PID; resolving the argument identified and
stopped the queued launcher before admission. This did not launch a runtime.
