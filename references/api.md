# API · 绘制内核与设备契约

所有 API 挂在 `window.AY`（浏览器内，构建时内联）。单位是**真实米**，像素由 `P` 换算。

```
AY.P           34             px per metre
AY.C           调色板（cream / graphite / teal / tape / floor …）
AY.FILL/SIDE   材质：顶面渐变 / 侧壁实色
AY.block()     高度块（唯一厚度手段）
AY.cylinder()  圆柱高度块
AY.props       道具：person pallet cart drum ibc forklift bins cabinet workbench railing safety
AY.floor       safetyLine walkway floorArrow drain cableTray zone
AY.S           SVG 小工具：rect rr circ line path txt g el esc n2 deg
AY.mach        设备库；AY.machAlias 别名表
AY.Plant       { start(spec), computeLayout(plan) }
```

## 1. 高度块

```js
AY.block(x, y, w, d, r, h, opts)
```

| 参数 | 说明 |
|---|---|
| `x y w d` | 顶面矩形（左上角，像素），`r` 圆角 |
| `h` | 真实高度（米），决定侧壁厚度 `h × P × 0.115` |
| `opts.fill` | 顶面填充，默认 `url(#gBody)`；可选 `url(#gCool)` `url(#gWarm)` `url(#gSteel)` |
| `opts.side` | 侧壁色，默认 `#cfc3ab`（米白机）或 `#8e959b`（钢） |
| `opts.r` | 单独指定圆角 |
| `opts.hl:false` | 关掉顶面内高光 |

顺序永远是：长影 → 接触影 → 侧壁 → 顶面 → 内高光。
不要在外层再套 `filter: drop-shadow`，会双影。

`AY.cylinder(cx, cy, r, h, opts)` 同理，用于罐、釜、回转台、卷轴。

## 2. 设备构建契约

`kit/machines.js` 里每个 builder 收一个 `def`（spec 里的工位对象），返回：

```js
{
  w, d, h,          // 真实占地与高度（米）
  kind,             // 'inline' | 'side'（只影响语义，布局不区分）
  svg,              // 局部坐标字符串，原点 = 占地中心，x 东、y 南
  inner: [[x, y], …]  // 产品在机内的路径（局部像素），首尾应落在机身两端
}
```

约定：

- **不写字**。设备内部只画图形与压印铭牌——U 形折返的右段会被镜像。
- **首尾要接地**：`inner[0]` ≈ `(-w/2·P, 0)`，`inner.at(-1)` ≈ `(+w/2·P, 0)`，
  否则产品会从半空跳进机器。
- 动画钩子（由 `plant.js` 统一驱动，纯 JS，暂停/倍速一致）：

| 属性 | 作用 |
|---|---|
| `class="ay-rot" data-rpm data-cx data-cy` | 绕局部 (cx,cy) 旋转，仅 busy 时转 |
| `class="ay-belt" data-period data-speed` | 带面斜纹平移，按周期回绕 |
| `class="ay-glow" data-hz` | 屏幕/窗口发光脉动 |

- 需要额外的环形、护罩、护栏时，用 `AY.props.*` 与 `AY.S.*`，不要引入新的投影画法。

新增一台设备的最小骨架：

```js
function myCell(o) {
  const w = 3.0, d = 2.0, h = 2.2, acc = o.accent || AY.C.teal
  let s = ''
  s += box(-w / 2 * P, -d / 2 * P, w * P, d * P, h, { r: 3 })            // 机身
  s += rr(-w / 2 * P + 6, -d / 2 * P + 6, w * P - 12, d * P - 12, 3,     // 玻璃面
          { fill: 'url(#gGlass)', stroke: 'rgba(120,150,155,.55)' })
  s += rect(-w / 2 * P, d / 2 * P - 5, w * P, 4, { fill: acc })           // 色带
  s += `<g class="ay-rot" data-rpm="1.6" data-cx="0" data-cy="0">…</g>`  // 回转件
  return { w, d, h, kind: 'inline', svg: s, inner: [[-w / 2 * P, 0], [w / 2 * P, 0]] }
}
AY.mach.myCell = myCell
```

## 3. 布局输出

`AY.Plant.computeLayout(plan)` 返回：

```js
{
  byId: {
    [stationId]: {
      x, y,                 // 占地中心（含行偏移前的局部坐标）
      wpx, dpx, hpx,        // 像素占地与总高（多台并排时含间距）
      count, drawn, pm, n,  // 物理台数 / 画出的台数 / 每位机器数 / servers
      row, mirror,          // 行号；右段为 true（机器 group scale(-1,1)）
      entry: {x, y},        // 产品入口（镜像行的在机身东侧）
      exit:  {x, y},        // 产品出口
      servers: [{x, y}],    // 每台机器中心（stationGroup 填）
    }
  },
  rows, edges, W, H
}
```

`plant.start(spec)` 内部依次做：布局 → 加画布边距（锁 16:9，内容居中）→
缓存位（每路输入两道格）→ 地坪与厂房 → 输送线/管路 → 工位 → 产品层 → 卡片 →
厂房道具 → 主循环。

## 4. 产品与仿真映射

- 每个 DES job 有稳定 `id`，从投料走到末站一直是同一个对象 → 产品动画天然连续。
- `job.stage` = 产出它的工位 id；`spec.stations[].stage` 映射到 `spec.stages` 得到形状/颜色。
- 位置优先级：机内（按 `sim.progress` 在 `inner` 上插值）> 入口缓存格 > 出口。
- `perMachine > 1` 的连续设备：第 `i` 个 server 是机身内第 `i % pm` 个位，
  位置 = `(qi + progress) / pm` 沿机身长度插值。

## 5. 交互接口

```js
window.ay = { sim, plan, out, setSpeed(v), pause(v), paint() }
```

- `sim.setServers(id, n)` / `sim.setCT(id, s)` / `sim.setBuffer(id, n)`：即时生效，需 `sim.resetWindow()`
- `sim.window()`：忙/堵/闲/修比例；`sim.perDay()`、`sim.wip()`、`sim.bottleneck()`、`sim.clock()`
- `FS.forecast(plan, overrides, {days})`：3/5 天预测（预测卡与 `check.mjs` 用的是同一份）
