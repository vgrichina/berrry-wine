# Bang! Bang! original 1.00: local registry and recovery

Task 10684, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
ID `bang_bang_original_shareware` is a minimal localOnly direct-copy entry for
David B. Lutton II's original 1990 shareware, with its complete two-file package.

## Original notice and help

The retained original executable notice and original HC30 help transcription
were read privately. The notice permits copying and distribution provided the
program remains unchanged, and requests a $10 donation from users keeping a
copy. This documents the original shareware terms; it does not infer freeware,
source, modification or additional rights. Historical contact details are omitted.
The help describes Game / New, Aim!, angle and velocity, then Fire!, and ordinary
File / Exit. Medium accuracy, Wind, Divots and two-player turns are defaults.

No installer or extra runtime is in this package. BANGBANG.HLP is required beside
the executable. There is no FILE_ID.DIZ, README or licence-file member; none is
invented. No arbitrary switches, configuration/registry/save seeds, OS override,
DLL guesses or DESKTOP_APPS publication are added.

## Exact original closure

Read-only retained ZIP:
`scratch/runs/bang-bang-original-10260-20261220/BANGBANG.ZIP`.
Length **33307**, SHA-256
`3f2fad9951905735591ba85874897ef0479d961e03f654d85a14c17e657581e2`.
Complete originals remain in that run's `original/`; original intake is
`research.json`. These and the original notes/media/intakes/maps/candidate
manifest remain read-only and unadopted. No download or extraction to disk occurs.

| Original member (ZIP order) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| BANGBANG.EXE | 73216 | f4e09f6a | bf72dfcb55be20a62ad359fbb2731c623cc47ca09d9d4068d215bfb1239b6e82 |
| BANGBANG.HLP | 16594 | 1fd488be | 7c9b164e93129df8ee8eaab4a0cfab36358d4bc1f75b041da93c8f723ac61d7a |

Expanded total **89810 bytes**. The complete single-disk ZIP has two contiguous
root regular DOS members, deflate method8, central flags0x0002 and exact original
local flags0x8002 (reserved bit15 differs). Encryption/data-descriptor bits are
clear. Local and central method/timestamp/CRC/lengths and raw exact-case names
agree. There are no member extras/comments or hidden entries/gaps. EOCD at33209
has a76-byte historical archive comment, pinned by the whole-file hash; its
promotional wording is not treated as a security finding. Both decoded buffers
match length/CRC32/SHA-256 and both retained originals byte for byte. The complete
safe catalog is checked before bounded RAM inflation. The larger IA/RGB ZIP
variants are not substitutes, even if individual member checksums match.

Future canonical destination:
`test/binaries/shareware/bang-bang-original-100/`.
Guest EXE `C:\BANGBANG\BANGBANG.EXE`, cwd `C:\BANGBANG`, with required
`C:\BANGBANG\BANGBANG.HLP`. Existing Win16 app-file policy keeps the companion
eager. The canonical media destination is not created by this task.

## Already earned behavior

[Original10260](bang-bang-original-10260-20261220.md) records the first controller
Map-query error before Fire and its closed UNKNOWN scope, then a separate fresh
launch refused before process creation. Neither is an emulator failure or a shot.
[First-shot10268](bang-first-shot-10268-20261220.md) independently verifies the
same original package and records one ordinary Fire at46degrees and power/velocity
180, with default Medium accuracy, Wind, Divots and two-player mode. New chose
wind43km/h. At batch410, 229 former green terrain pixels became cyan sky within
x217..227/y299..344; all persisted another200batches to610. This establishes a
terrain consequence, with no target-hit or score claim.

Ordinary File / Exit produced guest Exit0 at batch621 and native status0, no
signal, termination request/cause or leaks, and tracked PIDs absent. The final
control reply lost its socket and conservatively marked UNKNOWN; that retained
control outcome is separate from the independent natural-exit proof. No post-exit
snapshot is claimed. No new gameplay, qualification, replay or performance run.

## Exact recovery: RAM verification by default

From repository root, use Node24. The default below verifies the entire selected
ZIP, complete safe catalog, both decoded CRC/length/SHA identities, full intake
member identity and equality to both complete retained originals in RAM. It
does not write, access the network, poll capacity or execute the guest. Missing
originals mean stop, not download or substitute a partial package. The tracked
self-contained spec reads no media or scratch paths; the caller supplies bytes.

Future `--prepare` requires separate coordination with actual headroom and an
exclusive fresh destination under a real existing parent without symlinks.
It requires1.5GiB plus rounded complete file allocation plus1MiB; rechecks absence
and headroom immediately before exclusive mkdir/wx writes; and preserves any
partial output on error without overwriting or automatic retry. This is not a
reservation. That branch is **UNRUN**, forbidden in the known below-floor state.
For that future branch only, change the first line to `node - --prepare <<'JS'`.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-bang-bang-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const root = 'scratch/runs/bang-bang-original-10260-20261220/';
const source = root + 'BANGBANG.ZIP', original = root + 'original';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'bang-bang-original-100');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real parent, no symlink components');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = spec.INVENTORY.reduce((n, [, size]) =>
    n + ((BigInt(size) + stat.bsize - 1n) / stat.bsize) * stat.bsize, 0n);
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus both files');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing media');
}
if (prepare) headroom();
assert.strictEqual(fs.statSync(source).size, spec.ZIP_SIZE);
const members = spec.verifyZip(fs.readFileSync(source));
const intake = JSON.parse(fs.readFileSync(root + 'research.json', 'utf8'));
assert.strictEqual(intake.bytes, spec.ZIP_SIZE);
assert.strictEqual(intake.sha256, spec.ZIP_SHA256);
assert.strictEqual(intake.expanded, 89810);
assert.strictEqual(intake.mediaWritten, true, 'historical acquisition only');
assert.strictEqual(intake.url, 'https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/BANGBANG.ZIP');
assert.deepStrictEqual(intake.members, spec.INVENTORY.map(([name, size, crc32, sha256], i) =>
  ({ name, size, compressed: [24816, 8193][i], method: 8, mode: '0', crc32, sha256 })));
assert.strictEqual(fs.realpathSync(original), path.resolve(original), 'real original directory');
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
console.log(prepare ? 'Prepared only both original files; runtime unrun' :
  'PASS complete ZIP/catalog/CRC-length-SHA/intake/both original equality in RAM; zero writes');
JS
```

## Ownership and validation

Explicit ADOPT ALL47 released BOWREG10672 FINAL12:13:34 before editing
lib/apps.js: Rome five plus fourteen prior three-file additions through Bow,
shared apps counted once. Actual Bow predecessor SHA-256:
`8016d6ff28a575c3fa44260b18e7dbeadfb6f3e903176991f488d5b0e40a60da`.
The new dated review anchors that output; no old review or census is weakened.
All inherited descriptors/full manifests/labels/reviews remain exact.
POLYRGN10680 owns09e52; other WIP remains unadopted. Originals, holds, donors,
recovery maps, UT proofs and pending Windows oracles are preserved.

Known below1.5GB floor: RAM checks/tiny text only. No capacity polls, full build,
game, media writes, run allocation, cleanup, source views, persistent modules or
reservation changes. Required Node24 locked
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh` and
commit/pull/push publication remain **UNRUN**. All50 adopted/new paths remain
**uncommitted**. No new run/result.json is allocated. Box ID/state/expiry/stop
receipt are null. No workers, Python, Wine, CPU levers or deployment.

Inherited failures remain unresolved: the extra gen-app-file-sizes --check has
295 stale sizes, and the legacy shadow-man callback census rejects unchanged
th_ret. These are not treated as passes or repaired by changing foreign metadata.

Focused checks PASS on Node24.18.1: new self-contained spec with42 intended
faults, all15 predecessor app specs including DOS32, app-file policy and size
stamping with actual QuakeII HTTP/production-loadFiles/VirtualFS control and
stale-length rejection, protected closure, production callback census497,
producer mutation checks and review-chain refusal controls. No-Python and
tracked-test scratch-dependency gates PASS. Tier completeness3874 and actual
new-spec UNIT discovery PASS (the total includes concurrent foreign test work).
The exact documented default recipe PASSes with filesystem writes, network
modules and statfs disabled; future prepare remains UNRUN.

Removing only Bang's block restores the actual Bow predecessor source hash.
RAM checks prove inherited descriptors/full manifests/labels/functions/exports/
desktop entries exact; all46 inherited non-app files and all9 pinned original
note/archive/member/intake/terms/help/candidate paths retain their initial full
hashes. The actual Bow review anchor is accepted, stale Castle is refused,
and omitting only the new review produces exactly the changed lib/apps.js
host-file SHA diagnostic against all497 production boundaries. The size
generator FAIL is byte-identical with/without Bang and contributes no new stale
size; legacy th_ret FAIL remains honestly unresolved.

Ordinary read/harness errors (nonexistent generic docs/test path, truncated
initial snapshot output, original local reserved-bit difference and a duplicate
lexical name in the recipe verifier) were corrected without weakening gates.
No automatic review rejection occurred. Exact Git base, current apps binary
diff, all three new-file patches and all50 owned-path hashes are retained in a
RAM-roundtripped compressed session record; inherited recovery chains remain
intact. Full build and publication remain UNRUN under the stated restriction.
