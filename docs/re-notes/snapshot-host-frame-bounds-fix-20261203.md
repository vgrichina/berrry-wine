# HOST frame bounds fix — 2026-12-03

`decodeHost` now checks every u32 field, JSON span and blob span against
the remaining bytes of the supplied Buffer view before reading or copying.
It also rejects any unconsumed HOST suffix. Bounds never use the backing
ArrayBuffer length. The only implementation change is inner HOST decoding;
outer trailer framing, decompression policy ceilings and singleton schema
validation remain separate work. There is no arbitrary snapshot size cap.

The original counterexample from review commit `04f4386ed` was reproduced:
a hash-verified raw HOST chunk of exactly 14 bytes (JSON length 2, `{}`,
blob count 1, blob length 3, no blob bytes) returned `WEN` from the following
`WEND` trailer. A nonzero-offset subarray similarly returned backing bytes
`XYZ` outside its supplied view. Both now throw `snapshot: truncated HOST blob`.

The maintained `test/test-snapshot-format.js` adds 41 malformed-frame checks:
the two overlaps, every incomplete prefix of a 17-byte HOST frame both copied
and bounded inside a complete backing Buffer, maximal u32 JSON/blob lengths,
a count lacking entries, and suffixes after zero and nonzero blob counts.
The authored assertions failed before the implementation and pass after it.
Some truncated inputs already threw built-in errors before; those now receive
explicit HOST framing errors. The pre-fix log preserves that distinction from
the overlap and suffix cases that previously succeeded.

Valid controls retain `{}` with zero blobs, zero-length blobs before and after
a nonempty blob, multibyte JSON and an exact nonzero-offset subarray surrounded
by other bytes. The existing portable codec-2 consumed-length refusal, raw and
portable host round trips and bounded in-process WebAssembly memory checks
still pass. Native zstd is unavailable on the tested Node v20.20.2 host, so the
maintained conditional native-zstd branch was not executed.

Validation: `node test/test-snapshot-format.js` passes, and the full ordinary
`bash tools/build.sh` passes under the continuously held
`flock /tmp/wine-build.lock` source lease (not a nested lock acquisition).
The lease covers edits, focused checks, build and the explicit-path commit.
The earlier BG2 source lease release was observed before acquisition; no queue
priority was requested. Foreign WIP was left to its owners.

Evidence: `scratch/runs/20261203-snapshot-host-frame-bounds-fix/` contains the
original tiny overlap container and reproduction, failing/passing focused logs,
full build log, exact input/final hashes, relevant binary diff, this new-file
patch, Git publication records and artifact SHA/size/containment readbacks.
Git plus the recorded patches is the recovery source; no module/media copies
are retained. `result.json` is written last after publication and readbacks.
Evidence stays below 20 MB and available disk above 6 GB.

These are parser/unit checks, not original-game snapshot restoration or
gameplay qualification. No game/browser/emulator route, benchmark, remote box,
download, worker, guest write or deployment was performed. No box was created;
box ID, state, expiry, creation/deletion times and stop receipt are null.
