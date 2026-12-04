# LF2 bounded recovery observation, 2026-12-04

**Recovery and current body readiness are UNKNOWN. The single attempt failed
before emulator launch with OS `spawn E2BIG`; no checkpoint loaded, no guest
batch ran, and no new fall, landing or recovered state was observed.**
Evidence: `scratch/runs/20261204-lf2-bounded-recovery-observation/`.
No retry or alternate transport was attempted.

This task was passive original LF2 physics/body-readiness inspection for guest
game compatibility inside the Windows emulator. Before attempting execution,
I read the [published ec54c3275 geometry note](lf2-recovery-geometry-20261204.md),
[original LF2 notes](little-fighter-2.md), selected contact contract, target230
geometry, recovered-target stop, fixture recipe and checkpoint provenance.
Prior closed runtimes and rejected actions remained closed.

## Offline admission

`prepare.cjs` verified the retained base, twin, checkpoint, 517 media identities
and four manifest/installer/executable/index pins. The published geometry note
matched ec54c3275 exactly. It executed the original historical direct-window
decoder unchanged in this task's evidence directory, reproducing `geometry.json`
exactly, including the original Git codec identities, batch1131,19 host parts
and schema `e3e00e329920801b`. No heap decoder extension, snapshot compatibility
override, module rebuild or WASM instantiation occurred.

The retained identities are:

- Base: `fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
- Twin: `1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`.
- Checkpoint: `d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`.
- Original executable: `41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.

The original offline sample parser and existing consumed-source observer were
copied byte-identically. All287 runtime paths were pinned. The sole runtime
delta from the prior task was `lib/host-audio.js`, recorded with old/new hashes;
no snapshot codec or runner pin changed. Exact runtime tracked binary diffs,
untracked patches and current Git context are retained. This admission does
not newly prove independent provenance for every media file or a successful
restore under the changed audio source.

The new verified plan remained exactly138 spans/5,236 requested bytes per
sample. It included the neutral closure and all pre-resolved array extents;
missing checkpoint heap arrays were left missing until potential live sampling.
The retained finite-ACK controller was restricted to released input, step2,
40 total batches and one launch, with90s active,110s supervisor and120s cleanup
bounds inside an outer175s limit (180s maximum child scope). No key, movement,
S/attack or guest-memory-write command was permitted.

## Actual stop and last actual state

At09:10:22.893Z the controller recorded one attempt after obtaining one weighted
512MiB slot. Preparing all40 sampling batches into the existing single
`--input=` argument produced an argument exceeding131,072 bytes including
its terminating NUL. The synchronous supervisor spawn failed with `E2BIG`
at09:10:22.899Z. There was no supervisor or guest process, output pipe,
checkpoint-load message, command dispatch, ACK, sample or screenshot. This
is a host launch failure, not a game or snapshot regression. The failed scope
was closed; no transport change, shortening, retry or long replay followed.

The last actual *retained* live sample remains the prior task's1132:
attacker slot1/object0xb59fcc frame221/state11 at(334,0,437), and target
slot2/object0xb59ba4 selectors185/185/185 at(265,−5,451), both identified with
definition0xa2cadc. That sample did not contain live185 definition bytes.
The newly published offline checkpoint decoding supplies185/state12,
center(39,79), zero body/interaction counts and null pointers only under its
explicit unchanged-definition condition. It does not create a new live
observation here. Target landing230/231, get-up219, grounded idle and both
fighters' current loaded body readiness remain UNKNOWN. No damage, KO,
contact, performance or gameplay-success claim is made.

## Verification and closure

`node --check` passes for the new preparation/controller/verification scripts.
`node scratch/runs/20261204-lf2-bounded-recovery-observation/verify.cjs` checks
pins, exact prepared spans, unchanged parser/observer, original missing/truncated
controls, argument size, sole E2BIG attempt and absence of runtime artifacts.
It also verifies cleanup and no key commands. These checks validate an honest
pre-launch stop, not the intended observation.

Controller1186702, slot holder1186716 and board watcher1186701 are absent.
The slot was independently reacquired with nonblocking flock. No emulator,
browser, boot route, download, source edit, build, worker or Boat box occurred.
Free disk remained above6GiB and retained evidence below200MiB. Box
ID/state/expiry/stop receipt are null. Only this independently ready note is
committed and immediately published via strict pinned-SSH pull/push main.
Owned new-file patches and exact relevant Git diffs are retained. Ownership
release and publication precede `result.json`, written last; this task stops.
