// バスケ版の一人分の結果シート。保護者向けの結果ページ（/result/bb/<鍵>）と、コーチ用一覧のPDF（一人ずつのシート）で同じものを使う
// 計算は生の値から毎回する（点数は保存しない）
import Image from 'next/image'
import { GAME_CUES, recommendedDrills } from '@/lib/basketball-training'
import {
  ABILITIES, SINGLE_LEG_GAP_ALERT_PCT, diagnoseBasketball, gradeLabel, abilityLabel, type AbilityKey, type BasketballResult,
  type BasketballInput, type GradeKey, type ScoredItemKey, type Sex,
} from '@/lib/basketball-diagnosis'
import AbilityChart from '@/components/basketball/Hexagon'
import { CourtMark } from './BasketballUI'
import styles from './PlayerReport.module.css'

const ITEM_ROWS: { key: ScoredItemKey; label: string; unit: string; digits: number }[] = [
  { key: 'dash15', label: '15mダッシュ', unit: '秒', digits: 2 },
  { key: 'broadJump', label: '立ち幅跳び', unit: 'cm', digits: 0 },
  { key: 'verticalJump', label: '垂直跳び（両足）', unit: 'cm', digits: 1 },
  { key: 'singleLegLeft', label: '片足ジャンプ 左', unit: 'cm', digits: 1 },
  { key: 'singleLegRight', label: '片足ジャンプ 右', unit: 'cm', digits: 1 },
  { key: 'doubleJump', label: '連続立ち幅跳び3回', unit: 'cm', digits: 0 },
  { key: 'chestThrow', label: 'チェストスロー', unit: 'cm', digits: 0 },
  { key: 'agilityLeft', label: '5-10-5 左', unit: '秒', digits: 2 },
  { key: 'agilityRight', label: '5-10-5 右', unit: '秒', digits: 2 },
  { key: 'sideStep', label: '反復横跳び（20秒）', unit: '回', digits: 0 },
]

function fmtDate(iso: string): string {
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
}

function Scores({ result, previous, pushKg }: {
  result: BasketballResult
  previous: BasketballResult | null
  pushKg: BasketballInput['pushKg']
}) {
  return (
    <div className={styles.scores}>
      <div className={styles.radar}>
        <AbilityChart abilities={result.abilities} size={248} color="#ff6b35" measuredOnly />
        <p>点線は同学年・同性の目安（6点）</p>
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">種目</th>
            {previous && <th scope="col">前回</th>}
            <th scope="col">今回</th>
            <th scope="col">点数</th>
          </tr>
        </thead>
        <tbody>
          {ITEM_ROWS.map(({ key, label, digits, unit }) => {
            const current = result.items[key]
            const before = previous?.items[key]
            if (!current && !before && ['chestThrow', 'agilityLeft', 'agilityRight'].includes(key)) return null
            const score = current?.score
            return (
              <tr key={key}>
                <th scope="row">{label}</th>
                {previous && <td className={styles.before}>{before ? before.value.toFixed(digits) + unit : '−'}</td>}
                <td>{current ? current.value.toFixed(digits) + unit : '−'}</td>
                <td>{score === undefined ? '−' : (
                  <span className={styles.score} data-band={score >= 8 ? 'orange' : score >= 6 ? 'green' : score >= 4 ? 'gold' : 'red'}>
                    {score}
                  </span>
                )}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className={styles.push}>
          <tr>
            <th scope="row">手押し{pushKg !== null && <span>{pushKg.toFixed(1)} kg</span>}</th>
            {previous && <td className={styles.before}>{previous.pushRatio === null ? '−' : (100 * previous.pushRatio).toFixed(0) + '%'}</td>}
            <td>{result.pushRatio === null ? (pushKg === null ? '−' : '体重未測定') : '体重比 ' + (100 * result.pushRatio).toFixed(0) + '%'}</td>
            <td>{result.items.pushRatio?.score ?? '−'}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Focus({ title, keys }: { title: string; keys: AbilityKey[] }) {
  return (
    <div>
      <h3>{title}<strong>{keys.map(abilityLabel).join('・')}</strong></h3>
      <p>{GAME_CUES[keys[0]]}</p>
    </div>
  )
}

function Training({ result }: { result: BasketballResult }) {
  const drills = recommendedDrills(result)
  if (!drills.length) return <p className={styles.note}>2つ以上の力を測ると、得意な動きやおすすめの練習を確認できます。</p>

  return (
    <>
      {result.growth.length > 0 ? (
        <section className={styles.focus} aria-label="試合で意識したい動き">
          <Focus title="強み" keys={result.strengths} />
          <Focus title="伸びしろ" keys={result.growth} />
        </section>
      ) : (
        <p className={styles.note}>今回測った力の点差は小さめです。まずは下の2つの基本練習を試してみよう。</p>
      )}
      <section aria-label="おすすめトレーニング">
        <div className={styles.heading}>
          <h2>おすすめトレーニング</h2>
          <p>{result.growth.length ? '伸びしろに合わせた2種目' : 'バスケの基本の動き'}</p>
        </div>
        <ol className={styles.cards}>
          {drills.map(({ id, name, alt, cue, dose, key }, index) => (
            <li key={id}>
              <div className={styles.picture}>
                <Image data-drill={id} src={`/basketball/training/${id}.webp`} width={960} height={536} alt={alt}
                  unoptimized loading="eager" referrerPolicy="no-referrer" />
                <span>{index + 1}</span>
              </div>
              <div className={styles.instructions}>
                <h3>{name}<small>{dose}</small></h3>
                <p>{cue}</p>
                <strong>{abilityLabel(key)}</strong>
              </div>
            </li>
          ))}
        </ol>
        <p className={styles.caution}>回数と時間は最初の目安です。広い場所で大人と一緒に行い、痛みがあればすぐにやめましょう。</p>
      </section>
    </>
  )
}

export default function EventResultSheet({ teamName, fullName, grade, sex, measured }: Props) {
  const [latest, previous] = measured
  const result = latest && diagnoseBasketball(latest.input, grade, sex)
  const prevResult = previous ? diagnoseBasketball(previous.input, grade, sex) : null

  return (
    <div className={styles.sheet}>
      <header className={styles.banner}>
        <CourtMark />
        <div><b>NOBISHIRO ATHLETE</b><span>basketball</span></div>
        {latest && <time dateTime={latest.on}>{fmtDate(latest.on)}</time>}
      </header>
      <div className={styles.identity}>
        <h1>{fullName}<small>さん</small></h1>
        <p>{gradeLabel(grade)}・{sex === 'male' ? '男子' : '女子'}</p>
        <p>{teamName}</p>
      </div>
      {!result ? <p className={styles.note}>まだ測定結果がありません。</p> : (
        <>
          <div className={styles.heading}>
            <h2>測定結果</h2>
            <p>10点満点　｜　未測定は「−」</p>
          </div>
          <Scores result={result} previous={prevResult} pushKg={latest.input.pushKg} />
          {prevResult && (
            <div className={styles.history}>
              <strong>前回（{fmtDate(previous.on)}）→ 今回</strong>
              {ABILITIES.filter(a => result.abilities[a.key] !== null || prevResult.abilities[a.key] !== null).map(a => (
                <span key={a.key}>{a.label} <b>{prevResult.abilities[a.key] ?? '−'} → {result.abilities[a.key] ?? '−'}</b></span>
              ))}
            </div>
          )}
          <div className={styles.details}>
            {result.agilityGapSec !== null && <p><b>5-10-5</b>左右差 {result.agilityGapSec.toFixed(2)}秒</p>}
            {result.singleLegGapPct !== null && (
              <p>
                <b>片足ジャンプ</b>
                {result.singleLegWeaker
                  ? `${result.singleLegWeaker === 'left' ? '左' : '右'}が${result.singleLegGapPct}%低い`
                  : '左右同じ'}
                {result.singleLegGapPct > SINGLE_LEG_GAP_ALERT_PCT && '。同じ条件でもう一度測ろう。'}
              </p>
            )}
          </div>
          <Training result={result} />
          <footer className={styles.source}>
            立ち幅跳び・反復横跳び・15mダッシュ（50m走から換算）は、スポーツ庁「令和7年度体力・運動能力調査」を基に、のびしろが点数に換算（編集・加工）したものです。そのほかの項目は、研究データと自前の測定を参考にした目安です。
          </footer>
        </>
      )}
    </div>
  )
}
