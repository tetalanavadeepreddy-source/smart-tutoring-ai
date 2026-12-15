import { useEffect, useState } from 'react'
import { updateProfile } from 'firebase/auth'
import { Moon, Sun } from 'lucide-react'
import { auth } from '../services/firebase'
import api, { errMsg } from '../services/api'
import useDarkMode from '../hooks/useDarkMode'
import { Alert, Button, Card, PageHeader, Spinner } from '../components/ui'

export default function Profile() {
  const [p, setP] = useState(null)
  const [msg, setMsg] = useState({ type: 'success', text: '' })
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useDarkMode()

  useEffect(() => { api.get('/profile').then((r) => setP(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })) }, [])
  if (!p) return msg.text ? <Alert>{msg.text}</Alert> : <Spinner text="Loading profile..." />

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ type: 'success', text: '' })
    try {
      await api.put('/profile', { full_name: p.full_name, exam_date: p.exam_date || '', daily_target_hours: Number(p.daily_target_hours) })
      await updateProfile(auth.currentUser, { displayName: p.full_name })
      setMsg({ type: 'success', text: 'Profile saved.' })
    } catch (e2) { setMsg({ type: 'error', text: errMsg(e2) }) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Profile & settings" subtitle="Your details and preferences." />
      <form onSubmit={save} className="max-w-xl">
        <Card className="space-y-5">
          <Alert type={msg.type}>{msg.text}</Alert>
          <div><label className="label" htmlFor="fn">Full name</label>
            <input id="fn" className="input" required minLength={2} value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} /></div>
          <div><label className="label">Email</label><input className="input opacity-70" value={p.email} disabled /></div>
          <div><label className="label" htmlFor="ed">Upcoming exam date</label>
            <input id="ed" type="date" className="input" value={p.exam_date || ''} onChange={(e) => setP({ ...p, exam_date: e.target.value })} /></div>
          <div><label className="label" htmlFor="dt">Daily study target: <span className="text-indigo-600">{p.daily_target_hours} h</span></label>
            <input id="dt" type="range" min="1" max="12" step="0.5" className="w-full accent-indigo-600" value={p.daily_target_hours} onChange={(e) => setP({ ...p, daily_target_hours: e.target.value })} /></div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}>Save changes</Button>
            <Button type="button" variant="secondary" onClick={() => setDark(!dark)}>{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{dark ? 'Switch to light mode' : 'Switch to dark mode'}</Button>
          </div>
        </Card>
      </form>
    </>
  )
}
