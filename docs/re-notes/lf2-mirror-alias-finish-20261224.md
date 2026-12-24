# LF2 mirror/alias finish: FULL passed, focused runtime stopped by disk floor

The proposed mirror/alias source **compiled in the normal physical locked FULL**
with Node 24.18.1 and NODE_OPTIONS unset. It is still **unaccepted, uncommitted
WIP**: the first focused test was terminated by the unchanged 6,000,000,000-byte
disk guard before it reported a completed matrix. The other eleven focused
jobs never started. Only this findings note is published. No functional repair,
Windows reference equivalence, observed LF2 mirror call or performance gain
is claimed.

Evidence: `scratch/runs/P0-P2-lf2-mirror-alias-finish-20261224/`.
Fresh dispatch was 02:43:56Z, with a 03:58:56Z assignment deadline. Guardian
1250565/start190623311, ROOTTTY97399 and its 05:43:14Z expiry were verified.
This task concerns Windows 98 emulator compatibility through authored x86 COM
calls. The new fixture uses an authored PE, with no original game, capture,
replay, benchmark, real-user input capture, Wine run or spawned worker.

## Implementation completed before the first build

The inherited mirror draft selects horizontal/vertical reflection through
DDBLT_DDFX, validates DDBLTFX, and reflects source offsets after the existing
nearest-neighbor calculation within the original rectangle. Clipping and clip
holes retain that anchor; source bounds and source/destination key ranges
retain their existing predicates. BltFast passes zero effects. The three
existing literal mirror tests and their expected pixels are unchanged; their
published-control failures were not rerun here.

The new authored alias changes use an i64 backing-extent intersection test.
Distinct caller-owned surface bases, or unequal pitches, route overlapping
Blt views through the scalar path even without a mirror. A snapshot is used
unless the alias is an equal-base, equal-pitch, unmirrored translation with a
safe traversal order. The snapshot byte count is checked before narrowing to
the allocator request; allocation failure returns E_OUTOFMEMORY before pixel
writes. Ordinary software-cursor restore/save heuristics are bypassed for
reflected copies. These are compiled implementation intentions, not completed
runtime proof.

The independent fixture constructs a reflected immutable source grid, samples
it with BigInt ratios, and checks complete destination bytes and padding.
It retains 1,632 regular cases across 8/16/24/32bpp, four axis combinations,
created/caller-backed surfaces, clipping, keys, ratios and self-aliasing. It
adds 864 cases using distinct COM surface objects over overlapping caller
allocations: offsets in both directions, equal/unequal pitches, a shared base
with unequal pitches, and byte-misaligned offsets. The oracle computes the
entire allocation from pre-call pixels, permitting only the destination's
specified writes even where one view's padding aliases another's pixels.

A non-shipping compiler overlay replaces only the snapshot allocator call,
returning NULL while armed and otherwise delegating to the actual heap
allocator. It is authored to check 864 allocation failures for the exact
HRESULT, unchanged backing/inputs, and exactly one complete-source request,
then repeat the same calls with the fault disarmed against independent pixel
expectations. No production fault hook is added. Neither this fault matrix nor
the production matrix completed in this assignment. Syntax, fragment balance
and discovery in the unit tier passed before the build.

## Microsoft contracts consulted

Microsoft's [Blt](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-blt)
selects dwDDFX through DDBLT_DDFX and permits stretching.
[DDBLTFX](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddbltfx)
defines the two reflection axes.
[DDSURFACEDESC2](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddsurfacedesc2)
defines caller-supplied storage and pitch members.
[DDCOLORKEY](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddcolorkey)
and [SetColorKey](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setcolorkey)
define source/destination color spaces;
[SetClipList](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawclipper-setcliplist)
applies the attached clip list to Blt destinations. The authored tests preserve
the emulator's existing sampling rule; no real Windows rounding or allocation
failure reference was obtained or inferred from Wine.

## Exact single attempt and blocker

At 02:48:58Z, FULL was admitted with 6,070,243,328 free disk bytes and
4,915,032,064 available RAM bytes. The supervised command held the physical
build lock and heavy-runtime lease. It exited 0 at 02:49:20Z, with no tracked
leak. The retained module is 2,954,775 bytes, identified in `attempt.json`.
The build's sampled disk minimum was 6,070,071,296 bytes.

The first focused scope was admitted at 02:49:20Z with 6,067,109,888 free disk
bytes and 4,886,982,656 available RAM bytes. Its independent disk monitor
observed 5,995,900,928 bytes at **02:49:23.289Z**, sent SIGTERM, and closed the
scope at 02:49:23.305Z with no tracked leak. The test log is empty. Intermediate
case progress is unknown; no completed matrix, expected-pixel result or fault
coverage is claimed. This is a resource termination, not a reported pixel or
HRESULT assertion failure. Disk-growth causality is unknown. The attempt ended
without retry, polling for renewed admission, floor/budget changes or manual
cleanup/recovery.

## Recovery and publication boundary

Initial Git HEAD is `d5730e01747cd128c9b14ecb8f6f3fd9f6599717`.
The tested sampler-free source SHA-256 is
`50473f2acc74434ee173c923ab39d51aca6c5b664d9f652e5160bb6eae56564e`.
`mirror-alias.patch` recovers it from that HEAD. The final shared source,
including the restored unaccepted sampler, has SHA-256
`928de04a7ea8b885c025f76bd4d6959fd9b0fb60b210d1b99b6eea58d6b9a0e7`;
`combined.patch` recovers it directly. `new-test.patch` retains the new fixture.
`restoration.json` and `recovery-verification.json` record checked recovery.

The exact original inherited sampler is recoverable from
`before-inherited-sampler.patch` and the initial HEAD, with SHA-256
`b9052bf54e88e786af76ee468f5e1738ec35247e07359d63daa4eb1687f977d0`.
Its authored stepping code is restored in the combined shared source, and
`test/test-directdraw-range-copy-sampling.js` is unchanged. All sixteen foreign
tracked diffs are byte-identical to entry; held work was not adopted. No stash,
reset, worktree or source-tree snapshot was used. Source and the new test stay
uncommitted. A fresh authorized task must finish focused acceptance before
publishing any source or fixture.

All recorded build/test process identities are absent, owned leases are free,
and the board watcher is joined at closeout. ROOT's guardian is untouched.
No box was created: box ID, state, expiry and stop receipt are all null.
`result.json` is written last after publication, recovery verification and
cleanup checks.
