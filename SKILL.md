---
name: ay-factory-skill
description: 把一句话（或一份产线图纸/工艺表）做成**俯视正交、设备写实**的平面产线动画——单文件 HTML，不 3D、不透视。工位按真实占地画到零件级（转盘、星轮、护罩立柱、观察窗、阀门手轮、走线槽、铭牌），厚用统一高度块表达，光从正上方来；节拍、缓存、堵/饿、瓶颈、良率、停机由离散事件内核实时算出，点工位可改机器数/节拍/缓存并看 3 天预测。Use when the user wants 产线动画、工厂平面图动起来、工艺流程 2D 演示、生产线仿真大屏、设备布置图可视化, or a flat/plan-view factory animation that must look like real equipment instead of 3D 沙盘或示意图标。
license: MIT
compatibility: 需要 Node.js 20+（构建脚本）。绘制为纯 SVG，无 WebGL；自检截图需本机 Chrome/Edge（可选 Playwright）。
derived_from: [AirsupHQ/factory-skill（仿真内核 + 写实语汇）, Garinmckayl/anima（等距/平面工法）]
---

# ay-factory-skill

**一句话 → 一张会动的、像真厂房的俯视平面图。**

三条来源各取一段：

- **factory-skill** 的**离散事件内核**与**写实话汇**：工位 + 有限缓存 + 服务时间 + 停机 + 良率；
  机器米黄、输送石墨、地面中性 + 黄线、颜色只表达状态、点工位改参数看瓶颈搬家。
- **ay-factory-anima-skill** 的**平面工法**：一页一种投影、产品由内核给位置、线端落地、读数克制。
- 本技能新做的**俯视写实**：不靠 3D 的体积，靠**零件的密度 + 高度块 + 正上方光**。

**不做 3D、不做等距。** 三个原因：

1. 产线的信息是"顺序、节拍、堆积"，透视和遮挡会把瓶颈藏起来；
2. 3D 移轴沙盘好看，但机器一缩小就变成塑料模型，反而看不清是哪台设备；
3. 俯视正交 + 施工图级细节，才是现场工程师**认得出**的那张图。

---

## 一、画面三条铁律

| 铁律 | 做法 | 违反的后果 |
|---|---|---|
| **一个投影** | 全场景俯视正交，没有相机、没有透视收敛 | 混一个等距元素，读者第一眼就迷路 |
| **一种厚度** | `AY.block()`：底面沿正下方平移 `h × P × 0.115`，只露南侧壁；顶面永远正位 | 手工给个别件加立体，立刻变成贴纸拼贴 |
| **一处光源** | 光在正上方：投影、接触影、侧壁全部向下；顶面渐变左上亮右下暗 | 侧向光 + U 形折返镜像 = 画面出现两个太阳 |

厚度公式是有意的：**顶面占绝对主导**（俯视读图不能变形），侧壁只有 6–14 px，
刚刚够让物体"落地有分量"，又不足以产生透视歧义。

---

## 二、设备必须"画得像"

"写实"不是渲染，是**零件清单**。一台回转灌装机在俯视里至少有：

> 机身箱体 · 玻璃护罩（四角立柱 + 分格）· 回转缸（外环 + 24 个灌装头 + 中心料缸 + 辐条）·
> 进/出瓶星轮（10 个拨槽）· 供盖溜槽 · 回气管 · 色带 · 铭牌 · 地脚螺栓 · HMI 悬臂

少画三样，它就退回成"圆角矩形 + 图标"。`kit/machines.js` 里每种设备都按这个标准写，
新设备照抄结构，不要发明新画法。

**尺寸一律真实**（米），`P = 34 px/m` 是内部单位；画面大小由布局决定，不是由"好看"决定。

---

## 三、工作流

1. **定形态**：流程型 / 批次型 / 离散型；写一句"从 A 到 B、每小时多少件"。
2. **列工位**：6–9 个，按流向；每站写 `machine`、`ct`、`buffer`、`servers`、`yield`、`mtbf/mttr`。
   数字要像现场能说出来的（"24 头灌装 13.4 s/箱"、"20 min / 15 PU"），在 `note` 里写出处。
3. **先算一遍**（不要先画）：
   ```sh
   node scripts/check.mjs examples/canning/spec.js
   ```
   输出每站机器数、占用、堵、饿、故障与瓶颈。**不达标就改参数，不要改数字凑结果**。
4. **写 spec**（见下节），从 `examples/canning/spec.js` 改。
5. **构建**：
   ```sh
   node scripts/build.mjs examples/canning/spec.js examples/canning/index.html
   ```
   产出一个自包含 HTML（~120 KB，含内核、绘制库、设备库、spec），双击即开，不需要服务器。
6. **自检出图**：
   ```sh
   node scripts/shot.mjs  examples/canning/index.html out.png --size 1920x1000 --wait 6000
   node scripts/lines.mjs examples/canning/index.html   # 悬空线端
   node scripts/lint.mjs  examples/canning/index.html   # 遮挡 / 通道 / 画布（需 Chrome）
   node scripts/audit.mjs                               # 设备契约（无需浏览器）
   ```
   看四件事：设备认得出、缓存看得出积压、瓶颈红框在真瓶颈上、控制台 0 报错。
7. **交付**：绝对路径 + 一句"产能 / 瓶颈 / 一个 what-if"。

---

## 四、Spec

```js
FactorySkill.define({
  id: 'canning',
  title: '易拉罐灌装线',
  subtitle: '空罐卸垛 → 冲罐 → 灌装封盖 → 检测 → 杀菌 → 装箱 → 码垛',
  product: { name: '易拉罐', unit: '罐', perToken: 24 },   // 1 token = 24 罐/箱
  demand: { perHour: 6000 },
  calendar: { shifts: 2, hoursPerShift: 8, startHour: 6 },
  sizing: { targetUtil: 1.0 },        // 1.0 = 按满负荷配机（单机产线常用）
  release: 'capacity',                 // capacity: 找产能上限；takt: 按需求投放
  seed: 4,
  stations: [
    { id: 'depal', name: '空罐卸垛', machine: 'robot', ct: 9.5, buffer: 12,
      mtbf: 10*3600, mttr: 10*60, input: 'canpallet', stage: 'empty' },
    { id: 'rinse', name: '冲罐', machine: 'tunnel', variant: 'washer',
      ct: 30, perMachine: 6, length: 4, buffer: 12, stage: 'empty' },
    { id: 'beer',  name: '清酒罐', machine: 'tank', ct: 9.2, buffer: 12,
      input: 'beer', radius: 1.15, height: 3.6, stage: 'empty' },
    { id: 'fill',  name: '灌装封盖', machine: 'filler', ct: 13.4, buffer: 14,
      after: ['rinse','beer'], mtbf: 3*3600, mttr: 12*60, stage: 'full' },
    // ……
  ],
  stages: {
    empty: { shape: 'can',  color: '#c9cdd1' },
    full:  { shape: 'can',  color: '#2e7d83' },
    case:  { shape: 'case', color: '#c49a63' },
  },
})
```

| 字段 | 含义 |
|---|---|
| `machine` | 设备名或别名（见下表），未知名字退化为 `cell` |
| `ct` / `cv` | 单件（或整批）服务时间 / 变异系数；自动线 cv 0.02–0.06，手工 0.1–0.2 |
| `buffer` | 入口缓存件数（画面上就是两道积压格） |
| `servers` | 机器台数；`perMachine > 1` 时是"位"，物理机器 = servers / perMachine |
| `batch` / `setup` | 批次大小 / 换型时间（批次型用） |
| `mtbf` / `mttr` | 平均无故障运行时间 / 平均修复时间（秒） |
| `yield` | 良率，其余本工序报废 |
| `after` / `input` | 前道工序；`input` 表示从这里起一条支线（如清酒罐进灌装机） |
| `stage` | 本工序输出的产品状态 → 查 `stages` 决定产品画成什么颜色/形状 |
| `variant` `length` `radius` `height` `glow` | 外观参数（隧道炉长度、罐直径、高腔等） |
| `note` | 数字出处，会显示在工位检视卡里 |

**拓扑**：树形汇入唯一末站；一支线（`input`）可以并行制造、在汇合站并入
（`after: ['a','b']`）。

---

## 五、设备库

| machine | 画的是什么 | kind |
|---|---|---|
| `filler` | 回转灌装/封口：24 头转盘、星轮、玻璃护罩、供盖溜槽、HMI | inline |
| `tunnel` | 隧道炉/杀菌/清洗/烘干：整条机身、分段拼缝、观察窗、温度表、排风管、燃烧器（`variant: pasteurizer\|washer`） | inline |
| `packer` | 开箱/装箱/封箱：纸箱坯料仓、玻璃段、胶带头、护栏 | inline |
| `vision` | 检测：龙门架、相机、环形光、剔除气缸与废品箱 | inline |
| `robot` | 六轴机器人工作站：安全围栏（网片+立柱）、光幕、机械臂、夹具台、托盘 | side |
| `cnc` | 加工中心：机身、观察窗、排屑机、电缆拖链、控制悬臂 | side |
| `tank` | 储罐/发酵罐：保温拼缝、搅拌电机、人孔、接管法兰、爬梯、阀组 | side |
| `mixer` | 混合机：搅拌锅、螺旋桨、投料罩、护栏、料袋 | side |
| `oven` | 批次热风炉：双开门、观察窗、排风、燃烧器、批次小车轨 | side |
| `formation` | 化成/老化架：层架、通道 LED、母排槽、排风罩 | side |
| `bench` | 装配台：ESD 台垫、料盒、工具平衡器、操作者 | side |
| `tester` | 测试台：屏幕墙、夹具、操作者 | side |
| `cell` | 通用封闭工位（其它一切）：护罩 + 发光窗 | inline |
| `asrs` | 立体仓库：双排货架 + 堆垛机（`class="asrs-crane"` 可动）+ 出入库口 | side |
| `agv` | AGV 小车：车体 + 四轮 + 载货 + 信标（位置由外部给，画在 `translate` 上） | side |
| `pump` | 冷却泵组 / 公用撬块：泵壳 + 电机 + 管路 + 压力表 | side |
| `magazine` | 上/下板机：双列弹匣 + 升降台（`class="mgz-lift"`）+ 出板轨道；`variant:'unload'` | side |
| `printer` | 锡膏印刷机：钢网台 + PCB + **往复刮刀**（`class="prn-squeegee"`）+ 锡膏筒 | inline |
| `mounter` | 贴片机：**两排飞达料站** + 龙门 + 贴装头（`class="mnt-head"`）；快贴/慢贴/异形用 `variant` | inline |
| `reflow` | 回流焊：多温区（`zones`，2–5 区加热着色）+ 冷却段 + 排风 + 控制柜 | inline |

SMT 线常用：`magazine`（上/下板机）、`printer`（锡膏印刷）、`mounter`（贴片机，快/慢/异形）、
`reflow`（回流焊多温区）；SPI/AOI 直接用 `vision`。完整画法见 `references/look.md` §8.5。

`robot` 默认是**搬运形态**（围栏 + 穿越带 + 组件托盘 + 控制柜）；
`variant: 'assembly'` 追加带面夹具、配料架、不合格品箱——装配单元才需要这三件。

别名：`depal/palletizer→robot` · `seamer/capper→filler` · `washer/pasteurizer/dryer→tunnel` ·
`lathe→cnc` · `assembly→bench` · `reactor/fermenter→tank` · `proofer→oven` ·
`warehouse/asrs/stacker→asrs` · `coolant/chiller→pump` · `loader/unloader→magazine` · `spi/aoi→vision` · `smt→mounter` · `smto→reflow`。
找不到合适的，用 `cell` 加 `glow`，别硬套。

产品形状（`stages[].shape`）：`can bottle puck ring sixpack case crate box tray pack`。

---

## 六、页面与交互

- 打开即动画，预跑 2 小时，缓存里已有在制。
- 底部：产量 `/日` 对目标、达成率、节拍、在制、班次日历、瓶颈（名字 + 占用）。
- 暂停 / ×1 / ×3 / ×10；`空格` 暂停，`Esc` 关检视。
- 点任意工位：机器数 ±、节拍滑杆、缓存滑杆、忙/堵/闲/修四条状态条、
  配机公式、3 天预测、数字出处。
- 图内只有三层字：工位名（卡片）、节拍（副行）、机器铭牌（压印，不写文字）。
- 比例尺 + 指北针在右上——这是张工程图，不是一张插画。

---

## 七、验收清单

- [ ] 形态明确，副标题一句话说完工艺路线
- [ ] 全场景单一投影、单一光源（U 形折返后右段是镜像的，注意别引入第二光源）
- [ ] 每台设备看得出是什么：护罩、观察窗、转盘/星轮/阀组至少有两样
- [ ] 每个 `ct` 有出处；`check.mjs` 跑过，产能与目标的关系说得清
      （底栏是 4 h 滑窗，比 5 天预测更抖；口径不一致时以 `check.mjs` 为准）
- [ ] 瓶颈红框标的是"利用率最高"那站，且会随参数搬家
- [ ] 缓存看得见积压（两道格 + 产品排队），不是只动不堵
- [ ] 产品位置由 `sim` 状态给出，不是 CSS 自己飘
- [ ] 通道、黄线、备料区、托盘/油桶/叉车/人 至少各一处——空地面会读成"渲染图"
- [ ] 控制台 0 报错；悬空线端 0（线一律落在机身或带上）
- [ ] `lint.mjs` 通过（道具不压设备/标签/通道，标签与设备互不重叠，全部在画布内）
- [ ] `audit.mjs` 通过（设备内无文字、inner 首尾落在机身两端、占地合理）
- [ ] 交付附路径 + 一句 what-if

---

## 八、目录

| 路径 | 用途 |
|---|---|
| `kit/des.js` | 离散事件内核（来自 factory-skill，MIT）：配机规则、班次日历、瓶颈、预测 |
| `kit/plan.js` | 平面绘制内核：调色、材质渐变、`block()` 高度块、地坪工艺、道具（人/托盘/桶/围栏/叉车/柜） |
| `kit/machines.js` | 设备平面图库（真实占地，零件级） |
| `kit/plant.js` | 布局（按工序深度分列、支线分道、两行 U 形折返、镜像）、组装、动画、检视卡 |
| `kit/plan.css` | 画面与界面样式（暖纸底 + 暗底栏 + 卡片式工位牌） |
| `scripts/build.mjs` | spec → 单文件 HTML |
| `scripts/check.mjs` | 不开浏览器先算一遍：机器数、占用、堵/饿、故障、瓶颈 |
| `scripts/shot.mjs` | 用本机 Chrome/Edge 无头截图自检 |
| `references/look.md` | 画面规范：为什么这样画、数值怎么定、要避免什么 |
| `references/api.md` | 绘制内核与设备构建契约 |
| `examples/canning/` | 范例：易拉罐灌装线（8 工位、U 形、支线汇合、瓶颈=灌装） |
| `examples/smt/` | 范例：SMT 贴片线（10 工位、U 形回程、回流焊 8 温区、瓶颈=锡膏印刷） |

---

## 九、安装

```sh
cp -r ay-factory-skill ~/.agents/skills/          # macOS / Linux
xcopy /E /I ay-factory-skill %USERPROFILE%\.agents\skills\ay-factory-skill   # Windows
```
