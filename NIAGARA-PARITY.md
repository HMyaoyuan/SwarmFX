# Niagara 原位编辑与源码对照记录

更新于 2026-12-24。本轮验证覆盖 WebGPU 编辑器的参数、曲线、动态输入和自定义 Module。**整套特效工作流尚未通过 1∶1 验收**。UE 5.9.0 用于读取源码与核对资源。原生编辑器交互和 CurveFloat 采样来自本机安装的 UE 5.8.0。本机没有启动已编译的 UE 5.9 编辑器。

## 先试这三个操作

1. 双击 `Open-Shared-Curves.cmd`，或打开[共享曲线与模块](http://127.0.0.1:4838/?example=shared)。第一层的 `Spawn Rate → SpawnRate → Random Range Float → Minimum → Float from Curve` 已经展开。直接在曲线上按中键插键、拖动白色选中点，或改下方「键数据」。左侧 `User.强度包络` 和右侧引用使用同一份数据。第一层将它乘 1800 作为随机下限，第二层乘 950 作为生成速率。两层的 `CurveIndex` 都链接到 `Emitter.NormalizedLoopAge`。
2. 在左边「用户参数」点 **＋**，搜索 `Vector`，按 Enter，在原行命名。F2 改名，Esc 取消当前文字编辑。也可以在「参数」页的 System、Emitter、Particles 分组添加相应作用域的变量，拖到兼容输入上。名称引用会跟随重命名。读写统计可帮助定位引用，仍在使用的参数会阻止删除。
3. 在第一层概览选择「写入粒子亮度」或「应用粒子亮度」。前者在 Particle Spawn 写 `Particles.亮度`，后者在 Particle Update 通过 `Gain` 读取。点 `Gain` 右边的输入菜单，搜索 `Float from Curve`，按 Enter。曲线直接出现在该行下面，索引默认用 `Particles.NormalizedAge`。通过「本地模块」可以检查、修改定义，或者创建自己的 Module。

[独立曲线示例](http://127.0.0.1:4838/?example=curves)把曲线保存在发射器内部。复制独立曲线时复制数据，复制 User 曲线输入时保留共享引用。两个示例地址各有独立自动保存槽，不覆盖主工程。要恢复示例初始内容，可在示例页导入 `examples/共享曲线.flux.json` 或 `examples/原位曲线.flux.json`。

## 曲线操作

| 操作 | 行为 |
| --- | --- |
| 中键、Shift 加中键 | 在光标处插键，或沿现有曲线插键 |
| 左键、Ctrl 加左键、框选 | 选键、切换多选、批量选键。Shift 拖动时约束方向 |
| 拖动切线、Alt 拖动 | 调整斜率，或独立调整一侧 |
| 右键、右键拖动、Alt 加中键拖动 | 插值菜单或平移。滚轮缩放，F 适配 |
| 0、1、2、3、4、5、6 | 智能自动、自动、用户、断开、线性、常量、展平。Ctrl 加 W 切换切线权重，浏览器可能拦截 |
| 上一个键、下一个键 | 未选中时两者都选当前曲线第一键。已选中时按方向跳转，跨通道时跳过空曲线 |
| 圆形加号、删除 | 空通道从 (0, 0) 开始。单键向后 1 个时间单位。选中中间键时取后一区间中点，末键按最后一段外推。删除作用于选中键 |
| 时间与数值吸附 | 时间按 10 帧每秒吸附，数值取最近的主或次网格线 |
| 模板 | 窄面板在右上角工具栏菜单中选择。向量或颜色曲线先选择通道，用 Ctrl 多选、Shift 连选。一次套用可一次撤销 |
| 曲线概览 | 只有明确点击「在曲线概览中显示」才跳到底部曲线工作区。行内调整不打开居中对话框 |

## AI 与人工操作共用工程

通过 `swarmfx_catalog` 读取 `parameterInputs`、`pipeline` 和 `production`，再用 `swarmfx_read` 获取实例 ID、工程和 revision。向 `swarmfx_apply` 提交同一 revision 和 actions。类型不符、作用域错误、失效引用或过期 revision 都会使整批失败。`swarmfx_inspect` 可回读粒子，`swarmfx_undo` 撤销上一批。目录快照在 `examples/commands.json`。

以下 actions 已在共享曲线示例中实际执行并撤销。第一条把中间键改为 0.8，第二条让粒子亮度按各自的归一化年龄使用这条曲线。

```json
[
  {"op":"curveKey","key":"User.强度包络.Curve","time":0.5,"value":0.8,"mode":"auto"},
  {"op":"instance","id":"em1","instance":"brightness","bindings":{"Gain":{
    "mode":"curve","channel":"User.强度包络.Curve",
    "index":{"mode":"parameter","path":"Particles.NormalizedAge"},"scale":1.2
  }}}
]
```

## 源码依据

下列类名和文件名可在 5.9.0 源码目录按名称定位。Web 代码位于本工程。

| UE 来源 | 已落地的行为与对应代码 |
| --- | --- |
| `StyleColors.cpp`、`StarshipStyle.cpp`、`StarshipCoreStyle.cpp`、`NiagaraEditorStyle.cpp`、`NiagaraEditorWidgetsStyle.cpp`、`EditorFontGlyphs.cpp` | `native/editor-profile.mjs` 提取 77 个颜色值、13 个画刷路径与尺寸、2 个字形编码。`native/appearance.mjs` 在本机读取实际图标和字体 |
| `NiagaraSystemToolkitMode_Default.cpp`、`NiagaraEditorCommands.cpp`、`SNodePanel.cpp` | `src/slate.js`、`src/graph-zoom.js`、`src/workbench.js` 使用面板顺序、快捷键、20 个离散缩放档位与适配规则 |
| `SNiagaraParameterPanel`、`FNiagaraSystemToolkitParameterPanelViewModel::AddParameter`、`FNiagaraEditorUtilities::GetWeightForItem`、`SItemSelector.h` | `src/parameters.js`、`src/niagara-search.js` 实现按命名空间建参、贴近按钮的菜单、搜索排序和行内改名 |
| `SNiagaraStackFunctionInputValue.cpp`、`UNiagaraStackFunctionInput` | `src/links.js`、`src/pipeline.js` 实现类型与阶段检查、链接、嵌套、复制、覆盖和重置。没有实现所有自动转换脚本 |
| `NiagaraDataInterfaceCurveDetails.cpp`、`SNiagaraCurveKeySelector.cpp`、`CurveEditorCommands.cpp`、`DefaultNiagara.ini` | `src/stack-curves.js`、`src/rich-curve.js`、`src/stack-curves.css` 实现原位展开、初始 5% 边距、按通道选键、模板与工具栏 |
| `RichCurve.cpp`、`CurveEvaluation.cpp`、`NiagaraDataInterfaceCurveBase.h`、`NiagaraDataInterfaceCurve.cpp` | `src/math.js`、`src/rich-curve.js`、`src/module-input.js` 实现自动切线、带权曲线、多根选择和 Module 输入的 128 点采样。没有复现所有优化和压缩模式 |
| `NiagaraTypes.h`、`NiagaraEvents.h`、`NiagaraDataInterfaceArrayImpl.h`、各 Curve 数据接口 | `src/user-schema.js`、`src/editor-profile.json` 包含结构字段、默认值、枚举序号、数组和曲线通道定义 |
| `NiagaraStackGraphUtilitiesAdapterLibrary.cpp` | 读取空发射器模板名称。Web 的模块语法、CPU 求值器和 WGSL 生成器由本项目实现，见 `src/modules.js`、`src/module-input.js`、`src/shaders.js` |

## 本次验证

- `npm run verify:ue59` 完成。53 项单元测试全部通过，无跳过。Dawn 在 RTX 5090 D 上完成 224 个粒子模拟与回读用例、59 个材质渲染与回读用例、41 个视口像素比较和 7 个预设出图检查。这些用例验证本工程的行为。
- 从 5.9 配置找到 8 条默认模板，两版对应资产的文件哈希一致。用 UE 5.8 命令行工程逐条采样 257 点，与 Web 分段插值比较，最大绝对误差为 1.33 × 10⁻⁷。这个误差没有计入粒子运行时的查找表采样。
- 网页实测包括菜单中搜索 Vector、行内命名及取消、随机上下限嵌套、中键插入与拖动、切线和模板、共享曲线两处键值一致、Module 的 Gain 切换、AI 改键和整批撤销。向量曲线同时选 X、Z 应用 Pulse Out，X、Z 各 3 键，Y 为 0 键，撤销后 3 条均为空。
- 5.9 发布清单中的 52 份所用 Slate 资源均完成文件校验。Niagara 内容核对 1,276 个文件，其中 1,157 个资产，和本机 5.8 比较有 972 个相同、185 个不同。完整清单可以在[本机对照页](http://127.0.0.1:4838/inventory)按路径、名称、验证层级检索。
- 本机原生对照使用单独的 5.8 测试工程。完成取样后将 SpawnRate 恢复到 4100，未保存原生资产。原生窗口可能仍显示未保存标记。

## 仍有的差异

- 本轮 Web 菜单提供 49 种用户参数，包括 17 种通用类型、11 种枚举、12 种数组、5 种曲线、4 种对象引用。System、Emitter、Particles 新建属性仅提供通用和枚举。已有 87 个预置字段、58 个内置可绑定输入键和 18 个标量动态输入入口。每个入口受作用域和维度限制。5.8 目录的 894 个未弃用脚本版本与 4,417 个输入声明仅用于核对范围。
- 模拟仍有简化。内置粒子通道保留 256 档采样，Module 曲线采用 128 点表。跨帧状态、随机数、智能自动切线、颜色渐变、完整数据接口、仿真阶段、任意 HLSL 和 UE 资产往返尚未逐项对齐。Web 支持嵌套深度上限 12，每个发射器最多 192 条独立曲线。
- 字体栅格化、控件间距、激活状态、快捷键和视口成像仍有差异。默认场景为项目自建，HDR 预览来自本机 5.8。材质、关卡、镜头、后期、Sequencer、导入和骨骼动画只覆盖部分操作。Houdini 只验证过自制 ASCII 点缓存，尚无 HDA 烹饪或 Houdini Engine 会话。
- 本机版把 UE 资源留在本机，归档只包含项目代码、生成配置、示例和独立网页。没有本地编辑器时会显示备用图标与字体。原生模式使用另一套独立的 5.8 编辑历史。

## 复验与打包

`npm ci` 后，`npm run build` 会在发现 UE 5.9 源码时重新提取配置。缺少源码时使用随附的配置。`npm test` 运行单元测试，`npm run test:gpu` 调用 Dawn。`npm run verify:ue59` 还需要本机原生编辑器和源码目录，配置见 [本机模式说明](native/README.md)。`npm run package:local` 重新构建单文件并逐文件回读校验 ZIP。
