# SwarmFX · 给 Web 做一个 Niagara

**[在线体验 · vfx.swarming.cn](https://vfx.swarming.cn/)** · [新建默认工程](https://vfx.swarming.cn/?new=default) · [给 AI 读的 llms.txt](https://vfx.swarming.cn/llms.txt) · [使用指南](GUIDE.md) · **交流 QQ 群 1141452993**

<p align="center">
  <a href="https://vfx.swarming.cn/?example=aurora&amp;workspace=niagara"><img src="docs/images/aurora-trail.gif" width="32%" alt="极光拖尾" title="在 Niagara 编辑器中打开极光拖尾"></a>
  <a href="examples/EmberCore.swarmfx.json"><img src="docs/images/ember-core.gif" width="32%" alt="熔核材质与火星" title="查看熔核工程文件，下载后在关卡的 Sequencer 中播放"></a>
  <a href="https://vfx.swarming.cn/?example=impact&amp;workspace=sequencer"><img src="docs/images/ion-bloom.gif" width="32%" alt="脉冲核心蓄能与爆发" title="在 Sequencer 中打开脉冲核心"></a>
</p>

SwarmFX 是一款轻量的 WebGPU 特效引擎。熟悉 UE 的特效师可以沿用 Niagara 的工作方式，在浏览器里搭粒子、调曲线、连材质节点，直接做出能在 Web 上运行的特效。

你和 Agent 可以一起编辑同一份本机工程。先在网页里逐帧验证，再让 Agent 通过[本机 UE 桥接工具](native/README.md)把支持的发射器参数和序列同步到 UE。

## [Niagara 系统](https://vfx.swarming.cn/?example=aurora&workspace=niagara)

![NS_AuroraTrail 的系统概览和时间轴，三个发射器分别控制极光、光带和金色火花](docs/images/aurora-niagara.jpg)

## [材质编辑器](https://vfx.swarming.cn/?example=production&workspace=material)

![用 Fresnel 和颜色参数控制材质球的边缘发光](docs/images/material.jpg)
