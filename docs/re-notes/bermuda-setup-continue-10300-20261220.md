# Bermuda ordinary installer continuation — 2026-12-20

Worker BERMUDA-10300 started at 04:09:35 UTC, bounded to 04:49:35 UTC.
Guest binary, API and input inspection serves Windows 98 emulator compatibility
only. No Wine, real-user capture, guest patch, manual guest disassembly, worker,
box, browser, deployment or CPU-setting change is authorized by this route.

The [10280 handoff](bermuda-enumtaskwindows-10280-20261220.md) published USER.225
and GDI.480. Its actual original installer reached batch 73 and failed before
the GDI.480 repair; its repaired original after-run was refused before launch.
This worker must establish a new actual original after-run rather than infer
progress from authored API tests.

At 04:10:34 UTC fresh verification **in place** passed all 264 regular files
and 21 directories against the original ZIP catalog and recovery manifest:
safe member paths/types, file lengths, CRC32s and SHA-256s, with no extra member.
Standard `unzip -t` passed. The retained ZIP is 13,706,765 bytes with SHA-256
`13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`.
There was no download, re-extraction, duplicate staging or original-media write.
Original media and all recovery maps/helpers remain at their historical paths.

Initial actual free disk at 04:09:50 was 1,544,790,016 bytes, above the
unchanged 1,537,133,228-byte startup requirement; available RAM was 5,009 MiB.
That initial observation is not launch admission. The controller preserves
the 1,504,194,304-byte runtime disk guard, original full-tree installation and
output budget, 2,621,440-KiB RAM requirement, all three weighted emulator slots,
finite native supervision and cleanup deadlines. It uses original INSTALL.EXE
at `c:\joydemos\bermuda\install.exe`, full VFS, writable guest-output overlay,
memory child transport, current canonical module/JS and default clocks/settings.
No registry, settings, save or extracted payload is seeded. The short Win16
trace window is batches 70–89 rather than an unbounded whole-run API trace.

DARE10288 retained source/build/module/runtime priority during preparation.
No production edit or guest launch precedes its explicit passing module/file
handoff. This worker holds no build lock while waiting and does not freeze
the module or overlapping sources.

## Fresh admission outcome

DARE10288 explicitly released all source, shared Git/build/module/JS and runtime
ownership at 04:21:34 UTC after publishing `b0b7b525f`. This worker accepted
that handoff before attempting the installer. The current canonical module was
2,940,237 bytes, SHA-256
`e53e929ce5e7d10560478e9ce17a6810dc4c67ef523272dd023fb70a305bea6a`;
all 163 compiler inputs matched. Current host/library/runner/control/supervisor
JS hashes were recorded. No source view, custom build or module copy was used.
The upstream full Node24 build and thirteen focused passes are handoff evidence,
not an original Bermuda after-run or this worker's own build/test claim.

The one fresh actual admission at **04:22:33.516 UTC** refused launch:
**1,535,197,184 bytes available**, **1,537,133,228 required**, a shortfall of
**1,936,044 bytes**. RAM passed: 5,016,908 KiB versus 2,621,440 KiB required.
The full unchanged budget is 19,468,288 bytes installed-tree allocation,
8,388,608 bytes logs, 2,097,152 bytes captures/metadata and 2,984,876 bytes
atomic-file transient space, above the 1,504,194,304-byte runtime guard.

No supervisor, emulator, guest child, server, endpoint or writable guest overlay
was created. All three emulator locks were released when admission exited.
There was no capacity poll or retry, threshold waiver, reserve change, tmpfs,
cleanup, game/source change or direct payload bypass. Initial capacity was
sufficient during independent preparation; that observation did not substitute
for fresh post-handoff admission.

Consequently GDI.480 still has no original Bermuda after-run. No new API/ISA
failure, installer terms, default installation, player/world consequence or
natural guest Quit was observed. There is no demonstrated new emulator blocker
to repair. This is a capacity prerequisite, not a game/API regression or pass.
The concrete prerequisite remains at least 1,537,133,228 bytes actual free at
a newly authorized admission with original media and protected evidence intact.

Evidence: `scratch/runs/bermuda-setup-continue-10300-20261220/` retains the
in-place verification, passing handoff, refused admission, prepared helpers,
current JS fingerprints, initial/final Git and relevant binary diffs. The
maintained controller helpers passed syntax checks only. No code change means
no new full build or regression test was run. All foreign WIP, manifests,
holds, donors, UT proofs, archives, maps, helpers and private generations,
including 10264/10296 recovery and VBRUN100, remain untouched. No box exists:
ID, state, expiry and stop receipt are null. Documentation publication,
brief Telegram, release and `result.json` LAST close this worker; no continuation.
