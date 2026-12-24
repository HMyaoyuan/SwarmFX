# 本机 Niagara 工作台

## 启动和关闭

在已配置的电脑上双击项目根目录的 `Open-Niagara.cmd`。它在本机启动专用 UE 5.8 编辑器、信令服务和 WebGPU 工作台，默认打开 [原生编辑器](http://127.0.0.1:4838/ue)。点击 UE 窗口右上角的关闭按钮可退出并停止配套服务。关掉浏览器标签页只断开画面。浏览器重连失败时重新打开页面。

也可以在串流编辑器退出后直接打开 `E:/UEWork/FluxNiagara58/FluxNiagara58.uproject`。双击模式在桌面运行，不监听 AI 转换任务。两种模式共享本机资产。避免同时用两个编辑器改写同一个工程。浏览器会保留系统级键位，需原生文件选择器、多个显示器、无视频压缩的画面或完整快捷键时请用桌面模式。

- [本机 WebGPU 工作台](http://127.0.0.1:4838/) 的「UE 5.8」菜单可从当前工程生成新资产，切换到上次生成的系统或序列，或打开索引。新建的原生资产保存在 `/Game/Flux`，同名资产会追加编号。WebGPU 工程可通过「文件 → 下载工程文件」保存。换浏览器或来源时请先导出。
- [本机索引](http://127.0.0.1:4838/inventory) 可按名称、输入、类型、路径和版本搜索。离线打开 `E:/UEWork/FluxNiagara58/Audit/Inventory.html` 也能使用。数据取自当前安装的引擎。命令和面板来自 C++ 声明，脚本元数据来自编辑器审计。标为「原生」的项目没有确认独立版等价实现。「部分」仅表示有对应功能。索引不是通过率，也没有逐一编译测试这些脚本。
- 在原生窗口中使用「内容侧滑菜单 → Flux」可找到星涡核心、脉冲装置的系统和序列，以及预览关卡 Preview。双击系统，选择发射器中的 Emitter State 或 Particle State 编辑生命周期。预览下方「本地模块」中可使用 UE 原生图表创建模块。在原生 Sequencer 打开序列，拖动播放头检查生命周期。若 Sequencer 覆盖了主窗口，可以关闭它的标签。
- 本机模式使用 [Epic Pixel Streaming Infrastructure](https://github.com/EpicGames/PixelStreamingInfrastructure) 的 UE 5.8 前端和信令包。编辑器由本机 Unreal Engine 执行，独立页由 WebGPU 或 CPU 兼容后端执行。浏览器串流会有视频缩放、延迟和压缩，系统弹窗不一定进入画面。端口 4838 和 4898 只监听 IPv4 回环。切勿改成公网服务。接口可以控制当前专用 UE 实例，本机其他进程可能访问，使用结束请关闭 UE。

## AI 与自动化

在本机 WebGPU 工作台，AI 可通过 WebMCP 工具 `swarmfx_native_search` 查询本机模块，通过 `swarmfx_native` 执行 `status`、`asset`、`sequence`、`convert`。仅在用户要求创建资产时调用 convert。它会创建新的原生资产并保留原始 JSON 与转换报告。运行时工具名字可能带浏览器生成的后缀。无 WebMCP 时同一工作台也有 JavaScript 接口。

```js
const studio = window.SwarmFX
const state = studio.read()
const match = (await studio.nativeSearch("PointAttractionForce"))
  .find(m => m.path === "/Niagara/Modules/Update/Forces/V2/PointAttractionForce")
if (!match) throw Error("未安装此模块")
const report = await studio.native("convert", [{
  id: state.selected, path: match.path, stage: "particleUpdate", version: "1.0",
  inputs: {"Attraction Strength": 35, "Attraction Radius": 420}
}])
console.log(report.asset, report.sequence, report.notes)
```

附加原生模块目前限于索引中未弃用、目录与阶段匹配的脚本。支持 emitterUpdate、particleSpawn、particleUpdate 以及布尔、整型、浮点、向量和线性颜色等静态值。每次最多 64 个额外模块。各脚本还有静态开关、依赖顺序和特定上下文，能被索引并不保证能在某个发射器编译。已实测上述引力例子。使用前检查报告与 UE 编译消息。没有任意 Python 执行入口。

## 转换范围

转换器将发射器、循环、定时、生成率、爆发、寿命、部分发射形状与力、精灵和条带等映射到引擎模块，并在 Level Sequence 中生成可生成演员、组件及 Niagara 生命周期轨道。数值按编辑器单位近似换算。星系近似用圆盘，烟雾与未支持渲染器近似用精灵，渐变暂用代表色。WebGPU 自定义脚本、动态输入、曲线、材质、流体、碰撞、可扩展性、镜头及其他属性关键帧不能完整迁移。原生资产修改不会自动回写 WebGPU 工程。原生 Niagara 图表、渲染器和数据接口在 UE 中编辑。

`Saved/FluxLast.json` 保存最近一次导入记录。`Saved/FluxInbox` 保留提交的源工程和对应报告，可能含纹理等项目资料。`Saved/Stream.log` 是本机 UE 日志。原生引擎、引擎源码、导出的审计数据和生成的 UE 资产都留在本机。

## 复现与验证

需要 Node.js 22 或更高版本和已授权安装的 UE 5.8 编辑器。`UE58_ENGINE` 默认为 `D:/Program Files/Epic Games/UE_5.8/Engine`，`FLUX_PROJECT` 默认为 `E:/UEWork/FluxNiagara58`。更换电脑时请将后者指向独立的新目录，启动器会安装本项目的 Python 脚本。初次启动要安装 npm 依赖。已交付的本机工程包含实际资产与关卡，单独的源码包仅附带转换器和示例工程数据。

在源码根目录依次运行 `npm ci`、`npm --prefix native ci`、`npm run build`、`npm run native`。后续 `npm run native:audit` 可在关闭 UE 后重建本机索引。运行 `npm test` 校验模型、生命周期、曲线、可扩展性和转换参数。运行 `npm run test:gpu` 测试 Dawn 与 GPU 读回。

已安装的 UE 可用 `UnrealEditor-Cmd.exe` 加专用工程路径、`-RenderOffscreen`、`-NoP4` 和 `-ExecutePythonScript=<绝对路径>` 运行本目录的 `verify.py` 检查序列挂接和区间。`preview.py` 在专用工程内首次建立 Preview 地图并检查播放时的绑定。转换器借助完整编辑器环境，需要 Slate。独立站点不提供本机接口。


## UE 5.9 源码对照与回归验证

在项目目录执行 `node native/editor-profile.mjs` 可重新生成编辑器配置。运行 `python native/fetch_niagara59.py --slate` 只补齐当前界面引用的图标与字体，来源为本机发布版的依赖清单。命令拒绝覆盖已有的不同文件。默认从 `UE59_SOURCE` 下的 Engine 目录获取清单，自定义路径时将 `UE59_ENGINE` 设为同一 Engine 目录。本机工作台在 127.0.0.1 的 4841 端口提供这些资源，仅接受本机指定工作台来源的读取请求。启动时优先读 5.9 文件，缺失时回退到 5.8 安装目录。跨机器打开的单文件使用内置备用图标和系统字体。

本机清单可从 WebGPU 工作台右上角的 UE 5.8 菜单打开，也可以直接打开 `E:/UEWork/FluxNiagara58/Audit/UE59.html`。搜索名称、路径或参数，按分类和验证层级筛选，展开查看源文件、行号和证据。可导出筛选后的 JSON。该报告保存在本机，普通站点不携带引擎资产或清单。

在仓库根目录运行 `npm run verify:ue59` 会使用独立命令行工程加载已安装的 UE 5.8 Niagara 内容，记录重定向，采样原生曲线，执行静态检查、单元测试、Dawn 绘制与回读，随后重新生成对照表。`UE59_SOURCE` 默认指向 `E:/UEWork/UnrealEngine-5.9.0-release`。`UE58_ENGINE` 是已安装的 5.8 Engine 目录。`FLUX_PROJECT` 是本机桥接工程目录，`FLUX_AUDIT_PROJECT` 可指定单独的采样工程目录。首次缺少 5.8 脚本签名时，建议关闭桥接编辑器再运行 `npm run native:audit`。如本地 5.9 发布源码缺少 Niagara 插件内容，可使用 `python native/fetch_niagara59.py` 按所持发布版的官方依赖清单补齐。脚本会拒绝覆盖与清单不一致的现有文件。

UE 5.9 文件通过内容校验、类声明或宏识别，仅说明该文件或声明存在。只对哈希相同的资源附加 5.8 脚本签名。源码扫描不是运行时注册表，也未对未编译的 5.9 执行图像或行为差分。Web 运行用例和 UE 逐项等价验收分开统计。三维场景、原生材质、用户模块或所有关键帧无法通过桥接完整往返转换。Houdini 只验证了自制 ASCII 交换样本。没有 HDA 烹饪、Houdini Engine 会话或全格式兼容性验证。
