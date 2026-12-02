# Chapters palette-table provenance, 2026-12-02

**BGCHAPTERS-CHVIDPAL-1122-20261202 remains open, narrowed to the loading
progress cap's source-rectangle/resource contract.** The null table is an
explicit result of an out-of-range guest MOS palette lookup. It is not evidence
of a failed host palette API or a palette allocation failure. No emulator fix
or new guest patch is justified by this investigation.

Evidence: `scratch/runs/20261202-bgchapters-palette-origin/`. Four fresh,
finite, supervised original-route diagnostic processes used existing guest
value probes, the prior retained module and its matching region mirror. All
exited 0 with `leaked:false`; this indicates native closure, not gameplay.
The original executable remains SHA-256
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
The module remains
`4f19a71d3996c8c91c465bec07b66437de933d57bbfa5fb634e70e113608eb66`.
Both maintained byte-verified transition patches remain enabled. Disassembly
and memory inspection serve only this Windows-emulator compatibility diagnosis.

## Observed initialization and lifetime

Addresses below are original guest EXE addresses or observed guest object
addresses, not allocator-placed WASM region bases. Probe histograms retain
hexadecimal values; source expressions and commands are preserved alongside.

1. The failing palette is embedded at `0x074fee56`, four bytes into render
   object `0x074fee52`. Constructor `0x7b6670` zeroes its first pointer, calls
   `0x7ca6e0` with type 0, and sets its color multiplier to `0x00ffffff`.
   The entry/exit probes observe that initialization: table 0, count
   `0xffffffff`, type 0. Type 0 does not allocate a palette; it expects an
   external table assignment. The allocating type-1 path is a different branch.
2. Setter `0x7cab29` assigns table, count and type directly from its arguments.
   For this object, its caller is always return site `0x7bcadc`. Fifteen
   assignments supply `0x0111c134`, count 256, type 0; one supplies null with
   the same count/type. The copy setter `0x7cab52` is never entered in this run.
3. The pointer comes directly from `0x787cb7`, called at `0x7bcab0`, using
   MOS resource object `0x084209a0`. The observed header is at `0x0111c11c`,
   palette base at header+24, block-offset table at `0x0111c534`, pixel-data
   base at `0x0111c538`. Fifteen calls use index 0 and return `0x0111c134`.
   One uses index 1 and returns 0.
4. The header declares width 8, height 8, columns 1, rows 1 and block size 64.
   At `0x787cdb..0x787ce2`, the guest compares unsigned index against
   columns×rows. The bad call observes EDX=1, index=1 and takes the explicit
   `xor eax,eax` branch. This is the specified behavior of that guest routine
   for those observed inputs. No Win32 API call lies in this lookup/setter path.
5. The setter then stores null; dispatcher `0x7ca9e3` calls conversion
   `0x7cc0dc`, which tests the pointer at `0x7cc269` and reaches the assertion
   branch `0x7cc26e`, push-1122 at `0x7cc275`. Conversion does not create the
   missing table. Its inputs are destination `0x8cdfd8`, depth 16 and flags
   `0x400001`. The same object has 15 nonnull conversion observations and one
   null observation. This is an assignment from an invalid block lookup,
   rather than an observed destruction/free of its earlier table.

## Original resource identity and index generation

A read-only KEY/BIFF inventory identifies locator `0x00b0040b` as **GTRBPCAP**,
MOS type 1004, entry 1035 in `data/Gui.bif`, offset 34,611,765, length 1,116.
Its SHA-256 is
`0f862c3e5903a503a9b02db15d7ca94d66d0b7160d5dcf8f50f1955a0ebb12b3`.
The observed resource object's locator agrees. Its dumped 24-byte MOS header
matches the original asset bytes. The resource has exactly one palette block;
no missing media or host palette-table allocation is required to explain null.
The parser at `0x787d9a` statically derives these pointers from that header;
its probe only observes a different resource, so this is not a dynamic claim
about the failing resource's initial parser invocation.

The 16-bit render loop is `0x7bc1a3`. Its selected tile renderer is
`0x7bc9af`; the latter calls the MOS lookup. For this render object, the caller
is `0x454f10` (call at `0x454f0b`), with surface index 0, destination X from
155 through 174, destination Y=408. At entry, the caller-supplied source
rectangle progresses through widths 46,48,49,50,52,53,54,56,57,59,60,61,63,64,65,
all with left/top 0 and bottom 26. The rectangle is already oversized before
entering the renderer; the matching probe at `0x7bc383` observes the same values.

At `0x454da8..0x454dc6`, the caller sets the source rectangle at `[ebp-0x3c]`
to `(0,0,progressX-109,26)`. It first uses that rectangle for a preceding draw
at `0x454e03`. The probe at its return `0x454e08` observes the
same increasing rectangle. The caller constructs a screen clip and passes
that same source rectangle to the cap draw at `0x454f0b`, on object
`[ebp-0xaa0]+0x1340` = `0x074fee52`.

At width 65, the render loop computes two columns by integer division and
remainder (`0x7bc41a..0x7bc453`), while the MOS header still declares one.
Its first row has bounds 0..1, block size 64 and image column count 1. The
first block index is 0; the second is 1. The second tile's temporary rectangle
has right=-56 (`8-64`), another consequence of traversing past this asset's
width. The index guard returns null before any palette API can repair it.
The ceil/helper result used for the image column count is observed as 1;
this trace does not implicate that floating-point conversion.

The next smallest unresolved contract is **why this loading-progress cap draw
uses the growing fill rectangle instead of a rectangle within GTRBPCAP's 8×8
extent**. Investigate the caller's cap-object/resource setup and intended source
rectangle semantics around `0x454da8..0x454f0b`, preserving the original asset
and code. These observations alone do not establish an original-game defect,
a media/version mismatch, an emulated API defect, or an interpreter defect.
If reference behavior becomes necessary, obtain a real Windows VM run; no
Wine reference was used. Repeating startup palette API triage will not answer
this narrower contract.

## Validation and retained preparation

The maintained compatibility-patch test passes. Task-local checks validate
all four native receipts/process closure, the probe relationships above,
original KEY/BIFF header identity, all 55 registered files (653,010,356 bytes),
module/mirror identity and unchanged canonical preparation/history bytes.
No production code or tracked test was changed, and no new full build was
needed for this docs-only investigation; execution intentionally retained the
prior full-build module. The probes disable optimized guest execution tiers;
their counts/values are diagnostic evidence, not performance qualification.

The prior `identities.json` remains authoritative for module/input/compatibility
patches and snapshot twins. Resource/loop/caller runs additionally record Git
revision, binary working-tree diff and loaded JavaScript hashes. The first run
started before the loaded-source observer was installed and has no exact
byte-at-load JS manifest; its observations are independently reproduced by the
later pinned runs. Recovery uses the prior module/mirror and original media,
these literal command vectors, Git plus the retained runtime diffs, and the
existing prior new-runtime patch. No source-tree or media archive was created.

The canonical recipe, acceptance input, preparation text and earlier blocker
are preserved byte-for-byte; `palette-origin-blocker.json` adds this narrowed
finding. Preparation is still accepted only with `allowPreparations`; measurement
is refused. No character creation, Prologue, responsive movement, snapshot
A/C/R, complete WARP, fullhash capsule or quiet-runner entry is claimed.
No CPU/FPS measurement, benchmark box, Wine, Python, workers or public deployment
was used. Box ID/state/expiry/create/delete/stop receipt are all null.
