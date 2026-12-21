# WinRoids MMSYSTEM.702 — 2026-12-19, worker 10100

Purpose: guest Windows 98 multimedia compatibility. Original binary/stack inspection explains the required emulator ABI only; no security research, real-user input capture, guest patch or Wine reference run.

The original FileQuit105 route published at a21ec7caa stopped at MMSYSTEM.702, return 001f:0658, on the command `stop`. Ordinal702 is Win16 `DWORD FAR PASCAL mciSendString(LPCSTR, LPSTR, UINT, HWND)`: six WORD arguments, 12-byte Pascal cleanup, selector:offset strings, unsigned WORD buffer size and callback window, DWORD error in DX:AX. The Microsoft Windows3.1 SDK Multimedia Programmer's Guide (April1992), printed pp2-24/25, documents the far strings, NULL return buffer, buffer capacity/overflow, callback with notify, and zero/nonzero error result. Microsoft KB141756 corroborates the Win16 argument widths. The scanned Programmer's Reference omits printed page3-26; its visible page3-27 documents PARAM_OVERFLOW and unrecognized-keyword errors.

Primary sources:
- https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC30253-0492_Multimedia_Programmers_Guide_199204.pdf
- https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC30212-0492_Multimedia_Programmers_Reference_199204.pdf
- https://jeffpar.github.io/kbarchive/kb/141/Q141756/

The Win16 adapter translates each far pointer independently and shares the existing MCI parser/device implementation. Invocation-owned return scratch permits bounded NUL-terminated copies with error268 on overflow. Real stop/close retire shared devices and pending notifications. The shared audio string parser now carries callback HWND through real MIDI/wave/CD completion and returns errors for unknown commands/options and unsupported audio waits. AVI waits retain the original Pascal frame and retry its Win16 thunk; scratch is released before yielding. Import-by-name and GetProcAddress resolve MCISENDSTRING as well as ordinal imports.

The authored imported-NE regression uses independent SS/DS command/output pointers, decoy strings, input/output/stack guards, all registers, flags and segment selectors. It covers zero/short/large WORD lengths, NULL output, actual parsed MIDI state and stop/close, unsupported commands/options, real USER PeekMessage notifications (success once, aborted, superseded), imported names, mixed-case GetProcAddress and AVI parked retries with intact frame. It is discovered in the unit tier. No callback replacement or new test-only export is used.

Evidence: scratch/runs/winroids-mci-quit-10100-20261219/ (ignored). The implementation remains uncommitted; no fresh original run or publication occurred.

Final current-source checks: 31 imported calls PASS in normal and actual trampoline compat; six MIDI/MCI neighbors PASS after the final shared-parser edits. Four Win16 neighbors and seven read-only build prerequisites PASS; callback census494 PASS. Microsoft’s primary [mciapi.h](https://raw.githubusercontent.com/microsoft/win32metadata/main/generation/WinSDK/RecompiledIdlHeaders/um/mciapi.h) confirms invalid numeric ID257, invalid name263, missing command267, overflow268 and unsupported function274. The old numeric-device regression incorrectly expected hardware error262; only that expected constant was corrected. `close all` now really closes every device and aborts pending notification.

The mandatory locked full build was NOT started: admission21:57 free1500487680B; after explicit10112 release22:03 free1503784960B, below the revised4250000B sequential atomic-artifact/evidence allowance. Another worker subsequently reported1498210304B below the1500000000B floor at22:12. No capacity polling, foreign cleanup, normal-gate suppression, module copy, runtime, commit or push was used to bypass this. Only the optional readable-concat skip had been authorized. Ordinary guest ExitProcess and balanced retirement remain UNPROVEN; predecessor10084 failed MMSYSTEM702 batch3804 with exit1. No fresh failfast was observed. No Boat box, worker, deployment or desktop app was created.

## 10120 adoption and original verification

Released source was reviewed and adopted with USER334. The ordinary locked full build and both-mode 31-call regression passed. Fresh original options/File-Quit reached ExitProcess(0) at batch3805; final syncDepth=0/eip=0/yield=2/quit=0 and supervisor leaked=false. Evidence: scratch/runs/wintrek-queue-api-10120-20261219/.
