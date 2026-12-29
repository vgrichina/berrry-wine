# RCT2 original 2002 PC demo: separable-file intake

Run: `scratch/runs/P4-rct2-separable-original-intake-20261229/`.
Owner1078/1081, 29 December 2026. **No eligible original nonmusic installed
tree was established. No first scenario was run.** This is a new bounded
archive member-listing investigation following the
[earlier original-file blocker](rct2-first-original-20261229.md).

The requested handoff root
`/home/user/wine-assembly/test/binaries/candidates/rct2-demo/` and its
prospective `installed/` subdirectory remain absent. A fresh filename
inventory covered 43,373 visible files under `test/binaries`,
`scratch/game-media`, `scratch/handoff` and `/home/user/Downloads`, recording
missing roots and command errors explicitly. Its sole RCT-like name was an
RCT1 website shortcut. This is a bounded filename inventory; opaque names,
other directories and the owner's laptop remain unknown. Connected indexed
Page searches for `RCT2` and `RollerCoaster Tycoon` both returned empty items,
no continuation and no reported partial results. That is not a Library-wide
file census.

## Current archive.org responses

Thirteen HTTP responses were retained before interpretation: seven searches,
four item metadata responses and two member-listing responses. Curl receipts
preserve raw bodies, headers, stderr and transfer metadata with lengths and
SHA-256; listing receipts preserve raw bodies and each redirect's raw header
fields. The run-local review reopens and checks all retained response bytes.

The complete focused title/identifier query returned 44 software items. Only
the previously identified collection named an original-game demo candidate;
the other named demo is Triple Thrill Pack, outside this task. Retail,
expansion, modern engine and mod results supplied no substitute assets.
Broader demo queries also found a contemporary coverdisc and unrelated
editorial references. One generic RCT2 subject query returned only the first
50 of 137 rows; it is explicitly incomplete. Searches and item labels are
neither an exhaustive census nor publisher authentication.

| Actual observation | Consequence for selective intake |
| --- | --- |
| [RollerCoasterTycoon2Demos metadata](https://archive.org/metadata/RollerCoasterTycoon2Demos) lists `RCT2_Demo.exe`, 71,907,561 bytes, as one Windows Executable. | No separately listed installed engine, DLL, graphics, scenario or readme. Published size/digests remain server declarations. |
| [Installer member-listing route](https://archive.org/download/RollerCoasterTycoon2Demos/RCT2_Demo.exe/) returned HTTP 404, with an HTML Page Not Found body. | This route provided no selective member access. It does not prove that selective access is impossible by every method. |
| [Computer Gaming World 224 metadata](https://archive.org/metadata/Computer_Gaming_World_Issue_224_March_2003), dated March 2003, names the RCT2 demo and lists `CGW.ISO`, 678,131,712 bytes. Its [actual member listing](https://archive.org/download/Computer_Gaming_World_Issue_224_March_2003/CGW.ISO/) exposes 13 file entries. | RCT2 is a single `rct2_demo.exe` member, 71,907,561 bytes, timestamp 2002-12-12 00:22:58. The ISO also lists an MP3. Neither the ISO nor its installer member was fetched. Matching installer lengths do not establish matching bytes. |
| [WizardWorks FTP metadata](https://archive.org/metadata/ftpwizworks_250620) contains a textual path listing, including RCT2 patch/manual paths. | No identified original demo installed tree; no patch, manual, whole ZIP or restricted member was fetched. |
| [Level 100 metadata](https://archive.org/metadata/czlevel100cd) contains RCT2 editorial directories; its listed demos are other games. | An RCT2 mention alone does not identify a demo tree. No disc image or media was fetched. |

The retained CGW listing makes the new result concrete: archive.org can
separate that demo installer from its coverdisc, but the identified installer
is still an undifferentiated package. It does **not** establish separable
original nonmusic installed files. The earlier whole-package blocker remains.
No old installer-header ranges, old runtime endpoints or grants were reused.
No executable/DLL/graphics/scenario/readme payload, mixed package, music,
retail assets, remaster or substitute engine was downloaded.

## Exact prerequisite and prospective next phase

ROOT explicitly authorized bounded prerequisite closeout at 21:19:40 UTC,
with publication of this report only. The disposition concerns
`intake-review.json`, SHA-256
`679d46a4eec7bd98d2166a1174ec59db8bc48ed8041b08be44c0efd19ffbf3fa`.
The unresolved prerequisite is an authorized local/connected unchanged
original 2002 demo tree, or an observed remote member directory from which
its required nonmusic files are individually retrievable. The requested
handoff destination is
`test/binaries/candidates/rct2-demo/installed/`; this is not an observed
installation path. Supply actual relative paths, file bytes, lengths and
SHA-256, original readme/build/language information, and installation-created
registry state if available, identifying excluded music separately.

Without those files, installed PE architecture/imports, working directory,
required assets and registry facts remain unknown. No complete manifest or
maintained first-scenario/action/Quit caller was fabricated. A later distinct
ROOT phase must authorize any runtime. The intended compatibility work is
to run the original Windows game in the Windows 98 WebAssembly emulator;
future binary inspection and guest input engineering serve only that purpose.
No Wine reference behavior was used.

## Source boundary and closeout

Initial physical authentication at HEAD
`54a6448d0a09ad9179502d7c9fc9c8efb3695fad` checked all 167 inputs, both modules
and the facts file against
`scratch/runs/P0-after-runtime-import-20261229T1025/build-source-closure.json`:
170 matches. Both the relevant worktree diff and the published source diff
from closure HEAD `30b8df598989ef8800b94390141002ec23828c08` were empty.
The normal module remains
`b3c911ef6dac66b3087b414b97dc017899846ce0a6b0c067c456071cdb8dc056`;
compat remains
`60a735cd466c8f6530964ae96d43aa4b378d4aa5df6e0019f32e6a8d16a3e91d`.
This authenticates available local files, not a loaded or tested RCT2 runtime.

No compiler, production edit, registration, native/browser/game execution,
lease, remote-box/API lifecycle or deployment occurred. SimCity and Cave
retain runtime priority. Box ID/state/expiry/stop receipt are all null.
Scenario consequence, ordinary Quit, client finish and joins remain unrun or
unknown; no corpus or playable-addition credit is claimed. Missing original
binaries are a prerequisite, not an emulator regression.

Evidence retains exact Git identities, relevant empty source/binary diffs,
raw responses, local/connected receipts and owned new-file patches. Recovery
uses the recorded Git commit and patch; retained HTTP bytes stay in the run.
`result.json` is written last after publication and final evidence validation.
The closeout does not resolve the original-file prerequisite or authorize
execution. Exact publication and final source checks are retained in the run.
