# UT348 S1432: rooted local viewport and PlayerPawn

The retained S1432 local player is proved by an original native global root,
reciprocal links and exact exported class identities. Walking support remains
**UNKNOWN**. This is Windows 98 emulator compatibility engineering; original
native inspection and selected guest reads explain the state the emulator must
preserve for later ordinary gameplay. No guest method was invoked.

## Root and linkage

Run `scratch/runs/ut348-rooted-local-viewport-20261206T021109/` uses the retained
original Engine.dll, Core.dll and S1432 by reference. Preferred-image addresses
below are original native VAs; loaded addresses come from the retained launch
log (Engine.dll `0x10d16000`, original `0x10300000`; Core.dll `0x10a62000`,
original `0x10100000`). The resolver applies the original PE HIGHLOW relocation
records before comparing selected loaded instruction bytes.

The exported `UClient::UClient()` jumps to `0x103688c0`. At `0x103688f4` it
stores `this` into original Engine.dll global `0x1056ff7c`. Destruction clears
that same global at `0x10369308`. This is a native-proven client root; its
original source-level symbol name is not asserted. It is not a guessed GEngine.

| S1432 step | Exact observed value | Original native proof |
|---|---|---|
| Loaded global `0x10f85f7c` | Client `0x1064cb00` | constructor store above |
| Client+`0x28` | Engine `0x1059f6c0` | exported UClient::Init `103696c0..103696c7` stores its UEngine argument |
| Engine+`0x44` | same Client `0x1064cb00` | UGameEngine::Init `10378f72` stores constructed client and calls its Init with engine |
| Client+`0x2c`, +`0x30`, +`0x34` | viewport data `0x1e483160`, count 1, capacity 33 | constructor initializes all three; Tick checks count and accesses data; UViewport constructor appends itself |
| Viewports[0] | Viewport `0x1ddb0000` | UViewport constructor `10366b4e..10366b89` reads Outer, appends at Outer+`0x2c`, stride 4 |
| Viewport+`0x18` | same Client `0x1064cb00` | exported GetOuterUClient `10342390` |
| Viewport/UPlayer+`0x30` | PlayerPawn `0x1e4d7800` | previously proved SetPlayer native reciprocal store |
| PlayerPawn+`0x44c` | same Viewport `0x1ddb0000` | previously proved SetPlayer native reciprocal store |

Every link above is checked, including the viewport count bound and both
reciprocal relationships. The client class is WindowsClient → Client → Object;
the engine is GameEngine → Engine → Subsystem → Object. The local viewport is
WindowsViewport → Viewport → Player → Object. Its exact pawn class chain is:

```text
TMale2           0x1c9b6e00
TournamentMale   0x1c9b6900
TournamentPlayer 0x1c9b9b00
PlayerPawn       0x10f830a8
Pawn             0x10f835a8
Actor            0x10f76028
Object           0x10bfd728
```

The resolver follows UObject.Class+`0x24` and UStruct superclass+`0x28`, as
proved by the original GetPlayerPawn class test `10346331..10346344`. It
requires the relocated **exact PrivateStaticClass exports**, including
PlayerPawn → Pawn → Actor, rather than matching names alone. Class names are
independently read through the original Core.dll `FName::Names` export and
UObject::GetName `1010a870..1010a87f` (Name index+`0x20`, four-byte indexed
entry, UTF-16 text at entry+`0x0c`). Chains are finite, bounded and cycle checked.
No object array census or plausible-pointer/coordinate scan was performed.

## Typed state, after identity proof

Using only the previously proved offsets from
[the support-field investigation](ut348-local-player-support-fields-20261206.md):

| Field | S1432 value |
|---|---|
| Location, float32 FVector | `(747.0867919921875, -481.45196533203125, 1963.800048828125)` |
| Velocity, float32 FVector | `(0, 0, 0)` |
| Physics, uint8 EPhysics | `1`, PHYS_Walking |
| CollisionHeight, float32 | `39` |
| ViewRotation, three signed int32 | `(0, -25904, 0)` |
| Base, Actor pointer | `0x1d952d00`; pointed object not classified here |
| Floor | live member offset unresolved; known Vector, never treated as a pointer |

A single Walking sample with zero velocity does not establish walking support,
BSP contact, stable subsequent movement or safe ascent. Floor-offset work was
unnecessary for resolving identity and was not extended. No bot position or
later gameplay outcome is claimed.

## Reproduction and validation

From the repository root:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/ut348-rooted-local-viewport-20261206T021109/resolve.cjs
```

`resolve.cjs` uses the predecessor's SHA-pinned streaming snapshot selector;
`source-pins.json` pins the Node executable, getter parser, region-layout reader,
compiler and relevant source inputs. `resolved.json` holds the root chain,
names and typed values; `selected-reads.json` retains each selected guest/WASM
range and its exact bytes. The reader derives the guest image base from the
retained module's getter and saved globals, and uses the compiler's region
layout and guest page table for translation. Cross-page requests split at the
guest page boundary. It checks the complete MEMM stream hash on every pass,
retaining only selected byte ranges plus the page bitmap, never a full decoded
snapshot. The snapshot SHA-256 is
`90339e10fd435f2a4f73f16a7deee267d281a2599982c69273d1841a8d87f4ad`;
the retained module is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Original Engine.dll and Core.dll hashes are recorded and asserted by the reader.

The focused reader assertions passed. Documentation is the only tracked change;
no maintained code change or build was needed. No emulator/fixture/game launch,
restore, transport, recording, full memory dump, game/module copy, network fetch,
worker or box occurred. Box ID/state/expiry/stop receipt are null.
