import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { BookOpen, FileText, ListChecks, MessageSquarePlus, RefreshCw, Send, Trash2, UploadCloud, Wand2, Lightbulb } from 'lucide-react'
import api, { errMsg } from '../services/api'
import { Alert, Button, Card, PageHeader, Spinner } from '../components/ui'

const LANGS = ['English', 'Telugu', 'Hindi', 'Tamil', 'Kannada', 'Malayalam', 'Marathi', 'Bengali', 'Gujarati', 'Urdu', 'Spanish', 'French', 'Other']

export default function Explanator() {
  const [notes, setNotes] = useState([])
  const [noteId, setNoteId] = useState('')
  const [sessions, setSessions] = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [msgs, setMsgs] = useState([])
  const [lang, setLang] = useState('English')
  const [otherLang, setOtherLang] = useState('')
  const [marks, setMarks] = useState('5')
  const [custom, setCustom] = useState('15')
  const [bank, setBank] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState('')
  const [err, setErr] = useState('')
  const end = useRef(null)

  const language = lang === 'Other' ? otherLang.trim() || 'English' : lang
  const marksVal = marks === 'custom' ? custom : marks

  const loadAll = async () => {
    try {
      const [n, s] = await Promise.all([api.get('/explanator/notes'), api.get('/explanator/sessions')])
      setNotes(n.data); setSessions(s.data)
      if (n.data.length && !noteId) setNoteId(n.data[0].id)
    } catch (e) { setErr(errMsg(e)) }
  }
  useEffect(() => { loadAll() }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy])

  const upload = async (e, path, onOk) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setErr(''); setUploading(file.name)
    try { const fd = new FormData(); fd.append('file', file); onOk((await api.post(path, fd)).data) }
    catch (e2) { setErr(errMsg(e2)) } finally { setUploading('') }
  }

  const ask = async (text, regenerate = false) => {
    if (!noteId) return setErr('Upload and select your notes first.')
    if (!text.trim()) return
    setErr(''); setBusy(true)
    const base = regenerate ? msgs.slice(0, -2) : msgs
    setMsgs([...base, { role: 'user', content: text }])
    setInput('')
    try {
      const r = await api.post('/explanator/ask', { note_id: noteId, question: text, language, marks: String(marksVal), session_id: sessionId, regenerate })
      setSessionId(r.data.session_id)
      setMsgs((m) => [...m, { role: 'assistant', content: r.data.answer, sources: r.data.sources }])
      api.get('/explanator/sessions').then((s) => setSessions(s.data))
    } catch (e) { setErr(errMsg(e)); setMsgs(base) } finally { setBusy(false) }
  }

  const openSession = async (id) => {
    if (!id) return
    try {
      const r = (await api.get(`/explanator/sessions/${id}`)).data
      setSessionId(id); setMsgs(r.messages); setNoteId(r.note_id)
    } catch (e) { setErr(errMsg(e)) }
  }

  const newChat = () => { setSessionId(null); setMsgs([]); setErr('') }
  const lastUser = [...msgs].reverse().find((m) => m.role === 'user')?.content

  const removeNote = async () => {
    if (!noteId || !confirm('Delete these notes and their search index?')) return
    try { await api.delete(`/explanator/notes/${noteId}`); setNoteId(''); loadAll() } catch (e) { setErr(errMsg(e)) }
  }

  return (
    <>
      <PageHeader title="AI Explanator" subtitle="Ask a question and get an explanation built from your own notes, then an exam-ready answer.">
        <Button variant="secondary" onClick={newChat}><MessageSquarePlus className="h-4 w-4" />New chat</Button>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-1 lg:self-start">
          <div>
            <label className="label">Your notes</label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 px-3 py-3 text-sm font-semibold text-indigo-700 hover:border-indigo-400 dark:border-indigo-900 dark:text-indigo-300">
              <UploadCloud className="h-4 w-4" /> Upload notes (PDF, DOCX, TXT)
              <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => upload(e, '/explanator/notes', (n) => { setNotes((x) => [n, ...x]); setNoteId(n.id) })} />
            </label>
            {uploading && <Spinner text={`Indexing ${uploading}...`} />}
            <div className="mt-2 flex gap-2">
              <select className="input" value={noteId} onChange={(e) => setNoteId(e.target.value)} aria-label="Select notes">
                <option value="">{notes.length ? 'Select notes' : 'No notes uploaded yet'}</option>
                {notes.map((n) => <option key={n.id} value={n.id}>{n.filename} ({n.chunks} chunks)</option>)}
              </select>
              <Button variant="ghost" onClick={removeNote} aria-label="Delete notes" disabled={!noteId}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="lang">Explanation language</label>
            <select id="lang" className="input" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
            {lang === 'Other' && <input className="input mt-2" placeholder="Type a language, e.g. Punjabi" value={otherLang} onChange={(e) => setOtherLang(e.target.value)} />}
          </div>

          <div>
            <label className="label" htmlFor="marks">Marks</label>
            <select id="marks" className="input" value={marks} onChange={(e) => setMarks(e.target.value)}>
              <option value="2">2 marks</option><option value="5">5 marks</option><option value="10">10 marks</option><option value="custom">Custom</option>
            </select>
            {marks === 'custom' && <input type="number" min="1" max="30" className="input mt-2" value={custom} onChange={(e) => setCustom(e.target.value)} />}
          </div>

          <div>
            <label className="label">Question bank</label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              <ListChecks className="h-4 w-4" /> Upload question bank
              <input type="file" accept=".pdf,.docx,.txt,.csv" className="sr-only" onChange={(e) => upload(e, '/explanator/question-bank', (d) => setBank(d.questions))} />
            </label>
            {bank.length > 0 && (
              <select className="input mt-2" value="" onChange={(e) => { const q = bank[Number(e.target.value)]; setInput(q.question); if ([2, 5, 10].includes(q.marks)) setMarks(String(q.marks)) }}>
                <option value="">Pick a question ({bank.length})</option>
                {bank.map((q, i) => <option key={i} value={i}>{q.question.slice(0, 70)}</option>)}
              </select>
            )}
          </div>

          {sessions.length > 0 && (
            <div>
              <label className="label" htmlFor="sess">Previous chats</label>
              <select id="sess" className="input" value={sessionId || ''} onChange={(e) => openSession(e.target.value)}>
                <option value="">Open a chat...</option>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
            </div>
          )}
        </Card>

        <Card className="flex min-h-[32rem] flex-col lg:col-span-2">
          <div className="flex-1 space-y-4 overflow-y-auto pr-1" style={{ maxHeight: '60vh' }}>
            {msgs.length === 0 && (
              <div className="grid h-full place-items-center py-16 text-center text-sm text-slate-500">
                <div><BookOpen className="mx-auto mb-3 h-10 w-10 text-indigo-400" />
                  Upload your notes, then ask a question.<br />Answers come from your notes and show their sources.</div>
              </div>
            )}
            {msgs.map((m, i) => m.role === 'user' ? (
              <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm text-white">{m.content}</div>
            ) : (
              <div key={i} className="max-w-[95%] rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3 text-sm dark:bg-slate-800">
                <div className="space-y-2 [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-bold [&_h3]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:leading-relaxed [&_strong]:font-bold"><ReactMarkdown>{m.content}</ReactMarkdown></div>
                {m.sources?.length > 0 && (
                  <details className="mt-3 text-xs text-slate-500">
                    <summary className="cursor-pointer font-semibold"><FileText className="mr-1 inline h-3.5 w-3.5" />Sources from your notes ({m.sources.length})</summary>
                    <ul className="mt-2 space-y-1.5">{m.sources.map((s) => <li key={s.n} className="rounded-lg bg-white p-2 dark:bg-slate-900"><b>[Source {s.n}]</b> match {Math.round(s.score * 100)}%: {s.preview}...</li>)}</ul>
                  </details>
                )}
                {i === msgs.length - 1 && !busy && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => ask('Explain this more simply, using an everyday analogy.')}><Wand2 className="h-3.5 w-3.5" />Simpler</Button>
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => ask('Give a clear, practical example of this.')}><Lightbulb className="h-3.5 w-3.5" />Example</Button>
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => ask(lastUser, true)}><RefreshCw className="h-3.5 w-3.5" />Regenerate</Button>
                  </div>
                )}
              </div>
            ))}
            {busy && <Spinner text="Searching your notes and writing the answer..." />}
            <div ref={end} />
          </div>

          <div className="mt-4 space-y-3">
            <Alert>{err}</Alert>
            <form onSubmit={(e) => { e.preventDefault(); ask(input) }} className="flex items-end gap-2">
              <textarea rows={2} className="input resize-none" placeholder="Type a question or a follow-up..." value={input} onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input) } }} />
              <Button type="submit" disabled={busy || !input.trim()} aria-label="Send"><Send className="h-4 w-4" /></Button>
            </form>
            <p className="text-xs text-slate-500">Replying in <b>{language}</b> · exam answer for <b>{marksVal} marks</b>. Change them on the left any time.</p>
          </div>
        </Card>
      </div>
    </>
  )
}
