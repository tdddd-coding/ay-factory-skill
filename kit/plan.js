/*
 * ay-factory-skill · 平面绘制内核 (plan.js)
 *
 * 投影约定：俯视正交平面（plan view）。没有透视、没有相机、没有 WebGL。
 * 物体的"厚"用**统一方向的高度块**表达：底面沿 (+dx, +dy) 平移一个正比于
 * 真实高度的距离，露出南/东两条侧壁；顶面永远画在正位、永远是主角。
 * 这样既有实体的分量感，又不改变俯视读图（布局、缓冲、物流仍然一眼可读）。
 *
 * 光照约定：太阳在西北（左上），所以——
 *   阴影、侧壁、AO 全部落向东南；
 *   顶面渐变从左上偏亮到右下偏暗。
 * 全场景统一，不许有例外，否则立刻显得"贴纸感"。
 *
 * 单位：真实米制。P = px/m。所有构件按真实尺寸画。
 */
;(function (root) {
  'use strict'
  const AY = (root.AY = root.AY || {})

  const P = 34 // px per metre
  const SUN = 0 // 光照正上方：高度块只向下露侧壁。这样线体镜像折叠时
                 // 也不会出现"两处光源"——俯视图里这是最诚实的做法。
  const RELIEF = 0.115 // 每米高度对应的像素厚度（relative to P）

  /* ------------------------------------------------------------- 调色 */
  const C = {
    cream: '#efe8d8', paper: '#f7f2e6', bone: '#e2dccd', sand: '#d8cfba',
    teal: '#2e7d83', sea: '#3f9a8f', orange: '#e2713a', blue: '#3e6ea6',
    navy: '#26405f', yellow: '#e6b442', green: '#5c9a63', red: '#c7473a',
    graphite: '#40444a', charcoal: '#272a2e', steel: '#a9b0b6', alu: '#c9ced2',
    chrome: '#dfe4e7', copper: '#b8763f',
    floor: '#b5b0a4', floorLit: '#c0bbaf', walk: '#9aab87', tape: '#e8bd3f',
    glass: '#dbe9ec', screen: '#8fd8d0',
  }

  /* ------------------------------------------------------------- 工具 */
  const n2 = (v) => (Math.round(v * 100) / 100)
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  function at(o) {
    let s = ''
    for (const k in o) {
      const v = o[k]
      if (v == null || v === false) continue
      s += ` ${k}="${typeof v === 'number' ? n2(v) : v}"`
    }
    return s
  }
  const el = (tag, o, inner) => `<${tag}${at(o)}${inner != null ? `>${inner}</${tag}>` : '/>'}`
  const rect = (x, y, w, d, o = {}) => el('rect', Object.assign({ x, y, width: w, height: d }, o))
  const rr = (x, y, w, d, r, o = {}) => rect(x, y, w, d, Object.assign({ rx: r }, o))
  const circ = (x, y, r, o = {}) => el('circle', Object.assign({ cx: x, cy: y, r }, o))
  const line = (x1, y1, x2, y2, o = {}) => el('line', Object.assign({ x1, y1, x2, y2 }, o))
  const path = (d, o = {}) => el('path', Object.assign({ d }, o))
  const txt = (x, y, s, o = {}) => el('text', Object.assign({ x, y }, o), esc(s))
  const g = (o, inner) => el('g', o, inner)
  const deg = (a) => (a * 180) / Math.PI

  /* 真实高度 → 像素厚度（统一方向，正交，不做透视缩放） */
  const relief = (h) => Math.max(2, h * P * RELIEF)

  /* ------------------------------------------------------------- 材质 */
  // 顶面：左上亮 → 右下暗，两色即可，别加第三层（会脏）
  const FILL = {
    body: 'url(#gBody)', bodyCool: 'url(#gCool)', bodyWarm: 'url(#gWarm)',
    steel: 'url(#gSteel)', alu: 'url(#gAlu)', glass: 'url(#gGlass)',
    floor: C.floor, mat: 'url(#gMat)',
  }
  const SIDE = {
    body: '#d3c9b4', bodyCool: '#c3c5c0', bodyWarm: '#d6c7ad',
    steel: '#8e959b', alu: '#aab1b6', glass: '#bdcdd0',
  }

  /**
   * 高度块：底面（阴影侧壁）沿东南平移，顶面正位。
   * 这是"写实但不 3D"的唯一手段，全场景只用这一个函数造厚度。
   * 三层影：投在地上的长影（光源西北）、贴地接触影、侧壁。少一层就飘。
   */
  function block(x, y, w, d, r, h, o = {}) {
    const k = relief(h)
    const dx = k * SUN, dy = k
    const topFill = o.fill || FILL.body
    const side = o.side || SIDE.body
    const stroke = o.stroke === undefined ? 'rgba(48,40,28,.42)' : o.stroke
    const sw = o.sw || 1.1
    const base = o.r != null ? o.r : r
    let out = ''
    // 投在地上的长影：只给"高"的东西，矮件投影太长会脏
    if (h > 0.7) out += rr(x + 2, y + dy + 8, w + 3, d, base, { fill: '#2b2418', opacity: 0.16, filter: 'url(#fSoft)' })
    // 接触阴影（紧贴底部，短、实）——物体"落地"的关键
    out += rr(x + dx * 0.75, y + dy * 0.85, w, d, base, { fill: '#2b2418', opacity: 0.20, filter: 'url(#fContact)' })
    // 侧壁：两层平移叠出南、东两面
    out += rr(x + dx, y + dy, w, d, base, { fill: side })
    if (o.side2) out += rr(x + dx * 0.5, y + dy * 0.5, w, d, base, { fill: o.side2 })
    // 顶面
    out += rr(x, y, w, d, base, { fill: topFill, stroke, 'stroke-width': sw })
    // 顶面内描边（钣金拼缝的高光），不加立体感但让边缘"硬"
    if (o.hl !== false) out += rr(x + 0.8, y + 0.8, w - 1.6, d - 1.6, Math.max(0, base - 0.8), { fill: 'none', stroke: 'rgba(255,255,255,.46)', 'stroke-width': 0.8 })
    return out
  }

  /** 圆柱高度块：罐、釜、回转台、卷轴 */
  function cylinder(cx, cy, r, h, o = {}) {
    const k = relief(h)
    const dx = k * SUN, dy = k
    const side = o.side || SIDE.steel
    let out = ''
    if (h > 0.7) out += circ(cx + 2, cy + dy + 8, r, { fill: '#2b2418', opacity: 0.17, filter: 'url(#fSoft)' })
    out += circ(cx + dx * 0.75, cy + dy * 0.85, r, { fill: '#2b2418', opacity: 0.2, filter: 'url(#fContact)' })
    out += circ(cx + dx, cy + dy, r, { fill: side })
    out += circ(cx, cy, r, { fill: o.fill || FILL.steel, stroke: o.stroke || 'rgba(48,54,58,.5)', 'stroke-width': o.sw || 1.1 })
    if (o.inner !== false) out += circ(cx, cy, r * 0.985, { fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 0.9 })
    return out
  }

  /* ------------------------------------------------------- SVG defs */
  function defs() {
    return `<defs>
  <linearGradient id="gBody" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fffdf5"/><stop offset=".5" stop-color="#f3ecdd"/><stop offset="1" stop-color="#dbcfb6"/>
  </linearGradient>
  <linearGradient id="gCool" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fdfdfb"/><stop offset=".5" stop-color="#eaeae4"/><stop offset="1" stop-color="#cbcbc2"/>
  </linearGradient>
  <linearGradient id="gWarm" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f3e6cc"/><stop offset=".55" stop-color="#e6d4b2"/><stop offset="1" stop-color="#cdb68f"/>
  </linearGradient>
  <linearGradient id="gSteel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#e4e9eb"/><stop offset=".5" stop-color="#b3bbc1"/><stop offset="1" stop-color="#828a90"/>
  </linearGradient>
  <linearGradient id="gAlu" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#e2e6e8"/><stop offset="1" stop-color="#aeb5ba"/>
  </linearGradient>
  <linearGradient id="gMat" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#c3cbb8"/><stop offset="1" stop-color="#a6b096"/>
  </linearGradient>
  <radialGradient id="gGlass" cx=".35" cy=".25" r=".9">
    <stop offset="0" stop-color="#f0f9fb" stop-opacity=".85"/><stop offset=".6" stop-color="#d3e6ea" stop-opacity=".55"/><stop offset="1" stop-color="#b9d3d9" stop-opacity=".7"/>
  </radialGradient>
  <radialGradient id="gBowl" cx=".35" cy=".3" r=".8">
    <stop offset="0" stop-color="#f4f7f8"/><stop offset=".65" stop-color="#cdd4d8"/><stop offset="1" stop-color="#a5adb3"/>
  </radialGradient>
  <radialGradient id="gWarmPool" cx=".3" cy=".2" r=".9">
    <stop offset="0" stop-color="#fff6dd" stop-opacity=".55"/><stop offset="1" stop-color="#fff6dd" stop-opacity="0"/>
  </radialGradient>

  <pattern id="pTiles" width="${P * 0.75}" height="${P * 0.75}" patternUnits="userSpaceOnUse">
    <path d="M0 0H${P * 0.75}M0 0V${P * 0.75}" fill="none" stroke="rgba(90,84,72,.10)" stroke-width=".7"/>
  </pattern>
  <pattern id="pTilesBig" width="${P * 3}" height="${P * 3}" patternUnits="userSpaceOnUse">
    <path d="M0 0H${P * 3}M0 0V${P * 3}" fill="none" stroke="rgba(80,74,62,.14)" stroke-width="1"/>
  </pattern>
  <pattern id="pHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M0 0V7" stroke="rgba(55,58,62,.55)" stroke-width="1.6"/>
  </pattern>
  <pattern id="pHatchFine" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M0 0V5" stroke="rgba(55,58,62,.35)" stroke-width="1"/>
  </pattern>
  <pattern id="pGrate" width="8" height="6" patternUnits="userSpaceOnUse">
    <rect width="8" height="6" fill="#6f7478"/>
    <path d="M0 1.5H8M0 4.5H8" stroke="#4a4e52" stroke-width="1.2"/>
  </pattern>
  <pattern id="pChevron" width="14" height="14" patternUnits="userSpaceOnUse">
    <path d="M0 4 L7 9 L14 4" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
  </pattern>
  <pattern id="pWalk" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M0 0V10" stroke="rgba(255,255,255,.18)" stroke-width="3"/>
  </pattern>
  <pattern id="pDots" width="6" height="6" patternUnits="userSpaceOnUse">
    <circle cx="1.5" cy="1.5" r=".7" fill="rgba(60,56,46,.18)"/>
  </pattern>

  <filter id="fSoft" x="-30%" y="-30%" width="180%" height="180%">
    <feDropShadow dx="5" dy="8" stdDeviation="5.5" flood-color="#2a2318" flood-opacity=".22"/>
  </filter>
  <filter id="fContact" x="-20%" y="-20%" width="150%" height="150%">
    <feGaussianBlur stdDeviation="2.2"/>
  </filter>
  <filter id="fBlur8" x="-40%" y="-40%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
  <filter id="fBlur14" x="-60%" y="-60%" width="240%" height="240%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="fGlow" x="-60%" y="-60%" width="220%" height="220%">
    <feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>`
  }

  /* ----------------------------------------------------- 地坪工艺 */
  /** 安全黄线（虚线，贴地） */
  function safetyLine(x1, y1, x2, y2, o = {}) {
    return line(x1, y1, x2, y2, Object.assign({ stroke: C.tape, 'stroke-width': 4.5, 'stroke-dasharray': '16 9', 'stroke-linecap': 'butt', opacity: 0.95 }, o))
  }
  /** 通道（绿色环氧 + 斜纹） */
  function walkway(x, y, w, d) {
    return rect(x, y, w, d, { fill: C.walk, opacity: 0.92 }) + rect(x, y, w, d, { fill: 'url(#pWalk)', opacity: 0.7 }) +
      rect(x, y, w, d, { fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 2 })
  }
  /** 地面导向箭头 */
  function floorArrow(x, y, s = 1, color = 'rgba(255,255,255,.62)') {
    return path(`M${x} ${y - 7 * s}l${11 * s} ${7 * s}l${-11 * s} ${7 * s}z`, { fill: color })
  }
  /** 检修地沟 / 排水 */
  function drain(x, y, w, d) {
    return rect(x, y, w, d, { fill: 'url(#pGrate)', stroke: '#3d4145', 'stroke-width': 1 }) +
      rect(x, y, w, d, { fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': .8 })
  }
  /** 电缆桥架（贴地走过，双线 + 支吊点） */
  function cableTray(pts) {
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')
    let s = path(d, { fill: 'none', stroke: '#7d838a', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: .55 })
    s += path(d, { fill: 'none', stroke: '#c8ced3', 'stroke-width': 4, 'stroke-linecap': 'round' })
    s += path(d, { fill: 'none', stroke: 'rgba(70,76,82,.5)', 'stroke-width': 1, 'stroke-dasharray': '3 4' })
    return s
  }

  /** 地面分区：环氧地坪块 + 边线 + 区名（备料区、成品暂存、检修区） */
  function zone(x, y, w, d, o = {}) {
    let s = rect(x, y, w, d, { fill: o.fill || 'rgba(255,251,238,.30)' })
    s += rect(x, y, w, d, { fill: 'none', stroke: o.stroke || 'rgba(74,66,50,.30)', 'stroke-width': 1.4, 'stroke-dasharray': o.dash || '0' })
    if (o.label) s += txt(x + 10, y + 17, o.label, { class: 'ay-zone' })
    return s
  }


  /**
   * 工程图图例：比例尺 + 指北针。
   * 两者永远并排、基线对齐、中间留 14px 间隙——单独摆很容易骑到一起。
   * 返回 { svg, box }；box 用于 lint 判定，避免和别的东西叠。
   */
  function marks(frame, o = {}) {
    const W = frame.W, H = frame.H
    const y = o.y != null ? o.y : 3.2 * P
    const m = o.meters || 5
    const R = 15
    const nx = W - 1.5 * P - R      // 指北针圆心
    const sx = nx - R - 16 - m * P  // 比例尺左端（右侧留 16 间隙）
    let s = ''
    // 比例尺
    const seg = (m * P) / 10
    for (let i = 0; i < 10; i++) s += rect(sx + i * seg, y - 2.5, seg, 5, { fill: i % 2 ? '#2f3338' : '#f6f1e4' })
    s += rect(sx, y - 2.5, m * P, 5, { fill: 'none', stroke: 'rgba(45,40,30,.6)', 'stroke-width': 1 })
    s += txt(sx, y - 9, '0', { class: 'scale' })
    s += txt(sx + m * P, y - 9, m + ' m', { class: 'scale', 'text-anchor': 'end' })
    // 指北针
    s += circ(nx, y, R, { fill: 'rgba(246,241,228,.92)', stroke: 'rgba(60,52,38,.42)' })
    s += path(`M${nx} ${y - 11} L${nx + 5} ${y + 5} L${nx} ${y + 1} L${nx - 5} ${y + 5} Z`, { fill: '#2f3338' })
    s += txt(nx, y - R - 4, 'N', { class: 'scale', 'text-anchor': 'middle' })
    const bx = sx - 4, by = y - R - 6
    return { svg: s, box: { x: bx, y: by, w: nx + R + 4 - bx, h: R * 2 + 12 } }
  }

  /* --------------------------------------------------------- 道具 */
  const props = {
    /** 俯视人物：肩 + 安全帽，小到刚好给人尺度感 */
    person(x, y, o = {}) {
      const suit = o.suit || '#41506b', hat = o.hat || '#e6b442'
      const r = 2.9
      let s = ''
      s += el('ellipse', { cx: x + 3, cy: y + 4, rx: r * 2.2, ry: r * 1.7, fill: '#2a2318', opacity: .2, filter: 'url(#fContact)' })
      s += rr(x - r * 1.75, y - r * 1.0, r * 3.5, r * 2.0, r * .9, { fill: suit })
      s += rr(x - r * .95, y - r * 2.1, r * 1.9, r * 2.4, r * .95, { fill: o.jacket || suit })
      s += circ(x, y - r * .9, r * 1.28, { fill: hat })
      s += circ(x - r * .45, y - r * 1.25, r * .3, { fill: 'rgba(255,255,255,.45)' })
      if (o.arm) s += line(x - r * 1.6, y + r * .2, x - r * 2.7, y - r * 1.3, { stroke: suit, 'stroke-width': r * .9, 'stroke-linecap': 'round' })
      return g({ opacity: .98 }, s)
    },

    /** 托盘 + 缠绕膜货垛（俯视看最上一层箱子的缝 + 膜反光） */
    pallet(x, y, o = {}) {
      const w = 1.2 * P, d = 1.0 * P
      const load = o.load !== false
      let s = ''
      s += rr(x + 4, y + 6, w, d, 1.5, { fill: '#2a2318', opacity: .24, filter: 'url(#fContact)' })
      s += rr(x, y, w, d, 1.5, { fill: '#c9a878', stroke: 'rgba(80,58,32,.55)', 'stroke-width': .9 })
      for (let i = 1; i < 5; i++) s += line(x + (w / 5) * i, y + 1, x + (w / 5) * i, y + d - 1, { stroke: 'rgba(80,58,32,.4)', 'stroke-width': .8 })
      if (load) {
        const iw = w * .88, id = d * .86, ix = x + (w - iw) / 2, iy = y + (d - id) / 2
        s += rr(ix, iy, iw, id, 1.2, { fill: o.fill || '#dfe3e0', stroke: 'rgba(70,78,74,.5)', 'stroke-width': .9 })
        // 最上一层纸箱：2×2 缝，让"一垛货"看得见
        if (o.cases !== false) {
          const cw = iw / 2, cd = id / 2
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
            s += rr(ix + i * cw + 1, iy + j * cd + 1, cw - 2, cd - 2, .8, { fill: o.case || '#e8e2d2', stroke: 'rgba(90,78,56,.4)', 'stroke-width': .7 })
            s += line(ix + i * cw + 3, iy + j * cd + 3, ix + i * cw + cw - 4, iy + j * cd + 3, { stroke: 'rgba(255,255,255,.65)', 'stroke-width': .9 })
          }
        }
        // 膜的反光条
        s += line(ix + 2, iy + 2.5, ix + iw * .55, iy + 2.5, { stroke: 'rgba(255,255,255,.85)', 'stroke-width': 1.8 })
        s += line(ix + iw * .28, iy + id - 2.5, ix + iw - 2, iy + id - 2.5, { stroke: 'rgba(255,255,255,.6)', 'stroke-width': 1.3 })
      }
      return s
    },

    /** 周转笼车（俯视：框 + 网片 + 脚轮） */
    cart(x, y, o = {}) {
      const w = 1.1 * P, d = 0.75 * P
      let s = rr(x + 4, y + 5, w, d, 2, { fill: '#2a2318', opacity: .22, filter: 'url(#fContact)' })
      s += rr(x, y, w, d, 2, { fill: o.fill || '#8d949a', stroke: 'rgba(40,44,48,.6)', 'stroke-width': 1 })
      s += rr(x + 3, y + 3, w - 6, d - 6, 1, { fill: 'url(#pHatchFine)', opacity: .6 })
      for (const [cx, cy] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + d - 5], [x + w - 5, y + d - 5]]) s += circ(cx, cy, 2.2, { fill: '#33373b' })
      return s
    },

    /** 油桶（200 L，D 580） */
    drum(x, y, o = {}) {
      const r = 0.29 * P
      const col = o.color || '#4f6f8f'
      let s = ''
      s += circ(x + 3, y + 4, r, { fill: '#2a2318', opacity: .24, filter: 'url(#fContact)' })
      s += circ(x, y, r, { fill: col, stroke: 'rgba(20,30,40,.35)', 'stroke-width': .8 })
      s += circ(x, y, r * .8, { fill: 'none', stroke: 'rgba(255,255,255,.28)', 'stroke-width': .9 })
      s += circ(x, y, r * .22, { fill: '#3a3f44' })
      s += circ(x - r * .3, y - r * .3, r * .18, { fill: 'rgba(255,255,255,.3)' })
      return s
    },

    /** IBC 吨桶（1.0 × 1.2） */
    ibc(x, y, o = {}) {
      const w = 1.0 * P, d = 1.2 * P
      return block(x, y, w, d, 2, 1.15, { fill: 'url(#gCool)', side: '#b9bcb6' }) +
        rect(x + 4, y + 4, w - 8, d - 8, { fill: '#b9c6c4', opacity: .55, stroke: 'rgba(90,100,98,.3)' }) +
        rect(x + 4, y + 4, w - 8, d - 8, { fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 1.5 }) +
        rect(x + 4, y + d / 2 - 3, w - 8, 6, { fill: 'rgba(255,255,255,.35)' })
    },

    /** 料箱 / 周转筐堆 */
    bins(x, y, cols = 2, rows = 2, color = '#3e6ea6') {
      const s = 0.42 * P
      let out = ''
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const bx = x + i * (s + 3), by = y + j * (s * .78 + 3)
        out += rr(bx + 2, by + 3, s, s * .78, 1.5, { fill: '#2a2318', opacity: .18, filter: 'url(#fContact)' })
        out += rr(bx, by, s, s * .78, 1.5, { fill: color, stroke: 'rgba(20,30,40,.3)', 'stroke-width': .7 })
        out += rr(bx + 2.5, by + 2.5, s - 5, s * .78 - 5, 1, { fill: 'none', stroke: 'rgba(255,255,255,.4)', 'stroke-width': 1.2 })
      }
      return out
    },

    /** 叉车（俯视，3.2 × 1.2，含货叉） */
    forklift(x, y, o = {}) {
      const w = 2.2 * P, d = 1.15 * P
      const col = o.color || '#e0a33a'
      let s = ''
      s += rr(x + 4, y + 6, w, d, 3, { fill: '#2a2318', opacity: .26, filter: 'url(#fContact)' })
      s += rr(x, y, w, d, 3, { fill: col, stroke: 'rgba(90,60,10,.4)', 'stroke-width': .9 })
      s += rr(x + 6, y + 4, w * .34, d - 8, 2, { fill: '#3a3f44' }) // 机罩
      s += rr(x + w * .42, y + 6, w * .2, d - 12, 2, { fill: '#2f3437' }) // 座椅
      s += rr(x + w * .62, y + 3, 5, d - 6, 1, { fill: 'rgba(255,255,255,.5)' }) // 防护架
      s += line(x - 12, y + d * .3, x - 12, y + d * .7, { stroke: '#6d7276', 'stroke-width': 3 })
      s += line(x - 12, y + d * .3, x, y + d * .3, { stroke: '#6d7276', 'stroke-width': 2.4 })
      s += line(x - 12, y + d * .7, x, y + d * .7, { stroke: '#6d7276', 'stroke-width': 2.4 })
      return s
    },

    /** 安全围栏（俯视：网片带 + 立柱 + 淡底），pts 为折线 */
    railing(pts, o = {}) {
      const col = o.color || 'rgba(132,140,146,.95)'
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')
      let s = path(d, { fill: 'none', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 5, 'stroke-linecap': 'round' })
      s += path(d, { fill: 'none', stroke: col, 'stroke-width': 1.4 })
      // 网片：沿线的短斜线
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1]
        const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.round(len / 9))
        for (let k = 0; k < n; k++) {
          const t = k / n
          const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t
          s += line(px - 2, py + 2.2, px + 2, py - 2.2, { stroke: 'rgba(120,128,134,.55)', 'stroke-width': .8 })
        }
        // 立柱
        const np = Math.max(1, Math.round(len / 34))
        for (let k = 0; k <= np; k++) {
          const t = k / np
          const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t
          s += rr(px - 2.4, py - 2.4, 4.8, 4.8, 1, { fill: '#6f757a' })
        }
      }
      return s
    },

    /** 电气柜 / 控制柜 */
    cabinet(x, y, o = {}) {
      const w = (o.w || 1.6) * P, d = (o.d || 0.6) * P
      let s = block(x, y, w, d, 1.5, o.h || 2.0, { fill: 'url(#gCool)', side: '#bcbfba' })
      for (let i = 1; i < 3; i++) s += line(x + (w / 3) * i, y + 3, x + (w / 3) * i, y + d - 3, { stroke: 'rgba(60,64,60,.35)', 'stroke-width': 1 })
      s += rr(x + 4, y + 4, 6, 3, .6, { fill: '#7fbf8a' })
      return s
    },

    /** 桌面 / 工具台 */
    workbench(x, y, w = 2.0, d = 0.8) {
      return block(x, y, w * P, d * P, 2, 0.9, { fill: 'url(#gWarm)', side: '#c8b393' }) +
        rect(x + 6, y + 6, w * P - 12, d * P - 12, { fill: 'rgba(90,70,40,.12)' })
    },

    /** 灭火器 / 洗眼器 / 急救点 */
    safety(x, y, kind = 'ext') {
      if (kind === 'ext') return circ(x, y, 6, { fill: C.red, stroke: 'rgba(60,10,10,.4)', 'stroke-width': .8 }) + circ(x, y, 2, { fill: 'rgba(255,255,255,.6)' })
      if (kind === 'eyewash') return rr(x - 7, y - 4, 14, 8, 2, { fill: '#8fbf9a', stroke: '#4d7a58' })
      return rr(x - 7, y - 7, 14, 14, 2, { fill: '#e9e3d0', stroke: '#b8ae92' }) + line(x, y - 5, x + 5, y + 1, { stroke: C.red, 'stroke-width': 2 })
    },
  }

  AY.P = P
  AY.C = C
  AY.SUN = SUN
  AY.relief = relief
  AY.FILL = FILL
  AY.SIDE = SIDE
  AY.S = { n2, esc, at, el, rect, rr, circ, line, path, txt, g, deg }
  AY.patterns = defs
  AY.block = block
  AY.cylinder = cylinder
  AY.props = props
  AY.floor = { safetyLine, walkway, floorArrow, drain, cableTray, zone, marks }
})(typeof globalThis !== 'undefined' ? globalThis : window)
