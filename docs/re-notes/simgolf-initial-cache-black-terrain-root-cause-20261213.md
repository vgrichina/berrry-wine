# SimGolf initial cache / black course boundary — 2026-12-13 (5116)

**The renderer cause remains unknown; no production fix was justified.** One
qualified diagnostic original reached **Christmas Pines MC, March 2001**, with
a black course and updating UI. Initial colored software GL stores and the
subsequent decline in computed window-conversion colors were captured in that
same run. No second original, postfix original or placement occurred.

Evidence: `scratch/runs/simgolf-initial-cache-black-terrain-root-cause-fix-20261213T5116/`.
This is Windows98 emulator rendering compatibility work under the
[EA/local-only restrictions](simgolf-demo.md). The retained 4788, 4804, 4844,
4856 and 4864 evidence and source paths were reviewed first. No original
disassembly, private RAM/stack/opcode/pixel-buffer reads, asset decoding,
guest intervention, save/import/reroll, configuration changes, installation,
new license acceptance, external game network, Wine or Windows reference run
occurred. Pending Reference4614 and all frozen actions remain unchanged.

## The qualified observation

The original used published `a9bdab3b3870893455c1af0be060c12806a339e3`, all
160 pinned compiler inputs and 1,763 pinned local media files plus manifest.
The Node24.18.1 locked full build passed. Its retained canonical module is
2,809,190 bytes, SHA-256
`e329abd771c0bc07b62be0dd7441d671cae32e4e47506b7eeb2b80e235f5b93a`.
Served Git, transformed Worker, observed module and media hashes were audited.
Ordinary Worker, `defaultViewport:null`, 512 MiB, expanded cache, running audio,
deadline clock and default CPU/renderer/backend were retained. The requested
WebGL context followed its ordinary software fallback. No flush, readback,
settings switch, performance/WARP/Boat run or guest input was issued.

The early observer arms after instantiation and before loader execution. It
reuses the existing default-off computed-store bank. The new run-only addition
retains the first and latest copy record for each resolved source/destination
identity pair, capped at 32 pairs, with suppression reported. It reads no pixel
contents, and labels copied content UNKNOWN. Existing family reservations,
64-row tail, final-copy/presentation records and forwarding behavior remain.
All 38 initial GL flush records and all 14 terrain-to-cache saves are retained;
no identity pair was suppressed. Later repeated UI/selection records were
suppressed, so this is not complete write coverage.

The main observations below belong to PID1000, real TID1, endpoint1. Other live
Workers report real TIDs2/3 and endpoints2/3. IDs and bit-storage identities are
run-specific metadata, not fixed addresses for future code.

| Stage | Computed observation |
| --- | --- |
| First GL flush, serial1421 | 323,078 stores / 323,018 nonblack; RGB555, pitch1600; selected bitmap4259848 storage; inclusive store bounds `[0,40,799,599]`; no alpha/pre-depth/depth rejection |
| First cache save, serial1423 | bitmap4259848 → 4259856; destination bounds `[0,0,800,600]`; 960,000 copied bytes; success |
| First following window conversion, serial1499 | bitmap4259847 → window surface6356993; 480,000 stores / 326,473 nonblack; success |
| Subsequent initial updates | 12 retained partial cache restores have destination bounds `[64,40,800,600]` and 824,320 bytes; each is followed by a full terrain-to-cache save |
| Initial window-conversion progression | Nonblack stores fall through 311,313; 289,944; 263,185; 231,813; 201,135; 171,227; 140,242, eventually 37,027 |
| Late presentation | Full 800×600 conversion has 480,000 stores / 37,027 nonblack; the same normal 32bpp window surface is uploaded; no DX layer |

`initial-boundary-series.json` preserves the ordered early records, including
all initial saves. `boundary-analysis.json` retains the last copy/presentation,
pair histories and explicit coverage limits. Final full-page and public-canvas
captures show the black course. The welcome panel disappears during ordinary
execution with zero recorded input; its cause is not established. The first
large nonblack conversion was not captured as a synchronous displayed terrain
frame. An earlier commentary misread the scaled course title as Cinnabar;
the full-resolution title establishes Christmas Pines.

## What this narrows, and what remains unknown

This black-course execution did produce substantial initial nonblack GL stores,
save the selected DIB to the cache, and later compute substantial nonblack
values for the normal window surface. Therefore an absence of initial colored
stores is excluded for this execution. The later cache restore/save progression
and declining conversion counts locate the loss after that initial stage.

Store totals and hashes count events, not surviving unique pixels. A full bulk
copy proves byte movement between the resolved identities, not the colors
present at that instant. The bank exports clipped destination bounds but lacks
the source origin/scale/ROP needed to reconstruct each partial transfer.
Other emulator writes and direct guest stores are not completely covered.
Consequently this does not prove which copy or intervening overwrite loses
the course, or that any observed translation is incorrect. It does not assign
the late GL generation to cache contents. The next precise boundary is the
initial **partial cache restore → intervening computed writes → full cache
save**, including source-coordinate mapping and overwrite coverage.

There is no authored reproduction of a wrong renderer operation, causal
production RED/GREEN/reversion or basis for a global rendering change.
Christmas Pines is not Ravenwood, Cinnabar or 4804's visible course; no matched
cross-run A/B or fix claim is made. The 4788 borrowed-color/private-depth
display-eligibility fix remains untouched and its regression passes.

## Authored controls, checks and closure

Before the original, the actual selector tests covered all five modes,
14 malformed selectors and 16 denied original-media paths. The actual Worker
authored fixture draws a literal green RGB555 triangle, saves it, draws a later
black triangle, restores the earlier green cache, then presents green through
GDI. This proves that the latest GL generation need not describe the restored
cache. The observer retains both generations, three cache transfers and the
converted presentation. Observer-on/off public-canvas PNGs are byte-identical;
both controls fetched zero original media. Dependency HTTP200 completion,
ordinary Worker readiness and real TID1 were checked without injected stalls
or deadline extensions. The first control closed on a harness assertion that
looked for TID in the snapshot rather than its rows; the snapshot metadata was
corrected before the successful fresh controls and original.

Those browser controls used the same compiler output before its 37-byte layout
custom section was appended. Exact prefix equality to the full-build module
is retained in `canonical-equivalence.json`; executable/data sections match.
The existing provenance/default-off/literal-pixel/disable test also passed on
the final canonical module. Bitmap-fallback composition, GL/GDI composition,
selector, observer forwarding/bounds, and LoadPE caller checks pass. Authored
PEs use `checkLoadPeEntry(e.load_pe(n))`; real TIDs are checked in 1..16. No
tracked tests or renderer source changed; source reversion is inapplicable.

The fixed original lease was 12 minutes plus 30 seconds cleanup reserve. It
closed early after about116 seconds: native target exit0, no native signal or
leak, Chrome exit0/both EOFs, normal Stop memory release/no pin, server closed
and private profile removed. **The outer flock/supervisor wrapper separately
reports SIGTERM, exit null, after the native exit0 receipt; its sender is
unknown.** This is not reported as an entirely signal-free primary scope.
The initial closure audit's blanket outer-exit0 assumption was corrected using
these raw receipts. No stale endpoint was contacted or restarted. Render/audio
individual ACKs and separate native-descriptor EOF are null; inherited streams
ended. All recorded runtime PIDs are verified absent in `closure-audit.json`.
The finite board watcher is separately stopped before evidence sealing.

No Boat box exists: ID/state/expiry/create/delete/stop receipt are all null.
Evidence is sealed and `result.json` written last. CI remains unverified.
