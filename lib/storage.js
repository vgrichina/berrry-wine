/**
 * Virtual filesystem and registry backed by localStorage (browser) or in-memory Map (Node.js).
 * Provides host imports for Win32 registry and INI file APIs.
 */

// The fixed memory map, generated from the `region.declare-fixed` forms in
// src/00-regions.wat (docs/watx-region-safety-design.md §6). The three
// wasm→guest conversions in the COM path below each spelled $GUEST_BASE out.
// `var`, and a name nothing else declares: in the browser this is a classic
// script, where a second top-level `const GUEST_BASE` is a SyntaxError.
var _regionMap = typeof require !== 'undefined' ? require('./region-map.generated')
  : (typeof self !== 'undefined' ? self.RegionMap : globalThis.RegionMap);

// Storage backend: localStorage in browser, Map in Node.js -- and Map in a
// browser that denies this document storage. A third-party frame (an X player
// card) with third-party storage blocked throws SecurityError from merely
// *reading* `localStorage`, `typeof` included; unguarded, that kills this
// script and the wasm then fails to link for want of every reg_* import.
const _localStorage = (() => {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
      ? localStorage : null;
  } catch (_) { return null; }
})();
const _persistentStore = _localStorage ? {
  get: (k) => _localStorage.getItem(k),
  set: (k, v) => _localStorage.setItem(k, v),
  remove: (k) => _localStorage.removeItem(k),
  keys: () => Object.keys(_localStorage),
} : (() => {
  const m = new Map();
  return {
    get: (k) => m.has(k) ? m.get(k) : null,
    set: (k, v) => m.set(k, v),
    remove: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
})();

// Config Manager is a live Win9x hardware tree, rebuilt at boot, never an
// installation snapshot. Keep its ordinary registry records in RAM; older
// localStorage snapshots cannot add hardware to the current machine.
const _deviceStore = new Map();
const _isDeviceKey = key => /^reg:hkdd\\config manager(?:\\|$)/i.test(key);
// Store write generation, published to guest Workers. A Worker answers a
// repeated reg_open_key of a missing key itself while no store write has
// happened since the page said "missing" (lib/guest-rpc.js). Every write,
// whoever makes it (a Worker's RPC, the in-process main instance, a launch
// seed, a snapshot restore), goes through _store below and bumps each
// attached shared word before it returns, so no Worker can see the new key
// as missing afterwards. Words are held weakly: a retired guest memory's
// broker drops them. 0 in a word means "not published" (never cache).
// Values are absolute and never repeat within a page (1, 2, ... wrapping
// past 0), and attach re-asserts the current one: the word lives in guest
// memory, which a snapshot restore overwrites wholesale.
let _storeGeneration = 1;
const _storeWriteWords = [];
function _storeWordValue(w) { return w.declined ? 0 : _storeGeneration; }
function _noteStoreWrite() {
  _storeGeneration = (_storeGeneration + 1) | 0 || 1;
  _publishStoreGeneration();
}
function _publishStoreGeneration() {
  for (let i = _storeWriteWords.length - 1; i >= 0; i--) {
    const w = _storeWriteWords[i], i32 = w.ref.deref();
    if (!i32) { _storeWriteWords.splice(i, 1); continue; }
    Atomics.store(i32, w.word, _storeWordValue(w));
  }
}
function _attachStoreWriteWord(i32, word, declined) {
  let w = _storeWriteWords.find(e => {
    const known = e.ref.deref();
    return known && known.buffer === i32.buffer && known.byteOffset === i32.byteOffset && e.word === word;
  });
  if (!w) _storeWriteWords.push(w = { ref: new WeakRef(i32), word, declined: false });
  if (declined) w.declined = true;
  Atomics.store(i32, word, _storeWordValue(w));
  return !w.declined;
}
// Another tab of this origin writing the same localStorage.
if (_localStorage && typeof addEventListener === 'function') {
  try { addEventListener('storage', e => { if (!e.key || /^(reg:|ini:)/.test(e.key)) _noteStoreWrite(); }); }
  catch (_) {}
}
const _store = {
  get: key => _isDeviceKey(key) ? (_deviceStore.get(key) ?? null) : _persistentStore.get(key),
  set: (key, value) => {
    const r = _isDeviceKey(key) ? _deviceStore.set(key, value) : _persistentStore.set(key, value);
    _noteStoreWrite();
    return r;
  },
  remove: key => {
    const r = _isDeviceKey(key) ? _deviceStore.delete(key) : _persistentStore.remove(key);
    _noteStoreWrite();
    return r;
  },
  keys: () => [..._persistentStore.keys().filter(key => !_isDeviceKey(key)), ..._deviceStore.keys()],
};

// ---- Registry ----
// Keys stored as: "reg:<rootHex>/<subkey path>" → JSON { values: { name: { type, data } } }
// Handle allocation: 0xBEEF0000 + counter
let _nextRegHandle = 1;
const _regHandles = {}; // handle → key path

const ROOT_NAMES = {
  0x80000000: 'HKCR', 0x80000001: 'HKCU', 0x80000002: 'HKLM',
  0x80000003: 'HKU',  0x80000005: 'HKCC',
  // HKEY_DYN_DATA is a real Win9x root and has to be named here, not just for
  // the sake of finding its keys: a predefined root must resolve independently
  // of allocated handles. Unknown or closed handles are rejected below.
  0x80000006: 'HKDD',
};

// The performance counters Win9x's KERNEL, VMM and VFAT publish. Each one has
// to appear in two unrelated places and they have to agree, so both are
// generated from this single table: HKEY_DYN_DATA\PerfStats holds the live
// data, and HKLM\...\Control\PerfStats\Enum holds the catalogue that gives
// each counter its display name. System Monitor shows them as
// "<provider>: <name>", which is where "Kernel: Processor Usage (%)" comes
// from.
//
// Every value reads zero. Nothing in the emulator feeds these yet, and zero is
// the honest reading for a machine with no performance provider -- it is not
// standing in for a number we could have supplied.
const PERFSTATS = [
  ['KERNEL', 'CPUUsage', 'Processor Usage (%)'],
  ['KERNEL', 'Threads', 'Threads'],
  ['KERNEL', 'VMs', 'Virtual Machines'],
  ['VMM', 'cPageFaults', 'Page faults'],
  ['VMM', 'cInstancePages', 'Instance pages'],
  ['VMM', 'cLockedMemory', 'Locked memory'],
  ['VMM', 'cUsedMemory', 'Allocated memory'],
  ['VMM', 'cFreeMemory', 'Free memory'],
  ['VMM', 'cDiscardedPages', 'Discards'],
  ['VFAT', 'ReadsSec', 'Reads/second'],
  ['VFAT', 'WritesSec', 'Writes/second'],
  ['VFAT', 'DirtyData', 'Dirty data'],
];

// The two halves of the protocol are keyed differently, and mixing them up
// looks like success right up until a category is selected. StartSrv/StopSrv
// are per *provider* -- querying StartSrv\KERNEL starts that service. The
// StartStat/StopStat/StatData keys are per *counter*, named "PROVIDER\Counter".
// A fresh object each call because a caller may write into the key it lands in.
function PERFSTATS_COUNTERS() {
  const out = {};
  for (const [provider, counter] of PERFSTATS) {
    out[`${provider}\\${counter}`] = { type: 4, data: 0 };
  }
  return out;
}

// Querying StartSrv\<provider> is how a client asks VMM to load and start that
// provider, and the DWORD it reads back is the result. Zero reads as "the
// driver did not load" -- System Monitor answers a zero here with "Windows
// cannot load the device driver that provides information for this category"
// and shows no counters, so the started providers report non-zero.
function PERFSTATS_SERVICES() {
  const out = {};
  for (const provider of Object.keys(PERFSTATS_PROVIDERS)) {
    out[provider] = { type: 4, data: 1 };
  }
  return out;
}

// Each provider's own display name -- the category half of the label.
const PERFSTATS_PROVIDERS = {
  KERNEL: 'Kernel',
  VMM: 'Memory Manager',
  VFAT: 'File System',
};

// The catalogue side: Enum\<provider>\<counter>, where both levels carry a
// Name. The provider's Name is not optional -- System Monitor reads it while
// enumerating categories and treats a missing one as a failure of the whole
// walk, reporting "There is not enough memory available".
function PERFSTATS_ENUM_KEYS() {
  const base = 'HKLM\\System\\CurrentControlSet\\Control\\PerfStats\\Enum';
  const out = { [base]: { values: {} } };
  for (const [provider, counter, name] of PERFSTATS) {
    out[`${base}\\${provider}`] = {
      values: {
        'Name': { type: 1, data: PERFSTATS_PROVIDERS[provider] || provider },
        'Description': { type: 1, data: PERFSTATS_PROVIDERS[provider] || provider },
      },
    };
    out[`${base}\\${provider}\\${counter}`] = {
      values: {
        'Name': { type: 1, data: name },
        'Description': { type: 1, data: name },
        'Differentiate': { type: 4, data: 0 },
      },
    };
  }
  return out;
}

function _regKeyPath(hKey, subKey) {
  // If hKey is a known root
  const root = ROOT_NAMES[hKey >>> 0];
  if (root) return subKey ? `${root}\\${subKey}` : root;
  // If hKey is one of our allocated handles
  const parent = _regHandles[hKey >>> 0];
  if (parent) return subKey ? `${parent}\\${subKey}` : parent;
  return null; // not a predefined root or a live allocated handle
}

// Registry key paths are case-insensitive, and a key's name is fixed at the
// spelling it was first created with: creating HKLM\Software and then opening
// HKLM\SOFTWARE finds the one key, and RegEnumKeyEx reports one child. Without
// this, our own seed data — which spells it both ways — produced two HKLM
// children where Windows shows one, and regedit rendered both.
//
// Returns `path` with every component replaced by the spelling already stored
// for it, so a new key under an existing parent inherits the parent's casing.
function _regCanonPath(path) {
  const parts = String(path || '').split('\\').filter(Boolean);
  if (!parts.length) return path;
  const spelling = new Map(); // lowercase prefix → stored spelling
  for (const k of _store.keys()) {
    if (!k.startsWith('reg:')) continue;
    const segs = k.slice(4).split('\\').filter(Boolean);
    for (let i = 1; i <= segs.length; i++) {
      const prefix = segs.slice(0, i).join('\\');
      const lower = prefix.toLowerCase();
      if (!spelling.has(lower)) spelling.set(lower, prefix);
    }
  }
  const out = [];
  for (const seg of parts) {
    const known = spelling.get(out.concat(seg).join('\\').toLowerCase());
    out.push(known ? known.split('\\').pop() : seg);
  }
  return out.join('\\');
}

// Keep the established snapshot format: HKCR is the physical machine Classes
// store. HKLM\Software\Classes is an alias, never a second registry copy.
function _regPhysicalPath(path) {
  // A trailing separator denotes the same key. Normalize before existence
  // checks as well as reads/writes: otherwise CreateKey can decide "new"
  // and overwrite the existing canonical record with an empty value map.
  return String(path).replace(/\\+$/, '')
    .replace(/^HKLM\\Software\\Classes(?=\\|$)/i, 'HKCR');
}
function _regRawPathExists(path) {
  path = _regPhysicalPath(path);
  if (Object.values(ROOT_NAMES).some(root => root.toLowerCase() === path.toLowerCase())) return true;
  const want = path.toLowerCase();
  return _store.keys().some(key => {
    if (!key.startsWith('reg:')) return false;
    const value = _regPhysicalPath(key.slice(4)).toLowerCase();
    return value === want || value.startsWith(want + '\\');
  });
}
// These namespace containers merge their immediate children; a duplicate
// ordinary user key shadows the corresponding machine subtree. Other user
// keys have priority as a unit, not by copying machine values into user data.
const _classesContainers = new Set([
  '*', '*\\shellex', '*\\shellex\\ContextMenuHandlers', '*\\shellex\\PropertySheetHandlers',
  'AppID', 'CLSID', 'Component Categories', 'Drive', 'Drive\\shellex',
  'Drive\\shellex\\ContextMenuHandlers', 'Drive\\shellex\\PropertySheetHandlers',
  'FileType', 'Folder', 'Folder\\shellex', 'Folder\\shellex\\ColumnHandler',
  'Folder\\shellex\\ContextMenuHandlers', 'Folder\\shellex\\ExtShellFolderViews',
  'Folder\\shellex\\PropertySheetHandlers', 'Installer\\Components', 'Installer\\Features',
  'Installer\\Products', 'Interface', 'Mime', 'Mime\\Database', 'Mime\\Database\\Charset',
  'Mime\\Database\\Codepage', 'Mime\\Database\\Content Type', 'TypeLib',
].map(value => value.toLowerCase()));
function _regViewPaths(path) {
  if (!/^HKCR(?:\\|$)/i.test(path)) return [_regPhysicalPath(path)];
  const suffix = path.slice(4), user = 'HKCU\\Software\\Classes' + suffix;
  const parts = suffix.split('\\').filter(Boolean);
  for (let i = 1; i <= parts.length; i++) {
    const prefix = parts.slice(0, i).join('\\'), lower = prefix.toLowerCase();
    const container = _classesContainers.has(lower) || [..._classesContainers].some(name => name.startsWith(lower + '\\'));
    if (!container && _regRawPathExists('HKCU\\Software\\Classes\\' + prefix)) return [user];
  }
  return [user, 'HKCR' + suffix];
}
function _regValueWritePath(path) {
  if (/^HKCR(?:\\|$)/i.test(path)) {
    const user = 'HKCU\\Software\\Classes' + path.slice(4);
    if (_regRawPathExists(user)) return user;
  }
  return _regPhysicalPath(path);
}
function _regRawGet(path) {
  const raw = _store.get(_regStoreKey(path));
  return raw ? JSON.parse(raw) : { values: {} };
}
function _regReadRaw(path) {
  return _regPathExists(path) ? JSON.stringify(_regGet(path)) : null;
}
function _regChildren(path) {
  const children = new Map();
  for (const view of _regViewPaths(path)) {
    const prefix = _regPhysicalPath(view) + '\\', lower = prefix.toLowerCase();
    for (const key of _store.keys()) {
      if (!key.startsWith('reg:')) continue;
      const physical = _regPhysicalPath(key.slice(4));
      if (!physical.toLowerCase().startsWith(lower)) continue;
      const child = physical.slice(prefix.length).split('\\')[0];
      if (child && !children.has(child.toLowerCase())) children.set(child.toLowerCase(), child);
    }
  }
  if (/^HKLM\\Software$/i.test(path)) children.set('classes', 'Classes');
  return [...children.values()].sort();
}

function _regStoreKey(path) {
  path = _regPhysicalPath(path);
  const want = ('reg:' + path).toLowerCase();
  for (const key of _store.keys()) {
    if (key.startsWith('reg:') && ('reg:' + _regPhysicalPath(key.slice(4))).toLowerCase() === want) return key;
  }
  return 'reg:' + path;
}

// The store key to write `path` under: an existing key keeps its stored
// spelling, a new one inherits its parent's. Only writes canonicalize —
// _regCanonPath walks every stored key, and a read that misses would pay for
// it on every poll for a key that is not there, which apps do constantly.
function _regWriteKey(path) {
  path = _regPhysicalPath(path);
  const existing = _regStoreKey(path);
  if (_store.get(existing) !== null) return existing;
  return 'reg:' + _regCanonPath(path);
}

function _regPathExists(path) {
  return _regViewPaths(path).some(_regRawPathExists);
}

function _regGet(path) {
  const entry = { values: {} };
  for (const view of _regViewPaths(path).reverse()) {
    for (const [name, value] of Object.entries(_regRawGet(view).values || {})) {
      const existing = _regValueName(entry, name);
      if (existing !== name) delete entry.values[existing];
      entry.values[name] = value;
    }
  }
  return entry;
}

// Value names are case-insensitive in the real registry, and apps rely on it:
// winipcfg writes "HostName" into MSTCP but reads it back as "Hostname".
// Returns the stored spelling of `name`, or `name` itself when absent, so a
// caller can index entry.values with the result for read, write, or delete.
function _regValueName(entry, name) {
  if (!entry || !entry.values || entry.values[name] !== undefined) return name;
  const lower = String(name).toLowerCase();
  for (const key of Object.keys(entry.values)) {
    if (key.toLowerCase() === lower) return key;
  }
  return name;
}

function _regPut(path, obj) {
  _store.set(_regWriteKey(path), JSON.stringify(obj));
}

function _ensureRegKey(path) {
  const parts = String(path || '').split('\\').filter(Boolean);
  for (let i = 1; i <= parts.length; i++) {
    const cur = parts.slice(0, i).join('\\');
    if (_store.get(_regStoreKey(cur)) === null) {
      _regPut(cur, { values: {} });
    }
  }
}

function _allocRegHandle(path) {
  const h = (0xBEEF0000 + (_nextRegHandle++)) | 0;
  _regHandles[h >>> 0] = path;
  return h;
}

// The display service (EnumDisplayDevicesA/W in 09a3-handlers-audio.wat)
// exposes exactly this fixed virtual adapter and monitor. These ROOT instances
// identify emulator devices, not the browser's physical GPU. No PCI identity,
// driver DLL or renderer capability is inferred from the host graphics stack.
function _initDeviceRegistry() {
  const devices = [
    ['WINEASSEMBLYDISPLAY', 'Wine-Assembly Display', 'Display'],
    ['WINEASSEMBLYMONITOR', 'Default Monitor', 'Monitor'],
  ];
  _ensureRegKey('HKDD\\Config Manager\\Enum');
  devices.forEach(([id, description, deviceClass], index) => {
    const hardwareKey = `ROOT\\${id}\\0000`;
    const path = `HKLM\\Enum\\${hardwareKey}`;
    _ensureRegKey(path);
    _regPut(path, { values: {
      DeviceDesc: { type: 1, data: description },
      Class: { type: 1, data: deviceClass },
    } });
    _regPut(`HKDD\\Config Manager\\Enum\\${index.toString(16).padStart(8, '0')}`, { values: {
      HardWareKey: { type: 1, data: hardwareKey },
      Problem: { type: 4, data: 0 },
    } });
  });
}

const DIRECTX_REG_KEY = 'HKLM\\SOFTWARE\\Microsoft\\DirectX';

// Pre-populate default Windows registry keys
function _initDefaultRegistry() {
  _initDeviceRegistry();
  const defaults = {
    // A stock system namespace, not an IID/class registration. Genuine system
    // registrars open this container before creating their own interface keys.
    'HKCR\\Interface': { values: {} },
    // Stock OLE Automation 1.0 is a separate major version. IKernel's SLTG
    // imports it while RegisterTypeLib resolves the library's interfaces.
    'HKCR\\TypeLib\\{00020430-0000-0000-C000-000000000046}\\1.0\\0\\win32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\stdole32.tlb' },
      }
    },
    // OLE Automation resolves imported type libraries through this standard
    // registration. InstallShield 11's isprobe.tlb imports stdole2 by GUID;
    // without the stock registration Win98 OLEAUT falls back to the process
    // working directory and reports TYPE_E_CANTLOADLIBRARY (0x80029C4A).
    'HKCR\\TypeLib\\{00020430-0000-0000-C000-000000000046}\\2.0\\0\\win32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\stdole2.tlb' },
      }
    },
    // Stock Win98 OLE32 opens this machine-wide key during OleInitialize
    // before it reads the optional DCOM policy values below.  A normal Win98
    // installation has the key even when none of those values is present;
    // treating it as absent makes OLE32 convert ERROR_FILE_NOT_FOUND to
    // E_FAIL and leaves Explorer's tray thread without COM initialization.
    'HKLM\\SOFTWARE\\Microsoft\\OLE': {
      values: {}
    },
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion': {
      values: {
        'ProgramFilesDir': { type: 1, data: 'C:\\Program Files' },
        'CommonFilesDir': { type: 1, data: 'C:\\Program Files\\Common Files' },
        'SystemRoot': { type: 1, data: 'C:\\Windows' },
      }
    },
    // Win98 Tour's dw98stub opens this key and reads SourcePath before it
    // looks for the CD-hosted Discover.exe payload under \tour\.
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Setup': {
      values: {
        'SourcePath': { type: 1, data: 'C:\\Windows\\Options\\Cabs' },
        'WinDir': { type: 1, data: 'C:\\Windows' },
      }
    },
    'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion': {
      values: {
        'SystemRoot': { type: 1, data: 'C:\\Windows' },
      }
    },
    // Every DirectX runtime stamps its version here and games read it to decide
    // whether DirectX is new enough: Descent 3, FreeSpace, Requiem and the
    // Diablo II installer all stop at a "DirectX N required" / "Failed to
    // retrieve DirectX version" dialog when the key is missing (corpus sweep
    // 2026-12-10). We claim DirectX 9.0c because that is the newest object
    // model the emulator implements -- Direct3D 9 and 8, DirectDraw 7,
    // DirectSound, DirectInput and DirectPlay -- and both values are exactly
    // what Wine's wine.inf writes for it: Version "4.09.00.0904", and
    // InstalledVersion as two big-endian DWORDs {major=9, minor=0}
    // (DirectX 8.1 is 00 00 00 08 00 00 00 01).
    //
    // A machine fact, so clearStore re-seeds it and a save bundle or installer
    // that wrote its own values keeps them (seeding never overwrites). An app's
    // startupRegistry can override a value; `directx: 'absent'` in its
    // lib/apps.js entry (CLI: --directx=absent) removes the key for code that
    // must see a machine with no DirectX installed -- Shadow Man's genuine
    // DSETUP path (58e90870a, docs/re-notes/shadow-man-dsetup-qualified-20261022.md).
    [DIRECTX_REG_KEY]: {
      values: {
        'Version': { type: 1, data: '4.09.00.0904' },
        'InstalledVersion': { type: 3, data: [0x00, 0x00, 0x00, 0x09, 0x00, 0x00, 0x00, 0x00] },
      }
    },
    // Standard system keys every real Win98 has. Welcome98 reserves a
    // MAX_PATH block in its string pool only when it can open Control and read
    // "Current User"; without the key the block is skipped, its pool base ends
    // up 0x20 short, and every relocated string pointer lands mid-word.
    'HKLM\\System\\CurrentControlSet\\Control': {
      values: {
        'Current User': { type: 1, data: 'Default' },
        'SystemStartOptions': { type: 1, data: '' },
      }
    },
    // The service branch winipcfg walks looking for network adapters, and the
    // Win98 TCP/IP stack configuration it reads there.
    'HKLM\\System\\CurrentControlSet\\Services': { values: {} },
    'HKLM\\System\\CurrentControlSet\\Services\\VxD\\MSTCP': {
      values: {
        'HostName': { type: 1, data: 'wine-assembly' },
        'Domain': { type: 1, data: '' },
        'NameServer': { type: 1, data: '' },
        'SearchList': { type: 1, data: '' },
        'EnableDNS': { type: 1, data: '0' },
        'EnableRouting': { type: 1, data: '0' },
        'EnableProxy': { type: 1, data: '0' },
        'EnableSecurity': { type: 1, data: '0' },
      }
    },
    // Standard, normally-empty startup keys. Welcome98 opens Run to manage its
    // own "show this next boot" entry, and Network\Logon to find the user.
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run': { values: {} },
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\RunOnce': { values: {} },
    'HKCU\\Software': { values: {} },
    // Win98 installers discover where to create their program groups through
    // this Explorer key. These are machine-environment facts, not per-app
    // compatibility data: a stock desktop always has both locations.
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders': {
      values: {
        'Start Menu': { type: 1, data: 'C:\\Windows\\Start Menu' },
        'Programs': { type: 1, data: 'C:\\Windows\\Start Menu\\Programs' },
        'Startup': { type: 1, data: 'C:\\Windows\\Start Menu\\Programs\\StartUp' },
        'Desktop': { type: 1, data: 'C:\\Windows\\Desktop' },
      }
    },
    // The IE4 shell update reads User Shell Folders first and caches its PIDL
    // table before mirroring missing values into the legacy Shell Folders key.
    // Seed the installed Win98 profile rather than relying on that too-late
    // fallback, otherwise valid paths still leave cached CSIDL slots NULL.
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders': {
      values: {
        'AppData': { type: 1, data: 'C:\\Windows\\Application Data' },
        'Cache': { type: 1, data: 'C:\\Windows\\Temporary Internet Files' },
        'Cookies': { type: 1, data: 'C:\\Windows\\Cookies' },
        'Desktop': { type: 1, data: 'C:\\Windows\\Desktop' },
        'Favorites': { type: 1, data: 'C:\\Windows\\Favorites' },
        'History': { type: 1, data: 'C:\\Windows\\History' },
        'NetHood': { type: 1, data: 'C:\\Windows\\NetHood' },
        'Personal': { type: 1, data: 'C:\\My Documents' },
        'PrintHood': { type: 1, data: 'C:\\Windows\\PrintHood' },
        'Programs': { type: 1, data: 'C:\\Windows\\Start Menu\\Programs' },
        'Recent': { type: 1, data: 'C:\\Windows\\Recent' },
        'SendTo': { type: 1, data: 'C:\\Windows\\SendTo' },
        'Start Menu': { type: 1, data: 'C:\\Windows\\Start Menu' },
        'Startup': { type: 1, data: 'C:\\Windows\\Start Menu\\Programs\\StartUp' },
        'Templates': { type: 1, data: 'C:\\Windows\\ShellNew' },
      }
    },
    // Active Desktop's stock SHELL32 builds the desktop folder from both the
    // current user's PIDL and CSIDL_COMMON_DESKTOPDIRECTORY (0x19).  These
    // machine-wide values are present on Win98 even when the All Users
    // folders are empty. Without Common Desktop its PIDL constructor returns
    // NULL and SHGetDesktopFolder misleadingly reports E_OUTOFMEMORY.
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders': {
      values: {
        'Common Start Menu': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu' },
        'Common Programs': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu\\Programs' },
        'Common Startup': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu\\Programs\\StartUp' },
        'Common Desktop': { type: 1, data: 'C:\\Windows\\All Users\\Desktop' },
      }
    },
    // Disk Cleanup enumerates its cleanup handlers here. Each real Win98
    // subkey names a CLSID implementing IEmptyVolumeCache; with no subkeys
    // cleanmgr simply reports nothing to delete, but the key itself must
    // exist -- RegOpenKeyEx failing makes it put up "ERROR Opening up Volume
    // Cache key" and quit before it ever shows its window.
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VolumeCaches': {
      values: {}
    },
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders': {
      values: {
        'Common AltStartup': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu\\Programs\\StartUp' },
        'Common Desktop': { type: 1, data: 'C:\\Windows\\All Users\\Desktop' },
        'Common Favorites': { type: 1, data: 'C:\\Windows\\All Users\\Favorites' },
        'Common Programs': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu\\Programs' },
        'Common Start Menu': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu' },
        'Common Startup': { type: 1, data: 'C:\\Windows\\All Users\\Start Menu\\Programs\\StartUp' },
      }
    },
    // Win98 Media Player verifies these installed associations on startup.
    // Missing keys are reported to the user as settings changed by another
    // program even though the executable and its controls are otherwise fine.
    'HKCR\\MPlayer': { values: {} },
    'HKCR\\MPlayer\\CLSID': {
      values: {
        '': { type: 1, data: '{00022601-0000-0000-C000-000000000046}' },
      }
    },
    // Sound Recorder performs the same startup integrity check against its
    // installed OLE 1 file-class registration. A missing verb or server is
    // presented as another program having changed its settings, even on a
    // fresh profile. These are the stock English Win98 values it validates.
    'HKCR\\SoundRec': {
      values: {
        '': { type: 1, data: 'Wave Sound' },
      }
    },
    'HKCR\\SoundRec\\CLSID': {
      values: {
        '': { type: 1, data: '{00020C01-0000-0000-C000-000000000046}' },
      }
    },
    'HKCR\\SoundRec\\protocol\\StdFileEditing\\verb\\0': {
      values: {
        '': { type: 1, data: '&Play' },
      }
    },
    'HKCR\\SoundRec\\protocol\\StdFileEditing\\verb\\1': {
      values: {
        '': { type: 1, data: '&Edit' },
      }
    },
    'HKCR\\SoundRec\\protocol\\StdExecute\\server': {
      values: {
        '': { type: 1, data: 'sndrec32.exe' },
      }
    },
    'HKCR\\SoundRec\\protocol\\StdFileEditing\\server': {
      values: {
        '': { type: 1, data: 'sndrec32.exe' },
      }
    },
    // SHELL32 classifies drive and filesystem PIDLs through the installed
    // Directory file class before it computes SFGAO flags. A normal Win98
    // registry always contains this class even when no verbs are customized.
    // If the class itself is absent, stock SHELL32 falls back to an unknown
    // module record and returns 0xffffffff, falsely marking the drive as a
    // browsable namespace extension instead of a filesystem folder.
    'HKCR\\Directory': { values: {} },
    // The stock desktop folder resolves filesystem paths by activating the
    // Win98 My Computer and filesystem-folder namespace classes. These
    // registry entries reproduce the registrations written by Windows setup;
    // activation still runs the mounted stock DLL class factories.
    'HKCR\\CLSID\\{20D04FE0-3AEA-1069-A2D8-08002B30309D}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\shell32.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    'HKCR\\CLSID\\{F3364BA0-65B9-11CE-A9BA-00AA004AE837}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\shell32.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    // My Computer uses this SHDOCVW filesystem binder for drive PIDLs before
    // handing the remaining path to the stock filesystem folder parser.
    'HKCR\\CLSID\\{E7E4BC40-E76A-11CE-A9BB-00AA004AE837}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\shdocvw.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    // SHCreateDesktop aggregates this stock Win98 BROWSEUI class while it
    // constructs the Program Manager shell view. Keeping the real
    // InprocServer32 registration lets BROWSEUI's own class factory perform
    // that initialization.
    'HKCR\\CLSID\\{AF604EFE-8897-11D1-B944-00A0C90312E1}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\browseui.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    // BROWSEUI's aggregated desktop browser in turn hosts SHDOCVW's shell
    // view object. Both registrations are emitted by the stock Win98 desktop
    // update and both factories remain the authentic DLL implementations.
    'HKCR\\CLSID\\{A5E46E3A-8849-11D1-9D8C-00C04FC99D61}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\shdocvw.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    // Explorer's tray thread creates this BROWSEUI desktop-band object before
    // entering its message loop. The stock executable delay-imports OLE32 and
    // requests the class directly; without the Win98 registration its global
    // interface remains NULL and the tray thread calls through address zero.
    'HKCR\\CLSID\\{ECD4FC4D-521C-11D0-B792-00A0C90312E1}\\InprocServer32': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\System\\browseui.dll' },
        'ThreadingModel': { type: 1, data: 'Apartment' },
      }
    },
    // Media Player's startup self-check reads this default value and compares
    // it with lstrcmpA against its own literal "avifile" -- the result is fed
    // through `cmp eax,1; sbb eax,eax; neg eax`, which is only 1 for an exact
    // zero, so the spelling has to match byte for byte. "AVIFile" is the
    // display-oriented spelling; the class MPLAYER.EXE registers for itself,
    // and the one it insists on finding again, is all lowercase.
    'HKCR\\.avi': {
      values: {
        '': { type: 1, data: 'avifile' },
      }
    },
    'HKCR\\avifile': {
      values: {
        '': { type: 1, data: 'Video Clip' },
      }
    },
    'HKCR\\avifile\\shell\\open\\command': {
      values: {
        '': { type: 1, data: 'C:\\Windows\\mplayer.exe /play /close %1' },
      }
    },
    'HKCU\\Control Panel\\Desktop': {
      values: {
        'ScreenSaveActive': { type: 1, data: '0' },
        'TileWallpaper': { type: 1, data: '0' },
        'Wallpaper': { type: 1, data: '' },
      }
    },
    'HKCU\\Control Panel\\Mouse': { values: {} },
    // HKEY_DYN_DATA\PerfStats is where Win9x publishes live performance
    // counters. System Monitor opens StatData before it will start at all --
    // without it, it puts up "System Monitor cannot start because the PERF
    // device driver is not present." and leaves its main window hidden, so
    // none of its menus can be reached. The names are the ones VMM/KERNEL
    // register on a real Win98 box; the counters read zero here because
    // nothing in the emulator publishes into them yet, which is a truthful
    // reading of a machine with no perf provider rather than a fake load.
    'HKDD\\PerfStats': { values: {} },
    'HKDD\\PerfStats\\StopStat': { values: PERFSTATS_COUNTERS() },
    'HKDD\\PerfStats\\StopSrv': { values: PERFSTATS_SERVICES() },
    // The same counter names appear under four keys, which is how the Win9x
    // PerfStats protocol works rather than duplication for its own sake:
    // StartSrv is the catalogue a client enumerates to discover what exists,
    // StartStat/StopStat begin and end collection for one counter, and
    // StatData is where the live values are read. System Monitor's
    // Edit > Add Item enumerates StartSrv; with that key missing it opened
    // its dialog, found nothing to list, and called EndDialog on itself
    // before a single frame was drawn.
    'HKDD\\PerfStats\\StartSrv': { values: PERFSTATS_SERVICES() },
    'HKDD\\PerfStats\\StartStat': { values: PERFSTATS_COUNTERS() },
    'HKDD\\PerfStats\\StatData': { values: PERFSTATS_COUNTERS() },
    ...PERFSTATS_ENUM_KEYS(),
    'HKLM\\SOFTWARE\\Fish Technology Group\\RollerCoaster Tycoon Demo Setup': {
      values: {
        'Path': { type: 1, data: 'C:\\' },
      }
    },
    'HKLM\\SOFTWARE\\Microsoft\\Microsoft Games\\Motocross Madness Trial\\1.0': {
      values: {
        'InstallType': { type: 1, data: 'Full' },
        'HardDriveRootPath': { type: 1, data: 'C:\\Program Files\\Microsoft Games\\Motocross Madness Trial\\' },
        'CDRootPath': { type: 1, data: 'C:\\Program Files\\Microsoft Games\\Motocross Madness Trial\\' },
        'InstallPath': { type: 1, data: 'C:\\Program Files\\Microsoft Games\\Motocross Madness Trial\\' },
      }
    },
    'HKCU\\Software\\Microsoft\\Games\\AOE Trial\\1.00': {
      values: {
        'Rollover Text': { type: 4, data: 2 },
      }
    },
    // Plus!98 Organic Art screensavers (ARCHITEC.SCR etc.) read DefaultScene
    // here; without it the app falls through playlist-enum without committing
    // a selection and nothing loads. Scene display name comes from the SCN
    // file's [Description] Name= field. Must be a scene with Active=1 (the
    // "Architecture" scene ships with Active=0 and is skipped).
    // d3drm.dll's file path list is populated from D3DPATH env var + this
    // registry key. Without it, internal LoadMesh/LoadTexture path concat
    // ends up with "" + "\" + "" → CreateFile("") and CreateFile("\").
    'HKLM\\SOFTWARE\\Microsoft\\Direct3D': {
      values: {
        'D3D Path': { type: 1, data: '.\\' },
      }
    },
    'HKCU\\Software\\Computer Artworks\\Organic Art\\Plus': {
      values: {
        'DefaultScene': { type: 1, data: 'CA_2001' },
        // Asset dirs — without these, internal path concat yields ""/"\" and
        // CreateFile fails. CWD-relative paths work in the VFS (all files
        // live in the same dir as the .SCR).
        'SceneDir':    { type: 1, data: '.\\' },
        'BackdropDir': { type: 1, data: '.\\' },
        'InformDir':   { type: 1, data: '.\\' },
        'TextureDir':  { type: 1, data: '.\\' },
        'ResourceDir': { type: 1, data: '.\\' },
      }
    },
    // Plus!98 Cityscape/Walkabout reads these from HKCU first, then HKLM. If
    // the key is absent every option stays zeroed, so the worker animation loop
    // only blits an all-black offscreen bitmap.
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Screen Savers\\CITYSCAP': {
      values: {
        'Size': { type: 4, data: 1 },
        'Pace': { type: 4, data: 5 },
        'Choreography': { type: 4, data: 5 },
        'Flippers': { type: 4, data: 1 },
        'Walkers': { type: 4, data: 1 },
        'Prisms': { type: 4, data: 1 },
        'Cubes': { type: 4, data: 1 },
        'Wallpaper': { type: 4, data: 0 },
      }
    },
    // Plus!98 MFC/DirectAnimation screensavers load their media directory from
    // HKLM and then open sibling GIF/theme assets. test/run.js maps all
    // companion screensaver files at C:\, so point the stock saver keys there.
    'HKLM\\SOFTWARE\\Microsoft\\Plus!98\\ScreenSavers.Corbis': {
      values: {
        'MediaDirectory': { type: 1, data: 'C:\\' },
        'Speed': { type: 4, data: 5 },
      }
    },
    'HKLM\\SOFTWARE\\Microsoft\\Plus!98\\ScreenSavers.Fashion': {
      values: {
        'MediaDirectory': { type: 1, data: 'C:\\' },
        'Speed': { type: 4, data: 5 },
      }
    },
    'HKLM\\SOFTWARE\\Microsoft\\Plus!98\\ScreenSavers.Horror': {
      values: {
        'MediaDirectory': { type: 1, data: 'C:\\' },
        'Speed': { type: 4, data: 5 },
      }
    },
    'HKLM\\SOFTWARE\\Microsoft\\Plus!98\\ScreenSavers.WOTravel': {
      values: {
        'MediaDirectory': { type: 1, data: 'C:\\' },
        'Speed': { type: 4, data: 5 },
      }
    },
  };
  for (const [path, obj] of Object.entries(defaults)) {
    // Case-insensitive, so a seed spelled HKLM\SOFTWARE\... does not create a
    // second key beside one already seeded as HKLM\Software\...
    if (_store.get(_regStoreKey(path)) === null) {
      _regPut(path, obj);
    }
  }
}
_initDefaultRegistry();

// ---- INI Files ----
// Stored as: "ini:<filename lowercase>" → JSON { sections: { "SectionName": { "Key": "Value" } } }

function _iniGet(fileName) {
  const norm = fileName.toLowerCase().replace(/\\/g, '/').split('/').pop();
  const raw = _store.get('ini:' + norm);
  return raw ? JSON.parse(raw) : { sections: {} };
}

// Parse INI text into { sections: { name: { key: value } } }.
// Accepts standard Windows INI: [Section] headers, key=value lines, ; or # comments.
function _parseIniText(text) {
  const sections = Object.create(null);
  let cur = null;
  const lines = text.split(/\r?\n/);
  for (let line of lines) {
    line = line.replace(/^\uFEFF/, '');
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
    const m = trimmed.match(/^\[([^\]]+)\]$/);
    if (m) { cur = m[1]; if (!sections[cur]) sections[cur] = Object.create(null); continue; }
    if (!cur) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    sections[cur][key] = val;
  }
  return { sections };
}

// GetPrivateProfileString discards one pair of matching quotes around a
// value (Wine's PROFILE_CopyEntry does the same), and GetPrivateProfileInt
// reads through it. GetPrivateProfileSection returns lines as written, so
// this belongs at the key lookup, not in the parser. Moorhuhn 3's bonus
// puzzles store `Version="1"` and refuse to start on the quoted string.
function _iniUnquote(value) {
  if (value.length > 1 && (value[0] === '"' || value[0] === "'")
      && value[value.length - 1] === value[0]) {
    return value.slice(1, -1);
  }
  return value;
}

// Read file contents as text from a VFS instance given a filename.
function _vfsReadText(vfs, fileName) {
  if (!vfs) return null;
  const exact = vfs._resolvePath(/[\\/:]/.test(fileName) ? fileName : `C:\\Windows\\${fileName}`);
  const decode = data => {
    if (data[0] === 0xff && data[1] === 0xfe) {
      let text = '';
      for (let i = 2; i + 1 < data.length; i += 2) text += String.fromCharCode(data[i] | data[i + 1] << 8);
      return text;
    }
    let text = '';
    for (const byte of data) text += String.fromCharCode(byte);
    return text;
  };
  if (vfs.files.has(exact)) return decode(vfs.files.get(exact).data);
  if (/[\\/:]/.test(fileName)) return null;
  const base = fileName.toLowerCase().replace(/\\/g, '/').split('/').pop();
  for (const p of vfs.files.keys()) {
    const pb = p.toLowerCase().replace(/\\/g, '/').split('/').pop();
    if (pb === base) {
      return decode(vfs.files.get(p).data);
    }
  }
  return null;
}

// Merged lookup: localStorage first, then VFS file parse. Never caches VFS result
// back into localStorage (the on-disk file is the source of truth).
function _iniResolve(vfs, fileName) {
  const norm = fileName.toLowerCase().replace(/\\/g, '/').split('/').pop();
  const resolved = vfs && vfs._resolvePath(/[\\/:]/.test(fileName) ? fileName : `C:\\Windows\\${fileName}`);
  const raw = (resolved && _store.get('ini:' + resolved.replace(/\\/g, '/'))) || _store.get('ini:' + norm);
  const stored = raw ? JSON.parse(raw) : null;
  let result = stored && Object.keys(stored.sections).length ? stored : null;
  if (!result) {
    const text = _vfsReadText(vfs, fileName);
    if (text) result = _parseIniText(text);
  }
  result = result || { sections: {} };
  if (norm === 'system.ini') {
    let sectionName = _iniFindName(result.sections, 'mci');
    if (!sectionName) {
      sectionName = 'mci';
      result.sections[sectionName] = {};
    }
    const section = result.sections[sectionName];
    if (!_iniFindName(section, 'waveaudio')) section.waveaudio = 'mciwave.drv';
    if (!_iniFindName(section, 'sequencer')) section.sequencer = 'mciseq.drv';
  }
  if (norm === 'win.ini') {
    let sectionName = _iniFindName(result.sections, 'MCI Extensions');
    if (!sectionName) {
      sectionName = 'MCI Extensions';
      result.sections[sectionName] = {};
    }
    const section = result.sections[sectionName];
    const extensions = {
      mid: 'Sequencer',
      midi: 'Sequencer',
      rmi: 'Sequencer',
      wav: 'WaveAudio',
    };
    for (const [extension, device] of Object.entries(extensions)) {
      if (!_iniFindName(section, extension)) section[extension] = device;
    }
  }
  return result;
}

function _iniPut(fileName, obj) {
  const norm = fileName.toLowerCase().replace(/\\/g, '/').split('/').pop();
  _store.set('ini:' + norm, JSON.stringify(obj));
}

function _iniFindName(obj, name) {
  if (!obj) return null;
  const want = String(name || '').toLowerCase();
  return Object.keys(obj).find(key => key.toLowerCase() === want) || null;
}

// Shared across import tables/guest threads. Materialize the selected entry,
// not every profile at mount time, and never request its bytes twice in flight.
const _iniMaterializing = new WeakMap();

function _iniWriteSection(vfs, fileName, appName, entries) {
  const target = vfs._resolvePath(/[\\/:]/.test(fileName) ? fileName : `C:\\Windows\\${fileName}`);
  // A program folder that exists only through its mounted files counts.
  if (!vfs._isDirectory(vfs._parentDir(target))) return 3;
  const original = vfs.files.get(target);
  if (original && (original.attrs & 1)) return 5;
  const text = _vfsReadText(vfs, target) || '';
  const output = [];
  let replacing = false;
  let found = false;
  for (const line of text.split(/\r?\n/)) {
    const header = line.trim().match(/^\[([^\]]+)\]$/);
    if (header) {
      replacing = header[1].toLowerCase() === appName.toLowerCase();
      if (replacing) {
        if (!found && entries !== null) output.push(line, ...entries);
        found = true;
      }
    }
    if (!replacing) output.push(line);
  }
  if (!found && entries !== null) output.push(`[${appName}]`, ...entries);
  const result = output.join('\r\n');
  const unicode = original && original.data[0] === 0xff && original.data[1] === 0xfe;
  const bytes = new Uint8Array(unicode ? 2 + result.length * 2 : result.length);
  if (unicode) { bytes[0] = 0xff; bytes[1] = 0xfe; }
  for (let i = 0; i < result.length; i++) {
    const ch = result.charCodeAt(i);
    if (unicode) { bytes[2 + i * 2] = ch; bytes[3 + i * 2] = ch >>> 8; }
    else bytes[i] = ch <= 255 ? ch : 63;
  }
  const handle = vfs.createFile(target, 0x40000000, 2);
  if (!handle) return 5;
  const written = vfs.writeFile(handle, bytes, bytes.length);
  vfs.closeHandle(handle);
  if (!written.ok || written.bytesWritten !== bytes.length) return 29;
  _store.set('ini:' + target.replace(/\\/g, '/'), JSON.stringify(_parseIniText(result)));
  return 0;
}


/**
 * Create host imports for registry and INI file operations.
 * @param {object} ctx - context with getMemory() returning ArrayBuffer
 * @returns {object} host import functions
 */
var _mu2 = typeof require !== 'undefined' ? require('./mem-utils') : (typeof window !== 'undefined' && window.memUtils || {});

function createStorageImports(ctx) {
  const readStrA = (wasmAddr, maxLen = 260) => _mu2.readStrA(ctx.getMemory(), wasmAddr, maxLen);
  const readStrW = (wasmAddr, maxLen = 260) => _mu2.readStrW(ctx.getMemory(), wasmAddr, maxLen);
  const readStr = (wasmAddr, isWide, maxLen) => isWide ? readStrW(wasmAddr, maxLen) : readStrA(wasmAddr, maxLen);

  const g2w = (addr) => {
    const exports = ctx.exports;
    return exports ? _mu2.g2w(addr, exports.get_image_base(), ctx.getMemory && ctx.getMemory()) : addr;
  };

  // Live readings for HKEY_DYN_DATA\PerfStats\StatData, answered at query time
  // because System Monitor polls that key about once a second. Returns null for
  // a counter the emulator cannot honestly source, and the seeded zero stands.
  //
  // Zero is a real reading here, not a placeholder: we do not page, so
  // cPageFaults/cLockedMemory/cInstancePages/cDiscardedPages are genuinely
  // nothing. The two that are zero for want of plumbing rather than for want of
  // an event are VFAT's -- lib/filesystem.js keeps no op counters yet -- and
  // KERNEL\CPUUsage, which has no honest definition while the interpreter spins
  // continuously even for a guest sitting in GetMessage.
  const _perfStatsLive = (name) => {
    const e = ctx.exports;
    if (!e) return null;
    switch (name) {
      // One guest process per instance.
      case 'KERNEL\\VMs':
        return 1;
      // Guest threads: the ones the thread manager is carrying, plus the main
      // thread, which it does not track because it did not create it.
      case 'KERNEL\\Threads': {
        const tm = ctx.threadManager;
        if (!tm || !tm.threads) return 1;
        let live = 0;
        for (const t of tm.threads.values()) {
          if (!t || t.state !== 'exited') live++;
        }
        return live + 1;
      }
      // The guest heap is a bump allocator running from the end of the loaded
      // image, so the distance it has travelled is exactly what the guest has
      // been handed.
      case 'VMM\\cUsedMemory': {
        if (!e.get_heap_ptr || !e.get_heap_base) return null;
        const used = (e.get_heap_ptr() >>> 0) - (e.get_heap_base() >>> 0);
        return used > 0 ? used : 0;
      }
      // "Unused physical memory" for this machine is what is left of the WASM
      // linear memory above the allocator, which is the real backing store.
      case 'VMM\\cFreeMemory': {
        if (!e.get_heap_ptr || !ctx.getMemory) return null;
        const total = ctx.getMemory().byteLength >>> 0;
        const topWasm = g2w(e.get_heap_ptr() >>> 0) >>> 0;
        return total > topWasm ? total - topWasm : 0;
      }
      default:
        return null;
    }
  };

  const writeStrA = (guestAddr, str, maxLen) => {
    const len = Math.min(str.length, maxLen - 1);
    // Win98's shared heap has no process-linear backing. Use its guest writer.
    if ((guestAddr >>> 0) >= 0x80000000 && (guestAddr >>> 0) < 0x81000000) {
      for (let i = 0; i <= len; i++)
        ctx.exports.guest_write8(guestAddr + i, i < len ? str.charCodeAt(i) & 0xff : 0);
      return len;
    }
    const mem = new Uint8Array(ctx.getMemory());
    const wa = g2w(guestAddr);
    for (let i = 0; i < len; i++) mem[wa + i] = str.charCodeAt(i) & 0xFF;
    mem[wa + len] = 0;
    return len;
  };

  const writeStrW = (guestAddr, str, maxLen) => {
    const len = Math.min(str.length, maxLen - 1);
    if ((guestAddr >>> 0) >= 0x80000000 && (guestAddr >>> 0) < 0x81000000) {
      for (let i = 0; i <= len; i++) {
        const ch = i < len ? str.charCodeAt(i) : 0;
        ctx.exports.guest_write8(guestAddr + i * 2, ch & 0xff);
        ctx.exports.guest_write8(guestAddr + i * 2 + 1, ch >>> 8);
      }
      return len;
    }
    const dv = new DataView(ctx.getMemory());
    const wa = g2w(guestAddr);
    for (let i = 0; i < len; i++) dv.setUint16(wa + i * 2, str.charCodeAt(i), true);
    dv.setUint16(wa + len * 2, 0, true);
    return len;
  };

  const writeStr = (guestAddr, str, maxLen, isWide) => isWide ? writeStrW(guestAddr, str, maxLen) : writeStrA(guestAddr, str, maxLen);

  // GetPrivateProfileString alone retains guest pointers across this boundary.
  // Keep the existing 260-code-unit input limit and stop at the first NUL,
  // including when either byte of a WCHAR belongs to a different mapping.
  const iniReadGuestString = (guestAddr, isWide, maxLen = 260) => {
    let text = '';
    for (let i = 0; i < maxLen; i++) {
      const address = (guestAddr + i * (isWide ? 2 : 1)) >>> 0;
      const code = ctx.exports.guest_read8(address) |
        (isWide ? ctx.exports.guest_read8((address + 1) >>> 0) << 8 : 0);
      if (!code) break;
      text += String.fromCharCode(code);
    }
    return text;
  };
  // Integer reads retain the old invalid-start sink policy, while mapped
  // strings (including shared allocations) use the existing byte authority.
  const iniReadGuestIntegerString = (guestAddr, isWide) => {
    const shared = (guestAddr >>> 0) >= 0x80000000 && (guestAddr >>> 0) < 0x81000000;
    if (!shared && g2w(guestAddr) === 0xf0)
      return readStr(ctx.exports.guest_to_wasm(guestAddr), isWide);
    return iniReadGuestString(guestAddr, isWide);
  };
  // Struct reads used literal zero for a NULL filename, and the translated
  // sink for a nonzero invalid address. Keep that distinction in private kind 6.
  const iniReadGuestStructString = (guestAddr, isWide) =>
    guestAddr ? iniReadGuestIntegerString(guestAddr, isWide) : readStr(0, isWide);
  const iniWriteGuestString = (guestAddr, str, maxLen, isWide) => {
    // Retain the old NULL/invalid-start and nonpositive-capacity behaviour,
    // including its counts, sink writes, exceptions and shared-heap policy.
    const shared = (guestAddr >>> 0) >= 0x80000000 && (guestAddr >>> 0) < 0x81000000;
    if (maxLen <= 0 || (!shared && g2w(guestAddr) === 0xf0))
      return writeStr(guestAddr, str, maxLen, isWide);
    const len = Math.min(str.length, maxLen - 1);
    for (let i = 0; i <= len; i++) {
      const code = i < len ? str.charCodeAt(i) : 0;
      const address = (guestAddr + i * (isWide ? 2 : 1)) >>> 0;
      ctx.exports.guest_write8(address, code & 255);
      if (isWide) ctx.exports.guest_write8((address + 1) >>> 0, code >>> 8);
    }
    return len;
  };
  const writeMultiStr = (guestAddr, entries, maxLen, isWide) => {
    if (!guestAddr || maxLen <= 0) return 0;
    const memory = ctx.getMemory();
    const wa = g2w(guestAddr);
    const view = new DataView(memory);
    const writeCode = (index, code) => {
      if (isWide) view.setUint16(wa + index * 2, code, true);
      else view.setUint8(wa + index, code);
    };
    if (maxLen === 1) {
      writeCode(0, 0);
      return 0;
    }
    // Include each entry's separator/terminator in the reported length; the
    // final extra NUL is not counted. On truncation Windows reserves both.
    const value = entries.length ? entries.join('\0') + '\0' : '';
    const truncated = value.length + 1 > maxLen;
    const count = truncated ? maxLen - 2 : value.length;
    for (let i = 0; i < count; i++) writeCode(i, value.charCodeAt(i));
    writeCode(count, 0);
    writeCode(count + 1, 0);
    return count;
  };

  // Private section output uses byte authority for every guest mapping. Keep
  // the existing multistring counts, extra terminators and invalid-start sink
  // behaviour; this boundary changes addressing only.
  const iniWriteGuestSection = (guestAddr, entries, maxLen, isWide) => {
    const shared = (guestAddr >>> 0) >= 0x80000000 && (guestAddr >>> 0) < 0x81000000;
    if (!guestAddr || maxLen <= 0 || (!shared && g2w(guestAddr) === 0xf0))
      return writeMultiStr(guestAddr, entries, maxLen, isWide);
    const writeCode = (index, code) => {
      const address = (guestAddr + index * (isWide ? 2 : 1)) >>> 0;
      ctx.exports.guest_write8(address, code & 255);
      if (isWide) ctx.exports.guest_write8((address + 1) >>> 0, code >>> 8);
    };
    if (maxLen === 1) { writeCode(0, 0); return 0; }
    const value = entries.length ? entries.join('\0') + '\0' : '';
    const count = value.length + 1 > maxLen ? maxLen - 2 : value.length;
    for (let i = 0; i < count; i++) writeCode(i, value.charCodeAt(i));
    writeCode(count, 0);
    writeCode(count + 1, 0);
    return count;
  };

  // Trace gate shared by all reg_* ops. `--trace-reg` enables it; verbose is legacy catch-all.
  const _traceReg = () => (ctx.trace && ctx.trace.has('reg')) || ctx.verbose;

  const gs32 = (guestAddr, val) => {
    new DataView(ctx.getMemory()).setUint32(g2w(guestAddr), val, true);
  };

  const gl32 = (guestAddr) => {
    return new DataView(ctx.getMemory()).getUint32(g2w(guestAddr), true);
  };

  // ---- COM state ----
  let _comPendingDll = null; // DLL path string awaiting async fetch
  const _comState = ctx.sharedCom || (ctx.sharedCom = {
    classes: new Map(),
    cookies: new Map(),
    nextCookie: 0xC0010001,
  });
  const SCRATCH_ADDR = 0x900; // WASM scratch area (below GUEST_BASE, safe)

  // Drive bounded slices to the exact zero return sentinel. A blocking yield
  // or process exit is not a synchronous COM return, even with EIP zero.
  function _runComCallback(exports, check, blocksPerRound = 500000, maxRounds = 8) {
    for (let round = 0; round < maxRounds; round++) {
      check();
      exports.run(blocksPerRound);
      check();
      if (exports.get_yield_reason && (exports.get_yield_reason() >>> 0)) return false;
      if ((exports.get_eip() >>> 0) === 0) return true;
    }
    return false;
  }

  // The JS activation record is the retained carrier. Acquire before touching
  // guest state, keep the full-width token private, and validate before every
  // resume and before restoring the parent. Traps/incomplete callbacks are not
  // COM HRESULTs: propagating them preserves failfast and the abandoned child.
  function _invokeComCallback(exports, method, args) {
    const token = exports.com_callback_enter();
    const memory = ctx.getMemory();
    const check = () => {
      if (ctx.exports !== exports || ctx.getMemory() !== memory) {
        throw new Error('JS COM callback instance replaced');
      }
      exports.com_callback_check(token);
    };
    check();
    const regs = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
    const saved = regs.map(reg => exports['get_' + reg]());
    const savedEip = exports.get_eip();
    const savedIp = exports.com_callback_get_ip();
    const savedThunk = exports.com_callback_get_thunk();
    const savedHandler = exports.get_handler_set_eip();
    const savedSteps = exports.get_steps();
    const savedYieldReason = exports.get_yield_reason();
    const savedYieldFlag = exports.get_yield_flag();
    const fsBase = exports.get_fs_base();
    const view = new DataView(memory);
    const sehAddress = fsBase ? g2w(fsBase) : 0;
    const savedSeh = fsBase ? view.getUint32(sehAddress, true) : 0;
    if (typeof args === 'function') args = args();
    check();
    let esp = saved[4];
    for (const arg of [...args].reverse().concat(0)) {
      esp -= 4;
      view.setUint32(g2w(esp), arg, true);
    }
    exports.set_esp(esp);
    exports.set_eip(method);
    exports.set_handler_set_eip(0);
    exports.set_steps(0);
    exports.set_yield_state(0, 0);
    if (!_runComCallback(exports, check)) {
      throw new Error('JS COM callback did not complete');
    }
    check();
    const result = {
      eax: exports.get_eax() >>> 0,
      eip: exports.get_eip() >>> 0,
      yieldReason: exports.get_yield_reason ? exports.get_yield_reason() >>> 0 : 0,
    };
    // leave checks again before changing depth/spill pins. No finally restore:
    // a stale or aborted invocation must never resume this saved parent.
    exports.com_callback_leave(token);
    regs.forEach((reg, i) => exports['set_' + reg](saved[i]));
    exports.set_eip(savedEip);
    exports.com_callback_set_ip(savedIp);
    exports.com_callback_set_thunk(savedThunk);
    exports.set_handler_set_eip(savedHandler);
    exports.set_steps(savedSteps);
    exports.set_yield_state(savedYieldReason, savedYieldFlag);
    if (fsBase) view.setUint32(sehAddress, savedSeh, true);
    return result;
  }

  function _writeStringToScratch(str) {
    const mem = new Uint8Array(ctx.getMemory());
    for (let i = 0; i < str.length; i++) mem[SCRATCH_ADDR + i] = str.charCodeAt(i) & 0xFF;
    mem[SCRATCH_ADDR + str.length] = 0;
    return SCRATCH_ADDR;
  }

  // Resolve a named export from a loaded DLL by scanning its export table in guest memory
  function _resolveExport(dllIdx, funcName) {
    const exports = ctx.exports;
    const dllTable = exports.get_dll_table();
    const imageBase = exports.get_image_base();
    const mem = new Uint8Array(ctx.getMemory());
    const dvx = new DataView(ctx.getMemory());
    // g2w from outer scope works here (exports is available)

    const tblPtr = dllTable + dllIdx * 32;
    const loadAddr = dvx.getUint32(tblPtr, true);
    const expRva = dvx.getUint32(tblPtr + 8, true);
    if (!expRva) return 0;

    const expDirWa = g2w(loadAddr + expRva);
    const numNames = dvx.getUint32(expDirWa + 24, true);
    const namesRva = dvx.getUint32(expDirWa + 32, true);
    const ordinalsRva = dvx.getUint32(expDirWa + 36, true);
    const funcsRva = dvx.getUint32(expDirWa + 28, true);

    for (let i = 0; i < numNames; i++) {
      const nameRva = dvx.getUint32(g2w(loadAddr + namesRva + i * 4), true);
      let name = '';
      for (let j = 0; j < 64; j++) {
        const ch = mem[g2w(loadAddr + nameRva) + j];
        if (!ch) break;
        name += String.fromCharCode(ch);
      }
      if (name === funcName) {
        const ord = dvx.getUint16(g2w(loadAddr + ordinalsRva + i * 2), true);
        const funcRva = dvx.getUint32(g2w(loadAddr + funcsRva + ord * 4), true);
        return loadAddr + funcRva;
      }
    }
    return 0;
  }

  function guidToString(wasmAddr) {
    const dv = new DataView(ctx.getMemory());
    const d1 = dv.getUint32(wasmAddr, true);
    const d2 = dv.getUint16(wasmAddr + 4, true);
    const d3 = dv.getUint16(wasmAddr + 6, true);
    const mem = new Uint8Array(ctx.getMemory());
    const hex = (v, n) => v.toString(16).padStart(n, '0');
    let d4 = '';
    for (let i = 0; i < 8; i++) d4 += hex(mem[wasmAddr + 8 + i], 2);
    return `{${hex(d1,8)}-${hex(d2,4)}-${hex(d3,4)}-${d4.slice(0,4)}-${d4.slice(4)}}`;
  }


  function parseClassGuid(value) {
    if (!value || value.type !== 1 || typeof value.data !== 'string') return null;
    const s = value.data.replace(/\0.*$/, '');
    return /^\{[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}$/i.test(s)
      ? s.toLowerCase() : null;
  }
  function classEmulation(clsid, subkey = 'TreatAs') {
    const raw = _regReadRaw(`HKCR\\CLSID\\${clsid}\\${subkey}`);
    if (raw === null) return { hr: 1, clsid };
    const entry = JSON.parse(raw);
    const value = entry.values?.[''];
    if (value === undefined) return { hr: 1, clsid };
    const target = parseClassGuid(value);
    return target ? { hr: 0, clsid: target } : { hr: 0x800401F3 }; // CO_E_CLASSSTRING
  }
  function putClassGuid(wa, clsid) {
    const h = clsid.replace(/[{}-]/g, ''), d = new DataView(ctx.getMemory());
    d.setUint32(wa, parseInt(h.slice(0, 8), 16), true);
    d.setUint16(wa + 4, parseInt(h.slice(8, 12), 16), true);
    d.setUint16(wa + 6, parseInt(h.slice(12, 16), 16), true);
    for (let i = 0; i < 8; i++) d.setUint8(wa + 8 + i, parseInt(h.slice(16 + i * 2, 18 + i * 2), 16));
  }

  function _createFromClassFactory(pFactory, pUnkOuterGA, riidGA, ppvGA) {
    const exports = ctx.exports;
    if (!exports) {
      if (ppvGA) gs32(ppvGA, 0);
      return 0x80004005;
    }
    const dvx = new DataView(ctx.getMemory());
    const vtableAddr = dvx.getUint32(g2w(pFactory), true);
    const createInstanceAddr = vtableAddr
      ? dvx.getUint32(g2w(vtableAddr + 12), true)
      : 0;
    if (!createInstanceAddr) {
      if (ppvGA) gs32(ppvGA, 0);
      return 0x80004005;
    }

    if (ctx.log) ctx.log(`Calling CreateInstance at 0x${createInstanceAddr.toString(16)}`);
    const result = _invokeComCallback(exports, createInstanceAddr,
      [pFactory, pUnkOuterGA, riidGA, ppvGA]);
    const hr = result.eax;
    _comState.lastCallback = {
      completed: true,
      ...result,
      out: ppvGA ? gl32(ppvGA) >>> 0 : 0,
      factory: pFactory >>> 0,
      method: createInstanceAddr >>> 0,
      iid: riidGA >>> 0,
    };
    if (ctx.log) ctx.log(`CoCreateInstance result: 0x${(hr >>> 0).toString(16)}`);
    return hr;
  }

  function _callFactoryLifetimeMethod(pFactory, vtableOffset) {
    const exports = ctx.exports;
    if (!exports || !pFactory) return;
    const dvx = new DataView(ctx.getMemory());
    const vtableAddr = dvx.getUint32(g2w(pFactory), true);
    const methodAddr = vtableAddr
      ? dvx.getUint32(g2w(vtableAddr + vtableOffset), true)
      : 0;
    if (!methodAddr) return;
    _invokeComCallback(exports, methodAddr, [pFactory]);
  }

  // Cookies retain independent registrations. Select the newest public one
  // matching the requested execution context; revoking it exposes any older
  // still-live registration rather than erasing the class altogether.
  function _registeredClass(clsid, context) {
    let found;
    for (const registration of _comState.cookies.values()) {
      if (registration.clsid === clsid && registration.public !== false &&
          (registration.visibleContext & context)) found = registration;
    }
    return found;
  }
  function _consumeRegisteredClass(registration) {
    if ((registration.flags & 3) === 0) registration.public = false;
  }

  const imports = {
    // Resolve metadata only. Guest factory callbacks and process launch run
    // later on the actual caller's scheduler through ordinary public APIs.
    com_localserver_information: (clsidWA, context, outputWA, capacity) => {
      if (!clsidWA || !(context & 5)) return 0;
      try {
        const clsid = guidToString(clsidWA);
        // Preserve normal in-process preference when the caller permits it.
        if (context & 1) {
          if (_registeredClass(clsid.toLowerCase(), 1) ||
              _regReadRaw(`HKCR\\CLSID\\${clsid}\\InprocServer32`)) return 0;
        }
        const iidBytes = new Uint8Array(ctx.getMemory(), clsidWA, 16);
        const classIdentity = Array.from(iidBytes, x => x.toString(16).padStart(2, '0')).join('');
        const live = ctx.processDesktop?.call({ op: 'com', command: 'classAvailable',
          clsid: classIdentity, context: context & 5 });
        const classKey = `HKCR\\CLSID\\${clsid}`;
        const classEntry = _regGet(classKey);
        const named = (entry, name) => entry.values?.[_regValueName(entry, name)];
        let service = named(classEntry, 'LocalService');
        const appId = named(classEntry, 'AppID')?.data;
        if (!service && typeof appId === 'string')
          service = named(_regGet(`HKCR\\AppID\\${appId}`), 'LocalService');
        // Services and explicit executable identity need their own launch
        // authority; never reinterpret either as a plain Win98 command.
        if (!live && service && (context & 4)) return 0x80004001;
        const raw = (context & 4) ? _regReadRaw(classKey + '\\LocalServer32') : null;
        if (!raw && !live) return 0;
        let command = '';
        if (raw) {
          let entry;
          try { entry = JSON.parse(raw); } catch (error) { if (!live) throw error; }
          if (entry && named(entry, 'ServerExecutable')) {
            if (!live) return 0x80004001;
          } else if (entry) {
            const value = entry.values?.[''];
            const valid = value?.type === 1 && typeof value.data === 'string' &&
              value.data.trim() && !value.data.includes('\0') && value.data.length <= 32748 &&
              Array.from(value.data).every(c => c.charCodeAt(0) <= 255);
            if (valid) command = value.data + ' -Embedding';
            else if (!live) return 0x80040150;
          }
        }
        if (!outputWA) return 1;
        const count = command.length + 1;
        if (!Number.isInteger(capacity) || capacity < count) return 0x8007007a;
        const bytes = new Uint8Array(ctx.getMemory());
        if ((outputWA >>> 0) + count > bytes.length) return 0x80070057;
        for (let i = 0; i < command.length; i++) bytes[outputWA + i] = command.charCodeAt(i);
        bytes[outputWA + command.length] = 0;
        return count;
      } catch (error) {
        if (['ECLOSED', 'EDISCONNECTED', 'ESTALE', 'ECONNECTION', 'ETIMEDOUT'].includes(error.code)) return 0x80010108;
        return 0x80040150;
      }
    },
    // ---- COM ----
    // These imports only park/retrieve the caller's owned frame. Actual
    // guest calls are made later by that instance's scheduler, never here.
    com_interface_operation: (operation, frame, tid) => ctx.comInterfaces
      ? ctx.comInterfaces.enqueue(operation, frame, tid) : 0,
    com_interface_result: (frame, tid) => ctx.comInterfaces
      ? ctx.comInterfaces.result(frame, tid) : 0x80004001,
    com_proxy_stub: (mode, iidWA, classWA) => {
      if (!iidWA || !classWA || (mode !== 0 && mode !== 1)) return 0x80070057;
      try {
        const iid = guidToString(iidWA).toLowerCase();
        const mappings = _comState.proxyStubClasses || (_comState.proxyStubClasses = new Map());
        if (mode === 1) {
          const clsid = guidToString(classWA).toLowerCase();
          if (iid === '{00000000-0000-0000-0000-000000000000}' ||
              clsid === '{00000000-0000-0000-0000-000000000000}') return 0x80070057;
          mappings.set(iid, clsid);return 0;
        }
        let clsid = mappings.get(iid);
        if (!clsid) {
          const raw = _regReadRaw(`HKCR\\Interface\\${iid}\\ProxyStubClsid32`);
          if (raw === null) {
            // SYSTEM Automation contracts, independent of application registration.
            const system = {
              '{00020400-0000-0000-c000-000000000046}': '{00020420-0000-0000-c000-000000000046}',
              '{00020401-0000-0000-c000-000000000046}': '{00020422-0000-0000-c000-000000000046}',
              '{00020402-0000-0000-c000-000000000046}': '{00020423-0000-0000-c000-000000000046}',
            };
            clsid = system[iid];
            if (!clsid) return 0x80040155;
            putClassGuid(classWA, clsid);return 0;
          }
          clsid = parseClassGuid(JSON.parse(raw).values?.['']);
          if (!clsid) return 0x80040150;
        }
        putClassGuid(classWA, clsid);return 0;
      } catch (_) { return 0x80040150; }
    },
    // mode 0: CoTreatAsClass; 1: CoGetTreatAsClass; 2: activation resolution.
    // Addresses are WASM addresses; the API wrappers validate non-NULL refs.
    com_treat_as_class: (oldWA, newWA, mode) => {
      if (!oldWA || !newWA || ![0, 1, 2].includes(mode)) return 0x80070057;
      const old = guidToString(oldWA);
      let target, entry, oldPath = `HKCR\\CLSID\\${old}`;
      try {
        if (mode) {
          let found = classEmulation(old);
          if (mode === 2 && found.hr === 0) {
            const seen = new Set([old]);
            while (found.hr === 0) {
              if (seen.has(found.clsid)) return 0x800401F3;
              seen.add(found.clsid);
              if (seen.size > 32) return 0x800401F3;
              const next = classEmulation(found.clsid);
              if (next.hr === 1) break;
              found = next;
            }
          }
          if (found.hr !== 0 && found.hr !== 1) return found.hr;
          putClassGuid(newWA, found.clsid);
          return found.hr;
        }
        if (!_regPathExists(oldPath)) return 0x80040154;
        // Reading the old record must not hide a malformed database as success.
        _regGet(oldPath);
        target = guidToString(newWA);
        if (target === old) {
          const automatic = classEmulation(old, 'AutoTreatAs');
          if (automatic.hr !== 0 && automatic.hr !== 1) return automatic.hr;
          target = automatic.hr === 0 ? automatic.clsid : null;
        }
        if (target === '{00000000-0000-0000-0000-000000000000}') target = null;
        if (target !== null) {
          entry = _regGet(oldPath + '\\TreatAs');
          if (!entry.values || typeof entry.values !== 'object') return 0x80040150;
        }
      } catch (_) { return 0x80040150; } // REGDB_E_READREGDB
      try {
        const p = oldPath + '\\TreatAs';
        if (target === null) {
          // RegDeleteKey-style removal. Never delete unrelated class values.
          const prefix = ('reg:' + p).toLowerCase();
          for (const key of _store.keys()) {
            const lower = key.toLowerCase();
            if (lower === prefix || lower.startsWith(prefix + '\\')) _store.remove(key);
          }
        } else {
          entry.values[''] = { type: 1, data: target };
          _regPut(p, entry);
        }
        return 0;
      } catch (_) { return 0x80040151; } // REGDB_E_WRITEREGDB
    },
    com_register_class_object: (rclsidWA, pUnkGA, dwClsContext, flags) => {
      // Zero is reserved for invalid registration; the public wrapper turns
      // it into E_INVALIDARG and leaves the caller's cookie zero.
      if (!rclsidWA || !pUnkGA || !dwClsContext || (dwClsContext & ~5) ||
          (flags & ~3) || (flags & 3) === 3 ||
          ((dwClsContext & 1) && (flags & 3) === 0)) return 0;
      const clsid = guidToString(rclsidWA).toLowerCase();
      let cookie = _comState.nextCookie++ >>> 0;
      if (!cookie) cookie = _comState.nextCookie++ >>> 0;
      const registration = { clsid, pUnkGA: pUnkGA >>> 0, dwClsContext, flags, cookie,
        public: true, visibleContext: dwClsContext | ((flags & 3) === 1 ? 1 : 0) };
      // CoRegisterClassObject retains the factory until its cookie is revoked.
      _callFactoryLifetimeMethod(registration.pUnkGA, 4); // IUnknown::AddRef
      _comState.classes.set(clsid, registration);
      _comState.cookies.set(cookie, registration);
      return cookie;
    },

    com_revoke_class_object: cookie => {
      const registration = _comState.cookies.get(cookie >>> 0);
      if (!registration) return 0x80040154;
      _comState.cookies.delete(cookie >>> 0);
      if (_comState.classes.get(registration.clsid) === registration) {
        _comState.classes.delete(registration.clsid);
        for (const older of _comState.cookies.values()) {
          if (older.clsid === registration.clsid && older.public !== false)
            _comState.classes.set(older.clsid, older);
        }
      }
      _callFactoryLifetimeMethod(registration.pUnkGA, 8); // IUnknown::Release
      return 0;
    },

    com_create_instance: (rclsidWA, pUnkOuterGA, dwClsContext, riidWA, ppvGA) => {
      // CoGetClassObject shares this host bridge with CoCreateInstance. The
      // private high bit is stripped before interpreting CLSCTX and requests
      // the class factory itself instead of an instance created from it.
      const classFactoryOnly = (dwClsContext & 0x80000000) !== 0;
      // CoCreateInstance sets 0x40000000 to ask only where an in-proc
      // server's DllGetClassObject is: the activation itself then runs as
      // guest calls, where a constructor may block on a thread it starts.
      // Both private bits request export resolution for owner-side CoGetClassObject.
      const resolveOnly = (dwClsContext & 0x40000000) !== 0;
      // Owner-side public CoGetClassObject first asks only for an already
      // registered factory, without initiating a second in-process lookup.
      const registeredOnly = (dwClsContext & (1 << 29)) !== 0;
      dwClsContext &= (1 << 29) - 1;
      const clsid = guidToString(rclsidWA);
      const iid = guidToString(riidWA);
      const apiName = classFactoryOnly ? 'CoGetClassObject' : 'CoCreateInstance';
      _comState.lastEntry = {
        clsid, iid, classFactoryOnly, outer: pUnkOuterGA >>> 0,
        context: dwClsContext >>> 0, outPtr: ppvGA >>> 0,
      };
      if (ctx.log) ctx.log(`${apiName}: CLSID=${clsid} IID=${iid}`);

      const registered = _registeredClass(clsid.toLowerCase(), dwClsContext);
      if (registered) {
        _consumeRegisteredClass(registered);
        if (classFactoryOnly && !resolveOnly) {
          const factory = registered.pUnkGA;
          if (ppvGA) gs32(ppvGA, 0);
          const qi = gl32(gl32(factory));
          if (!qi) return 0x80004002;
          return _invokeComCallback(ctx.exports, qi, [factory,
            riidWA - _regionMap.GUEST_BASE + ctx.exports.get_image_base(), ppvGA]).eax;
        }
        if (resolveOnly) {
          // The requesting CPU owns the activation stack. A browser storage
          // bridge may be attached to an idle shadow with ESP=0; never run
          // the registered factory there. The owner borrows this pointer,
          // retains it, and calls CreateInstance through its continuation.
          if (ppvGA) gs32(ppvGA, registered.pUnkGA);
          return 3; // COM_RESOLVED_REGISTERED_FACTORY
        }
        return _createFromClassFactory(registered.pUnkGA, pUnkOuterGA,
          riidWA - _regionMap.GUEST_BASE + ctx.exports.get_image_base(), ppvGA);
      }

      if (registeredOnly) return 4; // No process-local registered class.
      if (!(dwClsContext & 1)) {
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80040154; // No supported in-process execution context.
      }
      // Registry lookup: HKCR\CLSID\{guid}\InprocServer32
      const keyPath = `HKCR\\CLSID\\${clsid}\\InprocServer32`;
      const raw = _regReadRaw(keyPath);
      if (!raw) {
        // Key not found — check if we have a static CLSID→DLL mapping
        // (for pre-populated registry entries)
        if (ctx.log) ctx.log(`CoCreateInstance: CLSID ${clsid} not in registry`);
        // Write NULL to *ppv
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80040154; // REGDB_E_CLASSNOTREG
      }
      const entry = JSON.parse(raw);
      const dllPath = (entry.values && entry.values[''] && entry.values[''].data) || '';
      if (!dllPath) {
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80040154; // REGDB_E_CLASSNOTREG
      }

      // Check if this DLL is already loaded
      const exports = ctx.exports;
      if (!exports) {
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80004005; // E_FAIL
      }
      const dllCount = exports.get_dll_count();
      const dllTable = exports.get_dll_table();
      const imageBase = exports.get_image_base();
      const mem = new Uint8Array(ctx.getMemory());
      const dvx = new DataView(ctx.getMemory());
      // Search loaded DLLs for matching name
      const moduleName = path => path.replaceAll('/', '\\').split('\\').pop().toLowerCase().replace(/\.dll$/, '');
      const dllName = moduleName(dllPath);
      let dllIdx = -1;
      for (let i = 0; i < dllCount; i++) {
        const tblPtr = dllTable + i * 32;
        const loadAddr = dvx.getUint32(tblPtr, true);
        if (!loadAddr) continue;
        // The export-directory name is not the module's filename. Both
        // WMADMOD.DLL and WMVDMOD.DLL, for example, export DEFFILE.dll.
        // Prefer the path recorded by the loader; only legacy rows without
        // a path need the export-name fallback below.
        const pathGuest = dvx.getUint32(_regionMap.BASE.DLL_PATH_TABLE + i * 4, true);
        if (pathGuest) {
          if (moduleName(readStrA(g2w(pathGuest))) === dllName) {
            dllIdx = i;
            break;
          }
          continue;
        }
        const expRva = dvx.getUint32(tblPtr + 8, true);
        if (!expRva) continue;
        const expDirWa = g2w(loadAddr + expRva);
        const expNameRva = dvx.getUint32(expDirWa + 12, true);
        let name = '';
        for (let j = 0; j < 64; j++) {
          const ch = mem[g2w(loadAddr + expNameRva) + j];
          if (!ch) break;
          name += String.fromCharCode(ch);
        }
        if (moduleName(name) === dllName) {
          dllIdx = i;
          break;
        }
      }

      if (dllIdx < 0) {
        // DLL not loaded — signal async fetch needed
        _comPendingDll = dllPath;
        if (ctx.log) ctx.log(`CoCreateInstance: need to load ${dllPath}`);
        return 0x800401F0; // CO_E_DLLNOTFOUND (triggers yield)
      }

      // DLL is loaded — find DllGetClassObject export
      const dllGetClassObj = _resolveExport(dllIdx, 'DllGetClassObject');

      if (!dllGetClassObj) {
        if (ctx.log) ctx.log(`CoCreateInstance: DllGetClassObject not found in ${dllName}`);
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80040154;
      }

      if (resolveOnly) {
        if (ppvGA) gs32(ppvGA, dllGetClassObj);
        return 2; // COM_RESOLVED_INPROC
      }

      // Reentrant call: DllGetClassObject(rclsid, riid_factory, &pFactory)
      // IID_IClassFactory = {00000001-0000-0000-C000-000000000046}

      // Convert rclsidWA back to guest addr
      const rclsidGA = rclsidWA - _regionMap.GUEST_BASE + imageBase;
      const riidGA = riidWA - _regionMap.GUEST_BASE + imageBase;
      let pFactoryGA;

      // Push args: ret=0, rclsid, requested class-factory IID, &pFactory.
      if (ctx.log) ctx.log(`Calling DllGetClassObject at 0x${dllGetClassObj.toString(16)}`);
      const hr = _invokeComCallback(exports, dllGetClassObj, () => {
        // Allocation and temporary guest writes belong to the acquired child.
        const iidFactoryGA = exports.guest_alloc(32);
        if (!iidFactoryGA) throw new Error('JS COM factory allocation failed');
        pFactoryGA = iidFactoryGA + 16;
        const iidWa = g2w(iidFactoryGA);
        dvx.setUint32(iidWa, 1, true);
        dvx.setUint16(iidWa + 4, 0, true);
        dvx.setUint16(iidWa + 6, 0, true);
        mem.set([0xC0, 0, 0, 0, 0, 0, 0, 0x46], iidWa + 8);
        dvx.setUint32(g2w(pFactoryGA), 0, true);
        return [rclsidGA, classFactoryOnly ? riidGA : iidFactoryGA, pFactoryGA];
      }).eax;

      if (hr !== 0) {
        if (ctx.log) ctx.log(`DllGetClassObject failed: 0x${(hr>>>0).toString(16)}`);
        if (ppvGA) gs32(ppvGA, 0);
        return hr;
      }

      const pFactory = dvx.getUint32(g2w(pFactoryGA), true);
      if (!pFactory) {
        if (ppvGA) gs32(ppvGA, 0);
        return 0x80004005;
      }
      if (ctx.log) ctx.log(`IClassFactory at 0x${pFactory.toString(16)}`);

      if (classFactoryOnly) {
        if (ppvGA) gs32(ppvGA, pFactory);
        return 0; // S_OK
      }

      return _createFromClassFactory(pFactory, pUnkOuterGA, riidGA, ppvGA);
    },

    // (destWA, capacity): write the pending server's path into the calling
    // instance's own buffer. One shared scratch string served every thread, and
    // another thread's activation could overwrite it before this one's host
    // read it back; scratch remains only for a caller that passes no buffer.
    com_get_pending_dll: (destWA, capacity) => {
      if (!_comPendingDll) return 0;
      destWA >>>= 0;
      if (!destWA || !(capacity > 0)) return _writeStringToScratch(_comPendingDll);
      const mem = new Uint8Array(ctx.getMemory());
      const n = Math.min(_comPendingDll.length, (capacity | 0) - 1);
      for (let i = 0; i < n; i++) mem[destWA + i] = _comPendingDll.charCodeAt(i) & 0xFF;
      mem[destWA + n] = 0;
      return destWA;
    },

    // ---- Registry ----
    reg_open_key: (hKey, subKeyWA, isWide) => {
      const subKey = readStr(subKeyWA, isWide);
      const path = _regKeyPath(hKey, subKey);
      // Check if key exists in storage
      const found = path !== null && _regPathExists(path);
      if (_traceReg()) console.log(`[reg] open  ${path} -> ${found ? 'found' : 'not found'}`);
      // Extended opens retain an independent handle for an allocated key.
      // RegOpenKeyA/W wrap this import to preserve their legacy handle identity.
      if (found) return subKey || !ROOT_NAMES[hKey >>> 0] ? _allocRegHandle(path) : (hKey >>> 0);
      // Key doesn't exist — return 0 (failure)
      return 0;
    },

    reg_create_key: (hKey, subKeyWA, phkResultGA, isWide, dispositionGA) => {
      const subKey = readStr(subKeyWA, isWide);
      const path = _regKeyPath(hKey, subKey);
      if (path === null) return 6; // ERROR_INVALID_HANDLE
      // Create key if it doesn't exist
      const created = !_regRawPathExists(path);
      if (created) _regPut(path, { values: {} });
      const h = _allocRegHandle(path);
      if (phkResultGA) gs32(phkResultGA, h);
      if (dispositionGA) gs32(dispositionGA, created ? 1 : 2);
      if (_traceReg()) console.log(`[reg] create ${path} (${created ? 'new' : 'existing'})`);
      return 0; // ERROR_SUCCESS
    },

    reg_query_value: (hKey, nameWA, typeGA, dataGA, cbDataGA, isWide) => {
      const path = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      if (!path) {
        if (_traceReg()) console.log(`[reg] query  <invalid handle 0x${(hKey>>>0).toString(16)}>`);
        return 6; // ERROR_INVALID_HANDLE
      }
      const name = nameWA ? readStr(nameWA, isWide) : '';
      const entry = _regGet(path);
      let val = entry.values[_regValueName(entry, name)];
      // The live half of PerfStats. Only counters the seed already declares are
      // answered, so a client still cannot read one this machine never offered.
      if (val && path.toUpperCase() === 'HKDD\\PERFSTATS\\STATDATA') {
        const live = _perfStatsLive(name);
        if (live !== null) val = { type: 4, data: live >>> 0 };
      }
      if (_traceReg()) console.log(`[reg] query  ${path}\\${name} -> ${val ? JSON.stringify(val.data) : 'not found'}`);
      if (!val) return 2; // ERROR_FILE_NOT_FOUND

      // Output pointers may live in HEAP_SHARED rather than linear memory.
      // These guest accesses are synchronous and retain no pointer or span.
      const e = ctx.exports;
      const readCell = ga => e && e.guest_read32 ? e.guest_read32(ga) >>> 0 : gl32(ga);
      const writeCell = (ga, value) => e && e.guest_write32 ? e.guest_write32(ga, value) : gs32(ga, value);
      const writeString = (ga, str, wide) => {
        if (e && e.guest_write8) {
          const width = wide ? 2 : 1;
          for (let i = 0; i <= str.length; i++) {
            const ch = i < str.length ? str.charCodeAt(i) : 0;
            e.guest_write8(ga + i * width, ch & 0xff);
            if (wide) e.guest_write8(ga + i * width + 1, ch >>> 8);
          }
        } else writeStr(ga, str, str.length + 1, wide);
      };

      // Write type if requested
      if (typeGA) writeCell(typeGA, val.type || 1); // REG_SZ default

      // REG_BINARY carries an opaque byte array, not a string: its length is
      // the byte count with no terminator, and it must never be widened for a
      // W-form caller. DirectX stamps its InstalledVersion this way.
      const binBytes = (val.type === 3 && Array.isArray(val.data)) ? val.data : null;

      if (!dataGA && cbDataGA) {
        if (binBytes) {
          writeCell(cbDataGA, binBytes.length);
        } else if (val.type === 4) {
          writeCell(cbDataGA, 4);
        } else {
          const str = val.data || '';
          writeCell(cbDataGA, isWide ? (str.length + 1) * 2 : str.length + 1);
        }
      }

      // Write data if buffer provided
      if (dataGA && cbDataGA) {
        const maxLen = readCell(cbDataGA);
        if (binBytes) { // REG_BINARY
          if (maxLen >= binBytes.length) {
            const mem = new Uint8Array(ctx.getMemory());
            mem.set(binBytes, g2w(dataGA));
          } else {
            writeCell(cbDataGA, binBytes.length);
            return 234; // ERROR_MORE_DATA
          }
          writeCell(cbDataGA, binBytes.length);
        } else if (val.type === 4) { // REG_DWORD
          if (maxLen >= 4) {
            gs32(dataGA, val.data | 0);
            writeCell(cbDataGA, 4);
          } else {
            writeCell(cbDataGA, 4);
            return 234; // ERROR_MORE_DATA
          }
        } else { // REG_SZ or REG_EXPAND_SZ
          const str = val.data || '';
          if (isWide) {
            const needed = (str.length + 1) * 2;
            if (maxLen >= needed) {
              writeString(dataGA, str, true);
              writeCell(cbDataGA, needed);
            } else {
              writeCell(cbDataGA, needed);
              return 234; // ERROR_MORE_DATA
            }
          } else {
            const needed = str.length + 1;
            if (maxLen >= needed) {
              writeString(dataGA, str, false);
              writeCell(cbDataGA, needed);
            } else {
              writeCell(cbDataGA, needed);
              return 234; // ERROR_MORE_DATA
            }
          }
        }
      }
      return 0; // ERROR_SUCCESS
    },

    reg_set_value: (hKey, nameWA, type, dataGA, cbData, isWide) => {
      const handlePath = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      const path = handlePath && _regValueWritePath(handlePath);
      if (!path) {
        if (_traceReg()) console.log(`[reg] set    <invalid handle 0x${(hKey>>>0).toString(16)}>`);
        return 6; // ERROR_INVALID_HANDLE
      }
      const rawName = nameWA ? readStr(nameWA, isWide) : '';
      const entry = _regRawGet(path);
      const name = _regValueName(entry, rawName);

      if (type === 4) { // REG_DWORD
        entry.values[name] = { type: 4, data: gl32(dataGA) };
      } else if (type === 3) { // REG_BINARY — opaque bytes, keep them verbatim
        const mem = new Uint8Array(ctx.getMemory());
        const base = g2w(dataGA);
        const n = Math.max(0, cbData | 0);
        entry.values[name] = { type: 3, data: Array.from(mem.subarray(base, base + n)) };
      } else { // REG_SZ, REG_EXPAND_SZ, etc.
        const dataWA = g2w(dataGA);
        const str = isWide ? readStrW(dataWA, cbData / 2) : readStrA(dataWA, cbData);
        entry.values[name] = { type: type || 1, data: str };
      }
      _regPut(path, entry);
      if (typeof ctx.onRegistryValueChanged === 'function') {
        ctx.onRegistryValueChanged({
          path,
          name,
          type: entry.values[name].type,
          data: entry.values[name].data,
        });
      }
      if (_traceReg()) console.log(`[reg] set    ${path}\\${name} (type=${type}) = ${JSON.stringify(entry.values[name].data)}`);
      return 0; // ERROR_SUCCESS
    },

    reg_enum_key: (hKey, dwIndex, lpNameWA, cchName, isWide) => {
      const path = _regHandles[hKey >>> 0];
      const rootName = ROOT_NAMES[hKey >>> 0];
      const keyPath = path || rootName;
      if (!keyPath) return 6; // ERROR_INVALID_HANDLE

      const sorted = _regChildren(keyPath);
      if (dwIndex >= sorted.length) {
        if (_traceReg()) console.log(`[reg] enum   ${keyPath}[${dwIndex}] -> no more`);
        return 259; // ERROR_NO_MORE_ITEMS
      }
      const name = sorted[dwIndex];
      if (cchName <= name.length) return 234; // ERROR_MORE_DATA; no partial name
      if (isWide) {
        writeStrW(lpNameWA, name, Math.min(name.length + 1, cchName));
      } else {
        writeStrA(lpNameWA, name, Math.min(name.length + 1, cchName));
      }
      if (_traceReg()) console.log(`[reg] enum   ${keyPath}[${dwIndex}] -> ${name}`);
      return 0; // ERROR_SUCCESS
    },

    reg_enum_value: (hKey, dwIndex, nameGA, nameLenGA, typeGA, dataGA, dataLenGA, isWide) => {
      const path = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      if (!path) return 6; // ERROR_INVALID_HANDLE
      const entry = _regGet(path);
      const names = Object.keys(entry.values || {}).sort((a, b) => a.localeCompare(b));
      if (dwIndex >= names.length) {
        if (_traceReg()) console.log(`[reg] enumval ${path}[${dwIndex}] -> no more`);
        return 259; // ERROR_NO_MORE_ITEMS
      }

      const name = names[dwIndex];
      const val = entry.values[name];
      // These pointers can belong to HEAP_SHARED: use guest translation rather
      // than treating a sparse guest address as a linear-memory offset.
      const e = ctx.exports;
      const readCell = ga => e && e.guest_read32 ? e.guest_read32(ga) >>> 0 : gl32(ga);
      const writeCell = (ga, value) => e && e.guest_write32 ? e.guest_write32(ga, value) : gs32(ga, value);
      const nameCapacity = nameLenGA ? readCell(nameLenGA) : 0;
      if (nameLenGA) writeCell(nameLenGA, name.length);
      if (nameGA) {
        if (nameCapacity <= name.length) return 234; // ERROR_MORE_DATA
        if (e && e.guest_write8) {
          const width = isWide ? 2 : 1;
          for (let i = 0; i <= name.length; i++) {
            const ch = i < name.length ? name.charCodeAt(i) : 0;
            e.guest_write8(nameGA + i * width, ch & 0xff);
            if (isWide) e.guest_write8(nameGA + i * width + 1, ch >>> 8);
          }
        } else writeStr(nameGA, name, nameCapacity, isWide);
      }
      if (typeGA) writeCell(typeGA, val.type || 1);

      const isDword = val.type === 4;
      const str = String(val.data || '');
      const needed = isDword ? 4 : (isWide ? (str.length + 1) * 2 : str.length + 1);
      const dataCapacity = dataLenGA ? readCell(dataLenGA) : 0;
      if (dataLenGA) writeCell(dataLenGA, needed);
      if (dataGA) {
        if (dataCapacity < needed) return 234;
        if (isDword) gs32(dataGA, val.data | 0);
        else writeStr(dataGA, str, isWide ? str.length + 1 : needed, isWide);
      }
      if (_traceReg()) console.log(`[reg] enumval ${path}[${dwIndex}] -> ${name || '(Default)'}`);
      return 0;
    },

    reg_query_info: (hKey, subCountGA, maxSubKeyGA, valueCountGA, maxValueNameGA, maxValueDataGA, isWide) => {
      const path = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      if (!path) return 6; // ERROR_INVALID_HANDLE
      const subkeys = _regChildren(path);
      const values = Object.entries((_regGet(path).values || {}));
      const maxSubKey = subkeys.reduce((max, name) => Math.max(max, name.length), 0);
      const maxValueName = values.reduce((max, pair) => Math.max(max, pair[0].length), 0);
      const maxValueData = values.reduce((max, pair) => {
        const val = pair[1];
        const size = val.type === 4 ? 4 : (String(val.data || '').length + 1) * (isWide ? 2 : 1);
        return Math.max(max, size);
      }, 0);
      // HEAP_SHARED outputs require the synchronous guest-memory authority.
      const e = ctx.exports;
      const writeCell = (ga, value) => e && e.guest_write32 ? e.guest_write32(ga, value) : gs32(ga, value);
      if (subCountGA) writeCell(subCountGA, subkeys.length);
      if (maxSubKeyGA) writeCell(maxSubKeyGA, maxSubKey);
      if (valueCountGA) writeCell(valueCountGA, values.length);
      if (maxValueNameGA) writeCell(maxValueNameGA, maxValueName);
      if (maxValueDataGA) writeCell(maxValueDataGA, maxValueData);
      if (_traceReg()) console.log(`[reg] info   ${path} -> subkeys=${subkeys.length} values=${values.length}`);
      return 0;
    },

    reg_delete_key: (hKey, subKeyWA, mode) => {
      const parent = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      if (!parent) return 6; // ERROR_INVALID_HANDLE
      // Bit 0 selects UTF-16. SHDeleteKey adds bit 1: a NULL/empty
      // subkey clears the open key's contents without deleting that key.
      const sub = subKeyWA ? readStr(subKeyWA, mode & 1) : '';
      const path = _regPhysicalPath(sub ? parent + '\\' + sub : parent);
      const keepKey = !!(mode & 2) && !sub;
      if (keepKey && !_regPathExists(path)) return 2;
      const prefix = ('reg:' + path).toLowerCase();
      let deleted = 0;
      for (const k of [..._store.keys()]) {
        const lower = ('reg:' + _regPhysicalPath(k.slice(4))).toLowerCase();
        if ((!keepKey && lower === prefix) || lower.startsWith(prefix + '\\')) {
          _store.remove(k);
          deleted++;
        }
      }
      if (keepKey) {
        _regPut(path, { ..._regGet(path), values: {} });
        deleted++;
      }
      if (_traceReg()) console.log(`[reg] delete ${path} -> ${deleted ? 'ok' : 'not found'}`);
      return deleted ? 0 : 2; // ERROR_FILE_NOT_FOUND
    },

    reg_delete_value: (hKey, nameWA, isWide) => {
      const handlePath = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      const path = handlePath && _regValueWritePath(handlePath);
      if (!path) return 6; // ERROR_INVALID_HANDLE
      const entry = _regRawGet(path);
      const name = _regValueName(entry, nameWA ? readStr(nameWA, isWide) : '');
      if (!entry || !entry.values || entry.values[name] === undefined) {
        if (_traceReg()) console.log(`[reg] delval ${path}\\${name} -> not found`);
        return 2; // ERROR_FILE_NOT_FOUND
      }
      delete entry.values[name];
      _regPut(path, entry);
      if (_traceReg()) console.log(`[reg] delval ${path}\\${name} -> ok`);
      return 0;
    },

    // RegFlushKey forces a key's pending changes out to backing storage and
    // does not return until they are there. _regPut already writes through to
    // localStorage on every set, so there is nothing buffered to push -- the
    // observable behaviour that is left is the handle check, and that is what
    // callers act on. Diablo flushes its Multi Player key before starting a
    // game and treats a failure as a reason to stop.
    reg_flush_key: (hKey) => {
      const path = _regHandles[hKey >>> 0] || ROOT_NAMES[hKey >>> 0];
      if (!path) {
        if (_traceReg()) console.log(`[reg] flush  <invalid handle 0x${(hKey>>>0).toString(16)}>`);
        return 6; // ERROR_INVALID_HANDLE
      }
      if (_traceReg()) console.log(`[reg] flush  ${path} -> ok (write-through, nothing buffered)`);
      return 0; // ERROR_SUCCESS
    },

    reg_close_key: (hKey) => {
      const path = _regHandles[hKey >>> 0];
      if (!path && !ROOT_NAMES[hKey >>> 0]) return 6; // ERROR_INVALID_HANDLE
      delete _regHandles[hKey >>> 0];
      if (_traceReg()) console.log(`[reg] close  ${path || '<unknown>'}`);
      return 0;
    },

    // ---- INI Files ----
    // Profile handlers call this before touching guest output or completing
    // their stdcall frame. A synchronous import cannot return a Promise: use
    // the same per-thread pending read and IO_WAIT retry as ReadFile instead.
    ini_prepare_read: (fileNameWA, isWide, threadId = 1, guestStrings = false) => {
      const vfs = ctx.vfs;
      if (!vfs) return 0;
      const fileName = (guestStrings === 6 ? iniReadGuestStructString : (guestStrings === 4 || guestStrings === 5) ? iniReadGuestIntegerString : guestStrings ? iniReadGuestString : readStr)(fileNameWA, isWide);
      const io = vfs.getIoState(threadId);
      let operation = io._iniRead;
      const retire = () => {
        if (io.pendingRead === operation?.pending) io.pendingRead = null;
        if (io._iniRead === operation) io._iniRead = null;
      };
      if (operation && (operation.fileName !== fileName || operation.isWide !== isWide ||
          vfs.files.get(operation.path) !== operation.entry ||
          operation.entry._provider !== operation.provider)) {
        retire();
        operation = null;
      }
      try {
        _iniResolve(vfs, fileName);
        retire();
        return 0;
      } catch (error) {
        if (error?.name !== 'VfsPendingError' || !error.vfsPending) throw error;
        const { path, length } = error.vfsPending;
        const entry = vfs.files.get(path);
        if (!entry?._provider) throw error;
        if (operation && (operation.entry !== entry || operation.provider !== entry._provider)) {
          retire();
          operation = null;
        }
        if (operation?.error) {
          const failure = operation.error;
          retire();
          throw failure; // A failed fetch is not a missing key/default value.
        }
        if (!operation) {
          operation = { fileName, isWide, path, entry, provider: entry._provider, error: null };
          const own = operation;
          own.pending = { ioState: io, path, offset: 0, length, provider: {
            gameData: !!own.provider.gameData,
            fill: () => {
              if (io.active === false || io._iniRead !== own)
                return Promise.reject(new Error('Profile read was retired'));
              own.error = null; // The loading UI may explicitly retry a fill.
              let flight = _iniMaterializing.get(entry);
              if (!flight) {
                flight = vfs.materializeEntry(entry);
                _iniMaterializing.set(entry, flight);
                const clear = () => {
                  if (_iniMaterializing.get(entry) === flight) _iniMaterializing.delete(entry);
                };
                flight.then(clear, clear);
              }
              return flight.catch(failure => { own.error = failure; throw failure; });
            },
          } };
          io._iniRead = own;
        }
        io.pendingRead = operation.pending;
        return 1;
      }
    },

    ini_get_string: (appNameWA, keyNameWA, defaultWA, bufGA, bufSize, fileNameWA, isWide, guestStrings = false) => {
      const read = guestStrings === 7 ? iniReadGuestIntegerString : guestStrings === 6 ? iniReadGuestStructString : guestStrings ? iniReadGuestString : readStr;
      // Struct staging is the existing private, contiguous heap allocation.
      const write = guestStrings && guestStrings !== 6 ? iniWriteGuestString : writeStr;
      // Default-profile mode keeps the existing host-owned filename constant,
      // including its current wide decoding. Only caller strings are guest addresses.
      const fileName = guestStrings === 7 ? readStr(fileNameWA, isWide) : read(fileNameWA, isWide);
      const ini = _iniResolve(ctx.vfs, fileName);
      if (ctx.trace && ctx.trace.has('ini')) {
        const app = appNameWA ? read(appNameWA, isWide) : '<ALL>';
        const key = keyNameWA ? read(keyNameWA, isWide) : '<ALL>';
        const sectionName = _iniFindName(ini.sections, app);
        const sec = sectionName ? ini.sections[sectionName] : null;
        const actualKey = keyNameWA && sec ? _iniFindName(sec, key) : null;
        const val = actualKey ? sec[actualKey] : '(default)';
        console.log(`[ini] GetString("${fileName}", [${app}], ${key}) → "${val}"`);
      }

      // If appName is 0/NULL, enumerate section names
      if (!appNameWA) {
        const names = Object.keys(ini.sections);
        const result = names.join('\0') + '\0';
        return write(bufGA, result, bufSize, isWide);
      }

      const appName = read(appNameWA, isWide);
      const sectionName = _iniFindName(ini.sections, appName);
      const section = sectionName ? ini.sections[sectionName] : null;

      // If keyName is 0/NULL, enumerate keys in section
      if (!keyNameWA) {
        const keys = section ? Object.keys(section) : [];
        const result = keys.join('\0') + '\0';
        return write(bufGA, result, bufSize, isWide);
      }

      const keyName = read(keyNameWA, isWide);
      const actualKey = section ? _iniFindName(section, keyName) : null;
      const value = actualKey ? section[actualKey] : null;

      if (value !== null) {
        return write(bufGA, _iniUnquote(value), bufSize, isWide);
      }
      // Return default
      const def = defaultWA ? read(defaultWA, isWide) : '';
      return write(bufGA, def, bufSize, isWide);
    },

    // GetPrivateProfileSection returns the section as a double-NUL-terminated
    // sequence of key=value strings. Preserve the source spelling and order;
    // lookups themselves remain case-insensitive through _iniFindName.
    ini_get_section: (appNameWA, bufGA, bufSize, fileNameWA, isWide, guestStrings = false) => {
      const read = guestStrings ? iniReadGuestIntegerString : readStr;
      const fileName = read(fileNameWA, isWide);
      const appName = guestStrings && !appNameWA ? readStr(0, isWide) : read(appNameWA, isWide);
      const ini = _iniResolve(ctx.vfs, fileName);
      const sectionName = _iniFindName(ini.sections, appName);
      const section = sectionName ? ini.sections[sectionName] : null;
      const entries = section
        ? Object.entries(section).map(([key, value]) => `${key}=${value}`)
        : [];
      if (ctx.trace && ctx.trace.has('ini')) {
        console.log(`[ini] GetSection("${fileName}", [${appName}]) → ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`);
      }
      return (guestStrings ? iniWriteGuestSection : writeMultiStr)(bufGA, entries, bufSize, isWide);
    },

    ini_get_int: (appNameWA, keyNameWA, nDefault, fileNameWA, isWide, guestStrings = false) => {
      const read = guestStrings ? iniReadGuestIntegerString : readStr;
      // Default-profile kind 8 retains the existing host filename constant;
      // only the two caller strings use guest byte authority.
      const fileName = guestStrings === 8 ? readStr(fileNameWA, isWide) : read(fileNameWA, isWide);
      // The old integer boundary passed literal zero for NULL app/key, unlike
      // the filename's translated sink. Preserve that distinction.
      const appName = guestStrings && !appNameWA ? readStr(0, isWide) : read(appNameWA, isWide);
      const keyName = guestStrings && !keyNameWA ? readStr(0, isWide) : read(keyNameWA, isWide);
      const ini = _iniResolve(ctx.vfs, fileName);
      const sectionName = _iniFindName(ini.sections, appName);
      const section = sectionName ? ini.sections[sectionName] : null;
      const actualKey = section ? _iniFindName(section, keyName) : null;
      if (ctx.trace && ctx.trace.has('ini')) {
        const val = actualKey ? section[actualKey] : '(default)';
        console.log(`[ini] GetInt("${fileName}", [${appName}], ${keyName}, default=${nDefault}) -> ${val}`);
      }
      if (actualKey) {
        const v = parseInt(_iniUnquote(section[actualKey]), 10);
        return isNaN(v) ? nDefault : v;
      }
      return nDefault;
    },

    // Keep readiness and consumption in one host invocation. Another guest
    // thread can replace the namespace between two RPCs, even after a prior
    // preflight succeeded. The result cell is written only on completion;
    // every i32 (including -1 and 997) remains a valid profile integer.
    ini_read_result: (kind, appWA, keyWA, defaultValue, bufGA, bufSize,
        fileWA, isWide, resultWA, threadId) => {
      const guestStrings = kind === 3;
      if (imports.ini_prepare_read(fileWA, isWide, threadId, kind === 4 || kind === 5 || kind === 6 ? kind : guestStrings)) return 997;
      let result;
      if (kind === 7) result = imports.ini_get_string(appWA, keyWA, defaultValue, bufGA, bufSize, fileWA, isWide, 7);
      else if (kind === 0 || guestStrings) result = imports.ini_get_string(appWA, keyWA, defaultValue, bufGA, bufSize, fileWA, isWide, guestStrings);
      else if (kind === 6) result = imports.ini_get_string(appWA, keyWA, defaultValue, bufGA, bufSize, fileWA, isWide, 6);
      else if (kind === 1) result = imports.ini_get_int(appWA, keyWA, defaultValue, fileWA, isWide);
      else if (kind === 4) result = imports.ini_get_int(appWA, keyWA, defaultValue, fileWA, isWide, true);
      else if (kind === 8) result = imports.ini_get_int(appWA, keyWA, defaultValue, fileWA, isWide, 8);
      else if (kind === 5) result = imports.ini_get_section(appWA, bufGA, bufSize, fileWA, isWide, true);
      else if (kind === 2) result = imports.ini_get_section(appWA, bufGA, bufSize, fileWA, isWide);
      else throw new Error(`Unknown profile read kind ${kind}`);
      new DataView(ctx.getMemory()).setInt32(resultWA, result, true);
      return 0;
    },

    // Return a Win32 error code; the WAT handler owns BOOL and LastError.
    ini_write_section: (appNameWA, stringsWA, fileNameWA, isWide) => {
      if (!appNameWA && !stringsWA && !fileNameWA) return 0;
      if (!appNameWA || !fileNameWA) return 87;
      const appName = readStr(appNameWA, isWide, 65535);
      const fileName = readStr(fileNameWA, isWide, 32767);
      if (!appName || !fileName || !ctx.vfs) return 87;
      const entries = [];
      if (stringsWA) {
        const memory = new Uint8Array(ctx.getMemory());
        const stride = isWide ? 2 : 1;
        const end = Math.min(memory.length, stringsWA + 65535);
        let pos = stringsWA;
        let line = '';
        let terminated = false;
        while (pos + stride <= end) {
          const ch = memory[pos] | (isWide ? memory[pos + 1] << 8 : 0);
          pos += stride;
          if (ch) line += String.fromCharCode(ch);
          else if (!line) { terminated = true; break; }
          else { entries.push(line); line = ''; }
        }
        if (!terminated) return 87;
      }
      return _iniWriteSection(ctx.vfs, fileName, appName, stringsWA ? entries : null);
    },

    ini_write_string: (appNameWA, keyNameWA, valueWA, fileNameWA, isWide) => {
      // Struct writers supply their exact allocated hex-text capacity in the
      // high bits. Names retain the established 260-TCHAR bound; other setter
      // modes retain their existing value bound and authority.
      const structWriter = !!(isWide & 8);
      const structChars = structWriter ? isWide >>> 4 : 0;
      // Default setters keep the host-owned filename in modes 4/5. Preserve
      // the old eager translations (including NULL app and invalid sinks),
      // but never linearize a shared capability. Caller bytes keep authority.
      const defaultWriter = !!(isWide & 4);
      if (defaultWriter) {
        const translate = address => {
          const shared = (address >>> 0) >= 0x80000000 && (address >>> 0) < 0x81000000;
          if (!shared) ctx.exports.guest_to_wasm(address);
        };
        translate(appNameWA);
        if (keyNameWA) translate(keyNameWA);
        if (valueWA) translate(valueWA);
      }
      // Private modes 2/3 and their conditional reads remain unchanged.
      const read = defaultWriter
        ? (address, wide) => address ? iniReadGuestIntegerString(address, wide)
          : readStr(ctx.exports.guest_to_wasm(0), wide)
        : isWide & 2 ? iniReadGuestString : readStr;
      // All three NULL is the documented cache flush, not a write: it returns
      // zero and leaves the disk alone. Every Delphi TIniFile.UpdateFile (Game
      // Maker's ini_close) ends with it; creating an empty file here made An
      // Untitled Story call its own missing records corrupt.
      if (!structWriter && !appNameWA && !keyNameWA && !valueWA) return 0;
      isWide &= 1;
      const fileName = defaultWriter ? readStr(fileNameWA, isWide) : read(fileNameWA, isWide);
      const appName = read(appNameWA, isWide);
      const ini = _iniResolve(ctx.vfs, fileName);
      const existingSection = _iniFindName(ini.sections, appName);
      const sectionName = existingSection || appName;

      if (!keyNameWA) {
        // Delete entire section
        if (existingSection) delete ini.sections[existingSection];
      } else {
        const keyName = read(keyNameWA, isWide);
        if (!ini.sections[sectionName]) ini.sections[sectionName] = {};
        const existingKey = _iniFindName(ini.sections[sectionName], keyName);
        const actualKey = existingKey || keyName;
        if (!valueWA) {
          // Delete key
          if (existingKey) delete ini.sections[sectionName][existingKey];
        } else {
          ini.sections[sectionName][actualKey] = structChars
            ? iniReadGuestString(valueWA, isWide, structChars) : read(valueWA, isWide);
        }
      }
      if (ctx.vfs) {
        const entries = keyNameWA ? Object.entries(ini.sections[sectionName]).map(([key, value]) => `${key}=${value}`) : null;
        const error = _iniWriteSection(ctx.vfs, fileName, appName, entries);
        return structWriter ? error : error === 0 ? 1 : 0;
      }
      _iniPut(fileName, ini);
      return structWriter ? 0 : 1;
    },
  };
  // One pending server name serves every guest thread, and a Worker thread
  // asks for it with an RPC that follows the com_create_instance that set it;
  // another thread's activation in between replaces it. The broker
  // (lib/guest-rpc.js) saves each slot's name after its com_create_instance and
  // swaps it back in around that slot's com_get_pending_dll, as it does for
  // input events. Non-enumerable, so it is never mistaken for an import.
  Object.defineProperty(imports, 'comPendingScope', {
    enumerable: false,
    value: { save: () => _comPendingDll, restore: (name) => { _comPendingDll = name; } },
  });
  // Broker-facing (lib/guest-rpc.js), not an import: publish the store write
  // generation into a shared word. Declined under registry tracing, so every
  // open still reaches the [reg] log.
  Object.defineProperty(imports, 'registryAttachShared', {
    enumerable: false,
    value: (i32, word) => _attachStoreWriteWord(i32, word, _traceReg()),
  });
  return imports;
}

// Override or add a registry value. Used by test/run.js to set per-SCR
// DefaultScene before WASM init (Plus!98 theme SCRs all share the same
// HKCU\...\Plus\DefaultScene key, so we pick the right scene per exe).
function setRegValue(keyPath, valueName, type, data) {
  keyPath = _regValueWritePath(keyPath);
  _ensureRegKey(keyPath);
  const cur = _regRawGet(keyPath) || { values: {} };
  cur.values[valueName] = { type, data };
  _regPut(keyPath, cur);
}

// Override or add one INI value before an application starts. Browser app
// manifests use this for installed-state defaults that shipped outside the
// executable (for example Pyramid's win.ini launch counter).
function setIniValue(fileName, sectionName, keyName, value) {
  const ini = _iniGet(fileName);
  if (!ini.sections[sectionName]) ini.sections[sectionName] = {};
  if (value === null || value === undefined) {
    delete ini.sections[sectionName][keyName];
  } else {
    ini.sections[sectionName][keyName] = String(value);
  }
  _iniPut(fileName, ini);
}

// Snapshot / restore the whole backing store. In the browser the store is
// localStorage and survives a reload, so an app's *second* launch reads back
// whatever its first launch wrote; in Node the store is a per-process Map and
// every run is a first run. That asymmetry hides a whole class of bug — the
// ones that only appear once persisted settings exist — from every headless
// test. These two let a CLI run save its state and a later run start from it.
function exportStore() {
  const out = {};
  for (const key of _store.keys()) {
    if (!/^(reg:|ini:)/.test(key) || _isDeviceKey(key)) continue;
    out[key] = _store.get(key);
  }
  return out;
}

// Load a snapshot produced by exportStore(). Existing entries with the same
// key are replaced; anything else in the store is left alone, so a snapshot
// can be layered on top of the defaults an app manifest seeds.
function importStore(snapshot) {
  if (!snapshot) return 0;
  let n = 0;
  for (const key of Object.keys(snapshot)) {
    if (!/^(reg:|ini:)/.test(key) || _isDeviceKey(key)) continue;
    const value = snapshot[key];
    if (value === null || value === undefined) continue;
    const target = key.startsWith('reg:') ? _regWriteKey(_regPhysicalPath(key.slice(4))) : key;
    _store.set(target, String(value));
    n++;
  }
  return n;
}

// Reset the registry and INI store to what a fresh machine has: every reg:/ini:
// key is dropped and the stock Win98 defaults are seeded again.
//
// importStore layers a snapshot on top of what is already there, which is the
// right default; restoring a save bundle in "replace" mode is the case where
// that is wrong — a key the bundle does not carry has to be gone afterwards,
// not left showing through from the state being replaced. Re-seeding is part of
// the same story: the defaults are machine facts (Shell Folders, the DirectX
// version, the PerfStats catalogue), not saved state, and an app that came back
// to a registry without them would fail in ways no save bundle caused.
function clearStore() {
  let n = 0;
  for (const key of [..._store.keys()]) {
    if (!/^(reg:|ini:)/.test(key)) continue;
    _store.remove(key);
    n++;
  }
  _initDefaultRegistry();
  return n;
}

// Per-app DirectX policy (lib/apps.js `directx`, CLI --directx=). The default
// seeds DIRECTX_REG_KEY as a machine fact; 'absent' removes the key and any
// subkey, for a launch that must find no DirectX installed. Run it before the
// app's startupRegistry, which can still supply values on top.
function applyDirectXPolicy(policy) {
  if (policy === undefined || policy === null || policy === 'default') return 0;
  if (policy !== 'absent') throw new Error(`unknown directx policy: ${policy}`);
  const want = _regPhysicalPath(DIRECTX_REG_KEY).toLowerCase();
  let n = 0;
  for (const key of [..._store.keys()]) {
    if (!key.startsWith('reg:')) continue;
    const path = _regPhysicalPath(key.slice(4)).toLowerCase();
    if (path !== want && !path.startsWith(want + '\\')) continue;
    _store.remove(key);
    n++;
  }
  return n;
}

// Snapshot part `storage` (docs/snapshot.md): every store key (registry,
// INI, the Config Manager tree), the open registry handles with their
// counter, and the process's COM class registrations. Restore replaces the
// store exactly: a key the snapshot does not hold is gone afterwards.
function registerSnapshot(registry, ctx) {
  const codec = typeof require === 'function' ? require('./snapshot/codec') : globalThis.SnapshotCodec;
  const pick = () => {
    const store = {};
    for (const key of _store.keys()) store[key] = _store.get(key);
    return { store, nextRegHandle: _nextRegHandle, regHandles: _regHandles,
      com: ctx.sharedCom || null, ...(ctx.snapshotBrowserClock?{generation:_storeGeneration}:{}) };
  };
  registry.register({
    id: 'storage', version: 1, owner: 'lib/storage.js',
    claims: ['_store', '_nextRegHandle', '_regHandles', 'sharedCom'],
    save: () => codec.encode(pick()),
    restore: ({ json, blobs }) => {
      const v = codec.decode(json, blobs);
      for (const key of [..._store.keys()]) _store.remove(key);
      for (const key of Object.keys(v.store)) _store.set(key, v.store[key]);
      if(ctx.snapshotBrowserClock) {
        if(!Number.isInteger(v.generation)||!v.generation)throw Error('snapshot browser registry generation missing');
        _storeGeneration=v.generation;_publishStoreGeneration();
      }
      _nextRegHandle = v.nextRegHandle;
      codec.assignInPlace(_regHandles, v.regHandles);
      if (v.com) {
        if (!ctx.sharedCom) ctx.sharedCom = { classes: new Map(), cookies: new Map(), nextCookie: 0 };
        codec.assignInPlace(ctx.sharedCom, v.com);
      }
    },
    digest: () => codec.digest(pick()),
  });
}

// Export for both Node.js and browser
if (typeof module !== 'undefined') {
  module.exports = { createStorageImports, setRegValue, setIniValue, exportStore, importStore, clearStore,
    applyDirectXPolicy, registerSnapshot, DIRECTX_REG_KEY };
}
if (typeof window !== 'undefined') {
  window.StorageImports = { createStorageImports, setRegValue, setIniValue, exportStore, importStore, clearStore,
    applyDirectXPolicy, registerSnapshot };
}
