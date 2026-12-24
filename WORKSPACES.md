# 光翼 · 关卡、材质与动画工作区

双击 `Open-Production.cmd` 或在本机服务打开 [光翼示例](http://127.0.0.1:4917/?example=production&workspace=sequencer)。这个示例用独立的浏览器存储项 `flux-production-v1`，不覆盖默认工程或共享曲线示例。不同端口、浏览器和文件地址各自保存。需要跨地址工作时，先导出工程包。`examples/光翼.flux.json` 保存了示例初始状态。

## 细节面板

双击 `Open-Details.cmd` 会打开带有点光源、材质和骨骼动画的独立示例。属性名、控制条件、WebGPU 支持范围和 UE 回读方式见 [细节面板说明](DETAILS.md)。

## 在同一个工程里编辑

1. 在关卡的大纲里选 `PointLight_Blue`。按 W、E、R 切换移动、旋转和缩放，Q 退出变换。三组吸附开关和档位相互独立。F 聚焦，F2 重命名。大纲可以按标签或类型排序，细节可以按属性名筛选，拖动两个面板的分隔线调整高度。
2. 打开「序列」，在底栏输入帧号。默认示例为 60 fps，三段镜头的起点分别是 0、180、330 帧。第 60 帧的蓝灯强度为 74.5，关闭序列后关卡基础值为 58。打开自动打键后编辑已有通道，或在属性旁点菱形创建第一帧。需要看到下面的通道时可以拖高面板、滚动轨道、折叠对象或收起镜头缩略图。
3. 点击关键帧在停靠栏输入时间和值，右键切换插值。拖动调整时间，显示曲线后还能上下拖动改值。点击动画片段修改入点、出点、倍速、偏移和方向。拖动片段两边修剪。点击镜头轨的摄影机开关可以离开锁定视角。缩略图按播放经过的区段从当前视口采集，未经过的区段暂时为空。工程变更会清空这份预览缓存。
4. 在「动画序列」中选 `Wing_L`，输入第 21 帧，在细节里改「骨骼旋转 Z」后按 S 或点「设置关键帧」。变换保存为独立叠加轨，播放、拖动或切换骨骼前请先打键保留当前修改。选中关键帧后可移动或删除。右下角资产浏览器用于切换本关卡网格和模型内的动画片段。未放入关卡的样例须先点「添加到当前关卡」。骨骼网格体工作区另有变形目标预览，滑杆只作用于预览实例。
5. 在材质文档的空白处点右键搜索表达式。从引脚拖到空白处可以搜索后自动接线，Alt 单击断线。右键节点可单独预览、转换常量和参数、断开链接或复制。Shift+空格预览悬停节点。统计数据停靠于图表底部。图表编辑会实时作用到工程，单节点预览不会改动输出接线。

## 键盘

- 材质图按住按键并在空白处单击。1 至 4 建常量，S 和 V 建标量和向量参数，A、M、D、E、L 为加、乘、除、幂、插值，I 建 If，N 建 Normalize，O 建 OneMinus，B 建 BumpOffset，P、T、U 为 Panner、TextureSample、TextureCoordinate，R 建 ReflectionVectorWS，Shift+R 建转接节点，F 建 MaterialFunctionCall。
- Sequencer 先点时间尺或轨道。空格切换播放，J、K、L 控制反放、暂停和正放，左右键逐帧，Shift 配合左右键跳 5 帧，逗号和句号跳键，Shift+M 切换标记，方括号设定播放区间，A 重置视图，F 缩放到关键帧，Ctrl 加滚轮缩放。S 为选中 Actor 的变换打键，Shift+W、E、R 分别对应位置、旋转、缩放。选中通道后 Enter 打键，选中键后 0 至 5 切换插值，Ctrl 加左右键移动一帧。
- 动画预览有独立时间，不会拖动关卡播放头。空格播放，左右键逐帧，Home 和 End 到两端。速度档位从 0.1 倍到 10 倍。

## 自动化与数据

`window.SwarmFX.workspace('sequencer')` 打开关卡底部的 Sequencer，读回状态为 `mode=level` 和 `drawer=tracks`。其他模式为 `level`、`material`、`mesh`、`animation` 和 `niagara`。在动画编辑器里 `playback` 操作当前片段。WebMCP 使用相同的编辑和撤销路径。先读取 `swarmfx_catalog` 和 `swarmfx_read`，用返回的 revision 调用 `swarmfx_apply`。完整命令样例见 `examples/commands.json`。

```js
const editor = window.SwarmFX
editor.workspace('sequencer')
const {revision} = editor.read()
editor.apply([
  {op:'cameraCut', id:'close', time:3},
  {op:'markFrame', time:1.5},
  {op:'playbackRange', start:1, end:7},
  {op:'animationSection', id:'wing', clip:0, start:0, end:8, rate:1.25, offset:0, reverse:false},
  {op:'boneKey', id:'wing', clip:0, bone:'Wing_L', time:0.35, transform:[0,0,0,0,0,31,1,1,1]}
], revision)
editor.playback({time:3.1, playing:false})
```

时间单位为秒。骨骼变换数组按局部平移 XYZ、旋转 XYZ、缩放 XYZ 排列，单位为厘米、度和比例，使用导入模型的局部轴。材质输入可以引用 `节点ID.r`、`.g`、`.b` 或可用的 `.a`。函数选择写入 `fn`，未连接的输入默认值可在 `constants` 覆盖。摄像机同帧插入会替换原切换，同一对象动画片段不能重叠，片段包含开始帧并排除结束帧。移除 Actor 时会一并删除其动画、骨骼和镜头绑定。

## 源码依据和验证范围

`native/workspace-profile.mjs` 由构建脚本调用。若本机设置了 `UE59_ENGINE`，它应指向引擎的 Engine 目录。找不到源码时使用随包的 `src/workspace-profile.json`。下列路径相对该 Engine 目录。

| 范围 | 核对位置 | 本次采用的内容 |
| --- | --- | --- |
| 关卡 | `Config/Layouts/DefaultLayout.ini`、`Source/Editor/LevelEditor/Private/SLevelEditor.cpp` | LevelEditor_Layout_v1.8 的打开区域及分割系数 |
| 材质 | `Source/Editor/MaterialEditor/Private/MaterialEditorModes.cpp`、`MaterialEditorActions.cpp`、`Config/BaseEditorPerProjectUserSettings.ini` | v17 布局、右侧调色板、建节点快捷键、悬停预览 |
| 材质表达式 | `Source/Runtime/Engine/Public/Materials/MaterialExpression*.h`、`Source/Runtime/Engine/Private/Materials/MaterialExpressions.cpp` | 部分端口、常量和计算规则。另核对本机 5.8 中四种材质函数资产的构成 |
| 网格与动画 | `Source/Editor/SkeletalMeshEditor/Private/SkeletalMeshEditorMode.cpp`、`Source/Editor/AnimationEditor/Private/AnimationEditorMode.cpp`、`AnimationEditorCommands.cpp`、`Source/Editor/Persona/Private/AnimViewportPlaybackCommands.cpp` | v5、v1.5 停靠位置、播放档位和 S 键 |
| 骨骼与环境 | `Source/Editor/AnimGraph/Private/AnimPreviewInstance.cpp`、`Source/Editor/AdvancedPreviewScene/Private/AdvancedPreviewScene.cpp` | 相对基础姿势的变换层、独立地板与环境显示 |
| 序列 | `Source/Editor/Sequencer/Private/SSequencer.h`、`SequencerSettings.cpp`、`SequencerCommands.cpp`、`Source/Editor/MovieSceneTools/Private/MovieSceneToolsUserSettings.cpp` | 250 像素大纲、帧号、跳帧、键位、自动打键条件、128×72 缩略图 |
| 切镜与动画片段 | `Source/Runtime/MovieSceneTracks/Private/Tracks/MovieSceneCameraCutTrack.cpp`、`Sections/MovieSceneSkeletalAnimationSection.cpp` | 同帧切换、片段时间范围、速率和偏移 |

验证命令为 `npm run verify:ue59`。单独执行 `npm test`、`node tests/material-gpu.mjs` 和 `node tests/stage-gpu.mjs` 可复测工程往返、表达式绘制与视口像素差异。WebGPU 差分证明属性影响画面，不能证明与 UE 渲染逐像素一致。布局应用了浏览器最小面板宽度。原生字体、图标和环境图依赖本机已有的素材服务，压缩包不包含引擎资源。

当前范围含 49 种图表节点类型，含输出。函数调用仅接入 MakeFloat2、MakeFloat3、VectorLength、SmoothStep。其余材质函数、完整类型推导、Substrate、原生着色器编译和错误诊断尚未覆盖。动画叠加以模型实例和片段索引保存，未实现 Control Rig、动画蓝图、重定向或完整变换混合。Sequencer 仍与工程共用时长和帧率，未覆盖多层子序列、镜头混合及全部轨道。未做原生编辑器逐控件、逐帧对照。
