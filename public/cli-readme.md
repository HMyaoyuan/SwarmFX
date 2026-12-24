# SwarmFX CLI

Local file editing and stdio MCP for the [SwarmFX editor](https://vfx.swarming.cn/). Requires Node.js 22+. No network service, API key, postinstall script or additional npm dependencies.

Run `swarmfx --help`. Use `swarmfx read "scene.swarmfx.json" --summary` before writes. File revisions are SHA-256 hashes, distinct from the editor's session revision. Use `swarmfx mcp "scene.swarmfx.json"` to bind one local file. The CLI maintains a single rolling .bak file. Your chosen agent may send project data to its own provider.

Run `swarmfx catalog /vfx` to list the bundled VFX textures, editable masters, instances, targets and examples. The standalone CLI includes the texture archives and embeds only the required PNGs into each project. To add a template, include `{"op":"vfx","key":"BlueFire","target":"material"}` in an apply batch. Adjust it with `{"op":"materialOverride","id":"sfx_mat_BlueFire","node":"gain","value":5}`. Source and CC0 notices are in LICENSES.txt.

[使用指南](https://vfx.swarming.cn/guide/)
