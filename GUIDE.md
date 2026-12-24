# SwarmFX 操作与开发指南

面向特效师的 WebGPU 编辑器。在浏览器里搭建粒子系统、材质、关卡和动画，使用本机工程文件与 Codex 或其他智能体协作。

[打开编辑器](https://vfx.swarming.cn/) · [光翼关卡](https://vfx.swarming.cn/?example=details&workspace=level) · [三窗格示例](https://vfx.swarming.cn/?example=docking&workspace=level) · [本机文件和智能体指南](https://vfx.swarming.cn/guide/)

## 让 AI 制作工程

请将[纯文本工作说明](https://vfx.swarming.cn/llms.txt)交给智能体。默认用本机 CLI 或当前已经绑定目标文件的 stdio MCP。制作、保存和逐帧检查都无需启动网页、UE 或操作系统文件选择框。只有原作仅存于浏览器草稿中时，才需要人先将它另存为本机工程。

可在工作目录执行 `npm install --prefix .swarmfx-tools --no-save --no-package-lock --ignore-scripts --no-audit --no-fund https://vfx.swarming.cn/swarmfx-cli.tgz`，随后用 `node .swarmfx-tools/node_modules/swarmfx-cli/swarmfx.mjs` 代替下文的 `swarmfx`。新作先运行 `init shot.swarmfx.json --preset basic`，已有作品先运行 `read shot.swarmfx.json --summary`。`catalog` 默认是索引，`catalog --all` 和[在线指令目录](https://vfx.swarming.cn/catalog.json)提供完整数据。`catalog /limits` 列出数量上限，`catalog /workflow/sequenceExample` 给出可直接用于 basic 的示例操作数组。

```sh
swarmfx render shot.swarmfx.json --time 0.5,1,1.5 --out review.png
swarmfx render shot.swarmfx.json --frame 60 --camera cine --out frame-60.png
swarmfx render shot.swarmfx.json --view particles --time 1 --out particles.png
```

`check` 检查文件结构和资源引用。`render` 复用编辑器的 WebGPU 粒子、Level 和后处理管线。默认跟随当前关卡 Sequencer 的镜头切换，也可以指定摄影机 ID 或 `--camera editor`。粒子模式仅渲染粒子通道。传入 1–12 个采样点，多帧会被拼在一张 PNG 中。输出文件须使用新名称。可设置每帧的 `--width` 和 `--height`。JSON 报告包含镜头、粒子槽、0–1 屏幕坐标下的物体原点以及近白和近黑像素百分比。原点不代表整个物体的可见性，亮部占比也不能代替查看实际画面。

本机渲染需要可用的 WebGPU 适配器。npm 安装包声明了可选原生依赖。单独下载脚本时，在同目录安装 `webgpu@0.6.2` 和 `@napi-rs/canvas@0.1.80` 可启用渲染。新建、编辑和结构校验只需要 Node.js。单文件资源可使用 `swarmfx import shot.swarmfx.json --file model.glb --id model1 --revision HASH --dry-run`，正式导入后再用 actor 指令放入关卡。`import` 只在 CLI 中可用，MCP 的读写范围始终是绑定的工程。

## 在系统概览里混排模块

[打开混排示例](https://vfx.swarming.cn/?example=stack&workspace=niagara)。从「系统概览」中拖动模块，指向一行上半部或下半部会在对应一侧显示插入线。放到阶段标题会插到首位。内置模块和暂存区实例共用顺序，细节面板的上移、下移按钮也能越过另一类模块。按住 Ctrl 或 Command 拖动可以复制实例。跨发射器时独立曲线随模块复制，User 曲线仍引用原参数。

例子里，大场、SpriteSize、小场和 Color 交错排列。将「粒径 · 跟随能量」拖到 SpriteSize 之前，后面的赋值会覆盖前面的粒径修改。把加速度放到 Solve Forces and Velocity 之后会错过当前解算，点击警告即可移回解算前。可撤销、重做和保存。请用 1.4.0 或更新版读写混排工程。

```sh
swarmfx init mixed.swarmfx.json --preset stack
swarmfx stack mixed.swarmfx.json --emitter em1
swarmfx catalog /stack
```

`stack` 的 `hosts[].order` 按阶段给出行标识。用 `[{"op":"stackMove","id":"em1","instance":"body","before":"size"}]` 调整位置，或用 `{"op":"stackMove","id":"em1","key":"size","before":"script-body"}` 移动内置模块。也可以指定 `after`、目标发射器 `to`，以及 `copy:true` 和新实例 ID `as`。

暂存区勾选「生成和更新」后，脚本可在所属范围的两个阶段间移动。也可在模块定义中声明 `usages`。不兼容的阶段、固定状态行、渲染器与事件接收栈不参与混排。同一发射器中，每种传统内置模块仍是单个配置，跨发射器遇到同名配置会阻止覆盖。需要重复的卷动、大小、颜色等可用多实例模块。

实现依据为 UE 5.9 的 `NiagaraStackScriptItemGroup.cpp` 中的 `CanDropEntriesOnTarget` 和 `GetTargetIndexForTargetEntry`，以及 `NiagaraStackGraphUtilities.cpp` 的 `MoveModule`。SwarmFX 使用自己的工程格式和解析式粒子解算。

## 在原发射器上精修

[单发射器样例「潮汐」](https://vfx.swarming.cn/?example=layered&workspace=niagara) 在一个发射器里叠加两层动态卷动，分别控制主流和细扰动。寿命权重决定颗粒轻重，`User.Energy.Curve` 按年龄联动大小、颜色和发光。镜头时间上的亮度、粒径和大场强度依次在 108、约 112 和 118 帧到达局部峰值。

```sh
swarmfx init tide.swarmfx.json --preset layered
swarmfx stack tide.swarmfx.json --emitter em1
swarmfx stack tide.swarmfx.json --emitter em1 --instance light
swarmfx catalog /layers/example
swarmfx render tide.swarmfx.json --around 108 --compare em1/grain --width 480 --height 270 --out grain.png
```

在 Particle Update 的加号菜单中可以重复添加 Curl Noise Force 等模块。实例可命名、注释、复制和排序。复制时私有曲线独立，公开的 User 曲线保留引用。展开 User 曲线，在下方可以跳到使用它的模块。点击 A/B 临时旁路一层，Esc 恢复。标量旁的菱形可以把常量转成时间曲线。逐帧走到目标帧即可打键，现有时间键可直接修改或删除。

智能体先读 `stack` 和 `catalog /layers`。用 `layer` 指定稳定的 `instance`、`type` 和艺术用途。粒子年龄曲线用 `curves.Envelope` 等输入，时间曲线写成 `{"frames":[[0,0],[18,1],[24,0]]}`，按项目帧率转为秒。只改一个键可以提交 `[{"op":"layerKey","id":"em1","instance":"light","input":"Intensity","frame":108,"value":3.25}]`。用 `at` 指定归一化年龄等曲线横坐标。共享曲线用 `curveKey` 显式修改。

`apply --dry-run`、`check` 和 `stack` 会提示相似的生成条件、相同的卷动场、未开启的解算和共享曲线的使用者。先核对每个发射器是否有独立职责，再决定分层。`--around` 取当前帧和前后各两帧，边界处截断。`--compare` 左列为完整画面，右列仅旁路选中实例。两次采样不改写工程。`changedPct` 是任一 RGB 通道相差至少 4 个 8 位色阶的像素占比，艺术判断要看实际画面。

卷动层使用解析单纯形噪声旋度。FieldVelocity 和 FieldOffset 使用粒子局部单位，NoiseFrequency 为局部单位的倒数，NoiseStrength 乘 0.01 后参与加速度。各层叠加后做解析位移解算。旧工程原有的 noise 模块保留旧算法，新增实例走新模块。该实现没有逐步积分粒子历史，也不保证与 UE 逐像素一致。

## 检查粒子和渲染 Sequencer 视频

[脉冲核心示例](https://vfx.swarming.cn/?example=impact&workspace=sequencer)有两个镜头、六个发射器和两层可编辑的冲击波。CLI 1.2 可以创建同一工程。

```sh
swarmfx init scene.swarmfx.json --preset impact
swarmfx render scene.swarmfx.json --time 2.6 --output impact.png
swarmfx inspect scene.swarmfx.json --time 2.7 --particles --performance
swarmfx render scene.swarmfx.json --range 0:6 --fps 60 --width 1280 --height 720 --output demo.mp4
```

时间区间左闭右开。上例导出 360 帧无声 H.264 视频，默认遵循关卡的镜头切换。可以用 `--camera ID` 锁定机位。宽高为 64–1920 的偶数，帧率为 1–240 的整数，省略时用工程帧率。MP4 通过管道交给本机 FFmpeg，需支持 libx264。可将其加入 PATH，或将 `SWARMFX_FFMPEG` 设置为文件绝对路径。已安装的本地 @ffmpeg-installer/ffmpeg 和 Windows 下 PATH 中 Python 的 imageio-ffmpeg 可作为后备。SwarmFX 不分发编码器，不会覆盖同名文件。

`inspect` 从粒子状态缓冲区读出局部坐标、尺寸、颜色和归一化年龄。支持 `--frame`、`--emitter ID`、`--samples 0` 到 `--samples 8`。`drawable` 只筛选正尺寸和正透明度，是否入镜仍要看 PNG。`--performance` 单独测量完整粒子通道，含首次绘制开销，排除关卡与编码。支持 timestamp-query 的设备还会给出各发射器的 GPU 计算时间和粒子绘制时间。分辨率有限，极短的通道可以显示为零。单帧结果不能用来推算稳定帧率。`swarmfx_inspect` 通过 stdio MCP 提供同一检查。MP4 仅由 CLI 写入。

通过 `catalog /workflow/shockwaveExample` 获取可直接试写的示例。`shockwave` 在活动关卡生成普通球体、材质图和三条可编辑轨道。`RefractionMethod` 可选择折射率、从 F0 推导折射率、像素法线偏移或二维偏移。关卡渲染按场景深度抑制前景采样，累加屏幕偏移后读取场景颜色，越界保留原像素。屏幕外和被遮挡的颜色无法恢复。独立粒子通道不包含场景折射。

## 特效师快速上手

[新建默认工程](https://vfx.swarming.cn/?new=default)，或在任一工作区选择「文件 → 新建默认工程」。确认名称后，工程会从基础发射器、预览关卡、灯光、摄影机和两份材质开始。要在原工程里添加场景，请使用「新建关卡」。

按 Ctrl+S 保存到本机。新建时会断开已保存的文件，浏览器草稿可通过「文件 → 切换到上个草稿」找回。只保留上一个草稿，重要工程请另存到磁盘。

建议在支持 WebGPU 的桌面 Chrome 或 Edge 上使用。硬件加速和文件读写能力取决于浏览器、驱动和系统授权。

1. 打开光翼关卡。使用顶端的关卡、Niagara、材质、骨骼网格体和动画序列标签切换编辑区。在「窗口」中可以停靠、拆分或弹出独立窗口。
2. 按 `Ctrl + 空格` 打开内容侧滑菜单。这里可以看到关卡、粒子系统、材质球、骨骼网格体及导入资源的预览。右击材质球选择「创建材质实例」。勾选需要覆盖的参数，清除勾选就恢复继承。也可以再创建子实例。
3. 从 Niagara 发射器标题的「…」菜单添加 Death 或 Collision 子发射器。在 Event Handler Properties 中设置源发射器、事件类型、生成数、随机生成开关、最小生成数、生命周期、颜色、大小和速度。
4. 在预览视口的「显示」菜单中开关环境和地板。材质、模型、动画和材质球使用高动态范围的庭院光照。Niagara 预览使用同一环境的色调映射背景。
5. 「文件 → 工程另存为」或 `Ctrl + Shift + S` 连接本机 `.swarmfx.json` 文件。底栏显示「已保存」后，可以交给命令行工具编辑。`Ctrl + S` 可立即保存。

**本机小图标**　已有 UE 安装的用户可以在「工具 → 加载本机 UE 小图标」中选择安装目录下的 `Engine` 文件夹。浏览器请求只读访问，SwarmFX 仅按固定清单读取 Slate 和 Niagara 的图标，并在本浏览器中缓存它们。找不到的图标使用内置图形。可在同一菜单清除缓存。左上角始终使用独立的 SwarmFX 标识。

## 特效资源

[母材质](https://vfx.swarming.cn/?library=masters) · [实例](https://vfx.swarming.cn/?library=variants) · [烟雾与火焰](https://vfx.swarming.cn/?library=fire) · [噪声与流场](https://vfx.swarming.cn/?library=field)

按 `Ctrl + 空格` 打开内容侧滑菜单，点「特效资源」。内置 105 张贴图、13 个可编辑的母材质和 19 个实例。单击选择，双击执行当前高亮操作，右击可下载原图或创建材质实例。支持在全部分组中搜索中文、英文和资产名。

- **给粒子换图**　在 Niagara 选中发射器，进入「渲染器 → 特效贴图」。选择素材并点击「用于…」，会将该发射器切换为精灵并采用推荐的叠加或透明混合。WebGPU 加载原图并做双线性采样，CPU 和载入期间使用内嵌的兼容遮罩。数据贴图用红通道作为精灵遮罩。
- **搭建材质**　将贴图拖到材质图，或在 Texture Sample 细节里选「特效贴图」。用 A 读取烟雾、刀光等轮廓，用线性 R 读取噪声或渐变。Flow 的 RG 是以 0.5 为中心的双向流场。每张卡片标有分辨率和通道。
- **制作实例**　打开 `M_FX_Master` 或 `M_FX_MasterAlpha`，创建实例。主图通道参数 0 表示 A，1 表示 R。可分别调整主图、遮罩、RG 扭曲和溶解噪声的平铺及速度，设置亮边、颜色和透明度。实例中的纹理按钮可直接替换参数，取消覆盖可恢复继承。平面特效支持「显示 → 深色特效背景」。
- **序列帧**　`M_FX_Flipbook` 自带一张 4×4 冲击波图集。播放顺序从左上角逐行向右。替换自己的透明图集后可调整行列数、帧率和起始帧。直接将图集作为普通精灵使用会显示整张图，动画请用序列帧材质。
- **组合效果**　关卡选中网格体或 Niagara 对象，点击资源面板中的「应用到…」。Niagara 对象材质影响该对象在关卡中的全部粒子层。Niagara 单独预览使用发射器自己的精灵贴图。
- **带走工程**　网站按分组读取同域资源包，加入工程时自动收集贴图和父材质。保存的 `.swarmfx.json` 和工程 ZIP 内含用到的 PNG。重复添加会复用现有资源，保留已编辑的值。

运行 `swarmfx catalog /vfx` 查询键名和操作示例。以下批次为默认工程加入蓝焰实例、替换主图、调整发光并将烟雾分配给一个发射器。实际操作前先读工程确认 ID。网页脚本应使用 `await window.SwarmFX.apply(actions, revision)` 等待资源载入。

```json
[
  {"op":"vfx","target":"material","key":"BlueFire"},
  {"op":"vfx","target":"sample","key":"flame_03","material":"sfx_mat_BlueFire","node":"mainTex"},
  {"op":"materialOverride","id":"sfx_mat_BlueFire","node":"gain","value":5},
  {"op":"vfx","target":"sprite","key":"smoke_07","emitter":"em1"}
]
```

[Kenney Particle Pack](https://kenney.nl/assets/particle-pack) 的 80 张原图与 [RPicster](https://github.com/RPicster/Godot-particle-and-vfx-textures) 的 12 张原图按 CC0 提供。其余 13 张由本项目生成，包括 6 张可平铺的噪声与流场、6 张遮罩或渐变以及 1 张序列图集。材质图由 SwarmFX 实现，不包含 UE 的二进制材质资产。可查阅[来源、许可与重建说明](resources/vfx/CREDITS.md)。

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
swarmfx catalog /vfx/examples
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

服务绑定一个现有工程，不开启网络监听。`swarmfx_read`、`swarmfx_stack`、`swarmfx_catalog`、`swarmfx_details`、`swarmfx_check` 用来读取工程与参数。`swarmfx_apply` 和 `swarmfx_undo` 需要当前磁盘版本。`swarmfx_render` 可以通过 `{"times":[0.5,1,1.5]}` 直接返回 PNG 和每帧数据。命令行和网页共用校验与编辑逻辑。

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
| `node build-vfx.mjs` | 从归档原图离线重建特效资源，核对来源并生成 PNG 哈希清单 |
| `npm run package:local` | 生成含离线编辑器、命令行和工程源码的私有归档 |
| `npm run build:local` | 可选。读取本机 UE 源码配置和界面资源，产物只用于本机检查 |
| `npm run deploy` | 使用已授权的 Cloudflare 账户构建并发布白名单中的静态文件 |

公共构建仅发布 `web-dist`。`wrangler.jsonc` 将静态资源绑定到 `vfx.swarming.cn`。`public/_headers` 设置 COOP 为 `same-origin`、COEP 为 `require-corp`，启用跨源隔离。不要将本机专用构建、引擎源码、凭据、个人工程或私有归档部署到站点。

## 范围和参考

SwarmFX 是独立的浏览器特效编辑器。当前事件接收支持本系统内一层 Death 和 Collision 子发射器，尚不支持递归执行任意外部系统。材质实例支持标量、颜色及纹理覆盖。部分 UE 属性仅保存数据，原生 Shader、完整 Blueprint 和所有 Niagara 模块的执行语义尚未覆盖。浏览器工程使用自己的格式，不能直接作为原生 `.uasset` 加载。

- [Niagara、曲线与模块](NIAGARA-PARITY.md) · [材质、动画和 Sequencer](WORKSPACES.md) · [细节面板](DETAILS.md) · [多窗口](WINDOWS.md)
- [可选原生对照工具](native/README.md) 需要开发者自己的 UE 安装和相应授权。使用前运行 `npm ci --prefix native`。
- [Quadrangle Sunny](https://polyhaven.com/a/quadrangle_sunny) 由 Savva Zakharov 制作，按 [Poly Haven CC0](https://polyhaven.com/license) 分发。编辑器使用 Three.js、Lucide、fflate 和 simplex-noise，详见[第三方许可](https://vfx.swarming.cn/LICENSES.txt)。
