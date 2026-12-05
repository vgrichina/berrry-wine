# Diablo prerelease source provenance, 2026-12-05

The recorded source package is now verified, but complete source-to-installed
provenance remains unresolved. This is read-only Windows 98 emulator fixture
recovery. No installer, guest, game, emulator, Wine, WARP or archive content was
executed. All four installed payloads and both inspected source records remain
unchanged. No registered fixture or emulator code was changed.

Evidence: `scratch/runs/diablo-prerelease-source-provenance-20261205T230018/`.
`verify.cjs` is the reproducible bounded JavaScript inspection recipe;
`inspection.json`, `first-inspection.json`, `diabdemo-differences.json`,
`before.json` and `after.json` retain the actual observations.

The initial read-only filename search under `test/binaries` and `scratch`,
including ignored/hidden paths, found no `diablopr.zip`. The two December 2
result files survive, but their advertised `media.json`/`fixtures.json`
inventories were not found. The four installed identities still match the
table in [the startup prerequisite](diablo-prerelease-current-startup-20261202.md).
The local `.candidate-source.json` remains SHA-256
`515d6b8ee69da8c26ec7ccf76231b46735dfba23b5e202405ccf15a3d65f91c4`.

Only the recorded [demo archive](https://archive.org/download/Diablo_1020/diablopr.zip)
was retrieved. Internet Archive redirected it to
`https://dn710302.ca.archive.org/0/items/Diablo_1020/diablopr.zip`, returning
HTTP 200 and 58,587,427 bytes. Each retrieval enforced an 80 MiB response cap,
a 90-second total network deadline, identity encoding and at most four
HTTPS redirects restricted to the same archive resource on Archive hosts.
No package or expanded media was written to disk. Two bounded retrievals
returned identical hashes: the first inspection stopped on unsupported ZIP
method 6; the second retained that boundary and continued the supported
member and MPQ inspections.

- SHA-1: `3116e614824b7bca73e24f41e09b61c7c012ac04` — matches the source record.
- SHA-256: `475b72261f3809ed1e9706a0ff0e5292a13888922e03569ec04de443d6624456`.

The ZIP contains exactly these two members:

| Member | Expanded bytes | ZIP method | Observation |
| --- | ---: | ---: | --- |
| `DIABLO.EXE` | 58,586,610 | 0, stored | CRC-32 `50aaf537`, SHA-256 `656a2d4be482d57300f09eaa95db1c8e820590140181e98eae71299950c239a2`; exact byte equality with installed file. |
| `DIABLO.TXT` | 848 | 6, ZIP implode | 603 compressed bytes; CRC-32 metadata `0b036a3c`; compressed SHA-256 `6aed283bbd4b664340152dfe4094fa49f0a13c87af6f04d0147c9725aa251eb9`. Unsupported by this recipe; expanded bytes and installed equality **unverified**. |

The TXT size/CRC metadata is not proof of byte identity. Its installed SHA-256
remains `f6a326015986968e0c49d8da996a503fc3be70c54ff3efa4253da98dde827487`.
ZIP method 6 is distinct from the MPQ PKWARE DCL decoder; the latter was not
substituted for the former.

The verified `DIABLO.EXE` contains an MPQ v0 at file offset 18,432, archive
size 58,568,178, 4,096-byte sectors, 2,048 hash entries and 669 block entries.
The existing host-side `tools/mpq.js` reader (SHA-256
`193e1a2d40ddb05d3aeda9f95f1c332fdeb6742bc6adfd41e8bddd86f00eb218`)
found both installed executable names through the original MPQ hash table.
Both entries have flags `0x80010000` (exists, encrypted, uncompressed).

- `STORM.DLL`: block 1, relative offset 836,096, 157,696 bytes. Named MPQ
  decoding gives SHA-256 `19b6fd07a3ce20e0ff7aa8ef1f37f3f8e3589bae74f25412277fc6f30f3d0f7e`,
  exactly byte-equal to the installed DLL.
- `DIABDEMO.EXE`: block 0, relative offset 512, 835,584 bytes. Named MPQ
  decoding gives SHA-256 `ee188da79464966554e3290dea83f457a6dfc9269dcf10def8466a2a3daf99d3`,
  which differs from installed SHA-256
  `a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872`.
  The first 831,488 bytes match exactly. All 4,075 differing bytes are in
  the last 4,096 bytes: the reader produces zeros there, while the installed
  tail equals the corresponding original archived ciphertext exactly.
  Tail SHA-256 is `f29343b36d165422b74036b2c2854c316f740c600775b5d5fa702b0b50a74372`.

That tail relationship is an observation, not an original-extractor receipt.
This task did not establish whether the original extraction stub deliberately
leaves the final encrypted sector, whether the generic reader differs from
that stub, or how the historical installed copy was produced. It did not
invent a prefix-plus-ciphertext-tail extraction rule, normalize padding,
replace the installed EXE or claim it fully derived.

The exact remaining prerequisite is a faithful JavaScript ZIP-method-6 TXT
comparison and independently established original extraction semantics for
the DIABDEMO final sector. Network/source-package identity is no longer the
boundary. Complete four-file provenance, current startup, gameplay, input and
CPU remain unverified. The August/October date discrepancy and separate
candidate-manifest registration gap remain outside this task.

Only compact metadata, recipes and documentation patches were retained.
Recorded free `/home` space remained above 1.5 GB decimal. No runtime slots,
workers or boxes were created; box ID/state/expiry/stop receipt are null.
