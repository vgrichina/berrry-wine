# LaserAge 1.7: original installer-only registry and outer-media recovery

Task 10604, 2026-12-20. Windows 98 emulator compatibility metadata only.
Registry ID: `laserage_original_17_installer`. This local entry launches the
original **installer/setup SFX**, `LASERA~1.EXE`, with its complete outer
distribution. It does not describe an installed game or qualify runtime.

The [8920 intake investigation](laserage-original-8920-20261219.md) and
[10152 ordinary installation](laserage-install-game-10152-20261219.md), all
original media, intake records, maps, helpers and recovery inputs remain
read-only and unadopted. No original retry, API fix, oracle request, nested
cabinet workaround, extracted game launch or guessed installed manifest.

## Source, product attribution and limits

Exact requested and final outer archive URL recorded by the original intake:
<http://bbsfiles.retropc.se/filegate/gamesnet/stuff/lasera17.zip>.
Original catalog URL:
<https://bbsfiles.retropc.se/filegate/gamesnet/stuff/index5.html>.
These URLs are historical intake provenance, not newly fetched sources.
The catalog calls it Laser Age 1.7 and dates it 1999-11-01; the complete
original `FILE_ID.DIZ` says LASER AGE 1.7, 24-10-99 and WIN9x.

The original SFX's `DATA.TAG`, read to stdout only in this task, says
`Company=Ingava`, `Application=LaserAge`, `Version=1.7`, `Category=Games`.
The retained actual `package-readme.html` credits Freeform Interactive as
copyright owner, has Ingava author metadata and links the period Ingava and
Freeform sites. This supports **Freeform Interactive/Ingava** attribution.
It does not identify an individual author or authenticate a publisher-to-mirror
chain. Modern custody, independent publisher checksums and redistribution
permission remain UNKNOWN. The HTML reserves use without express permission;
no freeware, evaluation or redistribution grant is inferred.

10152 records ordinary Welcome/Next, default `C:\Ingava\LaserAge`, setup's
completion dialog, ordinary OK, actual installer guest/native exit 0 and a
successful guarded RAM merge. These are existing observations. This task
neither inspects nor accepts installer terms and makes no claim about accepted
text beyond that existing evidence. The earlier 8920 permission uncertainty
is retained with the later ordinary-install evidence; neither is rewritten.
No old HTTP 429 publisher archive, alternate replay route or other held source
action is retried.

The installed game subsequently launched normally and failed on
`GetKerningPairsA(hdc, 0, NULL)` at batch 216293, native exit 1. The incomplete
game delta was rejected. Its 17-path RAM inventory and executable hash are
historical observations; **installed bytes were not exported**. No installed
manifest is recoverable from that inventory alone. First level, movement,
firing consequences and normal native game Quit remain UNKNOWN. The existing
real-Windows kerning oracle remains pending, with no repeat request here.

## Complete outer distribution and registry paths

Retained source:
`scratch/runs/coordinator-laserage-intake-20261219T0241Z/lasera17.zip`.
Whole ZIP: **3973850 bytes**, SHA-256
`4a5411f03f355193300ba742abd2c2b49f9ed9e192d2ddfa7fb082743c93823b`.

All members, with exact original case, are:

| Member | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| `FILE_ID.DIZ` | 484 | `cc7cf543` | `b61d196875488308a0377c2eb83e6cf5608705d1621561662b625c570f4b728c` |
| `LASERA~1.EXE` | 3980087 | `155027f9` | `554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a` |

There are **two regular files, zero directories, 3980571 uncompressed bytes**.
Both ZIP external attributes are 32 (archive bit, no Unix special type).
Whole-archive length/SHA, safe exact catalog, both members' length/CRC/SHA,
and byte equality with both original intake files PASS read-only in RAM on
Node v24.18.1. No media bytes were written to disk. This verifies continuity
with the retained package, not publisher byte-equivalence or nested payload.

The independent literal catalog is in
[test/test-laserage-installer-app-spec.js](../../test/test-laserage-installer-app-spec.js).
Its sorted rows are `[exactName, bytes, crc32Hex, sha256, externalAttrs]`.
Digests hash UTF-8 `JSON.stringify` with JavaScript exact-name sorting:

- Full catalog: `7f04a89964116b33bf853bf8624d4231d6eb99d4608d8c85e843ae36bd90b727`.
- First four fields (member manifest): `a2559d95fb651b0860015ff46729676a2b552c6605c5d228661fff809024f17e`.
- First two fields (required closure): `f069f682de9db25242c2719ef2cb9cb7a9a6452d09d107942c88167cbedd8b7e`.

Prepared future host root: `binaries/shareware/laserage-original-17-setup/`,
through the existing `binaries` symlink to `test/binaries/shareware/`.
Guest root and working directory: `C:\LASERAGE_SETUP`.
Only launch target: `C:\LASERAGE_SETUP\LASERA~1.EXE`.
Required companion: `C:\LASERAGE_SETUP\FILE_ID.DIZ`, exactly 484 bytes.
The descriptor has `localOnly: true`, `requiredFiles: true` and no arguments,
seeded registry/settings, fake DLLs, OS override, child target, runtime
controls, acceptance flag, installed manifest or `DESKTOP_APPS` addition.
Existing loader policies remain intact.

## Exact recovery: RAM verification by default

Use Node 24 from the repository root. This command defaults to the retained
outer ZIP, verifies all pins and safe complete catalog in RAM, and writes
nothing. It never opens a nested cabinet or invokes any guest executable.
The verifier imports only tracked JavaScript and reads no media itself.

For future reacquisition only, `--fetch` reads the **exact original intake
URL** into bounded RAM and verifies the same pins. It is not a request to
repeat a held source action. No network branch is executed by this task.

Only a future separately coordinated `--prepare` may create the canonical
host directory. It checks a conservative 1.5 GiB floor plus the entire
distribution allocation and 1 MiB allowance, rejects symlinked parents and
an existing leaf, verifies everything before writing, creates an exclusive
fresh leaf and uses exclusive file writes. This prepares **only the complete
outer installer distribution**, never installed-game bytes. Capacity checks
are observations, not reservations against concurrent writers. On failure,
retain and inspect partial output; do not silently overwrite or claim success.
The write branch remains UNRUN here and is forbidden below the current floor.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const spec = require('./test/test-laserage-installer-app-spec');
const options = process.argv.slice(2);
assert(options.every(a => a === '--prepare' || a === '--fetch'), 'unknown option');
assert.strictEqual(new Set(options).size, options.length, 'no duplicate options');
const prepare = options.includes('--prepare');
const source = 'scratch/runs/coordinator-laserage-intake-20261219T0241Z/lasera17.zip';
const parent = path.resolve('test/binaries/shareware');
const dest = path.join(parent, 'laserage-original-17-setup');
function headroom() {
  assert.strictEqual(fs.realpathSync(parent), parent, 'real directory parent only');
  const stat = fs.statfsSync(parent, { bigint: true });
  assert(stat.bavail * stat.bsize >= 1610612736n + 4005888n + 1048576n,
    'coordinate future headroom above floor plus complete distribution');
  let absent = false;
  try { fs.lstatSync(dest); } catch (e) { if (e.code !== 'ENOENT') throw e; absent = true; }
  assert(absent, 'exclusive fresh destination; preserve existing originals');
}
(async () => {
  if (prepare) headroom();
  let archive;
  if (options.includes('--fetch')) {
    const url = 'http://bbsfiles.retropc.se/filegate/gamesnet/stuff/lasera17.zip';
    const response = await fetch(url, { signal: AbortSignal.timeout(60000), redirect: 'error' });
    assert.strictEqual(response.status, 200);
    const chunks = []; let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      assert(length <= spec.ARCHIVE_SIZE, 'bounded exact original outer ZIP');
      chunks.push(chunk);
    }
    archive = Buffer.concat(chunks);
  } else {
    assert.strictEqual(fs.statSync(source).size, spec.ARCHIVE_SIZE);
    archive = fs.readFileSync(source); // Read only; preserve original media.
  }
  const { entries, data } = spec.verifyArchive(archive);
  spec.verify(require('./lib/apps').APPS.laserage_original_17_installer);
  assert.strictEqual(entries.length, 2);
  assert.strictEqual(data.size, 2);
  if (prepare) {
    headroom(); // Fresh observation, not a reservation.
    fs.mkdirSync(dest, { mode: 0o700 }); // Exclusive fresh leaf.
    for (const [name, bytes] of data) {
      fs.writeFileSync(path.join(dest, name), bytes, { flag: 'wx', mode: 0o600 });
    }
    assert.deepStrictEqual(fs.readdirSync(dest).sort(), spec.CATALOG.map(r => r[0]));
    for (const [name, bytes] of data) assert(fs.readFileSync(path.join(dest, name)).equals(bytes));
  }
  console.log(prepare ? 'Prepared both original outer distribution files; setup unrun' :
    'PASS exact outer ZIP and both complete original members in RAM; zero writes');
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

For a future write, append `--prepare` to the `node -` line; for a future
network read, append `--fetch`. Neither is needed for current verification.
Preserve the exact outer archive or its pinned original URL and both members;
do not replace the bootstrap with an extracted executable or modern edition.

Future ordinary bootstrap investigation needs fresh authorized capacity,
current main plus owned changes, Node 24 locked build and matching facts/map,
finite `tools/native-supervise.cjs` supervision and emulator slots. Start the
original SFX with its complete distribution and ordinary UI/defaults. Normal
`CreateProcess`/Shell children and RAM-only child transport must carry the
original setup and merge guards; do not force a child command or seed state.
Only an ordinary completed installation and genuine exported full tree could
support a later installed-game descriptor. 10152's successful merge and later
kerning failure do not supply those missing retained bytes or runtime success.

## Ownership, checks and publication disposition

Explicitly adopted ALL23 released HYPERREG10596 FINAL 10:48:27 before editing
apps: Rome five-file group, MicroMan three, WinRisk three, Alien three,
WinSoko three, Bermuda three, HyperBall three, with shared apps counted once.
All prior descriptors, labels, full manifests and review files stay exact.
Only the LaserAge block is added to apps; removing it must restore the actual
HyperBall predecessor SHA-256
`6afd30d94ff50120f97d4cc77e47d640c38e5c559aa4ca140ebc4981d5f2b3da`.
The new apps review anchors that actual predecessor, with no older review or
census change. All 09e38 and other foreign WIP remains untouched/unadopted.

The media-free spec pins whole archive identity, complete catalog and member
hashes independently of apps. It verifies exact installer/setup label, case,
host/guest mappings, cwd, required full outer companions, one entry and no
bogus options or desktop publication. Its 43 intended fault controls cover
missing/extra/duplicate/unsafe/type/case/length/CRC/SHA errors, installed or
extracted launch targets, wrong identity/paths and fabricated runtime options.
No tracked test reads media or scratch artifacts. Archive verification is
explicitly called with in-memory bytes by the recovery command.

Node v24.18.1 focused checks PASS: new spec plus 43 intended faults;
HyperBall/Bermuda/WinSoko/Alien/WinRisk/MicroMan predecessor specs; all 32
DOS desktop entries/Rome; app-file policy; protected-closure contract;
census (497 unchanged source boundaries), producer mutations and 14 anchored
review controls; no-Python and scratch-dependency gates; syntax and scoped
whitespace. Tier completeness reports 3858 files and the actual new spec
is discovered in unit. The exact documented recovery command passes against
the retained outer ZIP with network access disabled and no writes. Future
network/write branches remain UNRUN.

Actual review chain PASS. Omitting only the new review produces exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
Substituting the stale Bermuda apps hash is refused; the actual HyperBall
predecessor is accepted. No census or older review was weakened.
All 22 inherited non-app files and all 18 original intake/note pins remain
unchanged. Removing only the new block restores the exact HyperBall source
hash; evaluating both versions with identical module resolution preserves
every prior app and the entire desktop list, adding exactly one entry.
The canonical future media destination and conditional evidence directory
are confirmed absent. Ordinary RAM-harness helper/module-resolution errors
were corrected; no automatic review rejection occurred.

Known storage is below the 1.5 GB floor. No capacity poll, run allocation,
media-to-disk extraction, full build, runtime, cleanup, source view, persistent
module, commit, pull or push is performed. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication are **UNRUN**. WIP stays uncommitted against
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Before any code commit, run that
build and focused checks on current main, commit explicit owned paths, then
immediately strict-SSH pull `--no-rebase --no-edit origin main` and push only
if safe.

Conditional evidence ID:
`scratch/runs/laserage-installer-registry-10604-20261220/`.
No run directory or `result.json` is allocated below the known floor; no file
or runtime result is fabricated. Session RAM output retains exact Git binary
diff, new-file patches and all ownership hashes. Prior ALL23 recovery remains
in the HyperBall10596 session and unchanged predecessor chain. Apply the apps
HEAD-relative diff to its recorded HEAD, not on top of a modified apps file.

All originals, holds, donors, recovery helpers/maps, UT proofs, pending Windows
oracles and reservations 6531–6848 are preserved. No Python, Wine, workers,
boxes, CPU levers, deployment or DESKTOP_APPS change.
Box ID/state/expiry/stop receipt: **null**.

Telegram completion API accepted message **6915**; owner read status UNKNOWN.
Pending inbox was empty. Session `FINAL10604_PATCH_BROTLI_BASE64` retains the
exact current apps HEAD-relative Git binary diff, all three new-file patches
and hashes for all 26 owned files, without allocating evidence on disk.
Inherited unchanged ALL23 recovery remains in the HyperBall10596/predecessor
sessions; this delta and that chain retain the full dependency group.
