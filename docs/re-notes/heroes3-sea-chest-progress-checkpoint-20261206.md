# Heroes III Sea Chest progress checkpoint

Run: `scratch/runs/heroes3-sea-chest-progress-checkpoint-20261206T004427/`.
This is emulator input and rendering compatibility engineering. No guest state
was patched, and no tracing or disassembly was needed beyond input delivery logs.

One strict ordinary S1453 restore used Node 24.18.1, fixed 512 MiB, 800x600,
200000-block batches, 100 ms ticks, module0408 SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`,
authentic GM1 and the complete installed namespace. Immediate restored memory
(all 512 MiB), all 4410 saved globals in each of eight instances and the PNG
matched the retained checkpoint; all 19 host parts restored strictly.

The known route was authored offline before launch: focus map (326,307), E at
1497, confirm day-six warning, two chest orders (240,315), accept reward
(400,446). Personally reviewed new images show the 1500-gold Sea Chest dialog
at 2857 and accepted total 24500 at 2901, up from 23000 on day five.
The next operation queued the sole normal checkpoint, saved at S2902 after
one quiet-slide batch with no refusal, before manual review or diagnostics.

Recovery file: `game/sea-chest-progress.wasnap` in that run, 20029985 bytes,
SHA-256 `0805572c4972cfd5a4bb55bd164d815530bfb58fa1d0d0e5e08858c478bb831f`.
`checkpoint-resume-recipe.json` retains exact absolute recovery arguments,
Node/module/media/source hashes and the strict execution fingerprint.
All 23 container chunks and trailer were verified offline using Node 24.
The checkpoint contains 14 instances and 19 host parts. No second restore
was performed, so offline validation is not a claim of a subsequent live restore.

The new save helper first passed on a harmless fixture with numeric 39,
balanced mouse consumption/dispatch, a quiet snapshot and ordinary quit.
An initial offline read with default Node 20 refused zstd as documented;
the required Node 24 reader passed. No original transport failed or was retried.
The former undefined-vfs expression was omitted entirely; the prior closed
scope and request 322 were never contacted.

After saving, two ordinary orders toward the visible buoy plotted a green
route and visibly sailed east, recentering the map and revealing more coast.
The buoy already said Visited; no new buoy reward or completed arrival is
claimed. No additional checkpoint was made. An incoming supervisor SIGTERM
at 00:47:39 closed the original after all 369 requests and 744 wire commands
had matching replies. Sender is unknown; neither deadline nor disk floor
triggered. Native and guest exited zero with both EOFs and no leaks, but this
was not an ordinary original quit. A later quit attempt was refused locally
before transport, without retry or stale contact.

All 231 source pins, 139 actually loaded source paths, MIDI helper, dynamic
facts, compiler stages and input hashes passed. Minimum sampled home free
space was 1676771328 bytes. Owned runtime processes and watcher were cleaned
up and weighted slot 1 released. No maintained code fix, build, WARP, CPU
benchmark, workers, module/media copies, deployment or boxes; box identity,
state, expiry and stop receipt are null.
