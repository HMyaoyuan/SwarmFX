# 多窗口、停靠与材质图表

双击 `Open-Docking.cmd`，或在本机服务启动后打开[三窗格示例](http://127.0.0.1:4917/?example=docking&workspace=level)。首次进入示例，左上是关卡和大纲，左下是 Sequencer，右侧标签可切换灯光细节和材质编辑器。示例单独保存，已有的布局优先。

## 用鼠标整理工作区

- 右击顶部资产标签，或点标签栏末尾的「停靠和独立窗口」。关卡编辑器的「窗口」菜单里也有这个入口。选择「关卡、Sequencer 和细节」可重新应用示例布局，选择「恢复单窗口布局」可收起当前窗口里的分栏。
- 拖动资产标签、关卡的「细节」「大纲」标题或子窗格标签。把指针放到目标边缘，看到蓝色预览后松开即可分栏。放到子窗格中央会合并成标签组。主区域保留固定的资产标签栏，拖回主区域中央会切换当前工作区。
- 点窗格标题栏的加号添加标签。拖动分隔线调比例，双击分隔线平分空间。分隔线获得焦点后，方向键每次调整 2.5 个百分点。双击窗格标题栏或点最大化按钮切换单窗格显示。
- 按住 Shift 拖放标签，或点「在窗口内浮动」。可拖动浮窗标题栏空白处移动，拖右下角调整大小。点「停靠到右侧」或把标签拖到另一个窗格里。
- 要放到第二台显示器，请选「在独立窗口中打开」，再用系统标题栏移动。点「停靠回原窗口」可回到原窗口右侧。Chrome 可同时打开多个窗口。内置浏览器可能改为标签页。如果浏览器拒绝弹窗，编辑器会改用窗口内浮动。
- 从同一工作区分出的窗口共享已提交的工程修改、撤销/重做、对象及材质选择。比如在大纲选择点光源，右侧可编辑强度，在独立材质窗口撤销后值会同步回退。Sequencer 的播放、步进和拖动可驱动关卡视口。各视图保留自己的导航操作。

## 自动化

使用 WebMCP 的 `swarmfx_layout` 或同一页面的 `window.SwarmFX.layout`。先查询布局，再用返回的窗格 ID 指定目标。主区域 ID 为 `home`。独立窗口可能需要用户手势。

```js
const layout = window.SwarmFX.layout
layout({action:'example'})
const {layout: current} = layout({action:'inspect'})
const right = current.root.b.id
layout({action:'stack', target:right, mode:'graph'})
layout({action:'focus', target:right, mode:'details'})
layout({action:'ratio', index:0, ratio:0.62})
layout({action:'float', mode:'curves'})
```

## 来源和边界

- `native/widget-profile.mjs` 从本机 UE 5.9 的 PropertyEditorConstants、StarshipCoreStyle、StarshipStyle、GraphEditorSettings、SGraphNodeMaterialBase、MaterialGraph、MaterialGraphSchema 和 SDockingCross 等实现提取数值。使用 `UE59_ENGINE` 指向 Engine 目录后运行 `node native/widget-profile.mjs` 可重新生成。对应回归见 `tests/windows.test.mjs`。
- 细节属性行基准为 26 个逻辑像素，嵌套明度偏移为 0、4、6、10、16。图表采用引擎的引脚类型色、标题字级、连线厚度与样条切线规则。展开表达式预览可直接查看该节点的渲染结果。节点支持和 UE 编辑器有差异，尤其是 Substrate。根节点共建模 30 个输入位置，含 8 路自定义 UV，已有 15 条 WebGPU 预览路径。灰色引脚可能受材质设置限制，或尚未实现着色路径，悬停可查看说明。
- 本地优先读 5.9 资源，缺失的节点和引脚画刷回退到本机 UE 5.8。`npm run package:local` 产出的压缩包剔除本机画刷。没有这些资源时采用 CSS 绘制，字形、边缘和阴影可能不同。测试验证的是转换和交互规则，不能证明整张界面逐像素一致。
- 每个浏览器窗口最多同时排布 12 个视图。额外三维视图会增加显存和渲染开销。分栏、浮窗和标签布局在当前浏览器按工程保存。独立窗口需要由原窗口打开并保持同源连接，建议先停靠回来再刷新或关闭原窗口。新开相同网址、从文件直接打开、跨端口访问均不能保证共享会话。
