# Berrry Wine vs v86: running Windows 98 software in the browser without booting Windows 98
<!-- description: v86 emulates a whole PC and boots a Windows 98 disk image; Berrry Wine runs the program directly on a Win32 layer in WebAssembly. What each needs and runs. -->

Both projects put 1990s Windows software in a browser tab, and they do it in opposite ways. [v86](https://copy.sh/v86/) is a PC emulator: it boots an operating system image and the program runs inside that. Berrry Wine is an API-level emulator: there is no Windows underneath, the program's x86 code is interpreted directly and every call it makes into Windows is answered by a Win32 implementation written in WebAssembly Text. This page is about what that difference means in practice. It is written by the Berrry Wine side, so read the v86 half as a fair summary rather than an authority; v86's own documentation is the reference for it.

## The two approaches

```mermaid
flowchart TB
    subgraph v86["v86: a PC in the browser"]
        A1["Windows 98 disk image<br/>(the demo's, or yours)"] --> A2["BIOS, VGA, IDE, PIC, PIT ...<br/>emulated in JS / Rust-to-wasm"]
        A2 --> A3["Windows 98 boots,<br/>or a saved state is restored"]
        A3 --> A4["the program runs under real Windows"]
    end
    subgraph wa["Berrry Wine: the program in the browser"]
        B1["program.exe + its DLLs<br/>(served by the site)"] --> B2["x86 interpreter in WAT"]
        B2 --> B3["Win32 / Win16 / DirectX / GDI<br/>implemented in WAT"]
        B3 --> B4["the program runs, no OS"]
    end
```

**v86** emulates the machine: CPU, memory, BIOS, VGA, disk controllers, timers, keyboard and mouse. Anything that ran on such a PC can in principle run, because the real operating system is doing the real work. The cost is that you need that operating system. v86's own site has ready demos, including Windows 95, 98 and 2000, and its Windows 98 opens from a saved state: in our test on 15 December 2026 the desktop was up within 5 seconds, after 14 MB. To play your own game you attach a disk or CD image and install the game, or install Windows on an image of your own first.

**Berrry Wine** emulates the program's view of Windows, the way [Wine](https://www.winehq.org/) does on Linux. The executable is loaded at its preferred base, its DLLs are loaded beside it, and its imports of `user32`, `gdi32`, `ddraw` and the rest are bound to handlers in the emulator. The program starts in the time it takes to fetch it, and the site can ship the freeware and shareware it is allowed to. The cost is that every Windows API a program needs has to have been implemented, one crash at a time; about 3,700 have been.

## Side by side

| | v86 | Berrry Wine |
|---|---|---|
| What is emulated | A whole IBM PC | The Windows API and the x86 CPU |
| What you need | An OS disk image: one of the site's demos, or your own | The program's executable and data files |
| Time to the program | Seconds for the Windows 98 demo, restored from a saved state; a full boot otherwise | Seconds: the exe loads and runs |
| What runs | Anything that ran on the emulated PC, subject to speed | Win32, Win16 and DirectX programs whose API surface is implemented |
| Fidelity | The real OS, drivers and all | The program's own code is real; Windows is reimplemented |
| Sound, network | Emulated devices, driven by the OS's drivers | Emulated Windows APIs (waveOut, DirectSound, Winsock over a virtual LAN) |
| Implementation | JavaScript with a Rust core compiled to WebAssembly; translates x86 code to WebAssembly while running | WebAssembly Text throughout, interpreting x86 code, with a JavaScript compositor and host |
| Where the work goes | Device accuracy and CPU speed | API coverage, one program at a time |
| What is ready to run | Operating systems, from Windows 1.01 to Linux | [Games and programs](/apps/) the site may redistribute; you can add your own |

## When to use which

Use **v86** when the point is the machine: an old operating system to explore, a program that talks to hardware or drivers directly, or software with an install procedure that expects a real Windows. It is also the honest reference for "what would real Windows 98 have done": Berrry Wine's own reverse-engineering notes use a v86 session as the native-behaviour baseline when the emulator and a program disagree.

Use **Berrry Wine** when the point is the program: a game or an application that should open from a link in a few seconds, on a phone as well as a desktop, with nothing to install and nothing to boot. The desktop on the front page is a list of such programs, from Notepad and Solitaire to Pinball, Winamp, StarCraft and Half-Life: Uplink, and each has its [own page](/apps/).

## What Berrry Wine does not do

It does not run a program whose API needs have not been implemented; that program crashes with the name of the missing function, by design, rather than limping on. It does not emulate hardware, so a driver-level program has nothing to talk to. And it is an interpreter, while v86 translates x86 code to WebAssembly as it runs, so heavy code can run slower here; the [interpreter design article](/articles/x86-interpreter-in-webassembly-text.html) has the measurements.

## Further reading

- [Four ways to play old Windows games in your browser](/articles/play-old-windows-games-in-your-browser.html), all of them in one table
- [How the x86 interpreter is built](/articles/x86-interpreter-in-webassembly-text.html)
- [The Win32 API in WebAssembly](/articles/win32-api-in-webassembly.html), the layer that replaces the operating system
- [Berrry Wine vs Boxedwine](/articles/wine-assembly-vs-boxedwine.html), the closer comparison: Wine itself compiled to WebAssembly
- [Berrry Wine vs DOSBox](/articles/wine-assembly-vs-dosbox.html)
