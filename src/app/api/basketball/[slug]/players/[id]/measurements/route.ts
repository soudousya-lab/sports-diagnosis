// バスケ版: 測定値の保存（PUT）
// 送った項目だけを上書きする（測る場所が分かれていて、別の端末から別の項目を入れても消し合わない）
import { NextResponse } from 'next/server'
import { requireStoreAccess, getServiceClient, isUuid, isMeasuredOn, serverError } from '@/lib/basketball-server'
import { COLUMN_OF, EVENT_KEYS, EVENT_TEAM_SLUG, sanitizePartial, inputFromRow, type InputKey } from '@/lib/basketball-diagnosis'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ slug: string; id: string }> }

export async function PUT(req: Request, { params }: Ctx) {
  const { slug, id } = await params
  const access = await requireStoreAccess(slug)
  if (!access.ok) return access.response
  if (!isUuid(id)) return NextResponse.json({ error: 'この選手は見つかりません' }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送られた内容が読めません' }, { status: 400 })
  }

  if (!isMeasuredOn(body.measuredOn)) {
    return NextResponse.json({ error: '測定日が正しくありません' }, { status: 400 })
  }
  const { values, errors } = sanitizePartial(body.values)
  if (errors.length) return NextResponse.json({ error: errors.join(' / ') }, { status: 400 })
  const keys = Object.keys(values) as InputKey[]
  if (slug === EVENT_TEAM_SLUG && keys.some(key => !EVENT_KEYS.includes(key))) {
    return NextResponse.json({ error: 'この測定会では対象外の項目です。画面を再読み込みしてください。' }, { status: 400 })
  }
  if (keys.length === 0) return NextResponse.json({ error: '保存する値がありません' }, { status: 400 })

  const db = getServiceClient()
  // このチームの選手か（他チームの選手IDを送っても、ここで止まる。DB のトリガーでも二重に止める）
  const { data: player, error: playerError } = await db
    .from('basketball_players')
    .select('id')
    .eq('id', id)
    .eq('store_id', access.storeId)
    .maybeSingle()
  if (playerError) return serverError('選手の確認', playerError)
  if (!player) return NextResponse.json({ error: 'この選手は見つかりません' }, { status: 404 })

  const row: Record<string, unknown> = {
    player_id: id,
    store_id: access.storeId,
    measured_on: body.measuredOn,
    updated_by: access.userId,
  }
  for (const k of keys) row[COLUMN_OF[k]] = values[k]

  const { data, error } = await db
    .from('basketball_measurements')
    .upsert(row, { onConflict: 'player_id,measured_on' })
    .select('*')
    .single()
  if (error || !data) return serverError('測定値の保存', error)

  return NextResponse.json({ measurement: { measuredOn: String(data.measured_on), values: inputFromRow(data, slug) } })
}
