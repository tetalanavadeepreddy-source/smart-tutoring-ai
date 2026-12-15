import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellOff, CalendarDays, Download, FileText, Pencil, Plus, Table2 } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { Alert, Button, Card, FileDrop, PageHeader, Spinner, fmtDate, fmtMin } from '../components/ui'

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) }
const TYPE_STYLE = {
  study: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  revision: 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  break: 'bg-slate-100 text-slate-500 dark:bg-slate-800',
  buffer: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
}

function GenerateForm({ initial, regenerateId, onDone, onCancel }) {
  const [file, setFile] = useState(null)
  const [f, setF] = useState({
    exam_date: initial?.exam_date || tomorrow(), daily_hours: initial?.daily_hours || 4,
    mode: initial?.mode || 'scratch', subject_name: initial?.subject_hint || '',
    preferred_time: initial?.preferred_time || '', difficulty: initial?.difficulty || 'medium',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setErr('')
    if (!regenerateId && !file) return setErr('Please upload your syllabus first.')
    setBusy(true)
    try {
      let res
      if (regenerateId) {
        res = await api.post(`/timetable/${regenerateId}/regenerate`, { ...f, daily_hours: Number(f.daily_hours) })
      } else {
        const fd = new FormData()
        fd.append('file', file)
        Object.entries(f).forEach(([k, v]) => fd.append(k, v))
        res = await api.post('/timetable/generate', fd)
      }
      onDone(res.data)
    } catch (e2) { setErr(errMsg(e2)) } finally { setBusy(false) }
  }

  if (busy) return <Card><Spinner text={regenerateId ? 'Rebuilding your timetable...' : 'Reading your syllabus and planning every day. This can take up to a minute...'} /></Card>

  return (
    <form onSubmit={submit}>
      <Card className="space-y-5">
        <Alert>{err}</Alert>
        {!regenerateId && (
          <div>
            <label className="label">Syllabus file</label>
            <FileDrop file={file} onFile={setFile} accept=".pdf,.jpg,.jpeg,.png,.csv,.docx,.txt" hint="PDF, JPG, PNG, CSV, DOCX or TXT, up to 10 MB" label="Click to upload your syllabus" />
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="exam">Exam date</label>
            <input id="exam" type="date" required min={tomorrow()} className="input" value={f.exam_date} onChange={set('exam_date')} />
          </div>
          <div>
            <label className="label" htmlFor="hrs">Daily study hours: <span className="text-indigo-600">{f.daily_hours} h</span></label>
            <input id="hrs" type="range" min="1" max="12" step="0.5" value={f.daily_hours} onChange={set('daily_hours')} className="w-full accent-indigo-600" />
            <div className="flex justify-between text-xs text-slate-500"><span>1h</span><span>12h</span></div>
          </div>
        </div>
        <fieldset>
          <legend className="label">Preparation mode</legend>
          <div className="flex flex-wrap gap-3">
            {[['scratch', 'Start from scratch'], ['revision', 'Revision mode']].map(([v, l]) => (
              <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${f.mode === v ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'border-slate-300 dark:border-slate-700'}`}>
                <input type="radio" name="mode" value={v} checked={f.mode === v} onChange={set('mode')} className="accent-indigo-600" />{l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-3">
          <div><label className="label" htmlFor="sub">Subject name (optional)</label>
            <input id="sub" className="input" value={f.subject_name} onChange={set('subject_name')} disabled={!!regenerateId} /></div>
          <div><label className="label" htmlFor="pt">Preferred study time</label>
            <select id="pt" className="input" value={f.preferred_time} onChange={set('preferred_time')}>
              <option value="">No preference (9:00)</option><option value="morning">Morning (7:00)</option>
              <option value="afternoon">Afternoon (14:00)</option><option value="evening">Evening (18:00)</option><option value="night">Night (20:00)</option>
            </select></div>
          <div><label className="label" htmlFor="df">Difficulty level</label>
            <select id="df" className="input" value={f.difficulty} onChange={set('difficulty')}>
              <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </select></div>
        </div>
        {regenerateId && <p className="text-xs text-slate-500">Topics you already completed are kept and will not be scheduled again.</p>}
        <div className="flex gap-3">
          <Button type="submit">{regenerateId ? 'Regenerate timetable' : 'Generate timetable'}</Button>
          {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
        </div>
      </Card>
    </form>
  )
}

export default function Timetable() {
  const [tt, setTt] = useState(undefined) // undefined = loading, null = none
  const [view, setView] = useState('calendar')
  const [mode, setMode] = useState('view') // view | new | edit
  const [sel, setSel] = useState(null)
  const [err, setErr] = useState('')
  const [remind, setRemind] = useState(localStorage.getItem('remind') === '1')
  const notified = useRef(new Set())

  useEffect(() => {
    api.get('/timetable/latest').then((r) => {
      setTt(r.data)
      if (r.data) pickDay(r.data)
    }).catch((e) => { setErr(errMsg(e)); setTt(null) })
  }, [])

  const pickDay = (t) => {
    const today = new Date().toISOString().slice(0, 10)
    setSel(t.days.find((d) => d.date >= today)?.date || t.days[0]?.date)
  }

  // Browser reminders (work while this tab is open)
  useEffect(() => {
    if (!remind || !tt) return
    const tick = () => {
      const now = new Date()
      const today = now.toISOString().slice(0, 10)
      const hhmm = now.toTimeString().slice(0, 5)
      const day = tt.days.find((d) => d.date === today)
      day?.items.filter((i) => i.type === 'study' && !i.completed && i.start === hhmm).forEach((i) => {
        const k = i.id + today
        if (!notified.current.has(k)) { notified.current.add(k); new Notification('Time to study', { body: `${i.subject}: ${i.topic} (${i.minutes} min)` }) }
      })
      const pending = day?.items.filter((i) => ['study', 'revision'].includes(i.type) && !i.completed).length || 0
      if (hhmm === '20:00' && pending && !notified.current.has('eve' + today)) {
        notified.current.add('eve' + today); new Notification('Study reminder', { body: `You still have ${pending} pending task(s) today.` })
      }
    }
    tick(); const t = setInterval(tick, 30000)
    return () => clearInterval(t)
  }, [remind, tt])

  const toggleRemind = async () => {
    if (remind) { localStorage.setItem('remind', '0'); return setRemind(false) }
    if (!('Notification' in window)) return setErr('This browser does not support notifications.')
    const p = await Notification.requestPermission()
    if (p === 'granted') { localStorage.setItem('remind', '1'); setRemind(true) }
    else setErr('Notifications are blocked. Allow them in your browser settings to get reminders.')
  }

  const toggle = async (day, item) => {
    const completed = !item.completed
    const prev = tt
    setTt({ ...tt, days: tt.days.map((d) => d.date !== day.date ? d : { ...d, items: d.items.map((i) => i.id === item.id ? { ...i, completed } : i) }) })
    try { await api.patch(`/timetable/${tt.id}/items/${item.id}`, { completed }) }
    catch (e) { setTt(prev); setErr(errMsg(e)) }
  }

  const download = async () => {
    try {
      const r = await api.get(`/timetable/${tt.id}/pdf`, { responseType: 'blob' })
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = 'timetable.pdf'; a.click()
    } catch (e) { setErr('Could not create the PDF. ' + errMsg(e)) }
  }

  const stats = useMemo(() => {
    if (!tt) return null
    const tasks = tt.days.flatMap((d) => d.items).filter((i) => ['study', 'revision'].includes(i.type))
    const done = tasks.filter((i) => i.completed)
    return { total: tasks.length, done: done.length, pct: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0 }
  }, [tt])

  if (tt === undefined) return <Spinner text="Loading timetable..." />

  if (mode === 'new' || mode === 'edit' || tt === null) {
    return (
      <>
        <PageHeader title={mode === 'edit' ? 'Edit and regenerate' : 'Create your timetable'} subtitle="Upload your syllabus and tell us how much time you have. The AI plans every day until your exam." />
        {err && <div className="mb-4"><Alert>{err}</Alert></div>}
        <GenerateForm
          initial={mode === 'edit' ? tt : null}
          regenerateId={mode === 'edit' ? tt.id : null}
          onDone={(t) => { setTt(t); pickDay(t); setMode('view'); setErr('') }}
          onCancel={tt ? () => setMode('view') : null}
        />
      </>
    )
  }

  const s = tt.summary
  const day = tt.days.find((d) => d.date === sel)
  const firstOffset = (new Date(tt.days[0].date + 'T00:00:00').getDay() + 6) % 7 // Monday first
  const dayPct = (d) => {
    const t = d.items.filter((i) => ['study', 'revision'].includes(i.type))
    return t.length ? Math.round((t.filter((i) => i.completed).length / t.length) * 100) : null
  }

  return (
    <>
      <PageHeader title={tt.title} subtitle={`Exam on ${fmtDate(tt.exam_date)} · ${tt.daily_hours} h/day · ${tt.mode === 'revision' ? 'Revision mode' : 'Start from scratch'}`}>
        <Button variant="secondary" onClick={toggleRemind}>{remind ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}{remind ? 'Reminders on' : 'Enable reminders'}</Button>
        <Button variant="secondary" onClick={download}><Download className="h-4 w-4" />PDF</Button>
        <Button variant="secondary" onClick={() => setMode('edit')}><Pencil className="h-4 w-4" />Edit</Button>
        <Button onClick={() => setMode('new')}><Plus className="h-4 w-4" />New syllabus</Button>
      </PageHeader>

      <div className="space-y-3">
        <Alert>{err}</Alert>
        {s.warning && <Alert type="warning"><b>Not enough time for the full syllabus.</b> {s.warning}
          {s.deferred_topics.length > 0 && (
            <details className="mt-2"><summary className="cursor-pointer font-semibold">Deferred topics ({s.deferred_topics.length})</summary>
              <ul className="mt-1 list-disc pl-5">{s.deferred_topics.map((t, i) => <li key={i}>{t.subject} / {t.chapter} / {t.topic}</li>)}</ul></details>)}
        </Alert>}
        {s.note && <Alert type="info">{s.note}</Alert>}
      </div>

      <div className="my-4 grid gap-4 sm:grid-cols-4">
        {[['Topics', s.total_topics], ['Days to exam', s.days_available], ['Buffer days', s.buffer_days], ['Final revision days', s.final_revision_days]].map(([l, v]) => (
          <Card key={l}><div className="text-xs text-slate-500">{l}</div><div className="text-2xl font-extrabold">{v}</div></Card>
        ))}
      </div>
      <Card className="mb-4">
        <div className="mb-2 flex justify-between text-sm font-semibold"><span>Overall progress ({stats.done}/{stats.total} tasks)</span><span>{stats.pct}%</span></div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${stats.pct}%` }} /></div>
      </Card>

      <div className="mb-4 inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-800">
        {[['calendar', CalendarDays, 'Calendar'], ['table', Table2, 'Table']].map(([v, Icon, l]) => (
          <button key={v} onClick={() => setView(v)} className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold ${view === v ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}><Icon className="h-4 w-4" />{l}</button>
        ))}
      </div>

      {view === 'calendar' ? (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-1.5">
              {Array.from({ length: firstOffset }).map((_, i) => <div key={'e' + i} />)}
              {tt.days.map((d) => {
                const p = dayPct(d)
                const dt = new Date(d.date + 'T00:00:00')
                return (
                  <button key={d.date} onClick={() => setSel(d.date)} aria-label={fmtDate(d.date)}
                    className={`aspect-square rounded-xl border p-1 text-left text-xs transition ${sel === d.date ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200 dark:border-slate-800'} ${d.type === 'buffer' ? 'bg-amber-50 dark:bg-amber-950/30' : d.type === 'final_revision' ? 'bg-violet-50 dark:bg-violet-950/30' : 'bg-white dark:bg-slate-900'}`}>
                    <div className="font-bold">{dt.getDate()}{(dt.getDate() === 1 || d.day_number === 1) && <span className="ml-1 font-normal text-slate-400">{dt.toLocaleString([], { month: 'short' })}</span>}</div>
                    <div className="mt-0.5 hidden text-[10px] text-slate-500 sm:block">{d.type === 'buffer' ? 'Buffer' : d.type === 'final_revision' ? 'Revise' : fmtMin(d.target_minutes)}</div>
                    {p !== null && <div className="mt-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${p}%` }} /></div>}
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">Amber = buffer day · Violet = final revision · Green bar = daily progress</p>
          </Card>

          <Card className="lg:col-span-2">
            {day && <DayList day={day} onToggle={toggle} />}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          {tt.days.map((d) => <Card key={d.date}><DayList day={d} onToggle={toggle} /></Card>)}
        </div>
      )}
    </>
  )
}

function DayList({ day, onToggle }) {
  const tasks = day.items.filter((i) => ['study', 'revision'].includes(i.type))
  const done = tasks.filter((i) => i.completed).length
  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">Day {day.day_number} · {fmtDate(day.date)}</h3>
          <p className="text-sm text-slate-500">{day.target}</p>
        </div>
        {tasks.length > 0 && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{done}/{tasks.length} done</span>}
      </div>
      {day.items.length === 0 && <p className="mt-3 text-sm text-slate-500">Nothing scheduled.</p>}
      <ul className="mt-3 space-y-1.5">
        {day.items.map((i) => (
          <li key={i.id} className={`flex items-start gap-3 rounded-xl px-3 py-2 text-sm ${TYPE_STYLE[i.type]}`}>
            {['study', 'revision'].includes(i.type) ? (
              <input type="checkbox" checked={i.completed} onChange={() => onToggle(day, i)} className="mt-1 h-4 w-4 accent-indigo-600" aria-label={`Mark ${i.topic} complete`} />
            ) : <FileText className="mt-0.5 h-4 w-4 opacity-50" />}
            <div className={`min-w-0 flex-1 ${i.completed ? 'line-through opacity-60' : ''}`}>
              <div className="font-semibold">{i.topic}</div>
              {(i.subject || i.chapter) && <div className="text-xs opacity-80">{i.subject}{i.chapter && ` · ${i.chapter}`}</div>}
            </div>
            <div className="shrink-0 text-right text-xs opacity-80">{i.start}-{i.end}<br />{i.minutes} min</div>
          </li>
        ))}
      </ul>
    </div>
  )
}
