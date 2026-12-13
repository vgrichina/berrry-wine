# SetWindowPlacement shared caller input

SetWindowPlacement consumes six DWORDs: length at offset 0, showCmd at 8,
and rcNormalPosition at 28, 32, 36 and 40. Its scalar shared-heap reads
required each DWORD to fit within one live allocation. Adjacent independently
owned live allocations could therefore provide all 44 readable/writable caller
bytes while a consumed DWORD crossing their boundary failed.

A setter-private reader now gathers a shared DWORD through four authority byte
reads, loading the low byte then looping over the remaining three bytes.
Nonshared input keeps gl32. Exactly six call sites use the reader; no getter,
global memory helper, allocator or host changes are involved. Length rejection
still precedes the other consumed reads. Those reads still finish before HWND
admission and the position/show transactions enter guest callbacks. Flags and
both point fields remain ignored. No whole-structure gather or eager pointer
validation was added. This preserves current emulator behavior, including
foreign/desktop rejection and sparse pointer policies, without a new Windows
parity claim.

`test/test-setwindowplacement-valid-shared-input.js` uses a compact authored PE,
public imports, real guest callbacks, two independent 512 MiB memories and the
actual renderer registry. Independent byte stores and reads prove positive RW
authority over every byte of the complete caller input before each positive
storage case. The bounded matrix covers every consumed DWORD at cuts 1–3,
adjacent and rounded allocation layouts, actual TIDs 1–16 and worker receiver
rejoins, cross-process allocation access in both directions, local/foreign,
child/desktop, real retirement and numeric reuse. It checks const input and
allocation guards, all rectangle coordinates, show state, ignored flags/points,
return/error policy, caller code, stack guards and nonvolatile registers.

Fresh terminal scopes distinguish a genuinely missing byte in each consumed
field from valid split storage. Three additional terminal cases put the final
consumed DWORD across the end of the entire shared heap. After a fault, only external authority and
renderer/raw callback storage are inspected; guest execution is abandoned.
The observed byte-read prefix ends at the first missing byte, with no callbacks
or geometry/show effects. A separate control frees only the ignored point-field
allocation and still succeeds. Sparse PAGE_READONLY metadata remains readable
input; an unowned sparse pointer retains the zero-sink length rejection. Neither
control is counted as positive RW input, and no global permission policy changed.

The baseline passes ordinary input and fails valid splits in all six reads.
Exact source reversion must reproduce the byte-identical baseline module and
fail again. Candidate validation includes the full locked Node 24 build,
placement/getter/child/desktop/callback regressions, the load_pe caller gate and
causal mutations of each read, field/target/effect order, ignored reads, length
rejection and byte assembly. The older setter-length test changes only its
expected shared length trace from one scalar read to four byte reads.

Evidence and exact results:
`scratch/runs/setwindowplacement-valid-shared-splits-20261213T4852/`.
The initial ignored-hole harness attempted a second adjacent allocation group
after freeing a first-fit hole; that assumption failed and was corrected to one
independently proved hole control. Initial compile-helper modules lacked only
the inert region-layout custom section; their stamped baseline is byte-identical
to the canonical compiler output. Final validation uses canonical stamped bytes.
A baseline ignored-hole trace initially used candidate byte-read expectations;
the API succeeded and a dedicated scalar-trace mode corrects that harness-only
mismatch. The first full build rejected duplicated getter/setter helper bodies;
a generic loop also matched an existing file-time helper. The setter uses a
low-byte load plus the remaining-byte loop, without changing another API or census.
A retained prepublication candidate exposed a pool-edge regression: gl8 outside
the shared range reached the ordinary zero sink. The setter now calls shared
authority directly for every byte after selecting shared input, preserving the
original missing-byte fault at the pool end. This is a candidate correction,
not an additional defect claimed against published main.
No original games, browser, performance/Boat experiment, Wine reference or Windows
VM run is involved. CI remains unverified without an actual receipt.

Final canonical validation: 224 whole-matrix cases / 16,350 checks, including
144 split/rejoin calls and 36 cross-process storage calls. Eight fresh ordinary
missing-byte cases, three pool-end cases and two separate sparse controls pass.
All 16 focused regressions, the load_pe caller gate and the locked Node 24 full
build pass. Exact source reversion is byte-identical to baseline and RED; all
13 targeted mutations are RED. The canonical module grows by 85 bytes.
