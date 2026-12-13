# NetHack: authentic save and fresh restore, 5424

Two sequential fresh browser scopes prove an ordinary NetHack 3.4.3 save and
restore on published Git `6214c95628a318eabfde85c06afe2046746d1b69`.
The freshly compiled canonical module is
`79db3f7375f5feb719563ef51dbf98061773fabcd5ac5263756371d4e95eeeb9`.
This is Windows 98 emulator compatibility engineering: the original game's
UI and files establish emulated file/dialog/lifecycle durability.

The supplied `Guidebook.txt`, SHA-256
`262a2dd5ebe59d9925d7857328cdffb1f99f52ae28c4ec01b3dfbe73a90c9dcd`,
lines 764–765 documents capital **S** to save and suspend, with automatic
restoration on the next play. This was read before input. The actual visible
**Really save? [yn] (n)** prompt was captured and reviewed before answering
`y`. Inventory uses documented `i`, Escape closes it, and the original
`defaults.nh` keeps `number_pad:2`.

Each scope began at ordinary `/index.html?candidates`, closed the visible
desktop Read Me, used one trusted native wheel gesture to scroll the catalog
650 pixels, and verified NetHack's icon fully visible and uncovered at
`(12,330,80,84)`. The unchanged `tools/browser-launch-ui.cjs` was called once
per scope. Every browser connection used `defaultViewport:null`; both actual
viewports were 937×773, with cross-origin isolation, the default 512 MiB
Worker/deadline-clock runtime and running AudioContext. Registration, audio,
rendering and optimizers were unchanged.

The first scope used Welcome, typed `Codex`, name OK, all-random Play and story
OK. This new character was a lawful male human Samurai, **Codex the Hatamoto**.
The original T:1 status showed St:16, Dx:14, Co:18, In:11, Wi:9, Ch:7,
Dlvl:1, $:0, HP:15(15), Pw:2(2), AC:4, Exp:1. One inventory open and Escape
recorded these visible carried items without selecting or using anything:

- `a - a +0 katana (weapon in hand)`
- `b - a +0 wakizashi (alternate weapon; not wielded)`
- `c - a +0 yumi`
- `d - 28 +0 ya (in quiver)`
- `e - an uncursed rustproof +0 splint mail (being worn)`

One physical Digit8 down/up moved north onto adjacent visible clear floor,
advancing **T:1 → T:2** with HP still 15(15). Capital S and the single ordinary
`y` confirmation completed Save. The log reports `ExitProcess` code 0 and
program exit, followed by natural host stop and observed memory release.
No Stop or further guest command was sent after natural retirement. The
Worker's late `unexpected message sliceDone` diagnostics are retained; there
was no trapped Worker, page error, cancellation or deadline termination.

After clean closure, a read-only comparison against copied pre-run VFS bytes
identified exactly these new resident files. The existing public
`lib/vfs-export.js:saveVfsToHost` facility retained their complete bytes:

| Actual guest path | Bytes | SHA-256 |
|---|---:|---|
| `c:\user-codex.nethack-saved-game` | 18,588 | `4f3292274f9a57b196f36f62faa338998879f60ebab18a2c1d15cc71935fa7d4` |
| `c:\record` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |

Each host export's size and full-file hash matches an independently computed
in-page SHA-256. Full registry metadata, including the original program's
NetHack settings, and VFS paths/attributes/times were recorded. No original
resident file changed, and no lock remained after clean Save. No save bytes,
header, name, UID, lock, configuration or lifecycle flag was edited.

The second scope was admitted only after the first native/browser/outer tool
waits, memory release, export verification and PID checks passed. It had a
fresh private profile and VFS, the same exact runtime/media/defaults, and
imported only those two verified files at their actual guest paths using
ordinary VFS create/write/close methods. Exported registry metadata was
imported unchanged. This used neither a snapshot nor guest-memory state.
The copied pre-run bytes in the second scope independently reproduce both
export hashes; its final registry exactly matches the first export.

Welcome and the ordinary name `Codex` led directly to **Restoring save file…**
and **Konnichi wa Codex, the human Samurai, welcome back to NetHack!**.
There was no Play, new random character or second story. Codex the Hatamoto
returned at **T:2**, HP:15(15), with the same full visible status, map landmarks
and five visible carried items. Direct PNG pixel comparisons find zero
differences in the selected map rectangle, complete status region and item-list
text region. Gender and alignment were recorded before save; they were not
separately queried after restore. The inventory scrollbar was not traversed.

One northward clear-floor move then advanced **T:2 → T:3**, retaining HP:15(15)
and demonstrating resumed live play. Stop followed immediately after that
bounded comparison. It acknowledged stopped state and memory release. The
game naturally consumed the imported save during restore; the second scope's
private level/lock files were exported as evidence of stopped live play, never
edited, deleted or reused. No combat, item action, second Save, retry, third
scope, performance comparison or full-playthrough claim follows.

Both scopes had fixed 720-second primary and 30-second cleanup bounds chosen
before admission; actual native durations were 109.474 and 80.760 seconds.
Admission checked more than 2,500 MiB available RAM and 1.6 billion free disk
bytes, and held one nonblocking emulator slot for this 512 MiB app. Both
Chromiums exited 0 with stdout/stderr EOF, native/actual outer/tool/lock waits
were 0, and both servers and private profiles closed. Natural first-scope
memory release and explicit second-scope Stop are distinct evidence, not
inferred from PID absence. All 394 recorded PID checks are absent; both
original outer wrapper start tokens were retained. Discovery was sampled,
some compiler descendant historical tokens were not serialized, and nested
render/audio acknowledgments are not independently qualified. The document
listener missed guest mouseups; balanced trusted keyboard records, released
physical keys and empty final input queues are retained.

All 13 original files plus manifest match the 4032 pins before and after,
including `defaults.nh`. All 160 compiler inputs and compiler/build fingerprints
match qualified Git. All 840 successful served responses match that Git,
original media or the compiled module, which the browser observed in each
scope. Optional catalog/common-library/bundle 404s did not prevent the route.
Physical foreign/frozen WIP was excluded using a run-local read-only Git view
without rewriting it. Qualified Git and final notes publication are recorded
separately. This notes-only result adds no production fix or tracked test and
needs no full build; the canonical compilation itself ran under the build lock
with Node 24. No worker, subagent, remote box, deployment, Telegram, Wine or
Windows oracle was used.

Evidence: `scratch/runs/nethack-authentic-save-restore-20261213T5424/`.
Selected captures, exact exports/profile metadata, per-scope custody receipts,
media/source/served pins, comparison rectangles, publication and artifact seal
are retained there. `result.json` is written last. Both original scopes are
closed; no further original was run.
