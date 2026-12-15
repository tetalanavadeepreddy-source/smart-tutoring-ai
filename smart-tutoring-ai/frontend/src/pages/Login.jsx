import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../services/firebase'
import { fbErr } from '../services/api'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { Alert, Button } from '../components/ui'

export default function Login() {
  const nav = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const [mode, setMode] = useState('login') // login | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  if (!authLoading && user) return <Navigate to="/dashboard" replace />

  const login = async (e) => {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
      nav('/dashboard')
    } catch (e2) { setErr(fbErr(e2)) } finally { setBusy(false) }
  }

  const reset = async (e) => {
    e.preventDefault()
    setErr(''); setOk(''); setBusy(true)
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setOk('If an account exists for this email, a password reset link is on its way. Check your inbox and spam folder.')
    } catch (e2) { setErr(fbErr(e2)) } finally { setBusy(false) }
  }

  return (
    <AuthShell
      title={mode === 'login' ? 'Welcome back' : 'Reset your password'}
      subtitle={mode === 'login' ? 'Log in to continue your preparation.' : 'Enter your email and we will send a reset link.'}
    >
      <form onSubmit={mode === 'login' ? login : reset} className="space-y-4">
        <Alert>{err}</Alert>
        <Alert type="success">{ok}</Alert>
        <div>
          <label className="label" htmlFor="email">Email address</label>
          <input id="email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        {mode === 'login' && (
          <div>
            <div className="flex items-center justify-between">
              <label className="label" htmlFor="pw">Password</label>
              <button type="button" className="mb-1.5 text-xs font-semibold text-indigo-600 hover:underline" onClick={() => { setMode('forgot'); setErr('') }}>
                Forgot password?
              </button>
            </div>
            <input id="pw" type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
        )}
        <Button type="submit" loading={busy} className="w-full">{mode === 'login' ? 'Log in' : 'Send reset link'}</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        {mode === 'login' ? (
          <>New here? <Link to="/register" className="font-semibold text-indigo-600 hover:underline">Create an account</Link></>
        ) : (
          <button className="font-semibold text-indigo-600 hover:underline" onClick={() => { setMode('login'); setOk(''); setErr('') }}>Back to log in</button>
        )}
      </p>
    </AuthShell>
  )
}