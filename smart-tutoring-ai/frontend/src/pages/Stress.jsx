import { useEffect, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Brain, Grid3x3, HeartPulse, LifeBuoy, Puzzle, Target, Wind } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { Alert, Button, Card, PageHeader, Spinner } from '../components/ui'
import MemoryMatch from '../components/games/MemoryMatch'
import NumberPuzzle from '../components/games/NumberPuzzle'
import Breathing from '../components/games/Breathing'
import FocusChallenge from '../components/games/FocusChallenge'

const LEVEL = {
  low: { label: 'Low stress', color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
  moderate: { label: 'Moderate stress', color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-950/40' },
  high: { label: 'High stress', color: 'text-rose-600', bg: 'bg-rose-50 dark:bg-rose-950/40' },
}
const GAMES = {
  breathing: { title: 'Breathing exercise', icon: Wind, Comp: Breathing, text: 'Slow breaths to calm your body.' },
  memory: { title: 'Memory match', icon: Brain, Comp: MemoryMatch, text: 'Find all the matching pairs.' },
  number_puzzle: { title: 'Number puzzle', icon: Puzzle, Comp: NumberPuzzle, text: 'Slide tiles into order.' },
  focus: { title: 'Focus challenge', icon: Target, Comp: FocusChallenge, text: 'Catch the moving dot for 30 seconds.' },
}

function CheckIn({ onGame }) {
  const [qs, setQs] = useState(null)
  const [ans, setAns] = useState({})
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => { api.get('/stress/questions').then((r) => setQs(r.data)).catch((e) => setErr(errMsg(e))) }, [])

  const submit = async () => {
    setErr(''); setBusy(true)
    try { setRes((await api.post('/stress/assess', { answers: ans })).data) }
    catch (e) { setErr(errMsg(e)) } finally { setBusy(false) }
  }

  if (!qs) return err ? <Alert>{err}</Alert> : <Spinner text="Loading..." />

  if (res) {
    const L = LEVEL[res.level]
    return (
      <div className="space-y-4">
        <Card className={L.bg}>
          <div className="text-sm text-slate-500">Your self-reported result</div>
          <div className={`text-3xl font-extrabold ${L.color}`}>{L.label}</div>
          <div className="mt-1 text-sm">Score {res.stress_score}/100 (higher means more stress)</div>
          {res.note && <p className="mt-3 text-sm">{res.note}</p>}
        </Card>
        <Card>
          <h2 className="mb-3 font-bold">Suggestions for you</h2>
          <ul className="space-y-3">{res.recommendations.map((r) => (
            <li key={r.title} className="flex gap-3 text-sm"><HeartPulse className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><div><b>{r.title}.</b> {r.detail}</div></li>))}</ul>
          <div className="mt-4 flex flex-wrap gap-2">{res.suggested_games.map((g) => (
            <Button key={g} variant="secondary" onClick={() => onGame(g)}>Try: {GAMES[g].title}</Button>))}</div>
        </Card>
        {res.level === 'high' && (
          <Alert type="warning"><LifeBuoy className="mr-1 inline h-4 w-4" />If you ever feel unable to cope or unsafe, please contact a trusted person or a local helpline right away. In India you can call Tele-MANAS at 14416 (free). Elsewhere, search for your country's mental health helpline.</Alert>
        )}
        <p className="text-xs text-slate-500">{res.disclaimer}</p>
        <Button variant="secondary" onClick={() => { setRes(null); setAns({}) }}>Take it again</Button>
      </div>
    )
  }

  return (
    <Card className="space-y-6">
      <Alert type="info">Answer honestly. There are no right or wrong answers. This is a quick self check-in, not a diagnosis.</Alert>
      <Alert>{err}</Alert>
      {qs.map((q, n) => (
        <fieldset key={q.id}>
          <legend className="mb-2 text-sm font-semibold">{n + 1}. {q.text}</legend>
          <div className="flex items-center gap-2">
            <span className="hidden w-24 text-right text-xs text-slate-500 sm:block">{q.low}</span>
            {[1, 2, 3, 4, 5].map((v) => (
              <label key={v} className={`grid h-11 w-11 cursor-pointer place-items-center rounded-full border text-sm font-bold transition ${ans[q.id] === v ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 hover:border-indigo-400 dark:border-slate-700'}`}>
                <input type="radio" name={q.id} value={v} className="sr-only" checked={ans[q.id] === v} onChange={() => setAns({ ...ans, [q.id]: v })} />{v}
              </label>
            ))}
            <span className="hidden w-24 text-xs text-slate-500 sm:block">{q.high}</span>
          </div>
          <div className="mt-1 flex justify-between text-xs text-slate-500 sm:hidden"><span>1 = {q.low}</span><span>5 = {q.high}</span></div>
        </fieldset>
      ))}
      <Button loading={busy} disabled={Object.keys(ans).length < qs.length} onClick={submit}>See my result</Button>
    </Card>
  )
}

function Games({ pick, setPick }) {
  const [msg, setMsg] = useState('')
  const save = async (game, r) => {
    try { await api.post('/stress/games', { game, score: r.score, time_seconds: r.time }); setMsg('Score saved.') }
    catch (e) { setMsg('Could not save score: ' + errMsg(e)) }
  }
  if (pick) {
    const { title, Comp } = GAMES[pick]
    return (
      <Card>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-bold">{title}</h2><Button variant="ghost" onClick={() => { setPick(null); setMsg('') }}>Back to games</Button></div>
        <Comp key={pick} onFinish={(r) => save(pick, r)} />
        {msg && <p className="mt-3 text-center text-xs text-slate-500" aria-live="polite">{msg}</p>}
      </Card>
    )
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {Object.entries(GAMES).map(([k, g]) => (
        <button key={k} onClick={() => setPick(k)} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 text-white"><g.icon className="h-5 w-5" /></div>
          <div className="font-bold">{g.title}</div><div className="text-sm text-slate-500">{g.text}</div>
        </button>
      ))}
    </div>
  )
}

function History() {
  const [h, setH] = useState(null)
  useEffect(() => { api.get('/stress/history').then((r) => setH(r.data)).catch(() => setH({ assessments: [], games: [] })) }, [])
  if (!h) return <Spinner text="Loading..." />
  const rows = h.assessments.map((a, i) => ({ n: `#${i + 1}`, score: a.stress_score }))
  return (
    <div className="space-y-4">
      <Card><h2 className="mb-3 font-bold">Stress check-ins over time</h2>
        {rows.length === 0 ? <p className="text-sm text-slate-500">Take a check-in to start tracking.</p> : (
          <div className="h-56"><ResponsiveContainer><LineChart data={rows}><CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
            <XAxis dataKey="n" tick={{ fontSize: 12 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 12 }} /><Tooltip />
            <Line type="monotone" dataKey="score" stroke="#0ea5e9" strokeWidth={2.5} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div>)}</Card>
      <Card><h2 className="mb-3 font-bold">Recent game scores</h2>
        {h.games.length === 0 ? <p className="text-sm text-slate-500">No games played yet.</p> : (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">{h.games.map((g, i) => (
            <li key={i} className="flex justify-between py-2"><span className="font-semibold">{g.game.replace('_', ' ')}</span><span>Score {g.score} · {g.time_seconds}s</span></li>))}</ul>)}</Card>
    </div>
  )
}

export default function Stress() {
  const [tab, setTab] = useState('checkin')
  const [pick, setPick] = useState(null)
  const go = (g) => { setPick(g); setTab('games') }
  return (
    <div className="-m-4 rounded-3xl bg-gradient-to-b from-sky-50 via-indigo-50/60 to-transparent p-4 dark:from-slate-900 dark:via-slate-900/60 lg:-m-4 lg:p-6">
      <PageHeader title="Stress relief" subtitle="Take a breath. Check in with yourself, then play something calming." />
      <div className="mb-5 inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        {[['checkin', 'Check-in'], ['games', 'Mini games'], ['history', 'History']].map(([v, l]) => (
          <button key={v} onClick={() => { setTab(v); setPick(null) }} className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold ${tab === v ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            {v === 'games' && <Grid3x3 className="h-4 w-4" />}{l}</button>
        ))}
      </div>
      {tab === 'checkin' && <CheckIn onGame={go} />}
      {tab === 'games' && <Games pick={pick} setPick={setPick} />}
      {tab === 'history' && <History />}
    </div>
  )
}
