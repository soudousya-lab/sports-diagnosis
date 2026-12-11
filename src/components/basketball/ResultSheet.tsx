// バスケ版の一人分の結果シート。保護者向けの結果ページ（/result/bb/<鍵>）と、コーチ用一覧のPDF（一人ずつのシート）で同じものを使う
// 計算は生の値から毎回する（点数は保存しない）
import {
  ABILITIES, SINGLE_LEG_GAP_ALERT_PCT, diagnoseBasketball, gradeLabel, oneLineTrait, abilityLabel,
  type BasketballInput, type GradeKey, type ScoredItemKey, type Sex,
} from '@/lib/basketball-diagnosis'
import Hexagon from '@/components/basketball/Hexagon'

const ITEM_ROWS: { key: ScoredItemKey; label: string; unit: string; digits: number }[] = [
  { key: 'dash15', label: '15mダッシュ', unit: '秒', digits: 2 },
  { key: 'broadJump', label: '立ち幅跳び', unit: 'cm', digits: 0 },
  { key: 'verticalJump', label: '垂直跳び（両足）', unit: 'cm', digits: 1 },
  { key: 'singleLegLeft', label: '片足ジャンプ 左', unit: 'cm', digits: 1 },
  { key: 'singleLegRight', label: '片足ジャンプ 右', unit: 'cm', digits: 1 },
  { key: 'doubleJump', label: '連続立ち幅跳び3回', unit: 'cm', digits: 0 },
  { key: 'chestThrow', label: '座ってチェストスロー', unit: 'cm', digits: 0 },
  { key: 'sideStep', label: '反復横跳び（20秒）', unit: '回', digits: 0 },
  { key: 'agilityLeft', label: '5-10-5 左回り', unit: '秒', digits: 2 },
  { key: 'agilityRight', label: '5-10-5 右回り', unit: '秒', digits: 2 },
  { key: 'pushRatio', label: '体重計プッシュ（体重比）', unit: '%', digits: 0 },
]

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y}年${m}月${d}日`
}

type Props = {
  teamName: string
  fullName: string
  grade: GradeKey
  sex: Sex
  /** 記録のある測定日。新しい順。先頭が「今回」、2番目が「前回」 */
  measured: { on: string; input: BasketballInput }[]
  /** 印刷用（A4に1枚で収まるよう、図を小さくして余白を詰める） */
  compact?: boolean
}

export default function ResultSheet({ teamName, fullName, grade, sex, measured, compact = false }: Props) {
  const latest = measured[0]
  const previous = measured[1]
  const result = latest ? diagnoseBasketball(latest.input, grade, sex) : null
  const prevResult = previous ? diagnoseBasketball(previous.input, grade, sex) : null
  const box = `rounded-xl bg-white shadow-sm print:shadow-none print:border print:border-zinc-200 ${compact ? 'mt-3 p-3' : 'mt-4 p-4'}`
  const row = compact ? 'py-1' : 'py-1.5'

  return (
    <>
      <p className="text-sm text-zinc-500">{teamName}　のびしろ 運動能力測定（バスケットボール）</p>
      <h1 className="mt-1 text-2xl font-bold">{fullName} さん</h1>
      <p className="mt-1 text-sm text-zinc-600">
        {gradeLabel(grade)}・{sex === 'male' ? '男子' : '女子'}
        {latest ? `　測定日 ${fmtDate(latest.on)}` : ''}
      </p>

      {!result || !latest ? (
        <p className="mt-10 rounded-lg bg-white p-6 text-center text-zinc-600 shadow-sm">まだ測定結果がありません。</p>
      ) : (
        (() => {
          const hexagonBox = (
            <section className={box}>
              <h2 className="font-bold">6つの力（10点満点）</h2>
              <p className="mt-1 text-xs text-zinc-500">同じ学年・性別の子どもと比べた点数です。点線が平均（6点）のあたり。</p>
              {compact ? (
                <div className="mt-2 flex items-center gap-4">
                  <Hexagon abilities={result.abilities} size={220} />
                  <p className="flex-1 rounded-lg bg-orange-50 p-3 text-sm leading-relaxed">{oneLineTrait(result)}</p>
                </div>
              ) : (
                <>
                  <div className="mt-2 flex justify-center">
                    <Hexagon abilities={result.abilities} size={300} />
                  </div>
                  <p className="mt-2 rounded-lg bg-orange-50 p-3 text-sm leading-relaxed">{oneLineTrait(result)}</p>
                </>
              )}
            </section>
          )

          const changesBox = prevResult && previous && (
            <section className={box}>
              <h2 className="font-bold">前回（{fmtDate(previous.on)}）からの変化</h2>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {ABILITIES.map(a => (
                    <tr key={a.key} className="border-t border-zinc-100">
                      <td className={row}>{a.label}</td>
                      <td className={`${row} text-right text-zinc-500`}>{prevResult.abilities[a.key] ?? '−'}</td>
                      <td className={`px-2 ${row} text-center text-zinc-400`}>→</td>
                      <td className={`${row} text-right font-bold`}>{result.abilities[a.key] ?? '−'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )

          const recordsBox = (
            <section className={box}>
              <h2 className="font-bold">測った記録</h2>
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-xs text-zinc-500">
                    <th className="py-1 text-left font-normal">項目</th>
                    <th className="py-1 text-right font-normal">記録</th>
                    <th className="py-1 text-right font-normal">点数</th>
                  </tr>
                </thead>
                <tbody>
                  {ITEM_ROWS.map(it => {
                    const s = result.items[it.key]
                    const value =
                      it.key === 'pushRatio'
                        ? result.pushRatio === null ? null : (result.pushRatio * 100).toFixed(0)
                        : s ? s.value.toFixed(it.digits) : null
                    return (
                      <tr key={it.key} className="border-t border-zinc-100">
                        <td className={row}>{it.label}</td>
                        <td className={`${row} text-right`}>{value === null ? '−' : `${value}${it.unit}`}</td>
                        <td className={`${row} text-right font-bold`}>{s ? s.score : '−'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>
          )

          const gapBox = (result.singleLegGapPct !== null || result.agilityGapSec !== null) && (
            <section className={box}>
              <h2 className="font-bold">左右の差</h2>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
                {result.singleLegGapPct !== null && (
                  <li>
                    片足ジャンプ：
                    {result.singleLegWeaker
                      ? `${result.singleLegWeaker === 'left' ? '左' : '右'}が ${result.singleLegGapPct}% 低い`
                      : '左右同じ'}
                    {result.singleLegGapPct > SINGLE_LEG_GAP_ALERT_PCT
                      ? '（差が大きめです。弱い方の足の練習を少し多めに）'
                      : '（よくある範囲の差です）'}
                  </li>
                )}
                {result.agilityGapSec !== null && (
                  <li>
                    5-10-5：
                    {result.agilityFaster
                      ? `${result.agilityFaster === 'left' ? '左' : '右'}回りが ${result.agilityGapSec.toFixed(2)}秒 速い`
                      : '左右同じ'}
                  </li>
                )}
              </ul>
            </section>
          )

          const growthLine = result.growth.length > 0 && (
            <p className={`${compact ? 'mt-3' : 'mt-4'} text-sm leading-relaxed text-zinc-700`}>
              いちばんの伸びしろは「{result.growth.map(abilityLabel).join('・')}」。点数が低い力ほど、練習で伸びやすいところです。
            </p>
          )

          // 印刷（A4に1枚）: 上に六角形と特性、下は左に記録・右に前回からの変化と左右の差
          return compact ? (
            <>
              {hexagonBox}
              <div className="grid grid-cols-2 gap-3">
                <div>{recordsBox}</div>
                <div>
                  {changesBox}
                  {gapBox}
                </div>
              </div>
              {growthLine}
            </>
          ) : (
            <>
              {hexagonBox}
              {changesBox}
              {recordsBox}
              {gapBox}
              {growthLine}
            </>
          )
        })()
      )}

      <p className={`${compact ? 'mt-4' : 'mt-10'} text-xs leading-relaxed text-zinc-500`}>
        立ち幅跳び・反復横跳び・15mダッシュ（50m走から換算）は、スポーツ庁「令和7年度体力・運動能力調査」を基に、のびしろが点数に換算（編集・加工）したものです。そのほかの項目は、研究データと自前の測定を参考にした目安です。
      </p>
    </>
  )
}
