'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useAuth } from '@/lib/auth-context'
import { createClientComponentClient, StoreStatistics, GradeGenderDistribution, WeaknessStatistic, Partner, Store } from '@/lib/supabase'
import {
  FaUsers, FaClipboardList, FaStore, FaHandshake, FaChartBar,
  FaSignOutAlt, FaSpinner, FaDownload, FaChartLine, FaChild,
  FaExclamationTriangle, FaCrown, FaTrophy, FaArrowUp, FaTimes, FaSave, FaEdit,
  FaUserPlus, FaUserCog, FaTrash, FaPlus, FaExternalLinkAlt
} from 'react-icons/fa'

type StoreTrack = 'kids' | 'basketball'

// 分析ダッシュボードは動的インポート（Rechartsがクライアントサイドのみ対応のため）
const AnalyticsDashboard = dynamic(
  () => import('@/components/analytics/AnalyticsDashboard'),
  { ssr: false, loading: () => <div className="flex justify-center py-20"><FaSpinner className="animate-spin text-purple-600 text-3xl" /></div> }
)

type DashboardStats = {
  totalStores: number
  totalPartners: number
  totalChildren: number
  totalMeasurements: number
  recentMeasurements: number
  storeStats: StoreStatistics[]
  gradeDistribution: GradeGenderDistribution[]
  weaknessStats: WeaknessStatistic[]
  partners: Partner[]
  stores: Store[]
}

type UserProfile = {
  id: string
  email: string
  name: string | null
  role: 'master' | 'partner' | 'store'
  partner_id: string | null
  store_id: string | null
  created_at: string
  partners?: { name: string } | null
  stores?: { name: string } | null
}

export default function MasterDashboard() {
  const { profile, signOut, loading: authLoading } = useAuth()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [dataLoading, setDataLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'stores' | 'partners' | 'users' | 'analysis'>('overview')
  const [editingStore, setEditingStore] = useState<Store | null>(null)
  const [editForm, setEditForm] = useState({ name: '', slug: '', address: '', phone: '', hours: '', track: 'kids' as StoreTrack, is_trial: false })
  const [saving, setSaving] = useState(false)

  // ユーザー管理用state
  const [users, setUsers] = useState<UserProfile[]>([])
  const [showUserModal, setShowUserModal] = useState(false)
  const [showPartnerModal, setShowPartnerModal] = useState(false)
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null)
  const [userForm, setUserForm] = useState({
    email: '',
    password: '',
    name: '',
    role: 'store' as 'master' | 'partner' | 'store',
    partner_id: '',
    store_id: ''
  })
  const [editUserForm, setEditUserForm] = useState({
    id: '',
    name: '',
    email: '',
    password: '',
    role: 'store' as 'master' | 'partner' | 'store',
    partner_id: '',
    store_id: ''
  })
  const [partnerForm, setPartnerForm] = useState({ name: '', email: '', phone: '' })
  const [showStoreModal, setShowStoreModal] = useState(false)
  const [storeForm, setStoreForm] = useState({ name: '', slug: '', partner_id: '', address: '', phone: '', hours: '', track: 'kids' as StoreTrack })

  // パートナーユーザー管理用state
  const [partnerUsers, setPartnerUsers] = useState<UserProfile[]>([])
  const [showPartnerUserModal, setShowPartnerUserModal] = useState(false)
  const [editingPartnerUser, setEditingPartnerUser] = useState<UserProfile | null>(null)
  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null)
  const [partnerUserForm, setPartnerUserForm] = useState({
    email: '',
    password: '',
    name: '',
    partner_id: ''
  })
  const [editPartnerUserForm, setEditPartnerUserForm] = useState({
    id: '',
    email: '',
    password: '',
    name: ''
  })

  const supabase = createClientComponentClient()

  // 認証完了後にデータ取得
  useEffect(() => {
    if (!authLoading) {
      fetchDashboardData()
    }
  }, [authLoading])

  const fetchDashboardData = async () => {
    setDataLoading(true)

    try {
      // タイムアウト付きでデータ取得
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('データ取得がタイムアウトしました')), 15000)
      )

      const fetchPromise = async () => {
        // 基本データを並列で取得
        const [
          storesRes,
          storesDataRes,
          partnersRes,
          childrenRes,
          measurementsRes,
          recentRes
        ] = await Promise.all([
          supabase.from('stores').select('id', { count: 'exact', head: true }),
          supabase.from('stores').select('*'),
          supabase.from('partners').select('*'),
          supabase.from('children').select('id', { count: 'exact', head: true }),
          supabase.from('measurements').select('id', { count: 'exact', head: true }),
          supabase.from('measurements').select('id', { count: 'exact', head: true })
            .gte('measured_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
        ])

        // エラーチェック
        if (storesRes.error) console.error('stores error:', storesRes.error)
        if (storesDataRes.error) console.error('storesData error:', storesDataRes.error)
        if (partnersRes.error) console.error('partners error:', partnersRes.error)
        if (childrenRes.error) console.error('children error:', childrenRes.error)
        if (measurementsRes.error) console.error('measurements error:', measurementsRes.error)

        // ビューからのデータ取得（存在しない場合はエラーを無視）
        const storeStatsRes = await supabase.from('store_statistics').select('*')
        const gradeDistRes = await supabase.from('grade_gender_distribution').select('*')
        const weaknessRes = await supabase.from('weakness_statistics').select('*')

        // ビューのエラーは無視（存在しない可能性があるため）
        if (storeStatsRes.error) console.log('store_statistics not available:', storeStatsRes.error.message)
        if (gradeDistRes.error) console.log('grade_gender_distribution not available:', gradeDistRes.error.message)
        if (weaknessRes.error) console.log('weakness_statistics not available:', weaknessRes.error.message)

        return {
          totalStores: storesRes.count || 0,
          totalPartners: partnersRes.data?.length || 0,
          totalChildren: childrenRes.count || 0,
          totalMeasurements: measurementsRes.count || 0,
          recentMeasurements: recentRes.count || 0,
          storeStats: storeStatsRes.data || [],
          gradeDistribution: gradeDistRes.data || [],
          weaknessStats: weaknessRes.data || [],
          partners: partnersRes.data || [],
          stores: storesDataRes.data || []
        }
      }

      const result = await Promise.race([fetchPromise(), timeoutPromise]) as DashboardStats
      setStats(result)
    } catch (err) {
      console.error('Dashboard data fetch error:', err)
    } finally {
      setDataLoading(false)
    }
  }

  const fetchUsers = async () => {
    const res = await fetch('/api/admin/users')
    const data = await res.json()
    if (data.users) {
      setUsers(data.users)
    }
  }

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers()
    }
  }, [activeTab])

  const handleCreateUser = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userForm)
      })
      const data = await res.json()
      if (data.error) {
        alert('ユーザー作成に失敗しました: ' + data.error)
      } else {
        setShowUserModal(false)
        setUserForm({ email: '', password: '', name: '', role: 'store', partner_id: '', store_id: '' })
        fetchUsers()
        fetchDashboardData()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('このユーザーを削除しますか？')) return
    try {
      const res = await fetch(`/api/admin/users?id=${userId}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.error) {
        alert('削除に失敗しました: ' + data.error)
      } else {
        fetchUsers()
      }
    } catch {
      alert('エラーが発生しました')
    }
  }

  const handleEditUser = (user: UserProfile) => {
    setEditingUser(user)
    setEditUserForm({
      id: user.id,
      name: user.name || '',
      email: user.email,
      password: '',
      role: user.role,
      partner_id: user.partner_id || '',
      store_id: user.store_id || ''
    })
  }

  const handleUpdateUser = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editUserForm)
      })
      const data = await res.json()
      if (data.error) {
        alert('更新に失敗しました: ' + data.error)
      } else {
        setEditingUser(null)
        fetchUsers()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  const handleCreatePartner = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partnerForm)
      })
      const data = await res.json()
      if (data.error) {
        alert('パートナー作成に失敗しました: ' + data.error)
      } else {
        setShowPartnerModal(false)
        setPartnerForm({ name: '', email: '', phone: '' })
        fetchDashboardData()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  // パートナーユーザー関連の関数
  const fetchPartnerUsers = async () => {
    const res = await fetch('/api/admin/users')
    const data = await res.json()
    if (data.users) {
      // partnerロールのユーザーのみをフィルタ
      setPartnerUsers(data.users.filter((u: UserProfile) => u.role === 'partner'))
    }
  }

  useEffect(() => {
    if (activeTab === 'partners') {
      fetchPartnerUsers()
    }
  }, [activeTab])

  const handleCreatePartnerUser = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: partnerUserForm.email,
          password: partnerUserForm.password,
          name: partnerUserForm.name,
          role: 'partner',
          partner_id: partnerUserForm.partner_id
        })
      })
      const data = await res.json()
      if (data.error) {
        alert('ログインアカウント作成に失敗しました: ' + data.error)
      } else {
        setShowPartnerUserModal(false)
        setPartnerUserForm({ email: '', password: '', name: '', partner_id: '' })
        fetchPartnerUsers()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  const handleEditPartnerUser = (user: UserProfile) => {
    setEditingPartnerUser(user)
    setEditPartnerUserForm({
      id: user.id,
      email: user.email,
      password: '',
      name: user.name || ''
    })
  }

  const handleUpdatePartnerUser = async () => {
    setSaving(true)
    try {
      const updateData: Record<string, unknown> = {
        id: editPartnerUserForm.id,
        name: editPartnerUserForm.name,
        role: 'partner',
        partner_id: editingPartnerUser?.partner_id
      }
      // メールアドレスが変更されている場合
      if (editPartnerUserForm.email !== editingPartnerUser?.email) {
        updateData.email = editPartnerUserForm.email
      }
      // パスワードが入力されている場合
      if (editPartnerUserForm.password) {
        updateData.password = editPartnerUserForm.password
      }

      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData)
      })
      const data = await res.json()
      if (data.error) {
        alert('更新に失敗しました: ' + data.error)
      } else {
        setEditingPartnerUser(null)
        fetchPartnerUsers()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  const handleDeletePartnerUser = async (userId: string) => {
    if (!confirm('このログインアカウントを削除しますか？')) return
    try {
      const res = await fetch(`/api/admin/users?id=${userId}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.error) {
        alert('削除に失敗しました: ' + data.error)
      } else {
        fetchPartnerUsers()
      }
    } catch {
      alert('エラーが発生しました')
    }
  }

  // パートナーに紐づくユーザーを取得
  const getPartnerUsersByPartnerId = (partnerId: string) => {
    return partnerUsers.filter(u => u.partner_id === partnerId)
  }

  const handleCreateStore = async () => {
    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('stores')
        .insert({
          name: storeForm.name,
          slug: storeForm.slug,
          partner_id: storeForm.partner_id || null,
          address: storeForm.address || null,
          phone: storeForm.phone || null,
          hours: storeForm.hours || null,
          track: storeForm.track
        })
        .select()
        .single()

      if (error) {
        alert('店舗作成に失敗しました: ' + error.message)
      } else {
        setShowStoreModal(false)
        setStoreForm({ name: '', slug: '', partner_id: '', address: '', phone: '', hours: '', track: 'kids' })
        fetchDashboardData()
      }
    } catch {
      alert('エラーが発生しました')
    }
    setSaving(false)
  }

  // 体験（チーム登録の前に、その場で測ってPDFを渡す）。バスケ版の場所を1つ作って、そのまま入力の画面へ
  // ログインは作らない＝開けるのはマスターだけ。チーム化は「編集」で名前・URLを決めて体験を外し、「ユーザー」でログインを作る
  const handleStartTrial = async () => {
    const jst = new Date(Date.now() + 9 * 60 * 60 * 1000)
    const md = `${jst.getUTCMonth() + 1}/${jst.getUTCDate()}`
    const ymd = jst.toISOString().slice(0, 10).replace(/-/g, '')
    const input = window.prompt('体験の呼び名（チーム名が分かれば。あとで変えられます）', `体験 ${md}`)
    if (input === null) return
    const name = input.trim().slice(0, 60) || `体験 ${md}`
    setSaving(true)
    try {
      for (let i = 0; i < 3; i++) {
        const rand = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => (b % 36).toString(36)).join('')
        const slug = `trial-${ymd}-${rand}`
        const { error } = await supabase.from('stores').insert({ name, slug, track: 'basketball', is_trial: true })
        if (!error) {
          window.location.assign(`/store/${slug}/basketball`)
          return
        }
        if (error.code !== '23505') {
          alert('体験を始められませんでした: ' + error.message)
          return
        }
      }
      alert('体験を始められませんでした。もう一度押してください')
    } finally {
      setSaving(false)
    }
  }

  // 体験だけ消せる（チームは消さない）。選手と記録も一緒に消える
  const handleDeleteTrial = async (store: Store) => {
    if (store.is_trial !== true) return
    let count: number | null = null
    try {
      const res = await fetch(`/api/basketball/${encodeURIComponent(store.slug)}/players`, { cache: 'no-store' })
      const body = await res.json()
      if (res.ok && Array.isArray(body.players)) count = body.players.length
    } catch {
      // 人数が取れなくても消す確認は出す
    }
    const who = count === null ? '選手' : `選手${count}人`
    if (!confirm(`体験「${store.name}」を消します。${who}の名前と測定の記録も全部消え、配った結果のURLも開けなくなります。元に戻せません。よいですか？`)) return
    const { data, error } = await supabase.from('stores').delete().eq('id', store.id).eq('is_trial', true).select('id')
    if (error || !data || data.length === 0) {
      alert('消せませんでした' + (error ? ': ' + error.message : '（体験ではないか、もう消えています）'))
      return
    }
    await fetchDashboardData()
  }

  const handleEditStore = (store: Store) => {
    setEditingStore(store)
    setEditForm({
      name: store.name,
      slug: store.slug,
      address: store.address || '',
      phone: store.phone || '',
      hours: store.hours || '',
      track: store.track === 'basketball' ? 'basketball' : 'kids',
      is_trial: store.is_trial === true
    })
  }

  const handleSaveStore = async () => {
    if (!editingStore) return
    setSaving(true)

    try {
      const { error } = await supabase
        .from('stores')
        .update({
          name: editForm.name,
          slug: editForm.slug,
          address: editForm.address || null,
          phone: editForm.phone || null,
          hours: editForm.hours || null,
          track: editForm.track,
          is_trial: editForm.is_trial,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingStore.id)

      if (error) {
        alert('保存に失敗しました: ' + error.message)
      } else {
        setEditingStore(null)
        await fetchDashboardData() // データ再取得
      }
    } catch (err) {
      console.error('店舗保存エラー:', err)
      alert('予期しないエラーが発生しました')
    } finally {
      setSaving(false)
    }
  }

  const handleExportCSV = async () => {
    try {
      // 全データをCSVエクスポート
      const { data: children, error } = await supabase
        .from('children')
        .select(`
          *,
          stores(name),
          measurements(
            *,
            results(*)
          )
        `)

      if (error) {
        console.error('CSVエクスポートエラー:', error)
        alert('データの取得に失敗しました: ' + error.message)
        return
      }

      if (!children || children.length === 0) {
        alert('エクスポートするデータがありません')
        return
      }

      // CSV生成（全7項目対応）
      const headers = [
        '店舗名', '児童名', 'ふりがな', '学年', '性別', '身長', '体重',
        '測定日', '運動年齢', '年齢差', '運動タイプ', '弱点分野',
        '握力右', '握力左', '立ち幅跳び', '15mダッシュ',
        '連続立ち幅跳び', '30秒スクワット', '反復横跳び', 'ボール投げ'
      ]

      const rows = children.flatMap((child: Record<string, unknown>) => {
        const measurements = child.measurements as Record<string, unknown>[]
        if (!measurements || measurements.length === 0) {
          return [[
            (child.stores as { name: string })?.name || '',
            child.name,
            child.furigana || '',
            child.grade,
            child.gender === 'male' ? '男' : '女',
            child.height || '',
            child.weight || '',
            '', '', '', '', '', '', '', '', '', '', '', '', ''
          ]]
        }
        return measurements.map((m: Record<string, unknown>) => {
          const results = m.results as Record<string, unknown>[] | null
          const r = results?.[0]
          return [
            (child.stores as { name: string })?.name || '',
            child.name,
            child.furigana || '',
            child.grade,
            child.gender === 'male' ? '男' : '女',
            child.height || '',
            child.weight || '',
            m.measured_at || '',
            r?.motor_age || '',
            r?.motor_age_diff || '',
            r?.type_name || '',
            r?.weakness_class || '',
            m.grip_right || '',
            m.grip_left || '',
            m.jump || '',
            m.dash || '',
            m.doublejump || '',
            m.squat || '',
            m.sidestep || '',
            m.throw || ''
          ]
        })
      })

      // カンマを含む値をエスケープ
      const escapeCSV = (val: unknown) => {
        const str = String(val ?? '')
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`
        }
        return str
      }

      const csv = [headers, ...rows].map(row =>
        (row as unknown[]).map(escapeCSV).join(',')
      ).join('\n')

      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `診断データ_${new Date().toISOString().split('T')[0]}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('CSVエクスポート例外:', err)
      alert('CSVエクスポート中にエラーが発生しました')
    }
  }

  // 弱点分野の集計
  const getWeaknessRanking = () => {
    if (!stats?.weaknessStats) return []
    const totals: Record<string, number> = {}
    stats.weaknessStats.forEach(w => {
      totals[w.weakness_class] = (totals[w.weakness_class] || 0) + w.count
    })
    return Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
  }

  // 学年分布の集計
  const getGradeStats = () => {
    if (!stats?.gradeDistribution) return []
    const grades: Record<string, { male: number; female: number }> = {}
    stats.gradeDistribution.forEach(g => {
      if (!grades[g.grade]) grades[g.grade] = { male: 0, female: 0 }
      grades[g.grade][g.gender] += g.count
    })
    return Object.entries(grades).map(([grade, counts]) => ({
      grade,
      male: counts.male,
      female: counts.female,
      total: counts.male + counts.female
    }))
  }

  if (authLoading || dataLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <FaSpinner className="animate-spin text-blue-600 text-4xl" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* ヘッダー */}
      <header className="bg-gradient-to-r from-purple-800 to-purple-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-3 xs:px-4 py-3 xs:py-4 flex justify-between items-center">
          <div className="flex items-center gap-2 xs:gap-3">
            <FaCrown className="text-yellow-400 text-xl xs:text-2xl" />
            <div>
              <h1 className="text-base xs:text-xl font-bold">Master管理画面</h1>
              <p className="text-purple-200 text-[10px] xs:text-xs truncate max-w-[120px] xs:max-w-none">{profile?.email}</p>
            </div>
          </div>
          <button
            onClick={signOut}
            className="flex items-center gap-1 xs:gap-2 px-2 xs:px-4 py-1.5 xs:py-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors text-xs xs:text-sm"
          >
            <FaSignOutAlt />
            <span className="hidden xs:inline">ログアウト</span>
          </button>
        </div>
      </header>

      {/* タブナビゲーション */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-2 xs:px-4">
          <nav className="flex gap-0.5 xs:gap-1 overflow-x-auto scrollbar-hide">
            {[
              { id: 'overview', label: '概要', icon: FaChartBar },
              { id: 'stores', label: '店舗', icon: FaStore },
              { id: 'partners', label: 'パートナー', icon: FaHandshake },
              { id: 'users', label: 'ユーザー', icon: FaUserCog },
              { id: 'analysis', label: '分析', icon: FaChartLine },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-1 xs:gap-2 px-2 xs:px-4 py-2.5 xs:py-3 border-b-2 transition-colors whitespace-nowrap text-xs xs:text-sm ${
                  activeTab === tab.id
                    ? 'border-purple-600 text-purple-600 font-bold'
                    : 'border-transparent text-gray-600 hover:text-purple-600'
                }`}
              >
                <tab.icon className="text-sm xs:text-base" />
                <span className="hidden xs:inline">{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* メインコンテンツ */}
      <main className="max-w-7xl mx-auto px-3 xs:px-4 py-4 xs:py-6">
        {activeTab === 'overview' && (
          <div className="space-y-4 xs:space-y-6">
            {/* KPIカード */}
            <div className="grid grid-cols-2 xs:grid-cols-3 md:grid-cols-5 gap-2 xs:gap-4">
              <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm border-l-4 border-purple-500">
                <div className="flex items-center justify-between">
                  <FaStore className="text-purple-500 text-base xs:text-xl" />
                  <span className="text-[10px] xs:text-xs text-gray-500">店舗数</span>
                </div>
                <div className="text-xl xs:text-2xl font-bold text-gray-800 mt-1 xs:mt-2">{stats?.totalStores}</div>
              </div>
              <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm border-l-4 border-blue-500">
                <div className="flex items-center justify-between">
                  <FaHandshake className="text-blue-500 text-base xs:text-xl" />
                  <span className="text-[10px] xs:text-xs text-gray-500">パートナー</span>
                </div>
                <div className="text-xl xs:text-2xl font-bold text-gray-800 mt-1 xs:mt-2">{stats?.totalPartners}</div>
              </div>
              <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm border-l-4 border-green-500">
                <div className="flex items-center justify-between">
                  <FaChild className="text-green-500 text-base xs:text-xl" />
                  <span className="text-[10px] xs:text-xs text-gray-500">登録児童</span>
                </div>
                <div className="text-xl xs:text-2xl font-bold text-gray-800 mt-1 xs:mt-2">{stats?.totalChildren}</div>
              </div>
              <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm border-l-4 border-orange-500">
                <div className="flex items-center justify-between">
                  <FaClipboardList className="text-orange-500 text-base xs:text-xl" />
                  <span className="text-[10px] xs:text-xs text-gray-500">総測定数</span>
                </div>
                <div className="text-xl xs:text-2xl font-bold text-gray-800 mt-1 xs:mt-2">{stats?.totalMeasurements}</div>
              </div>
              <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm border-l-4 border-red-500 col-span-2 xs:col-span-1">
                <div className="flex items-center justify-between">
                  <FaArrowUp className="text-red-500 text-base xs:text-xl" />
                  <span className="text-[10px] xs:text-xs text-gray-500">直近30日</span>
                </div>
                <div className="text-xl xs:text-2xl font-bold text-gray-800 mt-1 xs:mt-2">{stats?.recentMeasurements}</div>
              </div>
            </div>

            {/* CSVエクスポート */}
            <div className="bg-white rounded-lg xs:rounded-xl p-3 xs:p-4 shadow-sm">
              <div className="flex flex-col xs:flex-row items-start xs:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-gray-800 text-sm xs:text-base">データエクスポート</h3>
                  <p className="text-xs xs:text-sm text-gray-500">全店舗の診断データをCSV形式でダウンロード</p>
                </div>
                <button
                  onClick={handleExportCSV}
                  className="flex items-center gap-2 px-3 xs:px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors text-xs xs:text-sm w-full xs:w-auto justify-center"
                >
                  <FaDownload />
                  CSVダウンロード
                </button>
              </div>
            </div>

            {/* 店舗別実績 */}
            <div className="bg-white rounded-lg xs:rounded-xl shadow-sm overflow-hidden">
              <div className="p-3 xs:p-4 border-b bg-gray-50">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm xs:text-base">
                  <FaTrophy className="text-yellow-500" />
                  店舗別実績ランキング
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs xs:text-sm">
                  <thead className="bg-gray-50 text-[10px] xs:text-xs text-gray-600">
                    <tr>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3">順位</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3">店舗名</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden sm:table-cell">パートナー</th>
                      <th className="text-right px-2 xs:px-4 py-2 xs:py-3">児童</th>
                      <th className="text-right px-2 xs:px-4 py-2 xs:py-3">測定</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden md:table-cell">最終測定日</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stats?.storeStats
                      .sort((a, b) => b.measurements_count - a.measurements_count)
                      .map((store, i) => (
                        <tr key={store.store_id} className="hover:bg-gray-50">
                          <td className="px-2 xs:px-4 py-2 xs:py-3">
                            {i < 3 ? (
                              <span className={`inline-flex items-center justify-center w-5 h-5 xs:w-6 xs:h-6 rounded-full text-white text-[10px] xs:text-xs font-bold ${
                                i === 0 ? 'bg-yellow-500' : i === 1 ? 'bg-gray-400' : 'bg-orange-400'
                              }`}>
                                {i + 1}
                              </span>
                            ) : (
                              <span className="text-gray-500">{i + 1}</span>
                            )}
                          </td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 font-medium">{store.store_name}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 hidden sm:table-cell">{store.partner_name || '-'}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-right">{store.children_count}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-right font-bold text-purple-600">{store.measurements_count}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 text-xs hidden md:table-cell">
                            {store.last_measurement_date || '-'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'stores' && (
          <>
            <div className="bg-white rounded-lg xs:rounded-xl shadow-sm overflow-hidden">
              <div className="p-3 xs:p-4 border-b bg-gray-50 flex flex-col xs:flex-row justify-between items-start xs:items-center gap-2">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm xs:text-base">
                  <FaStore />
                  店舗一覧
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleStartTrial}
                    disabled={saving}
                    className="flex items-center gap-1 px-3 xs:px-4 py-1.5 xs:py-2 bg-orange-600 text-white rounded-lg text-xs xs:text-sm hover:bg-orange-700 transition-colors disabled:opacity-50"
                  >
                    <FaPlus />
                    体験を始める（バスケ）
                  </button>
                  <button
                    onClick={() => setShowStoreModal(true)}
                    className="flex items-center gap-1 px-3 xs:px-4 py-1.5 xs:py-2 bg-purple-600 text-white rounded-lg text-xs xs:text-sm hover:bg-purple-700 transition-colors"
                  >
                    <FaPlus />
                    新規店舗追加
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs xs:text-sm">
                  <thead className="bg-gray-50 text-[10px] xs:text-xs text-gray-600">
                    <tr>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3">店舗名</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3">種類</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden sm:table-cell">スラッグ</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden md:table-cell">住所</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden lg:table-cell">電話番号</th>
                      <th className="text-right px-2 xs:px-4 py-2 xs:py-3">児童</th>
                      <th className="text-right px-2 xs:px-4 py-2 xs:py-3">測定</th>
                      <th className="text-center px-2 xs:px-4 py-2 xs:py-3">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stats?.stores.map(store => {
                      const storeStat = stats.storeStats.find(s => s.store_id === store.id)
                      return (
                        <tr key={store.id} className="hover:bg-gray-50">
                          <td className="px-2 xs:px-4 py-2 xs:py-3 font-medium">{store.name}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 whitespace-nowrap">
                            {store.track === 'basketball'
                              ? <span className="rounded bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">バスケ版</span>
                              : <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">キッズ版</span>}
                            {store.is_trial === true && (
                              <span className="ml-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                                体験・{Math.max(1, Math.floor((Date.now() - new Date(store.created_at).getTime()) / 86400000) + 1)}日目
                              </span>
                            )}
                          </td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 text-xs font-mono hidden sm:table-cell">{store.slug}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 text-xs hidden md:table-cell">{store.address || '-'}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 text-xs hidden lg:table-cell">{store.phone || '-'}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-right">{storeStat?.children_count || 0}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-right">{storeStat?.measurements_count || 0}</td>
                          <td className="px-2 xs:px-4 py-2 xs:py-3 text-center whitespace-nowrap">
                            {/* マスターはどの店舗（チーム）の画面にも入れる。バスケ版はバスケ版の画面を開く */}
                            <a
                              href={store.track === 'basketball' ? `/store/${store.slug}/basketball` : `/store/${store.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 mr-3 text-purple-700 hover:text-purple-900 text-xs xs:text-sm"
                            >
                              <FaExternalLinkAlt />
                              <span className="hidden xs:inline">開く</span>
                            </a>
                            <button
                              onClick={() => handleEditStore(store)}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 text-xs xs:text-sm"
                            >
                              <FaEdit />
                              <span className="hidden xs:inline">編集</span>
                            </button>
                            {store.is_trial === true && (
                              <button
                                onClick={() => handleDeleteTrial(store)}
                                className="ml-3 inline-flex items-center gap-1 text-red-600 hover:text-red-800 text-xs xs:text-sm"
                              >
                                <span>体験を消す</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 編集モーダル */}
            {editingStore && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 xs:p-4">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                  <div className="p-3 xs:p-4 border-b flex justify-between items-center sticky top-0 bg-white">
                    <h3 className="font-bold text-gray-800 text-sm xs:text-base">店舗情報を編集</h3>
                    <button
                      onClick={() => setEditingStore(null)}
                      className="text-gray-500 hover:text-gray-700 p-1"
                    >
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-3 xs:p-4 space-y-3 xs:space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">店舗名</label>
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">スラッグ（URL用）</label>
                      <input
                        type="text"
                        value={editForm.slug}
                        onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm"
                      />
                      <p className="text-xs text-gray-500 mt-1">例: example.com/{editForm.slug}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">種類</label>
                      <select
                        value={editForm.track}
                        onChange={(e) => setEditForm({ ...editForm, track: e.target.value as StoreTrack })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      >
                        <option value="kids">キッズ版</option>
                        <option value="basketball">バスケ版（ログインするとバスケ版の画面に入る）</option>
                      </select>
                    </div>
                    {(editingStore.is_trial === true || editForm.is_trial) && (
                      <div className="rounded-lg bg-amber-50 p-3">
                        <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
                          <input
                            type="checkbox"
                            checked={editForm.is_trial}
                            onChange={(e) => setEditForm({ ...editForm, is_trial: e.target.checked })}
                          />
                          体験（まだチームではない）
                        </label>
                        <p className="text-xs text-gray-600 mt-1">
                          チームにするとき: 店舗名とスラッグ（指導者に配るURL）を決めて、このチェックを外して保存 →「ユーザー」タブでこのチームのログインを作る。選手と記録はそのまま残ります。
                        </p>
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">住所</label>
                      <input
                        type="text"
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">電話番号</label>
                      <input
                        type="text"
                        value={editForm.phone}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">営業時間</label>
                      <input
                        type="text"
                        value={editForm.hours}
                        onChange={(e) => setEditForm({ ...editForm, hours: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                        placeholder="例: 10:00〜18:00"
                      />
                    </div>
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button
                      onClick={() => setEditingStore(null)}
                      className="px-4 py-2 text-gray-600 hover:text-gray-800"
                    >
                      キャンセル
                    </button>
                    <button
                      onClick={handleSaveStore}
                      disabled={saving}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaSave />}
                      保存
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 店舗追加モーダル */}
            {showStoreModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">新規店舗追加</h3>
                    <button
                      onClick={() => setShowStoreModal(false)}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">店舗名 *</label>
                      <input
                        type="text"
                        value={storeForm.name}
                        onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                        placeholder="例: 渋谷店"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">スラッグ（URL用）*</label>
                      <input
                        type="text"
                        value={storeForm.slug}
                        onChange={(e) => setStoreForm({ ...storeForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm"
                        placeholder="例: shibuya"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        店舗ページURL: {storeForm.slug || 'xxx'}.nobishiro.kids
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">種類</label>
                      <select
                        value={storeForm.track}
                        onChange={(e) => setStoreForm({ ...storeForm, track: e.target.value as StoreTrack })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      >
                        <option value="kids">キッズ版</option>
                        <option value="basketball">バスケ版（ログインするとバスケ版の画面に入る）</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">担当パートナー</label>
                      <select
                        value={storeForm.partner_id}
                        onChange={(e) => setStoreForm({ ...storeForm, partner_id: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      >
                        <option value="">なし</option>
                        {stats?.partners.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">住所</label>
                      <input
                        type="text"
                        value={storeForm.address}
                        onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">電話番号</label>
                      <input
                        type="text"
                        value={storeForm.phone}
                        onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">営業時間</label>
                      <input
                        type="text"
                        value={storeForm.hours}
                        onChange={(e) => setStoreForm({ ...storeForm, hours: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                        placeholder="例: 10:00〜18:00"
                      />
                    </div>
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button
                      onClick={() => setShowStoreModal(false)}
                      className="px-4 py-2 text-gray-600 hover:text-gray-800"
                    >
                      キャンセル
                    </button>
                    <button
                      onClick={handleCreateStore}
                      disabled={saving || !storeForm.name || !storeForm.slug}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaPlus />}
                      追加
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'partners' && (
          <>
            <div className="bg-white rounded-lg xs:rounded-xl shadow-sm overflow-hidden">
              <div className="p-3 xs:p-4 border-b bg-gray-50 flex flex-col xs:flex-row justify-between items-start xs:items-center gap-2">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm xs:text-base">
                  <FaHandshake />
                  パートナー一覧
                </h3>
                <button
                  onClick={() => setShowPartnerModal(true)}
                  className="flex items-center gap-1 px-3 xs:px-4 py-1.5 xs:py-2 bg-purple-600 text-white rounded-lg text-xs xs:text-sm hover:bg-purple-700 transition-colors"
                >
                  <FaPlus />
                  新規パートナー追加
                </button>
              </div>
              <div className="divide-y">
                {stats?.partners.map(partner => {
                  const storeCount = stats.storeStats.filter(s => s.partner_id === partner.id).length
                  const partnerUserList = getPartnerUsersByPartnerId(partner.id)
                  return (
                    <div key={partner.id} className="p-3 xs:p-4 hover:bg-gray-50">
                      <div className="flex flex-col xs:flex-row items-start justify-between gap-2 xs:gap-3 mb-3">
                        <div>
                          <h4 className="font-bold text-gray-900 text-sm xs:text-base">{partner.name}</h4>
                          <div className="text-xs xs:text-sm text-gray-500 mt-1">
                            {partner.email && <span className="mr-2 xs:mr-4 block xs:inline">{partner.email}</span>}
                            {partner.phone && <span>{partner.phone}</span>}
                          </div>
                          <div className="text-[10px] xs:text-xs text-gray-400 mt-1">担当店舗: {storeCount}件</div>
                        </div>
                        <button
                          onClick={() => {
                            setPartnerUserForm({ ...partnerUserForm, partner_id: partner.id })
                            setShowPartnerUserModal(true)
                          }}
                          className="flex items-center gap-1 px-2 xs:px-3 py-1 xs:py-1.5 bg-blue-600 text-white rounded text-[10px] xs:text-xs hover:bg-blue-700 transition-colors whitespace-nowrap"
                        >
                          <FaUserPlus />
                          <span className="hidden xs:inline">ログイン</span>アカウント追加
                        </button>
                      </div>

                      {/* ログインアカウント一覧 */}
                      {partnerUserList.length > 0 ? (
                        <div className="mt-3 bg-gray-50 rounded-lg p-3">
                          <h5 className="text-xs font-medium text-gray-600 mb-2 flex items-center gap-1">
                            <FaUserCog className="text-gray-400" />
                            ログインアカウント
                          </h5>
                          <div className="space-y-2">
                            {partnerUserList.map(user => (
                              <div key={user.id} className="flex items-center justify-between bg-white rounded px-3 py-2 text-sm">
                                <div>
                                  <span className="font-medium text-gray-800">{user.name || user.email}</span>
                                  {user.name && <span className="text-gray-400 ml-2 text-xs">{user.email}</span>}
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleEditPartnerUser(user)}
                                    className="text-blue-600 hover:text-blue-800 text-xs flex items-center gap-1"
                                    title="編集"
                                  >
                                    <FaEdit />
                                    編集
                                  </button>
                                  <button
                                    onClick={() => handleDeletePartnerUser(user.id)}
                                    className="text-red-600 hover:text-red-800 text-xs flex items-center gap-1"
                                    title="削除"
                                  >
                                    <FaTrash />
                                    削除
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 bg-gray-50 rounded-lg p-3 text-center">
                          <p className="text-xs text-gray-400">ログインアカウントが登録されていません</p>
                        </div>
                      )}
                    </div>
                  )
                })}
                {(!stats?.partners || stats.partners.length === 0) && (
                  <div className="px-4 py-8 text-center text-gray-500">
                    パートナーが登録されていません
                  </div>
                )}
              </div>
            </div>

            {/* パートナー追加モーダル */}
            {showPartnerModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">新規パートナー追加</h3>
                    <button onClick={() => setShowPartnerModal(false)} className="text-gray-500 hover:text-gray-700">
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">パートナー名 *</label>
                      <input
                        type="text"
                        value={partnerForm.name}
                        onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">メールアドレス</label>
                      <input
                        type="email"
                        value={partnerForm.email}
                        onChange={(e) => setPartnerForm({ ...partnerForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">電話番号</label>
                      <input
                        type="text"
                        value={partnerForm.phone}
                        onChange={(e) => setPartnerForm({ ...partnerForm, phone: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button onClick={() => setShowPartnerModal(false)} className="px-4 py-2 text-gray-600 hover:text-gray-800">
                      キャンセル
                    </button>
                    <button
                      onClick={handleCreatePartner}
                      disabled={saving || !partnerForm.name}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaPlus />}
                      追加
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* パートナーログインアカウント追加モーダル */}
            {showPartnerUserModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">ログインアカウント追加</h3>
                    <button onClick={() => {
                      setShowPartnerUserModal(false)
                      setPartnerUserForm({ email: '', password: '', name: '', partner_id: '' })
                    }} className="text-gray-500 hover:text-gray-700">
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <p className="text-sm text-blue-700">
                        パートナー: <span className="font-bold">{stats?.partners.find(p => p.id === partnerUserForm.partner_id)?.name}</span>
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">メールアドレス *</label>
                      <input
                        type="email"
                        value={partnerUserForm.email}
                        onChange={(e) => setPartnerUserForm({ ...partnerUserForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="partner@example.com"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">パスワード *</label>
                      <input
                        type="password"
                        value={partnerUserForm.password}
                        onChange={(e) => setPartnerUserForm({ ...partnerUserForm, password: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="6文字以上"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">表示名</label>
                      <input
                        type="text"
                        value={partnerUserForm.name}
                        onChange={(e) => setPartnerUserForm({ ...partnerUserForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="担当者名"
                      />
                    </div>
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button onClick={() => {
                      setShowPartnerUserModal(false)
                      setPartnerUserForm({ email: '', password: '', name: '', partner_id: '' })
                    }} className="px-4 py-2 text-gray-600 hover:text-gray-800">
                      キャンセル
                    </button>
                    <button
                      onClick={handleCreatePartnerUser}
                      disabled={saving || !partnerUserForm.email || !partnerUserForm.password}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaUserPlus />}
                      追加
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* パートナーログインアカウント編集モーダル */}
            {editingPartnerUser && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">ログインアカウント編集</h3>
                    <button onClick={() => setEditingPartnerUser(null)} className="text-gray-500 hover:text-gray-700">
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <p className="text-sm text-blue-700">
                        パートナー: <span className="font-bold">{editingPartnerUser.partners?.name}</span>
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">メールアドレス *</label>
                      <input
                        type="email"
                        value={editPartnerUserForm.email}
                        onChange={(e) => setEditPartnerUserForm({ ...editPartnerUserForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">新しいパスワード</label>
                      <input
                        type="password"
                        value={editPartnerUserForm.password}
                        onChange={(e) => setEditPartnerUserForm({ ...editPartnerUserForm, password: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="変更する場合のみ入力"
                      />
                      <p className="text-xs text-gray-500 mt-1">空欄の場合はパスワードは変更されません</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">表示名</label>
                      <input
                        type="text"
                        value={editPartnerUserForm.name}
                        onChange={(e) => setEditPartnerUserForm({ ...editPartnerUserForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button onClick={() => setEditingPartnerUser(null)} className="px-4 py-2 text-gray-600 hover:text-gray-800">
                      キャンセル
                    </button>
                    <button
                      onClick={handleUpdatePartnerUser}
                      disabled={saving || !editPartnerUserForm.email}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaSave />}
                      保存
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'users' && (
          <>
            <div className="bg-white rounded-lg xs:rounded-xl shadow-sm overflow-hidden">
              <div className="p-3 xs:p-4 border-b bg-gray-50 flex flex-col xs:flex-row justify-between items-start xs:items-center gap-2">
                <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm xs:text-base">
                  <FaUserCog />
                  ユーザー一覧
                </h3>
                <button
                  onClick={() => setShowUserModal(true)}
                  className="flex items-center gap-1 px-3 xs:px-4 py-1.5 xs:py-2 bg-purple-600 text-white rounded-lg text-xs xs:text-sm hover:bg-purple-700 transition-colors"
                >
                  <FaUserPlus />
                  新規ユーザー追加
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs xs:text-sm">
                  <thead className="bg-gray-50 text-[10px] xs:text-xs text-gray-600">
                    <tr>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3">名前</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden sm:table-cell">メール</th>
                      <th className="text-center px-2 xs:px-4 py-2 xs:py-3">ロール</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden md:table-cell">パートナー/店舗</th>
                      <th className="text-left px-2 xs:px-4 py-2 xs:py-3 hidden lg:table-cell">作成日</th>
                      <th className="text-center px-2 xs:px-4 py-2 xs:py-3">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {users.map(user => (
                      <tr key={user.id} className="hover:bg-gray-50">
                        <td className="px-2 xs:px-4 py-2 xs:py-3">
                          <div className="font-medium">{user.name || '-'}</div>
                          <div className="text-[10px] text-gray-400 sm:hidden truncate max-w-[100px]">{user.email}</div>
                        </td>
                        <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 hidden sm:table-cell">{user.email}</td>
                        <td className="px-2 xs:px-4 py-2 xs:py-3 text-center">
                          <span className={`px-1.5 xs:px-2 py-0.5 xs:py-1 rounded text-[10px] xs:text-xs font-medium ${
                            user.role === 'master' ? 'bg-purple-100 text-purple-700' :
                            user.role === 'partner' ? 'bg-blue-100 text-blue-700' :
                            'bg-green-100 text-green-700'
                          }`}>
                            {user.role}
                          </span>
                        </td>
                        <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 hidden md:table-cell">
                          {user.role === 'store' ? (
                            <div>
                              <div className="text-xs">{user.stores?.name || '-'}</div>
                              {user.partners?.name && (
                                <div className="text-[10px] text-gray-400">({user.partners.name})</div>
                              )}
                            </div>
                          ) : user.role === 'partner' ? (
                            user.partners?.name || '-'
                          ) : '-'}
                        </td>
                        <td className="px-2 xs:px-4 py-2 xs:py-3 text-gray-500 text-xs hidden lg:table-cell">
                          {new Date(user.created_at).toLocaleDateString('ja-JP')}
                        </td>
                        <td className="px-2 xs:px-4 py-2 xs:py-3 text-center">
                          {user.role !== 'master' && (
                            <div className="flex items-center justify-center gap-1 xs:gap-2">
                              <button
                                onClick={() => handleEditUser(user)}
                                className="text-blue-600 hover:text-blue-800 text-xs xs:text-sm p-1"
                                title="編集"
                              >
                                <FaEdit />
                              </button>
                              <button
                                onClick={() => handleDeleteUser(user.id)}
                                className="text-red-600 hover:text-red-800 text-xs xs:text-sm p-1"
                                title="削除"
                              >
                                <FaTrash />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-500 text-xs xs:text-sm">
                          ユーザーが登録されていません
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ユーザー編集モーダル */}
            {editingUser && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">ユーザー編集</h3>
                    <button onClick={() => setEditingUser(null)} className="text-gray-500 hover:text-gray-700">
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">メールアドレス</label>
                      <input
                        type="email"
                        value={editUserForm.email}
                        onChange={(e) => setEditUserForm({ ...editUserForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">新しいパスワード</label>
                      <input
                        type="password"
                        value={editUserForm.password}
                        onChange={(e) => setEditUserForm({ ...editUserForm, password: e.target.value })}
                        placeholder="変更する場合のみ入力"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                      <p className="text-xs text-gray-500 mt-1">8文字以上、大文字・小文字・数字を含む</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">名前</label>
                      <input
                        type="text"
                        value={editUserForm.name}
                        onChange={(e) => setEditUserForm({ ...editUserForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">ロール</label>
                      <select
                        value={editUserForm.role}
                        onChange={(e) => setEditUserForm({ ...editUserForm, role: e.target.value as 'partner' | 'store', partner_id: '', store_id: '' })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="store">店舗スタッフ</option>
                        <option value="partner">パートナー</option>
                      </select>
                    </div>
                    {editUserForm.role === 'partner' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">パートナー</label>
                        <select
                          value={editUserForm.partner_id}
                          onChange={(e) => setEditUserForm({ ...editUserForm, partner_id: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">選択してください</option>
                          {stats?.partners.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {editUserForm.role === 'store' && (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">パートナー（任意）</label>
                          <select
                            value={editUserForm.partner_id}
                            onChange={(e) => setEditUserForm({ ...editUserForm, partner_id: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                          >
                            <option value="">なし</option>
                            {stats?.partners.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">店舗</label>
                          <select
                            value={editUserForm.store_id}
                            onChange={(e) => setEditUserForm({ ...editUserForm, store_id: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                          >
                            <option value="">選択してください</option>
                            {stats?.stores.map(s => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button onClick={() => setEditingUser(null)} className="px-4 py-2 text-gray-600 hover:text-gray-800">
                      キャンセル
                    </button>
                    <button
                      onClick={handleUpdateUser}
                      disabled={saving}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaSave />}
                      保存
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ユーザー追加モーダル */}
            {showUserModal && (
              <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                  <div className="p-4 border-b flex justify-between items-center">
                    <h3 className="font-bold text-gray-800">新規ユーザー追加</h3>
                    <button onClick={() => setShowUserModal(false)} className="text-gray-500 hover:text-gray-700">
                      <FaTimes />
                    </button>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">メールアドレス *</label>
                      <input
                        type="email"
                        value={userForm.email}
                        onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">パスワード *</label>
                      <input
                        type="password"
                        value={userForm.password}
                        onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">名前</label>
                      <input
                        type="text"
                        value={userForm.name}
                        onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">ロール *</label>
                      <select
                        value={userForm.role}
                        onChange={(e) => setUserForm({ ...userForm, role: e.target.value as 'partner' | 'store', partner_id: '', store_id: '' })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="store">店舗スタッフ</option>
                        <option value="partner">パートナー</option>
                      </select>
                    </div>
                    {userForm.role === 'partner' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">パートナー *</label>
                        <select
                          value={userForm.partner_id}
                          onChange={(e) => setUserForm({ ...userForm, partner_id: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                        >
                          <option value="">選択してください</option>
                          {stats?.partners.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {userForm.role === 'store' && (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">パートナー（任意）</label>
                          <select
                            value={userForm.partner_id}
                            onChange={(e) => setUserForm({ ...userForm, partner_id: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                          >
                            <option value="">なし</option>
                            {stats?.partners.map(p => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">店舗 *</label>
                          <select
                            value={userForm.store_id}
                            onChange={(e) => setUserForm({ ...userForm, store_id: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                          >
                            <option value="">選択してください</option>
                            {stats?.stores.map(s => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="p-4 border-t bg-gray-50 flex justify-end gap-2">
                    <button onClick={() => setShowUserModal(false)} className="px-4 py-2 text-gray-600 hover:text-gray-800">
                      キャンセル
                    </button>
                    <button
                      onClick={handleCreateUser}
                      disabled={saving || !userForm.email || !userForm.password}
                      className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                    >
                      {saving ? <FaSpinner className="animate-spin" /> : <FaUserPlus />}
                      追加
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'analysis' && stats && (
          <AnalyticsDashboard stores={stats.stores} />
        )}
      </main>
    </div>
  )
}
