// バスケ版の保護者向け結果。URL の鍵（32バイトの乱数）を知っている人だけが見られる
// サーバーで service role を使って読む（basketball_* はブラウザからは読めない）
// 中身は ResultSheet（コーチ用一覧のPDFの一人ずつのシートと同じもの）
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getServiceClient, RESULT_TOKEN_RE } from '@/lib/basketball-server'
import { EVENT_TEAM_SLUG, INPUT_FIELDS, inputFromRow, isGradeKey, type Sex } from '@/lib/basketball-diagnosis'
import { showTraining } from '@/lib/basketball-training'
import PrintReport from '@/components/basketball/PrintReport'
import ResultSheet from '@/components/basketball/ResultSheet'
import { BasketballBrand } from '@/components/basketball/BasketballUI'
import styles from '@/components/basketball/BasketballUI.module.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '測定結果 | のびしろ バスケットボール',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
}

type Row = {
  full_name: string
  grade: string
  sex: string
  stores: { name: string; slug: string } | null
  basketball_measurements: Record<string, unknown>[]
}

export default async function BasketballResultPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!RESULT_TOKEN_RE.test(token)) notFound()

  const db = getServiceClient()
  const { data } = await db
    .from('basketball_players')
    .select('full_name, grade, sex, stores(name,slug), basketball_measurements(*)')
    .eq('result_token', token)
    .maybeSingle()
  const row = data as Row | null
  if (!row || !isGradeKey(row.grade) || (row.sex !== 'male' && row.sex !== 'female')) notFound()

  const measured = (row.basketball_measurements ?? [])
    .map(m => ({ on: String(m.measured_on), input: inputFromRow(m, row.stores?.slug) }))
    .filter(m => INPUT_FIELDS.some(f => m.input[f.key] !== null))
    .sort((a, b) => b.on.localeCompare(a.on))

  const eventTeam = row.stores?.slug === EVENT_TEAM_SLUG && measured.length > 0
  const printable = showTraining(eventTeam, measured[0]?.on)
  return (
    <main className={styles.surface}>
      <div className={styles.resultPage}>
        <div className={printable ? 'mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden' : styles.resultBrand}>
          <BasketballBrand />
          {printable && <PrintReport />}
        </div>
        <ResultSheet eventTeam={eventTeam} teamName={row.stores?.name ?? ''} fullName={row.full_name} grade={row.grade} sex={row.sex as Sex} measured={measured} />
        <p className={printable ? `${styles.privacy} print:hidden` : styles.privacy}>このページのURLを知っている人は誰でも見られます。ほかの人に送らないでください。</p>
      </div>
    </main>
  )
}
