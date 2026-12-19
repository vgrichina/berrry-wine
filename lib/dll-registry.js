// Which DLLs ship as real PE files, and where they live.
//
// This list existed twice and the two copies disagreed: test/run.js knew about
// ~30 loadable DLLs and searched several directories for them, while
// index.html had a 14-entry name->URL map. An app whose imports needed
// SHELL32, SHDOCVW, HYPERTRM or the Kodak OI*400 set therefore loaded in the
// CLI and failed in the browser, for no reason either host stated.
//
// Anything not listed here is served by the WAT stub handlers instead, which
// is the right answer for the system DLLs we emulate rather than load.

'use strict';

// name (lowercase) -> repo-relative path, as served to the browser and as the
// last search directory for the CLI.
const DLL_PATHS = {
  // C runtimes and MFC. Old MFC builds import their matching CRT from
  // DllMain, so msvcrt20 has to be loadable before mfc30.
  'msvcrt.dll': 'binaries/dlls/msvcrt.dll',
  'msvcrt20.dll': 'binaries/dlls/msvcrt20.dll',
  'msvcp60.dll': 'binaries/dlls/msvcp60.dll',
  // The old iostream classes (ofstream, filebuf, ...), from the same VC6
  // redistributable as msvcrt. Trespasser's first act is an ofstream; the
  // stubs trapped on it.
  'msvcirt.dll': 'binaries/dlls/msvcirt.dll',
  'mfc30.dll': 'binaries/dlls/mfc30.dll',
  'mfc42.dll': 'binaries/dlls/mfc42.dll',
  'mfc42u.dll': 'binaries/dlls/mfc42u.dll',

  // Rich edit, uniscribe. COMCTL32 is deliberately absent: the common
  // controls are WAT wndproc compositions (09a9-comctl32, 09c2-treeview,
  // 09c3-*), and the Win98 original's DllMain ThunkConnect32s to 16-bit
  // COMMCTRL, which is a Microsoft file we do not publish.
  'riched20.dll': 'binaries/dlls/riched20.dll',
  'usp10.dll': 'binaries/dlls/usp10.dll',
  'oleaut32.dll': 'binaries/dlls/oleaut32.dll',
  'cabinet.dll': 'binaries/dlls/cabinet.dll',

  // Games and 3D.
  'd3drm.dll': 'binaries/dlls/d3drm.dll',
  'd3dxof.dll': 'binaries/dlls/d3dxof.dll',
  'cards.dll': 'binaries/entertainment-pack/cards.dll',

  // The Visual Basic 6 runtime, from Microsoft's own SP6 redistributable. A
  // VB6 executable is almost nothing but imports of this one DLL -- without it
  // there is no guest code worth running, which is why Rodent's Revenge and
  // JigSawed trapped on their first instruction. The other three come out of
  // the same package and are what msvbvm60 itself loads.
  'msvbvm60.dll': 'binaries/dlls/msvbvm60.dll',
  'olepro32.dll': 'binaries/dlls/olepro32.dll',
  'asycfilt.dll': 'binaries/dlls/asycfilt.dll',
  'comcat.dll': 'binaries/dlls/comcat.dll',
};

// Loadable, but shipped beside the app rather than in the repo: the CLI finds
// these in the exe's own directory, and the browser gets them from that app's
// `files` list. Listing them here is what says "load this as a real PE" rather
// than "let the WAT stubs answer for it".
const APP_LOCAL_DLLS = [
  // Explicitly mounted genuine common controls may use the native lifecycle.
  // No default path: ordinary applications retain the builtin implementation.
  'comctl32.dll',
  // Redistributed DirectX setup reader. Execute the installed PE, including
  // DirectXSetupGetVersion's ordinal export, rather than a generic API thunk.
  'dsetup.dll',
  // Redistributed symbol handler: supplied IMAGEHLP must execute its own
  // Sym*/StackWalk exports and retain its native process/session state.
  // No default source; absent files retain the system import identity.
  'imagehlp.dll',
  'msvcp50.dll',
  // Blizzard's Storm runtime is shipped beside StarCraft/Diablo and exports
  // game-specific ordinal APIs. Treating it like a stubbed system DLL turns
  // every ordinal import into an unimplemented generic thunk.
  'storm.dll',
  // Diablo's other two private DLLs, written beside diablo.exe by the retail
  // CD installer. Without these the sibling-DLL discovery never even asks for
  // them and the game traps on UiAppActivate the moment its window is up.
  'diabloui.dll', 'smackw32.dll',
  // The Win98 shell: Explorer's window, desktop and taskbar live in SHELL32
  // (entered through ordinal 244) and SHDOCVW.
  'shell32.dll', 'shlwapi.dll', 'shdocvw.dll', 'shdoc401.dll', 'browseui.dll',
  'ole32.dll',
  // Explicitly supplied Win98 RPC runtime executes its real PE startup.
  // No default path: callers must provide the original runtime themselves.
  'rpcrt4.dll',
  'kvdd.dll', 'sdl.dll',
  // HyperTerminal's protocol engine, and the Kodak Imaging libraries.
  'hypertrm.dll', 'imgcmn.dll', 'sti.dll',
  // Kodak Imaging splits itself across ten OI*400 libraries that import each
  // other, so the whole set has to be loadable or the first cross-DLL ordinal
  // resolves to a system thunk and traps.
  'oiadm400.dll', 'oicom400.dll', 'oidis400.dll', 'oifil400.dll', 'oigfs400.dll',
  'oiprt400.dll', 'oislb400.dll', 'oissq400.dll', 'oitwa400.dll', 'oiui400.dll',
  // Windows Installer 1.1, as instmsi.exe writes it into the system
  // directory. msiexec.exe imports its whole engine from MSI.DLL by ordinal;
  // served by the stubs, every one of those resolves to "unknown" and traps.
  'msi.dll', 'msihnd.dll',
  // RAD's Miles Sound System and Bink video, redistributed beside most late-90s
  // games. No WAT stubs answer for either, so a static import of one that is
  // not loaded as the real PE traps on its first call (Arcanum's
  // _AIL_quick_startup@20).
  'mss32.dll', 'binkw32.dll',
  // Rival Ball's bundled SEAL audio engine exports ordinals 100..149.
  // Execute its PE implementation; ordinal-only imports cannot use API stubs.
  'audiow32.dll',
  // Microsoft Interactive Music 2.5 (the AudioActive engine and its software
  // synthesizer) and the AudioMan mixer under it, shipped beside LithTech
  // games. Blood 2's ima.dll imports the first two and is itself
  // LoadLibrary'd, so no stub answers _AllocAAEngine2@8; MSYNTH25 imports AM18.
  'imusic25.dll', 'msynth25.dll', 'am18.dll',
  // The Visual Basic IDEs: VB5CCE.EXE/VB6.EXE import the whole language engine
  // from VBA5/VBA6 by ordinal, and the VB5 runtime ships beside it.
  'vba5.dll', 'vba6.dll', 'msvbvm50.dll',
  // The NT4 SetupAPI that DirectX redistributables carry. ADVPACK's NT path
  // runs every INF install through it (VB5 CCE's IExpress package).
  'setupapi.dll',
  // Bungie's network layer beside Myth: The Fallen Lords (demo and retail).
  // UBER.DLL is the protocol switch (GetIndexedProtocol + Protocol*, which
  // LoadLibrary's modules\TCPIP.DLL); MCLIENT.DLL is the bungie.net client.
  // Myth calls GetIndexedProtocol while building its main menu.
  'uber.dll', 'mclient.dll',
];

const LOADABLE_DLLS = new Set([...Object.keys(DLL_PATHS), ...APP_LOCAL_DLLS]);

// Execution policy, independent of whether an original system file is mounted
// for file/version/resource reads. Native-loadable entries always take priority.
const WINDOWS_SYSTEM_DLLS = new Set([
  'advapi32', 'avicap32', 'avifil32', 'comctl32', 'comdlg32', 'crtdll',
  'd3d8', 'd3d9', 'd3dim', 'd3drm', 'd3dxof', 'dciman32', 'ddraw', 'dinput', 'dinput8', 'dplay', 'dplayx',
  'dmusic', 'dpnhpast', 'dsound', 'gdi32', 'glu32', 'imagehlp', 'imm32', 'kernel32', 'lz32',
  'mapi32', 'mfc42', 'mpr', 'msacm32', 'msimg32', 'msvcrt', 'msvfw32',
  'netapi32', 'ole32', 'oleaut32', 'olecli32', 'oledlg', 'olepro32',
  'olesvr32', 'opengl32', 'rasapi32', 'rpcrt4', 'setupapi', 'shell32',
  'shlwapi', 'svrapi', 'tapi32', 'url', 'urlmon', 'user32', 'version',
  'wininet', 'winmm', 'winspool.drv', 'wintrust', 'ws2_32', 'wsock32',
]);

// Exported as `isWindowsSystemDll`, but declared under its own name: this file
// is a classic page script, and lib/dll-loader.js (another page script) has a
// top-level isWindowsSystemDll that delegates back here. Two top-level
// declarations of one name in the shared global scope means whichever script
// evaluates last silently replaces the other (test-page-script-globals.js).
function isRegistryWindowsSystemDll(name) {
  const key = String(name || '').split(/[\\/]/).pop().toLowerCase();
  return WINDOWS_SYSTEM_DLLS.has(key.endsWith('.dll') ? key.slice(0, -4) : key);
}

function isBuiltinOnlyDll(name) {
  const key = String(name || '').split(/[\\/]/).pop().toLowerCase();
  const full = key.includes('.') ? key : key + '.dll';
  return !isLoadableDll(full) && (isRegistryWindowsSystemDll(full) ||
    full === 'glide2x.dll' || full === 'glide3x.dll');
}

function isLoadableDll(name) {
  return LOADABLE_DLLS.has(String(name || '').toLowerCase());
}

function dllPath(name) {
  return DLL_PATHS[String(name || '').toLowerCase()] || null;
}

// Old MFC builds import their matching CRT during DllMain, so a dependency-safe
// order matters even when the EXE's import directory lists MFC first.
function orderDlls(names) {
  const rank = (n) => (String(n).toLowerCase() === 'msvcrt20.dll' ? 0 : 1);
  return [...names].sort((a, b) => rank(a) - rank(b));
}

const api = { DLL_PATHS, APP_LOCAL_DLLS, LOADABLE_DLLS, WINDOWS_SYSTEM_DLLS,
  isWindowsSystemDll: isRegistryWindowsSystemDll, isBuiltinOnlyDll, isLoadableDll, dllPath, orderDlls };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof globalThis !== 'undefined') globalThis.dllRegistry = api;
