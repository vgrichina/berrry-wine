# Rival Ball maintained demo 1.5.7: original installer registry and recovery

Task 10620, 2026-12-20. Windows 98 emulator compatibility metadata only.
Registry ID: `rival_ball_demo_157_installer`. This localOnly descriptor mounts
the complete original self-installer. It does not describe an installed game.

## Original media, edition and terms

Historical publisher page: <https://longbowgames.com/rival-ball/>.
Historical publisher download:
<https://www.longbowgames.com/downloads/Rival%20Ball%20Demo%20Install.exe>.
These are retained provenance from [8800](rival-ball-demo-8800-20261219.md),
not sources fetched or searched by this task.

Retained original:
`scratch/runs/rival-ball-demo-8800-20261219/Rival Ball Demo Install.exe`.
Exact filename: **Rival Ball Demo Install.exe**; **6144240 bytes**; SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
The original README identifies **1.5.7, January 2017**, a publisher-maintained
classic demo. This is not the untouched March 2001 release, Rival Ball
Tournament or DX-Ball 2. README's December 2007 SHFolder/Win9x history records
support intent; it does not prove this maintained edition runs on Windows 98.

The complete original README and licence were read privately, without copying
their text into this note. Retained document identities:

| Document in parent8800 `documents/` | Bytes | SHA-256 |
|---|---:|---|
| `ReadMe.txt` | 3958 | `a0c4ff150cbf0fdab2ac1afa4be4521fb8be14c339df5cd20227ad099032afc4` |
| `License.txt` | 1532 | `cd443fa67a320a7ccfb48d972638ebbdc6a3d2c3a2e963a0ae43d6f7b02cc867` |

The licence names Longbow Digital Arts Incorporated, includes purchase and
single-computer licence language, treats installation/use as agreement and
permits an archival backup. It prohibits disassembly, decompilation and reverse
engineering of the product, data and levels, and restricts add-on distribution.
The publisher's demo availability supplies neither a new redistribution grant
nor an invented demo board-count entitlement. This task accepts no new terms
and publishes no components. No guest disassembly, data-format investigation,
guest dump, binary patch, paid content or extra music/boards is involved.

Parent8800's NSIS integrity evidence and complete 41-member inspection manifest
remain historical, read-only and unadopted. This task neither extracts members
nor reinterprets proprietary formats. The complete outer file is the only
media this descriptor needs; its size and SHA are pinned in the adjacent
registry comment and independent self-contained spec. The registry adds no
new host integrity mechanism: run the whole-file recovery verification before
any later preparation or launch.

## Installer-only mapping and historical limits

Future host file:
`test/binaries/shareware/rival-ball-demo-157-setup/Rival Ball Demo Install.exe`.
Registry URL uses the existing `binaries` mapping to `test/binaries/`.
Guest target: `C:\Downloads\Rival Ball Demo Install.exe`.
Guest working directory: `C:\Downloads`, matching the original installer route.
`requiredFiles: true`, `files: []` express the complete single-file distribution.
There are no switches, registry/INI/save seeds, OS override, fake DLLs,
installed manifest, extracted payload mount or `DESKTOP_APPS` entry.

Historical progress must not be collapsed into either success or no progress:

- [8800](rival-ball-demo-8800-20261219.md) was resource-blocked without launch.
  [8824](rival-ball-installed-first-board-8824-20261219.md) ran the genuine
  installer but stalled on Start Menu; no game executable ran in that scope.
- [9560](rival-ball-startmenu-9560-20261219.md) fixed the dialog continuation
  and reached Installing, then `_malloc_crt` initialization failure. Its
  earlier exported baseline was not a completed installation.
- Later [continuations](rival-installed-gameplay-9704-20261219.md) and
  [FH3](rival-original-after-fh3-10156-20261219.md) work passed further loader,
  CRT and interpreter blockers. [10164](rival-rtti-cleanup-10164-20261219.md)
  reached the original caught missing-GDF dialog, completed Games.dll detach
  and entered the original ShFolder child. These are installer progress,
  not first-board or gameplay evidence.
- [10172](rival-shfolder-flow-10172-20261219.md) exposed the genuine missing
  transitive **SETUPX** dependency during W95INF32 DllMain through W95INF16.
  [10180](rival-setupx-contract-10180-20261220.md) preserves the prerequisite:
  original Microsoft Windows 95/98 DDK SETUPX definitions/import definitions
  and API documentation, or a real Windows 95/98 VM reference, are needed
  before implementing effects and callback contracts. No new oracle request
  is made here; the existing request remains pending.

Installation/Finish, complete installed export, first board, player controls,
brick/score consequences and normal guest Quit remain **UNPROVED**. Historical
failed/UNKNOWN scopes remain closed; supervisor termination is not guest Quit.
No SETUPX success stub, dependency fallback, setup bypass, runtime retry,
Cxx/FH3/SETUPX code change or direct installed-game shortcut is authorized here.
Performance remains **UNREADY**, with no gameplay, WARP or CPU claim.

## Exact original-media recovery: RAM default

Use Node 24 from the repository root. With no option this verifies the entire
retained installer in RAM, performs no capacity poll and writes nothing.
It does not acquire, extract, install or execute anything. The tracked spec
accepts caller-supplied bytes; its ordinary test has no scratch/media dependency.

Only a future separately coordinated `--prepare` may copy the complete original
self-installer to the canonical destination. It requires a real existing parent
without symlink components, an absent destination leaf, and 1.5 GiB free plus
rounded whole-file allocation and 1 MiB allowance. It checks all pins before
exclusive mkdir and `wx` creation. This observation is not a reservation against
concurrent writers. Preserve any partial destination after failure; do not
overwrite, clean up other work or silently retry. The write branch is **UNRUN**
and prohibited below the known floor.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-rival-ball-installer-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = path.join('scratch/runs/rival-ball-demo-8800-20261219', spec.NAME);
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'rival-ball-demo-157-setup');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real parent, no symlink components');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = ((BigInt(spec.SIZE) + stat.bsize - 1n) / stat.bsize) * stat.bsize;
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus whole installer');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing media');
}
if (prepare) headroom();
assert.strictEqual(fs.statSync(source).size, spec.SIZE);
const bytes = spec.verifyInstaller(fs.readFileSync(source));
spec.verifyIdentity([path.basename(source), bytes.length, spec.SHA256]);
spec.verify(require('./lib/apps').APPS[spec.ID]);
if (prepare) {
  headroom(); // Fresh observation, not a reservation.
  fs.mkdirSync(dest, { mode: 0o700 }); // Refuses any existing leaf.
  const target = path.join(dest, spec.NAME);
  fs.writeFileSync(target, bytes, { flag: 'wx', mode: 0o600 });
  assert.deepStrictEqual(fs.readdirSync(dest), [spec.NAME]);
  spec.verifyInstaller(fs.readFileSync(target));
}
console.log(prepare ? 'Prepared only the complete original self-installer; unrun' :
  'PASS complete original installer length/SHA256 in RAM; zero writes');
JS
```

For a future write only, append `--prepare` to the `node -` line. The historical
URL and exact whole-file pins identify recovery media if the retained original
becomes unavailable; they authorize no fresh download in this task. Preserve
parent8800's original documents, manifests and recovery recipe without replacing
them. No restoration of shared original exports, donor media or archived proofs
is needed for this RAM check. Future runtime additionally needs safe admission,
current Node 24 locked build and matching module/map/facts, maintained native
supervision, emulator slots and resolution of the existing SETUPX prerequisite.

## Ownership and validation

Explicitly adopted **ALL29** released SPEEDYREG10612 FINAL **11:05:10** before
editing apps: Rome five plus MicroMan, WinRisk, Alien, WinSoko, Bermuda,
HyperBall, LaserAge and Speedy three each, shared apps counted once. All inherited
descriptors/full manifests/labels/reviews remain exact. Removing only the new
Rival block restores actual Speedy apps SHA-256
`4f896819d258825663d274467b1534ce0056729e7b6504e5b1731cfb8a025ff8`.
The dated producer review anchors this predecessor; no old review or census
is edited. Original Rival notes/media/maps, resource holds, donors, recovery
helpers, UT proofs, pending Windows oracles and all foreign WIP remain
read-only and unadopted.

Known storage is below the 1.5 GB floor: RAM focused checks and tiny text only.
No capacity poll, run allocation, cleanup, source view, persistent module,
media write/extraction, acquisition, installation or runtime is performed.
Required Node 24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication remain **UNRUN**. All adopted WIP stays uncommitted.
Before a future code commit, run that build and focused checks on current main,
then explicit owned-path commit and immediate strict-SSH pull/push as required.
No Python, Wine, workers, boxes, CPU levers, deployment or reservation change.
Box ID/state/expiry/stop receipt: **null**.

Conditional evidence ID: `scratch/runs/rival-ball-installer-registry-10620-20261220/`.
No run directory or result.json is allocated below the known floor; no runtime
result is fabricated. Session output retains exact Git binary diff and owned
new-file patches; inherited ALL29 recovery remains in Speedy10612's session
and its predecessor chain. Validation results and completion follow below.

Node **v24.22.1** focused checks PASS: new spec with **38 intended faults**;
all nine predecessor app specs (Speedy, LaserAge, HyperBall, Bermuda, WinSoko,
Alien Force, WinRisk, MicroMan and DOS32/Rome); app-file policy and generated
file-size check; protected-closure contract; **497**-boundary census and producer
mutation tests; anchored review-chain controls; no-Python and scratch-dependency
gates; syntax and scoped whitespace. Tier completeness reports **3862 files**;
the actual collector discovers the new `.js` spec in **unit**. No tracked
test reads scratch or media.

The exact documented default recovery command PASSes with filesystem writes,
network and `statfs` disabled, verifying all **6144240** original bytes and
the complete SHA-256. Canonical future media destination and conditional run
directory remain absent. Future write branch and all runtime remain UNRUN.
An initial local verification harness used cross-realm VM arrays, causing
Node deepStrictEqual to reject identical data; executing the unchanged recipe
in the same realm corrected the harness. No assertion was weakened and no
automatic review rejection occurred.

Removing only the Rival block restores the actual Speedy apps hash. Evaluating
both sources confirms every inherited descriptor, full manifest, label,
function source, export and desktop entry unchanged. All **28** inherited
non-app files and all **14** original Rival notes match initial SHA-256 values.
Omitting only the new review produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
The stale LaserAge anchor is refused; the actual Speedy anchor is accepted.
No old review, census, policy or discovery gate is weakened.

Session `FINAL10620_PATCH_BROTLI_BASE64` preserves the HEAD-relative binary
apps diff, all three new-file patches and all **32** owned-file hashes,
with RAM roundtrip and reverse-apply checks. Apply that apps diff to recorded
HEAD, not atop a modified apps file. Original ALL29 recovery remains in
Speedy10612 and its predecessor chain. No result.json is fabricated.

Telegram completion API accepted message **6919**; owner read status UNKNOWN.
Pending inbox was empty. Release of ALL32 is recorded on the append-only board.
No external box was created; ID/state/expiry/stop receipt are all null.
