# Braid demo 1.015 (Number None, 2009)

App id `braid_demo`, local candidate only. Source and hashes:
`test/binaries/SOURCES.md`. 32-bit, Direct3D 9 with `.fx` effects compiled at
run time by its own `d3dx9_39.dll`, DirectSound, DirectInput 8.

## Status 2026-12-20: loads, blocked before the first drawn frame

- Window, D3D9 device and the d3dx effect compile all work.
- A loader thread reads `data/package.zip` (100 MB) and runs to the first
  missing feature. The main thread presents black frames meanwhile.
- **Blocker:** `IDirect3DDevice9_CreateVolumeTexture(32, 32, 32, levels 1,
  usage 0, D3DFMT_A8R8G8B8, D3DPOOL_MANAGED)`, called by the loader thread
  (return address 0x004ac7be). `-no_post` still needs it.
- Nothing after that point has been seen: no drawn frame, sound or input yet.

## What volume textures need

`$handle_IDirect3DDevice9_CreateVolumeTexture` (09ad) has no storage behind it
and there is no 3D sampler. Needed: the texture and volume objects with
LockBox/UnlockBox (d3dx fills it through `D3DXLoadVolumeFromMemory`), then
`dcl_volume` sampling with all three address modes and filtering in both the
WebGL and the software executor. What Braid puts in it is not checked; a 32-cube
is usually a colour-grading table.

## Running it

Plain headless has no D3D9 device, the game then jumps to 0. Use a real one, and
give the loader thread a large slice, or the uncapped main loop starves it
(2.5 s of loader work in a 55 s run):

    node test/run.js --app=braid_demo --headless-gl --quiet-api --threads \
      --batch-size=4000 --max-batches=100000000 --thread-batch-size=20000000 \
      --present-cap=60 --max-seconds=90 --no-close --png=out.png

The crash then reports the missing API as `<ord>`, not by name: the name is lost
when the call comes from a worker thread. Read the stack instead.

Switches from `READ_ME.txt`: `-windowed`, `-NNfps` (skips the startup speed
test), `-no_post`, `-no_music`, `-no_vsync`, `-language english`. Key `0` shows
the frame rate. Evidence: `scratch/runs/20261220-braid-intake/`.

## Worker diagnostic investigation (2026-12-20)

Run `20261220-volume-textures` has a partial diagnostic fix; volume textures
are still unimplemented. Worker contexts need the process API table, and real
worker RPC must copy `get_ord_api_id()` from the crashing instance as an extra
JavaScript diagnostic argument. Reading the broker instance's ID incorrectly
named this call `IDirect3DDevice9_SetRenderState`; its stack still showed the
32×32×32 volume request and return address 0x004ac7be. Unit tests now cover
worker metadata inheritance and quiet RPC transport of the actual API ID.
Live verification of the final RPC fix could not start: unsandboxed GLFW saw
zero displays, also with `caffeinate -d`. No gameplay, audio, frame rate,
rewind or quit verification was completed in this run.
