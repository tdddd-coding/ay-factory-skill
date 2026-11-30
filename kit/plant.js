/*
 * ay-factory-skill · 布局与动画 (plant.js)
 *
 * 三件事：
 *   1. 把产线摆到地坪上：按工序深度分列、按支线分道，支线走上方，汇合点从北侧并入。
 *   2. 把离散事件仿真的"状态"翻译成画面：产品沿带面走、缓存分两道积压、机器按
 *      busy/blocked/down 亮三色灯，最忙的那一站自己亮红框（不是写死的）。
 *   3. 交互：暂停 / 倍速 / 点工位改机器数·节拍·缓存，并给出 3 天预测。
 *
 * 画面纪律（见 references/look.md）：
 *   · 一页一个投影：俯视正交，高度块统一朝东南。
 *   · 颜色只表达状态：产品亮色、缓存半透明、瓶颈红框，其余中性。
 *   · 文字只有三层：工位名、读数、铭牌；不铺技术标签。
 */
;(function (root) {
  'use strict'
  const AY = root.AY
  const FS = root.FactorySkill
  const { S, C, props, floor } = AY
  const { el, rect, rr, circ, line, path, txt, g, esc, n2 } = S
  const P = AY.P

  const LANE_GAP = 1.15 // 同列同道的机器间距（米）
  const COL_GAP = 3.0 // 列间距（米），要能放下输送线 + 缓存
  const AISLE = 2.2 // 车道间距（米）

  /* ============================================================ 布局 */
  function machineFor(def) {
    const name = def.machine || 'cell'
    const key = AY.mach[name] ? name : AY.machAlias[name] || 'cell'
    return (AY.mach[key] || AY.mach.cell)(def)
  }

  function computeLayout(plan) {
    const sts = plan.stations
    const maxDepth = Math.max(...sts.map((s) => s.depth))

    /* 主干：从汇点往回挑最深的支路，其余算支线 */
    const main = new Set()
    let cur = plan.byId[plan.sink]
    while (cur) {
      main.add(cur.id)
      const ps = cur.after.map((id) => plan.byId[id])
      cur = ps.length ? ps.reduce((a, b) => (a.depth >= b.depth ? a : b)) : null
    }

    /* 机器尺寸（先造一遍拿真实占地）
       perMachine > 1 的是连续式设备（隧道炉、螺旋、化成架）：
       servers 是"位"，物理机器 = servers / perMachine，不能画成一排机器。 */
    const info = {}
    for (const s of sts) {
      const m = machineFor(s)
      const n = Math.max(1, s.servers || 1)
      const pm = Math.max(1, s.perMachine || 1)
      const count = pm > 1 ? Math.max(1, Math.round(n / pm)) : n
      const drawn = Math.min(count, 4)
      info[s.id] = {
        m, n, count, drawn, pm,
        wpx: m.w * P,
        dpx: m.d * P,
        gap: LANE_GAP * P,
        hpx: m.d * P * drawn + LANE_GAP * P * (drawn - 1),
      }
    }

    /* 列宽 */
    const colW = []
    for (const s of sts) colW[s.depth] = Math.max(colW[s.depth] || 0, info[s.id].wpx)

    /* 折行：列数 ≥ 5 折成两行 U 形，右段镜像；U 弯落在右端，走最短过渡 */
    const nCols = maxDepth + 1
    const rowOfDepth = new Array(nCols).fill(0)
    let nRows = 1
    if (nCols >= 5) {
      nRows = 2
      const span = (a, b) => {
        let v = 0
        for (let d = a; d <= b; d++) v += (colW[d] || 0) + COL_GAP * P
        return v - COL_GAP * P
      }
      let best = Math.floor(nCols / 2) - 1, bestMax = Infinity
      for (let k = 1; k < nCols - 1; k++) {
        const m = Math.max(span(0, k), span(k + 1, maxDepth))
        if (m < bestMax - 1e-6) { bestMax = m; best = k }
      }
      for (let d = 0; d < nCols; d++) rowOfDepth[d] = d <= best ? 0 : 1
    }

    /* 行内 x：上行左→右；下行从右端往里排（流程右→左），两行右端对齐 */
    const rowW = [0, 0]
    for (let d = 0; d < nCols; d++) rowW[rowOfDepth[d]] += (colW[d] || 0) + COL_GAP * P
    rowW[0] -= COL_GAP * P
    if (nRows > 1) rowW[1] -= COL_GAP * P
    const Wmax = Math.max(rowW[0], nRows > 1 ? rowW[1] : 0)
    const xStart = []
    {
      let c = Wmax - rowW[0]
      for (let d = 0; d < nCols; d++) if (rowOfDepth[d] === 0) { xStart[d] = c; c += colW[d] + COL_GAP * P }
      if (nRows > 1) {
        c = Wmax
        for (let d = 0; d < nCols; d++) if (rowOfDepth[d] === 1) { c -= colW[d]; xStart[d] = c; c -= COL_GAP * P }
      }
    }

    /* 分道：主干 0；上行支线在上（负），下行支线在下（正） */
    const branches = sts.filter((s) => !main.has(s.id)).sort((a, b) => a.index - b.index)
    const laneOf = {}
    for (const s of sts) {
      const r = rowOfDepth[s.depth]
      if (main.has(s.id)) laneOf[s.id] = 0
      else laneOf[s.id] = r === 0 ? -(1 + branches.indexOf(s)) : 1 + (branches.indexOf(s) % 2)
    }

    /* 行内竖向排布 */
    const rows = []
    for (let r = 0; r < nRows; r++) {
      const ids = sts.filter((s) => rowOfDepth[s.depth] === r)
      const laneH = {}
      for (const s of ids) laneH[laneOf[s.id]] = Math.max(laneH[laneOf[s.id]] || 0, info[s.id].hpx)
      const keys = Object.keys(laneH).map(Number).sort((a, b) => b - a)
      const laneY = { 0: 0 }
      for (const l of keys) {
        if (l === 0) continue
        const step = l < 0 ? -1 : 1
        const prev = l - step
        const prevY = laneY[prev] != null ? laneY[prev] : 0
        laneY[l] = prevY + step * ((laneH[prev] || 0) / 2 + AISLE * P + laneH[l] / 2)
      }
      const top = Math.min(...ids.map((s) => laneY[laneOf[s.id]] - info[s.id].hpx / 2))
      const bot = Math.max(...ids.map((s) => laneY[laneOf[s.id]] + info[s.id].hpx / 2))
      rows.push({ r, ids, laneY, top, bot, h: bot - top, base: 0 })
    }
    const base = [-(rows[0].top + rows[0].bot) / 2]
    if (nRows > 1) {
      const c1 = rows[0].h / 2 + AISLE * P * 1.5 + rows[1].h / 2
      base[1] = c1 - (rows[1].top + rows[1].bot) / 2
    }
    rows.forEach((r, i) => (r.base = base[i]))

    const out = { plan, byId: {}, W: 0, H: 0, minX: 0, minY: 0, nRows, rows }
    for (const s of sts) {
      const inf = info[s.id]
      const r = rowOfDepth[s.depth]
      const cx = xStart[s.depth] + (colW[s.depth] - inf.wpx) / 2 + inf.wpx / 2
      const cy = rows[r].laneY[laneOf[s.id]] + base[r]
      const mirror = r === 1
      out.byId[s.id] = {
        def: s, ...inf, row: r, mirror,
        x: cx, y: cy,
        entry: mirror ? { x: cx + inf.wpx / 2 + 8, y: cy } : { x: cx - inf.wpx / 2 - 8, y: cy },
        exit: mirror ? { x: cx - inf.wpx / 2 - 8, y: cy } : { x: cx + inf.wpx / 2 + 8, y: cy },
        servers: [],
      }
    }
    out.maxDepth = maxDepth
    return out
  }

  /* ==================================================== 画面元件 */
  const ACC = [C.teal, C.blue, C.orange, C.sea, C.green, C.yellow, C.orange, C.teal]

  function stationAccent(def, i) {
    return def.accent || ACC[i % ACC.length]
  }

  /** 缓存位（两道积压线），沿最后一段输送方向回排 */
  function bufferSlots(entry, dir, cap) {
    const perp = { x: -dir.y, y: dir.x }
    const slots = []
    const step = 12, first = 22
    for (let k = 0; k < cap; k++) {
      const col = Math.floor(k / 2)
      const side = k % 2 ? 1 : -1
      slots.push({
        x: entry.x - dir.x * (first + col * step) + perp.x * 7 * side,
        y: entry.y - dir.y * (first + col * step) + perp.y * 7 * side,
      })
    }
    return slots
  }

  /** 一条边：从上游出口到下游入口，正交走线 */
  function edgeRoute(a, b) {
    const pts = [{ x: a.exit.x, y: a.exit.y }]
    if (Math.abs(a.exit.y - b.entry.y) < 1.5) {
      pts.push({ x: b.entry.x, y: b.entry.y })
    } else {
      const jx = Math.max(a.exit.x + 18, b.entry.x - 0.95 * P)
      pts.push({ x: jx, y: a.exit.y }, { x: jx, y: b.entry.y }, { x: b.entry.x, y: b.entry.y })
    }
    return pts
  }

  /** 工艺管路：双线 + 法兰 + 手轮，从罐类引出的支线用它 */
  function pipeRun(pts) {
    const d = pts.map((p, i) => (i ? 'L' : 'M') + n2(p.x) + ' ' + n2(p.y)).join(' ')
    let s = ''
    s += `<g transform="translate(3,6)">${path(d, { fill: 'none', stroke: '#2b2418', 'stroke-width': 13, opacity: .15, filter: 'url(#fBlur8)' })}</g>`
    s += path(d, { fill: 'none', stroke: '#7d848a', 'stroke-width': 13, 'stroke-linejoin': 'round', class: 'ay-pipe' })
    s += path(d, { fill: 'none', stroke: '#cfd5d9', 'stroke-width': 8, 'stroke-linejoin': 'round' })
    s += path(d, { fill: 'none', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2.2, 'stroke-linejoin': 'round' })
    // 法兰 / 支架
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const n = Math.max(1, Math.floor(len / 64))
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
      for (let k = 0; k <= n; k++) {
        const t = k / n
        const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t
        s += rr(px - 3, py - 8, 6, 16, 1, { fill: '#8e959b', transform: `rotate(${n2(ang)} ${n2(px)} ${n2(py)})` })
      }
    }
    return s
  }

  /** 输送线：架体 + 带面 + 花纹 + 支腿。俯视看就是一条有边板的带。 */
  function conveyor(pts) {
    const d = pts.map((p, i) => (i ? 'L' : 'M') + n2(p.x) + ' ' + n2(p.y)).join(' ')
    let s = ''
    s += `<g transform="translate(5,8)">${path(d, { fill: 'none', stroke: '#2b2418', 'stroke-width': 28, opacity: .18, 'stroke-linejoin': 'round', filter: 'url(#fBlur8)' })}</g>`
    // 支腿：沿路径等距落几个，带面才"架起来"而不是贴地
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const n = Math.max(1, Math.floor(len / 52))
      for (let k = 1; k < n; k++) {
        const t = k / n
        const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t
        s += rr(px - 5, py - 5, 10, 10, 1.5, { fill: '#4a4e53' })
      }
    }
    s += path(d, { fill: 'none', stroke: '#3f4348', 'stroke-width': 27, 'stroke-linejoin': 'round', class: 'ay-conv' })
    s += path(d, { fill: 'none', stroke: '#8b9196', 'stroke-width': 22, 'stroke-linejoin': 'round' })
    s += path(d, { fill: 'none', stroke: '#b0b6ba', 'stroke-width': 16, 'stroke-linejoin': 'round' })
    s += path(d, { fill: 'none', stroke: 'rgba(255,255,255,.45)', 'stroke-width': 15, 'stroke-dasharray': '5 11', class: 'ay-flow', 'data-speed': 34 })
    s += path(d, { fill: 'none', stroke: 'rgba(40,44,48,.35)', 'stroke-width': 1 })
    return s
  }

  /* ========================================================== 产品 */
  function tokenSvg(stage) {
    const color = stage && stage.color ? stage.color : '#cfd4d8'
    const shape = (stage && stage.shape) || 'can'
    let s = el('ellipse', { cx: 0.9, cy: 1.7, rx: 4.4, ry: 3.2, fill: '#2a2318', opacity: .2 })
    if (shape === 'case' || shape === 'box') {
      s += rr(-7.6, -5.4, 15.2, 10.8, 1.4, { fill: color, stroke: 'rgba(42,32,20,.65)', 'stroke-width': 1 })
      s += line(-6.4, -1.2, 6.4, -1.2, { stroke: 'rgba(255,255,255,.6)', 'stroke-width': 1.8 })
      s += line(0, -4.8, 0, 4.8, { stroke: 'rgba(70,52,28,.4)', 'stroke-width': 1 })
    } else if (shape === 'crate' || shape === 'tray') {
      s += rr(-7.6, -6, 15.2, 12, 1.2, { fill: color, stroke: 'rgba(42,34,22,.65)', 'stroke-width': 1 })
      for (let i = -4; i <= 4; i += 3.5) s += line(i, -4.6, i, 4.6, { stroke: 'rgba(255,255,255,.28)', 'stroke-width': .8 })
    } else if (shape === 'sixpack' || shape === 'pack') {
      s += rr(-8, -5.4, 16, 10.8, 2, { fill: color, stroke: 'rgba(24,42,48,.7)', 'stroke-width': 1 })
      for (const dx of [-4.3, 0, 4.3]) for (const dy of [-2.6, 2.6]) s += circ(dx, dy, 1.7, { fill: 'rgba(255,255,255,.65)' })
    } else if (shape === 'bottle') {
      s += circ(0, 0.9, 4, { fill: color, stroke: 'rgba(24,34,40,.65)', 'stroke-width': 1 })
      s += circ(0, -2.6, 2, { fill: 'rgba(255,255,255,.45)' })
    } else if (shape === 'puck' || shape === 'ring' || shape === 'coil') {
      s += circ(0, 0, 5, { fill: color, stroke: 'rgba(40,44,48,.65)', 'stroke-width': 1 })
      s += circ(0, 0, 2.2, { fill: 'rgba(255,255,255,.45)' })
    } else {
      s += circ(0, 0, 3.6, { fill: color, stroke: 'rgba(20,38,44,.75)', 'stroke-width': .9 })
      s += circ(0, 0, 2.4, { fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': .8 })
      s += circ(-1.0, -1.1, 0.9, { fill: 'rgba(255,255,255,.8)' })
    }
    return s
  }

  /* ==================================================== 地坪与厂房 */
  function drawHall(out, pad) {
    const x0 = out.minX - pad, y0 = out.minY - pad
    const W = out.W + pad * 2, H = out.H + pad * 2
    const wall = 0.42 * P
    let s = ''
    // 地坪
    s += rect(x0, y0, W, H, { fill: C.floor })
    s += rect(x0, y0, W, H, { fill: 'url(#pTiles)' })
    s += rect(x0, y0, W, H, { fill: 'url(#pTilesBig)' })
    // 日照：左上暖、右下略暗，一层就够
    s += rect(x0, y0, W, H, { fill: 'url(#gWarmPool)' })
    s += rect(x0, y0, W, H, { fill: 'none', stroke: 'rgba(70,64,52,.35)', 'stroke-width': 2 })
    // 北墙 / 西墙（剖切带）
    s += rect(x0, y0, W, wall, { fill: '#8d8474' })
    s += rect(x0, y0, W, wall, { fill: 'url(#pHatch)', opacity: .55 })
    s += rect(x0, y0 + wall, W, 3, { fill: 'rgba(40,34,24,.22)' })
    s += rect(x0, y0, wall, H, { fill: '#8d8474' })
    s += rect(x0, y0, wall, H, { fill: 'url(#pHatch)', opacity: .55 })
    s += rect(x0 + wall, y0, 3, H, { fill: 'rgba(40,34,24,.22)' })
    return { svg: s, x0, y0, W, H, wall }
  }

  /** 靠墙高位货架（俯视只看顶面：横梁 + 托盘） */
  function rackRow(x, y, n, w = 2.7, d = 1.1) {
    let s = ''
    for (let i = 0; i < n; i++) {
      const rx = x + i * (w * P + 6)
      s += rr(rx + 3, y + 4, w * P, d * P, 1.5, { fill: '#2a2318', opacity: .18, filter: 'url(#fContact)' })
      s += rr(rx, y, w * P, d * P, 1.5, { fill: '#7c8288', stroke: 'rgba(40,44,48,.4)', 'stroke-width': .8 })
      s += rr(rx + 3, y + 3, w * P - 6, d * P - 6, 1, { fill: 'rgba(60,64,68,.35)' })
      for (let k = 0; k < 3; k++) {
        const px = rx + 5 + k * ((w * P - 10) / 3)
        s += rr(px, y + 5, (w * P - 10) / 3 - 4, d * P - 10, 1, { fill: k % 2 ? '#c9a878' : '#d8cfba', opacity: .9 })
        s += line(px + 2, y + 7, px + (w * P - 10) / 3 - 6, y + 7, { stroke: 'rgba(255,255,255,.45)', 'stroke-width': 1 })
      }
    }
    return s
  }

  /* ======================================================== 工位 */
  function stationGroup(L, idx, acc) {
    const st = L.def
    const top = L.y - L.hpx / 2
    const left = L.x - L.wpx / 2
    let s = ''
    L.servers = []
    // 机器（多台并排）
    for (let i = 0; i < L.drawn; i++) {
      const oy = (i - (L.drawn - 1) / 2) * (L.dpx + L.gap)
      const tf = `translate(${n2(L.x)},${n2(L.y + oy)})` + (L.mirror ? ' scale(-1,1)' : '')
      s += `<g transform="${tf}">${L.m.svg}</g>`
      L.servers[i] = { x: L.x, y: L.y + oy }
    }
    if (L.count > L.drawn) {
      s += plateTag(left + L.wpx - 26, top + 18, '×' + L.count)
    }
    return s
  }

  /** 避让区：工位包围盒 + 标签牌。道具落位前求交，相交即跳过 */
  let AVOID = []
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

  /** 给道具打几何标记：data-prop 类型 + data-box "x,y,w,h"（供 lint 做遮挡判定） */
  function tag(kind, x, y, w, h, svg, force, free) {
    if (!force && AVOID.some((b) => hit({ x, y, w, h }, b))) return ''
    const f = free ? ' data-free="1"' : ''
    return `<g data-prop="${kind}"${f} data-box="${n2(x)},${n2(y)},${n2(w)},${n2(h)}">${svg}</g>`
  }

  function plateTag(x, y, s) {
    const w = Math.max(20, s.length * 7 + 8)
    return rr(x - w / 2, y - 7, w, 15, 3, { fill: 'rgba(38,42,46,.82)' }) + txt(x, y + 4, s, { class: 'ay-tagw', 'text-anchor': 'middle' })
  }

  /** 标签牌矩形：渲染与 data-box 共用，避免两处各算一遍 */
  function labelRect(L, st) {
    const cw = Math.max(96, Math.ceil(st.name.length * 13.5) + 40)
    const ch = 36
    const top = L.row === 1 ? L.y + L.hpx / 2 : L.y - L.hpx / 2
    const cardY = L.row === 1 ? top + 34 : top - 40 - ch
    return { x: L.x - cw / 2, y: cardY, w: cw, h: ch + 4 }
  }

  function stationLabel(L, idx, acc) {
    const st = L.def
    const below = L.row === 1
    const top = below ? L.y + L.hpx / 2 : L.y - L.hpx / 2
    const sub = `${fmtCT(st.ct)} s/${st.batch > 1 ? '批' : '件'}` +
      (L.pm > 1 ? ` · ${L.n} 位` : L.count > 1 ? ` · ${L.count} 台` : '')
    // 名牌：卡片比裸字清楚得多，尤其压在机器/货架边上时
    const cw = Math.max(96, Math.ceil(st.name.length * 13.5) + 40)
    const ch = 36
    const cx = L.x
    const cardY = below ? top + 34 : top - 40 - ch
    let s = ''
    // 引线：从卡片边落到机器边
    if (below) {
      s += line(cx, cardY, cx, top + 5, { stroke: 'rgba(60,52,38,.45)', 'stroke-width': 1.1 })
      s += circ(cx, top + 4, 2, { fill: 'rgba(60,52,38,.5)' })
    } else {
      s += line(cx, cardY + ch, cx, top - 5, { stroke: 'rgba(60,52,38,.45)', 'stroke-width': 1.1 })
      s += circ(cx, top - 4, 2, { fill: 'rgba(60,52,38,.5)' })
    }
    // 卡片
    s += rr(cx - cw / 2 + 1, cardY + 3, cw, ch, 3, { fill: '#2b2418', opacity: .14, filter: 'url(#fContact)' })
    s += rr(cx - cw / 2, cardY, cw, ch, 3, { fill: 'rgba(250,246,236,.97)', stroke: 'rgba(58,50,36,.38)', 'stroke-width': 1 })
    s += rect(cx - cw / 2, cardY + 1, 3, ch - 2, { fill: acc })
    // 序号
    s += circ(cx - cw / 2 + 17, cardY + ch / 2, 9.5, { fill: '#2f3338' })
    s += txt(cx - cw / 2 + 17, cardY + ch / 2 + 3.4, String(idx + 1).padStart(2, '0'), { class: 'ay-badge', 'text-anchor': 'middle' })
    // 名称 + 节拍
    s += txt(cx - cw / 2 + 32, cardY + 15, st.name, { class: 'ay-name' })
    s += txt(cx - cw / 2 + 32, cardY + 28, sub, { class: 'ay-sub' })
    // 三色灯（机器东北角）
    const ly = below ? L.y + L.hpx / 2 - 7 : L.y - L.hpx / 2 - 7
    const lx = L.mirror ? L.x - L.wpx / 2 + 7 : L.x + L.wpx / 2 - 7
    s += `<g id="lamp-${st.id}" class="ay-lamp"><circle cx="${n2(lx)}" cy="${n2(ly)}" r="4.4" fill="#9aa1a7" stroke="rgba(30,34,38,.55)" stroke-width="1"/></g>`
    return s
  }

  function fmtCT(v) {
    if (v >= 600) return (v / 60).toFixed(0) + ' min'
    return v >= 10 ? v.toFixed(0) : v.toFixed(1)
  }

  const fmt = FS.fmt

  /* ====================================================== 页面搭建 */
  function start(spec) {
    window.addEventListener('error', (e) => {
      const r = document.getElementById('read')
      if (r && !r.textContent.startsWith('ERR')) r.textContent = 'ERR: ' + e.message + ' @' + (e.lineno || '?')
    })
    const plan = FS.plan(spec)
    const sim = new FS.Sim(plan, { seed: spec.seed != null ? spec.seed : plan.seed })

    let out = computeLayout(plan)

    /* ---- 几何：先摆工位，再回排缓存位与路径 */
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const id in out.byId) {
      const L = out.byId[id]
      minX = Math.min(minX, L.x - L.wpx / 2)
      maxX = Math.max(maxX, L.x + L.wpx / 2)
      minY = Math.min(minY, L.y - L.hpx / 2)
      maxY = Math.max(maxY, L.y + L.hpx / 2)
    }
    const padX = 3.1 * P, padTop = 3.6 * P, padBot = 3.4 * P
    const cW = maxX - minX + padX * 2 + 0.42 * P
    const cH = maxY - minY + padTop + padBot + 0.42 * P
    // 画幅锁 16:9：内容居中，多出来的地坪自然变成厂房面积（货架 / 备料 / 通道）
    const W = Math.max(cW, cH * 1.78)
    const H = W / 1.78
    const OX = Math.max(padX + 0.42 * P, (W - (maxX - minX)) / 2) - minX
    const OY = Math.max(padTop + 0.42 * P, (H - (maxY - minY)) / 2) - minY
    out.minX = 0
    out.minY = 0
    out.W = Math.ceil(W)
    out.H = Math.ceil(H)
    out.contentBottom = maxY + OY
    for (const id in out.byId) {
      const L = out.byId[id]
      L.x += OX; L.y += OY
      L.entry.x += OX; L.entry.y += OY
      L.exit.x += OX; L.exit.y += OY
    }
    // 缓存位 + 相邻边
    const edges = []
    for (const st of plan.stations) {
      const to = out.byId[st.id]
      for (const pk of st.after) {
        const from = out.byId[pk]
        const pts = edgeRoute(from, to)
        const a = pts[pts.length - 2], b = pts[pts.length - 1]
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
        const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }
        const src = out.byId[pk]
        const isPipe = src && /^(tank|mixer)$/.test(src.def.machine || '')
        edges.push({ from: pk, to: st.id, pts, dir, pipe: isPipe })
        to.buf = to.buf || {}
        if (!to.buf[pk]) to.buf[pk] = bufferSlots(to.entry, dir, Math.max(1, st.buffer))
      }
    }
    out.edges = edges

    /* ---- 静态层 */
    const hall = drawHall(out, 0)
    let staticSvg = ''
    staticSvg += hall.svg
    // 主通道：U 形两行之间就是天然通道
    const aisleMid = out.rows && out.rows[1]
      ? ((out.rows[0].bot + out.rows[0].base) + (out.rows[1].top + out.rows[1].base)) / 2 + OY
      : out.contentBottom + 2.0 * P
    const walkY = aisleMid - 0.8 * P
    const walkBox = `${n2(hall.x0 + 0.42 * P)},${n2(walkY)},${n2(out.W - 0.42 * P)},${n2(1.6 * P)}`
    staticSvg += `<g data-zone="walk" data-box="${walkBox}">${floor.walkway(hall.x0 + 0.42 * P, walkY, out.W - 0.42 * P, 1.6 * P)}</g>`
    for (let i = 0; i < 10; i++) staticSvg += floor.floorArrow(hall.x0 + 1.4 * P + i * 3.0 * P, walkY + 0.8 * P, 1.2)
    // 安全黄线：包住整条线
    staticSvg += floor.safetyLine(hall.x0 + 0.9 * P, walkY - 0.5 * P, hall.x0 + out.W - 0.9 * P, walkY - 0.5 * P, { opacity: .38, 'stroke-width': 3.6 })
    // 地沟
    staticSvg += floor.drain(out.minX + 1.2 * P, walkY - 0.78 * P, 3.2 * P, 0.28 * P)
    // 货架（北墙）
    staticSvg += rackRow(hall.x0 + 0.9 * P, out.minY + 0.42 * P + 4, Math.max(3, Math.floor((out.W - 2 * P) / (2.7 * P + 6))))
    // 地坪分区：备料 / 成品暂存 / 检修
    const zoneTop = out.minY + 0.42 * P + 2.3 * P
    staticSvg += floor.zone(hall.x0 + 0.75 * P, zoneTop, 4.6 * P, 3.4 * P, { label: '空罐备料', dash: '0', fill: 'rgba(255,253,245,.42)' })
    const stageY = out.H - 2.9 * P
    staticSvg += floor.zone(hall.x0 + 0.9 * P, stageY, 7.0 * P, 2.4 * P, { label: '成品暂存', dash: '0' })
    staticSvg += floor.zone(hall.x0 + out.W - 6.0 * P, stageY, 5.2 * P, 2.4 * P, { label: '检修备件', dash: '0' })
    // 电缆桥架：从北墙落到线体
    staticSvg += floor.cableTray([[hall.x0 + 0.9 * P, out.minY + 1.6 * P], [hall.x0 + out.W - 0.9 * P, out.minY + 1.6 * P]])
    // 输送线 / 工艺管路：单独成层——道具压在它下面，设备压在上面
    let convSvg = ''
    for (const e of edges) convSvg += e.pipe ? pipeRun(e.pts) : conveyor(e.pts)
    // 缓存位刻度
    for (const id in out.byId) {
      const L = out.byId[id]
      if (!L.buf) continue
      for (const k in L.buf) {
        for (const sl of L.buf[k]) staticSvg += rr(sl.x - 4, sl.y - 4, 8, 8, 1.5, { fill: 'none', stroke: 'rgba(60,64,60,.3)', 'stroke-width': .8 })
      }
    }

    /* ---- 工位层 */
    let stSvg = ''
    plan.stations.forEach((st, i) => {
      const L = out.byId[st.id]
      const box = `${n2(L.x - L.wpx / 2)},${n2(L.y - L.hpx / 2)},${n2(L.wpx)},${n2(L.hpx)}`
      stSvg += g({ id: 'st-' + st.id, class: 'ay-station', 'data-box': box }, stationGroup(L, i, stationAccent(st, i)))
    })
    let labSvg = ''
    plan.stations.forEach((st, i) => {
      const L = out.byId[st.id]
      const r = labelRect(L, st)
    labSvg += g({ 'data-label': st.id, 'data-box': `${n2(r.x)},${n2(r.y)},${n2(r.w)},${n2(r.h)}` }, stationLabel(L, i, stationAccent(st, i)))
    })

    // 道具避让区：所有工位（外扩 12）+ 所有标签牌
    AVOID = plan.stations.map((st) => {
      const L = out.byId[st.id]
      return { x: L.x - L.wpx / 2 - 12, y: L.y - L.hpx / 2 - 12, w: L.wpx + 24, h: L.hpx + 24 }
    })
    plan.stations.forEach((st) => {
      const r = labelRect(out.byId[st.id], st)
      AVOID.push({ x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 })
    })

    /* ---- 厂味：备料区 / 托盘 / 油桶 / 料箱 / 笼车 / 叉车 / 人
           每个道具都带 data-box，scripts/lint.mjs 用它对设备和标签做遮挡判定 ---- */
    let propSvg = ''
    const zx = hall.x0 + 0.75 * P, zy = zoneTop
    // 空罐备料：2 列 × 3 排托盘垛
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const px = zx + 0.25 * P + i * 1.55 * P, py = zy + 0.45 * P + j * 1.35 * P
      propSvg += tag('pallet', px, py, 1.2 * P, 1.0 * P, props.pallet(px, py, {
        fill: (i + j) % 2 ? '#dfe3e0' : '#e9e2cf',
        case: (i + j) % 2 ? '#dcd8c8' : '#e4ddca',
      }))
    }
    // 成品暂存（底部条带）
    const fx = hall.x0 + 1.15 * P, fy = out.H - 2.85 * P
    for (let i = 0; i < 4; i++) {
      const px = fx + i * 1.35 * P
      propSvg += tag('pallet', px, fy + 0.35 * P, 1.2 * P, 1.0 * P, props.pallet(px, fy + 0.35 * P, { fill: '#e6dcc4' }))
    }
    for (let i = 0; i < 2; i++) {
      const px = fx + i * 1.35 * P
      propSvg += tag('pallet', px, fy + 1.5 * P, 1.2 * P, 1.0 * P, props.pallet(px, fy + 1.5 * P, { fill: '#efdfc0' }))
    }
    // 检修备件：油桶 + 笼车 + 料箱
    const rx = hall.x0 + out.W - 5.7 * P, ry = out.H - 2.85 * P
    const R = 0.29 * P
    propSvg += tag('drum', rx + 0.4 * P - R, ry + 0.42 * P - R, 2 * R, 2 * R, props.drum(rx + 0.4 * P, ry + 0.42 * P, { color: '#4f6f8f' }))
    propSvg += tag('drum', rx + 0.95 * P - R, ry + 0.4 * P - R, 2 * R, 2 * R, props.drum(rx + 0.95 * P, ry + 0.4 * P, { color: '#7d5a4a' }))
    propSvg += tag('drum', rx + 0.68 * P - R, ry + 1.05 * P - R, 2 * R, 2 * R, props.drum(rx + 0.68 * P, ry + 1.05 * P, { color: '#4a6b55' }))
    propSvg += tag('cart', rx + 1.6 * P, ry + 0.5 * P, 1.1 * P, 0.75 * P, props.cart(rx + 1.6 * P, ry + 0.5 * P))
    propSvg += tag('cabinet', rx + 2.6 * P, ry + 0.35 * P, 1.6 * P, 0.55 * P, props.cabinet(rx + 2.6 * P, ry + 0.35 * P, { w: 1.6, d: 0.55 }))
    propSvg += tag('bins', rx + 1.55 * P, ry + 1.6 * P, 3 * 0.45 * P, 0.34 * P, props.bins(rx + 1.55 * P, ry + 1.6 * P, 3, 1, '#5f6f7a'))
    // 通道上的人与叉车：本来就该在通道里，标 data-free 不参与遮挡判定
    const free = (kind, x, y, w, h, svg) => tag(kind, x, y, w, h, svg, true, true)
    propSvg += free('forklift', hall.x0 + out.W * 0.4 - 12, walkY + 0.2 * P, 2.2 * P + 12, 1.15 * P, props.forklift(hall.x0 + out.W * 0.4, walkY + 0.2 * P))
    propSvg += free('person', hall.x0 + out.W * 0.27 - 8, walkY + 1.1 * P - 9, 16, 18, props.person(hall.x0 + out.W * 0.27, walkY + 1.1 * P, { suit: '#3d5470', hat: '#e6b442', arm: true }))
    propSvg += free('person', hall.x0 + out.W * 0.66 - 8, walkY + 1.15 * P - 9, 16, 18, props.person(hall.x0 + out.W * 0.66, walkY + 1.15 * P, { suit: '#4a5566', hat: '#d8d2c4' }))
    propSvg += free('safety', hall.x0 + 1.0 * P - 8, walkY + 0.6 * P - 8, 16, 16, props.safety(hall.x0 + 1.0 * P, walkY + 0.6 * P, 'ext'))
    propSvg += free('safety', hall.x0 + out.W - 1.2 * P - 8, walkY + 0.6 * P - 8, 16, 16, props.safety(hall.x0 + out.W - 1.2 * P, walkY + 0.6 * P, 'eyewash'))

    /* ---- 工程图收尾：生产区界线 / 比例尺 / 指北针 ---- */
    const xs = Object.values(out.byId)
    // 比例尺 + 指北针（统一图例，自带间距）
    staticSvg += floor.marks({ W: out.W, H: out.H }, { y: 3.2 * P }).svg

    /* ---- 组装 SVG ---- */
    const VW = out.W, VH = out.H
    const svg = `<svg id="floorplan" class="ay-fig" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(spec.title || '产线平面动画')}">
${AY.patterns()}
<rect x="0" y="0" width="${VW}" height="${VH}" fill="#b9b4a8"/>
<g id="layer-floor">${staticSvg}</g>
<g id="layer-props">${propSvg}</g>
<g id="layer-conv">${convSvg}</g>
<g id="layer-stations">${stSvg}</g>
<g id="layer-tokens"></g>
<g id="layer-labels">${labSvg}</g>
<g id="layer-over">${bnHalo(out)}</g>
</svg>`

    /* ---- 页面骨架 ---- */
    const app = document.getElementById('app')
    app.innerHTML = `
<header class="ay-head">
  <div class="ay-title"><b>${esc(spec.title || '产线')}</b><span>${esc(spec.subtitle || '')}</span></div>
  <div class="ay-kpi" id="kpi"></div>
</header>
<div class="ay-stage">${svg}<div class="ay-grade"></div><div class="ay-vig"></div></div>
<footer class="ay-bar">
  <div class="ay-read" id="read"></div>
  <div class="ay-ctl">
    <button id="b-pause" title="暂停 / 继续（空格）">暂停</button>
    <span class="ay-seg" id="seg">
      <button data-s="1">×1</button><button data-s="3" class="on">×3</button><button data-s="10">×10</button>
    </span>
  </div>
</footer>
<aside class="ay-insp" id="insp" hidden></aside>
<div class="ay-hint">点工位看参数</div>`

    /* ---- 预跑：开页就有在制 ---- */
    sim.runUntil(Math.max(5 * 3600, plan.pathCT * 20))

    /* ---- 取节点 ---- */
    const svgEl = document.getElementById('floorplan')
    const tokenLayer = document.getElementById('layer-tokens')
    const stageEls = {}
    plan.stations.forEach((st) => { stageEls[st.id] = document.getElementById('st-' + st.id) })

    /* ---- 动画节点缓存（可随工位重绘刷新） ---- */
    const anim = new Map()
    function collectAnim(id) {
      const root = stageEls[id]
      if (!root) return
      anim.set(id, {
        id,
        rotors: [...root.querySelectorAll('.ay-rot')].map((el) => ({ el, rpm: +el.dataset.rpm || 1, cx: +el.dataset.cx || 0, cy: +el.dataset.cy || 0, a: 0 })),
        belts: [...root.querySelectorAll('.ay-belt')].map((el) => ({ el, period: +el.dataset.period || 14, speed: +el.dataset.speed || 26, o: 0 })),
        glows: [...root.querySelectorAll('.ay-glow')].map((el) => ({ el, hz: +el.dataset.hz || 1 })),
        lamp: document.getElementById('lamp-' + id),
      })
    }
    plan.stations.forEach((st) => collectAnim(st.id))
    const flows = [...svgEl.querySelectorAll('.ay-flow')].map((el) => ({ el, speed: +el.dataset.speed || 30, o: 0 }))
    const bn = document.getElementById('bn-halo')

    /* ---- 产品池 ---- */
    const pool = new Map()
    let stageByStation = {}
    plan.stations.forEach((s) => { stageByStation[s.id] = s.stage || 'out' })
    const stages = spec.stages || {}

    function tokenFor(job, pos) {
      let t = pool.get(job.id)
      if (t) return t
      const key = job.stage ? stageByStation[job.stage] : 'raw'
      const stg = stages[key] || (job.stage ? { shape: 'can', color: '#cfd4d8' } : null) || { shape: 'can', color: '#cfd4d8' }
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      el.setAttribute('class', 'tk')
      el.innerHTML = tokenSvg(stg)
      tokenLayer.appendChild(el)
      t = { el, x: pos.x, y: pos.y, tx: pos.x, ty: pos.y, seen: 0 }
      pool.set(job.id, t)
      return t
    }

    /* ---- 每帧：把仿真状态映射成屏幕位置 ---- */
    function targets() {
      const t = new Map()
      for (const s of sim.list) {
        const L = out.byId[s.id]
        if (!L) continue
        // 机内：按进度走内部路径（连续式设备把 servers 摊成机身里的位）
        s.servers.forEach((sv, i) => {
          const mi = L.pm > 1 ? Math.floor(i / L.pm) : i
          const qi = L.pm > 1 ? i % L.pm : 0
          const srv = L.servers[Math.min(mi, L.servers.length - 1)] || { x: L.x, y: L.y }
          const inner = L.m.inner
          const p = L.pm > 1 ? (qi + sim.progress(sv)) / L.pm : sim.progress(sv)
          for (const j of sv.jobs) t.set(j.id, { ...pointOn(inner, p, L.m, srv, L.mirror), job: j })
          const ex = L.mirror ? srv.x - (L.m.w * P) / 2 - 4 : srv.x + (L.m.w * P) / 2 + 4
          for (const j of sv.out) t.set(j.id, { x: ex, y: srv.y, job: j })
        })
        // 入口缓存
        for (const k in s.inputs) {
          if (k === '$src') continue
          const slots = (L.buf && L.buf[k]) || []
          const q = s.inputs[k]
          for (let i = 0; i < q.length; i++) {
            const sl = slots[Math.min(i, slots.length - 1)]
            if (sl) t.set(q[i].id, { x: sl.x, y: sl.y, job: q[i] })
          }
        }
      }
      return t
    }

    function pointOn(inner, p, m, srv, mirror) {
      // inner 是局部点列（米制像素坐标），按弧长插值；镜像行的 x 取反
      const pts = inner.map((q) => ({ x: srv.x + (mirror ? -q[0] : q[0]), y: srv.y + q[1] }))
      let total = 0
      const seg = []
      for (let i = 1; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
        seg.push(d); total += d
      }
      let want = Math.max(0, Math.min(1, p)) * total
      for (let i = 0; i < seg.length; i++) {
        if (want <= seg[i] || i === seg.length - 1) {
          const k = seg[i] ? want / seg[i] : 0
          return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k }
        }
        want -= seg[i]
      }
      return pts[pts.length - 1]
    }

    /* ---- 主循环 ---- */
    let speed = 3, paused = false, last = performance.now(), acc = 0
    let bnId = null, bnT = 0

    function frame(now) {
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      if (!paused) {
        sim.runUntil(sim.t + dt * speed)
        acc += dt
      }
      drive(dt * (paused ? 0 : Math.min(speed, 3)))
      if (acc > 0.4) { acc = 0; paint() }
      requestAnimationFrame(frame)
    }

    function drive(dt) {
      // 产品：向目标做指数逼近，看起来是"带面上匀速走 + 到位停"
      const tg = targets()
      const seen = new Set()
      for (const [id, p] of tg) {
        const t = tokenFor(p.job, p)
        t.tx = p.x; t.ty = p.y; t.seen = 1; seen.add(id)
      }
      const k = 1 - Math.exp(-11 * dt)
      for (const [id, t] of pool) {
        t.x += (t.tx - t.x) * k
        t.y += (t.ty - t.y) * k
        t.el.setAttribute('transform', `translate(${n2(t.x)},${n2(t.y)})`)
        if (!seen.has(id)) {
          t.gone = (t.gone || 0) + dt
          t.el.setAttribute('opacity', Math.max(0, 1 - t.gone * 3).toFixed(2))
          if (t.gone > 0.45) { t.el.remove(); pool.delete(id) }
        } else t.gone = 0
      }
      // 机械动效：只在忙的时候转
      for (const a of anim.values()) {
        const st = sim.st[a.id]
        if (!st) continue
        let busy = false, blocked = false, down = false, live = 0
        for (const sv of st.servers) {
          if (sv.state === 'busy') busy = true
          else if (sv.state === 'blocked') blocked = true
          else if (sv.state === 'down') down = true
          if (sv.state === 'busy') live++
        }
        const running = busy && !down
        for (const r of a.rotors) {
          if (running) { r.a += (r.rpm * 6 * dt * Math.min(1.2, live)) ; r.el.setAttribute('transform', `rotate(${n2(r.a)} ${n2(r.cx)} ${n2(r.cy)})`) }
        }
        for (const b of a.belts) {
          if (!paused) {
            b.o = (b.o + b.speed * dt) % b.period
            b.el.setAttribute('transform', `translate(${n2(-b.o)},0)`)
          }
        }
        const tt = performance.now() / 1000
        for (const gl of a.glows) {
          gl.el.setAttribute('opacity', (running ? 0.75 + Math.sin(tt * gl.hz * Math.PI) * 0.22 : 0.22).toFixed(2))
        }
        if (a.lamp) {
          const col = down ? '#d84a3c' : blocked ? '#e6b442' : busy ? '#63b06e' : '#8a9096'
          a.lamp.querySelector('circle').setAttribute('fill', col)
        }
      }
      for (const f of flows) {
        f.o = (f.o + f.speed * dt) % 16
        f.el.setAttribute('stroke-dashoffset', n2(-f.o))
      }
    }

    /* ---- 读数 / 瓶颈 ---- */
    function paint() {
      const win = sim.window()
      const per = sim.perDay()
      const bnw = sim.bottleneck()
      // 瓶颈红框
      if (bnw.id && bnw.id !== bnId) {
        bnId = bnw.id
        placeHalo(out.byId[bnId])
      }
      // 三色灯已在 drive；这里刷读数
      const target = plan.perDay
      const rate = per / (target || 1)
      const clock = sim.clock()
      const bnName = bnId ? plan.byId[bnId].name : '—'
      document.getElementById('read').innerHTML =
        `<span class="ay-num">${fmt(per)}</span><span class="ay-unit">${esc(plan.spec.product && plan.spec.product.unit || '件')}/日</span>` +
        `<span class="ay-dim">目标 ${fmt(target)} · 达成 ${(rate * 100).toFixed(0)}%</span>` +
        `<span class="ay-sep"></span>` +
        `<span class="ay-dim">节拍 ${fmtCT(plan.takt)} s · 在制 ${sim.wip()} · 第 ${clock.day} 天 ${String(clock.hh).padStart(2, '0')}:${String(clock.mm).padStart(2, '0')}</span>` +
        `<span class="ay-sep"></span>` +
        `<span class="ay-bn">瓶颈 <b>${esc(bnName)}</b> · 占用 ${(bnw.active * 100).toFixed(0)}%</span>`
      // 顶栏
      const kpi = document.getElementById('kpi')
      if (kpi) {
        kpi.innerHTML = `<span>${esc(plan.spec.product && plan.spec.product.name || '产品')} · ${plan.cal.shifts} 班 × ${plan.cal.hoursPerShift} h</span>`
      }
      // 工位详情（若打开）
      if (inspOpen) renderInspector(inspOpen)
    }

    function placeHalo(L) {
      if (!L) return
      const pad = 12
      bn.setAttribute('x', n2(L.x - L.wpx / 2 - pad))
      bn.setAttribute('y', n2(L.y - L.hpx / 2 - pad))
      bn.setAttribute('width', n2(L.wpx + pad * 2))
      bn.setAttribute('height', n2(L.hpx + pad * 2))
      bn.setAttribute('rx', 10)
    }

    /* ---- 交互 ---- */
    let inspOpen = null
    const insp = document.getElementById('insp')
    svgEl.addEventListener('click', (e) => {
      const grp = e.target.closest('.ay-station')
      if (!grp) return
      inspOpen = grp.id.replace('st-', '')
      renderInspector(inspOpen)
      insp.hidden = false
    })
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space') { e.preventDefault(); togglePause() }
      if (e.key === 'Escape') { insp.hidden = true; inspOpen = null }
    })
    document.getElementById('b-pause').addEventListener('click', togglePause)
    document.getElementById('seg').addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      speed = +b.dataset.s
      ;[...document.getElementById('seg').children].forEach((x) => x.classList.toggle('on', x === b))
    })
    function togglePause() {
      paused = !paused
      document.getElementById('b-pause').textContent = paused ? '继续' : '暂停'
      document.getElementById('b-pause').classList.toggle('on', paused)
    }

    function renderInspector(id) {
      const st = plan.byId[id]
      const L = out.byId[id]
      if (!st) return
      const win = sim.window().st[id] || { busy: 0, blocked: 0, idle: 0, down: 0 }
      const fc = FS.forecast(plan, sim.overrides(), { days: 3, seed: plan.seed })
      const cur = sim.serverCount ? sim.serverCount(id) : sim.st[id].servers.filter((s) => !s.retire).length
      const bar = (v, col) => `<i style="width:${(v * 100).toFixed(0)}%;background:${col}"></i>`
      insp.innerHTML = `
<header><b>${String(st.index + 1).padStart(2, '0')} ${esc(st.name)}</b><button id="x" title="关闭">×</button></header>
<div class="ay-irow"><span>机器</span><em>${cur} 台</em>
  <span class="ay-pm"><button data-d="-1">−</button><button data-d="1">＋</button></span></div>
<p class="ay-sizing">${esc(st.sizing || '')}</p>
<div class="ay-irow"><span>节拍</span><em id="v-ct">${fmtCT(st.ct)} s</em></div>
<input id="s-ct" type="range" min="${Math.max(1, st.ct * 0.4).toFixed(1)}" max="${(st.ct * 2).toFixed(1)}" step="0.1" value="${st.ct}">
<div class="ay-irow"><span>入口缓存</span><em>${st.buffer} 件</em></div>
<input id="s-buf" type="range" min="1" max="30" step="1" value="${st.buffer}">
<div class="ay-bars">
  <div class="ay-bar-l"><span>忙</span><div class="ay-track">${bar(win.busy, '#63b06e')}</div><em>${(win.busy * 100).toFixed(0)}%</em></div>
  <div class="ay-bar-l"><span>堵</span><div class="ay-track">${bar(win.blocked, '#e6b442')}</div><em>${(win.blocked * 100).toFixed(0)}%</em></div>
  <div class="ay-bar-l"><span>闲</span><div class="ay-track">${bar(win.idle, '#9aa1a7')}</div><em>${(win.idle * 100).toFixed(0)}%</em></div>
  <div class="ay-bar-l"><span>修</span><div class="ay-track">${bar(win.down, '#d84a3c')}</div><em>${(win.down * 100).toFixed(0)}%</em></div>
</div>
<p class="ay-fc">3 天预测：<b>${fmt(fc.perDay)}</b> / 日 · 瓶颈 ${esc(plan.byId[fc.bottleneck].name)}</p>
<p class="ay-note">${esc(st.note || '')}</p>`
      insp.querySelector('#x').onclick = () => { insp.hidden = true; inspOpen = null }
      insp.querySelectorAll('.ay-pm button').forEach((b) => {
        b.onclick = () => {
          const n = Math.max(1, Math.min(8, cur + +b.dataset.d))
          sim.setServers(id, n)
          sim.resetWindow()
          stageEls[id].innerHTML = stationGroup(out.byId[id], st.index, stationAccent(st, st.index))
          collectAnim(id)
          renderInspector(id)
        }
      })
      insp.querySelector('#s-ct').oninput = (e) => {
        sim.setCT(id, +e.target.value)
        insp.querySelector('#v-ct').textContent = fmtCT(+e.target.value) + ' s'
      }
      insp.querySelector('#s-buf').oninput = (e) => {
        sim.setBuffer(id, +e.target.value)
      }
    }

    // 首帧就画满：读数、产品位置一次到位，不依赖 rAF 何时被调度
    // （无头截图、慢机器、切标签页回来，都不会看到空白读数或停在起点的产品）
    for (let i = 0; i < 140; i++) { sim.runUntil(sim.t + 0.05 * speed); drive(0.05) }
    paint()

    // 供截图/脚本调用
    root.ay = { sim, plan, out, setSpeed: (v) => (speed = v), pause: (v) => (paused = v !== false), paint }
    requestAnimationFrame(frame)
  }

  function bnHalo(out) {
    return `<rect id="bn-halo" x="0" y="0" width="0" height="0" rx="10" fill="none" stroke="#d84a3c" stroke-width="2.6" stroke-dasharray="12 7" opacity=".95" filter="url(#fGlow)"/>`
  }

  AY.Plant = { start, computeLayout }
})(typeof globalThis !== 'undefined' ? globalThis : window)
