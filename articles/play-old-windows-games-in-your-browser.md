# How to play old Windows games in your browser: four ways compared
<!-- description: Berrry Wine, js-dos, v86 and Boxedwine all run 1990s Windows games in a browser tab. Which games each one runs, what you download, phones and saves. -->

Four free projects can run a 1990s Windows game in a browser tab: Berrry Wine (this site), [js-dos](https://js-dos.com/), [v86](https://copy.sh/v86/) and [Boxedwine](https://www.boxedwine.org/). They suit different games. We make the first one, so we checked the others against their own documentation and opened each in December 2026.

## Which one to use

- **You want to click and play.** Look in the [Berrry Wine list](/apps/) first: StarCraft, Half-Life, Age of Empires, Pinball, Minesweeper and others start from a link.
- **It is a DOS game.** Use js-dos. Its catalogue site, dos.zone, lists about 2,000 DOS games, and some Windows 95 ones too.
- **It is a later 3D game, or Berrry Wine stops on it.** Try Boxedwine. It uses real Wine, which knows far more of Windows than we do, and covers games up to Direct3D 9.
- **You want Windows 98 itself**, with its desktop, Control Panel and installers. Use v86.

## Side by side

| | Berrry Wine | js-dos | v86 | Boxedwine |
|---|---|---|---|---|
| **Best for** | Windows 95/98 and 3.x games from a link | DOS games, some Windows 95/98 games | A complete old PC | The widest range of Windows programs |
| **How it works** | Runs the game on its own version of Windows' functions | DOSBox; for Windows games it starts Windows 95 or 98 inside | Emulates a PC and starts a real operating system | Runs the game on Wine |
| **Do you need a copy of Windows?** | No | No, ready-made Windows 95/98 images exist | No for its Windows 98 demo; yes for your own setup | No |
| **Games ready to play** | [About 40 games](/apps/), many of them official demos | About 2,000 DOS and 70 Windows 95 entries on dos.zone | Operating systems, from Windows 1.01 to Windows 2000 and Linux | A page of small demos |
| **Adding your own game** | Drop the `.iso`, `.zip` or `setup.exe` on the [desktop](/) | Build a bundle in its Game Studio | Attach a disk or CD image, then install | Add the files on the page |
| **3D games** | DirectX up to 9 and OpenGL, if the game's functions are covered | 3dfx cards, with drivers inside Windows | No 3D card | Direct3D up to 9 and OpenGL |
| **Speed** | Interprets the game's code, so heavy 3D games can be slow | Has speed and frame-skip controls | Translates the code as it runs | Newest version translates the code as it runs |
| **Phones** | On-screen buttons for many games | On-screen controls | Touch works as the mouse | Not covered in its documentation |
| **Saves** | Kept in this browser for supported games | Kept in the browser | A button saves the whole PC to a file | In browser storage, or downloaded as files |

"About 2,000" and "70" are the counts dos.zone showed on 15 December 2026. The speed row describes how each one works; we have not raced them, and we have not tested the other three on a phone.

## What we measured

We opened one Windows example of each in Chrome on a Mac with an empty cache, on 15 December 2026, and noted how much was downloaded before the program was on screen.

| What we opened | Downloaded | On screen |
|---|---|---|
| Berrry Wine, [3D Pinball](/?app=pinball) | 5 MB | within 5 seconds |
| Boxedwine, the Full Tilt! Pinball demo | 14 MB | within 10 seconds of pressing Run Demo |
| v86, its Windows 98 desktop | 14 MB | within 5 seconds |
| js-dos, Age of Empires II on Windows 95 | not measured; the disk loads in pieces | menu within 25 seconds |

This is one run each on a fast connection, so treat it as a rough guide. v86 is quick because it restores a Windows 98 that has already started. Boxedwine's demo page still uses an older Wine (1.7), not its newest release. The programs are different sizes too: our larger games, such as StarCraft and Half-Life, are 60 to 95 MB before compression.

## Where Berrry Wine falls short

It knows about 3,700 Windows functions, fewer than Wine. A game that needs a missing one stops and names it. It can also be slow with heavy 3D games, because it interprets the game's code instead of translating it. The [compatibility list](/compat/) says what works, title by title, including what we have not tested.

## More detail

- [Berrry Wine vs v86](/articles/wine-assembly-vs-v86.html)
- [Berrry Wine vs Boxedwine](/articles/wine-assembly-vs-boxedwine.html)
- [Berrry Wine vs DOSBox and js-dos](/articles/wine-assembly-vs-dosbox.html)
