# CLI file schedule policy (5844, 2026-12-14)

The 5832 loader supplies the literal schedule as `INPUT_SPEC`, but two
consumers still read raw inline `--input`. Registered file routes therefore
activated intro skipping, and ordinary snapshots saved a null input identity
beside a nonempty pending schedule.

`test/run.js` now uses `INPUT_SPEC` in the intro predicate and the ordinary
`armRunLoop` argument. These are the only production behavior changes. The
intro comment/banner includes file schedules. Empty text and absent input
retain their previous truthiness; `--skip-intro` enables the policy beside a
route, and `--no-skip-intro` wins even when both flags are present. The
`perfProduction.inputSpec` override retains precedence. The loader, parser,
sorting, event handlers, clocks, snapshot scheduling and foreign TLS diagnostic
lines are unchanged.

## Snapshot contract

There is no API mismatch in `armRunLoop`: `inputArg` is literal schedule
text. Its `run-loop` part saves that text alongside the remaining events. On
restore, equal text selects the saved queue; different text selects the new
route from the restored batch onward. The production replay callback has its
existing separate saved-state verification/replacement path.

`lib/snapshot/session.js` already excludes both `--input=` and
`--input-file=` (including file path identity) from the execution fingerprint.
No exclusion, normalization or fingerprint bypass was added. This task proves
same-mode and cross-mode restoration for identical schedule bytes. Keep the
same app, PE/module, execution flags and launch policy, including explicit
`--skip-intro`/`--no-skip-intro` and `--args`. A path or transport change does
not excuse an execution-flag mismatch. The public snapshot cases all use
`--no-skip-intro` on both original and fresh processes; existing fingerprint
tests also reject changed execution settings before state restoration.

## Causal public proof

`test/test-cli-input-policy-5844.cjs` uses the maintained `MiniPe` assembler
and actual `lib/apps.js` resolver, with test-only require injection to register
an authored app. No app implementation, original asset or runner policy is
replaced. The finite carrier reads GetCommandLineA, GetPrivateProfileIntA and
RegOpenKeyExA/RegQueryValueExA, then consumes and dispatches scripted MSGs.
The mixed intro entry supplies arguments, startup INI/registry values and an
absolute `dump-mem` scripted action. Each public launch observes the normal
checked PE loader, module reads, source hashes and Worker exit/terminate joins.

Evidence: `scratch/runs/cli-input-policy-20261214T5844/` (ignored).

- Baseline inline route: guest INI/registry both zero, no skip argument/action.
  Identical file route: both 5844, skip argument and action present. The test
  fails its guest INI assertion. An isolated file save with
  `--no-skip-intro` fails because saved `inputArg` is null, with two pending
  route events.
- Fixed public matrix: nonempty inline/file, forced skip, explicit no-skip,
  both flags, empty inline/file and absent schedule all pass. Each inline/file
  policy pair has identical complete input traces, guest observations and
  stdout excluding only the wall-time Stats line.
- An unsorted schedule with a trailing newline is passed unchanged in both
  transports. Original save-and-continue saves at batch 6, after its batch-2
  event and before batches 12/16. Both snapshots retain the exact text and
  pending suffix. Four fresh restores (both same-mode and both cross-mode)
  finish with the same guest observations and suffix traces as the originals;
  only fresh diagnostic enqueue/dequeue identifiers are excluded from suffix
  comparison. No differing-input warning occurs. Fingerprints are checked
  against the unchanged production `runFingerprint` output.
- Exact on-disk reversion of only the two owned runner hunks reproduces both
  semantic failures on the same carrier/module. The reverted whole-runner
  SHA equals the initial SHA, and restoring the fix restores its entire SHA,
  including the foreign TLS lines. Seven pure wrong-consumer controls fail
  semantic assertions: raw-inline selection, file-path truthiness/identity,
  lost explicit flags and lost production override.

Carrier SHA-256:
`c62b369dd593471fc8d6fafce9a1c9b331d44e796286be5baadfc06eb3d03102`.
Physical module SHA-256:
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.

Run the pure checks with `node test/test-cli-input-policy-5844.cjs`.
Use `--public --out=DIR` for the public matrix. Public processes take any
free nonblocking emulator slot, enforce resource floors, use finite native
primary/cleanup deadlines, and await process exit/close and both pipe EOFs.
Admission exit 75 means WAIT. Each scope is closed before semantic assertions.

The 15 focused checks pass: the new consumer checks; 5832 pure and both public
transports; 5808 pure/default-service/explicit-batch; existing skip-intro
source-only checks; snapshot input-transport, codec, control-config and refusal
checks; input timing/source hooks and renderer initial input; checked PE-load
callers. Node 24.22.1 on PATH with
`flock /tmp/wine-build.lock bash tools/build.sh` passes. It reuses the unchanged
physical module; this does not establish a clean-source module build.

First harness failures remain in the evidence: the snapshot inspector initially
omitted the session's HOST version header; its already closed run was inspected
offline after correcting the reader. A forced-skip assertion initially counted
the intro's scripted action as a route event; the final assertion counts raw
route entries. Neither was an unknown runtime failure. The original guest-policy
and null-spec failures, plus exact reversion failures, are retained separately.

Native descendant discovery is sampled. Process exit and observed Worker joins
do not establish browser memory-release behavior. Five retained Win98 oracle
groups remain byte-identical. No original game, Windows/browser parity, CI,
performance or remote box is claimed; box ID/state/expiry/stop receipt are null.
Final artifact hashes, commit and the single ordinary publication attempt are
recorded in the run result and append-only messageboard.
