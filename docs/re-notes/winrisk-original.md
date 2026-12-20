# Original Windows Risk / WinRisk 2.11

P0 landing review, 2026-12-20: this existing change group now has a passing
Node 24.18.1 locked full build and focused tests on the canonical normal and
compatibility modules. See the [current validation and limits](native-winhelp-hc30-10380-20261220.md#p0-landing-review-2026-12-20).
Earlier uncommitted/below-floor statements below describe the historical runs.

## 10460, 2026-12-20: offline HC30 phrase parser repair (uncommitted)

Explicitly adopted released 10368 offline WIP in `lib/hlp-parser.js`,
`test/test-hlp-parser.js`, and `docs/re-notes/alien-force-original.md`.
Native HC30 WIP and all other workers' changes remain unadopted. This repairs
the offline diagnostic reader only; **in-game Help remains untested**.

The 37,018-byte `win3_winrisk` ZIP below was fetched and verified in RAM.
Both members matched the existing size/SHA pins and ZIP CRC checks. Before
editing, the actual HLP returned true with zero topics. An independent RAM
decoder (flattening physical block payloads, then resolving relative record
links and table-relative phrase offsets) recovered all 18 records and 2,470
expanded bytes, matching 10408's `9af18e32...` digest below before the parser
was changed. Eighteen records comprise two topics, not eighteen topics:

| Stored title | Complete body bytes (NUL mapped to newline) |
|---|---:|
| Instructions | 1261 |
| Revisions | 1188 |

The remaining 21 expanded bytes are the two titles; the last empty header is
a sentinel. Independently derived UTF-8 `JSON.stringify(topics)` SHA-256:
`d410850119ca41be3401e6024eb9fc30e18da1455c7b8cac11c3e0431cb8c7ad`.
The complete text includes both the December 1992 2.11 revision and the final
1.00 August 1992 entry ending in "Computer player runs on random". Leading,
consecutive and terminal NUL boundaries remain newlines; no trimming or
invented title/body merging occurs.

Two causes were fixed: phrase-bearing HC30 bypassed the structured walk for
a separator-byte scan accepting HC31 text types; legacy phrase offsets were
incorrectly based after, rather than at, the offset table. HC30 now uses the
bounded existing physical 2K/relative-chain decoder, type-1 text, validated
old phrase tables and exact expanded lengths. Equal-size payloads stay
literal even with a dictionary. Missing/truncated references, invalid offsets,
overlap/backward links and inconsistent lengths fail without partial topics.
Per-record and aggregate text limits bound expansion. HC31/Hall's existing
diagnostic output is preserved. The implementation follows HELPDECO's
[format description](https://github.com/pmachapman/helpdeco/blob/master/helpfile.txt)
(`|Phrases`, `|TOPIC`, `WALKING TOPICS`) and
[original decoder](https://github.com/pmachapman/helpdeco/blob/master/src/helpdeco.c),
cross-checked against the existing WAT structured decoder; no Wine was run.

Node 24.18.1: new discovered unit test `test/test-hlp-hc30-phrases.js` PASS,
including self-contained phrase/literal, high-index/odd-space codes, multiple
topics, cross-block records, relative chains, three sentinel endings and
malformed table/token/length/link controls. Optional RAM-only original inputs
assert the complete WinRisk identity above and Alien Force's unchanged
1,233-byte literal identity. Both existing offline CLI consumers also pass
on the full original WinRisk text through pipes without persistent assets.
All original `test/test-hlp-parser.js` assertions pass unchanged, including
the six protected Help outputs and QBob. Six RAM mutations of offset base,
expansion, spaces, NULs, links and type-1 handling are caught. Syntax, unit
discovery (3834 tests), no-Python, scratch-dependency and scoped diff checks pass.

Initial actual free disk **1,443,381,248 < 1,500,000,000 bytes**. No capacity
poll, cleanup, full build, game/native run, commit, pull or push occurred.
Required Node24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash
tools/build.sh`, focused checks and strict-SSH publication remain pending
safe headroom. Requested evidence directory
`scratch/runs/winrisk-hc30-phrases-10460-20261220/` and `result.json` were not
allocated below the floor; evidence and exact owned patches remain in the
session transcript. No tracked original assets or scratch-dependent tests.
No box: ID, state, expiry and stop receipt are null. Original freeware label,
unknown redistribution grant/archive chain and runtime limits below stand.
Telegram completion API accepted message **6873**; owner read status unknown.

## 10408 original inspection

10408, 2026-12-20. Compatibility metadata inspection only, no guest execution,
disassembly, patch, recreation, invented INI/save/seed, or Wine reference.
Base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Exact-name searches of
`lib/apps.js`, the note index, source list, and fixture paths found no WinRisk
record or earned playability. No registry adoption. Foreign WIP preserved.

## Identity and permission evidence

The original About dialog, RT_DIALOG 7, says Windows Risk, Freeware Version
2.11, By Steve Stancliff, December 1992. The complete original Help revision
history independently says 2.11, December 1992. NE nonresident description
still says Windows Risk 2.01; do not identify this payload as 2.01 or 1.21.
The IA item `winrisk` calls it v1.21 but its extracted payload is identical to
2.11. This is Win16 NE, target OS 2 (Windows), expected Windows version 0x0300,
not PE/Win32 or DOS. Help requires a 286+, 640x480+, and mouse. Win9x execution
has not been verified here.

Primary period corroboration: Brian Sturgill's 1993-08-16 NT 3.1 compatibility
post lists WinRisk as freeware at CICA, `winrisk.zip`:
https://groups.google.com/g/comp.os.ms-windows.nt.setup/c/WJQ0cLSt4JM
That is a period user's report, not this emulator's qualification or an author
licence. The original About's freeware designation is stronger than a modern
catalogue label, but the complete EXE resources and Help contain no explicit
redistribution/modification grant, evaluation deadline, or registration terms.
Those rights remain UNKNOWN. No README/license file exists in these packages.
The chain from the downloaded mirrors back to the author's/CICA distribution
remains UNKNOWN. MobyGames links the period EMS Professional WINFUN collection;
its ordinary HTTPS endpoint could not be fetched; no TLS bypass was attempted.

## Complete small-package recovery

Preferred recovery URL:
https://archive.org/download/WinRisk_1020/WINRISK.zip

ZIP 35,991 bytes, SHA-256
`91d9094829542b735884a7e159d8dcbf28ce8e15f18e2a52915e131c2ede6f5d`.
Its complete two-file payload, unchanged:

| Member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| WINRISK.EXE | 220672 | 0c267c57 | ca4743fb63e2354b0d74c6509fc70a46232928475c1480f7e3614b34436e5fe6 |
| WINRISK.HLP | 6474 | 15d445b3 | 40b4423f204367fa8617e68108a1a86e200fec8af9434fe49c12d9030825c6f1 |

All members decoded in RAM through maintained `lib/zip-mount.js`, with size,
CRC32, SHA-256 and direct Buffer equality checks. Total original payload
227146 bytes. Three archive variants have the SAME complete payload bytes:

- https://www.pelisivut.org/pelit/Winrisk.zip : 38231 bytes, ZIP SHA-256
  `9a32f82fe63241cdc0c264b5ccc0f71562d0fce5cc9f316b98a22234a6e775de`;
  adds a WINRISK/ directory and prefixes both filenames.
- https://archive.org/download/win3_winrisk/winrisk.zip : 37018 bytes,
  `3ff35343ea2f58a5a65f8a296ed7f015d3ffe6cc5e5e9b7671f3b24a439f147b`.
- https://archive.org/download/winrisk/winrisk.zip : 38097 bytes,
  `692f64fc1396f21c99c17b31be141ac07b2787f8fdaf43e66be4cd02ba14e21f`.

Recovery: ordinary HTTPS fetch of the preferred URL; verify whole-ZIP size and
SHA first, use `ZipMount.toSource`, `readCatalogSync`, `extractSync`; verify
the entire member list and both CRC/SHA pairs before writing unchanged members
to one directory. Keep both files together. Do this only after material disk
headroom. No archive or extracted media was persisted in task 10408.

## Static loader/import closure

10 noniterated segments; header CS:IP 1:0, SS/autodata 10, stack 7168,
heap 1024. Segment extents and all 386 non-OS-fixup relocation-chain sites
passed range, cycle and overlap checks without modifying bytes. 533 relocation
records = 141 internal + 245 ordinal imports + 147 x87 OS fixups. No named
imports. Address kinds: selector 3, far pointer 376, offset16 154. Loader
`src/08c-ne-loader.wat` supports these and leaves x87 fixups intact.

Module references are GDI=3, KERNEL=1, USER=2, WIN87EM=12, all fixed builtins
in both maintained JS dependency classification and native dispatch. No static
companion DLL is required; this does not prove dynamic runtime closure.
90 distinct ordinal imports: GDI16 + KERNEL25 + USER48 + WIN87EM1. Exactly 88
have callable cases in current source; two lack cases:

- GDI.134 GetRgnBox, segment 3 relocation site 1254.
- USER.120 GetMessageTime, segment 4 relocation site 875.

No imported KERNEL113/114/178 absolute constants. KERNEL1 FatalExit is not in
this import set. WIN87EM.1 has a direct builtin case. The generated ordinal
name list alone was not treated as callable support. Current source includes
foreign WIP and is not a claim about a rebuilt module. All actual API
reachability and first blocker remain UNKNOWN. No guessed stubs were added.

## Original controls and unexecuted normal route

59 NE resources. Menu RT_MENU3: File > New Game command1001 (Alt+F,N),
End Game1002, Exit1003 (Alt+F,X); Options lower card values1101 / army cap1102;
Help Instructions1501, About1503. RT_ACCELERATOR3 contains F1 (VK70 hex) ->
1501; no Ctrl+N/Ctrl+X accelerator was found. Comm menu is disabled in its
template; normal local play needs no network/modem.

The prepared New Game route uses RT_DIALOG8, WinRisk Setup: name fields40/41/42, Human radios
30/32/34, Computer31/33/35, OK1, Cancel2. Runtime radio defaults UNKNOWN.
Future route: launch unchanged EXE with sibling HLP; File > New Game; select
at least player1 Human, other players as desired, accept OK. When the
"Please claim a territory" prompt documented in string resource65 appears,
click an unowned territory and verify its
ownership/color changes together with turn/status or remaining-army text.
Do not claim a consequence from a menu/screenshot alone. Territory positions
must be read from actual rendered runtime; none are invented here. Later
attack-phase status says left=attack, right=move, middle=pass. Original Help:
while placing/moving armies, left/right/middle move 1/5/10; left/up/right arrow
keys substitute for left/middle/right mouse buttons. Mouse still required.
Natural Quit is File > Exit1003; verify guest termination separately from a
supervisor deadline/kill. Startup, territory action, and Quit are UNTESTED.

When safe, maintained launch preparation is `node test/run.js
--exe=<recovered-directory>/WINRISK.EXE --vfs-include='*' --no-build
--screen=640x480 --quiet-api --quiet-blocks --trace-win16 --control-stdin
--frozen --max-seconds=60`, under `tools/native-supervise.cjs` with a fresh
short task TMPDIR, bounded output, and a nonblocking free emulator-slot flock.
No bigMemory requirement established; use two weighted slots if configured
above 512 MB. No endpoints were opened in this task.

## Validation and precise next prerequisite

RAM Help inspection follows HC30 physical 2K blocks, relative links and old
46-phrase encoding: all18 records/2470 decoded bytes have exact declared
lengths and correct backward distances, including final empty sentinel.
Joined decoded data SHA-256:
`9af18e324b2566150684b03f4d3904126eb08f3f46b14b78adf098f6bb19fba3`.
This establishes complete Help text, not native Help rendering. Maintained
offline JS parser returned true/zero topics for this phrase-bearing file;
the existing foreign parser WIP was preserved, no fix adopted.

Node24.18.1 `test/test-ne-image.js` and `test/test-ne-sources.js` PASS.
No code changes, new regression tests, full build, original runtime, commit,
pull or push. Single observed free space1487233024 < hard floor1500000000;
no polling, cleanup or capacity-proposal execution. This tiny note uses the
owner's explicit tiny-output allowance; run directory/result.json were not
allocated. Detailed hashes, binding map and original Help text remain in the
task's tool transcript. Next prerequisite is material disk headroom for the
227146-byte original closure plus bounded native output while staying above
the floor, then an actual ordinary startup trace. Neither missing import is
yet a demonstrated game blocker. Boxes: id/state/expiry/stop receipt all null.
