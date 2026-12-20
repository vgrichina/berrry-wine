# WinRoids original 1.0: complete local registry and recovery

Task 10636, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
Registry ID: `winroids_original_shareware`. This adds a minimal localOnly
direct-copy descriptor and complete five-file manifest. No original is run.

## Source, edition and terms

The retained [9984 intake](winroids-original-gameplay-9984-20261219.md)
identifies Stephen Baxter's **WinRoids 1.0, 1993 shareware**. Historical listing:
<https://win16.page/winroids.htm>; original distribution link:
<https://win16.page/dl/games/winroids/wroids10.zip>. These are retained
provenance, not pages revisited or downloads performed by this task.

Original ZIP: `scratch/runs/winroids-original-gameplay-9984-20261219/wroids10.zip`,
**220445 bytes**, SHA-256
`4b7f8aa3dda1cd4ba48f4ddc4342a7a67d9c71f654abcfe289d13b93d34e9be4`.
Retained extracted originals and intake:
`scratch/runs/winroids-native-gameplay-10016-20261219/original/` and its sibling
`intake.json`. All are read-only and unadopted. This task checks the entire ZIP
and all five retained files in RAM; it downloads, extracts to disk and runs
nothing.

The package README dated 7 June 1993 identifies Copyright 1993 Stephen Baxter,
permits historical shareware distribution among friends, requests registration
if enjoyed, and points to the help file for registration. This does **not**
imply freeware or a source-code grant. README requires **Windows 3.1 or higher**;
the distributor's Windows 3.0 with Multimedia Extensions minimum differs.
These are package/listing statements, not newly measured compatibility.
No terms are newly accepted and no current redistribution entitlement beyond
the retained historical statement is inferred.

| Original root member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| `WINROIDS.EXE` | 346880 | `f46088e9` | `c1d18817ffc7729d088a4ac846910edcaeccc3d932a27f62bb90ced2ddfa53bc` |
| `WINROIDS.HLP` | 24379 | `5714ca2b` | `8a3534fe4d2fcfefded940d42dc8f9ac2175227ce7c55bb20dba06f9d59e9da1` |
| `DREAMS.MID` | 59873 | `5c38f3c3` | `2107e3c98a1d50b73c4093309dff94cae9a90444f20b84bfb0589226c09bb48f` |
| `WINROIDS.MID` | 67715 | `792b2d93` | `698953b82b0416b7fd19b874511fd1dc904ccf520c75c0099b6f0d1f4deb6cf0` |
| `README.TXT` | 1087 | `62e8c4e6` | `59f3eef687bb692f7563739ccf9f0f6d29b595b514dd37fe3ba1df483132670d` |

Total **499934 bytes**. The complete central directory contains exactly these
five unencrypted deflated regular root files. Verification checks exact raw
names/order, flags/method, disk numbers, local/central metadata equality,
bounded contiguous local extents, complete compressed-byte consumption,
no extras/comments/hidden entries/trailing data, and every decoded member's
CRC32, length and SHA-256. Every decoded buffer equals its retained original;
all member lengths and SHA-256 pins also match 10016's intake.

## Manifest and inherited compatibility evidence

Future canonical destination:
`test/binaries/shareware/winroids-original-10/`. The registry's `binaries/`
URL uses the existing `test/binaries/` mapping. All five exact-case files live
together in guest `C:\WINROIDS`; executable `C:\WINROIDS\WINROIDS.EXE`, working
directory `C:\WINROIDS`. `requiredFiles: true` requires every companion;
small Win16 files use the existing eager policy. No guessed DLL, arbitrary
switch, seed, OS override, persistence setting or desktop entry is added.
The spec pins source identity independently; this is not new host integrity
enforcement, so verify recovery bytes before future use.

- [10016](winroids-native-gameplay-10016-20261219.md) reached native File →
  New Game and an asteroid arena, then the actual Options MapVirtualKey gap.
- [10084](winroids-directory-combo-10084-20261219.md) earned New Game, Options
  labels Z/X/L/M/Space and the MIDI dropdown's blank sentinel plus both MIDI
  filenames. The matched combined L/M/Z hold versus idle changed ship
  position/orientation and energy (1960 versus 1980), with score zero in both.
  This is an input consequence, not scored hits or isolated proof of each key.
- Its File → Quit failed at MMSYSTEM.702. The later
  [10100 adoption](winroids-mci-quit-10100-20261219.md) and
  [10120 original verification](wintrek-queue-api-10120-20261219.md)
  supersede that old failure: original Options/File-Quit reached
  **ExitProcess(0), batch3805**, final syncDepth=0/eip=0/yield=2/quit=0,
  supervisor leaked=false. This is historical evidence, not a fresh run here.

No new gameplay, score/hit, isolated-key, MIDI playback, qualification, snapshot,
replay or performance claim is made. Original notes, media, intakes, maps,
holds, donors, recovery helpers, UT proofs and pending Windows oracles remain
untouched. No real Windows oracle is newly requested or replaced with Wine.

## Exact recovery: RAM verification by default

Run with Node24 from the repository root. The default below performs complete
ZIP and retained-file verification in RAM, with no writes, network or capacity
poll. The tracked spec has no filesystem/media/scratch dependency: only this
operator recipe supplies original buffers. The historical source URL and pins
identify recovery media if retained originals are unavailable; this task
authorizes no acquisition or restoration.

Only a future separately coordinated `--prepare` may write the five files.
It requires an existing real parent without symlink components, an absent
destination leaf, and 1.5 GiB free plus rounded five-file allocation and 1 MiB
allowance. All media and intake checks finish before exclusive mkdir/`wx`.
The second headroom observation is not a reservation against other writers.
On failure preserve partial output for review; do not overwrite or retry.
The write branch is **UNRUN** and forbidden under the current below-floor state.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-winroids-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const retained = 'scratch/runs/winroids-native-gameplay-10016-20261219';
const source = 'scratch/runs/winroids-original-gameplay-9984-20261219/wroids10.zip';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'winroids-original-10');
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
const members = spec.verifyZip(fs.readFileSync(source));
const intake = JSON.parse(fs.readFileSync(path.join(retained, 'intake.json'), 'utf8'));
assert.strictEqual(intake.zip, source);
assert.strictEqual(intake.bytes, spec.ZIP_SIZE);
assert.strictEqual(intake.sha, spec.ZIP_SHA256);
assert.deepStrictEqual(intake.inventory, spec.INVENTORY.map(([name, bytes, , sha256]) =>
  ({ name, bytes, sha256 })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
const original = path.join(retained, 'original');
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
  'PASS complete ZIP/catalog/CRC-length-SHA/intake/all5 original equality in RAM; zero writes');
JS
```

For a future write only, append `--prepare` to the `node -` line. No installer
is needed: this is direct-copy recovery of all five original files. Future
runtime requires its own safe admission, current locked build/coherent module
facts, emulator slots and native supervision; none is run by this recipe.

## Ownership and validation limits

Explicitly adopted **ALL35** released DXBALLREG10628 FINAL **11:25:24** before
editing `lib/apps.js`: Rome five plus MicroMan, WinRisk, Alien, WinSoko,
Bermuda, HyperBall, LaserAge, Speedy, Rival and DXBall2 three each, shared apps
counted once. Every inherited descriptor, full manifest, label and review stays
exact. Removing only the new WinRoids block restores actual DXBall2 apps SHA-256
`7a8f870de78842ebccba4042a80e3be6a75ed09b106220bdaff83f07e1d4b195`.
The new dated review uses that actual predecessor, with no old review or census
weakening. DCSET10632 source09e42 is active/disjoint and all other WIP remains
unadopted.

Known storage is below the 1.5 GB floor: RAM focused checks/tiny text only.
Required Node24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication remain **UNRUN**. All adopted WIP remains uncommitted.
Before a future code commit, run that build and focused checks on current main,
then an explicit own-path commit and immediate strict-SSH pull/push.
No capacity polls, run allocation, cleanup, source views, persistent modules,
media writes, runtime, reservation changes, Python, Wine, workers, boxes,
CPU levers or deployment. Box ID/state/expiry/stop receipt: **null**.

Conditional evidence ID: `scratch/runs/winroids-original-registry-10636-20261220/`.
No directory or result.json is allocated below the known floor; none is
fabricated. Session evidence retains Git HEAD, exact HEAD-relative binary apps
diff, all three new-file patches and inherited-path hashes. ALL35 predecessor
recovery remains in DXBall2 10628's session and its predecessor chain.

Node **v24.18.1** focused checks PASS: new self-contained spec and **50 intended
faults**; all eleven predecessor specs (DXBall2, Rival, Speedy, LaserAge,
HyperBall, Bermuda, WinSoko, Alien Force, WinRisk, MicroMan and DOS32/Rome);
app-file policy and size-stamping regression; protected-closure contract;
**497**-boundary callback census and producer mutation tests; anchored review
chain controls; no-Python and test-scratch-dependency gates. Tier completeness
reports **3865 files** and the actual collector discovers the new `.js` test
in **unit**. Syntax and scoped whitespace checks pass.

The additional `tools/gen-app-file-sizes.js --check` reports **295 stale
inherited media entries**. The identical failure is reproduced with only the
WinRoids descriptor omitted (the actual predecessor descriptor set), with
identical diagnostics. The new canonical destination is absent and contributes
no stale entries. The generated registry is unowned and unchanged; this is an
explicit unresolved prerequisite for any later full build, not a passing gate.
No full build is attempted below the known floor.

The exact documented RAM-default recovery PASSes with filesystem writes,
network and `statfs` disabled, verifying complete ZIP/catalog/CRC-length-SHA,
intake and all five original byte equalities. Future write branch and all
runtime remain UNRUN. An initial verification harness used separate VM realms,
which caused strict prototype equality to reject structurally equal intake
objects; running the unchanged recipe in the same realm corrected the harness
without altering any assertion. No automatic review rejection occurred.

Removing only the new block restores the actual DXBall2 predecessor hash.
Evaluating both sources in RAM proves every inherited descriptor/full manifest,
label, function source, export and desktop entry exact. All **34 inherited
non-app files** and **12 original note/media/intake paths** retain their initial
hashes. Omitting only the new review produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
The actual DXBall2 review anchor is accepted and a stale Rival anchor refused.
No old review, census, policy or discovery gate is weakened. Session
`FINAL10636_PATCH_BROTLI_BASE64` retains the exact HEAD-relative binary apps
diff, all three new-file patches and 38 owned-path hashes with RAM round-trip
and reverse-apply verification.
