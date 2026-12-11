// バスケ版の保護者向け結果。URL の鍵（32バイトの乱数）を知っている人だけが見られる
// サーバーで service role を使って読む（basketball_* はブラウザからは読めない）
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getServiceClient, RESULT_TOKEN_RE } from '@/lib/basketball-server'
import {
  ABILITIES, INPUT_FIELDS, SINGLE_LEG_GAP_ALERT_PCT, diagnoseBasketball, gradeLabel, inputFromRow, isGradeKey,
  oneLineTrait, abilityLabel, type ScoredItemKey, type Sex,
} from '@/lib/basketball-diagnosis'
import Hexagon from '@/components/basketball/Hexagon'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '測定結果 | のびしろ バスケットボール',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
}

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

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y}年${m}月${d}日`
}

type Row = {
  full_name: string
  grade: string
  sex: string
  stores: { name: string } | null
  basketball_measurements: Record<string, unknown>[]
}

export default async function BasketballResultPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!RESULT_TOKEN_RE.test(token)) notFound()

  const db = getServiceClient()
  const { data } = await db
    .from('basketball_players')
    .select('full_name, grade, sex, stores(name), basketball_measurements(*)')
    .eq('result_token', token)
    .maybeSingle()
  const row = data as Row | null
  if (!row || !isGradeKey(row.grade) || (row.sex !== 'male' && row.sex !== 'female')) notFound()

  const sex = row.sex as Sex
  const grade = row.grade
  const measured = (row.basketball_measurements ?? [])
    .map(m => ({ on: String(m.measured_on), input: inputFromRow(m) }))
    .filter(m => INPUT_FIELDS.some(f => m.input[f.key] !== null))
    .sort((a, b) => b.on.localeCompare(a.on))

  const latest = measured[0]
  const previous = measured[1]
  const result = latest ? diagnoseBasketball(latest.input, grade, sex) : null
  const prevResult = previous ? diagnoseBasketball(previous.input, grade, sex) : null

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900">
      <div className="mx-auto max-w-xl px-4 py-8">
        <p className="text-sm text-zinc-500">{row.stores?.name ?? ''}　のびしろ 運動能力測定（バスケットボール）</p>
        <h1 className="mt-1 text-2xl font-bold">{row.full_name} さん</h1>
        <p className="mt-1 text-sm text-zinc-600">
          {gradeLabel(grade)}・{sex === 'male' ? '男子' : '女子'}
          {latest ? `　測定日 ${fmtDate(latest.on)}` : ''}
        </p>

        {!result || !latest ? (
          <p className="mt-10 rounded-lg bg-white p-6 text-center text-zinc-600 shadow-sm">まだ測定結果がありません。</p>
        ) : (
          <>
            <section className="mt-6 rounded-xl bg-white p-4 shadow-sm">
              <h2 className="font-bold">6つの力（10点満点）</h2>
              <p className="mt-1 text-xs text-zinc-500">同じ学年・性別の子どもと比べた点数です。点線が平均（6点）のあたり。</p>
              <div className="mt-2 flex justify-center">
                <Hexagon abilities={result.abilities} size={300} />
              </div>
              <p className="mt-2 rounded-lg bg-orange-50 p-3 text-sm leading-relaxed">{oneLineTrait(result)}</p>
            </section>

            {prevResult && previous && (
              <section className="mt-4 rounded-xl bg-white p-4 shadow-sm">
                <h2 className="font-bold">前回（{fmtDate(previous.on)}）からの変化</h2>
                <table className="mt-2 w-full text-sm">
                  <tbody>
                    {ABILITIES.map(a => {
                      const now = result.abilities[a.key]
                      const before = prevResult.abilities[a.key]
                      return (
                        <tr key={a.key} className="border-t border-zinc-100">
                          <td className="py-1.5">{a.label}</td>
                          <td className="py-1.5 text-right text-zinc-500">{before ?? '−'}</td>
                          <td className="px-2 py-1.5 text-center text-zinc-400">→</td>
                          <td className="py-1.5 text-right font-bold">{now ?? '−'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </section>
            )}

            <section className="mt-4 rounded-xl bg-white p-4 shadow-sm">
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
                        <td className="py-1.5">{it.label}</td>
                        <td className="py-1.5 text-right">{value === null ? '−' : `${value}${it.unit}`}</td>
                        <td className="py-1.5 text-right font-bold">{s ? s.score : '−'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </section>

            {(result.singleLegGapPct !== null || result.agilityGapSec !== null) && (
              <section className="mt-4 rounded-xl bg-white p-4 shadow-sm">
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
            )}

            {result.growth.length > 0 && (
              <p className="mt-4 text-sm leading-relaxed text-zinc-700">
                いちばんの伸びしろは「{result.growth.map(abilityLabel).join('・')}」。点数が低い力ほど、練習で伸びやすいところです。
              </p>
            )}
          </>
        )}

        <footer className="mt-10 space-y-1 text-xs leading-relaxed text-zinc-500">
          <p>
            立ち幅跳び・反復横跳び・15mダッシュ（50m走から換算）は、スポーツ庁「令和7年度体力・運動能力調査」を基に、のびしろが点数に換算（編集・加工）したものです。そのほかの項目は、研究データと自前の測定を参考にした目安です。
          </p>
          <p>このページのURLを知っている人は誰でも見られます。ほかの人に送らないでください。</p>
        </footer>
      </div>
    </main>
  )
}
