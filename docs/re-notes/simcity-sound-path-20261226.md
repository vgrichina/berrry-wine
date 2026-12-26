# SimCity Windows 3.0: startup sound path, 2026-12-26

The first demonstrated startup sound blocker is **Win16 KERNEL.50 GetProcAddress failing to resolve MMSYSTEM exports by ordinal in an ordinary NE task**. MMSYSTEM itself loads successfully. This is original Windows emulator compatibility analysis, not security research. No emulator fix, runtime, browser, compiler, build, download, music processing or deployment was performed in this investigation.

Evidence: `scratch/runs/P1-simcity-sound-path-light-20261226/`. The retained browser log was read without contacting its closed endpoint. Original SCW/RMTOOLS images were inspected locally and their published intake hashes verified. At inspection, ten relevant physical source/tool files matched published `3974c5936016dbc3e166df05668bb4994daca5e0`; the retained `relevant-source.diff` is empty. Later foreign picker work is outside this sound inspection. The current priorities are in `TODOS.md` (P1 owner1054 SimCity); neither `PRIORITIES` nor `PRIORITIES.md` exists in this checkout. The central SimCity note remains owned by the construction-input worker and was not edited.

## The actual warning chain

`P1-simcity-browser-construction-20261226/browser-events.jsonl` lines47–50 record the two warnings in order, each twice through the console/UI logging paths:

1. `Multimedia system is not loaded`.
2. `Could not access multimedia sound driver(s); please check installed multimedia sound driver(s) using Control Panel`.

The browser log does not include Win16 API return tracing, so it does not independently show the null FARPROCs. The retained ordinary CLI trace in `P1-simcity-runtime-phase-save-20261226/guest.stdout.log` provides that observation. Both runs identify the same clean module SHA-256 `cfb772dbbcec7e547b23d6f9c2de6c9a2d7e03086d6554e84f9e48b1192d5b83` (CLI source f560ef432; browser source c8bcf6b60). Its lines2297–2370 are retained as a numbered excerpt with the complete original log's hash.

| Original SCW location | Actual retained result / meaning |
|---|---|
| 5:025b–0267 | KERNEL135 GetSystemDirectory succeeds, AX=0x11. |
| 5:02b5–02c2 | Appends the original data string `MMSYSTEM.DLL` to the system path. |
| 5:02f9–0309 | KERNEL74 OpenFile with flags0x4040 succeeds, AX=1. The system-module file probe is already satisfied. |
| 5:030f–0318 | KERNEL95 LoadLibrary resolves module7 and returns handle0x0120, above the failure threshold32. |
| 5:0370–037b | KERNEL50(handle0x0120, ordinal702 / 0x02be) returns DX:AX=0. This is the first missing contract observed. |
| 5:0382–0390 | Ordinal703 / 0x02bf also returns zero. |
| 5:0397–03a5 | Ordinal706 / 0x02c2 also returns zero. |
| 5:03ac–03b9 | Ordinal2 also returns zero. |
| 5:03c0 → 5:0000–0058 | Checks all four stored FARPROCs, finds zero, displays warning1 and returns AX=0. |
| 5:03c3–03c5 → 5:042a–044f | That failure selects warning2 without making any multimedia driver call. |

Thus neither warning proves a missing physical MMSYSTEM.DLL, missing wave device, failed waveOutOpen or failing SOUND.OpenSound. The second warning is the game's generic response to unresolved multimedia entry points. Static imports are consistent with this: SCW imports RMTOOLS/KERNEL/GDI/USER; RMTOOLS additionally imports SOUND, not MMSYSTEM. SCW obtains MMSYSTEM dynamically.

All offsets here are original NE segment:offset or original DGROUP offsets, not moving WASM region bases. `tools/ne-disasm.js` prints an arena address only as a tool convention; the conclusion uses original segments and actual retained return sites.

## Published resolver and caller ABI

`src/09e-win16-api.wat`, `$win16_GetProcAddress` (around8773), reads argument words0=procedure offset/ordinal, 1=procedure selector, 2=module handle. It resolves the module's narrowed handle through `$win16_h32`. The sole builtin ordinal-thunk creation path is conditional on a nonzero `$win16_bridge_frame` and a counted fixed module identity. Source analysis shows that ordinary standalone NE execution lacks that bridge-only resolution path; the actual global's value was **not sampled** in the retained run. The MMSYSTEM-specific branch requires a **nonzero procedure selector**, so it only handles names. The remaining real-DLL export lookup requires `$win16_dll_loaded`; an emulated MMSYSTEM has no staged guest export table. This missing standalone path explains the four observed null returns; it is not an observation of the private bridge-frame global.

The original calls push WORD module handle, WORD zero selector, WORD ordinal, then CALL FAR. This is the FAR PASCAL `(HINSTANCE16, LPCSTR16-or-ordinal)` contract: six argument bytes, FARPROC returned in DX:AX. The trace's `popped=10` includes the four-byte far return plus six argument bytes. No name string, PE export lookup or 32-bit pointer is involved. A future regression must execute this ordinary NE path, not only a counted bridge invocation or static import.

SCW requires these pointers together even though only one is its WAV effects entry:

| MMSYSTEM ordinal | Original indirect call ABI | Current implementation |
|---|---|---|
| 702 mciSendString | far input, far output, WORD output length, WORD HWND; 12 argument bytes; DWORD DX:AX result | Win16 dispatcher exists, around20830. |
| 703 mciGetDeviceID | far alias string; four argument bytes; WORD device ID in AX | **No Win16 dispatcher or by-name entry**. Win32 `$handle_mciGetDeviceIDA` and host alias lookup already exist. |
| 706 mciGetErrorString | DWORD error, far buffer, WORD length; ten argument bytes; BOOL AX | Win16 dispatcher exists, around20949; currently returns FALSE/empty text. No exercised error-result correctness is claimed. |
| 2 sndPlaySound | far filename/RIFF memory pointer, WORD flags; six argument bytes; BOOL AX | Win16 dispatcher exists, around21015, forwards to existing PlaySound backend. |

These ABIs follow the original push sequences and existing adapters. Ordinal names also appear in `src/win16-ordinals.generated.json`. Returning nonnull thunks for arbitrary unsupported exports would hide a missing contract. In particular, repairing lookup alone cannot truthfully claim complete support for SCW's four-entry initialization gate: ordinal703 needs a real adapter, or must remain explicitly unavailable. No success bypass was added.

## Which effects path needs what

SCW5:023e initializes the multimedia mode flag at DGROUP0x34b0 to zero. Only after resolving all four pointers does it enumerate `<sound-directory>*.WAV` at5:03c7–03ee; it sets the flag to one only when a WAV is found. The local43-file original inventory contains **no WAV files** and contains19 sound-effect TSFs. That enumeration is not reached in the retained null-FARPROC startup. A resolver fix therefore does not imply the supplied TSF effects would use MMSYSTEM.

SCW's shared effects routine is entry42, segment5:0bf8 (six argument bytes, RETF6):

- With the multimedia flag set,5:0c6f–0c87 builds a `.WAV` path and calls resolved MMSYSTEM2 with flags0x0003 or0x0013. The cached RIFF-memory route at5:0ce0–0cfd calls it with0x0007. These are the filename/memory effects paths needing ordinal2; initialization additionally demands702/703/706.
- With the flag clear,5:0d80 onward uses RMTOOLS. Its loaded-effect handle table is at DGROUP0x3f3e;5:0e44–0e53 passes a selected handle to RMTOOLS132. The load routine5:059c selects this mode at5:0754, appends `.TSF`, and calls RMTOOLS130 at5:079d. The retained CLI actually executes18 RMTOOLS130 calls, including the17-entry effects load loop at SCW16:1002–106e. This establishes fallback file loading, not sound playback.
- RMTOOLS132 is segment22:02be. It checks its opened-voice count at DGROUP0x130e before parsing/queuing effects; zero selects error0xe81c at22:02cd–02e0. Queuing uses SOUND3 SetVoiceQueueSize, SOUND8 SetVoiceSound, SOUND12 SyncAllVoices, SOUND16 SetVoiceThreshold, SOUND9 StartSound and SOUND11 WaitSoundState. Completion/stop paths additionally use SOUND15 GetThresholdStatus, SOUND10 StopSound and SOUND2 CloseSound.
- RMTOOLS131 (22:0260) calls **SOUND1 OpenSound(void)** at22:0274, takes the signed AX result, and stores the nonnegative voice count at22:02ac. Its original caller is SCW5:098a–0993, after another TSF load succeeds. Published `$win16_sound` at21464 answers OpenSound with AX=0xffff (device unavailable), preserves the no-argument Pascal frame, and rejects voice queuing similarly. It has no audible tone queue backend. This is a separate concrete implementation limit for original TSF effects, not the cause of the two observed startup warnings.

The current evidence does **not** show an original sound-effects-only route opening SOUND while music remains disabled/excluded. SCW's sole static RMTOOLS131 call is in5:07be–09aa, which also handles its music-loading path. The complete retained CLI log has **zero SOUND API calls** and zero executed RMTOOLS131 calls. This investigation neither loads that path with music nor reconstructs its absent input. A later effects-only observation must establish device initialization before claiming that implementing SOUND alone suffices. No new framework or broader Win16 audio project is justified here.

## Configuration is a separate gate

The supplied SCW.INI has `SoundEffects=No` and `Music=No`. The original string resource0x234a is `SoundEffects`; SCW17:0643–0695 loads that key, queries GetPrivateProfileString and clears DGROUP0x1030 for the disabled choice. Effects callers such as SCW14:022c–0231 test that word and skip the effects call when it is zero; nearby enabled branches call entry42. That configuration explains why silence during the retained route is not an effects-playback test. It does **not** explain away the startup warnings: the multimedia initialization runs earlier and actually makes the failed lookups regardless.

`Music=No` remains mandatory. SCWMUSIC.TSF is excluded and absent; it was never fetched, read, reconstructed, embedded or generated. Only nonmusic filenames and original executable code/strings were inspected. No guest setting, state, binary or clock was edited.

## Minimal next implementation and test plan

1. After a nonoverlapping code claim and ROOT coordination, repair ordinary NE **supported MMSYSTEM ordinal resolution** in KERNEL50 while preserving counted bridge ownership/usage checks, name lookup, unknown-export failure and real-DLL behavior. Add the narrow real703 far-string/WORD-result adapter over the existing device alias backend if supporting SCW's complete initialization gate. Keep absence/failure truthful.
2. Extend an existing authored NE resolution regression with the exact LoadLibrary + four ordinal requests, a named equivalent and unknown ordinal/name controls. Verify six-byte cleanup, DX:AX FARPROC, DS/ES/SS, preserved registers/stack guards, and a real invocation through each supported pointer. Test703 against a nonmusic device alias and missing alias, using actual backend state; test2 using a short authored nonmusical PCM effect. Avoid existing music-bearing routes. Include counted bridge/free/reload controls only as needed for this resolver change. These are proposed checks, **not tests run here**.
3. The same author must run focused tests and serial normal locked FULL, commit only claimed paths, immediately strict pull/push, and obtain a fresh original validation grant. First validate that ordinary original startup passes the four lookups with Music=No. Do not equate removing warnings with audible TSF effects.
4. For eventual supplied effects, make one bounded, separately granted observation of ordinary Sound Effects enable + an earned effects-producing action, retaining final original API calls and RMTOOLS status. Establish the SFX-only OpenSound/voice initialization route with music still excluded. If absent, report that missing original call path; do not fabricate music, write guest flags or patch a successful status. Only a proven SOUND path warrants a separate narrowly scoped queue/backend implementation and nonmusical ABI/timing/output tests.

This task stops at the proven causal blocker and this plan. No production files were claimed or changed. P3 AoEII's source hold was respected until ROOT's06:10:33 accepted release; only this separate documentation file was written afterward. No test box was created: box ID/state/expiry/stop receipt are all null.
