# Berrry Wine vs DOSBox and js-dos: Windows games and DOS games in the browser
<!-- description: js-dos runs DOS games in the browser, and Windows 95 games by starting Windows inside DOSBox-X. Berrry Wine runs Windows games with no operating system. -->

People arrive at Berrry Wine looking for "DOSBox in the browser", so it is worth being clear: it is not that. [DOSBox](https://www.dosbox.com/) emulates a DOS-era PC, and [js-dos](https://js-dos.com/) and the Emscripten ports put that in a browser tab. Berrry Wine runs *Windows* programs, 32-bit Win32 and 16-bit Windows 3.x, and does it without any operating system, by implementing the Windows API in WebAssembly Text. They overlap on Windows 95 and 98 games: js-dos can run them too, by starting a real Windows inside its DOSBox-X engine. This page is written from the Berrry Wine side; the DOSBox and js-dos sites are the reference for theirs.

## What each one runs

```mermaid
flowchart LR
    subgraph dos["DOSBox / js-dos"]
        D1["DOS game or program<br/>(.exe / .com)"] --> D2["emulated PC:<br/>CPU, VGA, Sound Blaster, DOS services"]
    end
    subgraph wa["Berrry Wine"]
        W1["Windows program<br/>(PE or NE .exe + DLLs)"] --> W2["x86 interpreter + Win32/Win16 API<br/>in WebAssembly Text"]
        T1["DOS program"] --> T2["toy VM: a small real-mode PC<br/>built for interpreter experiments"]
    end
```

**DOSBox** runs DOS software: real-mode and protected-mode programs that talk to DOS, the BIOS, VGA registers and a Sound Blaster. It is the standard way to play a DOS game, and js-dos makes a DOS game embeddable on a web page with a `.jsdos` bundle. 

**js-dos also runs Windows 95 and 98 games.** It includes the DOSBox-X fork and offers ready-made Windows 95/98 disk images, so you don't have to install Windows yourself. The game then runs inside that Windows, with DirectX or 3dfx drivers installed in it. On 15 December 2026 its catalogue site, dos.zone, listed about 70 Windows 95 entries; we opened Age of Empires II there and saw its menu within 25 seconds, Windows 95 start-up included.

**Berrry Wine** runs Windows programs directly. A PE executable is loaded at its image base with its DLLs, its imports are bound to Win32 handlers in the emulator, and it starts. A 16-bit NE executable goes through a separate loader and a Pascal-convention Win16 dispatcher. There is no Windows to boot and no disk image to supply; the [apps list](/apps/) is what the site serves, and you can also mount your own program's folder.

Berrry Wine also contains a small real-mode DOS machine, the [toy VM](/articles/dos-emulator-in-webassembly-toy-vm.html). It runs a corpus of 199 DOS programs and demos with VGA and Sound Blaster, OPL2 and GUS audio, and uses DOSBox as its ground truth for timing and sound. It exists to test interpreter designs on a machine small enough to rewrite, not to replace DOSBox.

## Side by side

| | DOSBox / js-dos | Berrry Wine |
|---|---|---|
| Target | DOS programs; Windows 95/98 ones through DOSBox-X | Windows 98 (Win32) and Windows 3.x (Win16) programs |
| Operating system | DOS services emulated inside DOSBox, or a real Windows 95/98 image | None; the Windows API is implemented by the emulator |
| Hardware emulated | CPU, VGA, sound cards, keyboard, mouse, joystick | The CPU only; Windows APIs stand in for the devices |
| Windows 9x games | Inside a ready-made Windows 95/98 image | Directly, when the game's APIs are implemented |
| DirectX and 3D | Installed inside Windows; 3dfx cards drawn through WebGL | DirectDraw, Direct3D 5-7 and 9, DirectSound, DirectInput |
| In the browser | js-dos, C++ compiled to wasm | Written in WebAssembly Text; one module, 1.1 MB compressed |
| CPU | DOSBox and DOSBox-X CPU cores | A threaded-code interpreter with loop super-ops |
| Best for | Any DOS game | Windows-era games and applications that should open from a link |

## Which one you want

If it is a DOS game, you want DOSBox or js-dos, and Berrry Wine's toy VM is not a substitute. If it is a Windows game, look in both places: Berrry Wine starts it directly when it knows the functions the game needs, and stops with the name of the missing one when it does not. js-dos brings a real Windows, so it doesn't have that gap, but it has to start Windows first. Programs from the Windows 98 CD, the Entertainment Packs, Plus! 98, and the freeware and shareware of that era are the Berrry Wine corpus; the [reverse-engineering notes](/docs/re-notes/) say how far each one goes.

## Further reading

- [Four ways to play old Windows games in your browser](/articles/play-old-windows-games-in-your-browser.html), all of them in one table
- [Running 16-bit Windows 3.x programs](/articles/running-16-bit-windows-apps-in-webassembly.html), the NE loader
- [DirectDraw and Direct3D in the browser](/articles/directdraw-direct3d-in-the-browser.html)
- [A DOS emulator built to answer interpreter-design questions](/articles/dos-emulator-in-webassembly-toy-vm.html), the toy VM and what it borrows from DOSBox
- [Berrry Wine vs v86](/articles/wine-assembly-vs-v86.html) and [vs Boxedwine](/articles/wine-assembly-vs-boxedwine.html)
