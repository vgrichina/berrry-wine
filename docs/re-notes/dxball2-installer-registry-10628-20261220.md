# DX-Ball 2 classic maintained demo 1.34: original installer registry

Task 10628, 2026-12-20. Windows 98 emulator compatibility metadata only.
Registry ID: `dxball2_classic_demo_134_installer`. The localOnly descriptor
mounts only the complete original self-installer. Installation is unproven.

## Original media, edition and terms

Retained original:
`scratch/runs/dxball2-classic-demo-8792-20261219/DX-Ball 2 Demo Install.exe`.
Exact name: **DX-Ball 2 Demo Install.exe**, **4883464 bytes**, SHA-256
`7e82439598619f6da940e7d4adcc77cb412b98945635f54eb50d8504af365b42`.
Historical source:
<https://www.longbowgames.com/downloads/DX-Ball%202%20Demo%20Install.exe>.
This is retained provenance from [8792](dxball2-classic-demo-8792-20261219.md),
not a download or external page consulted by this task.

The original README and licence were read privately in their retained
`documents/Readme.txt` and `documents/License.txt`; their text is not reproduced
here. README identifies classic **1.34, January 2017**, a maintained release.
It is not the untouched May 1999 v1.2, DX-Ball 1.09 (registered `dxball`),
or the 20th Anniversary/Steam edition. The licence describes **24 free levels**,
permits free duplication/redistribution of the complete original self-installing
archive, and prohibits separate component distribution, disassembly,
decompilation and reverse engineering of code/data/levels. No terms are newly
accepted here. The README's v1.33 SHFolder/Win9x history documents support
intent; it is not proof this v1.34 installer or game completes on Windows 98.

| Retained document | Bytes | SHA-256 |
|---|---:|---|
| `Readme.txt` | 4767 | `578c7f325813c05f12da73e139dd607de57e5fc57ea4124649f82421d3b90cc0` |
| `License.txt` | 1962 | `0dbd9a9313ae10ab561f842631effeeb0048bca7a7c45597cba72beeece6161f` |

Parent8792's NSIS integrity evidence, 85-member inspection manifest, original
documents and inspection-recovery map remain read-only and unadopted. This
task performs no extraction, proprietary code/data-format investigation,
guest disassembly, dumps or patching. No extracted payload is mounted. Only
the entire original outer file is verified in RAM. The registry comment and
independent self-contained spec pin its exact name, size and whole-file hash;
this adds no host integrity enforcement, so verify recovery before future use.

## Mapping and actual compatibility limits

Future canonical host file:
`test/binaries/shareware/dxball2-classic-demo-134-setup/DX-Ball 2 Demo Install.exe`.
The registry's `binaries/` URL uses the existing `test/binaries/` mapping.
Guest target: `C:\Downloads\DX-Ball 2 Demo Install.exe`.
Working directory: `C:\Downloads`, the historical route. `requiredFiles: true`
and `files: []` mean the entire single-file installer distribution. No switches,
seeds, OS override, fake DLLs, installed manifest, runtime controls or
`DESKTOP_APPS` entry are added. No claim is made about installed game filenames
or payload closure.

- [8792](dxball2-classic-demo-8792-20261219.md) authenticated the package but
  ran zero originals because its admission queue expired.
- [8816](dxball2-installed-first-board-8816-20261219.md) ran one genuine
  installer through defaults to **Choose Start Menu Folder**. Content was
  blank/stale; ordinary Install/Enter did not advance, and Cancel completion
  was not observed. Host metadata showed a startmenu.dll guest path but no
  mapped StartMenu module and an empty-message-queue park. That does not prove
  a failed LoadLibrary or identify the first wrong API. The harness forced
  retirement; this was neither installation completion nor normal game Quit.
- [8848](nsis-startmenu-api-cause-8848-20261219.md) failed its Rival diagnostic
  observer; [8888](nsis-shared-trace-startmenu-8888-20261219.md) had Node controls
  but no admitted originals. [8912](nsis-worker-trace-startmenu-8912-20261219.md)
  passed browser/Worker observer preflight and recorded a Rival TID1
  StartMenu LoadLibraryExA entry, not its final return, before abnormal closure.
  These are distinct evidence scopes, not DX-Ball 2 completion.
- Subsequent [9560](rival-ball-startmenu-9560-20261219.md) repaired synchronous
  custom dialog SendMessage continuation, preserving the waiting caller through
  nested message/service yields. Authored public-API regressions and a genuine
  Rival run reached Installing, then failed at `_malloc_crt` initialization.
  [10620](rival-ball-installer-registry-10620-20261220.md) records still-later
  Rival loader/CRT/FH3 progress and its unresolved real SETUPX prerequisite.
  These emulator changes and Rival observations do **not** establish a causal
  cure or completed installation for DX-Ball 2. No DX-Ball 2 rerun occurs here.

Existing real Windows VM requests remain pending and are not re-asked. No Wine
oracle, bypass, guessed API repair, silent/extracted launch or settings change
is substituted. DX-Ball 2 Finish/shortcut, first board, paddle/launch/ball
return, brick/score consequences and natural game Quit remain **UNTESTED**.
Performance remains **UNREADY**; no gameplay, snapshot, WARP or CPU claim.

## Exact original-media recovery: RAM default

Use Node 24 from the repository root. The following default verifies the
entire retained installer in RAM with no capacity poll or writes. It acquires,
extracts, installs and runs nothing. The tracked spec accepts caller-supplied
bytes; its ordinary test has no scratch/media dependencies.

Only a future separately coordinated `--prepare` may copy the whole original
installer. It requires an existing real parent without symlink components,
an absent destination leaf, and 1.5 GiB free plus rounded whole-file allocation
and 1 MiB allowance. All pins are checked before exclusive mkdir and `wx`
creation. Capacity observations are not reservations against concurrent
writers. Preserve any partial destination on failure; do not overwrite or
silently retry. The write branch is **UNRUN** and forbidden below the floor.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-dxball2-installer-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = path.join('scratch/runs/dxball2-classic-demo-8792-20261219', spec.NAME);
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'dxball2-classic-demo-134-setup');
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
becomes unavailable; they authorize no fresh acquisition here. Preserve all
original documents, maps, donors and proofs. No shared-original restoration is
needed for the RAM check. Future runtime additionally requires safe admission,
a current locked Node24 build/coherent module-map-facts, existing emulator slots
and maintained native supervision; no runtime is authorized by this recipe.

## Ownership, preservation and validation

Explicitly adopted **ALL32** released RIVALREG10620 FINAL **11:18:36** before
editing apps: Rome five plus MicroMan, WinRisk, Alien, WinSoko, Bermuda,
HyperBall, LaserAge, Speedy and Rival three each, shared apps counted once.
All inherited descriptors, full manifests, labels and reviews remain exact.
Removing only the DX-Ball 2 block restores actual Rival apps SHA-256
`295b355a15cae339d40d4e54ea445b69e37ec51bed580b44ae140d09b28339bf`.
The new dated producer review anchors that predecessor. No old review, census
or gate is edited. Original DX-Ball 2 notes/media/maps remain read-only and
unadopted, as do resource holds, donors, recovery helpers, UT proofs, pending
Windows oracles and all foreign WIP. Active DCPOINT10624 source09e40 is disjoint.

Known storage is below the 1.5 GB floor: RAM focused checks/tiny text only.
No capacity poll, run allocation, cleanup, source view, persistent module,
media write/extraction, acquisition, installation or runtime. Required Node24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh` and
full-build/publication remain **UNRUN**. All adopted WIP stays uncommitted.
Before a future code commit, run that build and focused checks on current main,
then explicit owned-path commit and immediate strict-SSH pull/push. No Python,
Wine, workers, boxes, CPU levers, deploy or reservation change. Box ID/state/
expiry/stop receipt: **null**.

Conditional evidence ID: `scratch/runs/dxball2-installer-registry-10628-20261220/`.
No directory or result.json is allocated below the known floor; none is
fabricated. Session output retains the exact HEAD-relative binary apps diff,
three new-file patches and inherited-path hashes. ALL32 predecessor recovery
remains in Rival10620 session and its predecessor chain.

Node **v24.18.1** focused checks PASS: self-contained new spec and **39 intended
faults**; all ten predecessor specs (Rival, Speedy, LaserAge, HyperBall,
Bermuda, WinSoko, Alien Force, WinRisk, MicroMan and DOS32/Rome); app-file
policy and size stamping; protected-closure contract; **497**-boundary census
and producer mutation tests; anchored review-chain controls; no-Python and
scratch-dependency gates. Tier completeness reports **3863 files**, and the
actual collector discovers the new `.js` test in **unit**. No tracked test
reads scratch or media.

The exact documented default recovery command PASSes with filesystem writes,
network and `statfs` disabled, verifying all **4883464** bytes and complete
SHA-256. Canonical future destination and conditional evidence directory are
absent. Future write branch and all runtime remain UNRUN. An initial local
harness rejected read-only `openSync` along with writes; restricting that
guard to refuse write opens corrected the harness without changing the recipe
or weakening its assertions. No automatic review rejection occurred.

Removing only the new block restores the actual Rival predecessor hash.
Evaluating both sources proves all inherited descriptors/full manifests/labels,
function sources, exports and desktop entries exact. All **31** inherited
non-app files match their initial SHA-256 values. Omitting only the new review
produces exactly `changed producer lib/apps.js:host-file (sha256); review its lifetime`.
The stale Speedy anchor is refused and the actual Rival anchor is accepted.
No old review, census, app-file policy or discovery gate is weakened. Syntax
and scoped whitespace checks pass. Session `FINAL10628_PATCH_BROTLI_BASE64`
retains the HEAD-relative binary apps diff, all three new-file patches and
35 owned-path hashes with RAM round-trip/reverse-apply verification.
