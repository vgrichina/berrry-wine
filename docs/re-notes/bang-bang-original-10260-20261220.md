# Bang! Bang! original Windows shareware, 2026-12-20

Investigation: `scratch/runs/bang-bang-original-10260-20261220/`. Guest
binary/API/input inspection is solely Windows 98 emulator compatibility work;
no Wine reference, guest patch, or real-user input capture is used.

## Original package and recovery

The existing local title search found no Bang! Bang! executable. The selected
package is the individual `BANGBANG.ZIP` on the period New Frontiers Shareware
Explorer Series, MS-DOS Collection Volume 4 mirror:

<https://www.infania.net/misc1/shareware/Shareware%20Explorer%20Series%20-%20MS-DOS%20Collection%20(New%20Frontiers)%20(Volume%204)/A013/BANGBANG.ZIP>

Its directory lists the archive dated 1990-10-20. Independent attribution:
[Internet Archive](https://archive.org/details/win3_BANGBANG) identifies David
B. Lutton II, 1990, Windows 3.x; [the title-specific RGB page](https://www.classicdosgames.com/game/Bang!_Bang!.html)
identifies v1.00 as fully playable shareware developed and published by him.
Those descriptions do not establish emulator playability.

The selected complete ZIP is 33,307 bytes, SHA-256
`3f2fad9951905735591ba85874897ef0479d961e03f654d85a14c17e657581e2`.
Its two safe regular members total 89,810 bytes. Both decompressed sizes and
CRCs were checked, as were MZ/NE and Windows Help signatures, unique member
names, archive termination and member count. No installer, README, companion
runtime, or additional assets occur in this package.

| Member | Bytes | CRC32 | SHA-256 |
| --- | ---: | --- | --- |
| BANGBANG.EXE | 73,216 | f4e09f6a | bf72dfcb55be20a62ad359fbb2731c623cc47ca09d9d4068d215bfb1239b6e82 |
| BANGBANG.HLP | 16,594 | 1fd488be | 7c9b164e93129df8ee8eaab4a0cfab36358d4bc1f75b041da93c8f723ac61d7a |

The IA 33,883-byte ZIP has SHA-256
`301779693413cf8ca6d4c52c19fa5debb5fc48f663ed5e5feeabaafeb17a1ba9`;
its EXE/HLP CRC32 and sizes match and it adds FILE_ID.DIZ. The RGB ZIP is
35,495 bytes, SHA-256
`4ab656855853ec53cbff43d865596c370e80a0155709496d765e3f5125e34abb`;
its original Implode-compressed EXE/HLP also have those CRC32 and sizes.
Only the selected period-mirror package is needed for recovery.

`research.cjs` in the run folder downloads and verifies the small selected
archive in RAM. Its default mode does not write game media. `--save` is the
explicit acquisition/extraction action, requiring the agreed timing and fresh
headroom. `--terms --hc30` reads the executable's ordinary shareware notice
and original help documentation without executing guest code or help macros.
Historical contact details are omitted from the resulting documentation text.

## Actual instructions and terms

The executable's shareware dialog permits copying and distribution provided
the program is unchanged, and requests a $10 donation from users keeping it.
No registration, trial reset, modification, or rebuilt executable was used.

The HLP is HC30. The current offline `lib/hlp-parser.js` reports success but
zero topics for this file. The run's narrow documentation reader follows
[HelpDeco's documented HC30 phrase and TOPICLINK format](https://github.com/joncampbell123/helpdeco/blob/master/doc/html/Windows%20Help%20File%20Format.htm),
checking each decoded record length. This is document reading, not a new
runtime observer or a claim that the emulator's WinHelp viewer fails.

The actual help says to choose Game / New, then Aim!, enter angle and velocity,
and press Fire!. Angles range from 5 to 95 degrees; the flags and bottom panel
show wind direction and speed. Defaults are medium hit accuracy, wind enabled,
divots enabled, and two-player turns. A ground strike can erode terrain except
immediately around a cannon. A shot leaving a side or climbing too high is
lost, so a turn change alone does not establish a world consequence. File /
Exit is the ordinary guest exit. No installer is required by the package.

## Executed route and honest stop

CASTLE10252 explicitly released its passing full Node 24 build, canonical
module and runtime at 02:57:52 UTC and agreed to the tiny acquisition timing.
Source/test and Git publication remained its property. The module used was
SHA-256 `2732c00994c993134a9d9b1f69299061b0d17bec240b0f1ce33e851595d3e5fa`.
All 163 compiler-input hashes matched the current source before launch. The
run retains its actual Git ID, input hashes, current JS fingerprints and
relevant uncommitted binary diff; no module or source-tree copy was made.

The original ZIP and complete extracted pair were acquired after that timing
agreement. They remain under this run's `BANGBANG.ZIP` and `original/`.
The acquisition checked 1,504,657,408 free bytes against its fixed
1,504,456,448-byte requirement. The runtime used a 1,500,000,000-byte disk
monitor, a 2 MiB bounded-output budget and a separate 4 MiB start margin;
no global settings, inherited guard or foreign files were changed.

`game1` used Node v24.18.1, the current canonical module and JS, a fresh
native-supervise scope, weighted slot 2, port 20260 and the ordinary 640×480
CLI viewport. The saved route was:

1. Step 100: original title and terrain render (`start.png`).
2. Click Game at (121,41), step 10, choose New at (135,62), step 80:
   new wind 43 km/h and battlefield (`before-shot.png`).
3. Click Aim! at (163,41), step 10: GREEN Cannon Fire Control, angle
   45.00 and velocity 180.00 (`aim-dialog.png`).
4. Click the angle increment at (145,91), step 10, reaching batch 210.
5. A task-owned read-only eval incorrectly assumed `renderer.windows` was an
   array. It is a Map. The eval failed before the proposed Fire input.

The control helper immediately marked the scope UNKNOWN and the maintained
supervisor closed it. Later helper invocations refused locally without
contacting the stale endpoint. There was no Fire input and no natural guest
Exit. Native exit 0 is teardown only: the receipt explicitly attributes
termination to the control failure, with `leaked:false`. The sampled disk
minimum was 1,503,506,432 bytes, above the owner's 1.5 GB floor.

The authorized separate fresh `game2` then failed its start prerequisite
before creating any process, scope directory, server or endpoint:
1,503,379,456 bytes free < the unchanged 1,504,194,304-byte start requirement,
a deficit of 814,848 bytes. RAM was sufficient (5,391,073,280 bytes available).
No capacity poll, cleanup, guard reduction or admission retry followed.

No Bang! Bang! API/ISA failure, shot/terrain/score consequence or natural guest
Quit has been established. No production code, test, app registration or
manifest was changed, and there is no emulator fix to claim or publish.

## Recovery prerequisite

Retain the complete original package, selected captures, native receipt and
control log. A future authorized task needs independently restored free disk
of at least 1,504,194,304 bytes with the same bounded-output budget, the then
current passing canonical module/JS and a fresh port/supervised scope. Do not
contact game1's closed endpoint or rerun this task's refused admission.
Use the maintained snapshot command for state; any output filtering should
occur on its returned JSON, outside the guest. The ordinary shot and File /
Exit still need to be executed and verified. Any subsequently demonstrated
API/ISA blocker requires its own public NE RED/GREEN regression, focused
neighbors and full locked build before code publication.
