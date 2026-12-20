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
