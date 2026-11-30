#!/usr/bin/env node
/*
 * node scripts/audit.mjs — 设备级契约自检（不需要浏览器）
 *
 * 检查每一个设备 builder 是否守规矩：
 *   1. 设备内不得出现 <text>：第二行是镜像的，字会反；
 *   2. inner 路径首尾要落在机身两端（±w/2），否则产品会从半空跳进机器；
 *   3. 占地在合理范围（0.5–30 m）、svg 非空。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const ctx = vm.createContext({ console, Math, JSON })
for (const f of ['kit/plan.js', 'kit/machines.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f })
}
const AY = ctx.AY
const P = AY.P
const ok = []
const t = (n, c, d = '') => ok.push({ name: n, cond: !!c, detail: d })
const names = Object.keys(AY.mach)

let bad = []
for (const name of names) {
  let m
  try { m = AY.mach[name]({ batch: 12, length: 6, radius: 1.1, height: 3.2 }) } catch (e) { bad.push(`${name}: 构建失败 ${e.message}`); continue }
  if (!m || !m.svg) { bad.push(`${name}: 没有返回 svg`); continue }
  if (/<text/.test(m.svg)) bad.push(`${name}: 设备内出现 <text>（镜像行会反字）`)
  if (!(m.w > 0.4 && m.w < 32 && m.d > 0.4 && m.d < 32)) bad.push(`${name}: 占地异常 ${m.w}×${m.d}`)
  const inner = m.inner || []
  if (inner.length < 2) bad.push(`${name}: inner 路径缺失`)
  else if (m.kind === 'inline') { // 只有贯穿式工位要求首尾落在机身两端
    const [x0, y0] = inner[0], [x1, y1] = inner[inner.length - 1]
    if (Math.abs(Math.abs(x0) - (m.w * P) / 2) > 14 || Math.abs(Math.abs(x1) - (m.w * P) / 2) > 14) {
      bad.push(`${name}: inner 首尾没落在机身两端（${x0} / ${x1}，应为 ±${(m.w * P / 2).toFixed(1)}）`)
    }
  }
}
t(`全部 ${names.length} 台设备守约（无文字 / inner 落地 / 占地合理）`, bad.length === 0)

const pad = (s, n) => String(s).padEnd(n)
console.log('\n设备契约自检')
console.log('─'.repeat(70))
console.log(' ' + names.join(' · '))
if (bad.length) { console.log(''); for (const b of bad) console.log('  ✗ ' + b) }
console.log('─'.repeat(70))
console.log(` ${ok.filter((r) => r.cond).length}/${ok.length} 通过` + (bad.length ? ` · ${bad.length} 项违规` : ''))
process.exit(bad.length ? 1 : 0)
