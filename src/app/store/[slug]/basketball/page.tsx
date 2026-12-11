'use client'

// バスケ版の店舗（チーム）用画面: 選手の登録・項目ごとの入力・コーチ用一覧（印刷）
// この画面の表示はログインの確認（StoreAuthGuard）の後。ただし本当の守りは /api/basketball/* 側のサーバーの確認
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Hexagon from '@/components/basketball/Hexagon'
import ResultSheet from '@/components/basketball/ResultSheet'
import {
  ABILITIES, GRADES, INPUT_FIELDS, diagnoseBasketball, emptyInput, gradeLabel, isGradeKey, oneLineTrait,
  type BasketballInput, type GradeKey, type InputKey, type Sex,
} from '@/lib/basketball-diagnosis'

type Measurement = { measuredOn: string; values: BasketballInput }
type Player = { id: string; fullName: string; grade: string; sex: string; resultToken: string; measurements: Measurement[] }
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
  const base = `/api/basketball/${encodeURIComponent(slug)}/players`

  const [teamName, setTeamName] = useState('')
  const [isTrial, setIsTrial] = useState(false)
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('players')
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

  if (loading) return <p className="p-8 text-center text-zinc-500">読み込み中…</p>
  if (loadError) {
    return (
      <div className="p-8 text-center">
        <p className="text-red-600">{loadError}</p>
        <button className="mt-4 rounded bg-zinc-800 px-4 py-2 text-white" onClick={load}>もう一度読む</button>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="print:hidden">
          <p className="text-sm text-zinc-500">のびしろ バスケットボール</p>
          <h1 className="text-xl font-bold">{teamName}</h1>
          {isTrial && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              体験です（まだチームではありません）。この画面を開けるのはマスターだけ。チームにするときは、マスター画面の店舗の「編集」で名前とURLを決めて「体験」を外し、「ユーザー」でログインを作ります。選手と記録はそのまま残ります。
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {([
              ['players', `選手（${players.length}人）`],
              ['input', '入力'],
              ['coach', 'コーチ用一覧'],
            ] as [Tab, string][]).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-full px-4 py-2 text-sm font-bold ${tab === k ? 'bg-orange-600 text-white' : 'bg-white text-zinc-700 shadow-sm'}`}
              >
                {label}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-sm">
              測定日
              <input type="date" value={on} onChange={e => e.target.value && setOn(e.target.value)} className="rounded border border-zinc-300 bg-white px-2 py-1" />
            </label>
          </div>
        </header>

        {tab === 'players' && <PlayersTab base={base} players={players} setPlayers={setPlayers} />}
        {tab === 'input' && <InputTab base={base} players={players} on={on} onSaved={patchMeasurement} />}
        {tab === 'coach' && <CoachTab teamName={teamName} players={players} on={on} />}
      </div>
    </main>
  )
}

// ---------------------------------------------------------------------------
// 選手
// ---------------------------------------------------------------------------

function PlayersTab({ base, players, setPlayers }: { base: string; players: Player[]; setPlayers: React.Dispatch<React.SetStateAction<Player[]>> }) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState<GradeKey | ''>('')
  const [sex, setSex] = useState<Sex | ''>('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const add = async () => {
    if (busy) return
    if (!name.trim() || !grade || !sex) {
      setMsg('名前・学年・性別を入れてください')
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
    <section className="mt-6 space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">選手を追加</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
            placeholder="フルネーム（保護者向けの結果に出ます）"
            maxLength={40}
            className="min-w-56 flex-1 rounded border border-zinc-300 px-3 py-2"
          />
          <select value={grade} onChange={e => setGrade(e.target.value as GradeKey)} className="rounded border border-zinc-300 px-2 py-2">
            <option value="">学年</option>
            {GRADES.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
          <select value={sex} onChange={e => setSex(e.target.value as Sex)} className="rounded border border-zinc-300 px-2 py-2">
            <option value="">性別</option>
            <option value="male">男子</option>
            <option value="female">女子</option>
          </select>
          <button onClick={add} disabled={busy} className="rounded bg-orange-600 px-5 py-2 font-bold text-white disabled:opacity-50">追加</button>
        </div>
        {msg && <p className="mt-2 text-sm text-zinc-600">{msg}</p>}
      </div>

      <div className="rounded-xl bg-white shadow-sm">
        {players.length === 0 && <p className="p-4 text-sm text-zinc-500">まだ選手がいません。</p>}
        {players.map(p =>
          editing === p.id ? (
            <EditRow key={p.id} base={base} player={p} onDone={updated => {
              if (updated) setPlayers(ps => ps.map(x => (x.id === p.id ? { ...x, ...updated } : x)))
              setEditing(null)
            }} />
          ) : (
            <div key={p.id} className="flex flex-wrap items-center gap-2 border-t border-zinc-100 px-4 py-3 first:border-t-0">
              <span className="font-bold">{p.fullName}</span>
              <span className="text-sm text-zinc-500">
                {isGradeKey(p.grade) ? gradeLabel(p.grade) : p.grade}・{p.sex === 'male' ? '男子' : '女子'}
              </span>
              <div className="ml-auto flex flex-wrap gap-1 text-sm">
                <a href={`/result/bb/${p.resultToken}`} target="_blank" rel="noreferrer noopener" className="rounded bg-zinc-100 px-3 py-1">結果を開く</a>
                <button onClick={() => copy(p)} className="rounded bg-zinc-100 px-3 py-1">URLをコピー</button>
                <button onClick={() => setEditing(p.id)} className="rounded bg-zinc-100 px-3 py-1">直す</button>
                <button onClick={() => reissue(p)} className="rounded bg-zinc-100 px-3 py-1">URLを作り直す</button>
                <button onClick={() => remove(p)} className="rounded bg-red-50 px-3 py-1 text-red-700">消す</button>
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
  const [grade, setGrade] = useState(player.grade)
  const [sex, setSex] = useState(player.sex)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    try {
      const { player: p } = await api<{ player: Player }>(`${base}/${player.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fullName: name, grade, sex }),
      })
      onDone({ fullName: p.fullName, grade: p.grade, sex: p.sex })
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-orange-50 px-4 py-3">
      <input value={name} onChange={e => setName(e.target.value)} maxLength={40} className="min-w-48 flex-1 rounded border border-zinc-300 px-2 py-1" />
      <select value={grade} onChange={e => setGrade(e.target.value)} className="rounded border border-zinc-300 px-2 py-1">
        {GRADES.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
      </select>
      <select value={sex} onChange={e => setSex(e.target.value)} className="rounded border border-zinc-300 px-2 py-1">
        <option value="male">男子</option>
        <option value="female">女子</option>
      </select>
      <button onClick={save} className="rounded bg-orange-600 px-3 py-1 text-sm font-bold text-white">保存</button>
      <button onClick={() => onDone(null)} className="rounded bg-zinc-200 px-3 py-1 text-sm">やめる</button>
      {err && <p className="w-full text-sm text-red-600">{err}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// 入力（項目を1つ選んで、全員分を続けて入れる。測る場所ごとに別の端末で入れてもよい）
// ---------------------------------------------------------------------------

type CellState = { text: string; status: 'idle' | 'saving' | 'saved' | 'error'; message?: string }

function InputTab({ base, players, on, onSaved }: { base: string; players: Player[]; on: string; onSaved: (id: string, m: Measurement) => void }) {
  const [item, setItem] = useState<InputKey>('dash15')
  const field = INPUT_FIELDS.find(f => f.key === item)!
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
    setCells(c => ({ ...c, [p.id]: { ...cell, status: 'saving' } }))
    try {
      const { measurement } = await api<{ measurement: Measurement }>(`${base}/${p.id}/measurements`, {
        method: 'PUT',
        body: JSON.stringify({ measuredOn: on, values: { [item]: text === '' ? null : text } }),
      })
      onSaved(p.id, measurement)
      const v = measurement.values[item]
      setCells(c => ({ ...c, [p.id]: { text: v === null ? '' : String(v), status: 'saved' } }))
    } catch (e) {
      setCells(c => ({ ...c, [p.id]: { ...cell, status: 'error', message: (e as Error).message } }))
    }
  }

  return (
    <section className="mt-6 space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {INPUT_FIELDS.map(f => (
          <button
            key={f.key}
            onClick={() => setItem(f.key)}
            className={`rounded px-3 py-1.5 text-sm ${item === f.key ? 'bg-zinc-800 text-white' : 'bg-white text-zinc-700 shadow-sm'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">{field.label}（{field.unit}）</h2>
        {HOW_TO[item] && <p className="mt-1 text-sm text-zinc-600">{HOW_TO[item]}</p>}
        <p className="mt-1 text-xs text-zinc-500">入れて Enter で次の人へ。枠から出ると保存。消すときは空にする。</p>
        <div className="mt-3 divide-y divide-zinc-100">
          {players.map((p, i) => {
            const cell = cells[p.id] ?? { text: '', status: 'idle' as const }
            return (
              <div key={p.id} className="flex items-center gap-3 py-2">
                <span className="w-40 truncate font-bold">{p.fullName}</span>
                <input
                  ref={el => { refs.current[p.id] = el }}
                  type="number"
                  inputMode="decimal"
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
                  className="w-28 rounded border border-zinc-300 px-2 py-1.5 text-right text-lg"
                />
                <span className="text-sm text-zinc-500">{field.unit}</span>
                <span className="text-sm">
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

function CoachTab({ teamName, players, on }: { teamName: string; players: Player[]; on: string }) {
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
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <p className="text-sm text-zinc-600">測定日の結果を1人1行で出します。印刷・PDF保存はボタンから。</p>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={withSheets} onChange={e => setWithSheets(e.target.checked)} />
          一人ずつのシートも付ける（{sheets.length}人分・1人1ページ）
        </label>
        <button onClick={() => window.print()} className="ml-auto rounded bg-zinc-800 px-4 py-2 text-sm font-bold text-white">印刷・PDF</button>
      </div>
      <div className="mt-4 rounded-xl bg-white p-4 shadow-sm print:p-0 print:shadow-none">
        <h2 className="text-lg font-bold">{teamName}　運動能力測定 コーチ用一覧</h2>
        <p className="text-sm text-zinc-500">{y}年{m}月{d}日　点数は10点満点（同じ学年・性別の目安と比べた点。6点が平均あたり）</p>
        <table className="mt-3 w-full border-collapse text-sm">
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
                  <td key={a.key} className="px-1 py-1 text-center text-base font-bold">{result?.abilities[a.key] ?? '−'}</td>
                ))}
                <td className="py-1 pl-2 text-xs leading-relaxed">{measured && result ? oneLineTrait(result) : 'この日の記録なし'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 一人ずつのシート（画面には出さず、印刷・PDFのときだけ。1人1ページ） */}
      {withSheets &&
        sheets.map(({ p, measured }) => (
          <article key={p.id} className="hidden break-before-page print:block">
            <div className="mx-auto max-w-2xl">
              <ResultSheet teamName={teamName} fullName={p.fullName} grade={p.grade as GradeKey} sex={p.sex as Sex} measured={measured} compact />
            </div>
          </article>
        ))}
    </section>
  )
}
