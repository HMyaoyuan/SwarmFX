# 细节面板与属性验证

双击 `Open-Details.cmd`，或打开[本机独立示例](http://127.0.0.1:4838/?example=details&workspace=level)。这一页使用独立存储，默认选中 PointLight_Amber。使用普通启动器时端口为 4917，使用 UE 桥接服务时端口为 4838。两个端口的浏览器存储相互独立。

## 在编辑器里复查

1. 在大纲选中点光源。细节顶部选择 Actor 自身时同时显示组件和 Actor 的属性。选择子项 PointLightComponent 后单独显示组件属性。拖动组件树下方分隔线改变高度，拖动属性名与数值之间的竖线改变列宽。
2. 点开「光源」，从底部小箭头展开高级属性。搜索支持中文、英文和原始属性名，搜索期间也会显示高级行。将光标停在属性名上可以查看 UE 声明文件、行号、键和默认值。筛选图标可只看修改项，弯箭头可恢复默认值。
3. 勾选「使用色温」，输入 3100 K。对 29 cd 的点光源，将单位改为流明会得到约 364.425 lm。搜索 `Falloff`，关闭反平方衰减后强度单位切回无单位，衰减指数可以编辑。聚光灯的内外锥角会相互约束。光源与受光网格至少要有一个相同的光照通道。改变体积散射强度前，先选指数高度雾并启用体积雾。
4. 选后期处理体积，搜索 `ColorGainMidtones`。勾选覆盖开关，点击色块展开色轮，用 RGB 或 HSV 调整。全局、阴影、中间调和高光分别有饱和度、对比度、伽马、增益、偏移。网页在当前工作色域计算这些值。
5. 从 Niagara 顶部直接切到材质。选择输出节点或单击图表空白处查看材质属性。将混合模式改为遮罩，再搜索 `OpacityMaskClipValue`。选择标量参数，修改分组、排序优先级或滑条范围，然后在「参数默认值」页复核。普通表达式的常量和输入连接会共同影响计算，连接的输入优先。
6. 「动画序列」左侧的「资产细节」可切换线性与步进插值、播放速率、循环与根运动。用右侧骨骼变换和底部时间轴检查姿势。切到「骨骼网格体」可查看网格资产与组件设置。未放入关卡的预览样件只保留在当前会话，放入关卡后才能随工程保存。

## 覆盖范围

属性行采用 UE 5.9 头文件声明、继承与类别，默认值、枚举及可用的中文翻译来自本机 UE 5.8。表内排除了作为行内复选框的开关。类别折叠、高级显示和编辑条件会改变当前屏幕上的行数。Actor 父类的行、变换、单独的表达式和预览专用项不计入组件本身。可预览列按默认配置下的代码映射统计，包含条件生效的设置。没有对每个属性单独做像素或原生编辑器比对。

| UE 对象 | 可列出属性行 | 接入网页预览或编辑行为的行 |
|---|---:|---:|
| PointLightComponent | 73 | 27 |
| SpotLightComponent | 75 | 29 |
| DirectionalLightComponent | 106 | 21 |
| SkyLightComponent | 50 | 8 |
| RectLightComponent | 74 | 19 |
| ExponentialHeightFogComponent | 54 | 13 |
| CineCameraComponent | 44 | 7 |
| PostProcessSettings | 220 | 28 |
| Material | 118 | 11 |
| AnimSequence | 21 | 6 |
| SkeletalMesh | 23 | 2 |
| SkeletalMeshComponent | 160 | 16 |
| StaticMeshComponent | 119 | 13 |
| NiagaraComponent | 103 | 10 |

**标有 UE 的属性**可保存、搜索、撤销并导出。网页不会执行这些原生功能。受此限制的项目包括 Lightmass 烘焙、IES 文件解析、部分阴影算法、Lumen、Substrate、材质用途的着色器排列、原生动画压缩与重定向。浏览器与 UE 的材质编译、色彩空间和阴影实现不同。体积雾按深度缓冲近似单次散射，最多使用 8 盏点光、聚光或定向光，未实现原生体素时域累计和体积阴影。动画使用网格实例的当前片段设置。根运动可在预览中锁定根骨骼，未模拟角色移动组件。原生资产路径不会自动下载或加载到网页。部分复杂结构体、数组、动态编辑器定制和 UE 5.9 独有声明还未接入。

## AI 与浏览器命令

WebMCP 的 `swarmfx_details` 或浏览器接口 `window.SwarmFX.details` 按对象查询属性。可传入 `id`，也可传入 `material` 和可选的 `node`。返回的 `scopes` 表示可查询的 UE 类型。指定 `scope` 和 `query` 可缩小结果，查看当前值、默认值、枚举、编辑条件、可见状态、网页预览标记和来源。自动化写入使用 `swarmfx_apply`，先读取 `swarmfx_catalog` 与 `swarmfx_read` 取得最新版本。示例中的数组也能直接粘贴到关卡底栏 Cmd。

```json
[
  {"op":"setDetails","id":"peach","scope":"PointLightComponent","values":{"bUseTemperature":true,"Temperature":3100,"IntensityUnits":"LUMENS","Intensity":850}},
  {"op":"setDetails","material":"rim","scope":"Material","values":{"BlendMode":"BLEND_MASKED","OpacityMaskClipValue":0.42}},
  {"op":"setDetails","material":"rim","node":"gain","scope":"MaterialExpressionScalarParameter","values":{"Group":"Glow","SliderMax":12}},
  {"op":"setDetails","id":"wing","scope":"AnimSequence","values":{"Interpolation":"STEP","RateScale":0.7}},
  {"op":"setDetails","id":"grade","scope":"PostProcessSettings","values":{"bOverride_ColorGainMidtones":true,"ColorGainMidtones":[0.45,1,1,1]}}
]
```

使用 `"reset":["Temperature"]` 恢复指定属性。当一条指令只改强度单位时系统按亮度换算，同时指定 Intensity 则按新单位写入。自动化可预设当前禁用的值，预览仍遵循对应开关。带动画的属性应使用 `levelTrack` 或直接点击菱形添加关键帧。

## 与 UE 交换数据

细节搜索栏的导出按钮生成 `.ue-details.json`，只含相对于原生默认值发生变化的项。Actor 与组件分别作为带类型的补丁导出。使用 UE Python 的 `native/apply_details.py` 中的 `apply_file(target, filename)` 可把匹配的补丁写到调用者明确指定的对象上，返回 `applied` 和 `skipped`。它不会替你选择对象、保存资产或自动运行。不要对没有渲染 LOD 的空骨骼网格触发重建。常规网页保存与原生资源转换不会自动运行这个辅助程序。

## 可复现的依据

- `native/details-profile.mjs` 从 UE 5.9 的 UPROPERTY、UCLASS 和 Slate 本地化资源整理目录。用 `--schema` 写出要读回的属性清单。隔离工程内的 UE 5.8 Python 脚本 `native/details_cdo.py` 读取默认对象和枚举。没有引擎的机器可使用已生成的目录。
- 组件树和光源细节参照 `SActorDetails.cpp`、`LightComponentDetails.cpp`、`LocalLightComponent.cpp`、`PointLightComponent.cpp`、`SpotLightComponent.cpp`、`RectLightComponent.cpp`、`RenderUtils.h`、`Color.cpp`、`DynamicLightingCommon.ush`、`DeferredLightingCommon.ush`、`DeferredLightPixelShaders.usf` 和 `VolumetricFog.usf`。
- 材质、调色与动画参照 `UMaterial::CanEditChange`、`ColorGradingVectorCustomization.cpp`、`PostProcessCombineLUTs.usf`、`AnimSequence.cpp` 和 `FRootMotionReset::ResetRootBoneForRootMotion`。
- `npm run verify:ue59` 会运行属性模型测试、独立的原生写入回读和 GPU 验证。分别查看 `test-output/details-coverage.json`、`test-output/details-readback.json`、`test-output/stage-gpu.json`。属性模型测试覆盖 3212 个对象类型与属性的组合，其中包含不同对象共享的父类属性。回读检查使用 11 种临时对象或结构体的 70 个值。空骨骼网格的两项检查关闭了重建通知。GPU 差分检查的是网页参数变化是否影响画面，不能据此认定与 UE 逐像素一致。
