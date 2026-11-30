#!/usr/bin/env node
/*
 * node scripts/lines.mjs <page.html>
 *
 * 线端检查：每条输送带 / 工艺管路的两个端点，必须落在某台设备的占地内
 * （或离它 20 px 以内）。悬空的线端说明走线没接到构件上。
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const page = process.argv[2] || 'examples/canning/index.html'
if (!fs.existsSync(page)) { console.error('找不到页面: ' + page); process.exit(2) }
const CAND = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].filter(Boolean)
const exe = CAND.find((p) => fs.existsSync(p))
if (!exe) { console.error('找不到 Chrome/Edge，设 CHROME=/path/to/chrome'); process.exit(2) }

const url = 'file:///' + path.resolve(page).split(path.sep).join('/')
const r = spawnSync(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1680,1000',
  '--virtual-time-budget=3500', '--dump-dom', url], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 })
const dom = r.stdout || ''
const anchor = dom.indexOf('id="floorplan"')
if (anchor < 0) { console.error('页面里没有 #floorplan'); process.exit(2) }
const svg = dom.slice(dom.indexOf('<svg', dom.lastIndexOf('<svg', anchor)), dom.indexOf('</svg>', anchor))

// 设备占地
const boxes = []
for (const m of svg.matchAll(/<g id="st-([^"]+)"[^>]*data-box="([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)"/g)) {
  boxes.push({ id: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] })
}
// 线端
const lines = []
for (const m of svg.matchAll(/<path[^>]*class="ay-(conv|pipe)"[^>]*>/g)) {
  const d = (m[0].match(/ d="([^"]+)"/) || [])[1] || ''
  const pts = []
  for (const q of d.matchAll(/([ML])\s*([-\d.]+)\s+([-\d.]+)/g)) pts.push({ x: +q[2], y: +q[3] })
  if (pts.length >= 2) lines.push({ kind: m[1], a: pts[0], b: pts[pts.length - 1] })
}
// 点到矩形距离
const gap = (p, b) => {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w))
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h))
  return Math.hypot(dx, dy)
}
const TOL = 20
const bad = []
for (const l of lines) {
  for (const p of [l.a, l.b]) {
    const best = Math.min(...boxes.map((b) => gap(p, b)))
    if (!(best <= TOL)) bad.push(`${l.kind} 线端 (${Math.round(p.x)},${Math.round(p.y)}) 悬空，最近设备 ${best === Infinity ? '—' : best.toFixed(0)} px`)
  }
}
console.log(`\n线端检查 · ${path.basename(page)}`)
console.log('─'.repeat(60))
console.log(` 设备 ${boxes.length} · 输送线/管路 ${lines.length} 条 · 端点 ${lines.length * 2}`)
if (bad.length) { console.log(''); for (const b of bad) console.log('  ✗ ' + b) }
console.log('─'.repeat(60))
console.log(bad.length ? ` ✗ ${bad.length} 个线端悬空` : ' ✓ 所有线端都落在设备上')
process.exit(bad.length ? 1 : 0)
