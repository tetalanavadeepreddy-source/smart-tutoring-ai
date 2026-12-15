import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { sendEmailVerification } from 'firebase/auth'
import { MailCheck } from 'lucide-react'
import { fbErr } from '../services/api'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { Alert, Button } from '../components/ui'

export default function VerifyEmail() {
  const nav = useNavigate()
  const { user, loading, refresh, logout } = useAuth()
  const [msg, setMsg] = useState({ type: 'info', text: '' })
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  if (user.emailVerified) return <Navigate to="/dashboard" replace />

  const check = async () => {
    setBusy(true); setMsg({ type: 'info', text: '' })
    try {
      const ok = await refresh()
      if (ok) nav('/dashboard')
      else setMsg({ type: 'warning', text: 'Your email is not verified yet. Open the link in the email, then press this button again.' })
    } catch (e) { setMsg({ type: 'error', text: fbErr(e) }) } finally { setBusy(false) }
  }

  const resend = async () => {
    try {
      await sendEmailVerification(user)
      setMsg({ type: 'success', text: 'Verification email sent. Check your inbox and spam folder.' })
      setWait(60)
    } catch (e) { setMsg({ type: 'error', text: fbErr(e) }) }
  }

  return (
    <AuthShell title="Verify your email" subtitle="One last step before you can start studying.">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl bg-indigo-50 p-4 text-sm text-slate-700 dark:bg-indigo-950/40 dark:text-slate-200">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
          <p>We sent a verification link to <b>{user.email}</b>. Click the link in that email, then come back and press the button below.</p>
        </div>
        <Alert type={msg.type}>{msg.text}</Alert>
        <Button onClick={check} loading={busy} className="w-full">I have verified my email</Button>
        <Button variant="secondary" onClick={resend} disabled={wait > 0} className="w-full">
          {wait > 0 ? `Resend email in ${wait}s` : 'Resend verification email'}
        </Button>
        <button onClick={logout} className="block w-full text-center text-sm font-semibold text-slate-500 hover:underline">Use a different account</button>
      </div>
    </AuthShell>
  )
}
