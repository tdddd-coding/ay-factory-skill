#!/usr/bin/env node
/*
 * 布局遮挡检查 (lint.mjs)
 *
 *   node scripts/lint.mjs [page.html]
 *
 * 做法：无头 Chrome 渲染页面 → dump DOM → 只取 <svg> 里的几何标记 →
 *       在 Node 里做矩形相交判定。检查的是**真实渲染结果**，不是模型推算。
 *
 * 依赖页面里的标记（plant.js / plan.js 打出）：
 *   <g id="st-XXX" class="ay-station" data-box="x,y,w,h">     设备工位
 *   <g data-label="XXX" data-box="x,y,w,h">                   工位标签牌
 *   <g data-prop="pallet" data-box="x,y,w,h">                 道具
 *   <g data-prop="person" data-free="1" data-box=...>         通道上的人/叉车（不判定）
 *
 * 判定规则：
 *   1. 道具不得与设备工位相交
 *   2. 道具不得与标签牌相交
 *   3. 标签牌互不相交
 *   4. 设备工位互不相交
 *   5. 所有元素不得越出画布
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const page = args[0] || 'examples/canning/index.html'
const CAND = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean)
const exe = CAND.find((p) => fs.existsSync(p))
if (!exe) { console.error('找不到 Chrome/Edge，设 CHROME=/path/to/chrome'); process.exit(2) }
if (!fs.existsSync(page)) { console.error('找不到页面: ' + page); process.exit(2) }

const url = 'file:///' + path.resolve(page).replace(/\\/g, '/')
const r = spawnSync(exe, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1680,1000',
  '--virtual-time-budget=4000', '--dump-dom', url,
], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 })
if (!r.stdout) { console.error('渲染失败（无 DOM 输出）'); process.exit(2) }

// 页面的 CSS 里也有内联 SVG（噪点纹理），必须按 id 定位平面图本身
const anchor = r.stdout.indexOf('id="floorplan"')
const svgStart = r.stdout.lastIndexOf('<svg', anchor)
const svgEnd = r.stdout.indexOf('</svg>', anchor)
const svg = anchor > 0 ? r.stdout.slice(svgStart, svgEnd) : ''
if (!svg) { console.error('页面里没有 SVG'); process.exit(2) }
const vb = (svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/) || []).slice(1).map(Number)
const canvas = vb.length === 4 ? { x: vb[0], y: vb[1], w: vb[2], h: vb[3] } : null

const els = []
const tagRe = /<g\b[^>]*>/g
let m
while ((m = tagRe.exec(svg))) {
  const tag = m[0]
  const box = tag.match(/data-box="([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)"/)
  if (!box) continue
  const rect = { x: +box[1], y: +box[2], w: +box[3], h: +box[4] }
  const zone = tag.match(/data-zone="([^"]+)"/)
  const prop = tag.match(/data-prop="([^"]+)"/)
  const label = tag.match(/data-label="([^"]+)"/)
  const sid = tag.match(/id="st-([^"]+)"/)
  if (zone) els.push({ kind: 'zone', name: zone[1], rect })
  else if (prop) els.push({ kind: 'prop', name: prop[1], free: /data-free="1"/.test(tag), rect })
  else if (label) els.push({ kind: 'label', name: label[1], rect })
  else if (sid) els.push({ kind: 'station', name: sid[1], rect })
  else if (/class="ay-station"/.test(tag)) els.push({ kind: 'station', name: '?', rect })
}

const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const pct = (a, b) => Math.round((area(a, b) / (a.w * a.h)) * 100)

const problems = []
const stations = els.filter((e) => e.kind === 'station')
const labels = els.filter((e) => e.kind === 'label')
const props = els.filter((e) => e.kind === 'prop' && !e.free)
const zones = els.filter((e) => e.kind === 'zone')
const ZONE_CN = { walk: '人行通道', agv: 'AGV 通道' }

for (const p of props) {
  for (const s of stations) if (ov(p.rect, s.rect)) problems.push(`道具 ${p.name} 压住设备 ${s.name}（重叠 ${pct(p.rect, s.rect)}%）`)
  for (const l of labels) if (ov(p.rect, l.rect)) problems.push(`道具 ${p.name} 压住标签 ${l.name}（重叠 ${pct(p.rect, l.rect)}%）`)
  for (const z of zones) if (ov(p.rect, z.rect)) problems.push(`道具 ${p.name} 压住${ZONE_CN[z.name] || z.name}（重叠 ${pct(p.rect, z.rect)}%）`)
}
for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
  if (ov(labels[i].rect, labels[j].rect)) problems.push(`标签 ${labels[i].name} 与 ${labels[j].name} 重叠`)
}
for (let i = 0; i < stations.length; i++) for (let j = i + 1; j < stations.length; j++) {
  if (ov(stations[i].rect, stations[j].rect)) problems.push(`设备 ${stations[i].name} 与 ${stations[j].name} 重叠`)
}
if (canvas) {
  const inside = (r) => r.x >= canvas.x - 1 && r.y >= canvas.y - 1 && r.x + r.w <= canvas.x + canvas.w + 1 && r.y + r.h <= canvas.y + canvas.h + 1
  for (const e of els) if (!inside(e.rect)) problems.push(`${e.kind} ${e.name} 越出画布`)
}

// 空页面不算通过：说明渲染失败或几何标记丢了
if (stations.length === 0) {
  console.error('✗ 没有找到任何带 data-box 的工位——页面可能没渲染成功，或几何标记缺失')
  console.error('  先跑一次 shot.mjs 看是不是白屏；再确认 plant.js 已输出 data-box')
  process.exit(2)
}

const pad = (s, n) => String(s).padEnd(n)
console.log(`\n布局遮挡检查 · ${path.basename(page)}`)
console.log('─'.repeat(64))
console.log(` 设备 ${pad(stations.length, 4)} 标签 ${pad(labels.length, 4)} 道具 ${pad(props.length, 4)} 通道/区域 ${zones.length}`)
if (problems.length) {
  for (const p of problems) console.log('  ✗ ' + p)
  console.log('─'.repeat(64))
  console.log(` ✗ ${problems.length} 处违规`)
  process.exit(1)
} else {
  console.log('  ✓ 道具未压设备/标签/通道；标签与设备互不重叠；全部在画布内')
  console.log('─'.repeat(64))
  console.log(' ✓ 通过')
}
