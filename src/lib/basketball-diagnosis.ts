// のびしろ バスケ版（小1〜中3・男女）の診断ロジック
// 基準値の出典と作り方: docs/basketball/scoring.md（元資料は national-norms.md / provisional-norms.md）
//
// 点数は保存しない。測った生の値だけを保存し、画面を出すたびにここで計算する
// （仮の基準を自前のデータで直したとき、全員の点数が同じ物差しでそろうように）

import { calcDeviation, deviationTo10Scale } from './diagnosis'

export const NORMS_VERSION = '2026-12 仮基準'

export type Sex = 'male' | 'female'

export const GRADES = [
  { key: 'e1', label: '小1', age: 6 },
  { key: 'e2', label: '小2', age: 7 },
  { key: 'e3', label: '小3', age: 8 },
  { key: 'e4', label: '小4', age: 9 },
  { key: 'e5', label: '小5', age: 10 },
  { key: 'e6', label: '小6', age: 11 },
  { key: 'j1', label: '中1', age: 12 },
  { key: 'j2', label: '中2', age: 13 },
  { key: 'j3', label: '中3', age: 14 },
] as const

export type GradeKey = (typeof GRADES)[number]['key']

export function isGradeKey(v: unknown): v is GradeKey {
  return typeof v === 'string' && GRADES.some(g => g.key === v)
}

export function gradeAge(grade: GradeKey): number {
  return GRADES.find(g => g.key === grade)!.age
}

export function gradeLabel(grade: GradeKey): string {
  return GRADES.find(g => g.key === grade)!.label
}

// ---------------------------------------------------------------------------
// 測定項目
// ---------------------------------------------------------------------------

export type AbilityKey = 'speed' | 'power' | 'jump' | 'throw' | 'agility' | 'contact'

export const ABILITIES: { key: AbilityKey; label: string }[] = [
  { key: 'speed', label: '走力' },
  { key: 'power', label: '瞬発力' },
  { key: 'jump', label: '跳躍力' },
  { key: 'throw', label: '短距離投擲力' },
  { key: 'agility', label: '巧緻性' },
  { key: 'contact', label: '接触時の体幹強度' },
]

/** 入力する生の値（null は測っていない） */
export type BasketballInput = {
  dash15: number | null         // 15mダッシュ（秒）
  broadJump: number | null      // 立ち幅跳び（cm・2回の良い方）
  verticalJump: number | null   // 垂直跳び 両足（cm・手は腰・アプリで滞空時間から）
  singleLegLeft: number | null  // 片足垂直跳び 左（cm）
  singleLegRight: number | null // 片足垂直跳び 右（cm）
  doubleJump: number | null     // 連続立ち幅跳び3回の合計（cm）
  chestThrow: number | null     // 座位チェストスロー 2kgメディシンボール・壁に背中（cm）
  sideStep: number | null       // 反復横跳び 20秒（回）
  agilityLeft: number | null    // 5-10-5（ヤード）左回り（秒）
  agilityRight: number | null   // 5-10-5（ヤード）右回り（秒）
  pushKg: number | null         // 体重計プッシュ 3秒の最大値（kg）
  weightKg: number | null       // 当日の体重（kg）
}

export type InputKey = keyof BasketballInput

/** 入力の範囲（サーバーでもこの範囲の外ははじく。打ち間違い・偽の値対策） */
export const INPUT_FIELDS: { key: InputKey; label: string; unit: string; min: number; max: number; step: number }[] = [
  { key: 'dash15', label: '15mダッシュ', unit: '秒', min: 2, max: 8, step: 0.01 },
  { key: 'broadJump', label: '立ち幅跳び', unit: 'cm', min: 30, max: 350, step: 1 },
  { key: 'verticalJump', label: '垂直跳び（両足）', unit: 'cm', min: 2, max: 90, step: 0.1 },
  { key: 'singleLegLeft', label: '片足ジャンプ 左', unit: 'cm', min: 1, max: 60, step: 0.1 },
  { key: 'singleLegRight', label: '片足ジャンプ 右', unit: 'cm', min: 1, max: 60, step: 0.1 },
  { key: 'doubleJump', label: '連続立ち幅跳び3回', unit: 'cm', min: 50, max: 1000, step: 1 },
  { key: 'chestThrow', label: '座ってチェストスロー（2kg）', unit: 'cm', min: 30, max: 1000, step: 1 },
  { key: 'sideStep', label: '反復横跳び（20秒）', unit: '回', min: 0, max: 90, step: 1 },
  { key: 'agilityLeft', label: '5-10-5 左回り', unit: '秒', min: 3.5, max: 15, step: 0.01 },
  { key: 'agilityRight', label: '5-10-5 右回り', unit: '秒', min: 3.5, max: 15, step: 0.01 },
  { key: 'pushKg', label: '体重計プッシュ', unit: 'kg', min: 0, max: 150, step: 0.1 },
  { key: 'weightKg', label: '体重', unit: 'kg', min: 10, max: 150, step: 0.1 },
]

// 測定会の入力順（A → B → C → 本部）。過去に保存した対象外の値は消さず、集計前に除外する。
export const EVENT_TEAM_SLUG = 'bb-1220'
export const EVENT_KEYS: readonly InputKey[] = [
  'dash15', 'sideStep', 'broadJump', 'doubleJump', 'verticalJump', 'weightKg', 'pushKg',
]
export const EVENT_FIELDS = EVENT_KEYS.map(key => INPUT_FIELDS.find(field => field.key === key)!)

/** DB の列名（snake_case）との対応 */
export const COLUMN_OF: Record<InputKey, string> = {
  dash15: 'dash15',
  broadJump: 'broad_jump',
  verticalJump: 'vertical_jump',
  singleLegLeft: 'single_leg_left',
  singleLegRight: 'single_leg_right',
  doubleJump: 'double_jump',
  chestThrow: 'chest_throw',
  sideStep: 'side_step',
  agilityLeft: 'agility_left',
  agilityRight: 'agility_right',
  pushKg: 'push_kg',
  weightKg: 'weight_kg',
}

export function emptyInput(): BasketballInput {
  return Object.fromEntries(INPUT_FIELDS.map(f => [f.key, null])) as BasketballInput
}

/** DB の1行 → 入力の形（数は文字列で返ることがあるので数に直す） */
export function inputFromRow(row: Record<string, unknown>, slug?: string): BasketballInput {
  const v = emptyInput()
  const fields = slug === EVENT_TEAM_SLUG ? EVENT_FIELDS : INPUT_FIELDS
  for (const f of fields) {
    const raw = row[COLUMN_OF[f.key]]
    const n = raw === null || raw === undefined ? NaN : Number(raw)
    v[f.key] = Number.isFinite(n) ? n : null
  }
  return v
}

/**
 * 一部の項目だけの保存用。送られてきた項目だけを返す（送られていない項目は触らない）。
 * null・空文字は「消す」。範囲の外・数でない値は errors に入れて、その項目は返さない。
 * 知らないキーは無視する（列名をクライアントに選ばせない）
 */
export function sanitizePartial(raw: unknown): { values: Partial<BasketballInput>; errors: string[] } {
  const values: Partial<BasketballInput> = {}
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { values, errors: ['値の形が正しくありません'] }
  }
  const obj = raw as Record<string, unknown>
  for (const f of INPUT_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(obj, f.key)) continue
    const v = obj[f.key]
    if (v === null || v === '') {
      values[f.key] = null
      continue
    }
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
    if (!Number.isFinite(n) || n < f.min || n > f.max) {
      errors.push(`${f.label}は${f.min}〜${f.max}${f.unit}で入れてください`)
      continue
    }
    const digits = f.step >= 1 ? 0 : f.step >= 0.1 ? 1 : 2
    values[f.key] = Math.round(n * 10 ** digits) / 10 ** digits
  }
  return { values, errors }
}

// ---------------------------------------------------------------------------
// 基準値（6〜14歳＝小1〜中3。年齢は4月1日時点の満年齢＝学年で決まる）
// ---------------------------------------------------------------------------

export type Reliability = 'high' | 'mid' | 'low'
type Norm = { mean: number; sd: number; reliability: Reliability }
type Row = [number, number] // [平均, 標準偏差]
type Table = Record<Sex, Row[]> // 添字 0 が6歳 … 8 が14歳

// スポーツ庁 令和7年度 体力・運動能力調査 表1-3 立ち幅とび（cm）
const BROAD_JUMP: Table = {
  male: [[116.41, 18.03], [126.84, 18.43], [138.33, 19.80], [146.44, 18.94], [156.00, 21.13], [166.44, 22.61], [185.58, 25.32], [203.85, 25.59], [217.34, 25.06]],
  female: [[106.77, 16.76], [117.15, 17.81], [127.98, 17.71], [135.81, 19.42], [146.38, 21.36], [154.91, 21.71], [167.54, 22.29], [171.15, 22.69], [173.94, 24.09]],
}

// 同 表1-2 反復横とび（点）
const SIDE_STEP: Table = {
  male: [[27.59, 5.32], [31.33, 6.67], [35.03, 7.36], [38.91, 7.48], [43.15, 7.93], [45.98, 7.27], [50.33, 6.98], [53.89, 7.14], [56.17, 7.45]],
  female: [[26.52, 4.76], [30.03, 6.13], [33.09, 6.88], [36.41, 7.15], [40.28, 7.31], [42.85, 6.67], [45.89, 6.31], [46.96, 6.20], [48.32, 6.63]],
}

// 同 表1-3 50m走（秒）。15mの基準を作る元
const DASH_50: Table = {
  male: [[11.54, 1.02], [10.66, 0.88], [10.00, 0.91], [9.62, 0.90], [9.27, 0.95], [8.91, 0.92], [8.40, 0.79], [7.78, 0.67], [7.44, 0.63]],
  female: [[12.01, 1.07], [11.03, 0.91], [10.45, 0.89], [10.05, 0.87], [9.67, 0.88], [9.27, 0.84], [9.01, 0.77], [8.80, 0.80], [8.74, 0.80]],
}

// キッズ版と同じ加速係数（小1〜小6）。中1〜中3は同じ間隔で延ばした【推定】
const ACCEL_FACTOR = [1.18, 1.21, 1.24, 1.27, 1.30, 1.33, 1.36, 1.39, 1.42]

// 垂直跳び 両足・手は腰・滞空時間から（cm）
// 男子: 遠藤ら2007 と 日置ら2022 の単純平均（6歳は遠藤らのみ）。女子: 日置ら2022（6歳は【推定】）
const VERTICAL_JUMP: Table = {
  male: [[17.6, 3.2], [20.25, 3.45], [22.0, 3.8], [23.95, 3.85], [25.9, 4.0], [27.55, 5.4], [30.0, 5.2], [31.7, 5.1], [36.55, 6.35]],
  female: [[15.7, 3.0], [18.1, 3.2], [20.9, 4.1], [24.0, 4.2], [24.5, 3.9], [24.6, 4.0], [24.8, 4.3], [26.0, 4.4], [26.1, 3.6]],
}

// 片足垂直跳び・手は腰（cm）。日置ら2022（跳びやすい方の脚）。6歳は【推定】
const SINGLE_LEG: Table = {
  male: [[8.5, 2.2], [9.8, 2.5], [11.5, 2.4], [12.1, 2.1], [13.4, 2.7], [14.9, 4.2], [14.8, 3.3], [15.4, 3.1], [19.5, 4.6]],
  female: [[7.9, 2.0], [9.1, 2.3], [10.4, 2.3], [11.9, 2.9], [12.5, 2.4], [12.8, 2.6], [13.4, 2.3], [14.5, 3.4], [14.0, 2.2]],
}

// 座位チェストスロー 2kgメディシンボール・壁に背中（cm）。PROESP-Br（ブラジル）7〜14歳。6歳は【推定】
const CHEST_THROW: Table = {
  male: [[140.7, 45.0], [164.95, 49.56], [189.23, 46.82], [212.64, 50.38], [234.42, 55.83], [261.89, 64.84], [305.16, 74.86], [346.96, 90.86], [417.18, 101.78]],
  female: [[126.5, 43.0], [146.0, 46.54], [165.49, 49.02], [185.74, 55.22], [207.14, 66.07], [235.41, 58.81], [268.69, 61.03], [290.18, 64.2], [306.98, 82.47]],
}

// 5-10-5（ヤード）の基準を作る元: 有川ら2004 小1〜小6男子の 0-10m（秒・反応時間なし）
const T10_MALE_6_TO_11 = [2.89, 2.76, 2.63, 2.57, 2.48, 2.46]
/** 5-10-5 ÷ 10ヤード走 の比（伊藤ら2025のサッカー選手は 2.55〜2.66。一般の子は切り返しが不慣れとみて 2.7）× 10ヤード/10m の時間比 √0.9144 */
const AGILITY_K = 2.7 * Math.sqrt(0.9144)

/** 連続立ち幅跳び3回 ÷ 立ち幅跳び1回 の比。のびしろキッズの自前の測定 61人（小1〜小6）の平均 3.23 */
const DOUBLE_JUMP_RATIO = 3.2
const DOUBLE_JUMP_CV = 0.15

/** 体重計プッシュ（押した最大値÷体重）の仮置き。根拠になる子どもの値がないので、自前のデータで直す前提 */
const PUSH_RATIO: Norm = { mean: 0.45, sd: 0.10, reliability: 'low' }

function rowAt(table: Table, age: number, sex: Sex): Row {
  return table[sex][age - 6]
}

function dash15Norm(age: number, sex: Sex): Norm {
  const [m50, sd50] = rowAt(DASH_50, age, sex)
  // キッズ版 estimate15mTime の逆算と同じ式: 15m = (50m + 0.3) ÷ (1 + 7 / (3 × 係数))
  const mult = 1 + 7 / (3 * ACCEL_FACTOR[age - 6])
  return { mean: (m50 + 0.3) / mult, sd: sd50 / mult, reliability: 'mid' }
}

function agilityNorm(age: number, sex: Sex): Norm {
  const maleT10 = age <= 11
    ? T10_MALE_6_TO_11[age - 6]
    : T10_MALE_6_TO_11[5] * (rowAt(DASH_50, age, 'male')[0] / rowAt(DASH_50, 11, 'male')[0])
  const t10 = sex === 'male'
    ? maleT10
    : maleT10 * (rowAt(DASH_50, age, 'female')[0] / rowAt(DASH_50, age, 'male')[0])
  const mean = AGILITY_K * t10
  return { mean, sd: mean * 0.08, reliability: 'low' }
}

function tableNorm(table: Table, age: number, sex: Sex, reliability: Reliability): Norm {
  const [mean, sd] = rowAt(table, age, sex)
  return { mean, sd, reliability }
}

export type ScoredItemKey =
  | 'dash15' | 'broadJump' | 'verticalJump' | 'singleLegLeft' | 'singleLegRight'
  | 'doubleJump' | 'chestThrow' | 'sideStep' | 'agilityLeft' | 'agilityRight' | 'pushRatio'

const LOWER_IS_BETTER: ScoredItemKey[] = ['dash15', 'agilityLeft', 'agilityRight']

export function getNorm(item: ScoredItemKey, age: number, sex: Sex): Norm {
  if (age < 6 || age > 14) throw new Error('基準は6〜14歳だけです')
  switch (item) {
    case 'dash15': return dash15Norm(age, sex)
    case 'broadJump': return tableNorm(BROAD_JUMP, age, sex, 'high')
    case 'sideStep': return tableNorm(SIDE_STEP, age, sex, 'high')
    case 'verticalJump': return tableNorm(VERTICAL_JUMP, age, sex, sex === 'male' && age >= 7 ? 'mid' : 'low')
    case 'singleLegLeft':
    case 'singleLegRight': return tableNorm(SINGLE_LEG, age, sex, 'low')
    case 'chestThrow': return tableNorm(CHEST_THROW, age, sex, 'low')
    case 'doubleJump': {
      const mean = DOUBLE_JUMP_RATIO * rowAt(BROAD_JUMP, age, sex)[0]
      return { mean, sd: mean * DOUBLE_JUMP_CV, reliability: 'low' }
    }
    case 'agilityLeft':
    case 'agilityRight': return agilityNorm(age, sex)
    case 'pushRatio': return PUSH_RATIO
  }
}

// ---------------------------------------------------------------------------
// 点数
// ---------------------------------------------------------------------------

export type ItemScore = { item: ScoredItemKey; value: number; score: number; reliability: Reliability }

export type BasketballResult = {
  items: Partial<Record<ScoredItemKey, ItemScore>>
  abilities: Record<AbilityKey, number | null> // 1〜10。測っていなければ null
  pushRatio: number | null
  singleLegGapPct: number | null   // 片足の左右差（%）＝ |左−右| ÷ 良い方
  singleLegWeaker: 'left' | 'right' | null
  agilityGapSec: number | null     // 5-10-5 の左右差（秒）
  agilityFaster: 'left' | 'right' | null
  strengths: AbilityKey[]
  growth: AbilityKey[]
  measuredAbilities: number        // 点数が出た力の数（2つ未満なら強み・伸びしろは出さない）
}

/** 強み・伸びしろと呼ぶのに要る、いちばん高い力と低い力の差（点） */
export const TRAIT_MIN_GAP = 2

/** 片足の左右差がこれを超えたら知らせる（Ceroni ら2012: 15%未満は生理的な範囲） */
export const SINGLE_LEG_GAP_ALERT_PCT = 15

function scoreItem(item: ScoredItemKey, value: number, age: number, sex: Sex): ItemScore {
  const norm = getNorm(item, age, sex)
  const dev = calcDeviation(value, norm.mean, norm.sd, LOWER_IS_BETTER.includes(item))
  return { item, value, score: deviationTo10Scale(dev), reliability: norm.reliability }
}

function mean(nums: number[]): number | null {
  return nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null
}

function round10(v: number | null): number | null {
  return v === null ? null : Math.min(10, Math.max(1, Math.round(v)))
}

export function diagnoseBasketball(input: BasketballInput, grade: GradeKey, sex: Sex): BasketballResult {
  const age = gradeAge(grade)
  const items: Partial<Record<ScoredItemKey, ItemScore>> = {}
  const put = (key: ScoredItemKey, v: number | null) => {
    if (v !== null) items[key] = scoreItem(key, v, age, sex)
  }

  put('dash15', input.dash15)
  put('broadJump', input.broadJump)
  put('verticalJump', input.verticalJump)
  put('singleLegLeft', input.singleLegLeft)
  put('singleLegRight', input.singleLegRight)
  put('doubleJump', input.doubleJump)
  put('chestThrow', input.chestThrow)
  put('sideStep', input.sideStep)
  put('agilityLeft', input.agilityLeft)
  put('agilityRight', input.agilityRight)
  const pushRatio = input.pushKg !== null && input.weightKg ? input.pushKg / input.weightKg : null
  put('pushRatio', pushRatio)

  const s = (k: ScoredItemKey) => items[k]?.score
  const present = (...vals: (number | undefined)[]) => vals.filter((v): v is number => v !== undefined)

  // 左右がある項目は左右の平均を1つの項目として数える
  const singleLeg = mean(present(s('singleLegLeft'), s('singleLegRight')))
  const agility55 = mean(present(s('agilityLeft'), s('agilityRight')))

  const abilities: Record<AbilityKey, number | null> = {
    speed: round10(mean(present(s('dash15')))),
    power: round10(mean(present(s('broadJump')))),
    jump: round10(mean([...present(s('verticalJump'), s('doubleJump')), ...(singleLeg !== null ? [singleLeg] : [])])),
    throw: round10(mean(present(s('chestThrow')))),
    agility: round10(mean([...present(s('sideStep')), ...(agility55 !== null ? [agility55] : [])])),
    contact: round10(mean(present(s('pushRatio')))),
  }

  let singleLegGapPct: number | null = null
  let singleLegWeaker: 'left' | 'right' | null = null
  if (input.singleLegLeft !== null && input.singleLegRight !== null) {
    const hi = Math.max(input.singleLegLeft, input.singleLegRight)
    singleLegGapPct = hi > 0 ? Math.round((Math.abs(input.singleLegLeft - input.singleLegRight) / hi) * 1000) / 10 : 0
    singleLegWeaker = input.singleLegLeft === input.singleLegRight ? null : input.singleLegLeft < input.singleLegRight ? 'left' : 'right'
  }

  let agilityGapSec: number | null = null
  let agilityFaster: 'left' | 'right' | null = null
  if (input.agilityLeft !== null && input.agilityRight !== null) {
    agilityGapSec = Math.round(Math.abs(input.agilityLeft - input.agilityRight) * 100) / 100
    agilityFaster = input.agilityLeft === input.agilityRight ? null : input.agilityLeft < input.agilityRight ? 'left' : 'right'
  }

  const scored = ABILITIES.filter(a => abilities[a.key] !== null).map(a => ({ key: a.key, v: abilities[a.key] as number }))
  let strengths: AbilityKey[] = []
  let growth: AbilityKey[] = []
  if (scored.length >= 2) {
    const max = Math.max(...scored.map(x => x.v))
    const min = Math.min(...scored.map(x => x.v))
    // 1点差は測り方の誤差の範囲。2点以上離れたときだけ「強み」「伸びしろ」と呼ぶ
    if (max - min >= TRAIT_MIN_GAP) {
      strengths = scored.filter(x => x.v === max).map(x => x.key)
      growth = scored.filter(x => x.v === min).map(x => x.key)
    }
  }

  return {
    items, abilities, pushRatio, singleLegGapPct, singleLegWeaker, agilityGapSec, agilityFaster,
    strengths, growth, measuredAbilities: scored.length,
  }
}

export function abilityLabel(key: AbilityKey): string {
  return ABILITIES.find(a => a.key === key)!.label
}

/** コーチ一覧の「この子の特性」1行 */
export function oneLineTrait(r: BasketballResult): string {
  if (r.measuredAbilities < 2) return '測った項目が少ないので、特性はまだ出していません'
  const parts: string[] = []
  if (r.strengths.length) parts.push(`強み：${r.strengths.map(abilityLabel).join('・')}`)
  if (r.growth.length) parts.push(`伸びしろ：${r.growth.map(abilityLabel).join('・')}`)
  if (!parts.length) parts.push('どの力もそろっている')
  if (r.singleLegGapPct !== null && r.singleLegGapPct > SINGLE_LEG_GAP_ALERT_PCT && r.singleLegWeaker) {
    parts.push(`片足ジャンプは${r.singleLegWeaker === 'left' ? '左' : '右'}が${r.singleLegGapPct}%低い`)
  }
  return parts.join('　')
}
