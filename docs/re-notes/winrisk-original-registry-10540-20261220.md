# Original Windows Risk 2.11: local registry and exact recovery

Task 10540, 2026-12-20. Steve Stancliff's original Windows Risk identifies
itself as **Freeware Version 2.11**, December 1992, in its About resource.
The original Help independently says Version 2.11, December 1992. The stale
NE description (2.01) and IA catalogue label (1.21) do not identify this
payload's version. This is a Win16 Windows executable, not a DOS game.
Inspection and registration serve Wine Assembly emulator compatibility.

The original freeware designation establishes neither a redistribution nor
a source-code grant. Explicit redistribution/modification permission and
the author/CICA-to-modern-archive chain remain **UNKNOWN**. No bundled
README, licence or installation text exists in this two-member archive.
Do not silently substitute another Risk edition or infer rights from IA's
catalogue. No original execution, startup, gameplay, input consequence,
native Help rendering or natural Quit is established by this task.

The existing [original inspection note](winrisk-original.md) remains
read-only, unadopted offline-parser WIP. Its original resource/import/Help
proofs and pending Windows oracles are preserved, not repeated as runtime
claims. GDI.134, USER.120 and HC30 implementation work in the shared tree
is unadopted here. Static imports do not establish startup reachability,
and the two-file distribution closure does not prove dynamic dependencies.

## Exact source and inventory

Recovery URL: <https://archive.org/download/win3_winrisk/winrisk.zip>.
ZIP length **37018 bytes**, SHA-256
`3ff35343ea2f58a5a65f8a296ed7f015d3ffe6cc5e5e9b7671f3b24a439f147b`.
The complete original payload totals **227146 bytes**:

| Original name (exact case) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| WINRISK.EXE | 220672 | 0c267c57 | ca4743fb63e2354b0d74c6509fc70a46232928475c1480f7e3614b34436e5fe6 |
| WINRISK.HLP | 6474 | 15d445b3 | 40b4423f204367fa8617e68108a1a86e200fec8af9434fe49c12d9030825c6f1 |

Task 10540 reacquired the URL at 09:38 UTC, HTTP 200, final URL
`https://dn721501.ca.archive.org/0/items/win3_winrisk/winrisk.zip`.
Maintained `lib/zip-mount.js` verified the exact archive SHA/length, complete
member list and both member lengths/CRCs/SHAs in RAM. Read-only use of the
existing unadopted offline parser recovered Instructions and Revisions;
this is an offline text observation, not parser adoption or native Help
qualification. The earlier verification stopped at an overly literal EXE
date assertion: its resource says `December, 1992` with a comma. A fresh
complete verification corrected that assertion and passed both members.
No archive or member was persisted.

## Recovery and local installation

The archive contains just the EXE and its sibling Help. There is no setup
program or author-supplied install procedure. The local preparation below
copies these two unchanged members into one fresh directory and launches
the EXE there; this is a registry mapping, not a quoted author instruction.
Keep both members together and do not invent DLLs, registry keys, an OS
version override, INI files, settings seeds or launch/runtime controls.

Run the following from the repository root with Node 24. By default it
downloads and verifies **in RAM only**. To install later, only after material
disk headroom is available, change `node -` to `node - --install`. That mode
checks capacity once before the request and again before installation,
verifies everything before writing, and refuses an existing destination.
It does not reserve capacity against other writers: coordinate headroom
first. No installation mode was run in task 10540.

```sh
node - <<'JS'
'use strict';
const fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const zip = require('./lib/zip-mount');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const install = process.argv.includes('--install');
const dest = 'test/binaries/shareware/winrisk-original-211';
const pins = [
  ['WINRISK.EXE', 220672, '0c267c57', 'ca4743fb63e2354b0d74c6509fc70a46232928475c1480f7e3614b34436e5fe6'],
  ['WINRISK.HLP', 6474, '15d445b3', '40b4423f204367fa8617e68108a1a86e200fec8af9434fe49c12d9030825c6f1'],
];
function headroom() {
  const s = fs.statfsSync('test/binaries', { bigint: true });
  assert(s.bavail * s.bsize > 1500000000n + 227146n + 1048576n,
    'insufficient disk headroom; coordinate capacity before installation');
  assert(!fs.existsSync(dest), 'fresh destination required; preserve existing media');
}
(async () => {
  if (install) headroom();
  const url = 'https://archive.org/download/win3_winrisk/winrisk.zip';
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  assert.strictEqual(response.status, 200);
  const archive = Buffer.from(await response.arrayBuffer());
  assert.strictEqual(archive.length, 37018);
  assert.strictEqual(sha(archive),
    '3ff35343ea2f58a5a65f8a296ed7f015d3ffe6cc5e5e9b7671f3b24a439f147b');
  const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
  assert.deepStrictEqual(entries.map(e => e.name).sort(), pins.map(p => p[0]).sort());
  const files = pins.map(([name, size, crc, hash]) => {
    const data = Buffer.from(zip.extractSync(source, entries.find(e => e.name === name)));
    assert.strictEqual(data.length, size);
    assert.strictEqual(zip.crc32(data).toString(16).padStart(8, '0'), crc);
    assert.strictEqual(sha(data), hash);
    return { name, data };
  });
  assert.strictEqual(files.reduce((sum, f) => sum + f.data.length, 0), 227146);
  if (install) {
    headroom();
    // Create only the parent recursively; exclusive leaf creation refuses a race.
    fs.mkdirSync('test/binaries/shareware', { recursive: true });
    fs.mkdirSync(dest);
    for (const { name, data } of files)
      fs.writeFileSync(dest + '/' + name, data, { flag: 'wx' });
  }
  console.log(install ? 'Recovered exact two original files' : 'Verified exact two files in RAM');
})().catch(error => { console.error(error); process.exitCode = 1; });
JS
```

An existing installation should be checked against both pins without
overwriting media. The registry ID is `winrisk_original_freeware`.
Host EXE: `binaries/shareware/winrisk-original-211/WINRISK.EXE`; the
top-level `binaries` symlink resolves into `test/binaries`. Guest EXE:
`C:\WINRISK\WINRISK.EXE`; sibling Help: `C:\WINRISK\WINRISK.HLP`;
working directory: `C:\WINRISK`. The EXE and Help are both required by the
normal launch path; `requiredFiles: true` makes missing companions fatal.
The Win16 policy keeps Help eager. The entry is local only, absent from
`DESKTOP_APPS`, and makes no desktop deployment or working-game claim.

## Validation and publication boundary

The entire released MicroMan 10536 eight-file group was explicitly adopted
before editing. Only the WinRisk descriptor changes `lib/apps.js`; reversing
that addition restores the exact MicroMan apps SHA
`2397234c1207e2f88b0a9d14dbf296913419bfa37bf6a4e12ba2707161086ed4`.
Rome and MicroMan descriptors, inventories, labels and review chain remain
unchanged. A new dated apps review anchors that actual MicroMan predecessor;
no old review, census rule or ownership assertion is weakened.

`test/test-winrisk-app-spec.js` reads no media or run artifacts. It checks
identity, exact EXE/Help host case, companion length, required closure,
guest mappings, working directory, single registration, eager policy and
absence of guessed settings. Eleven isolated manifest mutations must fail
their intended assertions after the passing control. Archive verification
is separate from this structural spec and earns no runtime claim.

Node 24.18.1 focused checks PASS: WinRisk spec and eleven manifest faults;
existing MicroMan spec; DOS/Rome desktop spec (32 entries); app-file policy;
callback census (497 unchanged boundaries), census mutation tests and review
chain; protected-closure contract; no-Python and scratch-dependency gates;
test-tier completeness (3848 files, new spec discovered in unit); syntax
and scoped whitespace. All seven adopted files other than apps are byte
unchanged. Omitting only the new review produces exactly the changed-apps
producer diagnostic; a stale Rome predecessor is rejected. No prior review
was edited. The exact documented recovery code also ran successfully in
its default RAM-only mode, matching the table and registry closure. Its
installation/write branch remains UNRUN. No note-index edit was needed.

Known disk state is below the 1.5 GB floor. No capacity poll, cleanup, full
build, original runtime, media write/extraction, run allocation, commit,
pull or push is authorized under that state. All work remains uncommitted
WIP against `aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication remain **UNRUN**. Before any code commit, run that build
and focused checks on current main, commit only explicit owned paths, then
immediately strict-SSH pull (`--no-rebase --no-edit`) and push if safe.

The conditional evidence directory
`scratch/runs/winrisk-original-registry-10540-20261220/` and `result.json`
are not allocated below the floor; evidence and owned patches remain in
session output. No boxes were created: box ID/state/expiry/stop receipt are
all null. Original runtime/startup/gameplay/Help/Quit remain **UNKNOWN**.
Telegram completion API accepted message 6899; owner read status is unknown.
