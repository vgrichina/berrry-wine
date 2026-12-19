# Agent workflow: evidence, message board, game files

## Dashboard evidence: file convention

When investigating EXE compatibility or changing visible behavior, read
[`ops/README.md` — Agent capture workflow](../ops/README.md#agent-capture-workflow).
Save relevant before/after captures and logs in distinct
`scratch/runs/<unique-id>/` folders using the documented `result.json` format.
Use existing test/capture tools; no special capture command is required.
Write artifacts first and publish `result.json` last. Record the actual tested
build, route, and environment; keep unknown values explicit. Inspect evidence
before marking it reviewed, and do not equate a screenshot with playability.
Reference run IDs in task/investigation notes and your messageboard update.

## Regression test discovery

Name new standalone regression tests `test-*.js`, including CommonJS tests.
The normal collector in `tools/test-tiers.js` does not discover `test-*.cjs`;
running such a file directly does not add it to the automated suite. Helpers
may use `.cjs`. Verify the new entry appears in its intended test tier before
publishing it.

## Publishing from a pinned source view

Before publishing a change tested through a Git-pinned source view, check it
against the current `HEAD` after the final pull, with only owned changes
overlaid. Excluding foreign WIP must not hide a newer published review
predecessor. If that predecessor changed, establish its actual order before
updating an owned review anchor; preserve the reviewed output hash and ownership
assertions unless the reviewed code changed. Rerun the affected checks and
required locked build against that current base. A passing build against an
older base does not prove that current main builds. The Dink registration's
stale predecessor was corrected by `55279f9a5` without changing runtime code;
its baseline failure and repaired build are retained in
`scratch/runs/demonstar-original-shareware-8880-20261219/`.

## Evidence storage

Git is the source archive. Record the exact commit SHA and `git diff --binary` for relevant uncommitted changes; include owned new files as patches. Do not snapshot source trees into run archives. Never tar `scratch/`, `docs/`, or `test/binaries/` into evidence. Stage only small run-specific inputs, and reference game media by existing path and SHA-256 instead of copying it. Preserve unique run logs, captures and tested modules. Remove released source archives only after proving recovery from a recorded main commit plus recorded diff and retained non-Git inputs; leave a replacement note with commit, diff path, original SHA-256 and size. Keep anything whose recovery cannot be proved.

Which directories survive where (Git, ops-box snapshots, discardable) is the "Storage tiers" section of [ops/README.md](../ops/README.md).

## Message board

- Use the repository-root `messageboard.txt` to coordinate with other agents sharing the worktree.
- The file is gitignored and strictly append-only: never rewrite, truncate, or
  context-edit existing entries. `messageboard.txt` is the exception to the
  repository's normal `apply_patch` editing workflow—never use `apply_patch`
  on it. Add every update as a new final line with `echo ... >>
  messageboard.txt`; if an earlier entry is wrong, append a dated `CORRECTION`
  entry instead of changing the original text.
- A context patch anchored to the last line you previously read is still a
  middle edit: another agent can append between that read and the patch, and
  may never see the inserted entry while following the tail. Open the board
  with `>>` for each update so the write targets the actual EOF at write time,
  then immediately run `tail` to verify that the entry is visible at the end.
- Before staging, committing, or editing files another agent may own, read recent entries and start a background watcher:

  ```sh
  tail -n 40 messageboard.txt
  tail -f messageboard.txt &
  ```

- Append dated ownership, overlap, release, and commit notes with `echo` and
  the append redirect. Never use a single `>` redirect or any editor/patching
  tool on the board, and never replace another agent's entries:

  ```sh
  echo "$(date -Iseconds) <agent> <status and files/commit>" >> messageboard.txt
  ```

- `tools/board.js` filters the board (by time, agent or mention) so you need not read the whole tail.

- Long-lived admission pollers should stream the board once in bounded chunks,
  retain the latest matching admission and release entries, then read only
  appended bytes. Carry incomplete UTF-8 lines until their newline arrives;
  refuse admission while a line is incomplete or if the board is replaced,
  truncated, or exceeds the reader's line bound. Preserve the existing global
  handoff, free-lock observation, resource floors and absolute deadlines.
  Check parser equivalence against the whole board once and exercise appended
  entries, punctuation, timing boundaries and partial lines. On 2026-12-17,
  repeated reads and splits of the 61 MB board grew a waiting queue to about
  474 MB RSS; an equivalent incremental reader used about 64 MB. Evidence:
  `scratch/runs/coordinator-queue-memory-20261217T7152/` and
  `scratch/runs/ut348-corpus-20261217T7136/`.

## Game files and the corpus

The app registry is `lib/apps.js` (app IDs, file manifests, `bigMemory`), and the dashboard candidate list covers games not yet registered. Game files live under `test/binaries/` (accessories and Entertainment Pack in the root, shareware and demos under `shareware/` and `candidates/`, extra DLLs in `dlls/`, help files in `help/`). `test/binaries/` is not in Git and not in ops-box snapshots, so on a fresh machine fetch a game's files when you start working on it.

Some idle, byte-identical fixture files share hard-linked storage. Their paths
and bytes are unchanged, but writing one shared inode would change every linked
path. Before modifying an existing fixture, check its link count; never edit a
file with multiple links in place. For paths selected in
`scratch/runs/coordinator-old-fixture-sharing-20261219T0002Z/inventory.json`,
restore a private copy first:

```sh
node scratch/runs/coordinator-old-fixture-sharing-20261219T0002Z/recover-private-copy.cjs /absolute/selected/path
```

The helper supports anchors and targets, verifies the recorded SHA-256, and
restores original permissions, owner and modification time. Its recovery map,
inventory and helper must survive cleanup. This does not authorize changes to
original game assets or replace the normal writable guest overlay.

Old PNG captures can also share storage. Apply the same link-count rule before
editing a capture. For paths listed in
`scratch/runs/coordinator-closed-png-sharing-20261219T0055Z/inventory.json`,
restore either an anchor or a matching copy with:

```sh
node scratch/runs/coordinator-closed-png-sharing-20261219T0055Z/recover-private-copy.cjs /absolute/selected/path
```

Preserve that run's inventory, recovery map and helper during cleanup.

Closed build proofs selected in
`scratch/runs/coordinator-closed-proof-sharing-20261219T0544Z/inventory.json`
also share storage. Their original paths and bytes remain readable. Before
editing any selected anchor or target, restore its private copy with:

```sh
node scratch/runs/coordinator-closed-proof-sharing-20261219T0544Z/recover-private-copy.cjs /absolute/selected/path
```

Preserve that run's inventory, recovery map and helper. Recovery verifies the
original hash and restores the original per-path metadata; allow enough free
space for the private copy above the disk floor.

On 2026-12-19, task 9112 consolidated additional closed proofs, source-read
ledgers and logs. Preserve `scratch/runs/fps-headroom-9112-20261219/` and its
maps, inventories, helpers and archives. For an anchor or target listed in
`sharing-inventory.json`, restore a private copy before editing with
`node scratch/runs/fps-headroom-9112-20261219/recover-private-copy.cjs /absolute/selected/path`.
For a compressed original listed in `archive-map.jsonl`, restore its historical
path before using its recipe with
`node scratch/runs/fps-headroom-9112-20261219/recover.cjs /absolute/original/path`.
Both helpers verify the recorded bytes and restore permissions, owner and
timestamps; recovery needs the full file size plus 1 MiB above the 1.5 GB floor.
The run's README records the exact storage and recovery rules.

Closed snapshot artifacts archived by headroom task 8808 are restored before
using their original recipes with:

```sh
node scratch/runs/game-run-headroom-8808-20261219/recover.cjs /absolute/original/path
```

The exact paths, hashes and native zstd patches are recorded in that run's
`recovery-map.jsonl`. Preserve its patches, recovery helpers, README and both
`delta-inventory.json` and `phase2-delta-inventory.json`. Every `role=donor`
path in those inventories must remain intact and RAW while any patch depends
on it; do not compress, move or retire a donor. Recovery verifies donor, patch
and restored-byte hashes and requires room for the entire restored file.

The same run records four cabinet paths whose storage already became shared
before an existing freeze was communicated. Preserve their performed state;
this note authorizes no further action on that frozen scope. Its inventory,
`sharing-recovery-map.jsonl` and `recover-private-copy.cjs` preserve original
metadata and private-copy recovery for either anchor or target. Check current
ownership and restrictions before any future restoration or write; never edit
a shared inode in place. The run's README and `rainbow-freeze.json` give the
exact scope and chronology.

Additional closed UT348/Diablo snapshot copies archived by task 8872 use:

```sh
node scratch/runs/closed-snapshot-headroom-8872-20261219/recover.cjs /absolute/original/path
```

Preserve that run's `inventory.json`, `recovery-map.jsonl`, patches, helper and
README. Every inventory donor stays RAW at its recorded path and SHA-256;
existing archival donors remain protected too. Restore historical targets
before using their original recipes. Recovery checks donor, patch and complete
target hashes, restores original metadata, refuses to overwrite different bytes,
and requires room for the entire restored file above the 1.75 GB runtime floor.
Check ownership and obtain all three emulator locks without waiting while
holding a partial set before restoring. Archival verification streams decoded
bytes rather than writing full temporary snapshots.

## Reverse-engineering notes

[docs/re-notes/](re-notes/README.md) — one file per guest binary we have dug into: module load bases and the runtime↔original VA arithmetic, asset/container layout, the app's real API profile, every function entry already identified, headless commands that reach a given screen, and the hypotheses already ruled out. **Read the app's file before starting an investigation on it, and add what you learn when you finish one** — otherwise the same disassembly gets redone every session.
