# Original WinSoko 2.0: local installer registry and exact recovery

Task 10556, 2026-12-20. This prepares Robert Vasicek's original 1998
WinSoko 2.0 **installer/setup only** for Windows emulator compatibility work.
It supplies no installed-game executable or data manifest: no successful
original installation has been observed. Installation, gameplay and natural
game Quit remain unverified. Dynamic installed dependencies are UNKNOWN.

The [original investigation](winsoko-original-10312-20261220.md) and its
retained originals remain read-only and unadopted. This task performs no
guest execution, terms acceptance, disassembly, input inspection or patching.

## Source conditions and package identity

The [author's page](https://mtg.sk/rva/), read again in this task, describes
WinSoko 2.22.1 dated August 2003 and states that the listed products may be
copied and used freely. That modern download is not the selected original.
The statement does not establish exact historical installer terms, an
independent checksum, source rights or a blanket redistribution grant for
every level collection. Applicability to these 1998 bytes remains UNKNOWN;
read the actual original installer terms before any future acceptance.

The original note records 1998-11-24 package dating, WinSoko 2.0 strings and
copyright 1998 R. Vasicek. Its period mirror is the Alaplap February 1999 CD.
The mirror's custody chain back to the author remains UNKNOWN. The outer
ZIP has no separate README or licence. The browse URL failed in the web
tool during this task; original bytes were instead verified read-only from
the retained package, without substituting another download.

Exact recovery URL:
<https://discmaster.textfiles.com/file/43774/alaplap_1999-02.iso/jatekvar/winsoko/winsoko.zip>.
Complete archive: **274904 bytes**, SHA-256
`a03346f7a875e4382326b98e3cc57995a3e6fce60621f639c4e371413c32adf7`.
Complete inventory, exactly one regular member:

| Original member (exact case) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| WinSokoSetup.exe | 299833 | f147aaff | 0e5ad354f63e1fe608aec3fcb23d7c1c50e4acf4ba1cb11b48e53acefc014992 |

At **09:52:21 UTC**, Node 24.18.1 read
`scratch/runs/winsoko-original-10312-20261220/winsoko.zip` in place.
Maintained `lib/zip-mount.js` verified the exact directory and extracted the
sole member into RAM. Archive SHA/length and member CRC32/SHA/length passed;
the result equals the retained `media/WinSokoSetup.exe` byte for byte.
The sole member equals the descriptor's EXE basename, with no companion
entries. This establishes bootstrap distribution closure, separately from
the structural test; it says nothing about installed-file closure.

## Exact recovery, RAM by default

Run from the repository root with Node 24. Default mode fetches and verifies
only in RAM. The complete default code below is checked separately from
the media-free descriptor test. It bounds download and expansion and checks
the entire member list, regular type, length, CRC and SHA before any write.
The disc image and modern 2003 package are unnecessary.

The optional `node - --install` branch means **prepare bootstrap media**, not
run or complete installation. Use it only with future coordinated headroom.
It samples capacity before downloading and before writing, requires an
exclusive fresh destination, refuses overwrite, and writes only the original
bootstrap. The sample is not a reservation against concurrent writers. This
branch is UNRUN. Existing retained originals must never be overwritten.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const zip = require('./lib/zip-mount');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const install = process.argv.includes('--install');
assert(process.argv.slice(2).every(arg => arg === '--install'), 'unknown recovery option');
const dest = 'test/binaries/shareware/winsoko-original-20-setup';
function headroom() {
  const s = fs.statfsSync('test/binaries', { bigint: true });
  assert(s.bavail * s.bsize > 1500000000n + 299833n + 1048576n,
    'insufficient disk headroom; coordinate capacity before preparation');
  assert(!fs.existsSync(dest), 'fresh destination required; preserve existing media');
}
(async () => {
  if (install) headroom();
  const url = 'https://discmaster.textfiles.com/file/43774/alaplap_1999-02.iso/jatekvar/winsoko/winsoko.zip';
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.strictEqual(response.status, 200);
  const chunks = []; let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    assert(length <= 274904, 'archive exceeds pinned length');
    chunks.push(chunk);
  }
  const archive = Buffer.concat(chunks);
  assert.strictEqual(archive.length, 274904);
  assert.strictEqual(sha(archive),
    'a03346f7a875e4382326b98e3cc57995a3e6fce60621f639c4e371413c32adf7');
  const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
  assert.deepStrictEqual(entries.map(e => e.name), ['WinSokoSetup.exe']);
  const entry = entries[0];
  assert.strictEqual(entry.isDirectory, false);
  assert.strictEqual((entry.externalAttrs >>> 16) & 0xf000, 0x8000, 'regular member');
  assert.strictEqual(entry.uncompressedSize, 299833);
  assert.strictEqual(entry.crc.toString(16).padStart(8, '0'), 'f147aaff');
  const data = Buffer.from(zip.extractSync(source, entry, { maxEntryBytes: 299833 }));
  assert.strictEqual(data.length, 299833);
  assert.strictEqual(zip.crc32(data).toString(16).padStart(8, '0'), 'f147aaff');
  assert.strictEqual(sha(data),
    '0e5ad354f63e1fe608aec3fcb23d7c1c50e4acf4ba1cb11b48e53acefc014992');
  const app = require('./lib/apps').APPS.winsoko_original_20_installer;
  assert.strictEqual(app.exe, 'binaries/shareware/winsoko-original-20-setup/' + entry.name);
  assert.strictEqual(app.exeGuestPath, 'C:\\WINSOKO_SETUP\\' + entry.name);
  assert.strictEqual(app.workingDirectory, 'C:\\WINSOKO_SETUP');
  assert.deepStrictEqual(app.files, []);
  if (install) {
    headroom();
    fs.mkdirSync('test/binaries/shareware', { recursive: true });
    fs.mkdirSync(dest); // Exclusive fresh leaf; concurrent creation fails.
    fs.writeFileSync(dest + '/' + entry.name, data, { flag: 'wx' });
  }
  console.log(install ? 'Prepared exact original bootstrap only' : 'Verified original bootstrap in RAM only');
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

Registry ID: `winsoko_original_20_installer`. Host path:
`binaries/shareware/winsoko-original-20-setup/WinSokoSetup.exe`; the repository
`binaries` symlink resolves into `test/binaries`. Guest path:
`C:\WINSOKO_SETUP\WinSokoSetup.exe`; working directory:
`C:\WINSOKO_SETUP`. `requiredFiles: true`, empty companions, `localOnly: true`;
no `DESKTOP_APPS` entry. No guessed installed EXE/data, DLL, OS version,
registry/configuration seed, arguments, terms acceptance or control settings.

## Future runtime boundary

Published `f78e57031` fixes ordinary CreateProcess command parsing of the
temporary `.tmp` child and `/SE` argument after the actual original bootstrap
aborted. The recorded scope reached the setup confirmation, then displayed
the temporary-directory execution error and aborted; its native scope was
UNKNOWN, not cleanly qualified. Exit code zero there did not mean successful
installation or natural game Quit. No post-fix original run occurred because
disk admission failed. This task does not repeat either run.

Future separately authorized execution must start this original bootstrap,
use normal CreateProcess and `--child-transport=memory`, and review the actual
installer terms and defaults. An extracted temporary child is never a launch
target. Do not seed an installed registry, fabricate files/DLLs, override OS
version or pre-accept terms. Installed outputs can only be documented after
an observed genuine installation with safe capacity and supervision.

## Validation and publication boundary

Before editing apps, explicitly adopted ALL14 of released ALIENREG10548
FINAL 09:49:05: Rome five-file group, MicroMan three, WinRisk three and Alien
three. Only twelve new lines in apps are added for this descriptor; removing
that addition restores the exact Alien apps SHA-256
`5cb5ca7683ba553fdcad2d4b0ac9123db6d400fc2608a8870e20658f82b66c3c`.
All thirteen other adopted files, earlier labels/inventories and old review
anchors remain byte-identical. The new review anchors that actual Alien
predecessor. Existing WinSoko investigation, OFFSET10552's thirty-file group
and all other foreign WIP remain unadopted and untouched.

`test/test-winsoko-installer-app-spec.js` reads no media or scratch artifacts.
It checks exact setup identity/case/host/guest paths and working directory,
required sole-member closure, local-only status, single registration and
absence of invented settings. Seventeen descriptor mutations plus duplicate
and desktop-entry controls fail their intended assertions after a passing
control. The filename is discovered in the unit tier.

Node 24.18.1 focused checks PASS: WinSoko setup spec and nineteen intended
faults; Alien/WinRisk/MicroMan specs; DOS32/Rome spec; app-file policy;
census (497 unchanged boundaries) and mutation tests; review-chain refusal
controls; protected-closure contract; no-Python and scratch-dependency gates;
syntax and scoped whitespace. Tier completeness passes with 3851 tests and
actual discovery of this new spec in unit. The actual apps chain passes;
omitting only this review gives exactly the changed-apps SHA diagnostic;
using the stale WinRisk predecessor is rejected. No census or older review
was weakened. Removing only the new twelve apps lines restores the Alien
predecessor exactly. The documented recovery code passes in its default
RAM-only mode against a fresh HTTPS fetch; its write branch is UNRUN.
An initial check harness used a separate VM realm and failed only on Node's
array-prototype identity; executing the unchanged recipe in the ordinary
Node module context passes. This was an ordinary assertion, not an automatic
review rejection. No automatic review rejection occurred.

Known disk state is below the 1.5 GB floor: no capacity polling, media write,
game/installer run, cleanup, full build, run allocation, commit, pull or push.
Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication remain **UNRUN**. All changes remain uncommitted WIP against
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Before committing code, run the
required locked build and focused checks on current main; commit explicit
owned paths only, then immediately strict-SSH pull `--no-rebase --no-edit
origin main` and push only if safe.

Conditional evidence ID:
`scratch/runs/winsoko-installer-registry-10556-20261220/`. Below the floor,
no run directory or `result.json` is allocated; session output retains the
verification and exact owned patches. Originals, holds, donors, recovery
recipes, UT proofs and pending Windows oracles are preserved without repeat
requests. No worker, box, persistent module, source view, Wine, Python,
deployment or CPU lever was used. Box ID/state/expiry/stop receipt are null.

Telegram completion API accepted message **6903**; owner read status UNKNOWN.
Inbox pending was empty. Existing released ALL14 recovery remains in
ALIENREG10548's `FINAL_ALL14_PATCH_BROTLI_BASE64` session output (raw SHA-256
`1d267b79a446314c7d8ee6dd557472f2857db690df13169f79fa30afe2af726e`,
Brotli SHA-256
`9b175bea0bddec6e30d1fa82c88996f2d879f444fd1fe9c0a4c9dd45e81126fa`).
This task's session adds the exact current apps Git binary diff and all three
new-file patches, with a complete seventeen-file hash inventory; no source
snapshot or media copy is made. Apply the earlier ALL14 patch to its recorded
base for inherited files; use this session's current apps diff against that
same HEAD base for apps, and add this task's three new files. Do not apply a
HEAD-relative apps diff on top of the already modified apps file.
