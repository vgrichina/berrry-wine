# HyperBall: local installed shareware registry and genuine export recovery

Task 10596, 2026-12-20. Registry ID: `hyperball_original_shareware`.
Windows 98 emulator compatibility preparation only; no runtime qualification.
This descriptor represents the **actual complete output of the original ordinary
installer**, retained by [9528](hyperball-installed-first-board-9528-20261219.md).
It contains no invented payload or installer bypass.

## Identity, terms and current runtime limit

Read the original [8928 provenance](hyperball-original-8928-20261219.md)
and [9536 paint observation](hyperball-menu-paint-9536-20261219.md).
Those notes, original media, installed export, manifests, helpers and recovery
maps remain read-only and unadopted. This task performs no disassembly, input
injection, installer/game execution, download, archive creation or media write.

The installed `readme.txt` explicitly attributes development to
**Abscissa Software**, programming and the README to **Nick Sabalausky**, and
publication to **Xtreme Games LLC**. It distinguishes the first **10 shareware
levels** from the full 30-level version. The original `order.txt` is a
registered-version order form carrying Copyright 1998 Xtreme Games LLC.
Its historical purchase instructions are not a current offer or permission grant.
The install log identifies HyperBall Shareware Version Installation, (C) 1999
Xtreme Games LLC. No exact game version number is established.

These actual documents supersede only 8928's earlier publisher/author/edition
UNKNOWN observations; that historical note and manifest remain unchanged.
There is no separately named license file among the complete exported files
or copy-log rows. Shareware availability, ordering instructions and a modern
mirror establish no unrestricted copying/redistribution rights. Modern custody
from the publisher, independent publisher checksums and applicable permissions
remain UNKNOWN. No additional terms or acceptance is invented, and no public
deployment or desktop listing is authorized.

9528's original installer completed with **guest code 0 / native code 0** and
exported all files. Its separate installed launch showed a black 640x480 menu.
9536 observed the initial WM_PAINT handled before phase 1 reset its paint gates;
the missing later damage producer remains unresolved. **No gameplay, first
board or natural guest Quit is proved.** Historical closure was harness Quit.
A real Windows 98 paint oracle remains pending; no repeat request or unchanged
run was made. No synthetic WM_PAINT, guest flags, configuration/registry/save
seed, fake DLL, OS override or runtime control is included.

## Verified full export and descriptor contract

Read-only verification at **2026-12-20T10:40:00.889Z**, Node v24.18.1:
all **84 regular files / 9,532,911 bytes** match the retained 9528
`installed-manifest.json` by exact exported name, length and SHA-256.
No omitted, extra, casefold-colliding or nonregular file is accepted.
All **83 distinct File Copy rows** in the original log close exactly over
the other 83 files after normalizing guest separators and case.

`install.log` is **generated installation metadata**, 4,168 bytes, SHA-256
`74a886bf36d4dae382727f8a82079f09eec618e4001323f1013693bc1396fee0`.
It is retained with the entire export, not represented as an original outer ZIP
member. No companion is stripped. Original copy-log spelling mixes case; the
actual exported host spelling is lowercase, preserved exactly in the descriptor.

- EXE: `hyper.exe`, **529,920 bytes**, SHA-256
  `c0c21e77a3ecb22566512f9c6997fa376380641860c49a7f20aae7c071b9c9cd`.
- Catalog SHA-256: `4a634800738f27b316e9a0e91994f850335bee60e14e858fc704b7cad796d08a`.
- Required name/size closure SHA-256:
  `31fa4d73e3e5f09918316e2466a19a7a13ec70661f0be6d738a97affc4111f9f`.
- Retained 9528 manifest SHA-256:
  `66c0f5e8249e1f9f78582eb9f48c1d5ac508acb8f20da21d6047fa20a31b6f3d`.

The independent literal catalog in
[test/test-hyperball-app-spec.js](../../test/test-hyperball-app-spec.js)
lists all 84 rows `[exactExportRelativeName, bytes, sha256]`, in ascending
JavaScript ASCII-name order. Catalog digest hashes UTF-8 `JSON.stringify(rows)`;
closure digest hashes the rows' first two fields. The pins are from verified
export evidence, never computed from APPS during the spec.

Future canonical host root: `binaries/shareware/hyperball-original-shareware/`,
resolving through the repository symlink to
`test/binaries/shareware/hyperball-original-shareware/`.
It is **absent**, not prepared on disk. Guest EXE:
`C:\xtreme\hypersw\hyper.exe`; working directory:
`C:\xtreme\hypersw`. The EXE plus every one of its 83 companions is
required, including all ten levels, backs, graphics, MIDI, WAVs, original
README/order form/website link and generated log. All nested guest paths are
explicit. Neither product descriptor nor tracked spec references run artifacts.
The required-file loader, browser/CLI guest launch/cwd handling and app-file
policy remain unchanged. Missing canonical media is expected preparation state,
not a new runtime result or permission to omit files.

## Original media and ordinary installation/export recipe

Retained original source:
`scratch/runs/hyperball-original-8928-20261219/hypersw.zip`.
Historical original mirror URL:
<http://bbsfiles.retropc.se/filegate/gamesnet/stuff/hypersw.zip>.
No alternate release, repack, port, unlocked edition or new download is used.

- Original outer ZIP: **2,799,539 bytes**, SHA-256
  `e9d5d88b7fe5968204908192c259dbafff25edbb51e6d201a40e9c11da96d6cc`.
- Original member `hypersw.exe`: **2,819,250 bytes**, CRC32 `56cfa9eb`,
  SHA-256 `585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555`.
- Only other ZIP member `FILE_ID.DIZ`: **498 bytes**, CRC32 `6948aedc`,
  SHA-256 `c0755bfca040c6be5b9c64be32356594378587ffcd73096fa6a7d33f493f701f`.

This task independently verified the whole retained ZIP pin, both exact members'
lengths/CRC/SHA and equality with the retained package files in RAM. The prior
8928 verifier supplies historical central/local-header and exact EOF closure.

If a future ordinary installation is necessary, first coordinate safe disk/RAM
headroom, a fresh output destination, a current passing locked build, native
supervision and a free emulator slot. Preserve the existing export; do not
overwrite it. Use original `package/hypersw.exe` (above pin),
`--exe-guest-path=C:\hypersw.exe --cwd=C:\`, and arm maintained export
**before launch**:
`--save-vfs=FRESH_EXPORT_ROOT --save-vfs-prefix=C:\xtreme\hypersw`.
Keep each backslash-containing CLI argument shell-quoted. The original
historical invocation is retained in 9528 `launch.cjs`; do not rerun
that historical launcher, endpoints or Git source-view helper.

The successful historical route used batch size 10,000, frozen guest clock,
ordinary Enter (VK13) at batch 1100, then a click on the visible destination
OK at **(245,386), batch 1300**, followed by copying and normal installer exit.
The default destination was `C:\xtreme\hypersw`. Future screen observations
must confirm those controls before input; batch numbers alone are not acceptance
evidence. Historical bounds were 600 seconds / 20,000,000 batches, maintained
`tools/native-supervise.cjs` process-group supervision with 610/630-second
deadlines, original 32 MiB operation reserve above the floor, no guest patch,
and both build/emulator locks. Use fresh finite supervision and output paths;
no old control endpoint may be contacted.

After normal guest/native exit 0, verify the exported full tree, EOF/no leaks,
and all 83 copy-log payload outputs. A **fresh install.log may differ**
because its timestamp and environment are generated. Do not edit it to force
the historical hash, call it an archive original, or claim a fresh installation
reproduces the exact retained 84-file catalog. Record its own full manifest and
metadata provenance separately. Exact recovery below requires the retained
original export or a byte-identical verified backup, including its original log.
Never synthesize config, registry state or saves; the README's optional music
troubleshooting advice is not a startup seed for this descriptor.

## Exact saved-export recovery, RAM-only default

From repository root with Node 24, this exact script verifies the retained ZIP,
all 84 exported files, four directories, independent pins and copy-log closure.
Default invocation writes nothing and does not check capacity. Alternative
`--source=PATH` must point to a complete genuine export/verified backup;
`--archive=PATH` selects the exact original outer ZIP. No extraction,
download, installation or runtime is performed.

Only a future separately coordinated `--recover` invocation writes the
entire unchanged export to the canonical path. It first verifies **all pins**,
requires safe headroom above 1.5 GB plus full allocation and operation reserve,
and refuses any existing destination. That check is not a reservation against
concurrent writers. Retain any failed partial destination for inspection; do
not remove or overwrite another owner's files. All original sources and metadata
remain intact. The write branch is **UNRUN** here.
For that future invocation only, change the first command line to
`node - --recover <<'JS'`; keep the complete script unchanged.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const crypto = require('crypto'), zip = require('./lib/zip-mount');
const spec = require('./test/test-hyperball-app-spec');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const options = process.argv.slice(2);
assert(options.every(a => a === '--recover' || a.startsWith('--source=') ||
  a.startsWith('--archive=')), 'unknown option');
for (const key of ['--source=', '--archive=', '--recover'])
  assert(options.filter(a => a.startsWith(key)).length <= 1, 'one value per option');
const recover = options.includes('--recover');
const source = path.resolve(options.find(a => a.startsWith('--source='))?.slice(9) ||
  'scratch/runs/hyperball-installed-first-board-9528-20261219/installed/xtreme/hypersw');
const archivePath = options.find(a => a.startsWith('--archive='))?.slice(10) ||
  'scratch/runs/hyperball-original-8928-20261219/hypersw.zip';
const dest = path.resolve('test/binaries/shareware/hyperball-original-shareware');
const dirs = ['backs', 'levels', 'midi', 'wavs'];
const allocation = spec.CATALOG.reduce((n, r) => n + Math.ceil(r[1] / 4096) * 4096, 0) +
  5 * 4096;
function headroom() {
  const stat = fs.statfsSync('test/binaries', { bigint: true });
  assert(stat.bavail * stat.bsize > 1500000000n + BigInt(allocation) + 8n * 1024n * 1024n,
    'floor plus complete allocated tree and 8 MiB operation reserve');
  assert(!fs.existsSync(dest), 'exclusive fresh destination; preserve all existing originals');
  assert(fs.lstatSync(path.dirname(dest)).isDirectory(), 'existing ordinary parent directory');
}
if (recover) headroom(); // No polling or writes in default RAM-only mode.
const archive = fs.readFileSync(archivePath);
assert.strictEqual(archive.length, 2799539);
assert.strictEqual(sha(archive),
  'e9d5d88b7fe5968204908192c259dbafff25edbb51e6d201a40e9c11da96d6cc');
const archiveSource = zip.toSource(archive), members = zip.readCatalogSync(archiveSource);
const outer = [
  ['FILE_ID.DIZ', 498, '6948aedc',
    'c0755bfca040c6be5b9c64be32356594378587ffcd73096fa6a7d33f493f701f'],
  ['hypersw.exe', 2819250, '56cfa9eb',
    '585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555'],
];
assert.deepStrictEqual(members.map(e => e.name), outer.map(r => r[0]));
members.forEach((e, i) => {
  const bytes = Buffer.from(zip.extractSync(archiveSource, e, { maxEntryBytes: 3000000 }));
  assert.strictEqual(bytes.length, outer[i][1]);
  assert.strictEqual(zip.crc32(bytes).toString(16).padStart(8, '0'), outer[i][2]);
  assert.strictEqual(sha(bytes), outer[i][3]);
});
const foundDirs = [], entries = [];
assert(fs.lstatSync(source).isDirectory(), 'ordinary source directory, no symlink');
function walk(base, relative = '') {
  for (const e of fs.readdirSync(base, { withFileTypes: true })) {
    const name = relative + e.name;
    assert(!e.isSymbolicLink(), 'no source symlink');
    if (e.isDirectory()) {
      foundDirs.push(name); walk(path.join(base, e.name), name + '/');
    } else {
      assert(e.isFile(), 'regular exported files only');
      entries.push([name, fs.readFileSync(path.join(base, e.name))]);
    }
  }
}
walk(source);
assert.deepStrictEqual(foundDirs.sort(), dirs, 'all original exported directories, no extras');
spec.verifyExport(entries); // All 84 independent length/SHA pins BEFORE writes.
spec.verifyRegistration(require('./lib/apps').APPS, require('./lib/apps').DESKTOP_APPS);
const log = entries.find(([name]) => name === 'install.log')[1].toString('utf8');
const copies = [...log.matchAll(/^File Copy: (.+)\r?$/gm)].map(m =>
  m[1].trim().replace(/\\+/g, '/').replace(/^C:\//i, '').toLowerCase());
assert.strictEqual(copies.length, 83);
assert.strictEqual(new Set(copies).size, 83);
assert.deepStrictEqual(copies.sort(), spec.CATALOG.filter(r => r[0] !== 'install.log')
  .map(r => 'xtreme/hypersw/' + r[0]).sort(), 'complete File Copy closure');
if (recover) {
  headroom(); // Fresh check, not a reservation against concurrent writers.
  fs.mkdirSync(dest); // Exclusive fresh leaf; refuses existing destination.
  for (const dir of dirs) fs.mkdirSync(path.join(dest, dir));
  for (const [name, bytes] of entries)
    fs.writeFileSync(path.join(dest, name), bytes, { flag: 'wx' });
  spec.verifyExport(entries.map(([name]) => [name, fs.readFileSync(path.join(dest, name))]));
}
console.log(recover ? 'Recovered exact complete genuine guest export, all 84 pins verified' :
  'PASS original ZIP/members + complete 84-file export/dirs/copy-log closure, RAM read-only');
JS
```

## Ownership, validation and publication

Before editing, explicitly adopted ALL20 released BERMUDAREG10564 FINAL
10:07:02: Rome five-file group, MicroMan three, WinRisk three, Alien three,
WinSoko three and Bermuda three, with shared apps counted once. Only this
descriptor is added to apps; removing it restores the exact actual Bermuda
predecessor SHA-256
`7ee35a65be5283ac62277e4a17ddf99d2a5e8dd1436bfcd6d66d5a52179b9b35`.
All nineteen other adopted files, every prior entry/manifest/label/review and
original HyperBall notes/media/maps remain unchanged. The new review anchors
actual Bermuda output. No census, old review or protected closure is weakened.
INFLATE10592 and all other WIP remain untouched and unadopted.

Node 24.18.1 focused checks PASS: the independent 84-file/count/byte/catalog/
launch/map/required-closure spec and **129 intended fault controls**, every
predecessor app spec (Bermuda, WinSoko, Alien, WinRisk, MicroMan), DOS32/Rome,
app-file policy, protected closure, census (497 unchanged source boundaries)
and mutations, review-chain refusal controls, no-Python, scratch-dependency
gate, syntax and scoped whitespace. Tier completeness passes with 3857 files;
the actual new spec is discovered in unit. No tracked test reads game media
or run artifacts. The exact documented default recovery script PASS verifies
the retained ZIP and full export/dirs/copy-log closure in RAM only; its write
branch remains UNRUN.

Actual review chain PASS. Omitting only the new review produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
Actual Bermuda predecessor is accepted; stale WinSoko predecessor is refused.
An initial control harness incorrectly paired the full review list with only
the apps subset of the census and failed on unrelated missing producers.
Correcting that RAM-only harness to the full actual source/census passes;
no gate, assertion or source is weakened. Initial local regex/JavaScript
quoting mistakes were ordinary tooling errors, not automatic review rejections.
No automatic review rejection occurred.

All nineteen adopted non-app files and all four recorded original-note/manifest
pins remain unchanged; removing only this descriptor restores the exact actual
Bermuda apps hash. Canonical media and conditional run/result are confirmed
absent, not fabricated. Full build and original runtime are not inferred.
Known disk state is below the 1.5 GB floor: no capacity polling, cleanup,
media write, run allocation, full build, game/installer execution, commit,
pull or push. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication remain **UNRUN**. All changes remain uncommitted
WIP against `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Before a code commit, run that build and focused checks on current main;
commit explicit owned paths, immediately strict-SSH pull
`--no-rebase --no-edit origin main`, and push only if safe.

Conditional evidence ID:
`scratch/runs/hyperball-installed-registry-10596-20261220/`.
No directory/result is allocated below the known floor; no evidence is
fabricated. Session output retains RAM verification and exact owned changes.
Inherited ALL20 recovery remains in the unchanged Bermuda/WinSoko/Alien task
sessions cited in their notes. HEAD-relative apps diffs apply to their recorded
HEAD, not atop an already modified apps file.

All originals, holds, donors, recovery maps/helpers, UT proofs, pending Windows
oracles and reservations 6531–6848 are preserved. No source view, persistent
module, Python, Wine, worker, remote box, CPU lever or deployment is used.
Box ID/state/expiry/stop receipt: **null**.

Telegram completion API accepted message **6913**; owner read status UNKNOWN.
Pending inbox was empty. Session `FINAL10596_PATCH_BROTLI_BASE64` retains the
exact current apps HEAD-relative binary Git diff, all three new-file patches
and hashes for all twenty-three owned files. Prior ALL20 recovery remains in
the unchanged predecessor sessions. This delta plus that retained dependency
chain preserves the full group without allocating an evidence directory.
