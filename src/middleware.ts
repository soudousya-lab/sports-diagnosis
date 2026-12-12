import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// サブドメインからスラッグを抽出する関数
function extractSubdomain(host: string): string | null {
  // ローカル開発環境の場合（localhost:3000 など）
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return null
  }

  // ポート番号を除去
  const hostWithoutPort = host.split(':')[0]
  const parts = hostWithoutPort.split('.')

  // nobishiro.kids の場合（例: store-a.nobishiro.kids → ["store-a", "nobishiro", "kids"]）
  // vercel.app の場合（例: store-a.sports-diagnosis.vercel.app → ["store-a", "sports-diagnosis", "vercel", "app"]）

  // メインドメインのみの場合はサブドメインなし
  // nobishiro.kids (2パーツ) → サブドメインなし
  // xxx.nobishiro.kids (3パーツ) → xxx がサブドメイン
  // sports-diagnosis.vercel.app (3パーツ) → サブドメインなし（これがメインドメイン）
  // xxx.sports-diagnosis.vercel.app (4パーツ) → xxx がサブドメイン

  // Vercel のサブドメイン
  if (host.includes('vercel.app')) {
    // sports-diagnosis.vercel.app の場合は3パーツでサブドメインなし
    // xxx.sports-diagnosis.vercel.app の場合は4パーツ以上でサブドメインあり
    if (parts.length >= 4) {
      const subdomain = parts[0]
      if (!['admin', 'www', 'app', 'api'].includes(subdomain)) {
        return subdomain
      }
    }
    return null
  }

  // 独自ドメインの場合（nobishiro.kids など）
  // xxx.nobishiro.kids → 3パーツ → xxx がサブドメイン
  if (parts.length >= 3) {
    const subdomain = parts[0]
    if (!['admin', 'www', 'app', 'api'].includes(subdomain)) {
      return subdomain
    }
  }

  return null
}

// Cookieドメインを取得（サブドメイン間で共有するため）
function getCookieDomain(host: string): string | undefined {
  // localhost や IP アドレスの場合はドメイン指定しない
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return undefined
  }

  const hostWithoutPort = host.split(':')[0]
  const parts = hostWithoutPort.split('.')

  // Vercel の場合
  if (host.includes('vercel.app')) {
    // vercel.appドメインでは親ドメイン共有は制限される
    return undefined
  }

  // 独自ドメインの場合（例: test.nobishiro.kids → .nobishiro.kids）
  if (parts.length >= 2) {
    return '.' + parts.slice(-2).join('.')
  }

  return undefined
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  // サブドメインチェック
  const host = request.headers.get('host') || ''
  const subdomain = extractSubdomain(host)

  // サブドメインがある場合、店舗ページにリダイレクト
  // ただし、/result, /edit, /nbs-ctrl-8x7k2m, /master などの共通ページはリライトしない
  const pathname = request.nextUrl.pathname
  const excludedPaths = ['/store/', '/result/', '/edit/', '/nbs-ctrl-8x7k2m/', '/master/', '/api/']
  const shouldRewrite = subdomain && !excludedPaths.some(path => pathname.startsWith(path))

  if (shouldRewrite) {
    // /store/[slug] へリライト（URLは変更せず内部でルーティング）
    const url = request.nextUrl.clone()
    url.pathname = `/store/${subdomain}${pathname}`
    return NextResponse.rewrite(url)
  }

  const cookieDomain = getCookieDomain(host)

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            // Cookieドメインを設定してサブドメイン間で共有
            const cookieOptions = {
              ...options,
              ...(cookieDomain ? { domain: cookieDomain } : {})
            }
            request.cookies.set({ name, value, ...cookieOptions })
            response = NextResponse.next({
              request: {
                headers: request.headers,
              },
            })
            response.cookies.set({ name, value, ...cookieOptions })
          })
        },
      },
    }
  )

  const { data: { session } } = await supabase.auth.getSession()

  // Master管理画面へのアクセスをチェック（/nbs-ctrl-8x7k2m/）
  if (pathname.startsWith('/nbs-ctrl-8x7k2m')) {
    // ログインページは除外
    if (pathname === '/nbs-ctrl-8x7k2m/login') {
      // 既にログイン済みならダッシュボードへリダイレクト
      if (session) {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role')
          .eq('id', session.user.id)
          .single()

        if (profile) {
          const redirectUrl = getRoleBasedRedirect(profile.role)
          return NextResponse.redirect(new URL(redirectUrl, request.url))
        }
      }
      return response
    }

    // 未ログインの場合はログインページへリダイレクト
    if (!session) {
      return NextResponse.redirect(new URL('/nbs-ctrl-8x7k2m/login', request.url))
    }

    // ユーザープロファイルを取得
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role, partner_id, store_id')
      .eq('id', session.user.id)
      .single()

    if (!profile) {
      // プロファイルがない場合はログアウトしてログインページへ
      await supabase.auth.signOut()
      return NextResponse.redirect(new URL('/nbs-ctrl-8x7k2m/login', request.url))
    }

    // masterロール以外はアクセス不可
    if (profile.role !== 'master') {
      return NextResponse.redirect(new URL(getRoleBasedRedirect(profile.role), request.url))
    }
  }

  // バレーボール版（/athlete-volley）はmasterだけが使える
  // データの読み書きをmasterに限ったので、画面もmaster以外は入れないようにする
  if (pathname.startsWith('/athlete-volley')) {
    if (!session) {
      return NextResponse.redirect(new URL('/nbs-ctrl-8x7k2m/login', request.url))
    }
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('id', session.user.id)
      .single()
    if (!profile || profile.role !== 'master') {
      return NextResponse.redirect(new URL('/nbs-ctrl-8x7k2m/login', request.url))
    }
  }

  // Partner管理画面へのアクセスをチェック（/master/partner）
  if (pathname.startsWith('/master/partner')) {
    // ログインページは除外
    if (pathname === '/master/partner/login') {
      if (session) {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role')
          .eq('id', session.user.id)
          .single()

        if (profile) {
          return NextResponse.redirect(new URL(getRoleBasedRedirect(profile.role), request.url))
        }
      }
      return response
    }

    // 未ログインの場合はログインページへリダイレクト
    if (!session) {
      return NextResponse.redirect(new URL('/master/partner/login', request.url))
    }

    // ユーザープロファイルを取得
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role, partner_id, store_id')
      .eq('id', session.user.id)
      .single()

    if (!profile) {
      await supabase.auth.signOut()
      return NextResponse.redirect(new URL('/master/partner/login', request.url))
    }

    if (profile.role !== 'master' && profile.role !== 'partner') {
      return NextResponse.redirect(new URL(getRoleBasedRedirect(profile.role), request.url))
    }
  }

  return response
}

function getRoleBasedRedirect(role: string): string {
  switch (role) {
    case 'master':
      return '/nbs-ctrl-8x7k2m/master'
    case 'partner':
      return '/master/partner'
    default:
      return '/master/partner/login'
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
