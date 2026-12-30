# Baldur's Gate previews

- 2026-12-12 [default-browser interactive BG1 startup timeout](baldurs-gate1-default-browser-first-movement-20261212.md): secondary Worker misses readiness; authored loading/init controls do not reproduce it. No core fix, character creation or movement acceptance; both registered wait bypasses disclosed.
- 2026-12-07 [Chapters SYSTEMMEMORY Lock and unresolved palette assertion](baldurs-gate-chapters-palette-assertion-and-gameplay-20261207T1296.md): two originals still assert; display-only candidate disproved by actual caps `0x4000`, removed with foreign WIP preserved; no gameplay or production-fix pass.
- 2026-12-07 [committed-main Chapters/BGII family verdict](baldurs-gate-tier-a-current-main-verdict-20261207T1256.md): Chapters reproduces ChVidPal1122 before creation; no gameplay/release pass. BGII is separately recorded as interrupted before gameplay.

Three distinct official previews are useful local-only Infinity Engine
fixtures. None of their payloads may be committed to this repository; their
pinned sources and extraction recipes live in `test/candidate-corpus/manifest.json`.

| Candidate | Executable | SHA-256 | Acceptance target |
|---|---|---|---|
| 1998 non-interactive demo | `BALDUR.EXE` | `0990036bae224526a535d3df9deacc306cb87add6f02b34342934ae43ce25caa` | 640x480 rendered promotional cinematic |
| Interactive demo 1.0.0 | `BGDemo.exe` | `ed7f1efd9df8d9a62c1a32f2598e8cc19e5dc601689aeebb72a3bc835db343d9` | create a character and reach selected-character Candlekeep gameplay |
| Chapters I & II 1.1.0003 | `BGMain.exe` | `af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f` | create a character and reach selected-character Candlekeep gameplay |

## Runtime findings

The Chapters build has two startup gates absent from the other packages:

- It calls `GetSystemDefaultLangID`, then
  `GetLocaleInfoA(LOCALE_SYSTEM_DEFAULT, LOCALE_SENGCOUNTRY, ...)`, and rejects
  any result other than `United States` or `Canada`. Returning the old generic
  locale placeholder therefore produced its genuine **Wrong Version** dialog.
  `LOCALE_SENGCOUNTRY` now follows Win32's size-query and insufficient-buffer
  contracts and returns `United States` in both ANSI and UTF-16 forms.
- It imports WinSock 1.1 through `WS2_32.dll` by ordinal. Ordinals 115 and 116
  are `WSAStartup` and `WSACleanup`; the loader previously exposed that ordinal
  table only for `WSOCK32.dll`. Treating both basenames as aliases clears the
  `<ord>` dispatch failure and reaches the real `JigSawedME` Infinity window.

Both playable builds use a borderless 640x480 DirectDraw window positioned at
`0,-23`. Their cinematics accept Escape/Space through the ordinary renderer
keyboard path. The interactive demo's main menu changes from `SINGLE PLAYER /
MOVIES / QUIT` to `NEW GAME / LOAD GAME / BACK` after a click at `(320,265)`;
the Chapters preview exposes the same interaction under its "Baldur's Gate
Abridged Chapters I & II" artwork.

Starting New Game in these old builds performs a large synchronous first load
of `Gui.bif`, `Creature.bif`, `CHAAnim.bif`, and the script resources. The
decoder thread also suspends itself while idle; self-suspension now yields to
the scheduler and resumes only after another thread calls `ResumeThread`.

Two Infinity Engine request handlers set a state-transition flag and then wait
for the outer game loop to clear it. A cooperative guest cannot run that outer
loop until the handler returns, so each preview has two verified executable
patches that jump over only those waits: one for New Game / Character
Generation and one for Accept / area entry. The outer loop then performs the
requested transition normally. The patches are executable-hash-specific in
practice and byte-verified before application; a different build is rejected.

The local acceptance walks Gender, portrait, Race, Class, Alignment,
Abilities, Skills, Appearance, Sound, and Name; accepts the character; dismisses
the Prologue panel; and captures Candlekeep. Its in-world assertion requires a
detailed 640x480 frame plus the selected character's green circle in the play
area, so a cinematic, main menu, or Character Generation panel cannot pass.

## Reproduction

Fetch all three candidate IDs, then run:

```sh
node test/test-baldurs-gate-demos.js
```

The test compiles one source snapshot, pins each executable hash, rejects
runtime failure markers, checks detailed 640x480 output, and requires both
playable builds to reach the in-world scene after injected keyboard and mouse
input. Screenshots are written under
`build/local-candidate-smoke/baldurs-gate-demos/`.

- 2026-12-08 [2144 current-published Candlekeep service-window readiness](../perf/baldurs-gate-service-gameplay-performance-window-20261208T2144.md): newly earned12980..12987=8412 actual guestms/DD1; full512/5×4442/19 beforeSTEP and independent original seed/endpoints/+40 statePNG exact, physicalUP/nativequeues/normalQuit. Preparation accepted; faithful capture placement PENDING, CPU/FPS null. Historical2088 +40 and BG0416 rejected allparts remain literal.

## Owner1087: classic inventory corpus lead, 2026-12-30

The [linked Victor post](https://x.com/Victor_CB9/status/2137910532455768322) shows the classic BG1 inventory interface, including the familiar Imoen/Xzar/Montaron party portraits. This is a visual family identification from the post's still thumbnail; its exact executable, expansion or visual mod cannot be established from that frame. Official X oEmbed metadata confirms the author,29-Dec post and interface caption. No video/audio or new game archive was fetched.

This maps to existing corpus entries, rather than a new title:

| Registered entry | Current local presence | Registered bytes | Executable identity |
|---|---:|---:|---|
| `baldurs_gate_interactive_demo` |304/304,0 missing|520,592,465|`BGDemo.exe`, SHA `ed7f1efd…343d9`, matches the pinned interactive build above|
| `baldurs_gate_chapters_1_2_demo` |55/55,0 missing|653,010,356|`BGMain.exe`, SHA `af46f2df…3c10f`, matches the pinned Chapters build above|
| `baldurs_gate_noninteractive_demo` |8/8,0 missing|52,381,414|`Baldur.exe`, SHA `0990036b…caa`, matches the pinned promotional build above|

These counts come directly from the current `lib/apps.js` executable/file declarations and filesystem metadata. Only the executable hashes were freshly checked; this is not a new whole-payload hash audit, launch, gameplay result, inventory-screen reproduction or perf-corpus qualification. The existing remote source404 remains historical; it does not describe the currently present registered local set. Existing patches, failed attempts and qualification limits remain unchanged. No BG2/offloaded-title scope was reopened.

Evidence: `scratch/runs/P4-owner1087-x-corpus-lead-20261230/` (`local-corpus-inventory.json`, official oEmbed response, thumbnail and receipt). Telegram1087 was acknowledged as7953/delivered; the substantive identification and existing-entry result was sent as7954. No duplicate game entry or download was needed.
