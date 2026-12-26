# SimCity MMSYSTEM resolution and device-ID adapter, 2026-12-26

The coupled Win16 MMSYSTEM resolver and real ordinal703 adapter now pass authored NE tests in both required modules and the serial normal locked FULL build. Windows 98 emulator compatibility is the purpose; this work does not capture real-user input or perform security research.

Evidence: `scratch/runs/P2-P1-simcity-mm-qualification-continuation-20261226/`. The previous worker's ignored patches and unqualified result remain preserved in `P2-P1-simcity-mm-ordinal-fix-20261226`; this continuation corrected and executed the implementation's tests. ROOT explicitly released SOURCE+BUILD at06:46:31 after the actual P1 construction scope closed. No original/native/browser grant has been given to this continuation.

The [original sound-path note](simcity-sound-path-20261226.md) establishes the supplied caller sequence: MMSYSTEM LoadLibrary returns0120; KERNEL50 requests702/703/706/2 and each returns zero, selecting guarded warnings. Actual original `bridge_frame` remains **unsampled**.

## Implementation

KERNEL50 validates the narrowed module handle before reading its table entry. Invalid/non-module handles return NULL without the generic object widener's trap or a new allocation. Standalone and bridged MMSYSTEM resolve the same implemented exports:16 explicit names and44 distinct ordinals, including28 ordinal-only APIs. Unknown/unsupported exports return NULL. Counted bridge references are checked before either name or ordinal lookup; queries do not acquire references. Standalone fileless system modules retain their existing residency semantics. Other modules' dynamic dispatch behavior is preserved.

Ordinal703 translates the far alias argument, calls the existing real Win32 MCI alias resolver inside the established call32 frame, narrows the result to WORD AX, and returns with four Pascal argument bytes removed. The shared backend checks both WAT MCIAVI and host aliases; no device/count/success is fabricated. `mciGetDeviceID` is added to the name table with17 bytes of region growth and the matching generated map. Resolver and adapter are one change, avoiding a resolver-only transition into an unimplemented703 call. Its required lifetime review records a synchronous borrowed alias, with no retained pointer, callback, async continuation or new heap owner.

The supplied original caller SCW5:01dc/01df/01e2 pushes selector and offset before the indirect call through DGROUP4262, assigned from703 during startup. The upstream [export specification](https://raw.githubusercontent.com/wine-mirror/wine/master/dlls/mmsystem.dll16/mmsystem.dll16.spec) declares703 Pascal with one pointer; the [implementation declaration](https://raw.githubusercontent.com/wine-mirror/wine/master/dlls/mmsystem.dll16/mci16.c) returns UINT16. These are source references, not Wine runtime behavior or real Windows ground truth. The previous run retains its ABI excerpt/hash.

## Executed qualification

`test/test-win16-mmsystem-resolution.js` is discovered in UNIT. Its authored executable and DLL use real NE import relocations and indirect far calls through the production loader. Both standalone and PE-hosted bridge cases pass:

- All16 name/ordinal pairs and28 ordinal-only exports; invalid handles, unsupported names/ordinals and NULL results.
- Resident standalone modules and counted bridge load/query/free/stale/reacquire identity, with queries leaving usage unchanged.
- Far Pascal cleanup, caller stack canary, argument storage, preserved registers/selectors, and distinct SS/DS name and alias pointers.
- Real silent-PCM wave alias open, case-insensitive703 lookup equal to the host-owned device ID, missing/null aliases, close/reopen and retirement.
- Real WAT-owned silent-video alias lookup, returned numeric-ID status/close and retirement, with no host alias substituted.
- Existing706 FALSE and an authored silent PCM sndPlaySound/stop request that acquires and retires the actual host voice.

The handed-off test had two concrete defects: it treated the segment-register index API as an NE segment-number API, and it read bridge metadata outside the owning frame/scope. Both were corrected, preserving initial failures. The corrected test fails at ordinal2 returning NULL on **both clean baseline modules**; their167 source and8 compiler-front-end hashes match the pre-change published HEAD. It passes both clean fixed modules built in memory from Git plus exactly the three owned production overlays. Physical foreign WIP is excluded from that compiler view; focused tests also load published `lib/host-imports.js` bytes in memory.

All ten clean-module focused checks pass: the new regression, the15 public TOOLHELP TimerCount ABI cases, module-query coverage, Win32/NE lifecycle, and NE guest lifecycle, each against tail-call and compatibility modules. The existing pure-JavaScript MCI alias and system-module-file tests pass too.

Two adjacent tests required concrete fixture repairs, with baseline/candidate failures retained. TOOLBAD used implemented TOOLHELP80 without its far argument and trapped during selector translation; it now uses unsupported65535 and retains the exact unsupported-dispatch assertion. The guest lifecycle fixture replaced its VirtualFS after filesystem imports captured the old instance; one maintained VirtualFS now supplies both lookup paths, retaining all original async/nested lookup assertions. No production workaround or failing-test waiver was used.

The actual serial `WINE_BUILD_JOBS=1 flock /tmp/wine-build.lock bash tools/build.sh` passes. Earlier required-review, generated-map and union-anchor failures remain retained. Only the same five existing union-gate site anchors moved by12 lines; the referenced metafile function is byte-for-byte unchanged. No union variant, access exemption or function-wide attribution was added. The generated map's only region change is the17-byte name-table growth; all region bases are unchanged.

## Consequence boundary

These results establish resolver, ABI, lifetime and real backend identity. They do **not** establish original startup warning removal, gameplay or working audio. Actual original `bridge_frame` remains unsampled. `SoundEffectsNo` independently disables effects; supplied TSF effects still need the unresolved SOUND queues, and the original effects-only OpenSound route remains unobserved. Music is excluded. No guest state/clock patch, original media read, audible-output claim or performance measurement is involved.

The same author will request a distinct current ROOT native/browser grant only after publication and refreshed clean current-module proof, preserving P1's runtime priority. No box was created: box ID/state/expiry/stop receipt are null.
