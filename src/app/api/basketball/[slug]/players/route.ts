// バスケ版: チームの選手一覧（GET）と選手の追加（POST）
// 権限は requireStoreAccess でサーバーが確かめる。store_id はクライアントから受け取らない
import { NextResponse } from 'next/server'
import { requireStoreAccess, getServiceClient, newResultToken, cleanName, serverError } from '@/lib/basketball-server'
import { EVENT_TEAM_SLUG, isGradeKey, inputFromRow } from '@/lib/basketball-diagnosis'

export const dynamic = 'force-dynamic'

const MAX_PLAYERS_PER_TEAM = 200

type PlayerRow = {
  id: string
  full_name: string
  grade: string | null
  name_kana?: string | null
  sex: string
  result_token: string
  created_at: string
  basketball_measurements: Record<string, unknown>[]
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireStoreAccess(slug)
  if (!access.ok) return access.response

  const db = getServiceClient()
  const { data, error } = await db
    .from('basketball_players')
    .select('id, full_name, name_kana, grade, sex, result_token, created_at, basketball_measurements(*)')
    .eq('store_id', access.storeId)
    .order('created_at', { ascending: true })
  if (error) return serverError('選手一覧', error)

  const players = ((data ?? []) as PlayerRow[]).map(p => ({
    id: p.id,
    fullName: p.full_name,
    nameKana: p.name_kana ?? null,
    grade: p.grade,
    sex: p.sex,
    resultToken: p.result_token,
    measurements: (p.basketball_measurements ?? [])
      .map(m => ({ measuredOn: String(m.measured_on), values: inputFromRow(m, slug) }))
      .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)),
  }))

  return NextResponse.json(
    { team: { name: access.storeName, isTrial: access.isTrial }, players },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireStoreAccess(slug)
  if (!access.ok) return access.response

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '送られた内容が読めません' }, { status: 400 })
  }

  const fullName = cleanName(body.fullName)
  if (!fullName) return NextResponse.json({ error: '名前は1〜40文字で入れてください' }, { status: 400 })
  const pending = slug === EVENT_TEAM_SLUG && (body.grade === '' || body.grade === null)
  if (!pending && !isGradeKey(body.grade)) return NextResponse.json({ error: '学年を選んでください' }, { status: 400 })
  if (body.sex !== 'male' && body.sex !== 'female') return NextResponse.json({ error: '性別を選んでください' }, { status: 400 })

  const db = getServiceClient()
  const { count, error: countError } = await db
    .from('basketball_players')
    .select('id', { count: 'exact', head: true })
    .eq('store_id', access.storeId)
  if (countError) return serverError('選手数', countError)
  if ((count ?? 0) >= MAX_PLAYERS_PER_TEAM) {
    return NextResponse.json({ error: `1チームに登録できるのは${MAX_PLAYERS_PER_TEAM}人までです` }, { status: 400 })
  }

  const { data, error } = await db
    .from('basketball_players')
    .insert({
      store_id: access.storeId,
      full_name: fullName,
      grade: pending ? null : body.grade,
      sex: body.sex,
      result_token: newResultToken(),
      created_by: access.userId,
      updated_by: access.userId,
    })
    .select('id, full_name, grade, sex, result_token')
    .single()
  if (error || !data) return serverError('選手の追加', error)

  return NextResponse.json({
    player: {
      id: data.id,
      fullName: data.full_name,
      grade: data.grade,
      sex: data.sex,
      resultToken: data.result_token,
      measurements: [],
    },
  })
}
