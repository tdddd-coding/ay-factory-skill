/*
 * ay-factory-skill · 写实设备平面图库 (machines.js)
 *
 * 每台机一台"平面施工图"：外轮廓是真实占地（米 × P），内部画到零件级——
 * 护罩立柱、观察窗、回转转盘与喷嘴环、星轮、阀门手轮、接线槽、铭牌、地脚。
 * 局部坐标原点 = 占地中心，x 向东、y 向南。
 *
 * 动画钩子（由 plant.js 统一驱动，JS 而不是 CSS，保证暂停/倍速一致）：
 *   .ay-rot    data-rpm  data-dir  data-cx  data-cy     回转件
 *   .ay-belt   data-period                              皮带花纹
 *   .ay-glow   data-hz                                  窗口/屏幕发光
 *   .ay-lamp                                            三色灯（plant 按状态染色）
 *
 * 返回：
 *   { w, d, h, kind, svg, entry:[x,y], exit:[x,y], inner:[[x,y],...] }
 *   w/d/h 为真实米制；entry/exit/inner 是局部像素坐标，供 plant 生成产品路径。
 */
;(function (root) {
  'use strict'
  const AY = (root.AY = root.AY || {})
  const { S, C, block, cylinder, props } = AY
  const { rect, rr, circ, line, path, txt, g, n2 } = S
  const P = AY.P
  const M = 0.5 // 半米

  /* 局部工装：以占地中心为原点 */
  const box = (x, y, w, d, h, o = {}) => block(x, y, w, d, o.r == null ? 2 : o.r, h, o)
  const cyl = (x, y, r, h, o = {}) => cylinder(x, y, r, h, o)
  const tag = (x, y, s, o = {}) => txt(x, y, s, Object.assign({ class: 'ay-tag', 'text-anchor': 'middle' }, o))
  const feet = (x, y, w, d) => {
    let s = ''
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      s += circ(x + sx * w, y + sy * d, 2.2, { fill: '#6b7075', stroke: 'rgba(40,44,48,.5)', 'stroke-width': .6 })
    }
    return s
  }
  /** 护罩：四角立柱 + 顶部框 + 玻璃面（俯视看就是一圈细框） */
  const guard = (x, y, w, d, o = {}) => {
    const col = o.color || '#b9c0c5'
    let s = ''
    s += rr(x, y, w, d, 3, { fill: 'url(#gGlass)', stroke: 'rgba(120,150,155,.55)', 'stroke-width': 1 })
    // 玻璃分格
    s += line(x + w / 2, y, x + w / 2, y + d, { stroke: 'rgba(120,150,155,.45)', 'stroke-width': .9 })
    s += line(x, y + d / 2, x + w, y + d / 2, { stroke: 'rgba(120,150,155,.35)', 'stroke-width': .8 })
    // 立柱
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      s += rr(sx ? x + w - 3.2 : x, sy ? y + d - 3.2 : y, 3.2, 3.2, .8, { fill: col })
    }
    if (o.bars !== false) {
      s += line(x + 3, y + 1.2, x + w - 3, y + 1.2, { stroke: col, 'stroke-width': 1.6 })
      s += line(x + 1.2, y + 3, x + 1.2, y + d - 3, { stroke: col, 'stroke-width': 1.2 })
    }
    return s
  }
  let UID = 0
  /** 输送带截面（俯视）：两条侧板 + 带面 + 动态花纹（裁剪组整体平移，花纹才动） */
  const belt = (x, y, w, d, o = {}) => {
    const col = o.color || '#3a3d42'
    const id = 'aybc' + ++UID
    let s = ''
    s += rect(x, y, w, d, { fill: '#2e3135', opacity: .25 })
    s += rect(x + 2, y + 2, w - 4, d - 4, { fill: '#4a4e53' })
    s += `<clipPath id="${id}"><rect x="${n2(x + 3.5)}" y="${n2(y + 4)}" width="${n2(w - 7)}" height="${n2(d - 8)}" rx="1"/></clipPath>`
    s += `<g clip-path="url(#${id})"><g class="ay-belt" data-period="14" data-speed="26">`
    s += rect(x + 3.5 - 14, y + 4, w - 7 + 28, d - 8, { fill: '#6f747a' })
    s += rect(x + 3.5 - 14, y + 4, w - 7 + 28, d - 8, { fill: 'url(#pChevron)' })
    s += `</g></g>`
    s += line(x, y + 1.1, x + w, y + 1.1, { stroke: col, 'stroke-width': 2 })
    s += line(x, y + d - 1.1, x + w, y + d - 1.1, { stroke: col, 'stroke-width': 2 })
    return s
  }
  /** 辊道：一排小圆辊 */
  const rollerBed = (x, y, w, d, o = {}) => {
    const step = 11
    let s = rect(x, y, w, d, { fill: '#5b6066', rx: 2 })
    for (let i = x + 5; i < x + w - 3; i += step) {
      s += line(i, y + 2.5, i, y + d - 2.5, { stroke: '#9aa1a7', 'stroke-width': 2.2 })
      s += line(i + 1, y + 2.5, i + 1, y + d - 2.5, { stroke: 'rgba(255,255,255,.25)', 'stroke-width': .7 })
    }
    return s
  }
  /** HMI 悬臂 + 屏幕 */
  const hmi = (x, y, side, label) => {
    const dx = side === 'e' ? 1 : side === 'w' ? -1 : 0
    const dy = side === 's' ? 1 : side === 'n' ? -1 : 0
    const ax = x + dx * 10, ay = y + dy * 10
    let s = line(x, y, ax, ay, { stroke: '#5c6167', 'stroke-width': 3, 'stroke-linecap': 'round' })
    s += circ(ax, ay, 3.2, { fill: '#3c4045' })
    const pw = 15, pd = 11
    s += rr(ax - pw / 2, ay - pd / 2, pw, pd, 2, { fill: '#3a3e43', stroke: 'rgba(20,24,28,.6)', 'stroke-width': .8 })
    s += rect(ax - pw / 2 + 2, ay - pd / 2 + 2, pw - 4, pd - 4, { fill: '#7fd8cf', class: 'ay-glow', 'data-hz': 1.4, opacity: .95 })
    if (label) s += tag(ax, ay + pd / 2 + 7, label, { opacity: .5 })
    return s
  }
  /** 铭牌：真实设备都有一块。只画金属板与压印线，不写字——
      线体折成 U 形后右段是镜像的，任何文字都会被镜像掉。 */
  const plate = (x, y, s, o = {}) => {
    const w = Math.max(22, String(s || '').length * 3.2)
    return rr(x - w / 2, y - 4.5, w, 9, 1.2, Object.assign({ fill: 'rgba(250,248,240,.9)', stroke: 'rgba(90,84,70,.45)', 'stroke-width': .6 }, o)) +
      line(x - w / 2 + 3, y - 1.5, x + w / 2 - 3, y - 1.5, { stroke: 'rgba(70,64,50,.35)', 'stroke-width': .8 }) +
      line(x - w / 2 + 3, y + 1.6, x + w / 2 - 8, y + 1.6, { stroke: 'rgba(70,64,50,.22)', 'stroke-width': .7 })
  }

  /* ============================================================ 灌装 / 封口 */
  function filler(o) {
    const w = 2.6, d = 2.4, h = 2.7
    const acc = o.accent || C.teal
    let s = ''
    // 机身：下部箱体 + 玻璃护罩
    s += box(-1.0 * P, -0.9 * P, 2.0 * P, 1.8 * P, 0.95, { r: 3 })
    s += rect(-0.94 * P, -0.84 * P, 1.88 * P, 1.68 * P, { fill: 'rgba(120,110,90,.10)' })
    s += guard(-1.05 * P, -0.95 * P, 2.1 * P, 1.9 * P)
    // 回转灌装缸：外环 + 24 个灌装头 + 中心料缸
    const cx = 0, cy = -0.05 * P, R = 0.62 * P
    s += g({ class: 'ay-rot', 'data-rpm': -2.2, 'data-cx': cx, 'data-cy': cy }, (() => {
      let r = circ(cx, cy, R, { fill: '#c9d0d4', stroke: 'rgba(60,66,70,.45)', 'stroke-width': 1.2 })
      r += circ(cx, cy, R - 3, { fill: '#b9c1c6' })
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const nx = cx + Math.cos(a) * (R - 10), ny = cy + Math.sin(a) * (R - 10)
        r += circ(nx, ny, 3.1, { fill: '#eef2f4', stroke: 'rgba(70,76,80,.5)', 'stroke-width': .8 })
        r += circ(nx, ny, 1.2, { fill: '#7d858b' })
        r += line(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, nx, ny, { stroke: 'rgba(90,100,105,.45)', 'stroke-width': 1 })
      }
      r += circ(cx, cy, 0.26 * P, { fill: 'url(#gBowl)', stroke: 'rgba(70,78,84,.5)', 'stroke-width': 1.2 })
      r += circ(cx, cy, 0.16 * P, { fill: '#dde3e6' })
      r += circ(cx, cy, 5, { fill: '#8d959b' })
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4
        r += line(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14), { stroke: 'rgba(90,100,105,.35)', 'stroke-width': 2 })
      }
      return r
    })())
    // 星轮（进瓶/出瓶拨轮）
    for (const [sx, sy] of [[-1.02 * P, 0.1 * P], [1.02 * P, 0.1 * P]]) {
      s += circ(sx, sy, 0.3 * P, { fill: 'rgba(205,212,216,.55)', stroke: 'rgba(70,78,84,.4)', 'stroke-width': .9 })
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        s += circ(sx + Math.cos(a) * 0.25 * P, sy + Math.sin(a) * 0.25 * P, 2.6, { fill: 'rgba(255,255,255,.55)', stroke: 'rgba(80,88,92,.3)', 'stroke-width': .5 })
      }
    }
    // 供盖溜槽（北侧）
    s += rr(-0.18 * P, -1.34 * P, 0.36 * P, 0.44 * P, 2, { fill: 'url(#gAlu)', stroke: 'rgba(70,78,84,.4)' })
    s += line(-0.1 * P, -1.3 * P, -0.1 * P, -0.96 * P, { stroke: 'rgba(255,255,255,.55)', 'stroke-width': 1.4 })
    s += circ(0, -1.4 * P, 0.12 * P, { fill: '#c8ced2', stroke: 'rgba(70,78,84,.4)' })
    // 色带 + 铭牌 + 地脚
    s += rect(-1.05 * P, 1.42 * P, 2.1 * P, 7, { fill: acc, opacity: .95 })
    s += feet(-1.0 * P, -0.9 * P, 2.0 * P, 1.8 * P)
    s += plate(0, 1.12 * P, '24 头灌装 · 封口')
    if (o.hmi !== false) s += hmi(1.28 * P, 0.55 * P, 'e')
    return finish({ w, d, h, kind: 'inline', svg: s, inner: [[-w / 2 * P, 0], [-0.42 * P, 0], [0, -0.05 * P], [0.42 * P, 0], [w / 2 * P, 0]] })
  }

  /* ==================================================== 隧道式（杀菌/清洗/烘干） */
  function tunnel(o) {
    const L = o.length || 6, w = L, d = 1.8, h = 2.0
    const steam = o.variant === 'pasteurizer' || o.variant === 'washer'
    const acc = o.accent || (steam ? C.blue : C.orange)
    const body = steam ? 'url(#gCool)' : 'url(#gSteel)'
    const side = steam ? '#b3b9b4' : '#848c92'
    const x0 = -L / 2 * P, dw = d * P
    let s = ''
    // 带面贯穿
    s += belt(x0 - 0.16 * P, -0.3 * P, L * P + 0.32 * P, 0.6 * P)
    // 一整条机身（不是分段机器）：顶板 + 保温拼缝 + 检修盖
    s += box(x0, -dw / 2, L * P, dw, h, { fill: body, side, r: 3 })
    s += rect(x0 + 7, -dw / 2 + 7, L * P - 14, dw - 14, { fill: 'none', stroke: 'rgba(74,80,84,.28)', 'stroke-width': 1, rx: 2 })
    const n = Math.max(3, Math.round(L / 2.2))
    for (let i = 1; i < n; i++) {
      const x = x0 + (L * P / n) * i
      s += line(x, -dw / 2 + 3, x, dw / 2 - 3, { stroke: 'rgba(60,66,70,.42)', 'stroke-width': 1.3 })
      s += line(x + 1.4, -dw / 2 + 6, x + 1.4, dw / 2 - 6, { stroke: 'rgba(255,255,255,.4)', 'stroke-width': .9 })
    }
    // 端头：进出口罩
    for (const ex of [x0, x0 + L * P]) {
      s += rr(ex - 4, -0.42 * P, 8, 0.84 * P, 2, { fill: '#4e5459' })
      s += rr(ex - 2.5, -0.3 * P, 5, 0.6 * P, 1.5, { fill: '#2f3338' })
    }
    // 南侧：每段观察窗 + 温度表 + 铰链
    for (let i = 0; i < n; i++) {
      const x = x0 + (L * P / n) * (i + 0.5), sw = L * P / n
      s += rr(x - sw * .26, dw / 2 - 9, sw * .52, 6.5, 1, { fill: steam ? '#9fd6ff' : '#ffb066', opacity: .9, class: 'ay-glow', 'data-hz': .7 })
      s += circ(x + sw * .3, dw / 2 - 6, 4.4, { fill: '#f6f3e8', stroke: 'rgba(50,56,60,.55)', 'stroke-width': .9 })
      s += line(x + sw * .3, dw / 2 - 6, x + sw * .3 + 2.8, dw / 2 - 9, { stroke: C.red, 'stroke-width': 1.1 })
      s += line(x - sw * .1, dw / 2 - 1, x - sw * .1, dw / 2 + 2, { stroke: 'rgba(50,56,60,.55)', 'stroke-width': 1.6 })
    }
    // 顶面：排风短管 + 电缆槽
    for (let i = 0; i < Math.max(2, Math.round(L / 3)); i++) {
      const cx = x0 + L * P * (0.22 + i * 0.3)
      s += cyl(cx, -dw / 2 + 0.3 * P, 0.1 * P, 0.55, { fill: 'url(#gAlu)', side: '#9aa1a6' })
      s += circ(cx, -dw / 2 + 0.3 * P, 0.05 * P, { fill: '#4b5055' })
    }
    s += rect(x0 + 0.4 * P, -dw / 2 + 4, L * P - 0.8 * P, 5, { fill: 'rgba(90,96,100,.25)' })
    // 南侧燃烧器/泵组
    for (let i = 0; i < 2; i++) {
      const bx = x0 + L * P * (0.26 + i * 0.46)
      s += box(bx, dw / 2 + 3, 0.6 * P, 0.46 * P, 0.85, { fill: 'url(#gWarm)', side: '#c9b391', r: 2 })
      s += circ(bx + 0.3 * P, dw / 2 + 3 + 0.23 * P, 0.075 * P, { fill: '#6d7378' })
    }
    s += rect(x0 + 2, dw / 2 - 5, L * P - 4, 4, { fill: acc, opacity: .9 })
    s += plate(x0 + 0.6 * P, -dw / 2 + 0.45 * P, steam ? '隧道杀菌 15 PU' : '隧道烘干')
    s += hmi(x0 - 0.12 * P, dw / 2 + 0.22 * P, 'w')
    return finish({ w, d, h, kind: 'inline', svg: s, inner: [[x0, 0], [0, 0], [x0 + w * P, 0]] })
  }

  /* ================================================================ 装箱 / 裹包 */
  function packer(o) {
    const L = o.length || 4.2, w = L, d = 1.6, h = 2.0
    const acc = o.accent || C.blue
    const x0 = -L / 2 * P, dw = d * P
    let s = ''
    s += belt(x0 - 0.2 * P, -0.26 * P, L * P + 0.4 * P, 0.52 * P)
    // 机身：成型段 + 封箱段
    s += box(x0 + 2, -dw / 2 + 4, L * P - 8, dw - 8, 0.82, { fill: 'url(#gBody)', side: '#d3c9b4', r: 3 })
    s += glassRegion(x0 + 0.9 * P, -dw / 2 + 2, 1.5 * P, dw - 4)
    // 纸箱坯料仓（北侧）
    s += box(x0 + 0.45 * P, -dw / 2 - 0.34 * P, 0.9 * P, 0.42 * P, 1.15, { fill: 'url(#gWarm)', side: '#c9b391', r: 2 })
    for (let i = 0; i < 6; i++) s += line(x0 + 0.5 * P + 3, -dw / 2 - 0.3 * P + i * 2.6, x0 + 0.5 * P + 0.84 * P, -dw / 2 - 0.3 * P + i * 2.6, { stroke: 'rgba(120,92,54,.45)', 'stroke-width': 1 })
    // 封箱胶带头（悬臂）
    s += rr(x0 + L * P * .62, -8, 0.5 * P, 16, 2, { fill: '#4c5157', opacity: .9 })
    s += circ(x0 + L * P * .62 + 0.32 * P, 0, 0.13 * P, { fill: '#e8dfc8', stroke: 'rgba(90,84,70,.4)' })
    s += rect(x0 + L * P * .62 + 0.05 * P, -2.4, 0.28 * P, 4.8, { fill: '#e6d9b8', opacity: .95 })
    // 安全护栏（南侧检修口）
    s += props.railing([[x0 + 0.5 * P, dw / 2 + 6], [x0 + 2.1 * P, dw / 2 + 6]], { color: 'rgba(150,157,163,.9)' })
    s += rect(x0 + 2, dw / 2 - 6, L * P - 4, 4, { fill: acc, opacity: .9 })
    s += plate(x0 + L * P * .45, dw / 2 + 0.34 * P, '开箱 · 装箱 · 封箱')
    s += hmi(x0 + 1.05 * P, -dw / 2 - 0.12 * P, 'n', '')
    return finish({ w, d, h, kind: 'inline', svg: s, inner: [[x0, 0], [x0 + w * P / 2, 0], [x0 + w * P, 0]] })
  }

  /* 简单的玻璃罩区域（装箱段） */
  function glassRegion(x, y, w, d) {
    return rr(x, y, w, d, 3, { fill: 'url(#gGlass)', stroke: 'rgba(120,150,155,.55)', 'stroke-width': 1 }) +
      line(x + w / 2, y, x + w / 2, y + d, { stroke: 'rgba(120,150,155,.45)' }) +
      line(x, y + d / 2, x + w, y + d / 2, { stroke: 'rgba(120,150,155,.35)' }) +
      line(x + 3, y + 1.4, x + w - 3, y + 1.4, { stroke: '#b9c0c5', 'stroke-width': 1.8 })
  }

  /* ================================================================== 检测 */
  function vision(o) {
    const w = 2.6, d = 1.5, h = 2.2
    const acc = o.accent || C.green
    let s = ''
    s += belt(-w / 2 * P, -0.28 * P, w * P, 0.56 * P)
    // 龙门架：南北两根立柱 + 横梁
    s += box(-0.12 * P, -d / 2 * P, 0.24 * P, 3.2, 2.1, { fill: 'url(#gAlu)', side: '#aab1b6', r: 1 })
    s += box(-0.12 * P, d / 2 * P - 3.2, 0.24 * P, 3.2, 2.1, { fill: 'url(#gAlu)', side: '#aab1b6', r: 1 })
    s += box(-0.3 * P, -d / 2 * P + 2, 0.34 * P, d * P - 4, 2.15, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    // 相机 + 环形光
    s += rr(-0.12 * P - 9, -0.16 * P, 18, 0.32 * P, 2, { fill: '#33373c' })
    s += circ(-0.12 * P, 0, 0.085 * P, { fill: '#20242a', stroke: 'rgba(180,190,195,.6)', 'stroke-width': 1.2 })
    s += circ(-0.12 * P, 0, 0.13 * P, { fill: 'none', stroke: acc, 'stroke-width': 2.4, class: 'ay-glow', 'data-hz': 2.2, opacity: .85 })
    // 剔除气缸 + 废品箱（南侧）
    s += rr(0.5 * P, 0.1 * P, 0.2 * P, 0.3 * P, 2, { fill: '#7d848a' })
    s += box(0.9 * P, d / 2 + 2, 0.6 * P, 0.5 * P, 0.55, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    s += rect(0.92 * P + 3, d / 2 + 5, 0.54 * P, 0.44 * P, { fill: 'rgba(120,60,50,.35)' })
    s += plate(0, d / 2 - 0.16 * P, '视觉检测 · 99.5%')
    return finish({ w, d, h, kind: 'inline', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] })
  }

  /* ============================================================== 机器人工作站 */
  /*
   * 装配单元的合理形态（几何预算写死在注释里，改之前先算）：
   *   单元 4.0 × 4.0 m，围栏以内可用 ±68 px。
   *   ├ 穿越式输送带：y ∈ [-17, 17]（1.0 m 宽），东西围栏各留通过口
   *   ├ 北侧带：y ∈ [-68, -17]（1.5 m）
   *   │    ├ 机器人底座 (-34, -40)，臂长 ~48 px，朝南跨过带面
   *   │    └ 组件托盘 (-4, -62) 41×34，距底座 ≈ 50 px —— 在可达范围内
   *   ├ 带面夹具 (-10, -13) 27×27：装配工位就在带上，工件随带通过
   *   └ 控制柜 (35, -60) 25×16：栏内东北角
   * 所有内部件都必须落在 [-W/2, W/2] × [-D/2, D/2] 内（partsBoxes 供 check 校验）。
   */
  function robot(o) {
    const w = o.length ? o.length : 4.0
    const d = o.depth || 4.0
    const h = 2.4
    const W = w * P, D = d * P
    const W2 = W / 2, D2 = D / 2
    const acc = o.accent || C.orange
    const asm = o.variant === 'assembly' // 装配形态才画夹具/配料架/废品箱；卸垛码垛只留托盘+控制柜
    const beltHalf = 0.5 * P            // 半带宽 17 px
    const gap = beltHalf + 3            // 围栏通过口半高 20 px
    let s = ''
    // 1) 穿越式输送带（先画，机器/围栏压在上面）
    s += belt(-W2 + 4, -beltHalf, W - 8, beltHalf * 2)
    // 2) 围栏：东西两侧在带面处留通过口（三段折线，不倒扣）
    s += rr(-W2, -D2, W, D, 4, { fill: 'rgba(120,132,138,.055)' })
    s += props.railing([[-W2, -D2], [W2, -D2], [W2, -gap]])
    s += props.railing([[W2, gap], [W2, D2], [-W2, D2], [-W2, gap]])
    // 3) 安全光幕（西侧通过口）
    s += line(-W2, -gap, -W2, gap, { stroke: C.red, 'stroke-width': 1.6, opacity: .45, 'stroke-dasharray': '3 3' })
    // 4) 机器人：底座在北侧，臂朝南（整组旋转 180°，避免动臂 transform 被覆盖）
    const cx = -0.25 * W, cy = -0.29 * D
    s += cyl(cx, cy, 0.24 * P, 0.9, { fill: 'url(#gSteel)', side: '#8e959b' })
    s += `<g transform="rotate(180 ${S.n2(cx)} ${S.n2(cy)})">`
    s += g({ class: 'ay-rot', 'data-rpm': 1.1, 'data-cx': cx, 'data-cy': cy }, (() => {
      let r = ''
      r += rr(cx - 5, cy - 0.62 * P, 10, 0.62 * P, 5, { fill: acc })
      r += rr(cx - 3, cy - 0.58 * P, 6, 0.5 * P, 3, { fill: 'rgba(255,255,255,.3)' })
      r += circ(cx, cy - 0.62 * P, 0.11 * P, { fill: '#3c4045' })
      r += rr(cx + 0.14 * P, cy - 0.62 * P - 4, 0.62 * P, 8, 4, { fill: acc })
      r += circ(cx + 0.78 * P, cy - 0.62 * P, 0.075 * P, { fill: '#4a4f54' })
      r += rr(cx + 0.82 * P, cy - 0.62 * P - 9, 0.16 * P, 18, 2, { fill: '#2f3338' })
      r += rect(cx + 0.82 * P + 2, cy - 0.62 * P - 9, 0.16 * P - 4, 4, { fill: '#9aa1a7' })
      r += rect(cx + 0.82 * P + 2, cy - 0.62 * P + 5, 0.16 * P - 4, 4, { fill: '#9aa1a7' })
      return r
    })())
    s += `</g>`
    // 5) 组件托盘（栏内北侧，机器人可达）
    const pal = { x: -0.06 * W, y: -0.92 * D2, w: 1.2 * P, h: 1.0 * P }
    if (o.pallet !== false) s += props.pallet(pal.x, pal.y)
    // 6) 带面夹具 + 工件（仅装配形态：装配发生在带上）
    const fix = { x: -0.15 * W, y: -0.1 * D, w: 0.8 * P, h: 0.8 * P }
    if (asm) {
      s += box(fix.x, fix.y, fix.w, fix.h, 0.3, { fill: 'url(#gAlu)', side: '#aab1b6', r: 2 })
      s += rect(fix.x + 4, fix.y + 4, fix.w - 8, fix.h - 8, { fill: 'rgba(60,66,70,.18)' })
      s += rr(fix.x + 7, fix.y + 7, fix.w - 14, fix.h - 14, 2, { fill: '#c9a86a', stroke: 'rgba(70,52,24,.5)', 'stroke-width': .9 })
    }
    // 7) 控制柜（栏内东北角）
    const cab = { x: 0.52 * W2, y: -D2 + 6, w: 0.72 * P, h: 0.46 * P }
    s += box(cab.x, cab.y, cab.w, cab.h, 1.6, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    s += rect(cab.x + 5, cab.y + 5, 9, 5, { fill: '#7fd8cf', class: 'ay-glow', 'data-hz': 1.1 })
    // 8) 南侧：配料架 + 不合格品箱（仅装配形态）
    const shelf = { x: -W2 + 8, y: D2 - 34, w: 62, h: 22 }
    const bin = { x: W2 - 30, y: D2 - 32, w: 22, h: 18 }
    if (asm) {
      s += box(shelf.x, shelf.y, shelf.w, shelf.h, 1.1, { fill: 'url(#gCool)', side: '#b9bcb7', r: 1.5 })
      for (let i = 0; i < 3; i++) s += rr(shelf.x + 4 + i * 19, shelf.y + 4, 16, 14, 1, { fill: i % 2 ? '#8a6f4a' : '#3e6ea6' })
      s += box(bin.x, bin.y, bin.w, bin.h, 0.5, { fill: 'url(#gWarm)', side: '#c9b391', r: 1.5 })
      s += rect(bin.x + 3, bin.y + 3, bin.w - 6, bin.h - 6, { fill: 'rgba(160,60,50,.35)' })
    }
    const base = { x: cx - 0.26 * P, y: cy - 0.26 * P, w: 0.52 * P, h: 0.52 * P }
    return finish({
      w, d, h, kind: 'side', svg: s,
      inner: [[-W2, 0], [cx + 0.55 * P, -0.1 * P], [W2, 0]],
      partsBoxes: [
        { name: '机器人底座', ...base },
        { name: '组件托盘', ...pal },
        { name: '控制柜', ...cab },
      ].concat(asm ? [
        { name: '带面夹具', ...fix },
        { name: '配料架', ...shelf },
        { name: '不合格品箱', ...bin },
      ] : []),
    })
  }

  /* ============================================================== 机加工中心 */
  function cnc(o) {
    const w = 2.6, d = 2.2, h = 2.4
    const acc = o.accent || C.orange
    let s = ''
    s += box(-w / 2 * P, -d / 2 * P, w * P, d * P, 0.35, { fill: 'url(#gSteel)', side: '#8e959b', r: 2 })
    s += box(-w / 2 * P + 4, -d / 2 * P + 4, w * P - 8, d * P - 8, 1.9, { r: 3 })
    // 顶面：电柜 + 排屑机 + 电缆槽
    s += rr(-0.95 * P, -0.85 * P, 0.55 * P, 0.7 * P, 2, { fill: 'url(#gCool)', side: '#b9bcb7' })
    s += rr(-0.95 * P + 4, -0.85 * P + 4, 0.55 * P - 8, 0.7 * P - 8, 1, { fill: 'none', stroke: 'rgba(70,76,80,.25)' })
    s += rect(0.15 * P, -1.0 * P, 0.85 * P, 0.28 * P, { fill: 'url(#pHatch)', opacity: .8 })
    s += path(`M${-0.85 * P} ${0.35 * P} q ${0.5 * P} ${-0.35 * P} ${1.0 * P} 0`, { fill: 'none', stroke: '#4a4e53', 'stroke-width': 5, 'stroke-linecap': 'round' })
    s += path(`M${-0.85 * P} ${0.35 * P} q ${0.5 * P} ${-0.35 * P} ${1.0 * P} 0`, { fill: 'none', stroke: '#8d949a', 'stroke-width': 2, 'stroke-linecap': 'round' })
    // 南侧：观察窗 + 把手
    s += rr(-0.72 * P, d / 2 * P - 8, 1.1 * P, 7, 1.5, { fill: '#cfe3ea', opacity: .95, stroke: 'rgba(80,96,102,.45)', 'stroke-width': .9 })
    s += rr(-0.72 * P, d / 2 * P - 8, 1.1 * P, 7, 1.5, { fill: 'url(#gGlass)', opacity: .5 })
    s += rect(-0.6 * P, d / 2 * P - 5, 0.8 * P, 2, { fill: 'rgba(255,255,255,.55)' })
    s += rr(0.55 * P, d / 2 * P - 10, 0.3 * P, 6, 1, { fill: '#4c5157' })
    // 控制面板悬臂
    s += hmi(0.95 * P, 0.35 * P, 'e')
    // 排屑车 + 冷却液箱
    s += box(0.75 * P, d / 2 + 4, 0.55 * P, 0.4 * P, 0.5, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    s += box(-0.95 * P, d / 2 + 4, 0.45 * P, 0.35 * P, 0.6, { fill: 'url(#gAlu)', side: '#aab1b6', r: 2 })
    s += feet(-w / 2 * P, -d / 2 * P, w * P, d * P)
    s += rect(-w / 2 * P + 4, -d / 2 * P + 4, 4, d * P - 8, { fill: acc, opacity: .9 })
    // 圆盘刀库（俯视：12 把刀的转盘，换刀时转）—— 也是孪生视图里的回转件
    s += `<g class="ay-rot" data-rpm="1.2" data-cx="${-0.62 * P}" data-cy="${-0.5 * P}">`
    s += circ(-0.62 * P, -0.5 * P, 0.52 * P, { fill: '#9aa1a7', stroke: 'rgba(50,56,60,.55)', 'stroke-width': 1.1 })
    s += circ(-0.62 * P, -0.5 * P, 0.44 * P, { fill: '#b9c0c5' })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      s += circ(-0.62 * P + Math.cos(a) * 0.34 * P, -0.5 * P + Math.sin(a) * 0.34 * P, 3.4, { fill: '#e6eaec', stroke: 'rgba(60,66,70,.5)', 'stroke-width': .8 })
      s += circ(-0.62 * P + Math.cos(a) * 0.34 * P, -0.5 * P + Math.sin(a) * 0.34 * P, 1.3, { fill: '#6f757a' })
    }
    s += circ(-0.62 * P, -0.5 * P, 5, { fill: '#5f666b' })
    s += `</g>`
    s += plate(0, d / 2 * P - 15, '立式加工中心')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] })
  }

  /* ================================================================== 储罐 */
  function tank(o) {
    const R = (o.radius || 1.1) * P, w = (2 * (o.radius || 1.1) + 1.0), d = w, h = o.height || 3.2
    const acc = o.accent || C.teal
    const cx = 0, cy = 0
    let s = ''
    // 支腿
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      s += circ(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82, 5, { fill: '#5f656a' })
    }
    s += cyl(cx, cy, R, h, { fill: 'url(#gSteel)', side: '#8b9399' })
    // 保温拼缝 + 顶面环缝
    for (const k of [0.97, 0.8, 0.55]) s += circ(cx, cy, R * k, { fill: 'none', stroke: 'rgba(70,78,84,.22)', 'stroke-width': 1 })
    s += circ(cx, cy, R, { fill: 'none', stroke: 'rgba(60,68,74,.4)', 'stroke-width': 1.6 })
    // 顶部：搅拌电机 + 减速机 + 人孔 + 接管法兰
    s += rr(cx - 0.16 * P, cy - 0.16 * P, 0.32 * P, 0.32 * P, 3, { fill: '#3d4348' })
    s += circ(cx, cy, 0.085 * P, { fill: '#8f979d' })
    s += circ(cx, cy, 7, { fill: '#5b6166' })
    s += circ(cx + 0.52 * P, cy + 0.34 * P, 0.3 * P, { fill: 'url(#gBowl)', stroke: 'rgba(60,68,74,.45)', 'stroke-width': 1.2 })
    s += circ(cx + 0.52 * P, cy + 0.34 * P, 0.26 * P, { fill: 'none', stroke: 'rgba(255,255,255,.4)', 'stroke-width': .9 })
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.2
      const nx = cx + Math.cos(a) * R * 0.62, ny = cy + Math.sin(a) * R * 0.62
      s += circ(nx, ny, 5.5, { fill: '#c2c8cc', stroke: 'rgba(60,68,74,.45)', 'stroke-width': .8 })
      s += circ(nx, ny, 2.2, { fill: '#6d7378' })
    }
    // 爬梯（东侧）
    s += rect(cx + R - 3, cy - 0.32 * P, 0.14 * P, 0.64 * P, { fill: 'rgba(210,216,219,.85)', stroke: 'rgba(60,68,74,.4)', 'stroke-width': .9 })
    for (let i = 0; i < 7; i++) s += line(cx + R - 2, cy - 0.32 * P + 3 + i * 3.4, cx + R - 3 + 0.14 * P, cy - 0.32 * P + 3 + i * 3.4, { stroke: 'rgba(60,68,74,.5)', 'stroke-width': 1.1 })
    // 进出料管 + 阀门手轮
    s += line(cx - R, cy + 0.1 * P, cx - R - 0.55 * P, cy + 0.1 * P, { stroke: '#9aa1a7', 'stroke-width': 5, 'stroke-linecap': 'round' })
    s += line(cx - R, cy + 0.1 * P, cx - R - 0.55 * P, cy + 0.1 * P, { stroke: '#d6dbde', 'stroke-width': 2.2, 'stroke-linecap': 'round' })
    s += circ(cx - R - 0.28 * P, cy + 0.1 * P, 0.09 * P, { fill: 'none', stroke: acc, 'stroke-width': 2.5 })
    s += line(cx - R - 0.28 * P, cy - 0.15 * P, cx - R - 0.28 * P, cy + 0.35 * P, { stroke: acc, 'stroke-width': 1.6 })
    s += plate(cx, cy + R + 0.34 * P, '保温储罐')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] })
  }

  /* ================================================================== 混合 */
  function mixer(o) {
    const w = 2.8, d = 2.4, h = 2.4
    const acc = o.accent || C.yellow
    let s = ''
    s += box(-w / 2 * P + 4, -d / 2 * P + 4, 1.15 * P, 1.5 * P, 1.0, { fill: 'url(#gBody)', side: '#d3c9b4', r: 3 })
    s += box(-w / 2 * P + 4, -d / 2 * P + 4, 1.15 * P, 0.7 * P, 1.6, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    // 搅拌锅
    const cx = 0.42 * P, cy = 0.3 * P
    s += cyl(cx, cy, 0.62 * P, 0.7, { fill: 'url(#gBowl)', side: '#9aa1a7' })
    s += g({ class: 'ay-rot', 'data-rpm': 1.6, 'data-cx': cx, 'data-cy': cy }, (() => {
      let r = circ(cx, cy, 0.5 * P, { fill: 'rgba(234,217,180,.75)' })
      r += circ(cx, cy, 0.5 * P, { fill: 'none', stroke: 'rgba(255,255,255,.45)', 'stroke-width': 1.2 })
      // 螺旋搅拌桨
      r += path(`M${cx - 0.36 * P} ${cy} q ${0.18 * P} ${-0.26 * P} ${0.36 * P} 0 q ${0.18 * P} ${0.26 * P} ${0.36 * P} 0`, { fill: 'none', stroke: '#b9c1c6', 'stroke-width': 3.4, 'stroke-linecap': 'round' })
      r += line(cx, cy, cx + 0.34 * P, cy + 0.3 * P, { stroke: 'rgba(120,100,70,.35)', 'stroke-width': 2 })
      return r
    })())
    s += circ(cx, cy, 5, { fill: '#3d4348' })
    // 投料口 / 除尘罩
    s += rr(cx - 0.2 * P, cy - 0.78 * P, 0.4 * P, 0.24 * P, 2, { fill: 'url(#gAlu)', side: '#aab1b6' })
    // 围栏 / 料袋堆
    s += props.railing([[w / 2 * P - 4, -d / 2 * P + 0.3 * P], [w / 2 * P - 4, d / 2 * P - 0.3 * P]], { color: 'rgba(150,157,163,.85)' })
    s += props.bins(-w / 2 * P + 4, d / 2 * P - 0.9 * P, 2, 1, '#8a6f4a')
    s += plate(0, d / 2 * P - 0.16 * P, '螺旋混合机')
    s += hmi(0.95 * P, -0.75 * P, 'n', '')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[-w / 2 * P, 0], [cx, cy], [w / 2 * P, 0]] })
  }

  /* ============================================================== 批次炉 / 烘箱 */
  function oven(o) {
    const n = Math.max(1, o.batch || 1)
    const W = Math.max(2.8, Math.ceil(Math.sqrt(n * 1.6)) * 0.42 + 1.2) * P
    const D = 2.4 * P, w = W / P, d = 2.4, h = 2.8
    const acc = o.accent || C.orange
    const x0 = -W / 2, y0 = -D / 2
    let s = ''
    s += box(x0, y0, W, D, h, { fill: 'url(#gCool)', side: '#bcc1bd', r: 3 })
    // 南侧双开门（铰链 + 门锁 + 观察窗）
    s += rect(x0 + 6, D - 14, W - 12, 10, { fill: 'rgba(255,214,170,.55)', stroke: 'rgba(90,80,66,.35)', 'stroke-width': .9 })
    s += line(0, D - 14, 0, D - 4, { stroke: 'rgba(60,58,52,.5)', 'stroke-width': 1.6 })
    s += circ(x0 + 14, D - 9, 2.6, { fill: '#4c5157' })
    s += circ(W / 2 - 14, D - 9, 2.6, { fill: '#4c5157' })
    s += rect(x0 + 0.55 * P, D - 12, 0.5 * P, 6, { fill: '#ffd9a0', class: 'ay-glow', 'data-hz': .5, opacity: .95 })
    // 顶部：排风 + 检修口 + 保温拼缝
    s += rect(x0 + 8, y0 + 8, W - 16, D - 16, { fill: 'none', stroke: 'rgba(80,86,90,.2)', rx: 2 })
    s += cyl(x0 + W * 0.78, y0 + 0.34 * P, 0.13 * P, 1.1, { fill: 'url(#gAlu)', side: '#9aa1a6' })
    s += circ(x0 + W * 0.78, y0 + 0.34 * P, 0.055 * P, { fill: '#43484d' })
    s += rr(x0 + 0.4 * P, y0 + 0.4 * P, 0.7 * P, 0.55 * P, 2, { fill: 'url(#gSteel)', side: '#8e959b' })
    // 燃烧器 + 控制柜（南侧外挂）
    s += box(x0 + W - 0.7 * P, D + 4, 0.6 * P, 0.45 * P, 0.9, { fill: 'url(#gWarm)', side: '#c9b391', r: 2 })
    s += box(x0 + 0.2 * P, D + 4, 0.9 * P, 0.4 * P, 1.7, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    s += rect(x0 + 0.2 * P + 5, D + 8, 9, 5, { fill: '#7fd8cf', class: 'ay-glow', 'data-hz': 1.1 })
    // 批次小车轨道（北侧）
    s += rollerBed(x0 + 0.3 * P, y0 - 0.42 * P, W - 0.6 * P, 0.36 * P)
    s += rect(x0, y0 + D - 5, W, 4, { fill: acc, opacity: .9 })
    s += plate(0, D + 0.52 * P, '批次热风循环炉')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[x0, 0], [0, 0], [W / 2, 0]] })
  }

  /* ============================================================ 化成 / 老化架 */
  function formation(o) {
    const n = Math.max(1, o.batch || 1)
    const W = Math.min(10, Math.ceil(Math.sqrt(n * 2))) * 0.5 * P + 1.0 * P
    const D = 2.2 * P, w = W / P, d = 2.2, h = 3.0
    const acc = o.accent || C.green
    const x0 = -W / 2
    let s = ''
    s += box(x0, -D / 2, W, D, h, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    // 架体：横梁 + 通道
    for (let i = 0; i < 6; i++) s += line(x0 + 8 + i * ((W - 16) / 5), -D / 2 + 10, x0 + 8 + i * ((W - 16) / 5), D / 2 - 10, { stroke: 'rgba(80,86,90,.25)', 'stroke-width': 1.4 })
    // LED 通道指示灯（成排小点，随状态闪）
    for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) {
      s += rect(x0 + 12 + i * ((W - 24) / 13), -D / 2 + 22 + r * 18, 4.4, 2.4, { fill: '#3f7d55', class: 'ay-glow', 'data-hz': 2.6 + r * .3, opacity: .9 })
    }
    // 母排槽 / 排风罩
    s += rect(x0 + 6, D / 2 - 12, W - 12, 6, { fill: 'url(#pHatchFine)', opacity: .8 })
    s += box(x0 + W - 0.55 * P, -D / 2 - 0.4 * P, 0.55 * P, 0.36 * P, 1.6, { fill: 'url(#gAlu)', side: '#aab1b6', r: 2 })
    s += rect(x0, -D / 2 + 4, W, 4, { fill: acc, opacity: .9 })
    s += plate(0, D / 2 + 0.3 * P, '化成老化架')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[x0, 0], [0, 0], [W / 2, 0]] })
  }

  /* ================================================================== 装配台 */
  function bench(o) {
    const w = 2.8, d = 1.5, h = 1.2
    const acc = o.accent || C.teal
    let s = ''
    s += props.workbench(-1.15 * P, -0.35 * P, 2.3, 0.7)
    // ESD 台垫 + 料盒 + 工具平衡器
    s += rect(-1.05 * P, -0.28 * P, 2.1 * P, 0.5 * P, { fill: 'url(#gMat)', opacity: .95 })
    s += props.bins(-1.0 * P, -0.3 * P, 3, 1, '#3e6ea6')
    s += circ(0.75 * P, 0.0, 0.09 * P, { fill: '#4c5157' })
    s += line(0.75 * P, 0.0, 0.55 * P, 0.16 * P, { stroke: '#7d848a', 'stroke-width': 1.4 })
    s += rr(-0.25 * P, -0.24 * P, 0.5 * P, 0.36 * P, 2, { fill: 'rgba(255,255,255,.5)', stroke: 'rgba(80,90,88,.35)' })
    s += props.person(-0.05 * P, 0.62 * P, { suit: '#3d5470', hat: '#e6b442' })
    s += rect(-1.15 * P, 0.36 * P, 2.3 * P, 4, { fill: acc, opacity: .9 })
    s += plate(0, -0.52 * P, '装配工位')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] })
  }

  /* ================================================================== 测试台 */
  function tester(o) {
    const w = 3.0, d = 1.6, h = 2.0
    const acc = o.accent || C.blue
    let s = ''
    s += box(-1.4 * P, -0.6 * P, 1.2 * P, 0.9 * P, 1.9, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    for (let i = 0; i < 3; i++) s += rect(-1.32 * P, -0.52 * P + i * 0.28 * P, 0.55 * P, 0.2 * P, { fill: '#8fd8d0', class: 'ay-glow', 'data-hz': 1.3 + i * .2, opacity: .95 })
    s += box(0.1 * P, -0.55 * P, 1.0 * P, 0.75 * P, 0.85, { fill: 'url(#gBody)', side: '#d3c9b4', r: 2 })
    s += rr(0.2 * P, -0.42 * P, 0.8 * P, 0.5 * P, 2, { fill: '#c8ced2', stroke: 'rgba(70,78,84,.4)' })
    s += circ(0.6 * P, -0.17 * P, 0.1 * P, { fill: '#eef2f4', stroke: 'rgba(70,78,84,.45)' })
    s += props.person(-0.1 * P, 0.5 * P, { suit: '#3d5470', hat: '#d8d2c4' })
    s += rect(-1.4 * P, 0.36 * P, 2.6 * P, 4, { fill: acc, opacity: .9 })
    s += plate(0, -0.78 * P, '功能测试')
    return finish({ w, d, h, kind: 'side', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] })
  }

  /* =============================================================== 通用封闭工位 */
  function cell(o) {
    const w = o.length || 3.0, d = 2.4, h = 2.4
    const acc = o.accent || C.teal
    const W = w * P, D = d * P
    let s = ''
    s += box(-W / 2, -D / 2, W, D, h, { fill: 'url(#gCool)', side: '#bcc1bd', r: 3 })
    s += rr(-W / 2 + 8, -D / 2 + 8, W - 16, D - 16, 3, { fill: 'url(#gGlass)', stroke: 'rgba(120,150,155,.5)', 'stroke-width': 1 })
    s += rect(-W / 2 + 12, -D / 2 + 12, W - 24, 10, { fill: o.glow || '#ffd9a0', class: 'ay-glow', 'data-hz': .8, opacity: .8 })
    for (let i = 1; i < 3; i++) s += line(-W / 2 + (W / 3) * i, -D / 2 + 6, -W / 2 + (W / 3) * i, D / 2 - 6, { stroke: 'rgba(90,100,105,.35)', 'stroke-width': .9 })
    s += box(W / 2 - 0.5 * P, -0.3 * P, 0.4 * P, 0.5 * P, 1.8, { fill: 'url(#gCool)', side: '#b9bcb7', r: 2 })
    s += rect(-W / 2, D / 2 - 5, W, 4, { fill: acc, opacity: .9 })
    s += plate(0, D / 2 + 0.3 * P, o.name || '工艺单元')
    return finish({ w, d, h, kind: 'inline', svg: s, inner: [[-W / 2, 0], [0, 0], [W / 2, 0]] })
  }

  function finish(m) {
    return m
  }


  /* ==================================================== 物流与公用（平面图）
   * 立体仓库 / AGV / 冷却泵组：离散装配线与仓储线常用的三类资产。
   * 同样遵守"真实占地 + 高度块 + 零件级细节"的画法。
   */
  const plateBar = (x, y, w) => rr(x - w / 2, y - 4, w, 8, 1, { fill: 'rgba(250,248,240,.9)', stroke: 'rgba(90,84,70,.45)', 'stroke-width': .6 }) +
    line(x - w / 2 + 3, y - 1, x + w / 2 - 3, y - 1, { stroke: 'rgba(70,64,50,.3)', 'stroke-width': .8 })

  /* ============================================================ 立体仓库 */
  function asrs(o) {
    const W = 7.2 * P, D = 5.2 * P, H = 5.2
    const acc = o.accent || C.teal
    const x0 = -W / 2, y0 = -D / 2
    let s = ''
    // 两排货架（各 1.3 m 深），中间 1.6 m 巷道
    for (const side of [-1, 1]) {
      const rz = side < 0 ? y0 + 2 : D / 2 - 3.3
      s += box(x0 + 10, rz, W - 20, 1.3 * P, H, { fill: 'url(#gCool)', side: '#b9bcb7', r: 1.5 })
      // 货位：8 列 × 4 层，顶面看到托盘
      for (let c = 0; c < 8; c++) {
        const bx = x0 + 16 + c * ((W - 32) / 8)
        for (let l = 0; l < 4; l++) {
          const on = (c * 3 + l * 5) % 7 !== 0
          if (!on) continue
          s += rr(bx + 3, rz + 4 + l * 9, (W - 32) / 8 - 6, 1.3 * P - 8, 1, {
            fill: l % 2 ? '#cbb08a' : '#d8cfba',
            stroke: 'rgba(90,76,52,.35)', 'stroke-width': .7,
          })
          s += line(bx + 5, rz + 7 + l * 9, bx + (W - 32) / 8 - 5, rz + 7 + l * 9, { stroke: 'rgba(255,255,255,.5)', 'stroke-width': .9 })
        }
      }
      // 立柱
      for (let c = 0; c <= 8; c++) s += rr(x0 + 16 + c * ((W - 32) / 8) - 2, rz, 4, 1.3 * P, .5, { fill: '#7b8288' })
    }
    // 巷道 + 堆垛机轨道
    s += rect(x0 + 10, -0.8 * P, W - 20, 1.6 * P, { fill: 'rgba(70,66,56,.12)' })
    s += line(x0 + 14, 0, x0 + W - 14, 0, { stroke: '#8d949a', 'stroke-width': 3.5 })
    s += line(x0 + 14, 0, x0 + W - 14, 0, { stroke: '#d3d8da', 'stroke-width': 1.2 })
    // 堆垛机（会动）
    s += `<g class="asrs-crane">`
    s += box(-14, -0.5 * P, 0.7 * P, 1.0 * P, 2.2, { fill: 'url(#gWarm)', side: '#c9b391', r: 1.5 })
    s += rr(-14 + 4, -0.5 * P + 3, 0.7 * P - 8, 8, 1, { fill: '#d9a13a' })
    s += line(-14 + 0.35 * P - 10, 0, -14 + 0.35 * P - 22, 0, { stroke: '#9aa1a7', 'stroke-width': 2 })
    s += line(-14 + 0.35 * P + 10, 0, -14 + 0.35 * P + 22, 0, { stroke: '#9aa1a7', 'stroke-width': 2 })
    s += `</g>`
    // 出入库输送口（东端）
    s += box(W / 2 - 0.9 * P, -0.5 * P, 0.9 * P, 1.0 * P, 0.8, { fill: 'url(#gAlu)', side: '#aab1b6', r: 1 })
    s += rect(x0, D / 2 - 5, W, 4, { fill: acc, opacity: .9 })
    s += plateBar(0, D / 2 + 0.32 * P, 46)
    return {
      w: W / P, d: D / P, h: H, kind: 'side', svg: s,
      entry: [W / 2, 0], exit: [W / 2, 0],
      inner: [[W / 2 - 20, 0], [W / 2 - 60, 0], [0, 0]],
    }
  }

  /* ============================================================ AGV */
  function agv(o) {
    const w = 1.9, d = 1.1, h = 1.15
    const W = w * P, D = d * P
    let s = ''
    // 车体
    s += box(-W / 2, -D / 2, W, D, 0.42, { fill: 'url(#gWarm)', side: '#c9a24a', r: 3 })
    s += rr(-W / 2 + 5, -D / 2 + 5, W - 10, D - 10, 2, { fill: 'none', stroke: 'rgba(120,86,26,.45)', 'stroke-width': 1 })
    // 四个轮
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      s += circ(sx * (W / 2 - 9), sy * (D / 2 - 8), 6.5, { fill: '#20242a', stroke: 'rgba(0,0,0,.6)' })
      s += circ(sx * (W / 2 - 9), sy * (D / 2 - 8), 2.4, { fill: '#6f757a' })
    }
    // 载货托盘 + 料箱
    s += rr(-0.55 * P, -0.4 * P, 1.1 * P, 0.8 * P, 1.5, { fill: '#c9a878', stroke: 'rgba(90,66,38,.5)' })
    s += rr(-0.52 * P, -0.37 * P, 1.04 * P, 0.74 * P, 1.2, { fill: '#2f6f74', stroke: 'rgba(20,45,45,.5)' })
    s += rr(-0.42 * P, -0.28 * P, 0.84 * P, 0.56 * P, 1, { fill: 'none', stroke: 'rgba(255,255,255,.3)', 'stroke-width': 1 })
    // 顶灯 + 信标
    s += circ(W / 2 - 12, -D / 2 + 9, 3.2, { fill: '#f2a93e', class: 'agv-beacon' })
    s += rect(-W / 2 + 6, -2, 12, 4, { fill: '#9fe8ff', opacity: .85 })
    // 方向箭头
    s += path(`M${W / 2 - 20} 0 l10 -6 l0 12 z`, { fill: 'rgba(40,30,10,.45)' })
    return { w, d, h, kind: 'side', svg: s, entry: [0, 0], exit: [0, 0], inner: [[0, 0], [1, 0]] }
  }

  /* ============================================================ 冷却泵组 */
  function pump(o) {
    const w = 2.3, d = 1.6, h = 1.2
    const W = w * P, D = d * P
    let s = ''
    s += box(-W / 2, -D / 2, W, D, 0.18, { fill: 'url(#gSteel)', side: '#8b9197', r: 1.5 })
    s += rect(-W / 2 + 4, -D / 2 + 4, W - 8, D - 8, { fill: 'rgba(60,64,68,.18)' })
    // 泵壳 + 电机
    s += cyl(-0.42 * P, 0, 0.34 * P, 0.62, { fill: 'url(#gSteel)', side: '#8b9197' })
    s += circ(-0.42 * P, 0, 0.26 * P, { fill: '#b9c0c5', stroke: 'rgba(60,66,70,.5)' })
    s += circ(-0.42 * P, 0, 0.08 * P, { fill: '#5f666b' })
    s += rr(0.05 * P, -0.3 * P, 0.72 * P, 0.6 * P, 3, { fill: 'url(#gAlu)', side: '#9aa1a6' })
    for (let i = 0; i < 7; i++) s += line(0.1 * P + i * 0.09 * P, -0.26 * P, 0.1 * P + i * 0.09 * P, 0.26 * P, { stroke: 'rgba(70,76,80,.35)', 'stroke-width': 1 })
    // 管路 + 阀门
    s += line(-0.42 * P, -0.4 * P, -0.42 * P, D / 2 - 3, { stroke: '#8d959b', 'stroke-width': 7, 'stroke-linecap': 'round' })
    s += line(-0.42 * P, -0.4 * P, -0.42 * P, D / 2 - 3, { stroke: '#d6dbde', 'stroke-width': 3, 'stroke-linecap': 'round' })
    s += circ(-0.42 * P, -0.4 * P, 0.08 * P, { fill: 'none', stroke: C.red, 'stroke-width': 2 })
    s += cyl(0.62 * P, 0.42 * P, 0.12 * P, 0.3, { fill: 'url(#gAlu)', side: '#aab1b6' })
    // 压力表
    s += circ(-0.05 * P, D / 2 - 0.3 * P, 0.1 * P, { fill: '#f4f1e6', stroke: 'rgba(60,66,70,.45)' })
    s += line(-0.05 * P, D / 2 - 0.3 * P, 0.0, D / 2 - 0.36 * P, { stroke: C.red, 'stroke-width': 1.4 })
    s += plateBar(0, D / 2 + 0.28 * P, 34)
    return { w, d, h, kind: 'side', svg: s, entry: [0, 0], exit: [0, 0], inner: [[0, 0], [1, 0]] }
  }



  /* ====================================================== SMT 产线设备（平面图）
   * 上/下板机（弹匣）· 锡膏印刷机（钢网 + 往复刮刀）· 贴片机（两排飞达 + 龙门 + 贴装头）· 回流焊（多温区）
   * 画法遵循同一套：真实占地、高度块、统一光源、零件级细节。
   */
  /* PCB 板面：阻焊绿 + 焊盘/走线示意 */
  const pcb = (x, y, w, d) => {
    let s = rect(x, y, w, d, { fill: '#2f6b4f', stroke: 'rgba(20,50,36,.6)', 'stroke-width': 1 })
    for (let i = 1; i < 4; i++) s += line(x, y + (d / 4) * i, x + w, y + (d / 4) * i, { stroke: 'rgba(120,180,140,.18)', 'stroke-width': .8 })
    for (let i = 0; i < 6; i++) s += rect(x + 3 + (i % 3) * ((w - 6) / 3), y + 3 + Math.floor(i / 3) * ((d - 6) / 2), Math.max(2, (w - 6) / 3 - 3), Math.max(2, (d - 6) / 2 - 3), { fill: 'rgba(220,200,140,.5)' })
    return s
  }
  /* ==================================================== 上板机 / 下板机 */
  function magazine(o) {
    const w = 1.3, d = 1.9, h = 1.8
    const acc = o.accent || C.teal
    const unload = o.variant === 'unload'
    let s = ''
    s += box(-w / 2 * P, -d / 2 * P, w * P, d * P, h, { r: 2 })
    // 弹匣：两列 × 8 层板槽
    for (const sx of [-0.22, 0.22]) {
      s += rr(sx * P - 0.16 * P, -0.8 * P, 0.32 * P, 1.55 * P, 1.5, { fill: '#4c545b' })
      for (let i = 0; i < 8; i++) s += line(sx * P - 0.14 * P, -0.72 * P + i * 0.19 * P, sx * P + 0.14 * P, -0.72 * P + i * 0.19 * P, { stroke: 'rgba(200,220,210,.55)', 'stroke-width': 1.4 })
    }
    // 升降台（会动）
    s += `<g class="mgz-lift"><rect x="${n2(-0.3 * P)}" y="${n2(-0.86 * P)}" width="${n2(0.6 * P)}" height="6" rx="1.5" fill="#d9a13a"/></g>`
    // 出板轨道
    s += rect(0.3 * P, -0.28 * P, 0.4 * P, 0.56 * P, { fill: '#5b6167' })
    s += rect(0.34 * P, -0.2 * P, 0.32 * P, 0.4 * P, { fill: '#8d949a' })
    s += smtPlate(0, 0.98 * P, 50)
    s += rect(-w / 2 * P, d / 2 * P - 5, w * P, 4, { fill: acc, opacity: .9 })
    return { w, d, h, kind: 'side', svg: s, inner: [[w / 2 * P, 0], [0.3 * P, 0], [w / 2 * P, 0]] }
  }

  /* ======================================================== 锡膏印刷机 */
  function printer(o) {
    const w = 2.7, d = 2.2, h = 2.2
    const acc = o.accent || C.orange
    let s = ''
    s += box(-w / 2 * P, -d / 2 * P, w * P, d * P, 0.9, { r: 3 })
    // 顶面：钢网 + 刮刀 + PCB
    s += rect(-1.15 * P, -1.0 * P, 2.3 * P, 2.0 * P, { fill: 'rgba(120,110,90,.10)' })
    s += rr(-0.75 * P, -0.62 * P, 1.5 * P, 1.24 * P, 2, { fill: 'url(#gAlu)', stroke: 'rgba(80,86,90,.45)', 'stroke-width': 1.2 })
    s += rect(-0.52 * P, -0.42 * P, 1.04 * P, 0.84 * P, { fill: 'rgba(70,78,84,.12)' })
    s += pcb(-0.5 * P, -0.4 * P, 1.0 * P, 0.8 * P)
    // 刮刀（会扫）
    s += `<g class="prn-squeegee"><rect x="${n2(-0.6 * P)}" y="${n2(-0.7 * P)}" width="${n2(1.2 * P)}" height="${n2(0.14 * P)}" rx="2" fill="#9aa1a7" stroke="rgba(60,66,70,.5)"/><rect x="${n2(-0.6 * P)}" y="${n2(-0.7 * P)}" width="${n2(1.2 * P)}" height="4" rx="1" fill="#d9dde0"/></g>`
    // 锡膏筒
    s += cyl(0.95 * P, -0.72 * P, 0.14 * P, 0.6, { fill: 'url(#gAlu)', side: '#aab1b6' })
    s += circ(0.95 * P, -0.72 * P, 0.05 * P, { fill: '#8d949a' })
    // 进出板轨道
    s += rect(-w / 2 * P, -0.22 * P, 0.35 * P, 0.44 * P, { fill: '#5b6167' })
    s += rect(w / 2 * P - 0.35 * P, -0.22 * P, 0.35 * P, 0.44 * P, { fill: '#5b6167' })
    s += smtHmi(1.35 * P, 0.82 * P, 'e')
    s += smtPlate(0, 1.02 * P, 56)
    s += rect(-w / 2 * P, d / 2 * P - 5, w * P, 4, { fill: acc, opacity: .9 })
    return { w, d, h, kind: 'inline', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] }
  }

  /* ============================================================ 贴片机 */
  function mounter(o) {
    const fast = o.variant !== 'slow' && o.variant !== 'odd'
    const w = fast ? 3.2 : 3.0
    const d = 2.6, h = 2.3
    const acc = o.accent || (fast ? C.blue : C.sea)
    const heads = fast ? 4 : o.variant === 'odd' ? 1 : 2
    let s = ''
    s += box(-w / 2 * P, -d / 2 * P, w * P, d * P, h, { r: 3 })
    // 轨道贯穿
    s += rect(-w / 2 * P, -0.26 * P, w * P, 0.52 * P, { fill: '#4c545b' })
    s += rect(-w / 2 * P, -0.2 * P, w * P, 0.4 * P, { fill: '#8d949a' })
    s += pcb(-0.55 * P, -0.24 * P, 1.1 * P, 0.48 * P)
    // 飞达（料站）两排：每排 10 个槽位，带料盘
    const n = fast ? 10 : 8
    for (const sy of [-1, 1]) {
      const y0 = sy * (0.42 * P)
      s += rect(-w / 2 * P + 10, sy > 0 ? y0 : y0 - 0.5 * P, w * P - 20, 0.5 * P, { fill: 'rgba(60,68,74,.16)' })
      for (let i = 0; i < n; i++) {
        const x = -w / 2 * P + 16 + i * ((w * P - 32) / n)
        s += rr(x, sy > 0 ? y0 + 3 : y0 - 0.5 * P + 3, (w * P - 32) / n - 4, 0.44 * P, 1, { fill: '#3f464c' })
        s += circ(x + ((w * P - 32) / n - 4) / 2, sy > 0 ? y0 + 3 + 0.22 * P : y0 - 0.5 * P + 3 + 0.22 * P, 0.09 * P, { fill: i % 3 === 0 ? '#8a6f4a' : '#566' })
        s += rect(x + 2, sy > 0 ? y0 + 6 : y0 - 0.5 * P + 6, 3, 0.32 * P, { fill: 'rgba(200,220,210,.35)' })
      }
    }
    // 龙门 + 贴装头（会动）
    s += rect(-w / 2 * P + 8, -0.55 * P, w * P - 16, 0.16 * P, { fill: '#7d848a' })
    let hd = ''
    for (let i = 0; i < heads; i++) {
      const x = -0.4 * P + i * (0.8 * P / Math.max(1, heads - 1 || 1))
      hd += rr(x - 0.12 * P, -0.62 * P, 0.24 * P, 0.3 * P, 2, { fill: '#2f3438' })
      hd += circ(x, -0.4 * P, 0.045 * P, { fill: '#c9ced2' })
    }
    s += `<g class="mnt-head">${hd}</g>`
    // 视觉相机 + 三色灯
    s += rr(0.95 * P, -0.66 * P, 0.3 * P, 0.24 * P, 1.5, { fill: '#33373c' })
    s += circ(0.95 * P + 0.15 * P, -0.54 * P, 0.05 * P, { fill: '#7fd8cf', class: 'ay-glow', 'data-hz': 1.4 })
    s += smtHmi(-w / 2 * P - 0.05 * P, 0.95 * P, 'w')
    s += smtPlate(0, 1.08 * P, o.variant === 'odd' ? 44 : fast ? 52 : 48)
    s += rect(-w / 2 * P, d / 2 * P - 5, w * P, 4, { fill: acc, opacity: .9 })
    return { w, d, h, kind: 'inline', svg: s, inner: [[-w / 2 * P, 0], [0, 0], [w / 2 * P, 0]] }
  }

  /* ========================================================== 回流焊 */
  function reflow(o) {
    const L = o.length || 9.2, w = L, d = 1.7, h = 1.9
    const acc = o.accent || C.orange
    const x0 = -L / 2 * P, dw = d * P
    const zones = o.zones || 8
    let s = ''
    // 贯穿轨道
    s += rect(x0, -0.24 * P, L * P, 0.48 * P, { fill: '#4c545b' })
    s += rect(x0, -0.18 * P, L * P, 0.36 * P, { fill: '#8d949a' })
    // 机身：分段温区
    s += box(x0, -dw / 2, L * P, dw, h, { fill: 'url(#gSteel)', side: '#8a9298', r: 3 })
    for (let i = 1; i < zones; i++) {
      const x = x0 + (L * P / zones) * i
      s += line(x, -dw / 2 + 3, x, dw / 2 - 3, { stroke: 'rgba(60,66,70,.45)', 'stroke-width': 1.3 })
      s += line(x + 1.4, -dw / 2 + 6, x + 1.4, dw / 2 - 6, { stroke: 'rgba(255,255,255,.35)', 'stroke-width': .9 })
    }
    // 温区顶盖：每区一个加热罩 + 温度贴
    for (let i = 0; i < zones; i++) {
      const x = x0 + (L * P / zones) * (i + 0.5)
      const hot = i >= 2 && i <= 5
      s += rr(x - 12, -dw / 2 + 6, 24, 0.44 * P, 2, { fill: hot ? '#d0703a' : '#b9bfc3', opacity: hot ? .9 : .8, stroke: 'rgba(60,66,70,.35)', 'stroke-width': .9 })
      // 温区不写字（第二行是镜像的）：用三道刻度代替
      for (let t = 0; t < 3; t++) s += line(x - 6 + t * 6, -dw / 2 + 12, x - 6 + t * 6, -dw / 2 + 24, { stroke: 'rgba(60,66,70,.45)', 'stroke-width': 1.2 })
    }
    // 冷却段（末端）与排风
    s += rect(x0 + L * P * 0.86, -dw / 2 + 5, L * P * 0.12, dw - 10, { fill: 'rgba(120,180,200,.28)' })
    for (let i = 0; i < 3; i++) s += cyl(x0 + L * P * (0.2 + i * 0.28), -dw / 2 - 0.3 * P, 0.12 * P, 0.7, { fill: 'url(#gAlu)', side: '#9aa1a6' })
    // 控制柜 + 进/出口罩
    s += box(-L / 2 * P - 0.55 * P, -0.5 * P, 0.5 * P, 1.0 * P, 1.7, { fill: 'url(#gCool)', side: '#b9bcb7' })
    s += rect(-L / 2 * P - 0.55 * P + 5, -0.5 * P + 6, 16, 12, { fill: '#7fd8cf', class: 'ay-glow', 'data-hz': 1.0 })
    for (const ex of [x0, x0 + L * P]) {
      s += rr(ex - 4, -0.4 * P, 8, 0.8 * P, 2, { fill: '#4e5459' })
    }
    s += rect(x0 + 2, dw / 2 - 5, L * P - 4, 4, { fill: acc, opacity: .9 })
    s += smtPlate(x0 + 0.7 * P, -dw / 2 + 0.42 * P, 62)
    return { w, d, h, kind: 'inline', svg: s, inner: [[x0, 0], [0, 0], [x0 + L * P, 0]] }
  }

  /* 小工具：金属铭牌（不写字） */
  function smtPlate(x, y, w) {
    return rr(x - w / 2, y - 4, w, 8, 1, { fill: 'rgba(250,248,240,.9)', stroke: 'rgba(90,84,70,.45)', 'stroke-width': .6 }) +
      line(x - w / 2 + 3, y - 1, x + w / 2 - 3, y - 1, { stroke: 'rgba(70,64,50,.3)', 'stroke-width': .8 })
  }
  function smtHmi(x, y, side) {
    const dx = side === 'e' ? 1 : -1
    const ax = x + dx * 12
    let s = line(x, y, ax, y, { stroke: '#5c6167', 'stroke-width': 3, 'stroke-linecap': 'round' })
    s += circ(ax, y, 3.2, { fill: '#3c4045' })
    s += rr(ax - 8, y - 6, 16, 12, 2, { fill: '#3a3e43', stroke: 'rgba(20,24,28,.6)', 'stroke-width': .8 })
    s += rect(ax - 6, y - 4, 12, 8, { fill: '#7fd8cf', opacity: .9 })
    return s
  }


  AY.mach = { filler, tunnel, packer, vision, robot, cnc, tank, mixer, oven, formation, bench, tester, cell, asrs, agv, pump, magazine, printer, mounter, reflow }
  AY.machAlias = {
    depal: 'robot', palletizer: 'robot', seamer: 'filler', capper: 'filler', washer: 'tunnel',
    pasteurizer: 'tunnel', dryer: 'tunnel', cooler: 'tunnel', lathe: 'cnc', machine: 'cnc',
    assembly: 'bench', inspect: 'vision', pack: 'packer', pallet: 'robot', reactor: 'tank',
    fermenter: 'tank', aging: 'formation', burnin: 'formation', proofer: 'oven',
    warehouse: 'asrs', asrs: 'asrs', stacker: 'asrs', coolant: 'pump', chiller: 'pump',
    loader: 'magazine', unloader: 'magazine', magazine: 'magazine',
    spi: 'vision', aoi: 'vision', smt: 'mounter', smto: 'reflow',
  }
})(typeof globalThis !== 'undefined' ? globalThis : window)
