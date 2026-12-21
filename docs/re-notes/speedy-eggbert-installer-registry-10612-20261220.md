# Speedy Eggbert Demo: exact eGames installer registry and outer-media recipe

Task 10612, 2026-12-20. Windows 98 emulator compatibility metadata only.
Registry ID: `speedy_eggbert_egames_demo_installer`. The local entry describes
the original **installer/setup**, with its entire two-member outer distribution.
It supplies no installed-game manifest or runtime qualification.

Read-only, unadopted predecessors: [8760 source intake](speedy-blupi-demo-8760-20261219.md),
[9048 actual installation and licence review](speedy-blupi-installer-gameplay-9048-20261219.md),
and [10204 original helper investigation](speedy-original-helper-10204-20261220.md).
Their original media, maps, licence captures, helpers and evidence remain intact.
The source-only 8760 note does not supersede the later actual edition evidence.

## Exact edition and provenance limits

Historical intake URL:
<https://bbsfiles.retropc.se/filegate/gamesnet/demo/spdegb.zip>.
Historical catalog:
<https://bbsfiles.retropc.se/filegate/gamesnet/demo/index.html>.
These are retained provenance, not sources fetched or searched by this task.
The mirror labels the demo 1.0, dated 2000-01-08. The complete `file_id.diz`
also says version 1.0, Win95/98 Demo, and advertises the full game's 40 levels.
Neither establishes the installed edition's numeric version or demo contents.

The original 9048 UI identifies **Speedy Eggbert Demo**. Its licence names
**eGames, Inc.**, describes evaluation on one CPU and grants personal use on
one computer. It explicitly announces **integrated advertising technology and
occasional Internet use**. Those properties belong to this edition's description.
9048 records review of all ten displayed licence pages through contact details
and acceptance in that historical authorized scope. This task performs no
installer interaction, licence acceptance or fresh terms review.

Publisher-to-developer byte authentication, numeric version and a developer
README remain **UNKNOWN**. Official Blupi download permission does not
authenticate these mirror-labelled bytes or replace this package's terms.
No developer installer, Blupi CD, remake or different edition is substituted.
This registration does not grant redistribution rights or qualify background
network behavior. `localOnly: true` and no desktop entry preserve local scope.

9048 completed ordinary default installation and observed the created shortcut
to `C:\program files\egames\speedy eggbert demo\egames.exe`; an external
SIGTERM interrupted that scope before shortcut launch. 10204 reached
Installation Complete again, then its recovery assertion failed before Finish
and before retaining the selected helper inventory. No complete installed
export exists. The helper's first cause and actual installed helper identities
remain unresolved; missing registry data and exit DWORD 5470791 do not prove
a cause. No TSAdBot/tsad.dll change, removal, replacement, network workflow,
installer/helper retry or shortcut bypass occurs here. First level, gameplay
consequences and normal game Quit remain untested or UNKNOWN.

## Complete outer media and descriptor

Retained original:
`scratch/runs/speedy-blupi-demo-8760-20261219/spdegb.zip`.
Whole ZIP: **8593240 bytes**, SHA-256
`d51451fff5d3909366df7fd027ce20b601edc848a4a64dd4c28aa6bcbb74c03d`.

| Exact member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| `file_id.diz` | 262 | `50819dbd` | `679939db88feb8932cd9ea9e2907d89857bcfffaaab42a2c1e8ff329e474cf80` |
| `spdegb.exe` | 8898019 | `953c64b1` | `a182963bcffe487d228340e5870499f4a48fe542b5106288b7d3ae23d1076118` |

Exactly **two regular files, zero directories, 8898281 uncompressed bytes**;
both external attributes are 32 (archive bit, no Unix special type).
Node 24 read-only RAM verification checks the whole archive pin, complete
catalog, exact case, safe names/types and every member's length, CRC and SHA.
No extraction copy or media write is performed. This verifies retained-package
continuity, not developer authentication or installed payload identity.

The independent media-free [spec](../../test/test-speedy-eggbert-installer-app-spec.js)
pins sorted `[exactName, bytes, crc32Hex, sha256, externalAttrs]` rows.
Digests hash UTF-8 `JSON.stringify` with JavaScript exact-name sorting:

- Complete catalog: `7cbf8e60dc8ea3863e6018a2ae96d78ad337abd61de3e53254f72bf30c37e96c`.
- First four fields, member manifest: `8ceea4d4d48559612a84f3ce46a1a4a1bca2f154d55266dcfc8065ff7632dddb`.
- First two fields, required closure: `434ea8aec6724e51315cd0536a77baffc866af7a120c7adf1bcaff5ff7919b12`.

Future host root: `binaries/shareware/speedy-eggbert-egames-demo-setup/`,
through the existing `binaries` mapping to `test/binaries/`.
Guest root and working directory: `C:\SPEEDY_EGGBERT_SETUP`.
Only launch target: `C:\SPEEDY_EGGBERT_SETUP\spdegb.exe`.
Required companion: `C:\SPEEDY_EGGBERT_SETUP\file_id.diz`, 262 bytes.
Original lowercase filenames are exact on the host and guest mappings.
The minimal descriptor has `localOnly: true` and `requiredFiles: true`.
It adds no arguments, seeds, fake DLLs, OS override, runtime controls, acceptance
flag, installed manifest, direct installed executable or `DESKTOP_APPS` entry.

## Recovery: RAM verification by default

Run with Node 24 from the repository root. The command reads the retained
original only, verifies all pins and safe complete catalog in RAM, and defaults
to zero writes. It does not fetch sources, inspect embedded helper code, unpack
nested payloads or execute the installer. The tracked verifier takes caller
bytes and never reads media or scratch artifacts itself.

Only a future separately coordinated `--prepare` may write the canonical host
directory. It requires a real parent without symlink components, an absent
leaf and 1.5 GiB floor plus complete rounded file allocation and 1 MiB allowance.
All pins pass before creating the exclusive fresh leaf; writes use `wx` and
create **only the two original outer files**. A capacity observation is not a
reservation against concurrent writers. Preserve and inspect partial output
after a failure; do not overwrite or silently retry. The write branch is UNRUN
and prohibited below the current floor.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-speedy-eggbert-installer-app-spec');
const options = process.argv.slice(2);
assert(options.length === 0 || (options.length === 1 && options[0] === '--prepare'),
  'only optional future --prepare');
const prepare = options.includes('--prepare');
const source = 'scratch/runs/speedy-blupi-demo-8760-20261219/spdegb.zip';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'speedy-eggbert-egames-demo-setup');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real parent, no symlink components');
  const stat = fs.statfsSync(parent, { bigint: true });
  const allocation = spec.CATALOG.reduce((n, row) =>
    n + ((BigInt(row[1]) + stat.bsize - 1n) / stat.bsize) * stat.bsize, 0n);
  assert(stat.bavail * stat.bsize >= 1610612736n + allocation + 1048576n,
    'future headroom above floor plus complete distribution');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing media');
}
if (prepare) headroom();
assert.strictEqual(fs.statSync(source).size, spec.ARCHIVE_SIZE);
const archive = fs.readFileSync(source);
const { entries, data } = spec.verifyArchive(archive);
spec.verify(require('./lib/apps').APPS.speedy_eggbert_egames_demo_installer);
assert.strictEqual(entries.length, 2);
assert.strictEqual(data.size, 2);
if (prepare) {
  headroom(); // Fresh observation, not a reservation.
  fs.mkdirSync(dest, { mode: 0o700 }); // Refuses any existing leaf.
  for (const [name, bytes] of data) {
    fs.writeFileSync(path.join(dest, name), bytes, { flag: 'wx', mode: 0o600 });
  }
  assert.deepStrictEqual(fs.readdirSync(dest).sort(), spec.CATALOG.map(row => row[0]));
  for (const [name, bytes] of data) assert(fs.readFileSync(path.join(dest, name)).equals(bytes));
}
console.log(prepare ? 'Prepared both original outer distribution files; installer unrun' :
  'PASS exact outer ZIP and both complete original members in RAM; zero writes');
JS
```

For a future write only, append `--prepare` to the `node -` line. Neither this
task nor the default recovery performs capacity polls or writes. The exact
historical source URL and all pins above permit future byte-checked recovery
if the retained archive becomes unavailable; no new source hunt is authorized.

Future ordinary bootstrap investigation needs authorized capacity, Node 24
locked build on current main, matching module/map/facts, finite maintained
`tools/native-supervise.cjs` supervision and emulator slots. Start the genuine
installer with both outer files and ordinary defaults. Normal `CreateProcess`
and memory child transport must carry original child files and merge guards;
do not force a child command or seed an inferred installed tree. Review the
original terms screens before any future acceptance; historical acceptance
is not a fresh acceptance claim. Only a genuine completed installation and
complete exported tree could support a later installed-game descriptor.

## Ownership and publication limits

Explicitly adopted ALL26 released LASERREG10604 FINAL **10:57:32** before
editing apps: Rome five-file group, MicroMan three, WinRisk three, Alien three,
WinSoko three, Bermuda three, HyperBall three and LaserAge three, shared apps
counted once. All inherited entries, labels, full manifests and reviews remain
exact. Removing only the new Speedy block restores the actual LaserAge apps
SHA-256 `3de9529b4f7b42a9c8491154a6ff8c6cf30b39bea211833c63561e9d1dd5f061`.
The new review anchors that predecessor. No older review, census, protected
closure or discovery policy is weakened. All 09e38, resource work and other
foreign WIP stays unadopted and untouched.

Node **v24.18.1** focused checks PASS: new spec and **46 intended fault
controls**; LaserAge, HyperBall, Bermuda, WinSoko, Alien Force, WinRisk and
MicroMan specs; DOS32/Rome; app-file policy; protected-closure contract;
497-boundary census, its producer mutations and anchored review-chain controls;
no-Python and scratch-dependency gates; syntax and scoped whitespace. Tier
completeness reports **3859 files**, with the actual new test in **unit**.
No tracked test reads retained media or scratch artifacts.

Actual review omission produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
The stale HyperBall apps anchor is refused and the actual LaserAge anchor
passes. All 25 inherited non-app files and all three original Speedy notes
match their initial hashes. Evaluating the current and restored predecessor
sources preserves every old entry, label, full manifest, function source and
desktop entry, adding exactly one registry entry. The canonical future media
destination and conditional evidence directory are confirmed absent.

The exact documented RAM recovery passes with filesystem writes, network and
`statfs` disabled. All whole-ZIP and member pins pass; original archive bytes
are unchanged. Future preparation remains UNRUN. Ordinary local harness
errors (an inherited filename regex and comparing freshly created function
objects by reference) were corrected without weakening assertions or touching
prior tests. No automatic review rejection occurred.

Known storage is below the 1.5 GB floor: RAM focused checks and tiny text only.
No capacity poll, media-to-disk extraction, run allocation, cleanup, source view,
persistent module, full build or game/installer/helper execution is performed.
Required Node 24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication are **UNRUN**. All changes remain uncommitted.
Before a future code commit, run that build and focused checks on current main,
commit explicit owned paths, then immediately strict-SSH pull
`--no-rebase --no-edit origin main` and push only if safe. No commit/pull/push
occurs in this restricted scope.

Conditional evidence ID:
`scratch/runs/speedy-eggbert-installer-registry-10612-20261220/`.
No directory or `result.json` is allocated below the known floor; no runtime
result is fabricated. Session output retains the exact HEAD-relative Git
binary diff, owned new-file patches and all ownership hashes. The inherited
ALL26 recovery remains in LaserAge10604 and its predecessor recovery chain.
Apply the apps diff to its recorded HEAD, not on top of a modified apps file.

Originals, holds, donors, recovery helpers/maps, UT proofs, pending Windows
oracles and reservations 6531–6848 are preserved. No repeated oracle request,
Python, Wine, workers, boxes, CPU levers, deployment or desktop publication.
Box ID/state/expiry/stop receipt: **null**.

Telegram completion API accepted message **6917**; owner read status UNKNOWN.
Pending inbox was empty. Session `FINAL10612_PATCH_BROTLI_BASE64` retains the
exact current apps HEAD-relative binary diff, all three new-file patches and
hashes for all 29 owned files. Unchanged inherited ALL26 recovery remains in
the LaserAge10604/predecessor sessions. Ownership is released in the append-only
messageboard; no full-build, publication or runtime credit is claimed.
