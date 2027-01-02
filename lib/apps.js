// The app registry: what each launchable app is made of — its exe, the DLLs
// it needs beside it, and the data files that have to exist in the VFS before
// it starts (help files, card decks, level data, sound banks).
//
// This lived inside index.html, which meant it was browser-only knowledge: an
// app could be listed with the wrong asset set and nothing headless would
// notice, and test/run.js had no way to say "run what the desktop runs". Both
// hosts read it from here now. Paths are repo-relative and use the top-level
// `binaries` symlink, so they resolve the same from the page and from Node.
//
// An entry may also carry `ansiCodePage: <cp>` — the process ANSI code
// page the app runs under, applied by both hosts before the PE loads
// (test/run.js --codepage overrides it). Win98's ANSI page is a system
// setting, not a per-app one, but the registry is where a launch
// configuration lives: a program written for a Traditional-Chinese
// system passes Big5 bytes to every A surface, and under the CP1252
// default each byte becomes its own wrong character. Only pages with
// conversion tables in the WAT (today CP950) change conversion
// behavior; the rest move metadata (GetACP, IsDBCSLeadByte) only.
//
// An entry may also carry `launchPrefs: ({ screenW, screenH }) => [poke, ...]`
// — the app's own stored settings, pre-set from the size of the screen it is
// about to run on, before it reads them. Each poke is
// `{ key, addr, expected, replacement, label }` and is skipped (with a warning)
// unless `expected` is really there, so it cannot corrupt a differently-built
// binary of the same name. Both hosts apply it right after load_pe; see
// LAUNCH_PREFS in lib/app-profiles.js, which holds the same thing keyed by exe
// name for apps launched by bare `--exe=` with no entry here — RollerCoaster
// Tycoon's resolution byte lives there.
//
// Presentation options an entry may carry, all of them phone-shaped screens
// only (single-app mode):
//   relativeMouse — true: always relative motion / Pointer Lock; false: always
//                   absolute. Absent: decided at runtime from the guest
//                   (a SetCursorPos recentring loop, or a DirectInput mouse
//                   acquired DISCL_EXCLUSIVE; docs/mouse-model-audit.md).
//                   Cursor hiding/clipping is independent.
//   hideHostCursor — hide the browser pointer during exclusive presentation
//                   for a game that paints its own absolute-position cursor.
//   mobileTouch   — 'direct' keeps touch at absolute screen coordinates;
//                   'trackpad' makes a drag send relative motion and a tap
//                   click the guest's virtual cursor. The default 'auto'
//                   follows the live relative-mouse heuristic/latch.
//   touchControls — on-screen buttons/pad/swipe field (lib/touch-controls.js).
//   mobileCrop    — which part of the window 'zoom' (fill) mode fills with.
//                   Its optional fitFocusLandscape focuses a measured board
//                   in landscape Fit; portrait Fit still keeps the full window.
//   mobileZoom    — `{ portrait, landscape }`: how many phone pixels one guest
//                   pixel is worth, PER ORIENTATION (a missing key is 1:1).
//                   The guest desktop is the stage divided by the factor on
//                   BOTH axes, and the single-app fit scales it back out, so
//                   the picture is magnified by exactly that factor with no
//                   gutters and no crop. For an app that draws at a fixed pixel
//                   scale, where a bigger desktop means more playfield rather
//                   than a bigger picture. The two orientations are separate
//                   because how big a fixed sprite READS is its size against
//                   the screen it is on, and a phone's two screens are very
//                   different shapes. See Win98Renderer.singleAppBackingSize.
//   singleAppArgs — command-line override for phone/single-app launches only.
//   singleAppMaximize — `false`: never auto-maximize this app on the phone,
//                   even though it has a maximize box, because "maximize"
//                   picks one of its own fixed layouts sized for a landscape
//                   monitor (Snood's Small/Medium/Big/Huge) instead of laying
//                   out to the client rect. It is left at its own size and
//                   zoomed like any fixed window.
//   singleAppMinDesktop — `{ w, h }`: the smallest desktop this app may be
//                   started on, met by scaling both axes together. The phone
//                   desktop can be 400 wide or 300 tall; an app that sizes a
//                   back buffer from SM_CXSCREEN/SM_CYSCREEN once, at startup,
//                   keeps that buffer when its window later grows the desktop.
//                   See Win98Renderer._singleAppMinDesktopApplied.
//   keepAspect    — maximizing this app means "the largest rect that fits at
//                   its own aspect ratio", not "the whole canvas", because it
//                   stretches its artwork to the client rect per axis instead
//                   of showing more of it. The single-app fit then letterboxes
//                   what is left. See Win98Renderer._singleAppMaximizeRect.
//   mdiCrop       — an MDI app: on the phone, maximize its frame to the whole
//                   desktop and its active document window inside it, then
//                   present only the frame's menu bar and MDICLIENT (plus any
//                   floating palettes, dialogs and menus). The frame caption,
//                   borders and status bar are not shown. See
//                   Win98Renderer._mdiCropRect.
//   exclusiveCrop — temporary native sub-frame inside an exclusive surface;
//                   applied only while sourceW/sourceH match the live backing.
//   bootUntil     — 'picture' keeps the launch window and hourglass up until
//                   the game has drawn something, not just opened its window
//   threads       — `false` keeps this app on the cooperative scheduler even
//                   though the page runs guest threads in Workers by default
//                   (index.html WINE_THREADS, host.js _maybeStartGuestWorker).
//                   Set only for an app measured to break or slow down there.
//   perf.logicalFrame — optional app-specific logical frame/game-step counter.
//                   `{ label, address, verifier }`: the decoder marks the
//                   block at `address` and the HUD shows GAME/s beside generic
//                   PRESENT/s. `verifier` is counted only with ?perf-verify
//                   (a debug hit counter: slows the whole session). Only
//                   set this after RE has proven the boundary for this binary.
//                   Addresses are linear VAs; a Win16 app gives `{ seg, off }`
//                   (an NE segment of its own module), resolved after load
//                   through the loader's segment table (run.js --trace-win16
//                   prints the map that turns a traced address into one).
//   inputHooks     — declarative corrections for a measured browser-input
//                   mismatch. `pointerSnap` maps named-window hit rectangles
//                   in native window coordinates to stable delivery points;
//                   lib/renderer-input.js interprets the data without knowing
//                   which app supplied it.

(function () {
  const DESKTOP_APPS = [
      ['screensavers', 'Screen Savers', '\u{1F4FA}'],
      ['notepad',     'Notepad',     '\u{1F4DD}'],
      ['calc',        'Calculator',  '\u{1F9EE}'],
      ['mspaint98',   'Paint',       '\u{1F3A8}'],
      ['wordpad',     'WordPad',        '\u{1F4C4}'],
      ['regedit',     'RegEdit',        '\u{1F9E9}'],
      ['taskman',     'Task Manager',   '\u{1F4CA}'],
      ['sndrec32_98', 'Sound Recorder', '\u{1F399}'],
      ['freecell',    'FreeCell',    '\u{1F0CF}'],
      ['sol',         'Solitaire',   '\u{2660}'],
      ['cruel',       'Cruel',       '\u{1F0A1}'],
      ['golf',        'Golf',        '\u{26F3}'],
      ['pegged',      'Pegged',      '\u{1F3AF}'],
      ['snake',       'Rattler',     '\u{1F40D}'],
      // Rodent's Revenge ships in two playable builds here. Keep the 16-bit
      // WEP2 original as the desktop edition; the separately selectable VB6
      // remake is registered below as rodent2000 with its bundled level files.
      ['wep16_rodent', "Rodent's Revenge", '\u{1F42D}'],
      ['wep16_jezzball', 'JezzBall', '\u{1F534}'],
      ['taipei',      'Taipei',      '\u{1F004}'],
      ['tictac',      'TicTactics',  '\u{274C}'],
      ['reversi',     'Reversi',     '\u{26AB}'],
      ['winmine_wep', 'Minesweeper', '\u{1F4A3}'],
      ['ski32',       'SkiFree',     '\u{26F7}'],
      ['pinball',     'Pinball',     '\u{1F3D0}'],
      ['spider',      'Spider',      '\u{1F578}'],
      ['marbles',     'Marbles',     '\u{1F535}'],
      ['bricks',      'Bricks',      '\u{1F9F1}'],
      ['empipe',      'EmPipe',      '\u{1F6E0}'],
      ['funtris',     'Funtris',     '\u{1F9E9}'],
      ['peaks',       'Peaks',       '\u{26F0}'],
      ['pyramid',     'Pyramid',     '\u{2666}'],
      ['fourstones',  'FourStones',  '\u{1F536}'],
      ['cwordzap',    'CWordZap',    '\u{1F524}'],
      ['qblackjack',  'Blackjack',   '\u{1F0A1}'],
      ['dxball',      'DX-Ball',     '\u{1F534}'],
      ['freedoom2', 'Freedoom Phase 2', '🔥'],
      ['freedm', 'FreeDM', '🎯'],
      ['blobby_volley', 'Blobby Volley', '\u{1F3D0}'],
      ['winamp',      'Winamp',      '\u{1F3B5}'],
      // Both ship their own freely-copyable demo/shareware data and both are
      // verified running on the deployed site, so they are desktop apps rather
      // than localhost-only candidates.
      ['starcraft_shareware', 'StarCraft Demo', '\u{1F680}'],
      ['diablo_shareware', 'Diablo Shareware', '\u{1F525}'],
      ['heroes2_demo', 'Heroes II Demo', '\u{1F3F0}'],
      ['heroes3_demo', 'Heroes III Demo', '\u{1F3F0}'],
      ['caesar3_demo', 'Caesar III Demo', '\u{1F3DB}'],
      ['fallout_demo', 'Fallout Demo', '\u{2622}'],
      ['rct',          'RollerCoaster Tycoon', '\u{1F3A2}'],
      // id's demo license (DOCS/license.txt §3) allows free electronic
      // distribution as long as that license goes along with it; the source
      // and hashes are in lib/quake2-demo-source.txt.
      ['quake2_demo', 'Quake II Demo', '\u{1F680}'],
      // Original 1.11 demo, including its installed documentation and EULA.
      ['quake3_demo', 'Quake III Arena Demo', '\u{1F680}'],
      ['halflife_uplink', 'Half-Life: Uplink Demo', '\u{1F52C}'],
      // EA's own NFS demos (published 2026-09-30, test/binaries/SOURCES.md).
      // The desktop gets the Glide builds: the fastest renderer for both.
      ['nfs2se_glide_demo', 'Need for Speed II SE Demo', '\u{1F3CE}'],
      ['nfs3_glide_demo', 'Need for Speed III Demo', '\u{1F3CE}'],
      // Maxis's own time-limited Win95 interactive demo (no Load/Save, sent
      // back to the menu after 30 minutes); provenance and the publishing
      // decision are in test/binaries/SOURCES.md.
      ['simcity2000_demo', 'SimCity 2000 Demo', '\u{1F3D9}'],
      // Phenomedia's 1999 promotional freeware; provenance and the publishing
      // decision are in test/binaries/SOURCES.md.
      ['moorhuhn',     'Moorhuhn',    '\u{1F414}'],
      // Raven/Activision's 1997 demo 1.11, published by the owner's decision
      // despite its bundled sublicence (test/binaries/SOURCES.md, 2026-11-13).
      ['hexen2_demo', 'Hexen II Demo', '\u{1F5E1}'],
      // Microsoft's 1997 trial (it calls itself that: Random Map, Death Match
      // and Scenario are locked, the campaign plays). Its eula.txt permits
      // complete noncommercial copies with the EULA (test/binaries/SOURCES.md).
      ['aoe1',        'Age of Empires Trial', '\u{1F3DB}'],
      // Westwood's 1997 Win95 demo v1.19 (first Allied mission won headless,
      // scratch/runs/20261124-red-alert-win). Published by the owner's
      // decision 2026-11-24; provenance in test/binaries/SOURCES.md.
      ['red_alert_95_demo', 'Command & Conquer: Red Alert Demo', '\u{1F6E1}'],
      // DMA Design's 1999 GTA2 Wild Demo, the payload its own InstallShield
      // wizard copied. Published by the owner's decision 2026-11-24 although
      // the demo licence grants no redistribution right.
      ['gta2_demo', 'Grand Theft Auto 2 Demo', '\u{1F697}'],
      // Of the seven games the 2026-12-14 M1 Chrome Threads fps sweep found
      // ready (>= 30 fps at full game speed; scratch/runs/20261214T2040Z-fps-sweep),
      // only Elasto Mania ships; the owner postponed the other six (local
      // candidates below). Terms and provenance in test/binaries/SOURCES.md,
      // payload root in tools/deploy-berrry.js.
      // The 1.11a shareware, not the registered 1.0 (elasto_mania, local):
      // its Readme.txt lets anyone distribute it unchanged. Swapped in by the
      // owner's decision 2026-12-14 (test/binaries/SOURCES.md).
      ['elasto_mania_sw', 'Elasto Mania', '\u{1F3CD}'],
      // Locomalito's own freeware builds, CC BY-NC-ND 4.0 on each official game
      // page (test/binaries/SOURCES.md): unmodified, readme and credit included.
      ['maldita_castilla', 'Maldita Castilla', '\u{1F3F0}'],
      ['curse_of_issyos', 'The Curse of Issyos', '\u{1F3DB}'],
      ['gaurodan', 'Gaurodan', '\u{1F985}'],
      ['hydorah', 'Hydorah', '\u{1F680}'],
      // Derek Yu's freeware, Spelunky User License v1.1b: free of charge,
      // unmodified, COPYING.txt included (test/binaries/SOURCES.md).
      ['spelunky_classic', 'Spelunky Classic', '\u{1F5FF}'],
      // Daniel Remar's freeware: never sold or bundled with adware (each
      // manual.txt, mounted beside its game).
      ['princess_remedy', 'Princess Remedy', '\u{1F489}'],
      ['hyper_princess_pitch', 'Hyper Princess Pitch', '\u{1F478}'],
      // clysm's freeware: may be copied for others, unmodified (seiklus.txt).
      ['seiklus', 'Seiklus', '\u{1F3A8}'],
      // Microsoft's 1998 trial. Its EULA permits complete noncommercial copies
      // with the EULA; every installed file ships (test/binaries/SOURCES.md).
      ['mcm',          'Motocross Madness Trial', '\u{1F3CD}'],
    ];
    // Every published app has its place under Start > Programs and on /apps/,
    // in this order, best known first. An app in no group, or in two, stops the
    // site build. games:false gives the page title '<name> in your browser'
    // without 'Play'.
    const PROGRAM_GROUPS = [
      { title: 'Strategy and simulation', ids: [
        'heroes3_demo', 'caesar3_demo', 'starcraft_shareware', 'red_alert_95_demo', 'aoe1',
        'rct', 'simcity2000_demo', 'heroes2_demo',
      ] },
      { title: 'Role-playing', ids: [
        'fallout_demo',
      ] },
      { title: 'Racing', ids: [
        'mcm', 'elasto_mania_sw', 'nfs3_glide_demo', 'nfs2se_glide_demo',
      ] },
      { title: 'Action and shooters', ids: [
        'diablo_shareware', 'halflife_uplink', 'quake3_demo', 'gta2_demo', 'quake2_demo',
        'hexen2_demo', 'freedoom2', 'freedm',
      ] },
      { title: 'Arcade', ids: [
        'pinball', 'ski32', 'dxball', 'moorhuhn', 'blobby_volley', 'maldita_castilla',
        'curse_of_issyos', 'gaurodan', 'hydorah',
        'spelunky_classic', 'princess_remedy', 'hyper_princess_pitch', 'seiklus',
        'wep16_jezzball', 'snake',
      ] },
      { title: 'Puzzles and board games', ids: [
        'winmine_wep', 'wep16_rodent', 'taipei', 'marbles', 'reversi', 'tictac', 'pegged',
        'funtris', 'bricks', 'empipe', 'fourstones', 'cwordzap',
      ] },
      { title: 'Card games', ids: [
        'sol', 'freecell', 'spider', 'golf', 'cruel', 'pyramid', 'peaks', 'qblackjack',
      ] },
      { title: 'Windows 98 programs', games: false, ids: [
        'mspaint98', 'winamp', 'notepad', 'calc', 'wordpad', 'sndrec32_98', 'screensavers',
        'regedit', 'taskman',
      ] },
    ];
    // The desktop itself keeps icons for the best known only; the rest open
    // from Start > Programs.
    const DESKTOP_ICONS = new Set([
      'sol', 'winmine_wep', 'freecell', 'mspaint98', 'notepad', 'winamp', 'pinball', 'ski32',
      'dxball', 'wep16_jezzball', 'freedoom2', 'starcraft_shareware', 'diablo_shareware',
      'heroes3_demo', 'caesar3_demo', 'fallout_demo', 'rct', 'quake2_demo', 'quake3_demo',
      'halflife_uplink', 'nfs3_glide_demo', 'simcity2000_demo', 'moorhuhn', 'aoe1',
      'red_alert_95_demo', 'gta2_demo', 'elasto_mania_sw', 'maldita_castilla', 'mcm',
      'spelunky_classic', 'princess_remedy',
    ]);
    // Local candidates shown in the app selector on localhost networks: apps
    // whose assets exist in this working tree but are not published.
    const LOCAL_CANDIDATE_APPS = [
      // The selector filters handwritten HTML options through these catalogs.
      // Keep the registered trial reachable on opted-in local desktops.
      ['aoe2', 'Age of Empires II (demo)', '\u{1F3DB}'],
      ['demonstar_shareware', 'DemonStar 4.04 Shareware (local)', '\u{1F680}'],
      ['fury3_original_trial', 'Microsoft Fury3 Trial (September 1995, local)', '\u{1F680}'],
      ['frogger_original_demo_installer', 'Frogger Demo (1997, original installer, local)', '\u{1F438}'],
      ['dink_original_demo', 'Dink Smallwood 1.01 Shareware (1997, local)', '\u{1F986}'],
      // Promoted 2026-12-14 with Elasto Mania, then postponed by the owner
      // 2026-12-14: they stay local until the owner releases them.
      ['captain_claw_demo', 'Captain Claw Demo', '\u{1F3F4}'],
      ['cave_story', 'Cave Story', '\u{1F573}'],
      ['icy_tower', 'Icy Tower', '\u{1F9CA}'],
      ['deus_ex_demo', 'Deus Ex Demo', '\u{1F576}'],
      ['little_fighter_2', 'Little Fighter 2', '\u{1F94A}'],
      ['gta3', 'Grand Theft Auto III (portable 1.0, local)', '\u{1F697}'],
      ['alice_demo', "American McGee's Alice Demo (2000, experimental)", '\u{1F431}'],
      ['hock_a_loogie', 'Hock-A-Loogie (1995, original)', '\u{1F4A6}'],
      ['madbomber', 'Mad Bomber (original, experimental)', '\u{1F4A3}'],
      ['lords2_demo_setup', 'Lords of the Realm II Demo Setup (unverified)', '\u{1F3F0}'],
      ['dungeon_siege_demo', 'Dungeon Siege Demo (experimental)', '\u{2694}'],
      ['rune_demo', 'Rune Demo (original, experimental)', '\u{2694}'],
      ['redline_demo', 'Redline Demo (original, experimental)', '\u{1F3CE}'],
      ['carmageddon_tdr2000_demo', 'Carmageddon TDR2000 Alpha Test Demo', '🚗'],
      ['croc2_demo', 'Croc 2 Demo (experimental)', '\u{1F40A}'],
      ['winboard', 'WinBoard 4.2.7 (experimental)', '\u{265F}'],
      ['dungeons_of_dredmor_release', 'Dungeons of Dredmor (Steam release, experimental)', '\u{1F3F0}'],
      ['dungeons_of_dredmor', 'Dungeons of Dredmor (Steam beta, experimental)', '\u{1F3F0}'],
      ['pirates_2004', "Sid Meier's Pirates! (experimental)", '\u{1F3F4}'],
      // yancharkin's community remake of Derek Yu's freeware (Spelunky User
      // License v1.1b; docs/re-notes/spelunky-classic-hd.md).
      ['spelunky_classic_hd', 'Spelunky Classic HD 1.1.7 (experimental)', '\u{1F5FF}'],
      // Number None's own PC demo, 1.015 (docs/re-notes/braid-demo.md).
      ['braid_demo', 'Braid Demo (experimental)', '\u{1F9E9}'],
      // Interpreter-bound benchmark candidates (freeware via archive.org).
      ['rude_awakening_ags', 'Rude Awakening (AGS 2.7, experimental)', '\u{1F6CF}'],
      ['simcity_2001_vb', 'SimCity 2001 (VB6 p-code, experimental)', '\u{1F3D9}'],
      ['metrojd_gm7', 'Metrojd (Game Maker 7, experimental)', '\u{1F47E}'],
      // Delphi corpus (fold-bench arm D negative controls; SOURCES.md).
      ['inno_setup_427_installer', 'Inno Setup 4.2.7 Installer (Delphi corpus)', '\u{1F4E6}'],
      ['inno_setup_5114_installer', 'Inno Setup 5.1.14 Installer (Delphi corpus)', '\u{1F4E6}'],
      ['inno_setup_561_installer', 'Inno Setup 5.6.1 Installer (Delphi corpus)', '\u{1F4E6}'],
      ['castle_gm5', 'Castle of Elite (Game Maker 5, Delphi corpus)', '\u{1F3F0}'],
      ['herocore_gm5', 'Herocore (Game Maker 5, Delphi corpus)', '\u{1F47E}'],
      ['hero_gm5', 'Hero (Game Maker 5, Delphi corpus)', '\u{1F47E}'],
      ['retrobattle_gm5', 'Retrobattle (Game Maker 5, Delphi corpus)', '\u{1F47E}'],
      // GM corpus 2026-12-14 (docs/re-notes/game-maker-benchmark-attempts.md).
      ['eightbit_killer_gm7', '8bit Killer (Game Maker 7, Locomalito)', '\u{1F52B}'],
      ['iji_gm7', 'Iji 1.7.2 (Game Maker 7, Remar)', '\u{1F916}'],
      ['viriax_gm8', 'Viriax (Game Maker 8.0, Locomalito)', '\u{1F9A0}'],
      ['efmb_gm81', 'Endless Forms Most Beautiful (Game Maker 8.1, Locomalito)', '\u{1F98E}'],
      ['verminest_gm81', 'They Came from Verminest (Game Maker 8.1, Locomalito)', '\u{1F41B}'],
      ['verminian_trap_gms1', 'Verminian Trap (GameMaker:Studio 1.x, Locomalito)', '\u{1F41B}'],
      ['abbaye_des_morts_gms1', "L'Abbaye des Morts (GameMaker:Studio 1.x, Locomalito)", '\u{26EA}'],
      // Popular Game Maker games 2026-12-29 (same notes, SOURCES.md).
      ['undertale_demo_gm8', 'Undertale Demo (Game Maker 8, Toby Fox)', '\u{2764}'],
      ['untitled_story_gm7', 'An Untitled Story (Game Maker 7, Maddy Thorson)', '\u{1F95A}'],
      ['flail_gm7', 'FLaiL (Game Maker 7, Maddy Thorson)', '\u{26D3}'],
      ['jumper_gm', 'Jumper (Game Maker, Maddy Thorson)', '\u{1F7E5}'],
      ['jumper_two_gm5', 'Jumper Two (Game Maker 5, Maddy Thorson)', '\u{1F7E5}'],
      ['jumper_three_gm7', 'Jumper Three (Game Maker 7, Maddy Thorson)', '\u{1F7E5}'],
      ['karoshi_gm7', 'Karoshi (Game Maker 7, Jesse Venbrux)', '\u{1F4BC}'],
      ['karoshi2_gm7', 'Karoshi 2.0 (Game Maker 7, Jesse Venbrux)', '\u{1F4BC}'],
      ['karoshi_factory_gm7', 'Karoshi Factory (Game Maker 7, Jesse Venbrux)', '\u{1F4BC}'],
      ['garden_gnome_carnage_gm7', 'Garden Gnome Carnage (Game Maker 7, Remar)', '\u{1F384}'],
      // Size-coded demoscene intros remain available for local compatibility
      // testing, but are not part of the production desktop yet.
      ['heaven7',      'Heaven Seven', '\u{2728}'],
      ['cashcow',      'Cashcow', '\u{1F404}'],
      ['bakkslide7',   'Bakkslide 7', '\u{25FC}'],
      ['ptct',          'Please the Cookie Thing', '\u{1F36A}'],
      ['cdplayer', 'CD Player', '\u{1F4BF}'],
      ['far_manager_170', 'Far Manager 1.70', '\u{1F5C2}'],
      ['simcity2000_net', 'SimCity 2000 Network Edition', '\u{1F3D9}'],
      ['simcity2000_net_server', 'SC2K Net Server', '\u{1F5A7}'],
      ['winrar_310', 'WinRAR 3.10', '\u{1F5DC}'],
      ['generally', 'GeneRally', '\u{1F3C1}'],
      // Aeon Genesis English translation of Pixel's freeware; local until
      // the owner decides on publishing (test/binaries/SOURCES.md).
      ['cave_story_en', 'Cave Story (English)', '\u{1F573}'],
      // The registered Elasto Mania 1.0 (archive.org elmav10): no
      // redistribution right, so local only; the desktop has the shareware.
      ['elasto_mania', 'Elasto Mania (registered 1.0, local)', '\u{1F3CD}'],
      // Official Elasto Mania II shareware 1.01 (elastomania.com, Wise
      // installer unpacked by tools/wise-extract.js); local until the owner
      // decides on publishing (test/binaries/SOURCES.md).
      ['elasto_mania_2_sw', 'Elasto Mania II Shareware', '\u{1F3CD}'],
      ['generally_track_editor', 'GeneRally Track Editor', '\u{1F6E3}'],
      ['pocket_tanks', 'Pocket Tanks', '\u{1F4A3}'],
      ['pocket_tanks_installer', 'Pocket Tanks Installer', '\u{1F4A3}'],
      ['little_fighter_2_installer', 'Little Fighter 2 Installer', '\u{1F94A}'],
      ['icy_tower_installer', 'Icy Tower Installer', '\u{1F9CA}'],
      ['snood', 'Snood 2.2W', '\u{1F535}'],
      ['snood_installer', 'Snood 2.2W Installer', '\u{1F4BF}'],
      ['windows_installer_20', 'Windows Installer 2.0 (experimental)', '\u{1F4E6}'],
      ['ricochet_xtreme', 'Ricochet Xtreme', '\u{1F534}'],
      ['alien_shooter', 'Alien Shooter', '\u{1F47E}'],
      ['collapse_crunch', 'Collapse! Crunch', '\u{1F9F1}'],
      ['zuma_deluxe', 'Zuma Deluxe (experimental)', '\u{1F7E2}'],
      ['crimsonland', 'Crimsonland (experimental)', '\u{1F47E}'],
      ['kkrieger_beta', '.kkrieger Chapter I Beta (experimental)', '\u{1F47E}'],
      ['jardinains', 'Jardinains!', '\u{1F9F1}'],
      ['jardinains_installer', 'Jardinains! Installer', '\u{1F9F1}'],
      ['ultima4_gog', 'Ultima IV (GOG DOSBox)', '🎲'],
      ['daggerfall_gog', 'Daggerfall (original GOG DOSBox)', '🎲'],
      ['arena_gog', 'The Elder Scrolls: Arena (GOG DOSBox)', '🎲'],
      ['nethack_win32', 'NetHack', '\u{2694}'],
      ['qbob', 'QBob', '\u{1F535}'],
      ['tetrinet', 'TetriNET', '\u{1F9E9}'],
      ['moorhuhn_2', 'Moorhuhn 2', '\u{1F414}'],
      ['moorhuhn_winter', 'Moorhuhn Winter-Edition', '\u{2744}'],
      ['moorhuhn_3', 'Moorhuhn 3', '\u{1F414}'],
      ['moorhuhn_tennis', 'Moorhuhn Tennis', '\u{1F3BE}'],
      ['moorhuhn_3_puzzle', 'Moorhuhn 3 Puzzle', '\u{1F9E9}'],
      ['moorhuhn_3_puzzle_fisch', 'Moorhuhn 3 Puzzle: Fisch', '\u{1F41F}'],
      ['moorhuhn_3_puzzle_leuchtturm', 'Moorhuhn 3 Puzzle: Leuchtturm', '\u{1F9E9}'],
      ['moorhuhn_training_1', 'Moorhuhn Training-Area 1', '\u{1F3AF}'],
      ['moorhuhn_training_2', 'Moorhuhn Training-Area 2', '\u{1F3AF}'],
      ['moorhuhn_2_making_of', 'Making of Moorhuhn 2', '\u{1F3AC}'],
      ['gallinelle', 'Gallinelle (Moorhuhn, Italian)', '\u{1F414}'],
      ['curse_monkey_island_demo', 'Curse of Monkey Island Demo', '\u{1F435}'],
      ['arcanum_demo', 'Arcanum Demo', '\u{2699}'],
      ['atomic_bomberman_june_demo', 'Atomic Bomberman Demo', '\u{1F4A3}'],
      ['broken_sword_demo', 'Broken Sword Demo', '\u{2694}'],
      ['dungeon_keeper_demo', 'Dungeon Keeper Demo', '\u{1F608}'],
      ['populous_tb_demo', 'Populous: The Beginning Demo', '\u{1F30B}'],
      ['descent3_demo', 'Descent 3 Demo', '\u{1F680}'],
      ['crusaders_mm_demo', 'Crusaders of Might and Magic Demo', '\u{1F5E1}'],
      ['stronghold_crusader_demo', 'Stronghold Crusader Multiplayer Demo', '\u{1F3F0}'],
      ['mdk2_demo', 'MDK2 Demo', '\u{1F47D}'],
      ['anno1602_demo', 'Anno 1602 Demo', '\u{26F5}'],
      ['driver_demo', 'Driver Demo', '\u{1F697}'],
      ['diehard_nakatomi_demo', 'Die Hard: Nakatomi Plaza Demo', '\u{1F52B}'],
      ['drakan_demo', 'Drakan: Order of the Flame Demo', '\u{1F409}'],
      ['re_volt_demo', 'Re-Volt Demo', '\u{1F3CE}'],
      ['dethkarz_demo', 'Dethkarz Demo', '\u{1F3CE}'],
      ['i76_arsenal_demo', "Interstate '76 Arsenal Demo", '\u{1F697}'],
      ['rollcage_demo', 'Rollcage Demo', '\u{1F3CE}'],
      ['forsaken_demo', 'Forsaken Demo', '\u{1F680}'],
      ['midtown_madness_trial', 'Midtown Madness Trial', '\u{1F695}'],
      ['outwars_trial', 'Outwars Trial', '\u{1F916}'],
      ['pharaoh_demo', 'Pharaoh Demo', '\u{1F3DB}'],
      ['kknd_xtreme_demo', 'KKnD Xtreme Demo', '\u{2694}'],
      ['homeworld_demo', 'Homeworld Demo', '\u{1F680}'],
      ['giants_demo', 'Giants: Citizen Kabuto Demo', '\u{1F47E}'],
      ['monster_truck_madness2_trial', 'Monster Truck Madness 2 Trial', '\u{1F69B}'],
      ['heretic2_demo', 'Heretic II Demo', '\u{1F9D9}'],
      ['hellbender_trial', 'Hellbender Trial', '\u{1F6F8}'],
      ['expendable_demo', 'Expendable Demo', '\u{1F4A5}'],
      ['rayman2_demo', 'Rayman 2 Demo', '\u{1F44A}'],
      ['incoming_demo', 'Incoming Demo', '\u{1F680}'],
      ['tachyon_demo', 'Tachyon: The Fringe Demo', '\u{1F320}'],
      ['trespasser_demo', 'Trespasser Demo', '\u{1F996}'],
      ['battlezone_demo', 'Battlezone Demo', '\u{1F6E1}'],
      ['evolva_demo', 'Evolva Demo', '\u{1F98E}'],
      ['requiem_demo', 'Requiem Demo', '\u{1F47C}'],
      ['dark_reign2_demo', 'Dark Reign 2 Demo', '\u{1F6E1}'],
      ['oni_demo', 'Oni Demo (Legacy)', '\u{1F3AE}'],
      ['rage_of_mages_demo', 'Rage of Mages Demo', '\u{1F9D9}'],
      ['messiah_demo', 'Messiah Demo', '\u{1F47C}'],
      ['nocturne_demo', 'Nocturne Demo', '\u{1F319}'],
      ['sanity_demo', 'Sanity: Aiken’s Artifact Demo', '\u{1F9E0}'],
      ['thief2_demo', 'Thief II: The Metal Age Demo', '\u{1F5DD}'],
      ['urban_chaos_demo', 'Urban Chaos Demo', '\u{1F3D9}'],
      ['outcast_demo', 'Outcast Demo', '\u{1F30D}'],
      ['rage_of_mages2_demo', 'Rage of Mages II Demo', '\u{1F9D9}'],
      ['recoil_demo', 'Recoil Demo', '\u{1F3AF}'],
      ['kingpin_demo', 'Kingpin Demo', '\u{1F52B}'],
      ['system_shock2_demo', 'System Shock 2 Demo', '\u{1F6AA}'],
      ['turok2_demo', 'Turok 2 Demo', '\u{1F996}'],
      ['shogo_demo', 'Shogo: Mobile Armor Division Demo', '\u{1F916}'],
      ['slave_zero_demo', 'Slave Zero Demo', '\u{1F9BE}'],
      ['nwn_demo', 'Neverwinter Nights Demo', '🐉'],
      ['nox_demo', 'Nox Multiplayer Demo', '\u{1F9D9}'],
      ['outlaws_demo', 'Outlaws Demo', '\u{1F920}'],
      ['lbreakout2_251', 'LBreakout2 2.5.1', '\u{1F9F1}'],
      ['barrage_105', 'LGames Barrage 1.0.5', '\u{1F4A3}'],
      ['ltris_128', 'LGames LTris 1.2.8', '\u{1F9F1}'],
      ['lmarbles_108', 'LGames LMarbles 1.0.8', '\u{1F9E9}'],
      ['airstrike_pre6a', 'Airstrike (original pre6a)', '\u{2708}'],
      ['penguin_command_1611', 'Penguin Command 1.6.11', '\u{1F427}'],
      ['supertux_013', 'SuperTux 0.1.3', '\u{1F427}'],
      ['worms_armageddon_demo', 'Worms Armageddon Demo', '\u{1F4A3}'],
      ['thps2_demo', "Tony Hawk's Pro Skater 2 Demo", '\u{1F6F9}'],
      ['sin_demo', 'SiN Demo', '\u{2696}'],
      ['sof_demo', 'Soldier of Fortune Demo', '\u{1F3AF}'],
      ['sacrifice_demo', 'Sacrifice Demo (local)', '\u{1F9D9}'],
      ['maxpayne_demo', 'Max Payne Demo (local)', '\u{1F3AE}'],
      ['nolf_demo', 'No One Lives Forever 1.002 Demo (local)', '\u{1F3AE}'],
      ['braveheart_demo', 'Braveheart Demo', '\u{1F3F4}'],
      ['cmr2_demo', 'Colin McRae Rally 2.0 Demo', '\u{1F3CE}'],
      ['anachronox_demo', 'Anachronox Demo', '\u{1F916}'],
      ['serious_sam_demo', 'Serious Sam: The First Encounter Demo', '\u{1F4A3}'],
      ['daikatana_demo', 'Daikatana Demo', '\u{1F5E1}'],
      ['asghan_demo', 'Asghan: The Dragon Slayer Demo', '\u{1F409}'],
      ['delta_force_demo', 'Delta Force Demo', '\u{1F3AF}'],
      ['comanche_gold_demo', 'Comanche Gold Demo', '\u{1F681}'],
      ['darkstone_demo', 'Darkstone Demo', '\u{1F48E}'],
      ['die_by_the_sword_demo', 'Die by the Sword Demo', '\u{1F5E1}'],
      ['dark_colony_demo', 'Dark Colony Demo', '\u{1F47D}'],
      ['daytona_usa_deluxe_demo', 'Daytona USA Deluxe Demo', '\u{1F3CE}'],
      ['blood2_demo', 'Blood II: The Chosen Demo', '\u{1FA78}'],
      ['disciples_demo', 'Disciples: Sacred Lands Demo', '\u{1F5E1}'],
      ['disciples2_demo', 'Disciples II: Dark Prophecy Demo', '\u{1F5E1}'],
      ['return_fire_demo', 'Return Fire Demo', '\u{1F681}'],
      ['baldurs_gate2_demo', "Baldur's Gate II: Shadows of Amn Demo", '\u{1F409}'],
      ['commandos_demo', 'Commandos: Behind Enemy Lines Demo', '\u{1F396}'],
      ['age_of_wonders_demo', 'Age of Wonders Beta Demo', '\u{1F409}'],
      ['age_of_wonders2_demo', 'Age of Wonders II Beta Demo', '\u{1F409}'],
      ['atlantis_demo', 'Atlantis: The Lost Tales Demo', '\u{1F531}'],
      ['dark_reign_demo', 'Dark Reign Demo', '\u{2622}'],
      ['colin_mcrae_rally_demo', 'Colin McRae Rally Demo', '\u{1F697}'],
      ['avp_alien_demo', 'Aliens versus Predator: Alien Demo', '\u{1F47E}'],
      ['avp_marine_demo', 'Aliens versus Predator: Marine Demo', '\u{1F52B}'],
      ['carmageddon2_demo', 'Carmageddon II: Carpocalypse Now Demo', '\u{1F3CE}'],
      ['alpha_centauri_demo', "Sid Meier's Alpha Centauri Demo", '\u{1FA90}'],
      ['freespace_demo', 'Descent: FreeSpace Demo', '\u{1F680}'],
      ['starlancer_demo', 'Starlancer Demo', '\u{1F680}'],
      ['dark_earth_demo', 'Dark Earth Demo', '\u{1F311}'],
      ['jazz2_demo', 'Jazz Jackrabbit 2 Demo', '\u{1F407}'],
      ['simgolf_demo', "Sid Meier's SimGolf Demo", '\u{26F3}'],
      ['black_white_2_demo', 'Black & White 2 Demo', '\u{262F}'],
      ['quake2_demo_installer', 'Quake II Demo Installer', '\u{1F4BF}'],
      ['heroes3_demo_installer', 'Heroes III Demo Installer', '\u{1F4BF}'],
      ['diablo2_demo', 'Diablo II Demo', '\u{1F525}'],
      ['diablo2_glide_demo', 'Diablo II Demo (Glide 3)', '\u{1F525}'],
      ['hitman_glide_demo', 'Hitman Demo 2 (Glide 3, experimental)', '\u{1F575}'],
      ['hype_glide_demo', 'Hype Demo (Glide 3, experimental)', '\u{2694}'],
      ['diablo2_demo_installer', 'Diablo II Demo Installer', '\u{1F525}'],
      ['warcraft3_demo', 'Warcraft III Demo', '\u{2694}'],
      ['nfs2_demo', 'Need for Speed II Demo', '\u{1F3CE}'],
      ['nfs3_demo', 'Need for Speed III: Hot Pursuit Demo', '\u{1F3CE}'],
      ['nfs3_device_data', 'Need for Speed III Demo — install 3D catalogue', '\u{1F3CE}'],
      ['nfs3_device_setup', 'Need for Speed III Demo — 3D Device Setup', '\u{1F3CE}'],
      ['nfs3_chosen_renderer', 'Need for Speed III Demo — chosen renderer', '\u{1F3CE}'],
      ['halflife_uplink_installer', 'Half-Life: Uplink Installer', '\u{1F52C}'],
      ['unreal_special_demo', 'Unreal Special Edition', '\u{1F30C}'],
      ['ut348_demo', 'Unreal Tournament Demo (348)', '\u{1F3AF}'],
      ['ut2003_demo', 'Unreal Tournament 2003 Demo', '\u{1F52B}'],
      ['ut2004_demo', 'Unreal Tournament 2004 Demo', '\u{1F3DF}'],
      ['icewind_dale_demo', 'Icewind Dale Demo', '\u{2744}'],
      ['icewind_dale_demo_installer', 'Icewind Dale Demo Installer', '\u{1F4BF}'],
      ['baldurs_gate_noninteractive_demo',
        "Baldur's Gate Non-interactive Demo", '\u{1F3AC}'],
      ['baldurs_gate_interactive_demo',
        "Baldur's Gate Interactive Demo", '\u{1F409}'],
      ['baldurs_gate_chapters_1_2_demo',
        "Baldur's Gate Chapters I & II", '\u{1F409}'],
      ['civ2_win16', 'Civilization II (Win16 retail)', '\u{1F4BF}'],
      ['simcity_win3x', 'SimCity for Windows 3.0', '\u{1F3D9}'],
      ['civ2_mge', 'Civilization II: MGE (Win32 retail)', '\u{1F4BF}'],
      // Retail, not a demo: localhost-only, built from the visitor's own disc by
      // tools/prepare-morrowind.js, and refused by name in tools/deploy-berrry.js.
      ['morrowind', 'Morrowind (retail, own ISO)', '\u{1F4BF}'],
      ['dune2000_de', 'Dune 2000 (German retail, own ISO)', '\u{1F4BF}'],
      // Retail, localhost-only: the archive.org ISO (candidate
      // myth-the-fallen-lords) as CD D: plus the Small install its own VISE
      // Setup.exe wrote (docs/re-notes/myth-tfl.md). Refused by tools/deploy-berrry.js.
      ['myth_tfl', 'Myth: The Fallen Lords (retail, own ISO)', '\u{1F4BF}'],
      // ScummVM 0.8.0 (SDL 1.2, GPL) with Revolution's freeware floppy FOTAQ.
      ['scummvm_fotaq', 'ScummVM: Flight of the Amazon Queen', '\u{1F451}'],
      // Core Design's own 1998 India/Jungle playable demo (Direct3D HAL).
      ['tomb_raider_3_demo', 'Tomb Raider III Demo', '\u{1F5FF}'],
      // Core Design's own 1998 Venice playable demo (Direct3D HAL).
      ['tomb_raider_2_demo', 'Tomb Raider II Demo', '\u{1F6A4}'],
      // Windows Me Traditional Chinese accessories under CP950: the first real
      // Big5 programs. Microsoft OS files, localhost-only and refused by name
      // in tools/deploy-berrry.js; see test/binaries/SOURCES.md.
      ['notepad_cht', 'Notepad (Trad. Chinese)', '\u{1F4DD}'],
      ['calc_cht', 'Calculator (Trad. Chinese)', '\u{1F9EE}'],
      ['mspaint_cht', 'Paint (Trad. Chinese)', '\u{1F3A8}'],
      ['winmine_cht', 'Minesweeper (Trad. Chinese)', '\u{1F4A3}'],
      ['freecell_cht', 'FreeCell (Trad. Chinese)', '\u{1F0CF}'],
      ['sol_cht', 'Solitaire (Trad. Chinese)', '\u{2660}'],
      // DOS shareware/freeware, run by the toy VM in its own window
      // (lib/dos-app.js, docs/dos-on-desktop.md).
      ['dos_keen1', 'Commander Keen 1 (DOS shareware)', '\u{1F680}'],
      ['dos_wolf3d', 'Wolfenstein 3D (DOS shareware)', '\u{1F52B}'],
      ['dos_jill1', 'Jill of the Jungle (DOS shareware)', '\u{1F334}'],
      ['dos_epic_pinball', 'Epic Pinball (DOS shareware)', '\u{1F3B1}'],
      ['dos_lemmings', 'Lemmings Demo (DOS)', '\u{1F439}'],
      ['dos_scorch', 'Scorched Earth (DOS shareware)', '\u{1F4A5}'],
      ['dos_doom', 'DOOM (DOS shareware)', '\u{1F47F}'],
      ['dos_tyrian2000', 'Tyrian 2000 (DOS freeware)', '\u{1F6F8}'],
      ['dos_keen4', 'Commander Keen 4 (DOS shareware)', '\u{1F47E}'],
      ['dos_duke3d', 'Duke Nukem 3D (DOS shareware)', '\u{1F576}'],
      ['dos_heretic', 'Heretic (DOS shareware)', '\u{1F9D9}'],
      ['dos_cosmo1', "Cosmo's Cosmic Adventure (DOS shareware)", '\u{1F47D}'],
      ['dos_duke2', 'Duke Nukem II (DOS shareware)', '\u{1F52B}'],
      ['dos_blakestone', 'Blake Stone: Aliens of Gold (DOS shareware)', '\u{1F575}'],
      ['dos_rott', 'Rise of the Triad (DOS shareware)', '\u{1F4A3}'],
      ['dos_hexen_demo', 'Hexen (DOS demo)', '\u{1FA93}'],
      ['dos_liero', 'Liero (DOS freeware)', '\u{1FAB1}'],
      ['dos_duke1', 'Duke Nukem (DOS shareware)', '\u{1F4A5}'],
      ['dos_hharry', 'Halloween Harry (DOS shareware)', '\u{1F383}'],
      ['dos_raptor', 'Raptor (DOS shareware)', '\u{2708}\u{FE0F}'],
      ['dos_descent', 'Descent (DOS shareware)', '\u{1F680}'],
      ['dos_lure', 'Lure of the Temptress (DOS freeware)', '\u{1F5E1}'],
      ['dos_fotaq_demo', 'Flight of the Amazon Queen (DOS demo)', '\u{1F6E9}'],
      ['dos_rome_demo', 'Rome AD 92 / Pathway to Power (DOS promotional slideshow)', '\u{1F3DB}'],
      ['dos_arena', 'The Elder Scrolls: Arena (DOS freeware)', '\u{1F3F0}'],
      ['dos_deathrally', 'Death Rally (DOS shareware)', '\u{1F3CE}'],
      ['dos_cc_demo', 'Command & Conquer (DOS demo)', '\u{1F6E1}'],
      ['dos_daggerfall_demo', 'The Elder Scrolls II: Daggerfall (DOS demo)', '\u{1F5E1}'],
      ['dos_jazz', 'Jazz Jackrabbit (DOS shareware)', '\u{1F430}'],
      ['dos_bass_demo', 'Beneath a Steel Sky (DOS demo)', '\u{1F3ED}'],
    ];

    // Debug-only apps: reachable from the full app list but not the
    // desktop display. Runenlegen and Tile World draw real screens
    // (tools/wep32-compare.js checks them). Liquid War and Hearts need
    // browser LAN wiring end-to-end before player-vs-player works.
    const DEBUG_ONLY_APPS = [
      ['diablo_demo', 'Diablo Demo', '\u{1F525}'],
      ['worms2_demo', 'Worms 2 Demo', '\u{1FAB1}'],
      ['total_annihilation_demo', 'Total Annihilation Demo', '\u{1F4A5}'],
      ['mshearts16',  'Hearts',      '\u{2665}'],
      ['runenlegen',  'Runenlegen',  '\u{1FAA8}'],
      ['tworld',      'Tile World',  '\u{1F511}'],
      ['liquid_war',        'Liquid War',    '\u{1F4A7}'],
      ['liquid_war_server', 'LW Server',     '\u{1F5A7}'],
    ];

    const rctFiles = [
      "AUTORUN.INF",
      "Data/csg1.dat",
      "Data/csg1i.dat",
      "Data/css1.dat",
      "Data/css10.dat",
      "Data/css11.dat",
      "Data/css12.dat",
      "Data/css13.dat",
      "Data/css14.dat",
      "Data/css15.dat",
      "Data/css16.dat",
      "Data/css17.dat",
      "Data/css2.dat",
      "Data/css3.dat",
      "Data/css4.dat",
      "Data/css5.dat",
      "Data/css6.dat",
      "Data/css7.dat",
      "Data/css8.dat",
      "Data/css9.dat",
      "Data/game.cfg",
      "Data/kanji.dat",
      "Data/mp.dat",
      "Data/tutoriak.dat",
      "Data/tutorial.dat",
      "English/English.txt",
      "English/Hasbro Interactive.url",
      "English/RCT.exe",
      "English/README.TXT",
      "English/RollerCoaster Tycoon Web Site.url",
      "English/license.txt",
      "Llogo.bmp",
      "SLOGO.BMP",
      "Saved Games/001",
      "Scenarios/SC.IDX",
      "Scenarios/SC10.SC4",
      "Scenarios/SC11.SC4",
      "Scenarios/SC15.SC4",
      "Scenarios/SC17.SC4",
      "Scenarios/SC4.SC4",
      "Scenarios/SC8.SC4",
      "Scenarios/SC9.SC4",
      "Scenarios/sc0.SC4",
      "Scenarios/sc3.SC4",
      "Setup.exe",
      "Tracks/Big Twister.TD4",
      "Tracks/Big Twister.TP4",
      "Tracks/Chipper Dipper.TD4",
      "Tracks/Chipper Dipper.TP4",
      "Tracks/Crazy Caterpillar.TD4",
      "Tracks/Crazy Caterpillar.TP4",
      "Tracks/Demon Drop.TD4",
      "Tracks/Demon Drop.TP4",
      "Tracks/Exterminator.TD4",
      "Tracks/Exterminator.TP4",
      "Tracks/Logger's Revenge.TD4",
      "Tracks/Logger's Revenge.TP4",
      "Tracks/Manic Miner.TD4",
      "Tracks/Manic Miner.TP4",
      "Tracks/Manic Mouse.TD4",
      "Tracks/Manic Mouse.TP4",
      "Tracks/Mini Cars.TD4",
      "Tracks/Mini Cars.TP4",
      "Tracks/Mini Maze.TD4",
      "Tracks/Mini Maze.TP4",
      "Tracks/Mini Miner.TD4",
      "Tracks/Mini Miner.TP4",
      "Tracks/Ropey Rapids.TD4",
      "Tracks/Ropey Rapids.TP4",
      "Tracks/Scorpion.TD4",
      "Tracks/Scorpion.TP4",
      "Tracks/Spiral Maze.TD4",
      "Tracks/Spiral Maze.TP4",
      "Tracks/Thunder Looper.TD4",
      "Tracks/Thunder Looper.TP4",
      "UniFish3.exe",
    ].flatMap(p => {
      const url = 'binaries/shareware/rct/' + p;
      // The release CDN currently ranges compressed storage bytes instead of
      // decoded game bytes. Whole GETs are intact; pin RCT to that path until
      // range serving is repaired (CSG1 otherwise fails game initialization).
      const mapped = [{ url, vfsPath: 'c:\\' + p, httpRange: false }];
      if (p.startsWith('English/')) {
        mapped.push({ url, vfsPath: 'c:\\' + p.slice('English/'.length),
          httpRange: mapped[0].httpRange });
      }
      return mapped;
    });

    const aoe1Files = [
      "Aelaunch.dll",
      "Aggres_1.per",
      "Aggres_2.per",
      "Aggres_3.per",
      "Aichall.ai",
      "Aoe.ply",
      "AoEHlp.dll",
      "Archer_1.ai",
      "Archer_2.ai",
      "Arial.ttf",
      "Arialbd.ttf",
      "Armies_1.cpn",
      "Assyri_1.ai",
      "Assyri_2.ai",
      "Assyrian.doc",
      "Bablnian.doc",
      "Babylo_1.ai",
      "Babylo_2.ai",
      "Bird.wav",
      "Cavalr_1.ai",
      "Cavalr_2.ai",
      "Cavarc_1.ai",
      "Choson_1.ai",
      "Choson_2.ai",
      "Choson.doc",
      "Closedpw.exe",
      "Comic.ttf",
      "Comicbd.ttf",
      "Coprgtb.ttf",
      "Coprgtl.ttf",
      "data/Border.drs",
      "data/Graphics.drs",
      "data/Interfac.drs",
      "data/Sounds.drs",
      "data/Terrain.drs",
      "De316f_1.ai",
      "De34c1_1.ai",
      "De451c_1.ai",
      "De494f_1.ai",
      "De4ef6_1.ai",
      "De4fe1_1.ai",
      "De5149_1.ai",
      "De8dfc_1.ai",
      "Deathm_1.ai",
      "Deathm_2.ai",
      "Deathm_3.ai",
      "Deathm_4.ai",
      "Default.ai",
      "Default.cty",
      "Default.per",
      "Defens_1.per",
      "Desert1.wav",
      "dplay50a.EXE",
      "Egyptc_1.ai",
      "Egyptian.doc",
      "Egyptw_1.ai",
      "Elepha_1.ai",
      "Empires.dat",
      "Empires.hlp",
      "eula.txt",
      "Forest1.wav",
      "Greek.doc",
      "Greekp_1.ai",
      "Hittit_1.ai",
      "Hittit_2.ai",
      "Hittite.doc",
      "Im04fa_1.ai",
      "Im867c_1.ai",
      "Immort_1.ai",
      "Immort_2.ai",
      "Immort_3.ai",
      "Immort_4.ai",
      "Infant_1.ai",
      "Infant_2.ai",
      "Infant_3.ai",
      "language.dll",
      "Learn.txt",
      "Lost.mid",
      "Minoac_1.ai",
      "Minoan.doc",
      "Multip_1.scn",
      "Music1.mid",
      "Music2.mid",
      "Music3.mid",
      "Music4.mid",
      "Music5.mid",
      "Music6.mid",
      "Music7.mid",
      "Music8.mid",
      "Music9.mid",
      "Ocean1.wav",
      "Open.mid",
      "Passiv_1.per",
      "Passive.per",
      "Persia_1.ai",
      "Persian.doc",
      "Phalan_1.ai",
      "Phalan_2.ai",
      "Phnician.doc",
      "Phoeni_1.ai",
      "Priest_1.ai",
      "Priest_2.ai",
      "Readme.doc",
      "Reigno_1.cpn",
      "Rules.rps",
      "Savegame.txt",
      "Scenario.inf",
      "setup.exe",
      "setupenu.dll",
      "Shadow.col",
      "Shang.doc",
      "Shangc_1.ai",
      "Shangc_2.ai",
      "Shangh_1.ai",
      "Sumeri_1.ai",
      "Sumeri_2.ai",
      "Sumerian.doc",
      "Supera_1.per",
      "Tileedge.dat",
      "Trirem_1.ai",
      "Trirem_2.ai",
      "Warele_1.ai",
      "Wind1.wav",
      "Wind2.wav",
      "Won.mid",
      "Wonder_1.ai",
      "Yamato_1.ai",
      "Yamato.doc",
    ].map(p => {
      const url = 'binaries/shareware/aoe/aoe_ex/' + p;
      const name = p.toLowerCase().replace(/\//g, '\\');
      let vfsPath = 'c:\\' + name;
      if (/\.cpn$/i.test(p)) vfsPath = 'c:\\campaign\\' + name;
      else if (/\.scn$|^scenario\.inf$/i.test(p)) vfsPath = 'c:\\scenario\\' + name;
      else if (/\.(mid|wav)$/i.test(p)) vfsPath = 'c:\\sound\\' + name;
      else if (/^empires\.dat$/i.test(p)) vfsPath = 'c:\\data\\' + name;
      else if (/^tileedge\.dat$/i.test(p)) vfsPath = 'c:\\data\\' + name;
      if (/^data\/.*\.drs$/i.test(p)) {
        return { url, vfsPaths: [vfsPath, 'c:\\' + p.split('/').pop().toLowerCase()] };
      }
      return { url, vfsPath };
    });

    const aoe2Root = 'binaries/shareware/aoe2/aoe2_ex/';
    const aoe2CampaignMedia = [
      'backgrd8.SLP', 'backgrd8.pal', 'backgrd8.sin',
      'c8s1_beg.SLP', 'c8s1_beg.mm', 'c8s1_end.SLP', 'c8s1_end.mm',
      'c8s2_beg.SLP', 'c8s2_beg.mm', 'c8s2_end.SLP', 'c8s2_end.mm',
      'c8s3_beg.SLP', 'c8s3_beg.mm', 'c8s3_end.SLP', 'c8s3_end.mm',
      'c8s4_beg.SLP', 'c8s4_beg.mm', 'c8s4_end.SLP', 'c8s4_end.mm',
      'c8s5_beg.SLP', 'c8s5_beg.mm', 'c8s5_end.SLP', 'c8s5_end.mm',
      'c8s6_beg.SLP', 'c8s6_beg.mm', 'c8s6_end.SLP', 'c8s6_end.mm',
      'c8s7_beg.SLP', 'c8s7_beg.mm', 'c8s7_end.SLP', 'c8s7_end.mm',
      'cam8.bln', 'intro.bln', 'intro.mm', 'intro.pal', 'intro.sin',
      'intro.slp', 'introbkg.SLP',
    ].map(name => `campaign/media/${name}`);
    const aoe2CampaignSound = [
      'c8s1.mp3', 'c8s1end.mp3', 'c8s2.mp3', 'c8s2end.mp3',
      'c8s3.mp3', 'c8s3end.mp3', 'c8s4.mp3', 'c8s4end.mp3',
      'c8s5.mp3', 'c8s5end.mp3', 'c8s6.mp3', 'c8s6end.mp3',
      'c8s7.mp3', 'c8s7end.mp3', 'intro.mp3',
    ].map(name => `Sound/campaign/${name}`);
    const aoe2Files = [
      // These are loaded dynamically rather than appearing in the EXE import
      // table. Without them the web host exits cleanly before creating AoE2's
      // main window, even though a local CLI run can find the sibling DLL.
      'EBUEula.dll',
      'EULA.RTF',
      'language.dll',
      'Data/interfac.drs',
      'Data/gamedata.drs',
      'Data/terrain.drs',
      'Data/graphics.drs',
      'Data/sounds.drs',
      'Data/empires2.dat',
      'Data/blendomatic.dat',
      'Data/BlkEdge.Dat',
      'Data/TileEdge.Dat',
      'Data/PatternMasks.dat',
      'Data/FilterMaps.dat',
      'Data/LoQMaps.dat',
      'Data/STemplet.dat',
      'Data/lightMaps.dat',
      'Data/view_icm.dat',
      'Data/shadow.col',
      'FONTS/arial.ttf',
      'FONTS/ArialN.TTF',
      'FONTS/Georgia.TTF',
      'FONTS/Georgiab.TTF',
      'FONTS/Georgiai.TTF',
      'FONTS/LBLACK.TTF',
      'FONTS/LBRITE.TTF',
      'FONTS/LBRITED.TTF',
      // The menu is present without these files, but creating a player then
      // enumerates campaign\\*.cpn and scenario\\*.scn. Mount the complete
      // shipped trial campaign rather than exposing empty gameplay buttons.
      'campaign/cam8.cpn',
      ...aoe2CampaignMedia,
      ...aoe2CampaignSound,
      'Scenario/Trial Coastal Map.scn',
      'Scenario/Trial Multiplayer Coastal Map.scn',
      'Scenario/scenario.inf',
      ...[
        'lost.mid', 'music1.mid', 'music2.mid', 'music3.mid', 'music4.mid',
        'music5.mid', 'music6.mid', 'music7.mid', 'music8.mid', 'open.mid',
        'won.mid',
      ].map(name => `Sound/midi/${name}`),
    ].map(path => (path.includes('/')
      // The game opens Data\*.drs, Sound\..., Campaign\... relative to its
      // directory; a bare URL mounts at C:\<basename>, where those relative
      // opens fail ("Could not initialize graphics system"). Mount each file
      // at its own relative path and keep the basename alias.
      ? { url: aoe2Root + path, vfsPaths: ['c:\\' + path.replace(/\//g, '\\'),
        'c:\\' + path.split('/').pop()] }
      : aoe2Root + path));

    const pinballFiles = [
      'binaries/pinball/wavemix.inf',
      'binaries/pinball/PINBALL.DAT',
      'binaries/pinball/FONT.DAT',
      'binaries/pinball/table.bmp',
      'binaries/pinball/PINBALL.MID',
      'binaries/pinball/PINBALL2.MID',
      'binaries/pinball/SOUND1.WAV',
      'binaries/pinball/SOUND104.WAV',
      'binaries/pinball/SOUND105.WAV',
      'binaries/pinball/SOUND108.WAV',
      'binaries/pinball/SOUND111.WAV',
      'binaries/pinball/SOUND112.WAV',
      'binaries/pinball/SOUND12.WAV',
      'binaries/pinball/SOUND13.WAV',
      'binaries/pinball/SOUND131.WAV',
      'binaries/pinball/SOUND136.WAV',
      'binaries/pinball/SOUND14.WAV',
      'binaries/pinball/SOUND16.WAV',
      'binaries/pinball/SOUND17.WAV',
      'binaries/pinball/SOUND18.WAV',
      'binaries/pinball/SOUND181.WAV',
      'binaries/pinball/SOUND19.WAV',
      'binaries/pinball/SOUND20.WAV',
      'binaries/pinball/SOUND21.WAV',
      'binaries/pinball/SOUND22.WAV',
      'binaries/pinball/SOUND24.WAV',
      'binaries/pinball/SOUND240.WAV',
      'binaries/pinball/SOUND243.WAV',
      'binaries/pinball/SOUND25.WAV',
      'binaries/pinball/SOUND26.WAV',
      'binaries/pinball/SOUND27.WAV',
      'binaries/pinball/SOUND28.WAV',
      'binaries/pinball/SOUND29.WAV',
      'binaries/pinball/SOUND3.WAV',
      'binaries/pinball/SOUND30.WAV',
      'binaries/pinball/SOUND34.WAV',
      'binaries/pinball/SOUND35.WAV',
      'binaries/pinball/SOUND36.WAV',
      'binaries/pinball/SOUND38.WAV',
      'binaries/pinball/SOUND39.WAV',
      'binaries/pinball/SOUND4.WAV',
      'binaries/pinball/SOUND42.WAV',
      'binaries/pinball/SOUND43.WAV',
      'binaries/pinball/SOUND45.WAV',
      'binaries/pinball/SOUND49.WAV',
      'binaries/pinball/SOUND49D.WAV',
      'binaries/pinball/SOUND5.WAV',
      'binaries/pinball/SOUND50.WAV',
      'binaries/pinball/SOUND528.WAV',
      'binaries/pinball/SOUND53.WAV',
      'binaries/pinball/SOUND54.WAV',
      'binaries/pinball/SOUND55.WAV',
      'binaries/pinball/SOUND560.WAV',
      'binaries/pinball/SOUND563.WAV',
      'binaries/pinball/SOUND57.WAV',
      'binaries/pinball/SOUND58.WAV',
      'binaries/pinball/SOUND6.WAV',
      'binaries/pinball/SOUND65.WAV',
      'binaries/pinball/SOUND68.WAV',
      'binaries/pinball/SOUND7.WAV',
      'binaries/pinball/SOUND713.WAV',
      'binaries/pinball/SOUND735.WAV',
      'binaries/pinball/SOUND8.WAV',
      'binaries/pinball/SOUND827.WAV',
      'binaries/pinball/SOUND9.WAV',
      'binaries/pinball/SOUND999.WAV',
    ];

    const pinballPlus95Files = [
      'binaries/pinball-plus95/wavemix.inf',
      'binaries/pinball-plus95/PINBALL.DAT',
      'binaries/pinball-plus95/FONT.DAT',
      'binaries/pinball-plus95/table.bmp',
      'binaries/pinball-plus95/PINBALL.MID',
      'binaries/pinball-plus95/PINBALL2.MID',
      'binaries/pinball-plus95/SOUND1.WAV',
      'binaries/pinball-plus95/SOUND104.WAV',
      'binaries/pinball-plus95/SOUND105.WAV',
      'binaries/pinball-plus95/SOUND108.WAV',
      'binaries/pinball-plus95/SOUND12.WAV',
      'binaries/pinball-plus95/SOUND131.WAV',
      'binaries/pinball-plus95/SOUND14.WAV',
      'binaries/pinball-plus95/SOUND16.WAV',
      'binaries/pinball-plus95/SOUND17.WAV',
      'binaries/pinball-plus95/SOUND18.WAV',
      'binaries/pinball-plus95/SOUND19.WAV',
      'binaries/pinball-plus95/SOUND20.WAV',
      'binaries/pinball-plus95/SOUND21.WAV',
      'binaries/pinball-plus95/SOUND22.WAV',
      'binaries/pinball-plus95/SOUND24.WAV',
      'binaries/pinball-plus95/SOUND25.WAV',
      'binaries/pinball-plus95/SOUND26.WAV',
      'binaries/pinball-plus95/SOUND27.WAV',
      'binaries/pinball-plus95/SOUND28.WAV',
      'binaries/pinball-plus95/SOUND29.WAV',
      'binaries/pinball-plus95/SOUND3.WAV',
      'binaries/pinball-plus95/SOUND30.WAV',
      'binaries/pinball-plus95/SOUND34.WAV',
      'binaries/pinball-plus95/SOUND35.WAV',
      'binaries/pinball-plus95/SOUND36.WAV',
      'binaries/pinball-plus95/SOUND38.WAV',
      'binaries/pinball-plus95/SOUND39.WAV',
      'binaries/pinball-plus95/SOUND4.WAV',
      'binaries/pinball-plus95/SOUND42.WAV',
      'binaries/pinball-plus95/SOUND43.WAV',
      'binaries/pinball-plus95/SOUND45.WAV',
      'binaries/pinball-plus95/SOUND49.WAV',
      'binaries/pinball-plus95/SOUND49D.WAV',
      'binaries/pinball-plus95/SOUND5.WAV',
      'binaries/pinball-plus95/SOUND50.WAV',
      'binaries/pinball-plus95/SOUND54.WAV',
      'binaries/pinball-plus95/SOUND55.WAV',
      'binaries/pinball-plus95/SOUND57.WAV',
      'binaries/pinball-plus95/SOUND58.WAV',
      'binaries/pinball-plus95/SOUND7.WAV',
      'binaries/pinball-plus95/SOUND8.WAV',
      'binaries/pinball-plus95/SOUND9.WAV',
    ];

    const dxSdkBinFiles = [
      'binaries/dx-sdk/bin/banana.ppm',
      'binaries/dx-sdk/bin/camera.x',
      'binaries/dx-sdk/bin/checker.ppm',
      'binaries/dx-sdk/bin/lake.ppm',
      'binaries/dx-sdk/bin/mslogo.x',
      'binaries/dx-sdk/bin/pm_bship.x',
      'binaries/dx-sdk/bin/pm_cam.x',
      'binaries/dx-sdk/bin/pm_chrry.x',
      'binaries/dx-sdk/bin/pm_cube.x',
      'binaries/dx-sdk/bin/pm_dship.x',
      'binaries/dx-sdk/bin/pm_egg.x',
      'binaries/dx-sdk/bin/pm_land4.x',
      'binaries/dx-sdk/bin/pm_mslog.x',
      'binaries/dx-sdk/bin/pm_multi.x',
      'binaries/dx-sdk/bin/pm_rmlog.x',
      'binaries/dx-sdk/bin/pm_sph0.x',
      'binaries/dx-sdk/bin/pm_sph1.x',
      'binaries/dx-sdk/bin/pm_sph2.x',
      'binaries/dx-sdk/bin/pm_sph3.x',
      'binaries/dx-sdk/bin/pm_sph4.x',
      'binaries/dx-sdk/bin/pm_torus.x',
      'binaries/dx-sdk/bin/pm_tpot.x',
      'binaries/dx-sdk/bin/pm_tpot0.x',
      'binaries/dx-sdk/bin/pm_tpot1.x',
      'binaries/dx-sdk/bin/pm_tpot2.x',
      'binaries/dx-sdk/bin/pm_tpot3.x',
      'binaries/dx-sdk/bin/pm_tree.x',
      'binaries/dx-sdk/bin/sphere2.x',
      'binaries/dx-sdk/bin/sphere3.x',
      'binaries/dx-sdk/bin/tex1.ppm',
      'binaries/dx-sdk/bin/tex2.ppm',
      'binaries/dx-sdk/bin/tex3.ppm',
      'binaries/dx-sdk/bin/tex4.ppm',
      'binaries/dx-sdk/bin/tex5.ppm',
      'binaries/dx-sdk/bin/tex6.ppm',
      'binaries/dx-sdk/bin/tex7.ppm',
      'binaries/dx-sdk/bin/win95.ppm',
    ];

    // Viewer requires the original plain-Mesh CAMERA.X/MSLOGO.X/SPHERE2.X.
    // Recovery recipe and pinned SDK installer: docs/re-notes/dx-sdk-d3drm-samples.md.
    // CLI-only synthetic fixtures remain separate from the original browser scene.
    const dxViewerFiles = dxSdkBinFiles;

    // tools/install-freedoom.sh stages the shared engine and both IWADs.
    function doomLegacy(id) {
      const root = 'packages/freedoom/assets/';
      const deathmatch = id === 'freedm';
      return {
        exe: root + 'doomlegacy.exe',
        iconFile: 'icons/sources/' + id + '.ico',
        // Create Server's default mode, already in force at the title. If it is
        // not, Start changes it in a network command that can run after the map
        // loads: the joiner spawns elsewhere and is kicked. -deathmatch is not
        // enough, the title drops it. A solo New Game sets its own mode.
        args: '-iwad ' + id + '.wad +deathmatch 3 -nomusic -width 640 -height 480',
        browserRendererArgs: { webgl: '-opengl', software: '-bpp 8' },
        relativeMouse: true,
        lan: {
          // Separate room keys: the two IWADs cannot share a netgame.
          exe: id,
          label: deathmatch ? 'FreeDM' : 'Freedoom Phase 2',
          local: false,
          onDemand: true,
          room: 'auto',
          hostProbe: {
            protocol: 'serving',
            // Doom Legacy 1.48.18 COFF symbols: server, serverrunning,
            // netgame. Solo play also runs a local server.
            guestFlags: [0x510750, 0x5e4628, 0x72d9b0],
          },
          join: {
            launchArgs: '-connect {host}',
            // The server supplies the multiplayer mode. Both words of
            // +deathmatch 3 go: arguments are dropped one word at a time.
            dropArgs: ['+deathmatch', '3'],
            hint: 'connect to {host} from the Multiplayer menu',
          },
        },
        dlls: [root + 'SDL.dll', root + 'SDL_mixer.dll'],
        files: [root + 'legacy.wad', root + id + '.wad', 'packages/freedoom/autoexec.cfg',
          root + 'LICENSE.txt', root + 'README-SDL.txt', root + (deathmatch ? 'FREEDM-' : '') + 'COPYING.txt',
          root + (deathmatch ? 'FREEDM-' : '') + 'CREDITS.txt'],
        requiredFiles: true,
        persistFiles: ['c:\\legacyhome*\\doomsav*.dsg', 'c:\\legacyhome\\config.cfg'],
        persistStore: 'indexeddb',
        // Legacy writes a named slot under legacyhomeNAME but its directory
        // picker enumerates legacyhome\NAME. Expose the name without copying saves.
        afterRestore(vfs) {
          for (const path of vfs.files.keys()) {
            const match = /^c:\\legacyhome([^\\]+)\\doomsav\d+\.dsg$/.exec(path);
            if (match) vfs.dirs.add('c:\\legacyhome\\' + match[1]);
          }
        },
      };
    }

    // Public DX-Ball 1.09 freeware payload. Keep readme.txt in the mounted set
    // so the author's notice and the original-package links remain available.
    const dxballRoot = 'packages/freeware/dxball/';
    const dxballFiles = [
      '12flight.mds', 'acker-gs.mds', 'ao-laser.wav', 'bang.wav',
      'bassdrum.wav', 'bigbolt.pcx', 'boing.wav', 'brain.mds',
      'byeball.wav', 'candy.sbk', 'chisel2.sbk', 'default.bds',
      'effect.wav', 'effect2.wav', 'ethno_pa.mds', 'fanfare.wav',
      'freebee.mds', 'glass.wav', 'gmfigaro.mds', 'gunfire.wav',
      'highscor.pcx', 'humm.wav', 'intro.pcx', 'mainmenu.pcx',
      'mainmenu.sbk', 'mball2.sbk', 'mbbkgrnd.pcx', 'orchblas.wav',
      'orchestr.wav', 'padexplo.wav', 'peow!.wav', 'readme.txt',
      'ricochet.wav', 'saucer.wav', 'score.dat', 'sfont.sbk',
      'sweepdow.wav', 'swordswi.wav', 'sysfont.sbk', 'tank.wav',
      'thefont.sbk', 'thudclap.wav', 'voltage.wav', 'whine.wav',
      'wowpulse.wav', 'xploshor.wav', 'xplosht1.wav',
    ].map(name => dxballRoot + name);

    // Public Blobby Volley 1.7.4 freeware payload. Instructions.txt carries
    // the authors' notice and is mounted beside the three runtime PAKs.
    const blobbyRoot = 'packages/freeware/blobby-volley/';
    // settings.dat is the game's OWN save file, captured by walking the
    // settings menu once and letting volley.exe write it on a clean exit —
    // not a file we invented. It ships because the shipped default is
    // SPIELER 1: Comp. (leicht): player one is always the network HOST
    // (Instructions.txt 3.2.1), so out of the box the person hosting a match
    // has no controls at all and their blob only twitches as the AI chases
    // the ball. That reads exactly like a broken network game. The mounted
    // copy sets player one to the keyboard on A/D/W and leaves player two on
    // the mouse, which is what the touch layout below is built around.
    const blobbyFiles = [
      'graph.pak', 'sound.pak', 'text.pak', 'Instructions.txt', 'settings.dat',
    ].map(name => blobbyRoot + name);
    const caveStoryRoot = 'test/binaries/candidates/cave-story/';
    // Aeon Genesis's English translation, pre-patched (cavestory.org); see
    // test/binaries/SOURCES.md and docs/re-notes/cave-story-english-20261214.md.
    const caveStoryEnRoot = 'test/binaries/candidates/cave-story-en/';
    const elastoMania2SwRoot = 'test/binaries/candidates/elasto-mania-2-sw/';
    const generallyRoot = 'test/binaries/candidates/generally/';
    const pocketTanksRoot =
      'test/binaries/candidates/pocket-tanks-installer/installed/';
    const littleFighter2Root =
      'test/binaries/candidates/little-fighter-2-installer/installed/';
    const icyTowerRoot = 'test/binaries/candidates/icy-tower/installed/';
    const snoodRoot = 'test/binaries/candidates/snood/installed/';
    const ricochetXtremeRoot = 'test/binaries/candidates/reflexive-ricochet-xtreme/';
    const alienShooterRoot = 'test/binaries/candidates/reflexive-alien-shooter/';
    const collapseCrunchRoot = 'test/binaries/candidates/reflexive-collapse-crunch/';
    const zumaDeluxeRoot = 'test/binaries/candidates/reflexive-zuma-deluxe/';
    const crimsonlandRoot = 'test/binaries/candidates/reflexive-crimsonland/';
    const spelunkyClassicRoot = 'test/binaries/candidates/spelunky-classic/extracted/';
    const spelunkyClassicHdRoot = 'test/binaries/candidates/spelunky-classic-hd/extracted-1.1.7/';
    const braidDemoRoot = 'test/binaries/candidates/braid-demo/extracted/app/';
    const rudeAwakeningRoot = 'test/binaries/candidates/ags-rude-awakening/extracted/';
    const kkriegerRoot = 'test/binaries/candidates/kkrieger-beta/';
    const elastoManiaRoot = 'test/binaries/candidates/elasto-mania/';
    const elastoManiaSwRoot = 'test/binaries/candidates/elasto-mania-sw/';
    // Separate arrow buttons, not a pad: holding gas on a pad leans the bike by
    // accident. Lean is under the left thumb, gas and brake under the right, so
    // both can be held together; up/down also walk the menus. Enter is only for
    // menus and "Play again", so a tap on the picture sends it, and the keyboard
    // (the name prompt, once) sits top-left, away from the thumbs.
    const elastoTouchControls = () => ({
      keyboardCorner: 'tl',
      zones: [{ vk: 0x0D, title: 'OK', rect: { x: 0, y: 0, w: 1, h: 1 } }],
      buttons: [
        { vk: 0x25, icon: 'arrow-left', iconSize: 30, title: 'Lean left', pos: 'bl', width: 72, height: 72 },
        { vk: 0x27, icon: 'arrow-right', iconSize: 30, title: 'Lean right', pos: 'bl', width: 72, height: 72 },
        // br rows fill from the right edge.
        { vk: 0x28, icon: 'arrow-down', iconSize: 30, title: 'Brake', pos: 'br', width: 72, height: 72 },
        { vk: 0x20, label: 'Turn', pos: 'br', width: 72, height: 72 },
        { vk: 0x26, icon: 'arrow-up', iconSize: 30, title: 'Gas', pos: 'br', row: 1, width: 72, height: 72 },
      ],
    });
    const jardinainsRoot = 'test/binaries/candidates/jardinains/installed/';
    const nethackRoot = 'test/binaries/candidates/nethack-win32/';
    const qbobRoot = 'test/binaries/candidates/qbob/';
    const scummvmFotaqRoot = 'test/binaries/candidates/scummvm-fotaq/';
    // The tree the demo's own MSI installer writes (Sierra\Arcanum Preview),
    // captured from a run of Setup.exe; see test/candidate-corpus/manifest.json.
    const arcanumDemoRoot = 'test/binaries/candidates/arcanum-demo/';
    const tetrinetRoot = 'test/binaries/candidates/tetrinet/';
    const moorhuhnRoot = 'test/binaries/candidates/moorhuhn/';
    const moorhuhn2Root = 'test/binaries/candidates/moorhuhn-2/';
    const moorhuhnWinterRoot = 'test/binaries/candidates/moorhuhn-winter/';
    const moorhuhn3Root = 'test/binaries/candidates/moorhuhn-3/';
    const moorhuhnTennisRoot = 'test/binaries/candidates/moorhuhn-tennis/installed/';
    // Every Moorhuhn shooter (1, Gallinelle, 2, Winter, 3) reloads on the
    // right button and draws its shells in the same bottom-right strip
    // (measured 2026-09-28 from a round of each), so the zone lies over them:
    // tapping the ammunition reloads it. A fresh object per entry, so no two
    // apps share one config.
    const moorhuhnReloadZone = () => ({ mouseButton: 2, label: 'Reload',
      rect: { x: 0.64, y: 0.86, w: 0.36, h: 0.14 } });
    // Need for Speed II/III drive on the arrow keys: Up is gas, Down brake,
    // Left/Right steer, Space the handbrake; the menus take the same arrows
    // plus Enter and Esc. Every driving key is held while the finger is down
    // (the default), because the game polls key state per frame. A fresh
    // object per entry, so no two apps share one config.
    // The left thumb gets a full 8-way pad, not two steer buttons: a diagonal
    // holds gas (or brake) and a turn together, and the same pad walks the
    // menus. Gas/Brake stay on the right for two-thumb driving; the pad and
    // a button holding one vk are reference-counted, not fought over.
    const nfsTouchControls = () => ({
      screenAnchored: true,
      dpad: { pos: 'bl', ways: 8 },
      buttons: [
        // br rows are row-reverse: the first button sits at the right edge.
        { vk: 0x26, label: 'Gas', pos: 'br', width: 96, height: 96 },
        { vk: 0x28, label: 'Brake', pos: 'br', width: 80, height: 80 },
        { vk: 0x20, label: 'Handbrake', pos: 'br', row: 1 },
        // Both menu keys top-left: top-right is the shell's own close chip.
        { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
        { vk: 0x0D, label: 'Enter', pos: 'tl', hold: false },
      ],
    });
    // The same shape for every other driving game, filled from the game's own
    // default keys (each entry cites its re-notes): an 8-way pad bottom-left
    // whose directions may be renamed (numpad steering, driving keys held
    // together with the menu arrows) or dropped (a pad that only steers), Gas
    // and Brake large at the right edge, the game's extras on the row above,
    // Esc/Enter top-left. Every key is held while the finger is down, the menu
    // keys included: these games poll key STATE per frame (most through
    // DirectInput GetDeviceState, which renderer.handleKeyDown feeds), and a
    // one-shot button's down+up in the same tick can fall between two polls
    // and never be seen as down. A held tap spans several game frames.
    // Fresh object per call.
    const drivingTouchControls = ({ pad = null, gas = 0x26, brake = 0x28, extras = [] } = {}) => ({
      screenAnchored: true,
      dpad: pad ? { pos: 'bl', ways: 8, vks: pad } : { pos: 'bl', ways: 8 },
      buttons: [
        { vk: gas, label: 'Gas', pos: 'br', width: 96, height: 96 },
        { vk: brake, label: 'Brake', pos: 'br', width: 80, height: 80 },
        ...extras.map(([vk, label]) => ({ vk, label, pos: 'br', row: 1 })),
        { vk: 0x1B, label: 'Esc', pos: 'tl' },
        { vk: 0x0D, label: 'Enter', pos: 'tl' },
      ],
    });
    const moorhuhn3Puzzle = name => {
      const root = 'test/binaries/candidates/moorhuhn-3-puzzles/' + name + '/';
      return {
        exe: root + 'setup.exe',
        files: ['bananistan.tmp', 'banner.jpg', 'bar.jpg', 'data.pck', 'index.scr',
          'loader.da_', 'pbin.da_', 'puzzle.pzl', 'sp.gif'].map(file => root + file),
        requiredFiles: true,
        // One frame is one board repaint pass. setup.exe is byte-identical in
        // all three packages. 0x40478c polls every loop and leaves at once
        // when nothing is dirty; 0x4047a2 is its draw path (DrawDibBegin,
        // the 8-row DrawDibDraw strips, DrawDibEnd), and 0x404872, after
        // DrawDibEnd, fires once per pass (docs/re-notes/moorhuhn.md).
        perf: { logicalFrame: { label: 'FRAME', address: 0x004047a2, verifier: 0x00404872 } },
      };
    };

    // Local-only trees extracted from the verified Archive.org Windows 98
    // A-D demo/shareware collection documented in test/binaries/SOURCES.md.
    // tools/gen-win98-games-a-d-manifests.js inventories each ignored tree
    // so the browser mounts the same working directory as the CLI harness.
    const win98GamesADRoot = 'test/binaries/win98-games-a-d/';
    const dungeonSiegeDemoRoot = win98GamesADRoot + 'DungeonSiege demo-D3D/extracted/';
    const curseMonkeyIslandRoot = win98GamesADRoot +
      'Curse of Monkey Island demo-SW/';
    // Installed by tools/install-atomic-bomberman-demo.js from archive.org.
    const atomicBombermanJuneRoot = win98GamesADRoot +
      'Atomic Bomberman Demo-archive/installed/';
    const brokenSwordRoot = win98GamesADRoot + 'Broken_Sword_demo-SW/installed/';
    const dungeonKeeperRoot = win98GamesADRoot +
      'Dungeon Keeper Demo-SWonly/installed/';
    const darkstoneRoot = win98GamesADRoot + 'DarkstoneDemo-D3D/installed/';
    const anno1602Root = win98GamesADRoot + 'Anno1602-demo-SW/extracted/';
    const driverDemoRoot = win98GamesADRoot + 'Driver-Demo-Glide-D3D/installed/';
    const cmr2DemoRoot = win98GamesADRoot + 'Colin-Mcrae-Rally2-demo-D3D/extracted/';
    const populousTbRoot =
      'test/binaries/candidates/populous-the-beginning-demo/extracted/';
    const redAlert95DemoRoot = win98GamesADRoot + 'CnC-Red Alert Demo-SW/INSTALL/';
    const dieByTheSwordDemoRoot = win98GamesADRoot + 'Die by the sword demo-SW+Glide/';
    const darkColonyDemoRoot = win98GamesADRoot + 'DarkColony-MagDemo-SW/';
    const atlantisDemoRoot = win98GamesADRoot + 'ATLANTIS demo SW/';
    const darkReignDemoRoot = win98GamesADRoot + 'Dark Reign-SWonlyProbablyMaybeD3D/DATA/';
    const colinMcRaeDemoRoot = win98GamesADRoot + 'ColinMcrae-Rally1-Demo/SETUP/';
    const carmageddon2DemoRoot = win98GamesADRoot + 'Carmageddon2Demo-D3D-Glide/installed/';
    const avpAlienDemoRoot = win98GamesADRoot + 'Alien vs Predator - Alien demo-D3D/extracted/';
    const avpMarineDemoRoot = win98GamesADRoot + 'Alien vs Predator-MarineDemo-D3D/';
    const alphaCentauriDemoRoot = win98GamesADRoot + 'Alpha Centauri demo-SW/programs/';
    const freespaceDemoRoot = win98GamesADRoot + 'Descent-Freespace demo-SW/installed/';
    const darkEarthDemoRoot = win98GamesADRoot + 'Dark_Earth_demo-NeedMountedCD-SW/';
    const descent3DemoRoot = win98GamesADRoot + 'Descent3 demo10-installed/installed/games/descent3demo/';
    const diehardDemoRoot = win98GamesADRoot + 'Diehard-nakatomi-demo-installed/program files/fox/die hard nakatomi plaza demo/';
    const drakanDemoRoot = win98GamesADRoot + 'DrakanOrderOfTheFlameDemoD3D-installed/drakan demo/';
    const braveheartDemoRoot = win98GamesADRoot + 'braveheart-demo-Glide-installed/braveheart covermount demo/';
    const anachronoxDemoRoot = win98GamesADRoot + 'Anachronox-Demo-SW-OpenGL-installed/anoxdemo/';
    const daikatanaDemoRoot = win98GamesADRoot + 'Daikatana demo-SW/installed/';
    const asghanDemoRoot = win98GamesADRoot + 'Asghan-demo-installed/';
    const deltaForceDemoRoot = win98GamesADRoot + 'Delta Force-demo-SWonly/installed/';
    const comancheGoldDemoRoot = win98GamesADRoot + 'Commanche Gold-DEMO-SW/installed/';
    const comancheGoldDemoDir = 'c:\\program files\\novalogic\\comanche gold demo\\';
    const daytonaDemoRoot = win98GamesADRoot + 'DaytonaUSA Deluxe-SWonly/GAME/';
    const blood2DemoRoot = win98GamesADRoot + 'Blood2-demoD3D/Game/';
    const disciplesDemoRoot = win98GamesADRoot + 'Disciples demo SW/installed/';
    const commandosDemoRoot = win98GamesADRoot + 'Commandos demo-SWonly/installed/';
    const ageOfWondersDemoRoot = win98GamesADRoot + 'Age Of Wonders demo-SW/installed/';
    const ageOfWonders2DemoRoot = win98GamesADRoot + 'Age of Wonders2 demo-SW/extracted/';

    // Installed payload from Epic's original 1.23s shareware package. Keep it
    // localhost-only: the executable is useful as a fast-scrolling 8-bit
    // DirectDraw/Miles regression, but the bundled demo terms have not been
    // cleared for public deployment. Every game resource sits beside the exe.
    const jazz2DemoRoot =
      'test/binaries/candidates/jazz-jackrabbit-2-demo-installer/installed/';
    const jazz2DemoFiles = [
      'animssw.j2a banlist.lst boss2.j2b data.j2d diam2.j2t diamond.j2b',
      'dutch.j2s english.j2s filter.lst flash.j2e french.j2s funkyg.j2b',
      'german.j2s god.j2v godlq.j2v godsnd.j2v home.j2e intro.j2b',
      'intro.j2v introlq.j2v italian.j2s labrat.j2b labrat1n.j2t logo.j2v',
      'logolq.j2v menu.j2b monk.j2e order.j2b prince.j2e psych2.j2t',
      'rescue.j2e share.j2e share1.j2l share1.j2m share2.j2l share2.j2m',
      'share3.j2l share3.j2m sharect2.j2l sharectf.j2l sharetrs.j2l',
      'spanish.j2s uninst.j2',
    ].flatMap(group => group.split(' ')).map(name => jazz2DemoRoot + name);

    // Original demo installers kept as localhost-only compatibility probes.
    // Their payloads have not been extracted or cleared for deployment, so
    // the labels make it explicit that selecting one starts its setup program.
    const localDemoInstallerRoot = 'test/binaries/candidates/';
    // Touch layout for mouse-driven strategy, RPG and adventure games
    // (MOBILE-L4). The canvas already speaks mouse on a phone: tap clicks, a
    // finger that moves is a left-button drag (drag-select, drag-to-build),
    // and a long press is the right click (move order, inspect, cancel) --
    // verified message by message on Pharaoh in a 844x390 touch emulation
    // (scratch/runs/20261011T1225Z-mobile-l4-rts-w6). What a phone cannot do
    // is press Esc or hover at the screen edge, so every one of these gets:
    //   * an Esc pill and the keyboard pill (keyboardCorner) for anything else;
    //   * edgeInset, for games that scroll when the cursor sits at the edge: a
    //     touch released there would otherwise leave the map scrolling;
    //     Holding a finger on a side of the picture, or in the black bars
    //     beside it, scrolls that way (lib/browser-input.js);
    //   * scroll: a pad on the arrow keys, for games that scroll the map with
    //     them (each game's documented controls; checked on Pharaoh).
    //     scroll: 'edge' is a pad of arrows that holds the cursor on a side
    //     instead, for a game with no scroll keys (Caesar III);
    //   * buttons: the few hotkeys a session cannot do without;
    const mouseStrategyTouch = ({ scroll = false, edge = true, buttons = [] } = {}) => ({
      ...(edge ? { edgeInset: 8 } : {}),
      keyboardCorner: 'bl',
      ...(scroll ? { dpad: { pos: 'bl', ways: 8,
        ...(scroll === 'edge' ? { style: 'edge' } : {}) } } : {}),
      buttons: [
        { vk: 0x1b, label: 'Esc', pos: 'tl' },
        ...buttons.map((button, i) => ({ pos: 'br', row: i + 1, ...button })),
      ],
    });
    const seriousSamRoot = localDemoInstallerRoot + 'serious-sam-demo/';
    const simgolfDemoRoot = localDemoInstallerRoot +
      'simgolf-demo-installer/installed/';
    const reVoltDemoRoot = localDemoInstallerRoot + 're-volt-demo/installed/';
    const dethkarzDemoRoot = localDemoInstallerRoot + 'dethkarz-demo/installed/dethkarz/';
    const i76ArsenalDataRoot = localDemoInstallerRoot + 'i76-arsenal-demo/zip/Arsenal Files/Install/Data/';
    const rollcageDemoRoot = localDemoInstallerRoot + 'rollcage-demo/installed/rollcage/';
    const forsakenDemoRoot = localDemoInstallerRoot + 'forsaken-demo/installed/';
    const midtownTrialRoot = localDemoInstallerRoot + 'midtown-madness-trial/installed/';
    const outwarsTrialRoot = localDemoInstallerRoot + 'outwars-trial/installed/';
    const pharaohDemoRoot = localDemoInstallerRoot + 'pharaoh-demo/installed/';
    const kkndXtremeDemoRoot = 'scratch/game-media/kknd-demo-20261106/';
    const homeworldDemoRoot = localDemoInstallerRoot + 'homeworld-demo/installed/';
    const giantsDemoRoot = localDemoInstallerRoot + 'giants-demo/installed/';
    const mtm2TrialRoot = localDemoInstallerRoot + 'monster-truck-madness2-trial/installed/';
    const heretic2DemoRoot = localDemoInstallerRoot + 'heretic-2-demo/installed/';
    const hellbenderTrialRoot = localDemoInstallerRoot + 'hellbender-trial/installed/';
    const expendableDemoRoot = localDemoInstallerRoot + 'expendable-demo/installed/';
    const kingpinDemoRoot = localDemoInstallerRoot + 'kingpin-demo/installed/';
    const hexen2DemoRoot = localDemoInstallerRoot + 'hexen-2-demo/installed/';
    const shogoDemoRoot = localDemoInstallerRoot + 'shogo-demo/installed/shogodemo/';
    const slaveZeroDemoRoot = localDemoInstallerRoot + 'slave-zero-demo/installed/Slave Zero/';
    const mdk2DemoRoot = localDemoInstallerRoot + 'mdk2-demo/installed/mdk2demo/';
    const sinDemoRoot = localDemoInstallerRoot + 'sin-demo/installed/';
    const sofDemoRoot = localDemoInstallerRoot + 'soldier-of-fortune-demo/installed/';
    const starlancerDemoRoot = localDemoInstallerRoot + 'starlancer-demo/installed/';
    const simcity2000DemoRoot = localDemoInstallerRoot +
      'simcity-2000-demo/installed/';
    const simcity2000NetRoot = localDemoInstallerRoot +
      'simcity-2000-network-edition-demo/';
    const civ2Win16Root = localDemoInstallerRoot + 'civilization-2-win16/';
    const civ2MgeRoot = localDemoInstallerRoot + 'civilization-2-mge-win32/';
    const mythRoot = localDemoInstallerRoot + 'myth-the-fallen-lords/';
    const morrowindRoot = localDemoInstallerRoot + 'morrowind/';
    const dune2000Root = localDemoInstallerRoot + 'dune2000-de/';

    // Official Baldur's Gate previews prepared by the pinned local-only
    // candidate-corpus recipes. Preserve their installed directory layout:
    // Infinity resolves KEY/BIF resources through the C:\ aliases in each INI.
    const infinityTreeFiles = (root, names) => names.trim().split(/\s+/).map(name => ({
      url: root + name,
      vfsPath: 'c:\\' + name.replace(/\//g, '\\'),
    }));
    // Game Maker corpus (test/binaries/SOURCES.md; local only unless an id is in
    // DESKTOP_APPS).
    const gmCorpusRoot = 'test/binaries/candidates/';
    // The GameMaker: Studio runner drops "<program folder>\" from a path, so
    // from a drive root (whose folder already ends in "\") it also eats the
    // first letter: config.ini was saved as onfig.ini. Run from a real folder,
    // and keep what the game writes to its Local AppData folder.
    const gmStudioApp = (dir, exe, names, saveDir) => ({
      exe: gmCorpusRoot + dir + '/extracted/' + exe,
      exeGuestPath: 'c:\\games\\' + saveDir + '\\' + exe,
      workingDirectory: 'c:\\games\\' + saveDir,
      dlls: [gmCorpusRoot + dir + '/extracted/D3DX9_43.dll'],
      files: names.split(' ').map(name => ({
        url: gmCorpusRoot + dir + '/extracted/' + name,
        vfsPath: 'c:\\games\\' + saveDir + '\\' + name,
      })),
      persistFiles: ['c:\\windows\\local settings\\application data\\' + saveDir + '\\*'],
    });
    // Measured 2027-01-01: closing the window writes nothing, the menu's Quit does.
    const saveFromGameMenu = 'To save, open the game\'s menu (Esc or Menu) and choose Quit.';
    // Arrows, Z and X are these games' default keys (their readmes); Z also
    // confirms in the menus and Esc pauses. Held keys: the runner polls state.
    const locomalitoTouchControls = (z, x, menu = 'Menu') => ({
      dpad: { pos: 'bl', ways: 8 },
      buttons: [
        { vk: 0x58, label: x, pos: 'br', width: 80, height: 80 },
        { vk: 0x5A, label: z, pos: 'br', width: 80, height: 80 },
        { vk: 0x1B, label: menu, pos: 'tl' },
      ],
    });
    const baldursGateNoninteractiveRoot = localDemoInstallerRoot +
      'baldurs-gate-noninteractive-demo/';
    const baldursGateNoninteractiveFiles = infinityTreeFiles(
      baldursGateNoninteractiveRoot,
      `CHITIN.KEY Chitin.ini Music/sst1.MUS Music/sst1/sst1a.acm
       NID.bif NID2.bif ReadMe.txt`);

    const baldursGateInteractiveRoot = localDemoInstallerRoot +
      'baldurs-gate-interactive-demo/installed-extracted/MinimumData/';
    // Everything used by its movies, menus, character creator, scripts, voices
    // and Candlekeep areas, plus the 37 MB of adaptive-music ACM stems below.
    const baldursGateInteractiveFiles = infinityTreeFiles(
      baldursGateInteractiveRoot,
      `Baldur.exe Baldur.ini CD1/Movies/MovieCD1.bif CD1/Movies/Movies.bif
       CD1/data/AREA2600.bif CD1/data/AREA260a.bif CD1/data/AREA2700.bif
       CD1/data/AREA2800.bif CD1/data/CHASound.bif CD1/data/CREAnim.bif
       CD1/data/CRESound.bif CD1/data/NPCSound.bif CD1/data/RndEncnt.bif
       Chitin.key Config.exe Keymap.ini Music/BC1.mus Music/BC2.mus
       Music/BD1.mus Music/BD2.mus Music/BF1.mus Music/BF2.mus Music/BL1.mus
       Music/BL2.mus Music/BP1.mus Music/BP2.mus Music/BW1.mus Music/CDay1.mus
       Music/CDay2.mus Music/CNite.mus Music/Chapter.mus Music/Dream.mus
       Music/Dung1.mus Music/Dung2.mus Music/Dung3.mus Music/FDay.mus
       Music/FNite.mus Music/Fort.mus Music/PDay.mus Music/Pnite.mus
       Music/TDay1.mus Music/TDay2.mus Music/TNite.mus Music/Tav1.mus
       Music/Tav2.mus Music/Tav3.mus Music/Tav4.mus Music/Temple.mus
       Music/Theme.mus Music/chants.mus Scripts/None.bs Scripts/cleric1.bs
       Scripts/cleric2.bs Scripts/cleric3.bs Scripts/cleric4.bs
       Scripts/default.bs Scripts/fighter1.bs Scripts/fighter2.bs
       Scripts/fighter3.bs Scripts/fighter4.bs Scripts/mage1.bs
       Scripts/mage2.bs Scripts/mage3.bs Scripts/mage4.bs Scripts/thief1.bs
       Scripts/thief2.bs Scripts/thief3.bs Scripts/thief4.bs
       Sounds/sndlist.txt data/ARMisc.bif data/Areas.bif data/CHAAnim.bif
       data/Creature.bif data/Default.bif data/Dialog.bif data/Effects.bif
       data/Gui.bif data/Items.bif data/OBJAnim.bif data/SFXSound.bif
       data/Spells.bif data/scripts.bif dialog.tlk luaAuto.cfg
       override/Splash1.bmp override/Splash2.bmp override/Splash3.bmp
       override/Splash4.bmp`);
    // The music stems are not optional: the .mus playlists above name them, and
    // with them absent the game asserts at character generation ("An Assertion
    // failed in D:\\Dev\\chitin\\ChVidPal.cpp at line number 1095") and exits to
    // the desktop -- every browser, phone or not, Threads on or off; the CLI
    // mounts the whole tree and never saw it (BG-FETCH-IS5-20261011). They load
    // eagerly ('.acm' is an eager extension): served STREAMED (httpRange) the
    // same assertion came back on the WebKit phone route, so whatever reads
    // them does not wait for a lazy fetch -- follow-up, not this fix.
    const baldursGateMusicStems = [
      ['Bc1', 'Bc1a1.ACM Bc1a2.ACM Bc1a3.ACM Bc1a4.ACM Bc1b1.ACM Bc1b2.ACM Bc1b3.ACM Bc1c1.ACM Bc1d1a.ACM Bc1d1.ACM Bc1d2a.ACM Bc1d2.ACM Bc1d3.ACM Bc1d4.ACM Bc1e1.ACM Bc1e2.ACM Bc1e3.ACM Bc1e4.ACM Bc1enda1.ACM Bc1enda4.ACM Bc1endb1.ACM Bc1endb2.ACM Bc1endb3.ACM Bc1endc1.ACM Bc1endd1.ACM Bc1endd2.ACM Bc1endd4.ACM Bc1ende1.ACM Bc1ende2.ACM Bc1ende4.ACM Bc1endf2.ACM Bc1endf4.ACM Bc1endg2.ACM Bc1endg3.ACM Bc1endh2.ACM Bc1endh3.ACM Bc1endh4.ACM Bc1f1.ACM Bc1f2.ACM Bc1f3.ACM Bc1f4.ACM Bc1g1.ACM Bc1g2.ACM Bc1g3.ACM Bc1h1.ACM Bc1h2.ACM Bc1h3.ACM Bc1h4.ACM Bc1i1.ACM'],
      ['Bd1', 'Bd1a1.ACM Bd1a2.ACM Bd1b1.ACM Bd1b2.ACM Bd1b3.ACM Bd1b4.ACM Bd1c1.ACM Bd1c2.ACM Bd1d1.ACM Bd1d2.ACM Bd1d3.ACM Bd1e1.ACM Bd1e2.ACM Bd1e3.ACM Bd1e4.ACM Bd1enda.ACM Bd1endb.ACM Bd1endc.ACM Bd1f1.ACM Bd1f2.ACM Bd1f3.ACM Bd1g1.ACM Bd1g2.ACM Bd1g3a.ACM Bd1g4a.ACM Bd1h1.ACM Bd1h2.ACM Bd1h3.ACM Bd1i12.ACM Bd1xa1.ACM'],
      ['Bf1', 'Bf1a1.ACM Bf1a2.ACM Bf1a3.ACM Bf1b1.ACM Bf1b2.ACM Bf1c1.ACM Bf1d1.ACM Bf1d2.ACM Bf1e1.ACM Bf1e2.ACM BF1endA.ACM BF1endB.ACM BF1endC.ACM BF1endD.ACM BF1endE.ACM BF1endF.ACM BF1endG.ACM Bf1f1.ACM Bf1f2.ACM Bf1f3.ACM Bf1g1.ACM Bf1g2.ACM Bf1g3.ACM Bf1h1.ACM Bf1h2.ACM Bf1i1.ACM Bf1i2.ACM Bf1i3.ACM Bf1j1.ACM Bf1j2.ACM Bf1j3.ACM Bf1j4.ACM Bf1j5.ACM'],
      ['Bl1', 'Bl1a1.ACM Bl1a3.ACM Bl1a4.ACM Bl1b1.ACM Bl1b2.ACM Bl1b3.ACM Bl1b4.ACM Bl1c1.ACM Bl1c2.ACM Bl1c3.ACM Bl1c4.ACM Bl1d1.ACM Bl1d2.ACM Bl1d3.ACM Bl1e1.ACM Bl1e2.ACM Bl1e3.ACM Bl1e4a.ACM Bl1enda1.ACM Bl1enda4.ACM Bl1endb1.ACM Bl1endb2.ACM Bl1endb3.ACM Bl1endc1.ACM Bl1ende4.ACM Bl1f1a.ACM Bl1f2.ACM Bl1f3.ACM Bl1f4.ACM Bl1g1.ACM Bl1g2.ACM Bl1g3.ACM Bl1h1.ACM Bl1h2.ACM Bl1xa4.ACM'],
      ['Bp1', 'Bp1a1.ACM Bp1a2.ACM Bp1a3.ACM Bp1b1.ACM Bp1b2.ACM Bp1b3.ACM Bp1c1.ACM Bp1c2.ACM Bp1d1.ACM Bp1d2.ACM Bp1d3.ACM Bp1enda1.ACM Bp1enda2.ACM Bp1endb1.ACM Bp1endb2.ACM Bp1endc2.ACM Bp1endd1.ACM Bp1endd2.ACM Bp1endz1.ACM'],
      ['Bw1', 'Bw1a1.ACM Bw1a3.ACM Bw1a4.ACM Bw1b1.ACM Bw1b2.ACM Bw1b3.ACM Bw1b4.ACM Bw1c1.ACM Bw1c2.ACM Bw1c3.ACM Bw1c4.ACM Bw1d1.ACM Bw1d2.ACM Bw1d3.ACM Bw1d4.ACM Bw1e1.ACM Bw1e2.ACM Bw1e3.ACM Bw1e4.ACM Bw1enda1.ACM Bw1enda3.ACM Bw1endb1.ACM Bw1endb2.ACM Bw1endb4.ACM Bw1endd3.ACM Bw1endd4.ACM Bw1ende1.ACM Bw1ende2.ACM Bw1endf1.ACM Bw1endf2.ACM Bw1f1.ACM Bw1f2.ACM Bw1g12.ACM Bw1h1.ACM Bw1h2.ACM'],
      ['CDay1', 'CDay1a.ACM'],
      ['CNite', 'CNitea.ACM'],
      ['Dung1', 'Dung1a.ACM'],
      ['FDay', 'FDaya.ACM'],
      ['FNite', 'FNitea.ACM'],
      ['Fort', 'Forta.ACM'],
      ['PDay', 'PDaya.ACM'],
      ['PNite', 'PNitea.ACM'],
      ['Tav1', 'Tav1a.acm'],
      ['Tav3', 'Tav3a.acm'],
      ['TDay1', 'TDay1a.ACM'],
      ['Temple', 'Templea.ACM'],
      ['Theme', 'Themea.ACM'],
      ['TNite', 'TNitea.ACM'],
    ];
    for (const [dir, names] of baldursGateMusicStems) {
      for (const file of infinityTreeFiles(baldursGateInteractiveRoot,
        names.split(' ').map(name => `Music/${dir}/${name}`).join(' '))) {
        baldursGateInteractiveFiles.push(file);
      }
    }

    const baldursGateChaptersRoot = localDemoInstallerRoot +
      'baldurs-gate-chapters-1-2-demo/installed-extracted/MinimumData/';
    const baldursGateChaptersFiles = infinityTreeFiles(
      baldursGateChaptersRoot,
      `Baldur.exe Baldur.ini Chitin.key Config.exe Keymap.ini
       Override/AutorunVE.BMP Override/StartVE.bmp Override/WorldMap.WMP
       Override/splash1.bmp Override/splash2.bmp Override/splash3.bmp
       Override/splash4.bmp Override/ws2_32a.dll Override/ws2helpa.dll
       cd1/data/AREA2300.bif cd1/data/AREA230A.bif cd1/data/AREA230b.bif
       cd1/data/AREA2600.bif cd1/data/AREA260a.bif cd1/data/AREA2700.bif
       cd1/data/AREA3300.bif cd1/data/AREA330a.bif cd1/data/AREA330b.bif
       cd1/data/AREA330c.bif cd1/data/AREA330d.bif cd1/data/AREA4800.bif
       cd1/data/AREA480X.bif cd1/data/AREA4900.bif cd1/data/AREA490X.bif
       cd1/data/AREA5400.bif cd1/data/AREA540a.bif cd1/data/AREA540b.bif
       cd1/data/AREA540c.bif cd1/data/AREA540d.bif
       cd1/movies/MovieCD1.bif cd1/movies/Movies.bif data/ARMisc.bif
       data/AreasVE.bif data/CHAAnim.bif data/CHASound.bif data/CREAnim.bif
       data/CRESound.bif data/Creature.bif data/Default.bif data/Dialog.bif
       data/Effects.bif data/Gui.bif data/Items.bif data/NPCSound.bif
       data/OBJAnim.bif data/SFXSound.bif data/Spells.bif data/scripts.bif
       dialog.tlk`);

    // These two official demos are deliberately localhost-only: their bundled
    // terms do not grant redistribution. The candidate fetcher prepares the
    // ignored trees below; no proprietary bytes enter a public deployment.
    const deusExDemoRoot = localDemoInstallerRoot + 'deus-ex-demo/installed/';
    const deusExDemoDlls = [
      'Window.dll', 'Core.dll', 'Engine.dll', 'WinDrv.dll', 'SoftDrv.dll',
      'D3DDrv.dll', 'Render.dll', 'Fire.dll', 'IpDrv.dll', 'Extension.dll',
      'ConSys.dll', 'DeusEx.dll', 'DeusExText.dll', 'Galaxy.dll',
    ].map(name => deusExDemoRoot + 'system/' + name.toLowerCase());
    // Renderer: D3DDrv at 32-bit colour in the page, SoftDrv on the CLI
    // (iniSetForHost). Measured 2026-12-10, headful Chrome on the M1, Threads,
    // Training walk, game frames/s median of 3 alternating 20 s runs
    // (scratch/runs/20261210T1740Z-deusex-d3d): D3DDrv 30.3, GlideDrv 22.8.
    // D3DDrv used to draw green and posterized because its stage-1 lightmap
    // was dropped; with that fixed it matches GlideDrv's picture. 32-bit,
    // because UE1's 16-bit 565 path truncates without dither and its gamma
    // ramp brightens the darks into green bands, as it does on real hardware.
    // The earlier run (scratch/runs/20261210T1500Z-unreal-renderers) had
    // SoftDrv 3.9 and GlideDrv on the software executor 2.4; OpenGlDrv now
    // loads too (it ran out of virtual memory before 2026-12-10). The CLI has
    // no WebGL, so SoftDrv stays the CLI's renderer. MeTaL and SGL have no
    // backend. Every other renderer's
    // DLL is mounted beside its .int below: UE1 loads the device class from
    // the guest's own C:\System, and the page has no host disk to fall back
    // on the way the CLI does, so GlideDrv "exited in the page" (Assertion
    // failed: RenDev) only because GlideDrv.dll was never mounted.
    const ue1Renderer = device => ({
      GameRenderDevice: device, WindowedRenderDevice: device, RenderDevice: device,
    });
    const deusExIniSet = {
      'Engine.Engine': ue1Renderer('SoftDrv.SoftwareRenderDevice'),
      // Fullscreen, like the other DirectX games: the page shows the display
      // mode, and UE1's GlideDrv cannot draw into a window at all.
      'WinDrv.WindowsClient': { StartupFullscreen: 'True' },
    };
    // UE1 resolves packages beside the executable at C:\ and its content in
    // sibling directories such as C:\Maps. Keep exactly that installed view.
    const deusExDemoFiles = [
      `ConSys.u Core.int Core.u D3DDrv.int DefUser.ini Default.ini DeusEx.ini
       DeusEx.int DeusEx.u DeusExCharacters.u DeusExConAudioAIBarks.u
       DeusExConAudioMission00.u DeusExConAudioMission01.u DeusExConText.u
       DeusExConversations.u DeusExDeco.u DeusExItems.u DeusExSounds.u
       DeusExText.u DeusExUI.u Engine.int Engine.u Extension.u Fire.u
       Galaxy.int GlideDrv.dll GlideDrv.int IpDrv.int IpDrv.u IpServer.int
       IpServer.u MeTaLDrv.dll MeTaLDrv.int OpenGlDrv.dll OpenGlDrv.ini
       OpenGlDrv.int SGLDrv.dll SGLDrv.int Setup.int SoftDrv.int Startup.int User.ini WinDrv.int
       Window.int`,
    ].flatMap(group => group.trim().split(/\s+/))
      .map(name => ({
        // User.ini (and DefUser.ini, its source when absent and for the
        // controls menu's Reset) is the shipped file with modern keys: C/Ctrl
        // crouch, E use (= right click), R reload, Z lean right.
        url: /^(Def)?User\.ini$/.test(name) ? 'lib/deusex-modern-controls.ini'
          : deusExDemoRoot + 'system/' + name.toLowerCase(),
        vfsPaths: ['c:\\' + name, 'c:\\System\\' + name],
        ...(name === 'DeusEx.ini' ? {
          iniSet: deusExIniSet,
          browserIniSet: {
            'Engine.Engine': ue1Renderer('D3DDrv.D3DRenderDevice'),
            'WinDrv.WindowsClient': {
              StartupFullscreen: 'True', FullscreenColorBits: '32', WindowedColorBits: '32',
            },
          },
        } : {}),
      }))
      .concat([
        `Maps/00_Training.dx Maps/00_TrainingCombat.dx
         Maps/00_TrainingFinal.dx Maps/01_NYC_UNATCOHQ.dx
         Maps/01_NYC_UNATCOIsland.dx Maps/DX.dx Maps/DXOnly.dx Maps/Entry.dx
         Help/Logo.bmp Help/LogoSmall.bmp
         Music/Credits_Music.umx Music/LibertyIsland_Music.umx
         Music/Title_Music.umx Music/Training_Music.umx Music/UNATCO_Music.umx
         Sounds/Ambient.uax Sounds/MoverSFX.uax`,
        `Textures/Area51Textures.utx Textures/BatteryPark.utx Textures/BobPage.utx
         Textures/Catacombs.utx Textures/Cmd_Tunnels.utx Textures/Constructor.utx
         Textures/CoreTexBrick.utx Textures/CoreTexCeramic.utx
         Textures/CoreTexConcrete.utx Textures/CoreTexDetail.utx
         Textures/CoreTexFoliage.utx Textures/CoreTexGlass.utx
         Textures/CoreTexMetal.utx Textures/CoreTexMisc.utx
         Textures/CoreTexPaper.utx Textures/CoreTexSky.utx
         Textures/CoreTexStone.utx Textures/CoreTexTextile.utx
         Textures/CoreTexTiles.utx Textures/CoreTexWallObj.utx
         Textures/CoreTexWood.utx Textures/DXFonts.utx Textures/Effects.utx
         Textures/HK_MJ12Lab.utx Textures/InfoPortraits.utx
         Textures/Mobile_Camp.utx Textures/NYCBar.utx Textures/NewYorkCity.utx
         Textures/OceanLab.utx Textures/Palettes.utx Textures/Paris.utx
         Textures/Render.utx Textures/Rocket.utx Textures/Supertanker.utx
         Textures/UNATCO.utx Textures/V_Com_Center.utx`,
      ].flatMap(group => group.trim().split(/\s+/)).map(name => ({
        url: deusExDemoRoot + name.toLowerCase(),
        vfsPath: 'c:\\' + name.replace(/\//g, '\\'),
      })));

    // Authentic installer-produced trees for local Unreal compatibility
    // probes. Special has no OpenGLDrv.dll and uses its software renderer;
    // UT2003/2004 keep Setup's D3DDrv and run on the D3D8 layer.
    const unrealSpecialDemoRoot = localDemoInstallerRoot +
      'unreal-special-edition/installed/';
    const ut2003DemoRoot = localDemoInstallerRoot +
      'unreal-tournament-2003-demo/installed/';
    const ut2004DemoRoot = localDemoInstallerRoot +
      'unreal-tournament-2004-demo/installed/';
    // tools/fetch-candidate-corpus.js writes each candidate's manifest at the
    // candidate ROOT (urls 'installed/...', files at c:\<path under installed>,
    // exe left out). The exe and its seed DLLs then belong in c:\system, the
    // directory the games run from; reading installed/ instead found no
    // manifest on a fresh fetch and UT2004 threw at batch 14.
    const unrealCandidateManifest = id =>
      localDemoInstallerRoot + id + '/.wine-assembly-browser.json';
    // Its own Setup.exe's install; the manifest is written by
    // tools/gen-tree-manifest.js with --exe=System/UnrealTournament.exe.
    const ut348DemoRoot = localDemoInstallerRoot +
      'unreal-tournament-348-demo/extracted/';

    const icewindDaleDemoRoot = localDemoInstallerRoot +
      'icewind-dale-demo/installed/';
    const icewindDaleGuestDirectory = 'c:\\program files\\black isle\\icewind dale demo';
    const icewindDaleInstallerRoot = localDemoInstallerRoot +
      'icewind-dale-demo/icewind_dale_eng_demo/';
    const icewindDaleInstallerFiles = [
      'AUTORUN.DAT', 'AUTORUN.EXE', 'AUTORUN.INF', 'DATA.TAG',
      'ICEWIND.ICO', 'README.TXT', 'SETUP.INI', '_INST32I.EX_',
      '_ISDel.exe', '_Setup.dll', '_sys1.cab', '_sys1.hdr',
      '_user1.cab', '_user1.hdr', 'data1.cab', 'data1.hdr',
      'lang.dat', 'layout.bin', 'os.dat', 'setup.ins', 'setup.lid',
      ...['cfgmgr32.dll', 'directx.cab', 'directx.inf', 'dsetup.dll',
        'dsetup32.dll', 'dxsetup.exe', 'setupapi.dll'].map(n => 'DirectX/' + n),
      ...['AR100A.cbf', 'AR100B.cbf', 'AR100C.cbf', 'AR100D.cbf',
        'AR120X.cbf', 'AR2000.cbf', 'AR200A.cbf', 'AR200B.cbf',
        'AR210A.cbf', 'AR210B.cbf', 'AR210C.cbf', 'AR210D.cbf',
        'AR3000.cbf', 'AR3001.cbf', 'AR3101.cbf', 'AR3201.cbf',
        'AR3301.cbf', 'AR3401.cbf', 'AR3501.cbf', 'AR3502.cbf',
        'AR3503.cbf', 'CREmani.cbf', 'CREmgve.cbf', 'CREmaru.cbf',
        'IWDCD.2', 'MVEfile1.bif', 'MVEfile2.bif'].map(n => 'CD2/Data/' + n),
    ].map(name => ({ url: icewindDaleInstallerRoot + name, vfsPath: 'c:\\' + name }));
    // The original installer writes the complete game under Program Files.
    // Keep its KEY, INI, Override and compressed archives byte-for-byte; the
    // local manifest is generated only from its ordinary completed VFS export.
    const icewindDaleDemoFiles = icewindDaleInstallerFiles
      .filter(file => file.url.startsWith(icewindDaleInstallerRoot + 'CD2/'))
      .map(file => {
        const name = file.url.slice(icewindDaleInstallerRoot.length).replace(/\//g, '\\');
        return { url: file.url, vfsPaths: [
          'c:\\' + name, 'd:\\' + name, 'd:\\data\\' + name.split('\\').pop(),
        ] };
      });

    // Payload produced by the original Half-Life Uplink InstallShield setup.
    // The launcher opens everything relative to C:\ and loads its renderer and
    // game DLLs by name after boot, so keep the installed layout intact.
    const halfLifeUplinkRoot = localDemoInstallerRoot +
      'half-life-uplink-installer/installed/';
    const halfLifeUplinkFiles = [
      // These are LoadLibrary modules, not permanent EXE imports. Preloading
      // them pins their globals across GoldSrc's renderer restart, leaving
      // old cvar strings pointing into a reinitialized zone allocator.
      `hw.dll sw.dll hl_res.dll a3dapi.dll
       hldemo.dat logo.bmp readme.txt valve.ico
       media/intro.avi media/uplink.avi
       media/launch_deny1.wav media/launch_deny2.wav
       media/launch_dnmenu1.wav media/launch_glow1.wav
       media/launch_select1.wav media/launch_select2.wav media/launch_upmenu1.wav`,
      `valve/pak0.pak valve/cached.wad valve/decals.wad valve/gfx.wad
       valve/dlls/hl.dll valve/cl_dlls/client.dll
       valve/credits.txt valve/default.cfg valve/language.cfg valve/liblist.gam
       valve/settings.scr valve/skill.cfg valve/titles.txt valve/valve.rc`,
      `media/order/default.html media/order/default.ico
       media/order/images/arrow.gif media/order/images/box.gif
       media/order/images/box_small.gif media/order/images/bridge.gif
       media/order/images/cgw.gif media/order/images/creature.jpg
       media/order/images/e3award.jpg media/order/images/experience.gif
       media/order/images/gordon.gif media/order/images/gordon_tall.gif
       media/order/images/gordonclose.gif media/order/images/goty.gif
       media/order/images/grayblur.jpg media/order/images/grayblur2.jpg
       media/order/images/halflife.gif media/order/images/hgrunts.jpg
       media/order/images/multiplayer.jpg media/order/images/orangeblur.jpg
       media/order/images/orangeblur2.jpg media/order/images/orangeblurdark.jpg
       media/order/images/redblur.jpg media/order/images/screen1.jpg
       media/order/images/screenstrip.jpg media/order/images/sniper.gif
       media/order/images/solds.gif media/order/images/stars.gif
       media/order/images/surface.jpg media/order/images/usa_today.gif
       media/order/images/weapon.jpg media/order/images/worldcraft.jpg
       media/order/images/xen.jpg`,
    ].flatMap(group => group.trim().split(/\s+/)).map(name => ({
      url: halfLifeUplinkRoot + name,
      vfsPath: 'c:\\' + name.toLowerCase().replace(/\//g, '\\'),
    })).concat([{
      // valve.rc comments out its default.cfg line, so the first-run payload
      // starts with no bindings at all. Seed config.cfg -- which the engine
      // rewrites on quit -- with the installer's complete default.cfg plus
      // the modern keys it lacks (C crouch, E use); persistFiles keeps the
      // player's own rewritten copy.
      url: 'lib/halflife-modern-controls.ini',
      vfsPath: 'c:\\valve\\config.cfg',
    }, {
      // valve.rc does run autoexec.cfg but never execs config.cfg (hw.dll only
      // names it to write it), so autoexec.cfg loads it.
      url: 'lib/halflife-autoexec.ini',
      vfsPath: 'c:\\valve\\autoexec.cfg',
    }]);

    // Quake II's official self-extractor is also a ZIP, so local setup can
    // expose the actual software-rendered game instead of its blocked stub.
    const warcraft3DemoRoot = localDemoInstallerRoot + 'warcraft3-demo/';
    const warcraft3DemoFiles = [
      { url: warcraft3DemoRoot + 'war3.mpq', vfsPath: 'c:\\war3.mpq' },
      { url: warcraft3DemoRoot + 'Maps/(4)Deadlock.w3m',
        vfsPath: 'c:\\Maps\\(4)Deadlock.w3m' },
    ].concat([
      'Mssfast.m3d', 'Mssdolby.m3d', 'Msseax2.m3d', 'Mp3dec.asi', 'Reverb3.flt',
    ].map(name => ({ url: warcraft3DemoRoot + 'redist/miles/' + name,
      vfsPath: 'c:\\redist\\miles\\' + name })));

    const quake2DemoRoot = localDemoInstallerRoot +
      'quake-2-demo-installer/installed-extracted/Install/Data/';
    // Quake III Arena demo 1.11: the original Installer VISE package run in the
    // emulator, its c:\Q3Ademo tree exported from the VFS (manifest written by
    // tools/gen-installed-manifest.js). Route in docs/re-notes/quake3-demo.md.
    const quake3DemoRoot = localDemoInstallerRoot + 'quake-3-arena-demo-installer/installed/';
    const quake2GameDll = quake2DemoRoot + 'baseq2/gamex86.dll';
    const quake2RefSoft = quake2DemoRoot + 'ref_soft.dll';
    const quake2RefGl = quake2DemoRoot + 'ref_gl.dll';
    const quake2DemoFiles = [
      {
        url: quake2GameDll,
        vfsPaths: ['c:\\baseq2\\gamex86.dll', 'c:\\gamex86.dll'],
      },
      { url: quake2DemoRoot + 'baseq2/pak0.pak', vfsPath: 'c:\\baseq2\\pak0.pak' },
      { url: 'lib/quake2-modern-controls.ini', vfsPath: 'c:\\baseq2\\config.cfg' },
      // Published, so these two go wherever the game goes: id's demo license
      // requires the first to accompany it (§3), and the second says where
      // the files came from -- id's own installer, with its hashes.
      { url: quake2DemoRoot + 'DOCS/license.txt', vfsPath: 'c:\\docs\\license.txt' },
      { url: 'lib/quake2-demo-source.txt', vfsPath: 'c:\\docs\\source.txt' },
      quake2RefSoft,
      quake2RefGl,
      // The player models ship loose beside the pak, not inside it. Without
      // them every OTHER player in a deathmatch is ref_gl's null model -- a
      // shaded diamond -- while gibs (models/objects/, in the pak) look fine,
      // and Player Setup has no model or skin to show.
      ...[
        ['male', ['cipher', 'claymore', 'flak', 'grunt', 'howitzer', 'major',
          'nightops', 'pointman', 'psycho', 'rampage', 'razor', 'recon', 'scout',
          'sniper', 'viper']],
        ['female', ['athena', 'brianna', 'cobalt', 'doomgal', 'ensign', 'jezebel',
          'jungle', 'lotus', 'stiletto', 'venus', 'voodoo']],
      ].flatMap(([model, skins]) => [
        'tris.md2', 'weapon.md2', 'weapon.pcx',
        ...(model === 'male' ? ['skin.pcx'] : []),
        ...skins.flatMap(skin => [skin + '.pcx', skin + '_i.pcx']),
      ].map(name => ({
        url: quake2DemoRoot + 'baseq2/players/' + model + '/' + name,
        vfsPath: 'c:\\baseq2\\players\\' + model + '\\' + name,
      }))),
    ];

    // The Heroes III InstallShield cabinet can likewise be unpacked without
    // running setup. This demo builds two malformed initial resource paths
    // when no installed AppPath exists, so alias its LODs at those paths too.
    const heroes3DemoRoot = localDemoInstallerRoot +
      'heroes-3-demo-installer/installed-extracted/Program_Files/';
    const heroes3DemoFiles = [
      'BINKW32.DLL', 'MP3DEC.ASI', 'MSS32.DLL', 'SMACKW32.DLL',
    ].map(name => heroes3DemoRoot + name).concat([
      {
        url: heroes3DemoRoot + 'Data/H3BITMAP.LOD',
        vfsPaths: ['c:\\data\\h3bitmap.lod', 'c:\\datah3bitmap.lod'],
      },
      {
        url: heroes3DemoRoot + 'Data/H3SPRITE.LOD',
        vfsPaths: ['c:\\data\\h3sprite.lod', 'c:\\datah3sprite.lod'],
      },
      {
        url: heroes3DemoRoot + 'Data/HEROES3.SND', vfsPath: 'c:\\data\\heroes3.snd',
        size: 13215944, httpRange: true,
        // Warm the four chunks measured at map entry, walking and pickup
        // first, then pin the remaining chunks for first-heard sounds.
        preloadRanges: {
          schemaVersion: 1, size: 13215944, when: 'background',
          ranges: [
            [9270164, 9317784], [6942060, 6977952], [4488252, 4529816],
            [12043952, 12091572], [6682484, 6716248], [12484640, 12494468],
            [0, 13215944],
          ],
        },
      },
      { url: heroes3DemoRoot + 'Data/VIDEO.VID', vfsPath: 'c:\\data\\video.vid' },
      { url: heroes3DemoRoot + 'Maps/H3demo.h3m', vfsPath: 'c:\\maps\\h3demo.h3m' },
      ...[
        'StrongHold.mp3', 'Surrender Battle.mp3', 'WATER.MP3',
        'Win Scenario.mp3', 'Retreat Battle.mp3', 'UltimateLose.mp3',
        'LoseCombat.mp3', 'Defend Castle.mp3', 'Win Battle.mp3',
        'LoseCastle.mp3', 'MAINMENU.MP3', 'DIRT.MP3', 'COMBAT01.MP3',
        'AITHEME0.MP3',
      ].map(name => ({
        url: heroes3DemoRoot + 'MP3/' + name,
        vfsPath: 'c:\\mp3\\' + name,
      })),
    ]);

    // The outer Heroes III package can only hand off to Setup.exe via a new
    // process, which Wine Assembly intentionally does not spawn. Setup.exe in
    // turn unpacks this real InstallShield engine. Keep that deterministic
    // second-stage engine beside the original Disk1 payload so selecting the
    // installer reaches the same Welcome wizard without crossing either
    // single-process boundary.
    const heroes3InstallerRoot = localDemoInstallerRoot +
      'heroes-3-demo-installer/';
    const heroes3InstallerEngineRoot = heroes3InstallerRoot +
      'installer-engine/';
    const heroes3InstallerDiskRoot = heroes3InstallerRoot +
      'installer-files/Disk1/';
    const heroes3InstallerFiles = [
      '_INST32I.EX_', 'Setup.exe', 'lang.dat', 'DATA.TAG', '_sys1.hdr',
      'setup.ins', '_user1.hdr', 'SETUP.INI', 'setup.lid', 'data1.cab',
      '_Setup.dll', '_sys1.cab', '_ISDel.exe', '_user1.cab', 'data1.hdr',
      'layout.bin', 'os.dat',
    ].map(name => ({
      url: heroes3InstallerDiskRoot + name,
      vfsPath: 'c:\\' + name,
    })).concat([
      heroes3InstallerEngineRoot + 'zdatai51.dll',
      heroes3InstallerEngineRoot + '_wutl951.dll',
    ]);

    // Payload produced by Blizzard's original Diablo II Shareware setup. The
    // EXE dynamically loads the renderer/game DLL graph by basename, while the
    // MPQs and locale file are opened from the working directory. Preload the
    // selected DirectDraw graph; leave the mutually exclusive D3D/GDI/Glide
    // renderers as ordinary files so they consume a module slot only if the
    // game actually selects one of them (as on Win98).
    const diablo2DemoRoot = localDemoInstallerRoot +
      'diablo-2-demo-installer/installed-extracted/';
    const diablo2DemoDlls = [
      'd2cmp.dll', 'd2lang.dll', 'd2net.dll', 'd2sound.dll', 'd2win.dll',
      'd2gfx.dll', 'd2ddraw.dll',
      'binkw32.dll', 'smackw32.dll', 'ijl11.dll', 'storm.dll', 'fog.dll',
    ].map(name => diablo2DemoRoot + name);
    const diablo2DemoFiles = [
      'd2.lng', 'd2direct3d.dll', 'd2gdi.dll', 'd2glide.dll',
      'd2char.mpq', 'd2data.mpq', 'd2music.mpq', 'd2sfx.mpq',
      'd2speech.mpq', 'patch_d2.mpq', 'd2readme.htm', 'license.txt',
    ].map(name => diablo2DemoRoot + name);

    // Payload copied by the authentic GTA2 InstallShield wizard. Its license
    // permits playing the demo but does not grant site redistribution; the
    // owner chose to publish it anyway (2026-11-24, tools/deploy-berrry.js
    // PUBLISHABLE_OUTSIDE_BINARIES). The files stay out of git.
    const gta2DemoRoot = localDemoInstallerRoot +
      'gta2-demo/installed/Program_Executable_Files/';
    const gta2DemoTree = `
      3dfx.dll D3DPoly.dll DMAGlide.dll Dmavideo.dll Polygon.dll d3ddll.dll
      data/Audio/FSTYLE.RAW data/Audio/FSTYLE.SDT data/Audio/bil.lst
      data/Audio/bil.raw data/Audio/bil.sdt data/Audio/dmaudio.dma
      data/Audio/fstyle.lst data/Keyboard/ENG_KB.cfg data/Keyboard/FRE_KB.cfg
      data/Keyboard/GER_KB.cfg data/Keyboard/ITA_KB.cfg
      data/Keyboard/POR_KB.cfg data/Keyboard/SPA_KB.cfg data/bob_e.gxt
      data/e.gxt data/frontend/1.tga data/frontend/1_Options.tga
      data/frontend/1_Play.tga data/frontend/1_Quit.tga data/frontend/2.tga
      data/frontend/2_Bonus1.tga data/frontend/2_Bonus2.tga
      data/frontend/2_Bonus3.tga data/frontend/2_League.tga
      data/frontend/2_Level1.tga data/frontend/2_Level2.tga
      data/frontend/2_Level3.tga data/frontend/2_Name.tga
      data/frontend/2_Restart.tga data/frontend/3.tga
      data/frontend/3_Tables.tga data/frontend/Credits.tga
      data/frontend/DemoInfo.tga data/frontend/GameComplete.tga
      data/frontend/LevelComplete.tga data/frontend/MPLose.tga
      data/frontend/Mask.tga data/frontend/Mask2.tga data/frontend/Mask3.tga
      data/frontend/PlayerDead.tga data/fstyle.sty data/nyc.gci
      data/test1.seq data/wil.sty data/wildemo.SCR data/wildemo.gmp
      data/wildemo/wil_le1.SCR data/wildemo/wil_le2.SCR
      data/wildemo/wil_ye1.SCR data/wildemo/wil_ye2.SCR
      data/wildemo/wil_ze1.SCR data/wildemo/wil_ze2.SCR gta2_manager.exe
      player/hiscores.hsc player/plyslot0.dat player/plyslot1.dat
      player/plyslot2.dat player/plyslot3.dat player/plyslot4.dat
      player/plyslot5.dat player/plyslot6.dat player/plyslot7.dat readme.txt
    `.trim().split(/\s+/).map(name => ({
      url: gta2DemoRoot + name.replace('gta2_manager.exe', 'gta2 manager.exe'),
      vfsPath: 'c:\\' + name.replace('gta2_manager.exe', 'gta2 manager.exe')
        .replace(/\//g, '\\'),
    }));
    const gta2Mss32 = gta2DemoRoot + 'mss32.dll';

    // Official Diablo pre-release demo. DIABDEMO.EXE and STORM.DLL are the
    // payload extracted by Blizzard's self-extracting DIABLO.EXE. Storm then
    // reopens that original package as Z:\DIABLO.EXE to read the demo's MPQ
    // data, matching the layout used by the focused CLI compatibility run.
    const diabloCandidateRoot = 'test/binaries/candidates/diablo/';
    const diabloArchive = diabloCandidateRoot + 'DIABLO.EXE';

    // Retail-era Diablo Shareware installed by the CD's original AUTORUN.EXE
    // inside Wine Assembly. Keep this separate from BLIZDEMO.EXE on the same
    // disc: that executable is Blizzard's promotional reel, not the game.
    const diabloSharewareRoot =
      'test/binaries/candidates/diablo-shareware/installed/';

    // Payload from Blizzard's official StarCraft demo distribution. Keep its
    // original installer mounted as the CD container the game can reopen.
    const starcraftInstalledRoot =
      'test/binaries/candidates/starcraft-demo-official/installed/';
    const starcraftInstaller =
      'test/binaries/candidates/starcraft-demo-official/SCDemo.exe';
    const starcraftInstallDir = 'c:\\program files\\starcraft shareware\\';
    const starcraftFile = name => ({
      url: starcraftInstalledRoot + name,
      // The native-install compatibility run mounted its working files at the
      // drive root. Also expose their real installed locations so registry-
      // derived paths and relative opens both resolve without copying bytes.
      vfsPaths: ['c:\\' + name, starcraftInstallDir + name],
    });

    // The official Fallout demo distribution is already its installed form:
    // its readme directs users to unzip it with directory names preserved.
    const falloutDemoRoot = 'test/binaries/candidates/fallout-demo/falldemo/';

    // Payload installed by the original October 1997 Worms 2 demo setup.
    // WORMS2DEMO.EXE is only a promotional screen carousel which eventually
    // calls CreateProcessA("worms2.dat"). The latter is the untouched native
    // game PE, so launch it directly in the browser's one-process sandbox.
    const worms2DemoRoot =
      'test/binaries/candidates/worms-2-demo/installed-10oct/';
    const worms2EffectNames = `
      airstrike bananaimpact baseballbatimpact baseballbatrelease blowtorch
      communicator cowmoo crateimpact crossimpact crowdpart1 crowdpart2
      cursorselect dragonballimpact dragonballrelease drill drillimpact
      explosion1 explosion2 explosion3 firepunchimpact fuse girderimpact
      grenadeimpact handgunfire holydonkey holygrenade kamikazerelease keyclick
      keyerase magicbullet minearm minedud mineimpact minetick minigunfire
      ninjaropefire ninjaropeimpact nukeanthem nukepart1 nukepart2 oldwoman
      pausetick petrol ricochet rocketpowerup rocketrelease salvationarmy
      sheepbaa shotgunfire shotgunreload sizzle snotplop splash splish
      suddendeath teambounce teamdrop teleport throwpowerup throwrelease
      timertick twang1 twang2 twang3 twang4 twang5 twang6 uzifire warningbeep
      weaponhoming wormburned wormdiepart1 wormdiepart2 wormdiepart3
      wormdiepart4 wormdiepart5 wormimpact wormpop wormselect wormspring
      wormwalk1 wormwalk2
    `.trim().split(/\s+/);
    const worms2SpeechNames = `
      amazing boring brilliant bummer bungee byebye collect comeonthen coward
      dragonpunch drop excellent fatality fire fireball firstblood flawless
      goaway grenade hello hmm hurry illgetyou incoming jump1 jump2 justyouwait
      kamikaze laugh leavemealone missed nooo ohdear oinutter ooff1 ooff2
      ooff3 oops orders ouch ow1 ow2 ow3 perfect revenge runaway stupid surf
      takecover traitor uh-oh victory watchthis whatthe whoops wobble yessir
      youllregretthat
    `.trim().split(/\s+/);
    const worms2DemoFiles = [
      'controls.txt', 'guide.txt', 'readme.txt',
      'data/gfx/gfx.dir', 'data/land.dat',
      'data/level/medieval/level.dir',
      'data/water/blue/colour.txt', 'data/water/blue/water.dir',
      ...worms2EffectNames.map(name => `data/wav/effects/${name}.wav`),
      ...worms2SpeechNames.map(name => `data/wav/speech/${name}.wav`),
    ].map(name => ({
      url: worms2DemoRoot + name,
      vfsPath: 'c:\\' + name.toLowerCase().replace(/\//g, '\\'),
    }));

    // The official Heroes II demo is a ready-to-run archive. Preserve its
    // directory layout: the game opens the aggregate and scenario through
    // C:\\DATA and C:\\MAPS after switching its working directory to C:\\.
    const heroes2DemoRoot = 'test/binaries/candidates/heroes-2-demo/files/';
    const heroes2DemoFiles = [
      'MSS32.DLL', 'SMACKW32.DLL',
      'DATA/CAMPAIGN.HS', 'DATA/H2OFFER.SMK', 'DATA/HEROES2.AGG',
      'DATA/STANDARD.HS', 'GAMES/TUTORIAL.GM1',
      'HELP/HEROES2.CNT', 'HELP/HEROES2.HLP', 'MAPS/BROKENA.MP2',
      'FILE_ID.DIZ', 'README.TXT', 'license.txt',
    ].map(name => ({
      url: heroes2DemoRoot + name,
      vfsPath: 'c:\\' + name.toLowerCase().replace(/\//g, '\\'),
      httpRange: name === 'DATA/HEROES2.AGG',
    }));

    // Payload produced by the original Total Annihilation demo self-extractor.
    // Use the validated nested copy: installed/TADemo.exe is the known all-zero
    // extraction artifact, while this executable and HPI match the native
    // installer's ADD resources and run together from the drive root.
    const totalAnnihilationDemoRoot =
      'test/binaries/candidates/total-annihilation-demo/installed-fixed/cavedog/totala/demo/';

    // Payload produced by the Caesar III demo's original ZipMagic wrapper,
    // Win16 bootstrap, and native InstallShield engine. Keep the game files at
    // C:\ because this build changes its current directory there and opens all
    // of its installed assets by relative name.
    const caesar3DemoRoot =
      'test/binaries/candidates/caesar-3-demo/installed/';
    const caesar3DemoCoreNames = [
      'bigpeople.555', 'Briefing1a.555', 'C3_mm.eng', 'c3_model.txt',
      'C3.555', 'c3.emp', 'c3.eng', 'c3.inf', 'c3.sg2', 'c3map.inf',
      'C3title.555', 'Caesar3.ini', 'carthage.555', 'carthage.sg2',
      'Demo1.555', 'Demo2.555', 'Demo3.555', 'language.inf',
      'Map_panels.555', 'mission1.pak', 'panelwindows.555',
      'Picture0.555', 'Picture1.555', 'Picture2.555', 'Picture3.555',
      'Picture4.555', 'Picture5.555', 'rclick wavs.txt', 'Readme.doc',
      'readme.txt', 'scoreb.555', 'Senate.555', 'Sierra.inf', 'status.txt',
      'The_empire.555', 'title.555',
    ];
    const caesar3DemoWavNames = `
      academy ampitheatre barber Baths Build1 burning_ruin char_pit clay
      Colloseum dock1 dock2 empty_land explo1 fanfare fanfare2 fort1 forum
      Fountain1 Fountain2 furniture_workshop gardens1 gardens2 gardens3
      gardens4 glad_pit glad_pit2 Granary granary1 granary2 Hippodrome hospital
      house_mid1 house_mid2 house_mid3 house_poor1 house_poor2 house_poor3
      house_poor4 house_slum1 house_slum2 house_slum3 house_slum4 Icon1 library
      lion_pit market1 market2 market3 market4 meat_farm mine Oracle PANEL1
      PANEL2 panel3 Park Plebs pottery_workshop Pupils_starv2 Resevoir
      Rioter_exact1 Rioter_exact2 Rioter_exact3 rome1 School Setup shipyard1
      shipyard2 Theatre timber warehouse1 warehouse2 weapons_workshop wharf1
      wheat wine_workshop
    `.trim().split(/\s+/).map(name => `Wavs/${name}.wav`);
    const caesar3DemoFiles = [
      ...caesar3DemoCoreNames,
      ...caesar3DemoWavNames,
    ].map(name => ({
      url: caesar3DemoRoot + name,
      vfsPath: 'c:\\' + name.toLowerCase().replace(/\//g, '\\'),
    }));

    // Liquid War 5.6.2. The client and the server are separate programs from
    // the same tree and share its assets: lw.dat holds the sprites and the
    // built-in maps, custom/ holds the user maps and textures the menus offer.
    const liquidWarRoot = 'test/binaries/candidates/liquid-war/LW5/';
    const liquidWarFiles = [
      'data/lw.dat',
      'custom/map/meditate.bmp', 'custom/map/pacman.bmp',
      'custom/map/paille.bmp', 'custom/map/t4.bmp',
      'custom/texture/bluesq.bmp', 'custom/texture/clovers.bmp',
      'custom/texture/meditate.bmp', 'custom/texture/rust.bmp',
      'custom/texture/warning.bmp',
      'custom/music/colossus.mid',
      // Mount each one where the game looks for it. A bare string mounts at
      // c:\<basename>, and Liquid War opens "data\lw.dat" by that relative
      // path from c:\ — so the datafile with every sprite in it was simply
      // not there. Allegro's failure to load it is silent: the window thread
      // parks in its own loop and the main thread sits in
      // WaitForSingleObject on that thread's handle forever, which is what
      // "no window in the browser" was. The custom/ trees are enumerated with
      // FindFirstFile("custom\map\*.*"), so they need their directories too.
    ].map(name => ({ url: liquidWarRoot + name, vfsPath: name.replace(/\//g, '\\') }));

    // Far's trial license permits redistributing only its complete, unmodified
    // package. The ignored corpus fixture supplies the executable and the four
    // language/help companions it opens beside itself; do not materialize a
    // separately extracted icon in the tracked web assets.
    const farManager170Root =
      'test/binaries/candidates/far-manager-170/FarManager170/';
    const farManager170Files = [
      'FarEng.hlf', 'FarEng.lng', 'FarRus.hlf', 'FarRus.lng',
    ].map(name => farManager170Root + name);

    // Prepared locally from the intact, hash-pinned WinRAR SFX. Its license
    // allows distributing only the original installer, so the installed tree
    // and its runtime-extracted desktop icon both remain ignored.
    const winrar310Root = 'test/binaries/candidates/winrar-310/installed/';
    const winrar310Files = [
      'Default.SFX', 'Descript.ion', 'Dos.SFX', 'File_Id.diz',
      'License.txt', 'Order.txt', 'Rar.exe', 'Rar.txt', 'RarExt.dll',
      'RarFiles.lst', 'Rar_Site.txt', 'ReadMe.txt', 'Register.txt',
      'TechNote.txt', 'UnRAR.exe', 'Uninstall.exe', 'Uninstall.lst',
      'UnrarSrc.txt', 'WhatsNew.txt', 'WinCon.SFX', 'WinRAR.cnt',
      'WinRAR.hlp', 'Zip.SFX',
      'Formats/UNACEV2.DLL', 'Formats/ace.fmt', 'Formats/arj.fmt',
      'Formats/bz2.fmt', 'Formats/cab.fmt', 'Formats/gz.fmt',
      'Formats/iso.fmt', 'Formats/lzh.fmt', 'Formats/tar.fmt',
      'Formats/uue.fmt',
    ].map(name => ({
      url: winrar310Root + name,
      vfsPath: name.replace(/\//g, '\\'),
    }));

    // A guest reaches its help file only through the VFS, and the CLI harness
    // has a fallback that silently resolves any name against binaries/help.
    // The browser has no such fallback, so each app must mount its own .hlp
    // (and .cnt, which drives the Help Topics contents tree).
    const helpFiles = name => [`binaries/help/${name}.hlp`, `binaries/help/${name}.cnt`];
    const screenSaverFiles = names => names.map(name => `binaries/screensavers/${name}`);
    const plus98ThemeFrames = (prefix, count, theme) => Array.from({ length: count }, (_, index) => {
      const filename = `${prefix}${String(index + 1).padStart(2, '0')}.JPG`;
      return {
        url: `binaries/screensavers/${filename}`,
        decodeImage: true,
        vfsPaths: [
          `c:\\${filename}`,
          `c:\\program files\\plus!\\themes\\${theme}\\${filename}`,
        ],
      };
    });
    const organicArtSceneFiles = screenSaverFiles([
      'CA_2001.SCN', 'CA_ATOMI.SCN', 'CA_BIOTA.SCN', 'CA_CAVPO.SCN',
      'CA_CHRLA.SCN', 'CA_CHROM.SCN', 'CA_DEMIT.SCN', 'CA_DIAGR.SCN',
      'CA_DRAGO.SCN', 'CA_ENCOM.SCN', 'CA_GOLDS.SCN', 'CA_GREEN.SCN',
      'CA_K-TAL.SCN', 'CA_K-TW3.SCN', 'CA_LIGHT.SCN', 'CA_LOVBU.SCN',
      'CA_PEBBL.SCN', 'CA_RINGT.SCN', 'CA_SCULP.SCN', 'CA_SINGL.SCN',
      'CA_SKYDA.SCN', 'CA_SKYLA.SCN', 'CA_SQUGG.SCN', 'CA_STAIN.SCN',
      'CA_T-O-A.SCN',
      '2001.X', 'ALIEN.X', 'BOLD6.GIF', 'BONE.GIF', 'BWROOM.GIF',
      'CAT01.GIF', 'CLAW.X', 'CLOUDS.GIF', 'COMPASS.X', 'COMPLEX.X',
      'COMTOR.X', 'CRAFT.X', 'CREATURE.GIF', 'FLARE.GIF', 'GAGWHIYE.GIF',
      'GRAD02.GIF', 'GRAD05.GIF', 'GRAD06.GIF', 'GRAD11.GIF',
      'GRADBACK.GIF', 'GRADBLU2.GIF', 'GRADMELN.GIF', 'GRAD_K2.GIF',
      'GRANITE.GIF', 'GRAPPLE.X', 'GRDDKPRP.GIF', 'GRDINTAN.GIF',
      'GRDMELON.GIF', 'GRDYLRED.GIF', 'GROTTO02.GIF', 'IO-HALF.X',
      'JESTER.X', 'JESTER76.X', 'LAND4.X', 'LIMEFLW.GIF', 'LSPH16.X',
      'LSPH8.X', 'MESS.X', 'OCTAHEDR.X', 'ORANLEAF.GIF', 'P6DIE.GIF',
      'PEBBLE.X', 'PINCER.X', 'PODULE.X', 'RMSUNBG.GIF', 'RMSUNSET.GIF',
      'SKY.GIF', 'SPHERE0.X', 'SPOT_BR.GIF', 'SPOT_YBL.GIF', 'SQUIRL.X',
      'STARSCAP.GIF', 'STELLA.X', 'TORBALL.X', 'TWISTPUR.GIF',
      'VOPCONTI.GIF', 'VOPSTAIN.GIF', 'WINGS.X', 'YELOFTHR.GIF',
    ]);

    const mw3DatabaseFiles = [
      'zbd/interp.zbd', 'zbd/mechlib.zbd', 'zbd/motion.zbd',
      'zbd/reader.zbd', 'zbd/rimage.zbd', 'zbd/rlab.zbd',
      'zbd/rmechtex.zbd', 'zbd/rmechtex16.zbd', 'zbd/rmechtexs.zbd',
      'zbd/soundsM.zbd', 'zbd/c4/anim.zbd', 'zbd/c4/gamez.zbd',
      'zbd/c4/reader.zbd', 'zbd/c4/readeria1.zbd', 'zbd/c4/readeria2.zbd',
      'zbd/c4/readeria3.zbd', 'zbd/c4/readerm1.zbd', 'zbd/c4/readerm2.zbd',
      'zbd/c4/readerm3.zbd', 'zbd/c4/readerm4.zbd', 'zbd/c4/readermp1.zbd',
      'zbd/c4/rtexture.zbd', 'zbd/c4/rtexture2.zbd', 'zbd/c4/rtexture3.zbd',
      'zbd/c4/texture.zbd', 'zbd/c4/texture1.zbd', 'zbd/c4/texture2.zbd',
    ].map(rel => ({
      url: `binaries/shareware/mw3/ex/Database_Files/${rel}`,
      vfsPath: `c:\\${rel.replace(/\//g, '\\')}`,
    }));

    // Motocross Madness trial opens its media both relative to the working
    // directory (ui\cursor.tga, ui\profile\*.*) and below the registry's
    // HardDriveRootPath (see lib/storage.js). A real install has the cwd and
    // that root in one Program Files directory, so all media mounts there and
    // the entry names it as workingDirectory. It must not be C:\: the scene
    // list also probes the CD root, which is "" when no CD is present, so
    // \teraform\quarries\Quarry01.scn resolves against C:\ and a second hit
    // there makes MCM's duplicate filter drop its sole quarry. Keep the
    // hierarchy: rider/bike art and terrain are opened below SBIKE, UI and
    // TERAFORM, and the scene list is teraform\<category>\*.scn.
    const mcmInstallRoot =
      'c:\\program files\\microsoft games\\motocross madness trial\\';
    const mcmFiles = [
      ['', 'DRIVERDB.BIN DSETUP.DLL DSETUP16.DLL DSETUP32.DLL EULA.TXT IMPACT.TTF KVDD.DLL LANG.DLL README.TXT SETUP.EXE SETUPENU.DLL'],
      ['AUDIO/', 'BIKE.WAV DECEL.WAV FALL01.WAV FALL02.WAV FALL03.WAV FALL04.WAV FALL05.WAV FALL06.WAV IDLE.WAV LAND01.WAV LAUNCH.WAV WRECK01.WAV WRECK02.WAV WRECK03.WAV WRECK04.WAV WRECK05.WAV WRECK06.WAV'],
      ['GEOMETRY/', '0.SLT 1.SLT 2.SLT 3.SLT 4.SLT 5.SLT 6.SLT 7.SLT 8.SLT 9.SLT FINISH01.SLT FIVE.SLT FOUR.SLT ONE.SLT PODIUM.SLT POINTER.SLT THREE.SLT TWO.SLT VISCUE.SLT X.SLT YOUIND.SLT'],
      ['GOODIES/DRIVERS/', '3DMFG.HTM ALTTAB.HTM ATIR.HTM ATIR2.HTM ATIR2U.HTM ATIRP.HTM ATIRPCI.HTM ATIX.HTM CLAB1.HTM CLAB2.HTM DANGER.HTM DIAS.HTM DIAS1.HTM DIAS2.HTM DIAS3.HTM DIAV.HTM FOG.HTM GOMENU.HTM HERC.HTM IDENTIFY.HTM MATRX2.HTM MATRX3.HTM MATRXG.HTM MATRXM.HTM NOT.HTM NVIDIA.HTM NVIDMFG.HTM ORCHID.HTM PARTICLE.HTM PERM2.HTM POWERVR.HTM REAL.HTM S3VIR.HTM SCRIPT.HTM SHADOWS.HTM STBG.HTM STBN.HTM'],
      ['GOODIES/DRIVERS/REG/', 'FOG1.REG FOG2.REG ISPOWER.REG ISPWROFF.REG SORRY.HTM'],
      ['HELP/', 'DRIVERS.HTM HELP.HTM'],
      ['HELP/CONTENTS/GRAPHICS/', 'BULL014.GIF BUTTN019.GIF GAMEPAD.GIF JOYSTK.GIF MOUSE.GIF MUDTILE.GIF STUNTS18.GIF STUNTS96.GIF TRACK2.GIF'],
      ['MAPS/', 'LENS.CMP LENS.TEX OBJECTS.CMP OBJECTS.TEX OVERLAY.CMP OVERLAY.TEX PARTICLE.CMP PARTICLE.TEX UIFX.CMP UIFX.TEX'],
      ['SBIKE/', 'BACKOVER.VUB BARHOP.VUB BARKNL.VUB BBARHOP.VUB BBARKNL.VUB BBIGKHUN.VUB BCROSS01.VUB BCROSS02.VUB BCROSS03.VUB BDBCNCN.VUB BFENDBND.VUB BFISHWRP.VUB BHANDSHK.VUB BHEELCLK.VUB BIGKDUMP.VUB BIGKHUN.VUB BIKE.MCF BIKE.SLT BIKE.VUT BLOOKBCK.VUB BLUBKRID.CMP BLUBKRID.TEX BNACNAC.VUB BSARNWRP.VUB BSCHIMPF.VUB BSPLITS.VUB BSUPRMAN.VUB BTAILSTD.VUB BTWIST.VUB BXSPLITS.VUB CROSS01.VUB CROSS02.VUB CROSS03.VUB DBCNCN.VUB ENDOVER.VUB FALL01.VUB FALL02.VUB FALL03.VUB FEETHIT.VUB FEETHITL.VUB FENDBND.VUB FISHWRP.VUB GRNBKRID.CMP GRNBKRID.TEX HANDSHK.VUB HBARS45.VUB HEADHIT.VUB HEADHITL.VUB HEELCLK.VUB KAHUNDMP.VUB LAND1.FRC LAND2.FRC LAND3.FRC LEANR01.VUB LEANR02.VUB LEANR03.VUB LEFTHIT.VUB LEFTHITL.VUB LEFTOVER.VUB LOOKBCK.VUB NACNAC.VUB PINWHL.VUB PINWHL2.VUB PINWHL3.VUB REDBKRID.CMP REDBKRID.TEX RIDE01D.VUB RIDE01U.VUB RIDE02D.VUB RIDE02U.VUB RIDE03D.VUB RIDE03U.VUB RIDE04D.VUB RIDE04U.VUB RIDER.MCF RIDER.SLT RIDER.VUT RITEHIT.VUB RITEHITL.VUB RITEOVER.VUB SARNWRP.VUB SCHIMPF.VUB SPLITS.VUB SUPRMAN.VUB TAILSTD.VUB TWIST.VUB VICTORY.VUB WIN01.VUB WIN02.VUB WIN03.VUB WIN04.VUB WIN05.VUB WIN06.VUB WIN07.VUB WIN08.VUB WIN09.VUB WINNER.LST WINNER.MCF WINNER.VUT XSPLITS.VUB YLWBKRID.CMP YLWBKRID.TEX'],
      ['TERAFORM/NATIONAL/', 'DAY31.CUB NATION16.DAT NATION16.SCN NATION16.TGA NATION16.TRN'],
      ['TERAFORM/QUARRIES/', 'CUBE05.CUB QUARRY01.DAT QUARRY01.SCN QUARRY01.TGA QUARRY01.TRN'],
      ['UI/', '1BUTMB.DAT 3BUTEXT.DAT CONTROL.CTL COPY.TGA CURSOR.TGA DIALOG01.DAT DIALOG02.DAT DIALOG03.DAT DIALOG04.DAT DIALOG08.DAT DIALOG11.DAT DIALOG13.DAT DIALOG14.DAT DIALOG15.DAT DIALOG16.DAT DIALOG17.DAT DIALOG19.DAT DIALOG20.DAT DIALOG22.DAT DIALOG23.DAT EVENT.DAT GENERIC.DAT GLOBAL.DAT LOADING.DAT MAIN.DAT OPTIONS.DAT PRESET.CTL SCORES.DAT SINGLE.DAT TEXTMB.DAT UILST.INI USER.DAT WAIT.DAT WAIT.TGA'],
      ['UI/ART/', 'POWER01.TGA POWER02.TGA POWER03.TGA UNAV.TGA'],
      ['UI/ART/16X12/', 'BIKE_01.TGA BIKE_02.TGA BIKE_03.TGA BIKE_04.TGA BIKE_05.TGA BIKE_06.TGA BIKE_07.TGA BIKE_08.TGA BIKE_09.TGA BIKE_10.TGA BIKE_11.TGA BIKE_12.TGA POSE_01A.TGA POSE_02A.TGA POSE_03A.TGA POSE_04A.TGA POSE_05A.TGA POSE_06A.TGA POSE_07A.TGA POSE_08A.TGA POSE_09A.TGA POSE_10A.TGA POSE_11A.TGA POSE_12A.TGA'],
      ['UI/ART/24X18/', 'BIKE_01.TGA BIKE_02.TGA BIKE_03.TGA BIKE_04.TGA BIKE_05.TGA BIKE_06.TGA BIKE_07.TGA BIKE_08.TGA BIKE_09.TGA BIKE_10.TGA BIKE_11.TGA BIKE_12.TGA POSE_01A.TGA POSE_02A.TGA POSE_03A.TGA POSE_04A.TGA POSE_05A.TGA POSE_06A.TGA POSE_07A.TGA POSE_08A.TGA POSE_09A.TGA POSE_10A.TGA POSE_11A.TGA POSE_12A.TGA'],
    ].flatMap(([dir, names]) => names.split(' ').map(name => {
      return {
        url: `binaries/shareware/mcm/mcm_ex/${dir}${name}`,
        vfsPath: mcmInstallRoot + (dir + name).replace(/\//g, '\\'),
        // Scene descriptors and animation configurations use synchronous
        // GetPrivateProfileString, during scene listing and race startup.
        ...(/\.(SCN|MCF)$/i.test(name) ? { eager: true } : {}),
      };
    }));

    // The original Entertainment Pack volumes: 16-bit NE, four directories,
    // one <STEM>.EXE and (almost always) a <STEM>.HLP per game. The DLLs are
    // NE too and are not listed — host.js fetches whatever the exe's own
    // module-reference table names out of the exe's own directory, which is
    // how ABOUTWEP, IWLIB, WEPUTIL, WEP4UTIL and VBRUN100 arrive. What is
    // listed is only what a game opens through the filesystem: the CLI mounts
    // the whole directory and the page cannot, so a data file missing here is
    // a game that runs in one host and not the other.
    // `modules` are NE DLLs the game loads by name at runtime instead of
    // importing — the pack's WEPUTIL, Rattler Race's FIELD100, Go Figure!'s
    // Visual Basic custom controls, the level DLL Stones ships one of per
    // screen. They are in no table anywhere, so the page has to be told; find
    // a game's set with `node test/run.js --app=<id> --trace-win16`.
    const wep16 = (vol, stem, data = [], modules = [], hasHelp = true) => ({
      exe: `binaries/wep16/${vol}/${stem}.EXE`,
      files: [
        ...(hasHelp ? [`binaries/wep16/${vol}/${stem}.HLP`] : []),
        ...data.map(name => `binaries/wep16/${vol}/${name}`),
      ],
      ...(modules.length ? { win16Modules: modules } : {}),
    });
    // Volume 4's games share one sound set and pick from it by name, so each
    // of them gets all of it rather than a guess at which clips are whose.
    const wep4Sounds = [
      'ALERT.WAV', 'BELL.WAV', 'BLIP2.WAV', 'BOUNCE.WAV', 'BUMMER.WAV',
      'CLICK1.WAV', 'CLICK3.WAV', 'DITTY1.WAV', 'DOOR.WAV', 'EXPLOSON.WAV',
      'GAP.WAV', 'HIT3.WAV', 'JEZZDEAD.WAV', 'LOSEGAME.WAV', 'NEWBALL.WAV',
      'OOF3.WAV', 'POP2.WAV', 'STRIKE.WAV', 'TELEPORT.WAV', 'WATER2.WAV',
      'WINLEVEL.WAV', 'WIPE.WAV',
    ];

    // Cooperative browser scheduling is part of an app's compatibility
    // profile, alongside its DLLs, mounts and input mode. Keep the shared
    // card-game value as one immutable object so those entries cannot drift.
    const CARD_RUN_SLICE = Object.freeze({ cooperative: 25000, compat: 100 });

    // Winamp's skinned Equalizer buttons are wider than the tiny native hit
    // points its window procedure accepts. A real click anywhere in the drawn
    // button therefore needs to arrive at the button's measured centre. Keep
    // that application knowledge in the registry; renderer-input only applies
    // the generic native-coordinate mapping described here.
    const WINAMP_INPUT_HOOKS = Object.freeze({
      pointerSnap: Object.freeze([Object.freeze({
        windowTitle: 'Winamp Equalizer',
        nativeSize: Object.freeze([275, 116]),
        buttons: Object.freeze([0, 1]), // browser left / harness left
        targets: Object.freeze([
          Object.freeze({ hit: Object.freeze([10, 14, 43, 33]), point: Object.freeze([26, 24]) }),
          Object.freeze({ hit: Object.freeze([39, 14, 76, 33]), point: Object.freeze([55, 24]) }),
          Object.freeze({ hit: Object.freeze([211, 14, 269, 33]), point: Object.freeze([237, 24]) }),
        ]),
      })]),
    });

    const APPS = {
      // Original shareware, complete ordinary-installer guest export (84 files).
      // Local preparation only: black menu; no gameplay or natural Quit proof.
      // docs/re-notes/hyperball-installed-registry-10596-20261220.md.
      hyperball_original_shareware: {
        name: 'HyperBall (Abscissa / Xtreme Games original shareware, installed)',
        localOnly: true,
        exe: 'binaries/shareware/hyperball-original-shareware/hyper.exe',
        exeGuestPath: 'C:\\xtreme\\hypersw\\hyper.exe',
        workingDirectory: 'C:\\xtreme\\hypersw',
        requiredFiles: true,
        files: [
          ["abs64_48.bmp",308278],
          ["abs64_58.bmp",308278],
          ["abs64_68.bmp",308278],
          ["backs/back12.pcx",330793],
          ["backs/back15_2.pcx",250765],
          ["backs/back17.pcx",285332],
          ["backs/back21.pcx",169655],
          ["backs/back26.pcx",219197],
          ["backs/bball.pcx",136442],
          ["backs/glass3.pcx",226085],
          ["backs/hell2.pcx",322327],
          ["backs/note82.pcx",223894],
          ["backs/notepur.pcx",138565],
          ["blkbrk.trg",2884],
          ["comp3r8.bmp",308278],
          ["gamepal.pcx",917],
          ["get38.bmp",308278],
          ["gfonts.adg",170206],
          ["hbgame.adg",2657851],
          ["hbmenu.adg",238162],
          ["help18.bmp",308278],
          ["help28.bmp",308278],
          ["hyper.ico",766],
          ["install.log",4168],
          ["levels/1.lvl",992],
          ["levels/10.lvl",992],
          ["levels/2.lvl",992],
          ["levels/3.lvl",992],
          ["levels/4.lvl",992],
          ["levels/5.lvl",992],
          ["levels/6.lvl",992],
          ["levels/7.lvl",992],
          ["levels/8.lvl",992],
          ["levels/9.lvl",992],
          ["mainmenu.bmp",308278],
          ["midi/beat2.mid",5578],
          ["midi/cwings.mid",31256],
          ["midi/dand27.mid",13822],
          ["midi/eidolon.mid",18473],
          ["midi/overp2.mid",14186],
          ["order.txt",1493],
          ["order28.bmp",308278],
          ["readme.txt",9581],
          ["wavs/21_1.wav",1187],
          ["wavs/23_5.wav",2794],
          ["wavs/33_1.wav",2450],
          ["wavs/64_3.wav",8837],
          ["wavs/65_2f.wav",10815],
          ["wavs/absc3.wav",86740],
          ["wavs/click.wav",154],
          ["wavs/crcome.wav",4845],
          ["wavs/crleave.wav",4845],
          ["wavs/entrance.wav",61196],
          ["wavs/fexpl3a.wav",6378],
          ["wavs/flash.wav",3339],
          ["wavs/fsw2.wav",1098],
          ["wavs/future_s.wav",2206],
          ["wavs/go!!.wav",7548],
          ["wavs/going_do.wav",8560],
          ["wavs/hiscore.wav",39061],
          ["wavs/impendin.wav",3612],
          ["wavs/metalwor.wav",3031],
          ["wavs/pass.wav",8599],
          ["wavs/pass2.wav",8599],
          ["wavs/ping_pon.wav",1316],
          ["wavs/pop2.wav",1675],
          ["wavs/ready.wav",7906],
          ["wavs/ricochet.wav",2848],
          ["wavs/shutdown.wav",18692],
          ["wavs/sleek_up.wav",4561],
          ["wavs/soft_met.wav",3140],
          ["wavs/spiralin.wav",6787],
          ["wavs/squish.wav",3232],
          ["wavs/static.wav",5617],
          ["wavs/teleport.wav",26080],
          ["wavs/twingy.wav",3906],
          ["wavs/undrfall.wav",6214],
          ["wavs/wood_dro.wav",5097],
          ["wavs/xtreme.wav",35104],
          ["wavs/yay.wav",12894],
          ["wavs/yea8.wav",16851],
          ["xtreme games website.url",79],
          ["xtreme8.bmp",308278],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/hyperball-original-shareware/' + name,
          vfsPath: 'C:\\xtreme\\hypersw\\' + name.replace(/\//g, '\\'), size,
        })),
      },
      // Original 1996 Bermuda Syndrome DEMO distribution: INSTALLER/setup only.
      // All 264 original files required; terms/runtime remain unverified.
      // docs/re-notes/bermuda-installer-registry-10564-20261220.md.
      bermuda_original_1996_demo_installer: {
        name: 'Bermuda Syndrome (1996 original demo installer/setup)',
        localOnly: true,
        exe: 'binaries/candidates/bermuda-original-demo/INSTALL.EXE',
        exeGuestPath: 'C:\\JOYDEMOS\\BERMUDA\\INSTALL.EXE',
        workingDirectory: 'C:\\JOYDEMOS\\BERMUDA',
        requiredFiles: true,
        files: [
          ["00/SCR.MOV", 681],
          ["00/SCR.SPR", 42],
          ["01/EXTRA.MOV", 897],
          ["01/EXTRA.SPR", 216126],
          ["01/GIRL.MOV", 1185],
          ["01/GIRL.SPR", 144736],
          ["01/KNIFE.SPR", 564],
          ["01/PRIEST.MOV", 263],
          ["01/PRIEST.SPR", 128306],
          ["01/PTER.MOV", 150],
          ["01/PTER.SPR", 1878],
          ["01/VIEW.MOV", 86],
          ["01/VIEW.SPR", 1488],
          ["02/BOX.MOV", 671],
          ["02/BOX.SPR", 16190],
          ["02/EXTRA.MOV", 679],
          ["02/EXTRA.SPR", 69260],
          ["02/GIRL.MOV", 1523],
          ["02/GIRL.SPR", 59740],
          ["02/MONSTER.MOV", 7093],
          ["02/MONSTER.SPR", 164044],
          ["02/SCR.MOV", 61],
          ["02/SCR.SPR", 9738],
          ["02/VIEW.MOV", 87],
          ["02/VIEW.SPR", 1456],
          ["03/ACRO.MOV", 4533],
          ["03/ACRO.SPR", 1492438],
          ["03/FOOD.MOV", 296],
          ["03/FOOD.SPR", 1674],
          ["04/CROC.MOV", 1658],
          ["04/CROC.SPR", 587418],
          ["04/RAMFOR.MOV", 2406],
          ["04/RAMFOR.SPR", 114834],
          ["04/WATER.MOV", 207],
          ["04/WATER.SPR", 90678],
          ["08/ALS.MOV", 4331],
          ["08/ALS.SPR", 946950],
          ["08/LIFT.MOV", 1280],
          ["08/LIFT.SPR", 3850],
          ["08/SCREEN.MOV", 65],
          ["08/SCREEN.SPR", 11018],
          ["08/VIEW.MOV", 57],
          ["08/VIEW.SPR", 826],
          ["09/TOR.MOV", 2083],
          ["09/TOR.SPR", 1025366],
          ["16/BIRD.MOV", 3328],
          ["16/BIRD.SPR", 136096],
          ["16/BRIDGE.MOV", 3299],
          ["16/BRIDGE.SPR", 18580],
          ["16/EXTRA.MOV", 1929],
          ["16/EXTRA.SPR", 105880],
          ["22/DIM.MOV", 2645],
          ["22/DIM.SPR", 238140],
          ["22/FAR.MOV", 351],
          ["22/FAR.SPR", 200320],
          ["24/GIRL.MOV", 89],
          ["24/GIRL.SPR", 16806],
          ["24/PTR.MOV", 2196],
          ["24/PTR.SPR", 1250814],
          ["24/SCR.MOV", 60],
          ["24/SCR.SPR", 1898],
          ["25/EXTRA.MOV", 557],
          ["25/EXTRA.SPR", 215126],
          ["25/GIRL.MOV", 606],
          ["25/GIRL.SPR", 244406],
          ["25/LIANA.MOV", 1561],
          ["25/LIANA.SPR", 49362],
          ["25/RAFT.MOV", 447],
          ["25/RAFT.SPR", 25526],
          ["25/VIEW.MOV", 57],
          ["25/VIEW.SPR", 730],
          ["25/WAV.MOV", 643],
          ["25/WAV.SPR", 203090],
          ["26/FIRE.MOV", 1460],
          ["26/FIRE.SPR", 4418],
          ["26/IODA.MOV", 365],
          ["26/IODA.SPR", 75022],
          ["26/VIEW.MOV", 151],
          ["26/VIEW.SPR", 1814],
          ["26/WAV.MOV", 397],
          ["26/WAV.SPR", 146758],
          ["BERMUDA.EXE", 113664],
          ["BERMUDA.SPR", 8762],
          ["BERMUDA.WGP", 7710],
          ["CAVE1/BAT.SPR", 42746],
          ["CAVE1/BAT1.MOV", 3007],
          ["CAVE1/GOL.MOV", 5399],
          ["CAVE1/GOL.SPR", 402864],
          ["GIRL/GIRL.MOV", 12504],
          ["GIRL/GIRL.SPR", 282100],
          ["JACK/EXTRA.MOV", 4793],
          ["JACK/EXTRA.SPR", 323070],
          ["JACK/FIRE.MOV", 1899],
          ["JACK/FIRE.SPR", 8568],
          ["JACK/JACK.MOV", 15932],
          ["JACK/JACK.SPR", 530400],
          ["JACK/JACK_G.MOV", 11773],
          ["JACK/JACK_G.SPR", 253290],
          ["LAB01/BLOCK.MOV", 5909],
          ["LAB01/BLOCK.SPR", 447608],
          ["LAB01/LIFT11.MOV", 913],
          ["LAB01/LIFT11.SPR", 7546],
          ["LAB01/MKR.MOV", 2953],
          ["LAB01/MKR.SPR", 66864],
          ["LAB01/VIEW.MOV", 57],
          ["LAB01/VIEW.SPR", 826],
          ["LAB01/WAT08.MOV", 1044],
          ["LAB01/WAT08.SPR", 121670],
          ["LAB01/WAT11.MOV", 1044],
          ["LAB01/WAT11.SPR", 116262],
          ["LAB02/FLY.MOV", 230],
          ["LAB02/FLY.SPR", 58240],
          ["LAB02/WORM.MOV", 316],
          ["LAB02/WORM.SPR", 11506],
          ["MIDI/MUSIK.MID", 101259],
          ["MIDI/MUSIKA.MID", 67984],
          ["MIDI/TITLE.MID", 19533],
          ["SCN/-00.SCN", 253],
          ["SCN/-01.SCN", 2088],
          ["SCN/-02.SCN", 1326],
          ["SCN/-03.SCN", 3037],
          ["SCN/-04.SCN", 1746],
          ["SCN/-08.SCN", 1754],
          ["SCN/-09.SCN", 1813],
          ["SCN/-16.SCN", 1352],
          ["SCN/-22.SCN", 1630],
          ["SCN/-24.SCN", 1551],
          ["SCN/-25.SCN", 1805],
          ["SCN/-26.SCN", 2159],
          ["SCN/A01.SCN", 228],
          ["SCN/A02.SCN", 228],
          ["SCN/A03.SCN", 228],
          ["SCN/A08.KBR", 14080],
          ["SCN/A08.SAV", 6852],
          ["SCN/A09.KBR", 42240],
          ["SCN/A09.SAV", 6640],
          ["SCN/A16.KBR", 91008],
          ["SCN/A16.SAV", 7700],
          ["SCN/A22.KBR", 31232],
          ["SCN/A22.SAV", 7556],
          ["SCN/A24.KBR", 44928],
          ["SCN/A24.SAV", 7344],
          ["SCN/A25.KBR", 103552],
          ["SCN/A25.SAV", 7874],
          ["SCN/A26.KBR", 68480],
          ["SCN/A26.SAV", 7382],
          ["SCN/B08.KBR", 54528],
          ["SCN/B08.SAV", 6855],
          ["SCN/BERMUDA.EXE", 113664],
          ["SCN/BERMUDA.SPR", 8762],
          ["SCN/BERMUDA.WGP", 7710],
          ["SCN/C1_12.SCN", 2028],
          ["SCN/CAVE.KBR", 56704],
          ["SCN/CAVE.SAV", 7278],
          ["SCN/LAB01.KBR", 15744],
          ["SCN/LAB01.SAV", 6749],
          ["SCN/LAB01_02.SCN", 2235],
          ["SCN/LAB01_08.SCN", 676],
          ["SCN/LAB01_09.SCN", 993],
          ["SCN/LAB01_10.SCN", 948],
          ["SCN/LAB01_11.SCN", 1223],
          ["SCN/LAB02.KBR", 34688],
          ["SCN/LAB02.SAV", 7175],
          ["SCN/LAB03.KBR", 16256],
          ["SCN/LAB03.SAV", 6539],
          ["SCN/LAB04.KBR", 38144],
          ["SCN/LAB04.SAV", 6857],
          ["SCN/LAB05.KBR", 13952],
          ["SCN/LAB05.SAV", 6857],
          ["SCN/LAB06.KBR", 26112],
          ["SCN/LAB06.SAV", 6751],
          ["SCN/TELE01.SCN", 2268],
          ["SCN/TELE02.SCN", 1787],
          ["WAV/ACRO1.WAV", 22297],
          ["WAV/ACRO2.WAV", 26356],
          ["WAV/ACRO3.WAV", 13414],
          ["WAV/ACRO4.WAV", 8954],
          ["WAV/ACRO5.WAV", 12353],
          ["WAV/BIRD1.WAV", 7904],
          ["WAV/BIRD2.WAV", 11170],
          ["WAV/BIRD3.WAV", 10626],
          ["WAV/BOX.WAV", 13461],
          ["WAV/BRU1.WAV", 13681],
          ["WAV/BRU2.WAV", 11886],
          ["WAV/BRU3.WAV", 12280],
          ["WAV/CROC.WAV", 3193],
          ["WAV/CUT.WAV", 5501],
          ["WAV/DIM1.WAV", 11934],
          ["WAV/DIM2.WAV", 15004],
          ["WAV/DIM3.WAV", 16294],
          ["WAV/DIN1.WAV", 25697],
          ["WAV/DIN2.WAV", 11568],
          ["WAV/DIN3.WAV", 10564],
          ["WAV/DIN4.WAV", 6164],
          ["WAV/EXTRA.WAV", 1896],
          ["WAV/FALL.WAV", 14332],
          ["WAV/HOOK.WAV", 4371],
          ["WAV/J_2WALL.WAV", 1676],
          ["WAV/J_BUL.WAV", 971],
          ["WAV/J_FALL.WAV", 3349],
          ["WAV/J_GUN.WAV", 4006],
          ["WAV/J_GUN1.WAV", 4473],
          ["WAV/J_GUN2.WAV", 5857],
          ["WAV/J_HANG.WAV", 1896],
          ["WAV/J_JUMP1.WAV", 3960],
          ["WAV/J_JUMP2.WAV", 3670],
          ["WAV/J_KNIF1.WAV", 1848],
          ["WAV/J_KNIF2.WAV", 4171],
          ["WAV/J_RUN.WAV", 1896],
          ["WAV/J_SHOOT.WAV", 20908],
          ["WAV/J_STEPG.WAV", 4605],
          ["WAV/J_STEPW.WAV", 2127],
          ["WAV/J_STOP.WAV", 7238],
          ["WAV/J_STOP1.WAV", 4620],
          ["WAV/J_SWIM1.WAV", 23325],
          ["WAV/J_SWIM2.WAV", 23481],
          ["WAV/J_SWIM3.WAV", 14037],
          ["WAV/J_TELE.WAV", 31596],
          ["WAV/J_TURN1.WAV", 6743],
          ["WAV/J_TURN2.WAV", 9152],
          ["WAV/J_TURN3.WAV", 11000],
          ["WAV/J_UP.WAV", 5484],
          ["WAV/KICK1.WAV", 10724],
          ["WAV/KICK2.WAV", 12211],
          ["WAV/LIANA.WAV", 7049],
          ["WAV/LIFT.WAV", 76227],
          ["WAV/MOKR.WAV", 2646],
          ["WAV/MSTR1.WAV", 7974],
          ["WAV/MSTR2.WAV", 12120],
          ["WAV/MSTR3.WAV", 6164],
          ["WAV/MSTR4.WAV", 3028],
          ["WAV/PTR1.WAV", 19178],
          ["WAV/PTR2.WAV", 18573],
          ["WAV/PTR3.WAV", 19648],
          ["WAV/PTR4.WAV", 18573],
          ["WAV/RAM1.WAV", 14859],
          ["WAV/RAM2.WAV", 11496],
          ["WAV/RAM3.WAV", 10354],
          ["WAV/WATER.WAV", 14037],
          ["WGP/-00.WGP", 216342],
          ["WGP/-01.WGP", 216342],
          ["WGP/-02.WGP", 253078],
          ["WGP/-03.WGP", 217542],
          ["WGP/-04.WGP", 199350],
          ["WGP/-07.WGP", 204950],
          ["WGP/-08.WGP", 235382],
          ["WGP/-09.WGP", 221526],
          ["WGP/-16.WGP", 212870],
          ["WGP/-22.WGP", 186102],
          ["WGP/-24.WGP", 225734],
          ["WGP/-25.WGP", 240054],
          ["WGP/-26.WGP", 256502],
          ["WGP/C1_12.WGP", 160358],
          ["WGP/LAB01_01.WGP", 223382],
          ["WGP/LAB01_02.WGP", 203014],
          ["WGP/LAB01_08.WGP", 226342],
          ["WGP/LAB01_09.WGP", 165638],
          ["WGP/LAB01_10.WGP", 179398],
          ["WGP/LAB01_11.WGP", 209206],
          ["WGP/TITLE.BMP", 308278],
          ["WGP/TITLE1.BMP", 308278],
          ["WGP/TITLE2.BMP", 308278],
          ["WGP/TITLE3.BMP", 308278],
        ].map(([name, size]) => ({
          url: 'binaries/candidates/bermuda-original-demo/' + name,
          vfsPath: 'C:\\JOYDEMOS\\BERMUDA\\' + name.replace(/\//g, '\\'), size,
        })),
      },
      // Original shareware setup only; separate genuine VB1 system runtime.
      // Preparation/mapping proof: docs/re-notes/win16-registry-library-mapping-10720-20261220.md.
      dare_dream_part1_original_setup: {
        "name": "Epic MegaGames Dare to Dream Part I (original shareware SBSETUP only)",
        "localOnly": true,
        "exe": "binaries/candidates/dare-dream-part1-original/SBSETUP.EXE",
        "exeGuestPath": "C:\\DARE\\SBSETUP.EXE",
        "workingDirectory": "C:\\DARE",
        "requiredFiles": true,
        "files": [
          {
            "url": "binaries/candidates/dare-dream-part1-original/CATALOG.EXE",
            "vfsPath": "C:\\DARE\\CATALOG.EXE",
            "size": 35088
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CCFCURS.DLL",
            "vfsPath": "C:\\DARE\\CCFCURS.DLL",
            "size": 64992
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CCMOUSE.VBX",
            "vfsPath": "C:\\DARE\\CCMOUSE.VBX",
            "size": 8336
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL1.DAT",
            "vfsPath": "C:\\DARE\\CFIL1.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL10.DAT",
            "vfsPath": "C:\\DARE\\CFIL10.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL11.DAT",
            "vfsPath": "C:\\DARE\\CFIL11.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL2.DAT",
            "vfsPath": "C:\\DARE\\CFIL2.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL3.DAT",
            "vfsPath": "C:\\DARE\\CFIL3.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL4.DAT",
            "vfsPath": "C:\\DARE\\CFIL4.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL5.DAT",
            "vfsPath": "C:\\DARE\\CFIL5.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL6.DAT",
            "vfsPath": "C:\\DARE\\CFIL6.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL7.DAT",
            "vfsPath": "C:\\DARE\\CFIL7.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL8.DAT",
            "vfsPath": "C:\\DARE\\CFIL8.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/CFIL9.DAT",
            "vfsPath": "C:\\DARE\\CFIL9.DAT",
            "size": 326
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/D2D.EXE",
            "vfsPath": "C:\\DARE\\D2D.EXE",
            "size": 1786155
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/DARE2DRM.DOC",
            "vfsPath": "C:\\DARE\\DARE2DRM.DOC",
            "size": 12284
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/DARE2DRM.EXE",
            "vfsPath": "C:\\DARE\\DARE2DRM.EXE",
            "size": 67824
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/DARELOGO.BMP",
            "vfsPath": "C:\\DARE\\DARELOGO.BMP",
            "size": 9534
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/EPICLOGO.BMP",
            "vfsPath": "C:\\DARE\\EPICLOGO.BMP",
            "size": 9466
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/LICENSE.DOC",
            "vfsPath": "C:\\DARE\\LICENSE.DOC",
            "size": 4331
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MIDSETUP.BMP",
            "vfsPath": "C:\\DARE\\MIDSETUP.BMP",
            "size": 81514
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MMSYSTEM.DLL",
            "vfsPath": "C:\\DARE\\MMSYSTEM.DLL",
            "size": 61648
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT01.MID",
            "vfsPath": "C:\\DARE\\MUSDAT01.MID",
            "size": 13259
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT02.MID",
            "vfsPath": "C:\\DARE\\MUSDAT02.MID",
            "size": 8539
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT03.MID",
            "vfsPath": "C:\\DARE\\MUSDAT03.MID",
            "size": 14569
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT04.MID",
            "vfsPath": "C:\\DARE\\MUSDAT04.MID",
            "size": 6283
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT05.MID",
            "vfsPath": "C:\\DARE\\MUSDAT05.MID",
            "size": 6217
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT06.MID",
            "vfsPath": "C:\\DARE\\MUSDAT06.MID",
            "size": 19542
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/MUSDAT07.MID",
            "vfsPath": "C:\\DARE\\MUSDAT07.MID",
            "size": 9610
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/ORDER.DOC",
            "vfsPath": "C:\\DARE\\ORDER.DOC",
            "size": 3033
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/SBSETUP.TXT",
            "vfsPath": "C:\\DARE\\SBSETUP.TXT",
            "size": 5836
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/SYSOP.DOC",
            "vfsPath": "C:\\DARE\\SYSOP.DOC",
            "size": 1314
          },
          {
            "url": "binaries/candidates/dare-dream-part1-original/VENDOR.DOC",
            "vfsPath": "C:\\DARE\\VENDOR.DOC",
            "size": 4604
          },
          {
            "url": "binaries/dlls/vbrun100/VBRUN100.DLL",
            "vfsPath": "C:\\WINDOWS\\SYSTEM\\VBRUN100.DLL",
            "size": 271264
          }
        ]
      },
      // Downloadable demo 1.20: original installer only, not the inspected game payload.
      // Pins and RAM recovery: docs/re-notes/deadlock-installer-registry-10688-20261220.md.
      deadlock_demo_120_installer: {
        name: 'Deadlock: Planetary Conquest (downloadable demo 1.20 installer/setup)',
        localOnly: true,
        exe: 'binaries/candidates/deadlock-demo-120-installer/SETUP.EXE',
        exeGuestPath: 'C:\\DLSETUP\\SETUP.EXE',
        workingDirectory: 'C:\\DLSETUP',
        requiredFiles: true,
        files: [
          ['DEADLOCK.Z', 6380803],
          ['DISK1.ID', 10],
          ['README.TXT', 10432],
          ['SETUP.INI', 59],
          ['SETUP.INS', 74025],
          ['SETUP.PKG', 2508],
          ['_INST16.EX_', 276270],
          ['_INST32I.EX_', 306666],
          ['_ISDEL.EXE', 8192],
          ['_SETUP.DLL', 10752],
          ['_SETUP.LIB', 147529],
          ['_SETUP32.LIB', 186364],
        ].map(([name, size]) => ({
          url: 'binaries/candidates/deadlock-demo-120-installer/' + name,
          vfsPath: 'C:\\DLSETUP\\' + name, size,
        })),
      },
      // Original 1.00 shareware: preserve the complete EXE/HLP pair unchanged.
      // Pins and RAM recovery: docs/re-notes/bang-bang-original-registry-10684-20261220.md.
      bang_bang_original_shareware: {
        name: 'Bang! Bang! 1.00 (David B. Lutton II, original Shareware, 1990)',
        localOnly: true,
        exe: 'binaries/shareware/bang-bang-original-100/BANGBANG.EXE',
        exeGuestPath: 'C:\\BANGBANG\\BANGBANG.EXE',
        workingDirectory: 'C:\\BANGBANG',
        requiredFiles: true,
        files: [{
          url: 'binaries/shareware/bang-bang-original-100/BANGBANG.HLP',
          vfsPath: 'C:\\BANGBANG\\BANGBANG.HLP', size: 16594,
        }],
      },
      // Original unaltered 1.1 shareware: preserve both distribution members.
      // Pins and RAM recovery: docs/re-notes/bow-arrow-original-registry-10672-20261220.md.
      bow_arrow_original_shareware: {
        name: 'Bow and Arrow 1.1 (John Di Troia, original Shareware)',
        localOnly: true,
        exe: 'binaries/shareware/bow-arrow-original-11/B&ARROW.EXE',
        exeGuestPath: 'C:\\BOWARROW\\B&ARROW.EXE',
        workingDirectory: 'C:\\BOWARROW',
        requiredFiles: true,
        files: [{
          url: 'binaries/shareware/bow-arrow-original-11/FILE_ID.DIZ',
          vfsPath: 'C:\\BOWARROW\\FILE_ID.DIZ', size: 228,
        }],
      },
      // Original Part I 1.1 shareware: preserve the complete ten-file package.
      // Pins and RAM recovery: docs/re-notes/castle-winds-original-registry-10664-20261220.md.
      castle_winds_part1_original_shareware: {
        name: 'Castle of the Winds Part I 1.1 (original Shareware)',
        localOnly: true,
        exe: 'binaries/shareware/castle-winds-part1-original-11/CASTLE1.EXE',
        exeGuestPath: 'C:\\CASTLE\\CASTLE1.EXE',
        workingDirectory: 'C:\\CASTLE',
        requiredFiles: true,
        files: [
          ['CASTLE1.HLP', 101235],
          ['COMMDLG.DLL', 89248],
          ['INSTALL.TXT', 693],
          ['ORDER.TXT', 2069],
          ['VENDOR.TXT', 2189],
          ['SYSOP.TXT', 1200],
          ['FOREIGN.DOC', 3043],
          ['CHANGES.TXT', 4808],
          ['CASTLE.INI', 268],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/castle-winds-part1-original-11/' + name,
          vfsPath: 'C:\\CASTLE\\' + name, size,
        })),
      },
      // Original 1.00 shareware; README.WRI requires all five evaluation files.
      // Pins and RAM recovery: docs/re-notes/wintrek-original-registry-10640-20261220.md.
      wintrek_original_shareware: {
        name: 'WinTrek 1.00 (Joseph Jaworski, original Shareware)',
        localOnly: true,
        exe: 'binaries/shareware/wintrek-original-100/WINTREK.EXE',
        exeGuestPath: 'C:\\WINTREK\\WINTREK.EXE',
        workingDirectory: 'C:\\WINTREK',
        requiredFiles: true,
        files: [
          ['WINTREK1.DLL', 242112], ['WINTREK2.DLL', 519136],
          ['WINTREK.HLP', 7109], ['README.WRI', 4224],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/wintrek-original-100/' + name,
          vfsPath: 'C:\\WINTREK\\' + name, size,
        })),
      },
      // Stephen Baxter 1.0 (1993 shareware), complete original five-file distribution.
      // Exact media pins and RAM recovery: docs/re-notes/winroids-original-registry-10636-20261220.md.
      winroids_original_shareware: {
        name: 'WinRoids 1.0 (Stephen Baxter, 1993 Shareware)',
        localOnly: true,
        exe: 'binaries/shareware/winroids-original-10/WINROIDS.EXE',
        exeGuestPath: 'C:\\WINROIDS\\WINROIDS.EXE',
        workingDirectory: 'C:\\WINROIDS',
        requiredFiles: true,
        files: [
          ['WINROIDS.HLP', 24379], ['DREAMS.MID', 59873],
          ['WINROIDS.MID', 67715], ['README.TXT', 1087],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/winroids-original-10/' + name,
          vfsPath: 'C:\\WINROIDS\\' + name, size,
        })),
      },
      // Classic maintained demo 1.34, January 2017: complete original installer ONLY.
      // DX-Ball 2 Demo Install.exe: 4883464 bytes, SHA256
      // 7e82439598619f6da940e7d4adcc77cb412b98945635f54eb50d8504af365b42.
      // Media/terms/recovery: docs/re-notes/dxball2-installer-registry-10628-20261220.md.
      dxball2_classic_demo_134_installer: {
        name: 'DX-Ball 2 Classic Demo 1.34 (Longbow, January 2017 maintained installer)',
        localOnly: true,
        exe: 'binaries/shareware/dxball2-classic-demo-134-setup/DX-Ball 2 Demo Install.exe',
        exeGuestPath: 'C:\\Downloads\\DX-Ball 2 Demo Install.exe',
        workingDirectory: 'C:\\Downloads',
        requiredFiles: true,
        files: [],
      },
      // Publisher-maintained January 2017 demo 1.5.7: complete original installer ONLY.
      // Rival Ball Demo Install.exe: 6144240 bytes, SHA256
      // 451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf.
      // Media/terms/recovery: docs/re-notes/rival-ball-installer-registry-10620-20261220.md.
      rival_ball_demo_157_installer: {
        name: 'Rival Ball Demo 1.5.7 (Longbow, January 2017 maintained installer)',
        localOnly: true,
        exe: 'binaries/shareware/rival-ball-demo-157-setup/Rival Ball Demo Install.exe',
        exeGuestPath: 'C:\\Downloads\\Rival Ball Demo Install.exe',
        workingDirectory: 'C:\\Downloads',
        requiredFiles: true,
        files: [],
      },
      // Exact eGames edition: original installer/setup ONLY; installed export absent.
      // Evaluation licence includes advertising technology and occasional Internet use.
      // Media, terms and recovery: docs/re-notes/speedy-eggbert-installer-registry-10612-20261220.md.
      speedy_eggbert_egames_demo_installer: {
        name: 'Speedy Eggbert Demo (eGames, original installer/setup)',
        localOnly: true,
        exe: 'binaries/shareware/speedy-eggbert-egames-demo-setup/spdegb.exe',
        exeGuestPath: 'C:\\SPEEDY_EGGBERT_SETUP\\spdegb.exe',
        workingDirectory: 'C:\\SPEEDY_EGGBERT_SETUP',
        requiredFiles: true,
        files: [{
          url: 'binaries/shareware/speedy-eggbert-egames-demo-setup/file_id.diz',
          vfsPath: 'C:\\SPEEDY_EGGBERT_SETUP\\file_id.diz', size: 262,
        }],
      },
      // Original LaserAge 1.7 SFX/setup ONLY, with complete outer ZIP companions.
      // Installed bytes were not exported; GetKerningPairsA game blocker remains.
      // Exact media/rights/recovery: docs/re-notes/laserage-installer-registry-10604-20261220.md.
      laserage_original_17_installer: {
        name: 'LaserAge 1.7 (Freeform Interactive/Ingava, original installer/setup)',
        localOnly: true,
        exe: 'binaries/shareware/laserage-original-17-setup/LASERA~1.EXE',
        exeGuestPath: 'C:\\LASERAGE_SETUP\\LASERA~1.EXE',
        workingDirectory: 'C:\\LASERAGE_SETUP',
        requiredFiles: true,
        files: [{
          url: 'binaries/shareware/laserage-original-17-setup/FILE_ID.DIZ',
          vfsPath: 'C:\\LASERAGE_SETUP\\FILE_ID.DIZ', size: 484,
        }],
      },
      // Original 1998 Robert Vasicek WinSoko 2.0 bootstrap ONLY; not installed game.
      // Sole ZIP member; exact recovery and unreviewed installer terms:
      // docs/re-notes/winsoko-installer-registry-10556-20261220.md.
      winsoko_original_20_installer: {
        name: 'WinSoko 2.0 (Robert Vasicek, 1998 original installer/setup)',
        localOnly: true,
        exe: 'binaries/shareware/winsoko-original-20-setup/WinSokoSetup.exe',
        exeGuestPath: 'C:\\WINSOKO_SETUP\\WinSokoSetup.exe',
        workingDirectory: 'C:\\WINSOKO_SETUP',
        requiredFiles: true,
        files: [],
      },
      // Robert Epps's original Windows 3.0 release; runtime untested.
      // Exact three-file recovery and UNKNOWN permission boundary:
      // docs/re-notes/alien-force-original-registry-10548-20261220.md.
      alien_force_original: {
        name: 'Alien Force (Robert Epps, Windows 3.0 original)',
        localOnly: true,
        exe: 'binaries/shareware/alien-force-original/AFORCE.EXE',
        exeGuestPath: 'C:\\AFORCE\\AFORCE.EXE',
        workingDirectory: 'C:\\AFORCE',
        requiredFiles: true,
        files: [
          ['AFORCE.HLP', 2880], ['READ.ME', 1583],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/alien-force-original/' + name,
          vfsPath: 'C:\\AFORCE\\' + name, size,
        })),
      },
      // Steve Stancliff's original December 1992 freeware; runtime untested.
      // Exact two-file recovery and permission limits:
      // docs/re-notes/winrisk-original-registry-10540-20261220.md.
      winrisk_original_freeware: {
        name: 'Windows Risk 2.11 Freeware (December 1992)',
        localOnly: true,
        exe: 'binaries/shareware/winrisk-original-211/WINRISK.EXE',
        exeGuestPath: 'C:\\WINRISK\\WINRISK.EXE',
        workingDirectory: 'C:\\WINRISK',
        requiredFiles: true,
        files: [{
          url: 'binaries/shareware/winrisk-original-211/WINRISK.HLP',
          vfsPath: 'C:\\WINRISK\\WINRISK.HLP', size: 6474,
        }],
      },
      // Brian L. Goble's original 1993 v1.0 shareware, direct-copy installation.
      // Prepared manifest only; original runtime untested. Exact recovery/terms:
      // docs/re-notes/microman-original.md. Keep all nine original files together.
      microman_original_shareware: {
        name: 'The Adventures of MicroMan - Adventure 1: Crazy Computers 1.0 Shareware',
        localOnly: true,
        exe: 'binaries/shareware/microman-original-10/MICRO1.EXE',
        exeGuestPath: 'C:\\MICRO1\\MICRO1.EXE',
        workingDirectory: 'C:\\MICRO1',
        requiredFiles: true,
        files: [
          ['MICRO1.IMG', 252124], ['MICRO1.PG1', 15826],
          ['MICRO1.PG2', 53100], ['MICRO1.RMP', 69126],
          ['MICRO1.TXT', 11002], ['MICRO1.WAV', 32318],
          ['README.TXT', 2819], ['REGISTER.TXT', 1820],
        ].map(([name, size]) => ({
          url: 'binaries/shareware/microman-original-10/' + name,
          vfsPath: 'C:\\MICRO1\\' + name, size,
        })),
      },
      // Original 4.04 shareware, normal default Inno installation; local use only.
      // Recovery, author terms and installed hashes: demonstar-shareware-files.json
      // and docs/re-notes/demonstar-corpus-perf-9040-20261219.md.
      demonstar_shareware: {
        name: 'DemonStar 4.04 Shareware (local)',
        localOnly: true,
        exe: 'test/binaries/candidates/demonstar-shareware-404/installed/program files/demonstar_shareware/ds.exe',
        exeGuestPath: 'C:\\Program Files\\DemonStar_Shareware\\ds.exe',
        workingDirectory: 'C:\\Program Files\\DemonStar_Shareware',
        localFileManifest: 'lib/demonstar-shareware-files.json',
        files: [],
        requiredFiles: true,
        spawnProcesses: true,
      },
      // September 1995 README: Windows 95 runs FURY3X.EXE directly.
      // All 175 original files; trial has no save/resume. Mirror provenance
      // and exact media pins: lib/fury3-original-trial-fixture.json.
      fury3_original_trial: {
        name: 'Microsoft Fury3 Trial (September 1995)',
        localOnly: true,
        exe: 'test/binaries/candidates/fury3_trial/FURY3X/FURY3X.EXE',
        exeGuestPath: 'C:\\FURY3X\\FURY3X.EXE',
        workingDirectory: 'C:\\FURY3X',
        localFileManifest: 'lib/fury3-original-trial-fixture.json',
        files: [],
        requiredFiles: true,
        spawnProcesses: true,
      },
      // Original six-member WinZip wrapper, not a preinstalled game tree.
      // Extract normally, close WinZip, then launch C:\FrogDemo\Frogdemo.exe
      // through Shell. Video Setup writes its own INI and launches frogger.dat.
      // Media identity/recovery: lib/frogger-original-demo-fixture.json.
      frogger_original_demo_installer: {
        name: 'Frogger Demo Original Installer',
        localOnly: true,
        exe: 'binaries/shareware/frogger-original-demo/FROGGER.EXE',
        exeGuestPath: 'C:\\FROGGER.EXE',
        workingDirectory: 'C:\\',
        files: [],
        requiredFiles: true,
        spawnProcesses: true,
      },
      // Original October 1997 shareware; complete unmodified ZIP, README direct launch.
      // First gameplay and normal Quit: docs/re-notes/dink-original-demo-8856-20261219.md.
      // The original LEVEL# filenames need URL escaping in the browser; Node reads
      // filesystem paths. These exact guest-path overrides replace the ten raw
      // manifest URLs in both existing loaders, without renaming original files.
      dink_original_demo: {
        name: 'Dink Smallwood 1.01 Shareware',
        exe: 'binaries/shareware/dink-original-101/DINK.EXE',
        exeGuestPath: 'C:\\Dink101\\DINK.EXE',
        workingDirectory: 'C:\\Dink101',
        localFileManifest: 'lib/dink-original-demo-files.json',
        files: [["DINK/GRAPHICS/INTER/LEVEL#/LN-01.BMP",1284],["DINK/GRAPHICS/INTER/LEVEL#/LN-02.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-03.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-04.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-05.BMP",1284],["DINK/GRAPHICS/INTER/LEVEL#/LN-06.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-07.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-08.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-09.BMP",1352],["DINK/GRAPHICS/INTER/LEVEL#/LN-10.BMP",1352]].map(([name, size]) => ({
          url: 'binaries/shareware/dink-original-101/' + (typeof window === 'undefined'
            ? name : name.split('/').map(encodeURIComponent).join('/')),
          vfsPath: 'C:\\Dink101\\' + name.replace(/\//g, '\\'), size,
        })),
      },
      // Exact original closure/guest paths from the accepted 20261020 CLI run.
      // Private route only; recover and hash-check assets per the linked note.
      madbomber: {
        exe: 'test/binaries/candidates/madbomber/original/madbomber.exe',
        exeGuestPath: 'C:\\MADBOMBER\\madbomber.exe',
        workingDirectory: 'C:\\MADBOMBER',
        threads: false,
        requiredFiles: true,
        dlls: [
          "test/binaries/candidates/madbomber/original/jpeg.dll",
          "test/binaries/candidates/madbomber/original/libpng1.dll",
          "test/binaries/candidates/madbomber/original/msvcr70.dll",
          "test/binaries/candidates/madbomber/original/SDL_image.dll",
          "test/binaries/candidates/madbomber/original/SDL_mixer.dll",
          "test/binaries/candidates/madbomber/original/SDL.dll",
          "test/binaries/candidates/madbomber/original/zlib.dll",
          "test/binaries/candidates/madbomber/dependencies/msvcrt.dll"
        ],
        files: [
          "AUTHORS.txt",
          "CHANGES.txt",
          "COPYING.txt",
          "data/images/bar.png",
          "data/images/game/background.png",
          "data/images/game/bomb/bomb0.png",
          "data/images/game/bomb/bomb1.png",
          "data/images/game/bomb/bomb2.png",
          "data/images/game/bomb/bomb3.png",
          "data/images/game/bomb/explosion1.png",
          "data/images/game/bomb/explosion2.png",
          "data/images/game/bomber/bomber-amazed.png",
          "data/images/game/bomber/bomber-happy.png",
          "data/images/game/bomber/bomber-sad.png",
          "data/images/game/bucket/bucket1.png",
          "data/images/game/bucket/bucket1red.png",
          "data/images/game/bucket/bucket2.png",
          "data/images/game/bucket/bucket2red.png",
          "data/images/game/bucket/bucket3.png",
          "data/images/game/bucket/bucket3red.png",
          "data/images/game/bucket/small-bucket1.png",
          "data/images/game/bucket/small-bucket1red.png",
          "data/images/game/bucket/small-bucket2.png",
          "data/images/game/bucket/small-bucket2red.png",
          "data/images/game/bucket/small-bucket3.png",
          "data/images/game/bucket/small-bucket3red.png",
          "data/images/game/drop/drop-down.png",
          "data/images/game/drop/drop-left-down.png",
          "data/images/game/drop/drop-left-up.png",
          "data/images/game/drop/drop-left.png",
          "data/images/game/drop/drop-right-down.png",
          "data/images/game/drop/drop-right-up.png",
          "data/images/game/drop/drop-right.png",
          "data/images/game/drop/drop-up.png",
          "data/images/game/game-over.png",
          "data/images/game/highscore.png",
          "data/images/game/numbers/0.png",
          "data/images/game/numbers/0red.png",
          "data/images/game/numbers/1.png",
          "data/images/game/numbers/1red.png",
          "data/images/game/numbers/2.png",
          "data/images/game/numbers/2red.png",
          "data/images/game/numbers/3.png",
          "data/images/game/numbers/3red.png",
          "data/images/game/numbers/4.png",
          "data/images/game/numbers/4red.png",
          "data/images/game/numbers/5.png",
          "data/images/game/numbers/5red.png",
          "data/images/game/numbers/6.png",
          "data/images/game/numbers/6red.png",
          "data/images/game/numbers/7.png",
          "data/images/game/numbers/7red.png",
          "data/images/game/numbers/8.png",
          "data/images/game/numbers/8red.png",
          "data/images/game/numbers/9.png",
          "data/images/game/numbers/9red.png",
          "data/images/game/paused.png",
          "data/images/game/press-escape.png",
          "data/images/game/press-fire.png",
          "data/images/highscore/highscore.png",
          "data/images/highscore/letters.png",
          "data/images/icon.png",
          "data/images/loading.png",
          "data/images/make-offs.sh",
          "data/images/options/0percent-off.png",
          "data/images/options/0percent.png",
          "data/images/options/100percent-off.png",
          "data/images/options/100percent.png",
          "data/images/options/25percent-off.png",
          "data/images/options/25percent.png",
          "data/images/options/50percent-off.png",
          "data/images/options/50percent.png",
          "data/images/options/75percent-off.png",
          "data/images/options/75percent.png",
          "data/images/options/detail.png",
          "data/images/options/difficulty.png",
          "data/images/options/effects.png",
          "data/images/options/hard-off.png",
          "data/images/options/hard.png",
          "data/images/options/music.png",
          "data/images/options/normal-off.png",
          "data/images/options/normal.png",
          "data/images/options/ok-off.png",
          "data/images/options/ok.png",
          "data/images/options/options.png",
          "data/images/options/player-one.png",
          "data/images/options/player-two.png",
          "data/images/options/volume.png",
          "data/images/options/zen-off.png",
          "data/images/options/zen.png",
          "data/images/spray-black.png",
          "data/images/spray-blue.png",
          "data/images/spray-cyan.png",
          "data/images/title/exit-off.png",
          "data/images/title/exit.png",
          "data/images/title/highscore-off.png",
          "data/images/title/highscore.png",
          "data/images/title/one-player-off.png",
          "data/images/title/one-player.png",
          "data/images/title/options-off.png",
          "data/images/title/options.png",
          "data/images/title/title.png",
          "data/images/title/two-player-vs-off.png",
          "data/images/title/two-player-vs.png",
          "data/images/title/two-players-off.png",
          "data/images/title/two-players.png",
          "data/music/astraltr.mod",
          "data/music/bizjung.it",
          "data/music/fdn-arab.s3m",
          "data/music/gluppobe.mod",
          "data/music/waterfal.mod",
          "data/sounds/bigexplosion.wav",
          "data/sounds/can-shake.wav",
          "data/sounds/confirm.wav",
          "data/sounds/explosion.wav",
          "data/sounds/fuse.wav",
          "data/sounds/highscore.wav",
          "data/sounds/level8.wav",
          "data/sounds/oneup.wav",
          "data/sounds/select.wav",
          "data/sounds/splash1.wav",
          "data/sounds/splash2.wav",
          "data/sounds/splash3.wav",
          "data/sounds/splash4.wav",
          "data/sounds/splash5.wav",
          "data/sounds/splash6.wav",
          "data/sounds/splash7.wav",
          "data/sounds/splash8.wav",
          "data/sounds/spray.wav",
          "INSTALL.txt",
          "jpeg.dll",
          "libpng1.dll",
          "madbomber.exe",
          "msvcr70.dll",
          "README.txt",
          "SDL_image.dll",
          "SDL_mixer.dll",
          "SDL.dll",
          "TODO.txt",
          "zlib.dll"
        ].map(name => ({
          url: 'test/binaries/candidates/madbomber/original/' + name,
          vfsPath: 'C:\\MADBOMBER\\' + name.replace(/\//g, '\\'),
        })),
      },
      // Original NE setup; game registration follows a reviewed real install.
      lords2_demo_setup: {
        exe: localDemoInstallerRoot + 'lords2-demo/original/SETUP.EXE',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'lords2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // Original InstallShield payload plus its original loose-file overlays.
      // Locally installed media only; no public desktop or synthesized settings.
      carmageddon_tdr2000_demo: {
        exe: win98GamesADRoot + 'Carmageddon TDR2000 demo-D3D-installed/Tdr2000Demo.exe',
        dlls: [win98GamesADRoot + 'Carmageddon TDR2000 demo-D3D-installed/Mss32.dll'],
        files: [],
        localFileManifest: win98GamesADRoot + 'Carmageddon TDR2000 demo-D3D-installed/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Arrows drive; Space is the handbrake, Insert recovers the car
        // (docs/re-notes/carmageddon-tdr2000-demo.md, from the readme).
        touchControls: drivingTouchControls({ extras: [[0x20, 'Handbrake'], [0x2D, 'Recover']] }),
      },
      notepad:  { exe: 'binaries/notepad.exe', files: helpFiles('notepad') },
      calc:     { exe: 'binaries/calc.exe', dlls: ['binaries/dlls/msvcrt.dll'], files: helpFiles('calc') },
      // A fixed 640x480 window placed at the CW_USEDEFAULT cascade (20,20)
      // ends at 660x500, past a 640x480 desktop (window-fit sweep,
      // scratch/runs/20261214T2445Z-win-fit). minDesktop is the smallest standard desktop holding it.
      freecell: { exe: 'binaries/entertainment-pack/freecell.exe', dlls: ['binaries/entertainment-pack/cards.dll'], files: helpFiles('freecell'), runSlice: CARD_RUN_SLICE,
        minDesktop: { w: 800, h: 600 } },
      sol:      { exe: 'binaries/entertainment-pack/sol.exe', dlls: ['binaries/entertainment-pack/cards.dll'], files: ['binaries/help/sol.hlp'], runSlice: CARD_RUN_SLICE },
      cruel:    { exe: 'binaries/entertainment-pack/cruel.exe', dlls: ['binaries/entertainment-pack/cards.dll'], runSlice: CARD_RUN_SLICE },
      golf:     { exe: 'binaries/entertainment-pack/golf.exe', dlls: ['binaries/entertainment-pack/cards.dll'], runSlice: CARD_RUN_SLICE },
      // keepAspect: Pegged scales its cross-shaped board to the client rect on
      // each axis independently, so a portrait phone turns every hole into a
      // vertical ellipse. See lib/renderer.js _singleAppMaximizeRect.
      //
      // The NUMBER is the client aspect the board wants, not the one the app
      // was born with. Pegged asks for a 240x240 OUTER window and stretches a
      // 7x7 grid into whatever client that leaves, so its own default client
      // (241x203 here, 232x195 on real Win98) already makes every hole a 1.25
      // wide ellipse -- `true` would preserve that distortion on the phone.
      // Measured at 375x667 by photographing the board and taking the peg
      // grid's bounding box: 1.188 (the natural aspect) -> 285x254 CSS, holes
      // 20x16; 1.074 -> 285x264; 0.91 -> 285x310 (overshot, now tall); 0.99 ->
      // 285x290 with holes 20x19, i.e. a square board and round holes. It is
      // also the bigger picture -- the board gains 14% of its height and the
      // teal above and below drops from 43% of the screen to 38%.
      pegged:   { exe: 'binaries/entertainment-pack/pegged.exe', keepAspect: 0.99 },
      snake:    {
        exe: 'binaries/entertainment-pack/snake.exe',
        // Rattler Race steers the snake with the arrow keys and starts a level
        // on F2. Measured, not assumed: with the game running, one Left
        // keydown moves 5.5% of the window's pixels against a 0% frame-to-
        // frame baseline, and Up/Down each move the snake too. Four-way — a
        // snake has no diagonals, and an accidental two-key diagonal on an
        // eight-way pad reads as whichever arrow arrived last.
        // Same treatment as Rodent's Revenge next door, and for the same
        // reason: the part of this window worth the phone's screen is the
        // playfield, not the menu bar and score strip above it. Measured off a
        // rendered frame -- the 266x352 window's red-bordered field runs
        // x 3..262, y 81..347 -- so the crop is the field including its wall,
        // and `contain` keeps every cell on screen rather than filling the
        // phone with the middle of it. The rest of the phone belongs to the
        // controls below.
        //
        // It also settles the clipping: Rattler puts its own window at x=158,
        // which hangs 24px off the right of a 400-wide phone desktop, and the
        // single-app crop is the window union CLAMPED to the canvas, so the
        // score box used to be cut through a digit. A contain crop sizes the
        // desktop around the window's whole extent first.
        // The crop STARTS above the score strip, not at the field's red wall
        // (y 81). Portrait got the strip for free, because `contain` grows the
        // crop back up to reach the screen's aspect -- but landscape is short
        // and grows it not at all, so a field-only crop showed no score
        // whatever. Lives and score are game state in Rattler; they are worth
        // the few percent of board scale that including them costs.
        //
        // Every bound below is measured off a rendered frame, in window-local
        // pixels of the 266x352 window (a `--trace`-free capture of the guest
        // desktop for the columns, and the phone-sized browser Fit picture,
        // divided by its 1.0653 scale, for the rows where the lives are drawn):
        //
        //   x 0..2, 263..265   the 3D window border -- furniture
        //   x 3..262           the red playfield wall and everything inside it
        //   x ..259            the rightmost column the score readout touches,
        //                      so a right edge at 262 clears it by 3px
        //   y 39               the menu bar's shadow, the last row of chrome
        //   y 46..65           the life icons (their heads start at 46)
        //   y 47..66           the sunken score box
        //   y 69..76           the level bar
        //   y 81..347          the playfield including its wall
        //   y 41..347          the client rect (3px border, 41px of chrome)
        //
        // y 47 was one row too low and sliced the tops off the snake heads --
        // the report that produced this crop. 44 keeps them with two rows of
        // air and still clears the menu shadow; 348 is one past the field's
        // bottom wall, so the bottom border goes the way the side ones do.
        //
        // Fractions rather than pixels-from-the-top is safe HERE and would not
        // be everywhere: a panel of fixed pixel height reads as a smaller and
        // smaller fraction as the window grows, so a crop like this one drifts
        // into the artwork on any app that maximizes. Rattler does not -- its
        // window is 266x352 with `_maximized` false on a 640x480 desktop, on a
        // 424x494 one and on a 667x375 one, three different canvases and the
        // same rect -- so the denominator is a constant and the fractions are
        // just a different spelling of the pixels.
        mobileCrop: { x: 3 / 266, y: 44 / 352, w: 260 / 266, h: 304 / 352, contain: true },
        touchControls: {
          viewToggle: true,
          landscapeCenterControls: true,
          // Cross pad: Rattler turns the snake on a keystroke and holding an
          // arrow does not steer it any harder.
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          swipes: true,
          buttons: [
            { vk: 0x71, label: 'New game', pos: 'br' },
          ],
        },
      },
      // keepAspect: Taipei lays its 144-tile turtle out to fill the client rect
      // per axis, so a portrait client draws tall narrow tiles rather than more
      // board. Reversi, next door, is deliberately NOT flagged: it draws a
      // fixed-size board centred in whatever it is given, which is the
      // behaviour full-canvas maximize is right for.
      // singleAppMaximize: false -- Taipei draws its title splash with a DC
      // outside WM_PAINT, and its WM_PAINT draws only a dealt board. The phone
      // maximize (SC_MAXIMIZE, sent once the window appears) repainted the
      // client after the splash, so phones showed an empty green window until
      // the first tap. At its own size the renderer zooms it instead.
      taipei:   { exe: 'binaries/entertainment-pack/taipei.exe', keepAspect: true, singleAppMaximize: false },
      tictac:   { exe: 'binaries/entertainment-pack/tictac.exe', runSlice: CARD_RUN_SLICE },
      reversi:  { exe: 'binaries/entertainment-pack/reversi.exe',
        runSlice: CARD_RUN_SLICE,
        // Measured off a native 640x480 capture: the window is 320x384 at
        // 20,20 and the green baize runs x=24..335, y=62..399 on screen, so
        // window-relative the board is 4,42 312x338 and every edge of the
        // remainder is caption, menu bar or the 4px frame. Reversi does not
        // resize -- the window is that size on a 424x494 phone desktop as
        // much as on a 640x480 one -- so these denominators are constants and
        // the fractions are just a different spelling of those pixels.
        // `contain` because a board game's board must never be cut: the
        // 8x8 grid is the whole state of the game.
        mobileCrop: { x: 4 / 320, y: 42 / 384, w: 312 / 320, h: 338 / 384, contain: true },
      },
      winmine_wep: { exe: 'binaries/entertainment-pack/winmine.exe', runSlice: CARD_RUN_SLICE },
      // The original 16-bit NE builds. Their DLLs are NE too, so they do not
      // go in `dlls` (which loads 32-bit PEs) — host.js fetches them from the
      // exe's own directory once it sees the task is 16-bit.
      winmine16:  { exe: 'binaries/win98-16bit/WINMINE.EXE', runSlice: CARD_RUN_SLICE },
      freecell16: { exe: 'binaries/win98-16bit/FREECELL.EXE', runSlice: CARD_RUN_SLICE },
      sol16:      { exe: 'binaries/win98-16bit/SOL.EXE', runSlice: CARD_RUN_SLICE },
      // Windows Me Traditional Chinese (4.90.3000) accessories, extracted
      // from BASE2.CAB of the WinWorld ISO (hashes in test/binaries/SOURCES.md).
      // Big5 resources, so they run under CP950. Minesweeper, FreeCell and
      // Solitaire are still the 16-bit NE builds in Me; their CARDS.DLL is
      // fetched from the exe's own directory like the Win98 16-bit trio.
      notepad_cht:  { exe: 'binaries/winme-cht/notepad.exe', ansiCodePage: 950 },
      calc_cht:     { exe: 'binaries/winme-cht/calc.exe', dlls: ['binaries/dlls/msvcrt.dll'], ansiCodePage: 950 },
      mspaint_cht:  { exe: 'binaries/winme-cht/mspaint.exe', ansiCodePage: 950 },
      winmine_cht:  { exe: 'binaries/winme-cht/winmine.exe', runSlice: CARD_RUN_SLICE, ansiCodePage: 950 },
      freecell_cht: { exe: 'binaries/winme-cht/freecell.exe', files: ['binaries/winme-cht/freecell.hlp'], runSlice: CARD_RUN_SLICE, ansiCodePage: 950 },
      sol_cht:      { exe: 'binaries/winme-cht/sol.exe', runSlice: CARD_RUN_SLICE, ansiCodePage: 950 },
      mshearts16: {
        exe: 'binaries/win98-16bit/MSHEARTS.EXE',
        runSlice: CARD_RUN_SLICE,
        // Hearts is a NetDDE game: one player deals, the others join the
        // table. It never names a machine on the wire — the conversation is
        // opened by broadcast on the segment — so unlike Liquid War there is
        // no address for anyone to type in.
        //
        // `room: 'auto'` (lib/vlan-room.js): the dealer's DdeNameService opens
        // a room without asking anything, a player's DdeConnect is shown who
        // is dealing (src/09f-win16-ddeml.wat). The dealer is known to be
        // dealing from its own service table -- asking over the wire would
        // reach its XTYP_CONNECT callback, which seats whoever asked.
        lan: {
          exe: 'MSHEARTS.EXE',
          label: 'Hearts',
          onDemand: true,
          room: 'auto',
          hostProbe: { protocol: 'serving', dde: true },
          hint: 'One of you picks “I want to be the dealer”, the other picks '
            + '“I want to connect to another game” and types any name.',
        },
      },
      // All 29 Entertainment Pack games. The three recovered last (Rodent's
      // Revenge, Fuji Golf, and Tic Tac Drop) are pinned to Archive.org-primary
      // source hashes in docs/win16-app-sources.md. Re-measure the complete
      // 31-executable corpus with `node tools/wep32-compare.js
      // --dir=test/binaries/wep16` (WEP1/WEP2 each also contain IdleWild).
      wep16_cruel:    wep16('WEP1', 'CRUEL'),
      wep16_golf:     wep16('WEP1', 'GOLF'),
      // IdleWild's six screens are NE modules of their own, under an .IW
      // extension — deliberately not listed: see win16FileCandidates.
      wep16_idlewild: wep16('WEP1', 'IDLEWILD', [], ['WEPUTIL']),
      wep16_pegged:   wep16('WEP1', 'PEGGED'),
      wep16_tetris:   { ...wep16('WEP1', 'TETRIS', ['TETRIS.INI', 'TETRIS.HST']),
        // Arrows move and Down drops (re-notes/wep16-tetris.md); F2 is New game.
        // Cross pad: one column per press, the repeat slides a piece across.
        touchControls: {
          viewToggle: true,
          landscapeCenterControls: true,
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          buttons: [{ vk: 0x71, label: 'New game', pos: 'br' }],
        },
      },
      wep16_tic:      wep16('WEP1', 'TIC'),
      wep16_tp:       wep16('WEP1', 'TP'),
      wep16_winmine:  wep16('WEP1', 'WINMINE'),
      wep16_freecell: wep16('WEP2', 'FREECELL', [], ['WEPUTIL']),
      wep16_jigsawed: wep16('WEP2', 'JIGSAWED',
        ['BRICKS.BMP', 'FISH.BMP', 'RUG.BMP', 'TANKER.BMP', 'TREES.BMP'],
        ['WEPUTIL']),
      // The game step is the exported TIMERPROC 1:0x80c (ne-exports): the
      // flooz advances once per timer tick, inside one long fill call per
      // piece that pumps the timer itself, so no fill function marks a step.
      // 308 TIMERPROC entries in the first 160 batches (20000 blocks) after
      // the start dialog.
      wep16_pipe:     { ...wep16('WEP2', 'PIPE'),
        perf: { logicalFrame: { label: 'GAME', address: { seg: 1, off: 0x80c } } } },
      wep16_rattler:  { ...wep16('WEP2', 'RATTLER', ['FIELD100.DLL'], ['FIELD100', 'WEPUTIL']),
        // The same layout as the 32-bit `snake`: one turn per WM_KEYDOWN
        // (re-notes/wep16-rattler.md), so a cross pad and swipes.
        touchControls: {
          viewToggle: true,
          landscapeCenterControls: true,
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          swipes: true,
          buttons: [{ vk: 0x71, label: 'New game', pos: 'br' }],
        },
      },
      // VBRUN checks the custom-control DLL through the filesystem before it
      // asks KERNEL to load the module, so FIELD100 is both data and a module.
      // Rodent's Revenge is played entirely from the keyboard: an arrow
      // keydown/keyup pair moves the mouse one square and pushes the block in
      // front of it, F2 deals a new game and F3 pauses (docs/re-notes/
      // wep16-rodent.md, and test/test-win16-vb-gameplay.js proves the key
      // reaches the VB picture child that owns focus). Four-way, because the
      // mouse moves on the grid axes only. Pause is left off deliberately —
      // a phone screen is small and it is not needed to play.
      wep16_rodent:   { ...wep16('WEP2', 'RODENT', ['FIELD100.DLL'], ['FIELD100', 'WEPUTIL']),
        // The 276px FIELD100 board includes the one-tile outer wall. Keep
        // every cell visible; the remaining phone area belongs to controls.
        // The fixed 282x357 window has caption/menu at y=0..37, the
        // stopwatch crown beginning at y=40, and the board at y=78..356.
        // Landscape is height-limited: drop only caption/menu furniture and
        // the final ~13px outer-wall row. Keep lives and the whole stopwatch.
        mobileCrop: { x: 3 / 282, y: 78 / 357, w: 276 / 282, h: 276 / 357,
          contain: true, portraitTrimX: 12,
          fitFocusLandscape: { width: 282, top: 38, bottom: 13 } },
        touchControls: {
          viewToggle: true,
          boardLayout: true,
          landscapeLeftInset: 8,
          // A tile game, not a joystick game: one keystroke moves the mouse
          // one square, and a held direction has to keep producing them. The
          // continuous pad holds a key instead, which is exactly one step per
          // press however long you lean on it.
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          // And the board itself takes a flick, which is how anyone actually
          // plays a grid game on a phone. Under 30px it is still a tap and
          // still reaches the guest, so the menus keep working.
          swipes: true,
          buttons: [
            { vk: 0x71, label: 'New game', pos: 'br' },
          ],
        },
      },
      // Stones loads the screen it is about to play as a module.
      wep16_stones:   wep16('WEP2', 'STONES',
        ['STONE.SAV', 'STONE00.DLL', 'STONE01.DLL', 'STONE02.DLL',
         'STONE03.DLL', 'STONE04.DLL', 'STONEE00.DLL', 'STONEE01.DLL',
         'STONEE02.DLL', 'STONEE03.DLL'],
        ['WEPUTIL', 'STONE00', 'STONE01', 'STONE02', 'STONE03', 'STONE04',
         'STONEE00', 'STONEE01', 'STONEE02', 'STONEE03']),
      wep16_tutstomb: wep16('WEP2', 'TUTSTOMB', [], ['WEPUTIL']),
      wep16_fujigolf: wep16('WEP3', 'FUJIGOLF', ['FUJIGOLF.DAT']),
      wep16_klotski:  wep16('WEP3', 'KLOTSKI', ['KLOTSKI.SCO']),
      wep16_lifegen:  wep16('WEP3', 'LIFEGEN', [], ['WEPUTIL']),
      // SKI is the one game in the pack that ships without a help file.
      wep16_ski:      { ...wep16('WEP3', 'SKI', [], [], false),
        // SkiFree: Down skis, Left/Right steer, F goes fast, F2 starts
        // (docs/re-notes/wep16-ski.md). A held arrow keeps steering.
        touchControls: {
          dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x46, char: 0x66, label: 'Fast', pos: 'br' },
            { vk: 0x71, label: 'New game', pos: 'br', row: 1 },
          ],
        },
      },
      wep16_tetravex: wep16('WEP3', 'TETRAVEX'),
      wep16_tripeaks: wep16('WEP3', 'TRIPEAKS'),
      wep16_wordzap:  wep16('WEP3', 'WORDZAP'),
      wep16_blakjak:  wep16('WEP4', 'BLAKJAK', wep4Sounds),
      wep16_chess:    wep16('WEP4', 'CHESS', ['OPENING.BK', 'OPENING.TXT', ...wep4Sounds]),
      // WinMain (2:0x627) only pumps messages; the game ticks from a message
      // handler and draws each tick through 7:0x0 (GetDC returns to 7:0x18;
      // WM_PAINT repaints go through BeginPaint at 2:0x29a6 instead). About 9
      // draws per guest second on Lesson 1 with no input.
      wep16_chips:    { ...wep16('WEP4', 'CHIPS',
        ['CHIPS.DAT', 'CHIP01.MID', 'CHIP02.MID', ...wep4Sounds]),
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: { seg: 7, off: 0x0 },
            verifier: { seg: 7, off: 0x18 },
          },
        },
        // Arrows move Chip one tile a press (re-notes/wep16-chips.md); Enter
        // dismisses the lesson overlay between levels.
        touchControls: {
          viewToggle: true,
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          swipes: true,
          buttons: [{ vk: 0x0D, label: 'Enter', pos: 'br' }],
        },
      },
      // Go Figure! is a Visual Basic app: its controls are .VBX modules.
      wep16_gofigure: wep16('WEP4', 'GOFIGURE',
        [...wep4Sounds, 'GAUGE.VBX', 'THREED.VBX', 'CMDIALOG.VBX'],
        ['GAUGE', 'THREED', 'CMDIALOG', 'WEP4UTIL']),
      // The step is JezzBall's timer frame function 1:0x3046 (one IsIconic,
      // GetDC, 4 BitBlt, ReleaseDC pass per frame; IsIconic returns to
      // 1:0x30a2). A Win16 step is { seg, off } in the task's own module:
      // run.js and host.js resolve it through the loader's segment table.
      // Pinned by test/test-win16-jezzball-logical-frame-gameplay.js.
      // Declare the imported score/about helper so the private dashboard
      // allows its fetch and detects an incomplete package before launch.
      wep16_jezzball: { ...wep16('WEP4', 'JEZZBALL', [...wep4Sounds, 'WEP4UTIL.DLL']),
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: { seg: 1, off: 0x3046 },
            verifier: { seg: 1, off: 0x30a2 },
          },
        },
      },
      wep16_maxwell:  wep16('WEP4', 'MAXWELL', wep4Sounds),
      // These VBX files are likewise opened before their NE modules load.
      wep16_tictacdp: wep16('WEP4', 'TICTACDP',
        ['TicTacDp.brd', 'CMDIALOG.VBX', 'THREED.VBX'], ['CMDIALOG', 'THREED']),
      mspaint98: { exe: 'binaries/mspaint.exe', files: helpFiles('mspaint') },
      notepad98: { exe: 'binaries/win98-apps/notepad98.exe', files: helpFiles('notepad') },
      wordpad:   {
        exe: 'binaries/win98-apps/wordpad.exe',
        files: helpFiles('wordpad'),
        // WordPad calls LoadLibrary for RichEdit during document-view setup.
        // Preload the native editor and its shaping dependency so their
        // DllMain/import initialization completes before WordPad creates the
        // RichEdit20A child, matching the CLI harness.
        dlls: ['binaries/dlls/riched20.dll', 'binaries/dlls/usp10.dll'],
      },
      write:     { exe: 'binaries/win98-apps/write.exe' },
      mplayer:  { exe: 'binaries/win98-apps/mplayer.exe' },
      mplay32:  { exe: 'binaries/win98-apps/mplay32.exe' },
      cdplayer: { exe: 'binaries/win98-apps/cdplayer.exe' },
      sndrec32_98: {
        exe: 'binaries/win98-apps/sndrec32.exe',
        audioCapture: true,
      },
      sndvol32: { exe: 'binaries/win98-apps/sndvol32.exe' },
      vol98:    { exe: 'binaries/win98-apps/vol98.exe' },
      fontview: {
        exe: 'binaries/win98-apps/fontview.exe',
        // This Win98 build previews NE-format .FON resources and uses the
        // VC++ 2.0/MFC 3.0 runtime pair. Load the CRT first because MFC30
        // imports it during DllMain initialization.
        dlls: ['binaries/dlls/msvcrt20.dll', 'binaries/dlls/mfc30.dll'],
        files: ['binaries/win98-apps/vgasys.fon'],
        requiredFiles: true,
        args: 'vgasys.fon',
      },
      kodakimg: { exe: 'binaries/win98-apps/kodakimg.exe' },
      kodakprv: { exe: 'binaries/win98-apps/kodakprv.exe' },
      hypertrm: { exe: 'binaries/win98-apps/hypertrm.exe' },
      telnet:   { exe: 'binaries/win98-apps/telnet.exe' },
      winipcfg: { exe: 'binaries/win98-apps/winipcfg.exe' },
      explorer98: {
        exe: 'binaries/explorer98/explorer.exe',
        // SHDOCVW forwards compatibility-shell entry points through ordinal
        // exports in SHDOC401. Loading the authentic pair is required for its
        // post-SHCreateThread startup check (SHDOC401 ordinal 200) to succeed.
        dlls: [
          'binaries/explorer98/dlls/browseui.dll',
          'binaries/explorer98/dlls/shdoc401.dll',
          'binaries/explorer98/dlls/ole32.dll',
          'binaries/explorer98/dlls/shlwapi.dll',
          'binaries/explorer98/dlls/shdocvw.dll',
          'binaries/explorer98/dlls/shell32.dll',
        ],
        startupRegistry: [
          // Explorer's aggregated desktop/browser object. The Win98
          // BROWSEUI.DLL binary contains this CLSID and both interfaces the
          // shell requests during startup.
          { keyPath: 'HKCR\\CLSID\\{ECD4FC4D-521C-11D0-B792-00A0C90312E1}\\InprocServer32',
            valueName: '', type: 1, data: 'C:\\WINDOWS\\SYSTEM\\BROWSEUI.DLL' },
        ],
      },
      regedit:  { exe: 'binaries/win98-apps/regedit.exe' },
      taskman:  { exe: 'binaries/win98-apps/taskman.exe' },
      // WELCOME.EXE opens welcome.dat before it does anything else and exits
      // when it is not there — it holds the tour's per-topic state. Windows
      // keeps it under the per-user Application Data tree, not next to the
      // exe, so it has to be mounted at that path.
      welcome98: {
        exe: 'binaries/win98-apps/welcome.exe',
        files: [{
          url: 'binaries/win98-apps/welcome.dat',
          vfsPath: 'c:\\windows\\application data\\microsoft\\welcome\\welcome.dat',
        }, {
          // Welcome opens this alongside welcome.dat on startup; without it the
          // OpenFile fails and the greeting plays silently.
          url: 'binaries/win98-apps/welcom98.wav',
          vfsPath: 'c:\\windows\\application data\\microsoft\\welcome\\welcom98.wav',
        }],
      },
      tour98:   { exe: 'binaries/win98-apps/tour98.exe' },
      sysmon:   { exe: 'binaries/win98-apps/sysmon.exe' },
      rsrcmtr:  { exe: 'binaries/win98-apps/rsrcmtr.exe' },
      cleanmgr: { exe: 'binaries/win98-apps/cleanmgr.exe' },
      claass:   { exe: 'binaries/xp/claass.exe' },
      xp_eos:   { exe: 'binaries/xp/xp_eos.exe' },
      mspaint_ep: {
        exe: 'binaries/entertainment-pack/mspaint.exe',
        debugPickerSection: 'other-apps',
      },
      mspaint: {
        exe: 'binaries/nt/mspaint.exe',
        dlls: ['binaries/dlls/msvcrt.dll', 'binaries/dlls/mfc42u.dll'],
        winver: 0x05650004,
        debugPickerSection: 'other-apps',
      },
      ski32: {
        exe: 'binaries/entertainment-pack/ski32.exe',
        debugPickerSection: 'other-games',
        // One game step per SetTimer tick: startup sets the interval
        // [0x40c678] to 40 ms and the TIMERPROC [0x40c940] = 0x4047c0, which
        // only calls the step 0x401000 while the game object exists. The 't'
        // key also jumps to 0x401000 (single-step), so the verifier is the
        // timer's return site 0x4047ce, which no other path reaches.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00401000,
            verifier: 0x004047ce,
          },
        },
        // SkiFree draws every sprite at one fixed pixel size — the skier is
        // 31x23 guest pixels on any desktop — so the whole phone's worth of
        // desktop buys more snow, never a bigger skier.
        //
        // LANDSCAPE ONLY, and the reason is that 31 CSS px is not one size: on
        // a 667x375 viewport it is 8.3% of the screen's height and reads tiny,
        // on a 375x667 one it is 4.3% of the height but sits on a screen with
        // room to spare and reads fine. Portrait was reported as right at 1:1
        // and a build that magnified both was reported as too big there, so
        // portrait keeps exactly its 400x711 desktop and its 29 CSS px skier.
        //
        // The landscape factor is BRACKETED by two reports, not guessed: 1.0
        // (667x375 desktop, 31 CSS px skier) came back "too small", and 1.5
        // (445x250, 46 CSS px) came back "too big". 1.25 is the midpoint of
        // that bracket — a 534x300 desktop and a 39 CSS px skier — and it is
        // also where the picture stops degrading: rendered side by side
        // (tools/zoom-compare-sheet.js) the "Tree Slalom" start sign already
        // overlaps the "F2 = Restart / F3 = Pause" hint sign at 1.5, in both
        // 667x375 and 710x375, while 1.25 keeps them apart. He starts ~31%
        // down the window whatever its height, so the look-ahead is ~207 guest
        // rows here against ~172 at 1.5 and ~259 at 1.0.
        mobileZoom: { landscape: 1.25 },
        // No dpad on purpose: SkiFree's skier follows the pointer, so a tap or
        // a drag on the canvas already steers it and a pad would only cover
        // the slope. What touch cannot reach is the keyboard-only pair — F
        // makes the skier go fast, F2 starts a new run.
        //
        // Fast is a `char`, not a bare `vk`, and that is the whole bug the
        // first version of this entry had. ski32.exe's wndproc honours exactly
        // four virtual keys on WM_KEYDOWN (RETURN 0x0d, ESCAPE 0x1b, F2 0x71,
        // F3 0x72 — jump table at 0x4063a8/0x4063bc); everything else is read
        // as a WM_CHAR through the table at 0x40684c/0x40686c, which covers
        // characters 0x58..0x79 only. Lowercase 'f' (0x66) toggles the speed
        // flag at 0x40c670; uppercase 'F' (0x46) is below that range and is
        // discarded, and a WM_KEYDOWN of vk 0x46 never reaches the toggle at
        // all. A pill only ever sent the virtual key, so Fast did nothing.
        // New game keeps its bare vk because F2 really is a virtual key here.
        touchControls: {
          viewToggle: false,
          keyboardCorner: 'bl',
          keyboardRow: 0,
          buttons: [
            { vk: 0x46, char: 0x66, label: 'Fast', pos: 'br' },
            { vk: 0x71, label: 'New game', pos: 'bl' },
          ],
        },
      },
      liquid_war: {
        // Held arrows steer the army's cursor; the game reads DirectInput and
        // window keys both (docs/re-notes/liquid-war.md). Enter = Play.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [{ vk: 0x0D, label: 'Enter', pos: 'tl', hold: false }],
        },
        exe: liquidWarRoot + 'lwwin.exe',
        debugPickerSection: 'other-games',
        files: liquidWarFiles,
        requiredFiles: true,
        // The room is keyed on the executable, so a Liquid War player only
        // ever sees other Liquid War players (and the server below, which
        // names the same exe). The client joins whoever is serving when it
        // first opens a socket; it then connects to the server's seat.
        lan: {
          exe: 'lwwin.exe',
          label: 'Liquid War',
          onDemand: true,
          room: 'auto',
          hint: 'pick Net game and connect to {host}.',
        },
      },
      // The dedicated server is the same tree's other executable. It has no
      // game window of its own — it prints to a console and waits — so it is
      // only interesting with a client pointed at it.
      liquid_war_server: {
        exe: liquidWarRoot + 'lwwinsrv.exe',
        debugPickerSection: 'other-games',
        files: liquidWarFiles,
        requiredFiles: true,
        args: '-private -2 -nobeep',
        // The server shares the client's room: it is the thing the other
        // player's client is looking for. It is serving while it listens
        // on 8035, which only the emulator's socket table can say.
        lan: {
          exe: 'lwwin.exe',
          label: 'Liquid War',
          onDemand: true,
          room: 'auto',
          hostProbe: { protocol: 'serving', listen: 8035 },
        },
      },
      far_manager_170: {
        exe: farManager170Root + 'Far.exe',
        files: farManager170Files,
        requiredFiles: true,
        preExtractIcon: false,
      },
      winrar_310: {
        exe: winrar310Root + 'WinRAR.exe',
        files: winrar310Files,
        requiredFiles: true,
        preExtractIcon: false,
      },
      winmine:  { exe: 'binaries/xp/winmine.exe', debugPickerSection: 'other-games', runSlice: CARD_RUN_SLICE },
      sndrec32_xp: { exe: 'binaries/xp/sndrec32.exe', debugPickerSection: 'other-apps' },
      pinball: {
        exe: 'binaries/pinball/pinball.exe',
        singleAppArgs: '-fullscreen',
        debugPickerSection: 'other-games',
        files: pinballFiles,
        // Native fullscreen avoids the window's (17,-9) startup offset.
        // Normal shows the complete 641x481 scene; Table contains the entire
        // playfield, never an aspect-fill slice through its top or flippers.
        //
        // These four numbers are the table's own bounding box in that scene,
        // measured off a rendered fullscreen frame (tools/png-rows.js --cols
        // --list, first and last line with any lit pixel): the artwork runs
        // x 23..382 and y 32..447, and its axis of symmetry is x=203 -- the
        // trapezoid's top edge is centred on 202.5 and its bottom on 203.
        //
        // The crop that was here before ran x 32..384 / y 32..481, which was
        // wrong twice over and was reported as "the table is a lil bit off
        // center": it started 9px INSIDE the table's left edge, so the bottom
        // left corner of the frame was cut off, and it carried 33 rows of
        // dead black below the table. Together those put the table's axis 5px
        // left of the picture's centre -- 16 device px at the phone's 3.2x
        // portrait scale, which is exactly what "a lil bit" looks like.
        //
        // landscapeView: 'window' -- in landscape the scarce axis is height,
        // so the WHOLE 641x481 scene is fitted to it and runs top to bottom
        // with no black bars; the gutters land left and right, where a phone
        // held sideways has room to spare and nothing is lost. Cropping to
        // the table there would throw the score panel away to buy a little
        // width nobody is short of. The chip still offers Fill on top of it.
        //
        // fitTrim is the app's own black margin, measured off the presented
        // canvas rather than guessed: scanning every source row and column of
        // the 641x481 window for a pixel above luma 8 finds 23 dead columns on
        // the left, 32 on the right, 32 dead rows on top and 33 at the bottom,
        // and nothing dead anywhere inside. Landscape fit is sized by the
        // height, so those 65 rows were costing 13.5% of the scale for
        // nothing. Note the left/top/bottom numbers are the same ones the
        // table crop starts at -- this is one border, seen twice.
        mobileCrop: { x: 23 / 641, y: 32 / 481, w: 360 / 641, h: 416 / 481,
          contain: true, fitLabel: 'Normal', zoomLabel: 'Table',
          fitTrim: { left: 23 / 641, right: 32 / 641,
            top: 32 / 481, bottom: 33 / 481 } },
        // The bindings test/test-pinball-playable.js drives: Z and '/' are the
        // flippers, Space is the plunger, F2 starts a new game. The two
        // flippers must be held together, which is why the overlay tracks
        // touches by identifier.
        //
        // The nudges are X (from the left) and '.' (from the right), and both
        // were measured rather than assumed: with a ball in play, holding
        // either moves 1.7% / 0.7% of the table's pixels against the 0.13%
        // the same frames drift on their own. They stay buttons because a
        // nudge is a deliberate act you should not commit by leaning on the
        // table; the flippers and the plunger are in-place zones instead.
        touchControls: {
          zonesOnCrop: true,
          landscapeView: 'window',
          // The flippers are not buttons in a corner: they are the parts of
          // the table you press. Left half flips left, right half flips
          // right. A small lower-right zone overrides that half beside the
          // plunger lane. The top 18% is left un-zoned so the title bar, the
          // Game menu and the two nudge chips still take an ordinary tap.
          //
          // A zone is invisible, which is the point (the control IS the
          // table) and is also how a player fails to find it. `caption` names
          // it in the letterbox UNDER the table -- never on the playfield.
          // `captionX` is a fraction of the table's width: the right flipper's
          // caption is pulled in from its zone centre so it clears the
          // plunger's in landscape, where the table is only ~300 CSS px wide.
          zones: [
            { vk: 0x5A, title: 'Left flipper', caption: 'Flipper',
              captionX: 0.24, rect: { x: 0, y: 0.18, w: 0.5, h: 0.82 } },
            { vk: 0xBF, title: 'Right flipper', caption: 'Flipper',
              captionX: 0.62, rect: { x: 0.5, y: 0.18, w: 0.5, h: 0.82 } },
            // y 0.70..1.0 of the NEW crop is scene rows 323..448, the plunger
            // lane. The old 0.72..0.97 was measured against a crop with 33
            // dead rows on the end, so its lower quarter was off the table.
            { vk: 0x20, title: 'Plunger', caption: 'Launch',
              captionX: 0.93, rect: { x: 0.88, y: 0.70, w: 0.12, h: 0.30 } },
          ],
          buttons: [
            // The nudges go in the table's own top corners, which the
            // perspective leaves black and empty, as arrows pointing the way
            // the table moves. They stay buttons -- a nudge is a deliberate
            // act you should not commit by leaning on the table -- but a
            // button that is ON the side it shoves needs no word on it.
            //
            // `fit` is the largest circle that lies inside one of those black
            // triangles, measured off a rendered frame row by row rather than
            // guessed. The table's artwork edges run x 92 -> 72 on the left
            // and 313 -> 333 on the right between rows 35 and 155, i.e. a
            // slope of one pixel out per six rows, and the crop's own corner
            // is (23, 32). Inscribing a circle against those three lines
            // gives centre (54.9, 63.9) and radius 31.9 source px -- so, as
            // fractions of the 360x416 crop: cx 0.0886, cy 0.0767, r 0.0885
            // of the WIDTH. The right corner is the mirror image.
            { vk: 0x58, icon: 'arrow-left', title: 'Nudge left',
              pos: 'board-tl', size: 40,
              fit: { cx: 0.0886, cy: 0.0767, r: 0.0885 } },
            { vk: 0xBE, icon: 'arrow-right', title: 'Nudge right',
              pos: 'board-tr', size: 40,
              fit: { cx: 0.0886, cy: 0.0767, r: 0.0885 } },
            // New game is destructive. In landscape the bottom-left rail is
            // beside the left flipper, so move this chip to the phone's top
            // left; portrait retains its bottom-left position.
            { vk: 0x71, icon: 'restart', chip: true, title: 'New game',
              pos: 'bl', landscapePos: 'tl' },
          ],
        },
      },
      pinball_plus95: {
        // Pinball's keys (test-pinball-playable.js): Z and '/' flip, Space is the
        // plunger and must be held (docs/re-notes/pinball.md), F2 starts. Corner
        // buttons rather than pinball's table zones: those are measured against
        // pinball's -fullscreen crop, which this window does not have.
        touchControls: {
          buttons: [
            { vk: 0x5A, label: 'Flip', pos: 'bl', width: 96, height: 96 },
            { vk: 0xBF, label: 'Flip', pos: 'br', width: 96, height: 96 },
            { vk: 0x20, label: 'Plunger', pos: 'br', row: 1 },
            { vk: 0x71, icon: 'restart', chip: true, title: 'New game', pos: 'tl' },
          ],
        },
        exe: 'binaries/pinball-plus95/pinball.exe',
        files: pinballPlus95Files,
        debugPickerSection: 'other-games',
      },
      freedoom2: doomLegacy('freedoom2'),
      freedm: doomLegacy('freedm'),
      dxball: {
        exe: dxballRoot + 'dxball.exe',
        files: dxballFiles,
        requiredFiles: true,
        // The high-score table, rewritten beside the program.
        persistFiles: ['c:\\score.dat'],
        preExtractIcon: false,
        mobileTouch: 'direct',
        touchControls: {
          boardLayout: true,
          mouseJoystick: { pos: 'bl', maxSpeed: 900, responseExponent: 3 },
          buttons: [{ mouseButton: 0, label: 'Launch', pos: 'br' }],
        },
      },
      // Original GLTron 0.70 Win32 payload. Local staging only; see
      // docs/recipes/gltron-original-launch.md. No runtime compatibility claim.
      gltron: {
        exe: 'binaries/gltron-0.70/gltron.exe',
        exeGuestPath: 'c:\\games\\gltron\\gltron.exe',
        workingDirectory: 'c:\\games\\gltron',
        dlls: ['binaries/gltron-0.70/zlib.dll', 'binaries/gltron-0.70/libpng.dll', 'binaries/gltron-0.70/sdl_sound.dll'],
        requiredFiles: true,
        files: [
          {"url": "binaries/gltron-0.70/MSVCR70.dll","vfsPath": "c:\\games\\gltron\\MSVCR70.dll","size": 344064,"sha256": "f68e4cdbc879423ea47d763a6768567f5f8063924f13a74239750c13fa8d168a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/SDL.dll","vfsPath": "c:\\games\\gltron\\SDL.dll","size": 225280,"sha256": "bb7415d220af8f1a140c5c01a2edd5e1b91343a5a0b6791ed9ddcb5db361a547","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/artpack.lua","vfsPath": "c:\\games\\gltron\\art\\classic\\artpack.lua","size": 26,"sha256": "0c6659ff22677def541cd810cabbd5ae0e0f20ed83a42b7f4447b95cfe82acc6","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/babbage.0.png","vfsPath": "c:\\games\\gltron\\art\\classic\\babbage.0.png","size": 72741,"sha256": "3a57444d74b0ba7293bcb03f096afb66721d6b255e3d10fae7c5d32da182ea97","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/babbage.1.png","vfsPath": "c:\\games\\gltron\\art\\classic\\babbage.1.png","size": 27535,"sha256": "72b00053582bba97836c33a9768fd2b2ba5ad3b8261d2941dafa243f2df674c7","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_floor.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_floor.png","size": 3345,"sha256": "b69886a0657f781371942eae8ea1ffb62bab3624105f9b42943941b730691af7","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_trail.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_trail.png","size": 1302,"sha256": "59301b2a6b2d53cfb7ad0b6f4f67fbb7b01cd0bd32ad8204a71ce1675ff803e4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_traildecal.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_traildecal.png","size": 226,"sha256": "257faf9a29851d28fbefda3eca0ac513e65e23c7051f0d2ffb857f2eb1a94186","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_wall_1.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_wall_1.png","size": 6539,"sha256": "d66c65c6687b0b96573f9155a0ac67d852e7584f2655dee46ef989843757bb07","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_wall_2.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_wall_2.png","size": 6388,"sha256": "296b1b70fa3d892a32a6e50e7cf05e7cf834f6bb292cab1e133bdafd0fc6f58b","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_wall_3.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_wall_3.png","size": 6899,"sha256": "7d63dff954cc4497b75cb1c16b68285364037958682162a91c2ab187858744b2","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/gltron_wall_4.png","vfsPath": "c:\\games\\gltron\\art\\classic\\gltron_wall_4.png","size": 7145,"sha256": "63fdc42bb8be6662daf0fa0e9617f6cf6b9e5bc11b6b17ac705668bd1ca12739","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/readme.txt","vfsPath": "c:\\games\\gltron\\art\\classic\\readme.txt","size": 29,"sha256": "078721088930c17b11fb2ccf074bf591ad25209c8053862029d8ba923472da90","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox0.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox0.png","size": 32092,"sha256": "e6e87f4098351e3440cdb5310adcf2b2f3cc37a3c5e307331b3c3a30b4294a4a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox1.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox1.png","size": 6136,"sha256": "c0043e221b88690084b900423a3b8501e21d44df8af4df6fd230f4f61f9e222e","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox2.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox2.png","size": 32092,"sha256": "e6e87f4098351e3440cdb5310adcf2b2f3cc37a3c5e307331b3c3a30b4294a4a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox3.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox3.png","size": 32092,"sha256": "e6e87f4098351e3440cdb5310adcf2b2f3cc37a3c5e307331b3c3a30b4294a4a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox4.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox4.png","size": 6154,"sha256": "f123e13082211046f3074fd6c0a8278e9253c1e38644eb1310ded914a6d1061a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/skybox5.png","vfsPath": "c:\\games\\gltron\\art\\classic\\skybox5.png","size": 32092,"sha256": "e6e87f4098351e3440cdb5310adcf2b2f3cc37a3c5e307331b3c3a30b4294a4a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/xenotron.0.png","vfsPath": "c:\\games\\gltron\\art\\classic\\xenotron.0.png","size": 5026,"sha256": "2917778d87b82709049f91418afa4b36e98d7d84a595748e4f6fa083891d0a2c","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/classic/xenotron.1.png","vfsPath": "c:\\games\\gltron\\art\\classic\\xenotron.1.png","size": 2612,"sha256": "211ebea3ff247340b7f8706291da4094c005aa4c0ba61e5fb6f8c78f91a0187d","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/artpack.lua","vfsPath": "c:\\games\\gltron\\art\\default\\artpack.lua","size": 0,"sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/babbage.0.png","vfsPath": "c:\\games\\gltron\\art\\default\\babbage.0.png","size": 72605,"sha256": "b0cac720ca12376d28bba097c1ae729021ac14f325560404c5b39b9c9307b293","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/babbage.1.png","vfsPath": "c:\\games\\gltron\\art\\default\\babbage.1.png","size": 40742,"sha256": "d58defd8e209d0cdf86b662b204fabae7a4e0807540795d862544297b5516b83","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron.png","size": 46135,"sha256": "b9c5f4be6dd7f53c82cdab32df918d8e3f91bea46454e764334c36e9c7d0ca67","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_bitmap.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_bitmap.png","size": 51401,"sha256": "d46eeea63621a54400abdb5180e3ed9dccb06bed37ae3c3064e67b3cc2844c8b","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_floor.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_floor.png","size": 1127,"sha256": "fc360031b7cea7cd895d8873bd3f5f4633226fa1dc455695fee2e5c21d365b8b","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_impact.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_impact.png","size": 4004,"sha256": "5ad74dbbf0b74c6a6cd19a59c1c8653aa4b8359dad6214037467c99124345669","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_logo.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_logo.png","size": 20141,"sha256": "6f597850a0188e5cf54866405ff86ee3c16c1da0d90af795b8253e8c891e05d6","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_trail.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_trail.png","size": 1056,"sha256": "201ae985db58718d145048ffe679cd6b183c80093e00b343519d3208a2de1fb5","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_traildecal.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_traildecal.png","size": 226,"sha256": "caca4876caabab1c77467bc2912990329764ff8563097b518940392bef59e884","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_wall_1.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_wall_1.png","size": 15788,"sha256": "0e36ee146878fa0ca4e792d766667be1dc309bb10e2afd98702756bad29a3a81","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_wall_2.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_wall_2.png","size": 13944,"sha256": "7e46f96058414347db38da9dd41e2f3c7c6a9fe77d3792617bd55c1b7fd357b9","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_wall_3.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_wall_3.png","size": 18827,"sha256": "82b232ee84adc52a3bf4b909f7e0bddc4006b5eb1dee9aedd686e0c8d5d4efde","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/gltron_wall_4.png","vfsPath": "c:\\games\\gltron\\art\\default\\gltron_wall_4.png","size": 17497,"sha256": "76f02ffa6a72d5b686b07da52b00eab74311f6ae6d1f1865f90c9627490b1eb0","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox0.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox0.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox1.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox1.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox2.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox2.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox3.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox3.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox4.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox4.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/skybox5.png","vfsPath": "c:\\games\\gltron\\art\\default\\skybox5.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/test.bitmap.png","vfsPath": "c:\\games\\gltron\\art\\default\\test.bitmap.png","size": 6242,"sha256": "9e9994e45ad5a1c1d8907fd0664ef3b629f8979de5681232e7833b9b7054614f","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/xenotron.0.png","vfsPath": "c:\\games\\gltron\\art\\default\\xenotron.0.png","size": 12918,"sha256": "e7fa8da91b1cd49b9c3c369dbd9a40af66a72744e558858ad9505193fb73bec2","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/default/xenotron.1.png","vfsPath": "c:\\games\\gltron\\art\\default\\xenotron.1.png","size": 5800,"sha256": "199defbf1aa6419e232bb82c573dac924eda5efa1c742da93f7c5e78057ee8f4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/artpack.lua","vfsPath": "c:\\games\\gltron\\art\\metalTron\\artpack.lua","size": 54,"sha256": "fa37083f45312bb5b80583d165957ec48d36179ea43f090e7747188b6c32431f","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/gltron_floor.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\gltron_floor.png","size": 9394,"sha256": "e3f29d9f2f2759e17d5826b662f8e2521c1c19f782e4aa9fd054169fe4dfa09b","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/gltron_wall_1.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\gltron_wall_1.png","size": 35992,"sha256": "fe314886c288b02bb9c44776c30dcabcd1f33dc0fa971ed68b9628a37b71ea1a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/gltron_wall_2.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\gltron_wall_2.png","size": 36809,"sha256": "8a7d4da2075665de4f4d944db0d91d5e720cd3c05bf0fc71f6a68549017afe91","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/gltron_wall_3.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\gltron_wall_3.png","size": 36046,"sha256": "cbdab48f8d62422d690e8b8558520fffae15376ed0fa33be0b202d7868a35863","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/gltron_wall_4.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\gltron_wall_4.png","size": 36346,"sha256": "beec1481d6636bdeb109dfd9c86c3f032af54598efdb6c28f5d3d0aecfbb13f3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox0.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox0.png","size": 76508,"sha256": "781593f2aafcd796f9311cff67c84c12dd1db3188f9bcf0671cccdfd38b7b9fe","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox1.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox1.png","size": 81,"sha256": "73433b58ccdeb63e15738243972903b41cba550b5ef02d2a3bc6a4d4220b2aa3","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox2.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox2.png","size": 72964,"sha256": "0799e25b59db691a4c24f0b32be1646c9b7f924503b8f38bbc92ca93582da428","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox3.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox3.png","size": 65511,"sha256": "2133f1b35ab47dc6d90637931181173f48c7e20a228b3c076f393f2da9e977e1","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox4.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox4.png","size": 81280,"sha256": "64bd28f0598eb1adca2807e4062c6d092b75ccc07ed1b22008f27d117a3391d2","loadMode": "required"},
          {"url": "binaries/gltron-0.70/art/metalTron/skybox5.png","vfsPath": "c:\\games\\gltron\\art\\metalTron\\skybox5.png","size": 79681,"sha256": "054d6cd7b110babcb403b7da6114cb474bc93e2a6d8f7adea0c11f451453e67a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/babbage.ftx","vfsPath": "c:\\games\\gltron\\data\\babbage.ftx","size": 52,"sha256": "aba49053af898659364c5f1e30c4afff26dcabdcdf1139eb1f20011aac9565b4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/fonts.txt","vfsPath": "c:\\games\\gltron\\data\\fonts.txt","size": 37,"sha256": "e9a5a1ffd5cdb634eb2b2f7c1ec12624d841b3855a8e20e9873af0ea1fdffa43","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/game_crash.wav","vfsPath": "c:\\games\\gltron\\data\\game_crash.wav","size": 277972,"sha256": "b02c7b0c13dd6b40fbc91efd3fbb659313d1b31b8dfa01e16c01ab27fcb3d858","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/game_engine.wav","vfsPath": "c:\\games\\gltron\\data\\game_engine.wav","size": 231096,"sha256": "c414df4b949bc56d97cd796d99a8551dc2b635a6d99353c24bf5aa2839e084f4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/game_recognizer.wav","vfsPath": "c:\\games\\gltron\\data\\game_recognizer.wav","size": 394892,"sha256": "f14abbf4c239bb8b560382f4b7bf3de1a591db601ce90649bad437ea7ce99ced","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/lightcycle-high.obj","vfsPath": "c:\\games\\gltron\\data\\lightcycle-high.obj","size": 166877,"sha256": "65735ae91f5399867cd4c68856c847c81f7dc6996068e7d4e8d2542dccc193c0","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/lightcycle-low.obj","vfsPath": "c:\\games\\gltron\\data\\lightcycle-low.obj","size": 11282,"sha256": "5508aa2322af83b9e06a71d31b187048558f9f1c197f0f8e8c7d8c7c5b02d258","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/lightcycle-med.obj","vfsPath": "c:\\games\\gltron\\data\\lightcycle-med.obj","size": 61957,"sha256": "32422c814c31992a9cf9ed9367baf967d00036446c64001bfcf30acf0b28588d","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/lightcycle.mtl","vfsPath": "c:\\games\\gltron\\data\\lightcycle.mtl","size": 527,"sha256": "f975ed75c623c7110c98475e39d090672899a53e7d5ca15c0068c456472a38fe","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/recognizer.mtl","vfsPath": "c:\\games\\gltron\\data\\recognizer.mtl","size": 242,"sha256": "3081d6e5488f444bfa7e38e154aa734acbd26e142252f348a7866709045e9b55","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/recognizer.obj","vfsPath": "c:\\games\\gltron\\data\\recognizer.obj","size": 20843,"sha256": "4639e8a840f24b5365c8335c576e87226aa60eb79fc316f8b77bd4cdc27fe3b9","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/recognizer_quad.obj","vfsPath": "c:\\games\\gltron\\data\\recognizer_quad.obj","size": 17931,"sha256": "8dcc4e4ee5cce0753d8fc1fe9a331b38f9cf0ce7af316fabe6129e9d6dc2353f","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/test.fbmp","vfsPath": "c:\\games\\gltron\\data\\test.fbmp","size": 30,"sha256": "71aecef77463157ecd2c78247b657d3f61010641652f5ce9ab9fa66f1ae80b43","loadMode": "required"},
          {"url": "binaries/gltron-0.70/data/xenotron.ftx","vfsPath": "c:\\games\\gltron\\data\\xenotron.ftx","size": 55,"sha256": "d112313073f07f34220e6b4d328d038e3d97163d7a6b94872dd7167c0aa9f619","loadMode": "required"},
          {"url": "binaries/gltron-0.70/docs/README.html","vfsPath": "c:\\games\\gltron\\docs\\README.html","size": 1173,"sha256": "f87f2df1140e693412e9a9da33601d6a5cc44df4effb736563d5f1f64d4c85a4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/gltron.exe","vfsPath": "c:\\games\\gltron\\gltron.exe","size": 180224,"sha256": "85fb5184262490f0b5967c2b12ee27c77da058364e594b0fc86be7b5814e40ec","loadMode": "required"},
          {"url": "binaries/gltron-0.70/libpng.dll","vfsPath": "c:\\games\\gltron\\libpng.dll","size": 102400,"sha256": "7852caab38839b9fa4aa62c056a7de33fb7bdc5e0d321a0bfb98dcfca15706c9","loadMode": "required"},
          {"url": "binaries/gltron-0.70/mikmod.dll","vfsPath": "c:\\games\\gltron\\mikmod.dll","size": 266240,"sha256": "4693b2563b01c12324ddf048606763b5843bd8ac9d517b826af11c02a9bbded6","loadMode": "required"},
          {"url": "binaries/gltron-0.70/music/revenge_of_cats.it","vfsPath": "c:\\games\\gltron\\music\\revenge_of_cats.it","size": 638032,"sha256": "799424a91b480a8e2552f30dd13849db3440bea7483886401b7387ec4d0dff25","loadMode": "required"},
          {"url": "binaries/gltron-0.70/ogg.dll","vfsPath": "c:\\games\\gltron\\ogg.dll","size": 49152,"sha256": "5c42869347f7f94b16bfb6e198584ccca0dc70e4d966a0b46fc83d3ea57660ec","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/artpack.lua","vfsPath": "c:\\games\\gltron\\scripts\\artpack.lua","size": 983,"sha256": "553fcd450d41149f2d98e52be38ba3b4fd71d51d162dffa6b23c60dd316ba4f1","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/audio.lua","vfsPath": "c:\\games\\gltron\\scripts\\audio.lua","size": 1521,"sha256": "502fd4908b331b1b2336b105715a021b3b9d458b611239527d7af1338d74101a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/basics.lua","vfsPath": "c:\\games\\gltron\\scripts\\basics.lua","size": 116,"sha256": "d524b0051a38da282f028ccdadab9f564b9a4313f16f75a5955c5b9ec343b57d","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/config.lua","vfsPath": "c:\\games\\gltron\\scripts\\config.lua","size": 2757,"sha256": "aeb9beec3f2c3a1ef3d202acbb28c4bf941738abd3d6ec2d8dbf4aca5c45777e","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/joystick.lua","vfsPath": "c:\\games\\gltron\\scripts\\joystick.lua","size": 345,"sha256": "4bc4627992cc3f9be4c66bbab99ac3272c4f3568041299cf3d91a07f1a102b11","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/layout.lua","vfsPath": "c:\\games\\gltron\\scripts\\layout.lua","size": 1451,"sha256": "1a4792b8bc3bcf2e2b6ca1df255ff8679d90e670de7bae64d24d10e844c002e2","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/main.lua","vfsPath": "c:\\games\\gltron\\scripts\\main.lua","size": 1508,"sha256": "3c63e65a7da27ff01d326d5b1f4edb0f4292e80843df37298e8c7eacb63d5be4","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/menu.lua","vfsPath": "c:\\games\\gltron\\scripts\\menu.lua","size": 19094,"sha256": "87b7f31b760b3121ae9e388a89e31c918afdbcac1a9d6eaed451aaa0b107291f","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/menu_functions.lua","vfsPath": "c:\\games\\gltron\\scripts\\menu_functions.lua","size": 2136,"sha256": "1ad4934c4d3d31d184d26f412c5a4da9811fbb9dcc68b5d678d1dbd498621c4a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/save.lua","vfsPath": "c:\\games\\gltron\\scripts\\save.lua","size": 797,"sha256": "15471f3fb3717d0f6d01d28fbb50a077906597be4ded8d51bc25d7df80fe4a66","loadMode": "required"},
          {"url": "binaries/gltron-0.70/scripts/video.lua","vfsPath": "c:\\games\\gltron\\scripts\\video.lua","size": 839,"sha256": "d037787ce1d62bda5147674d721fad15ad5df1675a3e2da194ecfe4298ca82e5","loadMode": "required"},
          {"url": "binaries/gltron-0.70/sdl_sound.dll","vfsPath": "c:\\games\\gltron\\sdl_sound.dll","size": 364544,"sha256": "31babd4f1e8ed6dfd412aeea8a6bbd48bf01aa24a9fe7c08a78944b0dee9142a","loadMode": "required"},
          {"url": "binaries/gltron-0.70/smpeg.dll","vfsPath": "c:\\games\\gltron\\smpeg.dll","size": 266240,"sha256": "8ac7e5ca4216805221b554db515c33002d4bbc9221229f9090bf6ff8128bfb7d","loadMode": "required"},
          {"url": "binaries/gltron-0.70/vorbis.dll","vfsPath": "c:\\games\\gltron\\vorbis.dll","size": 94208,"sha256": "beffa08c7cb38b097a0dc952f87103bc1446feaf89a967ec1c60cab568444aa8","loadMode": "required"},
          {"url": "binaries/gltron-0.70/vorbisfile.dll","vfsPath": "c:\\games\\gltron\\vorbisfile.dll","size": 28672,"sha256": "62fca20840e45118c2da437802a06e65e622b78a8c9289863a42bb040a8ee40e","loadMode": "required"},
          {"url": "binaries/gltron-0.70/zlib.dll","vfsPath": "c:\\games\\gltron\\zlib.dll","size": 53248,"sha256": "ddef1b72573bb5699b22123d16c8fcc40425f3ff53b699cd6b9c2122839dd5e9","loadMode": "required"},
        ],
      },
      blobby_volley: {
        exe: blobbyRoot + 'volley.exe',
        files: blobbyFiles,
        requiredFiles: true,
        preExtractIcon: false,
        mobileTouch: 'direct',
        // volley.exe rewrites settings.dat on a clean exit, so keeping it
        // means a person's own keys and player modes survive a reload
        // instead of reverting to the mounted copy.
        persistFiles: ['c:\\settings.dat'],
        // The shipped settings.dat changed 2026-09-20: player two moved off
        // the mouse, which is the only control a network client cannot use.
        // Anyone who had already played was running their own saved copy and
        // would never have seen that fix, so this drops the saved copy once.
        // Bump the token whenever the shipped file changes again: it changed
        // 2026-09-21, player two is the computer so a solo launch plays ADAM.
        persistReset: 'settings-2026-09-21-p2-computer',
        // NETZWERKSPIEL is DirectPlay, carried on the segment by
        // src/09d4-dplay-net.wat: the guest finds the host's session by
        // broadcast, so nobody types an address.
        lan: {
          exe: 'volley.exe',
          label: 'Blobby Volley',
          // Somebody hosting shows up in the list at launch, as for Quake.
          // With nobody hosting, nothing is asked until NETZWERKSPIEL makes
          // the guest's own DirectPlay call ask for a room (`onDemand`), so a
          // two-player game on one keyboard is never interrupted. Hosting
          // (EIN SPIEL HOSTEN → SPIEL BEGINNEN!) goes online without a
          // question and shows the page link to share; SPIELE SUCHEN shows the list when anyone is serving.
          onDemand: true,
          room: 'auto',
          // Serving means a DirectPlay session is open on this machine: the
          // probe asks with the provider's own ENUM_REQ, which only a host
          // answers, and labels the room "<session> 1/2".
          hostProbe: { protocol: 'dplay' },
          // Where a joiner goes from there. Discovery is DirectPlay's own
          // broadcast, so nobody types an address.
          join: {
            // Picked from the list while the game was searching (SPIELE
            // SUCHEN is EnumSessions, why 4): the host's reply fills the
            // game's own session list, and Up Enter takes the one session in
            // it -- the keys test-web-blobby-rtc.js used to press by hand.
            // Anywhere else (SPIEL BEGINNEN is Open, a host) there is no
            // list to pick from, and the hint says where to go instead.
            //
            // Joined from the list at launch (why 5) the game is still
            // booting: wait for the main menu to be drawn, then walk it the
            // way test-blobby-vlan.js does -- NETZWERKSPIEL, ALS GAST
            // SPIELEN..., SPIELE SUCHEN -- which ends at the same list.
            //
            // Paced by the screen, not a clock: the menu is perfectly still
            // until a key moves its highlight or changes the page (measured,
            // identical frames 16 guest-seconds apart), so each key waits for
            // the picture to answer it and settle. A key that moves nothing
            // stops the walk and the hint takes over.
            inGame: async ({ why, heard, press, step, settle, frame, colours, sleep }) => {
              if (why === 5) {
                for (let i = 0; i < 1200 && colours() <= 64; i++) await sleep(250);  // a slow phone boots slowly
                if (colours() <= 64) return false;
                // The menu fades in; it is ready once it stops changing.
                await settle({ stableMs: 500, maxMs: 8000 });
                if (!await step(['Down', 'Enter', 'Down', 'Enter', 'Down', 'Down', 'Enter'])) return false;
              } else if (why !== 4) return false;
              for (let i = 0; i < 150 && !heard(); i++) await sleep(200);
              if (!heard()) return false;
              // The list is drawn on the game's next refresh, not the frame's:
              // wait for that redraw, and press anyway if it never shows.
              await settle({ change: frame(), stableMs: 300, maxMs: 4000 });
              await press(['Up', 'Enter']);
              return true;
            },
            hint: 'pick NETZWERKSPIEL → ALS GAST SPIELEN… → SPIELE SUCHEN',
          },
          // "Host a new game" on the game-over card boots the game again in
          // a room of its own; this walks it from the main menu to hosting,
          // the keys test-blobby-vlan.js presses: NETZWERKSPIEL, EIN SPIEL
          // HOSTEN…, then the third entry, SPIEL BEGINNEN!. Paced by the
          // screen, as the join walk is.
          host: {
            inGame: async ({ step, settle, colours, sleep }) => {
              for (let i = 0; i < 1200 && colours() <= 64; i++) await sleep(250);
              if (colours() <= 64) return false;
              await settle({ stableMs: 500, maxMs: 8000 });
              return step(['Down', 'Enter', 'Enter', 'Down', 'Down', 'Enter']);
            },
            hint: 'pick NETZWERKSPIEL → EIN SPIEL HOSTEN… → SPIEL BEGINNEN!',
          },
          hint: 'Both of you pick NETZWERKSPIEL → MULTIPLAYER-OPTIONEN. One picks '
            + 'EIN SPIEL HOSTEN… → SPIEL BEGINNEN!, the other ALS GAST SPIELEN… '
            + '→ SPIELE SUCHEN and chooses the session found. Each machine drives '
            + 'its own player with ← → to move and ↑ to jump (on a phone: the pad '
            + 'to move, the one button to jump) — the shipped '
            + 'settings.dat gives both players those keys precisely so the same '
            + 'controls work whichever side you are. Instructions.txt 3.2.2 — the '
            + 'client "always gets the keys you specified for player two" — so the '
            + 'mouse that moves player two in a LOCAL game does nothing in a '
            + 'network match, measured in test-blobby-vlan.js.',
        },
        // A keyboard pad, not a mouse one, and it sends BOTH players' keys at
        // once: A/D/W (player one) together with the arrows (player two).
        // That is what lets one layout be correct everywhere without touching
        // the game's stock key assignment. In a network match each machine
        // applies only the set belonging to the player it owns and ignores
        // the other -- measured, the host holding player two's key moves that
        // blob 0.0px against 67px of natural drift (test-blobby-vlan.js) --
        // so the host's press drives red, the guest's identical press drives
        // green. In a local game both blobs answer, which is the same thing
        // one keyboard already does.
        // The arrows also have to be here for a second reason: Blobby's menus
        // are arrow+Enter driven, a phone tap does not work them at all
        // (measured: tapping SPIEL STARTEN does nothing), and the selection
        // does not wrap past ENDE -- so the pad needs both vertical
        // directions and an Enter button, or a phone cannot leave the menu.
        // A mouse joystick can do none of this: it emits no key events at all
        // (lib/touch-controls.js), and the mouse reaches player two only in a
        // LOCAL game.
        // settings.dat is the game's own stock file, regenerable with
        // tools/blobby-settings.js --control=keyboard,computer; its format,
        // and why a stored COMPUTER never reaches a network match (both
        // entry points overwrite CONTROL for the match), are in
        // docs/re-notes/blobby-volley.md.
        // Touch only, applied to whatever copy of settings.dat is about to be
        // mounted (ours, or the player's own restored one): player two's jump
        // moves off the arrow key onto Enter.
        //
        // WHY: a touch button has to carry BOTH players' jump keys, because
        // the network client is driven by player two's set and either side may
        // be the client. Player two's stock jump is UP -- which is also how
        // this game's menus move -- so one button could never be both "jump"
        // and "confirm", and the old layout needed two, with the Jump button
        // walking the menu selection every time it was pressed there. With
        // player two on Enter, both jump keys (W and Enter) are inert in the
        // menus and one button does both jobs on both sides.
        //
        // Only player two moves, and only on a touch device. Two people at one
        // keyboard keep two distinct key sets (A/D/W against arrows), and a
        // desktop player keeps the stock arrow jump entirely.
        //
        // Safe because the game indexes its key-state table with the raw VK
        // and no whitelist (0x004421dc: `movzx ebx, word [ecx]` /
        // `mov byte [edx+ebx+0x97ce35], 1`), and because no in-match code
        // gives Enter its own meaning -- every in-match read of the last-key
        // word is an any-key test (0x00448c16). See docs/re-notes/.
        // Player two's jump moves off UP, which is also how the menus move, on
        // to a key no menu and no other player owns. SPACE, not ENTER: the pad
        // sends only the local player's keys (see `lanClientTouchControls`), so
        // the jump key has to be inert for the OTHER blob, and ENTER is the
        // menu confirm every layout must carry.
        touchPatches: [
          { path: 'c:\\settings.dat', offset: 0x14, uint32: 0x20, size: 117 },
        ],
        // The default: this machine drives player one -- solo, and the host
        // seat of a LAN match.
        touchControls: {
          boardLayout: true,
          dpad: {
            pos: 'bl',
            ways: 2,             // a blob only walks; the menus take taps
            vks: {
              left: [0x41],          // A
              right: [0x44],         // D
            },
          },
          buttons: [
            // W jumps player one; ENTER confirms in the menus and, after the
            // patch above, belongs to no player at all.
            { vk: [0x57, 0x0d], label: 'Jump', pos: 'br', width: 96, height: 72 },
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
          ],
        },
        // ...and this is the same layout for the seat that owns player two.
        // lib/browser-shell.js swaps to it at joinVlan when this machine is not
        // the host (10.0.0.1). Without the swap the pad has to send both key
        // sets, and in a solo match one thumb then walks both blobs -- which is
        // exactly what it did.
        lanClientTouchControls: {
          boardLayout: true,
          dpad: {
            pos: 'bl',
            ways: 2,             // a blob only walks; the menus take taps
            vks: {
              left: [0x25],          // LEFT
              right: [0x27],         // RIGHT
            },
          },
          buttons: [
            { vk: [0x20, 0x0d], label: 'Jump', pos: 'br', width: 96, height: 72 },
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
          ],
        },
      },
      cave_story: {
        ansiCodePage: 932,
        exe: caveStoryRoot + 'doukutsu/Doukutsu.exe',
        files: [],
        localFileManifest: caveStoryRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        touchControls: {
          dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x5A, label: 'Jump', pos: 'br' },
            { vk: 0x58, label: 'Fire', pos: 'br', row: 1 },
          ],
        },
      },
      // Same 1.0.0.6 engine with English scripts and Courier New text
      // (its Config.dat), so it runs in the Western code page.
      cave_story_en: {
        exe: caveStoryEnRoot + 'CaveStory/Doukutsu.exe',
        files: [],
        localFileManifest: caveStoryEnRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        touchControls: {
          dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x5A, label: 'Jump', pos: 'br' },
            { vk: 0x58, label: 'Fire', pos: 'br', row: 1 },
          ],
        },
      },
      // The Wise installer's MAINDIR, unchanged (fetch with
      // node tools/fetch-candidate-corpus.js --id=elasto-mania-2-sw).
      // docs/re-notes/elasto-mania-2-shareware.md. Windowed DirectDraw:
      // CreateWindowEx 1032x796 at (20,20), so 1024x768 crops it.
      elasto_mania_2_sw: {
        bootUntil: 'picture',
        exe: elastoMania2SwRoot + 'installed/MAINDIR/Elasto_Mania_II_shareware.exe',
        files: [],
        localFileManifest: elastoMania2SwRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        minDesktop: { w: 1280, h: 1024 },
        // SHGetFolderPath(COMMON_APPDATA) progress file, as traced.
        persistFiles: ['c:\\WINDOWS\\All Users\\Application Data\\ElastoMania\\elma_ii_shareware_101\\wrt\\state.dat'],
        touchControls: elastoTouchControls(),
      },
      generally: {
        exe: generallyRoot + 'GeneRally.exe',
        files: [],
        localFileManifest: generallyRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [{ vk: 0x1B, label: 'Menu', pos: 'br' }],
        },
      },
      generally_track_editor: {
        exe: generallyRoot + 'TrackEditor.exe',
        files: [],
        localFileManifest: generallyRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      pocket_tanks_installer: {
        exe: 'test/binaries/candidates/pocket-tanks-installer/ptanks.exe',
      },
      pocket_tanks: {
        exe: pocketTanksRoot + 'pockettanks.exe',
        // The main loop at 0x489d85 pumps messages (0x48b690) then calls the
        // frame function 0x472000 (its only caller) until [0x5090d8] is set;
        // verifier = that call's return 0x489d8f. The battlefield renders
        // continuously, one GetDC/BitBlt/ReleaseDC pass per frame.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00472000,
            verifier: 0x00489d8f,
          },
        },
        files: [],
        localFileManifest: pocketTanksRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        // Windows 2000: on Windows 98 the game refuses LAN play ("Network
        // games require Windows 2000 or newer").
        winver: 0x05650005,
      },
      little_fighter_2: {
        exe: littleFighter2Root + 'lf2.exe',
        // Original v1.9 readme: "_MUST BE_ 16 bit colors" (Win95/98).
        desktopColorDepth: 16,
        files: [],
        localFileManifest: littleFighter2Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        // LF2's own Alt+Enter asks DirectDraw for an exclusive 794x550 8-bit
        // mode (docs/re-notes/little-fighter-2.md) that no display offers and
        // that left the menu striped; Alt+Enter toggles browser fullscreen
        // instead and never reaches the game.
        altEnterFullscreen: true,
        // LF2 creates its windowed DirectDraw primary at the screen size it
        // starts on, then draws its 800x575 window (at 20,20) into it. A
        // landscape phone started it on an 844x390 desktop, so the window
        // grew the desktop only after the primary was made, and everything
        // below y~370 -- the arena floor and every fighter -- stayed window
        // grey (LF2-PHONE-LANDSCAPE-CUTOFF). Start on a desktop it fits, like
        // Snood; the phone zooms to the window.
        singleAppMinDesktop: { w: 1024, h: 768 },
        // The same 800x575 window at (20,20) ends at 820x595, so the ordinary
        // shell's desktop (640x480 on the CLI, the page area in the browser)
        // cropped its right and bottom; LF2 never reads the screen size, it
        // always asks for 800x575. 800x600 is 20 px too narrow (window-fit
        // sweep, scratch/runs/20261214T2445Z-win-fit).
        minDesktop: { w: 1024, h: 768 },
        // P3 is the arrow-key player in the shipped configuration; its three
        // action keys are Enter (attack), Shift (jump) and Ctrl (defend).
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x0D, label: 'Attack', pos: 'br' },
            { vk: 0x10, label: 'Jump', pos: 'br', row: 1 },
            { vk: 0x11, label: 'Defend', pos: 'br', row: 2 },
          ],
        },
      },
      little_fighter_2_installer: {
        exe: 'test/binaries/candidates/little-fighter-2-installer/lf2_v19.exe',
      },
      icy_tower: {
        exe: icyTowerRoot + 'icytower13.exe',
        files: [],
        localFileManifest: icyTowerRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        touchControls: {
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          buttons: [{ vk: 0x20, label: 'Jump', pos: 'br' }],
        },
      },
      icy_tower_installer: {
        exe: 'test/binaries/candidates/icy-tower/icytower13_install.exe',
      },
      snood: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: snoodRoot + 'snood.exe',
        // SC_MAXIMIZE makes Snood recreate itself at its fixed 936x735 "Huge"
        // layout; on a portrait phone's 600-wide desktop the board ran off
        // the right edge ("Snood wasn't fully rendering game board"). Keep its
        // 600x479 Medium window and let the phone zoom it.
        singleAppMaximize: false,
        // Snood builds its back buffer at the screen size it starts on. The
        // phone desktop started at 400x711 (portrait) or ~667x300 (landscape),
        // so everything past x=400 or below y=300 stayed black for the run,
        // board included. 1024x768 rather than Win98's 640x480 floor so its
        // Big (760x563) and Huge (936x735) layouts fit too; the phone zooms
        // to the window, so the default Medium board is not drawn any smaller.
        singleAppMinDesktop: { w: 1024, h: 768 },
        files: [],
        localFileManifest: snoodRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      snood_installer: {
        exe: 'test/binaries/candidates/snood/SnoodWin22Install.exe',
      },
      // Inno Setup installers (jrsoftware.org) from the Delphi corpus for
      // fold-bench arm D (test/binaries/SOURCES.md, "Delphi corpus"). Each
      // loader unpacks its Delphi setup.tmp and spawns it; the child stops at
      // the Select Setup Language dialog. Their System unit is not the one
      // arm D matches, so they are its negative controls.
      inno_setup_427_installer: {
        localOnly: true,
        exe: 'test/binaries/candidates/delphi-inno-isetup-4.2.7/extracted/isetup-4.2.7.exe',
        spawnProcesses: true,
      },
      inno_setup_5114_installer: {
        localOnly: true,
        exe: 'test/binaries/candidates/delphi-inno-isetup-5.1.14/extracted/isetup-5.1.14.exe',
        spawnProcesses: true,
      },
      inno_setup_561_installer: {
        localOnly: true,
        exe: 'test/binaries/candidates/delphi-inno-innosetup-5.6.1/extracted/innosetup-5.6.1.exe',
        spawnProcesses: true,
      },
      // Windows Installer 2.0 redistributable for Win9x (instmsi.exe, Spanish
      // build). IExpress -> msiinst.exe -> msiexec.exe x3, each started with
      // CreateProcess and waited on, so it needs real child processes:
      // spawnProcesses runs them as child instances (test/run.js and host.js).
      // The chain completes on the CLI and, since be3d5da3, in the browser.
      // The last msiexec ends on a modal "completed successfully" box; its OK
      // is control 3001. docs/re-notes/windows-installer-2.0.md.
      windows_installer_20: {
        exe: 'test/binaries/candidates/windows-installer-2.0-win9x/sources/instmsi.exe',
        spawnProcesses: true,
      },
      ricochet_xtreme: {
        // A paddle game: relative X moves the shield, a click launches
        // (docs/re-notes/ricochet-xtreme.md). dxball's stick and button.
        // Layout written by launch-ux (claude:1863), checked on a phone by w4.
        mobileTouch: 'direct',
        touchControls: {
          boardLayout: true,
          mouseJoystick: { pos: 'bl', maxSpeed: 900, responseExponent: 3 },
          buttons: [{ mouseButton: 0, label: 'Launch', pos: 'br' }],
        },
        exe: ricochetXtremeRoot + 'game/Ricochet.exe',
        dlls: [ricochetXtremeRoot + 'game/IFC22.dll'],
        files: [],
        localFileManifest: ricochetXtremeRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        persistFiles: ['c:\\ricochet.cfg'],
      },
      alien_shooter: {
        // The readme's keys: WASD move, left button fires, F is the flashlight,
        // Esc the menu. A touch on the picture aims (absolute cursor).
        // Layout written by launch-ux (claude:1863), checked on a phone by w4.
        touchControls: {
          dpad: { pos: 'bl', ways: 8, vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { mouseButton: 0, label: 'Fire', pos: 'br', width: 96, height: 96 },
            { vk: 0x46, label: 'Light', pos: 'br', row: 1, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: alienShooterRoot + 'game/AlienShooter.exe',
        files: [],
        localFileManifest: alienShooterRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      collapse_crunch: {
        // Startup checks SPI_GETWORKAREA for 800x600, excluding the taskbar.
        // The ordinary debug shell can expose only 684x570 at 1024x768.
        minDesktop: { w: 1024, h: 768 },
        // Its 806x627 frame sits at y=96 on the phone's 400-wide desktop, so
        // the right of the board fell outside the desktop and was cut off
        // (phone sweep 2026-10-11). Start it on a desktop it fits, like Snood;
        // the phone zooms the window back to the screen.
        singleAppMinDesktop: { w: 1024, h: 768 },
        exe: collapseCrunchRoot + 'game/Collapse3.exe',
        files: [],
        localFileManifest: collapseCrunchRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      zuma_deluxe: {
        touchControls: mouseStrategyTouch({ edge: false }),
        // Headless CLI only: BASS's update thread costs ~9000 blocks per wake,
        // which the default 5000 blocks/s CPU can never pay for -- it starved
        // the loading main thread and the title never drew. 200000 and up all
        // draw it by batch 30000; at 1000000+ the default stuck detector ends
        // the run during loading (docs/re-notes/zuma-deluxe.md, 2026-12-10).
        cliCpuBlocksPerSecond: 500000,
        exe: zumaDeluxeRoot + 'game/Zuma.exe',
        files: [],
        localFileManifest: zumaDeluxeRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      hock_a_loogie: {
        exe: 'test/binaries/candidates/hock-a-loogie-1995/game/BBLOOGIE.EXE',
        files: [],
        localFileManifest: 'test/binaries/candidates/hock-a-loogie-1995/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      kkrieger_beta: {
        // Original .theprodukkt beta; keep the generated complete-file manifest.
        // 20261014-kkrieger-memory-census: first 2,162,688-byte backing
        // request failed with only 438,272 bytes free (207/8192 maps).
        // Opt into the existing fixed larger-memory/fallback launch policy.
        // Registered startup verified at 2 GiB for 300s without OOM, using
        // 174,718,976 extension bytes; loading progressed, no gameplay yet.
        bigMemory: true,
        exe: kkriegerRoot + 'game/pno0001.exe',
        files: [],
        localFileManifest: kkriegerRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // Owner-provided portable candidate, never the SafeDisc retail loader.
      // Generate the complete tree and D:\AUDIO aliases with
      // node tools/gen-gta3-manifest.js; see docs/re-notes/gta3.md.
      gta3: {
        // Headless CLI only: Miles' 50 ms timer callback runs ~8 mixer
        // services (~5.8 s guest at the default 5000 blocks/s), so every
        // PeekMessage returns WM_TIMER and the frame never runs (stuck on
        // the level splash). At 200000 the New Game route reaches Callahan
        // Bridge by batch 210k (docs/re-notes/gta3.md, 69b9afe9d).
        cliCpuBlocksPerSecond: 200000,
        exe: 'test/binaries/candidates/gta3/portable-1.0/gta3.exe',
        dlls: ['test/binaries/candidates/gta3/portable-1.0/Mss32.dll'],
        files: [],
        localFileManifest: 'test/binaries/candidates/gta3/portable-1.0/.wine-assembly-browser.json',
        requiredFiles: true,
        // Owner-provided retail media: its icon stays out of tracked assets
        // too, so the local launcher extracts it from the exe at runtime.
        preExtractIcon: false,
        fileConcurrency: 8,
        d3d9WithoutGpu: 'software',
        skipIntro: {
          method: 'input',
          why: 'Enter skips each of the two logo movies (no DirectShow, so each state waits for a key)',
          // The logo states (GS_LOGO_MPEG, GS_INTRO_MPEG) present nothing --
          // DirectShow would draw the movie -- but read the DirectInput mouse
          // once per frame, and the first read of the run is the first logo
          // frame. One balanced Enter per logo, each edge two reads apart so
          // the game's per-frame CPad sees down, then up, then down again.
          input: 'D1+0:keydown:13,D3+0:keyup:13,D5+0:keydown:13,D7+0:keyup:13',
        },
      },
      // Derek Yu's 2008 freeware, Game Maker 8 (Delphi runner, Direct3D 8);
      // the game data is appended to the exe and supersound.dll is its
      // external_define'd audio extension. docs/re-notes/spelunky-classic.md.
      spelunky_classic: {
        // GM8 increments its FPS accumulator once per step, even when two
        // Presents repeat one image. See docs/re-notes/spelunky-classic.md.
        perf: { logicalFrame: { label: 'GM STEP', address: 0x0053ea3a } },
        // keys.cfg defaults: arrows, Z jump, X attack, C item, Shift run, P pay.
        touchControls: { dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x58, label: 'Whip', pos: 'br', width: 80, height: 80 },
            { vk: 0x5A, label: 'Jump', pos: 'br', width: 80, height: 80 },
            { vk: 0x43, label: 'Item', pos: 'br', row: 1 },
            { vk: 0x10, label: 'Run', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Menu', pos: 'tl' },
          ] },
        exe: spelunkyClassicRoot + 'Spelunky.exe',
        dlls: [spelunkyClassicRoot + 'supersound.dll'],
        // GM8 has no non-D3D path: without an executor it leaves the loading
        // splash behind a "Failed to initialize drawing surfaces" dialog.
        d3d9WithoutGpu: 'software',
        // supersound.dll's streaming-music thread (tid 2) outgrows a worker's
        // default 16 page indexes in a level: 850k block re-decodes and 41k
        // page evictions per 1000 gameplay batches. Same remedy as
        // heroes3_demo / warcraft3_demo; docs/re-notes/spelunky-classic.md.
        expandedWorkerCodeCache: true,
        // The supersound mixer exceeds its µop arena early. Apply the existing
        // two-strike eviction rule after 64 evictions instead of 2048, reducing
        // repeated compilation of the same heads.
        uopGate: { strikeRegime: 64 },
        // The runner sizes its window to 966x747 (client 960x720) and clamps
        // it to the screen: on the browser's default viewport-sized desktop
        // (~760x600 beside the log) or the CLI's 640x480 the right and bottom
        // of the level were cropped (docs/re-notes/spelunky-classic.md item
        // 10). Start it on a desktop the whole window fits; the page's 2D
        // scale fits that desktop back into the viewport.
        minDesktop: { w: 1024, h: 768 },
        files: [],
        localFileManifest: spelunkyClassicRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      crimsonland: {
        // Twin stick: WASD walks (manual.html), the canvas is the aim pad (the
        // game reads a relative DirectInput mouse), and the fire/reload buttons
        // are the mouse buttons. Space also takes a perk.
        mobileTouch: 'trackpad',
        touchControls: {
          dpad: { pos: 'bl', ways: 8, vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { mouseButton: 0, label: 'Fire', pos: 'br', width: 96, height: 96 },
            { mouseButton: 2, label: 'Reload', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: crimsonlandRoot + 'game/crimsonland.exe',
        dlls: ['grim.dll', 'ogg.dll', 'vorbis.dll', 'vorbisfile.dll'].map(name => crimsonlandRoot + 'game/' + name),
        files: [],
        localFileManifest: crimsonlandRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // presentCap: 60. Measured 2026-09-28 (box, headless Chrome, in a
      // level): 490 presents/s and 99% of a core uncapped, 60/s and 23%
      // capped. Menus present thousands of times a second by locking the
      // whole primary. The level clock is time-based: on the 16 ms/batch CLI
      // clock the on-screen timer advanced 4.79 s in 4.80 guest-s uncapped
      // and 5.00 s in 5.00 guest-s capped.
      elasto_mania: {
        bootUntil: 'picture',
        presentCap: 60,
        exe: elastoManiaRoot + 'Elma/Elma.exe',
        files: [],
        localFileManifest: elastoManiaRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        persistFiles: ['c:\\state.dat', 'c:\\stats.txt', 'c:\\Rec\\*.rec'],
        touchControls: elastoTouchControls(),
      },
      // The 1.11a shareware build from its original Wise installer
      // (test/candidate-corpus/manifest.json elasto-mania-sw): same engine
      // and controls as elasto_mania, 18 internal levels.
      elasto_mania_sw: {
        bootUntil: 'picture',
        presentCap: 60,
        exe: elastoManiaSwRoot + 'Elma/Elma.exe',
        files: [],
        localFileManifest: elastoManiaSwRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        persistFiles: ['c:\\state.dat', 'c:\\stats.txt', 'c:\\Rec\\*.rec'],
        touchControls: elastoTouchControls(),
      },
      jardinains: {
        // A paddle game, like dxball: the stick moves the polled DirectInput
        // mouse, and Launch holds the button (a one-frame click is missed;
        // docs/re-notes/jardinains.md).
        mobileTouch: 'direct',
        touchControls: {
          boardLayout: true,
          mouseJoystick: { pos: 'bl', maxSpeed: 900, responseExponent: 3 },
          buttons: [{ mouseButton: 0, label: 'Launch', pos: 'br' }],
        },
        exe: jardinainsRoot + 'jardinains.exe',
        files: [],
        localFileManifest: jardinainsRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        asyncMultimediaTimer: true,
      },
      jardinains_installer: {
        exe: 'test/binaries/candidates/jardinains/jardinains_1_2.exe',
      },
      // ScummVM 0.8.0 + Flight of the Amazon Queen (floppy, freeware). The
      // command line points ScummVM straight at the game (-p path, target
      // queen) so it boots the game rather than the launcher dialog.
      // queen.tbl is ScummVM's engine table and has to sit beside the exe.
      // docs/re-notes/scummvm-fotaq.md has the route and open issues.
      scummvm_fotaq: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: scummvmFotaqRoot + 'scummvm.exe',
        dlls: [scummvmFotaqRoot + 'SDL.dll'],
        files: [
          { url: scummvmFotaqRoot + 'queen.tbl', vfsPath: 'c:\\queen.tbl' },
          { url: scummvmFotaqRoot + 'games/FOTAQ_Floppy/queen.1',
            vfsPath: 'c:\\games\\FOTAQ_Floppy\\queen.1' },
          // GPL: the license travels with the binary.
          { url: scummvmFotaqRoot + 'COPYING.txt', vfsPath: 'c:\\COPYING.txt' },
        ],
        requiredFiles: true,
        args: '-pC:\\games\\FOTAQ_Floppy queen',
      },
      winboard: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: 'test/binaries/candidates/winboard-installer/installed/winboard.exe',
        dlls: ['binaries/dlls/msvcrt.dll'],
        files: [],
        localFileManifest: 'test/binaries/candidates/winboard-installer/.wine-assembly-browser.json',
        requiredFiles: true,
        workingDirectory: 'C:\\',
        // Original bundled GNU Chess 4.0.80 via normal WinBoard engine options.
        args: '-cp -fcp GNUChess -scp GNUChess',
      },
      ultima4_gog: {
        exe: 'test/binaries/candidates/gog-free-ultima-iv/installed/DOSBOX/DOSBox.exe',
        dlls: ['test/binaries/candidates/gog-free-ultima-iv/installed/DOSBOX/SDL.dll', 'test/binaries/candidates/gog-free-ultima-iv/installed/DOSBOX/SDL_net.dll', 'binaries/dlls/msvcrt.dll'],
        files: [],
        localFileManifest: 'test/binaries/candidates/gog-free-ultima-iv/.wine-assembly-browser.json',
        requiredFiles: true,
        // Restore user saves after original templates mount; never reset them.
        persistFiles: ['c:\\cloud_saves\\*.sav'],
        args: '-conf "c:\\ultima4-wa.conf" -noconsole',
      },
      daggerfall_gog: {
        exe: 'test/binaries/candidates/gog-free-elder-scrolls-daggerfall/installed/DOSBOX/DOSBox.exe',
        dlls: ['test/binaries/candidates/gog-free-elder-scrolls-daggerfall/installed/DOSBOX/SDL.dll', 'test/binaries/candidates/gog-free-elder-scrolls-daggerfall/installed/DOSBOX/SDL_net.dll', 'binaries/dlls/msvcrt.dll'],
        files: [],
        localFileManifest: 'test/binaries/candidates/gog-free-elder-scrolls-daggerfall/.wine-assembly-browser.json',
        requiredFiles: true,
        args: '-conf "c:\\dosbox_daggerfall.conf" -conf "c:\\dosbox-wa.conf" -conf "c:\\dosbox-launch.conf" -noconsole',
      },
      arena_gog: {
        exe: 'test/binaries/candidates/gog-free-elder-scrolls-arena/installed/DOSBOX/DOSBox.exe',
        dlls: ['test/binaries/candidates/gog-free-elder-scrolls-arena/installed/DOSBOX/SDL.dll', 'test/binaries/candidates/gog-free-elder-scrolls-arena/installed/DOSBOX/SDL_net.dll', 'binaries/dlls/msvcrt.dll'],
        // GOG creates this Windows-side directory; DOS mkdir truncates to8.3.
        mounts: [async vfs => {
          const dir = 'c:\\cloud_saves';
          const attrs = vfs.getFileAttributes(dir) >>> 0;
          if (attrs !== 0xffffffff && !(attrs & 0x10)) throw new Error('Arena save directory conflicts with existing file');
          if (attrs === 0xffffffff && !vfs.createDirectory(dir)) throw new Error('Arena save directory creation failed');
          const after = vfs.getFileAttributes(dir) >>> 0;
          if (after === 0xffffffff || !(after & 0x10)) throw new Error('Arena save directory missing');
          return {root: dir};
        }],
        files: [],
        localFileManifest: 'test/binaries/candidates/gog-free-elder-scrolls-arena/.wine-assembly-browser.json',
        requiredFiles: true,
        persistFiles: ['c:\\cloud_saves\\*'],
        args: '-conf "c:\\arena-wa.conf" -noconsole',
      },
      nethack_win32: {
        exe: nethackRoot + 'installed/NetHackW.exe',
        files: [],
        localFileManifest: nethackRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        environment: { HACKDIR: 'C:\\' },
        persistFiles: ['c:\\user-*.0', 'c:\\record'],
      },
      arcanum_demo: {
        touchControls: mouseStrategyTouch({}),
        // DirectInput mouse: the game reads relative motion and draws its
        // own cursor.
        relativeMouse: true,
        hideHostCursor: true,
        mobileTouch: 'trackpad',
        exe: arcanumDemoRoot + 'installed/arcanum.exe',
        dlls: [
          arcanumDemoRoot + 'installed/binkw32.dll',
          arcanumDemoRoot + 'installed/mss32.dll',
        ],
        files: [],
        localFileManifest: arcanumDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      qbob: {
        // QBob hops diagonally on the keypad keys with Num Lock off (probed in
        // the browser: PgUp jumped up-right off the top of the pyramid; the
        // arrows do nothing). F2 starts a game; Pause is the Game menu's pause.
        touchControls: {
          buttons: [
            // A bottom-right row fills from the right edge: right-most first.
            { vk: 0x22, label: '↘', pos: 'br' },
            { vk: 0x23, label: '↙', pos: 'br' },
            { vk: 0x21, label: '↗', pos: 'br', row: 1 },
            { vk: 0x24, label: '↖', pos: 'br', row: 1 },
            { vk: 0x71, label: 'New', pos: 'bl', hold: false },
            { vk: 0x13, label: 'Pause', pos: 'bl', row: 1, hold: false },
          ],
        },
        exe: qbobRoot + 'QBob.exe',
        files: [],
        localFileManifest: qbobRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      tetrinet: {
        // Left/Right move, Up rotates, Space hard-drops (docs/re-notes/tetrinet.md).
        touchControls: {
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          buttons: [{ vk: 0x20, label: 'Drop', pos: 'br' }],
        },
        exe: tetrinetRoot + 'TETRINET.EXE',
        files: [],
        localFileManifest: tetrinetRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        // One exe is both ends: Start Server listens on 31457 (read from the
        // emulator's socket table -- a listener sends nothing to watch for),
        // Connect is given the server's address.
        lan: {
          exe: 'TETRINET.EXE',
          label: 'TetriNET',
          onDemand: true,
          room: 'auto',
          hostProbe: { protocol: 'serving', listen: 31457 },
          hint: 'open Client Settings, enter {host} as the server and Connect.',
        },
      },
      // Space leaves the title for name entry (typed, then Enter); the round
      // is mouse-only. Keys reach the game through its WH_KEYBOARD hook.
      // A click on the title does nothing: the title loop polls only Space
      // and Esc, so a phone has no way in without these two keys.
      moorhuhn: {
        exe: moorhuhnRoot + 'Moorhuhn.exe',
        // The in-round frame step 0x408780 (reads the frame's input record
        // through 0x412b50; the frame's present returns from its Flip
        // wrapper at 0x407de9), called per frame from 0x4070c9 -> 0x4070ce. The
        // PeekMessage loop at 0x40e89c mostly idles (0x4152a0 returns 0)
        // and is not the frame boundary. Hunt round batches 600-850:
        // 2020 steps = 2020 main-thread frame ends; 0x4070ce 2950 vs
        // 0x407de9 2949 over the whole run. Title/menu frames present
        // through other paths, so GAME/s is the in-round rate.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00408780,
            verifier: 0x004070ce,
          },
        },
        files: [],
        localFileManifest: moorhuhnRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        keepAspect: true,
        mobileTouch: 'trackpad',
        // The crosshair is game art. Its WM_SETCURSOR asks for IDC_ARROW in
        // some states (mode byte 0x42f6f4), and the pointer starts as the
        // arrow until the first WM_SETCURSOR hides it -- on a phone that drew
        // a Windows arrow over the crosshair mid-round.
        hideHostCursor: true,
        touchControls: {
          buttons: [
            { vk: 0x20, label: 'Start', pos: 'bl' },
            { vk: 0x0D, char: 0x0D, label: 'OK', pos: 'bl', row: 1 },
          ],
          // Right button: its wndproc keeps wParam & (MK_LBUTTON|MK_RBUTTON).
          zones: [moorhuhnReloadZone()],
        },
      },
      // Its own DLLs are static imports, and it needs the real MSVCRT
      // (_strdate is not in the built-in one). fmod.dll is UPX-packed and
      // resolves MSACM32 by GetProcAddress; its DllMain fails if any is absent.
      // presentCap: 60. Measured 2026-09-28 (box, headless Chrome, in a
      // round): 480 presents/s and 98% of a core uncapped, 60/s and 34%
      // capped. run.js --present-distinct finds 224-281 changed frames per
      // guest second in a round, so it really draws above 60. The round
      // clock is time-based: at equal guest time both arms read 1:03 (CLI)
      // and 1:06 (browser) though the capped arm drew 50x fewer frames.
      moorhuhn_2: {
        presentCap: 60,
        exe: moorhuhn2Root + 'Moorhuhn2.exe',
        dlls: ['test/binaries/dlls/msvcrt.dll'].concat(
          ['mudGE.dll', 'wtnlib.dll', 'fmod.dll', 'pluginpack.dll',
            'FModPlugin.dll'].map(name => moorhuhn2Root + name)),
        files: [],
        localFileManifest: moorhuhn2Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        keepAspect: true,
        // In a round pluginpack.dll reads the mouse as buffered DirectInput
        // (GetDeviceData) and ADDS each delta to its own clamped crosshair
        // (0x10015720), so a touch's absolute position means nothing to it:
        // a tap jumps the crosshair by finger-minus-previous-finger, not to
        // the finger. Drag steers, tap shoots at the crosshair -- a desktop
        // mouse. The crosshair is game art, so no host pointer is drawn over
        // it. Reload is the right button (Readme.htm), and the game only
        // reloads an EMPTY magazine. The zone lies over the shells the game
        // draws bottom-right, so tapping the ammunition reloads it.
        mobileTouch: 'trackpad',
        hideHostCursor: true,
        touchControls: {
          zones: [moorhuhnReloadZone()],
        },
      },
      // Moorhuhn 1's engine, but a click (not Space) starts the round, and
      // the headless load takes ~1100 batches of 100000.
      moorhuhn_winter: {
        exe: moorhuhnWinterRoot + 'MoorhuhnWinter.exe',
        files: [],
        localFileManifest: moorhuhnWinterRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        keepAspect: true,
        mobileTouch: 'trackpad',
        hideHostCursor: true,   // crosshair is game art, as in Moorhuhn 1/2
        // FAQ.html: "nachgeladen mit der rechten Maustaste".
        touchControls: { zones: [moorhuhnReloadZone()] },
      },
      // Packed, with an anti-speed-hack watchdog: it calibrates RDTSC across
      // Sleep(1001) and exits if the TSC and GetTickCount later disagree by a
      // second. A click leaves the title, a second click and Space start the
      // round; headless that is ~3050 batches of 200000 (title ~2400).
      // presentCap: 60. Measured 2026-09-28 in a round: 79 presents/s
      // uncapped in headless Chrome (84 in a real browser), 60/s capped, and
      // page CPU fell from 8.9s to 7.8s per 45s. The round clock is
      // time-based: capped, 0:39 at the same wall time as uncapped, and on
      // the CLI 45 of 56 countdown seconds per guest second against 37 of 44.
      // Capped, 95% of presents change the picture against 69% uncapped.
      moorhuhn_3: {
        presentCap: 60,
        exe: moorhuhn3Root + 'installed-extracted/App_Executables/Moorhuhn3.exe',
        files: [],
        localFileManifest: moorhuhn3Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        keepAspect: true,
        mobileTouch: 'trackpad',
        hideHostCursor: true,   // crosshair is game art
        // MH3DL_FAQ.html: "nachgeladen mit der rechten Maustaste".
        touchControls: { zones: [moorhuhnReloadZone()] },
        // Game step: 0x4144b0, called once per pass of the frame loop at
        // 0x413f74 (timeGetTime, step, Flip, a 10 ms busy-wait). Verifier:
        // 0x413fd9, where the loop bumps its frame counter [0x4876a4] after
        // the wait. The code is unpacked at run time (docs/re-notes/moorhuhn.md).
        // The loop drives every screen (menus, the round, the high score), so
        // a GAME/s sample needs its scene checked.
        perf: { logicalFrame: { label: 'GAME', address: 0x004144b0, verifier: 0x00413fd9 } },
      },
      // A Flash Player 6 projector with the game appended to its own image.
      // The shipped moorhuhn_tennis.exe only unpacks it to TEMP and
      // CreateProcesses it, so the registry runs the projector directly;
      // the manifest says how installed/ is produced. Hover, then press and
      // release "weiter" with a gap: a bare click does not advance it.
      moorhuhn_tennis: {
        exe: moorhuhnTennisRoot + 'MH_Tennis_V14.exe',
        files: ['source.swf', 'basepath.txt'].map(name => moorhuhnTennisRoot + name),
        requiredFiles: true,
      },
      // Moorhuhn 3's CD bonus puzzles are Jigs@w Puzzle (Tibo Software)
      // self-extractors that unpack to C:\WINDOWS\TEMP\tsldrl6660 and
      // ShellExecute setup.exe there; the registry runs that setup.exe from
      // the unpacked folder (produced with run.js --capture-launch).
      moorhuhn_3_puzzle: moorhuhn3Puzzle('moorhuhn3'),
      moorhuhn_3_puzzle_fisch: moorhuhn3Puzzle('fisch'),
      moorhuhn_3_puzzle_leuchtturm: moorhuhn3Puzzle('leuchtturm'),
      // Best Of Moorhuhn CD extras. On the CD each is a Jester wrapper that
      // writes a Flash projector to TEMP\Jgl_Rt and runs it under global
      // hooks (which hide the projector menu); the registry runs the
      // projector itself, exported mid-run with --input=B:vfs-export.
      moorhuhn_training_1: {
        exe: 'test/binaries/candidates/best-of-moorhuhn/spiel1.exe',
        files: [],
        requiredFiles: true,
      },
      moorhuhn_training_2: {
        exe: 'test/binaries/candidates/best-of-moorhuhn/spiel2.exe',
        files: [],
        requiredFiles: true,
      },
      moorhuhn_2_making_of: {
        exe: 'test/binaries/candidates/best-of-moorhuhn/making_of.exe',
        files: [],
        requiredFiles: true,
      },
      // The 2003 Italian Moorhuhn 1 build; same route as moorhuhn (Space,
      // a typed name and Enter reach the round).
      gallinelle: {
        exe: 'test/binaries/candidates/gallinelle-xxl/Game/Gallinelle.exe',
        files: ['test/binaries/candidates/gallinelle-xxl/Game/Gallinelle.dat'],
        requiredFiles: true,
        keepAspect: true,
        // Same engine and presentation as moorhuhn.
        mobileTouch: 'trackpad',
        hideHostCursor: true,
        touchControls: {
          buttons: [
            { vk: 0x20, label: 'Start', pos: 'bl' },
            { vk: 0x0D, char: 0x0D, label: 'OK', pos: 'bl', row: 1 },
          ],
          zones: [moorhuhnReloadZone()],
        },
      },
      // The demo installer's ten files, extracted without running it
      // (provenance.json). The welcome box and the setup dialog both come up
      // on every launch; OK on each, then Enter twice on the title ring
      // (passport, then New Game) reaches Jungle. Left idle, the ring times
      // out into the jungle.DEM attract demo, which any key ends.
      tomb_raider_3_demo: {
        // TR2's keys (TR3's demo ships no readme): arrows, Alt jump, Ctrl action,
        // Space draws, Shift walks. Enter opens the passport; the game needs it
        // held ~300 ms (docs/re-notes/tomb-raider-3-demo.md), which a held button gives.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x12, label: 'Jump', pos: 'br' },
            { vk: 0x11, label: 'Action', pos: 'br' },
            { vk: 0x20, label: 'Draw', pos: 'br', row: 1 },
            { vk: 0x10, label: 'Walk', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
            { vk: 0x0D, label: 'Enter', pos: 'tl' },
          ],
        },
        exe: 'test/binaries/candidates/tomb-raider-3-demo/extracted/Program_Executable_Files/tomb3.exe',
        // The game opens data\ and pix\ relative to its own directory, so
        // each file keeps its subdirectory instead of the default c:\<name>.
        files: [
          'pix/Title.bmp', 'pix/legal.bmp', 'pix/release.bmp', 'pix/INDIA.BMP',
          'data/jungle.DEM', 'data/JUNGLE.TR2', 'data/MAIN.SFX',
          'data/TITLE.TR2', 'data/tombPC.dat',
        ].map(path => ({
          url: 'test/binaries/candidates/tomb-raider-3-demo/extracted/Program_Executable_Files/' + path,
          vfsPath: 'c:\\' + path.replace('/', '\\'),
        })),
        requiredFiles: true,
      },
      // The Venice demo, extracted from its WinZip SFX without running it
      // (provenance.json). Every launch opens its options property sheet
      // (real comctl32): a click on OK — dlg-cmd IDOK does not close it —
      // and the game goes straight into Venice, no title menu.
      tomb_raider_2_demo: {
        // The demo readme's keys: arrows, Alt jump, Ctrl action, Space draws
        // weapons, Shift walks, Esc is the inventory. Read through DirectInput, so
        // every control holds while the finger is down.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x12, label: 'Jump', pos: 'br' },
            { vk: 0x11, label: 'Action', pos: 'br' },
            { vk: 0x20, label: 'Draw', pos: 'br', row: 1 },
            { vk: 0x10, label: 'Walk', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: 'test/binaries/candidates/tomb-raider-2-demo/game/TOMB2.EXE',
        // True colour by default: the options sheet preselects it, and it runs
        // as fast as 16-bit (2.03 vs 2.10 s CPU over the same 91 frames,
        // docs/re-notes/tomb-raider-2-demo.md) without 16-bit banding.
        startupRegistry: [{
          keyPath: 'HKCU\\Software\\Core Design\\Tomb Raider II\\System',
          valueName: 'FullScreenBPP', type: 4, data: 32,
        }],
        // TOMB2.EXE opens DATA\ relative to its own directory.
        files: ['DATA/DEMOPC.DAT', 'DATA/BOAT.TR2'].map(path => ({
          url: 'test/binaries/candidates/tomb-raider-2-demo/game/' + path,
          vfsPath: 'c:\\' + path.replace('/', '\\'),
        })),
        requiredFiles: true,
      },
      curse_monkey_island_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: curseMonkeyIslandRoot + 'COMI.EXE',
        files: [],
        localFileManifest: curseMonkeyIslandRoot +
          '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // The "SECOND Alpha Release - 06/02/97" public demo. It shows "Software
      // expired. Contact Interplay." over the game on a present-day calendar.
      // The only Atomic Bomberman: the April 1997 alpha that used to sit
      // beside it needed its expiry patched out of the binary and had no
      // working network play, so it was dropped on 2026-09-22.
      // presentCap: 60. Measured 2026-09-28: it presents by locking the
      // whole primary, and nothing paces it. The main menu ran at 3,500-6,500
      // presents per second, 95% of them new pictures: an 11-frame animation
      // advanced once per present. The arena ran at 355/s in headless Chrome
      // and used 98% of a core; capped it ran at 60/s and 30%. The match clock
      // is time-based: on the CLI, 12 clock-seconds in 12.0 guest-s uncapped
      // and 15 in 15.6 capped.
      atomic_bomberman_june_demo: {
        presentCap: 60,
        exe: atomicBombermanJuneRoot + 'BM95DEMO.EXE',
        // One game tick = 0x422ab8: pump messages (0x423bb0), then the
        // update/draw step 0x422b1c, which returns to 0x422ad1. In the arena
        // every tick presents once (Lock/Unlock at 0x431c2e, 32 of 32 in a
        // traced window). The static title screen spins ticks without
        // presenting, so GAME/s is a frame rate only in gameplay. Four sites
        // call 0x422b1c; the verifier is the tick's own.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00422b1c,
            verifier: 0x00422ad1,
          },
        },
        files: [],
        localFileManifest: atomicBombermanJuneRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 12,
        wallClock: '1997-07-01T12:00:00Z',
        // IPX, carried on the segment as AF_IPX datagrams (src/09d-winsock.wat).
        // The socket opens only once a player picks a network game, so the
        // room is asked for then and a solo game never sees a lobby. The
        // server broadcasts itself; the joiner picks it from a list.
        lan: {
          exe: 'BM95DEMO.EXE',
          label: 'Atomic Bomberman',
          onDemand: true,
          room: 'auto',
          // The server broadcasts itself on socket 0x6446 for the joiners'
          // list and a joiner never broadcasts there, so watching for that
          // is how the shell knows to offer this room to others. The
          // announce carries the server's name at +18 ("Bombs Ahoy").
          hostProbe: { protocol: 'announce', port: 0x6446, label: '^[\\s\\S]{18}([^\\x00]+)' },
          hint: 'One of you picks “Start Network Game”, the other '
            + '“Join Network Game” and picks the server from the list; '
            + 'the server presses Enter to start.',
        },
        // Held, not pulsed: the game polls key state in its menus and its
        // arena alike, so the pad's default 1 ms down/up pulse lands between
        // two polls and is never seen.
        touchControls: {
          dpad: { pos: 'bl', ways: 4, style: 'cross', hold: true },
          buttons: [
            { vk: 0x20, label: 'Bomb', pos: 'br' },
            // Only Esc skips the publisher logos and backs out of a submenu.
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
          ],
        },
      },
      broken_sword_demo: {
        exe: brokenSwordRoot + 'winsword.exe',
        dlls: [brokenSwordRoot + 'smackw32.dll'],
        files: [],
        localFileManifest: brokenSwordRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 12,
        // Mouse-driven gameplay needs no synthetic buttons. Declaring the
        // empty layout still exposes the mobile keyboard and Fit/Fill chrome.
        touchControls: {},
      },
      // presentCap: 60. Measured 2026-09-28 on its intro only: this tree
      // stops on a black screen after the Bullfrog logo and never reaches
      // the main menu (test-dungeon-keeper-gameplay.js fails there too), so
      // gameplay is unmeasured. The intro presented ~6,000/s in headless
      // Chrome (63,868 presents against 193 capped) with 0.7 new pictures
      // per guest second, and it is clock-paced: on the 100 ms/batch CLI
      // clock vortex -> logo -> black happen at the same guest time in both
      // arms (3-4 s and 9-10 s).
      dungeon_keeper_demo: {
        touchControls: mouseStrategyTouch({ scroll: true }),
        presentCap: 60,
        exe: dungeonKeeperRoot + 'KEEPER95.EXE',
        dlls: [
          dungeonKeeperRoot + 'MSS32.DLL',
          dungeonKeeperRoot + 'WSND7R.DLL',
          dungeonKeeperRoot + 'SMACKW32.DLL',
        ],
        files: [],
        localFileManifest: dungeonKeeperRoot +
          '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 12,
      },
      // Populous: The Beginning demo (Bullfrog 1998), archive.org POPULOUS.
      // The WinZip SFX holds the InstallShield setup and the game tree side by
      // side; the game only needs the keys setup writes: InstallDrive (first
      // letter used) and InstallDirectory (a leading slash is stripped).
      populous_tb_demo: {
        touchControls: mouseStrategyTouch({ scroll: true }),
        exe: populousTbRoot + 'popTBDemo.exe',
        dlls: [populousTbRoot + 'WEANETR.dll', populousTbRoot + 'QMixer.dll'],
        files: [],
        localFileManifest:
          'test/binaries/candidates/populous-the-beginning-demo/.wine-assembly-browser.json',
        startupRegistry: [
          ['InstallDrive', 'C:'], ['InstallDirectory', '\\'],
        ].map(([valueName, data]) => ({
          keyPath: 'HKLM\\SOFTWARE\\Bullfrog Productions Ltd\\Populous: The Beginning (Demo)',
          valueName, type: 1, data,
        })),
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Anno 1602 demo (Max Design/Sunflowers 1998), software DirectDraw.
      anno1602_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: anno1602Root + '1602.exe',
        dlls: ['Maxnet.dll', 'Maxsound.dll', 'Language.dll'].map(n => anno1602Root + n),
        files: [],
        localFileManifest: anno1602Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Original Red Storm Rainbow Six public demo (1998), local media only.
      rainbow_six_demo: {
        localOnly: true,
        // Steel Wind's planning load commits 272 MB before the first 32 MB
        // software-render arena: the default 512 MB layout cannot fit both.
        bigMemory: true,
        exe: 'test/binaries/candidates/rainbow-six-demo/installed/rainbowsix.exe',
        files: [],
        localFileManifest: 'test/binaries/candidates/rainbow-six-demo/.wine-assembly-browser.json',
        workingDirectory: "c:\\program files\\red storm entertainment\\tom clancy's rainbow six demo",
        exeGuestPath: "c:\\program files\\red storm entertainment\\tom clancy's rainbow six demo\\rainbowsix.exe",
        requiredFiles: true,
        preExtractIcon: false,
      },
      // Driver demo (Reflections/GT Interactive 1999), Direct3D 3 (DX6).
      driver_demo: {
        exe: driverDemoRoot + 'game.exe',
        files: [],
        localFileManifest: driverDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\gt interactive\\driver demo',
        exeGuestPath: 'c:\\program files\\gt interactive\\driver demo\\game.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // config.dat defaults: Z/X steer, ' accelerates, / brakes, Space handbrake;
        // the menus use the arrows (re-notes driver-demo.md). Each pad direction
        // holds both, so one pad drives and walks the front end.
        touchControls: drivingTouchControls({ pad: { up: [0x26, 0xDE], down: [0x28, 0xBF], left: [0x25, 0x5A], right: [0x27, 0x58] }, gas: 0xDE, brake: 0xBF, extras: [[0x20, 'Handbrake']] }),
      },
      // Colin McRae Rally 2.0 demo (Codemasters 2000), Direct3D 7. The game
      // finds its data through the paths its setup script records.
      cmr2_demo: {
        exe: cmr2DemoRoot + 'CMR2Demo.exe',
        files: [],
        localFileManifest: cmr2DemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\cmr2demo',
        exeGuestPath: 'c:\\cmr2demo\\CMR2Demo.exe',
        // Setup writes all four; without Sku_Type and Install_Version the
        // game logs "Program finished normally" and quits before its window.
        // "Full" (not "Minimum") reads Game\\Tracks and Cars from Game_HDPath.
        startupRegistry: [
          ['Game_HDPath', 'c:\\cmr2demo'], ['Game_CDPath', 'c:\\cmr2demo'],
          ['Install_Version', 'Full'], ['Sku_Type', 'EUROPE'],
        ].map(([valueName, data]) => ({
          keyPath: 'HKLM\\Software\\Codemasters\\Colin McRae Rally 2',
          valueName, type: 1, data,
        })),
        requiredFiles: true,
        fileConcurrency: 10,
        // Controller.rcf defaults: arrows, Space handbrake (re-notes cmr2-demo.md).
        touchControls: drivingTouchControls({ extras: [[0x20, 'Handbrake']] }),
      },
      // Saves are dsave\games\game%x_%x.sav, created characters
      // dsave\characters\*, the network save dsave\net\net.sav. Without
      // persisting them a browser reload emptied Load a Game (user report,
      // 2026-10-11). dtemp\ is the game's own scratch and stays ephemeral.
      // Measured: one save is 3,204,264 bytes and characters.lpl 1,342,076,
      // past localStorage's 2 MB file cap and ~5 MB Safari origin quota, so
      // they live in IndexedDB (lib/vfs-persistence.js).
      darkstone_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        persistFiles: ['c:\\dsave\\*'],
        persistStore: 'indexeddb',
        persistMaxBytes: 8 * 1024 * 1024,
        exe: darkstoneRoot + 'darkstonedemo.exe',
        files: [],
        localFileManifest: darkstoneRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Westwood's 1997 Win95 demo; pointer input maps the full host canvas
      // into the letterboxed 640x400 game mode.
      red_alert_95_demo: {
        // Paid main-thread work must leave room for every 16/25ms MM timer.
        // Preserve callback work, timer periods and the service clock.
        cliCpuBlocksPerSecond: 5000000,
        touchControls: mouseStrategyTouch({}),
        exe: redAlert95DemoRoot + 'RA95.EXE',
        files: [],
        localFileManifest: redAlert95DemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // Treyarch's 1998 demo. Pick "Do Not Use 3D Hardware" in its startup
      // dialog for the software renderer. Menus and play read the keyboard
      // through DirectInput: arrows/Enter in menus, W walks, the keypad
      // swings the sword (arrows move the sword arm, not the player).
      die_by_the_sword_demo: {
        exe: dieByTheSwordDemoRoot + 'dbts_demo.exe',
        // Rlapi.dll is a static import; it imports SIMFORCE.dll in turn.
        dlls: [dieByTheSwordDemoRoot + 'rlapi.dll', dieByTheSwordDemoRoot + 'SIMFORCE.dll'],
        files: [],
        localFileManifest: dieByTheSwordDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        // Keyboard Arcade control (readme.txt "D. Game Controls"): W/S forward/back,
        // A/D turn, numpad 5/4 waist and overhead attacks, numpad 2 block, Space
        // jumps, Esc. The arrows swing the sword arm (VSIM), so the pad sends
        // W/S/A/D. The mouse is only the menus' cursor, so a tap clicks.
        mobileTouch: 'trackpad',
        touchControls: {
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x62, label: 'Block', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x65, label: 'Slash', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x64, label: 'Chop', pos: 'br', row: 2 },
            { vk: 0x66, label: 'Swing', pos: 'br', row: 2 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Cryo's 1997 demo, run from its directory (Watcom, DirectDraw 640x480,
      // MSS audio). The map menu's floating panels are buttons: the ship
      // starts the demo scene; Escape quits. In a scene the view turns while
      // the mouse rests against a screen edge.
      atlantis_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: atlantisDemoRoot + 'ATLANTIS.EXE',
        dlls: [atlantisDemoRoot + 'MSS32.DLL'],
        files: [],
        localFileManifest: atlantisDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Firaxis' 1999 100-turn demo. The WinZip self-extractor carries a
      // ready-to-run programs\ directory beside its InstallShield cabs, so it
      // runs from there (docs/re-notes/alpha-centauri-demo.md). Its dialogs
      // are laid out for an 800x600+ desktop: on the CLI pass --screen=1024x768.
      // Quick Start lands a random faction; numpad keys move the active unit.
      alpha_centauri_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: alphaCentauriDemoRoot + 'terran.exe',
        files: [],
        localFileManifest: alphaCentauriDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Volition's 1998 four-mission demo, installed by its own InstallShield
      // 5 setup in the emulator to C:\Games\FreeSpaceDemo. fs.exe is the game;
      // freespace.exe beside it is the launcher/configurator. At startup it
      // warns that the Microsoft ADPCM codec is missing (no ACM codecs here)
      // and asks whether to go on: Yes (dlg-cmd:6) plays without that audio.
      // Software renderer; T targets, the mouse flies the ship.
      freespace_demo: {
        exe: freespaceDemoRoot + 'fs.exe',
        files: [],
        localFileManifest: freespaceDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\games\\freespacedemo',
        exeGuestPath: 'c:\\games\\freespacedemo\\fs.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // The mouse flies the ship and clicks the menus, so the trackpad aims and a
        // tap clicks. Keys are refcard.rtf's: numpad 8/2/4/6 pitch and turn, Left
        // Ctrl fires primary, Space secondary, A/Z throttle up/down, T targets the
        // next ship, F2 options.
        mobileTouch: 'trackpad',
        touchControls: {
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x68, down: 0x62, left: 0x64, right: 0x66 } },
          buttons: [
            { vk: 0x5A, label: 'Slow', pos: 'br' },
            { vk: 0x41, label: 'Fast', pos: 'br' },
            { vk: 0x11, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x20, label: 'Missile', pos: 'br', row: 2 },
            { vk: 0x54, label: 'Target', pos: 'br', row: 2, hold: false },
            { vk: 0x71, label: 'Opts', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Kalisto/MicroProse 1997 demo. Its InstallShield 3 setup, run in the
      // emulator from the CD image, put the program in C:\DARKDEMO; the game
      // data stays on the CD, which must be D: ("Fatal error 4" without it).
      // Space or Enter (typed keys: WM_CHAR) leave the controls page and the
      // monitor settings; NEW starts; arrow keys move Arkhan.
      dark_earth_demo: {
        // The help file's Command Keys (installed/help/us/dark_e.rtf): arrows
        // move, Shift+arrow runs or sidesteps, Space is the action key, C
        // toggles combat and Ctrl+arrow fights, I opens the inventory, Enter
        // ends a dialog, Esc is the main menu. Space, Enter and Esc also carry
        // their WM_CHAR, which is what the controls page and menus wait on.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, char: 0x20, label: 'Action', pos: 'br' },
            { vk: 0x11, label: 'Fight', pos: 'br' },
            { vk: 0x10, label: 'Run', pos: 'br', row: 1 },
            { vk: 0x43, char: 0x63, label: 'Combat', pos: 'br', row: 1 },
            { vk: 0x49, char: 0x69, label: 'Items', pos: 'br', row: 2 },
            { vk: 0x0D, char: 0x0D, label: 'Enter', pos: 'tl' },
            { vk: 0x1B, char: 0x1B, label: 'Esc', pos: 'tl' },
          ],
        },
        exe: darkEarthDemoRoot + 'installed/dkedemo.exe',
        files: [],
        localFileManifest: darkEarthDemoRoot + 'installed/.wine-assembly-browser.json',
        workingDirectory: 'c:\\darkdemo',
        exeGuestPath: 'c:\\darkdemo\\dkedemo.exe',
        cdAudio: {
          // The disc's own cue spells the image in upper case; this one
          // matches the file on a case-sensitive host.
          cue: darkEarthDemoRoot + 'dark-earth.cue',
          drive: 'D',
          volumeLabel: 'DARKEARTH',
        },
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // 3DO 1999 action-RPG. At boot it asks "Use This DLL?" for gfx_d3d.dll,
      // then gfx_sw.dll; No then Yes picks the software renderer (the route the
      // gameplay evidence used). Its level files are memory images with pointers
      // relocated to fixed pools at 0x04000000/0x05000000/0x06000000/0x08000000,
      // which exist only because 00-regions.wat leaves $GUEST_FIXED_POOL_* holes
      // there (docs/re-notes/crusaders-mm-demo.md).
      crusaders_mm_demo: {
        exe: win98GamesADRoot + 'Crusaders MM demo-D3D/installed/crusaders demo.exe',
        files: [],
        localFileManifest: win98GamesADRoot + 'Crusaders MM demo-D3D/installed/.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\3do\\crusaders of might and magic demo',
        exeGuestPath: 'c:\\program files\\3do\\crusaders of might and magic demo\\crusaders demo.exe',
        requiredFiles: true,
        // Freelook mouse. Keys are readme.txt's "Keyboard Default Controls":
        // arrows forward/back and turn (S/F strafe), left mouse attacks, right
        // mouse blocks, Space jumps, C ducks, Tab interacts, Esc pauses.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x43, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Attack', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Block', pos: 'br', row: 2 },
            { vk: 0x09, label: 'Use', pos: 'br', row: 2 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      descent3_demo: {
        exe: descent3DemoRoot + 'main.exe',
        // main.exe links the demo's Soar AI stub statically (every export is
        // `xor eax,eax; ret`); unbound, the first SoarInit at level load traps.
        dlls: [descent3DemoRoot + 'soar.dll'],
        files: [],
        localFileManifest: descent3DemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\games\\descent3demo',
        exeGuestPath: 'c:\\games\\descent3demo\\main.exe',
        // main.exe refuses to start unless "Descent 3 Demo.exe" (the
        // launcher) ran it, which it signals with -launched.
        args: '-launched',
        startupRegistry: [
          // The launcher's setup records the renderer; without it the game
          // stops with "Generic renderer error". 2 = RENDERER_OPENGL.
          { keyPath: 'HKLM\\SOFTWARE\\Outrage\\Descent3Demo',
            valueName: 'PreferredRenderer', type: 4, data: 2 },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        // 6DOF flight: the mouse (trackpad) turns the ship and a tap clicks the
        // menus. Keys are readme.txt's CONTROLS: arrows turn and pitch, Ctrl fires
        // primary, Space fires a missile, A accelerates, Z reverses, S afterburner,
        // F2 game options.
        mobileTouch: 'trackpad',
        touchControls: {
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x5A, label: 'Rev', pos: 'br' },
            { vk: 0x41, label: 'Thrust', pos: 'br' },
            { vk: 0x11, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x20, label: 'Missile', pos: 'br', row: 2 },
            { vk: 0x53, label: 'Burner', pos: 'br', row: 2 },
            { vk: 0x71, label: 'Opts', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Ion Storm/Eidos 2001 role-playing game on a Quake II engine, OpenGL only
      // (ref_gl.dll; headless needs --gl-renderer=software). Unpacked from its
      // InstallShield 6 cabinets (tools/gen-win98-games-a-d-manifests.js;
      // docs/re-notes/anachronox-demo.md). The args are anox_640gl.bat's.
      // Croteam's 2001 OpenGL shooter demo (test/candidate-corpus/manifest.json,
      // id serious-sam-demo; Disk1 mounts at C:\). Engine/Game/Entities are
      // seeded from Bin. Its CTStream maps stream files into reserved memory
      // and commits pages from its own exception filter, so it needs Windows'
      // reserved-page rule (reservedPageFaults: fault mode 5); its timer setup
      // needs timeSetEvent delivery. Its default keyboard reading method reads
      // keys through its WH_GETMESSAGE hook, which works as is (route and
      // evidence in docs/re-notes/serious-sam.md).
      serious_sam_demo: {
        exe: seriousSamRoot + 'package/Disk1/Bin/SeriousSam.exe',
        dlls: [
          seriousSamRoot + 'package/Disk1/Bin/Engine.dll',
          seriousSamRoot + 'package/Disk1/Bin/Game.dll',
          seriousSamRoot + 'package/Disk1/Bin/Entities.dll',
        ],
        // A fresh profile copies Controls\00-Default.ctl into player 0's
        // Controls\Controls0.ctl (traced: reads 00-Default, CREATE_ALWAYS
        // Controls0), so the template is replaced too. The file is the shipped
        // 00-Default.ctl with modern keys: E/Enter Use (RMB too), R reload
        // (was Alt), Ctrl/C duck (Ctrl was fire), axis smoothing off.
        files: [{ url: 'lib/serioussam-modern-controls.ini', vfsPaths: ['c:\\Controls\\00-Default.ctl', 'c:\\Controls\\Controls0.ctl'] }],
        persistFiles: ['c:\\Controls\\Controls?.ctl'],
        localFileManifest: seriousSamRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        workingDirectory: 'c:\\bin',
        exeGuestPath: 'c:\\bin\\SeriousSam.exe',
        asyncMultimediaTimer: true,
        reservedPageFaults: true,
        uop: false,
        // DirectInput mouse-look. Keys are lib/serioussam-modern-controls.ini:
        // WASD and arrows move and strafe (arrows also walk the menus), Mouse
        // Button 1 fires, Space jumps, C/Ctrl duck, E/Enter/Mouse Button 2
        // Use/NETRICSA (Enter confirms a menu item), R reload, wheel and ]
        // Next Weapon.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x43, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x0D, label: 'Use', pos: 'br', row: 2 },
            { vk: 0xDD, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      anachronox_demo: {
        exe: anachronoxDemoRoot + 'anox.exe',
        // Miles' 50 ms USER callback costs ~6,100 main-thread blocks plus
        // sibling work (~7,000 aggregate). At 5,000 blocks/s it is always
        // overdue, so the engine's drain-until-empty loop never reaches frames.
        // Leave capacity for both the unchanged mixer and foreground work.
        cliCpuBlocksPerSecond: 500000,
        dlls: ['anoxgfx.dll', 'gamex86.dll', 'MSVCRT.DLL'].map(d => anachronoxDemoRoot + d),
        files: [],
        localFileManifest: anachronoxDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\anoxdemo',
        exeGuestPath: 'c:\\anoxdemo\\anox.exe',
        // The menu and dialogue cursor is Quake II's recentring mouse
        // (GetCursorPos + SetCursorPos to the centre each frame). Absolute page
        // positions read as distance-from-centre every frame and pin it to a
        // corner, so menus and dialogue lines never take a click.
        relativeMouse: true,
        args: '+set gl_driver opengl32 +set u_gl_mode 3 +set u_vid_fullscreen 1 +set gl_mode 3 +set vid_fullscreen 1',
        requiredFiles: true,
        fileConcurrency: 10,
        // A third-person RPG, not a shooter: the trackpad drives that
        // recentring cursor and a tap is its +lmb, which picks dialogue lines
        // and battle commands. Keys are ANOXDATA\CONFIGS\default.cfg's:
        // arrows +forward/+back/+moveleft/+moveright, SPACE selectforward,
        // CTRL +wskill, TAB switches the party leader, ESCAPE mainmenu.
        mobileTouch: 'trackpad',
        touchControls: {
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x09, label: 'Leader', pos: 'br' },
            { vk: 0x11, label: 'Skill', pos: 'br' },
            { vk: 0x20, label: 'Act', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Ion Storm/Eidos 2000 first-person shooter on a Quake II engine, OpenGL
      // only (ref_gl.dll; headless needs --gl-renderer=software). Installed
      // headlessly from its InstallShield 5 Disk1 (re-notes daikatana-demo.md).
      // Miles (mss32.dll) maps ~30 providers before dlls\physics.dll, which is
      // why the DLL table is 64 slots. A headless level load at the default
      // 200 ms/batch clock takes ~1 guest hour of registration; use
      // --tick-ms-per-batch=5.
      daikatana_demo: {
        exe: daikatanaDemoRoot + 'daikatana.exe',
        dlls: [daikatanaDemoRoot + 'mss32.dll'],
        files: [],
        localFileManifest: daikatanaDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\eidos interactive\\daikatana demo',
        exeGuestPath: 'c:\\program files\\eidos interactive\\daikatana demo\\daikatana.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // Mouse-look Quake II engine. Keys are data\default_keys.cfg's: arrows
        // +forward/+back (and the menus), a/d +moveleft/+moveright, MOUSE1
        // +attack, SPACE +moveup, c +movedown, ENTER +use (also confirms a
        // menu item), q weapnext, ESCAPE togglemenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x0D, label: 'Use', pos: 'br', row: 2 },
            { vk: 0x51, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Silmarils/Grolier 1998 3D action-adventure, the software renderer
      // (_start.exe; _st_dx3d.exe and _st_3dfx.exe are the D3D and Glide
      // builds). The WinRAR SFX was unpacked host-side, then its own
      // installer and setup ran in the emulator into C:\ASGHAN.DEM (re-notes
      // asghan-demo.md); _start.stp is that setup's saved choice. Its Borland
      // RTL keeps file handles as WORDs (VFS 16-bit alias, 636ffe63). Enter
      // leaves the title, Enter on NEW GAME starts the level; Up runs.
      asghan_demo: {
        exe: asghanDemoRoot + '_start.exe',
        dlls: ['cw3220.dll', 'smackw32.dll'].map(d => asghanDemoRoot + d.toUpperCase()),
        files: [],
        localFileManifest: asghanDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\asghan.dem',
        exeGuestPath: 'c:\\asghan.dem\\_start.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // Keys are readme.txt's "3. Game Controls": Up/Down run, Left/Right turn,
        // Ctrl held is the combat stance (Ctrl+Up fast attack, Ctrl+Down block),
        // Alt jumps, Space grabs and acts, Enter leaves the title and starts a new
        // game, Esc. The mouse moves the camera.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x20, label: 'Act', pos: 'br' },
            { vk: 0x12, label: 'Jump', pos: 'br' },
            { vk: 0x11, label: 'Fight', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x0D, label: 'Enter', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // NovaLogic's 1998 software-renderer demo. Its InstallShield 5 SETUP.EXE
      // installed this tree in the emulator. In-game it runs a fixed-timestep
      // simulation: under the CLI's default 200 ms/batch clock one step costs
      // about a batch, so it never catches up and never draws a frame -- give
      // the headless run a small tick once the mission loads (re-notes).
      delta_force_demo: {
        exe: deltaForceDemoRoot + 'dfdemo.exe',
        dlls: [deltaForceDemoRoot + 'netsock.dll'],
        // The game reads its data pack beside the exe.
        files: ['df.pff', 'df.cd'].map(name => ({ url: deltaForceDemoRoot + name, vfsPath: 'c:\\dfdemo\\' + name })),
        workingDirectory: 'c:\\dfdemo',
        exeGuestPath: 'c:\\dfdemo\\dfdemo.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // Mouse-look (relative WM_MOUSEMOVE around a recentred cursor). Keys are
        // readme.txt's keychart: arrows walk and sidestep, left mouse fires, right
        // mouse scopes, Space jumps, End crouches (full screen), M changes the
        // magazine, Esc leaves the mission.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x23, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Scope', pos: 'br', row: 2 },
            { vk: 0x4D, label: 'Reload', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // NovaLogic 1998 software voxel helicopter sim (docs/re-notes/
      // comanche-gold-demo.md). Its 33 ms timeSetEvent thread races main's
      // startup: the 4th tick runs a generated sound mixer that main patches
      // only after ~0.7M blocks of initialisation (patch at batch 7 of
      // 100k), which a Pentium finishes first and this interpreter does not. startupClock slows the guest
      // clock until the first DirectDraw present, then gameplay runs at real
      // speed. (The window is shown before the timer is even armed.)
      comanche_gold_demo: {
        exe: comancheGoldDemoRoot + 'demo.exe',
        dlls: [comancheGoldDemoRoot + 'msvcrt.dll', comancheGoldDemoRoot + 'netsock.dll'],
        files: ['cgold.pff', 'c3.nam', 'c3.sav', 'setup.cd', 'wsetup.cfg']
          .map(name => ({ url: comancheGoldDemoRoot + name, vfsPath: comancheGoldDemoDir + name })),
        workingDirectory: comancheGoldDemoDir.slice(0, -1),
        exeGuestPath: comancheGoldDemoDir + 'demo.exe',
        startupClock: { factor: 0.01, maxMs: 30000, endOn: 'firstPresent:directdraw' },
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Red Lemon/Eidos 1999 strategy/tactics, the software-renderer build
      // (bhsoft.exe) of a demo that also ships Glide and Direct3D exes. The
      // InstallShield 5 Disk1 was installed headlessly
      // (tools/gen-win98-games-a-d-manifests.js; docs/re-notes/braveheart-demo.md).
      braveheart_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: braveheartDemoRoot + 'bhsoft.exe',
        dlls: ['mss32.dll', 'winplay.dll', 'winstr.dll', 'winsdec.dll', 'dec130.dll', 'edec.dll']
          .map(d => braveheartDemoRoot + d),
        files: [],
        localFileManifest: braveheartDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\red lemon studios\\braveheart covermount demo',
        exeGuestPath: 'c:\\program files\\red lemon studios\\braveheart covermount demo\\bhsoft.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Original installed payload and installer path seeds; local route only.
      // Under the ignored test/binaries root like every win98-games-a-d entry:
      // a binaries/ path is a publishable root, so deploy would ship it.
      croc2_demo: {
        // Keyboard defaults from croc2.exe's initializer 0x41a310 (DirectInput
        // scan codes, labelled by the controls menu's string table): arrows
        // turn and walk, Space attacks, X jumps, Enter uses an item, P pauses;
        // A/S step, PgUp/PgDn cycle the inventory (keyboard pill).
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Attack', pos: 'br' },
            { vk: 0x58, label: 'Jump', pos: 'br' },
            { vk: 0x0D, label: 'Use', pos: 'br', row: 1 },
            { vk: 0x50, label: 'Pause', pos: 'tl', hold: false },
          ],
        },
        "exe": win98GamesADRoot + "Croc2 demo-SW/installed/croc2.exe",
        "dlls": [
          win98GamesADRoot + "Croc2 demo-SW/installed/ads.dll"
        ],
        "files": [],
        "localFileManifest": win98GamesADRoot + "Croc2 demo-SW/installed/.wine-assembly-browser.json",
        "workingDirectory": "c:\\program files\\fox\\croc 2 demo",
        "exeGuestPath": "c:\\program files\\fox\\croc 2 demo\\croc2.exe",
        "startupRegistry": [
          {
            "keyPath": "HKLM\\Software\\Argonaut Software\\Croc2Demo\\1.00",
            "valueName": "InstallPath",
            "type": 1,
            "data": "C:\\Program Files\\Fox\\Croc 2 Demo\\"
          },
          {
            "keyPath": "HKLM\\Software\\Argonaut Software\\Croc2Demo\\1.00",
            "valueName": "CDPath",
            "type": 1,
            "data": "C:\\Program Files\\Fox\\Croc 2 Demo\\"
          }
        ],
        "requiredFiles": true,
        "fileConcurrency": 10
      },
      // Original Wise-installed demo; local experimental route only.
      diehard_nakatomi_demo: {
        exe: diehardDemoRoot + 'lithtech.exe',
        dlls: ['binaries/dlls/msvcrt.dll', 'binaries/dlls/msvcp60.dll', diehardDemoRoot + 'mss32.dll', diehardDemoRoot + 'soundmax.dll'],
        // autoexec.cfg (read at startup, rewritten on exit) is the shipped
        // file plus E Activate (lean right moves E -> Z) and C Duck.
        files: [{ url: 'lib/diehard-modern-controls.ini',
          vfsPath: 'c:\\program files\\fox\\die hard nakatomi plaza demo\\autoexec.cfg' }],
        persistFiles: ['c:\\program files\\fox\\die hard nakatomi plaza demo\\autoexec.cfg'],
        localFileManifest: diehardDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\fox\\die hard nakatomi plaza demo',
        exeGuestPath: 'c:\\program files\\fox\\die hard nakatomi plaza demo\\lithtech.exe',
        args: '-rez engine.rez -rez nakatomi.rez',
        requiredFiles: true,
        fileConcurrency: 4,
        // DirectInput mouse-look (autoexec.cfg: mouse axes 0/1 -> Axis1/2).
        // Keys are lib/diehard-modern-controls.ini's rangebinds: W/S
        // Forward/Reverse, A/D StrafeLeft/Right (the arrows turn), mouse
        // button 0/1 Fire1/Fire2, Space Jump, Ctrl/C Duck, E/F Activate, R
        // Reload, Q/Z lean, Shift run, wheel weapons, Esc Menu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x11, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x46, label: 'Use', pos: 'br', row: 2 },
            { vk: 0x52, label: 'Reload', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Surreal/Psygnosis 1999 action-adventure, Direct3D 6 (DX6 HAL). The
      // InstallShield 5 Disk1 was installed headlessly
      // (tools/gen-win98-games-a-d-manifests.js; docs/re-notes/drakan-demo.md).
      // dragon.rfl is the game logic DLL; the engine LoadLibrary()s it.
      drakan_demo: {
        exe: drakanDemoRoot + 'drakan.exe',
        files: [],
        localFileManifest: drakanDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\psygnosis\\drakan demo',
        exeGuestPath: 'c:\\program files\\psygnosis\\drakan demo\\drakan.exe',
        startupRegistry: [
          // What the first-run "Riot Engine Options" sheet writes on OK:
          // primary display driver, 640x480x16, dithering, shadows, bilinear,
          // full texture quality. Without it every launch opens that sheet.
          { keyPath: 'HKLM\\SOFTWARE\\Surreal\\Riot Engine', valueName: 'Settings100', type: 3,
            data: [0,1,0,0,0,0,0,0,47,4,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,30,0,0,0,128,2,0,0,224,1,0,0,16,0,0,0,0,0,0,0,1,0,0,0,3,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,7,0,0,0,142,0,0,0,33,0,0,0] },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        // The mouse steers Rynn and Arokh. Keys are readme.txt's COMMANDS: arrows
        // forward/back and strafe (they turn while flying), left mouse attacks, T
        // jumps/ascends, G crouches/descends, Space activates, ] next weapon, Esc.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x47, label: 'Down', pos: 'br' },
            { vk: 0x54, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Attack', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x20, label: 'Use', pos: 'br', row: 2 },
            { vk: 0xDD, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Rebellion's 1999 Direct3D Alien demo, extracted from its RAR
      // self-extractor (tools/gen-win98-games-a-d-manifests.js). Enter starts
      // the demo from the main menu; the arrow keys move and turn.
      avp_alien_demo: {
        exe: avpAlienDemoRoot + 'avp_alien_demo.exe',
        dlls: [avpAlienDemoRoot + 'smackw32.dll'],
        files: [],
        localFileManifest: avpAlienDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // DirectInput mouse-look. Keys are "alien readme.txt"'s: arrows move and
        // strafe, the mouse buttons claw and tail-attack, Right Shift jumps (pounce),
        // Right Ctrl crouches and climbs (held), Space operates, Esc pauses.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x11, label: 'Climb', pos: 'br' },
            { vk: 0x10, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Claw', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Tail', pos: 'br', row: 2 },
            { vk: 0x20, label: 'Use', pos: 'br', row: 2 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // The Marine demo of the same engine, an installed tree beside its
      // InstallShield media (the manifest ships only what the game opens).
      // Enter starts the demo; the arrow keys move and the numpad turns.
      avp_marine_demo: {
        exe: avpMarineDemoRoot + 'AvP_Marine_Demo.exe',
        dlls: [avpMarineDemoRoot + 'SMACKW32.DLL'],
        files: [],
        localFileManifest: avpMarineDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // DirectInput mouse-look. Keys are "Marine Readme.txt"'s: arrows move and
        // strafe, mouse buttons 1/2 fire primary/secondary, Right Shift jumps, Space
        // operates, Q next weapon; Esc pauses as in the Alien readme (same engine).
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x20, label: 'Use', pos: 'br' },
            { vk: 0x10, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Alt', pos: 'br', row: 2 },
            { vk: 0x51, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // SCi/Stainless 1998 BRender demo, installed by its own InstallShield 3
      // setup run in the emulator (tools/gen-win98-games-a-d-manifests.js).
      // carma2_d3d.exe is the Direct3D build the carma2.exe launcher picks;
      // the race starts by itself after the controls screen. Keypad 8
      // accelerates, keypad 2 brakes, keypad 4/6 steer.
      carmageddon2_demo: {
        exe: carmageddon2DemoRoot + 'carma2_d3d.exe',
        dlls: [carmageddon2DemoRoot + 'smackw32.dll'],
        files: [],
        localFileManifest: carmageddon2DemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Numpad 8 accelerates, 2 brakes/reverses, 4/6 steer (re-notes
        // carmageddon2-demo.md); the pad sends those, not the arrows.
        touchControls: drivingTouchControls({ pad: { up: 0x68, down: 0x62, left: 0x64, right: 0x66 }, gas: 0x68, brake: 0x62 }),
      },
      // Codemasters' 1998 CD demo, run from SETUP\ as its autorun does. The
      // game finds its data through HKLM\SOFTWARE\Codemasters\Rally\1.00
      // CDPath (its setup writes the CD drive there); without it every path
      // starts at the compiled-in "Q:\Game".
      colin_mcrae_rally_demo: {
        exe: colinMcRaeDemoRoot + 'GAME.EXE',
        dlls: [colinMcRaeDemoRoot + 'QMIXER.DLL'],
        files: [],
        localFileManifest: colinMcRaeDemoRoot + '.wine-assembly-browser.json',
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Codemasters\\Rally\\1.00',
            valueName: 'CDPath', type: 1, data: 'C:' },
          { keyPath: 'HKLM\\Software\\Codemasters\\Rally\\1.00',
            valueName: 'Language', type: 1, data: 'ENGLISH' },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        // Up accelerates, Left/Right steer, DirectInput keyboard (re-notes
        // colin-mcrae-rally-demo.md).
        touchControls: drivingTouchControls(),
      },
      // Activision's 1997 RTS demo, from the uncompressed DATA\ tree its setup
      // copies. The mouse is DirectInput buffered (GetDeviceData) and the game
      // draws its own cursor, which moves by relative deltas. Single Player ->
      // Training 2; Escape closes the briefing. nullPageFaults: its debug
      // allocator walks the EBP chain to record a call stack and stops only
      // when reading the outermost frame faults into its __except, as on Win98.
      dark_reign_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: darkReignDemoRoot + 'DKReign.exe',
        dlls: ['ANET2.DLL', 'MSS32.DLL', 'SMACKW32.DLL', 'WINET2.DLL']
          .map(name => darkReignDemoRoot + name),
        files: [],
        localFileManifest: darkReignDemoRoot + '.wine-assembly-browser.json',
        nullPageFaults: true,
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // SSI/Gametek's May 1997 magazine demo, run unpacked from its directory.
      // The mouse is DirectInput relative (GetDeviceState) with the game's
      // own cursor starting at (0,0). Space builds the selected unit; arrow
      // keys scroll the map.
      dark_colony_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: darkColonyDemoRoot + 'dc.exe',
        files: [],
        localFileManifest: darkColonyDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Sega's 1997 Win95 demo, laid out as its Setup installs it (GAME\ plus
      // DOC\English\ in one directory). Keyboard is DirectInput: Enter starts,
      // X is gas, Z brake, arrows steer (Up/Down shift).
      daytona_usa_deluxe_demo: {
        exe: daytonaDemoRoot + 'DAYTONA USA Deluxe Demo WWW.exe',
        dlls: ['ddse.dll', 'dpctrl.dll', 'DXERROR.dll', 'Resource.dll', 'WINCPUID.DLL']
          .map(name => daytonaDemoRoot + name),
        files: [],
        localFileManifest: daytonaDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Gas X, Brake Z, Up/Down shift gears (re-notes daytona-usa-deluxe-demo.md:
        // Up is a gear shift, not the throttle), so the pad only steers.
        touchControls: drivingTouchControls({ pad: { up: [], down: [] }, gas: 0x58, brake: 0x5A, extras: [[0x26, 'Gear up'], [0x28, 'Gear dn']] }),
      },
      // Monolith's 1998 LithTech demo, run from its unpacked Game directory
      // with the command line its B2Demo.exe launcher builds for CLIENT.EXE.
      // Direct3D through d3d.ren. The keyboard is DirectInput with an
      // application-defined data format: Enter through the menus, arrows move
      // and turn, Ctrl fires.
      blood2_demo: {
        exe: blood2DemoRoot + 'Client.exe',
        // Mouse-look is the DirectInput mouse (defaults.cfg: enabledevice
        // "##Mouse", X/Y-axis -> Axis1/Axis2, MouseLook 1). Absolute page input
        // stops turning when the host pointer reaches the page edge, so capture
        // it: Pointer Lock on the desktop, the virtual trackpad on a phone.
        relativeMouse: true,
        mobileTouch: 'trackpad',
        // No `-config defaults.cfg` (B2Demo.exe adds it only when its
        // "restore defaults" box is ticked): Client.exe then reads
        // autoexec.cfg, the file it rewrites on exit, so the player's own
        // settings survive. Both are the shipped (identical) file with modern
        // keys, so Reset restores them too.
        args: '-rez B2Demo.rez -windowtitle "Blood2 Demo"',
        files: [{ url: 'lib/blood2-modern-controls.ini',
          vfsPaths: ['c:\\autoexec.cfg', 'c:\\defaults.cfg'] }],
        persistFiles: ['c:\\autoexec.cfg'],
        localFileManifest: blood2DemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Keys are lib/blood2-modern-controls.ini's rangebinds: W/S and Up/Down
        // Forward/Backward, A/D StrafeLeft/Right (the left/right arrows TURN,
        // so the pad strafes with , and .), mouse button 0 Fire, button 1
        // AltFire, Space Jump, Ctrl/C/Z Duck, E Open, F Detonate, wheel and
        // ' ; weapons, 1-0 weapons.
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0xBC, right: 0xBE } },
          buttons: [
            { vk: 0x5A, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Open', pos: 'br', row: 2 },
            { vk: 0xDE, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Strategy First's 1999 demo, installed by its own Wise setup in the
      // emulator. disciple.ini names every data directory under
      // C:\Program Files\Disciples Demo, so the tree mounts back there.
      disciples_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: disciplesDemoRoot + 'exe/discipdm.exe',
        dlls: ['shw32.dll', 'c4dll-r.dll', 'mss32.dll', 'smackw32.dll', 'msvcrt.dll']
          .map(name => disciplesDemoRoot + 'exe/' + name),
        files: [],
        localFileManifest: disciplesDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\disciples demo\\exe',
        // The game derives its install root from its own module path, which
        // must therefore be the installed one, not C:\discipdm.exe.
        exeGuestPath: 'c:\\program files\\disciples demo\\exe\\discipdm.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      return_fire_demo: {
        desktopColorDepth: 8, // Original demo requires a real indexed desktop.
        exe: 'test/binaries/candidates/return-fire-demo/RFIRE/DEMO.EXE',
        files: [],
        localFileManifest: 'test/binaries/candidates/return-fire-demo/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      baldurs_gate2_demo: {
        exe: 'test/binaries/candidates/baldurs-gate2-demo/BGMain.exe',
        files: [],
        localFileManifest: 'test/binaries/candidates/baldurs-gate2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        persistFiles: ['c:\\characters\\*.chr', 'c:\\characters\\*.res', 'c:\\save\\*', 'c:\\mpsave\\*'],
        windowlessGraceMs: 120000,
      },
      // Original playable demo. New Quest is available; New Saga is demo-disabled.
      // Files are installed unmodified by the original Wise setup.
      disciples2_demo: {
        // One rendered frame per call of the renderer's end-of-frame method
        // 0x647da0 (vtable slot at 0x6c1af8): it flushes the dirty lists and
        // Flips the primary when page flipping is on. Every frame's stack is
        // the same WinMain loop 0x401297 -> update 0x504700/0x4014cc ->
        // screen render (indirect, 0x54764e) -> this method. The verifier is
        // the Flip's return site 0x647df2, reached only for a frame actually
        // presented (docs/re-notes/disciples2-demo.md).
        perf: { logicalFrame: { label: 'FRAME', address: 0x00647da0, verifier: 0x00647df2 } },
        exe: 'test/binaries/candidates/disciples2-demo/installed/discipl2.exe',
        dlls: ['shw32.dll', 'c4dll-r.dll', 'msvcrt.dll', 'mss32.dll', 'binkw32.dll']
          .map(name => 'test/binaries/candidates/disciples2-demo/installed/' + name),
        files: [],
        localFileManifest: 'test/binaries/candidates/disciples2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Pyro's 1998 playable demo (two missions), software DirectDraw at
      // 640x480. The WinZip self-extractor holds the installed tree, so it is
      // unzipped as is (see tools/gen-win98-games-a-d-manifests.js). Any key
      // leaves the welcome screen; the mouse drives the menus, a portrait
      // selects a commando and a left click on the ground walks him there.
      commandos_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: commandosDemoRoot + 'Comandos.exe',
        dlls: [commandosDemoRoot + 'MSS32.DLL'],
        files: [],
        localFileManifest: commandosDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Triumph Studios' 1999 beta demo (tutorial + "The First Conflict"),
      // installed by its own InstallShield setup in the emulator. A Delphi 3
      // app built with runtime packages: aow.exe and every .dpl import each
      // other, so all of them are seeded in dependency order (VCL30 first).
      // Its image library masks heap pointers to 28 bits, which a Win98 heap
      // never exceeds; virtualAllocTop keeps our VirtualAlloc arena there too.
      // Mouse only: an orb picks the mode, click a party to select it, click
      // a hex to plot the path and click it again to move.
      age_of_wonders_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: ageOfWondersDemoRoot + 'aow.exe',
        dlls: ['vcl30', 'vclx30', 'vcldb30', 'vcladdon', 'gfxepack', 'ilpack', 'dcpack',
          'enginep', 'soundp', 'network', 'localize', 'hsepack', 'aowepack', 'aowint',
          'aowtools', 'aowtcpck', 'aowdplay', 'ims', 'videop']
          .map(name => ageOfWondersDemoRoot + name + '.dpl'),
        files: [],
        localFileManifest: ageOfWondersDemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\program files\\triumph studios\\age of wonders beta demo',
        exeGuestPath: 'c:\\program files\\triumph studios\\age of wonders beta demo\\aow.exe',
        virtualAllocTop: 0x10000000,
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Original 2002 beta demo ZIP payload, extracted without changing files.
      // Explicit Borland packages are required for their mutually imported IATs.
      age_of_wonders2_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: ageOfWonders2DemoRoot + 'AoW2.exe',
        dlls: ['vcl50.bpl', 'vclx50.bpl', 'Ml42ND50.bpl']
          .map(name => ageOfWonders2DemoRoot + name),
        files: [],
        localFileManifest: ageOfWonders2DemoRoot + '.wine-assembly-browser.json',
        workingDirectory: 'c:\\aow2demo',
        exeGuestPath: 'c:\\aow2demo\\AoW2.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Unmodified original CAB payload. Extraction is not Windows installation.
      dungeon_siege_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: dungeonSiegeDemoRoot + 'DungeonSiegeDemo.exe',
        dlls: ['BinkW32.dll', 'Mss32.dll'].map(name => dungeonSiegeDemoRoot + name),
        files: [],
        localFileManifest: dungeonSiegeDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 6,
      },
      nfs2_demo: {
        exe: 'test/binaries/candidates/need-for-speed-2-demo/game/nfsw.exe',
        // Neither NFS II executable carries an icon resource; EA shipped the
        // icons as loose .ico files on the retail CDs. See icons/sources/README.md.
        iconFile: 'icons/sources/nfs2.ico',
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: nfsTouchControls(),
        perf: {
          // The race's per-frame render step, entered on the game's worker
          // thread (T2): 0x443bb1 runs the race session once and calls this
          // from its loop at 0x444052, the only call site. It presents once
          // through 0x43f0af (474 steps vs 473 presents in a counted race).
          // Found with --trace-stack-scan; nfsw.exe has no frame pointers.
          logicalFrame: {
            label: 'GAME',
            address: 0x0043f116,
            verifier: 0x00444057,
          },
        },
      },
      nfs2se_glide_demo: {
        exe: 'build/nfs2se-demo/NFS2SEA.EXE',
        iconFile: 'icons/sources/nfs2sea.ico',
        files: [],
        localFileManifest: 'build/nfs2se-browser.json',
        environment: { THRASH_DRIVER: '1' },
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: nfsTouchControls(),
      },
      nfs3_glide_demo: {
        exe: 'test/binaries/candidates/need-for-speed-3-demo/game/nfs3demo.exe',
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-3-demo/.wine-assembly-browser.json',
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Electronic Arts\\Need For Speed III Demo',
            valueName: 'Thrash Driver', type: 1, data: 'voodoo' },
          { keyPath: 'HKLM\\Software\\Electronic Arts\\Need For Speed III Demo',
            valueName: 'D3D Device', type: 4, data: 0 },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: nfsTouchControls(),
      },
      nfs3_demo: {
        exe: 'test/binaries/candidates/need-for-speed-3-demo/game/nfs3demo.exe',
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-3-demo/.wine-assembly-browser.json',
        // Glide, not the default software renderer (5.9/8.1 fps against
        // Glide's 22.6/22.3, 2026-09-30, docs/nfs-renderer-benchmark.md).
        // Direct3D is level with Glide but draws a black horizontal line
        // across the middle of the race view (2026-10-05), so it waits for
        // that fix; tools/nfs-renderer-bench.js --cases=d3d still reaches it.
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Electronic Arts\\Need For Speed III Demo',
            valueName: 'Thrash Driver', type: 1, data: 'voodoo' },
          { keyPath: 'HKLM\\Software\\Electronic Arts\\Need For Speed III Demo',
            valueName: 'D3D Device', type: 4, data: 0 },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: nfsTouchControls(),
      },
      // These local entries share StorageImports' ordinary registry.
      // Setup writes the selection itself; the subsequent game launch must
      // not replace it with the Glide defaults of the existing entries.
      // The bundled SETUP.INS runs this catalogue installer before 3DSetup.
      nfs3_device_data: {
        exe: 'test/binaries/candidates/need-for-speed-3-demo/game/Setup/3dSetup/3ddata.exe',
        exeGuestPath: 'C:\\Setup\\3dSetup\\3ddata.exe',
        workingDirectory: 'C:\\Setup\\3dSetup',
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-3-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      nfs3_device_setup: {
        exe: 'test/binaries/candidates/need-for-speed-3-demo/game/Setup/3dSetup/3DSetup.exe',
        exeGuestPath: 'C:\\Setup\\3dSetup\\3DSetup.exe',
        workingDirectory: 'C:\\Setup\\3dSetup',
        // Installation metadata named by the bundled SETUP.INS. This
        // creates its game key without choosing a rendering interface.
        startupRegistry: [{
          keyPath: 'HKLM\\Software\\Electronic Arts\\Need For Speed III Demo',
          valueName: 'DisplayName', type: 1, data: 'Need For Speed III Demo',
        }],
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-3-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      nfs3_chosen_renderer: {
        exe: 'test/binaries/candidates/need-for-speed-3-demo/game/nfs3demo.exe',
        files: [],
        localFileManifest: 'test/binaries/candidates/need-for-speed-3-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: nfsTouchControls(),
      },
      deus_ex_demo: {
        relativeMouse: true,
        // The looser µop hot gate (counts halve every 524288 bumps) with a 12 MB
        // main arena mapped from the sparse pool: docs/uop-tier-design.md §51.
        uopGate: { age: 524288, arenaMb: 12 },
        exe: deusExDemoRoot + 'system/deusex.exe',
        dlls: deusExDemoDlls,
        files: deusExDemoFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        // Native package initialization and the software viewport both happen
        // before the first top-level frame is useful.
        windowlessGraceMs: 120000,
        // The Eidos/ION Storm/3D-logo intro is the in-engine map DX.dx. A map
        // on the command line and [URL] LocalMap are both ignored (frames
        // hash-identical, docs/re-notes/deus-ex-unreal-where-time-goes-20261210.md);
        // Esc during the logo goes straight to the main menu.
        skipIntro: {
          method: 'input',
          why: 'Esc during the Eidos logo goes straight to the main menu (map argument and [URL] LocalMap are ignored by the demo)',
          // Present #1 is too early (the press is lost); #8 is ~1 s into the
          // Eidos logo: menu by 16 s wall vs never (the logo loops) without it.
          input: 'P8+0:keydown:27,P8+20:keyup:27',
        },
        // Keys are lib/deusex-modern-controls.ini (User.ini): WASD, always
        // mouse look, LMB fire, RMB/E use, Space jump, C/Ctrl/X crouch, R
        // reload, Shift walk, Q/Z lean, wheel belt, 1-0 belt slots. The game
        // rewrites User.ini when settings change; keep the player's copy.
        persistFiles: ['c:\\User.ini', 'c:\\System\\User.ini'],
        mobileTouch: 'trackpad',
        touchControls: {
          dpad: { pos: 'bl', ways: 8,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x49, label: 'Inventory', pos: 'br', row: 1 },
            { vk: 0x58, label: 'Crouch', pos: 'br', row: 2 },
          ],
        },
      },
      redline_demo: {
        // Original Wise shortcut: native DISPLAY/Play flow, no generated CFG.
        exe: 'test/binaries/candidates/redline-demo/original/MAINDIR/Redline.exe',
        exeGuestPath: 'c:\\MAINDIR\\Redline.exe',
        workingDirectory: 'c:\\MAINDIR',
        args: '',
        dlls: ['test/binaries/candidates/redline-demo/original/MAINDIR/IFORCE2.DLL'],
        files: [],
        localFileManifest: 'test/binaries/candidates/redline-demo/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      rune_demo: {
        // Original PlayShortcut: preserve shipped configs and first-run wizard.
        exe: 'test/binaries/candidates/rune-demo/game/System/Rune.exe',
        exeGuestPath: 'c:\\System\\Rune.exe',
        workingDirectory: 'c:\\System',
        args: '',
        dlls: ['MSVCRT.dll', 'Core.dll', 'Engine.dll', 'Window.dll']
          .map(name => 'test/binaries/candidates/rune-demo/game/System/' + name),
        files: [],
        localFileManifest: 'test/binaries/candidates/rune-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        relativeMouse: true,
        fileConcurrency: 8,
      },
      unreal_special_demo: {
        relativeMouse: true,
        exe: unrealSpecialDemoRoot + 'system/unreal.exe',
        dlls: ['core.dll', 'engine.dll', 'window.dll', 'msvcrt.dll']
          .map(name => unrealSpecialDemoRoot + 'system/' + name),
        // GlideDrv in the page, the shipped SoftDrv INI on the CLI. Measured
        // 2026-12-10, headful Chrome on the M1, Threads, Nyleve walk, frames/s
        // median of 3 (scratch/runs/20261210T1500Z-unreal-renderers): GlideDrv
        // (WebGL) 19.4, SoftDrv 9.6, GlideDrv on the software executor 2.5 --
        // which is what the CLI, with no WebGL, would run. The install ships
        // only SoftDrv, GlideDrv and SglDrv. StartupFullscreen: GlideDrv takes
        // the display as on a Voodoo.
        // unreal.ini is the shipped file with modern keys (Unreal 1 keeps its
        // input there; there is no User.ini): WASD, Ctrl/C duck, E activate
        // item, [Engine.PlayerPawn] always mouse look, no invert.
        files: [{
          url: 'lib/unreal-modern-controls.ini',
          vfsPaths: ['c:\\system\\unreal.ini'],
          browserIniSet: {
            'Engine.Engine': {
              GameRenderDevice: 'GlideDrv.GlideRenderDevice',
              WindowedRenderDevice: 'GlideDrv.GlideRenderDevice',
              RenderDevice: 'GlideDrv.GlideRenderDevice',
            },
            'WinDrv.WindowsClient': { StartupFullscreen: 'True' },
          },
        }],
        localFileManifest: unrealCandidateManifest('unreal-special-edition'),
        // The castle flyby is the in-engine map Unreal.unr behind the menu. A
        // map URL on the command line is the game's own way in: it starts the
        // first level and never loads the flyby
        // (docs/re-notes/deus-ex-unreal-where-time-goes-20261210.md).
        skipIntro: {
          method: 'args',
          why: 'map URL Nyleve.unr?game=UnrealI.SinglePlayer on the command line starts the first level without the Unreal.unr flyby',
          args: 'Nyleve.unr?game=UnrealI.SinglePlayer',
        },
        exeGuestPath: 'c:\\system\\unreal.exe',
        workingDirectory: 'c:\\system',
        requiredFiles: true,
        fileConcurrency: 12,
        args: '-window',
        windowlessGraceMs: 300000,
        // The player's unreal.ini (settings and saved keys) survives relaunch.
        persistFiles: ['c:\\system\\unreal.ini'],
        // Keys are lib/unreal-modern-controls.ini [Engine.Input]: WASD (and
        // Up/Down MoveForward/Backward, Left/Right TURN, so the pad strafes
        // with Comma/Period), mouse look, LeftMouse Fire, RightMouse AltFire,
        // Space Jump, Ctrl/C Duck, E/Enter InventoryActivate, Shift walk,
        // wheel and 1-0 weapons, Slash NextWeapon, Escape ShowMenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0xBC, right: 0xBE } },
          buttons: [
            { vk: 0x43, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Alt', pos: 'br', row: 2 },
            { vk: 0xBF, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // First run opens the setup wizard. Its 3D-device probe ShellExecutes
      // a second copy (testrendev=D3DDrv...), polls 100 x Sleep(100) for its
      // Detected.ini and then carries on; Next three times reaches the UWindow
      // menu on the INI's SoftDrv. The manifest (tools/gen-tree-manifest.js
      // --flatten=System) mounts System\ at both c:\ and c:\System\: the game
      // opens its INI beside the exe and packages through ..\System.
      ut348_demo: {
        relativeMouse: true,
        // The looser µop hot gate + 12 MB arena (docs/uop-tier-design.md §51):
        // DM-MorpheusDEMO botmatch -4.1% instructions from boot, -7.3% from a
        // snapshot, same blocks/API calls/GL stream
        // (docs/re-notes/ut348-where-time-goes-20261214.md).
        uopGate: { age: 524288, arenaMb: 12 },
        exe: ut348DemoRoot + 'System/UnrealTournament.exe',
        dlls: ['Core.dll', 'Engine.dll', 'Window.dll', 'MSVCRT.dll']
          .map(name => ut348DemoRoot + 'System/' + name),
        // OpenGlDrv by default. Measured 2026-11-14, headful Chrome on the
        // M1, Threads, DM-Morpheus (scratch/runs/20261114-ut348-renderers):
        // OpenGlDrv ~31 presents/s, D3DDrv ~13 (every Flip is read back to
        // the CPU), SoftDrv ~5. GlideDrv needs StartupFullscreen=True: like a
        // real Voodoo Graphics it refuses windowed mode (RenDev assertion;
        // scratch/runs/20261114-ut348-glide), and draws fullscreen.
        // FirstRun=348 skips the first-run wizard, whose video page would
        // otherwise pick the renderer again.
        files: [{
          url: ut348DemoRoot + 'System/UnrealTournament.ini',
          vfsPaths: ['c:\\UnrealTournament.ini', 'c:\\System\\UnrealTournament.ini'],
          iniSet: {
            FirstRun: { FirstRun: '348' },
            'Engine.Engine': {
              GameRenderDevice: 'OpenGLDrv.OpenGLRenderDevice',
              WindowedRenderDevice: 'OpenGLDrv.OpenGLRenderDevice',
              RenderDevice: 'OpenGLDrv.OpenGLRenderDevice',
            },
          },
        }, {
          // User.ini, and DefUser.ini (its source when absent and the
          // controls menu's Reset), are the shipped file with modern keys:
          // WASD (the demo leaves W/A/D unbound), Ctrl/C Duck (Ctrl was
          // Jump), [Engine.PlayerPawn] always mouse look, no invert.
          url: 'lib/ut99-modern-controls.ini',
          vfsPaths: ['c:\\User.ini', 'c:\\System\\User.ini',
            'c:\\DefUser.ini', 'c:\\System\\DefUser.ini'],
        }],
        localFileManifest: ut348DemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 12,
        args: '-window',
        // The game rewrites User.ini when settings change; keep that copy.
        persistFiles: ['c:\\User.ini', 'c:\\System\\User.ini'],
        // Keys: WASD and arrows MoveForward/Backward and StrafeLeft/Right,
        // mouse look, LeftMouse Fire, RightMouse AltFire, Space Jump, Ctrl/C
        // Duck, Shift walk, wheel and 1-0 weapons, Q Translocator, Slash
        // NextWeapon, Escape ShowMenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x43, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Alt', pos: 'br', row: 2 },
            { vk: 0xBF, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      ut2003_demo: {
        relativeMouse: true,
        // The looser µop hot gate (counts halve every 524288 bumps) with a 12 MB
        // main arena mapped from the sparse pool: docs/uop-tier-design.md §51.
        uopGate: { age: 524288, arenaMb: 12 },
        cpuSSE: true,
        exe: ut2003DemoRoot + 'system/ut2003.exe',
        dlls: ['core.dll', 'engine.dll', 'window.dll', 'msvcr70.dll', 'ifc23.dll']
          .map(name => ut2003DemoRoot + 'system/' + name)
          // Window.dll superclasses SysTabControl32 during InitWindowing.
          // Native discovery does not search the installed Windows/system
          // directory from the game's System directory; seed its original DLL.
          .concat([ut2003DemoRoot + 'windows/system/comctl32.dll']),
        // user.ini and defuser.ini (its source when absent, and Reset) are the
        // shipped file with Ctrl Duck instead of Jump; it already has WASD
        // and always mouse look.
        files: [{
          url: 'lib/ut2003-modern-controls.ini',
          vfsPaths: ['c:\\system\\user.ini', 'c:\\system\\defuser.ini'],
        }],
        localFileManifest: unrealCandidateManifest('unreal-tournament-2003-demo'),
        exeGuestPath: 'c:\\system\\ut2003.exe',
        workingDirectory: 'c:\\system',
        requiredFiles: true,
        fileConcurrency: 12,
        args: '-d3d -window -nosound',
        windowlessGraceMs: 300000,
        // The game rewrites user.ini when settings change; keep that copy.
        persistFiles: ['c:\\system\\user.ini'],
        // Same as ut2003_demo_server: without a GPU the client spins on
        // CreateDevice ("D3D9 requires a GPU window" ~500k times in 220 s).
        d3d9WithoutGpu: 'software',
        // Keys are lib/ut2003-modern-controls.ini [Engine.Input]: W/S/A/D
        // (and arrows) MoveForward/Backward and StrafeLeft/Right, mouse look,
        // LeftMouse Fire, RightMouse AltFire, Space Jump, Ctrl/C Duck, Shift
        // walk, U Use, wheel and 1-0 weapons, Slash NextWeapon.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x43, label: 'Duck', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Alt', pos: 'br', row: 2 },
            { vk: 0xBF, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Listen server from the same authentic demo install. The standalone
      // UCC commandlet currently stalls before Winsock during class discovery;
      // ut2003.exe reaches the real IpDrv UDP path with this direct map URL.
      ut2003_demo_server: {
        relativeMouse: true,
        cpuSSE: true,
        exe: ut2003DemoRoot + 'system/ut2003.exe',
        dlls: ['core.dll', 'engine.dll', 'window.dll', 'msvcr70.dll', 'ifc23.dll']
          .map(name => ut2003DemoRoot + 'system/' + name)
          .concat([ut2003DemoRoot + 'windows/system/comctl32.dll']),
        files: [],
        localFileManifest: unrealCandidateManifest('unreal-tournament-2003-demo'),
        exeGuestPath: 'c:\\system\\ut2003.exe',
        workingDirectory: 'c:\\system',
        requiredFiles: true,
        fileConcurrency: 12,
        args: 'DM-Antalus?game=XGame.XDeathmatch?listen -d3d -window -nosound',
        windowlessGraceMs: 300000,
        // No no-3D path: a GPU-less CLI run must get the software D3D9 backend
        // (test/run.js), or every CreateDevice retry leaks a thread into OOM.
        d3d9WithoutGpu: 'software',
      },
      ut2004_demo: {
        relativeMouse: true,
        exe: ut2004DemoRoot + 'system/ut2004.exe',
        dlls: ['core.dll', 'engine.dll', 'window.dll', 'msvcr71.dll']
          .map(name => ut2004DemoRoot + 'system/' + name),
        // user.ini and defuser.ini (its source when absent, and Reset) are the
        // shipped file with Ctrl Duck (was Jump) and Shift walk (was Duck); it
        // already has WASD, E Use and always mouse look.
        files: [{
          url: 'lib/ut2004-modern-controls.ini',
          vfsPaths: ['c:\\system\\user.ini', 'c:\\system\\defuser.ini'],
        }],
        persistFiles: ['c:\\system\\user.ini'],
        localFileManifest: unrealCandidateManifest('unreal-tournament-2004-demo'),
        exeGuestPath: 'c:\\system\\ut2004.exe',
        workingDirectory: 'c:\\system',
        requiredFiles: true,
        fileConcurrency: 12,
        // OpenGLDrv aborts on 298 GL names our GetProcAddress lacks; the D3D8
        // renderer reaches gameplay (docs/re-notes/unreal-family-demos.md).
        args: '-d3d -window -nosound',
        windowlessGraceMs: 300000,
      },
      icewind_dale_demo_installer: {
        exe: icewindDaleInstallerRoot + 'Setup.exe',
        exeGuestPath: 'c:\\Setup.exe',
        workingDirectory: 'c:\\',
        files: icewindDaleInstallerFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        // The original launcher gives engine decompression 120000 ms.
        // Multi-million-block decompression cannot fit the 5000 blocks/s CPU.
        // Keep its deadline/timers intact; model a CPU with useful headroom.
        cliCpuBlocksPerSecond: 100000,
        spawnProcesses: true,
        windowlessGraceMs: 60000,
      },
      icewind_dale_demo: {
        exe: icewindDaleDemoRoot + 'program files/black isle/icewind dale demo/iddemo.exe',
        exeGuestPath: icewindDaleGuestDirectory + '\\iddemo.exe',
        workingDirectory: icewindDaleGuestDirectory,
        localFileManifest: icewindDaleDemoRoot + '.wine-assembly-browser.json',
        files: icewindDaleDemoFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        persistFiles: [
          icewindDaleGuestDirectory + '\\characters\\*.chr',
          icewindDaleGuestDirectory + '\\characters\\*.res',
          icewindDaleGuestDirectory + '\\save\\*',
          icewindDaleGuestDirectory + '\\mpsave\\*',
        ],
        windowlessGraceMs: 60000,
      },
      baldurs_gate_noninteractive_demo: {
        exe: baldursGateNoninteractiveRoot + 'Baldur.exe',
        files: baldursGateNoninteractiveFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        windowlessGraceMs: 60000,
      },
      baldurs_gate_interactive_demo: {
        touchControls: mouseStrategyTouch({ buttons: [{ vk: 0x20, label: 'Pause' }] }),
        exe: baldursGateInteractiveRoot + 'BGDemo.exe',
        files: baldursGateInteractiveFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        persistFiles: [
          'c:\\characters\\*.chr', 'c:\\characters\\*.res',
          'c:\\save\\*', 'c:\\mpsave\\*',
        ],
        windowlessGraceMs: 120000,
      },
      baldurs_gate_chapters_1_2_demo: {
        exe: baldursGateChaptersRoot + 'BGMain.exe',
        files: baldursGateChaptersFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        persistFiles: [
          'c:\\characters\\*.chr', 'c:\\characters\\*.res',
          'c:\\save\\*', 'c:\\mpsave\\*',
        ],
        windowlessGraceMs: 120000,
      },
      simcity_win3x: {
        exe: localDemoInstallerRoot + 'simcity-classic-win3x/installed/SCW.EXE',
        // Individual original nonmusic archive members only. Vendor RMTOOLS
        // remains a real NE DLL; no bundled Windows binaries are required.
        files: [
          'ASIADAT.MRL', 'CEGADAT.MRL', 'CITY/SIMWHERE.CTY', 'FEURDAT.MRL',
          'FUSADAT.MRL', 'GFXCOLOR/CEGADAT.PGW', 'MEDIDAT.MRL', 'MOONDAT.MRL',
          'README.TXT', 'SCENARIO/BERN.PSN', 'SCENARIO/BOSTON.PSN',
          'SCENARIO/DETROIT.PSN', 'SCENARIO/DULLSVIL.PSN', 'SCENARIO/HAMBURG.PSN',
          'SCENARIO/RIO.PSN', 'SCENARIO/SANFRAN.PSN', 'SCENARIO/TOKYO.PSN',
          'SCW.HLP', 'SCW.INI', 'SCWGUI.MRL', 'RMTOOLS.DLL',
          'SOUND/AIRFLYBY.TSF', 'SOUND/AIRLAND.TSF', 'SOUND/AIRTKOFF.TSF',
          'SOUND/COPTER.TSF', 'SOUND/EARTHQ.TSF', 'SOUND/EXPLODE.TSF',
          'SOUND/FIRE.TSF', 'SOUND/FLOOD.TSF', 'SOUND/MONSTER.TSF',
          'SOUND/PLOPDOZE.TSF', 'SOUND/PLOPERR.TSF', 'SOUND/PLOPFUND.TSF',
          'SOUND/PLOPOK.TSF', 'SOUND/PLOPZONE.TSF', 'SOUND/SHIP.TSF',
          'SOUND/SIREN.TSF', 'SOUND/TORNADO.TSF', 'SOUND/TRAFFIC.TSF',
          'SOUND/TRAIN.TSF', 'TEXT/MESSAGE.PTF', 'WESTDAT.MRL',
        ].map(name => ({
          url: localDemoInstallerRoot + 'simcity-classic-win3x/installed/' + name,
          vfsPath: 'C:\\' + name.replace(/\//g, '\\'),
        })),
        win16Modules: ['RMTOOLS'],
        requiredFiles: true,
        lazyFiles: false,
        startupIni: [
          { fileName: 'scw.ini', section: 'SimCity for Windows', key: 'Music', value: 'No' },
        ],
        persistFiles: ['c:\\*.cty', 'c:\\city\\*.cty', 'c:\\scw.ini'],
        persistStore: 'indexeddb',
      },
      civ2_win16: {
        exe: civ2Win16Root + 'cd/CIV2/CIV2.EXE',
        // The movies are IV41. The disc's Video for Windows 1.1 setup installs
        // Intel's 16-bit driver and names it in SYSTEM.INI [drivers]; the DLL
        // ships KWAJ-compressed, so vfw/ comes from the recipe in
        // docs/re-notes/civilization-2-mge.md. Without it MSVIDEO finds no
        // decompressor and the game skips its videos.
        files: [
          { url: civ2Win16Root + 'vfw/ir41.dll',
            vfsPath: 'c:\\windows\\system\\ir41.dll', optional: true },
        ],
        startupIni: [
          { fileName: 'system.ini', section: 'drivers', key: 'VIDC.IV41', value: 'ir41.dll' },
        ],
        localFileManifest: civ2Win16Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
        // The artwork packs are resource-only NE DLLs named by the game's
        // module database, so none of them appears in CIV2.EXE's import table.
        // Stage them alongside WinG for its runtime LoadLibrary calls.
        win16Modules: [
          'WING', 'CIV2ART', 'CV', 'INTRO', 'MK', 'PV', 'SS', 'TILES',
          'TIMERDLL', 'WONDER',
        ],
        cdAudio: {
          cue: civ2Win16Root +
            "Sid Meier's Civilization II (USA) (En,Fr,De).cue",
          drive: 'D',
          volumeLabel: 'CIV2',
        },
      },
      // Original retail payload, kept in the local candidate corpus.
      dungeons_of_dredmor_release: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: 'test/binaries/candidates/dungeons-of-dredmor-release/game/Dungeons of Dredmor.exe',
        dlls: ["test/binaries/candidates/dungeons-of-dredmor-release/game/SDL.dll","test/binaries/candidates/dungeons-of-dredmor-release/game/SDL_ttf.dll","test/binaries/candidates/dungeons-of-dredmor-release/game/libexpat.dll","test/binaries/candidates/dungeons-of-dredmor-release/game/steam_api.dll","test/binaries/candidates/dungeons-of-dredmor-release/game/OpenAL32.dll"],
        localFileManifest: 'test/binaries/candidates/dungeons-of-dredmor-release/.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
      },
      dungeons_of_dredmor: {
        exe: 'test/binaries/candidates/dungeons-of-dredmor/package/98811_8/Dungeons of Dredmor.exe',
        dlls: ["test/binaries/candidates/dungeons-of-dredmor/package/98811_8/jpeg.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libcurl.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libexpat.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libogg-0.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libpng13.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libvorbis-0.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/libvorbisfile-3.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/mikmod.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/msvcr80.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/SDL_image.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/SDL_mixer.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/SDL_ttf.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/SDL.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/steam_api.dll","test/binaries/candidates/dungeons-of-dredmor/package/98811_8/zlib1.dll"],
        localFileManifest: 'test/binaries/candidates/dungeons-of-dredmor/.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
      },
      // yancharkin's Spelunky Classic HD 1.1.7 (2021), the last 32-bit Windows
      // build: GameMaker:Studio 1.4 C++ runner on Direct3D 9 plus the
      // D3DX9_43.dll it ships beside the exe (Microsoft Jun2010 redist bytes);
      // data.win holds the game. docs/re-notes/spelunky-classic-hd.md.
      spelunky_classic_hd: {
        exe: spelunkyClassicHdRoot + 'SpelunkyClassicHD.exe',
        dlls: [spelunkyClassicHdRoot + 'D3DX9_43.dll'],
        // Same clamp as spelunky_classic: the runner asks for an 808x628
        // window (docs/re-notes/spelunky-classic-hd.md), larger than 640x480.
        minDesktop: { w: 1024, h: 768 },
        files: [],
        localFileManifest: spelunkyClassicHdRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // Braid demo 1.015 (2009): Direct3D 9 with .fx effects through the
      // d3dx9_39.dll its own DirectX_Redist carries. -windowed keeps it off the
      // mode switch; READ_ME.txt lists -NNfps, -no_post and -language.
      braid_demo: {
        exe: braidDemoRoot + 'braid.exe',
        args: '-windowed -language english',
        // The software Direct3D fallback cannot run Braid: its texture set is
        // ~196 MiB as 32-bit pixels against a 64 MiB budget, and even with
        // room it draws ~38 frames in 160 s
        // (scratch/runs/20261221-braid-software-d3d). Without WebGL (1 or 2;
        // the D3D9 executor takes either) the launch says so instead of
        // crashing on the title screen.
        requiresGpu: true,
        dlls: [braidDemoRoot + 'd3dx9_39.dll'],
        minDesktop: { w: 1024, h: 768 },
        files: [],
        localFileManifest: braidDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // Interpreter-bound benchmark candidates (archive.org copies, see
      // SOURCES.md): AGS 2.70 script VM and VB6 p-code.
      // docs/re-notes/{rude-awakening-ags,simcity-2001-vb}.md.
      rude_awakening_ags: {
        exe: rudeAwakeningRoot + 'RudeAwakening.exe',
        files: [],
        localFileManifest: rudeAwakeningRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
      },
      // The CAB's own MSVBVM60.DLL (6.0.84.95), whose ENGINE section is the
      // measured p-code interpreter; not the registry's newer copy.
      simcity_2001_vb: {
        exe: 'test/binaries/candidates/vb-simcity2001/installed/simcity2001.exe',
        dlls: ['test/binaries/candidates/vb-simcity2001/installed/MSVBVM60.DLL'],
        files: [],
      },
      // Daniel Remar's Metrojd, GM7 runner (Delphi, Direct3D 8) with the game
      // appended; sound effects are DirectMusic WAVE segments.
      // docs/re-notes/game-maker-benchmark-attempts.md.
      metrojd_gm7: {
        exe: 'test/binaries/candidates/metrojd/metrojd_gm7.exe',
        files: [],
      },
      // Delphi corpus for fold-bench arm D (test/binaries/SOURCES.md, "Delphi
      // corpus"): Game Maker 5.3A runners (Delphi 6-7 System unit, all five
      // arm D helpers match exactly). Local only. Each reaches its window and
      // loading screen, then the runner reports "Unexpected error occured
      // when running the game" -- an emulator bug not yet chased.
      castle_gm5: {
        localOnly: true,
        exe: 'test/binaries/candidates/gm-remar-castle/extracted/castle gm5.exe',
        files: ['fmod.dll', 'jbfmod.dll', 'castle.xm', 'castle2.xm']
          .map(name => 'test/binaries/candidates/gm-remar-castle/extracted/' + name),
        // The GM5 runner centres its fixed 486x507 frame on the screen, so a
        // 640x480 desktop puts its caption at y=-13 (window-fit sweep,
        // scratch/runs/20261214T2445Z-win-fit/gm).
        minDesktop: { w: 800, h: 600 },
      },
      // Music not mounted: with music/*.xm beside it the game stopped in its
      // story intro (Chrome Threads, 2027-01-01,
      // docs/re-notes/game-maker-benchmark-attempts.md).
      herocore_gm5: {
        localOnly: true,
        exe: 'test/binaries/candidates/gm-remar-herocore/extracted/herocore gm5.exe',
        files: ['fmod.dll', 'jbfmod.dll']
          .map(name => 'test/binaries/candidates/gm-remar-herocore/extracted/' + name),
      },
      hero_gm5: {
        localOnly: true,
        exe: 'test/binaries/candidates/gm-remar-hero/extracted/hero gm5.exe',
        files: ['Audiere.dll', 'XeAudiere.dll']
          .map(name => 'test/binaries/candidates/gm-remar-hero/extracted/' + name),
      },
      retrobattle_gm5: {
        localOnly: true,
        exe: 'test/binaries/candidates/gm-remar-retrobattle/extracted/retrobattle gm5.exe',
        files: [],
        // An 800x600 room: the GM5 runner centres an 806x627 frame on the
        // screen (only the position adapts), so smaller desktops crop it --
        // at 640x480 it landed at (-83,-73) and was then cut to 648x488
        // (window-fit sweep, scratch/runs/20261214T2445Z-win-fit/gm;
        // browser crop seen by gm-sweep, scratch/runs/20261214T2255Z-gm-sweep).
        minDesktop: { w: 1024, h: 768 },
      },
      // Seiklus 1.7 (clysm, freeware; GM 5 runner, same Delphi 6-7 RTL).
      seiklus: {
        touchControls: { dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x26, label: 'Jump', pos: 'br', width: 88, height: 88 },
            // S starts from the title and saves in play; 1 picks the save file.
            { vk: 0x53, label: 'Start / Save', pos: 'tr' },
            { vk: 0x31, label: 'File 1', pos: 'tr' },
            { vk: 0x20, label: 'Status', pos: 'tr' },
            { vk: 0x1B, label: 'Quit', pos: 'tl', hold: false },
          ] },
        exe: 'test/binaries/candidates/gm-seiklus/extracted/seiklus/seiklus.exe',
        files: infinityTreeFiles('test/binaries/candidates/gm-seiklus/extracted/seiklus/',
          `fmod.dll jbfmod.dll seiklus.dat seiklus.txt believei.xm driller.mod
           puzzlega.mod rainysum.mod sanxion.mod wingsofd.xm yoghurtf.xm`),
        persistFiles: ['c:\\seiklus?.sav', 'c:\\seiklus.dat'],
      },
      // GM corpus 2026-12-14: Locomalito (CC BY-NC-ND 4.0; L'Abbaye CC BY 4.0)
      // and Remar's Iji (freeware), provenance in test/binaries/SOURCES.md
      // "Game Maker corpus 2026-12-14". Local only. Delphi runners GM7/8.0/8.1
      // and GameMaker:Studio 1.x C++ runners (data.win beside the exe);
      // versions from tools/gm-version.js. Results:
      // docs/re-notes/game-maker-benchmark-attempts.md.
      eightbit_killer_gm7: {
        localOnly: true,
        exe: gmCorpusRoot + 'gm-locomalito-8bit-killer/extracted/8bit_killer.exe',
        files: infinityTreeFiles(gmCorpusRoot + 'gm-locomalito-8bit-killer/extracted/',
          `01_fighting_for_control 02_konamized 03_rocket_flight 04_drift 05_dementia
           06_the_hidden_answer 07_unknown_sector 08_our_revolution 09_turbo
           10_aerial_assault`.trim().split(/\s+/).map(n => 'music/' + n + '.wav').join(' ')),
      },
      // Popular Game Maker games, 2026-12-29: local only, provenance and terms
      // in test/binaries/SOURCES.md, results in the re-note above. Manifests
      // come from tools/gen-tree-manifest.js. All get bigMemory: the runners
      // load every resource up front, and at 512 MB Karoshi 2 reports "Failed
      // to load the game data" and Jumper Three has no room for its D3D ring.
      undertale_demo_gm8: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-undertale-demo/extracted/UndertaleDemo.exe',
        preExtractIcon: false, // no redistribution terms found
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-undertale-demo/extracted/.wine-assembly-browser.json',
      },
      untitled_story_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-thorson-an-untitled-story/extracted/AnUntitledStory/AnUntitledStory.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-thorson-an-untitled-story/extracted/AnUntitledStory/.wine-assembly-browser.json',
      },
      flail_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-thorson-flail/extracted/FLaiL/FLaiL.exe',
        // bgm.dll plays the Ogg music through BASS. The WAT BASS has no
        // compressed streams, so the game stopped on "Failed to create file
        // stream"; load the bass.dll it ships.
        dlls: [gmCorpusRoot + 'gm-thorson-flail/extracted/FLaiL/bass.dll'],
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-thorson-flail/extracted/FLaiL/.wine-assembly-browser.json',
      },
      jumper_gm: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-thorson-jumper/extracted/Jumper/jumper v1.1.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-thorson-jumper/extracted/Jumper/.wine-assembly-browser.json',
      },
      jumper_two_gm5: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-thorson-jumper-two/extracted/JumperTwo/Jumper Two.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-thorson-jumper-two/extracted/JumperTwo/.wine-assembly-browser.json',
      },
      jumper_three_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-thorson-jumper-three/extracted/JumperThree/jumperthree.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-thorson-jumper-three/extracted/JumperThree/.wine-assembly-browser.json',
      },
      karoshi_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-venbrux-karoshi/extracted/Karoshi1.1.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-venbrux-karoshi/extracted/.wine-assembly-browser.json',
      },
      karoshi2_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-venbrux-karoshi-2/extracted/Karoshi 2.0/Karoshi 2.0.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-venbrux-karoshi-2/extracted/Karoshi 2.0/.wine-assembly-browser.json',
      },
      karoshi_factory_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-venbrux-karoshi-factory/extracted/Karoshi Factory/Karoshi Factory.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-venbrux-karoshi-factory/extracted/Karoshi Factory/.wine-assembly-browser.json',
      },
      garden_gnome_carnage_gm7: {
        localOnly: true,
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-remar-garden-gnome-carnage/extracted/ggc.exe',
        files: [],
        localFileManifest: gmCorpusRoot + 'gm-remar-garden-gnome-carnage/extracted/.wine-assembly-browser.json',
      },
      hyper_princess_pitch: {
        bigMemory: true,
        // Its 648x508 window would lose the health bar on a phone-sized desktop.
        minDesktop: { w: 800, h: 600 },
        touchControls: { dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x58, label: 'Fire', pos: 'br', width: 80, height: 80 },
            { vk: 0x5A, label: 'Weapon', pos: 'br', width: 80, height: 80 },
            { vk: 0x0D, label: 'Enter', pos: 'tr' },
            { vk: 0x1B, label: 'Menu', pos: 'tl' },
          ] },
        exe: gmCorpusRoot + 'gm-remar-hyper-princess-pitch/extracted/pitch gm5.exe',
        files: infinityTreeFiles(gmCorpusRoot + 'gm-remar-hyper-princess-pitch/extracted/',
          `fmod.dll jbfmod.dll manual.txt music/boss.xm music/ending.xm music/finalboss.xm
           music/gameover.xm music/goddess.xm music/intro.xm music/level1.xm music/level2.xm
           music/level3.xm music/level4.xm music/level5.xm music/results.xm music/title.xm`),
      },
      princess_remedy: {
        bigMemory: true,
        touchControls: { dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x20, label: 'Action', pos: 'br', width: 88, height: 88 },
            { vk: 0x10, label: 'Run', pos: 'br', width: 72, height: 72 },
            { vk: 0x1B, label: 'Menu', pos: 'tl' },
          ] },
        exe: gmCorpusRoot + 'gm-remar-princess-remedy/extracted/remedy gm7.exe',
        files: infinityTreeFiles(gmCorpusRoot + 'gm-remar-princess-remedy/extracted/',
          `manual.txt music/boss1.mp3 music/boss2.mp3 music/song1.mp3 music/song2.mp3
           music/song3.mp3 music/song4.mp3 music/song5.mp3 music/song6.mp3 music/song7.mp3
           music/win.mp3`),
        // remedy1-3.sav and options.sav, written beside the exe.
        persistFiles: ['c:\\remedy?.sav', 'c:\\options.sav'],
      },
      iji_gm7: {
        localOnly: true,
        // At 512 MB the runner's 1 MB heap grow during loading fails ("sparse
        // arena: reserved range could not be committed") and it reports
        // "Failed to load the game data" (run 20261214-gm-hunt).
        bigMemory: true,
        exe: gmCorpusRoot + 'gm-remar-iji/extracted/iji.exe',
        files: infinityTreeFiles(gmCorpusRoot + 'gm-remar-iji/extracted/',
          `asha boss calm clear dark darkstroke doom ending gameover hero3d
           lightstroke mainmenu sad sec1 sec2 sec3 sec4 sec5 secintro
           tor`.trim().split(/\s+/).map(n => 'music/' + n + '.mp3').join(' ')),
      },
      viriax_gm8: {
        localOnly: true,
        exe: gmCorpusRoot + 'gm-locomalito-viriax/extracted/Viriax.exe',
        files: infinityTreeFiles(gmCorpusRoot + 'gm-locomalito-viriax/extracted/',
          'pxtone.dll pxwrap.dll ' +
          `00_the_viriax 01_heart 02_lungs 03_intestine 04_stomach 05_brain 06_NAS
           07_stage_clear 08_infection_fanfare`.trim().split(/\s+/)
            .map(n => 'music/' + n + '.ptcop').join(' ')),
      },
      efmb_gm81: {
        localOnly: true,
        exe: gmCorpusRoot + 'gm-locomalito-efmb/extracted/EFMB.exe',
        files: [],
      },
      hydorah: {
        touchControls: locomalitoTouchControls('Fire', 'Special'),
        exe: gmCorpusRoot + 'gm-locomalito-hydorah/extracted/Hydorah.exe',
        exeGuestPath: 'c:\\games\\Hydorah\\Hydorah.exe',
        workingDirectory: 'c:\\games\\Hydorah',
        persistFiles: ['c:\\games\\Hydorah\\*'],
        files: infinityTreeFiles(gmCorpusRoot + 'gm-locomalito-hydorah/extracted/',
          `back_into_black_gate battlefront battlefront_II battlefront_III
           battlefront_IV berserk black_gate black_gate_descent coronel
           cyclades_liberation dunarys dunarys_II evil_garden evil_god_hydorah
           evil_seed first_contact game_over hard_rain interlude into_the_rock
           klaverona klaverona_2 meroptian_menace meropticon meropticon_II
           meropticon_III meropticon_IV meropticon_V moa_urdz no_mercy
           one_great_victory orbital_tree outer_wall path_of_scylla prepare_to_die
           red_eden robot_chase rubinia select somet_nac space_creature storm_eye
           take_off the_explorer the_oracle title_screen under_attack untulia
           verminest`.trim().split(/\s+/).map(n => 'music/' + n + '.mp3').join(' ') + ' readme.txt')
          .map(f => ({ ...f, vfsPath: f.vfsPath.replace('c:\\', 'c:\\games\\Hydorah\\') })),
      },
      verminest_gm81: {
        localOnly: true,
        exe: gmCorpusRoot + 'gm-locomalito-they-came-from-verminest/extracted/Verminest.exe',
        files: [],
      },
      verminian_trap_gms1: gmStudioApp('gm-locomalito-verminian-trap',
        'Verminian Trap.exe', 'data.win', 'verminian_trap_1_1'),
      gaurodan: { ...gmStudioApp('gm-locomalito-gaurodan-2013',
        'Gaurodan.exe', 'data.win readme.txt', 'Gaurodan'),
        saveOnQuit: saveFromGameMenu,
        touchControls: locomalitoTouchControls('Ground', 'Air') },
      maldita_castilla: { ...gmStudioApp('gm-locomalito-maldita-castilla',
        'maldita_castilla_arcade_cabinet.exe', 'data.win readme.txt', 'maldita_castilla_arcade_cabinet'),
        saveOnQuit: saveFromGameMenu,
        touchControls: locomalitoTouchControls('Attack', 'Jump') },
      abbaye_des_morts_gms1: gmStudioApp('gm-locomalito-abbaye-des-morts',
        'Abbaye_des_morts.exe', 'data.win', 'Abbaye_des_morts'),
      curse_of_issyos: { ...gmStudioApp('gm-locomalito-the-curse-of-issyos',
        'Curse of Issyos.exe', 'data.win options.ini readme.txt', 'Curse_of_Issyos'),
        saveOnQuit: saveFromGameMenu,
        touchControls: locomalitoTouchControls('Attack', 'Jump') },
      pirates_2004: {
        d3d9Programmable: true,
        bigMemory: true,
        exe: 'test/binaries/candidates/pirates-2004/digital/app/Pirates!.exe',
        dlls: [
          'test/binaries/candidates/pirates-2004/digital/app/msvcr71.dll',
          'test/binaries/candidates/pirates-2004/digital/app/msvcp71.dll',
        ],
        files: [{
          url: 'test/binaries/candidates/pirates-2004/dx9/dxdiagn.dll',
          vfsPath: 'c:\\windows\\system\\dxdiagn.dll',
        }, {
          url: 'test/binaries/candidates/pirates-2004/local-config.ini',
          vfsPath: 'c:\\My Documents\\My Games\\c:\\Config.ini',
        }],
        startupRegistry: [{
          keyPath: 'HKCR\\CLSID\\{A65B8071-3BFE-4213-9A5B-491DA4461CA7}\\InprocServer32',
          valueName: '', type: 1, data: 'c:\\windows\\system\\dxdiagn.dll',
        }],
        // DirectX Version 4.09.00.0904 is the lib/storage.js default now.
        localFileManifest: 'test/binaries/candidates/pirates-2004/.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
      },
      // Original German retail CD, prepared without executing or patching the installer.
      // Its launcher reads LAUNCHER.CFG and starts the original DUNE2000.DAT child.
      dune2000_de: {
        exe: dune2000Root + 'installed/DUNE/DUNE2000.EXE',
        dlls: [dune2000Root + 'installed/DUNE/MSS32.DLL'],
        files: [],
        localFileManifest: dune2000Root + '.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
        cdAudio: { cue: dune2000Root + 'cd/Dune2000.cue', drive: 'D', volumeLabel: 'DUNE2000' },
      },
      // Morrowind GOTY retail. Nothing here is ours to publish: the tree under
      // morrowindRoot is written from the visitor's own ISO by
      // tools/prepare-morrowind.js and stays gitignored, and the deploy tool
      // refuses that directory outright. See docs/re-notes/morrowind.md.
      morrowind: {
        exe: morrowindRoot + 'installed/Morrowind.exe',
        dlls: [morrowindRoot + 'installed/binkw32.dll'],
        files: [],
        localFileManifest: morrowindRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
        fileConcurrency: 12,
        // At 512 MB the sparse arena runs out while DirectShow builds the
        // title-music graph and the game quits with "Music Error".
        bigMemory: true,
        // The CD check wants a DRIVE_CDROM holding AutoRunMorrowind.exe; the
        // cue's one data track only gives D: that type and label.
        cdAudio: {
          cue: morrowindRoot + 'cd/Morrowind.cue',
          drive: 'D',
          volumeLabel: 'MORROWIND',
        },
        // What Morrowind Launcher writes on first run: 640x480x32 through
        // the hardware D3D8 device. Without it the game has no mode to set.
        startupRegistry: [
          ['Screen Width', 4, 640], ['Screen Height', 4, 480],
          ['Screen Depth', 4, 32], ['Backbuffers', 4, 1],
          ['Multisamples', 4, 0], ['Fullscreen', 3, [1]],
          ['Pixelshader', 3, [0]], ['Stencil', 3, [1]], ['Mipmap', 3, [1]],
          ['Mipmap Skip Level', 4, 0], ['Hardware', 3, [1]],
          ['Multipass', 3, [0]], ['Vertex Processing', 4, 0],
          ['Swap Effect', 4, 1], ['Refresh Rate', 4, 0],
          ['Presentation Interval', 4, 0], ['Adapter', 4, 0],
          ['Gamma', 4, 1065353216],
        ].map(([valueName, type, data]) => ({
          keyPath: 'HKLM\\SOFTWARE\\Bethesda Softworks\\Morrowind',
          valueName, type, data,
        })),
        // Mouse-look. Keys are the defaults Morrowind.exe writes (no shipped key
        // list; decoded from the DIK table at file offset 0x739d): W/S/A/D, left
        // mouse attacks, Space activates, E jumps, F readies the weapon, right mouse
        // is menu mode (inventory), Esc the pause menu (re-notes).
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x45, label: 'Jump', pos: 'br' },
            { vk: 0x20, label: 'Use', pos: 'br' },
            { mouseButton: 0, label: 'Attack', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x46, label: 'Ready', pos: 'br', row: 2, hold: false },
            { mouseButton: 2, label: 'Menu', pos: 'br', row: 2 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      myth_tfl: {
        // installed/ is the "Small" install Setup.exe writes when run from the
        // mounted ISO (exe, DLLs, tags.gor, scrap.gor). artsound.gor and
        // cutscene.gor stay on the CD and are read lazily from D:\TAGS\.
        exe: mythRoot + 'installed/myth_tfl.exe',
        dlls: [
          mythRoot + 'installed/uber.dll',
          mythRoot + 'installed/mclient.dll',
          mythRoot + 'installed/smackw32.dll',
        ],
        localFileManifest: mythRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
        // One cooked data track: the ISO mounts lazily as DRIVE_CDROM D:
        // labelled MYTH_TFL, the CD the game checks for and streams from.
        cdAudio: {
          cue: mythRoot + 'sources/myth-tfl.cue',
          drive: 'D',
          volumeLabel: 'MYTH_TFL',
        },
      },
      civ2_mge: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: civ2MgeRoot + 'installed/civ2.exe',
        dlls: [civ2MgeRoot + 'installed/XDaemon.dll'],
        // Every movie on the disc is Indeo 4 (IV41), decoded by Intel's own
        // ir41_32.dll behind the installable-driver ICM path. The disc ships
        // it in "Win_95nt Indeo/IVI_95NT.EXE"; indeo/ is what that installer
        // leaves in C:\WINDOWS\SYSTEM (recipe: docs/re-notes/civilization-2-mge.md).
        // Optional, as on a machine that skipped the Indeo install: the game
        // runs, it just has no codec for its movies.
        files: [
          { url: civ2MgeRoot + 'indeo/ir41_32.dll',
            vfsPath: 'c:\\windows\\system\\ir41_32.dll', optional: true },
        ],
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Drivers32',
            valueName: 'vidc.iv41', type: 1, data: 'ir41_32.dll' },
        ],
        localFileManifest: civ2MgeRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        preExtractIcon: false,
        cdAudio: {
          cue: civ2MgeRoot +
            'Civilization II - Multiplayer Gold Edition (USA).cue',
          drive: 'D',
          volumeLabel: 'CIV2MGE',
        },
      },
      jazz2_demo: {
        exe: jazz2DemoRoot + 'jazz2.exe',
        // A 1k cooperative slice keeps the J2V decoder and title-to-level
        // transition responsive. Once the guest runs in a Worker it only adds
        // rendezvous overhead: measured Worker duty was 65.5% at 1k versus
        // 94.5% at 100k while page FPS stayed 60.
        runSlice: { cooperative: 1000, worker: 100000 },
        // Nagle-style pacing of small TCP sends on the virtual LAN (ms; see
        // $vsock_nagle_ms in src/09d-winsock.wat). The server sends its 36-byte
        // and 2-byte join records back to back, and a client that receives both
        // at once never answers; a real stack spaces them. 1/5 two-seat joins
        // on a loaded boat without it, 4/4 with it. Per app: a blanket hold
        // broke Little Fighter 2 and SimCity 2000 Network Edition.
        vlanNagleMs: 200,
        files: jazz2DemoFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        // Skip the long shareware logo video and request the shareware episode
        // directly. Network discovery is irrelevant for the local
        // single-player dropdown and delays startup substantially.
        args: 'Share1.j2l -nonetwork',
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x11, label: 'Fire', pos: 'br', row: 1 },
          ],
        },
      },
      // Acclaim's 1999 Direct3D R/C racer, PC Gamer cover-disc demo build. Its
      // InstallShield 5 cabinets are unpacked by unshield into the install
      // layout (test/candidate-corpus/manifest.json, id re-volt-demo).
      re_volt_demo: {
        exe: reVoltDemoRoot + 'revolt.exe',
        dlls: [reVoltDemoRoot + 'Mss32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 're-volt-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Up drives, arrows steer, keyboard via GetDeviceState (re-notes re-volt-demo.md).
        touchControls: drivingTouchControls(),
      },
      // Acclaim/Probe's 1998 Direct3D 5 six-degrees-of-freedom shooter. The
      // authentic installer payload is InstallShield 3 DATA.Z, unpacked by
      // tools/is3-extract.js (candidate forsaken-demo); it imports only
      // system DLLs. Local only: the demo states no redistribution terms.
      forsaken_demo: {
        exe: forsakenDemoRoot + 'ForsakenDemo.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'forsaken-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // The mouse rotates the bike. Keys are readme.txt's keychart: A forward, Z
        // backward, the arrows rotate (and walk the menus with Enter/Esc), CTRL
        // fires primary, SPACE secondary, ESC pauses into the menu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x5A, label: 'Back', pos: 'br' },
            { vk: 0x41, label: 'Thrust', pos: 'br' },
            { vk: 0x11, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x20, label: 'Missile', pos: 'br', row: 2 },
            { vk: 0x0D, label: 'Enter', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Psygnosis/ATD's 1999 Direct3D racer, demo CD laid out as installed
      // (candidate rollcage-demo). DIRECT3D\ROLLCAGE.EXE opens its data as
      // ..\IDXData\rollcage.img, so it must start in its own directory:
      // from C:\Rollcage the setup dialog lost its labels and mode list.
      rollcage_demo: {
        exe: rollcageDemoRoot + 'DIRECT3D/ROLLCAGE.EXE',
        dlls: [rollcageDemoRoot + 'DIRECT3D/QMIXER.DLL'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'rollcage-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\rollcage\\direct3d\\rollcage.exe',
        workingDirectory: 'c:\\rollcage\\direct3d',
        // The setup dialog relaunches ROLLCAGE.EXE /FRONTEND and exits (ATD
        // 'GFX chaining'); the menus and races run in that child.
        spawnProcesses: true,
        requiredFiles: true,
        fileConcurrency: 10,
        // DirectInput keyboard only, Up accelerates (re-notes rollcage-demo.md).
        touchControls: drivingTouchControls(),
      },
      // Activision's 1998 car-combat demo (candidate i76-arsenal-demo). Like
      // Battlezone, Install\Data already is the game. Nitro.exe takes the
      // mission on its command line (only t03 or p09; the Splash front end
      // passes it) and -d3d selects its ZDX5DRAW.DLL renderer; without a
      // renderer switch it runs the 8-bit software path, which has no
      // missions in this 3D-only demo (re-notes interstate76-arsenal-demo.md).
      i76_arsenal_demo: {
        exe: i76ArsenalDataRoot + 'Nitro.exe',
        args: '-d3d t03',
        // Imported or loaded by Nitro.exe from its own folder.
        dlls: ['smackw32.dll', 'strlkup.dll', 'anet2.dll', 'Nitshell.dll'].map(name => i76ArsenalDataRoot + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'i76-arsenal-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\data',
        exeGuestPath: 'c:\\data\\nitro.exe',
        requiredFiles: true,
        fileConcurrency: 10,
        // Data\INPUT.MAP: arrows throttle/steer, Space fires, Enter cycles
        // weapons, Z e-brake, Tab reverse, S starts the engine, M map.
        // Enter (weapon cycle) is the overlay's own; two extras keep the
        // right column off the game view on a phone (four spilled over it).
        touchControls: drivingTouchControls({ extras: [[0x20, 'Fire'], [0x5A, 'E-brake']] }),
      },
      // Melbourne House's 1998 Direct3D combat racer (candidate dethkarz-demo),
      // the three InstallShield 5 groups laid out as Setup installs them.
      // Setup writes Install Path, which the game uses to find
      // <drive>:\Data\Dethkarz.zip (unset: 'Failed to load GOB @:\Data...').
      // Renderers are found by FindFirstFile(".\Device Libraries\*.dll");
      // unshield names that directory Device_Libraries, so the candidate
      // copies it back under its real name.
      dethkarz_demo: {
        exe: dethkarzDemoRoot + 'Dethkarz.exe',
        dlls: [dethkarzDemoRoot + 'IFORCE2.DLL', dethkarzDemoRoot + 'Device Libraries/Vertigo Direct3D.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'dethkarz-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\dethkarz\\dethkarz.exe',
        workingDirectory: 'c:\\dethkarz',
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Melbourne House\\Dethkarz', valueName: 'Install Path', type: 1, data: 'C:\\Dethkarz' },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
        // Arrows drive (re-notes dethkarz-demo.md route); the readme fires with Shift.
        touchControls: drivingTouchControls({ extras: [[0x10, 'Fire']] }),
      },
      // Angel Studios' 1999 Direct3D city racer, Microsoft's trial build. The
      // MMDemo.exe self-extractor is a CAB that 7z unpacks into the install
      // layout: MIDTRIAL.EXE plus its 85 MB MIDTRIAL.AR data archive
      // (test/candidate-corpus/manifest.json, id midtown-madness-trial).
      midtown_madness_trial: {
        exe: midtownTrialRoot + 'MIDTRIAL.EXE',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'midtown-madness-trial/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // The default controller is the mouse: throttle left button, brakes right
        // button, steer with mouse X (re-notes midtown-madness-trial.md). A mouse
        // stick steers; C and Tab are its camera and map keys.
        touchControls: {
          screenAnchored: true,
          mouseJoystick: { pos: 'bl', maxSpeed: 900, responseExponent: 3 },
          buttons: [
            { mouseButton: 0, label: 'Gas', pos: 'br', width: 96, height: 96 },
            { mouseButton: 2, label: 'Brake', pos: 'br', width: 80, height: 80 },
            { vk: 0x43, label: 'Camera', pos: 'br', row: 1 },
            { vk: 0x09, label: 'Map', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
            { vk: 0x0D, label: 'Enter', pos: 'tl' },
          ],
        },
      },
      // SingleTrac's 1998 Direct3D squad shooter, Microsoft's trial build
      // (test/candidate-corpus/manifest.json, id outwars-trial: owtrial.exe is
      // a WinZip self-extractor 7z unpacks into installed/). QMIXER.DLL is
      // QSound's mixer and is loaded as the real DLL. Two startup boxes are
      // expected: no ADPCM ACM codec (audio mostly silent; OK) and the CD-audio
      // device (Cancel plays without music). Route in docs/re-notes/outwars-trial.md.
      outwars_trial: {
        exe: outwarsTrialRoot + 'owtrial.exe',
        dlls: [outwarsTrialRoot + 'QMIXER.DLL'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'outwars-trial/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // The mouse turns and aims. Keys are OUTWARS.HLP "Controls: Keyboard &
        // Mouse": Up/Down forward/reverse, Left/Right turn, left button (or Ctrl)
        // fires, Space is the rocket pack, Delete next weapon, Enter locks a
        // target, Esc the Options menu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x0D, label: 'Lock', pos: 'br', hold: false },
            { vk: 0x20, label: 'Jet', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x2E, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Impressions' 1999 city builder, the Caesar III engine's successor
      // (test/candidate-corpus/manifest.json, id pharaoh-demo: an early
      // InstallShield 5 data1.cab, version 0x01000004, unpacked by
      // tools/is5-extract.js so no host unshield is needed). Smacker and Miles
      // load as the real DLLs, as for caesar3_demo. Route to a growing village
      // (road, housing, immigrants) in docs/re-notes/pharaoh-demo.md.
      // Relic's 1999 3D space RTS, the downloadable demo (DLD_05.1). The
      // original Wise installer runs in the emulator (manifest id
      // homeworld-demo, tools/install-homeworld-demo.js). The game looks for
      // DL_Music.wxd in its working directory before asking for the CD, so the
      // tree is mounted at C:\\ with the exe there. Route and renderer notes in
      // docs/re-notes/homeworld-demo.md.
      // Planet Moon's 2001 Direct3D 7 action game, the Reaper demo. The
      // InstallShield 6 set is unpacked group by group (manifest id
      // giants-demo) into the installer's layout: the exe at the root, the
      // .gzp archives and GameObj.bin in Bin\\, sounds and music in Stream\\.
      // docs/re-notes/giants-demo.md.
      giants_demo: {
        exe: giantsDemoRoot + 'GiantsReaperDemo.exe',
        files: [],
        // The fetcher writes the browser manifest at the candidate root
        // (manifest browser.fileRoot "installed"), not inside installed/.
        localFileManifest: localDemoInstallerRoot + 'giants-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Freelook third-person shooter. Keys are ReaperDemoReadme.txt's
        // 'Default controls': WASD run, mouse look, left mouse attacks, right
        // mouse is turbo, Left Alt jumps, Space casts, Q cycles weapons, C is
        // the map.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x12, label: 'Jump', pos: 'br' },
            { vk: 0x20, label: 'Spell', pos: 'br' },
            { mouseButton: 0, label: 'Attack', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Turbo', pos: 'br', row: 2 },
            { vk: 0x51, label: 'Weapon', pos: 'br', row: 2 },
            { vk: 0x43, label: 'Map', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      homeworld_demo: {
        exe: homeworldDemoRoot + 'homeworld.exe',
        files: [],
        localFileManifest: homeworldDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Mouse RTS: tap selects/orders, long press is the right-click
        // context menu, two-finger pinch is the zoom wheel. No edge scrolling;
        // the camera orbits the selection. Direct: Homeworld's right button
        // warps the cursor (camera rotate), which made the bridge's recentring
        // heuristic turn the next finger drag into trackpad motion; a drag here
        // is the band-box select and has to start under the finger.
        mobileTouch: 'direct',
        touchControls: mouseStrategyTouch({ edge: false }),
      },
      // Original Krossfire demo; the supplied mission is mute_02.
      kknd2_demo: {
        exe: 'scratch/game-media/kknd2-demo-20261218/installed/Kknd2.exe',
        workingDirectory: 'c:\\',
        files: [],
        localFileManifest: 'scratch/game-media/kknd2-demo-20261218/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      kknd_xtreme_demo: {
        exe: kkndXtremeDemoRoot + 'installed/KKND.EXE',
        files: [],
        localFileManifest: kkndXtremeDemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: mouseStrategyTouch({ scroll: true }),
      },
      pharaoh_demo: {
        exe: pharaohDemoRoot + 'PharaohDemo.exe',
        dlls: [pharaohDemoRoot + 'SMACKW32.DLL', pharaohDemoRoot + 'mss32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'pharaoh-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 12,
        // Long press is Pharaoh's right click (inspect a tile); P pauses.
        touchControls: mouseStrategyTouch({ scroll: true,
          buttons: [{ vk: 0x50, char: 0x70, label: 'Pause' }] }),
      },
      // Terminal Reality's 1998 off-road racer, Microsoft's trial build. The
      // MtM2trial.EXE self-extractor unpacks with 7z into Monsterx.exe, its
      // .pod archives and the Tri* renderer DLLs; only Trid3d.dll is a static
      // import (test/candidate-corpus/manifest.json, id
      // monster-truck-madness2-trial).
      monster_truck_madness2_trial: {
        // The original software preview pays >=807910 blocks per paint;
        // at 5000 blocks/s its 200-ms UI timer is already long overdue.
        // Keep all work and deadlines, with capacity to paint in <200 ms.
        cliCpuBlocksPerSecond: 5000000,
        exe: mtm2TrialRoot + 'Monsterx.exe',
        dlls: [mtm2TrialRoot + 'Trid3d.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'monster-truck-madness2-trial/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Monsterx.ini [Keys]: accelerate Up, brake Down, Left/Right (re-notes
        // monster-truck-madness2-trial.md).
        touchControls: drivingTouchControls(),
      },
      // Raven's 1998 Quake II-engine action game, the US demo. Extracted
      // from its early InstallShield 5 cabs by tools/is5-extract.js. ref_gl,
      // gamex86, Player and Client Effects load at runtime from the tree.
      // - wallClock: quake2.dll 0x1002df50 is a time bomb -- time() must lie
      //   between 1998-05-21 and 1998-11-01, otherwise "Unauthorized access
      //   not permitted!" and exit as a game starts.
      // - args: the shipped config picks ref_soft and a 3Dfx MiniGL; this
      //   takes the OpenGL renderer through opengl32. vid_xpos/vid_ypos
      //   default to 3/22 and Quake II MoveWindow()s even its fullscreen
      //   popup there, which put the GL frame 22 px down the screen.
      // Terminal Reality's 1996 Fury3 sequel, Microsoft's trial. The tree is
      // laid out as its IExpress HELLINST.INF installs it: the exe at the
      // root and the PODs, INI and DirectPlay DLLs in a System\ subfolder,
      // which is where it reads .\system\hellbndx.ini and its PODs from;
      // without them it asks for the CD (test/candidate-corpus/manifest.json,
      // id hellbender-trial).
      // Xatrix's 1999 Quake II-engine shooter, the OpenGL demo. ref_gl and
      // main/gamex86.dll load at runtime from the tree.
      // - args pick ref_gl through opengl32 (it ships for a 3Dfx MiniGL).
      // - cl_timeout/timeout: the client and server talk over the loopback
      //   and the first level's load is CPU-heavy; under emulation it ran
      //   past Quake II's 120 s timeouts ("Server connection timed out")
      //   and the game fell back to the menu. Raising them lets it finish.
      // Raven's 1997 Quake-engine game, the demo's OpenGL build glh2.exe.
      // The fetcher copies it beside data1\ WITHOUT the opengl32.dll that
      // ships with it in GLRoot\ (a 3Dfx Voodoo MiniGL), so opengl32 is
      // ours. The software h2.exe needs SciTech WinDirect/PM Pro
      // (wdir32/pmpro32: "Unable to link to KERNEL32.DLL!") and is not
      // the registered route. It opens with an OK box about GLHexen, and
      // the first level's model meshing is slow under emulation.
      // Raven's 2000 Quake II-engine shooter, the demo (candidate
      // soldier-of-fortune-demo): the InstallShield 5 data1.cab unpacked by
      // tools/is5-extract.js is a ready install. Local only: Activision's
      // licence forbids copying and reverse engineering (runtime traces only).
      // args as for sin_demo/kingpin_demo: ref_gl through opengl32 and the
      // Quake II loopback timeouts raised for slow level loads.
      sof_demo: {
        exe: sofDemoRoot + 'SoF.exe',
        args: '+set vid_ref gl +set gl_driver opengl32 +set cl_timeout 100000 +set timeout 100000',
        // Modern first-launch keys over base\pak0.pak default_keys.cfg, in
        // the user directory SoF searches first and writes on quit.
        files: [{ url: 'lib/sof-modern-controls.ini', vfsPath: 'c:\\user\\config.cfg' }],
        persistFiles: ['c:\\user\\config.cfg'],
        localFileManifest: localDemoInstallerRoot + 'soldier-of-fortune-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Quake II engine mouse-look. Keys are lib/sof-modern-controls.ini
        // over default_keys.cfg: WASD (arrows +forward/+back, left/right
        // TURN, so the pad strafes with , and .), MOUSE1 +attack, MOUSE2
        // +altattack, SPACE +moveup, CTRL/c +movedown, e +use, r reload,
        // wheel and o weapnext.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0xBC, right: 0xBE } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Use', pos: 'br', row: 2 },
            { vk: 0x4F, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Ritual's 1998 Quake II-engine shooter, the demo (OS Rev 0.93). Its
      // data\ folder is a ready install; ref_gl and base\gamex86.dll load at
      // runtime. args: ref_gl through opengl32 (base\default.cfg picks
      // ref_soft and a 3Dfx MiniGL), and the Quake II loopback timeouts
      // raised as for kingpin_demo, since level loads are slow here.
      sin_demo: {
        exe: sinDemoRoot + 'sin.exe',
        args: '+set vid_ref gl +set gl_driver opengl32 +set cl_timeout 100000 +set timeout 100000',
        // Modern first-launch keys over base\default.cfg. SiN keeps config.cfg
        // per player name (base\players\<name>\, default name Blade; traced
        // with --trace-fs) and rewrites it on quit.
        files: [{ url: 'lib/sin-modern-controls.ini', vfsPath: 'c:\\base\\players\\blade\\config.cfg' }],
        persistFiles: ['c:\\base\\players\\*\\config.cfg'],
        localFileManifest: localDemoInstallerRoot + 'sin-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Quake II engine mouse-look. Keys are lib/sin-modern-controls.ini
        // over base\default.cfg: WASD (arrows +forward/+back, the left/right
        // arrows TURN, so the pad strafes with , and .), MOUSE1 +attack,
        // SPACE/MOUSE2 +moveup, CTRL/c +movedown, e/u +use, wheel and /
        // weapons, ESCAPE togglemenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0xBC, right: 0xBE } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Use', pos: 'br', row: 2 },
            { vk: 0xBF, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Original id executables, one unmodified Quake 1.06 shareware PAK.
      // The generated manifest retains the original companion files/notices.
      // GLQNOTES explicitly selects system OpenGL on non-3dfx machines.
      winquake_shareware: {
        exe: 'binaries/shareware/quake1-original/quake/WINQUAKE.EXE',
        exeGuestPath: 'c:\\quake\\WINQUAKE.EXE',
        workingDirectory: 'c:\\quake',
        localFileManifest: 'binaries/shareware/quake1-original/.wine-assembly-browser.json',
        requiredFiles: true,
        relativeMouse: true,
      },
      glquake_shareware: {
        exe: 'binaries/shareware/quake1-original/quake/GLQUAKE.EXE',
        exeGuestPath: 'c:\\quake\\GLQUAKE.EXE',
        workingDirectory: 'c:\\quake',
        localFileManifest: 'binaries/shareware/quake1-original/.wine-assembly-browser.json',
        requiredFiles: true,
        relativeMouse: true,
      },
      hexen2_demo: {
        exe: hexen2DemoRoot + 'glh2.exe',
        // Modern first-launch controls, as for Quake II/III: WASD, mouse
        // look, SPACE jump, C/CTRL crouch, E use item, Q next item, R/F next/
        // previous weapon (impulse 10/12, CycleWeapon*Command in progs.dat),
        // always run. The demo's own default.cfg (arrows, , . strafe, /
        // jump, mouse look only while ; is held) still runs first.
        files: [
          { url: 'lib/hexen2-modern-controls.ini', vfsPath: 'c:\\data1\\config.cfg' },
          { url: 'lib/hexen2-autoexec.ini', vfsPath: 'c:\\data1\\autoexec.cfg' },
        ],
        localFileManifest: localDemoInstallerRoot + 'hexen-2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        // Restore the player's rewritten config over the bundled defaults.
        persistFiles: ['c:\\data1\\config.cfg'],
        // glh2.exe shows its "GLHexen is a special, accelerated version..."
        // MessageBox only while HKLM\Software\Hexen2 Flag is absent, and writes
        // it as it does (runtime trace, 2026-11-13). Present, the game goes
        // straight to its menu.
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Hexen2', valueName: 'Flag', type: 3, data: [1, 0, 0, 0] },
        ],
        fileConcurrency: 10,
        // Quake's GetCursorPos/SetCursorPos mouse loop needs browser-relative
        // motion, declared up front like quake2_demo/quake3_demo.
        relativeMouse: true,
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Use', pos: 'br', row: 2, hold: false },
            { vk: 0x51, label: 'Item', pos: 'br', row: 2, hold: false },
            { vk: 0x52, label: 'Weapon', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Preserve a subdirectory: the unchanged demo fails resource lookup at C:\.
      system_shock2_demo: {
        exe: localDemoInstallerRoot + 'system-shock2-demo/installed/shock/shock2.exe',
        // user.bnd, the bind file the game prefers and rewrites, is the
        // shipped SHOCK.BND with modern keys: A/D strafe (were turn), S back,
        // C/Ctrl crouch, E use (frob), Q/X lean, Z query; W walk, LMB fire,
        // RMB frob, R reload, Space jump, 1-0 weapons, Tab/I mouse mode kept.
        files: [{ url: 'lib/ss2-modern-controls.ini', vfsPath: 'c:\\shock\\user.bnd' }],
        persistFiles: ['c:\\shock\\user.bnd'],
        localFileManifest: localDemoInstallerRoot + 'system-shock2-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\shock\\shock2.exe',
        workingDirectory: 'c:\\shock',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      turok2_demo: {
        exe: localDemoInstallerRoot + 'turok2-demo/game/Turok2Demo.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'turok2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      nox_demo: {
        exe: localDemoInstallerRoot + 'nox-demo/game/nox.exe',
        dlls: [localDemoInstallerRoot + 'nox-demo/game/mss32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'nox-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      barrage_105: {
        // Preserve the original windowed passive route and all bundled data.
        exe: localDemoInstallerRoot + 'barrage-105/game/BARRAGE/barrage.exe',
        exeGuestPath: 'C:\\BARRAGE\\barrage.exe',
        workingDirectory: 'C:\\BARRAGE',
        args: '-w',
        dlls: [
          ...['SDL.dll', 'SDL_mixer.dll', 'iconv.dll', 'libFLAC-8.dll', 'libgcc_s_sjlj-1.dll',
            'libintl-8.dll', 'libmikmod-3.dll', 'libogg-0.dll', 'libvorbis-0.dll',
            'libvorbisfile-3.dll', 'libwinpthread-1.dll']
            .map(name => localDemoInstallerRoot + 'barrage-105/game/BARRAGE/' + name),
          'binaries/dlls/msvcrt.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'barrage-105/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      ltris_128: {
        // Preserve the original windowed passive route and all bundled data.
        exe: localDemoInstallerRoot + 'ltris-128/game/LTRIS/ltris.exe',
        exeGuestPath: 'C:\\LTRIS\\ltris.exe',
        workingDirectory: 'C:\\LTRIS',
        args: '-w',
        dlls: [
          ...['SDL.dll', 'SDL_mixer.dll', 'iconv.dll', 'libFLAC-8.dll', 'libgcc_s_sjlj-1.dll',
            'libintl-8.dll', 'libmikmod-3.dll', 'libogg-0.dll', 'libvorbis-0.dll',
            'libvorbisfile-3.dll', 'libwinpthread-1.dll']
            .map(name => localDemoInstallerRoot + 'ltris-128/game/LTRIS/' + name),
          'binaries/dlls/msvcrt.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'ltris-128/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      lmarbles_108: {
        // Preserve the original passive route; distinct from Microsoft Marbles.
        exe: localDemoInstallerRoot + 'lmarbles-108/game/LMARBLES/lmarbles.exe',
        exeGuestPath: 'C:\\LMARBLES\\lmarbles.exe',
        workingDirectory: 'C:\\LMARBLES',
        args: '',
        dlls: [
          ...['SDL.dll', 'SDL_mixer.dll', 'iconv.dll', 'libFLAC-8.dll', 'libgcc_s_sjlj-1.dll',
            'libintl-8.dll', 'libmikmod-3.dll', 'libogg-0.dll', 'libvorbis-0.dll',
            'libvorbisfile-3.dll', 'libwinpthread-1.dll']
            .map(name => localDemoInstallerRoot + 'lmarbles-108/game/LMARBLES/' + name),
          'binaries/dlls/msvcrt.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'lmarbles-108/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      lbreakout2_251: {
        // Preserve the reviewed original direct route, including its cwd.
        exe: localDemoInstallerRoot + 'lbreakout2-251/game/LBREAKOUT/lbreakout2.exe',
        exeGuestPath: 'C:\\LBREAKOUT\\lbreakout2.exe',
        workingDirectory: 'C:\\LBREAKOUT',
        args: '',
        dlls: [
          ...['SDL.dll', 'SDL_mixer.dll', 'SDL_net.dll', 'libpng.dll', 'zlib.dll']
            .map(name => localDemoInstallerRoot + 'lbreakout2-251/game/LBREAKOUT/' + name),
          'binaries/dlls/msvcrt.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'lbreakout2-251/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      outlaws_demo: {
        // Exact original C:\OUTDEMO route; reviewed startup menu only.
        exe: localDemoInstallerRoot + 'outlaws-demo/game/OUTDEMO/oldemo.exe',
        exeGuestPath: 'C:\\OUTDEMO\\oldemo.exe',
        workingDirectory: 'C:\\OUTDEMO',
        args: '',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'outlaws-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      tuxracer_original_061a: {
        // Verified original Win32 payload. Computed Tcl closure remains UNKNOWN;
        // registration/staging is not gameplay or full-media closure acceptance.
        localOnly: true,
        exe: localDemoInstallerRoot + 'tuxracer-original-061a/game/tuxracer-win32-0.61a/tuxracer.exe',
        exeGuestPath: 'C:\\tuxracer-win32-0.61a\\tuxracer.exe',
        workingDirectory: 'C:\\tuxracer-win32-0.61a',
        dlls: ['TCL83.DLL', 'SDL_mixer.dll', 'SDL.dll'].map(name =>
          localDemoInstallerRoot + 'tuxracer-original-061a/game/tuxracer-win32-0.61a/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'tuxracer-original-061a/.wine-assembly-browser.json',
        localManifestIntegrity: {
          inventory: 'test/candidate-corpus/tuxracer-original-files.json',
          sha256: '2c2d29a9dc7e5f9bc9e972b408fd83dbb17e8ca48a6aed09ffd375830284d8d8',
        },
        requiredFiles: true,
        fileConcurrency: 1,
      },
      airstrike_pre6a: {
        // Original pre6a; accepted historical movement/fire is a separate route.
        exe: localDemoInstallerRoot + 'airstrike-pre6a/game/airstrike-pre6a.exe',
        exeGuestPath: 'C:\\airstrike-pre6a.exe',
        workingDirectory: 'C:\\',
        args: '',
        dlls: ['SDL.dll', 'SDL_image.dll', 'SDL_mixer.dll', 'jpeg.dll', 'libpng1.dll', 'msvcr70.dll', 'msvcrt.dll', 'zlib.dll']
          .map(name => localDemoInstallerRoot + 'airstrike-pre6a/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'airstrike-pre6a/.wine-assembly-browser.json',
        localManifestIntegrity: {
          inventory: 'test/candidate-corpus/airstrike-pre6a-files.json',
          sha256: 'e7e62dd423c604effd0f747ea3f3c63ff445ee698b0755b52312b077ea481d75',
        },
        requiredFiles: true,
        fileConcurrency: 8,
      },
      penguin_command_1611: {
        // Original closure; historical scheduled-input evidence used no audio.
        localOnly: true,
        exe: localDemoInstallerRoot + 'penguin-command-1611/game/penguin-command.exe',
        exeGuestPath: 'C:\\penguin-command.exe',
        workingDirectory: 'C:\\',
        args: '--windowed --nosound',
        dlls: ['msvcrt.dll', 'SDL.dll', 'zlib1.dll', 'libpng12-0.dll',
          'jpeg.dll', 'SDL_image.dll', 'SDL_mixer.dll']
          .map(name => localDemoInstallerRoot + 'penguin-command-1611/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'penguin-command-1611/.wine-assembly-browser.json',
        localManifestIntegrity: {
          inventory: 'test/candidate-corpus/penguin-command-files.json',
          sha256: '3394568859546307e4e79e1246f0411232be0458cb4bf016ed62460a0534ec87',
        },
        requiredFiles: true,
        fileConcurrency: 8,
      },
      supertux_013: {
        // Original Windows release; scoped CLI level movement reviewed.
        // Explicit seeds are required: auto-discovery omits SDL_mixer/image.
        exe: localDemoInstallerRoot + 'supertux-013/game/supertux.exe',
        exeGuestPath: 'c:\\supertux.exe',
        workingDirectory: 'c:\\',
        args: '--sdl --datadir data',
        dlls: [
          ...['SDL.dll', 'SDL_image.dll', 'SDL_mixer.dll', 'jpeg.dll', 'libpng1.dll', 'zlib.dll']
            .map(name => localDemoInstallerRoot + 'supertux-013/game/' + name),
          'binaries/dlls/msvcrt.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'supertux-013/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      // Original demo: Landgen.exe must run and return its generated terrain.
      worms_armageddon_demo: {
        exe: localDemoInstallerRoot + 'worms-armageddon-demo/game/WaDemo.exe',
        dlls: ['DXMfc.dll', 'DirectSound.dll', 'DirectX2D.dll', 'MFC42.DLL', 'MSVCRT.DLL']
          .map(name => localDemoInstallerRoot + 'worms-armageddon-demo/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'worms-armageddon-demo/.wine-assembly-browser.json',
        spawnProcesses: true,
        requiredFiles: true,
        fileConcurrency: 8,
      },
      // Original InstallShield demo payload; local-only candidate neverwinter-nights-demo.
      nwn_demo: {
        exe: localDemoInstallerRoot + 'neverwinter-nights-demo/game/nwmain.exe',
        dlls: [localDemoInstallerRoot + 'neverwinter-nights-demo/game/Mss32.dll', localDemoInstallerRoot + 'neverwinter-nights-demo/game/binkw32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'neverwinter-nights-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
        windowlessGraceMs: 120000,
        // Original audio refill: 131520 paid blocks supply 64.58 ms of PCM.
        // Keep playback, timers and every block charged at a usable CPU rate.
        cliCpuBlocksPerSecond: 5000000,
      },
      // Original Wise demo payload; local-only candidate thps2-demo.
      thps2_demo: {
        exe: localDemoInstallerRoot + 'thps2-demo/game/thawk2.exe',
        dlls: [localDemoInstallerRoot + 'thps2-demo/game/binkw32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'thps2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 8,
      },
      // Accolade/Ronin's 1999 Direct3D mech shooter, demo (candidate
      // slave-zero-demo). Its InstallShield 5 group DEFAULT is the game; the
      // shipped SZoptions.ini names its zips as C:\Slave Zero\Data\*.zip, so it
      // is installed at exactly that path. INSTSUPP\szHardware.ini (renderer
      // d3d.dll, 640x480x16) is what Setup copies beside it. The level keeps
      // ~15000 surfaces live (c758a6742: 16384 DX slots, heap textures).
      slave_zero_demo: {
        exe: slaveZeroDemoRoot + 'SlaveZero.exe',
        // The real CRT, as the CLI resolves it from binaries/dlls: the game
        // leans on msvcrt calls (_strdate, ...) the built-in CRT lacks.
        dlls: ['binaries/dlls/msvcrt.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'slave-zero-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\slave zero\\slavezero.exe',
        workingDirectory: 'c:\\slave zero',
        requiredFiles: true,
        fileConcurrency: 10,
        // SZoptions.ini [Controls]: WASD move, mouse looks, MOUSE1/MOUSE2 fire
        // the two weapons, E jumps, C switches weapon, F stomps.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 4,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x45, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { mouseButton: 2, label: 'Fire 2', pos: 'br', row: 2 },
            { vk: 0x43, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
            { vk: 0x0D, label: 'Enter', pos: 'tl', hold: false },
          ],
        },
      },
      // Monolith's 1998 LithTech 1.0 Direct3D shooter, PC Gamer demo (candidate
      // shogo-demo). ShogoDem.exe is only a launcher: Play Demo asks for a detail
      // level once, then runs CLIENT.EXE with exactly these arguments. Started
      // directly the client reaches its main menu; through the launcher's spawned
      // child it stayed on the D3D splash, so the registration runs the client.
      // It LoadLibrary's d3d.ren, cshell.dll and the sound DLLs from its own
      // directory, so it must start there.
      shogo_demo: {
        exe: shogoDemoRoot + 'Client.exe',
        args: '-windowtitle "Shogo Demo" -rez shogodem.rez ++globaldetail 1 ++Sound16Bit 1',
        // autoexec.cfg, which Client.exe reads at startup and rewrites on
        // exit, is the shipped file with modern keys: W/S/A/D (arrows kept),
        // Ctrl/C Duck, right mouse Jump (Shogo has no alt fire, use or
        // reload), wheel prev/next weapon, TractorBeam moved S -> G, and the
        // shipped 7/8 weapon lines' missing quotes fixed. Mouse look is on.
        files: [{ url: 'lib/shogo-modern-controls.ini', vfsPath: 'c:\\shogodemo\\autoexec.cfg' }],
        persistFiles: ['c:\\shogodemo\\autoexec.cfg'],
        // DirectInput mouse-look: capture the pointer as for blood2_demo.
        relativeMouse: true,
        localFileManifest: localDemoInstallerRoot + 'shogo-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\shogodemo\\client.exe',
        workingDirectory: 'c:\\shogodemo',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Original UK v1.1 multiplayer demo, with three offline skirmishes.
      // Extracted original media; see docs/re-notes/stronghold-crusader-demo.md.
      stronghold_crusader_demo: {
        exe: localDemoInstallerRoot + 'stronghold-crusader-demo/installed/App_Executables/Stronghold Crusader multiplayer demo.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'stronghold-crusader-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\strongholdcrusaderdemo\\Stronghold Crusader multiplayer demo.exe',
        workingDirectory: 'c:\\strongholdcrusaderdemo',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // BioWare's 2000 OpenGL third-person shooter, demo (candidate mdk2-demo).
      // MDK2.exe is only the hardware launcher: Play writes save\config.lua
      // and spawns mdk2Main.exe, which stops with "Missing file" when that
      // file is absent. The candidate installs the bytes the launcher writes
      // with its defaults (640x480x16, Default OpenGL Driver), and the game
      // runs directly, as shogo_demo does.
      mdk2_demo: {
        exe: mdk2DemoRoot + 'mdk2Main.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'mdk2-demo/.wine-assembly-browser.json',
        exeGuestPath: 'c:\\mdk2demo\\mdk2main.exe',
        workingDirectory: 'c:\\mdk2demo',
        requiredFiles: true,
        fileConcurrency: 10,
        // Omen engine keyboard is DirectInput (polled every frame) and the
        // mouse is DirectInput relative motion. The tutorial's own prompts
        // name the defaults: arrow keys move/strafe ("directional keys"),
        // the mouse looks, MOUSE1 fires; Space toggles Kurt's sniper mode.
        // Jump is Mouse B2 (right button) in the game's own Options ->
        // Controls -> Customize table (shoot/combine is Mouse B1).
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 3,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x25, right: 0x27 } },
          buttons: [
            { mouseButton: 2, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x20, label: 'Sniper', pos: 'br', row: 2, hold: false },
            { vk: 0x0D, label: 'Enter', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      kingpin_demo: {
        exe: kingpinDemoRoot + 'kingpin.exe',
        args: '+set vid_ref gl +set gl_driver opengl32 +set cl_timeout 100000 +set timeout 100000',
        // Modern first-launch keys over main\Pak0.pak default.cfg; the game
        // rewrites main\config.cfg on quit.
        files: [{ url: 'lib/kingpin-modern-controls.ini', vfsPath: 'c:\\main\\config.cfg' }],
        persistFiles: ['c:\\main\\config.cfg'],
        localFileManifest: localDemoInstallerRoot + 'kingpin-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Quake II engine mouse-look. Keys are lib/kingpin-modern-controls.ini
        // over default.cfg: WASD (U_ARROW/D_ARROW +forward/+back, L/R_ARROW
        // TURN, so the pad strafes with , and .), MOUSE1 +attack, SPACE/MOUSE2
        // +moveup, CTRL/c +movedown, e/f +activate, r reload, wheel and /
        // weapons, ESC togglemenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0xBC, right: 0xBE } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Use', pos: 'br', row: 2 },
            { vk: 0xBF, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Rage Software's 1999 Direct3D shooter (aka Millennium Soldier:
      // Expendable), demo (candidate expendable-demo). Expendable.exe is a
      // launcher: Setup lists DirectDraw drivers and saves the choice under
      // HKLM\Software\Rage\Expendable\Options, then Play CreateProcess()es
      // Go.exe and exits. The registry runs Go.exe directly with the values
      // Setup writes by default ("Primary" driver, 640x480x16). Local only:
      // the bundled manual's EULA forbids copying.
      expendable_demo: {
        // Gameplay reads DirectInput: held arrows walk, Ctrl fires; Enter and Esc
        // drive the menus (docs/re-notes/expendable-demo.md).
        // Layout written by launch-ux (claude:1863), checked on a phone by w4.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x11, label: 'Fire', pos: 'br', width: 96, height: 96 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
            { vk: 0x0D, label: 'Enter', pos: 'tl', hold: false },
          ],
        },
        exe: expendableDemoRoot + 'go.exe',
        dlls: [expendableDemoRoot + 'mss32.dll', expendableDemoRoot + 'BINKW32.DLL'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'expendable-demo/.wine-assembly-browser.json',
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'Driver', type: 1, data: 'Primary' },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'DriverNum', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'ResolutionX', type: 4, data: 640 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'ResolutionY', type: 4, data: 480 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'Colour Depth', type: 4, data: 16 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'TextureCompression', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'UseDirectShow', type: 4, data: 1 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'UseVsync', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'UseTripleBuffer', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'UseAntiAlias', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'UseStencil', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'DisableSound', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'MaxStream', type: 4, data: 0 },
          { keyPath: 'HKLM\\Software\\Rage\\Expendable\\Options', valueName: 'Sound', type: 4, data: 0 },
        ],
        requiredFiles: true,
        fileConcurrency: 10,
      },
      // Ubisoft's 1999 3D platformer, PC demo (candidate rayman2-demo): a
      // ready-to-run tree whose renderer comes from C:\WINDOWS\UbiSoft\Ubi.ini
      // (GLI_DllFile -> dll\<name>vr.dll; with no ini it loads dll\vr.dll and
      // stops on "Graphics Dll not found, run install"). The candidate writes
      // the ini for GliDX6 (Direct3D HAL, 640x480x16). Readme controls: arrows
      // move relative to the camera, A jumps (and skips text), Space fires,
      // Ctrl strafes and recentres the camera, Shift walks, keypad 0 looks.
      // Local only: no redistribution grant (docs/re-notes/rayman2-demo.md).
      rayman2_demo: {
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Fire', pos: 'br' },
            { vk: 0x41, label: 'Jump', pos: 'br' },
            { vk: 0x11, label: 'Strafe', pos: 'br', row: 1 },
            { vk: 0x10, label: 'Walk', pos: 'br', row: 1 },
            { vk: 0x60, label: 'Look', pos: 'tl' },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'rayman2-demo/installed/rayman2/Rayman2Demo.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'rayman2-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\rayman2',
        exeGuestPath: 'c:\\rayman2\\Rayman2Demo.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      fifa98_demo: {
        // Ordinary-action capture (20261018) reviewed arrows and S at kickoff /
        // keeper restart; the auto-pointerlock-fixed-reserve run reviewed Esc.
        // This minimal layout has not yet been exercised on a touch device.
        touchControls: {
          dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x53, label: 'Pass/Restart', pos: 'br', width: 120 },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'fifa98-demo/installed/fifa98/FIFARTWC.EXE',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'fifa98-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\fifa98',
        exeGuestPath: 'c:\\fifa98\\FIFARTWC.EXE',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      requiem_demo: {
        // Keys are Readme.txt's default keymap: arrows forward/back and rotate,
        // S/F sidestep, Space jump, C crouch, Left Ctrl fire, Tab talk/activate,
        // W next weapon, F1 journal, Esc menu. Menus take ordinary clicks.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x11, label: 'Fire', pos: 'br', width: 120, height: 76 },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x46, label: 'Step R', pos: 'br', row: 1 },
            { vk: 0x53, label: 'Step L', pos: 'br', row: 1 },
            { vk: 0x09, label: 'Use', pos: 'br', row: 2, hold: false },
            { vk: 0x43, label: 'Crouch', pos: 'br', row: 2 },
            { vk: 0x57, label: 'Weapon', pos: 'tl', hold: false },
            { vk: 0x70, label: 'Journal', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'requiem-demo/installed/requiem/ReqDemo_D3D.exe',
        // Requiem (1999) reads the DirectX key's Version and strstr's it for
        // "4.07"/"4.7" down to "4.03"/"4.3" (ReqDemo_D3D.exe 0x464692); any
        // later release, including the default 4.09.00.0904, matches none and it
        // reports "Sorry, DirectX 6 or later is required." Give it the newest
        // version string it knows, DirectX 7's.
        startupRegistry: [{
          keyPath: 'HKLM\\SOFTWARE\\Microsoft\\DirectX',
          valueName: 'Version', type: 1, data: '4.07.00.0700',
        }],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'requiem-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\requiem',
        exeGuestPath: 'c:\\requiem\\ReqDemo_D3D.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      evolva_demo: {
        // Menus and steering read the DirectInput mouse: the game draws its own
        // cursor from relative motion, so capture it (Pointer Lock on the
        // desktop, the trackpad on a phone, where a tap clicks a menu button).
        // Keys are the demo's Options > Configure Controls defaults: W/S
        // forwards/backwards, A/D strafe, mouse turns, left button Fire, right
        // button Jump, Left Ctrl Walk, Left Shift Beam Up, 1-0 weapons.
        relativeMouse: true,
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { mouseButton: 0, label: 'Fire', pos: 'br', width: 152, height: 76 },
            { mouseButton: 2, label: 'Jump', pos: 'br', row: 1 },
            { vk: 0x11, label: 'Walk', pos: 'br', row: 1 },
            { vk: 0x10, label: 'Beam Up', pos: 'br', row: 2, hold: false },
            { vk: 0x31, label: '1', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'evolva-demo/installed/evolva/Evolva.exe',
        dlls: [localDemoInstallerRoot + 'evolva-demo/installed/evolva/4xm_sdk.dll'],
        // The installed demo's HKLM key. Evolva.exe reads one search path per
        // asset class (TextureDir, SoundDir, ...) and hands it to SearchPathA;
        // without them every lookup searches bare C:\evolva, no asset loads and
        // the game draws white quads. setup.ins writes InstallDir, ResourceDir,
        // SaveDir, DNADir and ScreenShotDir; the per-class folders are the ones
        // the Resources group installs.
        startupRegistry: [
          ['InstallDir', 'c:\\evolva'],
          ['ResourceDir', 'c:\\evolva'],
          ['SaveDir', 'c:\\evolva\\SaveGames'],
          ['DNADir', 'c:\\evolva\\SaveGames'],
          ['ScreenShotDir', 'c:\\evolva\\ScreenShots'],
          ['TextureDir', 'c:\\evolva\\Textures'],
          ['SoundDir', 'c:\\evolva\\Sounds'],
          ['MusicDir', 'c:\\evolva\\Music'],
          ['LevelDir', 'c:\\evolva\\Level'],
          ['DMLevelDir', 'c:\\evolva\\DMLevels'],
          ['AnimationDir', 'c:\\evolva\\Animations'],
          ['InformDir', 'c:\\evolva\\Informs'],
          ['SceneDir', 'c:\\evolva\\Scenes'],
          ['BackdropDir', 'c:\\evolva\\Backdrop'],
          ['FMVDir', 'c:\\evolva'],
        ].map(([valueName, data]) => ({
          keyPath: 'HKLM\\Software\\Computer Artworks\\Evolva Demo\\1.0',
          valueName, type: 1, data,
        })),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'evolva-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\evolva',
        exeGuestPath: 'c:\\evolva\\Evolva.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      battlezone_demo: {
        // Keys are the demo's data\Input.map: Q/S throttle, keypad 4/6 steer (the
        // grey arrows move the camera, not the tank), A/D strafe, keypad 0 fires
        // the current weapon (the map's "Insert"; "GreyInsert" resets zoom), as the
        // left mouse does, E jumps, Space gives the reticle command, 1-5 open the
        // command menus. Menus are mouse-driven, so a tap clicks.
        touchControls: {
          dpad: { pos: 'bl', ways: 8, vks: { up: 0x51, down: 0x53, left: 0x64, right: 0x66 } },
          buttons: [
            { vk: 0x60, label: 'Fire', pos: 'br', width: 120, height: 76 },
            { vk: 0x45, label: 'Jump', pos: 'br' },
            { vk: 0x44, label: 'Strafe R', pos: 'br', row: 1 },
            { vk: 0x41, label: 'Strafe L', pos: 'br', row: 1 },
            { vk: 0x20, label: 'Command', pos: 'br', row: 2, hold: false },
            { vk: 0x57, label: 'Turbo', pos: 'br', row: 2 },
            { vk: 0x31, label: '1', pos: 'tl', hold: false },
            { vk: 0x35, label: '5', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'battlezone-demo/rar/Bzone/Install/data/bl_rel.exe',
        // Imported by bl_rel.exe from its own folder: string lookup and Activision's
        // network layer.
        dlls: [
          localDemoInstallerRoot + 'battlezone-demo/rar/Bzone/Install/data/STRLKUP.DLL',
          localDemoInstallerRoot + 'battlezone-demo/rar/Bzone/Install/data/ANET2.DLL',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'battlezone-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\data',
        exeGuestPath: 'c:\\data\\bl_rel.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      dark_reign2_demo: {
        // Miles refills 32.65ms of PCM in ~5756 blocks. At 5000 blocks/s
        // the DMA outruns every refill and startup stays on a blank frame.
        cliCpuBlocksPerSecond: 500000,
        // The game's own cursor consumes relative DI motion. Left selects/orders;
        // right cancels selection. CLI mission/selection/movement verified;
        // browser and touch still require their own validation.
        relativeMouse: true,
        exe: localDemoInstallerRoot + 'dark-reign2-demo/extracted/Files/dr2.exe',
        dlls: ['binkw32.dll', 'mss32.dll']
          .map(name => localDemoInstallerRoot + 'dark-reign2-demo/extracted/Files/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'dark-reign2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          trackpadTapHoldMs: 100,
          buttons: [
            { mouseButton: 0, label: 'Select / Order', pos: 'br', width: 140, height: 76 },
            { mouseButton: 2, label: 'Cancel', pos: 'br' },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      oni_demo: {
        // Community demo repack, using its original Win98 executable/data layout.
        // Load Game > Syndicate Warehouse has verified CLI movement; the
        // separate training turn-animation gate and browser/touch remain open.
        relativeMouse: true,
        exe: localDemoInstallerRoot + 'oni-demo/game/Oni.exe',
        dlls: [localDemoInstallerRoot + 'oni-demo/game/binkw32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'oni-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8, vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { mouseButton: 0, label: 'Action', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      rage_of_mages_demo: {
        // GameStar demo: CLI and registered Chromium direct-touch selection/
        // movement verified. Assets remain a private compatibility fixture.
        relativeMouse: false,
        mobileTouch: 'direct',
        exe: localDemoInstallerRoot + 'rage-of-mages-demo/game/rom.exe',
        dlls: [localDemoInstallerRoot + 'rage-of-mages-demo/game/smackw32.dll'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'rage-of-mages-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: mouseStrategyTouch({ edge: false }),
      },
      nocturne_demo: {
        // Original Chapter 6 demo; local compatibility fixture only.
        exe: localDemoInstallerRoot + 'nocturne-demo/game/nocturne.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'nocturne-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 4 },
          buttons: [
            { vk: 0x20, label: 'Fire / use', pos: 'br' },
            { vk: 0x44, label: 'Draw weapon', pos: 'br', hold: false },
            { vk: 0x47, label: 'Jump', pos: 'br' },
            { vk: 0x20, char: 0x20, label: 'Continue', pos: 'tr' },
            { vk: 0x0D, label: 'Confirm', pos: 'tr' },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      avp2_demo: {
        // Original launcher creates its own command file and launches lithtech.exe.
        // Local corpus route only; current-main launch/gameplay remain unvalidated.
        exe: localDemoInstallerRoot + 'avp2-demo/game/AVP2.exe',
        exeGuestPath: 'C:\\\\AVP2.exe',
        workingDirectory: 'C:\\\\',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'avp2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      sanity_demo: {
        // Original launcher-selected client; local fixture only. Requires FMUL PC24 fix.
        exe: localDemoInstallerRoot + 'sanity-demo/game/LITHTECH/client.dll',
        exeGuestPath: 'C:\\LITHTECH\\client.dll',
        workingDirectory: 'C:\\LITHTECH',
        args: "-windowtitle Sanity -rez ..\\sanity.rez -rez ..\\sounds.rez -rez ..\\talents.rez -rez ..\\custom -rez ..\\sanityl.rez ++globaldetail 1 ++Lightmap 1 ++GroupOffset0 1",
        files: [],
        localFileManifest: localDemoInstallerRoot + 'sanity-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: mouseStrategyTouch({ edge: false, buttons: [
          { mouseButton: 2, label: 'Move', pos: 'br' },
          { mouseButton: 0, label: 'Action', pos: 'br' },
          { vk: 0x0D, label: 'Confirm', hold: false },
        ] }),
      },
      thief2_demo: {
        // Original demo plus installer path/language configuration; local only.
        exe: localDemoInstallerRoot + 'thief2-demo/game/thf2demo.exe',
        // user.bnd, read after the default DARK.BND and rewritten by the game,
        // is the shipped file with modern keys: A/D strafe (were turn), S
        // back, C/F/Ctrl crouch, E use item, Q/Z lean left, X lean right; W
        // run, LMB weapon, RMB use item, Space jump, Shift creep unchanged.
        files: [{ url: 'lib/thief2-modern-controls.ini', vfsPath: 'c:\\user.bnd' }],
        persistFiles: ['c:\\user.bnd'],
        localFileManifest: localDemoInstallerRoot + 'thief2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { mouseButton: 0, label: 'Attack', pos: 'br', row: 1 },
            { mouseButton: 2, label: 'Use item', pos: 'br', row: 1 },
            { vk: 0x20, label: 'Jump / block', pos: 'br' },
            { vk: 0x46, label: 'Crouch', pos: 'br', hold: false },
            { vk: 0x4F, label: 'Goals', pos: 'tr', hold: false },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      nolf_demo: {
        // Verified original Mega Mix 1.002 ZIP Game tree and original launcher.
        // Shipped licence permits single-computer use; keep media/captures local.
        localOnly: true,
        exe: localDemoInstallerRoot + 'nolf-demo/original/Game/NOLFDEMO.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'nolf-demo/original/Game/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      maxpayne_demo: {
        // Catalog v1.05 full demo; original EXE resource reports 1.0.4.0.
        // Shipped licence permits local use; no public distribution.
        localOnly: true,
        exe: localDemoInstallerRoot + 'max-payne-demo/extracted/Program_Executable_Files/MaxPayneDemo.exe',
        dlls: ['e2mfc.dll', 'grphmfc.dll', 'MFC42.DLL', 'MSVCIRT.DLL',
          'MSVCP60.DLL', 'MSVCRT.DLL', 'rlmfc.dll', 'sndmfc.dll'].map(name =>
          localDemoInstallerRoot + 'max-payne-demo/extracted/Program_Executable_Files/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'max-payne-demo/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      sacrifice_demo: {
        // Original 2000 demo, extracted Program_Executable_Files only.
        // Shipped licence: local compatibility testing; no public distribution.
        localOnly: true,
        exe: localDemoInstallerRoot + 'sacrifice-demo/game/Sacrifice.exe',
        dlls: ['3d_d3d.dll', 'game3d.dll', 'libmmd.dll', 'Mss32.dll',
          'share.dll', 'SMACKW32.DLL', 'sound.dll'].map(name =>
          localDemoInstallerRoot + 'sacrifice-demo/game/' + name).concat([
          localDemoInstallerRoot + 'worms-armageddon-demo/game/MSVCRT.DLL',
        ]),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'sacrifice-demo/.wine-assembly-browser.json',
        requiredFiles: true,
      },
      messiah_demo: {
        // Original readme: +! avoids the menu reset failure; -i skips logos.
        // Local fixture only. Keyboard/touch gameplay reviewed; MCI audio issue open.
        exe: localDemoInstallerRoot + 'messiah-demo/game/MessiahD3D.exe',
        args: '-i +!',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'messiah-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x11, label: 'Jump / flap', pos: 'br' },
            { vk: 0x20, label: 'Combat / shoot', pos: 'br' },
            { vk: 0x08, label: 'Depossess', pos: 'br', hold: false },
            { vk: 0x0D, label: 'Confirm', pos: 'br' },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      urban_chaos_demo: {
        // Original demo with reconstructed installer configuration; CLI
        // movement verified. Browser and touch validation remain pending.
        exe: localDemoInstallerRoot + 'urban-chaos-demo/game/Fallen.exe',
        dlls: ['binkw32.dll', 'mss32.dll']
          .map(name => localDemoInstallerRoot + 'urban-chaos-demo/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'urban-chaos-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Jump', pos: 'br', hold: false },
            { vk: 0x0D, label: 'Enter / vehicle', pos: 'br', hold: false },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      outcast_demo: {
        // Launcher selects OC2.EXE game. Local demo assets only; browser
        // and touch qualification are recorded in the investigation notes.
        relativeMouse: true,
        exe: localDemoInstallerRoot + 'outcast-demo/game/OC2.EXE',
        args: 'game',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'outcast-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { mouseButton: 0, label: 'Use / fire', pos: 'br' },
            { mouseButton: 2, label: 'Aim', pos: 'br' },
            { vk: 0x31, label: 'Weapon', pos: 'br', hold: false },
            { vk: 0x09, label: 'Map', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      rage_of_mages2_demo: {
        // GameStar demo: CLI and Chromium direct-touch selection/movement
        // verified. Assets remain a private compatibility fixture.
        relativeMouse: false,
        mobileTouch: 'direct',
        exe: localDemoInstallerRoot + 'rage-of-mages2-demo/game/ROM2.EXE',
        dlls: ['SMACKW32.DLL', 'SCENARIO.DLL']
          .map(name => localDemoInstallerRoot + 'rage-of-mages2-demo/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'rage-of-mages2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: mouseStrategyTouch({ edge: false }),
      },
      recoil_demo: {
        // Menus and aiming consume DirectInput relative mouse motion.
        relativeMouse: true,
        exe: localDemoInstallerRoot + 'recoil-demo/game/RecoilDemo.exe',
        dlls: ['mfc42.dll', 'MSVCRT.DLL', 'MSVCP50.DLL', 'MSVCIRT.DLL']
          .map(name => localDemoInstallerRoot + 'recoil-demo/game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'recoil-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Included manual: arrows drive/turn, mouse aims and fires. Mobile
        // input remains unverified until an actual touch gameplay replay.
        touchControls: {
          trackpadTapHoldMs: 100,
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { mouseButton: 0, label: 'Fire', pos: 'br', width: 120, height: 76 },
            { mouseButton: 2, label: 'Alt fire', pos: 'br' },
            { vk: 0x4D, label: 'Map', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Menu', pos: 'tl', hold: false },
          ],
        },
      },
      incoming_demo: {
        // Keys are the demo's own Game Options > Controller > Keyboard chart:
        // Space fire primary, L Shift fire secondary, arrows steer/aim, Q/A
        // forward/reverse, Z/X rotate. Menus are arrows + Enter.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Fire', pos: 'br', width: 120, height: 76 },
            { vk: 0x10, label: 'Missile', pos: 'br' },
            { vk: 0x51, label: 'Fwd', pos: 'br', row: 1 },
            { vk: 0x41, label: 'Back', pos: 'br', row: 1 },
            { vk: 0x58, label: 'Rot R', pos: 'br', row: 2 },
            { vk: 0x5A, label: 'Rot L', pos: 'br', row: 2 },
            { vk: 0x0D, label: 'Enter', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'incoming-demo/installed/incoming/incoming.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'incoming-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\incoming',
        exeGuestPath: 'c:\\incoming\\incoming.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      tachyon_demo: {
        // The 100ms PCM mixer costs ~72000 blocks; 20ms menu updates also
        // catch up before drawing. Supply CPU capacity for both (re-notes).
        cliCpuBlocksPerSecond: 5000000,
        // Keys are the demo's readme keychart: arrows pitch/yaw, Space fires the
        // current weapon, Tab afterburners, Backspace full throttle, 0 zero
        // throttle, comma/period roll, 1/2 change weapons. The base menus are
        // mouse-driven, so a tap clicks.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Fire', pos: 'br', width: 120, height: 76 },
            { vk: 0x09, label: 'Burn', pos: 'br' },
            { vk: 0x08, label: 'Full', pos: 'br', row: 1, hold: false },
            { vk: 0x30, label: 'Stop', pos: 'br', row: 1, hold: false },
            { vk: 0xBE, label: 'Roll R', pos: 'br', row: 2 },
            { vk: 0xBC, label: 'Roll L', pos: 'br', row: 2 },
            { vk: 0x31, label: 'Wpn 1', pos: 'tl', hold: false },
            { vk: 0x32, label: 'Wpn 2', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'tachyon-demo/installed/tachyon/Tachyon.exe',
        // Direct3D, as the front end's Video Setup would write it: the shipped
        // Tachyon.cfg selects the software renderer (USE_HARDWARE=0);
        // HW_TYPE 0 loads hw_d3d.dll, 1 the Glide hw_3dfx.dll. RES 0 keeps
        // 640x480: with the shipped RES=1 the D3D path switches to 800x600
        // while its menu still draws 640x480, and clicks miss (re-notes).
        files: [{
          url: localDemoInstallerRoot + 'tachyon-demo/installed/tachyon/Tachyon.cfg',
          vfsPath: 'c:\\tachyon\\Tachyon.cfg',
          iniSet: { VIDEO: { USE_HARDWARE: '1', HW_TYPE: '0', RES: '0' } },
        }],
        localFileManifest: localDemoInstallerRoot + 'tachyon-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\tachyon',
        exeGuestPath: 'c:\\tachyon\\Tachyon.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      trespasser_demo: {
        // Keys are the game's own Options > Controls defaults: S walks, W runs,
        // X backs up, A/D sidestep, Q jumps, Z crouches; the mouse turns Anne
        // and moves her hand (left button), right button grabs/drops, Space
        // uses/fires, E stows. The canvas is the look pad; the menus take taps.
        mobileTouch: 'trackpad',
        touchControls: {
          dpad: { pos: 'bl', ways: 8, vks: { up: 0x53, down: 0x58, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x20, label: 'Use', pos: 'br', width: 96, height: 96 },
            { mouseButton: 2, label: 'Grab', pos: 'br' },
            { mouseButton: 0, label: 'Hand', pos: 'br', row: 1 },
            { vk: 0x51, label: 'Jump', pos: 'br', row: 1 },
            { vk: 0x57, label: 'Run', pos: 'br', row: 2 },
            { vk: 0x5A, label: 'Crouch', pos: 'br', row: 2 },
            { vk: 0x45, label: 'Stow', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: localDemoInstallerRoot + 'trespasser-demo/installed/demo/trespass.exe',
        dlls: [localDemoInstallerRoot + 'trespasser-demo/installed/demo/SMACKW32.DLL'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'trespasser-demo/.wine-assembly-browser.json',
        workingDirectory: 'c:\\demo',
        // Its memory manager reserves pools and commits pages from its access
        // violation handler on first touch, as Windows raises an AV on a
        // reserved page. Without the fault the level's object list (reserved
        // at 0x0e350000, never committed) read as zeros and the loop over it
        // called through NULL at batch 4238.
        reservedPageFaults: true,
        exeGuestPath: 'c:\\demo\\trespass.exe',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      hellbender_trial: {
        exe: hellbenderTrialRoot + 'HELLBNDX.EXE',
        dlls: [hellbenderTrialRoot + 'SMACKW32.DLL'],
        files: [],
        localFileManifest: localDemoInstallerRoot + 'hellbender-trial/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        // Keyboard flight. Keys are the help file's "Keyboard Controls" chart
        // (HELLBNDX.HLP image bm59; System\HELLBNDX.INI scan codes agree): arrows
        // turn and pitch -- Up dives, so the pad's up sends Down to climb -- Space
        // fires, F turbo (held), X/Z throttle up/down, = next weapon, Esc ends the
        // game. The mouse is only the menus' cursor, so a tap clicks.
        mobileTouch: 'trackpad',
        touchControls: {
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x28, down: 0x26, left: 0x25, right: 0x27 } },
          buttons: [
            { vk: 0x5A, label: 'Slower', pos: 'br' },
            { vk: 0x58, label: 'Faster', pos: 'br' },
            { vk: 0x20, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x46, label: 'Turbo', pos: 'br', row: 2 },
            { vk: 0xBB, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      heretic2_demo: {
        exe: heretic2DemoRoot + 'Heretic2.exe',
        dlls: [heretic2DemoRoot + 'quake2.dll', heretic2DemoRoot + 'H2Common.dll'],
        args: '+set vid_ref gl +set gl_driver opengl32 +set vid_xpos 0 +set vid_ypos 0',
        wallClock: '1998-09-01T12:00:00Z',
        // Modern first-launch controls, as for Quake II and Hexen II: WASD,
        // mouse look (freelook), SPACE jump (+moveup), C/CTRL crouch
        // (+movedown), E action, Mouse2/F cast the defensive spell (+defend),
        // Q next defensive spell, R/wheel weapon, always run. quake2.dll execs
        // Base\default.cfg (arrows, , . strafe, a jump, Space action) first,
        // so the keys not rebound there keep their 1998 meaning.
        files: [
          { url: 'lib/heretic2-modern-controls.ini', vfsPath: 'c:\\Base\\config.cfg' },
        ],
        localFileManifest: localDemoInstallerRoot + 'heretic-2-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        // The game writes its config to C:\user\config.cfg (traced: quit
        // rewrites it) and searches user\ before base\, so a restored saved
        // copy wins over the bundled defaults above.
        persistFiles: ['c:\\user\\config.cfg'],
        fileConcurrency: 10,
        // Third-person Quake II engine; the mouse turns Corvus.
        relativeMouse: true,
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x45, label: 'Action', pos: 'br', row: 2 },
            { vk: 0x46, label: 'Spell', pos: 'br', row: 2 },
            { vk: 0x52, label: 'Weapon', pos: 'tl', hold: false },
            { vk: 0x51, label: 'Defence', pos: 'tl', hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      // Digital Anvil's 2000 Direct3D 7 space-combat trial (Microsoft). The
      // sldemo.exe self-extractor is a CAB that 7z unpacks into the install
      // layout (candidate starlancer-demo). lancer.exe is packed: its stub
      // inflates the code section and resolves its own imports by name, and
      // exits silently if any of them is missing (MessageBoxExA was). The
      // unpack needs a large block budget headless (--batch-size=2000000).
      // Local only, as Midtown: the Microsoft trial EULA allows only
      // non-commercial verbatim redistribution with the EULA.
      starlancer_demo: {
        exe: starlancerDemoRoot + 'lancer.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot + 'starlancer-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      simgolf_demo: {
        touchControls: mouseStrategyTouch({}),
        exe: simgolfDemoRoot + 'golf.exe',
        dlls: [
          simgolfDemoRoot + 'Terrain.dll',
          simgolfDemoRoot + 'jgl.dll',
          simgolfDemoRoot + 'sound.dll',
          simgolfDemoRoot + 'Mss32.dll',
          simgolfDemoRoot + 'binkw32.dll',
        ],
        files: [],
        localFileManifest: localDemoInstallerRoot +
          'simgolf-demo-installer/.wine-assembly-browser.json',
        requiredFiles: true,
        fileConcurrency: 10,
        keepAspect: true,
      },
      // SimCity 2000's own setup is the only source of the HKCU\Software\Maxis
      // key the game refuses to start without ("Sim City 2000 has not been
      // properly registered with the system"), and of the Paths subkey it finds
      // every asset through. Both live in the manifest's `registry` block, which
      // each host imports at launch; tools/gen-simcity2000-manifest.js writes it.
      simcity2000_demo: {
        touchControls: mouseStrategyTouch({ edge: false }),
        desktopColorDepth: 8, // Real indexed desktop: palette cycling needs retained pixel indices.
        // Fresh DEMOCITY startup pays ~10.74M blocks before its first map.
        // At 5000 blocks/s the shipped 25-minute demo timer expires first.
        // Retain every charged block and deadline with enough CPU capacity.
        cliCpuBlocksPerSecond: 100000,
        exe: simcity2000DemoRoot + 'simdemo.exe',
        files: [],
        localFileManifest: localDemoInstallerRoot +
          'simcity-2000-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        // Shows more of the city at a bigger size rather than stretching it,
        // so the frame takes the whole phone; the city window fills it.
        mdiCrop: true,
      },
      // The client. Join Game -> Internet -> the server's room address logs in
      // to a 2KSERVER.EXE over Winsock (TCP 2586). Its own Start New Game
      // instead spawns a local server over pipes and named semaphores, which
      // is not emulated yet. tools/gen-simcity2000-net-manifest.js
      simcity2000_net: {
        touchControls: mouseStrategyTouch({ edge: false }),
        exe: simcity2000NetRoot + 'installed/2KCLIENT.EXE',
        files: [],
        localFileManifest: simcity2000NetRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        mdiCrop: true,
        lan: {
          exe: '2KCLIENT.EXE',
          label: 'SimCity 2000 Network Edition',
          onDemand: true,
          room: 'auto',
          hint: 'pick Join Game, Internet, and log in to {host}.',
        },
      },
      // The server, File > Start New Game. It shares the client's room and is
      // serving while it listens on 2586, which only the socket table can say.
      simcity2000_net_server: {
        exe: simcity2000NetRoot + 'installed/2KSERVER.EXE',
        files: [],
        localFileManifest: simcity2000NetRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        lan: {
          exe: '2KCLIENT.EXE',
          label: 'SimCity 2000 Network Edition',
          onDemand: true,
          room: 'auto',
          hostProbe: { protocol: 'serving', listen: 2586 },
        },
      },
      black_white_2_demo: {
        exe: 'test/binaries/win98-games-a-d/Black and White 2-DX9-D3D/installed/BW2Demo.exe',
        dlls: ['d3dx9_25.dll', 'binkw32.dll', 'dbghelp.dll'].map(name =>
          'test/binaries/win98-games-a-d/Black and White 2-DX9-D3D/installed/' + name),
        files: [],
        localFileManifest: 'test/binaries/win98-games-a-d/Black and White 2-DX9-D3D/installed/.wine-assembly-browser.json',
        requiredFiles: true,
        keepAspect: true,
        // The game maintains a DirectInput software cursor. Pointer lock
        // keeps relative motion available beyond the browser canvas edges.
        relativeMouse: true,
        // Local experimental profile; backend selection stays user-controlled.
        // This is not a claim of complete gameplay compatibility.
        d3d9Programmable: true,
        // Its land load commits the whole 316MB sparse backing pool and asks
        // for far more; measured, not guessed (docs/re-notes/black-white-2.md
        // has the samples). At the land pick 792MB of backing is live and the
        // loader then asks for one 430MB range, so this app is why host.js
        // tries 2GB first. It is the only entry in the registry that asks for
        // anything but the 512MB every other app gets.
        bigMemory: true,
      },
      alice_demo: {
        // Original November 2000 demo; unchanged local media, not retail.
        exe: 'binaries/candidates/alice-demo/alice.exe',
        localFileManifest: 'binaries/candidates/alice-demo/.wine-assembly-browser.json',
        requiredFiles: true,
        relativeMouse: true,
      },
      quake3_demo: {
        // OpenGL only (opengl32 through LoadLibrary). Gameplay on both GL arms:
        // --headless-gl and --gl-renderer=software.
        exe: quake3DemoRoot + 'quake3.exe',
        runSlice: { cooperative: 10000 },
        files: [
          { url: 'lib/quake3-modern-controls.ini', vfsPath: 'c:\\demoq3\\q3config.cfg' },
          { url: 'lib/quake3-demo-source.txt', vfsPath: 'c:\\source.txt' },
        ],
        localFileManifest: quake3DemoRoot + '.wine-assembly-browser.json',
        requiredFiles: true,
        persistFiles: ['c:\\demoq3\\q3config.cfg'],
        quakeConfigDefaults: { path: 'c:\\demoq3\\q3config.cfg', command: 'seta',
          serverKey: 'sv_hostname', serverName: 'berrry', defaultPlayer: 'UnnamedPlayer' },
        relativeMouse: true,
        lan: {
          exe: 'quake3.exe', label: 'Quake III Arena', local: false,
          onDemand: true, room: 'auto',
          openOnProbe: true,
          hostProbe: {
            port: 27960,
            query: '\xff\xff\xff\xffgetinfo berrry',
            response: '^\\xff\\xff\\xff\\xffinfoResponse\\n',
            discoveryQuery: '^\\xff\\xff\\xff\\xffgetinfo\\b',
            label: '\\x5chostname\\x5c([^\\x5c]+)',
          },
          join: {
            launchArgs: '+connect {host}',
            // Original v1.11 Con_ToggleConsole_f (0x406640) toggles bit 0
            // of cls.keyCatchers. Read it so an already-open console stays
            // open instead of toggling back into the game.
            inGame: async ({ why, host, peek, type, sleep }) => {
              // 5 is the pre-launch card (+connect already handles it).
              // 1 is Q3 opening its socket after an offline launch.
              if (why !== 0 && why !== 1) return false;
              // The socket and window exist before renderer/UI startup ends.
              // Wait for the menu/console catcher before sending that first
              // key; input during renderer initialization is discarded.
              if (why === 1) {
                for (let i = 0; i < 1200 && peek(0x6dc1a4) === 0; i++) await sleep(100);
                if (!peek(0x6dc1a4)) return false;
              }
              const catchers = peek(0x6dc1a4);
              if (catchers === null) return false;
              if (!(catchers & 1)) {
                await type('`');
                for (let i = 0; i < 20 && !(peek(0x6dc1a4) & 1); i++) await sleep(100);
              }
              if (!(peek(0x6dc1a4) & 1)) return false;
              await type(`net_restart; connect ${host}\n`, { characters: true });
              return true;
            },
            hint: 'choose Multiplayer → Specify and connect to {host}',
          },
          hint: 'Choose Multiplayer → Create to host. Other players can join from the desktop server card.',
        },
        // Mouse-look. First-launch controls use WASD for movement, MOUSE1 +attack, SPACE
        // +moveup, c +movedown, ENTER +button2 (use the held item), ] weapnext,
        // ESCAPE togglemenu.
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { mouseButton: 0, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x0D, label: 'Item', pos: 'br', row: 2 },
            { vk: 0xDD, label: 'Weapon', pos: 'br', row: 2, hold: false },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      quake2_demo: {
        exe: quake2DemoRoot + 'quake2.exe',
        // quake2.exe has no resource section, so no icon. This is the icon
        // retail quake2.exe was built with, from id's GPL source release
        // (icons/sources/README.md has the commit and hash).
        iconFile: 'icons/sources/quake2.ico',
        // ref_gl's immediate-mode startup is expensive; the gameplay-proven
        // 10k budget still yields to browser input and presentation.
        runSlice: { cooperative: 10000 },
        // Preload both authentic renderer DLLs. The dropdown selects the
        // hardware-accelerated compatibility renderer; ref_soft stays mounted
        // for the Video menu and the dedicated renderer-switch regression.
        dlls: [quake2GameDll, quake2RefSoft, quake2RefGl],
        files: quake2DemoFiles,
        requiredFiles: true,
        // Restore a user's rewritten config over the bundled first-launch
        // WASD/mouse defaults, then persist later in-game control changes.
        persistFiles: ['c:\\baseq2\\config.cfg'],
        quakeConfigDefaults: { path: 'c:\\baseq2\\config.cfg', command: 'set',
          serverKey: 'hostname', serverName: 'berrry', defaultPlayer: 'player' },
        // Start at the ordinary game menu through ref_gl. Gameplay tests inject
        // their own map command without changing what a user sees here.
        args: '+set vid_ref gl +menu_main',
        // Quake's GetCursorPos/SetCursorPos loop needs browser-relative motion.
        // Declare it explicitly so capture does not depend on the timing of
        // its late ClipCursor/ShowCursor calls on slower browser engines.
        relativeMouse: true,
        // UDP deathmatch over the virtual LAN. Solo play never makes a socket
        // (WSAStartup only), so the lobby waits for the first socket(), which
        // is Start Network Server or Join Network Server. The joiner's list is
        // filled by the game's own broadcast, so either seat may host.
        // No two-copies-in-one-tab option: both would fight over one mouse
        // lock and one keyboard.
        //
        // `room: 'auto'` is the star room (lib/vlan-room.js): no lobby, the
        // first socket() joins the game's room or starts it. `hostProbe` is how
        // the shell learns this machine is SERVING, which the wire cannot say
        // (every client binds 27910 too): Quake's own server-info query, which
        // SVC_Info answers only while a server with maxclients > 1 is up. The
        // reply's status line ("noname demo1 1/4") labels the Join card.
        // `join.launchArgs` is what that card launches with, {host} being the
        // owner's seat, so a joiner lands straight in the match.
        lan: {
          exe: 'quake2.exe',
          label: 'Quake II',
          local: false,
          onDemand: true,
          room: 'auto',
          hostProbe: {
            port: 27910,
            // 31, not the retail 34: the demo's CL_PingServers pushes 0x1f
            // beside its "info %i" (exe 0x4094bb). 34 gets "wrong version".
            query: '\xff\xff\xff\xffinfo 31',
            label: '^\\xff{4}info\\n(.*)$',
          },
          // `join.hint` is for a game already running when the room is joined
          // (the mid-game toast): past its command line, it joins from its
          // own menus.
          join: {
            launchArgs: '+connect {host}',
            // The ordinary launch opens the main menu, which would sit over
            // the match the joiner just landed in.
            dropArgs: ['+menu_main'],
            // A game already running when the toast is answered, joined
            // through its console. Which keys get there depends on where
            // the game is, so this reads it: cls.state and cls.key_dest,
            // both compared in Con_ToggleConsole_f (exe 0x415710). ` is not
            // the answer while disconnected -- that runs "d1", the attract
            // demo -- but then key_game already feeds the console, so only
            // the menus have to be closed first. In a level, ` opens it.
            inGame: async ({ why, host, peek, type, sleep }) => {
              const STATE = 0xa86a60;     // 1 disconnected .. 4 active
              const FOCUS = 0xa86a64;     // 0 game, 1 console, 3 menu
              // Only the toast (why 0) joins a game that is past its menus;
              // a room joined at socket() leaves the player in Multiplayer.
              if (why) return false;
              if (peek(STATE) === null) return false;
              for (let i = 0; i < 6 && peek(FOCUS) === 3; i++) {
                await type('\x1b');
                await sleep(300);
              }
              if (peek(FOCUS) === 3) return false;
              if (peek(STATE) !== 1 && peek(FOCUS) !== 1) {
                await type('`');
                await sleep(300);
              }
              await type(`connect ${host}\n`);
              return true;
            },
            hint: 'open Multiplayer → Join Network Server',
          },
          hint: 'One of you picks Multiplayer → Start Network Server → Begin, '
            + 'the other Multiplayer → Join Network Server and the server '
            + 'that appears in the list.',
        },
        mobileTouch: 'trackpad',
        touchControls: {
          cursor: false,
          aimOnly: true,
          aimSensitivity: 5,
          screenAnchored: true,
          dpad: { pos: 'bl', style: 'cross', hold: true,
            vks: { up: 0x26, down: 0x28, left: 0x41, right: 0x44 } },
          buttons: [
            // Bottom-up flex rows are created in declaration order.
            { vk: 0x43, label: 'Crouch', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x0D, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      quake2_demo_installer: {
        exe: localDemoInstallerRoot +
          'quake-2-demo-installer/q2-314-demo-x86.exe',
      },
      heroes3_demo: {
        // The Miles service thread (MSS32 mixer + MP3DEC.ASI) executes 21
        // code pages on the adventure map; a worker's default 16 page
        // indexes made it re-decode ~360k blocks per 1048 batches. Same
        // remedy as warcraft3_demo; docs/re-notes/heroes3-demo.md.
        expandedWorkerCodeCache: true,
        touchControls: mouseStrategyTouch({ buttons: [{ vk: 0x45, char: 0x65, label: 'End turn' }] }),
        exe: heroes3DemoRoot + 'h3demo.exe',
        dlls: [
          heroes3DemoRoot + 'BINKW32.DLL',
          heroes3DemoRoot + 'MSS32.DLL',
          heroes3DemoRoot + 'SMACKW32.DLL',
        ],
        files: heroes3DemoFiles,
        requiredFiles: true,
      },
      heroes3_demo_installer: {
        exe: heroes3InstallerEngineRoot + '_ins5576._mp',
        dlls: [
          heroes3InstallerEngineRoot + 'zdatai51.dll',
          heroes3InstallerEngineRoot + '_wutl951.dll',
        ],
        files: heroes3InstallerFiles,
        requiredFiles: true,
      },
      diablo2_demo: {
        // Combat runs a wide spread of lukewarm code that the default µop hot gate
        // never compiled: docs/uop-tier-design.md §51.3, re-notes/diablo2-demo.md.
        uopGate: { age: 524288, arenaMb: 12 },
        // Characters (.d2s) with their keys and revealed maps, so a reload keeps them.
        persistFiles: ['c:\\save\\*'],
        touchControls: mouseStrategyTouch({ edge: false, buttons: [{ vk: 0x09, label: 'Map' }, { vk: 0x49, char: 0x69, label: 'Items' }] }),
        mobileTouch: 'direct',
        exe: diablo2DemoRoot + 'diablo ii.exe',
        dlls: diablo2DemoDlls,
        files: diablo2DemoFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        // Diablo II picks its renderer from the registry, not the command
        // line, and with no VideoConfig key it falls back to the GDI path.
        // Render=1 is the Direct3D backend -- the one that reaches
        // IDirect3DDevice3::DrawIndexedPrimitiveVB during the Act I load,
        // which is where the stdcall-arity crash fixed in fb397db1 lived.
        // Seeded under both hives because the game reads HKCU first and
        // falls back to HKLM; the CLI A/B that proved this path used exactly
        // these two keys (docs/re-notes/diablo2-demo.md).
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'DeviceName', type: 1, data: 'Direct3D HAL' },
          { keyPath: 'HKCU\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'Render', type: 4, data: 1 },
          { keyPath: 'HKCU\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'dwFlags', type: 4, data: 1 },
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'DeviceName', type: 1, data: 'Direct3D HAL' },
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'Render', type: 4, data: 1 },
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Diablo II\\VideoConfig',
            valueName: 'dwFlags', type: 4, data: 1 },
        ],
      },
      diablo2_demo_installer: {
        exe: localDemoInstallerRoot +
          'diablo-2-demo-installer/DiabloIIDemo.exe',
      },
      // Original Glide 3 demos; statically assembled installer layouts.
      // Gameplay is not yet validated. See docs/glide3-corpus.md and each
      // local launch-manifest.json for the source-to-installed path evidence.
      hitman_glide_demo: {
        // Original renderer recenters with SetCursorPos after mouse messages.
        relativeMouse: true,
        exe: localDemoInstallerRoot + 'hitman-codename-47-demo/launch-game/Hitman.Exe',
        // Runtime modules import the bundled XML parser and EAX audio wrapper.
        // Seed both so named/ordinal imports resolve to original PE code.
        dlls: ['Globals.dll', 'xmlparse.dll', 'EAX.dll'].map(name =>
          localDemoInstallerRoot + 'hitman-codename-47-demo/launch-game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'hitman-codename-47-demo/.wine-assembly-browser.json',
        workingDirectory: 'C:\\',
        requiredFiles: true,
        fileConcurrency: 10,
      },
      hype_glide_demo: {
        // The readme's keys (docs/re-notes/hype.md): arrows move and turn, Shift
        // runs, Ctrl jumps, Space acts, Enter is magic and the menu select.
        // Layout written by launch-ux (claude:1863), checked on a phone by w4.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x20, label: 'Action', pos: 'br' },
            { vk: 0x11, label: 'Jump', pos: 'br' },
            { vk: 0x10, label: 'Run', pos: 'br', row: 1 },
            { vk: 0x0D, label: 'Magic', pos: 'br', row: 1 },
            { vk: 0x1B, label: 'Esc', pos: 'tl' },
          ],
        },
        exe: localDemoInstallerRoot + 'hype-time-quest-demo/launch-game/MaiDFXvr_bleu.exe',
        dlls: ['Mfc42.dll', 'Msvcrt.dll'].map(name =>
          localDemoInstallerRoot + 'hype-time-quest-demo/launch-game/' + name),
        files: [],
        localFileManifest: localDemoInstallerRoot + 'hype-time-quest-demo/.wine-assembly-browser.json',
        workingDirectory: 'C:\\',
        requiredFiles: true,
        fileConcurrency: 10,
        // The whole game loop runs on guest thread tid1, and a worker's 16
        // page-index slots made it recompile 4.4M code pages in 3000 gameplay
        // batches (~1/3 of CPU). Measured, not guessed: docs/re-notes/hype.md.
        workerHeavyCodeCache: true,
      },
      gta2_demo: {
        exe: gta2DemoRoot + 'gta2.exe',
        dlls: [gta2Mss32],
        files: gta2DemoTree,
        requiredFiles: true,
        fileConcurrency: 10,
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x11, label: 'Fire', pos: 'br' },
            { vk: 0x0D, label: 'Enter', pos: 'br', row: 1 },
            { vk: 0x20, label: 'Brake', pos: 'br', row: 2 },
          ],
        },
      },
      halflife_uplink: {
        // Launcher dialogs use the Windows cursor. Let gameplay's recentring
        // loop request relative input, and release capture on return to menus.
        exe: halfLifeUplinkRoot + 'hldemo.exe',
        // A 1k slice underfeeds Uplink's immediate-mode OpenGL world and
        // streamed audio. A New Game -> Easy run at 10k sustained about 8.6
        // presents/s while keeping a slice near one frame budget.
        runSlice: { cooperative: 10000 },
        files: halfLifeUplinkFiles,
        requiredFiles: true,
        fileConcurrency: 10,
        startupRegistry: [
          // The demo's first-run OpenGL default is its bundled 3Dfx mini
          // driver. Wine-Assembly exposes the system OpenGL 1.x/WGL bridge,
          // which GoldSrc names "Default" in gldrv\\drvmap.txt.
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineGLDriver', type: 1, data: 'Default' },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineType', type: 4, data: 2 },
          // First-run gameplay resolution; saved registry settings restore
          // after these defaults and preserve the player's video choices.
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineMode', type: 4, data: 5 },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineModeW', type: 4, data: 1024 },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineModeH', type: 4, data: 768 },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineModeBPP', type: 4, data: 16 },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineModeWindowed', type: 4, data: 0 },
          { keyPath: 'HKCU\\Software\\Valve\\HLDemo\\Settings',
            valueName: 'EngineModeCaptured', type: 4, data: 1 },
        ],
        // OpenGL benefits from a larger cooperative quantum; the CPU software
        // renderer must yield more often or map startup blocks Safari's page.
        // GoldSrc can replace either renderer from Video Modes without exit.
        // Direct3D presents via DirectDraw too, but in Worker mode the small
        // software quantum starves its command producer between round trips.
        rendererRunSlices: { software: 1000, opengl: 10000, openglWorker: 50000, direct3dWorker: 10000 },
        // Uplink performs a lengthy software/OpenGL renderer probe before it
        // creates the Half-Life window.
        windowlessGraceMs: 60000,
        // Restore the player's rewritten config over the seeded defaults.
        persistFiles: ['c:\\valve\\config.cfg'],
        // Keys are lib/halflife-modern-controls.ini (c:\valve\config.cfg):
        // WASD, mouse look, MOUSE1/2 fire/alt fire, SPACE jump, CTRL/C duck,
        // E (and TAB) use, R reload, SHIFT walk, wheel weapons, 1-5 slots.
        mobileTouch: 'trackpad',
        touchControls: {
          dpad: { pos: 'bl', ways: 8,
            vks: { up: 0x57, down: 0x53, left: 0x41, right: 0x44 } },
          buttons: [
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x45, label: 'Use', pos: 'br', row: 1 },
            { vk: 0x11, label: 'Crouch', pos: 'br', row: 2 },
            // Skips the Valve intro movie and opens/closes the game menu;
            // a phone had no way to send Esc at all.
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
      },
      halflife_uplink_installer: {
        exe: localDemoInstallerRoot +
          'half-life-uplink-installer/hluplink.exe',
      },
      diablo_demo: {
        touchControls: mouseStrategyTouch({ edge: false, buttons: [{ vk: 0x09, label: 'Map' }, { vk: 0x49, char: 0x69, label: 'Items' }] }),
        mobileTouch: 'direct',
        hideHostCursor: true,
        exe: diabloCandidateRoot + 'DIABDEMO.EXE',
        dlls: [diabloCandidateRoot + 'STORM.DLL'],
        // This August 1996 demo predates the later spawn0.sv format. It saves
        // one game as C:\\Save\\Game00.sav plus Level*.sav companions.
        persistFiles: ['c:\\save\\*.sav'],
        // Diablo's loading loop waits for timeSetEvent without pumping the
        // window queue, so the browser host must invoke the existing
        // cooperative callback hook between main-thread slices.
        asyncMultimediaTimer: true,
        files: [
          // The 55.9 MB MPQ is named DIABLO.EXE, so the lazy default's 'exe'
          // rule would keep it eager; it is data, read by ReadFile only. It
          // streams: measured on the route menu -> New Game -> Warrior ->
          // name -> Tristram -> walk (run.js --lazy-ranges=5 --trace-fs,
          // tools/io-range-census.js): 15.1 MB unique, and no read under a
          // nested synchronous message, so unlike diablo_shareware it needs
          // no preloadRanges.
          { url: diabloArchive, vfsPaths: ['c:\\diablo.exe', 'z:\\diablo.exe'], httpRange: true },
          { url: diabloCandidateRoot + 'DIABLO.TXT', vfsPath: 'c:\\diablo.txt' },
        ],
        requiredFiles: true,
      },
      diablo_shareware: {
        touchControls: mouseStrategyTouch({ edge: false, buttons: [{ vk: 0x09, label: 'Map' }, { vk: 0x49, char: 0x69, label: 'Items' }] }),
        mobileTouch: 'direct',
        hideHostCursor: true,
        exe: diabloSharewareRoot + 'diablo_s.exe',
        dlls: [
          diabloSharewareRoot + 'storm.dll',
          diabloSharewareRoot + 'diabloui.dll',
          diabloSharewareRoot + 'smackw32.dll',
        ],
        // Character creation writes the single-player archive beside the EXE
        // as spawn_0.sv (with further slots following the same pattern).
        persistFiles: ['c:\\spawn_*.sv'],
        files: [
          // Storm reads menu sprites through its worker while WM_INITDIALOG
          // synchronously waits for completion, and the cooperative nested
          // wait cannot await a network fetch (a miss there decodes black
          // art). So the archive streams by HTTP range, except these ranges,
          // which load before the guest starts and stay resident: the MPQ
          // header and tables, every file diabloui.dll names (its dialog
          // art), and every block read under a nested synchronous message on
          // the traced route menu -> new Warrior -> Tristram (which adds
          // music\sintro.wav, streamed during the menus). 4.6 MB of 50 MB.
          // Measured with run.js --trace-fs and tools/io-range-census.js
          // --names-from=diabloui.dll; re-measure if spawn.mpq changes (a
          // size mismatch loads the whole file instead).
          {
            url: diabloSharewareRoot + 'spawn.mpq',
            vfsPath: 'c:\\spawn.mpq',
            httpRange: true,
            preloadRanges: {
              schemaVersion: 1,
              size: 50274091,
              ranges: [[0, 67680], [89774, 1447685], [30528477, 33157471],
                [49476519, 49541435], [49548535, 49641962], [49676876, 49931055],
                [49934147, 50173535], [50177032, 50274091]],
            },
          },
          diabloSharewareRoot + 'diablo.ini',
          diabloSharewareRoot + 'battle.snp',
          diabloSharewareRoot + 'standard.snp',
        ],
        asyncMultimediaTimer: true,
        requiredFiles: true,
        fileConcurrency: 4,
      },
      worms2_demo: {
        exe: worms2DemoRoot + 'worms2.dat',
        files: worms2DemoFiles,
        requiredFiles: true,
        fileConcurrency: 12,
      },
      starcraft_shareware: {
        touchControls: mouseStrategyTouch({ scroll: true, buttons: [{ vk: 0x79, label: 'Menu' }] }),
        exe: starcraftInstalledRoot + 'starcraft.exe',
        dlls: [
          starcraftInstalledRoot + 'storm.dll',
          starcraftInstalledRoot + 'smackw32.dll',
        ],
        files: [
          { url: starcraftInstalledRoot + 'starcraft.exe',
            vfsPath: starcraftInstallDir + 'starcraft.exe' },
          { ...starcraftFile('stardated.mpq'), httpRange: true },
          { url: starcraftInstaller,
            vfsPath: 'c:\\install.exe', httpRange: true },
          starcraftFile('storm.dll'),
          starcraftFile('smackw32.dll'),
          starcraftFile('local.dll'),
          starcraftFile('battle.snp'),
          starcraftFile('standard.snp'),
          starcraftFile('license.txt'),
          starcraftFile('readme.cnt'),
          starcraftFile('readme.hlp'),
        ],
        requiredFiles: true,
        // Cooperative, not Worker: measured 2026-09-28 at load ~8, the Worker
        // backend ran the same guest work (6.8M vs 6.9M blocks/s) but presented
        // 44.8/s against 70.5/s and showed 7.6 distinct frames/s against 14.0.
        threads: false,
        // Save Game writes C:\save\<player>\<name>.sng (player "Anonymous"
        // under the ophelia launch below) relative to the C:\ working dir.
        persistFiles: ['c:\\save\\*.sng'],
        perf: {
          // Addresses in the MOUNTED exe (starcraft-demo-official), not the
          // 1KB-larger starcraft-shareware one they were first found in, where
          // they are 0x004b2ed0 / 0x004411e7 -- mid-instruction here, so the
          // HUD read GAME 0.0/s even in gameplay. Same call site in both:
          // `call <game step>` at 0x004411eb here, 0x004411db there.
          logicalFrame: {
            label: 'GAME',
            address: 0x004b29f0,
            verifier: 0x004411f7,
          },
        },
        // Jump straight into the first Terran mission while leaving Storm's
        // DirectSound mixer enabled. The old `nosound` token was a temporary
        // compatibility shortcut and made the registered app silent.
        args: 'ophelia terran1',
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Starcraft Shareware',
            valueName: 'InstallPath', type: 1,
            data: 'C:\\Program Files\\Starcraft Shareware' },
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Starcraft Shareware',
            valueName: 'Program', type: 1,
            data: 'C:\\Program Files\\Starcraft Shareware\\Starcraft.exe' },
          { keyPath: 'HKLM\\Software\\Blizzard Entertainment\\Starcraft Shareware',
            valueName: 'StarCD', type: 1, data: 'C' },
        ],
      },
      // No presentCap: it slows the game. Measured 2026-09-28 on the map:
      // 3,600 presents/s and 99% of a core uncapped in headless Chrome, 175/s
      // and 14% at ?present-cap=60. But Max Stone's walk from the start hex
      // to x=318 took 1.55 guest-s uncapped and 2.62 capped on the 1 ms/batch
      // CLI clock (1.6 against 2.5 on 10 ms/batch), through the same 52
      // animation frames. The walk is paced by frames drawn as well as by the
      // clock (mechanism not traced).
      fallout_demo: {
        exe: falloutDemoRoot + 'Falldemo.exe',
        // The first outdoor frame pays ~4.77M blocks between input polls.
        // At 5000 blocks/s that exceeded the original 180s inactivity timer
        // (953650ms observed). At 5M blocks/s it takes ~954ms, allowing
        // ordinary input polls while keeping all work and timers charged.
        cliCpuBlocksPerSecond: 5000000,
        // The game loop's per-frame return 0x454a8c (after get-input; the
        // pump below it, 0x486bda, spins ~180k times through loading and
        // menus and is not a frame). Map walk, batches 3150-3250 at
        // 100000 blocks / 10 ms ticks: 117 steps = 117 pump-bounded frames,
        // with ~5.3 partial Lock/Unlock presents per frame, so a cap must
        // pace per step, not per frame end. Verifier 0x43345a (404 = 404
        // over the whole run).
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00454a8c,
            verifier: 0x0043345a,
          },
        },
        files: [falloutDemoRoot + 'Falldemo.dat'],
        requiredFiles: true,
        // Fallout draws straight into the primary: each main-loop turn copies
        // ~5 dirty rects as NULL-rect Lock/Unlock pairs between two
        // PeekMessage calls, so it has ~5.2 frame ends per game frame. The cap
        // is safe only because the limiter paces once per pump-bounded frame
        // ($present_pump, 09a8). Measured 2026-09-28 on box4, first-area walk
        // (1 ms/batch): uncapped 1.55 guest-s, cap 60 1.59 guest-s at 56
        // frames/guest-s; the old per-frame-end limiter took 2.62 guest-s.
        // `run.js --present-frames` re-checks it (docs/re-notes/fallout-demo.md).
        presentCap: 60,
      },
      heroes2_demo: {
        exe: heroes2DemoRoot + 'H2DEMOW.EXE',
        dlls: [heroes2DemoRoot + 'MSS32.DLL', heroes2DemoRoot + 'SMACKW32.DLL'],
        files: heroes2DemoFiles,
        requiredFiles: true,
        // Single/multiplayer saves are NAME.GM1 through NAME.GM6 in the
        // working-directory root; campaign saves use NAME.GMC.
        persistFiles: ['c:\\*.gm?', 'c:\\*.gmc'],
        // Use the demo's real Miles and Smacker libraries. Only Red Book CD
        // audio is unavailable because the browser has no mounted game CD.
        args: '/R0',
      },
      total_annihilation_demo: {
        // Pay the original software-rendered frame and audio work before its
        // 25/30-second click deadline; all work still advances the service clock.
        cliCpuBlocksPerSecond: 5000000,
        touchControls: mouseStrategyTouch({ scroll: true }),
        exe: totalAnnihilationDemoRoot + 'tademo.exe',
        files: [{
          url: totalAnnihilationDemoRoot + 'tademo.hpi',
          vfsPath: 'c:\\tademo.hpi',
        }],
        requiredFiles: true,
      },
      // Untouched game payload installed by the official Sierra/Impressions
      // demo's ZipMagic + InstallShield chain. The outer extractor remains in
      // the corpus for installer regressions; the web launcher starts the game.
      // The demo's War3Demo.exe is also the import provider for Game.dll: the
      // DLL takes 460 of its imports from the EXE by ordinal. Renderer init is
      // OpenGL-only here (the DirectX path wants a d3d8 we do not have), so it
      // needs a host with a real WebGL context.
      warcraft3_demo: {
        // Preserve main's 512 indexes; the audio worker needs more than 16.
        // Worker code partitions trade 144KiB for sixteen additional indexes.
        expandedWorkerCodeCache: true,
        touchControls: mouseStrategyTouch({ scroll: true, buttons: [{ vk: 0x79, label: 'Menu' }] }),
        exe: warcraft3DemoRoot + 'War3Demo.exe',
        dlls: [
          warcraft3DemoRoot + 'Game.dll',
          warcraft3DemoRoot + 'Storm.dll',
          warcraft3DemoRoot + 'Mss32.dll',
          warcraft3DemoRoot + 'ijl15.dll',
        ],
        files: warcraft3DemoFiles,
        requiredFiles: true,
        fileConcurrency: 8,
        args: '-opengl -window',
      },
      caesar3_demo: {
        touchControls: mouseStrategyTouch({ scroll: 'edge', buttons: [{ vk: 0x50, char: 0x70, label: 'Pause' }] }),
        exe: caesar3DemoRoot + 'c3.exe',
        dlls: [caesar3DemoRoot + 'SMACKW32.DLL'],
        files: caesar3DemoFiles,
        requiredFiles: true,
        fileConcurrency: 12,
      },
      captain_claw_demo: {
        // Key defaults from the constructor at 0x42fa9c (saved as "Key Jump",
        // "Key Hand Attack", ...): Space jumps, Ctrl swings the sword, Alt
        // fires the current weapon, Shift cycles it, Z throws, 1-4 pick a
        // weapon. Arrows move through DirectInput, so the pad holds them.
        touchControls: {
          dpad: { pos: 'bl', ways: 8 },
          buttons: [
            { vk: 0x11, label: 'Sword', pos: 'br' },
            { vk: 0x20, label: 'Jump', pos: 'br' },
            { vk: 0x12, label: 'Fire', pos: 'br', row: 1, width: 152, height: 76 },
            { vk: 0x10, label: 'Weapon', pos: 'br', row: 2 },
            { vk: 0x1B, label: 'Esc', pos: 'tl', hold: false },
          ],
        },
        exe: 'test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe',
        dlls: ['test/binaries/candidates/captain-claw-demo/installed/mss32.dll'],
        // The main loop at 0x4ac879 drains PeekMessageA, then makes one
        // virtual frame call per pass (`call [edx+0x20]` at 0x4ac8ed, which
        // returns to 0x4ac8f0). Every frame (menu and level) goes through it.
        // Counted over 400 batches: 463 passes, 462 returns, 464 per-frame
        // ReleaseDC/GetTickCount sites beneath it.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x004ac8e7,
            verifier: 0x004ac8f0,
          },
        },
        files: ['test/binaries/candidates/captain-claw-demo/installed/clawdemo.rez'],
        requiredFiles: true,
        startupRegistry: [
          { keyPath: 'HKLM\\Software\\Monolith Productions\\Claw Demo\\1.0',
            valueName: 'Skip Joystick Calibration Test', type: 4, data: 1 },
          { keyPath: 'HKLM\\Software\\Monolith Productions\\Claw Demo\\1.0',
            valueName: 'Skip Title Screen', type: 4, data: 1 },
          { keyPath: 'HKLM\\Software\\Monolith Productions\\Claw Demo\\1.0',
            valueName: 'Skip Logo Movies', type: 4, data: 1 },
        ],
      },
      funtris:    {
        exe: 'binaries/wep32-community/Funpack/Funtris.exe',
        dlls: ['binaries/wep32-community/Funpack/FunPack.dll'],
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Funpack Software\\Funtris\\Options', valueName: 'GetStarted', type: 4, data: 0 },
        ],
        dismissStartupDialog: { title: 'Funtris', command: 1 },
        // The board is the well plus the score/next-piece panel beside it, and
        // it is a small part of the window. Portrait Fill uses the measured
        // board union; landscape keeps the full window width in both modes
        // and trims only vertical furniture.
        //
        // Measured in the page (tallest solid-black band = the well, then
        // every non-grey pixel across that band = well + panel) at two window
        // sizes, because Funtris reflows: it tracks the client width and
        // CENTRES the board vertically, so the fractions move with the window.
        //   400x577 window -> content 12,122 372x370  (y 0.211..0.853)
        //   410x724 window -> content 12,186 382x390  (y 0.257..0.796)
        // The rect below is the union with a margin, so it is a superset at
        // both and `contain` scales it down rather than cutting anything.
        mobileCrop: { x: 0.028, y: 0.19, w: 0.935, h: 0.68, contain: true,
          // Landscape preserves the entire window width in both modes. Fit
          // trims only the menu; Fill trims further above/below the playfield.
          // A width-preserving vertical crop cannot also cover a wider phone
          // without distortion, so Fill may leave a small horizontal band.
          fitFocusLandscape: { top: 40 },
          fillLandscapeCrop: { x: 0, y: 45 / 375, w: 1, h: 324 / 375, contain: true } },
        // Measured with a brick falling (Start! menu, then one key per arm,
        // each arm diffed against a key-free control run of the same length):
        // Left, Right, Up and Down each change the playfield, and Space
        // changes the most of all — the classic move/rotate/soft-drop/hard-
        // drop set. Four-way, so a sloppy diagonal cannot rotate the piece
        // while moving it.
        touchControls: {
          viewToggle: true,
          landscapeCenterControls: true,
          // Cross pad with repeat: a brick moves a column per keystroke, and
          // the repeat is what slides it across the well. Down is the drop the
          // thumb already has, so Space gets no button of its own -- the
          // hard drop is reachable from the keyboard pill and nowhere else,
          // which is the right trade for a phone-sized control deck.
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          buttons: [
            // Funtris's Game menu is "&New\tF2" (id 40001), so the keyboard
            // reaches its new-game action after all and the button does not
            // need the WM_COMMAND kind.
            { vk: 0x71, label: 'New game', pos: 'br' },
          ],
        },
      },
      peaks:      {
        exe: 'binaries/wep32-community/Funpack/Peaks.exe',
        dlls: ['binaries/wep32-community/Funpack/FunPack.dll'],
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Funpack Software\\Peaks\\Options', valueName: 'GetStarted', type: 4, data: 0 },
        ],
        dismissStartupDialog: { title: 'Peaks', command: 1 },
        // Fixed 716x376 frame at (20,20): 736 wide, past a 640x480 desktop
        // (window-fit sweep, scratch/runs/20261214T2445Z-win-fit).
        minDesktop: { w: 800, h: 600 },
      },
      pyramid:    {
        exe: 'binaries/wep32-community/Funpack/Pyramid.exe',
        runSlice: CARD_RUN_SLICE,
        dlls: ['binaries/wep32-community/Funpack/FunPack.dll'],
        startupIni: [
          { fileName: 'win.ini', section: 'intl', key: 'iCDateCount', value: -1 },
        ],
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Funpack Software\\Pyramid\\Options', valueName: 'GetStarted', type: 4, data: 0 },
        ],
      },
      fourstones: {
        exe: 'binaries/wep32-community/Funpack/FourStones.exe',
        dlls: ['binaries/wep32-community/Funpack/FunPack.dll'],
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Funpack Software\\Four Stones\\Options', valueName: 'GetStarted', type: 4, data: 0 },
        ],
        dismissStartupDialog: { title: 'Four', command: 1 },
      },
      // keepAspect: WordZap StretchBlt's its title art (and its board) across
      // the whole client rect, so a portrait client draws the logo half again
      // as tall as it is wide. Measured against a native 640x480 render.
      // Fixed 648x383 layout: maximized on the phone it was squeezed into a
      // 408x408 window that cut off its word grid (phone sweep 2026-10-06).
      cwordzap:   { exe: 'binaries/wep32-community/Wordzap/CWordZap.exe', keepAspect: true, singleAppMaximize: false,
        singleAppMinDesktop: { w: 1024, h: 768 } },
      bricks:     {
        exe: 'binaries/wep32-community/Bricks/bricks.exe',
        // The wep32 archive ships only the exe and brk1.dll; the game plays
        // its effects with PlaySound("bricks%02i.wav") from the exe directory
        // and goes silent without them. The 15 WAVs come from the author's
        // own winbricks/sound.zip (see test/binaries/SOURCES.md).
        files: [
          'binaries/wep32-community/Bricks/brk1.dll',
          ...Array.from({ length: 15 }, (_, i) => `binaries/wep32-community/Bricks/bricks${String(i).padStart(2, '0')}.wav`),
        ],
        // Its board is a fixed size at the top-left of the client area, so a
        // phone maximize (648x1152 portrait) left most of the window grey and
        // shrank the board to fit it (phone sweep 2026-10-06).
        singleAppMaximize: false,
        singleAppMinDesktop: { w: 1024, h: 768 },
        // Fixed 648x508 frame at (20,20) ends at 668x528, past a 640x480
        // desktop (window-fit sweep, scratch/runs/20261214T2445Z-win-fit).
        minDesktop: { w: 800, h: 600 },
      },
      pawn:       {
        exe: 'binaries/wep32-community/Pawn/Pawn.exe',
        // The 3D board loads its own font and piece textures from the exe
        // directory; without them it stops at "File ALPHFONT.TTF not found!".
        files: [
          'binaries/wep32-community/Pawn/ALPHFONT.TTF',
          'binaries/wep32-community/Pawn/pawn.bok',
          'binaries/wep32-community/Pawn/pawn.cfg',
          'binaries/wep32-community/Pawn/Square black.bmp',
          'binaries/wep32-community/Pawn/Square white.bmp',
        ],
      },
      qblackjack: {
        exe: 'binaries/wep32-community/QBlackjack/QuickBlackjack.exe',
        startupRegistry: [
          { keyPath: 'HKCU\\Software\\Wesley Steiner\\Quick Blackjack\\Player', valueName: 'Purse', type: 4, data: 500 },
          { keyPath: 'HKCU\\Software\\Wesley Steiner\\Quick Blackjack\\Player', valueName: 'Change', type: 4, data: 0 },
          { keyPath: 'HKCU\\Software\\Wesley Steiner\\Quick Blackjack\\Tabletop', valueName: 'Animation', type: 4, data: 0 },
        ],
      },
      runenlegen: { exe: 'binaries/wep32-community/Runenlegen/Runenlegen.exe' },
      tetravex:   { exe: 'binaries/wep32-community/Tetravex/Tetravex.exe' },
      winarc:     { exe: 'binaries/wep32-community/Winarc/Winarc.exe' },
      jigssawme:  {
        exe: 'binaries/wep32-community/Jigssawme/JigSawedME.exe',
        files: [
          'binaries/wep32-community/Jigssawme/LDMinMax6.ocx',
          'binaries/wep32-community/Jigssawme/piecelock.wav',
        ],
        requiredFiles: true,
        startupRegistry: [
          { keyPath: 'HKCR\\CLSID\\{af3f3434-a691-11d3-a934-00e029417274}\\InprocServer32',
            valueName: '', type: 1, data: 'C:\\LDMinMax6.ocx' },
        ],
      },
      rodent2000: {
        // Rodent's Revenge 2000 plays like wep16_rodent: one keystroke, one square
        // (docs/re-notes/rodent2000.md). New Game is a menu tap.
        touchControls: {
          viewToggle: true,
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          swipes: true,
        },
        exe: 'binaries/wep32-community/Rodent2000/Rodent2000.exe',
        // VB6 calls its Timer event procedures through runtime tables, so
        // the step has no static caller: 0x42a810 is the timer event that
        // moves the cats and redraws through the sprite routine 0x429d80
        // (second call returns to 0x42acd5). From New Game to batch 3500
        // at 2000 blocks: 92 entries = 92 draws = 92 returns, ~12 per 100
        // batches against ~15 WM_TIMER.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x0042a810,
            verifier: 0x0042acd5,
          },
        },
        files: [
          ...['00000', '00001', '00002', '00003', '00004', 'new'].map(level => ({
            url: `binaries/wep32-community/Rodent2000/Levels/${level}.rodent_level`,
            vfsPath: `c:\\levels\\${level}.rodent_level`,
          })),
        ],
        requiredFiles: true,
      },
      tworld: {
        // Tile World is keyboard-only: arrows move Chip, Enter picks a level set
        // (docs/re-notes/tile-world.md).
        touchControls: {
          dpad: { pos: 'bl', ways: 4, style: 'cross' },
          swipes: true,
          buttons: [{ vk: 0x0D, label: 'Enter', pos: 'br' }],
        },
        exe: 'binaries/wep32-community/TWorld/tworld.exe',
        dlls: ['binaries/wep32-community/TWorld/SDL.dll'],
        files: [
          // Level packs (.dac descriptors live in sets/, .dat level data in data/)
          { url: 'binaries/wep32-community/TWorld/sets/cc-ms.dac',     vfsPath: 'c:\\sets\\cc-ms.dac' },
          { url: 'binaries/wep32-community/TWorld/sets/CCLP1-MS.dac',  vfsPath: 'c:\\sets\\cclp1-ms.dac' },
          { url: 'binaries/wep32-community/TWorld/sets/CCLP2-MS.dac',  vfsPath: 'c:\\sets\\cclp2-ms.dac' },
          { url: 'binaries/wep32-community/TWorld/sets/CCLP3-MS.dac',  vfsPath: 'c:\\sets\\cclp3-ms.dac' },
          { url: 'binaries/wep32-community/TWorld/sets/intro-ms.dac',  vfsPath: 'c:\\sets\\intro-ms.dac' },
          { url: 'binaries/wep32-community/TWorld/data/CHIPS.DAT',     vfsPath: 'c:\\data\\chips.dat' },
          { url: 'binaries/wep32-community/TWorld/data/CCLP1.dat',     vfsPath: 'c:\\data\\cclp1.dat' },
          { url: 'binaries/wep32-community/TWorld/data/CCLP2.dat',     vfsPath: 'c:\\data\\cclp2.dat' },
          { url: 'binaries/wep32-community/TWorld/data/CCLP3.dat',     vfsPath: 'c:\\data\\cclp3.dat' },
          { url: 'binaries/wep32-community/TWorld/data/intro.dat',     vfsPath: 'c:\\data\\intro.dat' },
          // Resources (font/tiles + ruleset config + sound effects)
          { url: 'binaries/wep32-community/TWorld/res/rc',             vfsPath: 'c:\\res\\rc' },
          { url: 'binaries/wep32-community/TWorld/res/font.bmp',       vfsPath: 'c:\\res\\font.bmp' },
          { url: 'binaries/wep32-community/TWorld/res/tiles.bmp',      vfsPath: 'c:\\res\\tiles.bmp' },
          { url: 'binaries/wep32-community/TWorld/res/unslist.txt',    vfsPath: 'c:\\res\\unslist.txt' },
        ],
      },
      // Sizes its window from the screen: on a 400-wide phone desktop it came
      // out 408 wide and clipped its own status bar (phone sweep 2026-10-06).
      empipe:     { exe: 'binaries/wep32-community/EmPipe/EMPIPE.EXE', requiredFiles: true,
        // The game ticks on timer 1: WM_TIMER calls 0x405397 (from
        // 0x402649), which for id 1 runs 0x40539e and then either the flow
        // advance 0x4050f7 or the pre-flow countdown 0x404b2a; other timer
        // ids go to 0x40503d. Counted after Next + Accelerate: 192 timer-1
        // ticks (81 flow + 111 countdown), 32 other. No single address
        // fires once per timer-1 tick besides the step, so no verifier.
        perf: { logicalFrame: { label: 'GAME', address: 0x0040539e } },
        singleAppMinDesktop: { w: 1024, h: 768 }, files: [
        'binaries/wep32-community/EmPipe/EMPIPEE.HLP',
        'binaries/wep32-community/EmPipe/EMPIPEE.TXT',
        'binaries/wep32-community/EmPipe/EMPIPE.EXE.manifest',
        'binaries/wep32-community/EmPipe/EMPCLEAR.MID', 'binaries/wep32-community/EmPipe/EMPGMOV.MID',
        'binaries/wep32-community/EmPipe/EMPSCR1.MID', 'binaries/wep32-community/EmPipe/EMPSCR2.MID',
        'binaries/wep32-community/EmPipe/EMPSCR3.MID', 'binaries/wep32-community/EmPipe/EMPSCR4.MID',
        'binaries/wep32-community/EmPipe/EMPSCR5.MID', 'binaries/wep32-community/EmPipe/EMPSTART.MID',
      ] },
      spider:     { exe: 'binaries/plus98/SPIDER.EXE', dlls: ['binaries/entertainment-pack/cards.dll'], files: ['binaries/plus98/SPIDER.CHM', 'binaries/plus98/SPIDER.HLP'], runSlice: CARD_RUN_SLICE },
      marbles:    { exe: 'binaries/plus98/MARBLES.EXE',
        // Marbles draws its own pointer and moves it ONLY from DirectInput
        // relative deltas -- it polls GetDeviceState once per WM_MOUSEMOVE and
        // never reads the Win32 cursor, so an absolute tap cannot aim it at
        // all (a WM_MOUSEMOVE onto QUIT leaves PLAY highlighted). Trackpad is
        // the only touch mode the game can be played in: a drag walks its
        // pointer, a tap clicks wherever that pointer is.
        mobileTouch: 'trackpad',
        // The frame function 0x419886 waits until timeGetTime is 31 ms past
        // the last frame (Sleep(2) spin, so <= ~32 fps), draws (0x401023)
        // and presents through 0x401154 -> 0x4127b0 (the Flip at 0x412a2e is
        // its only Flip site). Both present paths rejoin at 0x419a51. Counted
        // over 700 batches: 595 entries, 594 at 0x419a51, 594 presents.
        perf: {
          logicalFrame: {
            label: 'GAME',
            address: 0x00419886,
            verifier: 0x00419a51,
          },
        },
        files: [
        'binaries/plus98/LLOGO.BMP', 'binaries/plus98/LSPLASH.BMP',
        'binaries/plus98/CHOOSE1.BMP', 'binaries/plus98/CHOOSE2.BMP',
        'binaries/plus98/COMMON01.BMP', 'binaries/plus98/COMMON02.BMP', 'binaries/plus98/COMMON03.BMP',
        'binaries/plus98/COMMON04.BMP', 'binaries/plus98/COMMON05.BMP', 'binaries/plus98/CMNBONUS.BMP',
        'binaries/plus98/LEVEL-01.BMP', 'binaries/plus98/LEVEL-01.DAT', 'binaries/plus98/LEVEL1BG.BMP',
        'binaries/plus98/TRANS1A.BMP', 'binaries/plus98/TRANS2A.BMP',
        'binaries/plus98/DIALOG.BMP', 'binaries/plus98/OPTIONS.BMP', 'binaries/plus98/TEXTFONT.BMP',
        'binaries/plus98/CRACK.BMP', 'binaries/plus98/GRASTILE.BMP',
        'binaries/plus98/B1.MID', 'binaries/plus98/CRD.MID', 'binaries/plus98/LVL1.MID',
        'binaries/plus98/2.WAV', 'binaries/plus98/MARBLES.ICO',
      ] },
      winamp:     {
        exe: 'binaries/winamp.exe',
        inputHooks: WINAMP_INPUT_HOOKS,
        debugPickerSection: 'other-apps',
        // A visualizer has to be listed here as well as mounted below:
        // LoadLibraryA resolves a guest path against modules that are already
        // loaded and never opens the VFS, so a plug-in Winamp discovers at
        // runtime comes back as a junk handle unless it was preloaded.
        // MilkDrop is the MMX one that survives the enumeration walk -- 145
        // movq/14 pxor sites in its .text, so it exercises the SIMD path.
        dlls: [
          'binaries/plugins/candidates/vis_w.dll',
          'binaries/plugins/candidates/vis_milk.dll',
          'binaries/plugins/vis_avs.dll',
        ],
        files: [
          // Winamp's Visualization prefs enumerate C:\Plugins\*.DLL when that
          // pane opens. The AVS here is the 2.6.1 that this Winamp's own 2.95
          // installer extracts -- the 2.8 in plugins/candidates is the Winamp 5
          // build, and its enumeration entry point never returns, which takes
          // the whole pane down with it. AVS resolves its own config against
          // the Winamp directory, so vis_avs.dat and the .ape effect library
          // are mounted at the root rather than under plugins.
          { url: 'binaries/plugins/in_mp3.dll', vfsPath: 'c:\\plugins\\in_mp3.dll' },
          { url: 'binaries/plugins/out_wave.dll', vfsPath: 'c:\\plugins\\out_wave.dll' },
          { url: 'binaries/plugins/candidates/vis_w.dll', vfsPath: 'c:\\plugins\\vis_w.dll' },
          { url: 'binaries/plugins/candidates/vis_milk.dll', vfsPath: 'c:\\plugins\\vis_milk.dll' },
          { url: 'binaries/plugins/vis_avs.dll', vfsPath: 'c:\\plugins\\vis_avs.dll' },
          { url: 'binaries/plugins/vis_avs.dat', vfsPath: 'c:\\vis_avs.dat' },
          { url: 'binaries/plugins/avs/fyrewurx.ape', vfsPath: 'c:\\avs\\fyrewurx.ape' },
          'binaries/demo.mp3',
          'binaries/winamp.ini',
          'binaries/winamp.m3u',
          'binaries/whatsnew.txt',
        ],
        winampDemo: 'C:\\demo.mp3',
        resetIniOnLaunch: ['winamp.ini'],
      },
      // Winamp pointed at a tracker module instead of an mp3. Kept separate
      // from `winamp` on purpose: the Visualization prefs pane enumerates
      // C:\Plugins\*.DLL and does not survive a non-visualizer plug-in in that
      // directory, so in_mod.dll cannot join the vis fixture.
      //
      // Not an MMX A/B, despite appearances. in_mod does compute a CPU-feature
      // byte (detector at 0x1000d379, result stored to 0x1001fd98) and does
      // pass it to the mixer factory at 0x1001018d, and --no-mmx does flip it
      // -- 0x01 vs 0x00, checked with --dump. But the mixer it actually runs is
      // the same either way: --handler-hist --handler-hist-thread=3 puts the
      // identical MMX blocks (0x1000d911..0x1000d9b3) on top in both configs,
      // ~19% of the decode thread's dispatches. The byte selects something,
      // just not whether the mix is vectorised.
      winamp_mod: {
        exe: 'binaries/winamp.exe',
        inputHooks: WINAMP_INPUT_HOOKS,
        // Preloaded as well as mounted: LoadLibraryA resolves a guest path
        // against already-loaded modules and never opens the VFS.
        dlls: ['binaries/plugins/in_mod.dll'],
        files: [
          { url: 'binaries/plugins/in_mod.dll', vfsPath: 'c:\\plugins\\in_mod.dll' },
          { url: 'binaries/plugins/out_wave.dll', vfsPath: 'c:\\plugins\\out_wave.dll' },
          { url: 'binaries/devhell1.xm', vfsPath: 'c:\\devhell1.xm' },
          'binaries/winamp.ini',
          'binaries/whatsnew.txt',
        ],
        args: 'C:\\devhell1.xm',
        winampDemo: 'C:\\devhell1.xm',
        resetIniOnLaunch: ['winamp.ini'],
      },
      winamp291_inst: { exe: 'binaries/installers/winamp291.exe' },
      winamp295_inst: { exe: 'binaries/installers/winamp295.exe' },
      mirc59:     { exe: 'binaries/installers/mirc59.exe' },
      abedemo:    { exe: 'binaries/shareware/abe/installed/abedemo.exe', files: [
        'binaries/shareware/abe/installed/gamebgn.ddv',
        'binaries/shareware/abe/installed/r1p18p19.ddv',
        'binaries/shareware/abe/installed/r1p19p18.ddv',
        'binaries/shareware/abe/installed/demoopen.ddv',
        'binaries/shareware/abe/installed/c1.lvl',
        'binaries/shareware/abe/installed/r1.lvl',
        'binaries/shareware/abe/installed/s1.lvl',
        'binaries/shareware/abe/installed/readme.txt',
      ], touchControls: {
        dpad: { pos: 'bl', ways: 8 },
        buttons: [
          { vk: 0x20, label: 'Jump', pos: 'br' },
          { vk: 0x11, label: 'Action', pos: 'br', row: 1 },
          { vk: 0x10, label: 'Run', pos: 'br', row: 2 },
        ],
      } },
      aoe1:       { touchControls: mouseStrategyTouch({ scroll: true, buttons: [{ vk: 0x79, label: 'Menu' }] }), exe: 'binaries/shareware/aoe/aoe_ex/Empires.exe', files: aoe1Files, requiredFiles: true, fileConcurrency: 10,
        // Paid 50ms USER timer work must leave room for the native input pump.
        // Preserve all block charges, timer periods and deferred hover delivery.
        cliCpuBlocksPerSecond: 5000000,
        // F10 -> Save writes savegame\<name>.gam under C:\ (139 KB for an early
        // Homelands game, larger later); Load Game lists savegame\*.gam. The
        // player list and campaign progress are game0.nfo, written on Exit.
        persistFiles: ['c:\\savegame\\*.gam', 'c:\\game*.nfo'],
        persistStore: 'indexeddb', persistMaxBytes: 8 * 1024 * 1024 },
      // The TTFs each of these three ships are the faces its installer would
      // have put in the Windows font directory; mounted here, they answer by
      // name instead of falling through to the default face.
      // The .drs archives hold the interface/game graphics, while the trial
      // campaign and scenarios are loose files enumerated only after a player
      // has been created. Keep the registry complete for both web and CLI.
      aoe2:       { touchControls: mouseStrategyTouch({ scroll: true, buttons: [{ vk: 0x79, label: 'Menu' }] }), exe: 'binaries/shareware/aoe2/aoe2_ex/EMPIRES2.EXE',
        // The 50ms USER timer must leave CPU time for the ordinary input pump.
        // Keep all work charged; do not acknowledge hover from elapsed time.
        cliCpuBlocksPerSecond: 5000000,
        fileConcurrency: 10, files: aoe2Files, requiredFiles: true,
        perf: {
          // One drawn game frame: 0x005d27e1 `call 0x00444100`, whose
          // 0x004441fb call to 0x00444420 Blts the frame to the primary
          // (the only Blt in steady gameplay); verifier = that call's return
          // landing. 1:1 with the Blt in --count runs (docs/re-notes/aoe2-trial.md).
          logicalFrame: { label: 'FRAME', address: 0x00444100, verifier: 0x005d27e6 },
        },
      },
      mcm:        {
        exe: 'binaries/shareware/mcm/mcm_ex/MCM.EXE',
        files: mcmFiles,
        workingDirectory: mcmInstallRoot,
        requiredFiles: true,
        fileConcurrency: 10,
        persistFiles: [mcmInstallRoot + 'ui\\uilst.ini',
          mcmInstallRoot + 'ui\\profile\\*\\*.prf'],
        // First run only: "We must now test your video memory". Press its OK so
        // the test still runs; its cached result holds this browser's display
        // modes, so it cannot be preset (re-notes motocross-madness-demo.md).
        dismissStartupDialog: { title: 'Microsoft Motocross Madness', control: 1, tries: 200 },
        // Up throttles the bike, arrows steer (re-notes motocross-madness-demo.md);
        // menus are mouse-driven through the touch cursor. Gas and brake have
        // their own buttons, so the pad's up/down are the game's lean keys W/S:
        // held with a stunt key (Z or X) in the air, the pad picks the stunt.
        touchControls: drivingTouchControls({
          pad: { up: 0x57, down: 0x53, left: 0x25, right: 0x27 },
          extras: [[0x5A, 'Stunt 1'], [0x58, 'Stunt 2']],
        }),
      },
      mw3:        { exe: 'binaries/shareware/mw3/ex/Program_Files/mech3demo.exe', files: [
        'binaries/shareware/mw3/ex/Font_Files/arial.ttf',
        'binaries/shareware/mw3/ex/Font_Files/impact.ttf',
        'binaries/shareware/mw3/ex/Font_Files/lucon.ttf',
        ...mw3DatabaseFiles,
      ], dlls: [
        // MW3 imports std::_Lockit's constructor/destructor from the VC++ 5
        // runtime shipped by its installer. The browser cannot discover the
        // sibling Shared_DLLs directory the CLI searches, so carry the exact
        // runtime beside the app manifest as an explicit load seed. Its menu
        // captions are resolved through the installer's Mech3Msg resource DLL;
        // preload that too because it is not in the EXE import table.
        'binaries/shareware/mw3/ex/Shared_DLLs/MSVCP50.DLL',
        // The browser cannot search the installer's sibling Shared_DLLs
        // directory for MFC ordinals either; use this demo's original DLL.
        'binaries/shareware/mw3/ex/Shared_DLLs/MFC42.DLL',
        'binaries/shareware/mw3/ex/Program_Files/Mech3Msg.dll',
      ], requiredFiles: true, fileConcurrency: 10, copySuperops: true,
        // Game step: 0x46aa90, the active state's per-frame callback (reached
        // from WinMain through the state table at 0x58e118), which runs
        // input, update and the scene, then presents through 0x5419c0.
        // Verifier: that present call's return 0x46aa79.
        perf: { logicalFrame: { label: 'GAME', address: 0x0046aa90, verifier: 0x0046aa79 } } },
      rct:        { touchControls: mouseStrategyTouch({ scroll: true }), exe: 'binaries/shareware/rct/English/RCT.exe', files: rctFiles, requiredFiles: true, fileConcurrency: 10 },
      // Exceed's Mekka & Symposium 2000 64K intro. Its first window is a
      // setup dialog; command 1 is the Run/OK button that starts the demo.
      heaven7: {
        exe: 'binaries/demoscene/heaven-seven/HEAVEN7W.EXE',
        // Its dense payload is unpacked around the setup dialog. A generic
        // 100k cooperative slice delays the Start timer and looks frozen;
        // 5k stays responsive, while a Worker keeps the efficient 100k size.
        runSlice: { cooperative: 5000, worker: 100000 },
        dismissStartupDialog: { command: 1 },
      },
      // Aardbei's DreamHack 1999 64K intro. The documented "w" switch keeps
      // its 512x384 DrawDib presentation in a desktop window.
      cashcow: {
        exe: 'binaries/demoscene/cashcow/CASHCOW.EXE',
        args: 'w',
      },
      // Hellcore & Omnicolour's Win32 port of their Takeover 1999 winner.
      // Command 1002 is the setup dialog's Start button.
      bakkslide7: {
        exe: 'binaries/demoscene/bakkslide7/BAKKSLIDE7.EXE',
        // Like Heaven Seven, unpacking needs short cooperative turns but has
        // no reason to pay that scheduling overhead inside a guest Worker.
        runSlice: { cooperative: 5000, worker: 100000 },
        // Its fullscreen DirectDC path writes outside DirectDraw's presented
        // surfaces. Select the real 4:3-window radio first: that path uses its
        // MMX surface transfer and gives the browser a normal primary frame.
        dismissStartupDialogs: [{ control: 1001 }, { command: 1002 }],
        // Its packed payload takes several seconds to build the DirectDraw
        // window after the setup dialog closes on the browser interpreter.
        windowlessGraceMs: 30000,
      },
      // Aardbei's Mekka & Symposium 2000 OpenGL 64K intro. The first window
      // is its resolution chooser; command 1 starts the selected mode.
      ptct: {
        exe: 'binaries/demoscene/ptct/PTCT.exe',
        dismissStartupDialog: { command: 1 },
        windowlessGraceMs: 30000,
      },
      dx_ddex1:   { exe: 'binaries/dx-sdk/bin/ddex1.exe', files: dxSdkBinFiles },
      dx_ddex2:   { exe: 'binaries/dx-sdk/bin/ddex2.exe', files: dxSdkBinFiles },
      dx_ddex3:   { exe: 'binaries/dx-sdk/bin/ddex3.exe', files: dxSdkBinFiles },
      // presentCap: 60 on ddex4/ddex5. Measured 2026-09-28 (box, headless
      // Chrome): ~100,000 Flips/s and 99% of a core uncapped, 60-69/s and
      // 10-11% capped. Uncapped, only 89 of ~44,000 presents per guest second
      // change the picture. Each sprite steps its animation when GetTickCount
      // is more than 50, 78 or 13 ms past its last step (0x401040 in ddex4).
      // The cap rounds those periods up to whole frames: 60 steps/s instead
      // of ~71 for the 13 ms sprite, and ~15 instead of ~20 for the 50 ms one.
      // A real vsync'd Flip at 60 Hz rounded them the same way.
      dx_ddex4:   { exe: 'binaries/dx-sdk/bin/ddex4.exe', files: dxSdkBinFiles, presentCap: 60 },
      dx_ddex5:   { exe: 'binaries/dx-sdk/bin/ddex5.exe', files: dxSdkBinFiles, presentCap: 60 },
      dx_flip2d:  { exe: 'binaries/dx-sdk/bin/flip2d.exe', files: dxSdkBinFiles },
      dx_palette: { exe: 'binaries/dx-sdk/bin/palette.exe', files: dxSdkBinFiles },
      dx_stretch: { exe: 'binaries/dx-sdk/bin/stretch.exe', files: dxSdkBinFiles },
      dx_donut:   { exe: 'binaries/dx-sdk/bin/donut.exe', files: dxSdkBinFiles },
      // presentCap: 60. Measured 2026-09-28 on its title screen, 735 -> 60
      // presents/s and 98% -> 23% of a core in headless Chrome. Gameplay is
      // not reachable: Enter shows LEVEL 001, then the game calls a
      // released DirectInput device through NULL. It had been refused
      // IDirectInputDevice2A because its DirectInput was created at version
      // 0x300. The LEVEL 001 screen is timed: on the 16 ms/batch CLI clock it
      // lasted 3.0 guest-s uncapped and 2.9 capped.
      dx_donuts:  { exe: 'binaries/dx-sdk/bin/donuts.exe', files: dxSdkBinFiles, presentCap: 60 },
      dx_foxbear: { exe: 'binaries/dx-sdk/foxbear/foxbear.exe', files: ['binaries/dx-sdk/foxbear/foxbear.art'] },
      dx_tunnel:  { exe: 'binaries/dx-sdk/bin/tunnel.exe', files: dxSdkBinFiles },
      dx_twist:   { exe: 'binaries/dx-sdk/bin/twist.exe', files: dxSdkBinFiles },
      dx_boids:   { exe: 'binaries/dx-sdk/bin/boids.exe', files: dxSdkBinFiles },
      dx_globe:   { exe: 'binaries/dx-sdk/bin/globe.exe', files: dxSdkBinFiles },
      dx_bellhop: { exe: 'binaries/dx-sdk/bin/bellhop.exe', files: dxSdkBinFiles },
      dx_viewer:  { exe: 'binaries/dx-sdk/bin/viewer.exe', files: dxViewerFiles },
      dx_flip3dtl: { exe: 'binaries/dx-sdk/bin/flip3dtl.exe', files: dxSdkBinFiles },
      dx_wormhole: { exe: 'binaries/dx-sdk/bin/wormhole.exe', files: dxSdkBinFiles },
      // presentCap: 60 on the D3DRM screensavers below. Measured 2026-09-25
      // (box, headful): 94-3397 presents/s uncapped, and run.js
      // --present-distinct finds 100% of their presents change the picture
      // (OASAVER 12.9%, still ~400 real frames/s) -- an honest frame rate
      // above the cap. Capped, displayed frames rose (OASAVER 13 -> 38/s,
      // GEOMETRY 34 -> 57/s). SCR_WIN98 self-paces at 20/s and is left alone.
      // cliTickMsPerBatch: 2 -- headless CLI only (test/run.js; the browser is
      // on the real clock). At the default 200 ms/batch a software-rasterized
      // frame costs minutes of guest time, every scene's display timer has
      // expired by the first Flip, and the switcher rebuilds the D3DRM device
      // after each frame: scr_scifi made 5 Flips and 6 devices in 120000
      // batches and every capture was a cleared target. At 2 ms it makes 2120
      // Flips on 3 devices. (D3DRM-SCR-DEFAULT-CLOCK-UNIFORM-20261011)
      // Native catalog: no guest payload is needed until Preview launches a saver.
      screensavers: { watApp: 'scrsave' },
      scr_architec: { exe: 'binaries/screensavers/ARCHITEC.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, files: [
        'binaries/screensavers/ARCHITEC.SCN',
        'binaries/screensavers/AR_MESH.X',
        'binaries/screensavers/AR_TEXTU.GIF',
        'binaries/screensavers/AR_WALLP.GIF',
        'binaries/screensavers/AR_WALLP.PAL',
        'binaries/screensavers/AR_WVLFT.BMP',
        'binaries/screensavers/AR_WVLIN.GIF',
      ] },
      scr_cathy:    { exe: 'binaries/screensavers/CATHY.SCR', args: '/s' },
      scr_cityscap: { exe: 'binaries/screensavers/CITYSCAP.SCR', args: '/s' },
      scr_corbis:   { exe: 'binaries/screensavers/CORBIS.SCR', args: '/s', requiredFiles: true,
        files: plus98ThemeFrames('CP_SCN', 16, 'corbis') },
      scr_doonbury: { exe: 'binaries/screensavers/DOONBURY.SCR', args: '/s' },
      scr_fallingl: { exe: 'binaries/screensavers/FALLINGL.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: screenSaverFiles([
        'FALLINGL.SCN', 'LEAF.X', 'LEAF1.GIF', 'LEAF2.GIF', 'LEAF2.X', 'LEAVES.GIF',
      ]) },
      scr_fashion:  { exe: 'binaries/screensavers/FASHION.SCR', args: '/s', requiredFiles: true,
        files: plus98ThemeFrames('FA_SCN', 13, 'fashion') },
      scr_foxtrot:  { exe: 'binaries/screensavers/FOXTROT.SCR', args: '/s' },
      scr_ga_saver: { exe: 'binaries/screensavers/GA_SAVER.SCR', args: '/s' },
      scr_geometry: { exe: 'binaries/screensavers/GEOMETRY.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: screenSaverFiles([
        'GEOMETRY.SCN', 'GE_BACK.GIF', 'GE_MESH1.X', 'GE_MESH2.X',
      ]) },
      scr_horror:   { exe: 'binaries/screensavers/HORROR.SCR', args: '/s', requiredFiles: true,
        files: plus98ThemeFrames('HO_SCR', 15, 'horror') },
      scr_jazz:     { exe: 'binaries/screensavers/JAZZ.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: screenSaverFiles([
        'JAZZ.SCN', 'JA_NOTE2.X', 'JA_NOTE4.X',
      ]) },
      scr_oasaver:  { exe: 'binaries/screensavers/OASAVER.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: organicArtSceneFiles },
      scr_peanuts:  { exe: 'binaries/screensavers/PEANUTS.SCR', args: '/s' },
      scr_phodisc:  { exe: 'binaries/screensavers/PHODISC.SCR', args: '/s' },
      scr_rockroll: { exe: 'binaries/screensavers/ROCKROLL.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: screenSaverFiles([
        'ROCKROLL.SCN', 'RO_GIT.X', 'RO_PICK.X', 'RO_BACK.GIF', 'RO_TEX01.GIF',
        'RO_WVLIN.GIF', 'RO_WALLP.PAL',
      ]) },
      scr_scifi:    { exe: 'binaries/screensavers/SCIFI.SCR', args: '/s', presentCap: 60, cliTickMsPerBatch: 2, requiredFiles: true, files: screenSaverFiles([
        'SCIFI.SCN', 'SF_BACK.GIF', 'SF_BIRD.GIF', 'SF_PINCE.X',
      ]) },
      scr_win98:    { exe: 'binaries/screensavers/WIN98.SCR', args: '/s' },
      scr_wotravel: { exe: 'binaries/screensavers/WOTRAVEL.SCR', args: '/s', requiredFiles: true,
        files: plus98ThemeFrames('WO_SCN', 14, 'wotravel') },
    };

  // The Screen Savers applet has no payload of its own: Preview hands a .SCR
  // name to ShellExecute, which resolves it to one of these entries. None of
  // them is listed on the desktop, so the deploy only ships their files because
  // the applet names them here (test/test-deploy-screensaver-assets.js).
  APPS.screensavers.launches = Object.keys(APPS).filter(id => id.startsWith('scr_'));

  // DOS programs, run by the toy VM in a window of their own (lib/dos-app.js,
  // docs/dos-on-desktop.md) rather than as a Win32 guest. `exe` and `files`
  // keep their usual meaning -- what is fetched -- so every registry tool still
  // sees real paths; `dos.root` is the directory mounted as C:\ (each file at
  // its path below it). Original shareware, freeware and demonstration
  // releases; Rome's promotional slideshow has no established redistribution
  // grant and stays local (docs/re-notes/dos-rome-demo.md). Sources and
  // SHA-256 in test/binaries/SOURCES.md and per-title notes. File
  // lists: tools/toyvm/dos-app-files.js ROOT EXE.
  //
  // `mips`/`cpu` are the emulated machine, named on each entry measured per
  // title (docs/dos-on-desktop.md "Machine speed per title"); one that names
  // neither is the 10 MIPS 386 default. Every guest clock derives from mips,
  // so a timer-paced game keeps its speed at any setting and only draws more
  // of its frames. 10 MIPS 386 unless more MIPS drew more frames; 486 where
  // the period machine was one and it cost the host no more than 386.
  function dosApp(root, exe, names, dos) {
    return { exe: `${root}/${exe}`, requiredFiles: true,
      files: names.map(n => `${root}/${n}`), dos: { root, ...dos } };
  }
  APPS.dos_keen1 = dosApp('binaries/dos-games/keen1/game', 'KEEN1.EXE', ["CATALOG.EXE", "DEALERS.EXE", "EGAHEAD.CK1", "EGALATCH.CK1", "EGASPRIT.CK1", "ENDTEXT.CK1", "FINALE.CK1", "HELPTEXT.CK1", "LEVEL01.CK1", "LEVEL02.CK1", "LEVEL03.CK1", "LEVEL04.CK1", "LEVEL05.CK1", "LEVEL06.CK1", "LEVEL07.CK1", "LEVEL08.CK1", "LEVEL09.CK1", "LEVEL10.CK1", "LEVEL11.CK1", "LEVEL12.CK1", "LEVEL13.CK1", "LEVEL14.CK1", "LEVEL15.CK1", "LEVEL16.CK1", "LEVEL80.CK1", "LEVEL81.CK1", "LEVEL90.CK1", "PREVIEW2.CK1", "PREVIEW3.CK1", "PREVIEWS.CK1", "SOUNDS.CK1", "STORYTXT.CK1"], { args: '', mips: 10, cpu: 386 });
  APPS.dos_wolf3d = dosApp('binaries/dos-games/wolf3d/game', 'WOLF3D.EXE', ["AUDIOHED.WL1", "AUDIOT.WL1", "GAMEMAPS.WL1", "MAPHEAD.WL1", "VGADICT.WL1", "VGAGRAPH.WL1", "VGAHEAD.WL1", "VSWAP.WL1"], { args: '', mips: 10, cpu: 386,
    // Turns by INT 33h AX=0Bh mickeys, so the pointer is captured (absolute
    // mode stopped turning at the canvas edge). 1/16 degree per mickey at the
    // default mouse sensitivity: 3.6 makes 400 px of a 640-px window about 90
    // degrees, the same as the other shooters (docs/dos-on-desktop.md).
    mouse: 'lock', mouseScale: 3.6 });
  APPS.dos_doom = dosApp('binaries/dos-games/doom/game/DOOMS', 'DOOM.EXE', ["DM.EXE", "DOOM1.WAD", "DWANGO.EXE", "DWANGO.STR", "IPXSETUP.EXE", "MODEM.CFG", "MODEM.NUM", "MODEM.STR", "SERSETUP.EXE", "SETUP.EXE"], { args: '',
    // What SETUP.EXE writes after "Sound Blaster" for music and effects. DOOM
    // loads its built-in defaults first and then overrides only the lines this
    // file has, so the sound lines are all it needs. IRQ 7 is the line the
    // toy VM's card raises (SB_IRQ_VEC in tools/toyvm/dos.js); 544 = 0x220.
    config: { 'DEFAULT.CFG': 'snd_musicdevice\t\t3\r\nsnd_sfxdevice\t\t3\r\nsnd_sbport\t\t544\r\nsnd_sbirq\t\t7\r\nsnd_sbdma\t\t1\r\nsnd_channels\t\t3\r\n' },
    // A 486DX2-66-class machine rather than the 10 MIPS default. DOOM paces
    // its game logic at 35 Hz tics off the PIT, so speed only changes how many
    // of those tics it can draw: 13 changed fps in play at 10, 25.5 at 20,
    // 31 at 30. 20 leaves the host headroom (box: 0.40 s of CPU per guest s
    // headless, ~0.6 s in Chrome); asking more than a host has slows the guest
    // clock and the sound, not just the picture. See docs/re-notes/dos-doom.md.
    mips: 20, cpu: 486,
    // Mickeys from INT 33h AX=0Bh, so the pointer is captured. At its default
    // mouse_sensitivity 5 a mickey turns 8/65536 of a circle: 8192 per turn,
    // so 5 makes 400 px of a 640-px window 88 degrees.
    mouse: 'lock', mouseScale: 5 });
  APPS.dos_jill1 = dosApp('binaries/dos-games/jill1/game', 'JJFILE1.EXE', ["0.DEM", "1.DEM", "1.JN1", "2.DEM", "2.JN1", "3.JN1", "4.JN1", "50.JN1", "6.JN1", "9.JN1", "AUDIO.EPC", "CATALOG.EXE", "DAN.DDT", "END1.MAC", "FUNKY.DDT", "HELPME.EXE", "INTRO.JN1", "IT.DDT", "JILL.BAT", "JILL.DMA", "JILL1.CFG", "JILL1.SHA", "JILL1.VCL", "JJFILE0.EXE", "JJFILEA.BAT", "JJFILEB.BAT", "JN1DEMO.MAC", "JUPITER.DDT", "MAP.JN1", "OMINOUS.DDT", "SEVEN.DDT", "SPIDERS.DDT", "STEALTH.DDT", "ZEPPELIN.DDT"], { args: '', mips: 10, cpu: 386 });
  APPS.dos_scorch = dosApp('binaries/dos-games/scorch/game', 'SCORCH.EXE', ["FIX.BAT", "ICE001.MTN", "ICE002.MTN", "ICE003.MTN", "ROCK001.MTN", "ROCK002.MTN", "ROCK003.MTN", "ROCK004.MTN", "ROCK005.MTN", "ROCK006.MTN", "SNOW001.MTN", "TALK1.CFG", "TALK2.CFG"], { args: '', mips: 10, cpu: 386,
    // Steers its own cursor from INT 33h AX=0Bh mickeys and sets no range, so
    // the pointer is captured and sends motion (docs/re-notes/dos-scorch.md).
    // Its cursor moves 0.25 px per mickey across, 0.5 down at the default
    // Mouse Rate 0.5; twice the standard mickeys keep it under the hand.
    mouse: 'lock', mouseScale: 2 });
  APPS.dos_lemmings = dosApp('binaries/dos-games/lemmings-demo/game', 'VGAL.EXE', ["ADLIB.DAT", "CGAGR0.DAT", "CGAGR3.DAT", "CGAL.EXE", "CGALEMMI.BAT", "CGAMAIN.DAT", "CLOSING.EXE", "GROUND0O.DAT", "GROUND3O.DAT", "HELP.BAT", "INSTALL.BAT", "LEMMINGS.BAT", "LEVEL000.DAT", "MAIN.DAT", "ODDTABLE.DAT", "OPENING.EXE", "TANDYSND.DAT", "TGAL.EXE", "TGALEMMI.EXE", "TGAMAIN.DAT", "VGAGR0.DAT", "VGAGR3.DAT", "VGALEMMI.BAT"], { args: '/v', mips: 10, cpu: 386 });
  APPS.dos_tyrian2000 = dosApp('binaries/dos-games/tyrian2000/game', 'tyrian.exe', ["CUBETXT1.DAT", "CUBETXT2.DAT", "CUBETXT3.DAT", "CUBETXT4.DAT", "CUBETXT5.DAT", "DEMO.1", "DEMO.2", "DEMO.3", "DEMO.4", "DEMO.5", "DPMI16BI.OVL", "ESTSC.SHP", "EXITMSG.BIN", "LEVELS1.DAT", "LEVELS2.DAT", "LEVELS3.DAT", "LEVELS4.DAT", "LEVELS5.DAT", "LOUDNESS.AWE", "MUSIC.MUS", "NEWSH#.SHP", "NEWSH$.SHP", "NEWSH%.SHP", "NEWSH'.SHP", "NEWSH(.SHP", "NEWSH0.SHP", "NEWSH1.SHP", "NEWSH2.SHP", "NEWSH3.SHP", "NEWSH4.SHP", "NEWSH5.SHP", "NEWSH6.SHP", "NEWSH7.SHP", "NEWSH8.SHP", "NEWSH9.SHP", "NEWSH@.SHP", "NEWSHA.SHP", "NEWSHB.SHP", "NEWSHC.SHP", "NEWSHD.SHP", "NEWSHE.SHP", "NEWSHF.SHP", "NEWSHG.SHP", "NEWSHH.SHP", "NEWSHI.SHP", "NEWSHJ.SHP", "NEWSHK.SHP", "NEWSHL.SHP", "NEWSHM.SHP", "NEWSHN.SHP", "NEWSHO.SHP", "NEWSHP.SHP", "NEWSHQ.SHP", "NEWSHR.SHP", "NEWSHS.SHP", "NEWSHT.SHP", "NEWSHU.SHP", "NEWSHV.SHP", "NEWSH^.SHP", "NEWSH~.SHP", "PALETTE.DAT", "RTM.EXE", "SETUP.BOX", "SETUP.EXE", "SHAPES).DAT", "SHAPESW.DAT", "SHAPESX.DAT", "SHAPESY.DAT", "SHAPESZ.DAT", "SHIPEDIT.EXE", "SHIPEDIT.PCX", "TSHP2.PCX", "TYREND.ANM", "TYRIAN.CDT", "TYRIAN.CFG", "TYRIAN.HDT", "TYRIAN.PIC", "TYRIAN.SHP", "TYRIAN.SND", "TYRIAN1.LVL", "TYRIAN2.LVL", "TYRIAN3.LVL", "TYRIAN4.LVL", "TYRIAN5.LVL", "USER.SHP", "USER1.SHP", "USER2.SHP", "VOICES.SND", "VOICESC.SND", "file0001.exe", "tyrian.sav", "tyrian2.exe", "tyrianc.shp"], { args: '',
    // Paced at its own ~35 fps, which 10 MIPS could not hold (22.5 changed
    // fps in play, so the game ran slow); 20 holds 35. 486 costs the host
    // 22% less than 386 for the same frames (166 vs 212 ms per guest s).
    // uop 'loopfn': the toy VM's µop loop functions (lib/dos-app.js uopSpec),
    // on for this game only. Its blend loops run long and unpatched, so they
    // pay back their builds: in play -39% host instructions against L1 (sixth
    // round) and -32.5% host CPU through this entry (box, run 20261213-dos-apps),
    // guest RAM, dispatch count and frames identical; DOOM loses 6% with them
    // (docs/toyvm-jit-levers.md sixth round, re-notes/dos-tyrian2000.md).
    mips: 20, cpu: 486, uop: 'loopfn' });
  APPS.dos_epic_pinball = dosApp('binaries/dos-games/epic-pinball/game', 'PINBALL.EXE', ["CONFIG.PIN", "END.PIN", "EP1.DAT", "EP1.EXE", "EP2.DAT", "EP3.DAT", "EP4.DAT", "EP5.DAT", "EP6.DAT", "EP7.DAT", "EP8.DAT", "HELPME.EXE", "HISCORE.PIN", "ID1.DAT", "ID2.DAT", "ID3.DAT", "ID4.DAT", "ID5.DAT", "ID6.DAT", "ID7.DAT", "ID8.DAT", "INTRO.PIN", "ORDER.EXE", "ORDER.TFP", "PIN01.TFP", "SETUP.EXE", "SFX0.PIN", "SFX1.PIN", "SONG0.PSM", "SONG00.PSM", "SONG1.PSM"], { args: '', mips: 10, cpu: 386 });
  APPS.dos_omf2097 = dosApp('binaries/dos-games/omf2097-21/game', 'OMF.EXE', ["ALTPALS.DAT", "ARENA0.BK", "ARENA0.PSM", "ARENA1.BK", "ARENA1.PSM", "ARENA2.BK", "ARENA2.PSM", "ARENA3.BK", "ARENA3.PSM", "ARENA4.BK", "ARENA4.PSM", "CHARSMAL.DAT", "CREDITS.BK", "DOS4GW.EXE", "END.BK", "END.PSM", "END1.BK", "END2.BK", "ENGLISH.DAT", "FIGHTR0.AF", "FIGHTR1.AF", "FIGHTR10.AF", "FIGHTR2.AF", "FIGHTR3.AF", "FIGHTR4.AF", "FIGHTR5.AF", "FIGHTR6.AF", "FIGHTR7.AF", "FIGHTR8.AF", "FIGHTR9.AF", "FILE0001.EXE", "GERMAN.DAT", "GRAPHCHR.DAT", "HELPME.EXE", "INTRO.BK", "KATUSHAI.BK", "KATUSHAI.PIC", "KATUSHAI.TRN", "MAIN.BK", "MASTER.DAT", "MDRV000R.MUS", "MDRV001R.MUS", "MDRV003R.MUS", "MDRV004R.MUS", "MDRV005R.MUS", "MECHLAB.BK", "MELEE.BK", "MENU.PSM", "NETARENA.EXE", "NETARENA.PCX", "NETEPIC.BBS", "NETEPIC.PCX", "NETFONT1.PCX", "NETFONT2.PCX", "NETIPX.EXE", "NETMEGA.PCX", "NETMODEM.EXE", "NETSET.PCX", "NETTERM.EXE", "NETTERM.INT", "NEWSROOM.BK", "NORTH_AM.BK", "NORTH_AM.PIC", "NORTH_AM.TRN", "OMF-END.BIN", "OMF_END.BIN", "ORDER.EXE", "PLAYERS.PIC", "RANDOM.DAT", "SETUP.BOX", "SETUP.CFG", "SETUP.EXE", "SETUP.INT", "SOUNDS.DAT", "VS.BK", "WAR.BK", "WAR.PIC", "WAR.TRN", "WORLD.BK", "WORLD.PIC", "WORLD.TRN"], { args: '' });
  // Second batch (docs/dos-on-desktop.md). Keen 4 is the EGA shareware v1.4.
  APPS.dos_keen4 = dosApp('binaries/dos-games/keen4/game', 'KEEN4E.EXE', ["AUDIO.CK4", "CATALOG.EXE", "DEALERS.EXE", "EGAGRAPH.CK4", "GAMEMAPS.CK4"], { args: '', mips: 10, cpu: 386 });
  // Heretic shareware 1.2: DOOM's engine and DOOM's config format, so the same
  // SETUP-written sound lines (re-notes/dos-heretic.md). A 10 MIPS 486: like
  // DOOM it draws more of its 35 Hz tics with more MIPS (13 changed fps at
  // 10, 17.7 at 15, 23.4 at 20), but it costs the host about twice what DOOM
  // does, and at 15 Chrome on the bench box fell behind (14.1 achieved, 35%
  // headroom). 486 costs 10% less than 386 here.
  APPS.dos_heretic = dosApp('binaries/dos-games/heretic/game', 'HERETIC.EXE', ["DM.EXE", "DWANGO.EXE", "DWANGO.SRV", "DWANGO.STR", "HERETIC1.WAD", "IPXSETUP.EXE", "MODEM.CFG", "MODEM.NUM", "MODEM.STR", "SERSETUP.EXE", "SETUP.EXE", "VIOHT.EXE"], { args: '',
    config: { 'HERETIC.CFG': 'snd_musicdevice\t\t3\r\nsnd_sfxdevice\t\t3\r\nsnd_sbport\t\t544\r\nsnd_sbirq\t\t7\r\nsnd_sbdma\t\t1\r\nsnd_channels\t\t8\r\n' }, mips: 10, cpu: 486,
    // DOOM's mouse code: 8192 mickeys a turn at mouse_sensitivity 5.
    mouse: 'lock', mouseScale: 5 });
  // Duke Nukem 3D shareware 1.3d (Build). DUKE3D.CFG is what SETUP writes for
  // "Screen Buffered" 320x200 (mode 13h; the VESA 2.0 mode needs a linear
  // frame buffer the toy VM's VBE 1.2 does not offer) and a Sound Blaster 16
  // at 220h/IRQ 7/DMA 1/5 for effects and music.
  APPS.dos_duke3d = dosApp('binaries/dos-games/duke3d/game', 'DUKE3D.EXE', ["COMMIT.EXE", "DEFS.CON", "DEMO1.DMO", "DEMO2.DMO", "DEMO3.DMO", "DN3DHELP.EXE", "DUKE.RTS", "DUKE3D.GRP", "GAME.CON", "MODEM.PCK", "SETMAIN.EXE", "SETUP.EXE", "ULTRAMID.INI", "USER.CON"], { args: '',
    config: { 'DUKE3D.CFG': [
      '[Setup]', 'SetupVersion = "1.3D"', '[Screen Setup]', 'ScreenMode = 2', 'ScreenWidth = 320', 'ScreenHeight = 200',
      'Shadows = 1', 'Environment = ""', 'Detail = 1', 'Tilt = 1', 'Messages = 1', 'Out = 0', 'ScreenSize = 8', 'ScreenGamma = 0',
      '[Sound Setup]', 'FXDevice = 0', 'MusicDevice = 0', 'FXVolume = 220', 'MusicVolume = 200', 'NumVoices = 8', 'NumChannels = 2',
      'NumBits = 16', 'MixRate = 22000', 'MidiPort = 0x330', 'BlasterAddress = 0x220', 'BlasterType = 6', 'BlasterInterrupt = 7',
      'BlasterDma8 = 1', 'BlasterDma16 = 5', 'BlasterEmu = 0x620', 'ReverseStereo = 0', 'SoundToggle = 1', 'VoiceToggle = 1',
      'AmbienceToggle = 1', 'MusicToggle = 1',
      // The game maps no key a [KeyDefinitions] line does not name, so this is
      // SETUP 1.3D's own default section verbatim (re-notes/dos-duke3d.md).
      '[KeyDefinitions]',
      ...[['Move_Forward', 'Up', 'Kpad8'], ['Move_Backward', 'Down', 'Kpad2'], ['Turn_Left', 'Left', 'Kpad4'],
        ['Turn_Right', 'Right', 'KPad6'], ['Strafe', 'LAlt', 'RAlt'], ['Fire', 'LCtrl', 'RCtrl'], ['Open', 'Space', ''],
        ['Run', 'LShift', 'RShift'], ['AutoRun', 'CapLck', ''], ['Jump', 'A', '/'], ['Crouch', 'Z', ''],
        ['Look_Up', 'PgUp', 'Kpad9'], ['Look_Down', 'PgDn', 'Kpad3'], ['Look_Left', 'Insert', 'Kpad0'],
        ['Look_Right', 'Delete', 'Kpad.'], ['Strafe_Left', ',', ''], ['Strafe_Right', '.', ''], ['Aim_Up', 'Home', 'KPad7'],
        ['Aim_Down', 'End', 'Kpad1'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [`Weapon_${n}`, String(n % 10), '']),
        ['Inventory', 'Enter', 'KpdEnt'], ['Inventory_Left', '[', ''], ['Inventory_Right', ']', ''], ['Holo_Duke', 'H', ''],
        ['Jetpack', 'J', ''], ['NightVision', 'N', ''], ['MedKit', 'M', ''], ['TurnAround', 'BakSpc', ''],
        ['SendMessage', 'T', ''], ['Map', 'Tab', ''], ['Shrink_Screen', '-', 'Kpad-'], ['Enlarge_Screen', '=', 'Kpad+'],
        ['Center_View', 'KPad5', ''], ['Holster_Weapon', 'ScrLck', ''], ['Show_Opponents_Weapon', 'W', ''],
        ['Map_Follow_Mode', 'F', ''], ['See_Coop_View', 'K', ''], ['Mouse_Aiming', 'U', ''], ['Toggle_Crosshair', 'I', ''],
        ['Steroids', 'R', ''], ['Quick_Kick', '`', ''], ['Next_Weapon', "'", ''], ['Previous_Weapon', ';', '']]
        .map(([fn, a, b]) => `${fn} = "${a}" "${b}"`),
      // "Keyboard and Mouse": SETUP 1.3D's own [Controls] mouse lines for that
      // choice. ControllerType 0 (keyboard only) never calls INT 33h at all.
      '[Controls]', 'ControllerType = 1', 'MouseAiming = 0', 'MouseSensitivity = 32768',
      'MouseButton0 = "Fire"', 'MouseButtonClicked0 = ""', 'MouseButton1 = "Strafe"', 'MouseButtonClicked1 = "Open"',
      'MouseButton2 = "Move_Forward"', 'MouseButtonClicked2 = ""',
      'MouseAnalogAxes0 = "analog_turning"', 'MouseDigitalAxes0_0 = ""', 'MouseDigitalAxes0_1 = ""', 'MouseAnalogScale0 = 65536',
      'MouseAnalogAxes1 = "analog_moving"', 'MouseDigitalAxes1_0 = ""', 'MouseDigitalAxes1_1 = ""', 'MouseAnalogScale1 = 65536',
      ''].join('\r\n') },
    // A 486 because Build needs one: on the 386 model the game sits at
    // "Loading palette/lookups" in text mode forever (it executes 486-only
    // instructions; the decoder refuses them on a 386). 30 MIPS: the M1
    // laptop's Chrome holds it with a third of each second spare (22 changed
    // fps in play, 5 at 10). The game clock is the PIT: holding Left for 2 guest
    // seconds turns the same angle at 10 and 25 (docs/dos-on-desktop.md, Machine speed).
    // Mickeys from INT 33h AX=0Bh (with the "Keyboard and Mouse" lines
    // above). At MouseSensitivity 32768 a mickey turns 1.125 of 2048 angle
    // units (1820 a turn), so 1.15 makes 400 px of a 640-px window 91 degrees.
    mouse: 'lock', mouseScale: 1.15, mips: 30, cpu: 486 });
  // Cosmo's Cosmic Adventure ep. 1 and Duke Nukem II: Apogee EGA shareware,
  // AdLib and PC speaker, nothing to configure (re-notes/dos-apogee-ega.md).
  APPS.dos_cosmo1 = dosApp('binaries/dos-games/cosmo1/game', 'COSMO1.EXE', ["CATALOG.EXE", "COSMO1.STN", "COSMO1.VOL", "DEALERS.EXE"], { args: '', mips: 10, cpu: 386 });
  // Duke II drew 15.6 changed fps at 10 MIPS and holds its own ~17.5 from
  // 20; 486 costs the host less than 386 there (182 vs 204 ms per guest s).
  APPS.dos_duke2 = dosApp('binaries/dos-games/duke2/game', 'NUKEM2.EXE', ["CATALOG.EXE", "DEALERS.EXE", "DN2-HELP.EXE", "NUKEM2.CMP", "NUKEM2.F1", "NUKEM2.F2", "NUKEM2.F3", "NUKEM2.F4", "NUKEM2.F5"], { args: '', mips: 20, cpu: 486 });
  // Blake Stone: Aliens of Gold shareware 2.1 (Wolf3D engine; AdLib). 10 MIPS
  // 386: 15 and 20 add 13% and 23% frames (17.3 -> 19.5 -> 21.3) for 55-70%
  // more host time.
  APPS.dos_blakestone = dosApp('binaries/dos-games/blakestone/game', 'BS_AOG.EXE', ["AUDIOHED.BS1", "AUDIOT.BS1", "BS-HELP.EXE", "BSTONE.BAT", "CATALOG.EXE", "DEALERS.EXE", "IANIM.BS1", "JAMERR.EXE", "JM_ERROR.H", "MAPHEAD.BS1", "MAPTEMP.BS1", "SANIM.BS1", "SETBLAST.EXE", "VGADICT.BS1", "VGAGRAPH.BS1", "VGAHEAD.BS1", "VSWAP.BS1"], { args: '', mips: 10, cpu: 386,
    // Wolf3D's mouse code: 5760 AX=0Bh mickeys a turn at the default
    // sensitivity; 3.6 makes 400 px of a 640-px window 90 degrees.
    mouse: 'lock', mouseScale: 3.6 });
  // Rise of the Triad shareware 1.3. The shipped SOUND.ROT has music and
  // effects off; this one is what SNDSETUP writes for a Sound Blaster 16 at
  // 220h/IRQ 7/DMA 1/5 for both (re-notes/dos-rott.md). A 20 MIPS 486: 10.9
  // changed fps in play at 10, 15 at 15, 21 at 20; since the toy VM's
  // 2026-12-12 speedups 20 keeps 69% headroom in Chrome on the bench box
  // (25: 59%), as DOOM does at 20.
  APPS.dos_rott = dosApp('binaries/dos-games/rott/game', 'ROTT.EXE', ["3DRCAT.EXE", "BATTLE.ROT", "CATALOG.EXE", "CONFIG.ROT", "DEALERS.EXE", "DEMO1_3.DMO", "DEMO2_3.DMO", "DEMO3_3.DMO", "DEMO4_3.DMO", "HUNTBGIN.RTC", "HUNTBGIN.RTL", "HUNTBGIN.WAD", "MODEM.PCK", "README.EXE", "REMOTE1.RTS", "ROTTHELP.EXE", "ROTTIPX.EXE", "ROTTSER.EXE", "SCORES.ROT", "SETUP.EXE", "SETUP.ROT", "SNDSETUP.EXE", "SWCBBS.EXE"], { args: '',
    config: { 'SOUND.ROT': ['Version            13', 'MusicMode          2', 'FXMode             2', 'MusicVolume      196',
      'FXVolume         196', 'NumVoices          8', 'NumChannels        1', 'NumBits            8', 'MidiAddress        $330',
      'StereoReverse        0', 'SBType             6', 'SBPort             $220', 'SBIrq              7', 'SBDma8             1',
      'SBDma16            5', 'SBMidi             $ffffffff', 'SBEmu              $ffffffff', ''].join('\r\n') },
    // Mickeys from INT 33h AX=0Bh. At the shipped CONFIG.ROT's
    // MouseAdjustment 5 a mickey turns 0.38-0.42 of 2048 angle units (less
    // in a quick sweep), so 3.2 makes 400 px of a 640-px window 85-94 degrees.
    mouse: 'lock', mouseScale: 3.2, mips: 20, cpu: 486 });
  // Hexen 4-level demo: Heretic's config lines (re-notes/dos-hexen-demo.md).
  // A 15 MIPS 486: 9.3 changed fps in play at 10, 13.6 at 15, 17.9 at 20.
  // 15 kept 52% headroom in Chrome on the bench box (14.8 MIPS achieved);
  // 20 kept 41%, too little for a slower host.
  APPS.dos_hexen_demo = dosApp('binaries/dos-games/hexen-demo/game', 'HEXEN.EXE', ["DM.EXE", "HEXEN.WAD", "IPXSETUP.EXE", "MODEM.CFG", "MODEM.NUM", "MODEM.STR", "SERSETUP.EXE", "SETUP.EXE"], { args: '',
    config: { 'HEXEN.CFG': 'snd_musicdevice\t\t3\r\nsnd_sfxdevice\t\t3\r\nsnd_sbport\t\t544\r\nsnd_sbirq\t\t7\r\nsnd_sbdma\t\t1\r\nsnd_channels\t\t8\r\n' }, mips: 15, cpu: 486,
    // DOOM's mouse code: 8192 mickeys a turn at mouse_sensitivity 5.
    mouse: 'lock', mouseScale: 5 });
  // Third batch (docs/dos-on-desktop.md). Liero 1.33 (freeware) finds its
  // Sound Blaster only through BLASTER= (re-notes/dos-liero.md).
  APPS.dos_liero = dosApp('binaries/dos-games/liero/game', 'LIERO.EXE', ["LEVEDIT.EXE", "LIERO.CHR", "LIERO.SND", "NAMES.DAT"], { args: '',
    env: ['BLASTER=A220 I7 D1 T3'] });
  // Duke Nukem episode 1 shareware 2.0: EGA, PC speaker (re-notes/dos-duke1.md).
  APPS.dos_duke1 = dosApp('binaries/dos-games/duke1/game', 'DN1.EXE', ["ANIM0.DN1", "ANIM1.DN1", "ANIM2.DN1", "ANIM3.DN1", "ANIM4.DN1", "ANIM5.DN1", "BACK0.DN1", "BACK1.DN1", "BACK2.DN1", "BACK3.DN1", "BADGUY.DN1", "BORDER.DN1", "CREDITS.DN1", "DN.DN1", "DROP0.DN1", "DROP1.DN1", "DROP11.DN1", "DROP13.DN1", "DROP2.DN1", "DROP3.DN1", "DROP5.DN1", "DROP7.DN1", "DROP9.DN1", "DUKE.DN1", "DUKE1-B.DN1", "DUKE1.DN1", "END.DN1", "FONT1.DN1", "FONT2.DN1", "MAN0.DN1", "MAN1.DN1", "MAN2.DN1", "MAN3.DN1", "MAN4.DN1", "MY_DEMO.DN1", "NUMBERS.DN1", "OBJECT0.DN1", "OBJECT1.DN1", "OBJECT2.DN1", "SOLID0.DN1", "SOLID1.DN1", "SOLID2.DN1", "SOLID3.DN1", "WORLDAL1.DN1", "WORLDAL2.DN1", "WORLDAL3.DN1", "WORLDAL4.DN1", "WORLDAL5.DN1", "WORLDAL6.DN1", "WORLDAL7.DN1", "WORLDAL8.DN1", "WORLDAL9.DN1", "WORLDALA.DN1", "WORLDALB.DN1", "WORLDALC.DN1"], { args: '' });
  // Halloween Harry 1.2 shareware (re-notes/dos-hharry.md).
  APPS.dos_hharry = dosApp('binaries/dos-games/hharry/game', 'HH1.EXE', ["CATALOG.EXE", "DEALERS.EXE", "DT.1", "HARRY.-0", "HARRY.FAT", "HARRY.HSB", "HARRY0.-0", "HARRY1.-0", "HARRY10.-0", "HARRY11.-0", "HARRY13.-0", "HARRY14.-0", "HARRY15.-0", "HARRY2.-0", "HARRY4.-0", "HARRY5.-0", "HARRY8.-0", "HARRY9.-0", "HARRY99.-0", "HH-HELP.EXE", "INTRO.BNK", "INTRO.FAT", "MAPS.-0", "MAPS.FAT", "ORDER.BNK", "ORDER.FAT", "SFX.BNK", "SFX.FAT"], { args: '',
    env: ['BLASTER=A220 I7 D1 T3'],
    // What its own configuration screen writes for Sound Blaster + music:
    // binary, all bytes ASCII-range, so the text seed is byte-exact.
    config: { 'HARRY.CFG': '\x02\x00\x00\x00\x00\x00\x20\x02\x07\x02\x64\x00\x00\x00\x00\x00\x14\x00\x02\x01\x01\x00\x00\x00\x00\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x01\x00\x4b\x4d\x48\x50\x38\x1d\x00\x00\x00\x00\x00' } });
  // DOS/4GW (bound in). The shipped SETUP.INI already names SB 220/7/1 for
  // music and effects, so no BLASTER= is needed.
  APPS.dos_raptor = dosApp('binaries/dos-games/raptor/game', 'RAP.EXE', ["CATALOG.EXE", "DEALERS.EXE", "FILE0000.GLB", "FILE0001.GLB", "RAP-HELP.EXE", "SETUP.EXE", "SETUP.INI"], { args: '' });
  // DESCENT.EXE is not in the shareware archive: it is what the archive's own
  // RESTORE.BAT makes (4GWBIND 4GWPRO.EXE DESCENT.UBN DESCENT.EXE), bound
  // once under the toy VM -- see test/binaries/SOURCES.md.
  APPS.dos_descent = dosApp('binaries/dos-games/descent/game', 'DESCENT.EXE', ["DESCENT.B50", "DESCENT.HOG", "DESCENT.M50", "DESCENT.PHX", "DESCENT.PIG", "DESCENT2.ADV", "DESCENTG.INI", "HMIDET.386", "HMIDRV.386", "HMIMDRV.386"], { args: '',
    // A pilot who picks "Mouse" as the input device steers by INT 33h AX=0Bh
    // mickeys (the default "Keyboard only" never reads them), so the pointer
    // is captured: about 1330 mickeys a turn, and 0.85 makes 400 px of a
    // 640-px window 92 degrees (re-notes/dos-descent.md).
    mouse: 'lock', mouseScale: 0.85, mips: 25, cpu: 486 });
  // Third batch (docs/dos-on-desktop.md). Lure of the Temptress: Revolution's
  // 2003 freeware PC DOS release, VGA, AdLib music (re-notes/dos-lure.md).
  APPS.dos_lure = dosApp('binaries/dos-games/lure/game', 'Lure.exe', ["Disk1.vga", "Disk2.vga", "Disk3.vga", "Disk4.vga", "disk1.ega", "disk2.ega", "disk3.ega", "disk4.ega"], { args: '' });
  // Flight of the Amazon Queen PC demo (DOS/4GW). It asks for the music
  // device in text mode first; 2 = Sound Blaster (OPL) (re-notes/dos-fotaq-demo.md).
  APPS.dos_fotaq_demo = dosApp('binaries/dos-games/fotaq-demo/game', 'QUEEN.EXE', ["DOS4GW.EXE", "GO.BAT", "QUEEN.1"], { args: '' });
  // Original Maxis promotional slideshow, not the playable retail release.
  // Keep the child ISOVGA.EXE and every original archive member available:
  // DEMO.EXE chains to it. Recovery and scope: docs/re-notes/dos-rome-demo.md.
  APPS.dos_rome_demo = dosApp('binaries/dos-games/rome-demo/game', 'DEMO.EXE', [
    'ADLIB.MUS', 'ADLIB.OVL', 'AERIAL0.GFX', 'AERIAL1.GFX', 'AERIAL2.GFX',
    'ARENA.GFX', 'BRITLOSE.GFX', 'CLEO.GFX', 'E.MSG', 'ISOBRIT1.GFX',
    'ISOBRIT2.GFX', 'ISOCHARS.GFX', 'ISOEGYP1.GFX', 'ISOHERC1.GFX',
    'ISOMAP.DTA', 'ISOROME2.GFX', 'ISOVGA.EXE', 'MAXIS.GFX', 'MEN.GFX',
    'MEN2.GFX', 'PAGE1.GFX', 'PAGE2.GFX', 'PAGE3.GFX', 'PAGE4.GFX',
    'PAGE5.GFX', 'PLAYER.BIN', 'RULES.PRG', 'SCREEN.GFX', 'SURROUND.GFX',
    'SYSREQ.GFX', 'TITLE.GFX', 'WINALL.GFX',
  ], { args: '', mips: 10, cpu: 386 });
  // The Elder Scrolls: Arena 1.06, Bethesda's 2004 freeware release. The
  // arguments are the release's own ARENA.BAT: SB 220h/IRQ 7/DMA 1 for
  // effects and SB FM for music (re-notes/dos-arena.md).
  APPS.dos_arena = dosApp('binaries/dos-games/arena/game/ARENA', 'A.EXE', ["2651.GLD", "39300577.MIF", "39699021.MIF", "39950681.MIF", "40181409.MIF", "40370128.MIF", "40516921.MIF", "40642738.MIF", "40852494.MIF", "41229981.MIF", "41418704.MIF", "41649375.MIF", "42026882.MIF", "42068779.MIF", "42110737.MIF", "42194658.MIF", "42488253.MIF", "ADLIBG.ADV", "ALGDIG.ADV", "ARENA.BAT", "ARENAFNT.DAT", "ARIADIG.ADV", "ARIAXMID.ADV", "ARTFACT1.DAT", "ARTFACT2.DAT", "AUTOMAP.00", "Arrows.cif", "BOOTEXEC.CPY", "BS5.MIF", "CHAOSVSN.FLC", "CHARFNT.DAT", "CHARSHT.COL", "CHARSPEL.DAT", "CHARSPEL.IMG", "CITYDATA.00", "CITYDATA.64", "CITYDATA.65", "CITYINTR", "CITYTXT", "CLASSES.DAT", "CONFIG.CPY", "Crystal3.inf", "DAYTIME.COL", "DISKS.BAK", "DREARY.COL", "END01.FLC", "END02.FLC", "EQUIP.DAT", "FOG.LGT", "FONT4.DAT", "FONT_A.DAT", "FONT_B.DAT", "FONT_C.DAT", "FONT_D.DAT", "FONT_S.DAT", "GENMIDI.ADV", "GF1DIGI.ADV", "GF1MIDI.ADV", "GLOBAL.BSA", "GM1.BNK", "GM2.BNK", "GUARD.DAT", "IMPPAL.MIF", "IMPPAL1.INF", "IMPPAL2.INF", "IMPPAL3.INF", "IMPPAL4.INF", "INSTALL.EXE", "JAGAR.FLC", "JAGARDTH.FLC", "JAGRSHLD.FLC", "JAGTEMP.DAT", "KING.FLC", "LAVAANI.RCI", "LOG.00", "LOG.65", "MAGE.CEL", "MAPBTNS.MNU", "MORPH.FLC", "MT1.BNK", "MT2.BNK", "MT32MPU.ADV", "MUGUILD.DAT", "NAMECHNK.DAT", "NAMES.DAT", "NAMES2.DAT", "NORMAL.LGT", "PAL.COL", "PASDIG.ADV", "PASFM.ADV", "PASOPL.ADV", "POINTER1.DAT", "RANDOM1.MIF", "ROGUE.CEL", "SAMPLE.AD", "SBDIG.ADV", "SBFM.ADV", "SBP1FM.ADV", "SBP2FM.ADV", "SBPDIG.ADV", "SCROLL.FLC", "SCROLL03.IMG", "SELLING.DAT", "SOUND.CFG", "SPELLS.00", "SPELLS.64", "SPELLS.65", "SPELLS.LST", "SPELLSG.00", "SPELLSG.64", "SPPARTS.RCI", "START.MIF", "STARTGAM.MNU", "STATES.00", "STATES.64", "STATES.65", "Spellsg.01", "Spellsg.02", "Spellsg.03", "Spellsg.04", "Spellsg.05", "Spellsg.06", "Spellsg.07", "Spellsg.08", "Spellsg.09", "Spellsg.65", "TAMRIEL.MNU", "TAVERN.DAT", "TEENYFNT.DAT", "TEMPLATE.DAT", "TITLE.IMG", "ULTRAMID.EXE", "ULTRAMID.INI", "VILPAL3.MIF", "VISION.FLC", "WARHAFT.FLC", "WARRIOR.CEL", "WATERANI.RCI", "WILD001.00", "WILD002.00", "WILD003.00", "WILD004.00", "WINGAME.XFM", "mouse.exe"],
    { args: '-sa:220 -si:7 -sd:1 -ma:220 -mq:7 -md:1 -ssbdig.adv -msbfm.adv' });
  // Quake 1.06 shareware: DJGPP v2 under CWSDPMI, which turns paging on, so
  // it runs on the compiled paged path (fix 30). 15 MIPS: M1 Chrome holds it
  // with 30% to spare (22 host MIPS); 20 left 12%. BLASTER=
  // needs H5: Quake plays 16-bit samples on H, or on D (an 8-bit channel the
  // card's 16-bit side does not read) when H is missing. -nocdaudio skips
  // the "MSCDEX not loaded" key wait (re-notes/dos-quake.md).
  APPS.dos_quake = dosApp('binaries/dos-games/quake/game', 'QUAKE.EXE', ["CWSDPMI.EXE", "ID1/PAK0.PAK", "GENVXD.DLL", "HELP.TXT", "LICINFO.TXT", "MGENVXD.VXD", "ORDER.TXT", "PDIPX.COM", "Q95.BAT", "QLAUNCH.EXE", "READV106.TXT", "QUAKEUDP.DLL", "README.TXT", "SLICNSE.TXT", "TECHINFO.TXT"], { args: '-nocdaudio',
    env: ['BLASTER=A220 I7 D1 H5 T6'], mips: 15, cpu: 386 });
  // Death Rally 1.1 shareware: PMODE/W, SB from the shipped DR.CFG. Needed the
  // 32-bit offset fix in $off_add (re-notes/dos-deathrally.md). A 40 MIPS
  // 486: races draw 16 changed fps (3 at 10, where the first lap took over 48
  // guest s against 19-27 at 20-40); the M1's Chrome keeps ~80% of each second.
  APPS.dos_deathrally = dosApp('binaries/dos-games/deathrally/game', 'RALLY.EXE', ["DR.CFG", "ENGINE.BPA", "IBFILES.BPA", "MENU.BPA", "MUSICS.BPA", "SETUP.EXE", "TR4.BPA", "TR7.BPA", "TR9.BPA"], { args: '', mips: 40, cpu: 486 });
  // Command & Conquer DOS demo: DOS/4GW Professional with its VMM. SETUP
  // needs the CD to write CONQUER.INI, so it is seeded (sound Card=0: any
  // HMI card id fails before the driver loads; re-notes/dos-cc-demo.md).
  // 25 MIPS on the compiled paged path (fixes 30-31): M1 Chrome 48% spare
  // (20: 50%, 30: 38%).
  APPS.dos_cc_demo = dosApp('binaries/dos-games/cc-demo/game', 'C&C.EXE', ["AUD.MIX", "DEMO.MIX", "DEMOL.MIX", "DEMOMAN.TXT", "GAME.DAT", "HMIDET.386", "HMIDRV.386", "MAP1.AUD", "RUNGAME.EXE", "SETUP.EXE", "SETUP.MIX", "SOUNDS.MIX", "SPEECH.MIX", "WIN1.AUD"], { args: '',
    config: { 'CONQUER.INI': [
      '[Sound]', 'Card=0', 'IRQ=7', 'DMA=1', 'Port=544', 'BitsPerSample=8', 'Channels=1', 'Reverse=0', 'Speed=22050',
      '[Language]', 'Language=0', '[Intro]', 'PlayIntro=No', ''].join('\r\n') }, mips: 25, cpu: 386 });
  // Daggerfall demo: DOS/4GW Professional with its VMM; FALL.EXE z.cfg as
  // DAGGER.BAT runs it. Its menus program INT 33h 10..630 then 0..310
  // (re-notes/dos-daggerfall-demo.md).
  APPS.dos_daggerfall_demo = dosApp('binaries/dos-games/daggerfall-demo/game', 'FALL.EXE', ["512.GUS","ADLIB.MDI","ADLIBG.MDI","ADRV688.DIG","AILDRVR.LST","ARENA2/AMAP00I0.IMG","ARENA2/AMAP01I0.IMG","ARENA2/ARCH3D.BSA","ARENA2/ARROW.RAW","ARENA2/ASCR0000.ANC","ARENA2/ASCR0001.ANC","ARENA2/ASCR0002.ANC","ARENA2/ASCR0003.ANC","ARENA2/ASCR0004.ANC","ARENA2/ASCR0005.ANC","ARENA2/ASCR0006.ANC","ARENA2/ASCR0007.ANC","ARENA2/ASCR0008.ANC","ARENA2/ASCR0009.ANC","ARENA2/ASCR0010.ANC","ARENA2/ASCR0011.ANC","ARENA2/ASCR0012.ANC","ARENA2/ASCR0013.ANC","ARENA2/ASCR0014.ANC","ARENA2/ASCR0015.ANC","ARENA2/ASCR0016.ANC","ARENA2/ASCR0017.ANC","ARENA2/ASCR0018.ANC","ARENA2/ASCR0019.ANC","ARENA2/ASCR0020.ANC","ARENA2/ASCR0021.ANC","ARENA2/ASCR0022.ANC","ARENA2/ASCR0023.ANC","ARENA2/ASCR0024.ANC","ARENA2/ASCR0025.ANC","ARENA2/ASCR0026.ANC","ARENA2/ASCR0027.ANC","ARENA2/ASCR0028.ANC","ARENA2/ASCR0029.ANC","ARENA2/ASCR0030.ANC","ARENA2/ASCR0031.ANC","ARENA2/ASCR0032.ANC","ARENA2/ASCR0033.ANC","ARENA2/ASCR0034.ANC","ARENA2/ASCR0035.ANC","ARENA2/ASCR0036.ANC","ARENA2/ASCR0037.ANC","ARENA2/ASCR0038.ANC","ARENA2/ASCR0039.ANC","ARENA2/ASCR0041.ANC","ARENA2/ASCR0042.ANC","ARENA2/ASCR0128.ANC","ARENA2/ASCR0129.ANC","ARENA2/ASCR0130.ANC","ARENA2/ASCR0131.ANC","ARENA2/ASCR0132.ANC","ARENA2/ASCR0133.ANC","ARENA2/ASCR0134.ANC","ARENA2/ASCR0135.ANC","ARENA2/ASCR0136.ANC","ARENA2/ASCR0137.ANC","ARENA2/ASCR0138.ANC","ARENA2/ASCR0139.ANC","ARENA2/ASCR0140.ANC","ARENA2/ASCR0141.ANC","ARENA2/ASCR0142.ANC","ARENA2/ASCR0143.ANC","ARENA2/B0000000.RDB","ARENA2/BANK00I0.IMG","ARENA2/BEASTY00.FLC","ARENA2/BEASTY01.FLC","ARENA2/BEASTY02.FLC","ARENA2/BEASTY03.FLC","ARENA2/BEASTY04.FLC","ARENA2/BEASTY05.FLC","ARENA2/BEASTY06.FLC","ARENA2/BEASTY07.FLC","ARENA2/BEASTY08.FLC","ARENA2/BIOG00I0.IMG","ARENA2/BIOG00T0.TXT","ARENA2/BIOG01T0.TXT","ARENA2/BIOG02T0.TXT","ARENA2/BIOG03T0.TXT","ARENA2/BIOG04T0.TXT","ARENA2/BIOG05T0.TXT","ARENA2/BIOG06T0.TXT","ARENA2/BIOG07T0.TXT","ARENA2/BIOG08T0.TXT","ARENA2/BIOG09T0.TXT","ARENA2/BIOG10T0.TXT","ARENA2/BIOG11T0.TXT","ARENA2/BIOG12T0.TXT","ARENA2/BIOG13T0.TXT","ARENA2/BIOG14T0.TXT","ARENA2/BIOG15T0.TXT","ARENA2/BIOG16T0.TXT","ARENA2/BIOG17T0.TXT","ARENA2/BODY00I0.IMG","ARENA2/BODY01I0.IMG","ARENA2/BODY02I0.IMG","ARENA2/BODY03I0.IMG","ARENA2/BODY04I0.IMG","ARENA2/BODY05I0.IMG","ARENA2/BODY06I0.IMG","ARENA2/BODY07I0.IMG","ARENA2/BODY10I0.IMG","ARENA2/BODY11I0.IMG","ARENA2/BODY12I0.IMG","ARENA2/BODY13I0.IMG","ARENA2/BODY14I0.IMG","ARENA2/BODY15I0.IMG","ARENA2/BODY16I0.IMG","ARENA2/BODY17I0.IMG","ARENA2/BOOK00I0.IMG","ARENA2/BOOKS/BOK00000.TXT","ARENA2/BOOKS/BOK00001.TXT","ARENA2/BOOKS/BOK00002.TXT","ARENA2/BOOKS/BOK00003.TXT","ARENA2/BOOKS/BOK00004.TXT","ARENA2/BOOKS/BOK00005.TXT","ARENA2/BOOKS/BOK00006.TXT","ARENA2/BOOKS/BOK00007.TXT","ARENA2/BOOKS/BOK00008.TXT","ARENA2/BOOKS/BOK00009.TXT","ARENA2/BOOKS/BOK00010.TXT","ARENA2/BOOKS/BOK00011.TXT","ARENA2/BOOKS/BOK00012.TXT","ARENA2/BOOKS/BOK00013.TXT","ARENA2/BOOKS/BOK00014.TXT","ARENA2/BOOKS/BOK00015.TXT","ARENA2/BOOKS/BOK00016.TXT","ARENA2/BOOKS/BOK00017.TXT","ARENA2/BOOKS/BOK00018.TXT","ARENA2/BOOKS/BOK00019.TXT","ARENA2/BOOKS/BOK00020.TXT","ARENA2/BOOKS/BOK00021.TXT","ARENA2/BOOKS/BOK00022.TXT","ARENA2/BUTN00I0.IMG","ARENA2/BUTN01I0.IMG","ARENA2/BUTN02I0.IMG","ARENA2/BUTN03I0.IMG","ARENA2/BUTTONS.RCI","ARENA2/CHAR00I0.IMG","ARENA2/CHAR01I0.IMG","ARENA2/CHAR02I0.IMG","ARENA2/CHAR02I1.IMG","ARENA2/CHAR03I0.IMG","ARENA2/CHAR03I1.IMG","ARENA2/CHAR04I0.IMG","ARENA2/CHGN00I0.IMG","ARENA2/CLASS00.CFG","ARENA2/CLASS01.CFG","ARENA2/CLASS02.CFG","ARENA2/CLASS03.CFG","ARENA2/CLASS04.CFG","ARENA2/CLASS05.CFG","ARENA2/CLASS06.CFG","ARENA2/CLASS07.CFG","ARENA2/CLASS08.CFG","ARENA2/CLASS09.CFG","ARENA2/CLASS10.CFG","ARENA2/CLASS11.CFG","ARENA2/CLASS12.CFG","ARENA2/CLASS13.CFG","ARENA2/CLASS14.CFG","ARENA2/CLASS15.CFG","ARENA2/CLASS16.CFG","ARENA2/CLASS17.CFG","ARENA2/CLASSES.DAT","ARENA2/CLIMATE.PAK","ARENA2/CMPA00I0.BSS","ARENA2/CMPA01I0.BSS","ARENA2/CMPA02I0.BSS","ARENA2/CMPA03I0.IMG","ARENA2/CUNGEON.XMI","ARENA2/CUST00I0.IMG","ARENA2/CUST01I0.IMG","ARENA2/CUST02I0.IMG","ARENA2/CUST03I0.IMG","ARENA2/CUST04I0.IMG","ARENA2/CUST05I0.IMG","ARENA2/CUST06I0.IMG","ARENA2/CUST07I0.IMG","ARENA2/CUST08I0.IMG","ARENA2/CUST09I0.IMG","ARENA2/DAGGER.SND","ARENA2/DEMO00I0.IMG","ARENA2/DEMOEND.IMG","ARENA2/DEMOLOAD.IMG","ARENA2/DIE_00I0.IMG","ARENA2/DUNGEON.XMI","ARENA2/EIRE01C6.CIF","ARENA2/ENEMY000.CFG","ARENA2/ENEMY001.CFG","ARENA2/ENEMY002.CFG","ARENA2/ENEMY003.CFG","ARENA2/ENEMY004.CFG","ARENA2/ENEMY005.CFG","ARENA2/ENEMY006.CFG","ARENA2/ENEMY007.CFG","ARENA2/ENEMY008.CFG","ARENA2/ENEMY009.CFG","ARENA2/ENEMY010.CFG","ARENA2/ENEMY011.CFG","ARENA2/ENEMY012.CFG","ARENA2/ENEMY013.CFG","ARENA2/ENEMY014.CFG","ARENA2/ENEMY015.CFG","ARENA2/ENEMY016.CFG","ARENA2/ENEMY017.CFG","ARENA2/ENEMY018.CFG","ARENA2/ENEMY019.CFG","ARENA2/ENEMY020.CFG","ARENA2/ENEMY021.CFG","ARENA2/ENEMY022.CFG","ARENA2/ENEMY023.CFG","ARENA2/ENEMY024.CFG","ARENA2/ENEMY025.CFG","ARENA2/ENEMY026.CFG","ARENA2/ENEMY027.CFG","ARENA2/ENEMY028.CFG","ARENA2/ENEMY029.CFG","ARENA2/ENEMY030.CFG","ARENA2/ENEMY031.CFG","ARENA2/ENEMY032.CFG","ARENA2/ENEMY033.CFG","ARENA2/ENEMY034.CFG","ARENA2/ENEMY035.CFG","ARENA2/ENEMY036.CFG","ARENA2/ENEMY037.CFG","ARENA2/ENEMY038.CFG","ARENA2/ENEMY039.CFG","ARENA2/ENEMY040.CFG","ARENA2/ENEMY041.CFG","ARENA2/ENEMY042.CFG","ARENA2/ERST01C6.CIF","ARENA2/FACE00I0.CIF","ARENA2/FACE01I0.CIF","ARENA2/FACE02I0.CIF","ARENA2/FACE03I0.CIF","ARENA2/FACE04I0.CIF","ARENA2/FACE05I0.CIF","ARENA2/FACE06I0.CIF","ARENA2/FACE07I0.CIF","ARENA2/FACE10I0.CIF","ARENA2/FACE11I0.CIF","ARENA2/FACE12I0.CIF","ARENA2/FACE13I0.CIF","ARENA2/FACE14I0.CIF","ARENA2/FACE15I0.CIF","ARENA2/FACE16I0.CIF","ARENA2/FACE17I0.CIF","ARENA2/FACTION.TXT","ARENA2/FIRE00C6.CIF","ARENA2/FLATS.CFG","ARENA2/FONT0000.FNT","ARENA2/FONT0001.FNT","ARENA2/FONT0002.FNT","ARENA2/FONT0003.FNT","ARENA2/FONT0004.FNT","ARENA2/FOO.BAT","ARENA2/FRAM00I0.IMG","ARENA2/FRST00C6.CIF","ARENA2/FSTORY_B.XMI","ARENA2/FUNGEON.XMI","ARENA2/GDAGER_C.XMI","ARENA2/GDAY___C.XMI","ARENA2/GSTORY_B.XMI","ARENA2/HAZE.000","ARENA2/ICON00I0.IMG","ARENA2/INFO00I0.IMG","ARENA2/INFO01I0.IMG","ARENA2/INVE00I0.IMG","ARENA2/INVE01I0.IMG","ARENA2/INVE02I0.IMG","ARENA2/INVE03I0.IMG","ARENA2/INVE04I0.IMG","ARENA2/INVE05I0.IMG","ARENA2/INVE0FI0.IMG","ARENA2/ITEM00I0.IMG","ARENA2/ITEM01I0.IMG","ARENA2/LAMP00I0.IMG","ARENA2/LIGHT.DAT","ARENA2/LJIC01C6.CIF","ARENA2/MAGE.CEL","ARENA2/MAGE00I0.IMG","ARENA2/MAIN00I0.IMG","ARENA2/MAIN01I0.IMG","ARENA2/MAIN02I0.IMG","ARENA2/MAIN03I0.IMG","ARENA2/MAIN04I0.IMG","ARENA2/MAIN05I0.IMG","ARENA2/MAP.PAL","ARENA2/MAP100I0.IMG","ARENA2/MAPDITEM.058","ARENA2/MAPINDEX.058","ARENA2/MAPITEMS.058","ARENA2/MAPPITEM.058","ARENA2/MAPTABLE.058","ARENA2/MART000.CFG","ARENA2/MART001.CFG","ARENA2/MART002.CFG","ARENA2/MART003.CFG","ARENA2/MART004.CFG","ARENA2/MART005.CFG","ARENA2/MART006.CFG","ARENA2/MART007.CFG","ARENA2/MART008.CFG","ARENA2/MART009.CFG","ARENA2/MART010.CFG","ARENA2/MART011.CFG","ARENA2/MART012.CFG","ARENA2/MASK00I0.IMG","ARENA2/MASK01I0.IMG","ARENA2/MASK02I0.IMG","ARENA2/MASK04I0.IMG","ARENA2/MASK05I0.IMG","ARENA2/MASK06I0.IMG","ARENA2/MENU.IMG","ARENA2/MITE000.CFG","ARENA2/MITE001.CFG","ARENA2/MITE002.CFG","ARENA2/MITE003.CFG","ARENA2/MITE004.CFG","ARENA2/MITE005.CFG","ARENA2/MITE006.CFG","ARENA2/MITE007.CFG","ARENA2/MITE008.CFG","ARENA2/MITE009.CFG","ARENA2/MITE010.CFG","ARENA2/MITE011.CFG","ARENA2/MITE012.CFG","ARENA2/MITE013.CFG","ARENA2/MITE014.CFG","ARENA2/MITE015.CFG","ARENA2/MITE016.CFG","ARENA2/MITE017.CFG","ARENA2/MITE018.CFG","ARENA2/MITE019.CFG","ARENA2/MITE020.CFG","ARENA2/MITE021.CFG","ARENA2/MITE022.CFG","ARENA2/MITE023.CFG","ARENA2/MITE024.CFG","ARENA2/MITE025.CFG","ARENA2/MITE026.CFG","ARENA2/MITE027.CFG","ARENA2/MITE028.CFG","ARENA2/MITE029.CFG","ARENA2/MITE030.CFG","ARENA2/MITE031.CFG","ARENA2/MITE032.CFG","ARENA2/MITE033.CFG","ARENA2/MITE034.CFG","ARENA2/MITE035.CFG","ARENA2/MJIC00C6.CIF","ARENA2/MPOP.RCI","ARENA2/M_BRTCLT.IMG","ARENA2/N0000000.RDB","ARENA2/N0000001.RDB","ARENA2/N0000002.QBN","ARENA2/N0000002.QRC","ARENA2/N0000002.RDB","ARENA2/N0000003.QBN","ARENA2/N0000003.QRC","ARENA2/N0000003.RDB","ARENA2/NAMEGEN.DAT","ARENA2/NOTE.RCI","ARENA2/NOTEBOOK.TDE","ARENA2/OBJ2ARCH.BAT","ARENA2/OLDMAP.PAL","ARENA2/OLDPAL.PAL","ARENA2/OOIS01C6.CIF","ARENA2/OPTN00I0.IMG","ARENA2/PAINT.DAT","ARENA2/PAL.PAL","ARENA2/PAL.RAW","ARENA2/PANEL01.CEL","ARENA2/PERCNTRO.XFM","ARENA2/PERCNTRO.XMI","ARENA2/PICK.IMG","ARENA2/PICK00I0.IMG","ARENA2/PICK01I0.IMG","ARENA2/PNTER.CIF","ARENA2/POIS00C6.CIF","ARENA2/POLITIC.PAK","ARENA2/POPU00I0.IMG","ARENA2/REDGUARD.TXT","ARENA2/REST00I0.IMG","ARENA2/REST01I0.IMG","ARENA2/REST02I0.IMG","ARENA2/RHOK01C6.CIF","ARENA2/ROGUE.CEL","ARENA2/SAMPLE.AD","ARENA2/SAMPLE.OPL","ARENA2/SCBG00I0.IMG","ARENA2/SCBG01I0.IMG","ARENA2/SCBG02I0.IMG","ARENA2/SCBG03I0.IMG","ARENA2/SCBG04I0.IMG","ARENA2/SCBG05I0.IMG","ARENA2/SCBG06I0.IMG","ARENA2/SCBG07I0.IMG","ARENA2/SCRL00I0.GFX","ARENA2/SCRL00I0.IMG","ARENA2/SCRL01I0.GFX","ARENA2/SCRL01I0.IMG","ARENA2/SCRL02I0.IMG","ARENA2/SCRL03I0.IMG","ARENA2/SCRL04I0.IMG","ARENA2/SCRL05I0.IMG","ARENA2/SCRL06I0.IMG","ARENA2/SCRL07I0.IMG","ARENA2/SCRL08I0.IMG","ARENA2/SCRL09I0.IMG","ARENA2/SCRL10I0.IMG","ARENA2/SCRL11I0.IMG","ARENA2/SCRL12I0.IMG","ARENA2/SCRL13I0.IMG","ARENA2/SCRL14I0.IMG","ARENA2/SCRL15I0.IMG","ARENA2/SCRLPAL.RAW","ARENA2/SCRSHOT1.IMG","ARENA2/SCRSHOT2.IMG","ARENA2/SCRSHOT3.IMG","ARENA2/SCRSHOT4.IMG","ARENA2/SHADE.000","ARENA2/SHADE.001","ARENA2/SHOK00C6.CIF","ARENA2/SLIDE.IMG","ARENA2/SOLID.IMG","ARENA2/SPBK00I0.IMG","ARENA2/SPBK01I0.IMG","ARENA2/SPELLS.STD","ARENA2/SPOP.RCI","ARENA2/SUN_00I0.IMG","ARENA2/TALK00I0.IMG","ARENA2/TALK01I0.IMG","ARENA2/TALK02I0.IMG","ARENA2/TAMRIEL.IMG","ARENA2/TAMRIEL2.IMG","ARENA2/TEST.DAT","ARENA2/TEST1.DAT","ARENA2/TEXT.RSC","ARENA2/TEXTURE.000","ARENA2/TEXTURE.001","ARENA2/TEXTURE.022","ARENA2/TEXTURE.041","ARENA2/TEXTURE.046","ARENA2/TEXTURE.047","ARENA2/TEXTURE.067","ARENA2/TEXTURE.071","ARENA2/TEXTURE.074","ARENA2/TEXTURE.085","ARENA2/TEXTURE.087","ARENA2/TEXTURE.090","ARENA2/TEXTURE.092","ARENA2/TEXTURE.093","ARENA2/TEXTURE.094","ARENA2/TEXTURE.095","ARENA2/TEXTURE.120","ARENA2/TEXTURE.121","ARENA2/TEXTURE.122","ARENA2/TEXTURE.124","ARENA2/TEXTURE.141","ARENA2/TEXTURE.146","ARENA2/TEXTURE.147","ARENA2/TEXTURE.168","ARENA2/TEXTURE.175","ARENA2/TEXTURE.176","ARENA2/TEXTURE.177","ARENA2/TEXTURE.178","ARENA2/TEXTURE.179","ARENA2/TEXTURE.180","ARENA2/TEXTURE.181","ARENA2/TEXTURE.182","ARENA2/TEXTURE.183","ARENA2/TEXTURE.184","ARENA2/TEXTURE.185","ARENA2/TEXTURE.190","ARENA2/TEXTURE.194","ARENA2/TEXTURE.195","ARENA2/TEXTURE.197","ARENA2/TEXTURE.198","ARENA2/TEXTURE.199","ARENA2/TEXTURE.200","ARENA2/TEXTURE.201","ARENA2/TEXTURE.202","ARENA2/TEXTURE.203","ARENA2/TEXTURE.204","ARENA2/TEXTURE.205","ARENA2/TEXTURE.206","ARENA2/TEXTURE.207","ARENA2/TEXTURE.208","ARENA2/TEXTURE.209","ARENA2/TEXTURE.210","ARENA2/TEXTURE.211","ARENA2/TEXTURE.212","ARENA2/TEXTURE.213","ARENA2/TEXTURE.214","ARENA2/TEXTURE.215","ARENA2/TEXTURE.216","ARENA2/TEXTURE.217","ARENA2/TEXTURE.218","ARENA2/TEXTURE.233","ARENA2/TEXTURE.234","ARENA2/TEXTURE.235","ARENA2/TEXTURE.236","ARENA2/TEXTURE.237","ARENA2/TEXTURE.238","ARENA2/TEXTURE.239","ARENA2/TEXTURE.240","ARENA2/TEXTURE.241","ARENA2/TEXTURE.242","ARENA2/TEXTURE.245","ARENA2/TEXTURE.246","ARENA2/TEXTURE.247","ARENA2/TEXTURE.248","ARENA2/TEXTURE.249","ARENA2/TEXTURE.250","ARENA2/TEXTURE.251","ARENA2/TEXTURE.252","ARENA2/TEXTURE.253","ARENA2/TEXTURE.254","ARENA2/TEXTURE.255","ARENA2/TEXTURE.258","ARENA2/TEXTURE.261","ARENA2/TEXTURE.270","ARENA2/TEXTURE.273","ARENA2/TEXTURE.276","ARENA2/TEXTURE.278","ARENA2/TEXTURE.279","ARENA2/TEXTURE.280","ARENA2/TEXTURE.281","ARENA2/TEXTURE.282","ARENA2/TEXTURE.287","ARENA2/TEXTURE.288","ARENA2/TEXTURE.296","ARENA2/TEXTURE.300","ARENA2/TEXTURE.321","ARENA2/TEXTURE.341","ARENA2/TEXTURE.375","ARENA2/TEXTURE.376","ARENA2/TEXTURE.377","ARENA2/TEXTURE.378","ARENA2/TEXTURE.379","ARENA2/TEXTURE.380","ARENA2/TEXTURE.399","ARENA2/TITL00I0.IMG","ARENA2/TMAP00I0.IMG","ARENA2/VEAPON00.CIF","ARENA2/VEAPON01.CIF","ARENA2/VEAPON02.CIF","ARENA2/VEAPON03.CIF","ARENA2/VEAPON04.CIF","ARENA2/VEAPON05.CIF","ARENA2/VEAPON06.CIF","ARENA2/VEAPON07.CIF","ARENA2/VEAPON08.CIF","ARENA2/VEAPON09.CIF","ARENA2/VEAPON10.CIF","ARENA2/VEAPON11.CIF","ARENA2/WAGON00.3D","ARENA2/WARRIOR.CEL","ARENA2/WATER.TBL","ARENA2/WEAPON00.CIF","ARENA2/WEAPON01.CIF","ARENA2/WEAPON02.CIF","ARENA2/WEAPON03.CIF","ARENA2/WEAPON04.CIF","ARENA2/WEAPON05.CIF","ARENA2/WEAPON06.CIF","ARENA2/WEAPON07.CIF","ARENA2/WEAPON08.CIF","ARENA2/WEAPON09.CIF","ARENA2/WEAPON10.CIF","ARENA2/WEAPON11.CIF","DAGGER.BAT","DAGGER.VMC","DIG.INI","DOS4GW.EXE","EHGM2FM2.OPL","JAMMER.DIG","MDI.INI","MPU401.MDI","MT32MPU.MDI","NULL.MDI","OPL3.MDI","PAS.MDI","PASPLUS.MDI","PCSPKR.MDI","PROAUDIO.DIG","RAP10.DIG","READ.ME","README.DAG","SAMPLE.AD","SAMPLE.BNK","SAMPLE.CAT","SAMPLE.OPL","SB16.DIG","SBAWE32.MDI","SBLASTER.DIG","SBLASTER.MDI","SBPRO.DIG","SBPRO1.MDI","SBPRO2.MDI","SETSOUND.EXE","SNDSCAPE.DIG","SNDSCAPE.MDI","SPELLS.STD","TANDY.MDI","ULTRA.DIG","ULTRA.MDI","Z.CFG"], { args: 'z.cfg' });
  // Jazz Jackrabbit: Borland's 16-bit DPMI host (DPMI.000/RTM.000) only enters
  // protected mode through VCPI here. SOUNDCRD.INF and the patched driver are
  // what its SETUP writes for Sound Blaster 220h/IRQ 7/DMA 1, medium quality.
  // 12 MIPS: after fix 33, M1 Chrome holds 12 in the intro with 50% of each
  // second spare (worst second 562 ms on the guest, worst frame tick 13 ms, no
  // rAF gap over 50 ms, no audio underrun) and 11 changed frames/s against 9.9
  // at 8; play keeps 67% (8: 76%), paced at ~55. The intro still runs slower
  // than real time (~25 needed). Run 20261213-dos-apps.
  APPS.dos_jazz = dosApp('binaries/dos-games/jazz/game', 'JAZZ.EXE', ["BLOCKS.000","BLOCKS.001","BLOCKS.002","BONUS.000","BONUS.0SC","BONUS.PSM","BONUSMAP.000","BONUSMAP.001","BONUSMAP.002","BONUSY.000","BOSS.PSM","CHEAT.0SC","CONTINUE.0SC","DPMI.000","END.0SC","ENDE1.0SC","ENDING.000","ENDLEVEL.0SC","ENDLEVEL.PSM","FONT2.0FN","FONTBIG.0FN","FONTINY.0FN","FONTMN1.0FN","FONTMN2.0FN","FONTS.000","HELPME.EXE","INSTRUCT.0SC","LEVEL0.000","LEVEL0.001","LEVEL0.002","LEVEL0.018","LEVEL1.000","LEVEL1.001","LEVEL1.002","LEVEL2.000","MACRO.1","MACRO.2","MACRO.3","MACRO.4","MAINCHAR.000","MDRV000D.MUS","MDRV002D.MUS","MDRV003D.MUS","MDRV004D.MUS","MDRV005D.MUS","MDRVINFO.INT","MENU.000","MENUSNG.PSM","ORDER.0SC","PANEL.000","PLANET.000","PLANET.001","PLANET.002","PLANET.018","RTM.000","SETUP.EXE","SETUP.INT","SONG0.PSM","SONG17.PSM","SONG3.PSM","SOUNDS.000","SPRITES.000","SPRITES.001","SPRITES.002","SPRITES.018","STARTUP.0SC"], { vcpi: true,
    config: {
      'SOUNDCRD.INF': '\xfePMOD16\xfeMASISBSERIES\x1a\x01\x00\x20\x0cMDRV004D.MUS\x00',
      'MDRV004D.MUS': { from: 'MDRV004D.MUS', patch: { 0x237: [0x01], 0x248: [0x40], 0x250: [0x20, 0x02], 0x254: [0x07],
        0x260: [0x01], 0x264: [0x01], 0x268: [0x44, 0x2f], 0x275: [0x70] } },
      // What the first-run Gameplay Options screen saves on Escape (run
      // 20261212T1040Z-dos-jazz/play2/saved): without it every launch opens that screen.
      'CONFIG.000': '\x00KMHP89\x1d6\x00\x00\x00\x00\x00\x00\x00\x00\x00\x01\x00\x8c\xb4\x00\x00\x02\x00\x02\x1b\x00\x00\x00',
    }, mips: 12, cpu: 386 });
  // Beneath a Steel Sky floppy demo 0.0267: Doug Huffman's raw-paging extender
  // (fixes 23-24). Intro, then the factory catwalk: hotspot names under the
  // pointer, left click walks, right click uses. 25 MIPS: paged code is
  // compiled (fix 30) at ~40 host MIPS in M1 Chrome, 36% spare at 25; the
  // cutscene's progress follows MIPS (re-notes/dos-bass-demo.md).
  APPS.dos_bass_demo = dosApp('binaries/dos-games/bass-demo/game', 'SKY.EXE', ["SKY.DNR", "SKY.DSK", "SKY.RST"], { args: '', mips: 25, cpu: 386 });

  // Reuse the installed payload and scheduling policy; only the game's
  // original renderer selection differs. Do not preload d2glide.dll: the
  // game loads its chosen renderer dynamically after reading VideoConfig.
  APPS.diablo2_glide_demo = {
    ...APPS.diablo2_demo,
    startupRegistry: APPS.diablo2_demo.startupRegistry.map(entry => ({ ...entry,
      ...(entry.valueName === 'Render' ? { data: 3 } : {}) })),
  };

  // Mounted-media identities are generated at runtime rather than declared
  // as APPS entries. They still own their measured scheduling policy here,
  // and installed children preserve the identity through runSliceAppKey.
  const MEDIA_RUN_SLICE = Object.freeze({
    // The localized Speed Demons WISE installer spends its copy phase in a
    // Win16 decompressor and 32KB _lwrite loop. Its measured 500k path remains
    // responsive because the installer pumps messages between chunks.
    'cue:speed-demons': Object.freeze({ cooperative: 500000 }),
    'iso:speed-demons': Object.freeze({ cooperative: 500000 }),
    // Quick Start builds the first SMAC world synchronously. This measured
    // budget turns the otherwise static-looking terrain phase into practical
    // progress.
    'iso:sidmeieralphacentauriclassic-windows95':
      Object.freeze({ cooperative: 500000 }),
  });

  // Diablo is intentionally absent. Browser A/Bs measured essentially the
  // same cumulative blocked time at 100k and 20k (12159ms versus 12224ms),
  // while the smaller value also cut the Worker budget fivefold. See
  // docs/re-notes/diablo-shareware.md.

  // A cooperative budget is a ceiling, not a duration: _runCooperativeSlice in
  // host.js runs ~1ms quanta and stops at 8ms of wall clock whatever the block
  // count says. So compatibility dispatch (no wasm tail calls: iOS before
  // Safari 18.2) gets the same default. It used to be capped at 500 blocks, a
  // July value from before that deadline existed; measured on an iPhone with
  // Moorhuhn 2 it held the guest to ~14% of the main thread and 0.64 presents/s,
  // starving fmod into repeating its buffer. 20000 gave 9.6/s at an 8ms step
  // p50 with 60fps page composite, and 100000 no more than that. Stack depth
  // does not depend on this number either: $run bounds each inner chain.
  const DEFAULT_RUN_SLICE = 100000;

  // A guest-Worker slice is a page round trip (post, run, reply, the page's
  // step, post again), so its budget is bounded by messaging cost, not by
  // browser responsiveness: the page thread is free while the Worker runs,
  // keyboard input cuts a slice through INPUT_WAKE, and host.js already
  // shrinks the budget to ~12ms of measured work. A `cooperative` budget
  // smaller than the default exists only to keep the page's own thread
  // responsive, so it must not leak into Worker mode. It did: Quake II and
  // III ({ cooperative: 10000 }) ran ~0.8ms Worker slices, about 25 round
  // trips per frame, each idling the Worker while the page stepped.
  // A larger cooperative budget (an app that needs more work per slice)
  // still applies; an explicit `worker` value always wins.
  function resolveRunSlice(appKey, compatDispatch = false, workerMode = false) {
    const app = APPS[appKey];
    const policy = (app && app.runSlice) || MEDIA_RUN_SLICE[appKey];
    if (!policy) return DEFAULT_RUN_SLICE;
    if (workerMode) {
      if (Number.isFinite(policy.worker) && policy.worker > 0) return policy.worker;
      return Number.isFinite(policy.cooperative) && policy.cooperative > DEFAULT_RUN_SLICE
        ? policy.cooperative : DEFAULT_RUN_SLICE;
    }
    if (compatDispatch && Number.isFinite(policy.compat) && policy.compat > 0) {
      return policy.compat;
    }
    return Number.isFinite(policy.cooperative) && policy.cooperative > 0
      ? policy.cooperative : DEFAULT_RUN_SLICE;
  }

  // `skipIntro`: how a user gets this app past its logo movies / intro to the
  // first interactive screen, done the way that user would on Windows. Tests,
  // benchmarks and (opt-in, ?skip-intro) the page apply it so nobody spends
  // minutes of wall clock watching a video. test/run.js applies it by default;
  // --no-skip-intro keeps the real intro (intro/cutscene workloads need it).
  //
  //   method  'args' | 'ini' | 'registry' | 'input' — the headline, in the
  //           preference order of docs/skip-intro.md: the game's own option
  //           (command line, its INI, its registry) first, a keypress it
  //           honours second. Never a faked clock.
  //   why     one line: what the game does and why this is what a user does.
  //   args    put BEFORE the app's own args (Unreal takes the first bare
  //           token as its map URL).
  //   startupRegistry / startupIni   same shapes as the app's, applied after it.
  //   files   `[{ url, vfsPaths, iniSet }]` edits of the game's own INI file
  //           (lib/app-files.js applyIniSet), mounted over the manifest's copy
  //           exactly like an app `files` entry with iniSet.
  //   input   CLI-only scripted presses, `--input` syntax with a trigger in
  //           place of the batch: `P<n>+<d>` = d batches after the guest's nth
  //           presented frame (dx_trace Present/Flip, so it lands when the
  //           video is actually on screen, not at a guessed batch), `D<n>+<d>`
  //           = d batches after the main thread's nth DirectInput device read
  //           (GetDeviceState/GetDeviceData: the game polling input, for a
  //           state that presents nothing), or a bare batch number. The page
  //           leaves the press to the user.
  const SKIP_INTRO_METHODS = ['args', 'ini', 'registry', 'input'];
  function resolveSkipIntro(app) {
    const s = app && app.skipIntro;
    if (!s) return null;
    const bad = (msg) => { throw new Error(`skipIntro: ${msg}`); };
    if (!SKIP_INTRO_METHODS.includes(s.method)) bad(`method must be one of ${SKIP_INTRO_METHODS.join('/')}`);
    if (typeof s.why !== 'string' || s.why.length < 10) bad('needs a `why` line');
    const known = ['method', 'why', 'args', 'startupRegistry', 'startupIni', 'files', 'input'];
    for (const k of Object.keys(s)) if (!known.includes(k)) bad(`unknown key ${k}`);
    if (s.args !== undefined && (typeof s.args !== 'string' || !s.args.trim())) bad('args must be a non-empty string');
    for (const e of s.startupRegistry || []) {
      if (!e || typeof e.keyPath !== 'string' || typeof e.valueName !== 'string' || !Number.isInteger(e.type)) bad('bad startupRegistry entry');
    }
    for (const e of s.startupIni || []) {
      if (!e || typeof e.fileName !== 'string' || typeof e.section !== 'string' || typeof e.key !== 'string') bad('bad startupIni entry');
    }
    const input = [];
    if (s.input !== undefined) {
      if (typeof s.input !== 'string' || !s.input) bad('input must be an --input-style string');
      for (const spec of s.input.split(',')) {
        const i = spec.indexOf(':');
        const trig = spec.slice(0, i), action = spec.slice(i + 1);
        if (i <= 0 || !action) bad(`input step "${spec}" needs TRIGGER:ACTION`);
        const p = /^P(\d+)\+(\d+)$/.exec(trig);
        const d = /^D(\d+)\+(\d+)$/.exec(trig);
        if (p && +p[1] >= 1) input.push({ present: +p[1], delay: +p[2], action });
        else if (d && +d[1] >= 1) input.push({ dinput: +d[1], delay: +d[2], action });
        else if (/^\d+$/.test(trig)) input.push({ batch: +trig, action });
        else bad(`input trigger "${trig}" must be P<n>+<batches>, D<n>+<batches> or a batch number`);
      }
    }
    for (const e of s.files || []) {
      const paths = e && [].concat(e.vfsPaths || [], e.vfsPath || []);
      if (!e || typeof e.url !== 'string' || !paths.length || !e.iniSet || typeof e.iniSet !== 'object') {
        bad('files entries are { url, vfsPaths, iniSet } INI edits');
      }
    }
    const lever = { args: !!s.args, registry: !!(s.startupRegistry || []).length, input: input.length > 0,
      ini: !!((s.startupIni || []).length || (s.files || []).length) };
    if (!lever[s.method]) bad(`method ${s.method} but no ${s.method} lever given`);
    return {
      method: s.method, why: s.why, args: s.args || '',
      startupRegistry: s.startupRegistry || [], startupIni: s.startupIni || [],
      files: s.files || [], input,
    };
  }

  // An app's file list with the skipIntro INI edits in place of the app's own
  // entry for the same guest path (an app entry keeps the paths the edit does
  // not claim). Both hosts mount the FIRST entry claiming a path, so appending
  // alone would leave the unedited copy in charge.
  function withSkipIntroFiles(files, skip) {
    if (!skip || !skip.files.length) return files || [];
    const pathsOf = f => (f && typeof f === "object" ? [].concat(f.vfsPaths || [], f.vfsPath || []) : [])
      .map(p => String(p).toLowerCase().replace(/\//g, "\\"));
    const claimedPaths = skip.files.flatMap(pathsOf);
    const out = [...skip.files];
    for (const f of files || []) {
      const paths = pathsOf(f);
      const left = paths.filter(p => !claimedPaths.includes(p));
      if (left.length === paths.length) out.push(f);
      else if (left.length) out.push({ ...f, vfsPath: undefined, vfsPaths: left });
    }
    return out;
  }

  function appFileUrl(file) {
    if (!file) return "";
    return typeof file === "string" ? file : (file.url || "");
  }

  // COPY_RUN remains rollback-gated. Both hosts read the app opt-in, while
  // the CLI also has explicit A/B flags; a deliberate `--no-…` must win over
  // both the registry and an accidental simultaneous enable flag.
  function resolveCopySuperops(app, explicitEnable, explicitDisable) {
    if (explicitDisable) return false;
    return !!explicitEnable || !!(app && app.copySuperops);
  }

  // Stamp the generated byte sizes (lib/app-file-sizes.generated.js, written
  // by tools/gen-app-file-sizes.js) onto the inline files[] entries. The
  // lazy-file policy (lib/app-files.js) streams a large data file only when it
  // knows its size, and both hosts read this registry, so a size recorded here
  // gives the page and run.js the same decision. An entry that already says
  // its size keeps that size; loadMode/httpRange retain their loading policy.
  (function stampFileSizes() {
    if (typeof process !== "undefined" && process.env && process.env.WA_APP_FILE_SIZES_OFF) return;
    let sizes = null;
    if (typeof window !== "undefined" && window.wineAppFileSizes) sizes = window.wineAppFileSizes;
    else if (typeof require === "function") {
      try { sizes = require("./app-file-sizes.generated.js"); } catch (_) { sizes = null; }
    }
    if (!sizes) return;
    for (const app of Object.values(APPS)) {
      if (!Array.isArray(app.files)) continue;
      app.files = app.files.map(item => {
        const url = typeof item === "string" ? item : item && item.url;
        const size = url ? sizes[url] : undefined;
        if (!Number.isSafeInteger(size)) return item;
        if (typeof item === "string") return { url: item, size };
        if (Number.isSafeInteger(item.size)) return item;
        return { ...item, size };
      });
    }
  })();

  const wineApps = {
    APPS, DESKTOP_APPS, DESKTOP_ICONS, PROGRAM_GROUPS, LOCAL_CANDIDATE_APPS, DEBUG_ONLY_APPS,
    appFileUrl, resolveCopySuperops, resolveRunSlice, resolveSkipIntro, withSkipIntroFiles,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = wineApps;
  if (typeof window !== "undefined") window.wineApps = wineApps;
})();
