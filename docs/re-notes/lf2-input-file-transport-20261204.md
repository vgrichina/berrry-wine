# CLI input file transport, 2026-12-04

`node test/run.js --input-file=PATH ...` reads a regular UTF-8 file containing
exactly one existing `--input` value. Write the value directly with
`fs.writeFileSync(path, inputSpec)`, then pass the path as one argv element
using `spawn`/`spawnSync`; no shell or command substitution is needed.
The file is limited to 8,388,608 bytes, including concurrent growth during
the read. The descriptor closes on success and failure. Nonregular files,
missing/empty/duplicate path options and simultaneous `--input` are rejected
before imports, build or guest work. Existing inline input behavior remains.

No trimming, newline normalization, action rewriting or argv expansion occurs.
The existing comma splitter, action parser and stable batch sort are unchanged;
equal-batch action order survives. Run timing and batch limits remain the
caller's explicit CLI/controller bounds.

This addresses the host launch failure documented in
[b66ef9eca's LF2 observation](lf2-bounded-recovery-observation-20261204.md).
The exact retained 144,119-byte value (144,128-byte original argument including
NUL) passes through the new loader and original parser unchanged: 5,520
ordered dump-memory actions. This offline check launches no emulator and
does not retry the closed controller scope. LF2 recovery and body readiness
remain UNKNOWN. No guest patch, decoder change, snapshot override or boot
route occurred. Passive original physics/body inspection serves emulator
guest-game compatibility only.

`node test/test-cli-input-file.cjs` exercises production loader/parser text in
fresh bounded Node processes. It proves 155,999-byte input and 6,000 expected
actions, Linux inline `E2BIG`, small inline/file equivalence, same-batch order,
trailing newline preservation, empty input, literal shell metacharacters in
paths, missing/duplicate/conflicting options, regular-file enforcement
(including a FIFO without blocking), oversize rejection and full entry-point
early validation. No game binaries or scratch evidence are read by that test.
The existing source-only input/clock test and JavaScript syntax checks pass.

Evidence: `scratch/runs/20261204-refill-lf2-input-file-transport/`.
The mandatory locked build initially failed on the concurrent foreign
`src/10e-gdi-metafile.wat` edit (surplus close at line 2881); its owners were
notified on the board. A second locked build progressed past that repair but
failed `union-gate` on the same foreign GDI function's shifted variant sites
(eight errors); no gate was bypassed. The runner already contains unrelated uncommitted
changes, so the transport and dependent new test remain uncommitted,
with a minimal owned patch and foreign-preservation check retained. This
independent evidence note can be published separately. No foreign span is
staged or committed. No emulator slot or Boat box was used;
box ID/state/expiry/stop receipt are null.
