// 示例：易拉罐灌装线（流程型 · 俯视平面）
// 一个 token = 24 罐一箱；节拍、缓存、停机、良率都按现场能说出的数写。
// 需求 5,400 罐/h；这条线的产能上限在灌装（约 6,400 罐/h），所以产能模式下会看到
// 上游堵、下游饿——这正是这张图要讲的事。
FactorySkill.define({
  id: 'canning',
  title: '易拉罐灌装线',
  subtitle: '空罐卸垛 → 冲罐 → 灌装封盖 → 检测 → 杀菌 → 装箱 → 码垛 · 1 token = 24 罐/箱',
  product: { name: '易拉罐', unit: '罐', perToken: 24 },
  demand: { perHour: 6000 },
  calendar: { shifts: 2, hoursPerShift: 8, startHour: 6 },
  // 这条线按满负荷配机（单一灌装机是行业常态），所以 targetUtil 用 1.0，
  // 配出来的机器数才是现场真实的台数。
  sizing: { targetUtil: 1.0 },
  release: 'capacity',
  seed: 4,
  stations: [
    { id: 'depal', name: '空罐卸垛', machine: 'robot', ct: 9.5, cv: 0.08, buffer: 12,
      mtbf: 10 * 3600, mttr: 10 * 60, input: 'canpallet', stage: 'empty',
      note: '整垛 2,000 罐，机器人一次一层' },
    { id: 'rinse', name: '冲罐', machine: 'tunnel', variant: 'washer', ct: 30, cv: 0.02,
      perMachine: 6, buffer: 12, stage: 'empty', length: 4, note: '6 道喷淋，30 s 通过' },
    { id: 'beer', name: '清酒罐', machine: 'tank', ct: 9.2, cv: 0.02, buffer: 12,
      stage: 'empty', input: 'beer', radius: 1.15, height: 3.6,
      note: '灌装机的酒侧：2 × 60 hl 清酒罐' },
    { id: 'fill', name: '灌装封盖', machine: 'filler', ct: 13.4, cv: 0.06, buffer: 14,
      after: ['rinse', 'beer'], mtbf: 3 * 3600, mttr: 12 * 60, stage: 'full',
      note: '24 头等压灌装 + 卷封，6,500 罐/h 标称' },
    { id: 'code', name: '液位与喷码', machine: 'vision', ct: 9.0, cv: 0.04, buffer: 12,
      yield: 0.995, stage: 'full', note: '液位 + 日期喷码双检，剔除率 0.5%' },
    { id: 'past', name: '隧道杀菌', machine: 'tunnel', variant: 'pasteurizer', length: 10,
      ct: 1200, cv: 0.01, perMachine: 110, buffer: 14, stage: 'full',
      note: '20 min / 15 PU，110 个带位' },
    { id: 'pack', name: '装箱', machine: 'packer', ct: 12.6, cv: 0.06, buffer: 14,
      mtbf: 4 * 3600, mttr: 10 * 60, stage: 'case', note: '24 罐/箱，热熔胶封箱' },
    { id: 'pal', name: '码垛入库', machine: 'robot', ct: 10.5, cv: 0.05, buffer: 12,
      stage: 'pallet', note: '6 层 × 8 箱，缠膜后入库' },
  ],
  stages: {
    canpallet: { shape: 'crate', color: '#c9cdd1' },
    beer: { shape: 'puck', color: '#d9a43a' },
    empty: { shape: 'can', color: '#c9cdd1' },
    full: { shape: 'can', color: '#2e7d83' },
    case: { shape: 'case', color: '#c49a63' },
    pallet: { shape: 'crate', color: '#b98f5e' },
  },
})
