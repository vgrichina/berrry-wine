# Original WinSoko: period package investigation, 2026-12-20

Run evidence: `scratch/runs/winsoko-original-10312-20261220/`.
Guest binary, API and input inspection serves only Windows 98 emulator
compatibility. No Wine reference, guest patch or authored configuration is used.

## Source and complete media

No local WinSoko package, app registration or title note was found before
acquisition. Two distinct programs use this name. The 1992 PHADE Software
README restricts organizational use without prior written consent; that
package was neither downloaded nor executed. The investigation selected
Robert Vasicek's Windows release instead.

The [author's live page](https://mtg.sk/rva/) identifies WinSoko and permits
free copying and use. Its offered 2.22.1 release is dated August 2003, so it
was not acquired for this 1990s task. A
[preserved Alaplap February 1999 CD listing](https://discmaster.textfiles.com/browse/43774/alaplap_1999-02.iso/jatekvar/winsoko/winsoko.zip)
contains the original `WinSokoSetup.exe`, dated 1998-11-24. The installer's
ordinary strings identify WinSoko 2.0, Sokoban for Windows, and copyright
1998 R. Vasicek. This is attribution from the package and period mirror,
not an independently published checksum.

The complete original `winsoko.zip` is 274,904 bytes, SHA-256
`a03346f7a875e4382326b98e3cc57995a3e6fce60621f639c4e371413c32adf7`.
Its sole member, `WinSokoSetup.exe`, is 299,833 bytes, CRC32 `f147aaff`,
SHA-256 `0e5ad354f63e1fe608aec3fcb23d7c1c50e4acf4ba1cb11b48e53acefc014992`.
The full ZIP directory, regular member type, safe path, exact expansion,
member CRC and whole archive hash were checked before writing assets.
Independent `unzip -t` passed. `media-admission.json` records actual free
space and the finite media, installer-output and evidence allowance.

7-Zip and innoextract do not recognize this old installer as an extractable
archive. Neither tool executed it. The original bootstrap must run normally;
its child payload is not a substitute launch target. The outer ZIP contains
no separate README or licence. The author's blanket permission supports
inspection, while any terms presented by the original installer still need
review before accepting them. Public PE import/version metadata was read;
there was no disassembly. There is no VS_VERSION_INFO resource.

## Recovery

Download only
`https://discmaster.textfiles.com/file/43774/alaplap_1999-02.iso/jatekvar/winsoko/winsoko.zip`.
Verify the complete archive and member hashes above. Extract its single
regular member and retain the whole package. `acquire.cjs` in the run folder
records the bounded, exact-size procedure; it uses exclusive writes and
must not be rerun over the retained originals. The disc image is not needed.
Use the genuine installer with default ordinary UI and all packaged assets.

## Runtime investigation

Preparation checked canonical module
`e53e929ce5e7d10560478e9ce17a6810dc4c67ef523272dd023fb70a305bea6a`
against all 163 current compiler input hashes. At 04:47:59 UTC DARE-10304
explicitly released the current shared module/current JavaScript for this
run, reporting its full Node 24 build and 20 focused checks passing. That
handoff named canonical module
`9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`
and slots 2/3; DARE retained slot 1 and its source files. These are DARE's
validation results, not a WinSoko runtime result or this worker's build.

Task-local `launch.cjs` and `ctl.cjs` use Node 24, the maintained native
supervisor, fresh control ports, finite output/deadline guards and weighted
emulator slots. They retain source diffs and compiler/runtime hashes without
copying a module or source tree. The one post-handoff launch attempt refused
its disk/RAM prerequisite before creating a runtime scope or starting any
supervisor or guest. Its original admission sample was not persisted; the
error alone does not distinguish disk from RAM at that instant. A distinct
04:49:22 UTC post-refusal observation recorded 1,508,302,848 available bytes
against the unchanged 1,514,680,064-byte requirement (6,377,216 bytes short),
and 5,087,896 KiB available RAM against a 2,621,440 KiB requirement.
`launch-refused.json` labels this later observation explicitly.

There was no retry, capacity polling, cleanup or smaller output allowance.
No emulator process, endpoint, overlay or slot lock was created. No WinSoko
API/ISA blocker, box movement, goal consequence or natural guest Quit was
observed, and no emulator fix was made. Runtime ownership was released.

A future separately authorized run needs independently available capacity
meeting that unchanged admission requirement at launch, a fresh passing
canonical module/current-JavaScript handoff and free weighted slots. Recheck
compiler/runtime provenance, use fresh supervised control ports, launch the
original bootstrap, read its actual terms/instructions and follow its normal
defaults. Retained helpers are preparation, not proof that this installer
works. Preserve the complete original archive and all shared foreign work.

## 2026-12-20 compact installer investigation (10344)

Evidence: `scratch/runs/winsoko-compact-install-10344-20261220/`.
This investigation supersedes the earlier private disk threshold for its own
bounded recipe only; the owner hard floor remains 1,500,000,000 bytes.
Both retained originals were rehashed in place and `unzip -t` passed. No
download, extraction, media copy, payload bypass or guest configuration was used.
Canonical module `9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`
matched all 163 source inputs. STATE10340 released its separate resource work
before admission. The maintained `--child-transport=memory` preserves genuine
child file/registry handback without exporting a host VFS tree.

The first admitted scope failed before guest execution because its task-local
TMPDIR made the Unix socket path too long. It closed without leaks. A fresh
supervised scope with a short disk-backed `/tmp` path reached the original
"This will install Sokoban for Windows. Do you wish to continue?" confirmation.
After ordinary Yes, the bootstrap expanded `C:\WINDOWS\TEMP\INS1.tmp` to
309,760 logical bytes, with 524,288 bytes of VFS backing capacity. Baseline
resident VFS size was 2,812,314 bytes. These are bootstrap observations, not
the complete installation's expansion or peak RAM requirement.

CreateProcess then failed because the ordinary child launch used
ShellExecute's filename heuristic: it treated the `/SE` argument and the
later source `.exe` path as part of the temporary child's image name. The
installer displayed "Unable to execute file in the temporary directory.
Setup aborted." Its subsequent guest Exit code 0 is an aborted bootstrap,
not successful installation or natural game Quit. The controller's step
request lost its connection during that exit and marked the scope UNKNOWN;
the supervisor received TERM and closed without leaks. Its native result
therefore must not be reported as a clean native exit.

The CLI and browser ordinary CreateProcess callbacks now select the existing
WinExec/CreateProcess command-line parser, which separates the image from its
arguments and supports explicit temporary suffixes. ShellExecute's separate
lpFile behavior is unchanged. Generated production-callback regressions
reproduced the error before the change and passed afterwards. Browser test
fixtures also use the current process directory, primary-thread map and real
process-reference methods. Neighbor checks passed for 15 child completion
cases and streamed IPC byte/metadata/integrity handling. The full locked
Node 24 build passed with `WINE_SKIP_COMBINED_WAT=1`; the canonical module
remained byte-identical. An earlier build correctly stopped at the required
host callback review gate before that review was added.

The post-fix recipe bounded new disk output to 3 MiB plus 1 MiB shared slack,
using measured prior logs/provenance, compact controls and a selected capture
allowance. It enabled no disk VFS transport, overlay or payload export.
Its single admission check at 05:26:47 UTC found 1,503,875,072 free bytes
against 1,504,194,304 required, so no post-fix runtime scope was created.
There was no retry, capacity polling, cleanup campaign or threshold waiver.
The full build's sampled disk minimum was 1,504,059,392 bytes. The two actual
runtime scopes' minima are in their supervisor receipts; no continuous-space
claim is made. Full installer terms/defaults, installed gameplay, attributable
box/goal change and natural game Quit remain unverified. A future authorized
run must start with the original bootstrap and independently safe capacity.
