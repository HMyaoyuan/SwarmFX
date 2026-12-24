# SwarmFX · 给 Web 做一个 Niagara

**[在线体验 · vfx.swarming.cn](https://vfx.swarming.cn/)** · [新建默认工程](https://vfx.swarming.cn/?new=default) · [给 AI 读的 llms.txt](https://vfx.swarming.cn/llms.txt) · [使用指南](GUIDE.md) · **交流 QQ 群 1141452993**

SwarmFX 是一款轻量的 WebGPU 特效引擎。熟悉 UE 的特效师可以沿用 Niagara 的工作方式，在浏览器里搭粒子、调曲线、连材质节点，直接做出能在 Web 上运行的特效。

你和 Agent 可以一起编辑同一份本机工程。先在网页里逐帧验证，再让 Agent 通过[本机 UE 桥接工具](native/README.md)把支持的发射器参数和序列同步到 UE。

我们的目标是让 Agent 验证同一特效时，Token 消耗降到直接操作 UE 的 **1/5**。这一目标尚待实测。

## [Niagara 系统](https://vfx.swarming.cn/?example=stack&workspace=niagara)

![潮汐特效在单个发射器中叠加两层噪声，按粒子生命周期调节大小、透明度和速度](docs/images/niagara.jpg)

## [材质编辑器](https://vfx.swarming.cn/?example=production&workspace=material)

![用 Fresnel 和颜色参数控制材质球的边缘发光](docs/images/material.jpg)
