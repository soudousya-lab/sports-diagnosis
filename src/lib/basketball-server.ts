// バスケ版のサーバー専用の処理（権限の確認・service role のクライアント・結果URLの鍵）
// basketball_* テーブルは RLS でポリシーなし。ここを通らないと読めないし書けない
import { randomBytes } from 'crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createServerComponentClient } from './supabase-server'

let admin: SupabaseClient | null = null

export function getServiceClient(): SupabaseClient {
  if (!admin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error('Supabase の環境変数がありません')
    admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  }
  return admin
}

export type StoreAccess = { ok: true; storeId: string; storeName: string; isTrial: boolean; userId: string } | { ok: false; response: NextResponse }

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/

function deny(status: number, error: string): StoreAccess {
  return { ok: false, response: NextResponse.json({ error }, { status }) }
}

/**
 * ログイン中のユーザーが、この slug の店舗（チーム）を触ってよいかをサーバーで確かめる。
 * - getUser() でトークンを Supabase に問い合わせて確かめる（getSession はクッキーを信じるだけなので使わない）
 * - 役割は user_profiles から読む（クライアントの申告は使わない）
 *   master: すべて / partner: 自分の partner_id の店舗 / store: 自分の store_id の店舗だけ
 * - 店舗が無いときも、権限が無いときと同じ 403 を返す（他チームの slug があるかを探らせない）
 */
export async function requireStoreAccess(slug: string): Promise<StoreAccess> {
  if (!SLUG_RE.test(slug)) return deny(403, 'このチームを開く権限がありません')

  const supabase = await createServerComponentClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return deny(401, 'ログインしてください')

  const db = getServiceClient()
  const [{ data: profile }, { data: store }] = await Promise.all([
    db.from('user_profiles').select('role, partner_id, store_id').eq('id', user.id).maybeSingle(),
    db.from('stores').select('id, name, partner_id, is_trial').eq('slug', slug).maybeSingle(),
  ])
  if (!profile || !store) return deny(403, 'このチームを開く権限がありません')

  const allowed =
    profile.role === 'master' ||
    (profile.role === 'store' && profile.store_id === store.id) ||
    (profile.role === 'partner' && !!profile.partner_id && profile.partner_id === store.partner_id)
  if (!allowed) return deny(403, 'このチームを開く権限がありません')

  return { ok: true, storeId: store.id, storeName: store.name, isTrial: store.is_trial === true, userId: user.id }
}

/** 保護者向け結果URLの鍵。32バイトの乱数（base64url で43文字）。当てずっぽうでは見つからない */
export function newResultToken(): string {
  return randomBytes(32).toString('base64url')
}

export const RESULT_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v)
}

/** YYYY-MM-DD の実在する日で、2026-01-01 から明日（日本時間）まで */
export function isMeasuredOn(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false
  const tomorrowJst = new Date(Date.now() + (9 + 24) * 60 * 60 * 1000).toISOString().slice(0, 10)
  return v >= '2026-01-01' && v <= tomorrowJst
}

/** 名前: 前後の空白を取り、制御文字を消して、1〜40文字 */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  return s.length >= 1 && s.length <= 40 ? s : null
}

/** ログに個人情報や DB の詳細を出さないための短いエラー応答 */
export function serverError(where: string, e: unknown): NextResponse {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : 'unknown'
  console.error(`[basketball] ${where} 失敗 code=${code}`)
  return NextResponse.json({ error: '保存できませんでした。もう一度お試しください' }, { status: 500 })
}
