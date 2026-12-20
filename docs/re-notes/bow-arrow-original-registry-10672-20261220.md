# Bow and Arrow original 1.1: local registry and recovery

Task 10672, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
ID: `bow_arrow_original_shareware`. Minimal localOnly direct-copy descriptor
with the complete original two-file SHAREWARE distribution; no new runtime.

## Edition and historical terms

John Di Troia's original Windows game identifies version 1.1 Shareware Edition,
copyright 1992–1996. The actual original FILE_ID.DIZ and retained embedded
licence, Quick Help and Exit-dialog evidence were read privately. They describe
an archery game starting with balloon target practice. The original notice
permits copying/distribution in original unaltered form and requires registration
if use continues after a reasonable evaluation period. The Exit reminder
separates multimedia sound, help/hints, additional levels and bonus programs
reserved for the registered edition. This is historical package information,
not an inferred current licence or source grant. No registered/full-unlocked
edition or registration was obtained or attempted.

There is **no README or licence document member**. Neither is invented.
The original executable contains the notice/help. Both actual package files
remain required; FILE_ID.DIZ is distribution metadata, not an optional asset.
There is no installer. Launch the unaltered EXE directly with its companion.
An embedded reference to B&ARROW.INI does not justify generating a seed.
No arbitrary switches, OS override, DLL guesses, registry/config/save seeds,
clock/CPU changes or DESKTOP_APPS publication are added.

## Exact media identity and closure

Retained archive: `scratch/runs/bow-arrow-original-10232-20261220/BA110.ZIP`.
Length **58104**, SHA-256
`7f4cb297d837232f29312f0e9be0ccc914a91743e32870486f1a7f8732044ce2`.
Original intake: same run's `recovery.json` and `zip-catalog.json`.
Complete retained original tree: `test/binaries/candidates/bow-arrow-original/`.
All remain read-only and unadopted; no download or extraction to disk occurred.
Provenance is retained in the original intake; the recipe below pins its URL.

| Original member (ZIP order) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| B&ARROW.EXE | 315216 | 93836f80 | d7772eab8df8d305560a4dbd0b14188e5160f3271323f5add8f7c2650ff4814f |
| FILE_ID.DIZ | 228 | b5e92a93 | 13f913376736ed9c085ee569364fd492ebc4f49eebed6bb412f06bf038dfa62b |

Expanded total **315444 bytes**. The ZIP has exactly two contiguous root regular
DOS archive members, flags2 (deflate maximum compression; no encryption/data
descriptor), method8, no member extras/comments. Its EOCD is at57126 and has
an actual956-byte historical BBS comment; the full ZIP hash pins that comment,
whose promotional claims are not a security finding. Verification checks the
complete single-disk catalog, local/central flags/method/timestamps/CRC/lengths,
raw exact-case names, regular attributes, offsets and bounded contiguous
payloads with no gaps, hidden entries or trailing data. Only after the complete
safe catalog passes are both members inflated into bounded RAM buffers. Every
member must match CRC32, length and SHA-256 and equal its retained file byte
for byte. The self-contained tracked spec reads no media or scratch paths.

Future canonical destination: `test/binaries/shareware/bow-arrow-original-11/`.
Guest EXE `C:\BOWARROW\B&ARROW.EXE`, cwd `C:\BOWARROW`; required
FILE_ID.DIZ at exact case in that same directory. Existing Win16 app-file
policy keeps the companion eager. No canonical media is written by this task.

## Already earned behavior, not a new qualification

[Original10232](bow-arrow-original-10232-20261220.md), including its later
actual gameplay and Quit section, records an aimed shot: right-click load,
left hold/draw, aim and release, arrow flight, two balloon bursts and Score80.
F4 stopped the game and High Score became80; the attempted ctl --alt flag was
not interpreted, so this was F4/Stop Game. File → Exit and the reminder's OK,
without Register, produced guest Exit0 at batch6646 and native exit0 with no
signal, termination or leaks. A pending control request lost its socket during
natural exit; this is separate from the independent successful exit evidence.
The earlier unimplemented FloodFill failure was closed before that successful
fresh scope. Quick Help/intro text overlap remains documented. No level
completion, later-level coverage, walking, full visual fidelity or browser
validation is claimed. No new gameplay, qualification, replay or perf run.

## Exact recovery: RAM verification by default

Run from repository root with Node24. The default verifies the whole ZIP,
complete safe catalog, both decoded CRC-length-SHA identities, full intake and
both retained originals in RAM only: no writes, network, statfs or runtime.
If originals are missing, stop; no download or partial replacement is authorized.
The tracked spec supplies bounded built-in deflate decoding, with no external
extractor or persistent module.

Optional future `--prepare` requires separate coordination with actual
headroom: real existing parent without symlink components, absent destination,
1.5GiB plus rounded complete two-file allocation plus1MiB. Headroom and absence
are rechecked before exclusive mkdir and wx writes; this is not a reservation.
On error preserve partial output, never overwrite or automatically retry.
The future write branch is **UNRUN** and forbidden in the known below-floor state.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-bow-arrow-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = 'scratch/runs/bow-arrow-original-10232-20261220/BA110.ZIP';
const record = 'scratch/runs/bow-arrow-original-10232-20261220/recovery.json';
const original = 'test/binaries/candidates/bow-arrow-original';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'bow-arrow-original-11');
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
const inventory = JSON.parse(fs.readFileSync(record, 'utf8'));
assert.strictEqual(inventory.archiveBytes, spec.ZIP_SIZE);
assert.strictEqual(inventory.archiveSha256, spec.ZIP_SHA256);
assert.strictEqual(inventory.total, 315444);
assert.strictEqual(inventory.allocation, 323584);
assert.strictEqual(inventory.allSafeCompleteCrc, true);
assert.strictEqual(inventory.archive, path.resolve(source));
assert.strictEqual(inventory.dest, path.resolve(original));
const catalog = JSON.parse(fs.readFileSync(
  'scratch/runs/bow-arrow-original-10232-20261220/zip-catalog.json', 'utf8'));
assert.deepStrictEqual(catalog, {
  total: 315444, allocation: 323584,
  files: spec.INVENTORY.map(([name, bytes, crc32, sha256]) => ({ name, bytes, crc32, sha256 })),
  allSafeCompleteCrc: true,
});
assert.strictEqual(inventory.url, 'https://www.infania.net/misc1/shareware/Shareware%20Extravaganza%208%20%28Most%20Significant%20Bits%29%20%28Disc%203%29/WINGAME1/BA110.ZIP');
assert.deepStrictEqual(inventory.files, spec.INVENTORY.map(([name, bytes, , sha256]) =>
  ({ path: name, bytes, sha256, directory: false })));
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
  'PASS complete ZIP/catalog/CRC-length-SHA/record/both original equality in RAM; zero writes');
JS
```

## Ownership, review and validation

Explicit ADOPT ALL44 released CASTLEREG10664 FINAL12:05:46 before editing
lib/apps.js: Rome five plus thirteen prior three-file additions through Castle,
shared apps counted once. All inherited descriptors/full manifests/labels/reviews
remain exact. Actual current Castle predecessor apps SHA-256:
`3ebf6920303d9a83d87c4e33785c4af19c07a035d005043b7254dbdfdf6da361`.
The dated review anchors this predecessor, with no old review/census weakening.
POLY10668 source09e50 is active/disjoint and all other WIP is untouched.
Original notes/media/intakes/maps/candidate manifest remain read-only unadopted;
originals/holds/donors/recovery/UT proofs/pending Windows oracles are preserved.

Inherited unresolved failures remain: extra gen-app-file-sizes --check reports
295 stale size entries; legacy shadow-man-callback-census rejects unchanged
th_ret hash. No foreign metadata rewrite or false pass is authorized.

Known below1.5GB floor: RAM focused/tiny text only. No capacity polls, full
build, game, installer, media writes, run allocation, cleanup, source views,
persistent modules or reservation changes. Required Node24 locked
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication remain **UNRUN**. All adopted WIP remains **uncommitted**.
No new run/result.json is allocated. Box ID/state/expiry/stop receipt: null.
No workers, Wine, Python, CPU levers or deployment.

Focused checks PASS on Node24.18.1: Bow's self-contained spec with41 intended
faults (including missing/optional/miscased DIZ, invented README/licence/DLL,
registered/freeware labels, switches and OS/seed overrides); all14 predecessor
app specs including DOS32; app-file policy and size stamping with the actual
Quake II HTTP/production-loadFiles/VirtualFS control and stale-length rejection;
protected closure; production callback census497, producer mutation tests and
review-chain refusal controls. No-Python, tracked-test scratch dependency,
syntax and scoped whitespace checks PASS. Tier completeness3872 and actual
unit discovery PASS. The exact documented default recipe PASSes with filesystem
writes, network and statfs disabled; the future write branch remains UNRUN.

Removing only Bow's block restores the exact actual Castle predecessor hash.
RAM evaluation verifies all inherited descriptors/full manifests/labels,
function sources, exports and desktop entries exact. All43 inherited non-app
files and all9 pinned original note/archive/intake/member/evidence paths retain
their initial full hashes. Actual Castle review anchor accepted; stale WinTrek
anchor refused. Omitting only Bow's review produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`
against the full497 production inventory. The extra size generator FAIL295 is
identical with/without Bow, with no Bow contribution. Legacy shadow-man census
FAIL at unchanged `$th_ret` is reproduced and remains unresolved.

Ordinary harness errors were corrected without weakening assertions: oversized
initial RAM-snapshot stdout, an EOCD probe that initially overlooked the actual
BBS comment, a wrong directory for the legacy test, and a shebang passed to
Function. These were tool errors, not automatic review rejections; no automatic
review rejection occurred. Exact Git base, current apps binary diff, all three
new-file patches and all47 owned-file hashes are retained as a RAM-verified
compressed session record. Inherited44-file recovery chains remain intact.
Full build and commit/pull/push remain UNRUN under the stated disk restriction.
