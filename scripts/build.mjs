#!/usr/bin/env node
// node scripts/build.mjs <spec.js> <out.html>
// 产出一个自包含 HTML：DES 内核、平面绘制内核、设备图库、布局引擎全部内联。
// 打开即看，不需要服务器、不需要网络。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '..')
const args = process.argv.slice(2)
if (args.length < 2) {
  console.error('usage: node scripts/build.mjs <spec.js> <out.html>')
  process.exit(2)
}
const [specPath, outPath] = args

/* ---- 1. 读 spec（和页面里同一套写法） ---- */
let spec = null
const code = fs.readFileSync(specPath, 'utf8')
const sandbox = {
  FactorySkill: { define: (s) => (spec = s) },
  module: { exports: {} },
  console,
}
sandbox.module.exports = sandbox.FactorySkill
try {
  vm.runInNewContext(code, sandbox, { filename: specPath })
  if (!spec) spec = sandbox.module.exports && sandbox.module.exports.id ? sandbox.module.exports : null
} catch (e) {
  console.error('spec 读取失败:', e.message)
  process.exit(1)
}
if (!spec || !spec.stations) {
  console.error('spec 里没有 station 表（要用 FactorySkill.define({...})）')
  process.exit(1)
}

/* ---- 2. 读运行库 ---- */
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const js = {
  des: read('kit/des.js'),
  plan: read('kit/plan.js'),
  machines: read('kit/machines.js'),
  plant: read('kit/plant.js'),
}
const css = read('kit/plan.css')

/* ---- 3. 组装 ---- */
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(spec.title || '产线平面动画')}</title>
<style>
${css}
</style>
</head>
<body>
<div id="app"></div>
<script>${js.des}</script>
<script>${js.plan}</script>
<script>${js.machines}</script>
<script>${js.plant}</script>
<script>window.__SPEC__ = ${JSON.stringify(spec, null, 1)};</script>
<script>AY.Plant.start(window.__SPEC__);</script>
</body>
</html>
`

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, html)
const kb = (fs.statSync(outPath).size / 1024).toFixed(0)
console.log(`built ${outPath}  (${kb} KB)  ·  ${spec.stations.length} 工位`)

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
