# ay-factory-skill

> **俯视正交 · 设备写实**的平面产线动画。不 3D、不透视，一张会动的厂房平面图。
> 用 factory-skill 的内核算数，用施工图级的设备平面图说话。

## 为什么是平面，而且必须写实

3D 移轴沙盘很好看，但它讲"这条线为什么堵"的时候会骗人：透视和遮挡把瓶颈藏在机器后面。
平面图没有这个问题——顺序、节拍、堆积一眼可读。

代价是：平面图一旦偷懒，就会退化成"一排圆角矩形 + 图标"。
所以这里的做法是反过来的：**机器画到零件级**（转盘、星轮、护罩、观察窗、阀组、走线槽），
**尺寸全部真实**，**厚度用统一的高度块**，**光从正上方来**。
看上去像一张专业布置图，而不是流程示意。

## 三条铁律

1. **一个投影**：全场景俯视正交。
2. **一种厚度**：`h × P × 0.115`，只露南侧壁，顶面永远正位。
3. **一处光源**：正上方。这样长线折成 U 形、右段镜像时，画面上也不会出现两个太阳。

## 覆盖

| 形态 | 建法 |
|---|---|
| 流程型（连续） | 单机串行；隧道炉/杀菌机用 `perMachine` 把 servers 摊成机身里的"位" |
| 批次型 | `batch` + `setup`，机内画批次块与料车 |
| 离散型 | 机器并行（`servers`）、支线汇合（`input` + `after`）、`yield` 报废 |

## 预览

| 易拉罐灌装线（8 工位 · U 形） | SMT 贴片线（10 工位 · 回程） |
|---|---|
| ![canning](examples/canning/shot.png) | ![smt](examples/smt/shot.png) |

俯视正交、设备按真实占地画到零件级；瓶颈红框、缓存积压、产品流动都是算出来的。

## 快速开始

```sh
node scripts/check.mjs examples/canning/spec.js          # 先算：机器数/占用/瓶颈
node scripts/build.mjs examples/canning/spec.js examples/canning/index.html
node scripts/shot.mjs  examples/canning/index.html shot.png --size 1920x1000
node scripts/lint.mjs  examples/canning/index.html      # 布局遮挡检查（需 Chrome/Edge）
node scripts/audit.mjs                                  # 设备契约自检（无文字 / inner 落地 / 占地）
```

打开 `examples/canning/index.html`：8 工位易拉罐线，U 形布置，
清酒罐支线汇入灌装，瓶颈自动标在灌装机上（占用 99%）。

改 `spec.js` 的 `stations` 就是另一条线；换造型见 `references/api.md`。

## 目录

```
kit/des.js       离散事件内核（配机规则、班次、停机、良率、瓶颈、预测）
kit/plan.js      平面绘制内核（高度块、材质、地坪工艺、道具）
kit/machines.js  设备平面图库（真实占地、零件级）
kit/plant.js     布局（分列/支线/U 形折返/镜像）、组装、动画、检视卡
kit/plan.css     画面与界面
scripts/         build / check / shot
references/      look.md（为什么这样画）· api.md（怎么扩展）
examples/canning/  范例线
```

## 自检

| 脚本 | 查什么 |
|---|---|
| `check.mjs` | 产能、瓶颈、堵/饿、故障（跑 5 个生产日的 DES） |
| `lint.mjs` | 无头渲染后判几何：道具不压设备/标签/通道、标签与设备互不重叠、全部在画布内 |
| `lines.mjs` | 线端是否落在构件上 |
| `audit.mjs` | 每台设备：内部不写字（镜像行会反）、inner 首尾落在机身两端、占地合理 |

## 许可

MIT。

- 离散事件内核（`kit/des.js`）与写实话汇来自 [AirsupHQ/factory-skill](https://github.com/AirsupHQ/factory-skill)（MIT）；
- 平面/等距绘制工法受 [Garinmckayl/anima](https://github.com/Garinmckayl/anima) 影响；
- 本仓库新增：俯视正交的"高度块"投影、20 台设备的平面图、U 形两行布局、几何校验脚本。

