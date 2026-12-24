import Image from 'next/image'
import { abilityLabel } from '@/lib/basketball-diagnosis'
import type { recommendedDrills } from '@/lib/basketball-training'
import styles from './PlayerReport.module.css'

type Props = {
  drills: ReturnType<typeof recommendedDrills>
  hasGrowth: boolean
}

// 測定種目の異なるチームでも、動き・練習量・休み方は同じデータから表示する。
export default function TrainingCards({ drills, hasGrowth }: Props) {
  return (
    <section aria-label="おすすめトレーニング">
      <div className={styles.heading}>
        <h2>おすすめトレーニング</h2>
        <p>{hasGrowth ? '伸びしろに合わせた2種目' : 'バスケの基本の動き'}</p>
      </div>
      <ol className={styles.cards}>
        {drills.map(({ id, name, alt, cue, dose, restMinutes, key }, index) => (
          <li key={id}>
            <div className={styles.picture}>
              <Image data-drill={id} src={`/basketball/training/${id}.webp`} width={960} height={536} alt={alt}
                unoptimized loading="eager" referrerPolicy="no-referrer" />
              <span>{index + 1}</span>
            </div>
            <div className={styles.instructions}>
              <h3>{name}</h3>
              <div className={styles.dose}>
                <b>{dose}</b>
                <span>セット間の休憩 {restMinutes}分</span>
              </div>
              <p>{cue}</p>
              <strong>{abilityLabel(key)}</strong>
            </div>
          </li>
        ))}
      </ol>
      <p className={styles.caution}>広い場所で大人と一緒に。回数は目安です。フォームが崩れたら休み、痛みがあればすぐにやめましょう。</p>
    </section>
  )
}
