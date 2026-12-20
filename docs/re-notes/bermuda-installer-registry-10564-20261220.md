# Bermuda Syndrome: original 1996 demo installer registry and exact recovery

Task 10564, 2026-12-20. Windows emulator compatibility preparation only.
Registry ID: `bermuda_original_1996_demo_installer`. This is the original
**demo INSTALLER/setup distribution**, with original `INSTALL.EXE` as its
only launch target. It is not a qualified installed-game entry.

The [original acquisition](bermuda-original-demo-10228-20261220.md) and
[ordinary installer continuation](bermuda-setup-continue-10300-20261220.md),
existing README, helpers, maps and original recovery inventory remain
read-only and unadopted. This task performs no installer/game execution,
disassembly, terms acceptance, guest patch or direct `BERMUDA.EXE` bypass.

## Original source, rights and runtime limits

The [Joystick April 1996 cover-disc catalog](https://discmaster.textfiles.com/browse/22622)
attributes this disc to Hachette Presse and links its
[archived disc source](https://archive.org/details/Joystick_Magazine_-_Hors-Serie_Numero_08_CD_-_Avril_1996).
The original notes record the ZIP's 1996-03-24 catalog date.
Exact advertised recovery URL:
<https://discmaster.textfiles.com/file/22622/cd2.iso/demos/bermuda/bermuda.zip>.
No full disc, retail/scene edition or modern engine is needed or substituted.

The [disc instruction](https://discmaster.textfiles.com/view/22622/cd2.iso/demos/bermuda/installe.bat),
as read in the original investigation, extracts **all ZIP directories**
into `C:\JOYDEMOS\BERMUDA`, then starts `INSTALL.EXE` under Windows.
It calls for **8 MB free** on C: and Windows 95 or Windows 3.x.
That is an installation instruction, not a rights grant or host capacity waiver.

All rights remain with their holders. Period demo availability and a modern
archive mirror establish neither source rights nor unrestricted copying or
redistribution permission. Custody from the original publisher to this modern
mirror, independent publisher checksums, and applicable redistribution rights
remain UNKNOWN. No README/license/text-document member exists in this exact
distribution. **Actual installer terms remain uninspected**; no acceptance
is inferred. No public deployment or `DESKTOP_APPS` addition is made.

The original installer actually reached USER.225 and GDI.480 before the
published repairs. The later post-fix original continuation was refused for
capacity before launch. The 04:22:33 UTC admission recorded 1,535,197,184
bytes available against 1,537,133,228 required. No successful terms path,
installation, gameplay, first playable screen or natural guest Quit has been
observed. Those outcomes and installed dynamic dependencies remain UNKNOWN.
Authored API passes do not establish original installer success.
This task repeats no run or pending real-Windows oracle request.

## Exact complete inventory and mappings

Read-only verification at **2026-12-20T09:59:51.337Z**, Node v24.18.1, confirms the retained
`scratch/runs/bermuda-original-demo-10228-20261220/bermuda.zip`:

- Exact ZIP size: **13706765 bytes**.
- ZIP SHA-256: `13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`.
- Complete catalog: **285 entries, 264 regular files, 21 directories**.
- Regular-file total: **18793707 bytes**; original tree allocation: 19468288 bytes.
- Catalog SHA-256: `2d63b3834bf3a65c1121ef78132df24ffc237fc533b553bf733144af4d1f7d15`.
- Regular per-member manifest SHA-256: `4733171858b78db3faedd8a9e76ef71fd2b585f0d8bf9c31d2c14c4b12944a49`.
- Required name/size closure SHA-256: `c0cd8ec2dbfce76a826dd9000a815862e50c7bb5a623e9b869272cc8aa0d9b1f`.

The complete independently pinned catalog is the literal `CATALOG` in
[test/test-bermuda-installer-app-spec.js](../../test/test-bermuda-installer-app-spec.js).
Rows are `[exactName, declaredBytes, crc32Hex, actualSHA256, externalAttrs]`,
sorted by exact ASCII name using JavaScript string comparison. Catalog digest
hashes UTF-8 `JSON.stringify(sortedRows)`; manifest digest hashes the regular
rows' first four fields; closure digest hashes their first two fields.
No runtime inventory is derived from the app descriptor.

Original installer: `INSTALL.EXE`, **494000 bytes**, CRC32 `68d44e80`,
SHA-256 `ee743cca4713b46dc57952f9ace68a53434472e3934cb32e25f6c87703667373`.

Fresh 2026-12-20T10:01:50.216Z verification of the full documented archive verifier passes:
whole ZIP pin; safe exact member spelling and regular/directory types;
all-member lengths, CRC32 and SHA-256; no omitted/extra/casefold-colliding
members; exact comparison with retained original `recovery.json`; complete
in-place tree including its 21 directories and no extras. All 264 original
file bytes equal the inflated archive bytes. No file was extracted or copied.
The 21 historical directory headers declare 2048/4096 bytes while their
actual deflate streams are empty. Their empty-stream CRC/SHA and local
headers are checked separately; no metadata or archive byte is repaired.

Host root: `binaries/candidates/bermuda-original-demo/`, resolving via
the repository's `binaries` symlink to the existing complete
`test/binaries/candidates/bermuda-original-demo/`.
Guest root and working directory: `C:\JOYDEMOS\BERMUDA`.
Guest EXE: `C:\JOYDEMOS\BERMUDA\INSTALL.EXE`.
The descriptor requires the EXE plus **all 263 companions**, preserving exact
host case, nested directories, guest mappings and original regular sizes.
`BERMUDA.EXE` is retained as a distribution companion, never a launch bypass.
No directories are loaded as files, and no fabricated installed output, DLL,
registry/configuration seed, OS override, arguments or terms acceptance exists.
Current required-file handling and eager Win16 policy remain unchanged.

## Exact recovery, RAM by default

Use Node 24 from the repository root. The following default command reads
the retained ZIP in place, verifies the entire original inventory in RAM,
and writes nothing. Remove `--archive=...` to fetch the exact advertised
ZIP into RAM only; no new fetch is needed or performed by this task.
The verifier imports only tracked JavaScript and never reads media by itself.
Its literal per-member SHA/CRC inventory replaces no original recovery map.

Only a future separately coordinated `--install` invocation may write.
Here that flag means **prepare the complete original distribution**, never
run setup or invent installed-game output. It requires the original full
1,537,133,228-byte startup budget, an exclusive fresh destination, all original
directories and files, and exclusive writes. The existing original tree must
remain intact; `--install` therefore refuses this box's existing destination.
Capacity checks do not reserve space against other writers. If preparation
fails, retain and inspect any partial tree rather than claiming completion.
The write branch and network branch are **UNRUN** in this task.

```sh
node - --archive=scratch/runs/bermuda-original-demo-10228-20261220/bermuda.zip <<'JS'
'use strict';
const fs = require('fs'), assert = require('assert');
const spec = require('./test/test-bermuda-installer-app-spec');
const options = process.argv.slice(2);
assert(options.every(a => a === '--install' || a.startsWith('--archive=')), 'unknown option');
assert(options.filter(a => a.startsWith('--archive=')).length <= 1, 'one source only');
const install = options.includes('--install');
const source = options.find(a => a.startsWith('--archive='))?.slice(10);
const dest = 'test/binaries/candidates/bermuda-original-demo';
function headroom() {
  const stat = fs.statfsSync('test/binaries', { bigint: true });
  assert(stat.bavail * stat.bsize >= 1537133228n,
    'coordinate future capacity above original floor plus complete tree/output budget');
  assert(!fs.existsSync(dest), 'exclusive fresh destination; preserve existing original tree');
}
(async () => {
  if (install) headroom();
  let archive;
  if (source !== undefined) {
    assert(source, 'archive path required');
    assert.strictEqual(fs.statSync(source).size, 13706765);
    archive = fs.readFileSync(source); // Read only; never modify retained source.
  } else {
    const url = 'https://discmaster.textfiles.com/file/22622/cd2.iso/demos/bermuda/bermuda.zip';
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    assert.strictEqual(response.status, 200);
    const chunks = []; let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      assert(length <= 13706765, 'bounded pinned ZIP download');
      chunks.push(chunk);
    }
    archive = Buffer.concat(chunks); // RAM only, no ZIP file written.
  }
  const { entries, data } = spec.verifyArchive(archive);
  spec.verify(require('./lib/apps').APPS.bermuda_original_1996_demo_installer);
  assert.strictEqual(data.size, 264);
  if (install) {
    headroom(); // Fresh check, not a reservation against concurrent writers.
    fs.mkdirSync('test/binaries/candidates', { recursive: true });
    fs.mkdirSync(dest); // Exclusive fresh leaf; no overwrite or existing-tree edits.
    for (const e of entries.filter(e => e.isDirectory)) fs.mkdirSync(dest + '/' + e.name);
    for (const [name, bytes] of data) fs.writeFileSync(dest + '/' + name, bytes, { flag: 'wx' });
    // This prepares the entire original distribution, never installed-game outputs.
    for (const [name, bytes] of data) assert(fs.readFileSync(dest + '/' + name).equals(bytes));
  }
  console.log(install ? 'Prepared all 264 original distribution files; INSTALL.EXE remains unrun' :
    'Verified pinned ZIP and all 285 members / 264 regular files / 21 directories in RAM only');
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

Future runtime must start original `INSTALL.EXE` normally with the complete
distribution and normal guest writes, finite supervision and freshly authorized
capacity. Read the actual installer terms before acceptance. No direct game
payload, installed registry seed, fake assets, settings or OS override is
authorized by this metadata entry.

## Ownership, validation and publication

Before editing, explicitly adopted ALL17 released WINSOKOREG10556 FINAL
09:56:23: Rome five-file group, MicroMan three, WinRisk three, Alien three and
WinSoko three, with shared apps counted once. Only this descriptor is added
to apps. Removing it restores actual WinSoko predecessor SHA-256
`6f2ad20989f2caa35a1745366fdc821bfa59609847e8113fa7db6862c8bab99f`.
All sixteen other adopted files, earlier labels/manifests/reviews and existing
Bermuda originals stay byte-identical. The new apps review anchors the actual
WinSoko predecessor, preserving all older reviews and the census. RECT10560's
disjoint files and all other WIP remain untouched and unadopted.

The media-free spec pins original catalog counts, bytes, digests and installer
identity independently of apps. It checks every required file and guest map,
installer-only identity, exact case, working directory, local-only status and
no desktop publication. Its **34 intended fault controls** exercise missing
nested assets, root-only subsets, altered case/size/map/order, directory/file
confusion, extras/duplicates, unsafe/type/collision/catalog corruption, game
bypass, invented settings, duplicate entry and desktop publication.

Node 24.18.1 focused checks PASS: Bermuda's spec and 34 intended faults;
all four predecessor specs (WinSoko/Alien/WinRisk/MicroMan); DOS32/Rome;
app-file policy; protected-closure contract; census (497 unchanged source
boundaries) and mutations; review-chain refusal controls; no-Python and
scratch-dependency gates; syntax and scoped whitespace. Tier completeness
passes with 3853 files, and the actual new spec is discovered in unit.
The exact documented recovery code passes against the retained ZIP with
RAM-only verification of all 285 members. Network/write branches remain UNRUN.

Actual apps review chain PASS. Omitting only this review gives exactly
`changed producer lib/apps.js:host-file (sha256); review its lifetime`.
Using the stale Alien predecessor is refused; the actual WinSoko predecessor
is accepted. No older review, producer shape or census was weakened.
All sixteen adopted non-app files and both original Bermuda notes plus
original recovery inventory/helper retain their starting SHA-256 values;
removing only the new descriptor restores the exact WinSoko apps hash.
The conditional run/result is confirmed absent, not fabricated.

An initial read-only verifier passed the guest backslash path directly to
Linux and got ordinary ENOENT on `00\\SCR.MOV`. Normalizing host separators
fixed that harness; full verification then passed without any media write.
No automatic review rejection occurred. No full build or original runtime
result is inferred.

Known disk state is below the 1.5 GB floor: no capacity polling, media write,
cleanup, run allocation, full build, game/installer execution, commit, pull
or push. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and full-build/publication remain **UNRUN**. Changes remain uncommitted WIP
against `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Before any code commit, run the locked
build and focused checks on current main, commit explicit owned paths, then
immediately strict-SSH pull `--no-rebase --no-edit origin main` and push only
if safe.

Conditional evidence ID:
`scratch/runs/bermuda-installer-registry-10564-20261220/`.
No run directory or `result.json` is allocated below the known floor; no
evidence file is fabricated. Session output retains RAM verification,
exact Git binary diff, owned new-file patches and all ownership hashes.
Prior ALL17 recovery remains in the WinSoko/Alien task sessions cited by
their unchanged notes. Apply a HEAD-relative apps diff to its recorded HEAD,
not on top of a previously modified apps file.

All originals, holds, donors, recovery maps/helpers, UT proofs, pending Windows
oracles and reservations 6531–6848 are preserved. No source view, persistent
module, Python, Wine, worker, box, CPU lever or deployment is used.
Box ID/state/expiry/stop receipt: **null**.

Telegram completion API accepted message **6905**; owner read status UNKNOWN.
Pending inbox was empty. Session `FINAL10564_PATCH_BROTLI_BASE64` retains the
exact current apps HEAD-relative Git binary diff, all three new-file patches
and hashes for all twenty owned files, without allocating evidence on disk.
Inherited unchanged ALL17 recovery remains in the prior WinSoko/Alien sessions;
this delta and the predecessor recovery together retain the full dependency group.
