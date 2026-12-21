# WinTrek original 1.00: complete local registry and recovery

Task 10640, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
Registry ID: `wintrek_original_shareware`. Minimal localOnly direct-copy
descriptor, complete five-file manifest and self-contained spec; no runtime.

## Original edition and terms

The [9968 package record](wintrek-complete-package-9968-20261219.md)
identifies **WinTrek Version 1.00**. Its original README.WRI names **Joseph
Jaworski** for registration, explicitly requires all five listed files whenever
distributing evaluation copies, and describes registration providing a printed
manual and newer diskette. This is **shareware**, not freeware or a registered
retail substitute. The README requires Windows 3.1, a Windows-compatible mouse,
VGA and approximately 950K disk space; those are package statements, not newly
measured compatibility. No current grant beyond the historical evaluation
statement or source-code permission is inferred.

Retained provenance: <https://win16.page/dl/games/wintrek/wintrek.zip>.
No URL was visited or downloaded. The old author-page 404 was not retried.
A later six-file manual inventory does not describe this original release.

Whole original ZIP:
`scratch/runs/wintrek-complete-package-9968-20261219/wintrek.zip`,
**594727 bytes**, SHA-256
`901aeb1822d0000171207ee1e8b7540d3952dd344141907f3cb4bcf32631171b`.
The original package-inventory.json in that run pins all five files, total
**916725 bytes**. Retained originals:
`test/binaries/candidates/wintrek-original-100/`.
These records, original notes, intakes, maps, media and candidate manifest
remain read-only and unadopted.

| Original root member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| WINTREK.EXE | 144144 | bd9d64ff | f937c721c431c2ac333381424d195e127a1205eb4211bd22899b4f9101d17616 |
| WINTREK1.DLL | 242112 | 9c2b8677 | 6c2647235b6bd2c163b9b0183f49e1e2c2d35624564e9c6c3967c7cfb77d931b |
| WINTREK2.DLL | 519136 | 681c2bc4 | 5d308d7fc48bc7cd9e61da2888b5a5befad7e7c246172a48067e7f64a4edd382 |
| WINTREK.HLP | 7109 | 6472c355 | 393bee56b8c9c7bb39f85c427a1c01ed65ff283aa16cd012fe39b4d230d67ff0 |
| README.WRI | 4224 | 017d9472 | c138f8946657cea0a4830ac8df4c0950da91d864860dee7546ad63fbd16fe084 |

The complete catalog order is DLL1, DLL2, EXE, HLP, README. All five are
unencrypted **method 6 PKZIP implode**, flags zero, regular DOS archive files.
RAM verification checks whole ZIP length/SHA, exact raw root names/order,
single-disk counts, local/central flags/method/time/CRC/length/name equality,
attributes, bounded contiguous local extents and central extent, no extras,
comments, descriptors, hidden entries, gaps or trailing bytes. Only after the
entire catalog passes does bounded `unzip -p` decode each member to stdout;
every decoded member must match its length, CRC32 and SHA-256 and equal its
retained original byte for byte. No extraction to disk occurs. Initial
inspection mistakenly tried deflate decoding; ordinary zlib format errors
identified method6, with no files written or automatic review rejection.

## Manifest and existing gameplay evidence

Future canonical destination: `test/binaries/shareware/wintrek-original-100/`.
All five exact-case files are placed together in guest `C:WINTREK`;
executable `C:WINTREKWINTREK.EXE`, working directory `C:WINTREK`.
`requiredFiles: true` requires all four companions. Existing Win16 policy
keeps them eager. No arbitrary switches, seed, OS override, DLL guesses,
startup state, persistence setting or DESKTOP_APPS entry is added.
Pins in the spec document identity; the descriptor adds no host integrity
enforcement. Verify original bytes before future use.

The later [10184 RoundRect/gameplay record](wintrek-roundrect-10184-20261220.md)
supersedes 9968's old startup blocker. Its one ordinary original process passed
File/New and briefing, showed Status/Messages/SRS/Controls, and accepted SRS
and NAV commands. Executing impulse first reported **All Stop at Sector 3,1**
(batch2610); ordinary NAV compass/impulse/execute then reported **Sector 5,1**
(batch3260), with Impulse Engines Engaged messages. This is a retained
player-command/world-position consequence, not merely visible windows.
Some stale overlapping artwork/digit artifacts remained; full visual parity
was not established.

File/Exit at batch3290 opened Save Game; ordinary **No** produced guest
**Exit code0**, ending batch3446, native supervisor exit0, no signal,
termination request or leak. This is guest Quit, distinct from supervisor
retirement. No new gameplay, qualification, replay, performance, scored combat
or Windows reference claim is made. Originals, holds, donors, recovery maps
and helpers, UT proofs and pending Windows oracles are untouched.

## Exact recovery: RAM verification by default

Use Node24 from repository root with installed Info-ZIP `unzip` supporting
method6. The default below performs complete verification in RAM: no network,
writes, capacity polls or game execution. The tracked spec has no media or
scratch dependencies; this operator recipe alone supplies retained buffers.
If originals are unavailable, the provenance/pins identify the required media;
this task authorizes no download, partial recovery or terms acceptance.

Only future separately coordinated `--prepare` may write all five files. It
requires a real existing parent without symlink components, an absent
destination leaf, and **1.5 GiB plus rounded five-file allocation plus 1 MiB**
free. All ZIP/catalog/member/original/record checks finish before exclusive
mkdir and `wx` writes. Headroom is checked again immediately before writing;
it is not a reservation against other writers. Preserve partial output if a
write fails; never overwrite or automatically retry. The write branch is
**UNRUN**, forbidden under the currently known below-floor state.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const spec = require('./test/test-wintrek-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = 'scratch/runs/wintrek-complete-package-9968-20261219/wintrek.zip';
const record = 'scratch/runs/wintrek-complete-package-9968-20261219/package-inventory.json';
const original = 'test/binaries/candidates/wintrek-original-100';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'wintrek-original-100');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real parent, no symlink components');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = spec.INVENTORY.reduce((n, [, size]) =>
    n + ((BigInt(size) + stat.bsize - 1n) / stat.bsize) * stat.bsize, 0n);
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus all five files');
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
assert.strictEqual(inventory.total, 916725);
assert.deepStrictEqual(inventory.files, spec.INVENTORY.map(([name, bytes, , sha256]) =>
  ({ name, bytes, sha256 })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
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
console.log(prepare ? 'Prepared only all five original files; runtime unrun' :
  'PASS complete ZIP/catalog/CRC-length-SHA/record/all5 original equality in RAM; zero writes');
JS
```

For a future write only, use `node - --prepare <<'JS'` with the identical
script. No installer is needed. Future runtime requires separate safe
admission, current locked build/coherent module facts, emulator slots and native
supervision. This recipe runs no emulator or game.

## Ownership and validation limits

Explicitly adopted **ALL38** released WINROIDSREG10636 FINAL **11:35:07** before
editing apps: Rome five plus MicroMan/WinRisk/Alien/WinSoko/Bermuda/HyperBall/
LaserAge/Speedy/Rival/DXBall2/WinRoids three each, shared apps counted once.
All inherited descriptors, full manifests, labels and reviews remain exact.
Removing only the WinTrek block restores actual WinRoids apps SHA-256
`3ad2c2ee20e0ffc8da29770687aa468c6f7688a429430348e59898b1e56db729`.
The new dated review anchors that actual predecessor; no old review, census,
policy or discovery gate is weakened. DCSET10632 source09e42 was active and
disjoint at assignment and has since released; it and all other WIP remain
untouched and unadopted.

Known disk is below the 1.5GB floor: RAM focused checks/tiny text only.
Required Node24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication remain **UNRUN**. All adopted WIP is uncommitted.
Before any future code commit, run that build and focused checks on current
main, then explicit own-path commit and immediate strict-SSH pull/push.
The additional size-generator check has **295 inherited stale entries**
already diagnosed by10636; generated foreign metadata stays untouched and
this gate is not claimed to pass.

No capacity polls, run allocation, cleanup, source views, persistent modules,
media writes, runtime, reservation changes, Python, Wine, workers, boxes,
CPU levers or deployment. Box ID/state/expiry/stop receipt: **null**.
Conditional evidence ID:
`scratch/runs/wintrek-original-registry-10640-20261220/`.
No directory or result.json is allocated below the known floor; none is
fabricated. Session evidence retains Git HEAD, exact HEAD-relative binary apps
diff, all three new-file patches and inherited-path hashes. Predecessor38
recovery remains in10636's session and its predecessor chain.

Node **v24.22.1** focused checks PASS: the new self-contained five-file spec
and **50 intended faults**, all twelve predecessor specs (WinRoids, DXBall2,
Rival, Speedy, LaserAge, HyperBall, Bermuda, WinSoko, Alien Force, WinRisk,
MicroMan and DOS32/Rome), app-file policy and size-stamping regression,
protected-closure contract, **497**-boundary census, producer mutation tests,
14 census-reconciliation rejection controls, anchored review-chain controls,
no-Python and test-scratch-dependency gates. Tier completeness reports
**3867 files**; the actual collector discovers this new .js test in **unit**.
Syntax and scoped whitespace checks pass. The size-stamping regression is
distinct from the inherited failing size-generator check above.

The exact documented RAM-default recipe PASSes with filesystem writes,
network and statfs disabled, checking the complete ZIP/catalog/member pins,
original package record and all five retained byte equalities. Its future
write branch remains UNRUN. Removing only the new block restores the actual
WinRoids predecessor hash. RAM evaluation proves all inherited descriptors,
full manifests, labels, function sources, exports and desktop entries exact;
all **37 inherited non-app files** and **nine original note/ZIP/record/member
paths** retain their initial hashes. Actual WinRoids review anchor accepted,
stale DXBall2 anchor refused; omitting only the new review gives exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.

An additional, separate legacy `tools/shadow-man-callback-census.test.js`
FAILs at its unchanged `src/05-alu.wat:$th_ret` fixture/hash assertion:
`changed producer src/05-alu.wat:$th_ret (sha256); review its lifetime`.
That test compares the immutable census directly without current feature
reviews; its inputs do not include apps.js or any new WinTrek file. It is
outside the owned group and remains unchanged. This failure is not counted as
a passing gate. The current production census and intended producer mutation/
review-chain tests above pass. No automatic review rejection occurred.

