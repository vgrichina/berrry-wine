# Demo source-cache recovery, 2026-12-17

Run `coordinator-headroom-20261217T7020` verified the two downloaded source
archives below against their recorded public downloads. Each complete network
stream matched the local file's size, SHA-1 and SHA-256. Network bytes were
hashed without retaining a second archive. The check finished at
2026-12-17T03:57:59.832Z.

These are expendable download-cache files. Preserve the existing extracted
`game/`, `installer/` and `installed/` trees, the local manifests, and all other
files. Neither archive is an executable or a registered runtime payload.

| Cache path under `test/binaries/candidates/` | Download | Bytes |
| --- | --- | ---: |
| `neverwinter-nights-demo/NWNDemo.zip` | [NWNDemo.zip](https://archive.org/download/Neverwinternights001/NWNDemo.zip) | 408857829 |
| `unreal-special-edition/UnrealSpecialEdition.7z` | [UnrealSpecialEdition.7z](https://archive.org/download/unreal-special-edition.-7z/UnrealSpecialEdition.7z) | 128609961 |

`NWNDemo.zip`:

```text
SHA-1   fd71deea70c7a4d6b6677893b0fed4738b4f5a0a
SHA-256 04e5d8412dad7f77c3a290e3a7e73522e24de13d45f0109230db7e701c671d36
```

`UnrealSpecialEdition.7z`:

```text
SHA-1   f3f25896a51cbf37dcdb94833198b86f394d8853
SHA-256 c158b030b39987aebbcbcd766b281b0b6020263a17b1989f8fd2c63a25a63855
```

To recover an archive, download its linked URL to a **new temporary path**,
check its exact byte count and both hashes, then move it to the cache path only
if that destination is absent. Reject a changed download. Recovery needs free
space for the archive; no extraction or installer execution is needed to
recover these cache bytes. A public download may later disappear, so this
proves recoverability at the recorded check time, not perpetual availability.

The before inventory resolves the deferred `localFileManifest` entries as well
as the EXE and inline registry files: 702 declared paths for `nwn_demo` and 111
for `unreal_special_demo`. It hashes every declared file and each manifest.
Neither archive appears in those lists. The retirement procedure must recheck
archive identity and hashes, current references and open file descriptors,
retain its durable receipt, and compare the same payload hashes afterward.
The final ignored `result.json` records whether retirement actually occurred
and the observed disk change. This note alone does not assert retirement.

Evidence is in `scratch/runs/coordinator-headroom-20261217T7020/`:
`source-archive-check.json`, `payloads-before.json`, the retirement receipt,
`payloads-after.json` and the final `result.json`. This is a declared-file
integrity check; it makes no gameplay or dependency-completeness claim. See
[Neverwinter Nights](neverwinter-nights-demo.md) and
[Unreal family demos](unreal-family-demos.md) for the existing installation and
emulator investigation notes.
