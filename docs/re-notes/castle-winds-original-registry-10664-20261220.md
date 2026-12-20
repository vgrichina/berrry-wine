# Castle of the Winds Part I original 1.1: local registry and recovery

Task 10664, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
ID: `castle_winds_part1_original_shareware`. Complete ten-file original
shareware distribution, minimal localOnly descriptor, no new runtime.

## Edition, permission and installation

The retained original CASTLE1.EXE identifies **Part I, A Question of Vengeance,
Version 1.1**. Its original notice explicitly calls it shareware rather than
freeware, requests registration for continued use, and permits sharing with
friends only when all original package files accompany it. Rick Saada created
the game; the original vendor/order documents name Epic MegaGames as publisher.
They distinguish Part II, Lifthransir's Bane, supplied with registration and
not available as shareware. CHANGES.TXT describes changes from 1.0 to 1.1 and
warns that some descriptions concern game two. No registered episodes are
substituted; no new redistribution, source-code or current commercial rights
are inferred from these historical statements. Original INSTALL, VENDOR,
SYSOP, ORDER, FOREIGN and CHANGES documents and the embedded shareware notice
were read privately for this metadata work.

INSTALL.TXT describes direct copying and launching the copied program through
Program Manager File/Run or an icon. It requires the Windows common-dialog DLL:
Windows 3.1 already supplies one; for 3.0 it directs copying the shipped DLL to
the System directory when absent or older. **COMMDLG.DLL is an actual shipped
companion**, not an inferred DLL. This descriptor keeps it with the complete
package in the executable directory. **CASTLE.INI remains the exact original
268-byte required companion**: no generated configuration, save or registry
seed replaces it. The original documentation's Windows 3.0-or-later requirement
is historical package information, not an OS override or a new compatibility
measurement.

## Original media pins and complete closure

Retained ZIP: `scratch/runs/castle-winds-part1-10252-20261220/castle1z.zip`.
Length **408184**, SHA-256
`74fde2631790b9bbec593f09f399385469a7bbee820c69235c2de10fe2c00dba`.
Retained ten files: the same run's `original/`; original `recovery.json`
remains read-only. Provenance only:
<https://classicdosgames.com/files/games/saadasoft/castle1z.zip>.
No download, author-host/TLS retry or extraction to disk was performed.

| Original member (ZIP order) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| CASTLE1.EXE | 838288 | ae0e3f72 | cfc4470f271a5ce61384c9faa8aeffe5d1e56259c39355fe67b97a5efb496cf2 |
| CASTLE1.HLP | 101235 | 68f39504 | 61ee5932828d691043b65378ba0ac7d5f28ab3a2f34409bd81990543d98ccd42 |
| COMMDLG.DLL | 89248 | 32fed56e | 853574d46a8e0103028354883cc597e762bafd034b60c15aedc8cdc097629ec8 |
| INSTALL.TXT | 693 | a7d25dbd | 577c3cfacab88fc75ddaf17bd8bacb497dc467e15cdfc52f077b477762a0a048 |
| ORDER.TXT | 2069 | 7adf90eb | 02439181ed7c5274d1d979158bada14b9b9fea3297891ceb51026aca2a02187c |
| VENDOR.TXT | 2189 | 7763596c | d2deea0da68f549e9d79279d54605ca0e555a2d6d6fd6eaa78430374b4f50607 |
| SYSOP.TXT | 1200 | af39e255 | 3f1b5a239a39bc11a4eb66e09d25e2d4a0f4a3983097ba620623bfdd7ae42538 |
| FOREIGN.DOC | 3043 | 32d1bb44 | a5d78b67c74b1ff27734c533045747df17cb78135b5007f475564675a68d434f |
| CHANGES.TXT | 4808 | 8687f9cd | b8ed9c0d4484861319c23eefa1979ef4fa2a60f437e85fd8d1865de12763b392 |
| CASTLE.INI | 268 | c4f9cb5c | 18e163f7b72135cf74fa04cc8ff1d5232c39bb18d0ee2958e01ac30ebac11890 |

Expanded total **1043041 bytes**. All ten members are safe exact-case root
regular DOS archive files, flags zero; first nine use method6 PKZIP implode,
CASTLE.INI uses method1 shrink. Whole ZIP length/SHA, complete single-disk
catalog, local/central headers, timestamps, methods, CRCs, lengths, raw names,
attributes, contiguous payload/central bounds, absence of extras/comments/gaps/
hidden entries/trailing data are verified before bounded stdout decoding.
Every decoded file must match CRC32, length and SHA-256 and equal its retained
original byte for byte. The tracked spec accepts caller-supplied buffers and
decoder; it reads no media or scratch paths.

Future canonical destination:
`test/binaries/shareware/castle-winds-part1-original-11/`.
Guest executable `C:\CASTLE\CASTLE1.EXE`, cwd `C:\CASTLE`; all nine
companions required with exact case. Existing Win16 policy keeps them eager.
No switches, OS override, startup seed or DESKTOP_APPS publication is added.
Pins document original identity; verify bytes before future use.

## Already earned behavior

[10252](castle-winds-part1-10252-20261220.md)'s old startup and exit blockers
are superseded by [10264](castle-metafile-bits-10264-20261220.md) and
[10276](castle-exit-cause-10276-20261220.md). 10264 reached Heal Minor Wounds
learning, town movement and Castle Gunnhild's General Store/inventory, without
claiming a purchase or combat. 10276's after screenshots show spell success
and a right-arrow one-tile move x≈435 to x≈467, **1164 changed playfield pixels**.
Ordinary File → Exit → No then called guest PostQuitMessage(0), GetMessage
returned WM_QUIT/AX zero, startup cleanup reached INT21/AH4C and guest exit0
at batch842; native exit0, no termination request, signal or leaks, no host
quit. Its in-flight control request ended UNKNOWN because natural termination
closed its socket; the independent guest/native evidence establishes exit.
No new gameplay, qualification, replay, performance or Windows oracle is claimed.

## Exact recovery, RAM default

Run this from repository root with Node24 and installed Info-ZIP supporting
implode and shrink. Default execution verifies the whole ZIP, full catalog,
all ten members, original recovery record and retained bytes **in RAM only**;
no network, writes, capacity polls or runtime. If required originals are absent,
stop: this recipe does not authorize downloading or partial replacement.

The optional future `--prepare` branch requires separate coordination with
real headroom: a real existing parent without symlink components, absent leaf,
1.5GiB plus rounded ten-file allocation plus 1MiB. All checks precede exclusive
mkdir and wx writes; headroom is rechecked immediately before writes and does
not reserve space from other writers. Preserve partial output after any error;
never overwrite or automatically retry. This write branch is **UNRUN** and
forbidden in the currently known below-floor state.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const spec = require('./test/test-castle-winds-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = 'scratch/runs/castle-winds-part1-10252-20261220/castle1z.zip';
const record = 'scratch/runs/castle-winds-part1-10252-20261220/recovery.json';
const original = 'scratch/runs/castle-winds-part1-10252-20261220/original';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'castle-winds-part1-original-11');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real parent, no symlink components');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = spec.INVENTORY.reduce((n, [, size]) =>
    n + ((BigInt(size) + stat.bsize - 1n) / stat.bsize) * stat.bsize, 0n);
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus all ten files');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing media');
}
if (prepare) headroom();
assert.strictEqual(fs.statSync(source).size, spec.ZIP_SIZE);
const members = spec.verifyZip(fs.readFileSync(source), (name, packed, size) =>
  execFileSync('unzip', ['-p', source, name], {
    timeout: 10000, maxBuffer: size + 1024, stdio: ['ignore', 'pipe', 'pipe'],
  }));
const inventory = JSON.parse(fs.readFileSync(record, 'utf8'));
assert.strictEqual(inventory.archiveBytes, spec.ZIP_SIZE);
assert.strictEqual(inventory.archiveSha256, spec.ZIP_SHA256);
assert.strictEqual(inventory.sourceUrl, 'https://classicdosgames.com/files/games/saadasoft/castle1z.zip');
assert.deepStrictEqual(inventory.files, spec.INVENTORY.map(([name, bytes, crc32, sha256]) =>
  ({ path: name, bytes, crc32, method: name === 'CASTLE.INI' ? 1 : 6, flags: 0, mode: 0, sha256 })));
assert.deepStrictEqual(fs.readdirSync(original).sort(), [...members.keys()].sort());
for (const [name, bytes] of members) {
  assert(fs.lstatSync(path.join(original, name)).isFile(), name + ' retained regular file');
  assert(bytes.equals(fs.readFileSync(path.join(original, name))), name + ' original equality');
}
spec.verify(require('./lib/apps').APPS[spec.ID]);
if (prepare) {
  headroom();
  fs.mkdirSync(dest, { mode: 0o700 });
  for (const [name, bytes] of members)
    fs.writeFileSync(path.join(dest, name), bytes, { flag: 'wx', mode: 0o600 });
  spec.verifyMembers(new Map(fs.readdirSync(dest).map(name =>
    [name, fs.readFileSync(path.join(dest, name))])));
}
console.log(prepare ? 'Prepared only all ten original files; runtime unrun' :
  'PASS complete ZIP/catalog/CRC-length-SHA/record/all10 original equality in RAM; zero writes');
JS
```

## Ownership, review and validation

Explicitly adopted all41 released WINTREKREG10640 files from FINAL11:42:32
before editing apps.js (Rome five plus twelve earlier three-file additions,
shared apps counted once). All inherited descriptors/full manifests/labels/
reviews must remain exact. Actual WinTrek predecessor apps SHA-256:
`a05b919d4d838882733fbd1a9ee6aadcba6e95e99aa2ed1ee388b66105e2ba40`.
The new dated review anchors that exact predecessor; no old review/census
weakening or ownership-coverage claim. FLOOD10660 source09e48 is disjoint.
Original notes/media/intakes/maps/candidate manifest and all foreign WIP,
holds/donors/recovery/UT proofs/pending Windows oracles remain unadopted.

Known inherited failures from10640 remain unresolved: the extra
`gen-app-file-sizes --check` reports **295 stale size entries**; legacy
`shadow-man-callback-census.test.js` rejects the unchanged `$th_ret` hash.
Neither is recorded as passing, and no foreign metadata is rewritten.

Known below1.5GB floor: RAM focused checks/tiny text only; no capacity polls,
full build, runtime, media writes, run allocation, cleanup, source views,
persistent modules or reservation changes. Required Node24 locked
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication remain **UNRUN**; all adopted WIP stays **uncommitted**.
No result.json is allocated under these restrictions. Box ID/state/expiry/
stop receipt: null. No workers, Wine, Python, CPU levers or deployment.

Focused checks PASS on Node24.18.1: Castle spec with77 intended faults;
all13 inherited app specs (including DOS32); app-file policy and size-stamping
with the actual QuakeII HTTP/host/VFS control path; protected closure;
production callback census497, producer mutation tests and review-chain refusal
controls; no-Python, tracked-test scratch-dependency and syntax checks. Tier
completeness3870 and actual unit discovery PASS. The exact documented default
recipe PASSes with filesystem writes, network and statfs disabled; its future
write branch remains UNRUN. Scoped whitespace checks PASS.

Removing only Castle restores the exact actual WinTrek apps hash. RAM evaluation
proves inherited descriptors, full manifests, labels, function sources, exports
and desktop entries exact. All40 inherited non-app files and15 original
ZIP/record/member/note paths preserve their initial full hashes. Actual WinTrek
anchor accepted, stale WinRoids refused; omitting only this review gives exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime` against
the full production inventory. Extra size-generator check FAIL295, identical
with/without Castle, with no Castle contribution. Legacy shadow-man census
FAIL at unchanged `$th_ret` as inherited; neither failure is hidden or fixed.

Ordinary harness errors were corrected without weakening assertions: initial
large stdout exceeded tool output bounds; cross-realm deepStrictEqual in the
recipe wrapper required same-realm execution; an initially subsetted census
wrapper was replaced with the full497-source inventory. One tool-output
assignment error occurred after the document was successfully created. These
were tool/harness errors, not automatic review rejections. No automatic review
rejection occurred. Exact Git base, current apps binary diff, three new-file
patches and all44 owned-file hashes are preserved as a RAM-verified compressed
session record; inherited41-file recovery chains remain intact. Full build and
commit/pull/push remain UNRUN.
