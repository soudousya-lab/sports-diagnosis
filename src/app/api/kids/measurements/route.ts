// 子ども版: ログインなしの新規測定（/new）の保存
// これまでブラウザから children / measurements / results に直接書いていたのを、サーバーで service role を使って書く。
// 店舗は今までどおり「最初の店舗」（クライアントからは受け取らない）。
import { NextResponse } from 'next/server'
import { getServiceClient, cleanText, cleanNumber, cleanJson, GRADE_RE, kidsServerError } from '@/lib/kids-server'

export const dynamic = 'force-dynamic'

const MAX_BODY_CHARS = 60000

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

export async function POST(req: Request) {
  let raw: string
  try {
    raw = await req.text()
  } catch {
    return bad('送られた内容が読めません')
  }
  if (raw.length > MAX_BODY_CHARS) return bad('送られた内容が大きすぎます')

  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return bad('送られた内容が読めません')
  }

  const c = (body.child ?? {}) as Record<string, unknown>
  const m = (body.measurement ?? {}) as Record<string, unknown>
  const r = (body.result ?? {}) as Record<string, unknown>

  const name = cleanText(c.name, 60)
  const furigana = cleanText(c.furigana, 60)
  const grade = typeof c.grade === 'string' && GRADE_RE.test(c.grade) ? c.grade : null
  const gender = c.gender === 'male' || c.gender === 'female' ? c.gender : null
  const height = cleanNumber(c.height, 50, 250)
  const weight = cleanNumber(c.weight, 5, 200)
  if (!name || !furigana || !grade || !gender || height === null || weight === null) {
    return bad('基本情報を確かめてください')
  }

  const measurement = {
    grip_right: cleanNumber(m.grip_right, 0, 100),
    grip_left: cleanNumber(m.grip_left, 0, 100),
    jump: cleanNumber(m.jump, 0, 500),
    dash: cleanNumber(m.dash, 0, 60),
    doublejump: cleanNumber(m.doublejump, 0, 1500),
    squat: cleanNumber(m.squat, 0, 200),
    sidestep: cleanNumber(m.sidestep, 0, 200),
    throw: cleanNumber(m.throw, 0, 100),
  }
  if (Object.values(measurement).some(v => v === null)) return bad('測定の値を確かめてください')

  const motorAge = cleanNumber(r.motor_age, -50, 100)
  const motorAgeDiff = cleanNumber(r.motor_age_diff, -50, 50)
  const result = {
    motor_age: motorAge,
    motor_age_diff: motorAgeDiff,
    type_name: cleanText(r.type_name, 100),
    type_description: typeof r.type_description === 'string' ? r.type_description.slice(0, 2000) : null,
    class_level: cleanText(r.class_level, 20),
    weakness_class: cleanText(r.weakness_class, 100),
    scores: cleanJson(r.scores),
    recommended_sports: cleanJson(r.recommended_sports),
    recommended_trainings: cleanJson(r.recommended_trainings),
    goals: cleanJson(r.goals),
  }
  if (motorAge === null || motorAgeDiff === null || !result.type_name || !result.scores) {
    return bad('診断結果を確かめてください')
  }

  const db = getServiceClient()

  const { data: stores, error: storeError } = await db.from('stores').select('id').limit(1)
  if (storeError) return kidsServerError('店舗', storeError)
  const storeId = stores?.[0]?.id as string | undefined
  if (!storeId) return NextResponse.json({ error: '店舗が設定されていません' }, { status: 500 })

  const { data: child, error: childError } = await db
    .from('children')
    .insert({ store_id: storeId, name, furigana, gender, grade, height, weight })
    .select('id')
    .single()
  if (childError || !child) return kidsServerError('児童', childError)

  const { data: saved, error: measurementError } = await db
    .from('measurements')
    .insert({ child_id: child.id, store_id: storeId, mode: 'detail', ...measurement })
    .select('id')
    .single()
  if (measurementError || !saved) {
    await db.from('children').delete().eq('id', child.id)
    return kidsServerError('測定', measurementError)
  }

  const { error: resultError } = await db.from('results').insert({ measurement_id: saved.id, ...result })
  if (resultError) {
    // 測定と結果は children の削除で一緒に消える（ON DELETE CASCADE）
    await db.from('children').delete().eq('id', child.id)
    return kidsServerError('結果', resultError)
  }

  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
}
