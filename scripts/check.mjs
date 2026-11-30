#!/usr/bin/env node
// node scripts/check.mjs <spec.js>
// 不开浏览器，先用同一套内核把线跑一遍：每站机器数、5 天产出、占用、堵/饿、故障。
// 数字不对就先改参数，不要改结果。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '..')
const specPath = process.argv[2]
if (!specPath) { console.error('usage: node scripts/check.mjs <spec.js>'); process.exit(2) }

let spec = null
const ctx = vm.createContext({ FactorySkill: { define: (s) => (spec = s) }, module: { exports: {} }, console })
vm.runInContext(fs.readFileSync(path.join(ROOT, 'kit/des.js'), 'utf8'), ctx)
vm.runInContext(fs.readFileSync(specPath, 'utf8'), ctx, { filename: specPath })

const FS = ctx.FactorySkill
const plan = FS.plan(spec)
const fc = FS.forecast(plan, {}, { days: 5, seed: plan.seed })

const pct = (v) => (v * 100).toFixed(0).padStart(3) + '%'
const n = (v) => FS.fmt(v)

console.log(`\n${spec.title || spec.id}  ·  ${plan.stations.length} 工位  ·  需求 ${n(plan.perDay)} ${plan.spec.product?.unit || '件'}/日  ·  ${plan.cal.shifts}×${plan.cal.hoursPerShift}h`)
console.log('-'.repeat(96))
console.log('工序'.padEnd(12) + '机器'.padEnd(6) + '节拍'.padEnd(10) + '占用'.padEnd(7) + '堵'.padEnd(7) + '饿'.padEnd(7) + '故障'.padEnd(6) + '机器数来源')
for (const st of plan.stations) {
  const w = fc.st[st.id]
  console.log(
    String(st.name).padEnd(12) +
    String(st.servers).padEnd(6) +
    (st.ct >= 600 ? (st.ct / 60).toFixed(0) + ' min' : st.ct.toFixed(1) + ' s').padEnd(10) +
    pct(w.busy).padEnd(7) +
    pct(w.blocked).padEnd(7) +
    pct(w.starved).padEnd(7) +
    String(fc.failures[st.id] || 0).padEnd(6) +
    (st.servers === st.autoServers ? '自动' : '手写') +
    (st.perMachine > 1 ? ` (${st.servers / st.perMachine} 台 × ${st.perMachine} 位)` : '')
  )
}
console.log('-'.repeat(96))
console.log(`预测产出 ${n(fc.perDay)} / 日   废品 ${n(fc.scrapPerDay)} / 日   在制 ${fc.wip}   交付周期 ${n(fc.leadTime / 60)} min`)
console.log(`瓶颈：${plan.byId[fc.bottleneck].name}（占用 ${pct(fc.st[fc.bottleneck].active)}）`)
console.log('')
