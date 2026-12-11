import posthog from 'posthog-js'

// バスケ版の保護者向け結果（/result/bb/<鍵>）は、URLそのものが閲覧の鍵で、画面に子どものフルネームが出る。
// 計測サービスに URL・画面の文字・録画が渡らないよう、このページでは PostHog を動かさない（2026-12-11）
const PRIVATE_PATH = /^\/result\/bb\//

function isPrivateUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false
  try {
    return PRIVATE_PATH.test(new URL(url, 'https://nobishiro.kids').pathname)
  } catch {
    return false
  }
}

if (typeof window === 'undefined' || !PRIVATE_PATH.test(window.location.pathname)) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
    api_host: '/ingest',
    ui_host: 'https://us.posthog.com',
    defaults: '2026-01-30',
    capture_exceptions: true,
    debug: process.env.NODE_ENV === 'development',
    // 別のページから画面の中で移ってきた場合も、結果ページの出来事は送らない
    before_send: event => {
      if (!event) return null
      const p = event.properties ?? {}
      if (isPrivateUrl(p.$current_url) || isPrivateUrl(p.$pathname) || isPrivateUrl(p.$referrer)) return null
      return event
    },
  })
}
