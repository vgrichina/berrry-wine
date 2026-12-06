# UT348 local-player support fields: bounded offline resolver blocker

Walking support is **not established**. Offline run
`ut348-local-player-support-fields-20261206T015735` verified native member
accesses in the exact original Engine.dll and selectively streamed S1432,
but did not identify a rooted local PlayerPawn. No typed pawn state is claimed.
This is Windows 98 emulator compatibility engineering: original game inspection
only determines the guest state the emulator must expose for ordinary navigation.

## Proven linkage and native offsets

These are **object member offsets**, not Engine.u export/file offsets. Native
addresses below are original Engine.dll preferred-image VAs. The retained S1432
launch log supplies the actual module relocation; `validate.cjs` uses it and
derives the guest image base from the exact retained WASM getter and saved globals.

| Member | Offset | Representation | Original native evidence |
|---|---:|---|---|
| PlayerPawn.Player | `0x44c` | UPlayer pointer | SetPlayer `10360dc7` |
| UPlayer.Actor | `0x30` | PlayerPawn pointer | SetPlayer `10360dcd` |
| Pawn.ViewRotation | `0x2c8` | three signed int32 values | GetViewRotation `10346736`, three-dword copy |
| Actor.Physics | `0x2c` | uint8 EPhysics | setPhysics `103b559a..103b55aa`; performPhysics dispatch `103b5719` |
| Actor.Base | `0x78` | Actor pointer | SetBase `10361d80..10361dc8` |
| Actor.CollisionHeight | `0x18c` | float32 | SetCollisionSize second float `10361452..1036145d` |
| Actor.Location | `0xc8` | three float32 values | performPhysics `103b5756`, physFalling `103be023` |
| Actor.Velocity | `0xf8` | three float32 values | performPhysics `103b578d` computes location delta/time; physWalking `103b693b` |
| Pawn.Floor | **unresolved** | StructProperty, Vector | Engine.u export3809; member offset not proven |

EyeHeight's optional live offset remains unresolved. Engine.u v68 EPhysics
export917 decodes exactly to None=0, Walking=1, Falling=2, Swimming=3, Flying=4,
Rotating=5, Projectile=6, Rolling=7, Interpolating=8, MovingBrush=9, Spider=10,
Trailer=11 (each name has the `PHYS_` prefix). The parser consumes the complete
29-byte export and verifies its boundary.

SetPlayer explicitly clears the previous pawn's Player link, stores its UPlayer
argument at pawn+0x44c, and stores the pawn back at player+0x30. GetPlayerPawn
checks the object's class chain through UObject.Class+0x24 and superclass+0x28,
then tests Player+0x44c. **A nonnull Player link alone does not distinguish a local
viewport from a remote player connection.** None of these methods was executed.

## Exact remaining prerequisite

A read-only resolver needs a symbol/native-proven root for the **local** UViewport
or UPlayer, or an explicitly bounded indexed object lookup with original layout
proof. From that root, follow UPlayer.Actor+0x30, verify the reciprocal
PlayerPawn.Player+0x44c, and verify its class chain contains this exact Engine.dll's
APlayerPawn class. Also establish Pawn.Floor's reflected/native member offset.
No object was selected using plausible health, coordinates, class pointers or a
memory scan. This task stops at that prerequisite within the ten-minute bound.

The S1432 selector verified the complete MEMM chunk SHA-256 while streaming its
compressed payload, retaining only requested instruction/class ranges and the
page bitmap. It checked the native linkage bytes, six field-access instructions,
and the loaded PlayerPawn class's Pawn superclass. This proves these layouts
belong to S1432; **class metadata is not the local player identity**. No full
snapshot memory was materialized in RAM or written to disk. The exact snapshot
SHA-256 is `90339e10fd435f2a4f73f16a7deee267d281a2599982c69273d1841a8d87f4ad`;
the retained module is `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.

## Reproduction and limits

From the repository root, use the absolute Node24 executable:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/ut348-local-player-support-fields-20261206T015735/inspect.cjs --disasm
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/ut348-local-player-support-fields-20261206T015735/package.cjs
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/ut348-local-player-support-fields-20261206T015735/validate.cjs
```

The small scripts retain native disassembly, package metadata/enum and selected
snapshot validation; `resolver-status.json` records null local identity/state and
the precise blocker. Inputs remain at their predecessor paths; none were copied.
Translation checks pin the relevant region/translator compiler inputs. A future
resolver must retain exact snapshot/module/source pins before reusing this reader.

Health100/ammo30 and Base alone do not prove support, including on BSP geometry.
After resolution, pair Physics, Location, Velocity, CollisionHeight, Floor and
Base with adjacent observations and the production view. A single S1432 sample
cannot prove stability during a later ramp tap. The proposed left60 camera test
remains unexecuted; no safe ascent, bot location or collision defect is claimed.
There was no emulator/fixture/game launch, restore, transport, guest method/write,
media/module copy, box or worker. Box ID/state/expiry/stop receipt are null.
This publishes documentation only; no maintained code changed or build was needed.
