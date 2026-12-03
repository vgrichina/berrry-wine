# Snapshot declared decompression length — 2026-12-03

This fixes finding 2 of the container-size review for emulator snapshot
compatibility. `readSnapshot` validates the advertised raw length as a safe
integer representable by the host Buffer implementation before calling a codec.
Both zlib and conditional native zstd receive `maxOutputLength` derived from
that declaration. This is a host representation bound, not a game memory policy.

Node 20.20.2 rejects `maxOutputLength: 0`; empty chunks use its minimum of 1
and still require exactly zero decoded bytes. All chunks retain the final exact
length check. Codec output-limit failures retain the snapshot length-mismatch
diagnostic. HOST inner bounds, exact WEND termination, codec-2 consumed-input
checks, hashes and the generic DATA schema remain intact.

The tiny authored expansion fixture decodes to 8192 bytes but advertises 1.
Before the fix, observing the real decoder in both verification modes recorded
8192 returned bytes with only `{info:true}`, followed by the reader's length
mismatch. After the fix, the decoder receives a limit of 1 and throws
`ERR_BUFFER_TOO_LARGE` without returning the expanded Buffer. Codec internal
workspace/output blocks are implementation details: this is no claim of an
exact total-process allocation ceiling.

Maintained regressions cover exact 0/1/8192-byte outputs, empty declarations
with one decoded byte, underdeclared 8192-byte output with raw lengths 0/1,
unsafe and unrepresentable raw headers, and forwarding the representable maximum
through a sentinel decoder without allocating that size. All run in both hash
verification modes. The 24-check authored block has 20 failures before and passes all checks after
the fix. The maintained test was also run with the pre-fix format module
compiled in memory from the recorded Git base; it fails the same assertions.
No tracked test reads the evidence directory.

The supported Node's embedded zlib implementation and tiny direct probes show
that the output limit accepts 1 through Buffer MAX_LENGTH inclusive and rejects
zero. The [Node zlib documentation](https://nodejs.org/api/zlib.html#class-zstdoptions)
also documents maxOutputLength for zstd convenience methods. Native codec 1 is
unavailable on this host and is explicitly untested; its maintained checks run
conditionally only when both native codec functions exist. The existing
unsupported-codec refusal remains explicit.

Evidence: `scratch/runs/20261203-snapshot-decompression-declared-length-fix/`.
Validation: `node test/test-snapshot-format.js` and full ordinary
`bash tools/build.sh`, under one continuous `/tmp/wine-build.lock` lease through
shared edits and publication. The focused test includes its existing bounded
synthetic WebAssembly memory roundtrip; no game, emulator route, browser,
retained restore, replay or timing run was performed.

Ownership of format/test transferred only after trailer worker 62bf7538f's
explicit file and source-lease release; the metadata worker's normal build
lease preceded this one. H3's missing stdole32.tlb prelaunch refusal was not
retried. Foreign WIP was preserved. Recovery uses the recorded input Git commit,
relevant before/after binary diffs, own new-note patch and the published commit;
no source-tree archive is retained. Result and artifact manifest record honest
checks, byte sizes, SHA-256, containment and disk space. Evidence is below 20 MB
and free disk above 6 GB. No box was created; ID/state/expiry/create/delete/stop
receipt are all null. `result.json` is written last.
