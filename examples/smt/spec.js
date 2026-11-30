// 示例：SMT 贴片线（离散/流水混合 · 俯视平面）
// 一个 token = 一块板；上板 → 印刷 → SPI → 快贴 → 慢贴 → 炉前AOI → 异形 → 回流焊 → 炉后AOI → 下板
// 回流焊用 perMachine 表示"机身里的带位"，物理上只有 1 台。
FactorySkill.define({
  id: 'smt',
  title: 'SMT 贴片线',
  subtitle: '上板 → 锡膏印刷 → SPI → 快速/慢速贴片 → 炉前AOI → 异形 → 回流焊 → 炉后AOI → 下板',
  product: { name: 'PCB', unit: '块', perToken: 1 },
  demand: { perHour: 220 },
  calendar: { shifts: 2, hoursPerShift: 8, startHour: 8 },
  sizing: { targetUtil: 0.95 },
  release: 'capacity',
  seed: 31,
  stations: [
    { id: 'load', name: '上板机', machine: 'magazine', ct: 9, buffer: 24, note: '弹匣 50 块，双列' },
    { id: 'print', name: '锡膏印刷', machine: 'printer', ct: 14, buffer: 8, mtbf: 6 * 3600, mttr: 15 * 60,
      note: '刮刀 30 mm/s，钢网 0.12 mm' },
    { id: 'spi', name: 'SPI 检测', machine: 'vision', ct: 10, buffer: 6, yield: 0.998, note: '锡膏体积/高度 3D 检测' },
    { id: 'm1', name: '快速贴片', machine: 'mounter', ct: 12, buffer: 6, mtbf: 4 * 3600, mttr: 20 * 60,
      note: '4 头 20 站，40k CPH' },
    { id: 'm2', name: '慢速贴片', machine: 'mounter', variant: 'slow', ct: 13, buffer: 6, note: '2 头 16 站，异形件' },
    { id: 'aoip', name: '炉前 AOI', machine: 'vision', ct: 10, buffer: 6, yield: 0.995, note: '贴装偏移/立碑' },
    { id: 'odd', name: '异形贴装', machine: 'mounter', variant: 'odd', ct: 11, buffer: 6, note: '连接器/屏蔽罩' },
    { id: 'reflow', name: '回流焊', machine: 'reflow', ct: 240, perMachine: 40, buffer: 8, length: 9.2,
      note: '8 温区，峰值 245℃' },
    { id: 'aoia', name: '炉后 AOI', machine: 'vision', ct: 10, buffer: 6, yield: 0.99, note: '连锡/少锡/假焊' },
    { id: 'unload', name: '下板机', machine: 'magazine', variant: 'unload', ct: 9, buffer: 24 },
  ],
  stages: {
    board: { shape: 'box', color: '#2f6b4f' },
  },
})
