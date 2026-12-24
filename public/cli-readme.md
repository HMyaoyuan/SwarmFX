# SwarmFX CLI

Local file editing and stdio MCP for the [SwarmFX editor](https://vfx.swarming.cn/). Requires Node.js 22+. No network service, API key, postinstall script or additional npm dependencies.

Run `swarmfx --help`. Use `swarmfx read "scene.swarmfx.json" --summary` before writes. File revisions are SHA-256 hashes, distinct from the editor's session revision. Use `swarmfx mcp "scene.swarmfx.json"` to bind one local file. The CLI maintains a single rolling .bak file. Your chosen agent may send project data to its own provider.

[使用指南](https://vfx.swarming.cn/guide/)
