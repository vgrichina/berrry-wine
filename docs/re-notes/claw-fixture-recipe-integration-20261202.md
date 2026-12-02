# Claw fixture recovery integration — 2026-12-02

Run: `scratch/runs/20261202-claw-fixture-recipe-integration/`.
This continues the released source/test WIP described in
[the recovery recipe](claw-fixture-recovery-recipe-20261202.md), including the
earlier Cave Story and Elasto ZIP recovery implementation. That earlier note
records its own historical build-admission failure and remains unchanged.

The maintained CLI reports Claw's `originalArchive` metadata designation
(`source: original`) separately from installed payload verification. The
distribution package has a recorded size and SHA-1, no recorded SHA-256;
its metadata does not pin the installer-produced payload. All three original
installed files require their recorded size and SHA-256 before completion.
The original installer may be absent while the installed fixture is complete.
Package-only recovery remains unsupported; the CLI never downloads or extracts
Claw and supplies manual original-file sync destinations and prerequisites.

Registration validation now rejects extra unpinned native DLLs, extra files,
local manifests, or changed candidate executable/file-root/DLL mappings.
These previously could escape the three-payload completeness check. Recovery
does not accept additional unpinned dependencies as a complete fixture.
CLI help explicitly describes Claw's manual path.

All 25 focused checks pass, including the preserved ZIP/transport checks and
expanded regressions for installed-only completeness, original-package metadata
and changed dependency mappings. Synthetic hash mocks test completeness branches;
the actual local CLI plan separately hashes all three original installed files
and the retained package. No media bytes were changed. Original metadata evidence
is referenced at
`scratch/runs/20261202-claw-fixture-recovery-recipe/original-package-metadata.json`;
no metadata fetch, installer, game, emulator, browser, Boat, snapshot or performance
run occurred. No module or compiler facts were copied.

The first locked build was terminated by its integrated disk guard after free
space dropped to 1,502,961,664 bytes (guard 1,505,000,000; hard floor
1,500,000,000). Its process scope closed without leaks and did not pass.
One finite 60-second disk recovery wait followed; no repeated polling or foreign
cleanup was performed. Recovered admission had 1,541,378,048 bytes available
against 1,532,500,000 required (1,520,000,000 guard + 12 MB workspace + 500 KB
evidence; no module copy). The fresh full locked build **passed**, followed by
another passing focused run. Its integrated disk monitor reported no trigger or
sampling failure, and no leaked processes. The earlier failed scope is retained
separately. Evidence is capped at 500,000 bytes, with `result.json` written last.

Box ID/state/expiry/create/delete/stop receipt: all null.
