# Deadlock downloadable demo 1.20: installer-only registry and recovery

Task 10688, 2026-12-20. Windows 98 emulator guest compatibility metadata only.
ID `deadlock_demo_120_installer` maps the real original installer and all twelve
companions to `C:\DLSETUP`, with `C:\DLSETUP\SETUP.EXE` and that cwd.
The entry is localOnly and requiredFiles; its label explicitly says installer/setup.

## Original identity and demo terms

The original README, including its licence/redistribution section, was read
privately. It identifies downloadable demo **1.20**, basic technology, **40 solo
turns**, at most **three multiplayer players**, small/medium worlds, and **no
save/load, movies or music**. Its generic later AUTOSAVE advice does not override
the explicit demo restriction or authorize creating saves. Legitimate demo
versions made by Accolade or its partners may be copied; selling even the demo
or including it in a purchasable collection requires Accolade's explicit
permission. No sales, paid-collection, source or modification rights are inferred.
No separate licence-file member is invented.

The retained source is the [8568 package](deadlock-demo-8568-20261218.md),
originally obtained from
[Apajalista's exact alternative dlddemo.exe URL](https://apajalista.net/static/lataukset/Apajalistanet/Vaihtoehtoiset/dlddemo.exe).
Its mirror/source record and period listing support identification; they do not
prove a publisher signature, publisher checksum or byte identity to the separate
historical split-ARJ distribution. This task performs no download.

The file is an LZH SFX, **7305599 bytes**, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`.
It is not an ordinary PE game entry. The original LZH begins at offset **1636**
and ends with one zero terminator at **7305598**, with no trailing data.
Complete source:
`scratch/runs/deadlock-original-demo-8568-20261218/dlddemo.exe`.
Complete original installer directory: the adjacent `installer/`.
Original catalog: adjacent `installer-closure.json`.
These originals, original notes/intakes/maps, candidate manifest, holds, donors,
recovery maps, UT proofs and pending Windows oracles remain read-only/unadopted.

## Complete thirteen-file original installer

Archive order below. Total decoded size **7451226 bytes**. All entries are safe,
unique exact-case root DOS regular files with level-zero headers, attribute
0x20, bounded payloads and checked header checksums. Compression is LZH lh5,
except stored lh0 for DISK1.ID and SETUP.INI. Checks are **LHA CRC16**, length
and SHA-256, never ZIP CRC. The tracked spec also pins every method, packed
length and DOS timestamp. All thirteen decoded buffers equal all retained
originals byte for byte and the full retained catalog equals these pins.

| Original member | Bytes | LHA CRC16 | SHA-256 |
|---|---:|---|---|
| _SETUP32.LIB | 186364 | 4983 | 6d27975b6db68eb9b6d20712743bbd381c66ec48a3f3d72268c27cc78f9a91c4 |
| _INST32I.EX_ | 306666 | f418 | 8f20ff25f8fc4c529ba0ec16577a95c65de321551e08725ba33d0e486b3e8006 |
| _ISDEL.EXE | 8192 | 6422 | b526045cdf964674851fe70b54c1b486a78647be1aecb66bccc61d0a56eba183 |
| _SETUP.DLL | 10752 | 42d3 | 3c0ef26df26da559b609299ac5692e1b258d08e3029023d255d651fd74cd5d23 |
| _SETUP.LIB | 147529 | 233d | aee975c0c4cabd91f035978535217669313640ae1e51ad57b796622c9ba9f545 |
| _INST16.EX_ | 276270 | db33 | ec2022e46bd05daa45c1282d7296c5b2760b5bdc11686bb44d0cdbb0a7f8c702 |
| DEADLOCK.Z | 6380803 | 0593 | 7d78e99596f0a3807b8966486df676e63d36613b071f69cb3318ddf4873e8300 |
| DISK1.ID | 10 | dd44 | 38d53d489a465fb4f7ac2866933e2bfc25a66da08caaf89badb5801ed21dd6cd |
| README.TXT | 10432 | 7113 | abe13b71c53061ab39d581b25e5e2cdf53f9fd26ffce99a0392cb57466dd1b9a |
| SETUP.EXE | 47616 | 2f44 | 321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723 |
| SETUP.INI | 59 | b2df | 19116df03afd7ca8df92a17256a8c1d07dab2b36717eacba04a6709d40bdcf5e |
| SETUP.INS | 74025 | bc68 | 8cb79cb046bf4e1481d397955a0e2171ca552b79f0cd9b5572dbd67abb9cd10d |
| SETUP.PKG | 2508 | 57b4 | 7a53afba4f5d09fe4d275e9ea25737a3ef9a664775933ba13f565b8959978386 |

Future canonical host directory:
`test/binaries/candidates/deadlock-demo-120-installer/`.
It is intentionally absent until separately coordinated preparation with
headroom. The full directory is thirteen files; SETUP.EXE is the launch entry,
and all twelve companions, including DEADLOCK.Z, are required in the same guest
directory. Nothing from the inspected **135-member DEADLOCK.Z game payload**
is mounted as an installed game. The installed closure is not guessed.

## Ordinary installer route and historical outcome

Use genuine SETUP Welcome → Next → its default
`C:\Program Files\Accolade\Deadlock\` destination → Next → Finish,
then the genuine **Deadlock Demo** shortcut created by the installer. The
original README instructs **Cancel** at the retail-CD prompt for this demo.
No CD modification, fabricated registry/config/save, arbitrary switches,
OS override, guessed DLLs, external Win32s package or DESKTOP_APPS entry is added.

[8568](deadlock-demo-8568-20261218.md) earned genuine installation and shortcut
launch, then unresolved BWCCRegister. [8616](deadlock-installed-gameplay-8616-20261218.md)
observed the original BWCC DLL attach return false.
[8720](deadlock-owned-turn-8720-20261219.md) later reached Human Landing through
the ordinary installer/shortcut/CD-Cancel route, with actual BWCC attach one.
That attempt remains **PARKED** after incoming supervisor SIGTERM; sender,
reason and guest retirement acknowledgements remain **UNKNOWN**. Its observed
400/500 population and existing Housing/City Center are historical observations.
Owned construction/order, turn consequence and normal Quit remain untested.
No retry, signal/custody investigation, qualification, new gameplay, snapshot,
replay or performance claim is made here.

## Exact recovery: RAM verification by default

From repository root, use Node24 with the already installed /usr/bin/7z.
The default command verifies the whole SFX pin, complete safe catalog and all
original per-file pins before accepting bounded decoder stdout. It reads all
retained originals and their full catalog and proves equality in RAM. The tool
only decodes into stdout; it neither extracts to disk nor executes guest code.
Missing originals or decoder failure mean stop, not download or substitution.
The self-contained tracked spec itself reads no media or run artifacts.

Future `--prepare` requires separate coordination with actual headroom and an
exclusive fresh destination under a real existing parent without symlinks.
It checks at least1.5GiB plus rounded complete installer allocation plus1MiB,
rechecks immediately before exclusive mkdir/wx writes, and verifies all thirteen
written files. An error preserves partial output; no overwrite, cleanup or
automatic retry. This branch is **UNRUN** and forbidden in the known below-floor
state. Only for that future branch, change the first line to
`node - --prepare <<'JS'`.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const cp = require('child_process');
const spec = require('./test/test-deadlock-installer-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const retained = 'scratch/runs/deadlock-original-demo-8568-20261218/';
const source = retained + 'dlddemo.exe', original = retained + 'installer';
const parent = path.resolve('test/binaries/candidates');
const dest = path.join(parent, 'deadlock-demo-120-installer');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real existing parent without symlinks');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = spec.INVENTORY.reduce((n, [, size]) =>
    n + ((BigInt(size) + stat.bsize - 1n) / stat.bsize) * stat.bsize, stat.bsize);
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus complete installer and margin');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing media');
}
if (prepare) headroom();
assert(fs.lstatSync(source).isFile(), 'retained regular SFX');
assert.strictEqual(fs.statSync(source).size, spec.SFX_SIZE);
const sfx = fs.readFileSync(source);
const members = spec.verifySfx(sfx, entry => cp.execFileSync('/usr/bin/7z',
  ['x', '-so', '-spd', '-bd', '-bb0', '--', source, entry.name], {
    maxBuffer: entry.size + 65536, timeout: 15000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }));
assert(sfx.equals(fs.readFileSync(source)), 'whole pinned source unchanged during decoding');
const catalog = JSON.parse(fs.readFileSync(retained + 'installer-closure.json', 'utf8'));
assert.deepStrictEqual(catalog, spec.INVENTORY.map(([file, bytes, sha256]) =>
  ({ file, bytes, sha256 })).sort((a, b) => a.file < b.file ? -1 : 1),
  'complete retained catalog equals every original pin');
assert.strictEqual(fs.realpathSync(original), path.resolve(original), 'real original directory');
assert.deepStrictEqual(fs.readdirSync(original).sort(), [...members.keys()].sort(),
  'complete original installer directory');
for (const [name, bytes] of members) {
  const file = path.join(original, name);
  assert(fs.lstatSync(file).isFile(), name + ' retained regular file');
  assert(bytes.equals(fs.readFileSync(file)), name + ' original byte equality');
}
spec.verifyRegistration(require('./lib/apps').APPS, require('./lib/apps').DESKTOP_APPS);
if (prepare) {
  headroom();
  fs.mkdirSync(dest, { mode: 0o700 });
  for (const [name, bytes] of members)
    fs.writeFileSync(path.join(dest, name), bytes, { flag: 'wx', mode: 0o600 });
  spec.verifyMembers(new Map(fs.readdirSync(dest).map(name =>
    [name, fs.readFileSync(path.join(dest, name))])));
}
console.log(prepare ? 'Prepared only the complete original installer; runtime unrun' :
  'PASS complete SFX/LZH catalog/LHA CRC16-length-SHA/original equality in RAM; zero writes');
JS
```

## Ownership, validation and limits

Explicit ADOPT ALL50 BANGREG10684 FINAL12:26:23 before apps edit: Rome five plus
fifteen three-file additions through Bang, shared apps counted once.
The actual Bang predecessor is
`e9f50f42b1dc0928a9c734eb47fb9be968e1dcdf73fded9be3edebae856db366`.
The new dated review anchors that output. No old review or census was edited.
All inherited descriptors, full manifests, labels, functions, exports and
desktop entries are preserved. At adoption POLYRGN10680 owned09e52; its released
successor MULDIV10692 now owns09e54. Both source scopes and other WIP are unadopted.

Focused Node24 checks PASS: new installer spec with109 intended faults, all16
predecessor app specs including DOS32, app-file policy, size stamping and actual
QuakeII HTTP/production-loadFiles/VirtualFS stale-length refusal, protected
closure, callback producer mutation controls, review chain and production497
boundary census. The extra size generator still FAILs with inherited295 stale
sizes. The legacy shadow-man census still FAILs unchanged th_ret SHA; neither
failure is hidden, repaired or claimed as pass.

Node version is24.22.1. No-Python, tracked-test scratch-dependency, syntax and
whitespace gates PASS; tier completeness3875 (then3876 during concurrent foreign
test additions) and actual new-spec UNIT discovery PASS. The exact documented
default recipe PASSes with filesystem writes,
network modules and statfs disabled; future prepare remains UNRUN. Removing
only the new block restores the actual Bang source SHA. All49 inherited
non-app files and all21 selected original/note/catalog/candidate paths retain
their initial full hashes. Production review controls accept the actual Bang
anchor, reject stale Bow, and omission of only the new review yields exactly
the apps host-file SHA diagnostic over all497 boundaries. The295 stale-size
failure is byte-identical with and without the new entry, with no Deadlock
contribution. The canonical destination remains absent.

Ordinary harness errors were corrected without weakening checks: the generic
docs/apps.md path does not exist; a VM realm made deepStrictEqual reject equal
catalog objects, so the exact recipe was rerun in one realm with the same
write/network/statfs guards; the tier API is discoverTests/classifyTest.
No automatic review rejection occurred.

Known below1.5GB floor: RAM checks/tiny text only. No capacity poll, run allocation,
full build, game/media write, cleanup, source view, persistent module or
reservation change. Required Node24 locked
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and commit/pull/push publication remain **UNRUN**; all53 adopted/new paths remain
**uncommitted**. No new run/result.json is allocated. No Python, Wine, workers,
boxes, CPU levers or deployment. Box ID/state/expiry/stop receipt are null.
Exact Git base, current apps binary diff, owned new-file patches and all53
owned-path hashes are preserved in a compressed RAM-roundtripped session record;
inherited recovery chains remain intact.
