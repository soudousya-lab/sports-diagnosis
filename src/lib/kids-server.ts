// 子ども（かけっこ）版のサーバー専用の処理
// children / measurements / results は 016 からブラウザ用の鍵（ログインなし）では読めない・書けない。
// ログインなしの新規測定（/new）と結果ページ（/result/[id]）は、ここを通して service role で読み書きする。
import { NextResponse } from 'next/server'

export { getServiceClient, isUuid } from './basketball-server'

/** 文字列: 制御文字を消し、前後の空白を取り、1〜max 文字 */
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  return s.length >= 1 && s.length <= max ? s : null
}

/** 数値: 有限で min〜max の範囲 */
export function cleanNumber(v: unknown, min: number, max: number): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) return null
  return n
}

/** JSON の列（scores など）: オブジェクトか配列で、大きすぎないもの */
export function cleanJson(v: unknown, maxChars = 20000): unknown | null {
  if (v === null || typeof v !== 'object') return null
  try {
    return JSON.stringify(v).length <= maxChars ? v : null
  } catch {
    return null
  }
}

export const GRADE_RE = /^(k[3-6]|[1-6])$/

/** ログに個人情報や DB の詳細を出さないための短いエラー応答 */
export function kidsServerError(where: string, e: unknown, status = 500): NextResponse {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : 'unknown'
  console.error(`[kids] ${where} 失敗 code=${code}`)
  return NextResponse.json({ error: '処理できませんでした。もう一度お試しください' }, { status })
}
