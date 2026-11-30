#!/usr/bin/env node
// node scripts/shot.mjs <page.html> <out.png> [--size 1920x1010] [--wait 9000]
// 用本机 Chrome/Edge 无头截图（没有 Playwright 也能自检）。
// 设 CHROME 环境变量可指定浏览器路径。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')))
const [page, out] = pos
if (!page || !out) { console.error('usage: node scripts/shot.mjs <page.html> <out.png> [--size WxH] [--wait ms]'); process.exit(2) }

const CANDIDATES = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)
const exe = CANDIDATES.find((p) => fs.existsSync(p))
if (!exe) { console.error('找不到 Chrome/Edge，设 CHROME=/path/to/chrome'); process.exit(2) }

const [W, H] = opt('--size', '1920x1010').split('x').map(Number)
const wait = Number(opt('--wait', 9000))
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })

const url = page.startsWith('http') ? page : pathToFileURL(path.resolve(page)).href
const r = spawnSync(exe, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=' + W + ',' + H,
  '--virtual-time-budget=' + wait,
  '--screenshot=' + path.resolve(out),
  '--allow-file-access-from-files',
  url,
], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })

const err = String(r.stderr || '')
const bad = err.split('\n').filter((l) => /ERROR|Uncaught|SyntaxError/.test(l) && !/GPU|gpu|dbus|Fontconfig|voice|Vulkan|DevTools/.test(l))
if (bad.length) console.log(bad.slice(0, 12).join('\n'))
console.log(fs.existsSync(out) ? `shot -> ${out}` : `失败（退出码 ${r.status}）`)
process.exit(fs.existsSync(out) ? 0 : 1)
