# SwarmFX CLI

Use version 1.4.0 or later for mixed stacks. Read `hosts[].order` in the stack result and use `stackMove` to interleave native modules and Scratch Pad scripts. Try `swarmfx init mixed.swarmfx.json --preset stack` and `swarmfx catalog /stack`. Review `afterSolve` warnings and render both orders at the same frame.

Start with `swarmfx read shot.swarmfx.json --summary` and `swarmfx stack shot.swarmfx.json --emitter em1`. Preserve manual keys and give each layer a purpose. Use `swarmfx catalog /layers/example` to discover repeatable moving curl fields, lifetime weighting and frame edits. Use `layerKey` for a single private key. Review shared curve users and overlapping emitter settings on dry-run.

In a fresh directory, try `swarmfx init tide.swarmfx.json --preset layered`, then `swarmfx render tide.swarmfx.json --around 108 --compare em1/grain --width 480 --height 270 --out grain.png`. Check silhouette, peak and tail in actual frames. The right column temporarily mutes the selected layer. For MCP, use swarmfx_stack and swarmfx_render with around and compare.

Local file editing and stdio MCP for the [SwarmFX editor](https://vfx.swarming.cn/). Requires Node.js 22+. Author, validate and render a local project directly with this CLI or the file-bound stdio MCP server. No browser, UI automation, UE installation, or network listener is required.

For new work use `swarmfx init shot.swarmfx.json --preset basic`. For an existing project start with `swarmfx read shot.swarmfx.json --summary`. Inspect `catalog /workflow`, `catalog /limits` and `catalog /production/actions`. The default catalog is an index, `catalog --all` returns the full schema. Use `apply --dry-run` and then commit with the same current revision. Run `check`, then `swarmfx render shot.swarmfx.json --time 0.5,1,1.5 --out review.png` to inspect the active Level at multiple times. `swarmfx_render` returns a PNG directly over MCP.

Rendering uses the optional native packages `webgpu@0.6.2` and `@napi-rs/canvas@0.1.80` plus an available WebGPU adapter. For the standalone .mjs download, install both packages beside the file to enable rendering. GPU inspection needs the same packages. File edits and structural validation work without them. [Agent instructions](https://vfx.swarming.cn/llms.txt).

For an editable 6-second example use `swarmfx init scene.swarmfx.json --preset impact`. Inspect live particle state with `swarmfx inspect scene.swarmfx.json --time 2.7 --particles --performance` or `swarmfx_inspect` over MCP. Use `swarmfx render scene.swarmfx.json --range 0:6 --fps 60 --output demo.mp4` for a silent 360-frame movie. Ranges exclude the end time. Choose even frame dimensions and a new output filename. MP4 export is CLI-only and requires a local FFmpeg with libx264 on PATH or an absolute `SWARMFX_FFMPEG` path. For a reusable refraction effect see `catalog /workflow/shockwaveExample`.

Run `swarmfx --help`. Use `swarmfx read "scene.swarmfx.json" --summary` before writes. File revisions are SHA-256 hashes, distinct from the editor's session revision. Use `swarmfx mcp "scene.swarmfx.json"` to bind one local file. The CLI maintains a single rolling .bak file. Your chosen agent may send project data to its own provider.

Run `swarmfx catalog /vfx` to list the bundled VFX textures, editable masters, instances, targets and examples. The standalone CLI includes the texture archives and embeds only the required PNGs into each project. To add a template, include `{"op":"vfx","key":"BlueFire","target":"material"}` in an apply batch. Adjust it with `{"op":"materialOverride","id":"sfx_mat_BlueFire","node":"gain","value":5}`. Source and CC0 notices are in LICENSES.txt.

[使用指南](https://vfx.swarming.cn/guide/)
