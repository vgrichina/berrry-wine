# Bermuda original installer follow-up — 2026-12-20

Task `BERMUDA-10244`, started 02:41:51 UTC, bounded to 03:21:50 UTC.
Guest binary/API/input inspection is solely Windows 98 emulator compatibility;
no security research, real-user capture, Wine or guest disassembly was used.

Read the [original recovery and installer recipe](bermuda-original-demo-10228-20261220.md)
and relevant CLI, control, tracing, lifecycle, build and evidence guidance.
Verified the existing tree **in place**: 264 regular files and 21 directories,
all recorded types, file lengths, CRC32s and SHA-256s match the retained recovery
manifest. The retained 13,706,765-byte ZIP matches SHA-256
`13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`.
No downloads, re-extraction, duplicate staging or provenance reconstruction.
The prior standard unzip test and directory-stream resolution remain authoritative.

Canonical module SHA-256 is
`bba08eafd1d4035c3b49a5317e4443b4a3e146eac969af0083873b8167bb8272`;
all 163 compiler inputs match current source and compiler facts. Initial Git is
`afed3458ca56a6606bab335264ee9b28517c0f22`; Node is v24.18.1.
Preserved the unrelated uncommitted MOUSE10236 test patch unchanged; its binary
diff SHA-256 is `6ccad7c060786e3e02e722c98e9f7b0bd98d416c9e0c6034a1804fc15e5e15d6`.

Prepared, syntax-checked, but **did not execute** a fresh ordinary INSTALL.EXE
controller, using current JS/module, fresh port 20244, the maintained native
supervisor, finite deadlines, all three emulator slots plus build lock held
externally through the launcher lifetime, unchanged disk floor and original
complete media. No direct payload launch or settings/registry/save seed.
Prepared helpers are evidence, not an instruction to retry without new capacity
and authorization; their absolute deadlines expire during this task.

HEADROOM10240 explicitly released its scope at 02:43:11 UTC, reporting its final
capacity still below the floor. The single fresh read-only admission at
02:43:32 UTC measured **1,503,637,504 bytes available**, versus the unchanged
**1,537,133,228 bytes required**: **33,495,724 bytes short**. This was also
556,800 bytes below the 1,504,194,304-byte floor. RAM passed: 5,540,388 KiB
available versus 2,621,440 KiB required. No capacity polling or admission retry.
The budget retains 19,468,288 bytes installed-tree allocation, 8 MiB logs,
2 MiB captures/metadata and 2,984,876 bytes atomic-file transient storage.

The concrete prerequisite is at least **1,537,133,228 bytes actual free** at
fresh admission, retaining the complete original media and every protected
foreign artifact; the measured deficit was 33,495,724 bytes before this small
closing note/evidence. No cleanup, reservation change, tmpfs, threshold waiver,
build, emulator source change, foreign WIP adoption or deployment was performed.

No guest, supervisor, server, endpoint or browser was started. Installer UI and
terms remain uninspected, installation unexecuted, first player consequence and
natural guest Quit unproven. There is no demonstrated emulator/API blocker to
fix and no runtime receipt. No gameplay or API pass is claimed. No workers or
boxes; box ID/state/expiry/stop receipt are null.

Evidence: `scratch/runs/bermuda-installer-gameplay-10244-20261220/` contains
in-place verification, the refused admission, prepared helpers and relevant
uncommitted binary diff. `result.json` is written last after publication,
Telegram report and release. This task stops on the capacity prerequisite.
