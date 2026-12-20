// 6つの力の6角形（1〜10）。サーバーでもブラウザでも描ける素の SVG（印刷でも崩れない）
import { ABILITIES, type AbilityKey } from '@/lib/basketball-diagnosis'

type Props = {
  abilities: Record<AbilityKey, number | null>
  size?: number
  showLabels?: boolean
  color?: string
  measuredOnly?: boolean
}

export default function Hexagon({ abilities, size = 260, showLabels = true, color = '#ea580c', measuredOnly = false }: Props) {
  const measured = measuredOnly ? ABILITIES.filter(a => abilities[a.key] !== null) : ABILITIES
  const axes = measured.length >= 3 ? measured : ABILITIES
  const pad = showLabels ? 56 : 6
  const view = 200 + pad * 2
  const c = view / 2
  const r = 100
  const angle = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / axes.length
  const pt = (i: number, ratio: number) => [c + Math.cos(angle(i)) * r * ratio, c + Math.sin(angle(i)) * r * ratio]
  const ring = (ratio: number) => axes.map((_, i) => pt(i, ratio).join(',')).join(' ')

  // 測っていない力は中心（0）に置く。点数の線は1〜10を 0.1〜1.0 に
  const shape = axes.map((a, i) => pt(i, (abilities[a.key] ?? 0) / 10).join(',')).join(' ')

  return (
    <svg viewBox={`0 0 ${view} ${view}`} width={size} height={size} role="img" aria-label={`${axes.length}つの力のバランス（10点満点、点線は平均6点）：${axes.map(a => `${a.label} ${abilities[a.key] ?? '未測定'}`).join('、')}`} style={{ display: 'block', flexShrink: 0 }}>
      <polygon points={ring(1)} fill="#fafbf8" />
      {[0.2, 0.4, 0.6, 0.8, 1].map(t => (
        <polygon key={t} points={ring(t)} fill="none" stroke="#d8e1df" strokeWidth={t === 1 ? 1.5 : 0.8} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, 1)
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#dce4e1" strokeWidth={0.8} />
      })}
      {/* 6点（同じ学年・性別の平均あたり）の目安線 */}
      <polygon points={ring(0.6)} fill="none" stroke="#667b82" strokeWidth={1.3} strokeDasharray="4 3" />
      <polygon points={shape} fill={color} fillOpacity={0.16} stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
      {axes.map((a, i) => {
        const v = abilities[a.key]
        if (v === null) return null
        const [x, y] = pt(i, v / 10)
        return <circle key={a.key} cx={x} cy={y} r={3.5} fill={color} stroke="#fff" strokeWidth={1.5} />
      })}
      {showLabels &&
        axes.map((a, i) => {
          const [x, y] = pt(i, 1.22)
          const v = abilities[a.key]
          const label = a.key === 'contact' ? '体幹強度' : a.key === 'throw' ? '投擲力' : a.label
          return (
            <text key={a.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill="#334e59">
              <tspan x={x} dy="-0.5em" fontWeight={700}>{label}</tspan>
              <tspan x={x} dy="1.25em" fontSize={17} fontWeight={700} fill={v === null ? '#667b82' : '#a5410a'}>
                {v === null ? '−' : v}
              </tspan>
            </text>
          )
        })}
    </svg>
  )
}
