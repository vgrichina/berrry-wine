# Diablo original extractor final sector, 2026-12-05

Static inspection establishes an exact original-code extraction recipe for
the installed `DIABDEMO.EXE`. The original prerelease loader leaves its last
full encrypted sector unchanged because its last-sector decryption length is
the file-size remainder, which is zero. This conclusion follows the loader's
instructions and MPQ boundaries; it is no longer inferred just from the two
tails matching. It does not establish how the historical installed file was
actually created.

This investigation is solely authentic fixture recovery for the Windows 98
WebAssembly emulator. No installer, Wine, guest, game or emulator was executed.
All four payloads, the candidate source record, corpus manifest and
`tools/mpq.js` remain byte-identical. No decoder change was warranted: the
generic reader decrypts the final sector correctly, while this old loader has
different behavior. No tracked code or tests were changed and no build was
needed for this documentation-only result.

Evidence is in
`scratch/runs/diablo-original-extractor-final-sector-20261205T231700/`.
Run the local, offline recipe with:

```sh
node scratch/runs/diablo-original-extractor-final-sector-20261205T231700/verify.cjs
```

It parses the existing archive, translates the original loader's stored-file
decryption arithmetic in JavaScript, and compares outputs entirely in memory.
It writes compact metadata only. `inspection.json` records exact identities,
instruction-byte assertions, chunk requests, sector lengths and before/after
payload/source pins. `extractor-disassembly.txt` retains selected original
instruction ranges; reproduce the full listing with
`objdump -d -Mintel test/binaries/candidates/diablo/DIABLO.EXE`.

## Original code and boundaries

Addresses below are original PE virtual addresses, with image base `0x400000`;
they are not emulator memory-region addresses. `.text` starts at original VA
`0x401000`, raw offset `0x400`. The original archive/loader is the local
58,586,610-byte `DIABLO.EXE`, SHA-256
`656a2d4be482d57300f09eaa95db1c8e820590140181e98eae71299950c239a2`,
already [authenticated against the recorded ZIP member](diablo-prerelease-source-provenance-20261205.md).

The MPQ starts at raw offset 18,432 and ends exactly at EOF, with 4,096-byte
sectors. `DIABDEMO.EXE` is block 0, hash slot 151, flags `0x80010000`
(exists, encrypted, uncompressed), relative start 512, stored/logical length
835,584. Thus its absolute range is `[18944, 854528)` and its end is exactly
block 1's start (`STORM.DLL`, relative offset 836,096). No sector table,
compression stream, truncated file read or overlap explains the tail.

| Original VA | Meaning on the successful extraction path |
| --- | --- |
| `0x4032b7`–`0x4032d4` | Pass the literal `DiabDemo.exe`, then `Storm.dll`, to extraction function `0x402930`. |
| `0x402942` | Open the named MPQ entry through `0x4021a0`. |
| `0x40241a`–`0x40245f` | Hash the bare uppercase filename with crypt-table bank 3 to obtain the file key. |
| `0x402494`–`0x4024a5` | Store sector count `ceil(fileSize / sectorSize)` at file-object offset `+0x14`. |
| `0x402cf6`–`0x402d3d` | Request up to `0x40000` bytes through `0x402560`, then write the requested bytes through imported `WriteFile`. |
| `0x401ad8`–`0x401af3`, `0x401bc0`–`0x401be3` | Clamp to remaining file bytes and send whole-sector reads to `0x401dd0`. A partial last read uses the cache path at `0x401c68`–`0x401cbb`. |
| `0x401f53`–`0x401fb6` | Read stored bytes first; on full reads retain the requested byte count. |
| `0x402021` | Enter decryption when flag `0x10000` is set. |
| `0x402091`–`0x4020cb` | For uncompressed data take at most one sector; when `sectorCount - sectorIndex == 1`, clamp decryption length to `fileSize & (sectorSize - 1)`. |
| `0x4020cf`–`0x4020f7` | Initialize key `fileKey + sectorIndex`, seed `0xeeeeeeee`, and dword count `decryptBytes >> 2`; zero dwords jump past the XOR loop. |
| `0x4020fd`–`0x40214c` | Standard Storm dword decryption, updating seed from plaintext. |
| `0x402174`–`0x402191` | For uncompressed entries return the read byte count, independent of how many dwords were decrypted. |

DIABDEMO has 204 sectors. Sectors 0 through 202 each decrypt 1,024 dwords.
Sector 203 starts at output offset 831,488 (absolute archive-file offset
850,432). Its read still returns 4,096 bytes, but
`835584 & 4095 == 0`, so no dword is decrypted. The caller writes these stored
ciphertext bytes unchanged. The final caller request starts at 786,432 and
contains 49,152 bytes; this includes the last sector normally.

This is the supported recipe: decrypt original stored sectors using the
loader's count and remainder branch, preserving the bytes that branch does
not decrypt. It is not a post-hoc patch to generic decoder output, and it
does not mutate the installed fixture.

## Verification and limits

The independent JavaScript transcription produces all 835,584 installed
DIABDEMO bytes exactly, SHA-256
`a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872`.
The generic reader's SHA-256 remains
`ee188da79464966554e3290dea83f457a6dfc9269dcf10def8466a2a3daf99d3`.
Their 4,075 differing bytes are confined to the final sector: generic output
is zero there, while original-recipe output equals stored ciphertext, tail
SHA-256 `f29343b36d165422b74036b2c2854c316f740c600775b5d5fa702b0b50a74372`.

STORM has 39 sectors and a 2,048-byte final sector. Its remainder is 2,048,
so all 512 final dwords decrypt normally. Original-recipe, generic-reader and
installed bytes all agree, SHA-256
`19b6fd07a3ce20e0ff7aa8ef1f37f3f8e3589bae74f25412277fc6f30f3d0f7e`.
Both members also match across sector-aligned request sizes 4,096, 8,192,
131,072 and the original caller's 262,144 bytes. Four small authored in-memory
checks cover lengths 4,096, 4,097, 4,103 and 8,192, distinguishing unchanged
last full sectors from partial sectors and dword remainders. These validate
the transcription's boundary arithmetic; they are not Windows reference runs.

The DIABDEMO final-sector prerequisite is resolved statically for this exact
authenticated loader/archive. `DIABLO.TXT` ZIP method 6 remains separately
unresolved, so four-file provenance/readiness is not established. No current
startup, gameplay, input or CPU result is claimed. No workers, boxes, runtime
slots, snapshots, WARP, media copies or module copies were created; box
ID/state/expiry/stop receipt are null.
