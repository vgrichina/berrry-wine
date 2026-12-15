# Caesar III placement cause 5916 — retained evidence only

**The last preview at the clicked point is red, not green.** The independently
hashed, personally viewed `5908/guest/housing-green-review.png` shows a green
housing preview after move **(328,495)**. The later
`housing-adjacent-review.png`, after move **(358,505)**, shows a red diamond
overlapping the existing road. The single placement down/up was at **(358,505)**.
This corrects the green-at-clicked-site interpretation in
[5908](caesar3-occupied-housing-5908-20261214.md); its other observations remain
unchanged. No event-time terrain/consumer channel survives, so an invalid site
is the leading explanation, not a proven executed rejection branch. No
emulator defect or runtime fix is established.

This is bounded Windows 98 emulator guest UI/input compatibility work.
Read-only inspection of the registered original executable and bundled guide
serves only to learn emulator requirements, with the original proprietary game
and license preserved. No game code/assets/configuration changes, guest writes,
forced calls, patches, new original, placement retry, replay, snapshot restore,
browser, Wine, remote box, worker or agent ran. Only this note is tracked.

## Verified inputs and retention limits

Before interpreting retained events/images, `verify.cjs` checked all **174**
5908 artifact SHA-256/length entries, all **114** installed media entries, and
all **7,867** immutable source-pin entries against Git objects at LOCAL main
`31f034862ae711539271dc818e4ed04bf4be87a5`. The old artifact manifest itself
matches SHA-256 `92ed548f62e69148589de927406e02769a3ffadc7e6383fd500f2536d971ce49`.
These include exact command, stdout dispatch trace, command/reply timeline,
selected PNGs, runtime inventories/ledgers and canonical module. The retained
module is 2,842,072 bytes, SHA-256
`2ff19c7760ed2dc2d361922f03d6b66bda53f75ba1f1793c596cdfb1bcf681d6`.

Registered `test/binaries/candidates/caesar-3-demo/installed/c3.exe` is
1,343,488 bytes, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
It matches the published installed identity in `sources.md`; the complete
`rome1.wav` identity also matches. Historical full-media/DLL manifests remain
absent; this does not promote fresh DLL pins to historical equality. The four
extra installed entries and five Win98 oracle families were not changed.
The known late-event ledger coverage limit and outer launcher 143 UNKNOWN
remain unchanged; the original's native exit 0/EOF/two Worker joins are
separate retained facts. No new runtime or cleanup qualification is claimed.

PE headers declare base **0x400000**, entry **0x4f84b0** (also the retained
loader's entry). Sections, as RVA/virtual size/raw offset/raw size:

| Section | RVA | Virtual size | Raw offset | Raw size |
|---|---:|---:|---:|---:|
| .text | 0x1000 | 0x1044ea | 0x400 | 0x104600 |
| .rdata | 0x106000 | 0x1346 | 0x104a00 | 0x1400 |
| .data | 0x108000 | 0x361f68 | 0x105e00 | 0x20000 |
| .idata | 0x46a000 | 0x1587 | 0x125e00 | 0x1600 |
| .rsrc | 0x46c000 | 0x1d26 | 0x127400 | 0x1e00 |
| .reloc | 0x46e000 | 0x1e664 | 0x129200 | 0x1e800 |

All instruction/data addresses below are original **guest PE VAs**, never
guessed WASM regions. Static globals in virtual-only .data have no retained
event-time values. Checked aligned excerpts and 2,166 bytes in 30 bounded
ranges are retained as gzip plus range hashes. Exploratory mid-instruction
listings were discarded as evidence. Literal xrefs were checked against
aligned instructions; notably the scanner's 0x4a82b4 hit is inside the actual
`mov [ebp-0x28],0x402315` at **0x4a82b5**.

## Actual gesture and observations

The public snapshot at batch 82037 establishes main/focus HWND **0x10001**,
process1000/TID1, live generation1, no capture/modal window then, native client
(0,0,800,600), and identity 800×600 canvas mapping. Later scalar probes retain
the same visible window/current HWND. Each placement dequeue-route row has
focus HWND0x10001 and delivery HWND0x10001. A separate foreground API value,
event-time capture/modal state and live WNDPROC pointer were not recorded at
purchase; current renderer HWND is not a substitute for those values.

| Observation | Actual retained batch |
|---|---:|
| Housing control (630,316), down/up dispatch | 367645/367989 |
| Move (328,495) scheduled; green PNG | 621050; 633984 |
| Move (358,505) scheduled/dequeued; **red** PNG | 713216/713218; 724716 |
| Same-point move scheduled before click | 761458 |
| Down scheduled; WM_LBUTTONDOWN dispatched | 761927; **761964** |
| Up scheduled; WM_LBUTTONUP dispatched | 762612; **762665** |
| Post-up scalar probe | no batch returned; request 11:44:02.155Z |
| Panel move (740,450) scheduled/dequeued | 775342/775396 |
| Pointer-away final PNG | **791802** |

Actual down/up carry wParam1/0, lParam **0x1f90166 = (358,505)**. Their
dispatch guestMs are 605021644/605600169, a service-clock difference of578525;
this is not host hold duration or a count of city input samples. The command
timestamps are 11:44:01.995Z/11:44:02.150Z, about155ms apart. Distinct701-batch
dispatches do not prove an intervening city sample. The immediate post-up
probe has renderer buttons0 and inputQueue1; the later pointer-away probe
has buttons0/queue0. Neither includes guest sampled edges or build results.

Personally viewed final PNG shows treasury2000/pop0/October500BC and no plot
at the site. The earlier red-at-clicked-site PNG shows treasury2000/pop0/
September500BC. Housing selection is supported visually, but its event-time
action enum, map tile, terrain/building state and construction return remain
unrecorded. The bundled installed readme distinguishes allowed previews from
red forbidden-site diamonds (lines61–65); a preview is not purchase proof.
P dispatch without a qualified pause does not diagnose keyboard or clock.

## Bounded original input/construction chain

The normal class setup at **0x4a82ae–0x4a8309** constructs the ten-DWORD
WNDCLASSA at EBP-0x2c: style at+0, procedure at+4, class/window extras at+8/+12,
instance at+16, icon/cursor/brush at+20/+24/+28, menu/class pointers at+32/+36.
RegisterClassA's IAT slot is0x86a790. Its procedure is thunk **0x402315 →
0x416266**. The procedure reads message at EBP+0xc; the bounded six-entry table
at0x416ac1 maps0x201/0x202 to **0x416552/0x416541**. Those bodies respectively
OR1/AND0xfe into byte **0x580a06**, then jump to the common exit. They do not
call construction. Dispatch entry proves neither this store nor its return.

Sampler **0x4a77be** calls GetCursorPos, saving its declared POINT's two DWORDs
from EBP-0x1c/-0x18. Previous sampled left-held is copied from byte0x57eadc
to byte0x5809b1 at0x4a78a1. At0x4a793c it resets edge/held fields, then reads
0x580a06&1 into current held **0x57eadc**. At0x4a79f5–0x4a7a45 it compares
previous/current and sets byte **0x580e14** on press or **0x57eae8** on release.
Thus down+up before the next sampler can leave no left edge. This mechanism
does not prove that occurred in5908. The general89 renderer-hold checks are
not a test of this original game's sampled branch.

Frame calls at0x4a9d1c/0x4a9d30 order the sampler before thunk0x401613 →
0x4aa9b7. Its city-mode gate at0x4aaa6c requires byte **0x580b7c==1**; earlier
UI helpers may consume the action. The common block0x4aada1 updates map target
via0x4085f2, then tests press/held/release in that priority order. The three
paths are **0x4082b3 / 0x4083bb / 0x40851f**. Press requires nonzero DWORD
**0x7516ac** and sets DWORD drag-active **0x868a68=1** plus start/end tile
coordinates. Held requires drag-active and a nonzero target, updating the end.
Release requires drag-active (0x408587), clears it, and at **0x4085e8** calls
thunk0x4015c8 → **0x45e18c** with seven DWORD arguments: player, map parameter,
startX/startY, endX/endY, selected action **[0x8689f8]**. No extra held-frame
requirement is established beyond this press/release state sequence.

That function rejects action0. Action10's branch at **0x45e67d** calls
**0x460960** through0x402059, passing0 plus start/end coordinates. This routine
normalizes/clamps the rectangle, derives index `mapOffset+x+162*y`, and at
**0x460aa4–0x460aba** reads the signed WORD terrain array at
**0x7933c0+2*index**, masks **0xc37f**, and skips a nonzero result. Allowed
actual-placement cells reach allocation at0x460b06; a nonpositive result is
also skipped. Successful-cell count **[0x73e2cc]** increments at0x460b28.
At0x45e69d the count multiplies unit cost into **[0x73e2c4]**;0x46094f calls
debit thunk0x401582 →0x4b3688. These are static predicates, not recovered
5908 action10, terrain, allocation or debit values. No full building-object
layout or unobserved live road bit is inferred.

## Two hypotheses and the missing diagnostic

1. **Invalid clicked site:** the last same-point preview is visibly red, unlike
   the earlier green site. The identified terrain-mask/zero-allocation branch
   can produce zero purchases/debit. Missing channel: event-time selected
   action, tile/terrain and successful-cell count. In a separately authorized
   bounded diagnostic, observe **0x4085e8** (actual seven pushed DWORDs),
   **0x460ab4** (masked terrain local EBP-0x24 and current index0x724754),
   **0x460b1d** (allocation result local EBP-0x10), and **0x45e69d**
   (successful-cell count0x73e2cc). These distinguish a valid consumed gesture
   rejected by site/allocation from a missing build call. No such run is
   authorized or executed here; absence from a boundary sampler is UNKNOWN.
2. **No usable sampled press/release reached construction:** message dispatch
   could precede/coalesce between city samples, or a mode/UI gate could consume
   it. Missing channel: completed message stores/returns and ordered sampler/
   action observations. Observe post-store blocks0x416561/0x41654d and the
   action block0x4aada1 with the byte fields0x580a06,0x5809b1,0x57eadc,
   0x580e14,0x57eae8,0x580b7c and DWORD0x868a68/0x8689f8/0x7516ac.
   Record callback returns separately from frame consumers. A positive ordered
   press/release plus build-call observation falsifies the missing-edge branch;
   two dispatch rows alone do not. This is a proposed limited read-only probe,
   not a timing change, sticky input, click replay or purchase-forcing fix.

[4408](caesar3-browser-first-housing-placement-20261212.md) documents a paid
balanced ordinary plot and surviving PNGs. Its actual events/console, clicked
state JSON, served pins, original identity and artifact-hashes files are absent
here. Its result.json and guide are historical summaries, not independently
retained input receipts. No healthy-vs5908 temporal comparison or equivalence
of its browser viewport coordinates is claimed. No evidence supports requiring
a different ordinary gesture; no real-Windows reference was needed or inferred.

Evidence: `scratch/runs/caesar3-placement-cause-20261214T5916/`. Hash checks,
bounded excerpts, timeline and missing-file audit passed; initial source batch
verification hit ENOBUFS and was corrected to bounded16-file Git reads before
interpretation. An exploratory import-property read found no `pe.imports`;
the actual PE import tool supplied identities. These are offline tooling errors,
not guest failures. Notes-only diff/index checks apply; no full build or
authored PE/runtime test is warranted without an independently reproduced API
defect. Result is a concrete evidence correction plus precise remaining causal
unknowns. No CI/performance/clean-module/browser/Windows-parity claim. Box ID,
state, expiry and stop receipt are null. Publication outcome is recorded in
result.json; foreign changes and all frozen/rejected scopes remain untouched.
