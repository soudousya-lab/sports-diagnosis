// バスケ版: 選手の修正（PATCH）と削除（DELETE）
// どちらも「このチームの選手か」をサーバーで確かめてから触る（他チームの選手IDを送っても 404）
import { NextResponse } from 'next/server'
import { requireStoreAccess, getServiceClient, newResultToken, cleanName, isUuid, serverError } from '@/lib/basketball-server'
import { isGradeKey } from '@/lib/basketball-diagnosis'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ slug: string; id: string }> }

const notFound = () => NextResponse.json({ error: 'この選手は見つかりません' }, { status: 404 })

export async function PATCH(req: Request, { params }: Ctx) {
  const { slug, id } = await params
  const access = await requireStoreAccess(slug)
  if (!access.ok) return access.response
  if (!isUuid(id)) return notFound()

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送られた内容が読めません' }, { status: 400 })
  }

  const update: Record<string, unknown> = { updated_by: access.userId }
  if ('fullName' in body) {
    const name = cleanName(body.fullName)
    if (!name) return NextResponse.json({ error: '名前は1〜40文字で入れてください' }, { status: 400 })
    update.full_name = name
  }
  if ('grade' in body) {
    if (!isGradeKey(body.grade)) return NextResponse.json({ error: '学年を選んでください' }, { status: 400 })
    update.grade = body.grade
  }
  if ('sex' in body) {
    if (body.sex !== 'male' && body.sex !== 'female') return NextResponse.json({ error: '性別を選んでください' }, { status: 400 })
    update.sex = body.sex
  }
  // 結果のURLが知らない人に渡ったときに、古いURLを使えなくする
  if (body.reissueToken === true) update.result_token = newResultToken()

  if (Object.keys(update).length === 1) return NextResponse.json({ error: '変える項目がありません' }, { status: 400 })

  const db = getServiceClient()
  const { data, error } = await db
    .from('basketball_players')
    .update(update)
    .eq('id', id)
    .eq('store_id', access.storeId)
    .select('id, full_name, grade, sex, result_token')
    .maybeSingle()
  if (error) return serverError('選手の修正', error)
  if (!data) return notFound()

  return NextResponse.json({
    player: { id: data.id, fullName: data.full_name, grade: data.grade, sex: data.sex, resultToken: data.result_token },
  })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { slug, id } = await params
  const access = await requireStoreAccess(slug)
  if (!access.ok) return access.response
  if (!isUuid(id)) return notFound()

  const db = getServiceClient()
  const { data, error } = await db
    .from('basketball_players')
    .delete()
    .eq('id', id)
    .eq('store_id', access.storeId)
    .select('id')
    .maybeSingle()
  if (error) return serverError('選手の削除', error)
  if (!data) return notFound()

  console.info(`[basketball] 選手を削除 store=${access.storeId} by=${access.userId}`)
  return NextResponse.json({ ok: true })
}
