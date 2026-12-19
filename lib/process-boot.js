// Shared process boot steps for both hosts (CLI test/run.js and browser index.html).
//
// The DLL set an app needs was worked out twice, and the two answers differed:
// the CLI walked the whole dependency graph (Kodak Imaging's IMGCMN imports
// OIFIL400, which imports its siblings), while the browser resolved only the
// EXE's own import directory. An app therefore booted headless and trapped in
// the browser on the first cross-DLL ordinal, with neither host saying why.
//
// Both hosts now call resolveDllGraph() and supply only a `loadSpec` callback
// that turns a name (or a host-specific spec such as a URL or file path) into
// { name, bytes } — fs.readFileSync over the search dirs for the CLI, fetch()
// over lib/dll-registry.js's URL map for the browser.

'use strict';

const dllReg = (typeof require === 'function')
  ? require('./dll-registry')
  : (typeof globalThis !== 'undefined' ? globalThis.dllRegistry : null);

// Files installed by Windows itself that are data rather than loadable DLLs.
// Keep this list shared by the CLI and browser boot paths just like DLL_PATHS;
// otherwise a guest type library can resolve in one host and fail in the
// other. stdole2 is the standard OLE Automation type library referenced by
// newer typelibs (including InstallShield 11's isprobe.tlb). Older SLTG
// libraries, including InstallShield 6's IKernel, import version 1.0 from
// stdole32.tlb; the version 2.0 library does not supply that registration.
//
// localOnly: a Microsoft system file tools/deploy-berrry.js does not publish.
// The browser skips it on a deployed site rather than fetching a known 404
// (and its .part000 retry) on every launch; nothing on the live desktop needs
// it — its one consumer so far is InstallShield 11 (Black & White 2 setup).
const SYSTEM_DATA_FILES = [
  { url: 'test/binaries/tlbs/stdole2.tlb', vfsPath: 'c:\\windows\\system\\stdole2.tlb', localOnly: true },
  { url: 'test/binaries/tlbs/stdole32.tlb', vfsPath: 'c:\\windows\\system\\stdole32.tlb', localOnly: true },
];

// Absence preserves the host's historical normal STARTUPINFO without forcing
// the first ShowWindow. In particular, zero is a supplied SW_HIDE.
function startupShowCommand(value) {
  if (value === undefined || value === null || value === -1) return undefined;
  const cmd = Number(value);
  if (!Number.isInteger(cmd) || cmd < 0 || cmd > 11 || cmd === 10)
    throw new RangeError('startup show must be a SW_* command other than SW_SHOWDEFAULT');
  return cmd;
}
function applyStartupShow(exports, value) {
  const cmd = startupShowCommand(value);
  if (cmd !== undefined) exports.set_startup_show(cmd);
}
function startupShowArgs(value) {
  const cmd = startupShowCommand(value);
  return cmd === undefined ? [] : [`--startup-show=${cmd}`];
}

// options.directx: the app's DirectX policy (lib/apps.js `directx`, CLI
// --directx), the same one lib/storage.js applyDirectXPolicy takes.
function mountSystemDataFiles(vfs, files, options = {}) {
  if (!vfs || !vfs.files) return 0;
  // Both hosts call this once at boot, so it is also where the Win16 system
  // modules (defined below) become files.
  let mounted = mountWin16SystemModules(vfs) + mountDirectXSystemModules(vfs, options);
  for (const file of files || []) {
    if (!file || !file.vfsPath || !file.bytes) continue;
    vfs.files.set(String(file.vfsPath).toLowerCase(), {
      data: file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes),
      attrs: 0x20,
    });
    mounted++;
  }
  return mounted;
}

// The 16-bit system modules the emulator answers for itself
// ($win16_module_id's fixed ids). On an installed Win9x machine each is a file
// in C:\WINDOWS\SYSTEM, and apps probe for them by path before deciding what
// to use: Authorware (Civilization II's Civilopedia) _lopen's
// SYSTEM\MMSYSTEM.DLL and, if that fails, never looks up waveOut at all and
// later far-calls through the null pointer it left behind. The loader never
// reads these files -- the module ids resolve before any file is consulted --
// so each is a minimal but well-formed NE header naming the module, enough for
// anything that opens it to see a real 16-bit library.
const WIN16_SYSTEM_MODULE_FILES = [
  ['KRNL386.EXE', 'KERNEL'], ['USER.EXE', 'USER'], ['GDI.EXE', 'GDI'],
  ['KEYBOARD.DRV', 'KEYBOARD'], ['SOUND.DRV', 'SOUND'], ['SHELL.DLL', 'SHELL'],
  ['MMSYSTEM.DLL', 'MMSYSTEM'], ['COMMDLG.DLL', 'COMMDLG'],
];

function win16ModuleStub(moduleName) {
  const NE = 0x40;
  const HDR = 0x40;
  const nameBytes = Array.from(moduleName, ch => ch.charCodeAt(0) & 0xff);
  const resident = [nameBytes.length, ...nameBytes, 0, 0, 0];
  const residentOff = HDR;                        // segment + resource tables are empty
  const modrefOff = residentOff + resident.length;
  const importOff = modrefOff;                    // no module references
  const entryOff = importOff + 1;                 // imported-names table is one NUL
  const nonresOff = entryOff + 2;                 // entry table: one empty bundle
  const nonres = [nameBytes.length, ...nameBytes, 0, 0, 0];
  const bytes = new Uint8Array(NE + nonresOff + nonres.length);
  const dv = new DataView(bytes.buffer);
  bytes[0] = 0x4d; bytes[1] = 0x5a;               // MZ
  dv.setUint32(0x3c, NE, true);
  bytes[NE] = 0x4e; bytes[NE + 1] = 0x45;         // NE
  bytes[NE + 2] = 5; bytes[NE + 3] = 10;          // linker 5.10
  dv.setUint16(NE + 0x04, entryOff, true);
  dv.setUint16(NE + 0x06, 2, true);
  dv.setUint16(NE + 0x0C, 0x8000, true);          // library module
  dv.setUint16(NE + 0x20, nonres.length, true);
  dv.setUint16(NE + 0x22, HDR, true);             // segment table (0 entries)
  dv.setUint16(NE + 0x24, residentOff, true);     // resource table == resident: none
  dv.setUint16(NE + 0x26, residentOff, true);
  dv.setUint16(NE + 0x28, modrefOff, true);
  dv.setUint16(NE + 0x2A, importOff, true);
  dv.setUint32(NE + 0x2C, NE + nonresOff, true);  // absolute file offset
  bytes[NE + 0x36] = 2;                           // target OS: Windows
  dv.setUint16(NE + 0x3E, 0x030A, true);          // expects Windows 3.10
  bytes.set(resident, NE + residentOff);
  bytes.set(nonres, NE + nonresOff);
  return bytes;
}

// Never replaces a file already mounted at that path (an app that ships its
// own copy, or a test mounting real bytes).
function mountWin16SystemModules(vfs) {
  if (!vfs || !vfs.files) return 0;
  let mounted = 0;
  for (const [file, module] of WIN16_SYSTEM_MODULE_FILES) {
    const key = 'c:\\windows\\system\\' + file.toLowerCase();
    if (vfs.files.has(key)) continue;
    vfs.files.set(key, { data: win16ModuleStub(module), attrs: 0x20 });
    mounted++;
  }
  return mounted;
}

// File-presence placeholders for statically dispatched modules. These have
// no code/exports; `staticModule` keeps both hosts from mapping them as PEs.
// mountDirectXSystemModules preserves installed files at the system path.
// DDRAW.DLL and DSOUND.DLL carry 4.09.00.0904, the file version the DirectX
// 9.0c runtime installs on Windows 98, matching the DirectX version key
// lib/storage.js seeds (DirectX 9.0c: Direct3D 9/8, DirectDraw 7, DirectSound,
// DirectInput, DirectPlay are what the emulator implements). Installers read
// the file instead of the key: the Diablo II shareware installer takes
// GetFileVersionInfo of ddraw.dll/dsound.dll and refuses with "requires
// DirectX 6.1a or higher" when neither has a version (corpus sweep 2026-12-10).
// An app with `directx: 'absent'` gets them without a version, as on a machine
// with no DirectX runtime installed (58e90870a's Shadow Man DSETUP path).
// D3DRM.DLL carries no RT_VERSION.
//
// D3D8.DLL carries the DirectX 8.1 runtime's d3d8.dll version, 4.08.01.0881,
// on the same footing as OPENGL32/COMCTL32 below: the file stands for the
// module the emulator implements, and Direct3D 8 is implemented here (in WAT,
// on the D3D9 backend). The DirectX SDK's GetDXVersion sample, which games
// ship, decides "8.1 or newer" by that file's version alone once the DxDiag
// provider is unavailable; with no resource it reports "no DirectX 8" and the
// game refuses to start (Crimsonland: "DirectX8.1 or newer not detected"). It
// is what any Windows machine that can run a D3D8 game answers. dpnet.dll and
// d3d9.dll stay absent: a game that finds them may take a DirectPlay8 or
// Direct3D 9 path we have not chosen to claim.
//
// OPENGL32.DLL is here for the same reason as the DirectX files, though it is
// not DirectX: we dispatch it statically, and a game may look for the file
// before loading it. Serious Sam's Engine SearchPathA's OPENGL32.DLL (then
// 3DFXVGL.DLL) and, finding neither, reported "Cannot set display mode! ...
// unable to find display mode with OpenGL acceleration". It carries Win98
// SE's version remains as before; OpenGL metadata is outside this repair.
//
// COMCTL32.DLL likewise: the common controls are WAT wndprocs, never the
// Microsoft PE, but an app may find the file before it loads it. WinHelp
// SearchPathA's "comctl32.dll" before opening Help Topics and quits when it is
// absent. It carries Win98 SE's 4.72.3110.1, the control set WAT implements.
const DIRECTX_SYSTEM_MODULE_FILES = ['DDRAW.DLL', 'DSOUND.DLL', 'DPLAYX.DLL', 'D3DRM.DLL', 'D3D8.DLL',
  'OPENGL32.DLL', 'COMCTL32.DLL'];
// A component identity describes our implementation, never an installed
// Microsoft runtime. FileVersion is the legacy compatibility level used by
// callers which check the file after QI; ProductVersion is our contract revision.
// This does not promise every method of those interfaces: unsupported methods
// keep their explicit HRESULT failures. No DirectPlay8 component is provisioned.
const DIRECTPLAY_COMPONENT = Object.freeze({
  fileVersion: Object.freeze([4, 6, 3, 518]), // DirectPlay4 / DX6.1a compatibility
  productVersion: Object.freeze([1, 0, 0, 0]),
  interfaces: Object.freeze(['IDirectPlay2A', 'IDirectPlay3A', 'IDirectPlay4A',
    'IDirectPlay2', 'IDirectPlay3', 'IDirectPlay4']),
  provider: 'emulator-local / virtual-LAN dpl/1',
  // These are explicit E_NOTIMPL methods on the W interface, not success stubs.
  unsupportedWideMethods: Object.freeze(['GetPlayerAddress', 'SetSessionDesc',
    'GetGroupConnectionSettings', 'SecureOpen', 'SendChatMessage',
    'SetGroupConnectionSettings', 'GetPlayerAccount']),
  strings: Object.freeze({
    CompanyName: 'Wine Assembly',
    ProductName: 'Wine Assembly emulated DirectPlay',
    FileDescription: 'Emulator DirectPlay 2/3/4 A/W; bounded local and virtual LAN provider',
    OriginalFilename: 'DPLAYX.DLL',
    FileVersion: '4.6.3.518 (compatibility)',
    ProductVersion: '1.0.0.0',
    SpecialBuild: 'Emulated component; not a Microsoft runtime installation',
  }),
});
// The DirectX runtime release the defaults stand for; see lib/storage.js.
const DIRECTX_RUNTIME_VERSION = Object.freeze([4, 9, 0, 904]);
const DIRECTX_RUNTIME_FILES = ['DDRAW.DLL', 'DSOUND.DLL'];
const DIRECTX_MODULE_VERSIONS = { 'D3D8.DLL': [4, 8, 1, 881],
  'DDRAW.DLL': DIRECTX_RUNTIME_VERSION, 'DSOUND.DLL': DIRECTX_RUNTIME_VERSION,
  'DPLAYX.DLL': DIRECTPLAY_COMPONENT.fileVersion,
  'OPENGL32.DLL': [4, 10, 0, 2222], 'COMCTL32.DLL': [4, 72, 3110, 1] };
function directXVersionInfo(version, component) {
  const blob = new Uint8Array(92);
  const dv = new DataView(blob.buffer);
  dv.setUint16(0, 92, true);                      // wLength
  dv.setUint16(2, 52, true);                      // wValueLength
  const key = 'VS_VERSION_INFO';
  for (let i = 0; i < key.length; i++) dv.setUint16(6 + i * 2, key.charCodeAt(i), true);
  const [major, minor, build, priv] = version;
  const ms = ((major << 16) | minor) >>> 0, ls = ((build << 16) | priv) >>> 0;
  const fixed = [0xFEEF04BD, 0x00010000, ms, ls, ms, ls,
    0x3f, 0, 4 /* VOS__WINDOWS32 */, 2 /* VFT_DLL */, 0, 0, 0];
  fixed.forEach((v, i) => dv.setUint32(40 + i * 4, v, true));
  if (component) {
    const [a, b, c, d] = component.productVersion;
    dv.setUint32(56, ((a << 16) | b) >>> 0, true);
    dv.setUint32(60, ((c << 16) | d) >>> 0, true);
    dv.setUint32(68, 0x20, true); // VS_FF_SPECIALBUILD; see SpecialBuild string
    // Standard version-resource tree; both VERSION A/W APIs read these bytes.
    const text = s => {
      const out = new Uint8Array((s.length + 1) * 2), view = new DataView(out.buffer);
      for (let i = 0; i < s.length; i++) view.setUint16(i * 2, s.charCodeAt(i), true);
      return out;
    };
    const align = n => (n + 3) & ~3;
    const node = (key, value, type, children = []) => {
      const name = text(key), valueAt = align(6 + name.length);
      const childrenAt = align(valueAt + value.length);
      const size = childrenAt + children.reduce((n, child) => n + align(child.length), 0);
      const out = new Uint8Array(size), view = new DataView(out.buffer);
      view.setUint16(0, size, true); view.setUint16(2, type ? value.length / 2 : value.length, true);
      view.setUint16(4, type, true); out.set(name, 6); out.set(value, valueAt);
      let at = childrenAt;
      for (const child of children) { out.set(child, at); at += align(child.length); }
      return out;
    };
    const strings = Object.entries(component.strings).map(([key, value]) => node(key, text(value), 1));
    return node('VS_VERSION_INFO', blob.subarray(40), 0, [
      node('StringFileInfo', new Uint8Array(), 1, [node('040904b0', new Uint8Array(), 1, strings)]),
      node('VarFileInfo', new Uint8Array(), 1, [node('Translation', new Uint8Array([9, 4, 0xb0, 4]), 0)]),
    ]);
  }
  return blob;
}

function directXModuleStub(file, options = {}) {
  const RSRC_FILE = 0x200;
  const RSRC_RVA = 0x1000;
  const upper = String(file || '').toUpperCase();
  const versionFields = options.directx === 'absent' && DIRECTX_RUNTIME_FILES.includes(upper)
    ? null : DIRECTX_MODULE_VERSIONS[upper];
  const version = versionFields ? directXVersionInfo(versionFields,
    String(file || '').toUpperCase() === 'DPLAYX.DLL' ? DIRECTPLAY_COMPONENT : null) : null;
  const rsrcSize = version ? 0x58 + version.length : 0;
  const rawSize = Math.max(0x200, (rsrcSize + 0x1ff) & ~0x1ff);
  const bytes = new Uint8Array(RSRC_FILE + rawSize);
  const dv = new DataView(bytes.buffer);
  bytes[0] = 0x4d; bytes[1] = 0x5a;               // MZ
  dv.setUint32(0x3c, 0x40, true);
  bytes.set([0x50, 0x45, 0, 0], 0x40);            // PE\0\0
  dv.setUint16(0x44, 0x14c, true);                // i386
  dv.setUint16(0x46, 1, true);                    // one section
  dv.setUint16(0x54, 0xE0, true);                 // optional header size
  dv.setUint16(0x56, 0x2102, true);               // DLL | 32-bit | executable
  const opt = 0x58;
  dv.setUint16(opt, 0x10b, true);                 // PE32
  dv.setUint32(opt + 28, 0x10000000, true);       // ImageBase
  dv.setUint32(opt + 32, 0x1000, true);           // SectionAlignment
  dv.setUint32(opt + 36, 0x200, true);            // FileAlignment
  dv.setUint16(opt + 40, 4, true);                // OS 4.0
  dv.setUint16(opt + 48, 4, true);                // subsystem 4.0
  dv.setUint32(opt + 56, RSRC_RVA + Math.max(0x1000, (rsrcSize + 0xfff) & ~0xfff), true);
  dv.setUint32(opt + 60, RSRC_FILE, true);        // SizeOfHeaders
  dv.setUint16(opt + 68, 2, true);                // Windows GUI
  dv.setUint32(opt + 92, 16, true);               // NumberOfRvaAndSizes
  dv.setUint32(opt + 96 + 2 * 8, version ? RSRC_RVA : 0, true);
  dv.setUint32(opt + 96 + 2 * 8 + 4, rsrcSize, true);
  const sec = opt + 0xE0;
  bytes.set([0x2e, 0x72, 0x73, 0x72, 0x63], sec); // .rsrc
  dv.setUint32(sec + 8, rsrcSize, true);
  dv.setUint32(sec + 12, RSRC_RVA, true);
  dv.setUint32(sec + 16, rawSize, true);
  dv.setUint32(sec + 20, RSRC_FILE, true);
  dv.setUint32(sec + 36, 0x40000040, true);       // initialized data, readable
  if (!version) return bytes;
  // Type 16 (RT_VERSION) -> id 1 -> language 0x409 -> the data entry.
  const dir = (at, id, target) => {
    dv.setUint16(RSRC_FILE + at + 14, 1, true);   // one id entry
    dv.setUint32(RSRC_FILE + at + 16, id, true);
    dv.setUint32(RSRC_FILE + at + 20, target, true);
  };
  dir(0x00, 16, 0x80000018);
  dir(0x18, 1, 0x80000030);
  dir(0x30, 0x409, 0x48);
  dv.setUint32(RSRC_FILE + 0x48, RSRC_RVA + 0x58, true);
  dv.setUint32(RSRC_FILE + 0x4c, version.length, true);
  bytes.set(version, RSRC_FILE + 0x58);
  return bytes;
}

// The guest-filesystem half of a CLI LoadLibrary lookup: the exact VFS path
// first (a bare LoadLibraryA("lang.dll") is relative to the current
// directory, and keys are case-folded), then the usual fallbacks. A DirectX
// system-file stub (mountDirectXSystemModules, staticModule) stands for a
// module the emulator dispatches itself and has no code or exports: mapping it
// as a DLL zeroed every DDRAW import of NFS III's softtria.dll/d3da.dll and the
// game jumped to 0 at boot. The browser's has_dll_file already skips these.
function findVfsDllBytes(vfs, fileName, fullName) {
  if (!vfs || !vfs.files) return null;
  let resolved = '';
  try { resolved = vfs._resolvePath(fullName); } catch (_) {}
  const usable = entry => entry && entry.data && !entry.staticModule ? entry.data : null;
  const own = resolved && usable(vfs.files.get(resolved));
  if (own) return own;
  for (const p of [String(fullName).toLowerCase(), 'c:\\' + fileName,
    'c:\\plugins\\' + fileName, 'c:\\windows\\system\\' + fileName]) {
    const hit = usable(vfs.files.get(p));
    if (hit) return hit;
  }
  return null;
}

function mountDirectXSystemModules(vfs, options = {}) {
  if (!vfs || !vfs.files) return 0;
  let mounted = 0;
  for (const file of DIRECTX_SYSTEM_MODULE_FILES) {
    const key = 'c:\\windows\\system\\' + file.toLowerCase();
    const existing = vfs.files.get(key);
    // Retained VFS snapshots can contain our old versioned placeholders.
    // Only the explicit staticModule marker identifies those as synthetic;
    // never replace an installed file based on its version/name alone.
    if (existing && (!existing.staticModule || file === 'OPENGL32.DLL')) continue;
    const data = directXModuleStub(file, options);
    if (existing && existing.data && existing.data.length === data.length &&
        data.every((value, i) => existing.data[i] === value)) continue;
    vfs.files.set(key, { data, attrs: 0x20, staticModule: true });
    mounted++;
  }
  return mounted;
}

// seeds       — host-specific specs to load first, in order, whatever the
//               EXE's imports say (the browser's per-app `dlls` list, which
//               carries app-local DLLs the registry cannot name).
// loadSpec    — async (spec) => { name, bytes } | null. Returning null means
//               "not shipped here", and the walk simply skips it.
// isLoadable  — (name) => bool; defaults to the shared registry's list, which
//               is what separates "load this as a real PE" from "let the WAT
//               stub handlers answer for it".
// onMissing   — (name, spec) => void; a seed or loadable DLL loadSpec could
//               not find.
async function resolveDllGraph(opts) {
  const {
    exeBytes = null,
    seeds = [],
    loadSpec,
    detectRequiredDlls,
    isLoadable = (dllReg && dllReg.isLoadableDll) || (() => true),
    onLog = null,
    onMissing = null,
  } = opts || {};

  const configs = [];
  const queued = new Set();
  const queue = [];

  const depsOf = (bytes) => {
    if (!detectRequiredDlls || !bytes) return [];
    try { return detectRequiredDlls(bytes) || []; } catch (_) {
      // A DLL we cannot parse simply contributes no dependencies.
      return [];
    }
  };

  const take = async (spec, { checkLoadable }) => {
    const nameHint = String(spec).split(/[\\/]/).pop();
    if (queued.has(nameHint.toLowerCase())) return;
    if (checkLoadable && !isLoadable(nameHint)) return;
    let cfg = null;
    try { cfg = await loadSpec(spec); } catch (e) {
      if (onLog) onLog(`DLL ${nameHint}: ${e && e.message ? e.message : e}`);
      return;
    }
    if (!cfg || !cfg.bytes) {
      // A DLL the registry says to load as a real PE, or a seed the app
      // names, that is not on disk: its imports fall to WAT stubs, and an
      // ordinal import from it later crashes as "<ord>" with nothing tying
      // it back here. test/binaries/dlls is gitignored, so a fresh worktree
      // has none of them.
      if (onMissing) onMissing(nameHint, spec, { seed: !checkLoadable });
      return;
    }
    const key = String(cfg.name || nameHint).toLowerCase();
    if (queued.has(key)) return;
    queued.add(key);
    queued.add(nameHint.toLowerCase());
    configs.push(cfg);
    for (const dep of depsOf(cfg.bytes)) {
      if (!queued.has(String(dep).toLowerCase())) queue.push(dep);
    }
  };

  for (const seed of seeds) await take(seed, { checkLoadable: false });

  const required = depsOf(exeBytes);
  if (required.length && onLog) onLog(`Detected DLLs: ${required.join(', ')}`);
  // Old MFC builds import their matching CRT during DllMain, so msvcrt20 has
  // to come first even when the import directory lists MFC first.
  const ordered = dllReg && dllReg.orderDlls ? dllReg.orderDlls(required) : [...required];
  queue.push(...ordered);

  while (queue.length) await take(queue.shift(), { checkLoadable: true });

  return configs;
}

// A loaded module is also a file in an installed Windows tree. Keep the
// authentic bytes visible at both the app-directory compatibility alias and
// the Win9x system directory so SearchPath/CreateFile/resource extraction can
// reopen the module after the PE loader has mapped it.
function mountLoadedDllFiles(vfs, configs) {
  if (!vfs || !vfs.files) return 0;
  let mounted = 0;
  for (const config of configs || []) {
    if (!config || !config.name || !config.bytes) continue;
    const name = String(config.name).split(/[\\/]/).pop().toLowerCase();
    const entry = { data: config.bytes, attrs: 0x20 };
    vfs.files.set('c:\\' + name, entry);
    vfs.files.set('c:\\windows\\system\\' + name, entry);
    mounted++;
  }
  return mounted;
}

// Copy the EXE into the staging buffer and hand it to the WAT loader.
//
// Self-extracting installers append their archive after the PE image, so the
// file can be far larger than the loader needs. The staging buffer sits below
// emulator-private tables — the API hash table among them — and an unbounded
// copy walks straight through them, after which every import resolves to
// api_id 0xFFFF and the app dies on its first call. Both hosts had their own
// transcription of that clamp.
function mzImageSignature(bytes) {
  if (!bytes || bytes.length < 0x40 || bytes[0] !== 0x4d || bytes[1] !== 0x5a) return '';
  const offset = (bytes[0x3c] | (bytes[0x3d] << 8) |
    (bytes[0x3e] << 16) | (bytes[0x3f] << 24)) >>> 0;
  if (offset + 2 > bytes.length) return '';
  return String.fromCharCode(bytes[offset], bytes[offset + 1]);
}

// Stages an image for load_pe and returns the staged byte count plus the
// section bytes it could not write yet: those at RVAs past the GUEST_BASE
// region. load_pe page-backs that part of an oversized image
// ($pe_image_tail_map) and resets the sparse map first, so they are written
// after it returns, through finishPeTail (issue #43). GUEST_BASE + rva there is
// emulator memory, not the image.
function stagePeImage(exports, memoryBuffer, exeBytes, log) {
  const say = log || ((m) => console.log(m));
  const staging = exports.get_staging();
  const cap = exports.get_staging_size();
  const staged = Math.min(exeBytes.length, cap);
  const signature = mzImageSignature(exeBytes);
  let image = null;
  let overlaySections = null;
  let stagedBytes = exeBytes.subarray(0, staged);
  if (staged < exeBytes.length) {
    if (signature === 'NE') {
      // Win16 installers commonly append a large compressed archive to a
      // small NE launcher. The NE loader consumes the header, segments and
      // resources from the staged prefix; the program reopens its full file
      // through the VFS when it needs the appended payload.
      say(`[ne] staging ${staged} of ${exeBytes.length} bytes ` +
        `(buffer is ${cap}); appended self-extractor data stays in the VFS`);
    } else {
      say(`[pe] staging ${staged} of ${exeBytes.length} bytes ` +
        `(buffer is ${cap}); mapping PE section tails directly`);
      const pe = (typeof require === 'function')
        ? require('./pe')
        : (typeof window !== 'undefined' ? window.peLib : null);
      if (!pe || typeof pe.readPE !== 'function') {
        throw new Error('PE section reader is unavailable for an oversized executable');
      }
      image = pe.readPE(exeBytes);

      // WinZip-style SFX launchers put the appended ZIP in one final,
      // discardable PE section and reopen their own file to read it. Mapping a
      // very large overlay into our fixed direct-image arena would overwrite
      // PE_STAGING and the runtime regions beyond it before load_pe can read
      // the MZ header. Keep that exact final overlay in the VFS and present a
      // launcher-only image to the WAT loader.
      const stagingEnd = staging + cap;
      const guestBase = exports.get_guest_base() >>> 0;
      overlaySections = new Set(image.sections.filter(section => {
        const mappedSize = Math.max(section.vsize, section.rawSize);
        const destination = guestBase + section.rva;
        return !!(section.chr & 0x02000000) && section.rawOff > 0 &&
          section.rawSize > 0 && section.rawOff + section.rawSize === exeBytes.length &&
          destination < stagingEnd && destination + mappedSize > staging;
      }));
      if (overlaySections.size) {
        stagedBytes = new Uint8Array(stagedBytes);
        const view = new DataView(stagedBytes.buffer, stagedBytes.byteOffset, stagedBytes.byteLength);
        const optionalSize = view.getUint16(image.peOff + 20, true);
        const sectionTable = image.peOff + 24 + optionalSize;
        image.sections.forEach((section, index) => {
          if (!overlaySections.has(section)) return;
          const sectionHeader = sectionTable + index * 40;
          view.setUint32(sectionHeader + 8, 0, true);  // VirtualSize
          view.setUint32(sectionHeader + 16, 0, true); // SizeOfRawData
        });
        const sectionAlignment = view.getUint32(image.peOff + 56, true);
        const retainedEnd = image.sections.reduce((end, section) => overlaySections.has(section)
          ? end : Math.max(end, section.rva + Math.max(section.vsize, section.rawSize)), 0);
        const launcherSize = Math.ceil(retainedEnd / sectionAlignment) * sectionAlignment;
        view.setUint32(image.peOff + 80, launcherSize, true); // SizeOfImage
        const overlayBytes = [...overlaySections].reduce((sum, section) => sum + section.rawSize, 0);
        say(`[pe] leaving ${overlayBytes} discardable SFX overlay bytes in the VFS; ` +
          `launcher image is ${launcherSize} bytes`);
      }
    }
  }
  noteImageBeyondGuestRegion(stagedBytes, say);
  new Uint8Array(memoryBuffer).set(stagedBytes, staging);
  const tail = [];
  if (staged < exeBytes.length && signature !== 'NE') {
    const guestBase = exports.get_guest_base() >>> 0;
    const memory = new Uint8Array(memoryBuffer);
    // After the SFX overlay rewrite above, which may shrink it.
    const sizeOfImage = new DataView(stagedBytes.buffer, stagedBytes.byteOffset, stagedBytes.byteLength)
      .getUint32(image.peOff + 80, true);
    let hydrated = 0;
    for (const section of image.sections) {
      if (overlaySections && overlaySections.has(section)) continue;
      // PointerToRawData=0 is BSS. Do not use the UDATA characteristic alone:
      // packers commonly combine CODE/IDATA/UDATA on one section that still
      // has real raw bytes, and the WAT loader maps those bytes as initialized.
      if (!section.rawOff || !section.rawSize) continue;
      // load_pe cannot see past the staged prefix, so its -7 check for raw
      // data that starts outside the file is made here (issue #43).
      if (section.rawOff > exeBytes.length) {
        throw new Error(`PE loader rejected image (load_pe -7): section ${section.name || '?'} ` +
          `raw data starts at ${section.rawOff}, past the ${exeBytes.length}-byte file`);
      }
      // Bytes past VirtualSize that run beyond SizeOfImage are not mapped,
      // as in load_pe; a raw tail past the end of the file is zero filled.
      const imageRoom = Math.max(0, sizeOfImage - section.rva);
      const rawEnd = section.rawOff + Math.min(section.rawSize, imageRoom);
      const start = Math.max(staged, section.rawOff);
      const end = Math.min(exeBytes.length, rawEnd);
      const zeroEnd = Math.max(start, rawEnd);
      if (zeroEnd <= start) continue;
      // Split at the GUEST_BASE region's end: the head is written now, the
      // part past it after load_pe has page-backed it.
      const rvaStart = section.rva + (start - section.rawOff);
      const headEnd = Math.min(zeroEnd, start + Math.max(0, guestImageRegionSize() - rvaStart));
      if (zeroEnd > headEnd) {
        tail.push({ rva: rvaStart + (headEnd - start), start: headEnd, end: Math.max(headEnd, end), zeroEnd });
      }
      if (headEnd <= start) continue;
      const destination = guestBase + rvaStart;
      if (destination < 0 || destination + (headEnd - start) > memory.length) {
        throw new Error(`PE section ${section.name || '?'} exceeds guest image memory`);
      }
      const headData = Math.min(end, headEnd);
      if (headData > start) {
        memory.set(exeBytes.subarray(start, headData), destination);
        hydrated += headData - start;
      }
      if (headEnd > Math.max(start, headData))
        memory.fill(0, destination + (Math.max(start, headData) - start), destination + (headEnd - start));
    }
    say(`[pe] prehydrated ${hydrated} mapped section-tail bytes` +
      (tail.length ? `; ${tail.reduce((n, t) => n + (t.zeroEnd - t.start), 0)} more past the ` +
        'GUEST_BASE region follow load_pe' : ''));
  }
  return { staged, tail, exeBytes };
}

function guestImageRegionSize() {
  const regionMap = (typeof require === 'function')
    ? require('./region-map.generated')
    : (typeof globalThis !== 'undefined' ? globalThis.RegionMap : null);
  if (!regionMap || !regionMap.SIZE || !regionMap.SIZE.GUEST_BASE)
    throw new Error('region map is unavailable: cannot place PE section bytes');
  return regionMap.SIZE.GUEST_BASE;
}

// Stage only. An image with section bytes to write past the GUEST_BASE region
// cannot be finished here: use stageAndLoadPe / stageAndLoadPeOwned.
function stagePe(exports, memoryBuffer, exeBytes, log) {
  const { staged, tail } = stagePeImage(exports, memoryBuffer, exeBytes, log);
  if (tail.length) throw new Error('PE has section bytes past the GUEST_BASE region; ' +
    'they can only be written after load_pe (use stageAndLoadPe)');
  return staged;
}

// Writes the deferred tail bytes once load_pe has returned. $pe_image_tail_map
// commits the whole tail as one contiguous VIRTUAL_BACKING record and checks
// that it is, so one translation of its first page places all of it.
function finishPeTail(plan, tailWa, memoryBuffer, say) {
  if (!plan.tail.length) return;
  const memory = new Uint8Array(memoryBuffer);
  const gb = guestImageRegionSize();
  let written = 0;
  for (const t of plan.tail) {
    const destination = tailWa + (t.rva - gb);
    if (!tailWa || destination + (t.zeroEnd - t.start) > memory.length)
      throw new Error('PE loader left no page backing for the image tail past the GUEST_BASE region');
    if (t.end > t.start) {
      memory.set(plan.exeBytes.subarray(t.start, t.end), destination);
      written += t.end - t.start;
    }
    if (t.zeroEnd > t.end) memory.fill(0, destination + (t.end - t.start), destination + (t.zeroEnd - t.start));
  }
  say(`[pe] wrote ${written} section bytes into the page-backed image tail`);
}

// load_pe admits an EXE whose SizeOfImage passes the GUEST_BASE region as long
// as it stops short of the guest stack (the Neverwinter Nights demo's BSS runs
// ~34 MB past it). The part past the region is page-backed from the sparse
// VIRTUAL_BACKING pool, not GUEST_BASE + rva (issue #43); say so, since it
// takes pool space and the image is no longer one linear run.
function noteImageBeyondGuestRegion(bytes, say) {
  const regionMap = (typeof require === 'function')
    ? require('./region-map.generated')
    : (typeof globalThis !== 'undefined' ? globalThis.RegionMap : null);
  if (!regionMap || !regionMap.SIZE || bytes.length < 0x40) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0x5A4D) return;
  const peOff = view.getUint32(0x3C, true);
  if (peOff > bytes.length - 0x58 || view.getUint32(peOff, true) !== 0x00004550) return;
  const sizeOfImage = view.getUint32(peOff + 80, true);
  const region = regionMap.SIZE.GUEST_BASE;
  if (sizeOfImage > region) {
    say(`[pe] SizeOfImage 0x${sizeOfImage.toString(16)} passes the ` +
      `0x${region.toString(16)}-byte guest image region; its last ` +
      `0x${(sizeOfImage - region).toString(16)} bytes are page-backed from the sparse pool`);
  }
}

// load_pe (and the load_ne it hands a 16-bit image to) returns an entry point
// or one of these codes; see the head of $load_pe and $pe_image_preflight.
// Every one is a process that must not start (issues #22, #43): an entry of
// 0xFFFFFFFA used to be "run" as an address.
function loadPeFailureReason(code) {
  switch (code) {
    case 0: return 'could not allocate the static TLS slot array';
    case -1: return 'no MZ header: not an executable';
    case -2: return 'no PE or NE header at e_lfanew (truncated or not a Windows image)';
    case -3: return 'NE image has more segments than the Win16 selector table holds';
    case -4: return 'a previous Win16 process still owns the shared Win16 arena';
    case -5: return 'malformed import directory, or its imports do not fit the thunk zone';
    case -6: return 'malformed or unsupported PE headers (not an i386 PE32 image, or headers outside the file)';
    case -7: return 'section table or section raw data lies outside the file';
    case -8: return 'a section lies outside SizeOfImage';
    case -9: return 'SizeOfImage does not fit the guest image window';
    case -10: return 'the image tail past the GUEST_BASE region could not be page-backed';
    case -11: return 'malformed or unsupported main EXE TLS callback initialization';
    // An unlisted small negative is a new failure code this list lacks.
    default: return code < 0 && code >= -256 ? 'unknown failure code' : null;
  }
}
function checkLoadPeEntry(entry) {
  const code = entry | 0;
  const reason = loadPeFailureReason(code);
  if (reason !== null) throw new Error(`PE loader rejected image (load_pe ${code}): ${reason}`);
  return entry;
}

function stageAndLoadPe(exports, memoryBuffer, exeBytes, log) {
  const say = log || ((m) => console.log(m));
  const plan = stagePeImage(exports, memoryBuffer, exeBytes, log);
  const staged = plan.staged;
  const entry = checkLoadPeEntry(exports.load_pe(staged) >>> 0);
  if (plan.tail.length) finishPeTail(plan, exports.guest_to_wasm(
    (exports.get_image_base() + guestImageRegionSize()) >>> 0) >>> 0, memoryBuffer, say);
  say('PE loaded. Entry: 0x' + entry.toString(16).padStart(8, '0'));
  return { entry, staged };
}

// The caller owns a quiescent startup interval. Placement comes from the
// owning instance, not the host shadow; only byte copying stays host-side.
// Keep oversized PE/NE/overlay handling in the canonical stagePe function.
async function stageAndLoadPeOwned(owner, memoryBuffer, exeBytes, log) {
  const values = await owner.read(['get_staging', 'get_staging_size', 'get_guest_base']);
  for (const name of ['get_staging', 'get_staging_size', 'get_guest_base'])
    if (!Number.isInteger(values[name]) || values[name] < 0)
      throw new Error('missing or invalid PE placement export: ' + name);
  if (values.get_staging_size <= 0 || values.get_staging + values.get_staging_size > memoryBuffer.byteLength)
    throw new Error('invalid PE staging range');
  const plan = stagePeImage({
    get_staging: () => values.get_staging,
    get_staging_size: () => values.get_staging_size,
    get_guest_base: () => values.get_guest_base,
  }, memoryBuffer, exeBytes, log);
  const staged = plan.staged;
  const entry = checkLoadPeEntry((await owner.call('load_pe', staged)) >>> 0);
  if (plan.tail.length) {
    const imageBase = (await owner.call('get_image_base')) >>> 0;
    const tailWa = (await owner.call('guest_to_wasm', (imageBase + guestImageRegionSize()) >>> 0)) >>> 0;
    finishPeTail(plan, tailWa, memoryBuffer, log || (() => {}));
  }
  if (log) log('PE loaded. Entry: 0x' + entry.toString(16).padStart(8, '0'));
  return { entry, staged };
}

async function configureExeOwned(owner, memoryBuffer, { name, drive, args } = {}) {
  if (drive !== undefined) await owner.call('set_exe_drive', drive);
  const fields = [['set_exe_name', name], ['set_extra_cmdline', args]]
    .filter(([,value]) => value !== undefined && value !== null && value !== '');
  if (!fields.length) return;
  const {get_staging: at, get_staging_size: capacity} = await owner.read(['get_staging','get_staging_size']);
  if (!Number.isInteger(at) || !Number.isInteger(capacity) || at < 0 || capacity <= 0 ||
      at + capacity > memoryBuffer.byteLength) throw new Error('invalid executable metadata staging range');
  for (const [setter, value] of fields) {
    const bytes = new TextEncoder().encode(value);
    if (bytes.length > capacity) throw new Error('executable metadata exceeds staging capacity');
    new Uint8Array(memoryBuffer, at, bytes.length).set(bytes);
    await owner.call(setter, at, bytes.length);
  }
}

// Win9x hands an application's VirtualAlloc/heap memory out low in its
// address space, bottom-up from 0x00400000, so nothing a Win98 program ever
// sees is above 0x10000000 -- and some code relies on it: Age of Wonders'
// image library aligns record pointers with `and esi, 0x0FFFFFFC`, which on
// our top-down arena (from 0x7F000000) silently drops the top nibble and the
// sprite blitter then runs on garbage. An app with that assumption sets
// virtualAllocTop: 0x10000000 in lib/apps.js; reservations then start just
// below 256MB and grow down towards the direct window. Must follow load_pe,
// which resets the cursor, and precede the first DllMain.
function applyVirtualAllocTop(exports, top) {
  if (!top || !exports.set_virtual_alloc_top) return false;
  exports.set_virtual_alloc_top(top >>> 0);
  return true;
}

// The staging buffer doubles as scratch for these two: load_pe has already
// consumed it by the time either is called.
function writeToStaging(exports, memoryBuffer, text) {
  const bytes = new TextEncoder().encode(text);
  const staging = exports.get_staging();
  new Uint8Array(memoryBuffer).set(bytes, staging);
  return { off: staging, len: bytes.length };
}

function setExeName(exports, memoryBuffer, name) {
  if (!exports.set_exe_name) return;
  const { off, len } = writeToStaging(exports, memoryBuffer, name);
  exports.set_exe_name(off, len);
}

function exeDriveForPath(guestPath) {
  const match = /^([a-z]):[\\/]/i.exec(String(guestPath || ''));
  return match ? match[1].toUpperCase().charCodeAt(0) : 0x43;
}

function setExeDrive(exports, guestPath) {
  if (!exports.set_exe_drive) return;
  exports.set_exe_drive(exeDriveForPath(guestPath));
}

function setExtraCmdline(exports, memoryBuffer, args) {
  if (!exports.set_extra_cmdline || !args) return;
  const { off, len } = writeToStaging(exports, memoryBuffer, args);
  exports.set_extra_cmdline(off, len);
}

function setEnvironmentVariable(exports, memoryBuffer, name, value) {
  if (!exports.set_process_environment_a || !exports.get_staging) return false;
  const args = stageEnvironmentVariable(memoryBuffer, exports.get_staging() >>> 0,
    exports.get_staging_size ? exports.get_staging_size() >>> 0 : undefined, name, value);
  return !!exports.set_process_environment_a(...args);
}

// Like executable metadata, this uses shared staging only while startup is
// quiescent. Await consumption before staging the next variable or DLL.
async function setEnvironmentVariableOwned(owner, memoryBuffer, name, value) {
  if (!owner.supports('set_process_environment_a') || !owner.supports('get_staging')) return false;
  const placement = await owner.read(['get_staging', 'get_staging_size']);
  if (!Number.isInteger(placement.get_staging_size) || placement.get_staging_size <= 0)
    throw new Error('invalid process environment staging capacity');
  const args = stageEnvironmentVariable(memoryBuffer, placement.get_staging,
    placement.get_staging_size, name, value);
  return !!(await owner.call('set_process_environment_a', ...args));
}

function stageEnvironmentVariable(memoryBuffer, at, capacity, name, value) {
  name = String(name);
  if (!name || name.includes('\0') || name.includes('=')) {
    throw new Error(`invalid process environment name: ${JSON.stringify(name)}`);
  }
  if (value !== null && value !== undefined && String(value).includes('\0')) {
    throw new Error(`process environment value for ${name} contains NUL`);
  }
  const mem = new Uint8Array(memoryBuffer);
  const nameBytes = new TextEncoder().encode(name);
  const valueBytes = value === null || value === undefined
    ? null : new TextEncoder().encode(String(value));
  const size = nameBytes.length + 1 + (valueBytes === null ? 0 : valueBytes.length + 1);
  if (!Number.isInteger(at) || at < 0 || size > memoryBuffer.byteLength - at ||
      (capacity !== undefined && (!Number.isInteger(capacity) || capacity < size ||
        capacity > memoryBuffer.byteLength - at))) throw new Error('invalid process environment staging range');
  const nameGuest = at;
  const valueGuest = valueBytes ? nameGuest + nameBytes.length + 1 : 0;
  mem.set(nameBytes, nameGuest);
  mem[nameGuest + nameBytes.length] = 0;
  if (valueBytes) {
    mem.set(valueBytes, valueGuest);
    mem[valueGuest + valueBytes.length] = 0;
  }
  return [nameGuest, valueGuest];
}

// Resolved on use, not at load: the browser loads these as classic scripts and
// the order of the <script> tags is not this file's business.
function dllLoader() {
  if (typeof require === 'function') return require('./dll-loader');
  return (typeof globalThis !== 'undefined' && globalThis.DllLoader) || null;
}

function dibLoader() {
  if (typeof require === 'function') return require('./dib');
  if (typeof window === 'undefined') return null;
  if (typeof window.extractBitmapBytes === 'function') return window;
  return window.dibLib || null;
}

function readGuestCString(memoryBuffer, wasmAddr, max) {
  const mem = new Uint8Array(memoryBuffer);
  const limit = max || 260;
  let out = '';
  for (let i = 0; i < limit; i++) {
    const ch = mem[wasmAddr + i];
    if (!ch) break;
    out += String.fromCharCode(ch);
  }
  return out;
}

// A DLL's bitmap resources are drawn by the host, not the guest, so both hosts
// keep a loadAddr -> { bitmapBytes } map on whatever object they call a context.
// Apply an asynchronous mapped notification only to its still-current row.
// Validate again after parsing/copying resources: the guest can retire while
// this host task runs, but no host message handler can interleave this task.
function registerMappedDll(host, exports, memory, record, say = () => {}) {
  const loader = dllLoader(), result = record && record.result;
  if (!host || !result || !loader.isCurrentDllMapping(exports, memory, result)) return false;
  registerDllBitmaps(host, record.fileName, record.bytes, result.loadAddr, say, result.generation);
  if (!loader.isCurrentDllMapping(exports, memory, result)) {
    if (host.dllResources && host.dllResources[result.loadAddr] &&
        host.dllResources[result.loadAddr].generation === result.generation) delete host.dllResources[result.loadAddr];
    return false;
  }
  if (host.registerModule) host.registerModule(record.fileName, result.loadAddr, result.generation);
  return true;
}

function publishScopedDlls(host, exports, memory, completion, say = () => {}) {
  for (const record of completion.mapped || []) registerMappedDll(host, exports, memory, record, say);
  for (const row of completion.retired || []) {
    if (host.dllResources?.[row.loadAddr]?.generation === row.generation) delete host.dllResources[row.loadAddr];
    host.unregisterDllModule?.(row);
  }
}

function registerDllBitmaps(host, fileName, bytes, loadAddr, say, generation = 0) {
  const dib = dibLoader();
  if (!host) return;
  // Reused image addresses cannot inherit bitmap bytes from an older DLL,
  // even when this optional host parser rejects the new image's resources.
  host.dllResources = host.dllResources || {};
  host.dllResources[loadAddr] = { bitmapBytes: {}, generation };
  if (!dib || typeof dib.extractBitmapBytes !== 'function') return;
  try {
    const bitmapBytes = dib.extractBitmapBytes(bytes);
    const count = Object.keys(bitmapBytes).length;
    host.dllResources = host.dllResources || {};
    host.dllResources[loadAddr] = { bitmapBytes, generation };
    if (!count) return;
    say(`DLL resources: ${fileName} has ${count} bitmaps`);
  } catch (_) {}
}

// The LoadLibraryA yield (yield_reason=5). The WAT handler has already parked
// EIP/ESP; everything below is the same in both hosts except where the bytes
// come from, so that — and only that — is the callback.
//
// findDll(fileName, fullName) -> bytes | null | Promise of either.
// onLoaded({ result, fileName, bytes }) runs after the image is in memory and
// before its imports are patched: the CLI records the module base there so
// `module+0xVA` probes resolve, the browser remembers the bytes for a later
// LoadLibrary of the same name.
// The path Windows records for a module is the full path the loader found it
// at, never the spelling passed to LoadLibrary: GetModuleFileName answers with
// it, and programs cut their own directory out of it. Hitman's System.dll
// does strrchr(path, '\\') on its own module name and appends each engine
// DLL and HitmanDlc.dlc; given the bare "System.dll" it built
// "System.dll\HitmanDlc.dlc", CreateFile failed, and the engine called through
// a NULL vtable. A relative name is looked for in the EXE's directory first,
// so that is where it resolves (the same rule as the CLI's besideExeGuestPath).
function exeModuleFileName(exports) {
  if (!exports || !exports.exe_module_file_name || !exports.guest_alloc || !exports.guest_read8) return '';
  const buf = exports.guest_alloc(261) >>> 0;
  if (!buf) return '';
  try {
    const n = exports.exe_module_file_name(buf, 261) >>> 0;
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(exports.guest_read8(buf + i) & 0xFF);
    return s;
  } finally { if (exports.guest_free) exports.guest_free(buf); }
}

function absoluteModulePath(exports, name) {
  const s = String(name || '').replace(/\//g, '\\');
  if (!s || /^[a-z]:\\/i.test(s) || s.startsWith('\\\\')) return s;
  const exe = exeModuleFileName(exports);
  if (!/^[a-z]:\\/i.test(exe)) return s;
  if (/^[a-z]:/i.test(s)) return s; // drive-relative: no per-drive cwd to resolve against
  const joined = s.startsWith('\\') ? exe.slice(0, 2) + s
    : exe.slice(0, exe.lastIndexOf('\\') + 1) + s;
  const out = [];
  for (const part of joined.split('\\')) {
    if (part === '' || part === '.') continue;
    if (part === '..') { if (out.length > 1) out.pop(); continue; }
    out.push(part);
  }
  return out.join('\\');
}

function pendingLoadLibraryName(exports, memoryBuffer, override) {
  if (override !== undefined) return { dllName: override, fileName: override.split('\\').pop().toLowerCase() };
  const nameWA = exports.get_loadlib_name ? exports.get_loadlib_name() >>> 0 : 0;
  const dllName = nameWA ? readGuestCString(memoryBuffer, nameWA) : '';
  return { dllName, fileName: dllName.split('\\').pop().toLowerCase() };
}

// Windows maps a DLL's static imports before the DLL itself, and runs their
// DllMains first. The boot walk (resolveDllGraph) does that for the EXE's
// graph, but a LoadLibrary at run time mapped only the named file, so an
// import of a module nothing had loaded yet fell to the WAT stubs: Blood 2's
// Client.exe LoadLibrary's ima.dll, which imports IMUSIC25.DLL and
// MSYNTH25.DLL, and trapped on _AllocAAEngine2@8. Same gate as the boot walk:
// only names the registry loads as real PEs, and only ones not mapped yet.
//
// A generator so the async and the synchronous yield pumps share one walk:
// it yields each file name to look up and is resumed with the bytes (or
// null). The result is post-order, dependencies before their dependents.
//
// A dependency the registry does not list is one the WAT stubs answer for --
// unless none of the names imported from it is an API we know (apiKnown).
// Then it is a vendor DLL that must exist as a file, and if it does not,
// Windows refuses the whole LoadLibrary: Monster Truck Madness 2 probes
// Trirend.dll, whose redline.dll (Rendition's runtime) is not installed, and
// drops that renderer. Such a dependency is returned with `fatal: true`.
function* loadLibraryDependencies(bytes, fileName, loaded, apiKnown = null) {
  const loader = dllLoader();
  const isLoadable = (dllReg && dllReg.isLoadableDll) || (() => false);
  const seen = new Set(loaded);
  seen.add(String(fileName).toLowerCase());
  const order = [];
  const visit = function* (image) {
    // Executable images are LoadLibrary mappings, never a new process startup.
    if (loader.isExecutableImage?.(image)) return;
    let deps = [];
    try {
      deps = loader && loader.importsByDll
        ? loader.importsByDll(image) || []
        : (loader && loader.detectRequiredDlls ? loader.detectRequiredDlls(image) || [] : [])
          .map(dll => ({ dll, names: [], ordinals: 0 }));
    } catch (_) {}
    for (const imp of deps) {
      const key = String(imp.dll).toLowerCase();
      if (seen.has(key)) continue;
      let vendor = false;
      if (!isLoadable(key)) {
        if (!apiKnown || !imp.names.length || imp.names.some(n => apiKnown(n))) continue;
        // A DLL Windows itself ships is never a missing vendor DLL.
        if (loader && loader.isWindowsSystemDll && loader.isWindowsSystemDll(key)) continue;
        vendor = true;
      }
      seen.add(key);
      const found = yield key;
      if (!found) { order.push({ fileName: key, bytes: null, fatal: vendor }); continue; }
      const dep = found instanceof Uint8Array ? found : new Uint8Array(found);
      yield* visit(dep);
      order.push({ fileName: key, bytes: dep, fatal: false });
    }
  };
  yield* visit(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return order;
}

// (name) => is it an API the WAT answers for? null on a build without the
// export, which keeps every unregistered dependency on the stubs as before.
function apiNameKnown(exports) {
  if (!exports || !exports.api_name_known || !exports.guest_alloc || !exports.guest_write8) return null;
  const cache = new Map();
  return name => {
    if (cache.has(name)) return cache.get(name);
    const ptr = exports.guest_alloc(name.length + 1) >>> 0;
    if (!ptr) return true;
    for (let i = 0; i < name.length; i++) exports.guest_write8(ptr + i, name.charCodeAt(i) & 0xFF);
    exports.guest_write8(ptr + name.length, 0);
    const known = !!exports.api_name_known(ptr);
    if (exports.guest_free) exports.guest_free(ptr);
    cache.set(name, known);
    return known;
  };
}

// A dependency is looked for beside the module that imports it.
function besideModule(modulePath, fileName) {
  const cut = String(modulePath).lastIndexOf('\\');
  return cut < 0 ? fileName : modulePath.slice(0, cut + 1) + fileName;
}

// Where to look for one dependency of a LoadLibrary'd module, in order: beside
// that module, then by bare name. Windows' own search for an implicit import
// is the standard one -- the application's directory, the system directories,
// the current directory -- which the bare-name lookup answers; the importing
// DLL's directory is not on it at all unless the caller asked for
// LOAD_WITH_ALTERED_SEARCH_PATH. Beside-the-module stays first because it is
// what every existing route was resolved with. Anachronox LoadLibrary's
// ANOXDATA\PLUGINS\anoxsnd.dll, which imports Miles from the mss32.dll in the
// game's own directory; with only the beside-module path that import fell to
// the WAT stubs and trapped on _AIL_set_redist_directory@4.
function dependencyLookups(dllName, fileName) {
  const beside = besideModule(dllName, fileName);
  return beside === fileName ? [fileName] : [beside, fileName];
}

function loadedDllNames(exports, memoryBuffer) {
  const loader = dllLoader();
  try {
    return loader && loader.loadedModuleNames ? loader.loadedModuleNames(exports, memoryBuffer) : new Set();
  } catch (_) { return new Set(); }
}

function completeLoadLibraryYield(opts, bytes, lookupError, deps = []) {
  const steps = completeLoadLibrarySteps(opts, bytes, lookupError, deps);
  let step = steps.next();
  while (!step.done) {
    const module = step.value;
    const outcome = dllLoader().callDllMain(opts.exports, module.loadAddr, module.dllMain, opts.log, {
      traceSlice: opts.traceDllMain, advanceGuestTime: opts.advanceGuestTime, onLoadLibraryYield: opts.onLoadLibraryYield,
      requireCompletion: false,
    });
    step = steps.next(outcome);
  }
  return step.value;
}
async function completeLoadLibraryYieldAsync(opts, bytes, lookupError, deps = []) {
  const steps = completeLoadLibrarySteps(opts, bytes, lookupError, deps);
  let step = steps.next();
  while (!step.done) {
    const module = step.value;
    const outcome = await dllLoader().callDllMainAsync(opts.exports, module.loadAddr, module.dllMain, opts.log, {
      traceSlice: opts.traceDllMain, advanceGuestTime: opts.advanceGuestTime, onLoadLibraryYield: async () => {
        await handleLoadLibraryYield({ ...opts, com: false, dllNameOverride: undefined });
        return true;
      }, requireCompletion: false,
    });
    step = steps.next(outcome);
  }
  return step.value;
}
function* completeLoadLibrarySteps(opts, bytes, lookupError, deps = []) {
  const { exports, memoryBuffer, resourceHost, onLoaded, log, trace } = opts;
  const loader = dllLoader(), say = log || (() => {});
  // Capture once before any initializer can issue a nested CoLoadLibrary.
  const comAuto = exports.take_com_load_auto?.() || 0;
  const keepRegs = exports.take_loadlib_keep_regs ? exports.take_loadlib_keep_regs() : 0;
  const savedRegs = keepRegs ? [exports.get_eax(), exports.get_ecx(), exports.get_edx()] : null;
  const finish = eax => {
    if ((exports.get_yield_reason() >>> 0) === 2) return;
    if (opts.com) {
      if (eax) exports.clear_yield();
      else loader.failComDllYield(exports, bytes ? 0x80004005 : 0x80040154);
      return;
    }
    if (eax && comAuto) exports.record_com_dll_auto_root(eax);
    if (savedRegs) {
      exports.set_eax(savedRegs[0]); exports.set_ecx(savedRegs[1]); exports.set_edx(savedRegs[2]);
    } else exports.set_eax(eax);
    loader.resumeAfterLoadLibraryYield(exports, memoryBuffer, trace);
    exports.clear_yield();
  };
  const { dllName, fileName } = pendingLoadLibraryName(exports, memoryBuffer, opts.dllNameOverride);
  if (lookupError) say('[LoadLibrary] ' + fileName + ': ' + lookupError.message);
  if (!dllName || !bytes || deps.some(dep => dep.fatal)) {
    if (exports.set_last_error) exports.set_last_error(126);
    finish(0);
    return null;
  }
  const configs = [], results = [];
  const modulePath = absoluteModulePath(exports, dllName);
  const map = (image, name, path, temporary) => {
    const result = loader.loadDll(exports, memoryBuffer, image, path,
      temporary ? { reference: 'temporary' } : {});
    configs.push({ name, bytes: image }); results.push(result);
    opts.traceDllMain?.({ kind: 'map', name: path, loadAddr: result.loadAddr >>> 0,
      entry: result.dllMain >>> 0, existing: !!result.existing });
    if (resourceHost && resourceHost.registerModule) resourceHost.registerModule(name, result.loadAddr, result.generation);
    registerDllBitmaps(resourceHost, name, image, result.loadAddr, say, result.generation);
    if (onLoaded) onLoaded({ result, fileName: name, bytes: image });
    return result;
  };
  try {
    for (const dep of deps) {
      if (dep.bytes) map(dep.bytes, dep.fileName, besideModule(modulePath, dep.fileName), true);
    }
    const result = map(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), fileName, modulePath, false);
    // Map the whole graph before patching: cyclic back-edges must bind before
    // the first initializer can call through the import address table.
    loader.patchDllImports(exports, memoryBuffer, configs, results, say);
    if (opts.com && opts.exeBytes) loader.patchExeImports(exports, memoryBuffer, opts.exeBytes, null, say);
    exports.clear_yield();
    for (const module of loader.orderDllInitializers(configs, results)) {
      let outcome = null;
      if (module.dllMain && !module.existing) {
        outcome = yield module;
        if (outcome.exited) { module.quarantined = true; return { terminal: true, loadAddr: 0 }; }
      }
      if (loader.finishDllInitialization) loader.finishDllInitialization(exports, memoryBuffer, module, outcome);
      else if (outcome && (!outcome.completed || !outcome.returnValue)) throw new Error('DLL initializer failed');
      if (loader.releaseTemporaryDllReference) loader.releaseTemporaryDllReference(exports, memoryBuffer, module);
    }
    finish(result.loadAddr);
    return result;
  } catch (error) {
    if (loader.rollbackDllLoads) loader.rollbackDllLoads(exports, memoryBuffer, results);
    if (opts.scopedCancelled && error instanceof WebAssembly.RuntimeError) throw error;
    if (error.outcome && !error.outcome.completed) throw error;
    if (exports.set_last_error) exports.set_last_error(1114);
    say('[LoadLibrary] ' + fileName + ': ' + error.message);
    finish(0);
    return null;
  } finally {
    // Owner retirement abandons the active guest frame, but releases roots
    // and pins belonging to images whose initializer never started.
    if (opts.scopedCancelled?.()) loader.rollbackDllLoads(exports, memoryBuffer, results);
  }
}

// Endpoint-owned lifecycle transaction. Callers must retain this object until
// completion or cancel it on the SAME instance before retiring that instance.
// Admission is nonblocking and leaves all native yield arguments untouched.
function beginScopedLibraryYield(opts) {
  const { exports: ex, memoryBuffer } = opts;
  const kind = ex.get_yield_reason() >>> 0;
  if (kind !== 3 && kind !== 5) throw new Error('Scoped loader requires yield 3 or 5');
  const loader = dllLoader(), gate = loader.tryDllCallbackGate(ex);
  if (!gate) return null;
  const owner = ex.get_dll_callback_owner?.();
  let snapshot = null, steps = null, callback = null, row = null;
  let phase = 'lookup', closed = false, cancelled = false, result = null, fault = null, cancellationFault = null;
  const mapped = [], retired = [];
  const scopedOpts = { ...opts, scopedCancelled: () => cancelled,
    onLoaded(event) { mapped.push(event); opts.onLoaded?.(event); },
    onUnloaded(event) { retired.push(event); opts.onUnloaded?.(event); },
  };
  const assertOwner = () => {
    if (owner !== ex.get_dll_callback_owner?.()) throw new Error('Scoped loader owner changed');
  };
  const releaseSnapshot = () => {
    if (snapshot) loader.endDllLoad(ex, memoryBuffer, snapshot);
  };
  const close = () => {
    if (closed) return;
    // Failed generation-pin cleanup keeps the gate and transaction reachable
    // for an explicit retry. Never acknowledge a partly released owner.
    releaseSnapshot(); gate.release(); closed = true;
  };
  let request;
  try {
    // take_dll_unload_kind is destructive; capture once under the gate and
    // retain the iterator even when its first advance is delayed.
    steps = kind === 5 ? loader.beginScopedDllUnload(scopedOpts) : null;
    if (steps) { phase = 'unload'; request = { kind, unload: true }; }
    else {
      if (kind === 3) {
        const ptr = ex.get_com_dll_name ? ex.get_com_dll_name() >>> 0 : 0;
        scopedOpts.com = true;
        scopedOpts.dllNameOverride = ptr ? readGuestCString(memoryBuffer, ptr) : '';
      }
      snapshot = loader.beginDllLoad(ex, memoryBuffer);
      request = { kind, ...pendingLoadLibraryName(ex, memoryBuffer, scopedOpts.dllNameOverride),
        loaded: [...snapshot.names] };
    }
  } catch (error) { close(); throw error; }
  return {
    request,
    prepare(prepared) {
      assertOwner();
      if (closed || cancelled) throw new Error('Scoped loader retired');
      if (phase !== 'lookup') return false;
      // The endpoint-captured name remains authoritative across host awaits.
      scopedOpts.dllNameOverride = request.dllName;
      scopedOpts.exeBytes = prepared.exeBytes || opts.exeBytes;
      steps = completeLoadLibrarySteps(scopedOpts, prepared.bytes, prepared.lookupError, prepared.deps || []);
      phase = 'load';
      return true;
    },
    advance(quantum = 1000000) {
      assertOwner();
      if (fault) throw fault;
      if (cancelled) throw new Error('Scoped loader retired');
      if (closed) return { done: true, result, mapped, retired };
      if (!steps) return { done: false, lookup: true };
      try {
        let next;
        if (callback) {
          next = callback.advance(quantum);
          if (!next.done) return { done: false };
          callback = null;
          next = steps.next(next.value);
        } else {
          // Intent was captured at admission. Only execution consumes the
          // visible yield, before a detach frame can save/restore it.
          if (phase === 'unload') ex.clear_yield();
          next = steps.next();
        }
        if (!next.done) {
          row = next.value;
          callback = loader.beginScopedDllMain(ex, row, {
            reason: phase === 'load' ? 1 : 0, log: opts.log, advanceGuestTime: opts.advanceGuestTime,
          });
          return { done: false };
        }
        if (phase !== 'drain') {
          result = next.value;
          releaseSnapshot();
          if (ex.get_dll_lifecycle_table && ex.get_yield_reason() !== 2) {
            phase = 'drain'; steps = loader.beginScopedDllDrain(scopedOpts);
            return { done: false };
          }
        }
        close();
        return { done: true, result, mapped, retired };
      } catch (error) { fault = error; throw error; }
    },
    cancel() {
      assertOwner();
      if (cancellationFault) throw cancellationFault;
      if (closed) return;
      cancelled = true;
      // An active attach keeps its mapping pin quarantined. Detach groups
      // already remain DETACHING until their entire callback set completes.
      if (callback && phase === 'load') row.quarantined = true;
      try { callback?.cancel(); steps?.return(); }
      catch (error) {
        // Generator.return can fail after irreversible partial rollback. Its
        // next return() would look successful solely because it is closed.
        // Retain that fault and gate permanently; never acknowledge cleanup.
        cancellationFault = error;
        throw error;
      }
      close();
    },
  };
}

async function handleLoadLibraryYield(opts) {
  // An NE request (LoadLibrary16, ThunkConnect32's 16-bit companion, ...) is
  // resolved through the owned asynchronous preflight whenever this caller
  // can await a lookup. The synchronous service only answers from memory: a
  // page whose resolver must fetch returns a Promise there, which is a
  // diagnostic failure, not "missing" -- that is how the web lost every app
  // whose COMCTL32 DllMain thunk-connects to COMMCTRL (runtime LoadLibrary
  // -> DllMain -> ThunkConnect32 -> yield 18).
  if (opts.exports.get_yield_reason() === 18 && opts.neBackend !== 'worker' &&
      typeof opts.findDll !== 'function') return serviceLoadLibraryYieldSync(opts);
  if (!opts.com && (opts.exports.get_yield_reason() >>> 0) === 3) return handleComDllYield(opts);
  const gate = await dllLoader().acquireDllCallbackGate(opts.exports, opts.onDllCallbackGateWait);
  try {
    if (opts.exports.get_yield_reason() === 18) {
      const bridge = typeof require === 'function' ? require('./ne-guest-bridge') : globalThis.NeGuestBridge;
      if (!bridge) throw new Error('NE guest lifecycle service is unavailable on this backend');
      // A Worker re-checks its callback owner across each await. On a host's
      // own thread the parked request token is the owner: the bridge rejects
      // a stale or replaced request after every lookup.
      return await bridge.serviceNeGuestYield(typeof opts.checkNeOwner === 'function'
        ? opts : { ...opts, checkNeOwner: () => {} });
    }
    return await handleLoadLibraryYieldOwned(opts);
  } finally { gate.release(); }
}
async function handleLoadLibraryYieldOwned(opts) {
  const { exports, memoryBuffer, findDll } = opts || {};
  const loader = dllLoader();
  const nested = async () => { await handleLoadLibraryYield({ ...opts, com: false, dllNameOverride: undefined }); return true; };
  const unload = loader.serviceDllUnloadAsync && await loader.serviceDllUnloadAsync({
    ...opts, onLoadLibraryYield: nested,
  });
  if (unload) return unload;
  const operation = loader.beginDllLoad ? loader.beginDllLoad(exports, memoryBuffer) : null;
  try {
    const { dllName, fileName } = pendingLoadLibraryName(exports, memoryBuffer, opts.dllNameOverride);
    let bytes = null, lookupError = null;
    if (dllName) {
      try { bytes = await findDll(fileName, dllName); } catch (e) { lookupError = e; }
    }
    let deps = [];
    if (bytes) {
      const walk = loadLibraryDependencies(bytes, fileName,
        operation ? operation.names : loadedDllNames(exports, memoryBuffer), apiNameKnown(exports));
      for (let step = walk.next(); ; ) {
        if (step.done) { deps = step.value; break; }
        let found = null;
        for (const where of dependencyLookups(dllName, step.value)) {
          try { found = await findDll(step.value, where); } catch (_) {}
          if (found) break;
        }
        step = walk.next(found);
      }
    }
    return await completeLoadLibraryYieldAsync(opts, bytes, lookupError, deps);
  } finally {
    if (operation) loader.endDllLoad(exports, memoryBuffer, operation);
    if (loader.drainDllUnloadAsync && exports.get_dll_lifecycle_table &&
        (exports.get_yield_reason() >>> 0) !== 2) {
      await loader.drainDllUnloadAsync({ ...opts, onLoadLibraryYield: nested });
    }
  }
}

// Host-only half of an owned callback load. The endpoint captured these names
// before I/O; this function never reads or mutates an interpreter instance.
async function prepareScopedLibrary(request, findDll, exeBytes = null, inspectNames = null) {
  if (request.unload) return { bytes: null, deps: [] };
  const { dllName, fileName, loaded } = request;
  let bytes = null;
  if (dllName) {
    try { bytes = await findDll(fileName, dllName); } catch (_) {}
  }
  let deps = [];
  if (bytes) {
    const known = new Map();
    const inspect = async image => {
      if (!inspectNames || !image) return;
      const names = (dllLoader().importsByDll(image) || []).flatMap(imp => imp.names || []);
      const pending = [...new Set(names)].filter(name => !known.has(name));
      if (!pending.length) return;
      const result = await inspectNames(pending);
      for (const [name, value] of Object.entries(result)) known.set(name, value);
    };
    await inspect(bytes);
    const walk = loadLibraryDependencies(bytes, fileName, new Set(loaded), inspectNames ? name => known.get(name) : null);
    for (let step = walk.next(); ; ) {
      if (step.done) { deps = step.value; break; }
      let found = null;
      for (const where of dependencyLookups(dllName, step.value)) {
        try { found = await findDll(step.value, where); } catch (_) {}
        if (found) break;
      }
      await inspect(found);
      step = walk.next(found);
    }
  }
  return { bytes, deps, exeBytes };
}

// The same yield serviced synchronously, for a LoadLibraryA issued from inside
// a DllMain. callDllMain runs an initializer to completion in one synchronous
// loop, so it cannot await the host's handler: without this it resumed the
// guest with the load still pending, and LoadLibraryA "returned" whatever EAX
// held (UBER.DLL's DllMain got 0x074ff7b0 for Myth's modules\TCPIP.DLL and
// Myth reported no network modules). findDllSync must answer from memory:
// bytes, or null for "not present" (LoadLibrary fails with NULL). Returning a
// Promise means the bytes need I/O -- the yield is left for the async path.
function serviceLoadLibraryYieldSync(opts) {
  if (!opts || !opts.exports) return false;
  if (!opts.com && (opts.exports.get_yield_reason() >>> 0) === 3) {
    const name = opts.exports.get_com_dll_name ? opts.exports.get_com_dll_name() >>> 0 : 0;
    opts = { ...opts, com: true,
      dllNameOverride: name ? readGuestCString(opts.memoryBuffer, name) : '' };
  }
  // Leave the guest yield and arguments intact when another worker owns the
  // callback gate. The scheduler retries after returning to its async pump.
  const gate = dllLoader().tryDllCallbackGate(opts.exports);
  if (!gate) return false;
  try { return serviceLoadLibraryYieldSyncOwned(opts); } finally { gate.release(); }
}
function serviceLoadLibraryYieldSyncOwned(opts) {
  const { exports, memoryBuffer, findDllSync } = opts || {};
  if (exports?.get_yield_reason() === 18) {
    const bridge = typeof require === 'function' ? require('./ne-guest-bridge') : globalThis.NeGuestBridge;
    if (!bridge) throw new Error('NE guest lifecycle service is unavailable on this backend');
    return bridge.serviceNeGuestYieldSync(opts);
  }
  if (!exports || !exports.get_yield_reason || ![3, 5].includes(exports.get_yield_reason() >>> 0)) return false;
  const loader = dllLoader();
  const unload = loader.serviceDllUnload && loader.serviceDllUnload({
    ...opts, onLoadLibraryYield: () => serviceLoadLibraryYieldSync({ ...opts, com: false, dllNameOverride: undefined }),
  });
  if (unload) return true;
  const operation = loader.beginDllLoad ? loader.beginDllLoad(exports, memoryBuffer) : null;
  try {
  const { dllName, fileName } = pendingLoadLibraryName(exports, memoryBuffer, opts.dllNameOverride);
  let bytes = null;
  let lookupError = null;
  if (dllName && findDllSync) {
    try { bytes = findDllSync(fileName, dllName); } catch (e) { lookupError = e; }
    if (bytes && typeof bytes.then === 'function') return false;
  }
  let deps = [];
  if (bytes) {
    const walk = loadLibraryDependencies(bytes, fileName, operation ? operation.names : loadedDllNames(exports, memoryBuffer),
      apiNameKnown(exports));
    for (let step = walk.next(); ; ) {
      if (step.done) { deps = step.value; break; }
      let found = null;
      for (const where of dependencyLookups(dllName, step.value)) {
        try { found = findDllSync(step.value, where); } catch (_) {}
        if (found) break;
      }
      if (found && typeof found.then === 'function') return false;
      step = walk.next(found);
    }
  }
  completeLoadLibraryYield({ ...opts, onLoadLibraryYield: () => serviceLoadLibraryYieldSync({ ...opts, com: false, dllNameOverride: undefined }) }, bytes, lookupError, deps);
  return true;
  } finally {
    if (operation) loader.endDllLoad(exports, memoryBuffer, operation);
    if (loader.drainDllUnload && exports.get_dll_lifecycle_table &&
        (exports.get_yield_reason() >>> 0) !== 2) loader.drainDllUnload({
      ...opts, onLoadLibraryYield: () => serviceLoadLibraryYieldSync({ ...opts, com: false, dllNameOverride: undefined }),
    });
  }
}

// The COM DLL yield (yield_reason=3), raised when CoCreateInstance needs an
// in-proc server. Unlike LoadLibrary this does not resume the caller: clearing
// the yield re-enters the CoCreateInstance handler, which retries and now finds
// the class registered. Only the failure paths touch EAX/ESP.
async function handleComDllYield(opts) {
  const name = opts.exports.get_com_dll_name ? opts.exports.get_com_dll_name() >>> 0 : 0;
  return handleLoadLibraryYield({ ...opts, com: true,
    dllNameOverride: name ? readGuestCString(opts.memoryBuffer, name) : '',
  });
}

// Named uniquely: the browser loads this as a classic script beside
// lib/dll-registry.js, and two top-level `const api` would be a SyntaxError.
const processBootApi = {
  startupShowCommand, applyStartupShow, startupShowArgs,
  SYSTEM_DATA_FILES, resolveDllGraph, mountLoadedDllFiles, mountSystemDataFiles,
  WIN16_SYSTEM_MODULE_FILES, win16ModuleStub, mountWin16SystemModules,
  DIRECTX_SYSTEM_MODULE_FILES, DIRECTX_MODULE_VERSIONS, DIRECTX_RUNTIME_VERSION, DIRECTX_RUNTIME_FILES, DIRECTPLAY_COMPONENT, directXModuleStub, mountDirectXSystemModules,
  stagePe, stageAndLoadPe, checkLoadPeEntry, loadPeFailureReason, stageAndLoadPeOwned, configureExeOwned, applyVirtualAllocTop, setExeName, setExeDrive,
  exeDriveForPath, setExtraCmdline,
  setEnvironmentVariable, setEnvironmentVariableOwned,
  readGuestCString, registerDllBitmaps, registerMappedDll, handleLoadLibraryYield, serviceLoadLibraryYieldSync, handleComDllYield, findVfsDllBytes,
  loadLibraryDependencies, besideModule, dependencyLookups, absoluteModulePath, beginScopedLibraryYield, prepareScopedLibrary, publishScopedDlls,
};

if (typeof module !== 'undefined' && module.exports) module.exports = processBootApi;
if (typeof globalThis !== 'undefined') globalThis.processBoot = processBootApi;
