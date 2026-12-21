# Original Alien Force: local registry and exact distribution recovery

Task 10548, 2026-12-20. Robert Epps's original Alien Force is a Windows 3.0
Win16 game. This task prepares a local registry descriptor and complete
original-distribution recovery recipe for Wine Assembly compatibility work.
It does not qualify original execution, startup, gameplay, GDI reachability,
native game Help or natural Quit. Dynamic dependencies remain **UNKNOWN**.

The [existing inspection note](alien-force-original.md), its uncommitted
offline-parser five-file group, native Help work and `src/09e-win16-api.wat`
remain read-only and unadopted. Readable HC30 offline text does not prove
the game's native Help works. The static KERNEL.1 FatalExit Windows VM oracle
remains pending; GDI debug work remains unadopted. No repeat request,
implementation, stub, bypass, disassembly or guest execution occurred here.

## Original conditions and provenance

The complete original READ.ME identifies Windows 3.0 and Robert Epps. Its
installation procedure copies AFORCE.EXE and AFORCE.HLP into one directory,
then creates a New Program Item through Program Manager's Files menu. No
installer, separate DLL, OS override, registry value or configuration seed
is specified. READ.ME is retained alongside them to preserve the entire
distribution, without claiming the executable reads it at runtime.

The author's described launch shows the ship at bottom right and enemies
across the top. Arrows move; S or NumLock keypad 5 stops; R reverses; Space
fires one missile at a time. Enemy hits award 100 points, clearing a level
advances play, and inactivity decreases the score. These are instructions,
not observed emulator behavior. No launch controls are encoded in the app.

Neither READ.ME nor the complete Help text documented in the existing note
contains an explicit licence, redistribution or reverse-engineering grant.
Permission remains **UNKNOWN**. Catalogue freeware labels do not establish
an author grant, and rights for another Epps title do not transfer here.
The period Shareware Explorer CD mirror corroborates distribution identity;
its custody chain back to the author remains UNKNOWN. No alternate archive,
remake or inferred freeware licence is substituted for these exact bytes.

## Exact source and complete inventory

Source 10360 URL:
<https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/AFORCE.ZIP>.
Archive length **14998 bytes**, SHA-256
`7057ae1742dc3a84730e52144d425a91baffdf990eedc499b30ab6fd7aa04b8d`.
All three original members total **39279 bytes**:

| Original name (exact case) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| AFORCE.EXE | 34816 | e2d9377b | a45421dbde05a5f7bf95ceb7fabf1206cde5f820af1b4709d6e5f769957f08de |
| AFORCE.HLP | 2880 | 2fb92ce7 | a2c2919177d8cd1807478606e3bed4f8f9f66076c9a7c805750247563e26b6a4 |
| READ.ME | 1583 | 0f99dfb4 | 6279fc8aa9c09e5711eb79a5eab6bf829b473d40d00c13cfaf60759c93a1cd1f |

At **09:44:18 UTC** task 10548 freshly reacquired this URL over verified
HTTPS (HTTP 200, no redirect). Maintained `lib/zip-mount.js` verified the
archive pin, exact full inventory and every member's length/CRC32/SHA-256
in RAM. The complete original README was read. No archive or member was
written to disk. This proof is separate from the media-free structural spec.

## Verified default RAM recovery; future installation only

Run this code from the repository root with Node 24. Its default mode
downloads and verifies only in RAM. The exact default code was also run in
this task. It checks full inventory including case and rejects extra members.

Only after future coordinated disk headroom, change `node -` to
`node - --install`. That branch checks capacity once before downloading and
again before writing, verifies all bytes first, and exclusively creates a
fresh destination. Existing media must be checked separately against the
pins, never overwritten. The check is not a reservation against concurrent
writers. The installation branch remains **UNRUN**.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const zip = require('./lib/zip-mount');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const install = process.argv.includes('--install');
assert(process.argv.slice(2).every(arg => arg === '--install'), 'unknown recovery option');
const dest = 'test/binaries/shareware/alien-force-original';
const pins = [
  ['AFORCE.EXE', 34816, 'e2d9377b', 'a45421dbde05a5f7bf95ceb7fabf1206cde5f820af1b4709d6e5f769957f08de'],
  ['AFORCE.HLP', 2880, '2fb92ce7', 'a2c2919177d8cd1807478606e3bed4f8f9f66076c9a7c805750247563e26b6a4'],
  ['READ.ME', 1583, '0f99dfb4', '6279fc8aa9c09e5711eb79a5eab6bf829b473d40d00c13cfaf60759c93a1cd1f'],
];
function headroom() {
  const s = fs.statfsSync('test/binaries', { bigint: true });
  assert(s.bavail * s.bsize > 1500000000n + 39279n + 1048576n,
    'insufficient disk headroom; coordinate capacity before installation');
  assert(!fs.existsSync(dest), 'fresh destination required; preserve existing media');
}
(async () => {
  if (install) headroom();
  const url = 'https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/AFORCE.ZIP';
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  assert.strictEqual(response.status, 200);
  const archive = Buffer.from(await response.arrayBuffer());
  assert.strictEqual(archive.length, 14998);
  assert.strictEqual(sha(archive),
    '7057ae1742dc3a84730e52144d425a91baffdf990eedc499b30ab6fd7aa04b8d');
  const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
  assert.deepStrictEqual(entries.map(e => e.name).sort(), pins.map(p => p[0]).sort());
  const files = pins.map(([name, size, crc, hash]) => {
    const data = Buffer.from(zip.extractSync(source, entries.find(e => e.name === name)));
    assert.strictEqual(data.length, size);
    assert.strictEqual(zip.crc32(data).toString(16).padStart(8, '0'), crc);
    assert.strictEqual(sha(data), hash);
    return { name, data };
  });
  assert.strictEqual(files.reduce((sum, f) => sum + f.data.length, 0), 39279);
  const readme = files.find(f => f.name === 'READ.ME').data.toString('latin1');
  assert(readme.includes('game for Windows 3.0.'));
  assert(readme.includes('copy the files AFORCE.EXE and AFORCE.HLP to a directory'));
  assert(readme.includes('New Program Item in the Files menu of the Program Manager'));
  assert(readme.includes('Robert Epps'));
  if (install) {
    headroom();
    fs.mkdirSync('test/binaries/shareware', { recursive: true });
    fs.mkdirSync(dest); // Exclusive leaf creation refuses a concurrent destination.
    for (const { name, data } of files)
      fs.writeFileSync(dest + '/' + name, data, { flag: 'wx' });
  }
  console.log(install ? 'Recovered exact three original files' : 'Verified exact three files in RAM');
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

Registry ID: `alien_force_original`. Host EXE:
`binaries/shareware/alien-force-original/AFORCE.EXE` (the top-level `binaries`
symlink resolves into `test/binaries`). Guest EXE:
`C:\AFORCE\AFORCE.EXE`; companions: `C:\AFORCE\AFORCE.HLP` and
`C:\AFORCE\READ.ME`; working directory: `C:\AFORCE`. `requiredFiles: true`
makes incomplete preparation fail; normal Win16 policy keeps both companions
resident. The descriptor is `localOnly`, absent from `DESKTOP_APPS`, and adds
no DLL guesses, OS version, config seed, registry key or runtime control.

## Validation and publication boundary

Before editing, this worker explicitly adopted the entire released WinRisk
10540 eleven-file apps dependency group (FINAL 09:42:14). Only the new Alien
Force descriptor changes apps; reversing that addition restores exact apps
SHA-256 `774a0ad39b5c5f0c16983af98e620cd0d1b44a18bfc220159eede1823e47aea3`.
Rome's DOS promotional slideshow, MicroMan and WinRisk descriptors,
inventories, labels, dated reviews and review chain are preserved unchanged.
The new dated apps review anchors the actual WinRisk predecessor. No older
review or census assertion is edited or weakened.

`test/test-alien-force-app-spec.js` has no media or scratch dependencies. It
checks truthful identity, exact EXE/HLP/README names and case, complete
required companion closure and sizes, host/guest mappings, working directory,
single registration, eager Win16 policy, local-only status and absence of
bogus options. Nineteen isolated manifest/registration faults must fail
their intended assertions after the passing control. These structural checks
do not establish dynamic dependency closure or original runtime behavior.

Node 24.22.1 focused checks PASS: Alien Force spec and all nineteen intended
faults; existing WinRisk and MicroMan specs; DOS/Rome's 32-entry spec;
app-file policy; census (497 unchanged boundaries) and its mutation tests;
review-chain refusal controls; protected-closure contract; no-Python and
scratch-dependency gates; test-tier completeness (3850 files at the check,
new Alien Force spec discovered in unit); syntax and scoped whitespace.
The actual apps review chain passes; omitting only the new review produces
exactly the changed-apps hash diagnostic, and a stale MicroMan predecessor
is rejected. All ten adopted non-app files and the existing Alien inspection
note remain byte-identical. The documented recovery code passes in its
default RAM-only mode; its installation branch remains UNRUN.

Known disk state is below the 1.5 GB floor. No capacity polling, cleanup,
full build, game run, media write, run allocation, commit, pull or push is
performed. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication remain **UNRUN**. Changes remain uncommitted WIP against
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Before committing code, run the
required build and focused checks on current main, commit only explicit owned
paths, then immediately strict-SSH pull `--no-rebase --no-edit origin main`
and push only if safe.

Conditional evidence ID:
`scratch/runs/alien-force-original-registry-10548-20261220/`. No directory
or `result.json` is allocated below the floor; evidence and owned patches
remain in session output. Foreign WIP, originals, holds, donors, recovery
recipes and UT proofs are preserved. No boxes were created: box ID, state,
expiry and stop receipt are null. Original runtime qualification remains
**UNRUN**; permission and dynamic/startup/GDI/native Help reachability remain
**UNKNOWN**.

Telegram completion API accepted message **6901**; owner read status is
UNKNOWN. No automatic review rejection occurred. One ordinary unsupported
test-tier `check` spelling was corrected to `--check`; the canonical check
and actual unit discovery passed.
