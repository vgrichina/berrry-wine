# Frogger original Windows demo acquisition, bounded8696 — 2026-12-18

Investigation: `scratch/runs/frogger-original-demo-8696-20261218/`.
Started December 18 UTC; original runs and repair checks occurred December 19 UTC.
Guest input and static PE inspection here serve Windows 98 emulator
compatibility only. No game/downloader was executed on the host.

The original small demo media was recovered and corroborated against a
period magazine coverdisc. Its genuine self-extractor installed all six files
in the emulator. A proved shell filesystem-snapshot defect blocked the
subsequent installed launch; its narrow repair passes the real-VFS regression.
The repaired original reaches genuine Video Setup, then its default demo
button traps on unimplemented `WritePrivateProfileStructA`. Gameplay and
performance remain **UNREADY**; both allowed original scopes are closed.

## Media provenance and closure

- [Apajalista 36372](https://apajalista.net/id?id=36372) describes
  `FROGGERD.ZIP`, approximately 3.6 MB, January 4, 1998, as the Hasbro
  one-level Frogger 3D demo with DirectX 5, D3D and Glide support. It has no
  download or digest. It does **not** authenticate the recovered wrapper or
  establish ZIP/self-extractor equivalence.
- The modern [Zone recovery page](https://zone.sat.do/frogger/downloads.asp)
  points to
  `https://zone.sat.do/hotgames/file/Demos/hunt/frogger/FROGGER.EXE`.
  HTTP 200 returned 3,808,256 bytes. This page's claim to be official was not
  accepted as publisher evidence. The standalone EXE and retail patch were
  not acquired.
- Independent period-media corroboration:
  [DiscMaster Ultimate PC 6](https://discmaster.textfiles.com/browse/44334),
  Rapide, January 1998 coverdisc,
  [Internet Archive item](https://archive.org/details/ultimate-pc-issue-06-cover-disc-cd).
  Its `Ultimate PC Issue 06 Cover Disc CD.iso/frogger/Frogger.exe` is a
  complete self-extractor. Only this individual file was fetched, using
  [DiscMaster's file endpoint](https://discmaster.textfiles.com/file/44334/Ultimate%20PC%20Issue%2006%20Cover%20Disc%20CD.iso/frogger/Frogger.exe).
  No CD image, torrent, corpus or retail game was downloaded.
- The two downloaded wrappers compare byte-for-byte equal, SHA-256
  `e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b`.
  One media copy is retained as `FROGGER.EXE` in the run; the duplicate was
  removed after comparison. This identifies the coverdisc self-extractor;
  it does not prove that Apajalista's unavailable ZIP contains the same bytes.

The archive was listed before host extraction for static inspection. All six
members were extracted and hashed, with full member-count and size closure:

| Member | Bytes | SHA-256 |
|---|---:|---|
| Frogdemo.exe | 268800 | c6a67eee7c85e6c4cc0d21dd2a24069f249e060d778a2a6060ac255ae10e96bd |
| frogger.dat | 851968 | 321cd7ed5372834dd19a3abf8013e5145422d5bb73cf727f2d28fdd05e1056a6 |
| FROGPSX.MWD | 4069376 | 22e5113e82978726233d40c9ec07ee9b23ea6760b562a1da42c330d0fc3acfdb |
| MRD3D08R.DLL | 121384 | 4044ad49d06ec6520968ebdbbff71349273ec98328678f9924abd7fdef547ad3 |
| MRD3D16R.DLL | 68608 | 4ec9f5180c2b72687f5c4a3919580f8816f85140caf672ba7aedc121ad9c7674 |
| MRGLD16R.DLL | 70144 | 2a7010c323dc3a9a1765f94b95cfe5cedfadce36a8383eb839c062f0b11dfa29 |

Expanded size is 5,450,280 bytes; one wrapper plus expansion is 9,258,536
bytes. Cumulative new package downloads were 7,616,512 bytes. Each package
is below 8 MiB, and downloads plus expanded inspection files stay below
64 MiB. Actual pre-extraction free disk was 1,878,233,088 bytes. No separate
readme or license exists among these six members. The complete coverdisc
`DISCLAIM.TXT` (988 bytes) was read: it disclaims warranty and liability;
no registration or access requirement appears there. The original guest extraction instructions and licensed-to-Sony wrapper UI
were read; no registration, acceptance or access restriction was bypassed.

Static `frogger.dat` VERSION resource identifies Hasbro Interactive Frogger,
copyright 1997, string FileVersion/ProductVersion `1.1e`, fixed file version
`1.0.0.1`. Selected strings include `Frogger vDemo`,
`Software\Hasbro Interactive\FroggerDemo`, and `FROGPSX.MWD`.
`Frogdemo.exe` has no VERSION resource and contains VideoSetup UI strings;
it must not be mistaken for an authenticated standalone installed game.
The unmodified self-extractor is the proposed guest installation entry.

## Runtime and corpus status

One 600-second queue, no extension, requires actual free disk at least
1,950,000,000 bytes and MemAvailable at least 2,621,440 KiB. Below 2.2 GB,
all three existing emulator locks must be acquired ascending/nonblocking,
with full release on contention. Runtime guard is 1.75 GB; absolute owner
floor is 1.5 GB. Foreign data and running work are preserved.

The prepared local browser driver uses `/opt/google/chrome/chrome`, normal
Auto threads, existing clocks/quality/renderer, the original wrapper alone,
and the existing native supervisor and browser-close helper. Host-extracted
inspection files are not mounted as an invented installation. Only ordinary
balanced mouse/key input is prepared. No desktop registry or public deployment
is changed. A second original is reserved solely for a proved causal repair.

The first queue admitted the baseline at 00:02:39 UTC with 2,058 MB free
disk. Normal Auto used a threaded guest and the current renderer. The original
WinZip instructions specify running Frogdemo.exe after extraction to the
default `C:\FrogDemo`. Balanced clicks acknowledged instructions, selected
Unzip without changing defaults, observed "6 file(s) unzipped successfully",
acknowledged success and closed the extractor normally.

The existing `wineShell.launchVfsExe` entry then attempted to launch the
installed `Frogdemo.exe` from the last exited installer VFS. It threw
`TypeError: this._trimTrailingDotsSpaces is not a function` in
`snapshot._resolvePath`. No installed executable started in this baseline.
The failed scope closed immediately: native exit 1, no leaks, Chrome exit 0
with drained streams and removed disk-backed profile; no stale endpoint was
contacted. Selected screenshots retain instructions, default path and the
six-file success dialog.

The second, repair-only original queued from 00:08:54 UTC with a 00:18:54
deadline and admitted at 00:12:55 with 2,036,023,296 free bytes,
5,481,848 KiB available RAM and all three existing slots. Defaults and guards
were unchanged. The six actual guest-installed files were read and hashed
while the original extractor was still running; all match the media closure
above. After normal extractor exit, the existing shell launch entry accepted
the installed `C:\FrogDemo\Frogdemo.exe` and displayed **Frogger Video Setup**.
One earlier driver command had malformed JavaScript path escaping and returned
false without starting a guest; correcting that command in the same live
scope produced the accepted launch.

The displayed defaults selected a 3Dfx/Glide renderer, 640×480, with
"Only show valid renderers" checked. No guest config file or renderer setting
was edited. Clicking the original bottom demo button at (360,513) immediately
reached the built-in fatal diagnostic **UNIMPLEMENTED API:
WritePrivateProfileStructA** at `EIP=0x004071ee`, return address
`0x0040720e`, `ESP=0x074ff4d4`. The logged five arguments were
`0x00433c10`, `0x00433c18`, `0x074ff4fc`, size `4`,
`0x0043395c`; the observed first buffer DWORD was `1`. Pointee strings and
write contents beyond that DWORD were not decoded. This is the next proved
blocker, not a graphics or input diagnosis. No game menu, level, player hops,
visible gameplay consequence, normal game exit, snapshot, replay, CPU timing
or FPS is claimed. No second repair or third original was attempted.

The failed repair scope closed immediately at 00:15:14: native exit 1/no leaks,
Chrome exit 0 with drained streams/ACK, no signals and profile removed.
Both failed/closed scopes were never contacted again. No Frogger candidate/app registration was found
in the existing corpus; no unrelated candidate is used for evidence.
`scratch/perf-suite/frogger-original-demo-8696/frogger_1997_demo/recipe.json`
is preparation only; the tracked recipe note explicitly records UNREADY.

Main was pulled first and project build/workflow/CLI/lifecycle/perf guidance
and existing notes were checked. No pre-existing Frogger note or exact
`newgame` document/skill was found in the repository or searched local skill
locations. No Tropico acquisition or repeat catalogue audit occurred.

## Causal shell repair and validation

`lib/browser-shell.js` snapshots `_resolvePath` but previously omitted its
stateless `_trimTrailingDotsSpaces` dependency. Preserve that helper alongside
the resolver, retaining no live VFS or guest memory. The new
`test/test-browser-vfs-snapshot-path.js` uses the real VirtualFS through public
shell unregister/launch operations; baseline FAIL reproduces the exact
TypeError, repaired PASS covers absolute, relative, drive/root-relative, case,
dot-segment, trailing-dot/space, missing-file and adopted-snapshot paths.
The test is discovered in the unit tier. Mounted-DLL, launch-cleanup and
launch-failure controls pass. The older `test-shell-execute-launch.js` fails
on both pinned unmodified baseline and repair because its unrelated
process_spawn mock lacks `_processDirectory`; that failure is not repaired
or counted as passing.

An ordinary shared-tree full build failed before compile on a foreign
`lib/guest-thread-host.js:host-file` callback-review anchor. The established
Git-pinned source-view method validates current published main plus the owned
shell/test/lifetime-review changes while preserving foreign WIP. The full
build passed under `/tmp/wine-build.lock` on published main
`6f2c8de1fdc85d40cbed6dac5620d8d28d5ef60c` plus the owned shell, test
and hash-anchored lifetime-review files (Node 24.18.1).
Baseline served shell SHA matches the pinned base. Both original modules are
byte-identical SHA-256
`ae063e77204329fc88d4fd19ec1e4959b6efbf10f0b81878ae044c0cf170dd07`;
this JavaScript repair has no WAT binary diff. Source reads, build status,
public FAIL/PASS, selected screenshots, API fatal stack and terminal native
receipts are retained. The repair-only original confirms the shell handoff
passes before reaching the next API blocker.

## Recovery

Fetch the individual period-media endpoint above with an 8 MiB size cap;
verify the complete wrapper SHA-256 before use. `7z l -slt FROGGER.EXE`
must show exactly the six members above and the same expanded total. Use
`sha256sum` on every member after a fresh bounded static extraction.
The run retains response headers, period directory/media listings,
`wrapper-comparison.json`, `members-before-extract.txt`, `preextract.json`,
`extraction.log`, `member-closure.json`, `version.json` and the disclaimer.
Media remains ignored/private; no public redistribution is authorized.
