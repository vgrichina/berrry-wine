# Max Payne extracted cabinet cache recovery, 2026-12-17

Run `coordinator-maxpayne-cab-cache-20261217T7076` proved exact reconstruction
of this extracted installer-cache file from the original installer retained
locally. Neither installer nor game was executed.

```text
Cache: test/binaries/candidates/max-payne-demo/package/data2.cab
bytes   176977667
SHA-256 cb23bd9a98e44ff082e88c848b593bf9f3f5a6b58c68c7e41dfb98bf6adaf010
```

Preserve this **recovery base** while the cabinet cache is absent:

```text
test/binaries/candidates/max-payne-demo/MaxPayneDemo1-05.exe
bytes   137198704
SHA-256 53da5b715d22dd0b4eb4eb5f7127815d074653dfc263fc4a08c6d39bb7e4dc8e
MD5     0a8cc6e413c6d60196b449fc327ed155
```

These installer pins match the [existing recovered-source note](max-payne-demo.md).
The proof uses the local archive as data, not its executable entry point:
7-Zip lists an embedded MSZip cabinet at offset 168733 and member `/data2.cab`.
The complete member was streamed to a SHA-256 sink; size and hash matched
the extracted cache. The child exited zero with both output streams at EOF.
No second cabinet copy was retained and source/cache identities stayed stable.

To recover, first verify the retained installer's exact size and SHA-256.
Then extract the one member to a **new destination that does not exist**:

```sh
7z x -so -bd -bb0 -mmt=1 \
  test/binaries/candidates/max-payne-demo/MaxPayneDemo1-05.exe \
  /data2.cab > NEW_CABINET_PATH
```

Use exclusive destination creation in a recovery script (or shell noclobber),
check exit status, then verify the exact cabinet size and SHA-256 above.
Only move it to the cache path if that path is absent. Reject changed bytes.
Preparation/reinstallation may need this recovery before running `unshield`;
the registered game uses the already extracted payload, not this cabinet.

The before inventory hashes all 35 declared `maxpayne_demo` runtime files
(176977155 bytes) and its local manifest. Preserve every one, all other
package files, and the original installer. The retirement procedure requires
fresh base/cache hashes and identity, current registry/reference and descriptor
checks, a durable receipt before unlink, and identical payload/manifest/base
hashes afterward. This recipe is published before any unlink; final ignored
`result.json` records whether removal actually happened.

Evidence is in `scratch/runs/coordinator-maxpayne-cab-cache-20261217T7076/`:
`extraction-proof.json`, `payloads-before.json`, retirement receipt/journal,
`payloads-after.json`, the recovery-base check and final `result.json`.
This establishes local byte recovery and declared-file integrity, not a
gameplay, installer-completion or publisher-authentication result. Existing
[source provenance limits](max-payne-demo-source-20261202.md) remain unchanged.
