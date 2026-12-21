# Win16 LPtoDP / DPtoLP signed input POINT widening

Task10644, 2026-12-20. Guest Windows GDI emulator compatibility only.
Explicit ADOPT ALL44 released DCSETPAIR10632 FINAL11:36:25 preceded the
production edit. Read CLAUDE, relevant concepts/messages/memory/build/workflow
guidance, timeout memory, adopted DC-set-pair/DC-point/POINT-mapping notes,
and the actual nested LineDDA source and callback ownership review. Its
eleven-field44-byte continuation is preserved. All43 inherited non-source
files match their pre-edit SHA256 values. WINTREK10640 and every other
foreign WIP remain unadopted.

## Primary contract

Microsoft's Windows3 SDK [LPtoDP](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#lptodp)
and [DPtoLP](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#dptolp)
convert an array of POINTs using the DC's mapping state, returning nonzero
when all points convert. [SDK volume2 POINT/data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines POINT as int x/int y and int as signed16. These coordinate fields
have no window-creation default sentinel. No Windows VM, Wine oracle,
overflow/wrapping assumption or game binary was used.

## Independent public failures before production edit

New discovered unit test `test/test-win16-map-points-signed.js` authors an NE
with actual GDI99/GDI67 ordinal relocations and FAR Pascal calls. Public
CreateCompatibleDC supplies the DC. GetMapMode, GetWindowOrg/Ext and
GetViewportOrg/Ext query mapping state. Its literal byte oracle reads the
actual caller POINT array after each imported call; no argument-capture
proxy, private conversion oracle or extra Wasm export is involved.

Before own production edit, BOTH full current-source compiler modes separately
failed X-MIN and Y-MIN for EACH API. Every fresh probe first passed53public
calls,20state queries and12ordinary mappings, covering both APIs, positive,
negative and zero inputs, identity, translation and exact-ratio anisotropy.
The separate failure itself uses queried identity MM_TEXT mapping:

| Input | Literal expected bytes | Actual bytes, both APIs/modes |
| --- | --- | --- |
| [-32768,7] | 00800700 | 00000700 |
| [7,-32768] | 07000080 | 07000000 |

Baseline module SHA256 normal
`26f316b2d8f2746476371cda3b66b607e9fac294e2cfc986bd88961e168d512e`;
compat `9d4f47f14c709b84b6c68fc17dabd272581ad4a4105747d22a67c8bbc9cb129e`.

## Single-target change and validation

Only the input-word widening loop in `$win16_map_points` changes one call
target from win16_coord to win16_short. The global former helper maps
word0x8000 to LONG0x80000000 for creation; a POINT needs ordinary signed
extension to -32768. Reversing this one target reconstructs adopted09e SHA256
`3077da8a97152647e204e7ed61f69a02a6c3bff475de0898ab3c9c97b089a4f9`.
Final09e SHA256
`154747cc5eb209f48d83596bd0ca2690990799ec0589ba9e400dbd778244afbd`.
nCount conversion,512cap,scratch layout, pointer policy, return policy,
global helper, backend and scale paths are unchanged. Existing hardcoded
AX=1 is asserted only for these successful valid cases; invalid/error/cap
behavior is not claimed to match the SDK or newly characterized.

Both final modules pass192public calls,75state queries,46mappings,
134POINT results and536output-byte checks each. The new suite covers:

- Identity arrays mixing positive, negative, zero, MIN and MAX in order;
  separate minimum axes and minimum on both axes.
- Valid selector:0, odd offset0x581 and last complete POINT offset65532;
  safely sized arrays at offset0, odd offset and ending exactly at65536.
  Exact output bytes and every available eight-byte perimeter guard pass.
- Translated minima and exact anisotropic ratios2/3 on either axis, with
  representable input, differences, products and output; all expectations
  are literal points, never derived from the opposite API.
- Nested SaveDC/RestoreDC, queried restoration of all four origin/extent
  pairs and mode, then restored public mapping output.
- Full preserved nonresult registers, zero upper EAX, preserved EDX for
  BOOL returns, all six selectors including nonzero FS/GS canaries,
  Pascal ESP/argument words, FAR return and lower/upper stack guards.

Final module SHA256 normal
`96d6514c3f9bd1e864dc9366f879b3b91ea5dd19427c4010abff6fea559341de`;
compat `867306251ccdbd9af4457cee84149bd0baa353945f0d8deb2b9b1ed4c4f14556`.
Fixture SHA256
`05769be973b7b24cf3550740a0381c40b2903a6f29b44386becfa8da71a25a49`.

RAM-only semantic reverts reconstruct BOTH exact baseline module hashes
and reproduce all8intended API/axis failures after ordinary controls. An
initial local revert harness mistakenly compared compiler-normalized comment
text against a raw UTF8 source hash; it stopped before guest execution.
The corrected harness separately verifies the raw reverted source hash,
exact baseline module hashes and unchanged semantic failure assertions.

ALL21 inherited NE suites plus the mixed Win32/Win16 message-time check pass
BOTH final modules through explicitly awaited run functions. Existing public
NE current-position/viewport, PE DC-origin drawing168pixels, GDI line20checks
and callback PE/NE/process/thread retirement/reuse pass BOTH. Public PE
LPtoDP and DPtoLP case0 each pass348checks BOTH with closed resources. Each
older neighbor gets exactly one SHA256-checked current RAM module through its
read/compile seam and actual main execution is awaited. No require-only credit
or whole shared/thread/fault-matrix claim.

Manifest162/fragments/logicalAND/handlerESP/silent-stub/noPython/scratchdeps,
callback census497, producer mutation/review-chain refusal controls and
reconciliation14negative controls pass. Actual unit-tier discovery passes
(3867total discovered files at the check). An ordinary nonexistent gate-test
filename error was corrected to the discovered `test/test-callback-ownership-census.js`;
its actual execution passed without changing assertions. No automatic review
rejection occurred. InflateMIN unsupported inversion, prior Subtract timeout,
icon lifetime, scale previous-SIZE return limitation and pending VM oracles
remain parked without retry.

## Publication limit and recovery

Known below1.5GB floor: RAM focused/tiny text only. No capacity poll, full
build, game/installer/media write, run allocation, cleanup, source view,
persistent module, reservation change, Python, Wine, worker, box, CPU lever,
deployment or DESKTOP_APPS. Node24.18.1 ran the focused work. Required Node24
locked WINE_SKIP_COMBINED_WAT=1 tools/build.sh and publication remain UNRUN;
no commit/pull/push. ALL46 paths remain uncommitted WIP. Safe headroom and
that required full build plus focused checks must precede an explicit-path
commit and strict-SSH pull --no-rebase --no-edit origin main then push.

Conditional scratch/runs/win16-map-points-signed-10644-20261220/result.json
is not allocated or fabricated. Git base is
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Session recovery retains the
HEAD-relative09e binary diff, both new-file patches and all46file hashes;
inherited43recovery remains in10632 and its predecessor chain. No module was
written, so there is no binary artifact diff. Preserve originals, holds,
donors, recovery evidence and UT proofs. Box ID/state/expiry/stop receipt:null.
Final Telegram completion and ownership release are recorded on the board.
