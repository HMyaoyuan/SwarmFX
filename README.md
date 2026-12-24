# SwarmFX

面向特效师的 WebGPU 编辑器。在浏览器里搭建粒子系统、材质、关卡和动画，使用本机工程文件与 Codex 或其他智能体协作。

[打开编辑器](https://vfx.swarming.cn/) · [光翼关卡](https://vfx.swarming.cn/?example=details&workspace=level) · [三窗格示例](https://vfx.swarming.cn/?example=docking&workspace=level) · [本机文件和智能体指南](https://vfx.swarming.cn/guide/)

## 特效师快速上手

建议在支持 WebGPU 的桌面 Chrome 或 Edge 上使用。硬件加速和文件读写能力取决于浏览器、驱动和系统授权。

1. 打开光翼关卡。使用顶端的关卡、Niagara、材质、骨骼网格体和动画序列标签切换编辑区。在「窗口」中可以停靠、拆分或弹出独立窗口。
2. 按 `Ctrl + 空格` 打开内容侧滑菜单。这里可以看到关卡、粒子系统、材质球、骨骼网格体及导入资源的预览。右击材质球选择「创建材质实例」。勾选需要覆盖的参数，清除勾选就恢复继承。也可以再创建子实例。
3. 从 Niagara 发射器标题的「…」菜单添加 Death 或 Collision 子发射器。在 Event Handler Properties 中设置源发射器、事件类型、生成数、随机生成开关、最小生成数、生命周期、颜色、大小和速度。
4. 在预览视口的「显示」菜单中开关环境和地板。材质、模型、动画和材质球使用高动态范围的庭院光照。Niagara 预览使用同一环境的色调映射背景。
5. 「文件 → 工程另存为」或 `Ctrl + Shift + S` 连接本机 `.swarmfx.json` 文件。底栏显示「已保存」后，可以交给命令行工具编辑。`Ctrl + S` 可立即保存。

**本机小图标**　已有 UE 安装的用户可以在「工具 → 加载本机 UE 小图标」中选择安装目录下的 `Engine` 文件夹。浏览器请求只读访问，SwarmFX 仅按固定清单读取 Slate 和 Niagara 的图标，并在本浏览器中缓存它们。找不到的图标使用内置图形。可在同一菜单清除缓存。左上角始终使用独立的 SwarmFX 标识。

## 文件、隐私与冲突处理

- 公共站点提供静态编辑器、使用指南、CC0 环境图和命令行下载。工程、草稿与导入的资源由本机保存。站点没有工程上传、云同步或模型推理接口。外部智能体的数据处理方式取决于所用服务及其配置。
- 未连接文件时，草稿使用本浏览器的 localStorage 和 IndexedDB。清理站点数据会删除本机草稿、图标缓存和最近连接。磁盘上的文件独立保留。不同域名、浏览器或示例的草稿互不共享。
- 连接后约 650 毫秒无编辑会自动写入。编辑器空闲时约每 1.2 秒检查文件变化，切回窗口也会检查。刷新后可从文件菜单重新连接。浏览器可能再次请求许可。只支持下载的环境可用「导入工程文件」和「下载工程」手工交换副本。
- 文件中包含可读的工程 JSON 和 `swarmfx.files` 内嵌资源。单文件上限 128 MiB。资源较大时使用「导出含资源的工程包」，旧版 `.flux.json` 和 `.flux.zip` 仍可导入。命令行使用 JSON 工程。
- 工具写入时检查 SHA-256 版本。CLI 先校验整批指令，再通过同目录临时文件替换，并保留前一份 `.bak`。网页有未保存编辑又检测到外部更改时会暂停覆盖。先另存副本，再重新载入磁盘版本，核对差异。此机制没有自动合并功能，避免多台设备同时写同一文件。

## 本机 CLI

需要 Node.js 22 或更新版本。可以单独[下载 swarmfx.mjs](https://vfx.swarming.cn/swarmfx.mjs)，对照 [SHA-256 清单](https://vfx.swarming.cn/checksums.txt) 后用 `node swarmfx.mjs` 执行。也可以从本站安装 npm 包，命令为 `swarmfx`。本项目没有向公共 npm 注册表发布源码。

```sh
npm install -g https://vfx.swarming.cn/swarmfx-cli.tgz
swarmfx init scene.swarmfx.json
swarmfx read scene.swarmfx.json --summary
swarmfx read scene.swarmfx.json --path /emitters/0
swarmfx catalog /fields
swarmfx catalog /production/actions
swarmfx details scene.swarmfx.json --id peach
swarmfx check scene.swarmfx.json
```

已有工程直接执行 `read`。新建的光翼示例可用下面的 `edits.json` 调整生成速率、创建材质实例并添加事件子发射器。处理其他工程时先检查 ID。

```json
[
  {"op":"set","id":"em1","values":{"rate":1800}},
  {"op":"materialInstance","parent":"rim","id":"warm","name":"MI_Warm","overrides":{"tint":"#ff7438","gain":2}},
  {"op":"eventHandler","create":true,"id":"sparks","source":"em1","event":"death","minimum":2,"values":{"eventCount":4,"eventLife":0.7}}
]
```

以下 PowerShell 示例从磁盘读取当前版本，先预检，再提交。遇到版本冲突需重新阅读工程并检查修改意图。

```powershell
$rev = (swarmfx read scene.swarmfx.json --summary | ConvertFrom-Json).revision
swarmfx apply scene.swarmfx.json --revision $rev --actions edits.json --dry-run
if ($LASTEXITCODE -eq 0) {
  swarmfx apply scene.swarmfx.json --revision $rev --actions edits.json
}
```

要还原最近一次 CLI 写入，请读取最新版本并使用 `swarmfx undo scene.swarmfx.json --revision <当前版本>`。`apply` 也可从标准输入接收操作数组或含 `revision` 和 `actions` 的对象。可用命令见 [examples/commands.json](examples/commands.json)。

## 与 Codex 等智能体协作

直接让智能体在工作目录运行 CLI 即可。需要 MCP 时，可按 [Codex MCP 文档](https://developers.openai.com/codex/mcp/) 注册标准输入输出服务，替换下面的本机路径。

```sh
codex mcp add swarmfx -- node "D:/VFX/swarmfx.mjs" mcp "D:/VFX/scene.swarmfx.json"
codex mcp list
```

服务绑定一个现有工程，不开启网络监听。`swarmfx_read`、`swarmfx_catalog`、`swarmfx_details`、`swarmfx_check` 用来读取工程与参数。`swarmfx_apply` 和 `swarmfx_undo` 需要当前磁盘版本。命令行和网页共用校验与编辑逻辑。

支持 WebMCP 的浏览器还提供当前页面的播放、时间定位、布局、截图和粒子回读。可从同一页面使用 `window.SwarmFX`，先调用 `read()` 再以返回的数字版本调用 `apply(actions, revision)`。页面数字版本与磁盘哈希属于不同的会话。文件选择和新授权由人通过浏览器完成。

## 构建和验证

```sh
npm ci
npm run build
npm start
```

打开 [本机编辑器](http://127.0.0.1:4917/)。服务只监听回环地址，端口可用 `PORT` 覆盖。Windows 可以双击 `Open-WebGPU.cmd`。本机服务会从本机安装目录读取已映射的小图标，只在回环地址返回的网页中使用，不会写入可发布的文件。

| 命令 | 内容 |
| --- | --- |
| `npm run lint` | 静态检查 |
| `npm test` | 工程、曲线、材质、事件、文件冲突、CLI 与 MCP 测试 |
| `npm run test:gpu` | 使用 Dawn 在本机 GPU 上执行计算、回读粒子、比较视口像素和检查缩略图 |
| `npm run package:local` | 生成含离线编辑器、命令行和工程源码的私有归档 |
| `npm run build:local` | 可选。读取本机 UE 源码配置和界面资源，产物只用于本机检查 |
| `npm run deploy` | 使用已授权的 Cloudflare 账户构建并发布白名单中的静态文件 |

公共构建仅发布 `web-dist`。`wrangler.jsonc` 将静态资源绑定到 `vfx.swarming.cn`。`public/_headers` 设置 COOP 为 `same-origin`、COEP 为 `require-corp`，启用跨源隔离。不要将本机专用构建、引擎源码、凭据、个人工程或私有归档部署到站点。

## 范围和参考

SwarmFX 是独立的浏览器特效编辑器。当前事件接收支持本系统内一层 Death 和 Collision 子发射器，尚不支持递归执行任意外部系统。材质实例支持标量、颜色及纹理覆盖。部分 UE 属性仅保存数据，原生 Shader、完整 Blueprint 和所有 Niagara 模块的执行语义尚未覆盖。浏览器工程使用自己的格式，不能直接作为原生 `.uasset` 加载。

- [Niagara、曲线与模块](NIAGARA-PARITY.md) · [材质、动画和 Sequencer](WORKSPACES.md) · [细节面板](DETAILS.md) · [多窗口](WINDOWS.md)
- [可选原生对照工具](native/README.md) 需要开发者自己的 UE 安装和相应授权。使用前运行 `npm ci --prefix native`。
- [Quadrangle Sunny](https://polyhaven.com/a/quadrangle_sunny) 由 Savva Zakharov 制作，按 [Poly Haven CC0](https://polyhaven.com/license) 分发。编辑器使用 Three.js、Lucide、fflate 和 simplex-noise，详见[第三方许可](https://vfx.swarming.cn/LICENSES.txt)。
