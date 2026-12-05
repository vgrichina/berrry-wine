# Diablo prerelease four-file recovery, 2026-12-05

All four existing files are now byte-for-byte derivable from the authenticated
`diablopr.zip`. The remaining ZIP method 6 member, `DIABLO.TXT`, expands to
848 bytes with CRC32 `0b036a3c` and SHA-256
`f6a326015986968e0c49d8da996a503fc3be70c54ff3efa4253da98dde827487`.
Info-ZIP UnZip 6.00 and 7-Zip 23.01 independently produce identical bytes,
and the complete output equals the installed text. No text was reconstructed
from the installed copy. ZIP implode is distinct from MPQ's PKWARE DCL format;
no new JavaScript decoder or generic MPQ change was necessary.

This is static original Windows 98 emulator game-fixture recovery. No Wine,
installer, game, emulator, snapshot, WARP or runtime slot was used. Exact
derivation resolves the source-identity prerequisite; it does not prove which
historical installation method created the installed copies, or establish
current startup, gameplay, input or performance. The August/October date and
candidate-manifest registration questions remain separate.

The maintained [identity/recipe record](diablo-prerelease-recovery-20261205.json)
records package and four-file hashes. Evidence and runnable JavaScript recipes:
`scratch/runs/diablo-zip-implode-text-recovery-20261205T232711/`.

## Authenticated ZIP and text

No retained outer ZIP was found. One memory-only fetch of
`https://archive.org/download/Diablo_1020/diablopr.zip` followed a same-resource
HTTPS Archive redirect to `dn710302.ca.archive.org/0/items/Diablo_1020/diablopr.zip`.
The response was exactly 58,587,427 bytes, SHA-1
`3116e614824b7bca73e24f41e09b61c7c012ac04`, SHA-256
`475b72261f3809ed1e9706a0ff0e5292a13888922e03569ec04de443d6624456`.
The fetch enforces an 80 MiB cap, 90-second total deadline, identity encoding,
and at most four redirects restricted to the same resource on Archive hosts.
The outer archive and expanded media were never written to disk.

`verify.cjs` validates the two-entry central directory, EOCD, corresponding
local names/flags/methods/CRC/sizes and data boundaries. `DIABLO.TXT` has flags
zero, method 6, local header offset 0, data offset 40, compressed length 603,
expanded length 848, compressed SHA-256
`6aed283bbd4b664340152dfe4094fa49f0a13c87af6f04d0147c9725aa251eb9`.
`DIABLO.EXE` is stored, local header offset 643, data offset 683, length
58,586,610, CRC32 `50aaf537`; its full bytes also match the installed file.

For seekable native decoder input, the recipe temporarily creates a **721-byte
single-member ZIP envelope**, retaining the exact TXT local header and its
603 compressed bytes. It retains the original central entry except its local
header offset becomes zero, and supplies a one-entry EOCD. No compressed data
is recompressed or changed. Both decoder outputs stay in bounded stdout
buffers; temporary directories are removed in `finally`. Compact source input
is retained as base64 in `member-input.json`; no expanded text is retained.

The independent commands against that envelope are:

```sh
unzip -p member.zip DIABLO.TXT
7z x -so -tzip member.zip DIABLO.TXT
```

Both exit zero and return exactly the same 848 bytes. The JavaScript recipe
independently calculates CRC32 and length before comparing every installed
byte. Each decoder also refuses a deliberately wrong CRC and a truncated
envelope (four negative checks). These exercise existing supported decoders;
no new decoder implementation requires a new boundary-test suite.

## Reproducible four-file recipe

1. Authenticate the exact outer archive with size, SHA-1 and SHA-256 above.
   Validate both ZIP headers/directories and member boundaries before expansion.
2. Read stored `DIABLO.EXE` unchanged, checking its length, CRC and SHA-256.
   Decode `DIABLO.TXT` with ZIP method 6, preserving bytes without newline or
   character-set conversion. Check length, CRC, SHA-256 and full installed
   equality. Native `unzip -p` is binary output; do not use text mode.
3. Use the already [resolved original-loader recipe](diablo-original-extractor-final-sector-20261205.md)
   for the two named MPQ entries in this authenticated `DIABLO.EXE`. Do not use
   generic `extractBlock` for DIABDEMO: that intentionally has different final
   sector semantics. MPQ base is 18,432; sector size is 4,096. Both entries have
   flags `0x80010000`, stored size equal to logical size, no compression or
   adjusted file key. Start with a copy of the stored bytes; for each sector
   decrypt only the dwords covered by the original last-sector remainder rule,
   leaving all other bytes unchanged. The established recipe decrypts 203
   DIABDEMO sectors and preserves its final full ciphertext sector; STORM's
   partial final sector decrypts normally. This task reused that resolution,
   without reopening the instruction investigation.
4. Verify the length and SHA-256 of every resulting file against the maintained
   record and compare the entire buffers with the installed set. Preserve the
   installed files; recovering after loss is a separate write operation.

The following read-only JavaScript reproduces step 3 from the already
authenticated local `DIABLO.EXE`, using existing MPQ primitives. Run from the
repository root. It implements the original loader's stored-file rule only:

```js
const fs = require('fs'), assert = require('assert/strict');
const crypto = require('crypto'), m = require('./tools/mpq.js');
const dir = 'test/binaries/candidates/diablo/';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const a = m.openArchive(dir + 'DIABLO.EXE');
assert.equal(sha(a.buf), '656a2d4be482d57300f09eaa95db1c8e820590140181e98eae71299950c239a2');
assert.equal(a.base, 18432); assert.equal(a.sectorSize, 4096);
for (const name of ['DIABDEMO.EXE', 'STORM.DLL']) {
  const hit = m.lookupName(a, name); assert(hit);
  const e = a.blocks[hit.blockIndex];
  assert.equal(e.flags, 0x80010000); assert.equal(e.cSize, e.fSize);
  const out = Buffer.from(a.buf.subarray(a.base + e.filePos, a.base + e.filePos + e.cSize));
  const key = m.hashString(name, 3), count = Math.ceil(e.fSize / 4096);
  for (let i = 0; i < count; i++) {
    const off = i * 4096, read = Math.min(4096, e.fSize - off);
    const decrypt = i === count - 1 ? Math.min(read, e.fSize & 4095) : read;
    m.decryptBlock(out.subarray(off, off + decrypt), (key + i) >>> 0);
  }
  assert(out.equals(fs.readFileSync(dir + name)));
  console.log(name, out.length, sha(out));
}
```

Offline replay of the retained source member and the established independent
original-sector transcription, without any network request:

```sh
node scratch/runs/diablo-zip-implode-text-recovery-20261205T232711/offline-four-file.cjs
```

`fetch.json` proves the outer package and both ZIP-member comparisons;
`four-file-proof.json` records the offline four-file result. To repeat the
bounded network inspection before any local source-record update, run this
task's `verify.cjs` against its retained `before.json` baseline. That script
deliberately refuses source/fixture drift; the offline replay does not depend
on the local preparation string. `documented-recipe.log` records execution
of the fenced MPQ recipe above. None of these commands writes payloads.

The old local source record instructed running `DIABLO.EXE` once. Its
preparation field now points to this verified static recovery alternative,
while retaining that old instruction as a historical record claim, not an
observed installation receipt. Package URL/SHA-1 and other source fields,
all four payloads, `tools/mpq.js`, app registration and corpus manifest are
preserved. Changes are documentation/source metadata only; no code build was
needed. No boxes were created: ID, state, expiry and stop receipt are null.
