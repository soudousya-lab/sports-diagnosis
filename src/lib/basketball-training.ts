import { type AbilityKey, type BasketballResult } from './basketball-diagnosis'

// 既存の測定会と、導入日以降に測った全バスケチーム。過去の他チームの結果は従来のまま。
export function showTraining(eventTeam: boolean, measuredOn?: string): boolean {
  return Boolean(measuredOn && (eventTeam || measuredOn >= '2026-12-24'))
}

// バレー版と画像IDを共用。自重で行う練習量とセット間の休憩（分）の目安。
const DRILLS = {
  C03: {
    name: 'バードドッグ', dose: '左右各5回 × 2セット', restMinutes: 1,
    cue: '四つんばいで、右手と左足をゆっくりのばそう。体を傾けずにもどして、反対も。',
    alt: '四つんばいから、片手と反対側の脚を床と平行に伸ばす動き',
  },
  U12: {
    name: '壁押しプッシュアップ', dose: '8回 × 2セット', restMinutes: 1,
    cue: '両手を壁について、ひじを曲げて胸を近づけよう。体をまっすぐ保って押しもどそう。',
    alt: '壁に両手をついて体をまっすぐ保ち、ひじを曲げ伸ばしする動き',
  },
  A01: {
    name: 'クイックフィート', dose: '10秒 × 2セット', restMinutes: 1,
    cue: 'ひざを軽く曲げて、その場で左右の足をトントン。合図でピタッと止まろう。',
    alt: '軽く腰を落とし、その場で細かく足ぶみする動き',
  },
  A02: {
    name: 'サイドステップタッチ', dose: '左右各5回 × 2セット', restMinutes: 1,
    cue: '右に一歩、右手で目じるしにタッチ。まん中にもどって、左もやってみよう。',
    alt: '正面を向いて構え、横に一歩出て同じ側の手でタッチする動き',
  },
  A05: {
    name: '目じるしダッシュ', dose: '3本 × 2セット', restMinutes: 2,
    cue: '合図で5m先の目じるしまで走ろう。ゆっくり止まり、歩いてもどってから次の1本へ。',
    alt: '前のコーンに向かって走り、腰を落としてタッチする動き',
  },
  L01: {
    name: 'スクワット', dose: '10回 × 2セット', restMinutes: 1,
    cue: '両手を前にのばして、いすにすわるようにおしりを引こう。床を押して立とう。',
    alt: '両手を前に伸ばして立ち、おしりを後ろに引いてしゃがむ動き',
  },
  L03: {
    name: 'ジャンプスクワット', dose: '5回 × 2セット', restMinutes: 2,
    cue: '少ししゃがんで両手をふり、小さくジャンプ。ひざを曲げて静かに着地し、毎回止まろう。',
    alt: 'しゃがんで両手を後ろに引き、腕を振り上げて両足で跳ぶ動き',
  },
  L10: {
    name: 'エアなわとび', dose: '10秒 × 2セット', restMinutes: 1,
    cue: 'なわを回すまねをしながら、両足で小さくジャンプ。同じリズムでトン、トン。',
    alt: '手首でなわを回すまねをしながら両足で軽く跳ぶ動き',
  },
}

type DrillId = keyof typeof DRILLS

const PRIORITIES: Record<AbilityKey, readonly [DrillId, DrillId]> = {
  throw: ['U12', 'L01'],
  contact: ['C03', 'U12'],
  speed: ['A05', 'A01'],
  power: ['L01', 'L03'],
  jump: ['L03', 'L10'],
  agility: ['A01', 'A02'],
}

export const GAME_CUES: Record<AbilityKey, string> = {
  throw: '胸の前から、味方の胸をねらって両手でパスを出そう。',
  contact: 'ボールを守るときは、ひざを曲げて両足で床をふんばろう。',
  speed: '速攻で、味方のパスを受けに走り出そう。',
  power: 'ドリブルの一歩目で、床をグッと押そう。',
  jump: 'リバウンドで、ボールに向かって高く跳ぼう。',
  agility: '守るときは、相手の動きに合わせて横に一歩。',
}

const BASIC_ORDER: AbilityKey[] = ['agility', 'jump', 'speed', 'power', 'contact', 'throw']

export function recommendedDrills(result: BasketballResult) {
  if (result.measuredAbilities < 2) return []
  // 伸びしろが複数なら、各能力の第1候補を優先。点差が小さければ測った力から基本練習を選ぶ。
  const targets = result.growth.length
    ? result.growth
    : BASIC_ORDER.filter(key => result.abilities[key] !== null)
  const picks = new Map<DrillId, AbilityKey>()
  for (const index of [0, 1]) {
    for (const key of targets) {
      const id = PRIORITIES[key][index]
      if (!picks.has(id) && picks.size < 2) picks.set(id, key)
    }
  }
  return Array.from(picks, ([id, key]) => ({ id, key, ...DRILLS[id] }))
}
