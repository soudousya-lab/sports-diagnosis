// 子ども版: 結果ページ（/result/[id]）のデータ
// これまでブラウザから直接読んでいたのを、サーバーで service role を使って読む。
// 見られるのは URL の測定 ID（推測できない UUID）を知っている人だけ。一覧はどこからも出さない。
import { NextResponse } from 'next/server'
import { getServiceClient, isUuid, kidsServerError } from '@/lib/kids-server'

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => NextResponse.json({ error: '測定データが見つかりません' }, { status: 404 })

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return NOT_FOUND()

  const db = getServiceClient()

  const { data: measurement, error: measurementError } = await db
    .from('measurements')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (measurementError) return kidsServerError('結果の測定', measurementError)
  if (!measurement) return NOT_FOUND()

  const [{ data: child }, { data: results }, { data: store }] = await Promise.all([
    db.from('children').select('*').eq('id', measurement.child_id).maybeSingle(),
    db.from('results').select('*').eq('measurement_id', id),
    db.from('stores').select('name, theme_color, line_qr_url, reservation_qr_url, slug').eq('id', measurement.store_id).maybeSingle(),
  ])

  // 同じ店舗の、同じ名前＋フリガナの子どもの過去の測定（今の測定は除く・新しい順に4件）
  let history: { id: string; measured_at: string; scores: unknown; grade: string }[] = []
  if (child && measurement.store_id) {
    let q = db.from('children').select('id').eq('store_id', measurement.store_id).eq('name', child.name)
    q = child.furigana === null || child.furigana === undefined ? q.is('furigana', null) : q.eq('furigana', child.furigana)
    const { data: sameChildren } = await q
    const childIds = (sameChildren ?? []).map(c => c.id as string)
    if (childIds.length > 0) {
      const { data: past } = await db
        .from('measurements')
        .select('id, measured_at, children!inner(grade), results(scores)')
        .in('child_id', childIds)
        .neq('id', id)
        .order('measured_at', { ascending: false })
        .limit(4)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      history = ((past ?? []) as any[])
        .filter(m => m.results && m.results.length > 0 && m.results[0].scores && m.children)
        .map(m => ({
          id: m.id,
          measured_at: m.measured_at,
          scores: m.results[0].scores,
          grade: (Array.isArray(m.children) ? m.children[0]?.grade : m.children?.grade) || '',
        }))
    }
  }

  return NextResponse.json(
    { measurement, child, results: results ?? [], store, history },
    { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } },
  )
}
