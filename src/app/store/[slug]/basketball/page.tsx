'use client'

// バスケ版の店舗（チーム）用画面: 選手の登録・項目ごとの入力・コーチ用一覧（印刷）
// この画面の表示はログインの確認（StoreAuthGuard）の後。ただし本当の守りは /api/basketball/* 側のサーバーの確認
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Hexagon from '@/components/basketball/Hexagon'
import { BasketballBrand } from '@/components/basketball/BasketballUI'
import styles from '@/components/basketball/BasketballUI.module.css'
import PrintReport from '@/components/basketball/PrintReport'
import { recommendedDrills } from '@/lib/basketball-training'
import ResultSheet from '@/components/basketball/ResultSheet'
import {
  ABILITIES, GRADES, INPUT_FIELDS, diagnoseBasketball, emptyInput, gradeLabel, isGradeKey, oneLineTrait,
  type BasketballInput, type GradeKey, type InputKey, type Sex,
} from '@/lib/basketball-diagnosis'

type Measurement = { measuredOn: string; values: BasketballInput }
type Player = { id: string; fullName: string; nameKana?: string | null; grade: string | null; sex: string; resultToken: string; measurements: Measurement[] }
type Tab = 'players' | 'input' | 'coach'

const HOW_TO: Partial<Record<InputKey, string>> = {
  dash15: '立ったままスタート。2回の良い方を入れる',
  broadJump: '2回の良い方。つま先の線から、一番近いかかとまで',
  verticalJump: '手は腰・腕を振らない。のびしろジャンプの「最高値」を入れる',
  singleLegLeft: '左足だけで立って跳ぶ。手は腰',
  singleLegRight: '右足だけで立って跳ぶ。手は腰',
  doubleJump: '両足で3回続けて前へ。3回目の着地のかかとまで',
  chestThrow: '2kgメディシンボール。脚を伸ばして座り、背中を壁につけたまま。2回の良い方',
  sideStep: '20秒。線をまたいだ回数',
  agilityLeft: '5ヤード（4.57m）。真ん中から左へ先に走る',
  agilityRight: '5ヤード（4.57m）。真ん中から右へ先に走る',
  pushKg: '壁と両手の間に体重計。構えて3秒押した最大値',
  weightKg: '当日その場で量る',
}

// 測定表の A → B → C → 本部の順。ほかのチームの項目は変えない。
const EVENT_KEYS: InputKey[] = ['dash15', 'sideStep', 'broadJump', 'doubleJump', 'verticalJump', 'singleLegLeft', 'singleLegRight', 'weightKg', 'pushKg']
const EVENT_FIELDS = EVENT_KEYS.map(key => INPUT_FIELDS.find(field => field.key === key)!)

function todayJst(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function valuesOn(p: Player, on: string): BasketballInput {
  return p.measurements.find(m => m.measuredOn === on)?.values ?? emptyInput()
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : '通信できませんでした')
  return body as T
}

export default function BasketballStorePage() {
  const { slug } = useParams<{ slug: string }>()
  const eventTeam = slug === 'bb-1220'
  const base = `/api/basketball/${encodeURIComponent(slug)}/players`

  const [teamName, setTeamName] = useState('')
  const [isTrial, setIsTrial] = useState(false)
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(eventTeam ? 'input' : 'players')
  const [on, setOn] = useState(todayJst())

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ team: { name: string; isTrial?: boolean }; players: Player[] }>(base)
      setTeamName(data.team.name)
      setIsTrial(data.team.isTrial === true)
      setPlayers(data.players)
      setLoadError(null)
    } catch (e) {
      setLoadError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [base])

  useEffect(() => {
    load()
  }, [load])

  const patchMeasurement = (playerId: string, m: Measurement) =>
    setPlayers(ps =>
      ps.map(p =>
        p.id !== playerId
          ? p
          : { ...p, measurements: [...p.measurements.filter(x => x.measuredOn !== m.measuredOn), m].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)) },
      ),
    )

  if (loading) return <div className={styles.surface}><p role="status" className={styles.empty}>読み込み中…</p></div>
  if (loadError) {
    return (
      <div className={`${styles.surface} p-8 text-center`}>
        <p className="text-red-600">{loadError}</p>
        <button className={`${styles.primary} mt-4`} onClick={load}>もう一度読む</button>
      </div>
    )
  }

  return (
    <main className={styles.surface}>
      <div className={styles.workspace}>
        <header className="print:hidden">
          <div className={styles.masthead}>
            <BasketballBrand />
            <h1 className={styles.teamTitle}>{teamName}</h1>
          </div>
          {isTrial && (
            <p className={styles.trial}>
              体験です（まだチームではありません）。この画面を開けるのはマスターだけ。チームにするときは、マスター画面の店舗の「編集」で名前とURLを決めて「体験」を外し、「ユーザー」でログインを作ります。選手と記録はそのまま残ります。
            </p>
          )}
          <div className={styles.toolbar}>
            <nav className={styles.tabs} aria-label="チームの画面">
              {([
                ['players', `選手（${players.length}人）`],
                ['input', '入力'],
                ['coach', 'コーチ用一覧'],
              ] as [Tab, string][]).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  aria-pressed={tab === k}
                  className={styles.tab}
                >
                  {label}
                </button>
              ))}
            </nav>
            <label className={styles.dateLabel}>
              測定日
              <input type="date" value={on} onChange={e => e.target.value && setOn(e.target.value)} className={styles.field} />
            </label>
          </div>
        </header>

        {tab === 'players' && <PlayersTab pendingAllowed={eventTeam} base={base} players={players} setPlayers={setPlayers} />}
        {tab === 'input' && <InputTab eventTeam={eventTeam} base={base} players={players} on={on} onSaved={patchMeasurement} />}
        {tab === 'coach' && <CoachTab eventTeam={eventTeam} teamName={teamName} players={players} on={on} />}
      </div>
    </main>
  )
}

// ---------------------------------------------------------------------------
// 選手
// ---------------------------------------------------------------------------

function PlayersTab({ pendingAllowed, base, players, setPlayers }: { pendingAllowed: boolean; base: string; players: Player[]; setPlayers: React.Dispatch<React.SetStateAction<Player[]>> }) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState<GradeKey | ''>('')
  const [sex, setSex] = useState<Sex | ''>('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const add = async () => {
    if (busy) return
    if (!name.trim() || (!grade && !pendingAllowed) || !sex) {
      setMsg(pendingAllowed ? '名前・性別を入れてください' : '名前・学年・性別を入れてください')
      return
    }
    setBusy(true)
    try {
      const { player } = await api<{ player: Player }>(base, { method: 'POST', body: JSON.stringify({ fullName: name, grade, sex }) })
      setPlayers(ps => [...ps, player])
      setName('')
      setMsg(`${player.fullName} さんを追加しました`)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const resultUrl = (p: Player) => `${window.location.origin}/result/bb/${p.resultToken}`

  const copy = async (p: Player) => {
    try {
      await navigator.clipboard.writeText(resultUrl(p))
      setMsg(`${p.fullName} さんの結果のURLをコピーしました`)
    } catch {
      setMsg('コピーできませんでした')
    }
  }

  const reissue = async (p: Player) => {
    if (!confirm(`${p.fullName} さんの結果のURLを作り直します。前のURLは開けなくなります。よいですか？`)) return
    try {
      const { player } = await api<{ player: Player }>(`${base}/${p.id}`, { method: 'PATCH', body: JSON.stringify({ reissueToken: true }) })
      setPlayers(ps => ps.map(x => (x.id === p.id ? { ...x, resultToken: player.resultToken } : x)))
      setMsg('URLを作り直しました')
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  const remove = async (p: Player) => {
    if (!confirm(`${p.fullName} さんを消します。測定の記録も全部消え、元に戻せません。よいですか？`)) return
    try {
      await api(`${base}/${p.id}`, { method: 'DELETE' })
      setPlayers(ps => ps.filter(x => x.id !== p.id))
      setMsg(`${p.fullName} さんを消しました`)
    } catch (e) {
      setMsg((e as Error).message)
    }
  }

  return (
    <section className={`${styles.panel} print:hidden`}>
      <div className={styles.card}>
        <h2 className={styles.cardTitle}>選手を追加</h2>
        <div className={styles.registration}>
          <label className={`${styles.inputLabel} ${styles.nameField}`}>
            <span>名前 <small>（保護者向けの結果に出ます）</small></span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && add()}
              placeholder="フルネーム（保護者向けの結果に出ます）"
              maxLength={40}
              className={styles.field}
            />
          </label>
          <label className={styles.inputLabel}>学年
            <select value={grade} onChange={e => setGrade(e.target.value as GradeKey)} className={styles.field}>
              <option value="">{pendingAllowed ? '後で入力' : '学年'}</option>
              {GRADES.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
          </label>
          <label className={styles.inputLabel}>性別
            <select value={sex} onChange={e => setSex(e.target.value as Sex)} className={styles.field}>
              <option value="">性別</option>
              <option value="male">男子</option>
              <option value="female">女子</option>
            </select>
          </label>
          <button onClick={add} disabled={busy} className={styles.primary}>追加</button>
        </div>
        {msg && <p role="status" className={styles.status}>{msg}</p>}
      </div>

      <div className={styles.roster}>
        {players.length === 0 && <p className={styles.empty}>まだ選手がいません。</p>}
        {players.map(p =>
          editing === p.id ? (
            <EditRow key={p.id} base={base} player={p} onDone={updated => {
              if (updated) setPlayers(ps => ps.map(x => (x.id === p.id ? { ...x, ...updated } : x)))
              setEditing(null)
            }} />
          ) : (
            <div key={p.id} className={styles.playerRow}>
              <span className={styles.playerName}>{p.fullName}</span>
              <span className={styles.playerGrade}>
                {isGradeKey(p.grade) ? gradeLabel(p.grade) : '学年未入力'}・{p.sex === 'male' ? '男子' : '女子'}
              </span>
              <div className={styles.playerActions}>
                {isGradeKey(p.grade) && <>
                  <a href={`/result/bb/${p.resultToken}`} target="_blank" rel="noreferrer noopener" className={styles.secondary}>結果を開く</a>
                  <button onClick={() => copy(p)} className={styles.secondary}>URLをコピー</button>
                </>}
                <button onClick={() => setEditing(p.id)} className={styles.secondary}>{isGradeKey(p.grade) ? '直す' : '学年を入力'}</button>
                {isGradeKey(p.grade) && <button onClick={() => reissue(p)} className={styles.secondary}>URLを作り直す</button>}
                <button onClick={() => remove(p)} className={styles.danger}>消す</button>
              </div>
            </div>
          ),
        )}
      </div>
    </section>
  )
}

function EditRow({ base, player, onDone }: { base: string; player: Player; onDone: (p: Partial<Player> | null) => void }) {
  const [name, setName] = useState(player.fullName)
  const [grade, setGrade] = useState(player.grade ?? '')
  const [sex, setSex] = useState(player.sex)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    try {
      const { player: p } = await api<{ player: Player }>(`${base}/${player.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fullName: name, grade: grade || undefined, sex }),
      })
      onDone({ fullName: p.fullName, grade: p.grade, sex: p.sex })
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <div className={styles.editRow}>
      <input value={name} onChange={e => setName(e.target.value)} maxLength={40} aria-label="名前" className={styles.field} />
      <select value={grade} onChange={e => setGrade(e.target.value)} aria-label="学年" className={styles.field}>
        {!player.grade && <option value="">後で入力</option>}
        {GRADES.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
      </select>
      <select value={sex} onChange={e => setSex(e.target.value)} aria-label="性別" className={styles.field}>
        <option value="male">男子</option>
        <option value="female">女子</option>
      </select>
      <button onClick={save} className={styles.primary}>保存</button>
      <button onClick={() => onDone(null)} className={styles.secondary}>やめる</button>
      {err && <p className="w-full text-sm text-red-600">{err}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 入力（項目を1つ選んで、全員分を続けて入れる。測る場所ごとに別の端末で入れてもよい）
// ---------------------------------------------------------------------------

type CellState = { text: string; status: 'idle' | 'saving' | 'saved' | 'error'; message?: string }

function InputTab({ eventTeam, base, players, on, onSaved }: { eventTeam: boolean; base: string; players: Player[]; on: string; onSaved: (id: string, m: Measurement) => void }) {
  const [item, setItem] = useState<InputKey>('dash15')
  const fields = eventTeam ? EVENT_FIELDS : INPUT_FIELDS
  const field = fields.find(f => f.key === item)!
  const [cells, setCells] = useState<Record<string, CellState>>({})
  const refs = useRef<Record<string, HTMLInputElement | null>>({})

  // 項目か日付を変えたら、保存済みの値で入れ直す
  useEffect(() => {
    const next: Record<string, CellState> = {}
    for (const p of players) {
      const v = valuesOn(p, on)[item]
      next[p.id] = { text: v === null ? '' : String(v), status: 'idle' }
    }
    setCells(next)
    // players は保存のたびに変わるので、ここでは見ない（入力中の文字を消さないため）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, on])

  const save = async (p: Player) => {
    const cell = cells[p.id]
    if (!cell) return
    const saved = valuesOn(p, on)[item]
    const text = cell.text.trim()
    if ((text === '' && saved === null) || (text !== '' && Number(text) === saved)) return
    // 保存中に別の種目へ移ったら、新しい入力欄には古い応答を反映しない。
    const pending: CellState = { ...cell, status: 'saving' }
    setCells(c => ({ ...c, [p.id]: pending }))
    const finish = (result: CellState) =>
      setCells(c => c[p.id] === pending ? { ...c, [p.id]: result } : c)
    try {
      const { measurement } = await api<{ measurement: Measurement }>(`${base}/${p.id}/measurements`, {
        method: 'PUT',
        body: JSON.stringify({ measuredOn: on, values: { [item]: text === '' ? null : text } }),
      })
      onSaved(p.id, measurement)
      const v = measurement.values[item]
      finish({ text: v === null ? '' : String(v), status: 'saved' })
    } catch (e) {
      finish({ ...cell, status: 'error', message: (e as Error).message })
    }
  }

  return (
    <section className={`${styles.panel} print:hidden`}>
      <div className={styles.itemPicker} role="group" aria-label="測る項目">
        {fields.map(f => (
          <button
            key={f.key}
            onClick={() => setItem(f.key)}
            aria-pressed={item === f.key}
            className={styles.itemButton}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className={`${styles.card} ${styles.measureCard}`}>
        <h2 className={styles.cardTitle}>{field.label}（{field.unit}）</h2>
        {HOW_TO[item] && <p className={styles.measureHelp}>{HOW_TO[item]}</p>}
        <p className={styles.measureHint}>数字を入れたら次の欄をタップ。枠を離れると保存されます。</p>
        {players.some(p => !isGradeKey(p.grade)) && <p className={styles.measureHint}>学年は後から「選手」で入力できます。</p>}
        <div className={styles.measureList}>
          {players.map((p, i) => {
            const cell = cells[p.id] ?? { text: '', status: 'idle' as const }
            return (
              <div key={p.id} className={styles.measureRow}>
                <label htmlFor={`measurement-${p.id}`} className={styles.measureName}>
                  {eventTeam && <span className="mr-2 text-xs text-zinc-500">{String(i + 1).padStart(2, '0')}</span>}
                  <span className="inline-flex flex-col align-middle">{p.nameKana && <small className="text-xs font-normal">{p.nameKana}</small>}{p.fullName}</span>
                </label>
                <input
                  ref={el => { refs.current[p.id] = el }}
                  type="number"
                  inputMode={field.step < 1 ? 'decimal' : 'numeric'}
                  enterKeyHint={i === players.length - 1 ? 'done' : 'next'}
                  id={`measurement-${p.id}`}
                  aria-label={`${p.fullName} ${field.label}（${field.unit}）`}
                  aria-describedby={`measurement-status-${p.id}`}
                  aria-invalid={cell.status === 'error'}
                  step={field.step}
                  min={field.min}
                  max={field.max}
                  value={cell.text}
                  onChange={e => setCells(c => ({ ...c, [p.id]: { text: e.target.value, status: 'idle' } }))}
                  onBlur={() => save(p)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      const next = players[i + 1]
                      if (next) refs.current[next.id]?.focus()
                      else (e.target as HTMLInputElement).blur()
                    }
                  }}
                  className={`${styles.field} ${styles.numberField}`}
                />
                <span className={styles.unit}>{field.unit}</span>
                <span id={`measurement-status-${p.id}`} role="status" className={styles.cellStatus}>
                  {cell.status === 'saving' && <span className="text-zinc-500">保存中…</span>}
                  {cell.status === 'saved' && <span className="text-green-700">保存しました</span>}
                  {cell.status === 'error' && <span className="text-red-600">{cell.message}</span>}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// コーチ用一覧（印刷）
// ---------------------------------------------------------------------------

function CoachTab({ eventTeam, teamName, players, on }: { eventTeam: boolean; teamName: string; players: Player[]; on: string }) {
  const rows = useMemo(
    () =>
      players
        .filter(p => isGradeKey(p.grade) && (p.sex === 'male' || p.sex === 'female'))
        .map(p => {
          const values = valuesOn(p, on)
          const measured = INPUT_FIELDS.some(f => values[f.key] !== null)
          return { p, measured, result: measured ? diagnoseBasketball(values, p.grade as GradeKey, p.sex as Sex) : null }
        }),
    [players, on],
  )
  const [withSheets, setWithSheets] = useState(true)
  // 一人ずつのシート: この測定日に記録がある子だけ。前回＝この日より前でいちばん新しい記録
  const sheets = useMemo(
    () =>
      rows
        .filter(r => r.measured)
        .map(({ p }) => ({
          p,
          measured: p.measurements
            .filter(m => m.measuredOn <= on && INPUT_FIELDS.some(f => m.values[f.key] !== null))
            .sort((a, b) => b.measuredOn.localeCompare(a.measuredOn))
            .map(m => ({ on: m.measuredOn, input: m.values })),
        })),
    [rows, on],
  )
  const [y, m, d] = on.split('-').map(Number)

  return (
    <section className={styles.coach}>
      <div className={`${styles.printTools} print:hidden`}>
        {rows.length < players.length && <p role="status">学年未入力の{players.length - rows.length}人は、学年を入れると採点・PDF出力できます。</p>}
        <p className="text-sm text-zinc-600">測定日の結果を1人1行で出します。印刷・PDF保存はボタンから。</p>
        <label className={styles.checkLabel}>
          <input type="checkbox" checked={withSheets} onChange={e => setWithSheets(e.target.checked)} />
          一人ずつのシートも付ける（{sheets.length}人分・1人1ページ）
        </label>
        {eventTeam ? <PrintReport /> : <button onClick={() => window.print()} className={styles.primary}>印刷・PDF</button>}
      </div>
      <div className={styles.coachCard}>
        <div className={styles.reportHeader}>
          <h2 className="text-lg font-bold">{teamName}　運動能力測定 コーチ用一覧</h2>
          <p className="text-sm text-zinc-500">{y}年{m}月{d}日　点数は10点満点（同じ学年・性別の目安と比べた点。6点が平均あたり）</p>
        </div>
        <div className={styles.tableScroll} role="region" aria-label="コーチ用一覧（横にスクロールできます）" tabIndex={0}>
          <table className={styles.coachTable}>
            <thead>
              <tr className="border-b border-zinc-300 text-xs text-zinc-500">
                <th className="py-1 text-left font-normal">名前</th>
                <th className="py-1 font-normal">学年</th>
                <th className="py-1 font-normal">バランス</th>
                {ABILITIES.map(a => (
                  <th key={a.key} className="px-1 py-1 font-normal">{a.key === 'contact' ? '体幹強度' : a.key === 'throw' ? '投擲力' : a.label}</th>
                ))}
                <th className="py-1 text-left font-normal">この子の特性</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, measured, result }) => (
                <tr key={p.id} className="break-inside-avoid border-b border-zinc-100">
                  <td className="py-1 pr-2 font-bold">{p.fullName}</td>
                  <td className="py-1 text-center">{gradeLabel(p.grade as GradeKey)}</td>
                  <td className="py-1 text-center">{result ? <Hexagon abilities={result.abilities} size={72} showLabels={false} /> : '−'}</td>
                  {ABILITIES.map(a => (
                    <td key={a.key} className={styles.coachScore}>{result?.abilities[a.key] ?? '−'}</td>
                  ))}
                  <td className="py-1 pl-2 text-xs leading-relaxed">
                    {measured && result ? oneLineTrait(result) : 'この日の記録なし'}
                    {eventTeam && result && result.measuredAbilities >= 2 && (
                      <p className="mt-1 text-orange-900">おすすめ　{recommendedDrills(result).map(d => d.name).join('・')}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 一人ずつのシート（画面には出さず、印刷・PDFのときだけ。1人1ページ） */}
      {withSheets &&
        sheets.map(({ p, measured }) => (
          <article key={p.id} className={`${styles.printSheet} hidden print:block`}>
            <div className="mx-auto max-w-2xl">
              <ResultSheet eventTeam={eventTeam} teamName={teamName} fullName={p.fullName} grade={p.grade as GradeKey} sex={p.sex as Sex} measured={measured} compact />
            </div>
          </article>
        ))}
    </section>
  )
}
