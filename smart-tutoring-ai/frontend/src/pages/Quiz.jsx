import { useEffect, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, RotateCcw, Sparkles, XCircle } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { Alert, Button, Card, FileDrop, PageHeader, Spinner } from '../components/ui'

const BADGE = { easy: 'bg-emerald-50 text-emerald-700', medium: 'bg-amber-50 text-amber-700', hard: 'bg-rose-50 text-rose-700' }
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function History({ data }) {
  if (!data.length) return null
  const rows = data.map((d, i) => ({ n: `#${i + 1}`, percentage: d.percentage, subject: d.subject }))
  return (
    <Card className="mt-6">
      <h2 className="mb-3 font-bold">Your quiz history</h2>
      <div className="h-56">
        <ResponsiveContainer>
          <LineChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b855" />
            <XAxis dataKey="n" tick={{ fontSize: 12 }} /><YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
            <Tooltip formatter={(v, n, p) => [`${v}%`, p.payload.subject]} />
            <Line type="monotone" dataKey="percentage" stroke="#7c3aed" strokeWidth={2.5} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

export default function Quiz() {
  const [f, setF] = useState({ subject: '', topics: '', exam_type: 'Semester exam', num_questions: 10 })
  const [file, setFile] = useState(null)
  const [stage, setStage] = useState('setup') // setup | predictions | quiz | result
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [pred, setPred] = useState(null)
  const [quiz, setQuiz] = useState(null)
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState([])
  const [left, setLeft] = useState(0)
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [confirm, setConfirm] = useState(false)
  const started = useRef(0)
  const autoTried = useRef(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const loadHistory = () => api.get('/quiz/history').then((r) => setHistory(r.data)).catch(() => {})
  useEffect(() => { loadHistory() }, [])

  const form = () => {
    const fd = new FormData()
    Object.entries(f).forEach(([k, v]) => fd.append(k, v))
    if (file) fd.append('file', file)
    return fd
  }

  const predict = async () => {
    setErr(''); setBusy('Writing practice questions...')
    try { setPred((await api.post('/quiz/predict', form())).data); setStage('predictions') }
    catch (e) { setErr(errMsg(e)) } finally { setBusy('') }
  }

  const start = async () => {
    setErr(''); setBusy('Generating a fresh quiz...')
    try {
      const q = (await api.post('/quiz/generate', form())).data
      setQuiz(q); setIdx(0); setAnswers(Array(q.questions.length).fill(null))
      setLeft(q.questions.length * q.seconds_per_question); started.current = Date.now(); setConfirm(false); autoTried.current = false; setStage('quiz')
    } catch (e) { setErr(errMsg(e)) } finally { setBusy('') }
  }

  const submit = async () => {
    setBusy('Marking your answers...')
    try {
      const r = (await api.post(`/quiz/${quiz.quiz_id}/submit`, { answers, time_taken_sec: Math.round((Date.now() - started.current) / 1000) })).data
      setResult(r); setStage('result'); loadHistory()
    } catch (e) { setErr(errMsg(e)) } finally { setBusy('') }
  }

  // countdown timer, auto-submits when it hits zero
  useEffect(() => {
    if (stage !== 'quiz' || busy) return
    if (left <= 0) { if (!autoTried.current) { autoTried.current = true; submit() } return }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [stage, left, busy])

  if (busy) return <Card><Spinner text={busy} /></Card>

  if (stage === 'quiz') {
    const q = quiz.questions[idx]
    const unanswered = answers.filter((a) => a === null).length
    return (
      <>
        <PageHeader title={quiz.subject} subtitle={`Question ${idx + 1} of ${quiz.questions.length}`}>
          <div className={`flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-lg font-bold ${left < 60 ? 'bg-rose-50 text-rose-600' : 'bg-indigo-50 text-indigo-700'}`}><Clock className="h-5 w-5" />{mmss(left)}</div>
        </PageHeader>
        <Alert>{err}</Alert>
        <div className="mt-3 grid gap-4 lg:grid-cols-4">
          <Card className="lg:col-span-3">
            <div className="mb-3 flex gap-2 text-xs font-semibold">
              <span className={`rounded-full px-2.5 py-1 ${BADGE[q.difficulty]}`}>{q.difficulty}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{q.topic}</span>
            </div>
            <h2 className="text-lg font-bold">{q.question}</h2>
            <div className="mt-5 space-y-2.5" role="radiogroup">
              {q.options.map((o, i) => (
                <label key={i} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${answers[idx] === i ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50' : 'border-slate-200 hover:border-indigo-300 dark:border-slate-700'}`}>
                  <input type="radio" name="opt" checked={answers[idx] === i} onChange={() => setAnswers(answers.map((a, j) => j === idx ? i : a))} className="accent-indigo-600" />
                  <span className="font-bold text-slate-400">{'ABCD'[i]}</span>{o}
                </label>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-between">
              <Button variant="secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button>
              {idx < quiz.questions.length - 1
                ? <Button onClick={() => setIdx(idx + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>
                : <Button onClick={() => (unanswered && !confirm ? setConfirm(true) : submit())}>Submit quiz</Button>}
            </div>
            {confirm && <div className="mt-3"><Alert type="warning">{unanswered} question(s) are unanswered. Press Submit quiz again to finish anyway.</Alert></div>}
          </Card>
          <Card className="lg:self-start">
            <h3 className="mb-3 text-sm font-bold">Questions</h3>
            <div className="grid grid-cols-5 gap-2">
              {quiz.questions.map((_, i) => (
                <button key={i} onClick={() => setIdx(i)} className={`aspect-square rounded-lg text-xs font-bold ${i === idx ? 'ring-2 ring-indigo-500' : ''} ${answers[i] !== null ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>{i + 1}</button>
              ))}
            </div>
            <Button variant="secondary" className="mt-4 w-full" onClick={submit}>Submit now</Button>
          </Card>
        </div>
      </>
    )
  }

  if (stage === 'result') {
    const r = result
    return (
      <>
        <PageHeader title="Your results" subtitle={r.subject}>
          <Button variant="secondary" onClick={() => setStage('setup')}>Back to setup</Button>
          <Button onClick={start}><RotateCcw className="h-4 w-4" />Retry with new questions</Button>
        </PageHeader>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[['Total', r.total], ['Correct', r.correct], ['Incorrect', r.incorrect], ['Unanswered', r.unanswered], ['Score', `${r.score}/${r.total}`], ['Percentage', `${r.percentage}%`]].map(([l, v]) => (
            <Card key={l}><div className="text-xs text-slate-500">{l}</div><div className="text-2xl font-extrabold">{v}</div></Card>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-500">Time taken: {mmss(r.time_taken_sec)}</p>
        {r.weak_topics.length > 0 && (
          <Card className="mt-4"><h2 className="mb-2 font-bold">Weak topics to revise</h2>
            <div className="flex flex-wrap gap-2">{r.weak_topics.map((w) => <span key={w.topic} className="rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700">{w.topic}: missed {w.missed}/{w.total}</span>)}</div></Card>
        )}
        <h2 className="mb-3 mt-6 font-bold">Answer review</h2>
        <div className="space-y-3">
          {r.review.map((q, i) => (
            <Card key={i}>
              <div className="flex items-start gap-3">
                {q.is_correct ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />}
                <div className="text-sm">
                  <div className="font-bold">{i + 1}. {q.question}</div>
                  <div className="mt-1">Your answer: {q.selected === null ? <i>not answered</i> : q.options[q.selected]}</div>
                  {!q.is_correct && <div className="text-emerald-700">Correct answer: {q.options[q.correct_index]}</div>}
                  <p className="mt-2 text-slate-600 dark:text-slate-400">{q.explanation}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
        <History data={history} />
      </>
    )
  }

  if (stage === 'predictions' && pred) {
    const Section = ({ title, items }) => items.length > 0 && (
      <Card className="mb-4"><h2 className="mb-3 font-bold">{title}</h2>
        <ol className="space-y-2.5 text-sm">{items.map((q, i) => (
          <li key={i} className="flex gap-3"><span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[q.difficulty]}`}>{q.difficulty}</span>
            <span>{q.question} <span className="text-xs text-slate-400">({q.topic})</span></span></li>))}</ol></Card>
    )
    return (
      <>
        <PageHeader title="Predicted practice questions" subtitle={f.subject}>
          <Button variant="secondary" onClick={() => setStage('setup')}>Back</Button>
          <Button onClick={start}>Start MCQ quiz</Button>
        </PageHeader>
        <Alert type="info">{pred.disclaimer}</Alert>
        <Card className="my-4"><h2 className="mb-3 font-bold">Important concepts</h2>
          <div className="flex flex-wrap gap-2">{pred.important_concepts.map((c, i) => <span key={i} className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{c}</span>)}</div></Card>
        <Section title="Short-answer questions" items={pred.short_answer} />
        <Section title="Long-answer questions" items={pred.long_answer} />
        <Section title="More practice questions" items={pred.practice_questions} />
      </>
    )
  }

  return (
    <>
      <PageHeader title="Question prediction & quiz" subtitle="Tell us what you have studied. Get likely practice questions, then test yourself with a timed MCQ quiz." />
      <Card className="space-y-5">
        <Alert>{err}</Alert>
        <div className="grid gap-5 sm:grid-cols-2">
          <div><label className="label" htmlFor="s">Subject name</label><input id="s" className="input" value={f.subject} onChange={set('subject')} placeholder="e.g. Operating Systems" /></div>
          <div><label className="label" htmlFor="x">Examination type</label>
            <select id="x" className="input" value={f.exam_type} onChange={set('exam_type')}>
              {['Semester exam', 'Mid-term exam', 'Board exam', 'Competitive exam', 'Unit test'].map((t) => <option key={t}>{t}</option>)}</select></div>
        </div>
        <div><label className="label" htmlFor="t">Topics already studied</label>
          <textarea id="t" rows={3} className="input" value={f.topics} onChange={set('topics')} placeholder="e.g. Process scheduling, deadlocks, paging, virtual memory" /></div>
        <div><label className="label" htmlFor="n">Number of questions: <span className="text-indigo-600">{f.num_questions}</span></label>
          <input id="n" type="range" min="5" max="30" value={f.num_questions} onChange={set('num_questions')} className="w-full accent-indigo-600" /></div>
        <div><label className="label">Syllabus or question bank (optional)</label>
          <FileDrop file={file} onFile={setFile} accept=".pdf,.jpg,.jpeg,.png,.csv,.docx,.txt" hint="Questions will be based on this file" label="Click to upload" /></div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={predict}><Sparkles className="h-4 w-4" />Predict questions</Button>
          <Button variant="secondary" onClick={start}>Start MCQ quiz</Button>
        </div>
      </Card>
      <History data={history} />
    </>
  )
}
