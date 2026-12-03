# Cave Story original loaded-stage fields, 2026-12-03

**The original loader selects PXA from record offset +0 and PXM/PXE from
offset +0x20, using stride 0xc8. Guest DWORD `0x4a57f0` records the last
successful loader argument. A bounded identity read is specified below;
no stage value at 4327→4328 is known or inferred.**

Run: `scratch/runs/20261203-cavestory-original-loaded-stage-probe-static/`.
This disassembly is Windows 98 WebAssembly emulator compatibility work on
original game bytes, not security research. Only this note changes in Git.
Read CLAUDE, current board, re-notes README, [current execution](cave-story-current-execution-20261202.md),
[geometry blocker](cavestory-original-ledge-landing-geometry-static-20261203.md),
[support observation](cavestory-original-support-release-observation-20261203.md),
workflow, memory-map and evidence guidance. Existing media was read in place.
No assets, screenshots, controllers or runtime state were examined to guess a stage.

## Original byte and address qualification

`test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe` is 1,478,656 bytes,
SHA256 `e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`,
PE32 ImageBase `0x400000`, verified before and after the finite audit.
All addresses below are **original guest VAs**, never moving emulator regions.
A future observer must requalify the loaded original and actual module base;
translate guest reads through the current guest mapping, never a copied WASM
region base. For a qualified relocation delta D, use original VA+D consistently.
The retained support run's delta=0 does not qualify a future run.

| Original span, exclusive end | Exact file correspondence |
| --- | --- |
| Loader `0x420be0..0x420ed4` | `.text`, file `0x20be0..0x20ed4` |
| Filename formats `0x48c7d4..0x48c80c` | `.rdata`, file `0x8c7d4..0x8c80c` |
| Selected record region `0x4937b0..0x4981e8` | `.data`, file `0x937b0..0x981e8`, 19,000 bytes |
| Initialized `.data` `0x48f000..0x49a000` | file `0x8f000..0x9a000` |
| Remaining `.data` `0x49a000..0x4be048` | virtual zero-fill; **no original file offset** |

The identifier `0x4a57f0` (4 bytes), asset-root buffer `0x49e220`
(bounded read 260 bytes), map pointer `0x49e480` (4), attribute buffer
`0x49e484` (256), and dimensions `0x49e586`/`0x49e588` (2 each)
all lie in that zero-fill tail. The audit checks their virtual extents and
the exact instructions naming them; it does not pretend their initial zeroes
are runtime observations or map their RVAs into unrelated file/resource bytes.

## Selection and update order

Loader entry **`0x420be0`** takes four 32-bit cdecl arguments: stage index,
event argument, tile x, tile y. The stage argument is `[EBP+8]` after its
prologue, or `[ESP+4]` at entry. `0x420c25` multiplies this full DWORD by
`0xc8` and adds **`0x4937b0`**. There is no 8/16-bit truncation and no stage
range check in this loader. The strings are inline arrays, not pointer fields:

| Selection | Exact original evidence | Constructed loader-relative name |
| --- | --- | --- |
| PXA / tileset | `0x420c68..0x420c97`: `0x4937b0 + index*0xc8`; format `0x48c7e8` | `stage\\<tileset>.pxa` |
| PXM / map | `0x420caa..0x420cd9`: `0x4937d0 + index*0xc8`; format `0x48c7f4` | `stage\\<map>.pxm` |
| PXE / entities | `0x420cec..0x420d1a`: **same map field**; format `0x48c800` | `stage\\<map>.pxe` |

Both arrays have 32-byte structural slots (+0..+0x1f and +0x20..+0x3f).
The loader uses C strings, with no explicit 32-byte string bound. The audit
verifies a nonempty NUL-terminated value within each slot for all 95 consecutive
records in the bounded region. It retains lengths and selection hashes, not a
map-name catalogue. The next table at `0x4981e8` contains pointers, indexed by
the adjacent music-selection function at `0x420f14`. Thus **0≤index<95** is
a conservative, structurally verified observer bound. It is not a guard the
original loader enforces or a symbol-derived declaration of the array length.
Any other value must stop the read, without widening into neighboring data.
Record 94's two slot addresses are `0x498120` and `0x498140`.

The loader first changes player position (`0x420c05`), then attempts the
tileset image, PXA, PXM, PXE, TSC and additional resources, in that order.
It accumulates failures in local `[EBP-0x1c]`; it continues attempting resources
after a failure. At `0x420e55` a nonzero failure aggregate returns EAX=0 via
`0x420ec8`, **without updating the stage identifier**. After the aggregate
passes, further initialization calls run; only at **`0x420ebd`** does the
original write `[0x4a57f0] = stage_argument`, then set EAX=1 at `0x420ec3`.
The common epilogue begins `0x420ec8`; RET is `0x420ed3`.

The finite executable-byte xref scan finds three literal references to
`0x4a57f0`: read `0x414b03`, save read `0x41d103`, write `0x420ebd`.
Bounded disassembly confirms these candidates. This is not a proof against
arbitrary indirect writes. Four direct rel32 loader callers are confirmed:
`0x40f766` (fixed initial call; does not test the result), `0x41d419`
(restore), `0x41d59a` (new game), and `0x422e09` (script transfer).
The latter three test EAX and take failure paths on zero. Static initial/new
game arguments are deliberately not used to infer the retained candidate stage.

PXM loader `0x413770` forms `<asset-root>\\<argument>`, opens it, reads width
and height into the signed16 fields above, and reads width*height bytes through
the map pointer. PXA loader `0x4138a0` similarly forms its path and reads
256 attribute bytes. PXE loader `0x46eb50` forms the same root-prefixed path
before its entity-record work. The root is constructed at `0x412485..0x4124c6`
from the executable directory plus `\\data`. These are selection/loader facts;
no PXM, PXA or PXE was opened or parsed by this task.

## Minimal future passive tuple and guards

For **relative asset selection identity**, the minimal self-contained selected
record tuple is **68 guest bytes**, captured synchronously at one qualified
normal-movement entry `0x4156c0`:

```
S = { id: u32le[0x4a57f0],
      tileset: bytes32[0x4937b0 + 0xc8*id],
      map:     bytes32[0x4937d0 + 0xc8*id] }
```

Check `id<95` before computing or reading the two ranges. Require a nonempty
NUL within each 32-byte slot; retain raw bytes and compare both whole slots
with the exact original file's selected row. Decode only through the first
NUL; do not extend a read to find a terminator. The selected pointers are
derived from the bounded index and need not be separately sampled. No third
PXE string or guessed stage name is needed.

For **complete path identity**, append `bytes260[0x49e220]`: **328 guest bytes
total**, with an in-bound NUL and a qualified unchanged executable-directory/
manifest mount. That yields the exact root plus the three relative names.
Without root qualification, report only relative selection. File content
identity additionally requires the existing original-media hash/mount checks;
these tuples do not hash loaded buffers or prove every read completed. The
original leaf loaders do not validate every returned fread count.

Mandatory validity/transition guards:

1. Recheck original PE/code identity, actual load base, selected-row bytes and
   readable guest mappings in the same live process. Capture the ordinary
   consumer sequence/bracket, entry PC and `[ESP]` return (expected normal
   caller return `0x416969`, whose call is at `0x416964`). Attach S to that
   consumer record, not a later unrelated parked sample. Reuse existing
   consumer metadata; no contact/jump predicates are redefined here.
2. Require a passive **successful-load witness** before accepting S as loaded
   identity: a matched ordinary loader entry/exit, argument id, exit EAX=1,
   and committed `[0x4a57f0]` equal to that argument. A witness at common
   epilogue `0x420ec8` must distinguish EAX=0 from 1. Capture the argument at
   entry or `[EBP+8]` while that frame is valid; never treat epilogue `[ESP+4]`
   as an entry argument. The EAX=1 assignment precedes the epilogue and follows
   the identifier write. No forced call or guest marker is required.
3. Keep a host-side transition serial from ordinary loader entry, including
   failed and same-id loads. Between the accepted success witness and S,
   require no newer unmatched entry/failure or unobserved interval. A failed
   load can partially replace buffers while leaving id unchanged; a same-id
   load can do so too. Stable id twice, positive dimensions, nonzero map
   pointer, or “outside the loader right now” cannot replace this guard.
4. Read while the emulated execution is quiescent, or in one synchronous
   consumer callback before guest execution resumes, with no other guest
   instance mutating these fields. A two-phase parked read is acceptable only
   if no guest step occurs between index and selected-slot reads. Otherwise
   reject the sample; an id-before/id-after comparison cannot rule out ABA.
   Require root/selected-slot qualification unchanged since the witnessed load.
5. Bound a future observer in advance: at most 8 loader entry/exit pairs and
   128 consumer tuples in the authorized route window, no rearm/reset. Stop
   on unreadable data, out-of-range index, mismatch, unmatched transition,
   dropped/capped record or missing provenance. Exhaustion is UNKNOWN, not
   proof of no transition. These are proposed bounds, not an installed probe.

Optional subsequent geometry qualification may add the map pointer (u32),
width/height (signed16 each) and qualified PXA bytes; these are not needed to
select names and do not resolve transition ambiguity. This task specifies no
map-cell read, extent, landing interval or input sequence.

## Remaining runtime evidence and finite checks

There is **no new runtime value**. The retained 22 support tuples contain
neither S nor the root nor a successful-load/transition history. The exact
missing evidence is a future normal route's qualified successful-load witness
and transition coverage, plus the same-consumer S (and root qualification for
full paths) at the phase of interest. That future observation cannot retroactively
prove the historical stage at 4327→4328 without an independently matching
retained stage record. Screenshots, static defaults and player coordinates
are not substitutes. Original loaded buffer contents remain unmeasured.

Finite verification:
`node scratch/runs/20261203-cavestory-original-loaded-stage-probe-static/inspect.cjs`.
It independently parses PE headers/sections, checks 18 exact instruction-byte
assertions and 9 strings, validates the 95 selected-field pairs and observer
index boundaries, and retains 12 bounded disassembly spans (1,948 code bytes
in total), their exact file offsets/hashes, and reference pins in `audit.json`.
Table SHA256:
`36aec3f58ce79aaa351a72eeb6df7f7c5300c9660f4b2fe0921f296aaeb82dcf`.
The byte-scan xref tool's printed instruction starts are heuristic for some
immediates; conclusions use instruction-aligned bounded objdump output and
the exact byte assertions. One preliminary xref command named a nonexistent
EXE path and exited 1 without analysis; the supplied exact original path was
used for every successful check. No automatic-review rejection occurred.

Fresh discrete /home free-space checks require at least 6,000,000,000 bytes;
any sampled breach stops work without polling. Evidence stays below 1MB.
No source change, build, game/browser/emulator/WASM, replay/WARP, timing,
Boat, download, media/module/snapshot copy, guest write, forced call, patch,
old controller, cleanup mutation or worker occurred. No locks or emulator
slots were acquired. Box ID/state/expiry/create/delete/stop receipt are null.
Only the explicit own-note path is committed with this run ID, followed
immediately by strictSSH pull/push. Artifact/reference hash readbacks and the
own-note patch are retained; `result.json` is written last. The owned finite
board watcher is stopped, ownership is released, and this single task stops.
