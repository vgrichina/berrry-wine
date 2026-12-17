# NWN installer cabinet cache recovery, 2026-12-17

Run `coordinator-cab-cache-20261217T7064` compared the complete upstream ZIP
member stream with this local installer-cache file:

```text
test/binaries/candidates/neverwinter-nights-demo/installer/NWNDemo/Demo/Disk1/data2.cab
bytes   408741929
SHA-1   a0d8f6bf4575034e76ffb890e8f1c52e2e1a5740
SHA-256 a2ee9d4081c3384a5ae9297494640ede28c8ce519bb33ecc84e935dff5a5c1df
```

The public [ZIP member index](https://archive.org/download/Neverwinternights001/NWNDemo.zip/)
links the [cabinet download](https://archive.org/download/Neverwinternights001/NWNDemo.zip/NWNDemo%2FDemo%2FDisk1%2Fdata2.cab).
The full download matched the local size and both hashes; the verification
stream retained no second copy. No installer ran and no license flow was used.
The parent ZIP was separately verified in run
`coordinator-headroom-20261217T7020`; its exact source pins and recovery recipe
are in [the source-cache recovery note](demo-source-archive-recovery-7020-20261217.md).

Recover the cabinet by downloading that member to a **new temporary path**,
checking the exact byte count and both hashes, then moving it to the cache
path only if the destination is absent. Reject changed bytes. Alternatively,
download and verify the parent ZIP using the linked recipe, extract only
`NWNDemo/Demo/Disk1/data2.cab` to a new path, and verify these cabinet hashes.
Future installation/preparation may require recovering this cabinet first.
Public availability is proved at the recorded verification time, not forever.

This file is an installer cache, outside the registered `nwn_demo` runtime
payload. The before inventory resolves its deferred local manifest plus EXE
and inline files: 702 unique declared payloads, 917933607 bytes. Every one was
hashed, as was the manifest. Preserve those files and every other installer
file. This note does not authorize removal of another cabinet or game file.

The retirement procedure requires fresh archive identity, registry/reference
and open-descriptor checks, a durable receipt before unlink, and identical
payload/manifest hashes afterward. Publication of this recipe precedes any
unlink. The final ignored `result.json` records whether removal actually
occurred; this note alone does not assert removal or a gameplay result.

Evidence: `scratch/runs/coordinator-cab-cache-20261217T7064/`, including
`index-receipt.json`, `cab-source-check.json`, `payloads-before.json`, the
retirement receipt/journal, `payloads-after.json` and final `result.json`.
This is declared-file integrity and cache-recovery evidence, not complete
dependency or gameplay qualification. Existing installation/emulator context
remains in [the NWN demo note](neverwinter-nights-demo.md).
